import * as fs from "node:fs";
import * as path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const artifactPath = path.resolve(
  here,
  "../../web3/artifacts/contracts/MilestoneEscrow.sol/MilestoneEscrow.json"
);
const outPath = path.resolve(here, "../src/generated/milestoneEscrow.ts");

const artifact = JSON.parse(fs.readFileSync(artifactPath, "utf8")) as {
  abi: unknown[];
};

fs.mkdirSync(path.dirname(outPath), { recursive: true });
fs.writeFileSync(
  outPath,
  `// GENERATED FROM web3/artifacts/contracts/MilestoneEscrow.sol/MilestoneEscrow.json\nexport const milestoneEscrowAbi = ${JSON.stringify(
    artifact.abi,
    null,
    2
  )} as const;\n`
);

console.log(`Wrote ABI (${artifact.abi.length} entries) to ${outPath}`);
