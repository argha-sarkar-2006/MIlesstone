-- Provider INR (Cashfree Sandbox) support: nullable EVM bindings + beneficiary registry
ALTER TABLE "escrow"
  ADD COLUMN IF NOT EXISTS "provider_escrow_ref" TEXT,
  ADD COLUMN IF NOT EXISTS "provider_order_status" TEXT;

CREATE UNIQUE INDEX IF NOT EXISTS "escrow_provider_escrow_ref_key"
  ON "escrow"("provider_escrow_ref");

ALTER TABLE "escrow_participant"
  ALTER COLUMN "wallet_address" DROP NOT NULL,
  ADD COLUMN IF NOT EXISTS "payout_beneficiary_id" TEXT;

ALTER TABLE "payment"
  ALTER COLUMN "deployment_id" DROP NOT NULL,
  ADD COLUMN IF NOT EXISTS "provider_metadata" JSONB;

CREATE INDEX IF NOT EXISTS "payment_provider_payment_id_idx"
  ON "payment"("provider_payment_id");

ALTER TABLE "ledger_entry"
  ALTER COLUMN "deployment_id" DROP NOT NULL;

CREATE TABLE IF NOT EXISTS "provider_beneficiary" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "user_id" UUID NOT NULL,
  "provider" TEXT NOT NULL DEFAULT 'cashfree',
  "cashfree_beneficiary_id" TEXT NOT NULL,
  "beneficiary_name" TEXT NOT NULL,
  "account_last4" VARCHAR(8),
  "ifsc" VARCHAR(16),
  "vpa" TEXT,
  "email" TEXT NOT NULL,
  "phone" VARCHAR(20) NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'VERIFIED',
  "provider_payload" JSONB,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "provider_beneficiary_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "provider_beneficiary_user_id_key"
  ON "provider_beneficiary"("user_id");
CREATE UNIQUE INDEX IF NOT EXISTS "provider_beneficiary_cashfree_beneficiary_id_key"
  ON "provider_beneficiary"("cashfree_beneficiary_id");

ALTER TABLE "provider_beneficiary"
  ADD CONSTRAINT "provider_beneficiary_user_id_fkey"
  FOREIGN KEY ("user_id") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Update bound-when-funded invariant to support PROVIDER_INR escrows backed by provider_escrow_ref
ALTER TABLE "escrow" DROP CONSTRAINT IF EXISTS "escrow_bound_when_funded";
ALTER TABLE "escrow" ADD CONSTRAINT "escrow_bound_when_funded"
  CHECK (
    "status" IN ('DRAFT', 'AWAITING_FUNDING', 'CANCELLED')
    OR ("rail" <> 'PROVIDER_INR' AND "chain_escrow_id" IS NOT NULL)
    OR ("rail" = 'PROVIDER_INR' AND "provider_escrow_ref" IS NOT NULL)
  );

-- Allow NULL deployment_id when accepting terms on PROVIDER_INR escrows
CREATE OR REPLACE FUNCTION app_client_accept_terms(
  p_escrow uuid,
  p_version int,
  p_terms_hash char(66),
  p_fingerprint char(66),
  p_policy jsonb,
  p_deployment uuid DEFAULT NULL
) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF app_participant_role(p_escrow) IS DISTINCT FROM 'CLIENT' THEN
    RAISE EXCEPTION 'caller is not the client participant' USING ERRCODE = '42501';
  END IF;
  UPDATE escrow
     SET status = 'AWAITING_FUNDING',
         terms_hash = p_terms_hash,
         funding_fingerprint = p_fingerprint,
         policy_snapshot = p_policy,
         deployment_id = p_deployment,
         awaiting_funding_at = now(),
         version = version + 1
   WHERE id = p_escrow AND status = 'DRAFT' AND version = p_version;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'escrow not in DRAFT or stale version' USING ERRCODE = '40001';
  END IF;
END $$;
-- RLS policy for provider_beneficiary
ALTER TABLE "provider_beneficiary" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "provider_beneficiary" FORCE ROW LEVEL SECURITY;
DO $$
DECLARE
  app_role text := CASE WHEN EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'ml_app') THEN 'ml_app' ELSE 'PUBLIC' END;
BEGIN
  IF app_role = 'ml_app' THEN
    REVOKE ALL ON FUNCTION app_client_accept_terms(uuid, int, char, char, jsonb, uuid) FROM PUBLIC;
    GRANT EXECUTE ON FUNCTION app_client_accept_terms(uuid, int, char, char, jsonb, uuid) TO ml_app;
  END IF;
  EXECUTE format(
    'CREATE POLICY "provider_beneficiary_owner_or_system" ON "provider_beneficiary" FOR ALL TO %s USING (app_scope() = ''system'' OR user_id = app_user()) WITH CHECK (app_scope() = ''system'' OR user_id = app_user())',
    app_role
  );
END $$;
