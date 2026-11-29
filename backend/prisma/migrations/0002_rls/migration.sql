-- Roles. Migrations and SECURITY DEFINER functions are owned by ml_owner.
-- On managed Postgres (e.g. Prisma Postgres / Neon) where CREATE ROLE is restricted,
-- skip role creation and apply RLS policies to PUBLIC instead of ml_app.
DO $$
BEGIN
  IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'ml_owner') THEN
    CREATE ROLE ml_owner LOGIN BYPASSRLS;
  END IF;
  IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'ml_app') THEN
    CREATE ROLE ml_app LOGIN NOSUPERUSER NOBYPASSRLS;
  END IF;
  IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'ml_ai') THEN
    CREATE ROLE ml_ai LOGIN NOSUPERUSER NOBYPASSRLS;
  END IF;
EXCEPTION WHEN insufficient_privilege THEN
  RAISE NOTICE 'Skipping custom role creation on restricted Postgres';
END $$;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'ml_app') THEN
    GRANT USAGE ON SCHEMA public TO ml_app;
    GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO ml_app;
    ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO ml_app;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'ml_ai') THEN
    GRANT USAGE ON SCHEMA public TO ml_ai;
    GRANT SELECT ON milestone, evidence, evidence_version, evidence_snapshot, evidence_snapshot_item TO ml_ai;
    GRANT SELECT, INSERT, UPDATE ON ai_review TO ml_ai;
    GRANT INSERT ON outbox_event TO ml_ai;
  END IF;
END $$;

CREATE OR REPLACE FUNCTION app_user()  RETURNS uuid LANGUAGE sql STABLE AS $$ SELECT nullif(current_setting('app.current_user', true), '')::uuid $$;
CREATE OR REPLACE FUNCTION app_scope() RETURNS text LANGUAGE sql STABLE AS $$ SELECT coalesce(current_setting('app.scope', true), '') $$;

-- SECURITY DEFINER helpers (owned by ml_owner) avoid RLS recursion.
CREATE OR REPLACE FUNCTION app_is_escrow_creator(p_escrow uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS
  $$ SELECT EXISTS (SELECT 1 FROM escrow WHERE id = p_escrow AND created_by_id = app_user()) $$;
CREATE OR REPLACE FUNCTION app_participant_role(p_escrow uuid) RETURNS text LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS
  $$ SELECT role::text FROM escrow_participant WHERE escrow_id = p_escrow AND user_id = app_user() $$;
CREATE OR REPLACE FUNCTION app_is_participant(p_escrow uuid) RETURNS boolean LANGUAGE sql STABLE AS
  $$ SELECT app_participant_role(p_escrow) IS NOT NULL $$;
CREATE OR REPLACE FUNCTION app_is_offered_arbiter(p_dispute uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS
  $$ SELECT EXISTS (SELECT 1 FROM arbiter_assignment WHERE dispute_id = p_dispute AND arbiter_user_id = app_user() AND status = 'OFFERED') $$;
CREATE OR REPLACE FUNCTION app_is_accepted_arbiter(p_dispute uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS
  $$ SELECT EXISTS (SELECT 1 FROM arbiter_assignment a JOIN arbiter_conflict_declaration c ON c.assignment_id = a.id
                    WHERE a.dispute_id = p_dispute AND a.arbiter_user_id = app_user()
                      AND a.status = 'ACCEPTED' AND c.has_conflict = false) $$;
CREATE OR REPLACE FUNCTION app_signer_can_see(p_escrow uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS
  $$ SELECT EXISTS (SELECT 1 FROM settlement_signer_profile p WHERE p.user_id = app_user() AND p.active)
        AND EXISTS (SELECT 1 FROM settlement_instruction si WHERE si.escrow_id = p_escrow
                      AND (si.status IN ('PENDING_AUTHORIZATION','AUTHORIZED','BLOCKED_CONTRACT')
                           OR EXISTS (SELECT 1 FROM settlement_authorization sa
                                      WHERE sa.instruction_id = si.id AND sa.signer_user_id = app_user()))) $$;

-- Escrow [DEMO]
ALTER TABLE escrow ENABLE ROW LEVEL SECURITY; ALTER TABLE escrow FORCE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION app_client_accept_terms(p_escrow uuid, p_version int, p_terms_hash char(66), p_fingerprint char(66),
                                        p_policy jsonb, p_deployment uuid) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF app_participant_role(p_escrow) IS DISTINCT FROM 'CLIENT' THEN
    RAISE EXCEPTION 'caller is not the client participant' USING ERRCODE = '42501';
  END IF;
  UPDATE escrow SET status = 'AWAITING_FUNDING', terms_hash = p_terms_hash, funding_fingerprint = p_fingerprint,
         policy_snapshot = p_policy, deployment_id = p_deployment, awaiting_funding_at = now(), version = version + 1
   WHERE id = p_escrow AND status = 'DRAFT' AND version = p_version;
  IF NOT FOUND THEN RAISE EXCEPTION 'escrow not in DRAFT or stale version' USING ERRCODE = '40001'; END IF;
END $$;

-- Milestone [DEMO]
ALTER TABLE milestone ENABLE ROW LEVEL SECURITY; ALTER TABLE milestone FORCE ROW LEVEL SECURITY;

-- Evidence and evidence_version [DEMO]
ALTER TABLE evidence ENABLE ROW LEVEL SECURITY; ALTER TABLE evidence FORCE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION app_evidence_escrow(p_evidence uuid) RETURNS uuid LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS
  $$ SELECT escrow_id FROM evidence WHERE id = p_evidence $$;
CREATE OR REPLACE FUNCTION app_evidence_dispute(p_evidence uuid) RETURNS uuid LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS
  $$ SELECT dispute_id FROM evidence WHERE id = p_evidence $$;
ALTER TABLE evidence_version ENABLE ROW LEVEL SECURITY; ALTER TABLE evidence_version FORCE ROW LEVEL SECURITY;

DO $$
DECLARE
  app_role text := CASE WHEN EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'ml_app') THEN 'ml_app' ELSE 'PUBLIC' END;
BEGIN
  IF app_role = 'ml_app' THEN
    REVOKE ALL ON FUNCTION app_client_accept_terms FROM PUBLIC;
    GRANT EXECUTE ON FUNCTION app_client_accept_terms TO ml_app;
  END IF;

  EXECUTE format($p$
    CREATE POLICY escrow_read ON escrow FOR SELECT TO %s USING (
         app_scope() = 'system'
      OR created_by_id = app_user()
      OR app_is_participant(id)
      OR (app_scope() = 'arbiter' AND EXISTS (SELECT 1 FROM dispute d WHERE d.escrow_id = escrow.id
                                              AND (app_is_offered_arbiter(d.id) OR app_is_accepted_arbiter(d.id))))
      OR (app_scope() = 'signer' AND app_signer_can_see(id))
      OR app_scope() = 'platform_admin');
    CREATE POLICY escrow_write ON escrow FOR ALL TO %s
      USING (app_scope() = 'system' OR created_by_id = app_user())
      WITH CHECK (app_scope() = 'system' OR created_by_id = app_user());

    CREATE POLICY milestone_read ON milestone FOR SELECT TO %s USING (
      app_scope() IN ('system','platform_admin') OR app_is_escrow_creator(escrow_id) OR app_is_participant(escrow_id)
      OR (app_scope() = 'arbiter' AND EXISTS (SELECT 1 FROM dispute d WHERE d.milestone_id = milestone.id
                                              AND (app_is_offered_arbiter(d.id) OR app_is_accepted_arbiter(d.id))))
      OR (app_scope() = 'signer' AND app_signer_can_see(escrow_id)));
    CREATE POLICY milestone_write ON milestone FOR ALL TO %s
      USING (app_scope() = 'system' OR app_is_escrow_creator(escrow_id))
      WITH CHECK (app_scope() = 'system' OR app_is_escrow_creator(escrow_id));

    CREATE POLICY evidence_read ON evidence FOR SELECT TO %s USING (
      app_scope() IN ('system','platform_admin') OR app_is_escrow_creator(escrow_id) OR app_is_participant(escrow_id)
      OR (app_scope() = 'arbiter' AND dispute_id IS NOT NULL AND app_is_accepted_arbiter(dispute_id))
      OR (app_scope() = 'signer' AND app_signer_can_see(escrow_id)));
    CREATE POLICY evidence_participant_insert ON evidence FOR INSERT TO %s
      WITH CHECK (app_is_participant(escrow_id) AND created_by_id = app_user());
    CREATE POLICY evidence_system_write ON evidence FOR ALL TO %s
      USING (app_scope() = 'system') WITH CHECK (app_scope() = 'system');

    CREATE POLICY evidence_version_read ON evidence_version FOR SELECT TO %s USING (
      app_scope() IN ('system','platform_admin') OR app_is_escrow_creator(app_evidence_escrow(evidence_id))
      OR app_is_participant(app_evidence_escrow(evidence_id))
      OR (app_scope() = 'arbiter' AND app_evidence_dispute(evidence_id) IS NOT NULL AND app_is_accepted_arbiter(app_evidence_dispute(evidence_id)))
      OR (app_scope() = 'signer' AND app_signer_can_see(app_evidence_escrow(evidence_id))));
    CREATE POLICY evidence_version_participant_insert ON evidence_version FOR INSERT TO %s
      WITH CHECK (uploaded_by_id = app_user() AND app_is_participant(app_evidence_escrow(evidence_id)));
    CREATE POLICY evidence_version_participant_confirm ON evidence_version FOR UPDATE TO %s
      USING (uploaded_by_id = app_user() AND status = 'AWAITING_UPLOAD')
      WITH CHECK (uploaded_by_id = app_user() AND status IN ('AWAITING_UPLOAD','UPLOADED'));
    CREATE POLICY evidence_version_system_write ON evidence_version FOR ALL TO %s
      USING (app_scope() = 'system') WITH CHECK (app_scope() = 'system');
  $p$, app_role, app_role, app_role, app_role, app_role, app_role, app_role, app_role, app_role, app_role, app_role);

  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'ml_ai') THEN
    CREATE POLICY milestone_ai_read ON milestone FOR SELECT TO ml_ai USING (true);
    CREATE POLICY evidence_ai_read ON evidence FOR SELECT TO ml_ai USING (true);
    CREATE POLICY evidence_version_ai_read ON evidence_version FOR SELECT TO ml_ai USING (true);
  END IF;
END $$;
