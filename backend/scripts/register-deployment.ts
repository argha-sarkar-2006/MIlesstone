import { getAddress, type Address } from "viem";
import { withSystem } from "../src/shared/db/context";
import { getChainId, readContractBootMetadata } from "../src/modules/blockchain";

function argVal(flag: string): string | undefined {
  const idx = process.argv.indexOf(flag);
  return idx >= 0 ? process.argv[idx + 1] : undefined;
}

async function main() {
  const rawAddr = argVal("--address") ?? process.env.ESCROW_CONTRACT_ADDRESS;
  const deployBlock = BigInt(argVal("--deploy-block") ?? process.env.ESCROW_DEPLOY_BLOCK ?? "0");
  const knownIssue = argVal("--known-issue");
  const noNew = process.argv.includes("--no-new-escrows");
  if (!rawAddr) throw new Error("--address or ESCROW_CONTRACT_ADDRESS is required");

  const address = getAddress(rawAddr) as Address;
  const chainId = getChainId();
  const meta = await readContractBootMetadata(address);
  if (meta.eip712ChainId !== chainId) {
    throw new Error(`Chain mismatch: env CHAIN_ID=${chainId}, contract domain=${meta.eip712ChainId}`);
  }

  const dep = await withSystem("scripts.register_deployment", async (tx) => {
    return tx.contractDeployment.upsert({
      where: {
        chainId_address: { chainId, address: address.toLowerCase() },
      },
      create: {
        chainId,
        address: address.toLowerCase(),
        deployBlock,
        abiVersion: "0.2.0",
        eip712Name: meta.eip712Name,
        eip712Version: meta.eip712Version,
        gracePeriodSec: meta.gracePeriodSec,
        negotiationWindowSec: meta.negotiationWindowSec,
        acceptsNewEscrows: !noNew,
        knownIssues: knownIssue ? [knownIssue] : [],
      },
      update: {
        gracePeriodSec: meta.gracePeriodSec,
        negotiationWindowSec: meta.negotiationWindowSec,
        acceptsNewEscrows: !noNew,
        ...(knownIssue ? { knownIssues: [knownIssue] } : {}),
      },
    });
  });

  console.log(`Registered deployment ${dep.id} (${address} on chain ${chainId})`);
}

main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
