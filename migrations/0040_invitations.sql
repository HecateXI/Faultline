-- App (dashboard): member invitations by copyable link.
-- An owner creates an invitation for a role; the link carries a random token and only its SHA-256 is stored.
-- Nothing is emailed: the owner copies the link and sends it themselves. Invitations expire, can be revoked,
-- and are single-use. Owners are never created by invitation (ownership is granted by changing a role).
CREATE TABLE invitations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  role member_role NOT NULL DEFAULT 'member' CHECK (role <> 'owner'),
  token_hash text NOT NULL UNIQUE,
  -- Free-text note of who the link is for (shown to the owner only; never verified, never emailed).
  note text CHECK (note IS NULL OR length(note) <= 120),
  created_by uuid REFERENCES users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL,
  accepted_at timestamptz,
  accepted_by uuid REFERENCES users(id) ON DELETE SET NULL,
  revoked_at timestamptz
);
CREATE INDEX invitations_org_idx ON invitations (org_id, created_at DESC);

ALTER TABLE invitations ENABLE ROW LEVEL SECURITY;
CREATE POLICY tenant ON invitations USING (org_id = app_org_id()) WITH CHECK (org_id = app_org_id());

-- The invitee is not a member yet, so RLS hides the row from them: resolve a token hash to a pending
-- invitation (and its organization's name) without exposing anything else.
CREATE FUNCTION resolve_invitation(p_hash text)
RETURNS TABLE (id uuid, org_id uuid, org_name text, role member_role, expires_at timestamptz)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT i.id, i.org_id, o.name, i.role, i.expires_at
  FROM invitations i JOIN organizations o ON o.id = i.org_id
  WHERE i.token_hash = p_hash AND length(p_hash) = 64
    AND i.accepted_at IS NULL AND i.revoked_at IS NULL AND i.expires_at > now()
$$;
REVOKE ALL ON FUNCTION resolve_invitation(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION resolve_invitation(text) TO faultline_app;
