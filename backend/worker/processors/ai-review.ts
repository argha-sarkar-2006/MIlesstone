import type { Job } from "bullmq";
import { processAIReviewJob } from "../../src/modules/ai-review";

export async function processAIJob(job: Job) {
  await processAIReviewJob(String(job.data.aiReviewId));
}
