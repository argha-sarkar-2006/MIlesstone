-- CreateEnum
CREATE TYPE "PlatformRole" AS ENUM ('ARBITER', 'SETTLEMENT_SIGNER', 'SUPER_ADMIN');

-- CreateEnum
CREATE TYPE "InvitationPurpose" AS ENUM ('ESCROW_CLIENT', 'ESCROW_FREELANCER', 'PLATFORM_ARBITER');

-- CreateEnum
CREATE TYPE "ParticipantRole" AS ENUM ('CLIENT', 'FREELANCER');

-- CreateEnum
CREATE TYPE "Rail" AS ENUM ('TESTNET_LOCAL', 'TESTNET_SEPOLIA', 'PROVIDER_INR');

-- CreateEnum
CREATE TYPE "Currency" AS ENUM ('ETH', 'INR');

-- CreateEnum
CREATE TYPE "EscrowStatus" AS ENUM ('DRAFT', 'AWAITING_FUNDING', 'FUNDED', 'AWAITING_ACCEPTANCE', 'ACTIVE', 'PARTIALLY_SETTLED', 'COMPLETED', 'CANCELLED', 'REFUNDED');

-- CreateEnum
CREATE TYPE "OnChainEscrowStatus" AS ENUM ('OPEN', 'ACTIVE', 'COMPLETED', 'REFUNDED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "MilestoneStatus" AS ENUM ('PENDING', 'IN_PROGRESS', 'SUBMITTED', 'REVISION_REQUESTED', 'APPROVED', 'DISPUTED', 'SETTLEMENT_PENDING', 'SETTLED', 'REFUNDED');

-- CreateEnum
CREATE TYPE "OnChainMilestoneStatus" AS ENUM ('PENDING', 'SUBMITTED', 'RELEASED', 'REFUNDED', 'DISPUTED');

-- CreateEnum
CREATE TYPE "MilestoneOutcome" AS ENUM ('CLIENT_APPROVED', 'OBJECTIVE_SILENCE', 'MUTUAL_SETTLEMENT', 'HUMAN_ARBITRATION', 'FREELANCER_SILENCE_REFUND', 'ESCROW_CANCELLED');

-- CreateEnum
CREATE TYPE "SubmissionStatus" AS ENUM ('DRAFT', 'PREPARED', 'ON_CHAIN', 'ON_CHAIN_UNMATCHED', 'APPROVED', 'REJECTED', 'AUTO_RELEASED', 'AUTO_CHECK_FAILED', 'DISPUTED', 'ABANDONED');

-- CreateEnum
CREATE TYPE "ChainAction" AS ENUM ('CREATE_ESCROW', 'ACCEPT', 'CANCEL', 'SUBMIT_PROOF', 'APPROVE', 'REJECT', 'PROPOSE_OFFER', 'ACCEPT_OFFER', 'CLAIM_REFUND', 'WITHDRAW');

-- CreateEnum
CREATE TYPE "ChainIntentStatus" AS ENUM ('PREPARED', 'SUBMITTED', 'CONFIRMED', 'REVERTED', 'EXPIRED', 'ABANDONED', 'SUPERSEDED');

-- CreateEnum
CREATE TYPE "DisputeStatus" AS ENUM ('OPENED', 'EVIDENCE_COLLECTION', 'NEGOTIATION', 'AI_REVIEW', 'ARBITER_QUEUE', 'ASSIGNED', 'UNDER_REVIEW', 'DECISION_PENDING', 'APPEAL_PENDING', 'FINAL_DECISION', 'SETTLEMENT_PENDING', 'SETTLED', 'CLOSED');

-- CreateEnum
CREATE TYPE "DisputeTier" AS ENUM ('NONE', 'NEGOTIATION', 'ARBITRATION', 'SETTLED');

-- CreateEnum
CREATE TYPE "DisputeOrigin" AS ENUM ('CLIENT_SECOND_REJECTION', 'AUTO_RELEASE_FAILED', 'FREELANCER_REQUEST');

-- CreateEnum
CREATE TYPE "ResolutionType" AS ENUM ('MUTUAL_SETTLEMENT', 'HUMAN_ARBITRATION', 'OBJECTIVE_SILENCE', 'REFUND');

-- CreateEnum
CREATE TYPE "OfferStatus" AS ENUM ('STANDING', 'SUPERSEDED', 'ACCEPTED', 'EXPIRED');

-- CreateEnum
CREATE TYPE "EvidenceKind" AS ENUM ('DELIVERABLE', 'AGREEMENT', 'SCREENSHOT', 'SOURCE_CODE', 'COMMUNICATION', 'DEPLOYMENT_RECORD', 'INVOICE', 'LINK', 'OTHER');

-- CreateEnum
CREATE TYPE "EvidenceVersionStatus" AS ENUM ('AWAITING_UPLOAD', 'UPLOADED', 'SCANNING', 'CLEAN', 'VERIFIED', 'INFECTED', 'REJECTED', 'SCAN_FAILED');

-- CreateEnum
CREATE TYPE "SnapshotPurpose" AS ENUM ('AUTO_RELEASE_CHECK', 'ARBITRATION');

-- CreateEnum
CREATE TYPE "EvidenceAccessAction" AS ENUM ('SIGNED_URL_ISSUED', 'DOWNLOAD', 'VIEW_METADATA', 'EXPORT', 'BREAK_GLASS');

-- CreateEnum
CREATE TYPE "AIReviewPurpose" AS ENUM ('CLIENT_SILENCE_CHECK', 'DISPUTE_ASSESSMENT');

-- CreateEnum
CREATE TYPE "AIReviewStatus" AS ENUM ('QUEUED', 'RUNNING', 'COMPLETED', 'FAILED', 'INVALID_OUTPUT', 'TIMED_OUT');

-- CreateEnum
CREATE TYPE "AIVerdict" AS ENUM ('PASS', 'FAIL', 'INSUFFICIENT_EVIDENCE');

-- CreateEnum
CREATE TYPE "ArbiterStatus" AS ENUM ('ACTIVE', 'SUSPENDED', 'RETIRED');

-- CreateEnum
CREATE TYPE "AssignmentStatus" AS ENUM ('OFFERED', 'ACCEPTED', 'DECLINED', 'CONFLICTED', 'TIMED_OUT', 'REVOKED', 'COMPLETED');

-- CreateEnum
CREATE TYPE "DecisionStatus" AS ENUM ('DRAFT', 'SIGNED', 'FINAL', 'SUPERSEDED', 'EXPIRED', 'EXECUTED');

-- CreateEnum
CREATE TYPE "AppealBasis" AS ENUM ('PROCEDURAL_ERROR', 'MATERIAL_NEW_EVIDENCE', 'CONFLICT_DISCOVERY');

-- CreateEnum
CREATE TYPE "AppealStatus" AS ENUM ('FILED', 'UPHELD', 'DISMISSED', 'WITHDRAWN');

-- CreateEnum
CREATE TYPE "SettlementType" AS ENUM ('CLIENT_APPROVAL', 'OBJECTIVE_SILENCE', 'MUTUAL_SETTLEMENT', 'HUMAN_ARBITRATION', 'FREELANCER_SILENCE_REFUND', 'CANCELLATION');

-- CreateEnum
CREATE TYPE "SettlementSource" AS ENUM ('BACKEND_INITIATED', 'CHAIN_OBSERVED');

-- CreateEnum
CREATE TYPE "SettlementStatus" AS ENUM ('PENDING_AUTHORIZATION', 'AUTHORIZED', 'BLOCKED_CONTRACT', 'SUBMITTED', 'CONFIRMED', 'REJECTED', 'CORRECTION_REQUESTED', 'EXPIRED', 'FAILED', 'SUPERSEDED');

-- CreateEnum
CREATE TYPE "AuthorizationOutcome" AS ENUM ('AUTHORIZED', 'REJECTED_INVALID', 'CORRECTION_REQUESTED');

-- CreateEnum
CREATE TYPE "PaymentKind" AS ENUM ('FUNDING', 'RELEASE', 'REFUND');

-- CreateEnum
CREATE TYPE "PaymentStatus" AS ENUM ('CREATED', 'AUTHORIZED', 'FUNDED', 'CREDITED', 'PARTIALLY_SETTLED', 'SETTLED', 'REFUND_PENDING', 'REFUNDED', 'FAILED', 'CHARGEBACK');

-- CreateEnum
CREATE TYPE "LedgerAccount" AS ENUM ('CLIENT_EXTERNAL', 'ESCROW_LOCKED', 'FREELANCER_CLAIMABLE', 'CLIENT_CLAIMABLE', 'FREELANCER_EXTERNAL');

-- CreateEnum
CREATE TYPE "LedgerDirection" AS ENUM ('DEBIT', 'CREDIT');

-- CreateEnum
CREATE TYPE "LedgerSource" AS ENUM ('CHAIN_EVENT', 'PROVIDER_EVENT', 'CORRECTION');

-- CreateEnum
CREATE TYPE "ChainTxPurpose" AS ENUM ('AUTO_RELEASE', 'CLAIM_REFUND', 'RECORD_AI_REVIEW', 'RESOLVE_DISPUTE', 'ANCHOR_EVIDENCE');

-- CreateEnum
CREATE TYPE "ChainTxStatus" AS ENUM ('QUEUED', 'SIMULATED', 'SENT', 'MINED', 'CONFIRMED', 'REVERTED', 'DROPPED', 'STATE_MISMATCH', 'BLOCKED_CONTRACT', 'FAILED');

-- CreateEnum
CREATE TYPE "ChainEventStatus" AS ENUM ('PENDING', 'APPLIED', 'IGNORED', 'UNMATCHED', 'FAILED');

-- CreateEnum
CREATE TYPE "OnchainRoleName" AS ENUM ('DEFAULT_ADMIN', 'PAUSER', 'ARBITER', 'SETTLEMENT_SIGNER', 'AUTOMATION', 'EVIDENCE_ANCHOR');

-- CreateEnum
CREATE TYPE "ActorType" AS ENUM ('USER', 'API_KEY', 'SYSTEM', 'CHAIN');

-- CreateEnum
CREATE TYPE "NotificationChannel" AS ENUM ('IN_APP', 'EMAIL');

-- CreateEnum
CREATE TYPE "NotificationStatus" AS ENUM ('PENDING', 'SENT', 'FAILED', 'SUPPRESSED');

-- CreateEnum
CREATE TYPE "WebhookEndpointStatus" AS ENUM ('ACTIVE', 'DISABLED');

-- CreateEnum
CREATE TYPE "WebhookDeliveryStatus" AS ENUM ('PENDING', 'SUCCEEDED', 'FAILED', 'DEAD');

-- CreateEnum
CREATE TYPE "ProviderWebhookStatus" AS ENUM ('RECEIVED', 'PROCESSED', 'IGNORED', 'FAILED');

-- CreateEnum
CREATE TYPE "ReconciliationScope" AS ENUM ('ESCROW', 'CREDITS', 'CONTRACT_SOLVENCY', 'PROVIDER');

-- CreateEnum
CREATE TYPE "ReconciliationStatus" AS ENUM ('RUNNING', 'MATCHED', 'MISMATCH', 'FAILED');

-- CreateEnum
CREATE TYPE "IdempotencyStatus" AS ENUM ('IN_PROGRESS', 'COMPLETED');

-- CreateEnum
CREATE TYPE "DeadlineKind" AS ENUM ('WORK_DEADLINE', 'REVIEW_DEADLINE', 'CLIENT_SILENCE_ESCALATION', 'NEGOTIATION_END', 'EVIDENCE_WINDOW', 'INVITATION_EXPIRY', 'ARBITER_ACCEPT', 'ARBITER_RULING', 'SIGNER_PRIMARY', 'SIGNER_BACKUP', 'RULING_EXPIRY');

-- CreateEnum
CREATE TYPE "DeadlineSource" AS ENUM ('CHAIN', 'POLICY');

-- CreateEnum
CREATE TYPE "DeadlineStatus" AS ENUM ('PENDING', 'REMINDED', 'FIRED', 'SATISFIED', 'SUPERSEDED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "GrantStatus" AS ENUM ('PROPOSED', 'ACTIVE', 'REJECTED', 'REVOKED');

-- CreateEnum
CREATE TYPE "SignerTier" AS ENUM ('PRIMARY', 'BACKUP');

-- CreateEnum
CREATE TYPE "RelayerRole" AS ENUM ('AUTOMATION', 'EVIDENCE_ANCHOR');

-- CreateTable
CREATE TABLE "user" (
    "id" UUID NOT NULL,
    "name" TEXT,
    "email" TEXT,
    "email_verified" TIMESTAMP(3),
    "image" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "disabled_at" TIMESTAMP(3),

    CONSTRAINT "user_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "account" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "type" TEXT NOT NULL,
    "provider" TEXT NOT NULL,
    "provider_account_id" TEXT NOT NULL,
    "refresh_token" TEXT,
    "access_token" TEXT,
    "expires_at" INTEGER,
    "token_type" TEXT,
    "scope" TEXT,
    "id_token" TEXT,
    "session_state" TEXT,

    CONSTRAINT "account_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "session" (
    "id" UUID NOT NULL,
    "session_token" TEXT NOT NULL,
    "user_id" UUID NOT NULL,
    "expires" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "session_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "verification_token" (
    "identifier" TEXT NOT NULL,
    "token" TEXT NOT NULL,
    "expires" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "verification_token_pkey" PRIMARY KEY ("identifier","token")
);

-- CreateTable
CREATE TABLE "wallet_link" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "address" VARCHAR(42) NOT NULL,
    "chain_id" INTEGER NOT NULL,
    "verified_at" TIMESTAMP(3) NOT NULL,
    "siwe_message_sha256" CHAR(64) NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "wallet_link_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "siwe_nonce" (
    "id" UUID NOT NULL,
    "nonce" TEXT NOT NULL,
    "user_id" UUID NOT NULL,
    "expires_at" TIMESTAMP(3) NOT NULL,
    "used_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "siwe_nonce_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "platform_role_grant" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "role" "PlatformRole" NOT NULL,
    "status" "GrantStatus" NOT NULL DEFAULT 'PROPOSED',
    "wallet_address" VARCHAR(42),
    "active_key" TEXT,
    "granted_by_id" UUID NOT NULL,
    "approved_by_id" UUID,
    "approved_at" TIMESTAMP(3),
    "granted_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "revoked_at" TIMESTAMP(3),
    "revoked_by_id" UUID,
    "reason" TEXT,

    CONSTRAINT "platform_role_grant_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "api_key" (
    "id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "prefix" TEXT NOT NULL,
    "secret_hash" CHAR(64) NOT NULL,
    "scopes" TEXT[],
    "created_by_id" UUID NOT NULL,
    "last_used_at" TIMESTAMP(3),
    "expires_at" TIMESTAMP(3),
    "revoked_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "api_key_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "invitation" (
    "id" UUID NOT NULL,
    "purpose" "InvitationPurpose" NOT NULL,
    "escrow_id" UUID,
    "email" TEXT,
    "token_hash" BYTEA NOT NULL,
    "expires_at" TIMESTAMP(3) NOT NULL,
    "max_uses" INTEGER NOT NULL DEFAULT 1,
    "consumed_at" TIMESTAMP(3),
    "consumed_by_user_id" UUID,
    "revoked_at" TIMESTAMP(3),
    "revoked_by_id" UUID,
    "created_by_id" UUID NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "invitation_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "project" (
    "id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "created_by_id" UUID NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "archived_at" TIMESTAMP(3),

    CONSTRAINT "project_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "escrow" (
    "id" UUID NOT NULL,
    "project_id" UUID,
    "created_by_id" UUID NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT,
    "terms_hash" CHAR(66),
    "status" "EscrowStatus" NOT NULL DEFAULT 'DRAFT',
    "rail" "Rail" NOT NULL DEFAULT 'TESTNET_SEPOLIA',
    "currency" "Currency" NOT NULL DEFAULT 'ETH',
    "is_testnet" BOOLEAN NOT NULL DEFAULT true,
    "total_amount" DECIMAL(78,0) NOT NULL,
    "milestone_count" INTEGER NOT NULL,
    "work_window_sec" INTEGER NOT NULL,
    "review_window_sec" INTEGER NOT NULL,
    "policy_snapshot" JSONB,
    "auto_resolve_enabled" BOOLEAN NOT NULL DEFAULT false,
    "auto_resolve_consent_at" TIMESTAMP(3),
    "auto_resolve_consent_by_id" UUID,
    "deployment_id" UUID,
    "chain_id" INTEGER,
    "contract_address" VARCHAR(42),
    "chain_escrow_id" DECIMAL(78,0),
    "on_chain_status" "OnChainEscrowStatus",
    "on_chain_current_index" INTEGER,
    "client_address" VARCHAR(42),
    "freelancer_address" VARCHAR(42),
    "is_open_invite" BOOLEAN NOT NULL DEFAULT false,
    "participant_mismatch" BOOLEAN NOT NULL DEFAULT false,
    "grace_period_sec" INTEGER,
    "negotiation_window_sec" INTEGER,
    "funding_fingerprint" CHAR(66),
    "funding_tx_hash" CHAR(66),
    "awaiting_funding_at" TIMESTAMP(3),
    "funded_at" TIMESTAMP(3),
    "accepted_at" TIMESTAMP(3),
    "completed_at" TIMESTAMP(3),
    "cancelled_at" TIMESTAMP(3),
    "refunded_at" TIMESTAMP(3),
    "last_reconciled_at" TIMESTAMP(3),
    "last_reconciled_block" BIGINT,
    "version" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "escrow_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "escrow_participant" (
    "id" UUID NOT NULL,
    "escrow_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "role" "ParticipantRole" NOT NULL,
    "wallet_address" VARCHAR(42) NOT NULL,
    "invitation_id" UUID,
    "joined_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "escrow_participant_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "milestone" (
    "id" UUID NOT NULL,
    "escrow_id" UUID NOT NULL,
    "index" INTEGER NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT,
    "acceptance_criteria" JSONB NOT NULL,
    "criteria_structured" BOOLEAN NOT NULL DEFAULT false,
    "amount" DECIMAL(78,0) NOT NULL,
    "currency" "Currency" NOT NULL DEFAULT 'ETH',
    "status" "MilestoneStatus" NOT NULL DEFAULT 'PENDING',
    "on_chain_status" "OnChainMilestoneStatus",
    "rejections" INTEGER NOT NULL DEFAULT 0,
    "proof_cid" TEXT,
    "evidence_root" CHAR(66),
    "started_at" TIMESTAMP(3),
    "work_deadline_at" TIMESTAMP(3),
    "revision_deadline_at" TIMESTAMP(3),
    "current_deadline_at" TIMESTAMP(3),
    "review_deadline_at" TIMESTAMP(3),
    "released_amount" DECIMAL(78,0) NOT NULL DEFAULT 0,
    "refunded_amount" DECIMAL(78,0) NOT NULL DEFAULT 0,
    "outcome" "MilestoneOutcome",
    "settled_at" TIMESTAMP(3),
    "version" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "milestone_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "milestone_submission" (
    "id" UUID NOT NULL,
    "milestone_id" UUID NOT NULL,
    "attempt" INTEGER NOT NULL,
    "submitted_by_id" UUID,
    "status" "SubmissionStatus" NOT NULL DEFAULT 'DRAFT',
    "notes" TEXT,
    "manifest_cid" TEXT,
    "pinned_cid" TEXT,
    "manifest_sha256" CHAR(64),
    "merkle_root" CHAR(66),
    "on_chain_cid" TEXT,
    "cid_matches_manifest" BOOLEAN,
    "submitted_at" TIMESTAMP(3),
    "review_deadline_at" TIMESTAMP(3),
    "rejection_reason" TEXT,
    "rejection_code" TEXT,
    "rejection_reason_ref" VARCHAR(128),
    "decided_at" TIMESTAMP(3),
    "proof_chain_event_id" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "milestone_submission_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "chain_intent" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "wallet_address" VARCHAR(42) NOT NULL,
    "deployment_id" UUID NOT NULL,
    "escrow_id" UUID,
    "milestone_id" UUID,
    "dispute_id" UUID,
    "action" "ChainAction" NOT NULL,
    "args" JSONB NOT NULL,
    "to_address" VARCHAR(42) NOT NULL,
    "data" TEXT NOT NULL,
    "value" DECIMAL(78,0) NOT NULL DEFAULT 0,
    "status" "ChainIntentStatus" NOT NULL DEFAULT 'PREPARED',
    "tx_hash" CHAR(66),
    "resolved_chain_event_id" UUID,
    "failure_code" TEXT,
    "replaced_tx_hashes" TEXT[],
    "request_id" TEXT,
    "expires_at" TIMESTAMP(3) NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "chain_intent_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "dispute" (
    "id" UUID NOT NULL,
    "escrow_id" UUID NOT NULL,
    "milestone_id" UUID NOT NULL,
    "milestone_index" INTEGER NOT NULL,
    "origin" "DisputeOrigin" NOT NULL,
    "status" "DisputeStatus" NOT NULL DEFAULT 'OPENED',
    "on_chain_tier" "DisputeTier" NOT NULL DEFAULT 'NONE',
    "frozen_amount" DECIMAL(78,0) NOT NULL,
    "currency" "Currency" NOT NULL DEFAULT 'ETH',
    "opened_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "opened_by_id" UUID,
    "on_chain_opened_at" TIMESTAMP(3),
    "opened_chain_event_id" UUID,
    "negotiation_ends_at" TIMESTAMP(3),
    "evidence_deadline_at" TIMESTAMP(3),
    "ai_report_hash" CHAR(66),
    "ai_eligible" BOOLEAN,
    "ai_recorded_at" TIMESTAMP(3),
    "resolution_type" "ResolutionType",
    "freelancer_award" DECIMAL(78,0),
    "client_award" DECIMAL(78,0),
    "ruling_hash" CHAR(66),
    "settled_at" TIMESTAMP(3),
    "closed_at" TIMESTAMP(3),
    "close_reason" TEXT,
    "version" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "dispute_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "dispute_offer" (
    "id" UUID NOT NULL,
    "dispute_id" UUID NOT NULL,
    "proposed_by_id" UUID,
    "proposer_role" "ParticipantRole" NOT NULL,
    "proposer_address" VARCHAR(42) NOT NULL,
    "freelancer_amount" DECIMAL(78,0) NOT NULL,
    "client_amount" DECIMAL(78,0) NOT NULL,
    "status" "OfferStatus" NOT NULL DEFAULT 'STANDING',
    "chain_event_id" UUID NOT NULL,
    "tx_hash" CHAR(66) NOT NULL,
    "proposed_at" TIMESTAMP(3) NOT NULL,
    "rejected_at" TIMESTAMP(3),
    "rejection_note" TEXT,
    "superseded_at" TIMESTAMP(3),
    "accepted_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "dispute_offer_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "evidence" (
    "id" UUID NOT NULL,
    "escrow_id" UUID NOT NULL,
    "milestone_id" UUID,
    "dispute_id" UUID,
    "submission_id" UUID,
    "kind" "EvidenceKind" NOT NULL,
    "title" TEXT NOT NULL,
    "created_by_id" UUID NOT NULL,
    "uploader_role" "ParticipantRole",
    "current_version" INTEGER NOT NULL DEFAULT 0,
    "retention_until" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "evidence_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "evidence_version" (
    "id" UUID NOT NULL,
    "evidence_id" UUID NOT NULL,
    "version" INTEGER NOT NULL,
    "status" "EvidenceVersionStatus" NOT NULL DEFAULT 'AWAITING_UPLOAD',
    "uploaded_by_id" UUID NOT NULL,
    "bucket" TEXT NOT NULL,
    "storage_key" TEXT NOT NULL,
    "original_filename" TEXT NOT NULL,
    "declared_mime" TEXT NOT NULL,
    "detected_mime" TEXT,
    "size_bytes" BIGINT,
    "sha256" CHAR(64),
    "external_url" TEXT,
    "scan_engine" TEXT,
    "scan_signature" TEXT,
    "scanned_at" TIMESTAMP(3),
    "extracted_key" TEXT,
    "suspicious" BOOLEAN NOT NULL DEFAULT false,
    "is_late" BOOLEAN NOT NULL DEFAULT false,
    "uploaded_at" TIMESTAMP(3),
    "confirmed_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "evidence_version_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "evidence_snapshot" (
    "id" UUID NOT NULL,
    "escrow_id" UUID NOT NULL,
    "milestone_id" UUID NOT NULL,
    "dispute_id" UUID,
    "purpose" "SnapshotPurpose" NOT NULL,
    "version" INTEGER NOT NULL DEFAULT 1,
    "supersedes_id" UUID,
    "merkle_root" CHAR(66) NOT NULL,
    "item_count" INTEGER NOT NULL,
    "frozen_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "frozen_by_type" "ActorType" NOT NULL,
    "frozen_by_id" UUID,
    "anchor_chain_tx_id" UUID,
    "anchored_root" CHAR(66),
    "anchored_at" TIMESTAMP(3),

    CONSTRAINT "evidence_snapshot_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "evidence_snapshot_item" (
    "id" UUID NOT NULL,
    "snapshot_id" UUID NOT NULL,
    "evidence_version_id" UUID NOT NULL,
    "leaf_index" INTEGER NOT NULL,
    "sha256" CHAR(64) NOT NULL,

    CONSTRAINT "evidence_snapshot_item_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "evidence_access_log" (
    "id" UUID NOT NULL,
    "evidence_version_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "scope" TEXT NOT NULL,
    "action" "EvidenceAccessAction" NOT NULL,
    "reason" TEXT,
    "ip" TEXT,
    "user_agent" TEXT,
    "request_id" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "evidence_access_log_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ai_review" (
    "id" UUID NOT NULL,
    "milestone_id" UUID NOT NULL,
    "dispute_id" UUID,
    "submission_id" UUID,
    "snapshot_id" UUID,
    "purpose" "AIReviewPurpose" NOT NULL,
    "attempt" INTEGER NOT NULL DEFAULT 1,
    "status" "AIReviewStatus" NOT NULL DEFAULT 'QUEUED',
    "requested_model" TEXT NOT NULL,
    "served_model" TEXT,
    "prompt_version" TEXT NOT NULL,
    "prompt_hash" CHAR(64),
    "input_sha256" CHAR(64),
    "verdict" "AIVerdict",
    "confidence" DECIMAL(4,3),
    "findings" JSONB,
    "unmet_criteria" JSONB,
    "missing_evidence" JSONB,
    "contradictions" JSONB,
    "evidence_refs" JSONB,
    "reasoning" TEXT,
    "raw_output" JSONB,
    "validation_errors" JSONB,
    "eligibility" JSONB,
    "auto_eligible" BOOLEAN NOT NULL DEFAULT false,
    "report" JSONB,
    "report_hash" CHAR(66),
    "record_chain_tx_id" UUID,
    "recorded_on_chain_at" TIMESTAMP(3),
    "queued_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "started_at" TIMESTAMP(3),
    "completed_at" TIMESTAMP(3),
    "latency_ms" INTEGER,
    "usage" JSONB,
    "error" TEXT,

    CONSTRAINT "ai_review_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "arbiter_profile" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "display_name" TEXT NOT NULL,
    "wallet_address" VARCHAR(42) NOT NULL,
    "qualifications" TEXT,
    "languages" TEXT[],
    "status" "ArbiterStatus" NOT NULL DEFAULT 'ACTIVE',
    "max_active_cases" INTEGER NOT NULL DEFAULT 5,
    "on_chain_role_verified_at" TIMESTAMP(3),
    "last_assigned_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "arbiter_profile_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "arbiter_assignment" (
    "id" UUID NOT NULL,
    "dispute_id" UUID NOT NULL,
    "arbiter_profile_id" UUID NOT NULL,
    "arbiter_user_id" UUID NOT NULL,
    "status" "AssignmentStatus" NOT NULL DEFAULT 'OFFERED',
    "active_key" TEXT,
    "offered_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "accept_deadline_at" TIMESTAMP(3) NOT NULL,
    "accepted_at" TIMESTAMP(3),
    "initial_review_deadline_at" TIMESTAMP(3),
    "ruling_deadline_at" TIMESTAMP(3),
    "ended_at" TIMESTAMP(3),
    "end_reason" TEXT,
    "assigned_by_type" "ActorType" NOT NULL,
    "assigned_by_id" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "arbiter_assignment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "arbiter_conflict_declaration" (
    "id" UUID NOT NULL,
    "assignment_id" UUID NOT NULL,
    "arbiter_profile_id" UUID NOT NULL,
    "has_conflict" BOOLEAN NOT NULL,
    "statement" TEXT,
    "signature" TEXT,
    "declared_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "arbiter_conflict_declaration_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "arbitration_decision" (
    "id" UUID NOT NULL,
    "dispute_id" UUID NOT NULL,
    "assignment_id" UUID NOT NULL,
    "arbiter_profile_id" UUID NOT NULL,
    "evidence_snapshot_id" UUID NOT NULL,
    "version" INTEGER NOT NULL,
    "supersedes_id" UUID,
    "status" "DecisionStatus" NOT NULL DEFAULT 'DRAFT',
    "reasoning" TEXT NOT NULL,
    "reason_codes" TEXT[],
    "frozen_amount" DECIMAL(78,0) NOT NULL,
    "freelancer_amount" DECIMAL(78,0) NOT NULL,
    "client_amount" DECIMAL(78,0) NOT NULL,
    "chain_id" INTEGER NOT NULL,
    "verifying_contract" VARCHAR(42) NOT NULL,
    "ruling_escrow_id" DECIMAL(78,0) NOT NULL,
    "ruling_milestone_id" INTEGER NOT NULL,
    "ruling_document" JSONB NOT NULL,
    "ruling_hash" CHAR(66) NOT NULL,
    "nonce" DECIMAL(78,0) NOT NULL,
    "deadline_unix" BIGINT NOT NULL,
    "deadline_at" TIMESTAMP(3) NOT NULL,
    "resolution_type" "ResolutionType" NOT NULL DEFAULT 'HUMAN_ARBITRATION',
    "ruling_digest" CHAR(66) NOT NULL,
    "arbiter_address" VARCHAR(42) NOT NULL,
    "arbiter_signature" TEXT,
    "signed_at" TIMESTAMP(3),
    "final_at" TIMESTAMP(3),
    "executed_at" TIMESTAMP(3),
    "superseded_at" TIMESTAMP(3),
    "expired_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "arbitration_decision_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "appeal" (
    "id" UUID NOT NULL,
    "dispute_id" UUID NOT NULL,
    "decision_id" UUID NOT NULL,
    "filed_by_id" UUID NOT NULL,
    "basis" "AppealBasis" NOT NULL,
    "statement" TEXT NOT NULL,
    "status" "AppealStatus" NOT NULL DEFAULT 'FILED',
    "filed_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "deadline_at" TIMESTAMP(3) NOT NULL,
    "resolved_at" TIMESTAMP(3),
    "resolved_by_id" UUID,
    "resolution_note" TEXT,

    CONSTRAINT "appeal_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "settlement_instruction" (
    "id" UUID NOT NULL,
    "escrow_id" UUID NOT NULL,
    "milestone_id" UUID NOT NULL,
    "dispute_id" UUID,
    "decision_id" UUID,
    "type" "SettlementType" NOT NULL,
    "source" "SettlementSource" NOT NULL,
    "status" "SettlementStatus" NOT NULL,
    "routed_tier" "SignerTier" NOT NULL DEFAULT 'PRIMARY',
    "rail" "Rail" NOT NULL DEFAULT 'TESTNET_SEPOLIA',
    "currency" "Currency" NOT NULL DEFAULT 'ETH',
    "frozen_amount" DECIMAL(78,0) NOT NULL,
    "freelancer_amount" DECIMAL(78,0) NOT NULL,
    "client_amount" DECIMAL(78,0) NOT NULL,
    "live_key" TEXT,
    "created_by_type" "ActorType" NOT NULL,
    "created_by_id" UUID,
    "result_chain_event_id" UUID,
    "failure_reason" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "authorized_at" TIMESTAMP(3),
    "blocked_at" TIMESTAMP(3),
    "submitted_at" TIMESTAMP(3),
    "confirmed_at" TIMESTAMP(3),
    "failed_at" TIMESTAMP(3),
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "settlement_instruction_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "settlement_authorization" (
    "id" UUID NOT NULL,
    "instruction_id" UUID NOT NULL,
    "decision_id" UUID NOT NULL,
    "signer_user_id" UUID NOT NULL,
    "signer_profile_id" UUID NOT NULL,
    "signer_address" VARCHAR(42) NOT NULL,
    "outcome" "AuthorizationOutcome" NOT NULL,
    "ruling_digest" CHAR(66) NOT NULL,
    "authorization_digest" CHAR(66) NOT NULL,
    "signature" TEXT,
    "checks" JSONB NOT NULL,
    "reason" TEXT,
    "expires_at" TIMESTAMP(3) NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "settlement_authorization_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "payment" (
    "id" UUID NOT NULL,
    "deployment_id" UUID NOT NULL,
    "escrow_id" UUID NOT NULL,
    "milestone_id" UUID,
    "settlement_instruction_id" UUID,
    "kind" "PaymentKind" NOT NULL,
    "rail" "Rail" NOT NULL DEFAULT 'TESTNET_SEPOLIA',
    "currency" "Currency" NOT NULL DEFAULT 'ETH',
    "is_testnet" BOOLEAN NOT NULL DEFAULT true,
    "amount" DECIMAL(78,0) NOT NULL,
    "status" "PaymentStatus" NOT NULL DEFAULT 'CREATED',
    "payer_address" VARCHAR(42),
    "payee_address" VARCHAR(42),
    "payee_user_id" UUID,
    "source_chain_event_id" UUID,
    "withdraw_chain_event_id" UUID,
    "provider_payment_id" TEXT,
    "failure_reason" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "funded_at" TIMESTAMP(3),
    "credited_at" TIMESTAMP(3),
    "settled_at" TIMESTAMP(3),
    "refunded_at" TIMESTAMP(3),
    "failed_at" TIMESTAMP(3),
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "payment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ledger_entry" (
    "id" UUID NOT NULL,
    "deployment_id" UUID NOT NULL,
    "escrow_id" UUID NOT NULL,
    "milestone_id" UUID,
    "journal_key" TEXT NOT NULL,
    "account" "LedgerAccount" NOT NULL,
    "direction" "LedgerDirection" NOT NULL,
    "amount" DECIMAL(78,0) NOT NULL,
    "currency" "Currency" NOT NULL,
    "rail" "Rail" NOT NULL,
    "source" "LedgerSource" NOT NULL,
    "chain_event_id" UUID,
    "payment_id" UUID,
    "memo" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ledger_entry_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "provider_webhook" (
    "id" UUID NOT NULL,
    "provider" TEXT NOT NULL,
    "provider_event_id" TEXT NOT NULL,
    "event_type" TEXT NOT NULL,
    "signature_valid" BOOLEAN NOT NULL,
    "payload" JSONB NOT NULL,
    "status" "ProviderWebhookStatus" NOT NULL DEFAULT 'RECEIVED',
    "received_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "processed_at" TIMESTAMP(3),
    "error" TEXT,

    CONSTRAINT "provider_webhook_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "provider_reconciliation" (
    "id" UUID NOT NULL,
    "rail" "Rail" NOT NULL,
    "scope" "ReconciliationScope" NOT NULL,
    "escrow_id" UUID,
    "subject" TEXT,
    "status" "ReconciliationStatus" NOT NULL DEFAULT 'RUNNING',
    "at_block" BIGINT,
    "checked_count" INTEGER NOT NULL DEFAULT 0,
    "mismatch_count" INTEGER NOT NULL DEFAULT 0,
    "mismatches" JSONB,
    "started_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "finished_at" TIMESTAMP(3),

    CONSTRAINT "provider_reconciliation_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "contract_deployment" (
    "id" UUID NOT NULL,
    "chain_id" INTEGER NOT NULL,
    "address" VARCHAR(42) NOT NULL,
    "deploy_block" BIGINT NOT NULL,
    "deploy_tx_hash" CHAR(66),
    "abi_version" TEXT NOT NULL,
    "eip712_name" TEXT NOT NULL DEFAULT 'MilestoneLock',
    "eip712_version" TEXT NOT NULL DEFAULT '1',
    "grace_period_sec" INTEGER NOT NULL,
    "negotiation_window_sec" INTEGER NOT NULL,
    "accepts_new_escrows" BOOLEAN NOT NULL DEFAULT true,
    "paused_at" TIMESTAMP(3),
    "unpaused_at" TIMESTAMP(3),
    "known_issues" TEXT[],
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "contract_deployment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "chain_cursor" (
    "id" UUID NOT NULL,
    "deployment_id" UUID NOT NULL,
    "last_processed_block" BIGINT NOT NULL,
    "last_processed_block_hash" CHAR(66),
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "chain_cursor_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "chain_event" (
    "id" UUID NOT NULL,
    "deployment_id" UUID NOT NULL,
    "chain_id" INTEGER NOT NULL,
    "contract_address" VARCHAR(42) NOT NULL,
    "block_number" BIGINT NOT NULL,
    "block_hash" CHAR(66) NOT NULL,
    "block_timestamp" TIMESTAMP(3) NOT NULL,
    "tx_hash" CHAR(66) NOT NULL,
    "tx_index" INTEGER NOT NULL,
    "log_index" INTEGER NOT NULL,
    "event_name" TEXT NOT NULL,
    "args" JSONB NOT NULL,
    "chain_escrow_id" DECIMAL(78,0),
    "milestone_index" INTEGER,
    "escrow_id" UUID,
    "status" "ChainEventStatus" NOT NULL DEFAULT 'PENDING',
    "applied_at" TIMESTAMP(3),
    "error" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "chain_event_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "chain_tx" (
    "id" UUID NOT NULL,
    "deployment_id" UUID NOT NULL,
    "chain_id" INTEGER NOT NULL,
    "purpose" "ChainTxPurpose" NOT NULL,
    "from_address" VARCHAR(42) NOT NULL,
    "to_address" VARCHAR(42) NOT NULL,
    "function_name" TEXT NOT NULL,
    "args" JSONB NOT NULL,
    "data" TEXT NOT NULL,
    "data_hash" CHAR(66) NOT NULL,
    "value" DECIMAL(78,0) NOT NULL DEFAULT 0,
    "nonce" INTEGER,
    "tx_hash" CHAR(66),
    "tx_hashes" TEXT[],
    "status" "ChainTxStatus" NOT NULL DEFAULT 'QUEUED',
    "idempotency_key" TEXT NOT NULL,
    "outbox_event_id" UUID,
    "escrow_id" UUID,
    "milestone_index" INTEGER,
    "settlement_instruction_id" UUID,
    "revert_error" TEXT,
    "last_error" TEXT,
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "gas_used" DECIMAL(78,0),
    "effective_gas_price" DECIMAL(78,0),
    "block_number" BIGINT,
    "block_hash" CHAR(66),
    "simulated_at" TIMESTAMP(3),
    "sent_at" TIMESTAMP(3),
    "mined_at" TIMESTAMP(3),
    "confirmed_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "chain_tx_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "onchain_role" (
    "id" UUID NOT NULL,
    "deployment_id" UUID NOT NULL,
    "role_name" "OnchainRoleName" NOT NULL,
    "role_hash" CHAR(66) NOT NULL,
    "account" VARCHAR(42) NOT NULL,
    "granted" BOOLEAN NOT NULL,
    "last_chain_event_id" UUID,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "onchain_role_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "outbox_event" (
    "id" UUID NOT NULL,
    "aggregate_type" TEXT NOT NULL,
    "aggregate_id" TEXT NOT NULL,
    "event_type" TEXT NOT NULL,
    "queue" TEXT NOT NULL,
    "job_name" TEXT NOT NULL,
    "payload" JSONB NOT NULL,
    "meta" JSONB,
    "request_id" TEXT,
    "dedupe_key" TEXT NOT NULL,
    "available_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "published_at" TIMESTAMP(3),
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "last_error" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "outbox_event_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "idempotency_record" (
    "id" UUID NOT NULL,
    "scope" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "method" TEXT NOT NULL,
    "path" TEXT NOT NULL,
    "request_hash" CHAR(64) NOT NULL,
    "status" "IdempotencyStatus" NOT NULL DEFAULT 'IN_PROGRESS',
    "response_status" INTEGER,
    "response_body" JSONB,
    "request_id" TEXT NOT NULL,
    "locked_until" TIMESTAMP(3) NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expires_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "idempotency_record_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "audit_log" (
    "id" UUID NOT NULL,
    "actor_type" "ActorType" NOT NULL,
    "actor_id" TEXT,
    "actor_address" VARCHAR(42),
    "action" TEXT NOT NULL,
    "entity_type" TEXT NOT NULL,
    "entity_id" TEXT NOT NULL,
    "from_state" TEXT,
    "to_state" TEXT,
    "reason" TEXT,
    "request_id" TEXT,
    "chain_tx_hash" CHAR(66),
    "chain_log_index" INTEGER,
    "metadata" JSONB,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "audit_log_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "notification" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "type" TEXT NOT NULL,
    "channel" "NotificationChannel" NOT NULL,
    "title" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "data" JSONB,
    "dedupe_key" TEXT NOT NULL,
    "status" "NotificationStatus" NOT NULL DEFAULT 'PENDING',
    "send_after" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "sent_at" TIMESTAMP(3),
    "read_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "notification_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "notification_preference" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "type" TEXT NOT NULL,
    "channel" "NotificationChannel" NOT NULL,
    "enabled" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "notification_preference_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "webhook_endpoint" (
    "id" UUID NOT NULL,
    "url" TEXT NOT NULL,
    "description" TEXT,
    "secret_ciphertext" TEXT NOT NULL,
    "event_types" TEXT[],
    "status" "WebhookEndpointStatus" NOT NULL DEFAULT 'ACTIVE',
    "failure_count" INTEGER NOT NULL DEFAULT 0,
    "created_by_id" UUID NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "disabled_at" TIMESTAMP(3),

    CONSTRAINT "webhook_endpoint_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "webhook_delivery" (
    "id" UUID NOT NULL,
    "endpoint_id" UUID NOT NULL,
    "outbox_event_id" UUID NOT NULL,
    "event_type" TEXT NOT NULL,
    "payload" JSONB NOT NULL,
    "status" "WebhookDeliveryStatus" NOT NULL DEFAULT 'PENDING',
    "attempt" INTEGER NOT NULL DEFAULT 0,
    "next_attempt_at" TIMESTAMP(3),
    "last_attempt_at" TIMESTAMP(3),
    "response_status" INTEGER,
    "response_snippet" TEXT,
    "error" TEXT,
    "delivered_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "webhook_delivery_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "deadline" (
    "id" UUID NOT NULL,
    "kind" "DeadlineKind" NOT NULL,
    "source" "DeadlineSource" NOT NULL,
    "status" "DeadlineStatus" NOT NULL DEFAULT 'PENDING',
    "dedupe_key" TEXT NOT NULL,
    "escrow_id" UUID NOT NULL,
    "milestone_id" UUID,
    "dispute_id" UUID,
    "subject_id" UUID,
    "chain_value" DECIMAL(78,0),
    "starts_at" TIMESTAMP(3) NOT NULL,
    "due_at" TIMESTAMP(3) NOT NULL,
    "act_at" TIMESTAMP(3) NOT NULL,
    "remind_at" TIMESTAMP(3),
    "reminded_at" TIMESTAMP(3),
    "fired_at" TIMESTAMP(3),
    "closed_at" TIMESTAMP(3),
    "close_reason" TEXT,
    "fire_attempts" INTEGER NOT NULL DEFAULT 0,
    "policy_snapshot" JSONB,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "deadline_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "client_objection" (
    "id" UUID NOT NULL,
    "milestone_id" UUID NOT NULL,
    "submission_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "reason" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "client_objection_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "late_evidence_exception" (
    "id" UUID NOT NULL,
    "dispute_id" UUID NOT NULL,
    "evidence_version_id" UUID NOT NULL,
    "approved_by_id" UUID NOT NULL,
    "reason" TEXT NOT NULL,
    "resulting_snapshot_id" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "late_evidence_exception_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "settlement_signer_profile" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "wallet_address" VARCHAR(42) NOT NULL,
    "tier" "SignerTier" NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "on_chain_role_verified_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "settlement_signer_profile_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "relayer_account" (
    "id" UUID NOT NULL,
    "chain_id" INTEGER NOT NULL,
    "role" "RelayerRole" NOT NULL,
    "address" VARCHAR(42) NOT NULL,
    "next_nonce" INTEGER NOT NULL,
    "last_balance_wei" DECIMAL(78,0),
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "relayer_account_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "user_email_key" ON "user"("email");

-- CreateIndex
CREATE UNIQUE INDEX "account_provider_provider_account_id_key" ON "account"("provider", "provider_account_id");

-- CreateIndex
CREATE UNIQUE INDEX "session_session_token_key" ON "session"("session_token");

-- CreateIndex
CREATE INDEX "session_user_id_idx" ON "session"("user_id");

-- CreateIndex
CREATE UNIQUE INDEX "wallet_link_address_key" ON "wallet_link"("address");

-- CreateIndex
CREATE INDEX "wallet_link_user_id_idx" ON "wallet_link"("user_id");

-- CreateIndex
CREATE UNIQUE INDEX "siwe_nonce_nonce_key" ON "siwe_nonce"("nonce");

-- CreateIndex
CREATE UNIQUE INDEX "platform_role_grant_active_key_key" ON "platform_role_grant"("active_key");

-- CreateIndex
CREATE INDEX "platform_role_grant_role_revoked_at_idx" ON "platform_role_grant"("role", "revoked_at");

-- CreateIndex
CREATE UNIQUE INDEX "api_key_prefix_key" ON "api_key"("prefix");

-- CreateIndex
CREATE UNIQUE INDEX "api_key_secret_hash_key" ON "api_key"("secret_hash");

-- CreateIndex
CREATE UNIQUE INDEX "invitation_token_hash_key" ON "invitation"("token_hash");

-- CreateIndex
CREATE INDEX "invitation_purpose_idx" ON "invitation"("purpose");

-- CreateIndex
CREATE INDEX "invitation_escrow_id_idx" ON "invitation"("escrow_id");

-- CreateIndex
CREATE UNIQUE INDEX "escrow_funding_fingerprint_key" ON "escrow"("funding_fingerprint");

-- CreateIndex
CREATE UNIQUE INDEX "escrow_funding_tx_hash_key" ON "escrow"("funding_tx_hash");

-- CreateIndex
CREATE INDEX "escrow_status_idx" ON "escrow"("status");

-- CreateIndex
CREATE INDEX "escrow_client_address_idx" ON "escrow"("client_address");

-- CreateIndex
CREATE INDEX "escrow_freelancer_address_idx" ON "escrow"("freelancer_address");

-- CreateIndex
CREATE INDEX "escrow_status_last_reconciled_at_idx" ON "escrow"("status", "last_reconciled_at");

-- CreateIndex
CREATE UNIQUE INDEX "escrow_chain_id_contract_address_chain_escrow_id_key" ON "escrow"("chain_id", "contract_address", "chain_escrow_id");

-- CreateIndex
CREATE INDEX "escrow_participant_user_id_idx" ON "escrow_participant"("user_id");

-- CreateIndex
CREATE INDEX "escrow_participant_wallet_address_idx" ON "escrow_participant"("wallet_address");

-- CreateIndex
CREATE UNIQUE INDEX "escrow_participant_escrow_id_role_key" ON "escrow_participant"("escrow_id", "role");

-- CreateIndex
CREATE INDEX "milestone_status_idx" ON "milestone"("status");

-- CreateIndex
CREATE UNIQUE INDEX "milestone_escrow_id_index_key" ON "milestone"("escrow_id", "index");

-- CreateIndex
CREATE UNIQUE INDEX "milestone_submission_milestone_id_attempt_key" ON "milestone_submission"("milestone_id", "attempt");

-- CreateIndex
CREATE UNIQUE INDEX "chain_intent_tx_hash_key" ON "chain_intent"("tx_hash");

-- CreateIndex
CREATE INDEX "chain_intent_escrow_id_status_idx" ON "chain_intent"("escrow_id", "status");

-- CreateIndex
CREATE INDEX "chain_intent_user_id_status_idx" ON "chain_intent"("user_id", "status");

-- CreateIndex
CREATE INDEX "chain_intent_status_expires_at_idx" ON "chain_intent"("status", "expires_at");

-- CreateIndex
CREATE UNIQUE INDEX "dispute_milestone_id_key" ON "dispute"("milestone_id");

-- CreateIndex
CREATE INDEX "dispute_status_idx" ON "dispute"("status");

-- CreateIndex
CREATE INDEX "dispute_status_negotiation_ends_at_idx" ON "dispute"("status", "negotiation_ends_at");

-- CreateIndex
CREATE INDEX "dispute_status_evidence_deadline_at_idx" ON "dispute"("status", "evidence_deadline_at");

-- CreateIndex
CREATE UNIQUE INDEX "dispute_offer_chain_event_id_key" ON "dispute_offer"("chain_event_id");

-- CreateIndex
CREATE INDEX "dispute_offer_dispute_id_proposed_at_idx" ON "dispute_offer"("dispute_id", "proposed_at");

-- CreateIndex
CREATE INDEX "evidence_milestone_id_idx" ON "evidence"("milestone_id");

-- CreateIndex
CREATE INDEX "evidence_dispute_id_idx" ON "evidence"("dispute_id");

-- CreateIndex
CREATE INDEX "evidence_submission_id_idx" ON "evidence"("submission_id");

-- CreateIndex
CREATE UNIQUE INDEX "evidence_version_storage_key_key" ON "evidence_version"("storage_key");

-- CreateIndex
CREATE INDEX "evidence_version_sha256_idx" ON "evidence_version"("sha256");

-- CreateIndex
CREATE INDEX "evidence_version_status_idx" ON "evidence_version"("status");

-- CreateIndex
CREATE UNIQUE INDEX "evidence_version_evidence_id_version_key" ON "evidence_version"("evidence_id", "version");

-- CreateIndex
CREATE UNIQUE INDEX "evidence_snapshot_supersedes_id_key" ON "evidence_snapshot"("supersedes_id");

-- CreateIndex
CREATE INDEX "evidence_snapshot_dispute_id_idx" ON "evidence_snapshot"("dispute_id");

-- CreateIndex
CREATE UNIQUE INDEX "evidence_snapshot_milestone_id_purpose_version_key" ON "evidence_snapshot"("milestone_id", "purpose", "version");

-- CreateIndex
CREATE UNIQUE INDEX "evidence_snapshot_item_snapshot_id_evidence_version_id_key" ON "evidence_snapshot_item"("snapshot_id", "evidence_version_id");

-- CreateIndex
CREATE UNIQUE INDEX "evidence_snapshot_item_snapshot_id_leaf_index_key" ON "evidence_snapshot_item"("snapshot_id", "leaf_index");

-- CreateIndex
CREATE INDEX "evidence_access_log_evidence_version_id_created_at_idx" ON "evidence_access_log"("evidence_version_id", "created_at");

-- CreateIndex
CREATE INDEX "evidence_access_log_user_id_created_at_idx" ON "evidence_access_log"("user_id", "created_at");

-- CreateIndex
CREATE INDEX "ai_review_status_idx" ON "ai_review"("status");

-- CreateIndex
CREATE INDEX "ai_review_dispute_id_idx" ON "ai_review"("dispute_id");

-- CreateIndex
CREATE UNIQUE INDEX "ai_review_milestone_id_purpose_attempt_key" ON "ai_review"("milestone_id", "purpose", "attempt");

-- CreateIndex
CREATE UNIQUE INDEX "arbiter_profile_user_id_key" ON "arbiter_profile"("user_id");

-- CreateIndex
CREATE UNIQUE INDEX "arbiter_profile_wallet_address_key" ON "arbiter_profile"("wallet_address");

-- CreateIndex
CREATE UNIQUE INDEX "arbiter_assignment_active_key_key" ON "arbiter_assignment"("active_key");

-- CreateIndex
CREATE INDEX "arbiter_assignment_dispute_id_idx" ON "arbiter_assignment"("dispute_id");

-- CreateIndex
CREATE INDEX "arbiter_assignment_arbiter_user_id_status_idx" ON "arbiter_assignment"("arbiter_user_id", "status");

-- CreateIndex
CREATE INDEX "arbiter_assignment_status_accept_deadline_at_idx" ON "arbiter_assignment"("status", "accept_deadline_at");

-- CreateIndex
CREATE INDEX "arbiter_assignment_status_ruling_deadline_at_idx" ON "arbiter_assignment"("status", "ruling_deadline_at");

-- CreateIndex
CREATE UNIQUE INDEX "arbiter_conflict_declaration_assignment_id_key" ON "arbiter_conflict_declaration"("assignment_id");

-- CreateIndex
CREATE UNIQUE INDEX "arbitration_decision_supersedes_id_key" ON "arbitration_decision"("supersedes_id");

-- CreateIndex
CREATE UNIQUE INDEX "arbitration_decision_nonce_key" ON "arbitration_decision"("nonce");

-- CreateIndex
CREATE UNIQUE INDEX "arbitration_decision_ruling_digest_key" ON "arbitration_decision"("ruling_digest");

-- CreateIndex
CREATE INDEX "arbitration_decision_status_deadline_at_idx" ON "arbitration_decision"("status", "deadline_at");

-- CreateIndex
CREATE UNIQUE INDEX "arbitration_decision_dispute_id_version_key" ON "arbitration_decision"("dispute_id", "version");

-- CreateIndex
CREATE INDEX "appeal_dispute_id_idx" ON "appeal"("dispute_id");

-- CreateIndex
CREATE UNIQUE INDEX "settlement_instruction_decision_id_key" ON "settlement_instruction"("decision_id");

-- CreateIndex
CREATE UNIQUE INDEX "settlement_instruction_live_key_key" ON "settlement_instruction"("live_key");

-- CreateIndex
CREATE INDEX "settlement_instruction_status_idx" ON "settlement_instruction"("status");

-- CreateIndex
CREATE INDEX "settlement_instruction_milestone_id_idx" ON "settlement_instruction"("milestone_id");

-- CreateIndex
CREATE UNIQUE INDEX "settlement_authorization_instruction_id_signer_user_id_key" ON "settlement_authorization"("instruction_id", "signer_user_id");

-- CreateIndex
CREATE INDEX "payment_status_idx" ON "payment"("status");

-- CreateIndex
CREATE INDEX "payment_payee_address_status_idx" ON "payment"("payee_address", "status");

-- CreateIndex
CREATE INDEX "payment_escrow_id_kind_idx" ON "payment"("escrow_id", "kind");

-- CreateIndex
CREATE INDEX "payment_deployment_id_payee_address_status_idx" ON "payment"("deployment_id", "payee_address", "status");

-- CreateIndex
CREATE UNIQUE INDEX "payment_source_chain_event_id_kind_key" ON "payment"("source_chain_event_id", "kind");

-- CreateIndex
CREATE INDEX "ledger_entry_escrow_id_account_idx" ON "ledger_entry"("escrow_id", "account");

-- CreateIndex
CREATE INDEX "ledger_entry_journal_key_idx" ON "ledger_entry"("journal_key");

-- CreateIndex
CREATE UNIQUE INDEX "ledger_entry_journal_key_account_direction_key" ON "ledger_entry"("journal_key", "account", "direction");

-- CreateIndex
CREATE UNIQUE INDEX "provider_webhook_provider_provider_event_id_key" ON "provider_webhook"("provider", "provider_event_id");

-- CreateIndex
CREATE INDEX "provider_reconciliation_scope_started_at_idx" ON "provider_reconciliation"("scope", "started_at");

-- CreateIndex
CREATE INDEX "provider_reconciliation_escrow_id_started_at_idx" ON "provider_reconciliation"("escrow_id", "started_at");

-- CreateIndex
CREATE UNIQUE INDEX "contract_deployment_chain_id_address_key" ON "contract_deployment"("chain_id", "address");

-- CreateIndex
CREATE UNIQUE INDEX "chain_cursor_deployment_id_key" ON "chain_cursor"("deployment_id");

-- CreateIndex
CREATE INDEX "chain_event_deployment_id_block_number_log_index_idx" ON "chain_event"("deployment_id", "block_number", "log_index");

-- CreateIndex
CREATE INDEX "chain_event_escrow_id_block_number_idx" ON "chain_event"("escrow_id", "block_number");

-- CreateIndex
CREATE INDEX "chain_event_status_block_number_idx" ON "chain_event"("status", "block_number");

-- CreateIndex
CREATE INDEX "chain_event_event_name_status_idx" ON "chain_event"("event_name", "status");

-- CreateIndex
CREATE UNIQUE INDEX "chain_event_chain_id_tx_hash_log_index_key" ON "chain_event"("chain_id", "tx_hash", "log_index");

-- CreateIndex
CREATE UNIQUE INDEX "chain_tx_tx_hash_key" ON "chain_tx"("tx_hash");

-- CreateIndex
CREATE UNIQUE INDEX "chain_tx_idempotency_key_key" ON "chain_tx"("idempotency_key");

-- CreateIndex
CREATE INDEX "chain_tx_status_updated_at_idx" ON "chain_tx"("status", "updated_at");

-- CreateIndex
CREATE INDEX "chain_tx_escrow_id_idx" ON "chain_tx"("escrow_id");

-- CreateIndex
CREATE INDEX "chain_tx_chain_id_from_address_nonce_idx" ON "chain_tx"("chain_id", "from_address", "nonce");

-- CreateIndex
CREATE UNIQUE INDEX "onchain_role_deployment_id_role_hash_account_key" ON "onchain_role"("deployment_id", "role_hash", "account");

-- CreateIndex
CREATE UNIQUE INDEX "outbox_event_dedupe_key_key" ON "outbox_event"("dedupe_key");

-- CreateIndex
CREATE INDEX "outbox_event_published_at_available_at_idx" ON "outbox_event"("published_at", "available_at");

-- CreateIndex
CREATE INDEX "outbox_event_aggregate_type_aggregate_id_idx" ON "outbox_event"("aggregate_type", "aggregate_id");

-- CreateIndex
CREATE INDEX "idempotency_record_expires_at_idx" ON "idempotency_record"("expires_at");

-- CreateIndex
CREATE UNIQUE INDEX "idempotency_record_scope_key_key" ON "idempotency_record"("scope", "key");

-- CreateIndex
CREATE INDEX "audit_log_created_at_idx" ON "audit_log"("created_at");

-- CreateIndex
CREATE INDEX "audit_log_entity_type_entity_id_created_at_idx" ON "audit_log"("entity_type", "entity_id", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "notification_dedupe_key_key" ON "notification"("dedupe_key");

-- CreateIndex
CREATE INDEX "notification_user_id_read_at_idx" ON "notification"("user_id", "read_at");

-- CreateIndex
CREATE INDEX "notification_status_send_after_idx" ON "notification"("status", "send_after");

-- CreateIndex
CREATE UNIQUE INDEX "notification_preference_user_id_type_channel_key" ON "notification_preference"("user_id", "type", "channel");

-- CreateIndex
CREATE INDEX "webhook_delivery_status_next_attempt_at_idx" ON "webhook_delivery"("status", "next_attempt_at");

-- CreateIndex
CREATE UNIQUE INDEX "webhook_delivery_endpoint_id_outbox_event_id_key" ON "webhook_delivery"("endpoint_id", "outbox_event_id");

-- CreateIndex
CREATE UNIQUE INDEX "deadline_dedupe_key_key" ON "deadline"("dedupe_key");

-- CreateIndex
CREATE INDEX "deadline_status_act_at_idx" ON "deadline"("status", "act_at");

-- CreateIndex
CREATE INDEX "deadline_status_remind_at_idx" ON "deadline"("status", "remind_at");

-- CreateIndex
CREATE INDEX "deadline_escrow_id_idx" ON "deadline"("escrow_id");

-- CreateIndex
CREATE INDEX "client_objection_submission_id_idx" ON "client_objection"("submission_id");

-- CreateIndex
CREATE UNIQUE INDEX "late_evidence_exception_dispute_id_evidence_version_id_key" ON "late_evidence_exception"("dispute_id", "evidence_version_id");

-- CreateIndex
CREATE UNIQUE INDEX "settlement_signer_profile_user_id_key" ON "settlement_signer_profile"("user_id");

-- CreateIndex
CREATE UNIQUE INDEX "settlement_signer_profile_wallet_address_key" ON "settlement_signer_profile"("wallet_address");

-- CreateIndex
CREATE UNIQUE INDEX "relayer_account_chain_id_role_key" ON "relayer_account"("chain_id", "role");

-- CreateIndex
CREATE UNIQUE INDEX "relayer_account_chain_id_address_key" ON "relayer_account"("chain_id", "address");

-- AddForeignKey
ALTER TABLE "account" ADD CONSTRAINT "account_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "session" ADD CONSTRAINT "session_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "wallet_link" ADD CONSTRAINT "wallet_link_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "user"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "siwe_nonce" ADD CONSTRAINT "siwe_nonce_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "platform_role_grant" ADD CONSTRAINT "platform_role_grant_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "user"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "api_key" ADD CONSTRAINT "api_key_created_by_id_fkey" FOREIGN KEY ("created_by_id") REFERENCES "user"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "invitation" ADD CONSTRAINT "invitation_escrow_id_fkey" FOREIGN KEY ("escrow_id") REFERENCES "escrow"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "invitation" ADD CONSTRAINT "invitation_created_by_id_fkey" FOREIGN KEY ("created_by_id") REFERENCES "user"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "escrow" ADD CONSTRAINT "escrow_project_id_fkey" FOREIGN KEY ("project_id") REFERENCES "project"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "escrow" ADD CONSTRAINT "escrow_created_by_id_fkey" FOREIGN KEY ("created_by_id") REFERENCES "user"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "escrow" ADD CONSTRAINT "escrow_deployment_id_fkey" FOREIGN KEY ("deployment_id") REFERENCES "contract_deployment"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "escrow_participant" ADD CONSTRAINT "escrow_participant_escrow_id_fkey" FOREIGN KEY ("escrow_id") REFERENCES "escrow"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "escrow_participant" ADD CONSTRAINT "escrow_participant_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "user"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "escrow_participant" ADD CONSTRAINT "escrow_participant_invitation_id_fkey" FOREIGN KEY ("invitation_id") REFERENCES "invitation"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "milestone" ADD CONSTRAINT "milestone_escrow_id_fkey" FOREIGN KEY ("escrow_id") REFERENCES "escrow"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "milestone_submission" ADD CONSTRAINT "milestone_submission_milestone_id_fkey" FOREIGN KEY ("milestone_id") REFERENCES "milestone"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "chain_intent" ADD CONSTRAINT "chain_intent_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "user"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "chain_intent" ADD CONSTRAINT "chain_intent_deployment_id_fkey" FOREIGN KEY ("deployment_id") REFERENCES "contract_deployment"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "chain_intent" ADD CONSTRAINT "chain_intent_escrow_id_fkey" FOREIGN KEY ("escrow_id") REFERENCES "escrow"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "chain_intent" ADD CONSTRAINT "chain_intent_milestone_id_fkey" FOREIGN KEY ("milestone_id") REFERENCES "milestone"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "chain_intent" ADD CONSTRAINT "chain_intent_dispute_id_fkey" FOREIGN KEY ("dispute_id") REFERENCES "dispute"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "dispute" ADD CONSTRAINT "dispute_escrow_id_fkey" FOREIGN KEY ("escrow_id") REFERENCES "escrow"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "dispute" ADD CONSTRAINT "dispute_milestone_id_fkey" FOREIGN KEY ("milestone_id") REFERENCES "milestone"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "dispute_offer" ADD CONSTRAINT "dispute_offer_dispute_id_fkey" FOREIGN KEY ("dispute_id") REFERENCES "dispute"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "dispute_offer" ADD CONSTRAINT "dispute_offer_proposed_by_id_fkey" FOREIGN KEY ("proposed_by_id") REFERENCES "user"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "evidence" ADD CONSTRAINT "evidence_escrow_id_fkey" FOREIGN KEY ("escrow_id") REFERENCES "escrow"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "evidence" ADD CONSTRAINT "evidence_milestone_id_fkey" FOREIGN KEY ("milestone_id") REFERENCES "milestone"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "evidence" ADD CONSTRAINT "evidence_dispute_id_fkey" FOREIGN KEY ("dispute_id") REFERENCES "dispute"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "evidence" ADD CONSTRAINT "evidence_submission_id_fkey" FOREIGN KEY ("submission_id") REFERENCES "milestone_submission"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "evidence_version" ADD CONSTRAINT "evidence_version_evidence_id_fkey" FOREIGN KEY ("evidence_id") REFERENCES "evidence"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "evidence_version" ADD CONSTRAINT "evidence_version_uploaded_by_id_fkey" FOREIGN KEY ("uploaded_by_id") REFERENCES "user"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "evidence_snapshot" ADD CONSTRAINT "evidence_snapshot_escrow_id_fkey" FOREIGN KEY ("escrow_id") REFERENCES "escrow"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "evidence_snapshot" ADD CONSTRAINT "evidence_snapshot_milestone_id_fkey" FOREIGN KEY ("milestone_id") REFERENCES "milestone"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "evidence_snapshot" ADD CONSTRAINT "evidence_snapshot_dispute_id_fkey" FOREIGN KEY ("dispute_id") REFERENCES "dispute"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "evidence_snapshot" ADD CONSTRAINT "evidence_snapshot_supersedes_id_fkey" FOREIGN KEY ("supersedes_id") REFERENCES "evidence_snapshot"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "evidence_snapshot_item" ADD CONSTRAINT "evidence_snapshot_item_snapshot_id_fkey" FOREIGN KEY ("snapshot_id") REFERENCES "evidence_snapshot"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "evidence_snapshot_item" ADD CONSTRAINT "evidence_snapshot_item_evidence_version_id_fkey" FOREIGN KEY ("evidence_version_id") REFERENCES "evidence_version"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "evidence_access_log" ADD CONSTRAINT "evidence_access_log_evidence_version_id_fkey" FOREIGN KEY ("evidence_version_id") REFERENCES "evidence_version"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ai_review" ADD CONSTRAINT "ai_review_milestone_id_fkey" FOREIGN KEY ("milestone_id") REFERENCES "milestone"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ai_review" ADD CONSTRAINT "ai_review_dispute_id_fkey" FOREIGN KEY ("dispute_id") REFERENCES "dispute"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ai_review" ADD CONSTRAINT "ai_review_submission_id_fkey" FOREIGN KEY ("submission_id") REFERENCES "milestone_submission"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ai_review" ADD CONSTRAINT "ai_review_snapshot_id_fkey" FOREIGN KEY ("snapshot_id") REFERENCES "evidence_snapshot"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "arbiter_profile" ADD CONSTRAINT "arbiter_profile_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "user"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "arbiter_assignment" ADD CONSTRAINT "arbiter_assignment_dispute_id_fkey" FOREIGN KEY ("dispute_id") REFERENCES "dispute"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "arbiter_assignment" ADD CONSTRAINT "arbiter_assignment_arbiter_profile_id_fkey" FOREIGN KEY ("arbiter_profile_id") REFERENCES "arbiter_profile"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "arbiter_conflict_declaration" ADD CONSTRAINT "arbiter_conflict_declaration_assignment_id_fkey" FOREIGN KEY ("assignment_id") REFERENCES "arbiter_assignment"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "arbiter_conflict_declaration" ADD CONSTRAINT "arbiter_conflict_declaration_arbiter_profile_id_fkey" FOREIGN KEY ("arbiter_profile_id") REFERENCES "arbiter_profile"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "arbitration_decision" ADD CONSTRAINT "arbitration_decision_dispute_id_fkey" FOREIGN KEY ("dispute_id") REFERENCES "dispute"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "arbitration_decision" ADD CONSTRAINT "arbitration_decision_assignment_id_fkey" FOREIGN KEY ("assignment_id") REFERENCES "arbiter_assignment"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "arbitration_decision" ADD CONSTRAINT "arbitration_decision_arbiter_profile_id_fkey" FOREIGN KEY ("arbiter_profile_id") REFERENCES "arbiter_profile"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "arbitration_decision" ADD CONSTRAINT "arbitration_decision_evidence_snapshot_id_fkey" FOREIGN KEY ("evidence_snapshot_id") REFERENCES "evidence_snapshot"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "arbitration_decision" ADD CONSTRAINT "arbitration_decision_supersedes_id_fkey" FOREIGN KEY ("supersedes_id") REFERENCES "arbitration_decision"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "appeal" ADD CONSTRAINT "appeal_dispute_id_fkey" FOREIGN KEY ("dispute_id") REFERENCES "dispute"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "appeal" ADD CONSTRAINT "appeal_decision_id_fkey" FOREIGN KEY ("decision_id") REFERENCES "arbitration_decision"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "appeal" ADD CONSTRAINT "appeal_filed_by_id_fkey" FOREIGN KEY ("filed_by_id") REFERENCES "user"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "settlement_instruction" ADD CONSTRAINT "settlement_instruction_escrow_id_fkey" FOREIGN KEY ("escrow_id") REFERENCES "escrow"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "settlement_instruction" ADD CONSTRAINT "settlement_instruction_milestone_id_fkey" FOREIGN KEY ("milestone_id") REFERENCES "milestone"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "settlement_instruction" ADD CONSTRAINT "settlement_instruction_dispute_id_fkey" FOREIGN KEY ("dispute_id") REFERENCES "dispute"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "settlement_instruction" ADD CONSTRAINT "settlement_instruction_decision_id_fkey" FOREIGN KEY ("decision_id") REFERENCES "arbitration_decision"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "settlement_authorization" ADD CONSTRAINT "settlement_authorization_instruction_id_fkey" FOREIGN KEY ("instruction_id") REFERENCES "settlement_instruction"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "settlement_authorization" ADD CONSTRAINT "settlement_authorization_decision_id_fkey" FOREIGN KEY ("decision_id") REFERENCES "arbitration_decision"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "settlement_authorization" ADD CONSTRAINT "settlement_authorization_signer_user_id_fkey" FOREIGN KEY ("signer_user_id") REFERENCES "user"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "settlement_authorization" ADD CONSTRAINT "settlement_authorization_signer_profile_id_fkey" FOREIGN KEY ("signer_profile_id") REFERENCES "settlement_signer_profile"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payment" ADD CONSTRAINT "payment_escrow_id_fkey" FOREIGN KEY ("escrow_id") REFERENCES "escrow"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payment" ADD CONSTRAINT "payment_milestone_id_fkey" FOREIGN KEY ("milestone_id") REFERENCES "milestone"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payment" ADD CONSTRAINT "payment_settlement_instruction_id_fkey" FOREIGN KEY ("settlement_instruction_id") REFERENCES "settlement_instruction"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payment" ADD CONSTRAINT "payment_deployment_id_fkey" FOREIGN KEY ("deployment_id") REFERENCES "contract_deployment"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ledger_entry" ADD CONSTRAINT "ledger_entry_escrow_id_fkey" FOREIGN KEY ("escrow_id") REFERENCES "escrow"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ledger_entry" ADD CONSTRAINT "ledger_entry_milestone_id_fkey" FOREIGN KEY ("milestone_id") REFERENCES "milestone"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ledger_entry" ADD CONSTRAINT "ledger_entry_chain_event_id_fkey" FOREIGN KEY ("chain_event_id") REFERENCES "chain_event"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ledger_entry" ADD CONSTRAINT "ledger_entry_deployment_id_fkey" FOREIGN KEY ("deployment_id") REFERENCES "contract_deployment"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "chain_cursor" ADD CONSTRAINT "chain_cursor_deployment_id_fkey" FOREIGN KEY ("deployment_id") REFERENCES "contract_deployment"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "chain_event" ADD CONSTRAINT "chain_event_deployment_id_fkey" FOREIGN KEY ("deployment_id") REFERENCES "contract_deployment"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "chain_event" ADD CONSTRAINT "chain_event_escrow_id_fkey" FOREIGN KEY ("escrow_id") REFERENCES "escrow"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "chain_tx" ADD CONSTRAINT "chain_tx_deployment_id_fkey" FOREIGN KEY ("deployment_id") REFERENCES "contract_deployment"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "chain_tx" ADD CONSTRAINT "chain_tx_escrow_id_fkey" FOREIGN KEY ("escrow_id") REFERENCES "escrow"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "chain_tx" ADD CONSTRAINT "chain_tx_settlement_instruction_id_fkey" FOREIGN KEY ("settlement_instruction_id") REFERENCES "settlement_instruction"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "onchain_role" ADD CONSTRAINT "onchain_role_deployment_id_fkey" FOREIGN KEY ("deployment_id") REFERENCES "contract_deployment"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "notification" ADD CONSTRAINT "notification_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "user"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "notification_preference" ADD CONSTRAINT "notification_preference_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "webhook_delivery" ADD CONSTRAINT "webhook_delivery_endpoint_id_fkey" FOREIGN KEY ("endpoint_id") REFERENCES "webhook_endpoint"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "deadline" ADD CONSTRAINT "deadline_escrow_id_fkey" FOREIGN KEY ("escrow_id") REFERENCES "escrow"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "deadline" ADD CONSTRAINT "deadline_milestone_id_fkey" FOREIGN KEY ("milestone_id") REFERENCES "milestone"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "deadline" ADD CONSTRAINT "deadline_dispute_id_fkey" FOREIGN KEY ("dispute_id") REFERENCES "dispute"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "client_objection" ADD CONSTRAINT "client_objection_milestone_id_fkey" FOREIGN KEY ("milestone_id") REFERENCES "milestone"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "client_objection" ADD CONSTRAINT "client_objection_submission_id_fkey" FOREIGN KEY ("submission_id") REFERENCES "milestone_submission"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "client_objection" ADD CONSTRAINT "client_objection_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "user"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "late_evidence_exception" ADD CONSTRAINT "late_evidence_exception_dispute_id_fkey" FOREIGN KEY ("dispute_id") REFERENCES "dispute"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "late_evidence_exception" ADD CONSTRAINT "late_evidence_exception_evidence_version_id_fkey" FOREIGN KEY ("evidence_version_id") REFERENCES "evidence_version"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "settlement_signer_profile" ADD CONSTRAINT "settlement_signer_profile_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "user"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

