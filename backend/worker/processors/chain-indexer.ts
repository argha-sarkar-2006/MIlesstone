import type { Job } from "bullmq";
import { pollAllDeployments, pollDeployment } from "../../src/modules/blockchain";

export async function processChainIndexerJob(job: Job) {
  if (job.name === "indexer.backfill" && job.data?.deploymentId) {
    return pollDeployment(String(job.data.deploymentId));
  }
  return pollAllDeployments();
}
