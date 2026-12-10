-- Growth Engine, part 1: the lead pipeline (businesses, their sources, contacts, eligibility, lead scans,
-- finding verification, qualification). Design: docs/growth/ARCHITECTURE.md.
--
-- Every table here is STAFF-ONLY: the tenant role (faultline_app) has no access at all. Code reaches these tables
-- only through ownerDb() behind requireStaff()/requireAdmin2FA() (web) or from the growth runner process.
-- The legacy `leads` table (0001) is left untouched; the growth tables supersede it.

CREATE TYPE growth_business_status AS ENUM (
  'new', 'scan_requested', 'scanned', 'unscannable', 'qualified', 'disqualified',
  'in_outreach', 'replied', 'won', 'lost', 'do_not_contact', 'archived');
CREATE TYPE growth_entity_type AS ENUM ('legal_person', 'sole_trader', 'partnership_no_lp', 'public_body', 'unknown');
CREATE TYPE growth_discovery_channel AS ENUM ('osm', 'csv_import', 'registry', 'manual', 'inbound', 'partner', 'referral', 'other');
CREATE TYPE growth_email_type AS ENUM ('role', 'personal', 'unknown');
-- Contact-source vocabulary of docs/growth/compliance-rules.draft.json (vocabulary.contactSources).
CREATE TYPE growth_contact_source AS ENUM ('own_website', 'osm_tag', 'registry_field', 'inbound_consent', 'forbidden');
CREATE TYPE growth_contact_status AS ENUM ('new', 'evaluated', 'contacted', 'replied', 'bounced', 'suppressed');
-- Decision vocabulary of the compliance rules (strictness: block > review_only > allow_with_review > allow_auto).
CREATE TYPE growth_decision AS ENUM ('allow_auto', 'allow_with_review', 'review_only', 'block');
CREATE TYPE growth_recipient_type AS ENUM ('legal_person_generic', 'named_employee', 'sole_trader', 'consumer', 'unknown_entity');
CREATE TYPE growth_tier AS ENUM ('low', 'medium', 'high', 'exceptional');
CREATE TYPE growth_verification_result AS ENUM ('reproduced', 'not_reproduced', 'disputed');

-- A business we may want to talk to. Only business information from permitted sources; every datum's source is
-- recorded in growth_business_sources.
CREATE TABLE growth_businesses (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL CHECK (length(name) BETWEEN 1 AND 300),
  website text,                               -- normalised start URL (normalizeTargetUrl), NULL when none is known
  hostname text,                              -- dedupe key: URL host, lower case, without "www." and without default port
  registrable_domain text,                    -- eTLD+1 (tldts): domain-level suppression, touch limits
  country char(2) CHECK (country ~ '^[A-Z]{2}$'),   -- REGISTERED SEAT (registry or legal notice), never the TLD
  country_evidence jsonb NOT NULL DEFAULT '{}',     -- {source, url, capturedAt, excerpt}
  region text,
  city text,
  postal_code text,
  industry text,                              -- normalised category (e.g. OSM shop/craft/office value or our taxonomy)
  size_hint text CHECK (size_hint IN ('micro', 'small', 'medium', 'large', 'unknown')),
  description text,
  language text CHECK (language ~ '^[a-z]{2}$'),     -- language of the site's default home page
  entity_type growth_entity_type NOT NULL DEFAULT 'unknown',
  entity_confidence numeric(4,3) CHECK (entity_confidence BETWEEN 0 AND 1),
  legal_form text,                            -- e.g. 'SRL/BV' as found in the registry or legal notice
  registry_id text,                           -- e.g. KBO/BCE enterprise number, Companies House number
  legal_form_evidence jsonb NOT NULL DEFAULT '{}',  -- {source, url, capturedAt, excerpt}
  discovery_channel growth_discovery_channel NOT NULL,
  first_discovered_at timestamptz NOT NULL DEFAULT now(),
  dedupe_key text,                            -- normalised "name|postal_code|country" for fuzzy duplicate review
  status growth_business_status NOT NULL DEFAULT 'new',
  status_reason text,
  last_scan_id uuid REFERENCES scans(id) ON DELETE SET NULL,
  last_scanned_at timestamptz,
  latest_qualification_id uuid,               -- FK added below
  score integer CHECK (score BETWEEN 0 AND 100),
  tier growth_tier,
  notified_at timestamptz,                    -- first message (with the art. 14 notice) actually sent
  delete_after timestamptz,                   -- retention deadline, maintained by the compliance area
  created_by uuid REFERENCES users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (website IS NULL OR hostname IS NOT NULL)
);
CREATE UNIQUE INDEX growth_businesses_hostname_key ON growth_businesses(hostname) WHERE hostname IS NOT NULL;
CREATE INDEX growth_businesses_status_idx ON growth_businesses(status, updated_at DESC);
CREATE INDEX growth_businesses_domain_idx ON growth_businesses(registrable_domain);
CREATE INDEX growth_businesses_dedupe_idx ON growth_businesses(dedupe_key);
CREATE INDEX growth_businesses_target_idx ON growth_businesses(country, industry);
CREATE INDEX growth_businesses_retention_idx ON growth_businesses(delete_after) WHERE delete_after IS NOT NULL;

-- Provenance: one row per external record that contributed data to a business. (source, source_ref) is unique, so
-- re-running a discovery source never creates a second business for the same external record.
CREATE TABLE growth_business_sources (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL REFERENCES growth_businesses(id) ON DELETE CASCADE,
  source text NOT NULL,                       -- DiscoverySource.id, e.g. 'osm_extract', 'csv:<import id>', 'manual', 'kbo_open_data'
  source_ref text NOT NULL,                   -- stable id inside the source, e.g. 'node/123456'
  source_version text,                        -- e.g. OSM element version
  url text,                                   -- where the record can be seen
  license text NOT NULL,                      -- e.g. 'ODbL-1.0', 'founder-list:<basis>', 'own-website'
  attribution text,                           -- e.g. '© OpenStreetMap contributors'
  retrieved_at timestamptz NOT NULL,
  fields text[] NOT NULL DEFAULT '{}',        -- business fields this record supplied
  data jsonb NOT NULL DEFAULT '{}',           -- the raw values of exactly those fields (nothing else)
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (source, source_ref)
);
CREATE INDEX growth_business_sources_business_idx ON growth_business_sources(business_id);

-- An email address of a business. Role addresses from the business's own website are preferred; addresses are
-- never guessed, enumerated or bought (contact source 'forbidden' exists only so such a record can be blocked).
CREATE TABLE growth_contacts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL REFERENCES growth_businesses(id) ON DELETE CASCADE,
  email text NOT NULL CHECK (email = lower(email) AND length(email) BETWEEN 3 AND 254 AND position('@' IN email) > 1),
  email_domain text NOT NULL,
  email_type growth_email_type NOT NULL DEFAULT 'unknown',
  is_free_mail boolean NOT NULL DEFAULT false,
  name text,                                  -- only when the source shows it next to the address
  role_title text,
  source growth_contact_source NOT NULL,
  source_url text,
  source_method text NOT NULL,                -- e.g. 'scan:extracted_facts', 'osm:contact:email', 'manual'
  captured_at timestamptz NOT NULL,
  evidence jsonb NOT NULL DEFAULT '{}',       -- {scanId, pageUrl, artifactId, excerpt}
  refusal_checked boolean NOT NULL DEFAULT false,   -- source page checked for "no unsolicited email" statements
  refusal_found boolean NOT NULL DEFAULT false,
  refusal_excerpt text,
  consent jsonb,                              -- source 'inbound_consent' only: {who, when, what, how}
  status growth_contact_status NOT NULL DEFAULT 'new',
  eligibility growth_decision,                -- latest decision (cache of growth_eligibility_evaluations)
  eligibility_reason text,
  last_evaluated_at timestamptz,
  last_evaluation_id uuid,                    -- FK added below
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (business_id, email)
);
CREATE INDEX growth_contacts_email_idx ON growth_contacts(email);
CREATE INDEX growth_contacts_domain_idx ON growth_contacts(email_domain);
CREATE INDEX growth_contacts_status_idx ON growth_contacts(status, eligibility);

-- Every compliance decision, with the rule and evidence it was based on (compliance-rules recordKeeping).
CREATE TABLE growth_eligibility_evaluations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  contact_id uuid NOT NULL REFERENCES growth_contacts(id) ON DELETE CASCADE,
  business_id uuid NOT NULL REFERENCES growth_businesses(id) ON DELETE CASCADE,
  purpose text NOT NULL CHECK (purpose IN ('draft', 'send', 'periodic', 'manual')),
  message_id uuid,                            -- the message being sent (purpose 'send'); FK added in 0031
  jurisdiction text NOT NULL CHECK (jurisdiction ~ '^[A-Z]{2}$'),  -- 'EU' = other Member State, 'XX' = unknown
  recipient_type growth_recipient_type NOT NULL,
  contact_source growth_contact_source NOT NULL,
  decision growth_decision NOT NULL,
  rule_id text NOT NULL,
  rules_version text NOT NULL,
  basis text NOT NULL,
  requirements jsonb NOT NULL DEFAULT '[]',   -- [{key, present, detail}]
  missing_evidence text[] NOT NULL DEFAULT '{}',
  hard_blocks text[] NOT NULL DEFAULT '{}',   -- hard-block ids that fired (SUPPRESSED, TOUCH_LIMIT, ...)
  classifier_confidence numeric(4,3) CHECK (classifier_confidence BETWEEN 0 AND 1),
  evidence jsonb NOT NULL DEFAULT '{}',       -- pointers only (ids, urls, capture times), no copies of pages
  evaluated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX growth_eligibility_contact_idx ON growth_eligibility_evaluations(contact_id, evaluated_at DESC);
CREATE INDEX growth_eligibility_message_idx ON growth_eligibility_evaluations(message_id, evaluated_at DESC) WHERE message_id IS NOT NULL;
CREATE INDEX growth_eligibility_decision_idx ON growth_eligibility_evaluations(decision, evaluated_at DESC);

-- What the passive scanner already extracted from each page of a LEAD scan (scans.origin = 'lead' only), so the
-- growth area can use role addresses and legal notices published on the business's own website without a second
-- crawler. Written by persistScanResult (src/server/scans/persist.ts) in the same transaction as the scan's pages;
-- deleted with the scan (cascade), i.e. with lead-scan retention. Nothing is stored for any other scan origin.
CREATE TABLE lead_scan_facts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  scan_id uuid NOT NULL REFERENCES scans(id) ON DELETE CASCADE,
  page_url text NOT NULL,
  final_url text,
  page_type text,
  lang text,
  title text,
  emails jsonb NOT NULL DEFAULT '[]',         -- FactMention[] from the engine (raw, normalized, context, selector, source)
  json_ld jsonb NOT NULL DEFAULT '[]',        -- structured data blocks (Organization: legalName, vatID, address ...)
  text text NOT NULL DEFAULT '',              -- visible page text (truncated): legal notice, "no solicitation" statements
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX lead_scan_facts_scan_idx ON lead_scan_facts(scan_id);

-- Link from a business to the passive lead scans (scans.origin = 'lead') run for it.
CREATE TABLE growth_lead_scans (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL REFERENCES growth_businesses(id) ON DELETE CASCADE,
  scan_id uuid NOT NULL UNIQUE REFERENCES scans(id) ON DELETE CASCADE,
  purpose text NOT NULL CHECK (purpose IN ('qualification', 'reverify', 'followup_recheck', 'manual')),
  requested_by uuid REFERENCES users(id) ON DELETE SET NULL,   -- NULL = growth runner
  job_id uuid,
  requested_at timestamptz NOT NULL DEFAULT now(),
  completed_at timestamptz
);
CREATE INDEX growth_lead_scans_business_idx ON growth_lead_scans(business_id, requested_at DESC);

-- A person (method 'human') or a later scan (method 'rescan') re-checked a stored finding. Used by the
-- NO_VERIFIED_FINDING hard block and by the finding-accuracy prerequisite of autonomous mode.
CREATE TABLE growth_finding_verifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL REFERENCES growth_businesses(id) ON DELETE CASCADE,
  finding_id uuid NOT NULL REFERENCES findings(id) ON DELETE CASCADE,
  scan_id uuid NOT NULL REFERENCES scans(id) ON DELETE CASCADE,
  method text NOT NULL CHECK (method IN ('human', 'rescan')),
  result growth_verification_result NOT NULL,
  verified_by uuid REFERENCES users(id) ON DELETE SET NULL,
  note text,
  verified_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX growth_finding_verifications_finding_idx ON growth_finding_verifications(finding_id, verified_at DESC);
CREATE INDEX growth_finding_verifications_business_idx ON growth_finding_verifications(business_id, verified_at DESC);
CREATE INDEX growth_finding_verifications_method_idx ON growth_finding_verifications(method, verified_at DESC);

-- Explainable qualification score: components [{key, weight, value, reason}] add up to the score.
CREATE TABLE growth_qualifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL REFERENCES growth_businesses(id) ON DELETE CASCADE,
  scan_id uuid REFERENCES scans(id) ON DELETE SET NULL,
  score integer NOT NULL CHECK (score BETWEEN 0 AND 100),
  tier growth_tier NOT NULL,
  components jsonb NOT NULL DEFAULT '[]',
  excluded_reason text,                       -- set when the business is excluded regardless of score
  version text NOT NULL,                      -- Qualifier.version
  summary text,                               -- optional AI summary, always labelled as AI-generated in the UI
  ai_usage_id bigint,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX growth_qualifications_business_idx ON growth_qualifications(business_id, created_at DESC);

ALTER TABLE growth_businesses ADD CONSTRAINT growth_businesses_latest_qualification_fk
  FOREIGN KEY (latest_qualification_id) REFERENCES growth_qualifications(id) ON DELETE SET NULL;
ALTER TABLE growth_contacts ADD CONSTRAINT growth_contacts_last_evaluation_fk
  FOREIGN KEY (last_evaluation_id) REFERENCES growth_eligibility_evaluations(id) ON DELETE SET NULL;

-- Staff only: the tenant role must never read or write growth data (0002 grants default privileges on new tables).
REVOKE ALL ON growth_businesses, growth_business_sources, growth_contacts, growth_eligibility_evaluations,
  lead_scan_facts, growth_lead_scans, growth_finding_verifications, growth_qualifications FROM faultline_app;
