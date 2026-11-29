import { randomBytes } from "node:crypto";
import { getAddress, type Address, type Hex } from "viem";
import nodemailer from "nodemailer";
import type { Prisma } from "@prisma/client";
import { keccak256Canonical } from "../../shared/canonical";
import type { Ctx, Tx } from "../../shared/db/context";
import { ApiError } from "../../shared/http/errors";
import { logger } from "../../shared/logger";
import { encodeCursor } from "../../shared/http/pagination";
import { hashPassword } from "../../shared/password";
import { AcceptanceCriterionSchema, type AcceptanceCriterion } from "../../shared/http/schemas";
import { assertUint128Positive, computeMaxAutoReleaseWei, toDecimal, toMoneyString } from "../../shared/money";
import { record as auditRecord } from "../audit";
import {
  EscrowStatusOn,
  getDefaultDeployment,
  getDeploymentOrThrow,
  isDr1Deployment,
  MilestoneStatusOn,
  prepareUserTx,
  readEscrowSnapshot,
} from "../blockchain";
import { buildSubmissionManifest } from "../evidence";
import { createInvitation } from "../invitations";
import { areCriteriaStructured, buildRejectionReasonRef, computeCriteriaHash, computeFundingFingerprint, computeTermsHash } from "./terms";

export async function createEscrowDraft(
  ctx: Ctx,
  tx: Tx,
  input: {
    title: string;
    description?: string;
    projectId?: string;
    rail?: "TESTNET_SEPOLIA" | "TESTNET_LOCAL" | "PROVIDER_INR";
    client: { self: true } | { email?: string };
    freelancerMode: "NAMED" | "OPEN_INVITE";
    autoResolveEnabled?: boolean;
    workWindowSeconds: number;
    reviewWindowSeconds: number;
    milestones: {
      title: string;
      description?: string;
      amountWei: bigint;
      acceptanceCriteria: AcceptanceCriterion[];
    }[];
  }
) {
  if (ctx.actor.type !== "USER" && ctx.actor.type !== "API_KEY") {
    throw new ApiError("FORBIDDEN", "Authentication required to create escrow");
  }
  const creatorId = ctx.actor.userId;
  const isOpenInvite = input.freelancerMode === "OPEN_INVITE";
  if (isOpenInvite && process.env.ALLOW_OPEN_INVITES !== "true") {
    throw new ApiError("FEATURE_DISABLED", "Open invites are disabled; use NAMED freelancer mode");
  }

  const rail =
    input.rail ??
    (Number(process.env.CHAIN_ID ?? 31337) === 11155111 ? "TESTNET_SEPOLIA" : "TESTNET_LOCAL");
  const isProviderInr = rail === "PROVIDER_INR";
  const currency = isProviderInr ? "INR" : "ETH";

  let total = 0n;
  for (const m of input.milestones) {
    assertUint128Positive(m.amountWei);
    if (isProviderInr && m.amountWei < 100n) {
      throw new ApiError("VALIDATION_FAILED", "Cashfree INR milestones must be at least 100 paise (₹1.00)");
    }
    total += m.amountWei;
  }
  if (isProviderInr && total >= 9_223_372_036_854_775_807n) {
    throw new ApiError("VALIDATION_FAILED", "INR escrow total exceeds int64 paise limit");
  }

  const autoResolve = Boolean(input.autoResolveEnabled);
  const escrow = await tx.escrow.create({
    data: {
      projectId: input.projectId ?? null,
      createdById: creatorId,
      title: input.title,
      description: input.description ?? null,
      status: "DRAFT",
      rail,
      currency,
      isTestnet: true,
      totalAmount: toDecimal(total),
      milestoneCount: input.milestones.length,
      workWindowSec: input.workWindowSeconds,
      reviewWindowSec: input.reviewWindowSeconds,
      autoResolveEnabled: autoResolve,
      autoResolveConsentAt: autoResolve ? new Date() : null,
      autoResolveConsentById: autoResolve ? creatorId : null,
      isOpenInvite,
      milestones: {
        create: input.milestones.map((m, idx) => ({
          index: idx,
          title: m.title,
          description: m.description ?? null,
          acceptanceCriteria: m.acceptanceCriteria as unknown as Prisma.InputJsonValue,
          criteriaStructured: areCriteriaStructured(m.acceptanceCriteria),
          amount: toDecimal(m.amountWei),
          currency,
          status: "PENDING",
        })),
      },
    },
    include: { milestones: { orderBy: { index: "asc" } } },
  });

  if ("self" in input.client && input.client.self && ctx.actor.type === "USER") {
    const wallet = isProviderInr
      ? null
      : await tx.walletLink.findFirst({
          where: { userId: ctx.actor.userId },
          orderBy: { verifiedAt: "desc" },
        });
    if (!isProviderInr && !wallet) {
      throw new ApiError("WALLET_NOT_LINKED", "Link a wallet via SIWE before assigning self as client");
    }
    await tx.escrowParticipant.create({
      data: {
        escrowId: escrow.id,
        userId: ctx.actor.userId,
        role: "CLIENT",
        walletAddress: wallet?.address ?? null,
      },
    });
    if (wallet) {
      await tx.escrow.update({
        where: { id: escrow.id },
        data: { clientAddress: wallet.address },
      });
    }
  }

  await auditRecord(
    tx,
    {
      action: "escrow.created",
      entityType: "escrow",
      entityId: escrow.id,
      toState: "DRAFT",
      metadata: { escrowId: escrow.id },
    },
    ctx
  );

  return {
    id: escrow.id,
    status: escrow.status,
    totalWei: total.toString(),
    rail: escrow.rail,
    currency: escrow.currency,
    isTestnet: escrow.isTestnet,
    milestones: escrow.milestones.map((m) => ({
      id: m.id,
      index: m.index,
      title: m.title,
      amountWei: toMoneyString(m.amount),
      currency: m.currency,
      criteriaStructured: m.criteriaStructured,
    })),
  };
}

export async function listEscrows(
  ctx: Ctx,
  tx: Tx,
  filters: { scope?: string; status?: string; limit: number; cursor?: { c: string; i: string } | null }
) {
  const userId = ctx.actor.type === "USER" || ctx.actor.type === "API_KEY" ? ctx.actor.userId : null;
  const rows = await tx.escrow.findMany({
    where: {
      ...(userId
        ? {
            OR: [{ createdById: userId }, { participants: { some: { userId } } }],
          }
        : {}),
      ...(filters.status ? { status: filters.status as never } : {}),
      ...(filters.cursor
        ? {
            OR: [
              { createdAt: { lt: new Date(filters.cursor.c) } },
              { createdAt: new Date(filters.cursor.c), id: { lt: filters.cursor.i } },
            ],
          }
        : {}),
    },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take: filters.limit + 1,
    include: { milestones: { orderBy: { index: "asc" } }, participants: true },
  });

  const hasMore = rows.length > filters.limit;
  const items = hasMore ? rows.slice(0, filters.limit) : rows;
  const nextCursor = hasMore ? encodeCursor(items[items.length - 1]) : null;
  return {
    items: items.map((e) => ({
      id: e.id,
      title: e.title,
      status: e.status,
      totalWei: toMoneyString(e.totalAmount),
      rail: e.rail,
      currency: e.currency,
      isTestnet: e.isTestnet,
      providerEscrowRef: e.providerEscrowRef,
      milestoneCount: e.milestoneCount,
      createdAt: e.createdAt.toISOString(),
    })),
    nextCursor,
  };
}

export async function getEscrowDetail(ctx: Ctx, tx: Tx, escrowId: string) {
  const escrow = await tx.escrow.findUnique({
    where: { id: escrowId },
    include: {
      milestones: { orderBy: { index: "asc" } },
      participants: { include: { user: { select: { id: true, name: true, email: true } } } },
      deployment: true,
      chainIntents: { where: { status: { in: ["PREPARED", "SUBMITTED"] } } },
    },
  });
  if (!escrow) throw new ApiError("NOT_FOUND", "Escrow not found");
  void ctx;

  const explorerBase =
    escrow.chainId === 11155111 && escrow.contractAddress
      ? `https://sepolia.etherscan.io/address/${escrow.contractAddress}`
      : null;

  return {
    id: escrow.id,
    title: escrow.title,
    description: escrow.description,
    status: escrow.status,
    version: escrow.version,
    termsHash: escrow.termsHash,
    totalWei: toMoneyString(escrow.totalAmount),
    rail: escrow.rail,
    currency: escrow.currency,
    isTestnet: escrow.isTestnet,
    providerEscrowRef: escrow.providerEscrowRef,
    providerOrderStatus: escrow.providerOrderStatus,
    workWindowSec: escrow.workWindowSec,
    reviewWindowSec: escrow.reviewWindowSec,
    isOpenInvite: escrow.isOpenInvite,
    participantMismatch: escrow.participantMismatch,
    dr1FrozenWarning: escrow.deployment ? isDr1Deployment(escrow.deployment) : false,
    participants: escrow.participants.map((p) => ({
      role: p.role,
      userId: p.userId,
      name: p.user.name,
      walletAddress: p.walletAddress ? getAddress(p.walletAddress) : null,
      payoutBeneficiaryId: p.payoutBeneficiaryId,
    })),
    milestones: escrow.milestones.map((m) => ({
      id: m.id,
      index: m.index,
      title: m.title,
      description: m.description,
      amountWei: toMoneyString(m.amount),
      status: m.status,
      rejections: m.rejections,
      criteriaStructured: m.criteriaStructured,
      acceptanceCriteria: m.acceptanceCriteria,
      workDeadlineAt: m.workDeadlineAt?.toISOString() ?? null,
      reviewDeadlineAt: m.reviewDeadlineAt?.toISOString() ?? null,
    })),
    chain: {
      deploymentId: escrow.deploymentId,
      chainId: escrow.chainId,
      contractAddress: escrow.contractAddress ? getAddress(escrow.contractAddress) : null,
      chainEscrowId: escrow.onChainEscrowId ? toMoneyString(escrow.onChainEscrowId) : null,
      status: escrow.onChainStatus,
      currentIndex: escrow.onChainCurrentIndex,
      explorerUrl: explorerBase,
    },
    openIntents: escrow.chainIntents.map((i) => ({
      id: i.id,
      action: i.action,
      status: i.status,
      txHash: i.txHash,
    })),
  };
}

export async function inviteEscrowParticipant(
  ctx: Ctx,
  tx: Tx,
  escrowId: string,
  input: { role: "CLIENT" | "FREELANCER"; email?: string; name?: string }
) {
  const escrow = await tx.escrow.findUnique({ where: { id: escrowId } });
  if (!escrow) throw new ApiError("NOT_FOUND", "Escrow not found");

  const email = input.email?.trim().toLowerCase();
  if (input.role === "CLIENT" && !email) {
    throw new ApiError("INVALID_STATE", "Client email is required");
  }

  let provisioned: { provisioned: boolean; tempPassword: string | null } = {
    provisioned: false,
    tempPassword: null,
  };
  if (input.role === "CLIENT" && email) {
    const existing = await tx.user.findUnique({ where: { email } });
    if (!existing) {
      const tempPassword = `ML-${randomBytes(6).toString("base64url")}`;
      await tx.user.create({
        data: {
          email,
          name: input.name?.trim() || email.split("@")[0],
          passwordHash: hashPassword(tempPassword),
          accountRole: "CLIENT",
        },
      });
      provisioned = { provisioned: true, tempPassword };
    }
  }

  const inv = await createInvitation(ctx, tx, {
    purpose: input.role === "CLIENT" ? "ESCROW_CLIENT" : "ESCROW_FREELANCER",
    escrowId: escrow.id,
    email: email ?? null,
  });
  const token = inv.shareUrl.split("/invite/")[1] ?? "";

  let emailSent = false;
  if (email) {
    const credentialsBlock = provisioned.tempPassword
      ? `Login Email: ${email}\nTemporary Password: ${provisioned.tempPassword}\n`
      : `Login Email: ${email}\nPassword: Use your existing MilestoneLock password\n`;
    const body = [
      `You have been invited as ${input.role} on MilestoneLock for "${escrow.title}".`,
      "",
      `Invite Link: ${inv.shareUrl}`,
      credentialsBlock,
      "Next steps:",
      "1. Sign in at MilestoneLock using the email and password above.",
      "2. Open the invite link (or paste the invite token) to join the escrow.",
      "3. Review & accept the agreement terms, then complete your client setup and funding.",
      "",
      `This invitation expires at ${inv.expiresAt}.`,
    ].join("\n");

    if (process.env.EMAIL_SERVER) {
      try {
        const transport = nodemailer.createTransport(process.env.EMAIL_SERVER);
        await transport.sendMail({
          from: process.env.EMAIL_FROM ?? "noreply@milestonelock.local",
          to: email,
          subject: `MilestoneLock Invitation: ${escrow.title}`,
          text: body,
        });
        emailSent = true;
      } catch (err) {
        logger.warn({ err: err instanceof Error ? err.message : String(err), email }, "invitation.email_failed");
      }
    } else {
      logger.info(
        { email, role: input.role, escrowId: escrow.id, shareUrl: inv.shareUrl, provisioned: provisioned.provisioned },
        "invitation.email_skipped (EMAIL_SERVER not configured)"
      );
    }
  }

  return {
    ...inv,
    token,
    emailSent,
    clientProvisioned: provisioned.provisioned,
  };
}

export async function acceptEscrowTerms(
  ctx: Ctx,
  tx: Tx,
  escrowId: string,
  input: { termsHash?: Hex; version: number }
) {
  if (ctx.actor.type !== "USER") throw new ApiError("FORBIDDEN", "User session required");
  const escrow = await tx.escrow.findUnique({
    where: { id: escrowId },
    include: {
      milestones: { orderBy: { index: "asc" } },
      participants: true,
    },
  });
  if (!escrow) throw new ApiError("NOT_FOUND", "Escrow not found");
  if (escrow.status !== "DRAFT") {
    throw new ApiError("INVALID_STATE", "Escrow must be in DRAFT to accept terms");
  }

  const clientP = escrow.participants.find((p) => p.role === "CLIENT");
  const flP = escrow.participants.find((p) => p.role === "FREELANCER");
  if (!clientP || clientP.userId !== ctx.actor.userId) {
    throw new ApiError("FORBIDDEN", "Only the bound CLIENT participant can accept terms");
  }
  if (!escrow.isOpenInvite && !flP) {
    throw new ApiError("INVALID_STATE", "Named freelancer must accept the invite before funding");
  }

  const isProviderInr = escrow.rail === "PROVIDER_INR";
  if (isProviderInr) {
    if (flP && flP.userId === clientP.userId) {
      throw new ApiError("WALLET_MISMATCH", "Client and freelancer must be distinct accounts");
    }
    const parsedCriteria = escrow.milestones.map((m) =>
      AcceptanceCriterionSchema.array().parse(m.acceptanceCriteria)
    );
    const computedHash = computeTermsHash({
      escrowId: escrow.id,
      title: escrow.title,
      description: escrow.description,
      clientAddress: clientP.userId,
      freelancerAddress: flP?.userId ?? null,
      isOpenInvite: escrow.isOpenInvite,
      workWindowSec: escrow.workWindowSec,
      reviewWindowSec: escrow.reviewWindowSec,
      milestones: escrow.milestones.map((m, idx) => ({
        index: m.index,
        title: m.title,
        description: m.description,
        amountWei: toMoneyString(m.amount),
        acceptanceCriteria: parsedCriteria[idx],
      })),
    });
    if (input.termsHash && input.termsHash.toLowerCase() !== computedHash.toLowerCase()) {
      throw new ApiError("VALIDATION_FAILED", "termsHash does not match current terms");
    }

    const fingerprint = keccak256Canonical({
      rail: "PROVIDER_INR",
      escrowId: escrow.id,
      clientUserId: clientP.userId,
      freelancerUserId: flP?.userId ?? null,
      amountsPaise: escrow.milestones.map((m) => toMoneyString(m.amount)),
    });
    const policySnapshot = {
      rail: "PROVIDER_INR",
      provider: "cashfree",
      maxAutoReleasePaise: Number(process.env.AUTO_RESOLVE_MAX_PAISE ?? 500_000),
      version: 1,
      autoResolveEnabled: escrow.autoResolveEnabled,
    };

    await tx.$executeRaw`
      SELECT app_client_accept_terms(
        ${escrow.id}::uuid,
        ${input.version}::int,
        ${computedHash}::char(66),
        ${fingerprint}::char(66),
        ${JSON.stringify(policySnapshot)}::jsonb,
        NULL::uuid
      )
    `;

    await tx.payment.create({
      data: {
        deploymentId: null,
        escrowId: escrow.id,
        kind: "FUNDING",
        rail: "PROVIDER_INR",
        currency: "INR",
        isTestnet: escrow.isTestnet,
        amount: escrow.totalAmount,
        status: "CREATED",
      },
    });

    await auditRecord(
      tx,
      {
        action: "escrow.terms_accepted",
        entityType: "escrow",
        entityId: escrow.id,
        fromState: "DRAFT",
        toState: "AWAITING_FUNDING",
        metadata: { escrowId: escrow.id, termsHash: computedHash, rail: "PROVIDER_INR" },
      },
      ctx
    );

    return { status: "AWAITING_FUNDING", termsHash: computedHash, deploymentId: null, rail: "PROVIDER_INR" };
  }

  if (!clientP.walletAddress) {
    throw new ApiError("WALLET_NOT_LINKED", "Client wallet must be linked for EVM escrows");
  }
  if (flP && flP.walletAddress && flP.walletAddress.toLowerCase() === clientP.walletAddress.toLowerCase()) {
    throw new ApiError("WALLET_MISMATCH", "Client and freelancer wallets must differ");
  }

  const dep = await getDefaultDeployment(tx);
  const parsedCriteria = escrow.milestones.map((m) =>
    AcceptanceCriterionSchema.array().parse(m.acceptanceCriteria)
  );
  const computedHash = computeTermsHash({
    escrowId: escrow.id,
    title: escrow.title,
    description: escrow.description,
    clientAddress: clientP.walletAddress,
    freelancerAddress: flP?.walletAddress ?? null,
    isOpenInvite: escrow.isOpenInvite,
    workWindowSec: escrow.workWindowSec,
    reviewWindowSec: escrow.reviewWindowSec,
    milestones: escrow.milestones.map((m, idx) => ({
      index: m.index,
      title: m.title,
      description: m.description,
      amountWei: toMoneyString(m.amount),
      acceptanceCriteria: parsedCriteria[idx],
    })),
  });

  if (input.termsHash && input.termsHash.toLowerCase() !== computedHash.toLowerCase()) {
    throw new ApiError("VALIDATION_FAILED", "termsHash does not match current terms");
  }

  const fingerprint = computeFundingFingerprint({
    chainId: dep.chainId,
    contractAddress: getAddress(dep.address),
    clientAddress: getAddress(clientP.walletAddress),
    freelancerAddress: flP?.walletAddress
      ? getAddress(flP.walletAddress)
      : "0x0000000000000000000000000000000000000000",
    amountsWei: escrow.milestones.map((m) => BigInt(toMoneyString(m.amount))),
    workWindowSec: escrow.workWindowSec,
    reviewWindowSec: escrow.reviewWindowSec,
  });

  const maxPaise = Number(process.env.AUTO_RESOLVE_MAX_PAISE ?? 500_000);
  const inrRate = process.env.DEMO_INR_PER_ETH ?? "300000";
  const maxAutoReleaseWei = computeMaxAutoReleaseWei(maxPaise, inrRate).toString();
  const policySnapshot = {
    minConfidence: process.env.AUTO_RESOLVE_MIN_CONFIDENCE ?? "0.95",
    maxAutoReleasePaise: maxPaise,
    inrPerEthRate: inrRate,
    rateSource: "FIXED_DEMO",
    maxAutoReleaseWei,
    version: 1,
    autoResolveEnabled: escrow.autoResolveEnabled,
  };

  await tx.$executeRaw`
    SELECT app_client_accept_terms(
      ${escrow.id}::uuid,
      ${input.version}::int,
      ${computedHash}::char(66),
      ${fingerprint}::char(66),
      ${JSON.stringify(policySnapshot)}::jsonb,
      ${dep.id}::uuid
    )
  `;

  await tx.payment.create({
    data: {
      deploymentId: dep.id,
      escrowId: escrow.id,
      kind: "FUNDING",
      rail: escrow.rail,
      currency: escrow.currency,
      isTestnet: escrow.isTestnet,
      amount: escrow.totalAmount,
      status: "CREATED",
      payerAddress: clientP.walletAddress,
    },
  });

  await auditRecord(
    tx,
    {
      actorAddress: clientP.walletAddress,
      action: "escrow.terms_accepted",
      entityType: "escrow",
      entityId: escrow.id,
      fromState: "DRAFT",
      toState: "AWAITING_FUNDING",
      metadata: { escrowId: escrow.id, termsHash: computedHash },
    },
    ctx
  );

  return { status: "AWAITING_FUNDING", termsHash: computedHash, deploymentId: dep.id };
}

export async function discardEscrow(ctx: Ctx, tx: Tx, escrowId: string) {
  if (ctx.actor.type !== "USER") throw new ApiError("FORBIDDEN", "User session required");
  const escrow = await tx.escrow.findUnique({ where: { id: escrowId } });
  if (!escrow) throw new ApiError("NOT_FOUND", "Escrow not found");
  if (escrow.createdById !== ctx.actor.userId) {
    throw new ApiError("FORBIDDEN", "Only the escrow creator can discard a draft");
  }
  if (!["DRAFT", "AWAITING_FUNDING"].includes(escrow.status)) {
    throw new ApiError("INVALID_STATE", "Only DRAFT or AWAITING_FUNDING escrows can be discarded");
  }

  const submitted = await tx.chainIntent.findFirst({
    where: { escrowId: escrow.id, action: "CREATE_ESCROW", status: "SUBMITTED" },
  });
  if (submitted) {
    throw new ApiError("TX_PENDING", "Funding transaction already submitted");
  }

  await tx.escrow.update({
    where: { id: escrow.id },
    data: { status: "CANCELLED", fundingFingerprint: null, version: { increment: 1 } },
  });
  await tx.payment.updateMany({
    where: { escrowId: escrow.id, kind: "FUNDING", status: "CREATED" },
    data: { status: "FAILED", failureReason: "escrow_discarded", failedAt: new Date() },
  });
  await tx.invitation.updateMany({
    where: { escrowId: escrow.id, consumedAt: null, revokedAt: null },
    data: { revokedAt: new Date() },
  });

  await auditRecord(
    tx,
    {
      action: "escrow.discarded",
      entityType: "escrow",
      entityId: escrow.id,
      fromState: escrow.status,
      toState: "CANCELLED",
      metadata: { escrowId: escrow.id },
    },
    ctx
  );

  return { status: "CANCELLED" };
}

export async function prepareFundEscrow(
  ctx: Ctx,
  tx: Tx,
  escrowId: string,
  walletId: string
) {
  if (ctx.actor.type !== "USER") throw new ApiError("FORBIDDEN", "User session required");
  const escrow = await tx.escrow.findUnique({
    where: { id: escrowId },
    include: { milestones: { orderBy: { index: "asc" } }, participants: true },
  });
  if (!escrow) throw new ApiError("NOT_FOUND", "Escrow not found");
  if (escrow.status !== "AWAITING_FUNDING" || !escrow.deploymentId) {
    throw new ApiError("INVALID_STATE", "Escrow must be AWAITING_FUNDING");
  }
  const clientP = escrow.participants.find((p) => p.role === "CLIENT");
  const wallet = await tx.walletLink.findUnique({ where: { id: walletId } });
  if (!clientP || !wallet || wallet.userId !== ctx.actor.userId || wallet.address !== clientP.walletAddress) {
    throw new ApiError("WALLET_MISMATCH", "Wallet must match bound CLIENT wallet");
  }

  const flAddr: Address = escrow.freelancerAddress
    ? getAddress(escrow.freelancerAddress)
    : "0x0000000000000000000000000000000000000000";
  const amounts = escrow.milestones.map((m) => BigInt(toMoneyString(m.amount)));
  const total = BigInt(toMoneyString(escrow.totalAmount));

  return prepareUserTx(ctx, tx, {
    deploymentId: escrow.deploymentId,
    escrowId: escrow.id,
    walletAddress: getAddress(wallet.address),
    action: "CREATE_ESCROW",
    functionName: "createEscrow",
    args: [flAddr, amounts, BigInt(escrow.workWindowSec), BigInt(escrow.reviewWindowSec)],
    valueWei: total,
  });
}

export async function prepareEscrowAction(
  ctx: Ctx,
  tx: Tx,
  escrowId: string,
  action: "ACCEPT" | "CANCEL" | "CLAIM_REFUND",
  walletId: string
) {
  if (ctx.actor.type !== "USER") throw new ApiError("FORBIDDEN", "User session required");
  const escrow = await tx.escrow.findUnique({
    where: { id: escrowId },
    include: { participants: true, deployment: true },
  });
  if (!escrow || !escrow.deploymentId || escrow.onChainEscrowId === null) {
    throw new ApiError("INVALID_STATE", "Escrow is not deployed on-chain");
  }
  const wallet = await tx.walletLink.findUnique({ where: { id: walletId } });
  if (!wallet || wallet.userId !== ctx.actor.userId) {
    throw new ApiError("WALLET_MISMATCH", "Linked wallet not found");
  }

  const requiredRole = action === "ACCEPT" ? "FREELANCER" : "CLIENT";
  const p = escrow.participants.find((part) => part.role === requiredRole);
  if (p && p.walletAddress !== wallet.address) {
    throw new ApiError("WALLET_MISMATCH", `Wallet does not match bound ${requiredRole}`);
  }
  if (action === "ACCEPT" && !p && !escrow.isOpenInvite) {
    throw new ApiError("FORBIDDEN", "Only the bound freelancer can accept");
  }

  const chainId = BigInt(toMoneyString(escrow.onChainEscrowId));
  const fnMap = {
    ACCEPT: "accept",
    CANCEL: "cancel",
    CLAIM_REFUND: "claimRefund",
  } as const;

  return prepareUserTx(ctx, tx, {
    deploymentId: escrow.deploymentId,
    escrowId: escrow.id,
    walletAddress: getAddress(wallet.address),
    action,
    functionName: fnMap[action],
    args: [chainId],
  });
}

export async function createMilestoneSubmission(
  ctx: Ctx,
  tx: Tx,
  milestoneId: string,
  input: { notes?: string; evidenceVersionIds: string[] }
) {
  if (ctx.actor.type !== "USER") throw new ApiError("FORBIDDEN", "User session required");
  const userId = ctx.actor.userId;
  const ms = await tx.milestone.findUnique({
    where: { id: milestoneId },
    include: { escrow: { include: { participants: true } } },
  });
  if (!ms) throw new ApiError("NOT_FOUND", "Milestone not found");
  const fl = ms.escrow.participants.find((p) => p.role === "FREELANCER");
  if (!fl || fl.userId !== userId) {
    throw new ApiError("FORBIDDEN", "Only the escrow freelancer can create submissions");
  }
  if (!["IN_PROGRESS", "REVISION_REQUESTED"].includes(ms.status)) {
    throw new ApiError("INVALID_STATE", "Milestone is not in a submittable state");
  }
  if (ms.escrow.onChainEscrowId === null || !ms.escrow.chainId || !ms.escrow.contractAddress) {
    throw new ApiError("INVALID_STATE", "Escrow is not yet on-chain");
  }

  const versions = await tx.evidenceVersion.findMany({
    where: {
      id: { in: input.evidenceVersionIds },
      evidence: { milestoneId: ms.id },
    },
  });
  if (versions.length !== input.evidenceVersionIds.length || versions.length === 0) {
    throw new ApiError("VALIDATION_FAILED", "All evidenceVersionIds must belong to this milestone");
  }
  if (versions.some((v) => v.status !== "VERIFIED" || !v.sha256)) {
    throw new ApiError("EVIDENCE_NOT_VERIFIED", "Every evidence item must pass scan and reach VERIFIED");
  }

  const attempt = ms.rejections + 1;
  const criteria = AcceptanceCriterionSchema.array().parse(ms.acceptanceCriteria);
  const built = await buildSubmissionManifest({
    chainId: ms.escrow.chainId,
    contractAddress: getAddress(ms.escrow.contractAddress),
    onChainEscrowId: toMoneyString(ms.escrow.onChainEscrowId),
    milestoneIndex: ms.index,
    submissionAttempt: attempt,
    criteriaHash: computeCriteriaHash(criteria),
    items: versions.map((v) => ({
      evidenceVersionId: v.id,
      version: v.version,
      sha256: v.sha256!,
      sizeBytes: Number(v.sizeBytes ?? 0n),
      mime: v.detectedMime ?? v.declaredMime,
    })),
  });

  const sub = await tx.milestoneSubmission.upsert({
    where: { milestoneId_attempt: { milestoneId: ms.id, attempt } },
    create: {
      milestoneId: ms.id,
      attempt,
      submittedById: userId,
      status: "PREPARED",
      notes: input.notes ?? null,
      manifestCid: built.manifestCid,
      manifestSha256: built.manifestSha256,
      merkleRoot: built.merkleRoot,
    },
    update: {
      notes: input.notes ?? null,
      status: "PREPARED",
      manifestCid: built.manifestCid,
      manifestSha256: built.manifestSha256,
      merkleRoot: built.merkleRoot,
    },
  });

  await auditRecord(
    tx,
    {
      action: "submission.prepared",
      entityType: "milestone_submission",
      entityId: sub.id,
      toState: "PREPARED",
      metadata: { escrowId: ms.escrowId, milestoneId: ms.id, manifestCid: built.manifestCid },
    },
    ctx
  );

  return {
    submission: {
      id: sub.id,
      attempt: sub.attempt,
      manifestCid: sub.manifestCid,
      merkleRoot: sub.merkleRoot,
    },
  };
}

export async function prepareSubmitProof(
  ctx: Ctx,
  tx: Tx,
  milestoneId: string,
  input: { submissionId: string; walletId: string }
) {
  if (ctx.actor.type !== "USER") throw new ApiError("FORBIDDEN", "User session required");
  const userId = ctx.actor.userId;
  const ms = await tx.milestone.findUnique({
    where: { id: milestoneId },
    include: { escrow: { include: { participants: true } } },
  });
  if (!ms || !ms.escrow.deploymentId || ms.escrow.onChainEscrowId === null) {
    throw new ApiError("NOT_FOUND", "Milestone or deployment not found");
  }
  const fl = ms.escrow.participants.find((p) => p.role === "FREELANCER");
  const wallet = await tx.walletLink.findUnique({ where: { id: input.walletId } });
  if (!fl || fl.userId !== userId || !wallet || wallet.address !== fl.walletAddress) {
    throw new ApiError("WALLET_MISMATCH", "Wallet must match bound FREELANCER wallet");
  }

  const sub = await tx.milestoneSubmission.findUnique({ where: { id: input.submissionId } });
  if (!sub || sub.milestoneId !== ms.id || !sub.manifestCid) {
    throw new ApiError("NOT_FOUND", "Prepared submission not found");
  }

  const snap = await readEscrowSnapshot(
    { address: getAddress(ms.escrow.contractAddress!) },
    BigInt(toMoneyString(ms.escrow.onChainEscrowId))
  );
  const chainMs = snap.milestones[ms.index];
  if (
    snap.escrow.status !== EscrowStatusOn.Active ||
    snap.escrow.current !== ms.index ||
    chainMs.status !== MilestoneStatusOn.Pending
  ) {
    throw new ApiError("CHAIN_PRECONDITION_FAILED", "Milestone is not Pending on-chain");
  }
  const margin = BigInt(process.env.SUBMIT_SAFETY_MARGIN_SECONDS ?? 30);
  if (snap.blockTimestamp + margin > chainMs.deadline) {
    throw new ApiError("DEADLINE_TOO_CLOSE", "Submission deadline is too close or has passed");
  }

  return prepareUserTx(ctx, tx, {
    deploymentId: ms.escrow.deploymentId,
    escrowId: ms.escrowId,
    milestoneId: ms.id,
    walletAddress: getAddress(wallet.address),
    action: "SUBMIT_PROOF",
    functionName: "submitProof",
    args: [BigInt(toMoneyString(ms.escrow.onChainEscrowId)), sub.manifestCid],
    chainDeadlineUnix: Number(chainMs.deadline),
  });
}

export async function prepareClientDecision(
  ctx: Ctx,
  tx: Tx,
  milestoneId: string,
  mode: "APPROVE" | "REVISION" | "DISPUTE",
  input: { walletId: string; reasonCode?: string; reason?: string }
) {
  if (ctx.actor.type !== "USER") throw new ApiError("FORBIDDEN", "User session required");
  const userId = ctx.actor.userId;
  const ms = await tx.milestone.findUnique({
    where: { id: milestoneId },
    include: { escrow: { include: { participants: true, deployment: true } } },
  });
  if (!ms || !ms.escrow.deploymentId || !ms.escrow.deployment || ms.escrow.onChainEscrowId === null) {
    throw new ApiError("NOT_FOUND", "Milestone not found");
  }
  const cl = ms.escrow.participants.find((p) => p.role === "CLIENT");
  const wallet = await tx.walletLink.findUnique({ where: { id: input.walletId } });
  if (!cl || cl.userId !== userId || !wallet || wallet.address !== cl.walletAddress) {
    throw new ApiError("WALLET_MISMATCH", "Wallet must match bound CLIENT wallet");
  }

  if (mode === "DISPUTE" && isDr1Deployment(ms.escrow.deployment)) {
    throw new ApiError(
      "FEATURE_DISABLED",
      "A second rejection freezes this milestone on legacy contract 0xb68B...; dispute preparation is disabled."
    );
  }

  const snap = await readEscrowSnapshot(
    ms.escrow.deployment,
    BigInt(toMoneyString(ms.escrow.onChainEscrowId))
  );
  const chainMs = snap.milestones[ms.index];
  if (snap.escrow.current !== ms.index || chainMs.status !== MilestoneStatusOn.Submitted) {
    throw new ApiError("CHAIN_PRECONDITION_FAILED", "Milestone is not Submitted on-chain");
  }
  if (mode === "REVISION" && chainMs.rejections !== 0) {
    throw new ApiError("INVALID_STATE", "Only 1 revision is allowed; next rejection opens dispute");
  }
  if (mode === "DISPUTE" && chainMs.rejections !== 1) {
    throw new ApiError("INVALID_STATE", "First rejection must request a revision");
  }

  const chainEscrowId = BigInt(toMoneyString(ms.escrow.onChainEscrowId));
  if (mode === "APPROVE") {
    return prepareUserTx(ctx, tx, {
      deploymentId: ms.escrow.deploymentId,
      escrowId: ms.escrowId,
      milestoneId: ms.id,
      walletAddress: getAddress(wallet.address),
      action: "APPROVE",
      functionName: "approve",
      args: [chainEscrowId],
    });
  }

  const reasonRef = buildRejectionReasonRef(
    input.reasonCode ?? "REV_OTHER",
    input.reason ?? "Rejected"
  );
  await tx.milestoneSubmission.updateMany({
    where: { milestoneId: ms.id, attempt: chainMs.rejections + 1 },
    data: {
      rejectionCode: input.reasonCode ?? "REV_OTHER",
      rejectionReason: input.reason ?? "",
      rejectionReasonRef: reasonRef,
    },
  });

  return prepareUserTx(ctx, tx, {
    deploymentId: ms.escrow.deploymentId,
    escrowId: ms.escrowId,
    milestoneId: ms.id,
    walletAddress: getAddress(wallet.address),
    action: "REJECT",
    functionName: "reject",
    args: [chainEscrowId, reasonRef],
  });
}

export async function createClientObjection(
  ctx: Ctx,
  tx: Tx,
  milestoneId: string,
  reason: string
) {
  if (ctx.actor.type !== "USER") throw new ApiError("FORBIDDEN", "User session required");
  const userId = ctx.actor.userId;
  const ms = await tx.milestone.findUnique({
    where: { id: milestoneId },
    include: { escrow: { include: { participants: true } } },
  });
  if (!ms) throw new ApiError("NOT_FOUND", "Milestone not found");
  const cl = ms.escrow.participants.find((p) => p.role === "CLIENT");
  if (!cl || cl.userId !== userId) {
    throw new ApiError("FORBIDDEN", "Only the CLIENT can file an objection");
  }
  if (ms.status !== "SUBMITTED") {
    throw new ApiError("INVALID_STATE", "Objections apply only while milestone is SUBMITTED");
  }
  const sub = await tx.milestoneSubmission.findFirst({
    where: { milestoneId: ms.id },
    orderBy: { attempt: "desc" },
  });
  if (!sub) throw new ApiError("INVALID_STATE", "No submission found");

  const objection = await tx.clientObjection.create({
    data: {
      milestoneId: ms.id,
      submissionId: sub.id,
      userId,
      reason,
    },
  });

  await auditRecord(
    tx,
    {
      action: "milestone.client_objection",
      entityType: "client_objection",
      entityId: objection.id,
      reason,
      metadata: { escrowId: ms.escrowId, milestoneId: ms.id },
    },
    ctx
  );

  return { objection };
}

export async function getEscrowTimeline(ctx: Ctx, tx: Tx, escrowId: string) {
  void ctx;
  const rows = await tx.$queryRaw<
    {
      occurred_at: Date;
      type: string;
      actor_type: string;
      from_state: string | null;
      to_state: string | null;
      reason: string | null;
      chain_tx_hash: string | null;
    }[]
  >`
    SELECT occurred_at, type, actor_type, from_state, to_state, reason, chain_tx_hash
      FROM escrow_timeline
     WHERE escrow_id = ${escrowId}::uuid
     ORDER BY occurred_at ASC
  `;
  return rows;
}

export async function getEscrowLiveChain(ctx: Ctx, tx: Tx, escrowId: string) {
  void ctx;
  const escrow = await tx.escrow.findUnique({ where: { id: escrowId } });
  if (!escrow || !escrow.deploymentId || escrow.onChainEscrowId === null) {
    throw new ApiError("NOT_FOUND", "Escrow not deployed on-chain");
  }
  const dep = await getDeploymentOrThrow(tx, escrow.deploymentId);
  const snap = await readEscrowSnapshot(
    dep,
    BigInt(toMoneyString(escrow.onChainEscrowId))
  );
  return JSON.parse(
    JSON.stringify(snap, (_k, v) => (typeof v === "bigint" ? v.toString() : v))
  );
}
