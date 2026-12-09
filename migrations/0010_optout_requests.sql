-- Opt-out REQUESTS from the public form. Anonymous requests never block a domain automatically:
-- staff confirm them (which writes scan_optouts). Staff-only table: the tenant role has no access.
CREATE TABLE scan_optout_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  hostname text NOT NULL,
  email text NOT NULL,
  reason text,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','confirmed','rejected')),
  ip_hash text,
  handled_by uuid REFERENCES users(id) ON DELETE SET NULL,
  handled_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX scan_optout_requests_status_idx ON scan_optout_requests(status, created_at DESC);
REVOKE ALL ON scan_optout_requests FROM faultline_app;
