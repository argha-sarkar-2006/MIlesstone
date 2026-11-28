-- Audit: append-only for ml_app [DEMO]
REVOKE UPDATE, DELETE, TRUNCATE ON audit_log FROM ml_app;
