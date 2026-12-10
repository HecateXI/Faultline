-- Growth Engine, part 3: operations (settings and kill switch, job queue, daily quota counters, runner liveness,
-- notifications, AI usage ledger, expenses, per-jurisdiction legal review). STAFF-ONLY.
-- Design: docs/growth/ARCHITECTURE.md. Settings semantics: src/server/growth/settings.ts.

CREATE TYPE growth_mode AS ENUM ('manual', 'supervised', 'autonomous');

-- Exactly one row (id = 1). No foreign keys on purpose, so `TRUNCATE users CASCADE` in test resets never removes it.
-- `config` is validated by zod in src/server/growth/settings.ts (missing keys take safe defaults).
CREATE TABLE growth_settings (
  id smallint PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  mode growth_mode NOT NULL DEFAULT 'supervised',
  kill_switch boolean NOT NULL DEFAULT false,
  kill_switch_reason text,
  kill_switch_changed_at timestamptz,
  kill_switch_changed_by uuid,                -- NULL = engaged by the system (e.g. a complaint)
  config jsonb NOT NULL DEFAULT '{}',
  autonomous_authorized_by uuid,
  autonomous_authorized_at timestamptz,
  autonomous_authorization jsonb,             -- {typedConfirmation, stepUpAt, readiness snapshot}
  version integer NOT NULL DEFAULT 1,         -- optimistic concurrency for updates
  updated_by uuid,
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (mode <> 'autonomous' OR (autonomous_authorized_by IS NOT NULL AND autonomous_authorized_at IS NOT NULL))
);
INSERT INTO growth_settings (id) VALUES (1);

-- Job queue (claimed with FOR UPDATE SKIP LOCKED by the growth runner, `pnpm growth`).
CREATE TYPE growth_job_status AS ENUM ('queued', 'running', 'succeeded', 'dead', 'cancelled');
CREATE TABLE growth_jobs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  type text NOT NULL CHECK (type IN (
    'discover', 'ingest', 'enrich_contacts', 'request_scan', 'await_scan', 'qualify', 'evaluate_eligibility',
    'draft_message', 'send_message', 'poll_inbox', 'classify_reply', 'draft_reply', 'schedule_followups',
    'retention', 'analytics_rollup')),
  status growth_job_status NOT NULL DEFAULT 'queued',
  payload jsonb NOT NULL DEFAULT '{}',        -- ids, not personal data (ingest batches are scrubbed after 7 days)
  result jsonb,
  idempotency_key text UNIQUE,                -- enqueueing the same key twice returns the first job
  priority smallint NOT NULL DEFAULT 0,       -- higher first
  attempts integer NOT NULL DEFAULT 0 CHECK (attempts >= 0),
  max_attempts integer NOT NULL DEFAULT 5 CHECK (max_attempts BETWEEN 1 AND 50),
  reschedules integer NOT NULL DEFAULT 0 CHECK (reschedules >= 0),   -- "not yet" outcomes (do not use attempts)
  run_after timestamptz NOT NULL DEFAULT now(),
  locked_by text,
  locked_at timestamptz,
  heartbeat_at timestamptz,
  last_error text,                            -- operator text only; never secrets or message bodies
  business_id uuid REFERENCES growth_businesses(id) ON DELETE CASCADE,
  initiated_by text NOT NULL DEFAULT 'system' CHECK (initiated_by IN ('system', 'staff')),
  created_by uuid REFERENCES users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  started_at timestamptz,
  finished_at timestamptz,
  CHECK (status <> 'running' OR locked_by IS NOT NULL)
);
CREATE INDEX growth_jobs_claim_idx ON growth_jobs(priority DESC, run_after, created_at) WHERE status = 'queued';
CREATE INDEX growth_jobs_running_idx ON growth_jobs(type, heartbeat_at) WHERE status = 'running';
CREATE INDEX growth_jobs_type_status_idx ON growth_jobs(type, status, finished_at DESC);
CREATE INDEX growth_jobs_business_idx ON growth_jobs(business_id) WHERE business_id IS NOT NULL;

-- Daily quota counters (discovery, scans, emails, AI calls ...), keyed by the LOCAL day of the growth timezone.
-- Incremented atomically only while below the cap (src/server/growth/settings.ts consumeQuota).
CREATE TABLE growth_daily_counters (
  day date NOT NULL,
  key text NOT NULL,
  count integer NOT NULL DEFAULT 0 CHECK (count >= 0),
  PRIMARY KEY (day, key)
);

-- Liveness of growth runner processes (separate from worker_heartbeats, which /api/health reads for scans).
CREATE TABLE growth_runner_heartbeats (
  runner_id text PRIMARY KEY,
  started_at timestamptz NOT NULL DEFAULT now(),
  last_seen_at timestamptz NOT NULL DEFAULT now(),
  active_jobs integer NOT NULL DEFAULT 0,
  handler_types text[] NOT NULL DEFAULT '{}'
);

-- In-app notifications for the founder (kill switch, budget thresholds, complaints, dead jobs, review queue).
CREATE TYPE growth_notification_severity AS ENUM ('info', 'warning', 'critical');
CREATE TABLE growth_notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  kind text NOT NULL,
  severity growth_notification_severity NOT NULL DEFAULT 'info',
  title text NOT NULL,
  body text NOT NULL,                         -- plain text, no personal data beyond what the founder needs
  meta jsonb NOT NULL DEFAULT '{}',
  dedupe_key text UNIQUE,
  created_at timestamptz NOT NULL DEFAULT now(),
  read_at timestamptz,
  read_by uuid REFERENCES users(id) ON DELETE SET NULL
);
CREATE INDEX growth_notifications_unread_idx ON growth_notifications(created_at DESC) WHERE read_at IS NULL;

-- AI ledger: every call reserves a worst-case cost first (status 'reserved'), then settles with real usage.
-- Month-to-date spend = completed cost + open reservations (+ cost of failed calls).
CREATE TYPE growth_ai_purpose AS ENUM ('qualify', 'draft_message', 'classify_reply', 'draft_reply', 'other');
CREATE TABLE growth_ai_usage (
  id bigserial PRIMARY KEY,
  purpose growth_ai_purpose NOT NULL,
  model text NOT NULL,
  status text NOT NULL DEFAULT 'reserved' CHECK (status IN ('reserved', 'completed', 'failed', 'released')),
  reserved_eur numeric(12,6) NOT NULL CHECK (reserved_eur >= 0),
  cost_eur numeric(12,6) CHECK (cost_eur >= 0),
  input_tokens integer, output_tokens integer, cache_read_tokens integer, cache_write_tokens integer,
  price_version text,
  cache_key text,
  request_id text,                            -- provider request id (no prompt or output stored here)
  business_id uuid REFERENCES growth_businesses(id) ON DELETE SET NULL,
  message_id uuid REFERENCES growth_messages(id) ON DELETE SET NULL,
  inbox_message_id uuid REFERENCES growth_inbox_messages(id) ON DELETE SET NULL,
  job_id uuid,
  error text,
  created_at timestamptz NOT NULL DEFAULT now(),
  completed_at timestamptz
);
CREATE INDEX growth_ai_usage_created_idx ON growth_ai_usage(created_at);
CREATE INDEX growth_ai_usage_purpose_idx ON growth_ai_usage(purpose, created_at);
CREATE INDEX growth_ai_usage_business_idx ON growth_ai_usage(business_id, purpose);
CREATE INDEX growth_ai_usage_open_idx ON growth_ai_usage(created_at) WHERE status = 'reserved';

-- Costs: manual entries (mailbox, domain, lawyer ...) and metered monthly roll-ups (AI from growth_ai_usage).
CREATE TYPE growth_expense_category AS ENUM ('ai', 'email', 'hosting', 'data', 'domain', 'legal', 'tools', 'other');
CREATE TABLE growth_expenses (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  kind text NOT NULL CHECK (kind IN ('manual', 'metered')),
  category growth_expense_category NOT NULL,
  description text NOT NULL CHECK (length(description) BETWEEN 1 AND 300),
  amount_cents integer NOT NULL CHECK (amount_cents >= 0),
  currency char(3) NOT NULL DEFAULT 'EUR' CHECK (currency ~ '^[A-Z]{3}$'),
  incurred_on date NOT NULL,
  period_month date CHECK (period_month = date_trunc('month', period_month)::date),
  source text,                                -- metered: 'growth_ai_usage'
  recorded_by uuid REFERENCES users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX growth_expenses_metered_key ON growth_expenses(category, period_month, source) WHERE kind = 'metered';
CREATE INDEX growth_expenses_incurred_idx ON growth_expenses(incurred_on);

-- Lawyer review per jurisdiction. Source of truth for "legalReview.status == approved" (the rules file's own
-- legalReview block is informational). An approval is bound to one rules version.
CREATE TYPE growth_legal_review_status AS ENUM ('pending', 'approved', 'rejected');
CREATE TABLE growth_legal_reviews (
  jurisdiction text PRIMARY KEY CHECK (jurisdiction ~ '^[A-Z]{2}$'),
  status growth_legal_review_status NOT NULL DEFAULT 'pending',
  rules_version text NOT NULL,
  reviewer text,                              -- name of the lawyer / firm
  reviewed_at date,
  notes text,
  recorded_by uuid REFERENCES users(id) ON DELETE SET NULL,
  recorded_at timestamptz NOT NULL DEFAULT now(),
  CHECK (status <> 'approved' OR (reviewer IS NOT NULL AND reviewed_at IS NOT NULL))
);

REVOKE ALL ON growth_settings, growth_jobs, growth_daily_counters, growth_runner_heartbeats, growth_notifications,
  growth_ai_usage, growth_expenses, growth_legal_reviews FROM faultline_app;
REVOKE ALL ON SEQUENCE growth_ai_usage_id_seq FROM faultline_app;
