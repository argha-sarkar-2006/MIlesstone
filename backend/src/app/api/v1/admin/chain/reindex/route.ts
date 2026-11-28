import { z } from "zod";
import { route } from "@/shared/http/route";
import { enqueue } from "@/shared/outbox/enqueue";
import { JOB_NAMES, QUEUES } from "@/shared/queue/names";
import { record as auditRecord } from "@/modules/audit";

const Input = z.object({
  deploymentId: z.string().uuid(),
  fromBlock: z.coerce.bigint().nonnegative(),
  reason: z.string().min(1).max(500),
});

export const POST = route(
  { auth: "session", org: "none", scope: "platform_admin", requirePlatformRole: "SUPER_ADMIN", idempotent: true, rateLimit: "write", input: Input },
  async ({ ctx, tx, input }) => {
    await tx.chainCursor.updateMany({
      where: { deploymentId: input.deploymentId },
      data: { lastProcessedBlock: input.fromBlock },
    });
    await enqueue(
      tx,
      {
        aggregateType: "contract_deployment",
        aggregateId: input.deploymentId,
        eventType: "indexer.backfill",
        queue: QUEUES.CHAIN_INDEXER,
        jobName: JOB_NAMES.INDEXER_BACKFILL,
        dedupeKey: `indexer.backfill.${input.deploymentId}.${input.fromBlock}`,
        payload: { deploymentId: input.deploymentId, fromBlock: input.fromBlock.toString() },
      },
      { requestId: ctx.requestId, actorType: "USER", actorId: ctx.actor.type === "USER" ? ctx.actor.userId : null }
    );
    await auditRecord(
      tx,
      {
        action: "admin.chain.reindex",
        entityType: "contract_deployment",
        entityId: input.deploymentId,
        reason: input.reason,
      },
      ctx
    );
    return { scheduled: true };
  }
);
