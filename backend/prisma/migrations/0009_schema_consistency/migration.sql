-- Keep the Prisma datamodel and the existing hand-authored migrations aligned.
-- These operations are safe after the 0001-0008 migration chain has run.

ALTER TABLE "payment" DROP CONSTRAINT IF EXISTS "payment_deployment_id_fkey";
ALTER TABLE "ledger_entry" DROP CONSTRAINT IF EXISTS "ledger_entry_deployment_id_fkey";

ALTER TABLE "provider_beneficiary"
  ALTER COLUMN "id" SET DEFAULT gen_random_uuid(),
  ALTER COLUMN "created_at" SET DATA TYPE TIMESTAMPTZ(6),
  ALTER COLUMN "updated_at" SET DEFAULT CURRENT_TIMESTAMP,
  ALTER COLUMN "updated_at" SET DATA TYPE TIMESTAMPTZ(6);

ALTER TABLE "case_chain_record"
  ALTER COLUMN "id" SET DEFAULT gen_random_uuid();

ALTER TABLE "payment"
  ADD CONSTRAINT "payment_deployment_id_fkey"
  FOREIGN KEY ("deployment_id") REFERENCES "contract_deployment"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "ledger_entry"
  ADD CONSTRAINT "ledger_entry_deployment_id_fkey"
  FOREIGN KEY ("deployment_id") REFERENCES "contract_deployment"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
