import { ethers, network } from "hardhat";
import * as fs from "fs";

/** Deploys CaseRegistry (INR rail evidence + dispute notarization) and grants relayer roles. */
async function main() {
  const [deployer] = await ethers.getSigners();
  const anchor = process.env.EVIDENCE_ANCHOR_ADDRESS;
  const recorder = process.env.RECORDER_ADDRESS ?? process.env.AUTOMATION_ADDRESS;
  const reg = await (await ethers.getContractFactory("CaseRegistry")).deploy(deployer.address);
  await reg.waitForDeployment();
  const address = await reg.getAddress();
  if (anchor) await (await reg.grantRole(await reg.EVIDENCE_ANCHOR_ROLE(), anchor)).wait();
  if (recorder) await (await reg.grantRole(await reg.RECORDER_ROLE(), recorder)).wait();
  const out = { address, deployTx: reg.deploymentTransaction()!.hash, anchor: anchor ?? null, recorder: recorder ?? null };
  console.log(JSON.stringify(out, null, 2));
  const p = `deployments/${network.name}.json`;
  const all = fs.existsSync(p) ? JSON.parse(fs.readFileSync(p, "utf8")) : { network: network.name };
  all.CaseRegistry = { address, deployTx: out.deployTx };
  fs.mkdirSync("deployments", { recursive: true });
  fs.writeFileSync(p, JSON.stringify(all, null, 2));
}
main().catch((e) => { console.error(e); process.exitCode = 1; });
