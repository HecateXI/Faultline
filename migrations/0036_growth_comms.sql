-- Growth Engine, communications (AI client, drafting, sending, unsubscribe, inbox). STAFF-ONLY.
-- Design: docs/growth/ARCHITECTURE.md (section 3 data flow) and src/server/growth/{ai,outreach,email,inbox}/**.
--
-- Deliberate absences: no open/click tracking of any kind; no plaintext email address in any table that outlives
-- the prospect's records (unsubscribe tokens and transmissions keep hashes or cascade with the message).

-- Editable core of a draft (the body WITHOUT the code-appended legal footer), the verified facts it was allowed to
-- use, and the validator's verdict. growth_messages.body_text/body_html hold the final text (core + footer).
CREATE TABLE growth_message_drafts (
  message_id uuid PRIMARY KEY REFERENCES growth_messages(id) ON DELETE CASCADE,
  body_core text NOT NULL,
  facts jsonb NOT NULL DEFAULT '{}',          -- DraftFacts: finding ids, pages, numbers, urls the text may contain
  validation jsonb NOT NULL DEFAULT '{}',     -- {ok, issues[], wordCount, checkedAt}
  generator text NOT NULL CHECK (generator IN ('template', 'ai', 'human')),
  generator_detail jsonb NOT NULL DEFAULT '{}',   -- {templateId, variant, model, aiUsageId, fallbackReason}
  edited_by uuid REFERENCES users(id) ON DELETE SET NULL,
  edited_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- Sandbox transport: the complete RFC 5322 message as it would have been transmitted. Never leaves this server.
-- Contains the recipient address, so it is deleted with the message (cascade) when the prospect is erased.
CREATE TABLE growth_outbox (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  message_id uuid NOT NULL REFERENCES growth_messages(id) ON DELETE CASCADE,
  idempotency_key text NOT NULL UNIQUE,       -- = growth_messages.idempotency_key: one outbox entry per message
  rfc_message_id text NOT NULL UNIQUE,
  envelope_from text NOT NULL,
  envelope_to text NOT NULL,
  subject text NOT NULL,
  raw text NOT NULL,                          -- full RFC 5322 source (headers + MIME body)
  raw_sha256 text NOT NULL CHECK (raw_sha256 ~ '^[0-9a-f]{64}$'),
  bytes integer NOT NULL CHECK (bytes > 0),
  file_key text,                              -- relative path of the .eml copy in the outbox directory
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX growth_outbox_created_idx ON growth_outbox(created_at DESC);

-- Every attempt to hand a message to a transport (complete audit trail of the send pipeline). At most one
-- 'accepted' row per message (exactly-once). 'ambiguous' = the transport may have sent (crash or timeout during a
-- real send): never retried automatically, a person checks the mailbox.
CREATE TABLE growth_transmissions (
  id bigserial PRIMARY KEY,
  message_id uuid NOT NULL REFERENCES growth_messages(id) ON DELETE CASCADE,
  job_id uuid,
  transport text NOT NULL,
  is_real boolean NOT NULL,
  rfc_message_id text NOT NULL,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'accepted', 'failed', 'ambiguous')),
  provider_message_id text,
  provider_thread_id text,
  error_code text,
  error text,                                 -- operator text only (no addresses, no bodies, no secrets)
  permanent boolean,
  started_at timestamptz NOT NULL DEFAULT now(),
  finished_at timestamptz
);
CREATE UNIQUE INDEX growth_transmissions_accepted_key ON growth_transmissions(message_id) WHERE status = 'accepted';
CREATE INDEX growth_transmissions_message_idx ON growth_transmissions(message_id, started_at DESC);
CREATE INDEX growth_transmissions_rfc_idx ON growth_transmissions(rfc_message_id);
CREATE INDEX growth_transmissions_recent_idx ON growth_transmissions(started_at DESC);

-- One-click unsubscribe tokens (RFC 8058). The URL carries an opaque random id plus an HMAC signature
-- (GROWTH_UNSUBSCRIBE_SECRET); only its SHA-256 is stored. Rows hold suppression HASHES only (no address), keep no
-- foreign keys and are never deleted by retention, so a link keeps working after the prospect's records are erased.
CREATE TABLE growth_unsubscribe_tokens (
  token_hash text PRIMARY KEY CHECK (token_hash ~ '^[0-9a-f]{64}$'),
  message_id uuid,
  business_id uuid,
  recipient_hash text NOT NULL CHECK (recipient_hash ~ '^[0-9a-f]{64}$'),
  domain_hash text NOT NULL CHECK (domain_hash ~ '^[0-9a-f]{64}$'),
  key_version smallint NOT NULL CHECK (key_version >= 1),
  language text NOT NULL DEFAULT 'en' CHECK (language IN ('en', 'nl', 'fr', 'de')),
  created_at timestamptz NOT NULL DEFAULT now(),
  first_used_at timestamptz,
  last_used_at timestamptz,
  use_count integer NOT NULL DEFAULT 0 CHECK (use_count >= 0)
);
CREATE INDEX growth_unsubscribe_tokens_message_idx ON growth_unsubscribe_tokens(message_id);

-- AI response cache keyed by the SHA-256 of (model, system prompt, schema, data, limits). Same input = no second
-- call. Expires; deleted with the business.
CREATE TABLE growth_ai_cache (
  cache_key text PRIMARY KEY CHECK (cache_key ~ '^[0-9a-f]{64}$'),
  purpose growth_ai_purpose NOT NULL,
  model text NOT NULL,
  output jsonb NOT NULL,
  usage_id bigint,
  business_id uuid REFERENCES growth_businesses(id) ON DELETE CASCADE,
  hits integer NOT NULL DEFAULT 0 CHECK (hits >= 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL
);
CREATE INDEX growth_ai_cache_expires_idx ON growth_ai_cache(expires_at);

-- Poll cursor per inbox source (sandbox, imap, gmail).
CREATE TABLE growth_inbox_state (
  source text PRIMARY KEY CHECK (source ~ '^[a-z][a-z0-9_]{1,30}$'),
  cursor text,
  last_polled_at timestamptz,
  last_success_at timestamptz,
  last_error text,
  polls integer NOT NULL DEFAULT 0,
  imported integer NOT NULL DEFAULT 0,
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- Fine-grained intent of an inbound message (growth_inbox_messages.classification keeps the coarse class used by the
-- gates). Plain labels only; the message text stays in growth_inbox_messages.
CREATE TABLE growth_inbox_triage (
  inbox_message_id uuid PRIMARY KEY REFERENCES growth_inbox_messages(id) ON DELETE CASCADE,
  intent text NOT NULL CHECK (intent IN ('interested', 'more_info', 'demo_request', 'pricing', 'technical_help', 'not_interested',
    'unsubscribe', 'out_of_office', 'complaint', 'auto_reply', 'bounce', 'unknown')),
  method growth_classification_method NOT NULL,
  confidence numeric(4,3) NOT NULL CHECK (confidence BETWEEN 0 AND 1),
  reasons text[] NOT NULL DEFAULT '{}',
  ai_usage_id bigint,
  suppressed boolean NOT NULL DEFAULT false,
  notified boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX growth_inbox_triage_intent_idx ON growth_inbox_triage(intent, created_at DESC);

-- Sender-domain authentication checks (SPF include, DKIM selector record, DMARC policy) done with node:dns.
CREATE TABLE growth_domain_auth_checks (
  id bigserial PRIMARY KEY,
  domain text NOT NULL,
  dkim_selector text,
  transport text NOT NULL,
  spf text NOT NULL CHECK (spf IN ('pass', 'fail', 'unknown')),
  dkim text NOT NULL CHECK (dkim IN ('pass', 'fail', 'unknown')),
  dmarc text NOT NULL CHECK (dmarc IN ('pass', 'fail', 'unknown')),
  detail jsonb NOT NULL DEFAULT '{}',         -- records found (public DNS data) and the reason for each verdict
  checked_by uuid REFERENCES users(id) ON DELETE SET NULL,
  checked_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX growth_domain_auth_checks_idx ON growth_domain_auth_checks(domain, checked_at DESC);

REVOKE ALL ON growth_message_drafts, growth_outbox, growth_transmissions, growth_unsubscribe_tokens, growth_ai_cache,
  growth_inbox_state, growth_inbox_triage, growth_domain_auth_checks FROM faultline_app;
REVOKE ALL ON SEQUENCE growth_transmissions_id_seq, growth_domain_auth_checks_id_seq FROM faultline_app;
