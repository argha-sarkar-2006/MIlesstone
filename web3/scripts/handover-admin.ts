import { ethers, network } from "hardhat";

/**
 * Hands DEFAULT_ADMIN_ROLE and PAUSER_ROLE on all 3 contracts to a Safe, then renounces them from the deployer.
 * Env: SAFE_ADDRESS, ESCROW_CONTRACT_ADDRESS, DISPUTE_RESOLVER_ADDRESS, EVIDENCE_REGISTRY_ADDRESS
 */
async function main() {
  const safeAddress = process.env.SAFE_ADDRESS;
  const targets: [string, string | undefined][] = [
    ["MilestoneEscrow", process.env.ESCROW_CONTRACT_ADDRESS],
    ["DisputeResolver", process.env.DISPUTE_RESOLVER_ADDRESS],
    ["EvidenceRegistry", process.env.EVIDENCE_REGISTRY_ADDRESS],
  ];
  if (!safeAddress || targets.some(([, a]) => !a)) {
    throw new Error("SAFE_ADDRESS, ESCROW_CONTRACT_ADDRESS, DISPUTE_RESOLVER_ADDRESS and EVIDENCE_REGISTRY_ADDRESS must be set");
  }

  const [deployer] = await ethers.getSigners();
  console.log(`Network: ${network.name}`);
  for (const [name, address] of targets) {
    const c = await ethers.getContractAt(name, address!, deployer);
    const admin = await c.DEFAULT_ADMIN_ROLE();
    const pauser = await c.PAUSER_ROLE();
    // Grant to the Safe first, renounce last, so the contract is never left without an admin.
    if (!(await c.hasRole(admin, safeAddress))) await (await c.grantRole(admin, safeAddress)).wait();
    if (!(await c.hasRole(pauser, safeAddress))) await (await c.grantRole(pauser, safeAddress)).wait();
    if (await c.hasRole(pauser, deployer.address)) await (await c.renounceRole(pauser, deployer.address)).wait();
    if (await c.hasRole(admin, deployer.address)) await (await c.renounceRole(admin, deployer.address)).wait();
    console.log(`  ${name.padEnd(17)} ${address}: admin + pauser -> ${safeAddress}`);
  }
}

main().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
