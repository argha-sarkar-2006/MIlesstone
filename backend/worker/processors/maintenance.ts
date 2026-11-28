import type { Job } from "bullmq";
import type { Prisma } from "@prisma/client";
import { getAddress, type Address } from "viem";
import { withSystem } from "../../src/shared/db/context";
import { logger } from "../../src/shared/logger";
import { toDecimal, toMoneyString } from "../../src/shared/money";
import { JOB_NAMES } from "../../src/shared/queue/names";
import { assignArbiterToDispute } from "../../src/modules/arbitration";
import {
  getPublicClient,
  listAllDeployments,
  readCredits,
  readEscrowSnapshot,
} from "../../src/modules/blockchain";
import { expectedMilestoneStatus } from "../../src/modules/escrow";

export async function processMaintenanceJob(job: Job) {
  if (job.name === JOB_NAMES.ARBITER_ASSIGN) {
    await withSystem("maintenance.arbiter_assign", (tx) =>
      assignArbiterToDispute(tx, String(job.data.disputeId), Number(job.data.attempt ?? 1))
    );
    return;
  }

  if (job.name === JOB_NAMES.RECONCILE_CHAIN) {
    await withSystem("maintenance.reconcile_chain", async (tx) => {
      const escrows = await tx.escrow.findMany({
        where: {
          status: { notIn: ["DRAFT", "AWAITING_FUNDING", "COMPLETED", "CANCELLED", "REFUNDED"] },
          onChainEscrowId: { not: null },
        },
        include: {
          deployment: true,
          milestones: { orderBy: { index: "asc" } },
          settlementInstructions: { where: { liveKey: { not: null } } },
        },
        take: 50,
      });

      for (const e of escrows) {
        if (!e.deployment || e.onChainEscrowId === null) continue;
        const snap = await readEscrowSnapshot(
          e.deployment,
          BigInt(toMoneyString(e.onChainEscrowId))
        ).catch(() => null);
        if (!snap) continue;

        const mismatches: { field: string; db: unknown; chain: unknown }[] = [];
        for (const m of e.milestones) {
          const onM = snap.milestones[m.index];
          if (!onM) continue;
          const hasLiveArb = e.settlementInstructions.some(
            (s) => s.milestoneId === m.id && s.type === "HUMAN_ARBITRATION"
          );
          const expected = expectedMilestoneStatus(
            snap.escrow,
            onM,
            m.index,
            snap.dispute ?? { tier: 0 },
            hasLiveArb
          );
          if (!expected.includes(m.status)) {
            mismatches.push({ field: `milestone[${m.index}].status`, db: m.status, chain: expected });
          }
        }

        await tx.providerReconciliation.create({
          data: {
            rail: e.rail,
            scope: "ESCROW",
            escrowId: e.id,
            status: mismatches.length === 0 ? "MATCHED" : "MISMATCH",
            atBlock: snap.blockNumber,
            checkedCount: e.milestones.length,
            mismatchCount: mismatches.length,
            mismatches: mismatches as Prisma.InputJsonValue,
            finishedAt: new Date(),
          },
        });
        await tx.escrow.update({
          where: { id: e.id },
          data: { lastReconciledAt: new Date(), lastReconciledBlock: snap.blockNumber },
        });
      }
    });
    return;
  }

  if (job.name === JOB_NAMES.RECONCILE_CREDITS) {
    await withSystem("maintenance.reconcile_credits", async (tx) => {
      const credited = await tx.payment.findMany({
        where: { status: "CREDITED", payeeAddress: { not: null } },
        include: { deployment: true },
      });
      const grouped = new Map<string, { depAddr: Address; payee: Address; depId: string; sum: bigint }>();
      for (const p of credited) {
        if (!p.deployment || !p.deploymentId) continue;
        const key = `${p.deploymentId}:${p.payeeAddress!}`;
        const prev = grouped.get(key) ?? {
          depAddr: getAddress(p.deployment.address),
          payee: getAddress(p.payeeAddress!),
          depId: p.deploymentId,
          sum: 0n,
        };
        prev.sum += BigInt(toMoneyString(p.amount));
        grouped.set(key, prev);
      }

      for (const item of grouped.values()) {
        const onChainCredits = await readCredits(item.depAddr, item.payee).catch(() => null);
        if (onChainCredits !== null && onChainCredits !== item.sum) {
          logger.error(
            { payee: item.payee, dbSum: item.sum.toString(), chain: onChainCredits.toString() },
            "credit.mismatch detected"
          );
        }
      }
    });
    return;
  }

  if (job.name === JOB_NAMES.OPS_RELAYER_BALANCE) {
    const client = getPublicClient();
    const minWei = BigInt(process.env.RELAYER_MIN_BALANCE_WEI ?? "50000000000000000");
    await withSystem("maintenance.relayer_balance", async (tx) => {
      const rows = await tx.relayerAccount.findMany();
      for (const r of rows) {
        const bal = await client.getBalance({ address: r.address as Address }).catch(() => null);
        if (bal !== null) {
          await tx.relayerAccount.update({
            where: { id: r.id },
            data: { lastBalanceWei: toDecimal(bal) },
          });
          if (bal < minWei) {
            logger.warn({ role: r.role, address: r.address, bal: bal.toString() }, "relayer.lowBalance");
          }
        }
      }
    });
    return;
  }

  if (job.name === JOB_NAMES.OPS_OUTBOX_STUCK) {
    await withSystem("maintenance.outbox_stuck", async (tx) => {
      const stuck = await tx.outboxEvent.findFirst({
        where: {
          publishedAt: null,
          availableAt: { lte: new Date(Date.now() - 60_000) },
        },
        orderBy: { availableAt: "asc" },
      });
      if (stuck) {
        logger.error({ outboxId: stuck.id, queue: stuck.queue }, "outbox.stuck > 60s");
      }
    });
    return;
  }

  if (job.name === JOB_NAMES.CLEANUP_OUTBOX) {
    const cutoff = new Date(Date.now() - 7 * 86_400_000);
    await withSystem("maintenance.cleanup_outbox", (tx) =>
      tx.outboxEvent.deleteMany({ where: { publishedAt: { lt: cutoff } } })
    );
    return;
  }

  if (job.name === JOB_NAMES.CLEANUP_IDEMPOTENCY) {
    await withSystem("maintenance.cleanup_idempotency", (tx) =>
      tx.idempotencyRecord.deleteMany({ where: { expiresAt: { lt: new Date() } } })
    );
    return;
  }

  if (job.name === JOB_NAMES.OPS_ROLE_AUDIT) {
    await withSystem("maintenance.role_audit", async (tx) => {
      const deps = await listAllDeployments(tx);
      for (const dep of deps) {
        const roles = await tx.onchainRole.findMany({ where: { deploymentId: dep.id, granted: true } });
        const byAddr = new Map<string, Set<string>>();
        for (const r of roles) {
          const s = byAddr.get(r.account) ?? new Set();
          s.add(r.roleName);
          byAddr.set(r.account, s);
        }
        for (const [addr, set] of byAddr) {
          if (set.has("ARBITER") && set.has("SETTLEMENT_SIGNER")) {
            logger.error({ deploymentId: dep.id, account: addr }, "security.dualArbiterSigner");
          }
        }
      }
    });
  }
}
