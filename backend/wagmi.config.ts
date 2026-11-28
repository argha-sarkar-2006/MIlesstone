import { defineConfig } from "@wagmi/cli";
import { hardhat } from "@wagmi/cli/plugins";

// The canonical generator is scripts/generate-abi.ts (`npm run abi`), which writes one file per
// contract into src/generated/. These configs mirror it for anyone using `wagmi generate`.
export default defineConfig([
  {
    out: "src/generated/milestoneEscrow.ts",
    plugins: [hardhat({ project: "../web3", include: ["MilestoneEscrow.json"] })],
  },
  {
    out: "src/generated/disputeResolver.ts",
    plugins: [hardhat({ project: "../web3", include: ["DisputeResolver.json"] })],
  },
  {
    out: "src/generated/evidenceRegistry.ts",
    plugins: [hardhat({ project: "../web3", include: ["EvidenceRegistry.json"] })],
  },
]);
