import { randomUUID } from "node:crypto";
import type { ActorType, ContractDeployment, SnapshotPurpose } from "@prisma/client";
import type { Hex } from "viem";
import { evidenceRegistryAbi } from "../../generated/evidenceRegistry";
import { withSystemScope, type Ctx, type Tx } from "../../shared/db/context";
import { ApiError } from "../../shared/http/errors";
import { toMoneyString } from "../../shared/money";
import { enqueue } from "../../shared/outbox/enqueue";
import { DedupeKeys, JOB_NAMES, QUEUES } from "../../shared/queue/names";
import { record as auditRecord } from "../audit";
import { getPublicClient, registryAddress } from "../blockchain";
import { buildEvidenceMerkleTree, type ManifestEvidenceItem } from "./manifest";
import {
  createEvidenceDownloadUrl,
  createEvidencePresignedPost,
  getEvidenceBucket,
  headEvidenceObject,
} from "./storage";

/** frozen_by_id is a user UUID column; system actors ("SYSTEM:...") are recorded via frozenByType only. */
function frozenByUserId(actorId: string | null | undefined): string | null {
  return actorId && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(actorId) ? actorId : null;
}

export async function requestEvidenceUpload(
  ctx: Ctx,
  tx: Tx,
  input: {
    target: { milestoneId: string } | { disputeId: string };
    evidenceId?: string;
    filename: string;
    mime: string;
    size: number;
    sha256?: string;
  }
) {
  if (ctx.actor.type !== "USER") {
    throw new ApiError("FORBIDDEN", "User session required");
  }
  const userId = ctx.actor.userId;
  const maxBytes = Number(process.env.EVIDENCE_MAX_BYTES ?? 26_214_400);
  if (input.size <= 0 || input.size > maxBytes) {
    throw new ApiError("EVIDENCE_TOO_LARGE", `File size must be between 1 and ${maxBytes} bytes`);
  }
  const allowed = new Set(
    (
      process.env.EVIDENCE_ALLOWED_MIME ??
      "application/pdf,image/png,image/jpeg,image/webp,text/plain,text/markdown,application/json,text/csv,application/zip"
    ).split(",")
  );
  if (!allowed.has(input.mime)) {
    throw new ApiError("UNSUPPORTED_MEDIA_TYPE", `MIME type ${input.mime} is not allowed`);
  }

  let escrowId: string;
  let milestoneId: string | null = null;
  let disputeId: string | null = null;

  if ("milestoneId" in input.target) {
    const ms = await tx.milestone.findUnique({
      where: { id: input.target.milestoneId },
      include: { escrow: { include: { participants: true } } },
    });
    if (!ms) throw new ApiError("NOT_FOUND", "Milestone not found");
    const participant = ms.escrow.participants.find((p) => p.userId === userId);
    if (!participant || participant.role !== "FREELANCER") {
      throw new ApiError("FORBIDDEN", "Only the escrow freelancer can upload milestone deliverables");
    }
    if (!["IN_PROGRESS", "REVISION_REQUESTED"].includes(ms.status)) {
      throw new ApiError("INVALID_STATE", "Milestone is not accepting deliverable uploads");
    }
    escrowId = ms.escrowId;
    milestoneId = ms.id;
  } else {
    const dispute = await tx.dispute.findUnique({
      where: { id: input.target.disputeId },
      include: { escrow: { include: { participants: true } } },
    });
    if (!dispute) throw new ApiError("NOT_FOUND", "Dispute not found");
    const participant = dispute.escrow.participants.find((p) => p.userId === userId);
    if (!participant) {
      throw new ApiError("FORBIDDEN", "Only escrow parties can upload dispute evidence");
    }
    escrowId = dispute.escrowId;
    milestoneId = dispute.milestoneId;
    disputeId = dispute.id;
  }

  const evidence = input.evidenceId
    ? await tx.evidence.findUnique({ where: { id: input.evidenceId } })
    : await tx.evidence.create({
        data: {
          escrowId,
          milestoneId,
          disputeId,
          kind: "DELIVERABLE",
          title: input.filename,
          createdById: userId,
        },
      });
  if (!evidence) throw new ApiError("NOT_FOUND", "Evidence record not found");

  const nextVer = evidence.currentVersion + 1;
  const storageKey = `quarantine/${escrowId}/${evidence.id}/v${nextVer}/${randomUUID()}`;
  const isLate = Boolean(disputeId);

  const presigned = await createEvidencePresignedPost({
    key: storageKey,
    mime: input.mime,
    maxBytes,
    expiresSec: 600,
  });

  const version = await tx.evidenceVersion.create({
    data: {
      evidenceId: evidence.id,
      version: nextVer,
      status: "AWAITING_UPLOAD",
      uploadedById: userId,
      bucket: presigned.bucket,
      storageKey,
      originalFilename: input.filename,
      declaredMime: input.mime,
      sizeBytes: BigInt(input.size),
      sha256: input.sha256?.toLowerCase() ?? null,
      isLate,
    },
  });

  // RLS lets participants insert evidence but only `system` update it; the caller was verified as a
  // participant above, so bump the version counter under a scoped system write.
  await withSystemScope(tx, ctx, () =>
    tx.evidence.update({
      where: { id: evidence.id },
      data: { currentVersion: nextVer },
    })
  );

  return {
    evidenceId: evidence.id,
    versionId: version.id,
    version: nextVer,
    url: presigned.url,
    fields: presigned.fields,
    expiresAt: new Date(Date.now() + 600_000).toISOString(),
  };
}

export async function confirmEvidenceUpload(ctx: Ctx, tx: Tx, versionId: string) {
  if (ctx.actor.type !== "USER") {
    throw new ApiError("FORBIDDEN", "User session required");
  }
  const version = await tx.evidenceVersion.findUnique({ where: { id: versionId } });
  if (!version || version.uploadedById !== ctx.actor.userId) {
    throw new ApiError("NOT_FOUND", "Evidence version not found");
  }
  if (version.status !== "AWAITING_UPLOAD") {
    throw new ApiError("INVALID_STATE", `Cannot confirm upload from status ${version.status}`);
  }

  const maxBytes = Number(process.env.EVIDENCE_MAX_BYTES ?? 26_214_400);
  const head = await headEvidenceObject(version.bucket, version.storageKey).catch(() => null);
  if (!head || !head.ContentLength || head.ContentLength > maxBytes) {
    throw new ApiError("EVIDENCE_TOO_LARGE", "Uploaded object missing or exceeds max size");
  }

  const updated = await tx.evidenceVersion.update({
    where: { id: version.id },
    data: {
      status: "UPLOADED",
      sizeBytes: BigInt(head.ContentLength),
      uploadedAt: new Date(),
      confirmedAt: new Date(),
    },
  });

  await enqueue(
    tx,
    {
      aggregateType: "evidence_version",
      aggregateId: version.id,
      eventType: "evidence.uploaded",
      queue: QUEUES.EVIDENCE,
      jobName: JOB_NAMES.EVIDENCE_SCAN,
      dedupeKey: DedupeKeys.evidenceScan(version.id),
      payload: { versionId: version.id },
    },
    { requestId: ctx.requestId, actorType: ctx.actor.type, actorId: ctx.actor.userId }
  );

  return { versionId: updated.id, status: updated.status };
}

export async function getEvidenceVersionMetadata(ctx: Ctx, tx: Tx, versionId: string) {
  const version = await tx.evidenceVersion.findUnique({
    where: { id: versionId },
    include: {
      evidence: {
        include: {
          escrow: { include: { participants: true, deployment: true } },
          milestone: { select: { index: true, evidenceRoot: true } },
        },
      },
      uploadedBy: { select: { id: true, name: true, email: true } },
    },
  });
  if (!version) throw new ApiError("NOT_FOUND", "Evidence version not found");
  void ctx;

  const { escrow, milestone } = version.evidence;
  const onChainAnchoredRoot =
    escrow.deployment && escrow.onChainEscrowId !== null && milestone
      ? await readAnchoredEvidenceRoot(
          escrow.deployment,
          BigInt(toMoneyString(escrow.onChainEscrowId)),
          milestone.index
        )
      : null;

  return {
    id: version.id,
    evidenceId: version.evidenceId,
    version: version.version,
    status: version.status,
    sha256: version.sha256,
    mime: version.detectedMime ?? version.declaredMime,
    sizeBytes: version.sizeBytes?.toString() ?? null,
    suspicious: version.suspicious,
    uploadedBy: version.uploadedBy,
    createdAt: version.createdAt.toISOString(),
    // Milestone's latest anchored Merkle root: DB copy (from EvidenceAnchored) and the live
    // EvidenceRegistry.evidenceRoots(id, i) value (null if unregistered/unreadable).
    milestoneEvidenceRoot: milestone?.evidenceRoot ?? null,
    onChainAnchoredRoot,
  };
}

const ZERO_ROOT = ("0x" + "0".repeat(64)) as Hex;

/** EvidenceRegistry.evidenceRoots(id, milestoneIndex); null when no registry, nothing anchored, or RPC fails. */
async function readAnchoredEvidenceRoot(
  dep: ContractDeployment,
  onChainEscrowId: bigint,
  milestoneIndex: number
): Promise<Hex | null> {
  if (!dep.evidenceRegistryAddress) return null;
  try {
    const root = await getPublicClient().readContract({
      address: registryAddress(dep),
      abi: evidenceRegistryAbi,
      functionName: "evidenceRoots",
      args: [onChainEscrowId, BigInt(milestoneIndex)],
    });
    return root === ZERO_ROOT ? null : root;
  } catch {
    return null;
  }
}

export async function getEvidenceDownloadUrl(
  ctx: Ctx,
  tx: Tx,
  versionId: string,
  reason?: string
) {
  if (ctx.actor.type !== "USER") {
    throw new ApiError("FORBIDDEN", "User session required");
  }
  const userId = ctx.actor.userId;
  const version = await tx.evidenceVersion.findUnique({
    where: { id: versionId },
    include: {
      evidence: { include: { escrow: { include: { participants: true } } } },
    },
  });
  if (!version) throw new ApiError("NOT_FOUND", "Evidence version not found");

  if (version.status !== "VERIFIED") {
    throw new ApiError("EVIDENCE_NOT_VERIFIED", "Only VERIFIED evidence can be downloaded");
  }

  const isParty = version.evidence.escrow.participants.some((p) => p.userId === userId);
  const isBreakGlass = ctx.platformRoles.includes("SUPER_ADMIN") && Boolean(reason);

  let isAcceptedArbiter = false;
  if (version.evidence.disputeId && ctx.platformRoles.includes("ARBITER")) {
    const snapItem = await tx.evidenceSnapshotItem.findFirst({
      where: {
        evidenceVersionId: version.id,
        snapshot: {
          disputeId: version.evidence.disputeId,
          dispute: {
            assignments: {
              some: {
                arbiterUserId: userId,
                status: "ACCEPTED",
                conflictDeclaration: { hasConflict: false },
              },
            },
          },
        },
      },
    });
    isAcceptedArbiter = Boolean(snapItem);
  }

  if (!isParty && !isAcceptedArbiter && !isBreakGlass) {
    throw new ApiError("FORBIDDEN", "Not authorized to download this evidence");
  }

  const url = await createEvidenceDownloadUrl({
    bucket: version.bucket || getEvidenceBucket(),
    key: version.storageKey,
    filename: version.originalFilename,
    mime: version.detectedMime ?? version.declaredMime,
    expiresSec: 300,
  });

  await tx.evidenceAccessLog.create({
    data: {
      evidenceVersionId: version.id,
      userId,
      scope: ctx.scope,
      action: isBreakGlass ? "BREAK_GLASS" : "SIGNED_URL_ISSUED",
      reason: reason ?? null,
      requestId: ctx.requestId,
    },
  });

  return { url, expiresInSec: 300 };
}

export async function freezeEvidenceSnapshot(
  tx: Tx,
  params: {
    milestoneId: string;
    disputeId?: string | null;
    purpose: SnapshotPurpose;
    actorType: ActorType;
    actorId?: string | null;
    supersedesId?: string | null;
  }
) {
  const ms = await tx.milestone.findUnique({
    where: { id: params.milestoneId },
    include: { escrow: true },
  });
  if (!ms) throw new Error(`Milestone ${params.milestoneId} not found`);

  const latestExisting = await tx.evidenceSnapshot.findFirst({
    where: { milestoneId: ms.id, purpose: params.purpose },
    orderBy: { version: "desc" },
  });
  const nextVersion = (latestExisting?.version ?? 0) + 1;

  const versions = await tx.evidenceVersion.findMany({
    where: {
      status: "VERIFIED",
      evidence: {
        milestoneId: ms.id,
        ...(params.purpose === "AUTO_RELEASE_CHECK" ? { disputeId: null } : {}),
      },
    },
  });

  const items: ManifestEvidenceItem[] = versions
    .filter((v) => v.sha256)
    .map((v) => ({
      evidenceVersionId: v.id,
      version: v.version,
      sha256: v.sha256!,
      sizeBytes: Number(v.sizeBytes ?? 0n),
      mime: v.detectedMime ?? v.declaredMime,
    }));

  if (items.length === 0) {
    const emptyRoot = ("0x" + "0".repeat(64)) as `0x${string}`;
    return tx.evidenceSnapshot.create({
      data: {
        escrowId: ms.escrowId,
        milestoneId: ms.id,
        disputeId: params.disputeId ?? null,
        purpose: params.purpose,
        version: nextVersion,
        supersedesId: params.supersedesId ?? latestExisting?.id ?? null,
        merkleRoot: emptyRoot,
        itemCount: 0,
        frozenByType: params.actorType,
        frozenById: frozenByUserId(params.actorId),
      },
    });
  }

  const { root, leaves } = buildEvidenceMerkleTree(items);
  const snapshot = await tx.evidenceSnapshot.create({
    data: {
      escrowId: ms.escrowId,
      milestoneId: ms.id,
      disputeId: params.disputeId ?? null,
      purpose: params.purpose,
      version: nextVersion,
      supersedesId: params.supersedesId ?? latestExisting?.id ?? null,
      merkleRoot: root,
      itemCount: leaves.length,
      frozenByType: params.actorType,
      frozenById: frozenByUserId(params.actorId),
      items: {
        create: leaves.map((l) => ({
          evidenceVersionId: l.evidenceVersionId,
          leafIndex: l.leafIndex,
          sha256: l.sha256,
        })),
      },
    },
  });

  if (ms.escrow.deploymentId && ms.escrow.onChainEscrowId !== null) {
    await enqueue(
      tx,
      {
        aggregateType: "evidence_snapshot",
        aggregateId: snapshot.id,
        eventType: "tx.anchorEvidence",
        queue: QUEUES.CHAIN_RELAY_EVIDENCE,
        jobName: JOB_NAMES.TX_ANCHOR_EVIDENCE,
        dedupeKey: DedupeKeys.anchorEvidence(ms.escrowId, ms.index, root),
        payload: {
          deploymentId: ms.escrow.deploymentId,
          escrowId: ms.escrowId,
          onChainEscrowId: toMoneyString(ms.escrow.onChainEscrowId),
          milestoneIndex: ms.index,
          root,
        },
      },
      { requestId: `snap_${snapshot.id}`, actorType: params.actorType, actorId: params.actorId }
    );
  }

  await auditRecord(tx, {
    actorType: params.actorType,
    actorId: params.actorId ?? null,
    action: "evidence.snapshot.frozen",
    entityType: "evidence_snapshot",
    entityId: snapshot.id,
    toState: params.purpose,
    metadata: { escrowId: ms.escrowId, milestoneId: ms.id, merkleRoot: root },
  });

  return snapshot;
}
