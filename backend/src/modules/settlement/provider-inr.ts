import type { Prisma } from "@prisma/client";
import { withSystem, type Ctx, type Tx } from "../../shared/db/context";
import { ApiError } from "../../shared/http/errors";
import { keccak256Canonical } from "../../shared/canonical";
import { toBigIntAmount, toDecimal, toMoneyString } from "../../shared/money";
import { addSeconds } from "../../shared/time";
import { record as auditRecord } from "../audit";
import { buildSubmissionManifest } from "../evidence";
import { asBytes32, enqueueCaseRecord, hashText } from "../blockchain/case-registry";
import { computeCriteriaHash } from "../escrow/terms";
import { AcceptanceCriterionSchema } from "../../shared/http/schemas";
import {
  CashfreeClient,
  paiseToInrAmount,
  type CashfreeOrderResponse,
} from "./adapters/cashfree-client";
import {
  CashfreeSandboxAdapter,
  mapCashfreeRefundStatus,
  mapCashfreeTransferStatus,
  postProviderLedger,
} from "./adapters/cashfree";

function cleanPhone(raw?: string | null): string {
  const digits = (raw ?? "").replace(/\D/g, "");
  if (digits.length >= 10) return digits.slice(-10);
  return "9876543210";
}

function deriveBeneficiaryId(userId: string): string {
  return `ml_ben_${userId.replace(/-/g, "").slice(0, 22)}`;
}

async function advanceOrCompleteProviderEscrow(
  tx: Tx,
  escrowId: string,
  settledMilestoneIndex: number,
  now: Date
): Promise<{ nextMilestoneId: string | null; escrowStatus: "ACTIVE" | "COMPLETED" }> {
  const nextMs = await tx.milestone.findFirst({
    where: { escrowId, index: settledMilestoneIndex + 1, status: "PENDING" },
  });
  const escrow = await tx.escrow.findUnique({ where: { id: escrowId } });
  if (!escrow) throw new ApiError("NOT_FOUND", "Escrow not found");

  if (nextMs) {
    await tx.milestone.update({
      where: { id: nextMs.id },
      data: {
        status: "IN_PROGRESS",
        startedAt: now,
        workDeadlineAt: addSeconds(now, escrow.workWindowSec),
        currentDeadlineAt: addSeconds(now, escrow.workWindowSec),
        version: { increment: 1 },
      },
    });
    return { nextMilestoneId: nextMs.id, escrowStatus: "ACTIVE" };
  }

  const remaining = await tx.milestone.count({
    where: { escrowId, status: { notIn: ["SETTLED", "REFUNDED"] } },
  });
  if (remaining === 0) {
    await tx.escrow.update({
      where: { id: escrowId },
      data: { status: "COMPLETED", completedAt: now, version: { increment: 1 } },
    });
    return { nextMilestoneId: null, escrowStatus: "COMPLETED" };
  }
  return { nextMilestoneId: null, escrowStatus: "ACTIVE" };
}

export async function finalizeProviderFunding(
  tx: Tx,
  escrowId: string,
  order: CashfreeOrderResponse,
  ctx?: Ctx
) {
  const escrow = await tx.escrow.findUnique({
    where: { id: escrowId },
    include: {
      participants: true,
      milestones: { orderBy: { index: "asc" } },
      payments: { where: { kind: "FUNDING" } },
    },
  });
  if (!escrow || escrow.rail !== "PROVIDER_INR") {
    throw new ApiError("NOT_FOUND", "INR escrow not found");
  }

  const now = new Date();
  if (escrow.status === "AWAITING_FUNDING") {
    const flParticipant = escrow.participants.find((p) => p.role === "FREELANCER");
    const nextStatus = flParticipant ? "AWAITING_ACCEPTANCE" : "FUNDED";

    await tx.escrow.update({
      where: { id: escrow.id },
      data: {
        status: nextStatus,
        providerEscrowRef: order.order_id,
        providerOrderStatus: order.order_status,
        fundingFingerprint: null,
        fundedAt: now,
        version: { increment: 1 },
      },
    });

    const fundingPayment = escrow.payments[0];
    let paymentId: string;
    if (fundingPayment) {
      await tx.payment.update({
        where: { id: fundingPayment.id },
        data: {
          status: "FUNDED",
          providerPaymentId: order.order_id,
          providerMetadata: order as unknown as Prisma.InputJsonValue,
          fundedAt: now,
        },
      });
      paymentId = fundingPayment.id;
    } else {
      const created = await tx.payment.create({
        data: {
          deploymentId: null,
          escrowId: escrow.id,
          kind: "FUNDING",
          rail: "PROVIDER_INR",
          currency: "INR",
          isTestnet: escrow.isTestnet,
          amount: escrow.totalAmount,
          status: "FUNDED",
          providerPaymentId: order.order_id,
          providerMetadata: order as unknown as Prisma.InputJsonValue,
          fundedAt: now,
        },
      });
      paymentId = created.id;
    }

    await postProviderLedger(tx, {
      escrowId: escrow.id,
      paymentId,
      journalKey: `cf_fund:${order.order_id}`,
      debitAccount: "CLIENT_EXTERNAL",
      creditAccount: "ESCROW_LOCKED",
      amountPaise: toBigIntAmount(escrow.totalAmount),
      memo: `Cashfree PG Order ${order.order_id} (${order.cf_order_id}) PAID`,
    });

    await auditRecord(
      tx,
      {
        action: "escrow.provider_funded",
        entityType: "escrow",
        entityId: escrow.id,
        fromState: "AWAITING_FUNDING",
        toState: nextStatus,
        metadata: {
          escrowId: escrow.id,
          orderId: order.order_id,
          cfOrderId: order.cf_order_id,
          amountPaise: toMoneyString(escrow.totalAmount),
        },
      },
      ctx
    );
  }

  return tx.escrow.findUnique({ where: { id: escrow.id } });
}

export async function getMyBeneficiary(ctx: Ctx, tx: Tx) {
  if (ctx.actor.type !== "USER") throw new ApiError("FORBIDDEN", "User session required");
  const beneficiary = await tx.providerBeneficiary.findUnique({ where: { userId: ctx.actor.userId } });
  if (!beneficiary) return null;
  return {
    id: beneficiary.id,
    cashfreeBeneficiaryId: beneficiary.cashfreeBeneficiaryId,
    beneficiaryName: beneficiary.beneficiaryName,
    accountLast4: beneficiary.accountLast4,
    ifsc: beneficiary.ifsc,
    vpa: beneficiary.vpa,
    status: beneficiary.status,
  };
}

export async function registerMyBeneficiary(
  ctx: Ctx,
  input: {
    beneficiaryName: string;
    email?: string;
    phone: string;
    bankAccountNumber?: string;
    bankIfsc?: string;
    vpa?: string;
  }
) {
  if (ctx.actor.type !== "USER") throw new ApiError("FORBIDDEN", "User session required");
  const userId = ctx.actor.userId;
  if (!input.vpa && (!input.bankAccountNumber || !input.bankIfsc)) {
    throw new ApiError(
      "VALIDATION_FAILED",
      "Provide either a UPI VPA or both bankAccountNumber and bankIfsc"
    );
  }

  const user = await withSystem("cashfree.load_user", (tx) =>
    tx.user.findUnique({ where: { id: userId } })
  );
  if (!user) throw new ApiError("AUTH_REQUIRED", "User not found");

  const client = new CashfreeClient();
  const beneficiaryId = deriveBeneficiaryId(user.id);
  const email = input.email?.trim() || user.email || `${beneficiaryId}@sandbox.milestonelock.local`;
  const phone = cleanPhone(input.phone);

  const cfRes = await client.upsertBeneficiary({
    beneficiaryId,
    name: input.beneficiaryName.trim(),
    email,
    phone,
    bankAccountNumber: input.bankAccountNumber?.trim(),
    bankIfsc: input.bankIfsc?.trim().toUpperCase(),
    vpa: input.vpa?.trim(),
  });

  const acctLast4 = input.bankAccountNumber ? input.bankAccountNumber.trim().slice(-4) : null;

  return withSystem("cashfree.save_beneficiary", async (tx) => {
    const saved = await tx.providerBeneficiary.upsert({
      where: { userId: user.id },
      create: {
        userId: user.id,
        provider: "cashfree",
        cashfreeBeneficiaryId: cfRes.beneficiary_id || beneficiaryId,
        beneficiaryName: input.beneficiaryName.trim(),
        accountLast4: acctLast4,
        ifsc: input.bankIfsc?.trim().toUpperCase() ?? null,
        vpa: input.vpa?.trim() ?? null,
        email,
        phone,
        status: cfRes.beneficiary_status ?? "VERIFIED",
        providerPayload: cfRes as unknown as Prisma.InputJsonValue,
      },
      update: {
        cashfreeBeneficiaryId: cfRes.beneficiary_id || beneficiaryId,
        beneficiaryName: input.beneficiaryName.trim(),
        accountLast4: acctLast4,
        ifsc: input.bankIfsc?.trim().toUpperCase() ?? null,
        vpa: input.vpa?.trim() ?? null,
        email,
        phone,
        status: cfRes.beneficiary_status ?? "VERIFIED",
        providerPayload: cfRes as unknown as Prisma.InputJsonValue,
      },
    });

    await tx.escrowParticipant.updateMany({
      where: { userId: user.id, role: "FREELANCER" },
      data: { payoutBeneficiaryId: saved.cashfreeBeneficiaryId },
    });

    await auditRecord(
      tx,
      {
        action: "payout.beneficiary_registered",
        entityType: "provider_beneficiary",
        entityId: saved.id,
        toState: saved.status,
        metadata: { cashfreeBeneficiaryId: saved.cashfreeBeneficiaryId },
      },
      ctx
    );

    return {
      id: saved.id,
      cashfreeBeneficiaryId: saved.cashfreeBeneficiaryId,
      beneficiaryName: saved.beneficiaryName,
      accountLast4: saved.accountLast4,
      ifsc: saved.ifsc,
      vpa: saved.vpa,
      status: saved.status,
    };
  });
}

export async function createCashfreeFundingOrder(
  ctx: Ctx,
  escrowId: string,
  input: { returnUrl?: string; customerPhone?: string }
) {
  if (ctx.actor.type !== "USER") throw new ApiError("FORBIDDEN", "User session required");
  const userId = ctx.actor.userId;

  const loaded = await withSystem("cashfree.fund_order_load", async (tx) => {
    const escrow = await tx.escrow.findUnique({
      where: { id: escrowId },
      include: {
        participants: { include: { user: true } },
        payments: { where: { kind: "FUNDING" } },
      },
    });
    if (!escrow) throw new ApiError("NOT_FOUND", "Escrow not found");
    if (escrow.rail !== "PROVIDER_INR") {
      throw new ApiError("INVALID_STATE", "Use MetaMask funding for EVM escrows");
    }
    if (escrow.status !== "AWAITING_FUNDING") {
      throw new ApiError("INVALID_STATE", "Escrow must be AWAITING_FUNDING to create a Cashfree order");
    }
    const clientP = escrow.participants.find((p) => p.role === "CLIENT");
    if (!clientP || clientP.userId !== userId) {
      throw new ApiError("FORBIDDEN", "Only the bound CLIENT participant can fund this escrow");
    }
    return { escrow, clientUser: clientP.user };
  });

  const existingMeta = loaded.escrow.payments[0]?.providerMetadata as
    | { payment_session_id?: string; order_id?: string; cf_order_id?: string; order_status?: string }
    | null
    | undefined;

  const client = new CashfreeClient();
  if (existingMeta?.payment_session_id && existingMeta.order_id && loaded.escrow.providerOrderStatus === "ACTIVE") {
    return {
      orderId: existingMeta.order_id,
      cfOrderId: existingMeta.cf_order_id ?? existingMeta.order_id,
      paymentSessionId: existingMeta.payment_session_id,
      orderStatus: existingMeta.order_status ?? "ACTIVE",
      amountPaise: toMoneyString(loaded.escrow.totalAmount),
      amountInr: paiseToInrAmount(toBigIntAmount(loaded.escrow.totalAmount)),
      environment: client.environment,
    };
  }

  const orderId = `ml_ord_${loaded.escrow.id.replace(/-/g, "").slice(0, 14)}_${Date.now().toString(36)}`;
  const baseAppUrl = (process.env.APP_URL || "http://localhost:5173").replace(/\/$/, "");
  const returnUrl =
    input.returnUrl?.trim() || `${baseAppUrl}/?cashfree_escrow_id=${loaded.escrow.id}&order_id={order_id}`;

  const order = await client.createOrder({
    orderId,
    amountPaise: toBigIntAmount(loaded.escrow.totalAmount),
    customerId: loaded.clientUser.id.replace(/-/g, "").slice(0, 32),
    customerName: loaded.clientUser.name ?? "MilestoneLock Client",
    customerEmail: loaded.clientUser.email ?? undefined,
    customerPhone: cleanPhone(input.customerPhone),
    returnUrl,
    orderNote: `MilestoneLock Escrow: ${loaded.escrow.title.slice(0, 80)}`,
  });

  await withSystem("cashfree.fund_order_save", async (tx) => {
    await tx.escrow.update({
      where: { id: loaded.escrow.id },
      data: {
        providerEscrowRef: order.order_id,
        providerOrderStatus: order.order_status,
      },
    });
    const fundingPayment = loaded.escrow.payments[0];
    if (fundingPayment) {
      await tx.payment.update({
        where: { id: fundingPayment.id },
        data: {
          providerPaymentId: order.order_id,
          providerMetadata: order as unknown as Prisma.InputJsonValue,
        },
      });
    } else {
      await tx.payment.create({
        data: {
          deploymentId: null,
          escrowId: loaded.escrow.id,
          kind: "FUNDING",
          rail: "PROVIDER_INR",
          currency: "INR",
          isTestnet: loaded.escrow.isTestnet,
          amount: loaded.escrow.totalAmount,
          status: "CREATED",
          providerPaymentId: order.order_id,
          providerMetadata: order as unknown as Prisma.InputJsonValue,
        },
      });
    }
  });

  return {
    orderId: order.order_id,
    cfOrderId: order.cf_order_id,
    paymentSessionId: order.payment_session_id,
    orderStatus: order.order_status,
    amountPaise: toMoneyString(loaded.escrow.totalAmount),
    amountInr: paiseToInrAmount(toBigIntAmount(loaded.escrow.totalAmount)),
    environment: client.environment,
  };
}

export async function verifyCashfreeFundingOrder(ctx: Ctx, escrowId: string) {
  if (ctx.actor.type !== "USER") throw new ApiError("FORBIDDEN", "User session required");
  const userId = ctx.actor.userId;

  const escrow = await withSystem("cashfree.verify_load", async (tx) => {
    const row = await tx.escrow.findUnique({
      where: { id: escrowId },
      include: { participants: true },
    });
    if (!row) throw new ApiError("NOT_FOUND", "Escrow not found");
    if (row.rail !== "PROVIDER_INR") {
      throw new ApiError("INVALID_STATE", "Verification only applies to PROVIDER_INR escrows");
    }
    const isAllowed =
      row.createdById === userId ||
      row.participants.some((p) => p.userId === userId);
    if (!isAllowed) throw new ApiError("FORBIDDEN", "Not a participant on this escrow");
    if (!row.providerEscrowRef) {
      throw new ApiError("INVALID_STATE", "No Cashfree order initiated for this escrow yet");
    }
    return row;
  });

  const client = new CashfreeClient();
  const order = await client.getOrder(escrow.providerEscrowRef!);

  if (order.order_status === "PAID") {
    const updated = await withSystem("cashfree.verify_finalize", (tx) =>
      finalizeProviderFunding(tx, escrow.id, order, ctx)
    );
    return {
      paid: true,
      orderId: order.order_id,
      cfOrderId: order.cf_order_id,
      orderStatus: order.order_status,
      escrowStatus: updated?.status ?? escrow.status,
    };
  }

  await withSystem("cashfree.verify_status_sync", (tx) =>
    tx.escrow.update({
      where: { id: escrow.id },
      data: { providerOrderStatus: order.order_status },
    })
  );

  return {
    paid: false,
    orderId: order.order_id,
    cfOrderId: order.cf_order_id,
    orderStatus: order.order_status,
    escrowStatus: escrow.status,
  };
}

export async function acceptProviderEscrow(ctx: Ctx, escrowId: string) {
  if (ctx.actor.type !== "USER") throw new ApiError("FORBIDDEN", "User session required");
  const userId = ctx.actor.userId;

  return withSystem("cashfree.accept_escrow", async (tx) => {
    const escrow = await tx.escrow.findUnique({
      where: { id: escrowId },
      include: {
        participants: true,
        milestones: { orderBy: { index: "asc" } },
      },
    });
    if (!escrow) throw new ApiError("NOT_FOUND", "Escrow not found");
    if (escrow.rail !== "PROVIDER_INR") {
      throw new ApiError("INVALID_STATE", "Use wallet acceptance for EVM escrows");
    }
    if (!["FUNDED", "AWAITING_ACCEPTANCE"].includes(escrow.status)) {
      throw new ApiError("INVALID_STATE", "Escrow must be funded before acceptance");
    }
    const fl = escrow.participants.find((p) => p.role === "FREELANCER");
    if (!fl || fl.userId !== userId) {
      throw new ApiError("FORBIDDEN", "Only the bound FREELANCER can accept this escrow");
    }

    const now = new Date();
    const firstMs = escrow.milestones[0];
    if (!firstMs) throw new ApiError("INVALID_STATE", "Escrow has no milestones");

    await tx.escrow.update({
      where: { id: escrow.id },
      data: { status: "ACTIVE", acceptedAt: now, version: { increment: 1 } },
    });
    await tx.milestone.update({
      where: { id: firstMs.id },
      data: {
        status: "IN_PROGRESS",
        startedAt: now,
        workDeadlineAt: addSeconds(now, escrow.workWindowSec),
        currentDeadlineAt: addSeconds(now, escrow.workWindowSec),
        version: { increment: 1 },
      },
    });

    await auditRecord(
      tx,
      {
        action: "escrow.provider_accepted",
        entityType: "escrow",
        entityId: escrow.id,
        fromState: escrow.status,
        toState: "ACTIVE",
        metadata: { escrowId: escrow.id, startedMilestoneId: firstMs.id },
      },
      ctx
    );

    return { status: "ACTIVE", activeMilestoneId: firstMs.id };
  });
}

export async function submitProviderMilestone(
  ctx: Ctx,
  milestoneId: string,
  input: { notes?: string; evidenceVersionIds?: string[] }
) {
  if (ctx.actor.type !== "USER") throw new ApiError("FORBIDDEN", "User session required");
  const userId = ctx.actor.userId;

  return withSystem("cashfree.submit_milestone", async (tx) => {
    const ms = await tx.milestone.findUnique({
      where: { id: milestoneId },
      include: { escrow: { include: { participants: true } } },
    });
    if (!ms) throw new ApiError("NOT_FOUND", "Milestone not found");
    if (ms.escrow.rail !== "PROVIDER_INR") {
      throw new ApiError("INVALID_STATE", "Use prepareSubmitProof for EVM escrows");
    }
    const fl = ms.escrow.participants.find((p) => p.role === "FREELANCER");
    if (!fl || fl.userId !== userId) {
      throw new ApiError("FORBIDDEN", "Only the escrow freelancer can submit deliverables");
    }
    if (!["IN_PROGRESS", "REVISION_REQUESTED"].includes(ms.status)) {
      throw new ApiError("INVALID_STATE", "Milestone is not in a submittable state");
    }
    if (!["ACTIVE", "PARTIALLY_SETTLED"].includes(ms.escrow.status)) {
      throw new ApiError("INVALID_STATE", "Escrow must be ACTIVE");
    }

    const versionIds = input.evidenceVersionIds ?? [];
    let manifestCid: string | null = null;
    let manifestSha256: string | null = null;
    let merkleRoot: string | null = null;

    if (versionIds.length > 0) {
      const versions = await tx.evidenceVersion.findMany({
        where: { id: { in: versionIds }, evidence: { milestoneId: ms.id } },
      });
      if (versions.length !== versionIds.length) {
        throw new ApiError("VALIDATION_FAILED", "All evidenceVersionIds must belong to this milestone");
      }
      if (versions.some((v) => v.status !== "VERIFIED" || !v.sha256)) {
        throw new ApiError("EVIDENCE_NOT_VERIFIED", "Every evidence item must be VERIFIED");
      }
      const criteria = AcceptanceCriterionSchema.array().parse(ms.acceptanceCriteria);
      const built = await buildSubmissionManifest({
        chainId: 0,
        contractAddress: "0x0000000000000000000000000000000000000000",
        onChainEscrowId: ms.escrow.providerEscrowRef ?? ms.escrow.id,
        milestoneIndex: ms.index,
        submissionAttempt: ms.rejections + 1,
        criteriaHash: computeCriteriaHash(criteria),
        items: versions.map((v) => ({
          evidenceVersionId: v.id,
          version: v.version,
          sha256: v.sha256!,
          sizeBytes: Number(v.sizeBytes ?? 0n),
          mime: v.detectedMime ?? v.declaredMime,
        })),
      });
      manifestCid = built.manifestCid;
      manifestSha256 = built.manifestSha256;
      merkleRoot = built.merkleRoot;
    } else if (!input.notes?.trim()) {
      throw new ApiError("VALIDATION_FAILED", "Provide delivery notes or verified evidence attachments");
    } else {
      manifestSha256 = keccak256Canonical({ milestoneId: ms.id, notes: input.notes.trim() }).slice(2);
    }

    const now = new Date();
    const attempt = ms.rejections + 1;
    const sub = await tx.milestoneSubmission.upsert({
      where: { milestoneId_attempt: { milestoneId: ms.id, attempt } },
      create: {
        milestoneId: ms.id,
        attempt,
        submittedById: userId,
        status: "PREPARED",
        notes: input.notes ?? null,
        manifestCid,
        manifestSha256,
        merkleRoot,
        submittedAt: now,
      },
      update: {
        notes: input.notes ?? null,
        status: "PREPARED",
        manifestCid,
        manifestSha256,
        merkleRoot,
        submittedAt: now,
      },
    });

    await tx.milestone.update({
      where: { id: ms.id },
      data: {
        status: "SUBMITTED",
        proofCid: manifestCid,
        evidenceRoot: merkleRoot,
        reviewDeadlineAt: addSeconds(now, ms.escrow.reviewWindowSec),
        version: { increment: 1 },
      },
    });

    // Evidence protection: anchor the submission's Merkle root on the CaseRegistry contract.
    await enqueueCaseRecord(tx, ctx, {
      kind: "EVIDENCE_ANCHOR",
      escrowId: ms.escrowId,
      milestoneId: ms.id,
      milestoneIndex: ms.index,
      args: {
        attempt,
        merkleRoot: asBytes32(merkleRoot ?? manifestSha256!),
        manifestHash: asBytes32(manifestSha256!),
      },
      dedupeKey: `anchor:${ms.id}:${attempt}`,
    });

    await auditRecord(
      tx,
      {
        action: "milestone.provider_submitted",
        entityType: "milestone",
        entityId: ms.id,
        fromState: ms.status,
        toState: "SUBMITTED",
        metadata: { escrowId: ms.escrowId, milestoneId: ms.id, submissionId: sub.id },
      },
      ctx
    );

    return { status: "SUBMITTED", submissionId: sub.id, attempt };
  });
}

export async function decideProviderMilestone(
  ctx: Ctx,
  milestoneId: string,
  mode: "APPROVE" | "REVISION" | "DISPUTE",
  input: { reasonCode?: string; reason?: string }
) {
  if (ctx.actor.type !== "USER") throw new ApiError("FORBIDDEN", "User session required");
  const userId = ctx.actor.userId;

  const prep = await withSystem("cashfree.decide_load", async (tx) => {
    const ms = await tx.milestone.findUnique({
      where: { id: milestoneId },
      include: {
        escrow: { include: { participants: true } },
        dispute: true,
      },
    });
    if (!ms) throw new ApiError("NOT_FOUND", "Milestone not found");
    if (ms.escrow.rail !== "PROVIDER_INR") {
      throw new ApiError("INVALID_STATE", "Use prepareClientDecision for EVM escrows");
    }
    const cl = ms.escrow.participants.find((p) => p.role === "CLIENT");
    if (!cl || cl.userId !== userId) {
      throw new ApiError("FORBIDDEN", "Only the bound CLIENT can review this milestone");
    }
    if (ms.status !== "SUBMITTED") {
      throw new ApiError("INVALID_STATE", "Milestone must be SUBMITTED");
    }
    return ms;
  });

  if (mode === "REVISION") {
    if (prep.rejections !== 0) {
      throw new ApiError("INVALID_STATE", "Only 1 revision allowed before opening a dispute");
    }
    return withSystem("cashfree.request_revision", async (tx) => {
      const now = new Date();
      const newDeadline = addSeconds(now, prep.escrow.workWindowSec);
      await tx.milestone.update({
        where: { id: prep.id },
        data: {
          status: "REVISION_REQUESTED",
          rejections: { increment: 1 },
          revisionDeadlineAt: newDeadline,
          currentDeadlineAt: newDeadline,
          version: { increment: 1 },
        },
      });
      await auditRecord(
        tx,
        {
          action: "milestone.provider_revision_requested",
          entityType: "milestone",
          entityId: prep.id,
          fromState: "SUBMITTED",
          toState: "REVISION_REQUESTED",
          reason: input.reason ?? "Revision requested",
          metadata: { escrowId: prep.escrowId, milestoneId: prep.id },
        },
        ctx
      );
      return { status: "REVISION_REQUESTED" };
    });
  }

  if (mode === "DISPUTE") {
    return withSystem("cashfree.open_dispute", async (tx) => {
      if (prep.dispute) {
        throw new ApiError("INVALID_STATE", "Dispute already exists for this milestone");
      }
      const dispute = await tx.dispute.create({
        data: {
          escrowId: prep.escrowId,
          milestoneId: prep.id,
          milestoneIndex: prep.index,
          origin: "CLIENT_SECOND_REJECTION",
          status: "OPENED",
          onChainTier: "NONE",
          frozenAmount: prep.amount,
          currency: "INR",
          openedById: userId,
        },
      });
      await tx.milestone.update({
        where: { id: prep.id },
        data: {
          status: "DISPUTED",
          rejections: Math.min(2, prep.rejections + 1),
          version: { increment: 1 },
        },
      });
      // Dispute notarization: record the opening and the frozen amount (paise) on-chain.
      await enqueueCaseRecord(tx, ctx, {
        kind: "DISPUTE_OPEN",
        escrowId: prep.escrowId,
        milestoneId: prep.id,
        disputeId: dispute.id,
        milestoneIndex: prep.index,
        args: { frozenPaise: toBigIntAmount(prep.amount).toString(), reasonHash: hashText(input.reason ?? input.reasonCode ?? "") },
        dedupeKey: `dispute-open:${dispute.id}`,
      });
      await auditRecord(
        tx,
        {
          action: "dispute.provider_opened",
          entityType: "dispute",
          entityId: dispute.id,
          toState: "OPENED",
          reason: input.reason ?? "Client opened INR dispute",
          metadata: { escrowId: prep.escrowId, milestoneId: prep.id },
        },
        ctx
      );
      return { status: "DISPUTED", disputeId: dispute.id };
    });
  }

  const instr = await withSystem("cashfree.approve_create_instr", async (tx) => {
    const existing = await tx.settlementInstruction.findUnique({
      where: { liveKey: prep.id },
    });
    if (existing) return existing;

    return tx.settlementInstruction.create({
      data: {
        escrowId: prep.escrowId,
        milestoneId: prep.id,
        type: "CLIENT_APPROVAL",
        source: "BACKEND_INITIATED",
        status: "AUTHORIZED",
        rail: "PROVIDER_INR",
        currency: "INR",
        frozenAmount: prep.amount,
        freelancerAmount: prep.amount,
        clientAmount: toDecimal(0n),
        liveKey: prep.id,
        createdByType: "USER",
        createdById: userId,
        authorizedAt: new Date(),
      },
    });
  });

  const adapter = new CashfreeSandboxAdapter();
  const check = await adapter.precheck(instr);
  if (!check.ok) {
    const detail = "detail" in check && typeof check.detail === "string" ? check.detail : null;
    throw new ApiError("INVALID_STATE", detail ?? `Cashfree precheck failed: ${check.code}`);
  }

  const execRes = await adapter.execute(instr);

  const finalized = await withSystem("cashfree.approve_finalize", async (tx) => {
    const now = new Date();
    await tx.milestone.update({
      where: { id: prep.id },
      data: {
        status: "SETTLED",
        releasedAmount: prep.amount,
        outcome: "CLIENT_APPROVED",
        settledAt: now,
        version: { increment: 1 },
      },
    });
    await tx.settlementInstruction.update({
      where: { id: instr.id },
      data: { liveKey: null },
    });
    const nextState = await advanceOrCompleteProviderEscrow(tx, prep.escrowId, prep.index, now);
    await auditRecord(
      tx,
      {
        action: "milestone.provider_approved_paid",
        entityType: "milestone",
        entityId: prep.id,
        fromState: "SUBMITTED",
        toState: "SETTLED",
        metadata: {
          escrowId: prep.escrowId,
          milestoneId: prep.id,
          settlementInstructionId: instr.id,
          settlementRef: execRes.settlementRef,
        },
      },
      ctx
    );
    return nextState;
  });

  return {
    status: "SETTLED",
    settlementRef: execRes.settlementRef,
    instructionId: instr.id,
    ...finalized,
  };
}

export async function resolveProviderDispute(
  ctx: Ctx,
  disputeId: string,
  input: { freelancerAmountPaise: bigint; resolutionSummary: string }
) {
  if (ctx.actor.type !== "USER") throw new ApiError("FORBIDDEN", "User session required");
  const isAdminOrArbiter =
    ctx.accountRole === "ADMIN" ||
    ctx.platformRoles.includes("SUPER_ADMIN") ||
    ctx.platformRoles.includes("ARBITER");
  if (!isAdminOrArbiter) {
    throw new ApiError("FORBIDDEN", "Admin or arbiter role required to resolve an INR dispute");
  }

  const dispute = await withSystem("cashfree.dispute_load", async (tx) => {
    const row = await tx.dispute.findUnique({
      where: { id: disputeId },
      include: { escrow: true, milestone: true },
    });
    if (!row) throw new ApiError("NOT_FOUND", "Dispute not found");
    if (row.escrow.rail !== "PROVIDER_INR") {
      throw new ApiError("INVALID_STATE", "Use on-chain arbitration flow for EVM disputes");
    }
    if (["SETTLED", "CLOSED"].includes(row.status)) {
      throw new ApiError("INVALID_STATE", "Dispute is already settled");
    }
    return row;
  });

  const frozen = toBigIntAmount(dispute.frozenAmount);
  if (input.freelancerAmountPaise < 0n || input.freelancerAmountPaise > frozen) {
    throw new ApiError("VALIDATION_FAILED", "freelancerAmountPaise must be within frozenAmount");
  }
  const clientAmountPaise = frozen - input.freelancerAmountPaise;

  const instr = await withSystem("cashfree.dispute_create_instr", async (tx) => {
    const existing = await tx.settlementInstruction.findUnique({
      where: { liveKey: dispute.milestoneId },
    });
    if (existing) return existing;

    return tx.settlementInstruction.create({
      data: {
        escrowId: dispute.escrowId,
        milestoneId: dispute.milestoneId,
        disputeId: dispute.id,
        type: "MUTUAL_SETTLEMENT",
        source: "BACKEND_INITIATED",
        status: "AUTHORIZED",
        rail: "PROVIDER_INR",
        currency: "INR",
        frozenAmount: dispute.frozenAmount,
        freelancerAmount: toDecimal(input.freelancerAmountPaise),
        clientAmount: toDecimal(clientAmountPaise),
        liveKey: dispute.milestoneId,
        createdByType: "USER",
        createdById: ctx.actor.type === "USER" ? ctx.actor.userId : null,
        authorizedAt: new Date(),
      },
    });
  });

  const adapter = new CashfreeSandboxAdapter();
  const check = await adapter.precheck(instr);
  if (!check.ok) {
    const detail = "detail" in check && typeof check.detail === "string" ? check.detail : null;
    throw new ApiError("INVALID_STATE", detail ?? `Cashfree precheck failed: ${check.code}`);
  }
  const execRes = await adapter.execute(instr);

  const finalized = await withSystem("cashfree.dispute_finalize", async (tx) => {
    const now = new Date();
    const msStatus = input.freelancerAmountPaise > 0n ? "SETTLED" : "REFUNDED";
    await tx.milestone.update({
      where: { id: dispute.milestoneId },
      data: {
        status: msStatus,
        releasedAmount: toDecimal(input.freelancerAmountPaise),
        refundedAmount: toDecimal(clientAmountPaise),
        outcome: "MUTUAL_SETTLEMENT",
        settledAt: now,
        version: { increment: 1 },
      },
    });
    await tx.dispute.update({
      where: { id: dispute.id },
      data: {
        status: "SETTLED",
        freelancerAward: toDecimal(input.freelancerAmountPaise),
        clientAward: toDecimal(clientAmountPaise),
        settledAt: now,
        version: { increment: 1 },
      },
    });
    await tx.settlementInstruction.update({
      where: { id: instr.id },
      data: { liveKey: null },
    });
    const nextState = await advanceOrCompleteProviderEscrow(
      tx,
      dispute.escrowId,
      dispute.milestone.index,
      now
    );
    // Dispute notarization: the ruling split, then the Cashfree payout reference (hashed).
    await enqueueCaseRecord(tx, ctx, {
      kind: "DISPUTE_RULING",
      escrowId: dispute.escrowId,
      milestoneId: dispute.milestoneId,
      disputeId: dispute.id,
      milestoneIndex: dispute.milestone.index,
      args: {
        freelancerPaise: input.freelancerAmountPaise.toString(),
        clientPaise: clientAmountPaise.toString(),
        rulingHash: hashText(input.resolutionSummary),
      },
      dedupeKey: `ruling:${dispute.id}`,
    });
    await enqueueCaseRecord(tx, ctx, {
      kind: "PAYOUT_RECORD",
      escrowId: dispute.escrowId,
      milestoneId: dispute.milestoneId,
      disputeId: dispute.id,
      milestoneIndex: dispute.milestone.index,
      args: { payoutRefHash: hashText(String(execRes.settlementRef ?? "")) },
      dedupeKey: `payout:${dispute.id}`,
    });
    await auditRecord(
      tx,
      {
        action: "dispute.provider_settled",
        entityType: "dispute",
        entityId: dispute.id,
        fromState: dispute.status,
        toState: "SETTLED",
        reason: input.resolutionSummary,
        metadata: {
          escrowId: dispute.escrowId,
          milestoneId: dispute.milestoneId,
          freelancerAmountPaise: input.freelancerAmountPaise.toString(),
          clientAmountPaise: clientAmountPaise.toString(),
          settlementRef: execRes.settlementRef,
        },
      },
      ctx
    );
    return nextState;
  });

  return {
    status: "SETTLED",
    settlementRef: execRes.settlementRef,
    freelancerAmountPaise: input.freelancerAmountPaise.toString(),
    clientAmountPaise: clientAmountPaise.toString(),
    ...finalized,
  };
}

export async function applyCashfreeWebhookEvent(
  tx: Tx,
  params: {
    provider: string;
    signatureValid: boolean;
    payload: Record<string, unknown>;
    requestId: string;
  }
) {
  const eventType = String(params.payload.type ?? params.payload.event ?? "UNKNOWN");
  const dataObj = (params.payload.data ?? params.payload) as Record<string, unknown>;
  const orderObj = (dataObj.order ?? {}) as Record<string, unknown>;
  const transferObj = (dataObj.transfer ?? dataObj) as Record<string, unknown>;
  const refundObj = (dataObj.refund ?? {}) as Record<string, unknown>;

  const providerEventId =
    String(
      params.payload.event_id ??
        params.payload.id ??
        orderObj.cf_order_id ??
        transferObj.cf_transfer_id ??
        refundObj.cf_refund_id ??
        `${eventType}:${params.payload.event_time ?? params.requestId}`
    );

  const existing = await tx.providerWebhook.findUnique({
    where: {
      provider_providerEventId: { provider: params.provider, providerEventId },
    },
  });
  if (existing && existing.status === "PROCESSED") {
    return { received: true, deduplicated: true, eventType, providerEventId };
  }

  const webhookRow =
    existing ??
    (await tx.providerWebhook.create({
      data: {
        provider: params.provider,
        providerEventId,
        eventType,
        signatureValid: params.signatureValid,
        payload: params.payload as Prisma.InputJsonValue,
        status: "RECEIVED",
      },
    }));

  const orderId = typeof orderObj.order_id === "string" ? orderObj.order_id : null;
  if (orderId && (eventType.includes("PAYMENT_SUCCESS") || orderObj.order_status === "PAID")) {
    const escrow = await tx.escrow.findUnique({ where: { providerEscrowRef: orderId } });
    if (escrow) {
      await finalizeProviderFunding(tx, escrow.id, {
        cf_order_id: String(orderObj.cf_order_id ?? orderId),
        order_id: orderId,
        order_amount: Number(orderObj.order_amount ?? 0),
        order_currency: "INR",
        order_status: "PAID",
        payment_session_id: "",
      });
    }
  }

  const transferId = typeof transferObj.transfer_id === "string" ? transferObj.transfer_id : null;
  if (transferId) {
    const nextStatus = mapCashfreeTransferStatus(String(transferObj.status ?? eventType));
    await tx.payment.updateMany({
      where: { providerPaymentId: transferId, kind: "RELEASE" },
      data: {
        status: nextStatus,
        ...(nextStatus === "SETTLED" ? { settledAt: new Date() } : {}),
        ...(nextStatus === "FAILED" ? { failedAt: new Date(), failureReason: eventType } : {}),
      },
    });
  }

  const refundId = typeof refundObj.refund_id === "string" ? refundObj.refund_id : null;
  if (refundId) {
    const nextStatus = mapCashfreeRefundStatus(String(refundObj.refund_status ?? eventType));
    await tx.payment.updateMany({
      where: { providerPaymentId: refundId, kind: "REFUND" },
      data: {
        status: nextStatus,
        ...(nextStatus === "REFUNDED" ? { refundedAt: new Date() } : {}),
        ...(nextStatus === "FAILED" ? { failedAt: new Date(), failureReason: eventType } : {}),
      },
    });
  }

  await tx.providerWebhook.update({
    where: { id: webhookRow.id },
    data: { status: "PROCESSED", processedAt: new Date() },
  });

  return { received: true, deduplicated: false, eventType, providerEventId };
}
