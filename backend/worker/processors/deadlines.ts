import type { Job } from "bullmq";
import { withSystem } from "../../src/shared/db/context";
import { JOB_NAMES } from "../../src/shared/queue/names";
import { fireDeadline, sweepOverdueDeadlines } from "../../src/modules/deadline";

export async function processDeadlinesJob(job: Job) {
  if (job.name === JOB_NAMES.DEADLINE_SWEEP) {
    return sweepOverdueDeadlines();
  }
  if (job.name === JOB_NAMES.DEADLINE_FIRE) {
    await fireDeadline(String(job.data.deadlineId));
    return;
  }
  if (job.name === JOB_NAMES.DEADLINE_REMIND) {
    await withSystem("deadlines.remind", async (tx) => {
      const dl = await tx.deadline.findUnique({ where: { id: String(job.data.deadlineId) } });
      if (!dl || dl.status !== "PENDING" || dl.remindedAt) return;
      await tx.deadline.update({
        where: { id: dl.id },
        data: { status: "REMINDED", remindedAt: new Date() },
      });
    });
  }
}
