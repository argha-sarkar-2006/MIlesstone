import { withSystem } from "../src/shared/db/context";
import { getPublicClient, pollAllDeployments } from "../src/modules/blockchain";

async function main() {
  const cmd = process.argv[2];
  if (cmd === "outbox:retry") {
    const res = await withSystem("ops.outbox_retry", (tx) =>
      tx.outboxEvent.updateMany({
        where: { publishedAt: null, lastError: { not: null } },
        data: { attempts: 0, lastError: null, availableAt: new Date() },
      })
    );
    console.log(`Reset ${res.count} failed outbox rows.`);
    return;
  }

  if (cmd === "outbox:republish") {
    const sinceIdx = process.argv.indexOf("--since");
    const since = sinceIdx >= 0 ? new Date(process.argv[sinceIdx + 1]) : new Date(Date.now() - 3600_000);
    const res = await withSystem("ops.outbox_republish", (tx) =>
      tx.outboxEvent.updateMany({
        where: { publishedAt: { gte: since } },
        data: { publishedAt: null },
      })
    );
    console.log(`Marked ${res.count} outbox rows for republish since ${since.toISOString()}.`);
    return;
  }

  if (cmd === "indexer:backfill") {
    const depIdx = process.argv.indexOf("--deployment");
    const fromIdx = process.argv.indexOf("--from-block");
    if (depIdx >= 0 && fromIdx >= 0) {
      await withSystem("ops.backfill_cursor", (tx) =>
        tx.chainCursor.updateMany({
          where: { deploymentId: process.argv[depIdx + 1] },
          data: { lastProcessedBlock: BigInt(process.argv[fromIdx + 1]) },
        })
      );
    }
    const res = await pollAllDeployments();
    console.log("Backfill poll result:", res);
    return;
  }

  if (cmd === "chain:nonce-check") {
    const rows = await withSystem("ops.nonce_check", (tx) => tx.relayerAccount.findMany());
    const client = getPublicClient();
    for (const r of rows) {
      const pending = await client.getTransactionCount({
        address: r.address as `0x${string}`,
        blockTag: "pending",
      });
      console.log(`${r.role} (${r.address}) chain=${r.chainId}: dbNext=${r.nextNonce}, chainPending=${pending}`);
    }
    return;
  }

  console.log("Usage: npm run ops <outbox:retry | outbox:republish --since <iso> | indexer:backfill | chain:nonce-check>");
}

main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
