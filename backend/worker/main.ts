import { Worker } from "bullmq";
import { getAddress, type Address } from "viem";
import { parseEnvForRole } from "../src/shared/config/env";
import { withSystem } from "../src/shared/db/context";
import { logger } from "../src/shared/logger";
import { enqueue } from "../src/shared/outbox/enqueue";
import { DedupeKeys, JOB_NAMES, QUEUES } from "../src/shared/queue/names";
import {
  getRelayerClients,
  hasDeploymentRole,
  hasOnchainRole,
  listAllDeployments,
  readContractBootMetadata,
} from "../src/modules/blockchain";
import { dispatchOutboxBatch, getBullConnection } from "./dispatcher";
import { registerRepeatableSchedulers } from "./schedulers";
import { processAIJob } from "./processors/ai-review";
import { processChainIndexerJob } from "./processors/chain-indexer";
import { processChainRelayJob } from "./processors/chain-relay";
import { processDeadlinesJob } from "./processors/deadlines";
import { processEvidenceJob } from "./processors/evidence";
import { processMaintenanceJob } from "./processors/maintenance";
import { processNotificationsJob } from "./processors/notifications";
import { processWebhooksJob } from "./processors/webhooks";

function parseRoleArg(): "core" | "ai" {
  const roleFlag = process.argv.find((a) => a.startsWith("--role="));
  const val = roleFlag?.split("=")[1];
  if (val === "ai") return "ai";
  return "core";
}

async function runCoreBootChecks(): Promise<{
  automationDisabled: boolean;
  anchorDisabled: boolean;
}> {
  const relayers = getRelayerClients();
  const autoAddr = getAddress(relayers.AUTOMATION.account!.address) as Address;
  const anchorAddr = getAddress(relayers.EVIDENCE_ANCHOR.account!.address) as Address;
  const deployments = await withSystem("worker.boot_deps", (tx) => listAllDeployments(tx));

  let automationDisabled = false;
  let anchorDisabled = false;

  for (const dep of deployments) {
    // Retired single-contract deployments (no resolver, closed to new escrows) must not flip the
    // global automation / anchor switches off for the live deployment.
    if (!dep.disputeResolverAddress && !dep.acceptsNewEscrows) continue;
    // Legacy single-contract deployments (no resolver registered) are skipped: their ABI differs.
    if (dep.disputeResolverAddress) {
      const meta = await readContractBootMetadata({
        vault: getAddress(dep.address),
        resolver: getAddress(dep.disputeResolverAddress),
      });
      if (meta.eip712ChainId !== dep.chainId) {
        throw new Error(`Boot check failed: chainId mismatch on deployment ${dep.id}`);
      }
    }
    // Split deployment: AUTOMATION on vault (autoRelease) and resolver (recordAIReview),
    // EVIDENCE_ANCHOR on the registry, ARBITER / SETTLEMENT_SIGNER on the resolver.
    // Legacy single-contract deployments hold every role on the vault.
    const split = Boolean(dep.disputeResolverAddress && dep.evidenceRegistryAddress);
    const vault = getAddress(dep.address);
    const [hasAuto, hasAnchor, autoAdmin, autoArbiter, autoSigner] = split
      ? await Promise.all([
          Promise.all([
            hasDeploymentRole(dep, "AUTOMATION", autoAddr, "vault"),
            hasDeploymentRole(dep, "AUTOMATION", autoAddr, "resolver"),
          ]).then(([onVault, onResolver]) => onVault && onResolver),
          hasDeploymentRole(dep, "EVIDENCE_ANCHOR", anchorAddr),
          Promise.all([
            hasDeploymentRole(dep, "DEFAULT_ADMIN", autoAddr, "vault"),
            hasDeploymentRole(dep, "DEFAULT_ADMIN", autoAddr, "resolver"),
            hasDeploymentRole(dep, "DEFAULT_ADMIN", autoAddr, "registry"),
          ]).then((r) => r.some(Boolean)),
          hasDeploymentRole(dep, "ARBITER", autoAddr),
          hasDeploymentRole(dep, "SETTLEMENT_SIGNER", autoAddr),
        ])
      : await Promise.all([
          hasOnchainRole(vault, "AUTOMATION", autoAddr),
          hasOnchainRole(vault, "EVIDENCE_ANCHOR", anchorAddr),
          hasOnchainRole(vault, "DEFAULT_ADMIN", autoAddr),
          hasOnchainRole(vault, "ARBITER", autoAddr),
          hasOnchainRole(vault, "SETTLEMENT_SIGNER", autoAddr),
        ]);
    if (!hasAuto) {
      automationDisabled = true;
      logger.error({ dep: dep.address, autoAddr }, "relayer.missingRole AUTOMATION_ROLE");
    }
    if (!hasAnchor) {
      anchorDisabled = true;
      logger.warn({ dep: dep.address, anchorAddr }, "relayer.missingRole EVIDENCE_ANCHOR_ROLE");
    }
    if (autoAdmin || autoArbiter || autoSigner) {
      throw new Error(`Security boot check failed: AUTOMATION relayer ${autoAddr} holds privileged role`);
    }
  }

  await withSystem("worker.recover_chaintx", async (tx) => {
    const sent = await tx.chainTransaction.findMany({ where: { status: "SENT" } });
    for (const row of sent) {
      await enqueue(
        tx,
        {
          aggregateType: "chain_tx",
          aggregateId: row.id,
          eventType: "tx.monitor",
          queue:
            row.purpose === "ANCHOR_EVIDENCE"
              ? QUEUES.CHAIN_RELAY_EVIDENCE
              : QUEUES.CHAIN_RELAY_AUTOMATION,
          jobName: JOB_NAMES.TX_MONITOR,
          dedupeKey: DedupeKeys.txMonitor(row.id, row.attempts + 1),
          payload: { chainTxId: row.id, attempt: row.attempts + 1 },
        },
        { requestId: `boot_${row.id}`, actorType: "SYSTEM", actorId: "SYSTEM:boot.recover" }
      );
    }
  });

  return { automationDisabled, anchorDisabled };
}

async function main() {
  const role = parseRoleArg();
  parseEnvForRole(role);
  const connection = getBullConnection();

  if (role === "ai") {
    logger.info("Starting worker --role=ai");
    const aiWorker = new Worker(QUEUES.AI_REVIEW, processAIJob, {
      connection,
      concurrency: 2,
      limiter: { max: 10, duration: 60_000 },
    });
    aiWorker.on("failed", (job, err) => {
      logger.error({ queue: QUEUES.AI_REVIEW, jobId: job?.id, err }, "AI job failed");
    });
    return;
  }

  logger.info("Starting worker --role=core");
  const boot = await runCoreBootChecks().catch((err) => {
    logger.warn({ err }, "Core boot check warning (chain RPC may be offline)");
    return { automationDisabled: false, anchorDisabled: false };
  });

  await registerRepeatableSchedulers();

  const workers: Worker[] = [
    new Worker(QUEUES.CHAIN_INDEXER, processChainIndexerJob, { connection, concurrency: 1 }),
    new Worker(QUEUES.DEADLINES, processDeadlinesJob, { connection, concurrency: 5 }),
    new Worker(QUEUES.EVIDENCE, processEvidenceJob, { connection, concurrency: 3 }),
    new Worker(QUEUES.NOTIFICATIONS, processNotificationsJob, { connection, concurrency: 10 }),
    new Worker(QUEUES.WEBHOOKS, processWebhooksJob, { connection, concurrency: 5 }),
    new Worker(QUEUES.MAINTENANCE, processMaintenanceJob, { connection, concurrency: 1 }),
  ];

  if (!boot.automationDisabled) {
    workers.push(
      new Worker(QUEUES.CHAIN_RELAY_AUTOMATION, processChainRelayJob, { connection, concurrency: 1 })
    );
  }
  if (!boot.anchorDisabled) {
    workers.push(
      new Worker(QUEUES.CHAIN_RELAY_EVIDENCE, processChainRelayJob, { connection, concurrency: 1 })
    );
  }

  for (const w of workers) {
    w.on("failed", (job, err) => {
      logger.error({ queue: w.name, jobName: job?.name, jobId: job?.id, err }, "Worker job failed");
    });
  }

  setInterval(() => {
    dispatchOutboxBatch().catch((err) => logger.error({ err }, "Outbox dispatch error"));
  }, 500);
}

main().catch((err) => {
  logger.fatal({ err }, "Worker startup fatal");
  process.exit(1);
});
