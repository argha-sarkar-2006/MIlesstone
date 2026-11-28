import { ethers, network } from "hardhat";

async function main() {
  const contractAddress = process.env.ESCROW_CONTRACT_ADDRESS;
  const safeAddress = process.env.SAFE_ADDRESS;
  if (!contractAddress || !safeAddress) {
    throw new Error("ESCROW_CONTRACT_ADDRESS and SAFE_ADDRESS must be set");
  }

  const [deployer] = await ethers.getSigners();
  const escrow = await ethers.getContractAt("MilestoneEscrow", contractAddress, deployer);

  const defaultAdminRole = await escrow.DEFAULT_ADMIN_ROLE();
  const pauserRole = await escrow.PAUSER_ROLE();

  if (!(await escrow.hasRole(defaultAdminRole, safeAddress))) {
    await (await escrow.grantRole(defaultAdminRole, safeAddress)).wait();
  }
  if (!(await escrow.hasRole(pauserRole, safeAddress))) {
    await (await escrow.grantRole(pauserRole, safeAddress)).wait();
  }
  if (await escrow.hasRole(pauserRole, deployer.address)) {
    await (await escrow.renounceRole(pauserRole, deployer.address)).wait();
  }
  if (await escrow.hasRole(defaultAdminRole, deployer.address)) {
    await (await escrow.renounceRole(defaultAdminRole, deployer.address)).wait();
  }

  console.log(`Network: ${network.name}`);
  console.log(`Handed over DEFAULT_ADMIN_ROLE and PAUSER_ROLE on ${contractAddress} to ${safeAddress}`);
}

main().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
