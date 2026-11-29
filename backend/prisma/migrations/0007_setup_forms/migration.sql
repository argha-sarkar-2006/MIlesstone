-- Migration: 0007_setup_forms
-- FreelancerProfile, ClientProfile, ProjectSetup, ProjectSetupStatus

CREATE TYPE "ProjectSetupStatus" AS ENUM (
  'DRAFT',
  'PENDING_FREELANCER',
  'PENDING_CLIENT',
  'SIGNED',
  'ACTIVE'
);

CREATE TABLE "freelancer_profile" (
  "id"                    UUID        NOT NULL DEFAULT gen_random_uuid(),
  "user_id"               UUID        NOT NULL UNIQUE,
  "full_name"             TEXT,
  "photo_url"             TEXT,
  "headline"              TEXT,
  "bio"                   VARCHAR(500),
  "location"              TEXT,
  "languages"             TEXT[]      NOT NULL DEFAULT '{}',
  "category"              TEXT,
  "skills"                TEXT[]      NOT NULL DEFAULT '{}',
  "experience_level"      TEXT,
  "portfolio"             JSONB       NOT NULL DEFAULT '[]',
  "github_url"            TEXT,
  "behance_url"           TEXT,
  "rate_type"             TEXT,
  "rate_amount"           NUMERIC(12, 2),
  "weekly_hours"          INT,
  "start_date"            TIMESTAMPTZ,
  "timezone"              TEXT,
  "verification_id_url"   TEXT,
  "verification_selfie"   TEXT,
  "verification_status"   TEXT        NOT NULL DEFAULT 'UNVERIFIED',
  "payout_method"         JSONB,
  "agreements_accepted"   JSONB,
  "current_step"          INT         NOT NULL DEFAULT 1,
  "is_complete"           BOOLEAN     NOT NULL DEFAULT FALSE,
  "submitted_at"          TIMESTAMPTZ,
  "created_at"            TIMESTAMPTZ NOT NULL DEFAULT now(),
  "updated_at"            TIMESTAMPTZ NOT NULL DEFAULT now(),

  CONSTRAINT "freelancer_profile_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "freelancer_profile_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "user" ("id") ON DELETE CASCADE
);

CREATE TABLE "client_profile" (
  "id"                        UUID        NOT NULL DEFAULT gen_random_uuid(),
  "user_id"                   UUID        NOT NULL UNIQUE,
  "company_or_name"           TEXT,
  "logo_url"                  TEXT,
  "industry"                  TEXT,
  "company_size"              TEXT,
  "website"                   TEXT,
  "contact_email"             TEXT,
  "contact_phone"             TEXT,
  "location"                  TEXT,
  "timezone"                  TEXT,
  "typical_budget_range"      TEXT,
  "hiring_urgency"            TEXT,
  "preferred_freelancer_level" TEXT,
  "communication_style"       TEXT,
  "payment_method"            JSONB,
  "business_reg_or_tax_id"    TEXT,
  "agreements_accepted"       JSONB,
  "current_step"              INT         NOT NULL DEFAULT 1,
  "is_complete"               BOOLEAN     NOT NULL DEFAULT FALSE,
  "submitted_at"              TIMESTAMPTZ,
  "created_at"                TIMESTAMPTZ NOT NULL DEFAULT now(),
  "updated_at"                TIMESTAMPTZ NOT NULL DEFAULT now(),

  CONSTRAINT "client_profile_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "client_profile_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "user" ("id") ON DELETE CASCADE
);

CREATE TABLE "project_setup" (
  "id"                          UUID                  NOT NULL DEFAULT gen_random_uuid(),
  "escrow_id"                   UUID,
  "client_id"                   UUID                  NOT NULL,
  "freelancer_id"               UUID                  NOT NULL,
  "status"                      "ProjectSetupStatus"  NOT NULL DEFAULT 'DRAFT',
  "title"                       TEXT,
  "overview"                    TEXT,
  "deliverables"                TEXT[]                NOT NULL DEFAULT '{}',
  "start_date"                  TIMESTAMPTZ,
  "target_end_date"             TIMESTAMPTZ,
  "payment_type"                TEXT                  NOT NULL DEFAULT 'FIXED',
  "total_budget"                NUMERIC(12, 2),
  "hourly_rate"                 NUMERIC(12, 2),
  "milestones"                  JSONB                 NOT NULL DEFAULT '[]',
  "escrow_enabled"              BOOLEAN               NOT NULL DEFAULT TRUE,
  "escrow_terms"                TEXT,
  "communication_channel"       TEXT,
  "communication_channel_detail" TEXT,
  "access_resources"            JSONB                 NOT NULL DEFAULT '[]',
  "revisions_allowed"           INT                   NOT NULL DEFAULT 2,
  "ip_ownership"                TEXT                  NOT NULL DEFAULT 'CLIENT',
  "confidentiality_notes"       TEXT,
  "cancellation_terms"          TEXT,
  "freelancer_confirmed_scope"  BOOLEAN               NOT NULL DEFAULT FALSE,
  "freelancer_confirmed_scope_at" TIMESTAMPTZ,
  "client_signed"               BOOLEAN               NOT NULL DEFAULT FALSE,
  "client_signed_at"            TIMESTAMPTZ,
  "freelancer_signed"           BOOLEAN               NOT NULL DEFAULT FALSE,
  "freelancer_signed_at"        TIMESTAMPTZ,
  "created_at"                  TIMESTAMPTZ           NOT NULL DEFAULT now(),
  "updated_at"                  TIMESTAMPTZ           NOT NULL DEFAULT now(),

  CONSTRAINT "project_setup_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "project_setup_client_id_fkey" FOREIGN KEY ("client_id") REFERENCES "user" ("id"),
  CONSTRAINT "project_setup_freelancer_id_fkey" FOREIGN KEY ("freelancer_id") REFERENCES "user" ("id")
);

CREATE INDEX "project_setup_client_id_idx" ON "project_setup" ("client_id");
CREATE INDEX "project_setup_freelancer_id_idx" ON "project_setup" ("freelancer_id");
