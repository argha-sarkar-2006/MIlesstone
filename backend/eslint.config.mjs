import boundaries from "eslint-plugin-boundaries";
import tseslint from "typescript-eslint";

export default tseslint.config(
  {
    ignores: [".next/**", "node_modules/**", "src/generated/**", "next-env.d.ts", "public/swagger-ui/**"],
  },
  ...tseslint.configs.recommended,
  {
    plugins: { boundaries },
    settings: {
      "boundaries/elements": [
        { type: "app", pattern: "src/app/**" },
        { type: "worker", pattern: "worker/**" },
        { type: "ai-review", pattern: "src/modules/ai-review/**" },
        { type: "blockchain", pattern: "src/modules/blockchain/**" },
        { type: "settlement", pattern: "src/modules/settlement/**" },
        { type: "payment", pattern: "src/modules/payment/**" },
        { type: "module", pattern: "src/modules/*" },
        { type: "shared-db", pattern: "src/shared/db/**" },
        { type: "shared", pattern: "src/shared/**" },
      ],
    },
    rules: {
      "@typescript-eslint/no-explicit-any": "off",
      "@typescript-eslint/no-unused-vars": ["warn", { argsIgnorePattern: "^_" }],
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            {
              group: ["@/modules/*/*"],
              message: "Import modules only through their public barrel '@/modules/<module>'.",
            },
          ],
        },
      ],
      "boundaries/element-types": [
        "error",
        {
          default: "allow",
          rules: [
            {
              from: ["ai-review"],
              disallow: ["blockchain", "settlement", "payment"],
              message: "modules/ai-review must not import blockchain, settlement, or payment (AI isolation invariant).",
            },
            {
              from: ["app"],
              disallow: ["worker"],
              message: "Next.js routes must not import worker code.",
            },
          ],
        },
      ],
    },
  },
  {
    files: ["src/app/**", "src/modules/*/service.ts", "src/modules/*/handlers.ts"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          paths: [
            {
              name: "bullmq",
              message: "Only worker/dispatcher.ts and worker/schedulers.ts may use BullMQ Queue directly.",
            },
            {
              name: "@/shared/db/prisma",
              message: "Use withTenant/withSystem from '@/shared/db/context' instead of raw prisma client.",
            },
          ],
          patterns: [
            {
              group: ["@/modules/*/*"],
              message: "Import modules only through '@/modules/<module>'.",
            },
          ],
        },
      ],
    },
  },
);
