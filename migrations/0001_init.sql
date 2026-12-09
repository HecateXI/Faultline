-- Faultline initial schema. Hand-written SQL migrations are the source of truth;
-- src/db/schema.ts mirrors them for typed queries.
CREATE EXTENSION IF NOT EXISTS pgcrypto;
CREATE EXTENSION IF NOT EXISTS citext;

CREATE TYPE plan_tier AS ENUM ('free','starter','professional','agency');
CREATE TYPE org_kind AS ENUM ('business','agency');
CREATE TYPE member_role AS ENUM ('owner','admin','member','viewer');
CREATE TYPE scan_kind AS ENUM ('public','authorized');           -- public = passive, non-intrusive only
CREATE TYPE scan_origin AS ENUM ('free','dashboard','scheduled','retest','lead');
CREATE TYPE scan_status AS ENUM ('queued','running','completed','failed','blocked','canceled');
CREATE TYPE check_status AS ENUM ('passed','failed','suspected','untested','not_applicable');
CREATE TYPE severity AS ENUM ('critical','high','medium','low');
CREATE TYPE confidence AS ENUM ('confirmed','suspected');
CREATE TYPE difficulty AS ENUM ('easy','moderate','hard');
CREATE TYPE issue_status AS ENUM ('open','resolved','ignored');
CREATE TYPE site_schedule AS ENUM ('manual','weekly','daily');
CREATE TYPE lead_status AS ENUM ('new','scanned','reviewed','approved','contacted','replied','won','lost','do_not_contact');

CREATE TABLE users (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email citext NOT NULL UNIQUE,
  name text NOT NULL,
  password_hash text NOT NULL,
  is_staff boolean NOT NULL DEFAULT false,
  locale text NOT NULL DEFAULT 'en',
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  token_hash text NOT NULL UNIQUE,
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  active_org_id uuid,
  ip_hash text,
  user_agent text,
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL
);
CREATE INDEX sessions_user_idx ON sessions(user_id);

CREATE TABLE organizations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  slug text NOT NULL UNIQUE,
  kind org_kind NOT NULL DEFAULT 'business',
  plan plan_tier NOT NULL DEFAULT 'free',
  branding jsonb NOT NULL DEFAULT '{}',     -- {logoKey, accentColor, reportFooter} (agency white-label)
  settings jsonb NOT NULL DEFAULT '{}',
  is_demo boolean NOT NULL DEFAULT false,   -- demo data is always flagged
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE memberships (
  org_id uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  role member_role NOT NULL DEFAULT 'member',
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (org_id, user_id)
);
CREATE INDEX memberships_user_idx ON memberships(user_id);

CREATE TABLE sites (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  name text NOT NULL,
  url text NOT NULL,                        -- normalized start URL
  hostname text NOT NULL,
  client_name text,                         -- agency: which client this site belongs to
  verification_token text NOT NULL,
  verified_at timestamptz,                  -- domain ownership verified (required for authorized tests)
  verification_method text,
  schedule site_schedule NOT NULL DEFAULT 'manual',
  next_scan_at timestamptz,
  settings jsonb NOT NULL DEFAULT '{}',
  last_scan_id uuid,
  last_score integer,
  archived_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (org_id, hostname)
);

CREATE TABLE scans (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id uuid REFERENCES organizations(id) ON DELETE CASCADE,   -- NULL = anonymous free scan
  site_id uuid REFERENCES sites(id) ON DELETE CASCADE,
  created_by uuid REFERENCES users(id) ON DELETE SET NULL,
  target_url text NOT NULL,
  hostname text NOT NULL,
  kind scan_kind NOT NULL DEFAULT 'public',
  origin scan_origin NOT NULL,
  status scan_status NOT NULL DEFAULT 'queued',
  limits jsonb NOT NULL,                    -- ScanLimits snapshot enforced by the worker
  progress jsonb NOT NULL DEFAULT '{}',     -- ScanProgress for live UI
  stats jsonb NOT NULL DEFAULT '{}',        -- ScanStats
  score integer,                            -- NULL when not enough tested checks
  score_breakdown jsonb,                    -- ScoreBreakdown (fully explains the score)
  error text,
  attempts integer NOT NULL DEFAULT 0,
  locked_by text,
  heartbeat_at timestamptz,
  share_token text UNIQUE,                  -- unguessable; report links are noindex
  share_expires_at timestamptz,
  requester_ip_hash text,
  engine_version text,
  queued_at timestamptz NOT NULL DEFAULT now(),
  started_at timestamptz,
  finished_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX scans_queue_idx ON scans(status, queued_at) WHERE status IN ('queued','running');
CREATE INDEX scans_site_idx ON scans(site_id, created_at DESC);
CREATE INDEX scans_org_idx ON scans(org_id, created_at DESC);
CREATE INDEX scans_host_idx ON scans(hostname, created_at DESC);

CREATE TABLE scan_pages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  scan_id uuid NOT NULL REFERENCES scans(id) ON DELETE CASCADE,
  org_id uuid,
  url text NOT NULL,
  final_url text,
  status_code integer,
  title text,
  depth integer NOT NULL DEFAULT 0,
  page_type text,                           -- home|contact|booking|checkout|pricing|about|other
  metrics jsonb NOT NULL DEFAULT '{}',      -- per-viewport timings
  screenshots jsonb NOT NULL DEFAULT '{}',  -- {desktop: artifactId, mobile: artifactId}
  error text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX scan_pages_scan_idx ON scan_pages(scan_id);

CREATE TABLE artifacts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  scan_id uuid NOT NULL REFERENCES scans(id) ON DELETE CASCADE,
  org_id uuid,
  kind text NOT NULL,                       -- screenshot|element_screenshot|html_excerpt|pdf
  storage_key text NOT NULL,
  content_type text NOT NULL,
  bytes integer NOT NULL,
  width integer, height integer,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX artifacts_scan_idx ON artifacts(scan_id);

-- Every check that was attempted, including passed/untested, so scores are explainable.
CREATE TABLE checks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  scan_id uuid NOT NULL REFERENCES scans(id) ON DELETE CASCADE,
  org_id uuid,
  check_key text NOT NULL,
  category text NOT NULL,
  status check_status NOT NULL,
  title text NOT NULL,
  summary text NOT NULL,
  weight integer NOT NULL DEFAULT 1,
  details jsonb NOT NULL DEFAULT '{}'
);
CREATE INDEX checks_scan_idx ON checks(scan_id);

-- Long-lived issue per site, identified by a stable fingerprint across scans.
CREATE TABLE issues (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  site_id uuid NOT NULL REFERENCES sites(id) ON DELETE CASCADE,
  fingerprint text NOT NULL,
  check_key text NOT NULL,
  category text NOT NULL,
  severity severity NOT NULL,
  confidence confidence NOT NULL,
  title text NOT NULL,
  status issue_status NOT NULL DEFAULT 'open',
  recurrences integer NOT NULL DEFAULT 0,   -- times it came back after being resolved
  first_scan_id uuid, last_seen_scan_id uuid, latest_finding_id uuid,
  first_detected_at timestamptz NOT NULL DEFAULT now(),
  last_seen_at timestamptz NOT NULL DEFAULT now(),
  resolved_at timestamptz,
  ignored_reason text,
  UNIQUE (site_id, fingerprint)
);
CREATE INDEX issues_org_idx ON issues(org_id, status);

-- Immutable observation of a problem in one scan, with evidence.
CREATE TABLE findings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  scan_id uuid NOT NULL REFERENCES scans(id) ON DELETE CASCADE,
  org_id uuid,
  issue_id uuid REFERENCES issues(id) ON DELETE SET NULL,
  fingerprint text NOT NULL,
  check_key text NOT NULL,
  category text NOT NULL,
  severity severity NOT NULL,
  confidence confidence NOT NULL,
  title text NOT NULL,
  explanation text NOT NULL,                -- plain language
  impact text NOT NULL,                     -- potential business impact (never a fabricated number)
  recommendation text NOT NULL,
  difficulty difficulty NOT NULL,
  page_url text,
  viewport text,                            -- desktop|mobile|both
  evidence jsonb NOT NULL DEFAULT '[]',     -- Evidence[]
  repro_steps jsonb NOT NULL DEFAULT '[]',  -- string[]
  affected_count integer NOT NULL DEFAULT 1,
  rank integer NOT NULL DEFAULT 0,          -- priority order within the scan (0 = fix first)
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX findings_scan_idx ON findings(scan_id, rank);
CREATE INDEX findings_issue_idx ON findings(issue_id);

CREATE TABLE leads (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_name text NOT NULL,
  website text NOT NULL,
  hostname text NOT NULL,
  country text, language text, industry text,
  contact_name text, contact_email text, contact_phone text,
  contact_is_generic_address boolean,       -- info@/contact@ of a legal person (direct-marketing rules differ)
  status lead_status NOT NULL DEFAULT 'new',
  scan_id uuid REFERENCES scans(id) ON DELETE SET NULL,
  verified_finding_ids jsonb NOT NULL DEFAULT '[]',  -- findings the founder verified by hand
  outreach_draft jsonb,                     -- {subject, body, language, generatedAt}
  outreach_approved_at timestamptz,
  notes text,
  next_action_at timestamptz,
  created_by uuid REFERENCES users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE audit_logs (
  id bigserial PRIMARY KEY,
  org_id uuid,
  user_id uuid,
  action text NOT NULL,
  target_type text, target_id text,
  meta jsonb NOT NULL DEFAULT '{}',
  ip_hash text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX audit_org_idx ON audit_logs(org_id, created_at DESC);

CREATE TABLE rate_limits (
  key text NOT NULL,
  window_start timestamptz NOT NULL,
  count integer NOT NULL DEFAULT 0,
  PRIMARY KEY (key, window_start)
);

CREATE TABLE usage_events (
  id bigserial PRIMARY KEY,
  org_id uuid,
  kind text NOT NULL,                       -- scan|page|ai_call
  quantity numeric NOT NULL DEFAULT 1,
  meta jsonb NOT NULL DEFAULT '{}',
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX usage_org_idx ON usage_events(org_id, kind, created_at);

-- Domains whose owners asked not to be scanned.
CREATE TABLE scan_optouts (
  hostname text PRIMARY KEY,
  reason text,
  created_at timestamptz NOT NULL DEFAULT now()
);
