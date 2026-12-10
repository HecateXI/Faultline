-- Growth Engine, part 4: admin second factor (TOTP, recovery codes, elevated admin sessions) and revenue records
-- (channels/attribution, customers, payments; manual until billing exists). STAFF-ONLY.
-- Design: docs/growth/ARCHITECTURE.md; code: src/server/growth/admin-session.ts, admin-auth.ts.

-- TOTP (RFC 6238) enrolment per staff user. The shared secret is encrypted at rest (AES-256-GCM, key derived from
-- SESSION_SECRET with HKDF). last_used_step blocks code replay.
CREATE TABLE growth_admin_totp (
  user_id uuid PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  secret_enc text NOT NULL,
  confirmed_at timestamptz,                   -- NULL while enrolment is pending
  last_used_step bigint,
  failed_attempts integer NOT NULL DEFAULT 0 CHECK (failed_attempts >= 0),
  locked_until timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- Single-use recovery codes, stored only as keyed hashes.
CREATE TABLE growth_admin_recovery_codes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  code_hash text NOT NULL UNIQUE CHECK (code_hash ~ '^[0-9a-f]{64}$'),
  used_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX growth_admin_recovery_user_idx ON growth_admin_recovery_codes(user_id) WHERE used_at IS NULL;

-- Elevated admin state, server-side and bound to the normal login session (signing out deletes it via cascade).
CREATE TABLE growth_admin_sessions (
  session_id uuid PRIMARY KEY REFERENCES sessions(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  elevated_at timestamptz NOT NULL,
  expires_at timestamptz NOT NULL,
  step_up_at timestamptz,                     -- last re-verification; dangerous actions need it within 5 minutes
  method text NOT NULL CHECK (method IN ('totp', 'recovery_code')),
  ip_hash text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX growth_admin_sessions_user_idx ON growth_admin_sessions(user_id);

-- Where a business or customer came from. Outbound email is only one channel among several.
CREATE TYPE growth_channel AS ENUM (
  'inbound', 'partner_application', 'referral', 'affiliate', 'newsletter_optin', 'free_scan_conversion',
  'organic', 'outbound_email', 'other');
CREATE TABLE growth_attributions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  channel growth_channel NOT NULL,
  business_id uuid REFERENCES growth_businesses(id) ON DELETE SET NULL,
  org_id uuid REFERENCES organizations(id) ON DELETE SET NULL,
  campaign_id uuid REFERENCES growth_campaigns(id) ON DELETE SET NULL,
  message_id uuid REFERENCES growth_messages(id) ON DELETE SET NULL,
  partner_name text,
  source_detail text,                         -- e.g. referral code, landing page, event name (no personal data)
  occurred_at timestamptz NOT NULL DEFAULT now(),
  recorded_by uuid REFERENCES users(id) ON DELETE SET NULL,
  note text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX growth_attributions_channel_idx ON growth_attributions(channel, occurred_at DESC);
CREATE INDEX growth_attributions_org_idx ON growth_attributions(org_id);

CREATE TYPE growth_customer_status AS ENUM ('trial', 'active', 'paused', 'cancelled');
CREATE TABLE growth_customers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id uuid REFERENCES organizations(id) ON DELETE SET NULL,
  business_id uuid REFERENCES growth_businesses(id) ON DELETE SET NULL,
  name text NOT NULL CHECK (length(name) BETWEEN 1 AND 200),
  plan text NOT NULL CHECK (plan IN ('starter', 'professional', 'studio', 'agency', 'one_off_report', 'repair', 'other')),
  status growth_customer_status NOT NULL DEFAULT 'active',
  attribution_id uuid REFERENCES growth_attributions(id) ON DELETE SET NULL,
  started_at timestamptz NOT NULL,
  cancelled_at timestamptz,
  note text,
  recorded_by uuid REFERENCES users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (status <> 'cancelled' OR cancelled_at IS NOT NULL)
);
CREATE UNIQUE INDEX growth_customers_org_key ON growth_customers(org_id) WHERE org_id IS NOT NULL;

CREATE TYPE growth_payment_status AS ENUM ('pending', 'paid', 'refunded', 'failed', 'cancelled');
CREATE TYPE growth_payment_method AS ENUM ('bank_transfer', 'card', 'direct_debit', 'cash', 'other');
CREATE TABLE growth_payments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  customer_id uuid NOT NULL REFERENCES growth_customers(id) ON DELETE CASCADE,
  amount_cents integer NOT NULL CHECK (amount_cents >= 0),   -- excl. VAT
  currency char(3) NOT NULL DEFAULT 'EUR' CHECK (currency ~ '^[A-Z]{3}$'),
  period_start date,
  period_end date,
  method growth_payment_method NOT NULL,
  status growth_payment_status NOT NULL DEFAULT 'pending',
  paid_at timestamptz,
  reference text,                             -- invoice number / bank reference
  recorded_by uuid REFERENCES users(id) ON DELETE SET NULL,
  note text,
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (period_end IS NULL OR period_start IS NULL OR period_end >= period_start),
  CHECK (status <> 'paid' OR paid_at IS NOT NULL)
);
CREATE INDEX growth_payments_customer_idx ON growth_payments(customer_id, period_start);
CREATE INDEX growth_payments_paid_idx ON growth_payments(paid_at) WHERE status = 'paid';

REVOKE ALL ON growth_admin_totp, growth_admin_recovery_codes, growth_admin_sessions, growth_attributions,
  growth_customers, growth_payments FROM faultline_app;
