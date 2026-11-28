import { ethers, network } from "hardhat";
import * as fs from "fs";

/** Deploys the 3 MilestoneLock contracts, wires them, grants roles, writes deployments/<network>.json. */
async function main() {
  const [deployer] = await ethers.getSigners();
  const grace = Number(process.env.GRACE_PERIOD_SECONDS ?? 60);
  const negotiation = Number(process.env.NEGOTIATION_WINDOW_SECONDS ?? 120);
  // No deployer fallback: relayer roles are granted only when explicitly configured.
  const automation = process.env.AUTOMATION_ADDRESS;
  const anchor = process.env.EVIDENCE_ANCHOR_ADDRESS;

  const escrow = await (await ethers.getContractFactory("MilestoneEscrow")).deploy(deployer.address, grace);
  await escrow.waitForDeployment();
  const escrowAddr = await escrow.getAddress();
  const resolver = await (await ethers.getContractFactory("DisputeResolver")).deploy(deployer.address, escrowAddr, negotiation);
  await resolver.waitForDeployment();
  const registry = await (await ethers.getContractFactory("EvidenceRegistry")).deploy(deployer.address, escrowAddr);
  await registry.waitForDeployment();
  const resolverAddr = await resolver.getAddress();
  const registryAddr = await registry.getAddress();

  await (await escrow.setDisputeResolver(resolverAddr)).wait();
  if (automation) {
    await (await escrow.grantRole(await escrow.AUTOMATION_ROLE(), automation)).wait();
    await (await resolver.grantRole(await resolver.AUTOMATION_ROLE(), automation)).wait();
  }
  if (process.env.ARBITER_ADDRESS) await (await resolver.grantRole(await resolver.ARBITER_ROLE(), process.env.ARBITER_ADDRESS)).wait();
  if (process.env.SETTLEMENT_SIGNER_ADDRESS) await (await resolver.grantRole(await resolver.SETTLEMENT_SIGNER_ROLE(), process.env.SETTLEMENT_SIGNER_ADDRESS)).wait();
  if (anchor) await (await registry.grantRole(await registry.EVIDENCE_ANCHOR_ROLE(), anchor)).wait();

  const out = {
    network: network.name,
    MilestoneEscrow: { address: escrowAddr, deployTx: escrow.deploymentTransaction()!.hash },
    DisputeResolver: { address: resolverAddr, deployTx: resolver.deploymentTransaction()!.hash },
    EvidenceRegistry: { address: registryAddr, deployTx: registry.deploymentTransaction()!.hash },
    grace, negotiation,
  };
  console.log(JSON.stringify(out, null, 2));
  fs.mkdirSync("deployments", { recursive: true });
  fs.writeFileSync(`deployments/${network.name}.json`, JSON.stringify(out, null, 2));
}

main().catch((e) => { console.error(e); process.exitCode = 1; });
