import path from "node:path";
import { fileURLToPath } from "node:url";
import type { NextConfig } from "next";

const rootDir = path.dirname(fileURLToPath(import.meta.url));

const nextConfig: NextConfig = {
  // Opt-in separate build dir so a second local dev server does not share .next with the first.
  distDir: process.env.NEXT_DIST_DIR || ".next",
  output: "standalone",
  outputFileTracingRoot: rootDir,
  serverExternalPackages: ["@prisma/client", "pino", "bullmq", "ioredis"],
};

export default nextConfig;
