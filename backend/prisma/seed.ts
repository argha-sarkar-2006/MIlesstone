import { PrismaClient } from "@prisma/client";
import { hashPassword } from "../src/modules/identity/password";

const prisma = new PrismaClient();

const SEED_ESCROW_ACTIVE_ID = "11111111-1111-4111-8111-111111111101";
const SEED_ESCROW_DRAFT_ID = "11111111-1111-4111-8111-111111111102";

async function main() {
  const seedPassword = process.env.SEED_DEFAULT_PASSWORD ?? "Milestone@123";
  const passwordHash = hashPassword(seedPassword);

  const superAdmin1 = await prisma.user.upsert({
    where: { email: "admin1@milestonelock.local" },
    create: {
      email: "admin1@milestonelock.local",
      name: "Super Admin One",
      accountRole: "ADMIN",
      passwordHash,
      emailVerified: new Date(),
    },
    update: { accountRole: "ADMIN", passwordHash },
  });
  const superAdmin2 = await prisma.user.upsert({
    where: { email: "admin2@milestonelock.local" },
    create: {
      email: "admin2@milestonelock.local",
      name: "Super Admin Two",
      accountRole: "ADMIN",
      passwordHash,
      emailVerified: new Date(),
    },
    update: { accountRole: "ADMIN", passwordHash },
  });
  const clientUser = await prisma.user.upsert({
    where: { email: "client@milestonelock.local" },
    create: {
      email: "client@milestonelock.local",
      name: "Ethan Cole",
      accountRole: "CLIENT",
      passwordHash,
      emailVerified: new Date(),
    },
    update: { accountRole: "CLIENT", passwordHash },
  });
  const freelancerUser = await prisma.user.upsert({
    where: { email: "freelancer@milestonelock.local" },
    create: {
      email: "freelancer@milestonelock.local",
      name: "Marco Bellini",
      accountRole: "FREELANCER",
      passwordHash,
      emailVerified: new Date(),
    },
    update: { accountRole: "FREELANCER", passwordHash },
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

  // Register active local/dev deployment so drafting & funding flows work out of the box
  const localDep = await prisma.contractDeployment.upsert({
    where: {
      chainId_address: {
        chainId: 31337,
        address: "0x5fbdb2315678afecb367f032d93f642f64180aa3",
      },
    },
    create: {
      chainId: 31337,
      address: "0x5fbdb2315678afecb367f032d93f642f64180aa3",
      deployBlock: 0n,
      abiVersion: "1.0.0",
      gracePeriodSec: 60,
      negotiationWindowSec: 120,
      acceptsNewEscrows: true,
      knownIssues: [],
    },
    update: {
      acceptsNewEscrows: true,
    },
  });

  const clientAddr = "0xf39fd6e51aad88f6f4ce6ab8827279cfffb92266";
  const freelancerAddr = "0x70997970c51812dc3a010c7d01b50e0d17dc79c8";

  await prisma.walletLink.upsert({
    where: { address: clientAddr },
    create: {
      userId: clientUser.id,
      address: clientAddr,
      chainId: 31337,
      verifiedAt: new Date(),
      siweMessageSha256: "a".repeat(64),
    },
    update: {},
  });
  await prisma.walletLink.upsert({
    where: { address: freelancerAddr },
    create: {
      userId: freelancerUser.id,
      address: freelancerAddr,
      chainId: 31337,
      verifiedAt: new Date(),
      siweMessageSha256: "b".repeat(64),
    },
    update: {},
  });

  await prisma.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT set_config('app.scope', 'system', true)`;
    const existingActive = await tx.escrow.findUnique({ where: { id: SEED_ESCROW_ACTIVE_ID } });
    if (!existingActive) {
      await tx.escrow.create({
        data: {
          id: SEED_ESCROW_ACTIVE_ID,
          createdById: clientUser.id,
          title: "Helio Checkout Rebuild",
          description: "End-to-end payment flow & tax engine milestones.",
          status: "ACTIVE",
          totalAmount: "15000000000000000",
          milestoneCount: 2,
          workWindowSec: 86400,
          reviewWindowSec: 86400,
          autoResolveEnabled: true,
          autoResolveConsentAt: new Date(),
          autoResolveConsentById: clientUser.id,
          deploymentId: localDep.id,
          chainId: localDep.chainId,
          contractAddress: localDep.address,
          onChainEscrowId: "1",
          onChainStatus: "ACTIVE",
          onChainCurrentIndex: 1,
          clientAddress: clientAddr,
          freelancerAddress: freelancerAddr,
          fundedAt: new Date(Date.now() - 86_400_000),
          acceptedAt: new Date(Date.now() - 82_800_000),
        },
      });

      const ms1 = await tx.milestone.create({
        data: {
          escrowId: SEED_ESCROW_ACTIVE_ID,
          index: 0,
          title: "Cart API & Schema",
          amount: "5000000000000000",
          status: "SETTLED",
          onChainStatus: "RELEASED",
          releasedAmount: "5000000000000000",
          outcome: "CLIENT_APPROVED",
          settledAt: new Date(Date.now() - 43_200_000),
          criteriaStructured: true,
          acceptanceCriteria: [
            { id: "c1", text: "Deliver verified PDF API specification", kind: "OBJECTIVE", checkMethod: { type: "FILE_PRESENT", mime: "application/pdf" } },
          ],
        },
      });

      const ms2 = await tx.milestone.create({
        data: {
          escrowId: SEED_ESCROW_ACTIVE_ID,
          index: 1,
          title: "Checkout UI & Tax Engine",
          amount: "10000000000000000",
          status: "SUBMITTED",
          onChainStatus: "SUBMITTED",
          reviewDeadlineAt: new Date(Date.now() + 43_200_000),
          currentDeadlineAt: new Date(Date.now() + 43_200_000),
          criteriaStructured: true,
          acceptanceCriteria: [
            { id: "c1", text: "Deliver verified UI & test suite report", kind: "OBJECTIVE", checkMethod: { type: "FILE_PRESENT", mime: "application/pdf" } },
          ],
        },
      });

      await tx.escrowParticipant.createMany({
        data: [
          { escrowId: SEED_ESCROW_ACTIVE_ID, userId: clientUser.id, role: "CLIENT", walletAddress: clientAddr },
          { escrowId: SEED_ESCROW_ACTIVE_ID, userId: freelancerUser.id, role: "FREELANCER", walletAddress: freelancerAddr },
        ],
      });

      await tx.payment.create({
        data: {
          deploymentId: localDep.id,
          escrowId: SEED_ESCROW_ACTIVE_ID,
          milestoneId: ms1.id,
          kind: "RELEASE",
          amount: "5000000000000000",
          status: "CREDITED",
          creditedAt: new Date(Date.now() - 43_200_000),
        },
      });

      await tx.deadline.create({
        data: {
          kind: "REVIEW_DEADLINE",
          source: "CHAIN",
          status: "PENDING",
          dedupeKey: `REVIEW_DEADLINE.${ms2.id}.1`,
          escrowId: SEED_ESCROW_ACTIVE_ID,
          milestoneId: ms2.id,
          startsAt: new Date(),
          dueAt: new Date(Date.now() + 43_200_000),
          actAt: new Date(Date.now() + 43_200_000),
        },
      });

      await tx.notification.createMany({
        data: [
          {
            userId: clientUser.id,
            type: "milestone.submitted",
            channel: "IN_APP",
            status: "SENT",
            title: "Milestone 2 submitted for review",
            body: "Marco Bellini submitted Checkout UI & Tax Engine for Helio Checkout Rebuild.",
            dedupeKey: `seed:notif:client:${ms2.id}`,
          },
          {
            userId: freelancerUser.id,
            type: "payment.credited",
            channel: "IN_APP",
            status: "SENT",
            title: "Milestone 1 payout credited",
            body: "5000000000000000 wei credited from Helio Checkout Rebuild M1.",
            dedupeKey: `seed:notif:freelancer:${ms1.id}`,
          },
        ],
      });
    }

    const existingDraft = await tx.escrow.findUnique({ where: { id: SEED_ESCROW_DRAFT_ID } });
    if (!existingDraft) {
      await tx.escrow.create({
        data: {
          id: SEED_ESCROW_DRAFT_ID,
          createdById: clientUser.id,
          title: "Pulse Analytics SDK",
          description: "Telemetry SDK & strict typed event pipeline.",
          status: "DRAFT",
          totalAmount: "8000000000000000",
          milestoneCount: 1,
          workWindowSec: 86400,
          reviewWindowSec: 86400,
          autoResolveEnabled: true,
          autoResolveConsentAt: new Date(),
          autoResolveConsentById: clientUser.id,
        },
      });
      await tx.milestone.create({
        data: {
          escrowId: SEED_ESCROW_DRAFT_ID,
          index: 0,
          title: "Core Telemetry Client",
          amount: "8000000000000000",
          status: "PENDING",
          criteriaStructured: true,
          acceptanceCriteria: [
            { id: "c1", text: "Package & documentation PDF", kind: "OBJECTIVE", checkMethod: { type: "FILE_PRESENT", mime: "application/pdf" } },
          ],
        },
      });
      await tx.escrowParticipant.createMany({
        data: [
          { escrowId: SEED_ESCROW_DRAFT_ID, userId: clientUser.id, role: "CLIENT", walletAddress: clientAddr },
          { escrowId: SEED_ESCROW_DRAFT_ID, userId: freelancerUser.id, role: "FREELANCER", walletAddress: freelancerAddr },
        ],
      });
    }
  });

  console.log("Seed completed: admins, client, freelancer, deployments, escrows, milestones, payments & notifications.");
}

main()
  .catch((err) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
