-- Money and range CHECKs
ALTER TABLE milestone ADD CONSTRAINT milestone_amount_range
  CHECK (amount > 0 AND amount < 340282366920938463463374607431768211456);
ALTER TABLE milestone ADD CONSTRAINT milestone_money_conservation
  CHECK (released_amount >= 0 AND refunded_amount >= 0 AND released_amount + refunded_amount <= amount);
ALTER TABLE milestone ADD CONSTRAINT milestone_terminal_fully_allocated
  CHECK (status NOT IN ('SETTLED','REFUNDED') OR released_amount + refunded_amount = amount);
ALTER TABLE milestone ADD CONSTRAINT milestone_rejections_range CHECK (rejections BETWEEN 0 AND 2);
ALTER TABLE milestone ADD CONSTRAINT milestone_index_range      CHECK (index BETWEEN 0 AND 19);
ALTER TABLE escrow ADD CONSTRAINT escrow_milestone_count  CHECK (milestone_count BETWEEN 1 AND 20);
ALTER TABLE escrow ADD CONSTRAINT escrow_total_positive   CHECK (total_amount > 0);
ALTER TABLE escrow ADD CONSTRAINT escrow_windows_positive CHECK (work_window_sec > 0 AND review_window_sec > 0);
ALTER TABLE escrow ADD CONSTRAINT escrow_provider_rail_bigint CHECK (rail <> 'PROVIDER_INR' OR total_amount < 9223372036854775807);
ALTER TABLE escrow ADD CONSTRAINT escrow_bound_when_funded
  CHECK (status IN ('DRAFT','AWAITING_FUNDING','CANCELLED') OR chain_escrow_id IS NOT NULL);

-- Invariant 3: awards sum to the frozen balance wherever an allocation is stored
ALTER TABLE arbitration_decision ADD CONSTRAINT decision_allocation
  CHECK (freelancer_amount >= 0 AND client_amount >= 0 AND freelancer_amount + client_amount = frozen_amount
         AND resolution_type = 'HUMAN_ARBITRATION');
ALTER TABLE settlement_instruction ADD CONSTRAINT instruction_allocation
  CHECK (freelancer_amount >= 0 AND client_amount >= 0 AND freelancer_amount + client_amount = frozen_amount);
ALTER TABLE dispute_offer ADD CONSTRAINT offer_allocation CHECK (freelancer_amount >= 0 AND client_amount >= 0);
ALTER TABLE dispute ADD CONSTRAINT dispute_award_allocation
  CHECK (freelancer_award IS NULL OR (freelancer_award >= 0 AND client_award >= 0 AND freelancer_award + client_award = frozen_amount));
ALTER TABLE ai_review ADD CONSTRAINT ai_confidence_range CHECK (confidence IS NULL OR (confidence >= 0 AND confidence <= 1));

-- Platform role approvals: proposer != approver; ARBITER / SETTLEMENT_SIGNER need an approver to be ACTIVE
ALTER TABLE platform_role_grant ADD CONSTRAINT grant_two_person
  CHECK (approved_by_id IS NULL OR approved_by_id <> granted_by_id);
ALTER TABLE platform_role_grant ADD CONSTRAINT grant_active_needs_approval
  CHECK (status <> 'ACTIVE' OR role = 'SUPER_ADMIN' OR approved_by_id IS NOT NULL);

-- Sum of milestones == escrow total (deferred so a draft can be edited in one transaction)
CREATE FUNCTION check_escrow_total() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE e uuid; t numeric; n int; s numeric; c int; st text;
BEGIN
  IF TG_TABLE_NAME = 'escrow' THEN e := NEW.id; ELSIF TG_OP = 'DELETE' THEN e := OLD.escrow_id; ELSE e := NEW.escrow_id; END IF;
  SELECT total_amount, milestone_count, status INTO t, n, st FROM escrow WHERE id = e;
  IF t IS NULL THEN RETURN NULL; END IF;
  SELECT COALESCE(SUM(amount), 0), COUNT(*) INTO s, c FROM milestone WHERE escrow_id = e;
  IF st <> 'DRAFT' AND (s <> t OR c <> n) THEN
    RAISE EXCEPTION 'escrow %: milestones sum %/% <> total %/%', e, s, c, t, n USING ERRCODE = 'check_violation';
  END IF;
  RETURN NULL;
END $$;
CREATE CONSTRAINT TRIGGER milestone_sum_matches AFTER INSERT OR UPDATE OR DELETE ON milestone
  DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION check_escrow_total();
CREATE CONSTRAINT TRIGGER escrow_sum_matches AFTER UPDATE OF status, total_amount, milestone_count ON escrow
  DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION check_escrow_total();

-- Terms are frozen after DRAFT
CREATE FUNCTION forbid_terms_change() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF (SELECT status FROM escrow WHERE id = NEW.escrow_id) <> 'DRAFT'
     AND (NEW.amount, NEW.index, NEW.acceptance_criteria::text) IS DISTINCT FROM (OLD.amount, OLD.index, OLD.acceptance_criteria::text) THEN
    RAISE EXCEPTION 'milestone % terms are frozen', OLD.id;
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER milestone_terms_frozen BEFORE UPDATE ON milestone FOR EACH ROW EXECUTE FUNCTION forbid_terms_change();

-- Separation of duties: the settlement signer is not the arbiter
CREATE FUNCTION check_signer_not_arbiter() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE a_user uuid; a_addr text;
BEGIN
  SELECT p.user_id, d.arbiter_address INTO a_user, a_addr
    FROM arbitration_decision d JOIN arbiter_profile p ON p.id = d.arbiter_profile_id WHERE d.id = NEW.decision_id;
  IF NEW.signer_user_id = a_user OR lower(NEW.signer_address) = lower(a_addr) THEN
    RAISE EXCEPTION 'settlement signer must differ from the arbiter';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER settlement_authorization_sod BEFORE INSERT ON settlement_authorization
  FOR EACH ROW EXECUTE FUNCTION check_signer_not_arbiter();

-- Separation of duties: no user holds ACTIVE ARBITER + SETTLEMENT_SIGNER, and SUPER_ADMIN holds neither
CREATE FUNCTION check_platform_roles() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.status = 'ACTIVE' AND EXISTS (
       SELECT 1 FROM platform_role_grant g WHERE g.user_id = NEW.user_id AND g.status = 'ACTIVE' AND g.id <> NEW.id
         AND ((NEW.role IN ('ARBITER','SETTLEMENT_SIGNER') AND g.role IN ('ARBITER','SETTLEMENT_SIGNER','SUPER_ADMIN') AND g.role <> NEW.role)
           OR (NEW.role = 'SUPER_ADMIN' AND g.role IN ('ARBITER','SETTLEMENT_SIGNER')))) THEN
    RAISE EXCEPTION 'conflicting platform roles for user %', NEW.user_id;
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER platform_role_sod BEFORE INSERT OR UPDATE ON platform_role_grant FOR EACH ROW EXECUTE FUNCTION check_platform_roles();

-- Append-only tables (audit_log is done in 0003)
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'ml_app') THEN
    REVOKE UPDATE, DELETE, TRUNCATE ON ledger_entry, evidence_access_log, evidence_snapshot_item, settlement_authorization FROM ml_app;
  END IF;
END $$;

-- Timeline view (replaces project.md's EscrowEvent table)
CREATE VIEW escrow_timeline WITH (security_invoker = true) AS
  SELECT (a.metadata->>'escrowId')::uuid AS escrow_id, a.created_at AS occurred_at,
         a.action AS type, a.actor_type::text AS actor_type, a.from_state, a.to_state, a.reason, a.chain_tx_hash
    FROM audit_log a WHERE a.metadata ? 'escrowId'
  UNION ALL
  SELECT c.escrow_id, c.block_timestamp, 'chain.' || c.event_name, 'CHAIN', NULL, NULL, NULL, c.tx_hash
    FROM chain_event c WHERE c.escrow_id IS NOT NULL;
