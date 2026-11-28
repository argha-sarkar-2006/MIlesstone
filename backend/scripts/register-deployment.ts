import { getAddress, type Address } from "viem";
import { withSystem } from "../src/shared/db/context";
import { getChainId, readContractBootMetadata } from "../src/modules/blockchain";

function argVal(flag: string): string | undefined {
  const idx = process.argv.indexOf(flag);
  return idx >= 0 ? process.argv[idx + 1] : undefined;
}

function requiredAddress(flag: string, envName: string): Address {
  const raw = argVal(flag) ?? process.env[envName];
  if (!raw) throw new Error(`${flag} or ${envName} is required`);
  return getAddress(raw);
}

async function main() {
  const address = requiredAddress("--address", "ESCROW_CONTRACT_ADDRESS");
  const resolver = requiredAddress("--resolver", "DISPUTE_RESOLVER_ADDRESS");
  const registry = requiredAddress("--registry", "EVIDENCE_REGISTRY_ADDRESS");
  const deployBlock = BigInt(argVal("--deploy-block") ?? process.env.ESCROW_DEPLOY_BLOCK ?? "0");
  const knownIssue = argVal("--known-issue");
  const noNew = process.argv.includes("--no-new-escrows");

  const chainId = getChainId();
  const meta = await readContractBootMetadata({ vault: address, resolver });
  if (meta.eip712ChainId !== chainId) {
    throw new Error(`Chain mismatch: env CHAIN_ID=${chainId}, contract domain=${meta.eip712ChainId}`);
  }
  if (meta.verifyingContract !== resolver) {
    throw new Error(`EIP-712 verifyingContract ${meta.verifyingContract} is not the resolver ${resolver}`);
  }
  if (meta.vaultDisputeResolver !== resolver) {
    throw new Error(`Vault ${address} is wired to resolver ${meta.vaultDisputeResolver}, not ${resolver}`);
  }

  const knownIssues = knownIssue ? [knownIssue] : [];
  const dep = await withSystem("scripts.register_deployment", async (tx) => {
    return tx.contractDeployment.upsert({
      where: {
        chainId_address: { chainId, address: address.toLowerCase() },
      },
      create: {
        chainId,
        address: address.toLowerCase(),
        disputeResolverAddress: resolver.toLowerCase(),
        evidenceRegistryAddress: registry.toLowerCase(),
        deployBlock,
        abiVersion: "0.3.0",
        eip712Name: meta.eip712Name,
        eip712Version: meta.eip712Version,
        gracePeriodSec: meta.gracePeriodSec,
        negotiationWindowSec: meta.negotiationWindowSec,
        acceptsNewEscrows: !noNew,
        knownIssues,
      },
      update: {
        disputeResolverAddress: resolver.toLowerCase(),
        evidenceRegistryAddress: registry.toLowerCase(),
        gracePeriodSec: meta.gracePeriodSec,
        negotiationWindowSec: meta.negotiationWindowSec,
        acceptsNewEscrows: !noNew,
        knownIssues,
      },
    });
  });

  console.log(
    `Registered deployment ${dep.id} on chain ${chainId}: vault ${address}, resolver ${resolver}, registry ${registry}`
  );
}

main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
