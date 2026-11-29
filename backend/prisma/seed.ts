import { PrismaClient } from "@prisma/client";
import { hashPassword } from "../src/modules/identity/password";

const prisma = new PrismaClient();

const SEED_ESCROW_ACTIVE_ID = "11111111-1111-4111-8111-111111111101";
const SEED_ESCROW_DRAFT_ID = "11111111-1111-4111-8111-111111111102";
const SEED_ESCROW_INR_ACTIVE_ID = "11111111-1111-4111-8111-111111111103";
const SEED_ESCROW_INR_DISPUTED_ID = "11111111-1111-4111-8111-111111111104";
const CASE_REGISTRY_ADDR = "0xe0Dd21bf8C38A797Ab910C03Be28557E7f4363a7";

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

    // Arbiter & Settlement Signer users
    const arbiterUser = await tx.user.upsert({
      where: { email: "arbiter@milestonelock.local" },
      create: {
        email: "arbiter@milestonelock.local",
        name: "Independent Arbiter",
        accountRole: "CLIENT",
        passwordHash,
        emailVerified: new Date(),
      },
      update: { passwordHash },
    });
    const signerUser = await tx.user.upsert({
      where: { email: "signer@milestonelock.local" },
      create: {
        email: "signer@milestonelock.local",
        name: "Settlement Signer",
        accountRole: "CLIENT",
        passwordHash,
        emailVerified: new Date(),
      },
      update: { passwordHash },
    });
    await tx.platformRoleGrant.upsert({
      where: { activeKey: `${arbiterUser.id}:ARBITER` },
      create: {
        userId: arbiterUser.id,
        role: "ARBITER",
        status: "ACTIVE",
        activeKey: `${arbiterUser.id}:ARBITER`,
        grantedById: superAdmin1.id,
        approvedById: superAdmin2.id,
        approvedAt: new Date(),
        reason: "Seeded arbiter",
      },
      update: {},
    });
    await tx.platformRoleGrant.upsert({
      where: { activeKey: `${signerUser.id}:SETTLEMENT_SIGNER` },
      create: {
        userId: signerUser.id,
        role: "SETTLEMENT_SIGNER",
        status: "ACTIVE",
        activeKey: `${signerUser.id}:SETTLEMENT_SIGNER`,
        grantedById: superAdmin1.id,
        approvedById: superAdmin2.id,
        approvedAt: new Date(),
        reason: "Seeded settlement signer",
      },
      update: {},
    });

    // Freelancer Cashfree Sandbox beneficiary
    await tx.providerBeneficiary.upsert({
      where: { userId: freelancerUser.id },
      create: {
        userId: freelancerUser.id,
        cashfreeBeneficiaryId: `ml_ben_seed_${freelancerUser.id.slice(0, 8)}`,
        beneficiaryName: "Marco Bellini",
        email: "freelancer@milestonelock.local",
        phone: "9876543210",
        accountLast4: "4321",
        ifsc: "HDFC0001234",
        vpa: "marco@okhdfcbank",
        status: "VERIFIED",
      },
      update: {},
    });

    // INR Escrow 1: Active Cashfree Sandbox INR escrow with settled M1 + submitted M2 + CaseRegistry proof
    const existingInrActive = await tx.escrow.findUnique({ where: { id: SEED_ESCROW_INR_ACTIVE_ID } });
    if (!existingInrActive) {
      await tx.escrow.create({
        data: {
          id: SEED_ESCROW_INR_ACTIVE_ID,
          createdById: freelancerUser.id,
          title: "FinOps GST Billing Portal (INR)",
          description: "Deliver GST invoice generator & Cashfree webhook reconciliation per agreed policy.",
          status: "ACTIVE",
          rail: "PROVIDER_INR",
          currency: "INR",
          isTestnet: true,
          providerEscrowRef: "cf_order_seed_finops_01",
          providerOrderStatus: "PAID",
          totalAmount: "5000000",
          milestoneCount: 2,
          workWindowSec: 86400,
          reviewWindowSec: 86400,
          fundedAt: new Date(Date.now() - 172_800_000),
          acceptedAt: new Date(Date.now() - 165_000_000),
        },
      });
      const inrM1 = await tx.milestone.create({
        data: {
          escrowId: SEED_ESCROW_INR_ACTIVE_ID,
          index: 0,
          title: "GST Invoice PDF Engine",
          amount: "2000000",
          currency: "INR",
          status: "SETTLED",
          releasedAmount: "2000000",
          refundedAmount: "0",
          criteriaStructured: true,
          acceptanceCriteria: [
            { id: "c1", text: "PDF generator & sample invoice", kind: "OBJECTIVE", checkMethod: { type: "FILE_PRESENT", mime: "application/pdf" } },
          ],
          settledAt: new Date(Date.now() - 86_400_000),
        },
      });
      const inrM2 = await tx.milestone.create({
        data: {
          escrowId: SEED_ESCROW_INR_ACTIVE_ID,
          index: 1,
          title: "Cashfree Webhook & Ledger Sync",
          amount: "3000000",
          currency: "INR",
          status: "SUBMITTED",
          criteriaStructured: true,
          acceptanceCriteria: [
            { id: "c1", text: "Webhook signature verification & ledger tests", kind: "OBJECTIVE", checkMethod: { type: "FILE_COUNT_MIN", n: 1 } },
          ],
          startedAt: new Date(Date.now() - 86_400_000),
          reviewDeadlineAt: new Date(Date.now() + 86_400_000),
        },
      });
      await tx.escrowParticipant.createMany({
        data: [
          { escrowId: SEED_ESCROW_INR_ACTIVE_ID, userId: clientUser.id, role: "CLIENT" },
          { escrowId: SEED_ESCROW_INR_ACTIVE_ID, userId: freelancerUser.id, role: "FREELANCER" },
        ],
      });
      await tx.payment.createMany({
        data: [
          {
            escrowId: SEED_ESCROW_INR_ACTIVE_ID,
            kind: "FUNDING",
            rail: "PROVIDER_INR",
            currency: "INR",
            isTestnet: true,
            amount: "5000000",
            status: "FUNDED",
            providerPaymentId: "cf_order_seed_finops_01",
            fundedAt: new Date(Date.now() - 172_800_000),
          },
          {
            escrowId: SEED_ESCROW_INR_ACTIVE_ID,
            milestoneId: inrM1.id,
            kind: "RELEASE",
            rail: "PROVIDER_INR",
            currency: "INR",
            isTestnet: true,
            amount: "2000000",
            status: "SETTLED",
            providerPaymentId: "cf_payout_seed_finops_m1",
            settledAt: new Date(Date.now() - 86_400_000),
          },
        ],
      });
      await tx.caseChainRecord.create({
        data: {
          escrowId: SEED_ESCROW_INR_ACTIVE_ID,
          milestoneId: inrM2.id,
          milestoneIndex: 1,
          kind: "EVIDENCE_ANCHOR",
          status: "CONFIRMED",
          caseId: "0x" + "1a".repeat(32),
          args: { attempt: 1, merkleRoot: "0x" + "2b".repeat(32), manifestHash: "0x" + "3c".repeat(32) },
          contractAddress: CASE_REGISTRY_ADDR,
          txHash: "0x4816e7c12efbb556fbbce6867bb95616ace04471c0292e818548c046936dc285",
          blockNumber: 7124001n,
          dedupeKey: `seed:inr_active:m2:evidence`,
        },
      });
    }

    // INR Escrow 2: Disputed Cashfree Sandbox INR escrow with Qwen AI review & CaseRegistry DISPUTE_OPEN
    const existingInrDisputed = await tx.escrow.findUnique({ where: { id: SEED_ESCROW_INR_DISPUTED_ID } });
    if (!existingInrDisputed) {
      await tx.escrow.create({
        data: {
          id: SEED_ESCROW_INR_DISPUTED_ID,
          createdById: freelancerUser.id,
          title: "D2C Storefront Checkout Integration (INR)",
          description: "Policy: Must deliver responsive checkout page + Cashfree sandbox order API integration.",
          status: "ACTIVE",
          rail: "PROVIDER_INR",
          currency: "INR",
          isTestnet: true,
          providerEscrowRef: "cf_order_seed_d2c_01",
          providerOrderStatus: "PAID",
          totalAmount: "2500000",
          milestoneCount: 1,
          workWindowSec: 86400,
          reviewWindowSec: 86400,
          fundedAt: new Date(Date.now() - 200_000_000),
          acceptedAt: new Date(Date.now() - 190_000_000),
        },
      });
      const dispMs = await tx.milestone.create({
        data: {
          escrowId: SEED_ESCROW_INR_DISPUTED_ID,
          index: 0,
          title: "Checkout UI + Payment API",
          description: "Must pass mobile viewport checks and Cashfree sandbox verify-funding flow.",
          amount: "2500000",
          currency: "INR",
          status: "DISPUTED",
          rejections: 2,
          criteriaStructured: true,
          acceptanceCriteria: [
            { id: "c1", text: "Checkout UI + Cashfree Sandbox integration report", kind: "OBJECTIVE", checkMethod: { type: "FILE_COUNT_MIN", n: 1 } },
          ],
        },
      });
      await tx.escrowParticipant.createMany({
        data: [
          { escrowId: SEED_ESCROW_INR_DISPUTED_ID, userId: clientUser.id, role: "CLIENT" },
          { escrowId: SEED_ESCROW_INR_DISPUTED_ID, userId: freelancerUser.id, role: "FREELANCER" },
        ],
      });
      const disp = await tx.dispute.create({
        data: {
          escrowId: SEED_ESCROW_INR_DISPUTED_ID,
          milestoneId: dispMs.id,
          milestoneIndex: 0,
          origin: "CLIENT_SECOND_REJECTION",
          status: "AI_REVIEW",
          onChainTier: "ARBITRATION",
          frozenAmount: "2500000",
          currency: "INR",
          openedById: clientUser.id,
        },
      });
      await tx.aIReview.create({
        data: {
          milestoneId: dispMs.id,
          disputeId: disp.id,
          purpose: "DISPUTE_ASSESSMENT",
          attempt: 1,
          status: "COMPLETED",
          requestedModel: "Qwen/Qwen2.5-72B-Instruct",
          servedModel: "Qwen/Qwen2.5-72B-Instruct",
          promptVersion: "review-v2",
          verdict: "PASS",
          confidence: "0.91",
          reasoning: "Submitted evidence satisfies Checkout UI + Cashfree Sandbox criteria; client ticket claim is partially refuted.",
          completedAt: new Date(),
        },
      });
      await tx.caseChainRecord.create({
        data: {
          escrowId: SEED_ESCROW_INR_DISPUTED_ID,
          milestoneId: dispMs.id,
          disputeId: disp.id,
          milestoneIndex: 0,
          kind: "DISPUTE_OPEN",
          status: "CONFIRMED",
          caseId: "0x" + "4d".repeat(32),
          args: { frozenPaise: "2500000", reasonHash: "0x" + "5e".repeat(32) },
          contractAddress: CASE_REGISTRY_ADDR,
          txHash: "0x280921ff8ea39bcb10f4158ba976d5d4f01d3bb5457161efa1e7c5649c3bb55a",
          blockNumber: 7124055n,
          dedupeKey: `seed:inr_disputed:m0:dispute_open`,
        },
      });
    }
  });

  console.log("Seed completed: admins, client, freelancer, arbiter, signer, ETH & INR escrows, AI review & CaseRegistry proofs.");
}

main()
  .catch((err) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
