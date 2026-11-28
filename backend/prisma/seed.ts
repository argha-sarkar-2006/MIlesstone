import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

async function main() {
  const superAdmin1 = await prisma.user.upsert({
    where: { email: "admin1@milestonelock.local" },
    create: { email: "admin1@milestonelock.local", name: "Super Admin One", emailVerified: new Date() },
    update: {},
  });
  const superAdmin2 = await prisma.user.upsert({
    where: { email: "admin2@milestonelock.local" },
    create: { email: "admin2@milestonelock.local", name: "Super Admin Two", emailVerified: new Date() },
    update: {},
  });

  for (const sa of [superAdmin1, superAdmin2]) {
    await prisma.platformRoleGrant.upsert({
      where: { activeKey: `${sa.id}:SUPER_ADMIN` },
      create: {
        userId: sa.id,
        role: "SUPER_ADMIN",
        status: "ACTIVE",
        activeKey: `${sa.id}:SUPER_ADMIN`,
        grantedById: superAdmin1.id,
        reason: "Initial seed",
      },
      update: {},
    });
  }

  // Register legacy Sepolia v0.1.0 with DR-1 defect flag
  await prisma.contractDeployment.upsert({
    where: {
      chainId_address: {
        chainId: 11155111,
        address: "0xb68b276d9bcca40bfb7045ba520db2651cc9ad59",
      },
    },
    create: {
      chainId: 11155111,
      address: "0xb68b276d9bcca40bfb7045ba520db2651cc9ad59",
      deployBlock: 0n,
      abiVersion: "0.1.0",
      gracePeriodSec: 60,
      negotiationWindowSec: 120,
      acceptsNewEscrows: false,
      knownIssues: ["RESOLVE_DISPUTE_ALWAYS_REVERTS"],
    },
    update: {
      acceptsNewEscrows: false,
      knownIssues: ["RESOLVE_DISPUTE_ALWAYS_REVERTS"],
    },
  });

  console.log("Seed completed: 2 SUPER_ADMINs and legacy Sepolia deployment.");
}

main()
  .catch((err) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
