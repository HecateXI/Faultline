-- Growth Engine, part 2: outreach (campaigns, prospect report links, messages, delivery events, inbox, reply drafts,
-- hash-only suppression list, compliance send log). STAFF-ONLY. Design: docs/growth/ARCHITECTURE.md.
--
-- Deliberate absences: there is no "opened" event type (we never track opens: no pixels, no click-tracking
-- redirects), and report links store no IP addresses or user agents.

CREATE TYPE growth_campaign_status AS ENUM ('draft', 'active', 'paused', 'archived');
CREATE TYPE growth_message_kind AS ENUM ('initial', 'followup', 'reply');
CREATE TYPE growth_message_status AS ENUM ('draft', 'needs_review', 'approved', 'scheduled', 'sending', 'sent', 'failed', 'cancelled');
CREATE TYPE growth_message_event_type AS ENUM ('delivered', 'deferred', 'bounced_hard', 'bounced_soft', 'complained', 'unsubscribed', 'replied', 'send_failed');
CREATE TYPE growth_reply_class AS ENUM (
  'interested', 'question', 'not_interested', 'objection', 'unsubscribe', 'out_of_office', 'auto_reply',
  'bounce', 'complaint', 'wrong_person', 'other', 'unknown');
CREATE TYPE growth_classification_method AS ENUM ('rules', 'ai', 'human');
CREATE TYPE growth_suppression_kind AS ENUM ('email', 'domain');
CREATE TYPE growth_suppression_reason AS ENUM ('unsubscribe_link', 'reply_objection', 'complaint', 'manual', 'hard_bounce', 'scan_optout');

CREATE TABLE growth_campaigns (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL CHECK (length(name) BETWEEN 1 AND 160),
  channel text NOT NULL DEFAULT 'email' CHECK (channel IN ('email')),
  target_countries text[] NOT NULL DEFAULT '{}',
  target_industries text[] NOT NULL DEFAULT '{}',
  languages text[] NOT NULL DEFAULT '{}',
  template_variants jsonb NOT NULL DEFAULT '[]',   -- TemplateVariant[] (src/server/growth/types.ts)
  min_score integer NOT NULL DEFAULT 60 CHECK (min_score BETWEEN 0 AND 100),
  min_severity severity NOT NULL DEFAULT 'high',
  follow_up_policy jsonb NOT NULL DEFAULT '{}',    -- FollowUpPolicy; capped by growth settings (max 1, >= 5 business days)
  status growth_campaign_status NOT NULL DEFAULT 'draft',
  approved_by uuid REFERENCES users(id) ON DELETE SET NULL,
  approved_at timestamptz,
  created_by uuid REFERENCES users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (status NOT IN ('active', 'paused') OR approved_at IS NOT NULL)
);
CREATE INDEX growth_campaigns_status_idx ON growth_campaigns(status);

-- Private, expiring, revocable link to a prospect's lead-scan report. The token itself is never stored (SHA-256
-- only). View counting without IPs or user agents; views are never used for sales scoring.
CREATE TABLE growth_report_links (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL REFERENCES growth_businesses(id) ON DELETE CASCADE,
  scan_id uuid NOT NULL REFERENCES scans(id) ON DELETE CASCADE,
  token_hash text NOT NULL UNIQUE CHECK (token_hash ~ '^[0-9a-f]{64}$'),
  expires_at timestamptz NOT NULL,
  revoked_at timestamptz,
  revoked_reason text,
  view_count integer NOT NULL DEFAULT 0 CHECK (view_count >= 0),
  first_viewed_at timestamptz,
  last_viewed_at timestamptz,
  created_by uuid REFERENCES users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX growth_report_links_business_idx ON growth_report_links(business_id);

-- One outbound email (initial, follow-up or reply). The legal footer is appended in code, never by AI.
CREATE TABLE growth_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  campaign_id uuid REFERENCES growth_campaigns(id) ON DELETE SET NULL,
  business_id uuid NOT NULL REFERENCES growth_businesses(id) ON DELETE CASCADE,
  contact_id uuid REFERENCES growth_contacts(id) ON DELETE CASCADE,
  parent_message_id uuid REFERENCES growth_messages(id) ON DELETE SET NULL,   -- follow-up -> initial
  kind growth_message_kind NOT NULL,
  status growth_message_status NOT NULL DEFAULT 'draft',
  language text NOT NULL DEFAULT 'en' CHECK (language IN ('en', 'nl', 'fr', 'de')),
  variant text,                               -- template variant id (A/B on wording, never on deliverability tricks)
  template_id text,
  subject text NOT NULL DEFAULT '',
  body_text text NOT NULL DEFAULT '',         -- includes the code-appended footer once validated
  body_html text,
  finding_ids jsonb NOT NULL DEFAULT '[]',    -- verified findings.id the message relies on
  report_link_id uuid REFERENCES growth_report_links(id) ON DELETE SET NULL,
  eligibility_evaluation_id uuid REFERENCES growth_eligibility_evaluations(id) ON DELETE SET NULL,
  generated_by text NOT NULL DEFAULT 'template' CHECK (generated_by IN ('template', 'ai', 'human')),
  ai_usage_id bigint,
  content_sha256 text CHECK (content_sha256 IS NULL OR content_sha256 ~ '^[0-9a-f]{64}$'),
  to_email text CHECK (to_email IS NULL OR to_email = lower(to_email)),
  to_domain text,                             -- registrable domain of to_email (touch limits)
  from_email text,
  recipient_timezone text,                    -- IANA zone used for the send window
  scheduled_for timestamptz,                  -- inside the recipient-local send window
  approval_method text CHECK (approval_method IN ('human', 'autonomous')),
  approved_by uuid REFERENCES users(id) ON DELETE SET NULL,
  approved_at timestamptz,
  provider text,                              -- MailTransport.kind that sent it ('sandbox', 'gmail', ...)
  provider_message_id text,
  provider_thread_id text,
  idempotency_key text NOT NULL UNIQUE,       -- one logical message = one key; sends are idempotent on it
  unsubscribe_token_hash text UNIQUE CHECK (unsubscribe_token_hash IS NULL OR unsubscribe_token_hash ~ '^[0-9a-f]{64}$'),
  attempts integer NOT NULL DEFAULT 0,
  error text,
  cancelled_reason text,
  sent_at timestamptz,
  created_by uuid REFERENCES users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (status NOT IN ('approved', 'scheduled', 'sending', 'sent') OR (approved_at IS NOT NULL AND approval_method IS NOT NULL)),
  CHECK (status <> 'sent' OR sent_at IS NOT NULL),
  CHECK (kind = 'reply' OR status IN ('draft', 'cancelled') OR contact_id IS NOT NULL)
);
CREATE UNIQUE INDEX growth_messages_provider_id_key ON growth_messages(provider, provider_message_id) WHERE provider_message_id IS NOT NULL;
CREATE INDEX growth_messages_status_idx ON growth_messages(status, scheduled_for);
CREATE INDEX growth_messages_business_idx ON growth_messages(business_id, created_at DESC);
CREATE INDEX growth_messages_contact_idx ON growth_messages(contact_id);
CREATE INDEX growth_messages_domain_idx ON growth_messages(to_domain, sent_at DESC) WHERE status = 'sent';
CREATE INDEX growth_messages_thread_idx ON growth_messages(provider_thread_id) WHERE provider_thread_id IS NOT NULL;

ALTER TABLE growth_eligibility_evaluations ADD CONSTRAINT growth_eligibility_message_fk
  FOREIGN KEY (message_id) REFERENCES growth_messages(id) ON DELETE SET NULL;

-- Delivery and recipient events. There is NO 'opened' type on purpose.
CREATE TABLE growth_message_events (
  id bigserial PRIMARY KEY,
  message_id uuid REFERENCES growth_messages(id) ON DELETE CASCADE,
  business_id uuid REFERENCES growth_businesses(id) ON DELETE CASCADE,
  type growth_message_event_type NOT NULL,
  source text NOT NULL CHECK (source IN ('provider', 'dsn', 'inbox', 'unsubscribe_link', 'manual', 'system')),
  external_id text,                           -- provider / DSN / inbox id, for dedupe
  detail jsonb NOT NULL DEFAULT '{}',
  occurred_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (type, external_id)
);
CREATE INDEX growth_message_events_message_idx ON growth_message_events(message_id, occurred_at DESC);
CREATE INDEX growth_message_events_type_idx ON growth_message_events(type, occurred_at DESC);
CREATE INDEX growth_message_events_business_idx ON growth_message_events(business_id);

-- Inbound email (replies, auto-replies, DSN bounce reports). Untrusted: stored and rendered as plain text only.
CREATE TABLE growth_inbox_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  provider text NOT NULL,                     -- InboxSource.kind
  provider_message_id text NOT NULL,
  thread_id text,
  in_reply_to text,
  "references" text[] NOT NULL DEFAULT '{}',
  from_email text NOT NULL,
  from_name text,
  to_emails text[] NOT NULL DEFAULT '{}',
  subject text NOT NULL DEFAULT '',
  text_body text NOT NULL DEFAULT '',         -- plain text only; HTML is converted to text before storage
  received_at timestamptz NOT NULL,
  headers jsonb NOT NULL DEFAULT '{}',        -- allow-listed headers only (Auto-Submitted, Content-Type, ...)
  is_auto_reply boolean NOT NULL DEFAULT false,
  is_dsn boolean NOT NULL DEFAULT false,
  dsn jsonb,                                  -- {action, status, finalRecipient}
  classification growth_reply_class,
  classification_confidence numeric(4,3) CHECK (classification_confidence BETWEEN 0 AND 1),
  classification_method growth_classification_method,
  classification_reasons text[] NOT NULL DEFAULT '{}',
  classified_at timestamptz,
  linked_message_id uuid REFERENCES growth_messages(id) ON DELETE SET NULL,
  business_id uuid REFERENCES growth_businesses(id) ON DELETE CASCADE,
  contact_id uuid REFERENCES growth_contacts(id) ON DELETE SET NULL,
  handled boolean NOT NULL DEFAULT false,
  handled_by uuid REFERENCES users(id) ON DELETE SET NULL,
  handled_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (provider, provider_message_id)
);
CREATE INDEX growth_inbox_unhandled_idx ON growth_inbox_messages(received_at DESC) WHERE handled = false;
CREATE INDEX growth_inbox_business_idx ON growth_inbox_messages(business_id);
CREATE INDEX growth_inbox_thread_idx ON growth_inbox_messages(thread_id);

ALTER TABLE growth_messages ADD COLUMN inbox_message_id uuid REFERENCES growth_inbox_messages(id) ON DELETE SET NULL;

-- Proposed answer to an inbound message. Always approved by a person; never sent automatically.
CREATE TABLE growth_reply_drafts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  inbox_message_id uuid NOT NULL REFERENCES growth_inbox_messages(id) ON DELETE CASCADE,
  business_id uuid REFERENCES growth_businesses(id) ON DELETE CASCADE,
  subject text NOT NULL DEFAULT '',
  body_text text NOT NULL DEFAULT '',
  language text NOT NULL DEFAULT 'en' CHECK (language IN ('en', 'nl', 'fr', 'de')),
  generated_by text NOT NULL CHECK (generated_by IN ('template', 'ai', 'human')),
  ai_usage_id bigint,
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'approved', 'discarded', 'sent')),
  message_id uuid REFERENCES growth_messages(id) ON DELETE SET NULL,   -- the outbound reply created on approval
  created_by uuid REFERENCES users(id) ON DELETE SET NULL,
  approved_by uuid REFERENCES users(id) ON DELETE SET NULL,
  approved_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX growth_reply_drafts_inbox_idx ON growth_reply_drafts(inbox_message_id);

-- Permanent, hash-only suppression list (COMPLIANCE_MATRIX 6.6). hash = HMAC-SHA-256(GROWTH_SUPPRESSION_KEY,
-- normalised value). No plaintext, no names, no free text. Never deleted by retention.
CREATE TABLE growth_suppressions (
  id bigserial PRIMARY KEY,
  kind growth_suppression_kind NOT NULL,
  hash text NOT NULL CHECK (hash ~ '^[0-9a-f]{64}$'),
  key_version smallint NOT NULL CHECK (key_version >= 1),
  reason growth_suppression_reason NOT NULL,
  source text NOT NULL CHECK (source IN ('unsubscribe_link', 'inbox', 'admin', 'provider', 'system', 'scan_optout')),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (kind, key_version, hash)
);

-- Compliance send log (COMPLIANCE_MATRIX 12, retention 3 years). Pseudonymous: the recipient is stored only as the
-- same keyed hash the suppression list uses, so the log survives erasure of the prospect's records.
CREATE TABLE growth_send_log (
  id bigserial PRIMARY KEY,
  message_id uuid,                            -- no FK: the message row may be erased; this log stays
  sent_at timestamptz NOT NULL,
  recipient_hash text NOT NULL CHECK (recipient_hash ~ '^[0-9a-f]{64}$'),
  domain_hash text NOT NULL CHECK (domain_hash ~ '^[0-9a-f]{64}$'),
  key_version smallint NOT NULL,
  kind growth_message_kind NOT NULL,
  jurisdiction text,
  recipient_type growth_recipient_type,
  contact_source growth_contact_source,
  decision growth_decision,
  rule_id text,
  rules_version text,
  evaluation_id uuid,
  evaluation_snapshot jsonb NOT NULL DEFAULT '{}',   -- evidence pointers of the send-time evaluation
  approval_method text CHECK (approval_method IN ('human', 'autonomous')),
  approved_by uuid,
  approved_at timestamptz,
  template_id text,
  content_sha256 text,
  finding_ids jsonb NOT NULL DEFAULT '[]',
  transport text NOT NULL,
  provider_message_id text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX growth_send_log_sent_idx ON growth_send_log(sent_at);
CREATE INDEX growth_send_log_domain_idx ON growth_send_log(domain_hash, sent_at DESC);
CREATE UNIQUE INDEX growth_send_log_message_key ON growth_send_log(message_id) WHERE message_id IS NOT NULL;

REVOKE ALL ON growth_campaigns, growth_report_links, growth_messages, growth_message_events, growth_inbox_messages,
  growth_reply_drafts, growth_suppressions, growth_send_log FROM faultline_app;
REVOKE ALL ON SEQUENCE growth_message_events_id_seq, growth_suppressions_id_seq, growth_send_log_id_seq FROM faultline_app;
