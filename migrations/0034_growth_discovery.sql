-- Growth Engine, part 5: discovery (pipeline area). STAFF-ONLY, like every growth table.
-- Design: docs/growth/ARCHITECTURE.md (sections 3 and 10); code: src/server/growth/discovery/**.
--
-- Where business records come from is stored per record in growth_business_sources (0030). This migration adds the
-- operational side of discovery: the provider settings the founder controls, provider politeness state (back-off,
-- last request), a request log without payloads, discovery runs, and CSV imports with the founder's recorded rights.

-- Discovery settings (single row, id = 1). No foreign keys on purpose (survives `TRUNCATE users CASCADE` in tests,
-- like growth_settings). A missing row is recreated with these safe defaults; nothing runs until configured.
CREATE TABLE growth_discovery_settings (
  id smallint PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  -- Overpass API base URL (".../api"). NULL = OpenStreetMap discovery "needs configuration". The public main
  -- instance's usage policy does not allow systematic commercial use (docs/growth/PROVIDERS.md C.1): only point
  -- this at an instance whose policy allows it, and record why in overpass_policy_note.
  overpass_url text CHECK (overpass_url IS NULL OR (overpass_url ~ '^https?://' AND length(overpass_url) <= 300)),
  overpass_policy_note text CHECK (overpass_policy_note IS NULL OR length(overpass_policy_note) <= 1000),
  overpass_queries_per_day integer NOT NULL DEFAULT 10 CHECK (overpass_queries_per_day BETWEEN 0 AND 100),
  overpass_min_interval_seconds integer NOT NULL DEFAULT 10 CHECK (overpass_min_interval_seconds BETWEEN 5 AND 3600),
  overpass_timeout_seconds integer NOT NULL DEFAULT 60 CHECK (overpass_timeout_seconds BETWEEN 10 AND 180),
  overpass_max_bytes integer NOT NULL DEFAULT 16777216 CHECK (overpass_max_bytes BETWEEN 1048576 AND 134217728),
  -- Operator contact in the User-Agent (a role address or URL of the operator, never a person's private address).
  operator_contact text CHECK (operator_contact IS NULL OR length(operator_contact) <= 200),
  nightly_enabled boolean NOT NULL DEFAULT false,
  nightly_query jsonb NOT NULL DEFAULT '{}',       -- DiscoveryQuery for the nightly run
  version integer NOT NULL DEFAULT 1,
  updated_by uuid,                                  -- no FK (see above)
  updated_at timestamptz NOT NULL DEFAULT now()
);
INSERT INTO growth_discovery_settings (id) VALUES (1);

-- Politeness state per external provider: when we last asked, and until when we back off (429/504/Retry-After).
CREATE TABLE growth_provider_state (
  provider text PRIMARY KEY,
  last_request_at timestamptz,
  backoff_until timestamptz,
  consecutive_failures integer NOT NULL DEFAULT 0 CHECK (consecutive_failures >= 0),
  last_status integer,
  last_error text,
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- One row per request to an external data provider. No payloads: the query is stored as a hash, the answer as counts.
CREATE TABLE growth_provider_requests (
  id bigserial PRIMARY KEY,
  provider text NOT NULL,
  job_id uuid,
  query_sha256 text NOT NULL CHECK (query_sha256 ~ '^[0-9a-f]{64}$'),
  started_at timestamptz NOT NULL DEFAULT now(),
  duration_ms integer,
  http_status integer,
  outcome text NOT NULL CHECK (outcome IN ('ok', 'http_error', 'rate_limited', 'timeout', 'network', 'too_large', 'invalid_response')),
  elements integer,
  bytes integer,
  error text
);
CREATE INDEX growth_provider_requests_idx ON growth_provider_requests(provider, started_at DESC);

-- One discovery run (a `discover` job attempt): what was asked, what came back, what was handed to `ingest`.
CREATE TABLE growth_discovery_runs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  source text NOT NULL,
  job_id uuid,
  initiated_by text NOT NULL CHECK (initiated_by IN ('system', 'staff')),
  created_by uuid REFERENCES users(id) ON DELETE SET NULL,
  query jsonb NOT NULL,
  cursor_in text,
  next_cursor text,
  exhausted boolean,
  reserved integer NOT NULL DEFAULT 0 CHECK (reserved >= 0),
  returned integer NOT NULL DEFAULT 0 CHECK (returned >= 0),
  ingest_jobs integer NOT NULL DEFAULT 0 CHECK (ingest_jobs >= 0),
  status text NOT NULL CHECK (status IN ('running', 'succeeded', 'failed', 'backoff', 'refused')),
  error text,
  started_at timestamptz NOT NULL DEFAULT now(),
  finished_at timestamptz
);
CREATE INDEX growth_discovery_runs_idx ON growth_discovery_runs(started_at DESC);

-- A CSV list imported by the founder. The file itself is NOT kept (data minimisation): only its hash, the validation
-- outcome (row numbers and column names, never cell values) and the founder's written basis for having the right to
-- use the list. Every business created from it has a growth_business_sources row with source 'csv:<id>'.
CREATE TABLE growth_csv_imports (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  filename text NOT NULL CHECK (length(filename) BETWEEN 1 AND 200),
  content_sha256 text NOT NULL UNIQUE CHECK (content_sha256 ~ '^[0-9a-f]{64}$'),
  uploaded_by uuid REFERENCES users(id) ON DELETE SET NULL,
  rights_basis text NOT NULL CHECK (length(rights_basis) BETWEEN 20 AND 2000),
  rights_confirmation text NOT NULL,
  rights_confirmed_at timestamptz NOT NULL,
  rows_total integer NOT NULL CHECK (rows_total >= 0),
  rows_valid integer NOT NULL CHECK (rows_valid >= 0),
  rows_rejected integer NOT NULL CHECK (rows_rejected >= 0),
  row_errors jsonb NOT NULL DEFAULT '[]',
  status text NOT NULL CHECK (status IN ('ingesting', 'ingested', 'rejected')),
  ingest_jobs integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);

REVOKE ALL ON growth_discovery_settings, growth_provider_state, growth_provider_requests, growth_discovery_runs,
  growth_csv_imports FROM faultline_app;
REVOKE ALL ON SEQUENCE growth_provider_requests_id_seq FROM faultline_app;
