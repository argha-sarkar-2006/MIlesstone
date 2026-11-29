import type { Job } from "bullmq";
import { withSystem } from "../../src/shared/db/context";
import { CASE_RECORD_JOB, executeCaseRecord, executeRelayJob, monitorChainTx } from "../../src/modules/blockchain";
import { JOB_NAMES } from "../../src/shared/queue/names";

export async function processChainRelayJob(job: Job) {
  if (job.name === JOB_NAMES.TX_MONITOR) {
    await monitorChainTx(String(job.data.chainTxId), Number(job.data.attempt ?? 1));
    return;
  }

  if (job.name === CASE_RECORD_JOB) {
    return executeCaseRecord(String(job.data.recordId));
  }

  const dedupeKey = job.id ?? String(job.data._outboxId ?? job.name);

  if (job.name === JOB_NAMES.TX_CLAIM_REFUND) {
    return executeRelayJob({
      idempotencyKey: dedupeKey,
      deploymentId: String(job.data.deploymentId),
      purpose: "CLAIM_REFUND",
      functionName: "claimRefund",
      args: [BigInt(job.data.onChainEscrowId)],
      escrowId: job.data.escrowId,
      milestoneIndex: job.data.milestoneIndex,
      settlementInstructionId: job.data.settlementInstructionId,
      outboxEventId: job.data._outboxId,
    });
  }

  if (job.name === JOB_NAMES.TX_AUTO_RELEASE) {
    return executeRelayJob({
      idempotencyKey: dedupeKey,
      deploymentId: String(job.data.deploymentId),
      purpose: "AUTO_RELEASE",
      functionName: "autoRelease",
      args: [BigInt(job.data.onChainEscrowId), Boolean(job.data.aiPassed)],
      escrowId: job.data.escrowId,
      milestoneIndex: job.data.milestoneIndex,
      settlementInstructionId: job.data.settlementInstructionId,
      outboxEventId: job.data._outboxId,
    });
  }

  if (job.name === JOB_NAMES.TX_RECORD_AI_REVIEW) {
    const aiReview = job.data.aiReviewId
      ? await withSystem("relay.load_ai_review", (tx) =>
          tx.aIReview.findUnique({ where: { id: String(job.data.aiReviewId) } })
        )
      : null;

    if (aiReview && ["QUEUED", "RUNNING"].includes(aiReview.status)) {
      const timeoutMs = Number(process.env.AI_TIMEOUT_MS ?? 90_000);
      if (Date.now() - aiReview.queuedAt.getTime() < timeoutMs) {
        throw new Error("NegotiationOpen/WaitAI: waiting for AI review completion");
      }
      await withSystem("relay.timeout_ai_review", (tx) =>
        tx.aIReview.update({
          where: { id: aiReview.id },
          data: { status: "TIMED_OUT", error: "Timed out waiting for AI review", completedAt: new Date() },
        })
      );
    }

    const reportHash = aiReview?.reportHash ?? job.data.fallbackReportHash;
    return executeRelayJob({
      idempotencyKey: dedupeKey,
      deploymentId: String(job.data.deploymentId),
      purpose: "RECORD_AI_REVIEW",
      functionName: "recordAIReview",
      args: [BigInt(job.data.onChainEscrowId), reportHash, false],
      escrowId: job.data.escrowId,
      milestoneIndex: job.data.milestoneIndex,
      outboxEventId: job.data._outboxId,
    });
  }

  if (job.name === JOB_NAMES.TX_RESOLVE_DISPUTE) {
    const r = job.data.ruling as {
      escrowId: string;
      milestoneId: string;
      freelancerAmount: string;
      clientAmount: string;
      rulingHash: `0x${string}`;
      nonce: string;
      deadline: string;
      resolutionType: number;
    };
    return executeRelayJob({
      idempotencyKey: dedupeKey,
      deploymentId: String(job.data.deploymentId),
      purpose: "RESOLVE_DISPUTE",
      functionName: "resolveDispute",
      args: [
        {
          escrowId: BigInt(r.escrowId),
          milestoneId: BigInt(r.milestoneId),
          freelancerAmount: BigInt(r.freelancerAmount),
          clientAmount: BigInt(r.clientAmount),
          rulingHash: r.rulingHash,
          nonce: BigInt(r.nonce),
          deadline: BigInt(r.deadline),
          resolutionType: r.resolutionType,
        },
        job.data.arbiterSig,
        job.data.signerSig,
      ],
      escrowId: job.data.escrowId,
      milestoneIndex: job.data.milestoneIndex,
      settlementInstructionId: job.data.settlementInstructionId,
      outboxEventId: job.data._outboxId,
    });
  }

  if (job.name === JOB_NAMES.TX_ANCHOR_EVIDENCE) {
    return executeRelayJob({
      idempotencyKey: dedupeKey,
      deploymentId: String(job.data.deploymentId),
      purpose: "ANCHOR_EVIDENCE",
      functionName: "anchorEvidence",
      args: [BigInt(job.data.onChainEscrowId), BigInt(job.data.milestoneIndex), job.data.root],
      escrowId: job.data.escrowId,
      milestoneIndex: job.data.milestoneIndex,
      outboxEventId: job.data._outboxId,
    });
  }
}
