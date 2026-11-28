import type { InvitationPurpose } from "@prisma/client";
import { getAddress } from "viem";
import type { Ctx, Tx } from "../../shared/db/context";
import { sha256Bytes } from "../../shared/canonical";
import { ApiError } from "../../shared/http/errors";
import { newInviteToken } from "../../shared/ids";
import { toMoneyString } from "../../shared/money";
import { enqueue } from "../../shared/outbox/enqueue";
import { DedupeKeys, JOB_NAMES, QUEUES } from "../../shared/queue/names";
import { addSeconds } from "../../shared/time";
import { record as auditRecord } from "../audit";
import { readEscrowSnapshot } from "../blockchain";

export async function createInvitation(
  ctx: Ctx,
  tx: Tx,
  params: {
    purpose: InvitationPurpose;
    escrowId?: string | null;
    email?: string | null;
  }
) {
  const token = newInviteToken();
  const tokenHash = sha256Bytes(token);
  const ttlSec = Number(process.env.INVITE_TTL_SECONDS ?? 1800);
  const expiresAt = addSeconds(new Date(), ttlSec);
  const actorUserId = ctx.actor.type === "USER" ? ctx.actor.userId : null;
  if (!actorUserId) throw new ApiError("FORBIDDEN", "User session required");

  if (params.escrowId) {
    await tx.invitation.updateMany({
      where: {
        escrowId: params.escrowId,
        purpose: params.purpose,
        consumedAt: null,
        revokedAt: null,
      },
      data: { revokedAt: new Date(), revokedById: actorUserId },
    });
  }

  const inv = await tx.invitation.create({
    data: {
      purpose: params.purpose,
      escrowId: params.escrowId ?? null,
      email: params.email?.toLowerCase() ?? null,
      tokenHash,
      expiresAt,
      createdById: actorUserId,
    },
  });

  if (params.escrowId) {
    const dl = await tx.deadline.create({
      data: {
        kind: "INVITATION_EXPIRY",
        source: "POLICY",
        status: "PENDING",
        dedupeKey: `INVITATION_EXPIRY.${inv.id}.1`,
        escrowId: params.escrowId,
        subjectId: inv.id,
        startsAt: new Date(),
        dueAt: expiresAt,
        actAt: expiresAt,
      },
    });
    await enqueue(
      tx,
      {
        aggregateType: "deadline",
        aggregateId: dl.id,
        eventType: "deadline.fire",
        queue: QUEUES.DEADLINES,
        jobName: JOB_NAMES.DEADLINE_FIRE,
        dedupeKey: DedupeKeys.deadlineFire(dl.id, 1),
        payload: { deadlineId: dl.id },
        availableAt: expiresAt,
      },
      { requestId: ctx.requestId, actorType: ctx.actor.type, actorId: actorUserId }
    );
  }

  const appUrl = process.env.APP_URL ?? "http://localhost:3000";
  await auditRecord(
    tx,
    {
      action: "invitation.created",
      entityType: "invitation",
      entityId: inv.id,
      toState: "PENDING",
      metadata: {
        purpose: params.purpose,
        ...(params.escrowId ? { escrowId: params.escrowId } : {}),
      },
    },
    ctx
  );

  return {
    invitationId: inv.id,
    shareUrl: `${appUrl}/invite/${token}`,
    expiresAt: expiresAt.toISOString(),
  };
}

export async function previewInvitation(tx: Tx, rawToken: string) {
  const tokenHash = sha256Bytes(rawToken);
  const inv = await tx.invitation.findUnique({
    where: { tokenHash },
    include: {
      escrow: {
        select: {
          id: true,
          title: true,
          milestoneCount: true,
          totalAmount: true,
          isTestnet: true,
          rail: true,
          currency: true,
          onChainEscrowId: true,
          contractAddress: true,
        },
      },
    },
  });
  if (!inv || inv.revokedAt) {
    throw new ApiError("NOT_FOUND", "Invitation not found");
  }
  if (inv.consumedAt) {
    throw new ApiError("INVITATION_USED", "Invitation has already been accepted");
  }
  if (inv.expiresAt <= new Date()) {
    throw new ApiError("INVITATION_EXPIRED", "Invitation has expired");
  }

  let lockedOnChain = false;
  if (inv.escrow?.onChainEscrowId && inv.escrow.contractAddress) {
    const snap = await readEscrowSnapshot(
      { address: getAddress(inv.escrow.contractAddress) },
      BigInt(toMoneyString(inv.escrow.onChainEscrowId))
    ).catch(() => null);
    lockedOnChain = snap !== null && snap.escrow.total > 0n;
  }

  return {
    purpose: inv.purpose,
    escrowTitle: inv.escrow?.title ?? null,
    milestoneCount: inv.escrow?.milestoneCount ?? null,
    totalWei: inv.escrow ? toMoneyString(inv.escrow.totalAmount) : null,
    rail: inv.escrow?.rail ?? null,
    isTestnet: inv.escrow?.isTestnet ?? true,
    lockedOnChain,
    expiresAt: inv.expiresAt.toISOString(),
  };
}

export async function acceptInvitation(
  ctx: Ctx,
  tx: Tx,
  rawToken: string,
  walletId?: string
) {
  if (ctx.actor.type !== "USER") {
    throw new ApiError("AUTH_REQUIRED", "Sign in before accepting an invitation");
  }
  const user = await tx.user.findUnique({
    where: { id: ctx.actor.userId },
    include: { walletLinks: true },
  });
  if (!user) throw new ApiError("AUTH_REQUIRED", "User not found");

  const tokenHash = sha256Bytes(rawToken);
  const now = new Date();

  const updated = await tx.$queryRaw<{
    id: string;
    purpose: InvitationPurpose;
    escrow_id: string | null;
    email: string | null;
  }[]>`
    UPDATE invitation
       SET consumed_at = ${now}, consumed_by_user_id = ${ctx.actor.userId}::uuid
     WHERE token_hash = ${tokenHash}
       AND consumed_at IS NULL
       AND revoked_at IS NULL
       AND expires_at > ${now}
    RETURNING id, purpose, escrow_id, email
  `;

  if (updated.length === 0) {
    const existing = await tx.invitation.findUnique({ where: { tokenHash } });
    if (!existing) throw new ApiError("NOT_FOUND", "Invitation not found");
    if (existing.consumedAt) throw new ApiError("INVITATION_USED", "Invitation already used");
    if (existing.expiresAt <= now) throw new ApiError("INVITATION_EXPIRED", "Invitation expired");
    throw new ApiError("NOT_FOUND", "Invitation unavailable");
  }

  const inv = updated[0];
  if (inv.email && user.email?.toLowerCase() !== inv.email.toLowerCase()) {
    throw new ApiError("FORBIDDEN", "Signed-in email does not match invitation email");
  }

  if (inv.purpose === "ESCROW_CLIENT" || inv.purpose === "ESCROW_FREELANCER") {
    if (!inv.escrow_id) throw new ApiError("INVALID_STATE", "Escrow invitation missing escrowId");
    const escrow = await tx.escrow.findUnique({ where: { id: inv.escrow_id } });
    if (!escrow) throw new ApiError("NOT_FOUND", "Escrow not found");
    const isProviderInr = escrow.rail === "PROVIDER_INR";

    const wallet = isProviderInr
      ? null
      : walletId
      ? user.walletLinks.find((w) => w.id === walletId)
      : user.walletLinks[0];
    if (!isProviderInr && !wallet) {
      throw new ApiError("WALLET_NOT_LINKED", "Link an Ethereum wallet via SIWE before accepting");
    }

    const role = inv.purpose === "ESCROW_CLIENT" ? "CLIENT" : "FREELANCER";
    const otherRole = role === "CLIENT" ? "FREELANCER" : "CLIENT";
    const otherParticipant = await tx.escrowParticipant.findUnique({
      where: { escrowId_role: { escrowId: inv.escrow_id, role: otherRole } },
    });
    if (otherParticipant && otherParticipant.userId === ctx.actor.userId) {
      throw new ApiError("WALLET_MISMATCH", "Client and freelancer must be distinct user accounts");
    }
    if (
      !isProviderInr &&
      wallet &&
      otherParticipant?.walletAddress &&
      otherParticipant.walletAddress.toLowerCase() === wallet.address.toLowerCase()
    ) {
      throw new ApiError(
        "WALLET_MISMATCH",
        "Client and freelancer wallets must be distinct addresses"
      );
    }

    const ben =
      isProviderInr && role === "FREELANCER"
        ? await tx.providerBeneficiary.findUnique({ where: { userId: ctx.actor.userId } })
        : null;

    const participant = await tx.escrowParticipant.upsert({
      where: { escrowId_role: { escrowId: inv.escrow_id, role } },
      create: {
        escrowId: inv.escrow_id,
        userId: ctx.actor.userId,
        role,
        walletAddress: wallet ? wallet.address.toLowerCase() : null,
        payoutBeneficiaryId: ben?.cashfreeBeneficiaryId ?? null,
        invitationId: inv.id,
      },
      update: {
        userId: ctx.actor.userId,
        walletAddress: wallet ? wallet.address.toLowerCase() : null,
        payoutBeneficiaryId: ben?.cashfreeBeneficiaryId ?? null,
        invitationId: inv.id,
      },
    });

    if (wallet) {
      if (role === "FREELANCER") {
        await tx.escrow.update({
          where: { id: inv.escrow_id },
          data: { freelancerAddress: wallet.address.toLowerCase() },
        });
      } else {
        await tx.escrow.update({
          where: { id: inv.escrow_id },
          data: { clientAddress: wallet.address.toLowerCase() },
        });
      }
    }

    await tx.deadline.updateMany({
      where: { subjectId: inv.id, kind: "INVITATION_EXPIRY", status: { in: ["PENDING", "REMINDED"] } },
      data: { status: "SATISFIED", closedAt: now, closeReason: "invitation_accepted" },
    });

    await auditRecord(
      tx,
      {
        actorAddress: wallet?.address ?? user.email ?? undefined,
        action: "invitation.accepted",
        entityType: "invitation",
        entityId: inv.id,
        toState: "CONSUMED",
        metadata: { escrowId: inv.escrow_id, role, rail: escrow.rail },
      },
      ctx
    );

    return {
      participant,
      nextAction: role === "FREELANCER" ? "WAIT_FOR_FUNDING_OR_ACCEPT" : "ACCEPT_TERMS_AND_FUND",
    };
  }

  await auditRecord(
    tx,
    {
      action: "invitation.accepted",
      entityType: "invitation",
      entityId: inv.id,
      toState: "CONSUMED",
    },
    ctx
  );
  return { accepted: true };
}
