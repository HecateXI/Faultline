-- Growth Engine, part 6: lead pipeline details (pipeline area). STAFF-ONLY.
-- Code: src/server/growth/{contacts,qualify,compliance,suppression,channels}/**.

-- Addresses we saw but deliberately did NOT store (data minimisation, COMPLIANCE_MATRIX 3.1 and 9): personal
-- addresses where the rules do not allow contacting them, excluded role boxes (privacy@, jobs@ ...), free-mail
-- addresses. Only the fact that one existed is kept: never the address, never a name.
CREATE TABLE growth_contact_observations (
  id bigserial PRIMARY KEY,
  business_id uuid NOT NULL REFERENCES growth_businesses(id) ON DELETE CASCADE,
  scan_id uuid REFERENCES scans(id) ON DELETE CASCADE,
  kind text NOT NULL CHECK (kind IN ('personal_withheld', 'excluded_role', 'free_mail_withheld', 'third_party_withheld')),
  page_url text,
  domain_relation text NOT NULL CHECK (domain_relation IN ('own', 'third_party', 'free_mail')),
  count integer NOT NULL DEFAULT 1 CHECK (count >= 1),
  observed_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE NULLS NOT DISTINCT (business_id, scan_id, kind, page_url)
);
CREATE INDEX growth_contact_observations_business_idx ON growth_contact_observations(business_id);

-- What a qualification looked at, so the admin UI can explain it: finding ids, exclusion reasons and the
-- non-textual signals (page types, booking providers, counts). Never page text.
CREATE TABLE growth_qualification_inputs (
  qualification_id uuid PRIMARY KEY REFERENCES growth_qualifications(id) ON DELETE CASCADE,
  finding_ids uuid[] NOT NULL DEFAULT '{}',
  exclusions text[] NOT NULL DEFAULT '{}',
  signals jsonb NOT NULL DEFAULT '{}',
  min_severity text NOT NULL,
  min_score integer NOT NULL
);

-- Confirmed scan opt-out requests (scan_optout_requests, 0010) imported into the outreach suppression list.
CREATE TABLE growth_optout_imports (
  request_id uuid PRIMARY KEY REFERENCES scan_optout_requests(id) ON DELETE CASCADE,
  hostname text NOT NULL,
  suppressions_added integer NOT NULL DEFAULT 0,
  businesses_stopped integer NOT NULL DEFAULT 0,
  imported_at timestamptz NOT NULL DEFAULT now()
);

-- A customer organisation linked to the business (lead) it came from, for channel attribution (first/last touch).
CREATE TABLE growth_business_org_links (
  org_id uuid PRIMARY KEY REFERENCES organizations(id) ON DELETE CASCADE,
  business_id uuid REFERENCES growth_businesses(id) ON DELETE SET NULL,
  method text NOT NULL CHECK (method IN ('manual', 'website_host', 'free_scan')),
  linked_by uuid REFERENCES users(id) ON DELETE SET NULL,
  linked_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX growth_business_org_links_business_idx ON growth_business_org_links(business_id);

REVOKE ALL ON growth_contact_observations, growth_qualification_inputs, growth_optout_imports, growth_business_org_links
  FROM faultline_app;
REVOKE ALL ON SEQUENCE growth_contact_observations_id_seq FROM faultline_app;
