-- Messages from the marketing contact / demo-request form. Staff-only: written through the owner
-- connection by the route handler; the tenant role has no access. No email is sent.
CREATE TABLE contact_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  kind text NOT NULL CHECK (kind IN ('contact','demo')),
  name text NOT NULL,
  email text NOT NULL,
  company text,
  message text NOT NULL,
  ip_hash text,
  handled_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX contact_messages_created_idx ON contact_messages(created_at DESC);
REVOKE ALL ON contact_messages FROM faultline_app;
