# Faultline — master plan

**Product.** Faultline tests a business's website the way a customer would (real browser, phone and
desktop), finds what is broken or contradictory, shows the evidence, and says what to fix first. Then it
keeps watching. Tagline: *Find the problems before your customers do.*

**Not:** a CRM, a chatbot, an SEO scanner, analytics, or a security scanner.

**First objective.** A working scan → evidence-backed report → dashboard loop that the founder can run on a
real company's public site and use to win the first paying customers.

## Decisions (and why)
| Decision | Choice | Reason |
|---|---|---|
| App | One Next.js 16 app (marketing, app, admin, API) + separate Node worker | Smallest thing to operate; worker isolates browser work |
| Database | PostgreSQL 16, hand-written SQL migrations, Drizzle for typed queries | RLS for tenant isolation; no vendor lock-in; cheap in the EU |
| Tenancy | Postgres row-level security; app role cannot bypass it | Isolation enforced by the database, not by remembering `WHERE org_id` |
| Queue | Postgres `FOR UPDATE SKIP LOCKED` on `scans` | No Redis to run at this scale; transactional with results |
| Auth | Own sessions (argon2id, hashed tokens, httpOnly cookie) | Small, auditable, no per-MAU cost |
| Scanner | Playwright/Chromium, passive only, network guard on every request | Real-browser evidence; SSRF-safe; legally conservative |
| Analysis | Pure deterministic detectors over a snapshot | Testable, explainable, no AI cost; AI optional later |
| Storage | Local disk behind a tiny interface → EU S3-compatible bucket in production | Zero cost now, swap later |
| AI | Off by default; separate API key and budget when enabled | Product must work without it; never the Claude Max subscription |
| Billing | Plan limits enforced server-side now; Stripe (test mode) in Phase 3 | Sell manually first, automate after validation |

## Phases
- **Phase 1 — Validation & engine** *(in progress)*: research, positioning, architecture, brand, passive
  scanning engine, evidence-backed detection, fixture sites with measured accuracy.
- **Phase 2 — Product**: dashboard, shareable reports + PDF, marketing site with free scan, auth,
  onboarding, domain verification, staff lead tool with outreach drafts (never auto-sent).
- **Phase 3 — Monitoring & revenue**: email alerts and weekly reports, Stripe billing (test mode first),
  authorised customer-journey tests on verified sites, agency white-label polish.
- **Phase 4 — Expansion**: business-information consistency against approved facts and uploaded documents,
  read-only operational integrations chosen by customer demand, more languages, international rollout.

## What needs the founder's approval (never done automatically)
Spending money · buying domains or services · deploying publicly · contacting any business · scanning at
volume · enabling paid AI APIs · anything irreversible outside this repository.

## Document map
`MARKET_RESEARCH` · `BUSINESS_STRATEGY` · `SALES_PLAYBOOK` · `PRODUCT_VISION` · `ARCHITECTURE` ·
`DATABASE_SCHEMA` · `DETECTION_ENGINE` · `DESIGN_SYSTEM` · `SECURITY` · `TESTING` ·
`DEVELOPMENT_PROGRESS` · `CHANGELOG` · `CONVENTIONS` (engineering rules) · `research/` (raw notes).
