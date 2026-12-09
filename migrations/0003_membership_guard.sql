-- A user may only add themselves to an organization that has no members yet (i.e. one they are creating).
CREATE FUNCTION org_has_members(p_org uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS
  $$ SELECT EXISTS (SELECT 1 FROM memberships WHERE org_id = p_org) $$;
REVOKE ALL ON FUNCTION org_has_members(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION org_has_members(uuid) TO faultline_app;
DROP POLICY membership_self ON memberships;
CREATE POLICY membership_read ON memberships FOR SELECT USING (user_id = app_user_id() OR org_id = app_org_id());
CREATE POLICY membership_insert ON memberships FOR INSERT WITH CHECK (
  org_id = app_org_id() OR (user_id = app_user_id() AND NOT org_has_members(org_id)));
CREATE POLICY membership_update ON memberships FOR UPDATE USING (org_id = app_org_id()) WITH CHECK (org_id = app_org_id());
CREATE POLICY membership_delete ON memberships FOR DELETE USING (org_id = app_org_id());
