import * as fs from "node:fs";
import * as path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));

// One typed ABI module per deployed contract (vault, resolver, registry).
const targets = [
  { contract: "MilestoneEscrow", exportName: "milestoneEscrowAbi", outFile: "milestoneEscrow.ts" },
  { contract: "DisputeResolver", exportName: "disputeResolverAbi", outFile: "disputeResolver.ts" },
  { contract: "EvidenceRegistry", exportName: "evidenceRegistryAbi", outFile: "evidenceRegistry.ts" },
  { contract: "CaseRegistry", exportName: "caseRegistryAbi", outFile: "caseRegistry.ts" },
] as const;

for (const t of targets) {
  const rel = `web3/artifacts/contracts/${t.contract}.sol/${t.contract}.json`;
  const artifactPath = path.resolve(here, "../..", rel);
  const outPath = path.resolve(here, "../src/generated", t.outFile);

  const artifact = JSON.parse(fs.readFileSync(artifactPath, "utf8")) as {
    abi: unknown[];
  };

  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(
    outPath,
    `// GENERATED FROM ${rel}\nexport const ${t.exportName} = ${JSON.stringify(
      artifact.abi,
      null,
      2
    )} as const;\n`
  );

  console.log(`Wrote ${t.contract} ABI (${artifact.abi.length} entries) to ${outPath}`);
}
