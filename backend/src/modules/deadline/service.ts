import { getAddress, type Address } from "viem";
import type { Deadline } from "@prisma/client";
import { withSystem, type Tx } from "../../shared/db/context";
import { AcceptanceCriterionSchema, OrgPolicySchema } from "../../shared/http/schemas";
import { keccak256Canonical } from "../../shared/canonical";
import { logger } from "../../shared/logger";
import { toDecimal, toMoneyString } from "../../shared/money";
import { enqueue } from "../../shared/outbox/enqueue";
import { DedupeKeys, JOB_NAMES, QUEUES } from "../../shared/queue/names";
import { addSeconds, toChainUnix } from "../../shared/time";
import { AIReviewOutputSchema, buildCanonicalAIReport } from "../ai-review";
import { insertAuditLog } from "../audit/repo";
import { isDr1Deployment, readEscrowSnapshot } from "../blockchain";
import { decideAutoRelease } from "../dispute";
import { buildSubmissionManifest, freezeEvidenceSnapshot } from "../evidence";
import {
  evaluateNegotiationEndGuard,
  evaluateReviewDeadlineGuard,
  evaluateWorkDeadlineGuard,
} from "./guards";

async function closeDeadline(
  tx: Tx,
  d: Deadline,
  status: "FIRED" | "SATISFIED" | "SUPERSEDED" | "CANCELLED",
  closeReason: string
) {
  await tx.deadline.update({
    where: { id: d.id },
    data: {
      status,
      ...(status === "FIRED" ? { firedAt: new Date() } : {}),
      closedAt: new Date(),
      closeReason,
    },
  });
}

async function rescheduleDeadline(tx: Tx, d: Deadline, delayMs: number) {
  const nextAttempt = d.fireAttempts + 1;
  const availableAt = new Date(Date.now() + delayMs);
  await tx.deadline.update({
    where: { id: d.id },
    data: { fireAttempts: nextAttempt },
  });
  await enqueue(
    tx,
    {
      aggregateType: "deadline",
      aggregateId: d.id,
      eventType: "deadline.fire",
      queue: QUEUES.DEADLINES,
      jobName: JOB_NAMES.DEADLINE_FIRE,
      dedupeKey: DedupeKeys.deadlineFire(d.id, nextAttempt),
      payload: { deadlineId: d.id },
      availableAt,
    },
    { requestId: `dl_${d.id}`, actorType: "SYSTEM", actorId: "SYSTEM:deadlines.reschedule" }
  );
}

export async function fireDeadline(deadlineId: string): Promise<void> {
  await withSystem("deadlines.fire", async (tx) => {
    // Lock the row, then load it through Prisma: a raw `SELECT *` returns snake_case columns
    // (act_at, escrow_id, ...), so fields like `d.actAt` were undefined and every fire crashed.
    await tx.$queryRaw`SELECT id FROM deadline WHERE id = ${deadlineId}::uuid FOR UPDATE`;
    const d = await tx.deadline.findUnique({ where: { id: deadlineId } });
    if (!d || !["PENDING", "REMINDED"].includes(d.status)) return;

    const lagSec = (Date.now() - d.actAt.getTime()) / 1000;
    if (lagSec > 60) {
      logger.warn({ deadlineId: d.id, kind: d.kind, lagSec }, "deadline.lag > 60s");
    }

    const escrow = await tx.escrow.findUnique({
      where: { id: d.escrowId },
      include: { deployment: true },
    });
    if (!escrow) {
      await closeDeadline(tx, d, "CANCELLED", "missing_escrow");
      return;
    }

    const meta = {
      requestId: `dl_${d.id}`,
      actorType: "SYSTEM",
      actorId: `SYSTEM:deadlines.${d.kind}`,
    };

    if (d.kind === "WORK_DEADLINE") {
      if (!escrow.deployment || escrow.onChainEscrowId === null || !d.milestoneId) {
        await closeDeadline(tx, d, "CANCELLED", "not_on_chain");
        return;
      }
      const ms = await tx.milestone.findUnique({ where: { id: d.milestoneId } });
      if (!ms) return;
      const snap = await readEscrowSnapshot(
        escrow.deployment,
        BigInt(toMoneyString(escrow.onChainEscrowId))
      );
      const verdict = evaluateWorkDeadlineGuard({
        milestoneIndex: ms.index,
        expectedChainDeadline: BigInt(toMoneyString(d.chainValue ?? 0n)),
        gracePeriodSec: escrow.deployment.gracePeriodSec,
        snap,
      });
      if (verdict === "SATISFIED" || verdict === "SUPERSEDED") {
        await closeDeadline(tx, d, verdict, `guard_${verdict.toLowerCase()}`);
        return;
      }
      if (verdict === "TOO_EARLY" || verdict === "PAUSED_HOLD") {
        await rescheduleDeadline(tx, d, verdict === "PAUSED_HOLD" ? 60_000 : 15_000);
        return;
      }

      const remaining = snap.milestones
        .slice(ms.index)
        .filter((m) => m.status === 0)
        .reduce((acc, m) => acc + m.amount, 0n);

      const existingInstr = await tx.settlementInstruction.findFirst({
        where: { milestoneId: ms.id, liveKey: ms.id },
      });
      if (!existingInstr) {
        const instr = await tx.settlementInstruction.create({
          data: {
            escrowId: escrow.id,
            milestoneId: ms.id,
            type: "FREELANCER_SILENCE_REFUND",
            source: "BACKEND_INITIATED",
            status: "AUTHORIZED",
            rail: escrow.rail,
            currency: escrow.currency,
            frozenAmount: toDecimal(remaining),
            freelancerAmount: toDecimal(0n),
            clientAmount: toDecimal(remaining),
            liveKey: ms.id,
            createdByType: "SYSTEM",
            createdById: "SYSTEM:deadlines.WORK_DEADLINE",
            authorizedAt: new Date(),
          },
        });
        await enqueue(
          tx,
          {
            aggregateType: "settlement_instruction",
            aggregateId: instr.id,
            eventType: "tx.claimRefund",
            queue: QUEUES.CHAIN_RELAY_AUTOMATION,
            jobName: JOB_NAMES.TX_CLAIM_REFUND,
            dedupeKey: DedupeKeys.claimRefund(escrow.id, ms.index, toMoneyString(d.chainValue ?? 0n)),
            payload: {
              deploymentId: escrow.deployment.id,
              escrowId: escrow.id,
              onChainEscrowId: toMoneyString(escrow.onChainEscrowId),
              milestoneIndex: ms.index,
              settlementInstructionId: instr.id,
            },
          },
          meta
        );
      }
      await closeDeadline(tx, d, "FIRED", "claim_refund_queued");
      return;
    }

    if (d.kind === "REVIEW_DEADLINE" || d.kind === "CLIENT_SILENCE_ESCALATION") {
      if (!escrow.deployment || escrow.onChainEscrowId === null || !d.milestoneId) {
        await closeDeadline(tx, d, "CANCELLED", "not_on_chain");
        return;
      }
      const ms = await tx.milestone.findUnique({ where: { id: d.milestoneId } });
      if (!ms) return;
      const snap = await readEscrowSnapshot(
        escrow.deployment,
        BigInt(toMoneyString(escrow.onChainEscrowId))
      );
      const expectedReviewDl = ms.reviewDeadlineAt
        ? toChainUnix(ms.reviewDeadlineAt)
        : BigInt(toMoneyString(d.chainValue ?? 0n));
      const verdict = evaluateReviewDeadlineGuard({
        milestoneIndex: ms.index,
        expectedReviewDeadline: expectedReviewDl,
        unpausedAt: escrow.deployment.unpausedAt,
        pauseGraceSeconds: Number(process.env.PAUSE_GRACE_SECONDS ?? 120),
        snap,
      });
      if (verdict === "SATISFIED" || verdict === "SUPERSEDED") {
        await closeDeadline(tx, d, verdict, `guard_${verdict.toLowerCase()}`);
        return;
      }
      if (verdict === "TOO_EARLY" || verdict === "PAUSED_HOLD") {
        await rescheduleDeadline(tx, d, verdict === "PAUSED_HOLD" ? 60_000 : 15_000);
        return;
      }

      if (d.kind === "REVIEW_DEADLINE") {
        const sub = await tx.milestoneSubmission.findFirst({
          where: { milestoneId: ms.id },
          orderBy: { attempt: "desc" },
        });
        const aiReview = await tx.aIReview.findFirst({
          where: { milestoneId: ms.id, purpose: "CLIENT_SILENCE_CHECK" },
          orderBy: { attempt: "desc" },
        });
        const aiTimeoutMs = Number(process.env.AI_TIMEOUT_MS ?? 90_000);
        if (
          aiReview &&
          ["QUEUED", "RUNNING"].includes(aiReview.status) &&
          Date.now() - aiReview.queuedAt.getTime() < aiTimeoutMs
        ) {
          await rescheduleDeadline(tx, d, 10_000);
          return;
        }
        if (aiReview && ["QUEUED", "RUNNING"].includes(aiReview.status)) {
          await tx.aIReview.update({
            where: { id: aiReview.id },
            data: { status: "TIMED_OUT", error: "AI review timed out before deadline", completedAt: new Date() },
          });
        }

        const objections = sub
          ? await tx.clientObjection.count({ where: { submissionId: sub.id } })
          : 0;
        const verifiedVersions = await tx.evidenceVersion.findMany({
          where: { status: "VERIFIED", evidence: { milestoneId: ms.id, disputeId: null } },
        });
        const criteria = AcceptanceCriterionSchema.array().parse(ms.acceptanceCriteria);
        const polSnap = OrgPolicySchema.parse(escrow.policySnapshot ?? {});

        let recomputedRoot: string | null = null;
        let recomputedCid: string | null = null;
        if (verifiedVersions.length > 0 && sub && escrow.chainId && escrow.contractAddress) {
          const built = await buildSubmissionManifest({
            chainId: escrow.chainId,
            contractAddress: getAddress(escrow.contractAddress) as Address,
            onChainEscrowId: toMoneyString(escrow.onChainEscrowId),
            milestoneIndex: ms.index,
            submissionAttempt: sub.attempt,
            criteriaHash: keccak256Canonical(criteria),
            items: verifiedVersions
              .filter((v) => v.sha256)
              .map((v) => ({
                evidenceVersionId: v.id,
                version: v.version,
                sha256: v.sha256!,
                sizeBytes: Number(v.sizeBytes ?? 0n),
                mime: v.detectedMime ?? v.declaredMime,
              })),
          }).catch(() => null);
          if (built) {
            recomputedRoot = built.merkleRoot;
            recomputedCid = built.manifestCid;
          }
        }

        const parsedAiOutput = aiReview?.rawOutput
          ? AIReviewOutputSchema.safeParse(aiReview.rawOutput)
          : null;

        const decision = decideAutoRelease({
          featureFlagGlobal: process.env.AUTO_RESOLVE_ENABLED === "true",
          escrow: {
            autoResolveEnabled: escrow.autoResolveEnabled,
            autoResolveConsentAt: escrow.autoResolveConsentAt,
            policySnapshot: polSnap,
          },
          chain: {
            milestoneStatus: "Submitted",
            latestTs: snap.blockTimestamp,
            reviewDeadline: snap.milestones[ms.index].reviewDeadline,
            proofCid: snap.milestones[ms.index].proofCid,
            milestoneAmountWei: snap.milestones[ms.index].amount,
          },
          objectionsSinceSubmission: objections,
          submission: {
            status: sub?.status ?? "DRAFT",
            manifestCid: sub?.manifestCid ?? null,
            merkleRoot: sub?.merkleRoot ?? null,
          },
          criteria,
          snapshotItems: verifiedVersions.map((v) => ({
            status: v.status,
            suspicious: v.suspicious,
            mime: v.detectedMime ?? v.declaredMime,
          })),
          recomputedRoot,
          manifestCidRecomputed: recomputedCid,
          review: aiReview
            ? {
                status: aiReview.status,
                requestedModel: aiReview.requestedModel,
                servedModel: aiReview.servedModel,
                output: parsedAiOutput?.success ? parsedAiOutput.data : null,
              }
            : null,
          counterEvidenceCount: 0,
          preScanSuspicious: verifiedVersions.some((v) => v.suspicious),
        });

        if (aiReview) {
          await tx.aIReview.update({
            where: { id: aiReview.id },
            data: { eligibility: decision.checks, autoEligible: decision.aiPassed },
          });
        }

        if (decision.aiPassed) {
          const existingInstr = await tx.settlementInstruction.findFirst({
            where: { milestoneId: ms.id, liveKey: ms.id },
          });
          if (!existingInstr) {
            const instr = await tx.settlementInstruction.create({
              data: {
                escrowId: escrow.id,
                milestoneId: ms.id,
                type: "OBJECTIVE_SILENCE",
                source: "BACKEND_INITIATED",
                status: "AUTHORIZED",
                rail: escrow.rail,
                currency: escrow.currency,
                frozenAmount: ms.amount,
                freelancerAmount: ms.amount,
                clientAmount: toDecimal(0n),
                liveKey: ms.id,
                createdByType: "SYSTEM",
                createdById: "SYSTEM:eligibility",
                authorizedAt: new Date(),
              },
            });
            await enqueue(
              tx,
              {
                aggregateType: "settlement_instruction",
                aggregateId: instr.id,
                eventType: "tx.autoRelease",
                queue: QUEUES.CHAIN_RELAY_AUTOMATION,
                jobName: JOB_NAMES.TX_AUTO_RELEASE,
                dedupeKey: DedupeKeys.autoRelease(escrow.id, ms.index, toMoneyString(d.chainValue ?? 0n)),
                payload: {
                  deploymentId: escrow.deployment.id,
                  escrowId: escrow.id,
                  onChainEscrowId: toMoneyString(escrow.onChainEscrowId),
                  milestoneIndex: ms.index,
                  aiPassed: true,
                  settlementInstructionId: instr.id,
                },
              },
              meta
            );
          }
          await closeDeadline(tx, d, "FIRED", "auto_release_passed");
          return;
        }

        const escDelaySec = Number(process.env.CLIENT_SILENCE_ESCALATION_SECONDS ?? 60);
        const escDue = addSeconds(new Date(), escDelaySec);
        const escDl = await tx.deadline.create({
          data: {
            kind: "CLIENT_SILENCE_ESCALATION",
            source: "POLICY",
            status: "PENDING",
            dedupeKey: `CLIENT_SILENCE_ESCALATION.${ms.id}.${d.id}`,
            escrowId: escrow.id,
            milestoneId: ms.id,
            startsAt: new Date(),
            dueAt: escDue,
            actAt: escDue,
          },
        });
        await enqueue(
          tx,
          {
            aggregateType: "deadline",
            aggregateId: escDl.id,
            eventType: "deadline.fire",
            queue: QUEUES.DEADLINES,
            jobName: JOB_NAMES.DEADLINE_FIRE,
            dedupeKey: DedupeKeys.deadlineFire(escDl.id, 1),
            payload: { deadlineId: escDl.id },
            availableAt: escDue,
          },
          meta
        );
        await closeDeadline(tx, d, "FIRED", "escalation_scheduled");
        return;
      }

      if (isDr1Deployment(escrow.deployment)) {
        await closeDeadline(tx, d, "FIRED", "DR-1");
        logger.warn({ escrowId: escrow.id, milestoneId: ms.id }, "dr1.blocked escalation");
        return;
      }
      await enqueue(
        tx,
        {
          aggregateType: "milestone",
          aggregateId: ms.id,
          eventType: "tx.autoRelease",
          queue: QUEUES.CHAIN_RELAY_AUTOMATION,
          jobName: JOB_NAMES.TX_AUTO_RELEASE,
          dedupeKey: DedupeKeys.autoRelease(escrow.id, ms.index, `${expectedReviewDl}_false`),
          payload: {
            deploymentId: escrow.deployment.id,
            escrowId: escrow.id,
            onChainEscrowId: toMoneyString(escrow.onChainEscrowId),
            milestoneIndex: ms.index,
            aiPassed: false,
          },
        },
        meta
      );
      await closeDeadline(tx, d, "FIRED", "auto_release_false_queued");
      return;
    }

    if (d.kind === "NEGOTIATION_END") {
      if (!escrow.deployment || escrow.onChainEscrowId === null || !d.disputeId || !d.milestoneId) {
        await closeDeadline(tx, d, "CANCELLED", "missing_refs");
        return;
      }
      const dispute = await tx.dispute.findUnique({ where: { id: d.disputeId } });
      if (!dispute) return;
      const snap = await readEscrowSnapshot(
        escrow.deployment,
        BigInt(toMoneyString(escrow.onChainEscrowId))
      );
      const verdict = evaluateNegotiationEndGuard({ milestoneIndex: dispute.milestoneIndex, snap });
      if (verdict === "SATISFIED" || verdict === "SUPERSEDED") {
        await closeDeadline(tx, d, verdict, `guard_${verdict.toLowerCase()}`);
        return;
      }
      if (verdict === "TOO_EARLY" || verdict === "PAUSED_HOLD") {
        await rescheduleDeadline(tx, d, verdict === "PAUSED_HOLD" ? 60_000 : 15_000);
        return;
      }

      if (isDr1Deployment(escrow.deployment)) {
        await closeDeadline(tx, d, "FIRED", "DR-1");
        logger.warn({ disputeId: dispute.id }, "dr1.blocked negotiation end");
        return;
      }

      await tx.disputeOffer.updateMany({
        where: { disputeId: dispute.id, status: "STANDING" },
        data: { status: "EXPIRED" },
      });
      const snapshot = await freezeEvidenceSnapshot(tx, {
        milestoneId: dispute.milestoneId,
        disputeId: dispute.id,
        purpose: "ARBITRATION",
        actorType: "SYSTEM",
        actorId: "SYSTEM:deadlines.NEGOTIATION_END",
      });
      await tx.dispute.update({
        where: { id: dispute.id },
        data: { status: "AI_REVIEW", version: { increment: 1 } },
      });
      const aiReview = await tx.aIReview.create({
        data: {
          milestoneId: dispute.milestoneId,
          disputeId: dispute.id,
          snapshotId: snapshot.id,
          purpose: "DISPUTE_ASSESSMENT",
          attempt: 1,
          status: "QUEUED",
          requestedModel: process.env.AI_MODEL ?? "claude-opus-4-5",
          promptVersion: process.env.AI_PROMPT_VERSION ?? "review-v1",
        },
      });
      await enqueue(
        tx,
        {
          aggregateType: "ai_review",
          aggregateId: aiReview.id,
          eventType: "ai.disputeReview",
          queue: QUEUES.AI_REVIEW,
          jobName: JOB_NAMES.AI_DISPUTE_REVIEW,
          dedupeKey: DedupeKeys.aiDisputeReview(aiReview.id),
          payload: { aiReviewId: aiReview.id },
        },
        meta
      );

      const { reportHash } = buildCanonicalAIReport({
        reviewId: aiReview.id,
        purpose: "DISPUTE_ASSESSMENT",
        chainId: escrow.chainId,
        contract: escrow.contractAddress,
        chainEscrowId: toMoneyString(escrow.onChainEscrowId),
        milestoneIndex: dispute.milestoneIndex,
        inputs: {
          criteriaHash: "0x" + "0".repeat(64),
          snapshotId: snapshot.id,
          merkleRoot: snapshot.merkleRoot,
          manifestCid: null,
          itemShas: [],
        },
        requestedModel: aiReview.requestedModel,
        servedModel: null,
        promptVersion: aiReview.promptVersion,
        promptHash: "",
        status: "QUEUED",
        output: null,
        createdAt: new Date().toISOString(),
      });
      await enqueue(
        tx,
        {
          aggregateType: "dispute",
          aggregateId: dispute.id,
          eventType: "tx.recordAIReview",
          queue: QUEUES.CHAIN_RELAY_AUTOMATION,
          jobName: JOB_NAMES.TX_RECORD_AI_REVIEW,
          dedupeKey: DedupeKeys.recordAIReview(escrow.id, dispute.milestoneIndex),
          payload: {
            deploymentId: escrow.deployment.id,
            escrowId: escrow.id,
            onChainEscrowId: toMoneyString(escrow.onChainEscrowId),
            milestoneIndex: dispute.milestoneIndex,
            aiReviewId: aiReview.id,
            fallbackReportHash: reportHash,
          },
          availableAt: new Date(Date.now() + 15_000),
        },
        meta
      );

      await closeDeadline(tx, d, "FIRED", "negotiation_ended");
      return;
    }

    if (d.kind === "EVIDENCE_WINDOW" && d.disputeId) {
      const dispute = await tx.dispute.findUnique({ where: { id: d.disputeId } });
      if (dispute && dispute.status === "EVIDENCE_COLLECTION") {
        await freezeEvidenceSnapshot(tx, {
          milestoneId: dispute.milestoneId,
          disputeId: dispute.id,
          purpose: "ARBITRATION",
          actorType: "SYSTEM",
          actorId: "SYSTEM:deadlines.EVIDENCE_WINDOW",
        });
        await tx.dispute.update({
          where: { id: dispute.id },
          data: { status: "ARBITER_QUEUE", version: { increment: 1 } },
        });
        await enqueue(
          tx,
          {
            aggregateType: "dispute",
            aggregateId: dispute.id,
            eventType: "dispute.escalated",
            queue: QUEUES.MAINTENANCE,
            jobName: JOB_NAMES.ARBITER_ASSIGN,
            dedupeKey: DedupeKeys.arbiterAssign(dispute.id, 1),
            payload: { disputeId: dispute.id, attempt: 1 },
          },
          meta
        );
      }
      await closeDeadline(tx, d, "FIRED", "evidence_window_closed");
      return;
    }

    if ((d.kind === "ARBITER_ACCEPT" || d.kind === "ARBITER_RULING") && d.subjectId) {
      const assign = await tx.arbiterAssignment.findUnique({ where: { id: d.subjectId } });
      const expectedStatus = d.kind === "ARBITER_ACCEPT" ? "OFFERED" : "ACCEPTED";
      if (assign && assign.status === expectedStatus) {
        await tx.arbiterAssignment.update({
          where: { id: assign.id },
          data: {
            status: "TIMED_OUT",
            activeKey: null,
            endedAt: new Date(),
            endReason: `${d.kind}_missed`,
          },
        });
        await tx.dispute.update({
          where: { id: assign.disputeId },
          data: { status: "ARBITER_QUEUE", version: { increment: 1 } },
        });
        await enqueue(
          tx,
          {
            aggregateType: "dispute",
            aggregateId: assign.disputeId,
            eventType: "dispute.escalated",
            queue: QUEUES.MAINTENANCE,
            jobName: JOB_NAMES.ARBITER_ASSIGN,
            dedupeKey: DedupeKeys.arbiterAssign(assign.disputeId, Math.floor(Date.now() / 1000)),
            payload: { disputeId: assign.disputeId, attempt: 2 },
          },
          meta
        );
      }
      await closeDeadline(tx, d, "FIRED", "arbiter_sla_missed");
      return;
    }

    if (d.kind === "SIGNER_PRIMARY" && d.subjectId) {
      const instr = await tx.settlementInstruction.findUnique({ where: { id: d.subjectId } });
      if (instr && instr.status === "PENDING_AUTHORIZATION" && instr.routedTier === "PRIMARY") {
        await tx.settlementInstruction.update({
          where: { id: instr.id },
          data: { routedTier: "BACKUP" },
        });
        const backupSla = Number(process.env.SIGNER_BACKUP_SLA_SECONDS ?? 120);
        const backupDue = addSeconds(new Date(), backupSla);
        const dlB = await tx.deadline.create({
          data: {
            kind: "SIGNER_BACKUP",
            source: "POLICY",
            status: "PENDING",
            dedupeKey: `SIGNER_BACKUP.${instr.id}.1`,
            escrowId: instr.escrowId,
            milestoneId: instr.milestoneId,
            disputeId: instr.disputeId,
            subjectId: instr.id,
            startsAt: new Date(),
            dueAt: backupDue,
            actAt: backupDue,
          },
        });
        await enqueue(
          tx,
          {
            aggregateType: "deadline",
            aggregateId: dlB.id,
            eventType: "deadline.fire",
            queue: QUEUES.DEADLINES,
            jobName: JOB_NAMES.DEADLINE_FIRE,
            dedupeKey: DedupeKeys.deadlineFire(dlB.id, 1),
            payload: { deadlineId: dlB.id },
            availableAt: backupDue,
          },
          meta
        );
      }
      await closeDeadline(tx, d, "FIRED", "routed_to_backup");
      return;
    }

    if (d.kind === "SIGNER_BACKUP" && d.subjectId) {
      const instr = await tx.settlementInstruction.findUnique({ where: { id: d.subjectId } });
      if (instr && instr.status === "PENDING_AUTHORIZATION") {
        logger.error({ instructionId: instr.id }, "signer.unavailable alert");
      }
      await closeDeadline(tx, d, "FIRED", "backup_sla_missed");
      return;
    }

    if (d.kind === "RULING_EXPIRY" && d.subjectId) {
      const instr = await tx.settlementInstruction.findUnique({ where: { id: d.subjectId } });
      if (instr && ["PENDING_AUTHORIZATION", "AUTHORIZED", "BLOCKED_CONTRACT"].includes(instr.status)) {
        await tx.settlementInstruction.update({
          where: { id: instr.id },
          data: { status: "EXPIRED", liveKey: null, failureReason: "ruling_expired" },
        });
        if (instr.decisionId) {
          await tx.arbitrationDecision.update({
            where: { id: instr.decisionId },
            data: { status: "EXPIRED", expiredAt: new Date() },
          });
        }
        await tx.milestone.update({
          where: { id: instr.milestoneId },
          data: { status: "DISPUTED", version: { increment: 1 } },
        });
        if (instr.disputeId) {
          await tx.dispute.update({
            where: { id: instr.disputeId },
            data: { status: "UNDER_REVIEW", version: { increment: 1 } },
          });
        }
      }
      await closeDeadline(tx, d, "FIRED", "ruling_expired");
      return;
    }

    await closeDeadline(tx, d, "FIRED", "handled");
    await insertAuditLog(tx, {
      actorType: "SYSTEM",
      actorId: "SYSTEM:deadlines.fire",
      action: `deadline.fired.${d.kind.toLowerCase()}`,
      entityType: "deadline",
      entityId: d.id,
      toState: "FIRED",
      metadata: { escrowId: d.escrowId },
    });
  });
}

export async function sweepOverdueDeadlines(): Promise<{ firedQueued: number; remindQueued: number }> {
  return withSystem("deadlines.sweep", async (tx) => {
    const overdue = await tx.$queryRaw<{ id: string; fire_attempts: number }[]>`
      SELECT id, fire_attempts FROM deadline
       WHERE status IN ('PENDING','REMINDED')
         AND act_at <= now() - interval '30 seconds'
       ORDER BY act_at ASC
       LIMIT 200
       FOR UPDATE SKIP LOCKED
    `;
    const meta = { requestId: "sweep", actorType: "SYSTEM", actorId: "SYSTEM:deadlines.sweep" };

    for (const row of overdue) {
      const nextAttempt = row.fire_attempts + 1;
      await tx.$executeRaw`UPDATE deadline SET fire_attempts = ${nextAttempt} WHERE id = ${row.id}::uuid`;
      await enqueue(
        tx,
        {
          aggregateType: "deadline",
          aggregateId: row.id,
          eventType: "deadline.fire",
          queue: QUEUES.DEADLINES,
          jobName: JOB_NAMES.DEADLINE_FIRE,
          dedupeKey: DedupeKeys.deadlineFire(row.id, nextAttempt),
          payload: { deadlineId: row.id },
        },
        meta
      );
    }

    const missedRemind = await tx.$queryRaw<{ id: string }[]>`
      SELECT id FROM deadline
       WHERE status = 'PENDING'
         AND remind_at IS NOT NULL
         AND remind_at <= now() - interval '30 seconds'
         AND reminded_at IS NULL
       ORDER BY remind_at ASC
       LIMIT 200
       FOR UPDATE SKIP LOCKED
    `;
    for (const row of missedRemind) {
      await enqueue(
        tx,
        {
          aggregateType: "deadline",
          aggregateId: row.id,
          eventType: "deadline.remind",
          queue: QUEUES.DEADLINES,
          jobName: JOB_NAMES.DEADLINE_REMIND,
          dedupeKey: DedupeKeys.deadlineRemind(row.id),
          payload: { deadlineId: row.id },
        },
        meta
      );
    }

    return { firedQueued: overdue.length, remindQueued: missedRemind.length };
  });
}
