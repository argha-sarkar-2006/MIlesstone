-- INR rail on-chain notarization records (CaseRegistry writes).
CREATE TABLE IF NOT EXISTS "case_chain_record" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "escrow_id" UUID NOT NULL,
  "milestone_id" UUID,
  "dispute_id" UUID,
  "milestone_index" INTEGER NOT NULL,
  "kind" TEXT NOT NULL,
  "case_id" CHAR(66) NOT NULL,
  "args" JSONB NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'PENDING',
  "tx_hash" CHAR(66),
  "contract_address" VARCHAR(42),
  "block_number" BIGINT,
  "error" TEXT,
  "dedupe_key" TEXT NOT NULL,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "case_chain_record_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "case_chain_record_dedupe_key_key" ON "case_chain_record"("dedupe_key");
CREATE INDEX IF NOT EXISTS "case_chain_record_escrow_id_idx" ON "case_chain_record"("escrow_id");

ALTER TABLE "case_chain_record" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "case_chain_record" FORCE ROW LEVEL SECURITY;
DO $$
DECLARE
  app_role text := CASE WHEN EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'ml_app') THEN 'ml_app' ELSE 'PUBLIC' END;
BEGIN
  EXECUTE format($p$
    CREATE POLICY "case_chain_record_read" ON "case_chain_record" FOR SELECT TO %s USING (
      app_scope() IN ('system','platform_admin') OR app_is_escrow_creator(escrow_id) OR app_is_participant(escrow_id)
    );
    CREATE POLICY "case_chain_record_system_write" ON "case_chain_record" FOR ALL TO %s
      USING (app_scope() = 'system') WITH CHECK (app_scope() = 'system');
  $p$, app_role, app_role);
END $$;
