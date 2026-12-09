-- Tenant isolation. The web app connects as faultline_app (NOBYPASSRLS).
-- Each request sets app.org_id / app.user_id inside a transaction (see src/db/tenant.ts).
-- The worker, migrations and staff tools connect as faultline_owner (BYPASSRLS).
GRANT USAGE ON SCHEMA public TO faultline_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO faultline_app;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO faultline_app;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO faultline_app;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT USAGE, SELECT ON SEQUENCES TO faultline_app;
-- Staff-only data is never reachable from the tenant role.
REVOKE ALL ON leads, scan_optouts FROM faultline_app;
GRANT SELECT ON scan_optouts TO faultline_app;

CREATE FUNCTION app_org_id() RETURNS uuid LANGUAGE sql STABLE AS
  $$ SELECT nullif(current_setting('app.org_id', true), '')::uuid $$;
CREATE FUNCTION app_user_id() RETURNS uuid LANGUAGE sql STABLE AS
  $$ SELECT nullif(current_setting('app.user_id', true), '')::uuid $$;
-- 'anon' scope lets the public site read/create anonymous scans (org_id IS NULL) only.
CREATE FUNCTION app_anon_scope() RETURNS boolean LANGUAGE sql STABLE AS
  $$ SELECT coalesce(current_setting('app.anon', true), '') = 'on' $$;

ALTER TABLE organizations ENABLE ROW LEVEL SECURITY;
CREATE POLICY org_member ON organizations USING (
  id = app_org_id() OR id IN (SELECT org_id FROM memberships WHERE user_id = app_user_id()));
CREATE POLICY org_insert ON organizations FOR INSERT WITH CHECK (app_user_id() IS NOT NULL);

ALTER TABLE memberships ENABLE ROW LEVEL SECURITY;
CREATE POLICY membership_self ON memberships USING (user_id = app_user_id() OR org_id = app_org_id())
  WITH CHECK (org_id = app_org_id() OR user_id = app_user_id());

DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['sites','issues'] LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('CREATE POLICY tenant ON %I USING (org_id = app_org_id()) WITH CHECK (org_id = app_org_id())', t);
  END LOOP;
  FOREACH t IN ARRAY ARRAY['scans','scan_pages','artifacts','checks','findings'] LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('CREATE POLICY tenant ON %I USING (org_id = app_org_id() OR (org_id IS NULL AND app_anon_scope())) WITH CHECK (org_id = app_org_id() OR (org_id IS NULL AND app_anon_scope()))', t);
  END LOOP;
END $$;

ALTER TABLE audit_logs ENABLE ROW LEVEL SECURITY;
CREATE POLICY audit_read ON audit_logs FOR SELECT USING (org_id = app_org_id());
CREATE POLICY audit_write ON audit_logs FOR INSERT WITH CHECK (true);

ALTER TABLE usage_events ENABLE ROW LEVEL SECURITY;
CREATE POLICY usage_tenant ON usage_events USING (org_id = app_org_id()) WITH CHECK (org_id = app_org_id() OR org_id IS NULL);

-- Share links: resolve an unguessable token to its scan without exposing other rows.
CREATE FUNCTION resolve_share_token(p_token text) RETURNS TABLE (scan_id uuid, org_id uuid)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT s.id, s.org_id FROM scans s
  WHERE s.share_token = p_token AND length(p_token) >= 24
    AND (s.share_expires_at IS NULL OR s.share_expires_at > now())
$$;
REVOKE ALL ON FUNCTION resolve_share_token(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION resolve_share_token(text) TO faultline_app;

-- Membership bootstrap during sign-in happens before an org is selected.
CREATE FUNCTION user_memberships(p_user uuid) RETURNS TABLE (org_id uuid, role member_role, org_name text, org_slug text, plan plan_tier, kind org_kind)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT m.org_id, m.role, o.name, o.slug, o.plan, o.kind
  FROM memberships m JOIN organizations o ON o.id = m.org_id WHERE m.user_id = p_user ORDER BY m.created_at
$$;
REVOKE ALL ON FUNCTION user_memberships(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION user_memberships(uuid) TO faultline_app;
