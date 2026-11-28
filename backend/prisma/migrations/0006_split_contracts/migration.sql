-- Split deployment: the vault (address) plus DisputeResolver and EvidenceRegistry.
-- Nullable so legacy single-contract deployments (e.g. 0xb68B…) stay valid.
ALTER TABLE "contract_deployment" ADD COLUMN IF NOT EXISTS "dispute_resolver_address" VARCHAR(42);
ALTER TABLE "contract_deployment" ADD COLUMN IF NOT EXISTS "evidence_registry_address" VARCHAR(42);
