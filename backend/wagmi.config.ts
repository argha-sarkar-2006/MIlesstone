import { defineConfig } from "@wagmi/cli";
import { hardhat } from "@wagmi/cli/plugins";

export default defineConfig({
  out: "src/generated/milestoneEscrow.ts",
  plugins: [
    hardhat({
      project: "../web3",
      include: ["MilestoneEscrow.json"],
    }),
  ],
});
