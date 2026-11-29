-- Audit: append-only for ml_app [DEMO]
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'ml_app') THEN
    REVOKE UPDATE, DELETE, TRUNCATE ON audit_log FROM ml_app;
  END IF;
END $$;
