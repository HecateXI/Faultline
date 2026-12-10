# Growth Engine: architecture

Status: skeleton implemented and tested (2026-12-10). The data model, job queue, settings and gates, admin second
factor, audit and notifications exist and work. The **business logic of each area** (discovery, contacts,
qualification, compliance engine, AI drafting, mail transport, inbox, analytics, admin UI) is built by the areas in
the ownership map below, against the contracts in `src/server/growth/types.ts`.

Read first: `docs/CONVENTIONS.md` (binding), `docs/growth/COMPLIANCE_MATRIX.md` + `compliance-rules.draft.json`
(what may be sent to whom), `docs/growth/PROVIDERS.md` (which providers, limits and costs),
`docs/SALES_PLAYBOOK.md` (wording, templates, touch limits).

**This system is not legally certified.** Every legal assumption is documented in the compliance matrix as needing a
lawyer's review. No jurisdiction is cleared for automatic sending, and nothing in this repository can send a real
email unless `GROWTH_ALLOW_REAL_SEND=true` is set on a server (it is never set in development or tests).

---

## 1. What it is, in one paragraph

A private, supervised sales department inside the product. It finds businesses from permitted sources, scans their
public website with the existing passive scanner, ranks them on verified evidence, works out per contact whether an
email is allowed at all (and usually: only with the founder's approval), drafts an honest message from verified
findings, sends it through a sandbox (development) or one real, authenticated mailbox (production, after
verification), reads replies and objections, and measures everything from stored records. The founder supervises
from a 2FA-protected admin area. Autonomous sending exists only behind an explicit, recorded authorisation and a
checklist that cannot be met in this environment.

## 2. Components and processes

```
 Browser (staff) ──► Next.js app ── /admin/** (requireAdmin2FA) ── growth services ──┐
 Recipients ───────► /u/[token]  (one-click unsubscribe, public, no session)  ────────┤
 Prospects ────────► /l/[token]  (private lead report link, noindex, expiring) ───────┤
                                                                                      ▼
                                                                          PostgreSQL (growth_* tables,
                                                                          staff-only: faultline_app has
                                                                          NO access to any of them)
                                                                                      ▲
 Growth runner (`pnpm growth`, src/worker/growth-main.ts) ────────────────────────────┤
   claims growth_jobs (FOR UPDATE SKIP LOCKED) → handler → canPerform() → provider    │
   ├─ DiscoverySource  (OSM extract / CSV with rights / inbound)                       │
   ├─ requestLeadScan  → scans row origin='lead' ──► existing scan worker (`pnpm worker`)
   │                                                  └─ persistScanResult also writes lead_scan_facts
   ├─ ContactExtractor (lead_scan_facts, OSM tag, documented consent)                  │
   ├─ Qualifier, ComplianceEngine (rules JSON), AiClient (budget ledger)               │
   ├─ MailTransport: sandbox outbox (dev) | gmail (disabled: needs configuration)      │
   └─ InboxSource + Classifier (rules first, AI second; objections suppress first)    │
```

| Process | Entry | What it does |
|---|---|---|
| Web app | `next dev` / `next start` | Admin UI (staff + TOTP), unsubscribe route, lead-report route. Never runs jobs. |
| Scan worker | `pnpm worker` (`src/worker/main.ts`) | Unchanged. Runs lead scans like any other scan (robots.txt, opt-outs, passive). |
| Growth runner | `pnpm growth` (`src/worker/growth-main.ts`) | Job loop, scheduler, stale recovery, housekeeping. Separate process, can be scaled to N instances safely. |

| Module | Path | Owner |
|---|---|---|
| Contract (interfaces, payload schemas, state machines) | `src/server/growth/types.ts` | architect |
| Settings, gates, quotas, AI ledger, readiness | `src/server/growth/settings.ts` | architect |
| Suppression (hash-only) | `src/server/growth/suppression.ts` | architect |
| Audit (`growth.*`, org_id NULL) / notifications | `src/server/growth/audit.ts`, `notify.ts` | architect |
| Admin second factor | `src/server/growth/totp.ts`, `admin-session.ts` (DB), `admin-auth.ts` (Next wrappers) | architect |
| Job queue, cron, scheduler, runner, registry | `src/server/growth/jobs/**`, `src/worker/growth-main.ts` | architect |

## 3. Data flow

```
discover ─► ingest (dedupe on hostname + (source, source_ref)) ─► growth_businesses / growth_business_sources
   │                                                                     │ status new
   ▼                                                                     ▼
request_scan ── canPerform('request_scan', consume) ── scans(origin='lead') ── await_scan (reschedules until done)
   │                                                                     │ status scan_requested → scanned | unscannable
   ▼                                                                     ▼
enrich_contacts (lead_scan_facts emails + refusal statements, OSM tag)   qualify (score 0-100, components, tier)
   │  growth_contacts                                                    │ status qualified | disqualified
   ▼                                                                     ▼
evaluate_eligibility ─ ComplianceEngine.evaluate(purpose 'draft') ─ growth_eligibility_evaluations
   │  allow_with_review / allow_auto → may draft;  review_only → human review queue;  block → stop
   ▼
draft_message ── template + optional AiClient (budget-gated) ── claim validator ── footer appended IN CODE
   │  growth_messages status draft → needs_review
   ▼
FOUNDER APPROVES in /admin (step-up for bulk) ── status approved → scheduled (recipient-local window)
   ▼
send_message ── ComplianceEngine.evaluate(purpose 'send', messageId) ── canPerform('send_message', consume)
   │           ── MailTransport.send (sandbox outbox in dev) ── growth_send_log (hashes only) ── status sent
   ▼
poll_inbox ─► classify_reply (rules, then AI) ─► objection? addSuppression FIRST, then everything else
   │                                          ─► reply? draft_reply (always human-approved)
   ▼
schedule_followups (max 1, 5-8 business days, finding re-verified that day, no reply, no objection)
retention (daily) · analytics_rollup (daily)
```

## 4. Data model (migrations 0030-0033)

All tables are **staff-only**: every migration ends with `REVOKE ALL ... FROM faultline_app` (sequences too), and
`tests/growth/settings-gates.test.ts` asserts that the tenant role gets "permission denied" on all 30 tables.

| Migration | Tables | Notes |
|---|---|---|
| `0030_growth_leads` | `growth_businesses`, `growth_business_sources`, `growth_contacts`, `growth_eligibility_evaluations`, `lead_scan_facts`, `growth_lead_scans`, `growth_finding_verifications`, `growth_qualifications` | Dedupe: unique `hostname` (www-stripped), unique `(source, source_ref)`. Country = registered seat with evidence. Every evaluation stored with rule id, rules version, evidence pointers. |
| `0031_growth_outreach` | `growth_campaigns`, `growth_report_links`, `growth_messages`, `growth_message_events`, `growth_inbox_messages`, `growth_reply_drafts`, `growth_suppressions`, `growth_send_log` | `growth_messages.idempotency_key` unique; `(provider, provider_message_id)` unique. **No `opened` event type.** Report links: token hash only, view counts, no IPs. Suppressions: HMAC hashes only. Send log: pseudonymous (recipient/domain hashes), survives erasure, 3 years. |
| `0032_growth_ops` | `growth_settings` (single row), `growth_jobs`, `growth_daily_counters`, `growth_runner_heartbeats`, `growth_notifications`, `growth_ai_usage`, `growth_expenses`, `growth_legal_reviews` | Settings row has no FKs (survives test truncation); missing row = fail-safe. Jobs: unique idempotency key, claim index, type CHECK. AI ledger: reserve, then settle. |
| `0033_growth_admin_revenue` | `growth_admin_totp`, `growth_admin_recovery_codes`, `growth_admin_sessions`, `growth_attributions`, `growth_customers`, `growth_payments` | Elevated admin state bound to `sessions.id` (cascade on sign-out). Revenue is manual until billing exists. |

`lead_scan_facts` is the one change outside the growth area: `persistScanResult` (scan service) now also stores, **for
`origin = 'lead'` scans only**, each page's extracted email mentions, JSON-LD (≤ 10 blocks, ≤ 50 KB) and visible
text (≤ 20,000 chars), in the same transaction, deleted with the scan. Without it the growth area could not see
addresses or legal notices published on the business's own website without a second crawler (rule 6).

The legacy `leads` table (0001) is untouched and superseded by `growth_businesses`; drop it in a later migration
once the lead agrees.

## 5. State machines

Implemented as transition tables in `types.ts` (`BUSINESS_TRANSITIONS`, `CONTACT_TRANSITIONS`,
`MESSAGE_TRANSITIONS`, `CAMPAIGN_TRANSITIONS`, `canTransition()`). Change status only with a compare-and-set
`UPDATE ... WHERE id = $1 AND status = $from`.

**Business**: `new → scan_requested → scanned | unscannable`; `scanned → qualified | disqualified`;
`qualified → in_outreach → replied → won | lost`; any → `do_not_contact` → `archived`. On a recorded objection the
compliance area erases the business (rows cascade) after writing the suppression hashes; `do_not_contact` is for a
manual stop without erasure.

**Contact**: `new → evaluated (eligibility cached) → contacted → replied | bounced`; any → `suppressed`.
`eligibility` is only a cache: the send path re-evaluates.

**Message**: `draft → needs_review → approved → scheduled → sending → sent`; `sending → scheduled` (gate said
"later") or `failed`; `draft | needs_review | approved | scheduled | failed → cancelled`. A DB CHECK forbids
`approved/scheduled/sending/sent` without `approved_at` and `approval_method`; `sent` requires `sent_at`.
`approval_method = 'autonomous'` is only accepted by the gate when autonomous mode is authorised and every
prerequisite holds; replies are always `human`.

**Campaign**: `draft → active ⇄ paused → archived`; `active/paused` require `approved_at` (CHECK).

**Job**: `queued → running → succeeded | dead | cancelled | queued` (retry with backoff, reschedule without using an
attempt, release on shutdown). Stale `running` (no heartbeat for 2 min) → `queued`, or `dead` when attempts are used
up. Admin: `queued/dead → cancelled`, `dead/cancelled → queued`.

**Inbox message**: stored → classified (`rules | ai | human`) → handled.

## 6. The gating model

### 6.1 Order of checks

`canPerform(action, ctx, { consume })` in `src/server/growth/settings.ts` is the single gate. Every external or
automated action calls it first and acts only on `{ ok: true }`. It reads facts from the database itself.

1. `apply_suppression` → always allowed (an objection is never blocked, not even by the kill switch).
2. **Kill switch** → refuse everything else (`kill_switch`). Also enforced in the claim query (no job is claimed)
   and in the scheduler (nothing is enqueued).
3. **Mode**: `manual` refuses system-initiated `discover`, `ingest`, `request_scan`, `ai_call`, `draft_message`;
   staff-initiated work (`enqueueAsStaff`) still runs. `supervised` (default): automation runs, every message needs a
   person's approval. `autonomous`: see 6.3.
4. Action checks (table below). With `{ consume: true }` the quota or AI budget is reserved atomically as the last
   step; `releaseReservation()` gives it back if the action did not happen.

| Action | Checks (reason codes) |
|---|---|
| `discover` | quantity > 0; daily discovery cap (`daily_cap`, retryAt = next local midnight). Release unused quota with `releaseQuota`. |
| `ingest` | kill switch + mode only. |
| `request_scan` | business exists and is not `do_not_contact`; scan opt-out (`scan_optout`); domain suppression (`suppressed`); key configured (`suppression_key_missing`, fail closed); daily scan cap. |
| `draft_message` | same suppression/opt-out checks as `request_scan` (checked at draft time AND at send time). |
| `ai_call` | `ANTHROPIC_API_KEY` set (`ai_not_configured`); effective budget = min(setting, `AI_MONTHLY_BUDGET_EUR`) > 0; month-to-date + estimate ≤ budget (`ai_budget_exceeded`); per-purpose share (`ai_task_budget_exceeded`); ≤ 3 AI drafts per lead (`draft_cap`); daily AI call cap (`ai_daily_cap`). Reservation under an advisory lock; alerts at 50/80/100 %. |
| `poll_inbox` | kill switch only (reading objections continues in manual mode). |
| `send_message` | message exists and is `approved/scheduled/sending`; transport = configured kind; real transport needs `GROWTH_ALLOW_REAL_SEND=true` (`real_send_disabled`) and a verified set-up (`transport_not_verified`); sender identity complete; approval (`not_approved`, `mode_not_autonomous`, `autonomous_prerequisites`); a **send-time** compliance evaluation of this message ≤ 10 min old (`compliance_missing/stale/blocked/review_only`); for autonomous: decision `allow_auto` and a lawyer approval for that jurisdiction and rules version (`legal_review_pending`); suppression of address, `+tag` variant and registrable domain, scan opt-outs; recorded objections/complaints; ≤ 2 touches per domain within 2 years and no new first message to a domain within 30 days (from the hash-only send log, so it survives erasure); follow-up policy (max 1, 5-8 business days, parent sent, no reply since); recipient-local send window (`outside_send_window`, retryAt = next window); daily and hourly email caps. |

### 6.2 Settings (zod, `growthConfigSchema`)

Defaults: mode `supervised`, kill switch off, discovery 200/day, lead scans 40/day, **real emails 0/day** (effective
cap stays 0 until a real transport is verified; the sandbox outbox has its own 100/day), 10 emails/hour, follow-ups
max 1 after ≥ 5 business days, min score 60, min severity high, AI EUR 20/month (and never above
`AI_MONTHLY_BUDGET_EUR`, which is 0 = AI off when unset), targeting BE, send window 09-17 Mon-Fri recipient-local.
Hard ceilings live in the schema (e.g. ≤ 50 emails/day, ≤ 10/hour, ≤ 2 touches, follow-ups ≤ 1 and ≥ 5 business
days, complaint-rate threshold fixed at 0). A stored config that fails validation is replaced by the defaults
(`configError` is shown).

Changes go through `updateGrowthConfig(patch, adminActor)`: elevated admin required; `riskyChanges()` classifies
every changed path by its safe direction (lower limits, stricter scores, narrower targeting = safe); anything else
(raising limits, widening targeting, sender identity, transport, time zone, relaxing autonomous thresholds) needs a
step-up. Optimistic concurrency (`version`). Audited with old/new values (identity values omitted).

### 6.3 Autonomous mode

`getAutonomousReadiness()` computes a checklist from real data; thresholds are configurable only in the strict
direction:

| Item | Required (default) |
|---|---|
| Real transport verified | non-sandbox kind, admin-recorded verification, SPF + DKIM + DMARC pass |
| Domain auth fresh | all pass, checked ≤ 7 days ago |
| Real sending enabled | `GROWTH_ALLOW_REAL_SEND=true` on the server |
| Sender identity complete | legal name, trading name, postal address, enterprise + VAT number, sender, reply-to, privacy URL |
| Supervised real sends | ≥ 50 (send log, `approval_method = human`, non-sandbox) |
| Complaints | none, ever |
| Hard-bounce rate (90 days) | < 2 % |
| Finding accuracy (human verification) | ≥ 95 % over ≥ 100 verifications |
| Legal review | ≥ 1 jurisdiction approved (and each message's own jurisdiction, checked per send) |

`authorizeAutonomous(actor, typed)` requires a step-up, the exact text `I authorise autonomous sending`, no kill
switch and a fully ready checklist; it records who, when, the typed text, the step-up time and a readiness
snapshot, audits and notifies. Even then, per-message auto-approval is off by default
(`approvals.autonomousMayApproveInitial/Followups = false`). Any elevated admin (or the system, e.g. on a failing
domain check) can `revokeAutonomous()`. In this environment the checklist can never be complete because
`GROWTH_ALLOW_REAL_SEND` is not set (tested).

### 6.4 Admin access

`requireAdmin2FA()` (pages) / `assertAdmin2FA()` (actions) = `requireStaff` + enrolled TOTP (RFC 6238, verified
against the RFC test vectors) + an elevated admin session (12 h, server-side, bound to the login session).
`requireStepUp(action)` = a fresh code within 5 minutes for: enable autonomous, release kill switch, raise limits,
change mode to more automation, bulk approve, delete data, change sender identity or transport, record a legal
review, reset 2FA, regenerate recovery codes, retry several dead jobs. Engaging the kill switch never needs a
step-up. Verification is rate-limited (6 per 5 min per user, 30 per 15 min per IP), locks for 15 minutes after 10
consecutive failures, rejects replayed codes (compare-and-set on the last used step), and every attempt is audited
(`growth.2fa.*`). Secrets are AES-256-GCM encrypted with a key derived from `SESSION_SECRET` (rotating it requires
re-enrolment); recovery codes are keyed HMACs, single use.

## 7. How every research rule maps to code

| Rule (source) | Enforced in | Owner |
|---|---|---|
| Nothing real is sent in dev/test; sandbox only (brief rule 1) | `canPerform('send_message')`: `real_send_disabled` unless `GROWTH_ALLOW_REAL_SEND=true`; transport must match settings; tests assert the variable is never set | architect (gate), mail (transports) |
| Supervised by default; autonomous only with typed confirmation + 2FA + prerequisites (rule 2) | settings defaults, `authorizeAutonomous`, `getAutonomousReadiness`, send gate | architect |
| Strictest of recipient row, Belgian sender overlay, source modifier, hard blocks; unknown = `review_only` (MATRIX 2.3, 11) | `ComplianceEngine.evaluate`, `strictest()` in types.ts; gate refuses `review_only` and `block` | compliance |
| Re-evaluate immediately before transmission (MATRIX 11) | gate requires a `purpose='send'` evaluation of this message ≤ 10 min old | architect + compliance + mail |
| `allow_auto` needs lawyer approval per jurisdiction (rules `autoSendRequires`) | `growth_legal_reviews` + gate `legal_review_pending`; `recordLegalReview` (step-up) | architect |
| Hard blocks SUPPRESSED, SCAN_OPTOUT (rules `hardBlocks`) | `isSuppressed()` in gate (address, +tag, registrable domain, scan_optouts); compliance re-checks | architect + compliance |
| FORBIDDEN_SOURCE, FREE_MAIL, REFUSAL_STATEMENT, CONSUMER | compliance engine (contact source enum, `is_free_mail`, `refusal_found` from `lead_scan_facts.text`) | compliance + leads |
| NO_VERIFIED_FINDING (completed scan, re-verified ≤ 24 h) | `growth_finding_verifications` + compliance hard block; drafting may only cite verified finding ids | leads + compliance + drafting |
| TOUCH_LIMIT: 2 per domain, none after objection, 2-year cooldown; 1 first message per domain per 30 days (MATRIX 7, PROVIDERS A.9) | gate: send-log hash counts, objection lookup, `initialCooldownDaysPerDomain` | architect |
| Follow-up: one, 6-8 days, finding re-verified that day (PLAYBOOK 6) | gate follow-up policy (5-8 business days by default, parent sent, no reply); `schedule_followups` re-verifies | architect + drafting |
| Hash-only permanent suppression, key from env, +tag variant, domain (MATRIX 6.6) | `suppression.ts` (HMAC-SHA-256, `GROWTH_SUPPRESSION_KEY`, key versioning, previous key) | architect |
| Unsubscribe: RFC 8058 headers, visible link, reply STOP, synchronous, never expires (MATRIX 7.5) | `OutboundEmail.headers` type requires both headers; `/u/[token]` route; `addSuppression` first | compliance (route) + mail (headers) + drafting (footer) |
| Outreach objection also stops lead scans (rules `unsubscribe.alsoBlocksLeadScans`) | `canPerform('request_scan')` checks domain suppression | architect |
| Footer, identity, art. 14 notice appended in code, never by AI (MATRIX 6.3, 7) | drafting; gate refuses incomplete `sender` identity | drafting + architect |
| No tracking pixels, no click tracking, no open events (MATRIX 7) | no `opened` enum value anywhere; report links count views without IPs and are never used for scoring | architect (schema) + all |
| No rotation, no spintax, no fake engagement (rule 4) | one configured transport kind; template variants are wording A/B only; subject schema rejects "Re:/Fwd:" | architect + mail + drafting |
| AI as data, JSON-schema output, validated claims, budget (rule 7, PROVIDERS D) | `AiRequest` (system prompt without lead data, `data` blocks, `jsonSchema` + zod `output`), ledger in `growth_ai_usage`, gate `ai_call` | AI |
| Data minimisation, source of every datum (rule 5) | `growth_business_sources` (source, ref, licence, fields, retrieved_at), `growth_contacts.source/source_url/evidence`, payloads carry ids | discovery + leads |
| OSM licence, attribution, internal use, Nominatim 1 req/s (MATRIX 8) | `DiscoverySource.license/attribution/politeness`; OSM-only address = `osm_tag` → `review_only` | discovery |
| Retention: unnotified 30 d, prospects 90 d, send log 3 y, suppression permanent (MATRIX 6.5) | `retention` job; `growth_businesses.delete_after`; settings `retention.*` | compliance |
| Lead scans: existing scanner, `normalizeTargetUrl`, opt-outs, robots.txt (rule 6) | leads area's `requestLeadScan` writes `scans(origin='lead')`; the scan worker does robots/opt-outs | leads |
| Kill switch before every external action and at claim time | gate step 2; claim query; scheduler | architect |
| Daily caps per type; per-type concurrency | `growth_daily_counters` + `consumeQuota`; claim-time `exhaustedJobTypes`; advisory-locked concurrency in `claimNextJob` | architect |
| Staff-only, 2FA, audit of every admin action (rule 8) | REVOKE on all tables, `requireAdmin2FA`, `growthAudit` (scrubs emails/secrets) | architect + admin UI |
| Complaint → stop (PROVIDERS A.7) | mail area records `complained` and calls `engageKillSwitch(reason, 'system')` | mail |

## 8. Job types, schedules and processes

| Job type | Payload (zod in `JOB_PAYLOAD_SCHEMAS`) | Owner | Default max attempts | Default concurrency |
|---|---|---|---|---|
| `discover` | `{ sourceId, query }` | discovery | 4 | 1 |
| `ingest` | `{ sourceId, businesses[≤200] }` (scrubbed after 7 days) | discovery | 5 | 2 |
| `enrich_contacts` | `{ businessId, scanId? }` | leads | 5 | 2 |
| `request_scan` | `{ businessId, purpose }` | leads | 5 | 2 |
| `await_scan` | `{ businessId, scanId, leadScanId }` (reschedules while running) | leads | 5 | 4 |
| `qualify` | `{ businessId, scanId }` | leads | 5 | 2 |
| `evaluate_eligibility` | `{ contactId, purpose }` | compliance | 5 | 2 |
| `draft_message` | `{ businessId, contactId, campaignId?, kind, parentMessageId? }` | drafting | 3 | 1 |
| `send_message` | `{ messageId }` | mail | 3 | 1 |
| `poll_inbox` | `{ source }` | mail | 5 | 1 |
| `classify_reply` | `{ inboxMessageId }` | mail | 5 | 1 |
| `draft_reply` | `{ inboxMessageId }` | drafting | 3 | 1 |
| `schedule_followups` | `{}` | drafting | 3 | 1 |
| `retention` | `{}` | compliance | 3 | 1 |
| `analytics_rollup` | `{ day? }` | analytics | 3 | 1 |

Core schedules (Europe/Brussels; each runs only when its handler is registered; nothing under the kill switch):
`poll_inbox` `*/5 * * * *`, `schedule_followups` `20 * * * *` (supervised/autonomous only), `retention` `40 3 * * *`,
`analytics_rollup` `10 4 * * *`. Areas add their own through `HandlerModule.schedules` (e.g. discovery's nightly
run). Each slot is enqueued once across all runners (key `sched:<name>:<local slot>`); missed slots older than
10 minutes are skipped.

Runner internals: poll 1 s; job heartbeat 5 s (lost lock aborts the handler); runner heartbeat 5 s
(`growth_runner_heartbeats`); stale recovery every 30 s (2 min threshold); scheduler every 30 s; housekeeping hourly
(finished jobs > 30 days, dead > 90 days, ingest payloads > 7 days, expired elevations, counters > 400 days,
reservations unsettled > 1 h are closed **as spent**); default job timeout 5 min; backoff 30 s × 2^(n-1) ± 20 %,
max 1 h; graceful shutdown releases unfinished jobs.

Environment (names only; `.env` locally, the host's secret manager in production): `GROWTH_SUPPRESSION_KEY`
(required; without it sends and lead scans fail closed), `GROWTH_SUPPRESSION_KEY_VERSION`,
`GROWTH_SUPPRESSION_PREVIOUS_KEY`, `GROWTH_ALLOW_REAL_SEND` (never in dev/test), `GROWTH_RUNNER_CONCURRENCY`,
`GROWTH_SHUTDOWN_GRACE_MS`, `ANTHROPIC_API_KEY`, `AI_MONTHLY_BUDGET_EUR`, `SESSION_SECRET` (2FA key derivation).
Provider credentials (Google OAuth client, encrypted refresh token key) are added by the mail area.

## 9. Interfaces builders implement (`src/server/growth/types.ts`)

`DiscoverySource`, `ContactExtractor`, `Qualifier`, `ComplianceEngine`, `AiClient` (+ `AiRequest`, `AiResult`),
`MailTransport` (+ `OutboundEmail`, `SendResult`, `DomainAuthCheck`), `InboxSource` (+ `InboundEmail`), `Classifier`,
`GrowthAnalytics` (funnel, deliverability, channels, revenue, costs, findingAccuracy, rollup), and job handlers
(`JobHandler`, `JobContext`, `JobOutcome`, `HandlerModule`, `ScheduleDef`). Every provider has
`status(): ProviderStatus` and reports `needs_configuration` honestly when credentials are missing.

## 10. Ownership map

| Area | Paths | Migration | Job types |
|---|---|---|---|
| Architect (this) | `src/server/growth/{types,settings,suppression,audit,notify,totp,admin-session,admin-auth}.ts`, `src/server/growth/jobs/**`, `src/worker/growth-main.ts`, `docs/growth/ARCHITECTURE.md`, `tests/growth/{helpers,jobs,settings-gates,admin-auth}.test.ts` | 0030-0033 | (runner) |
| Discovery | `src/server/growth/discovery/**`, `tests/growth/discovery*.test.ts` | 0034 | `discover`, `ingest` |
| Leads (scan, contacts, qualification, verification) | `src/server/growth/leads/**`, `tests/growth/leads*.test.ts` | 0035 | `enrich_contacts`, `request_scan`, `await_scan`, `qualify` |
| Compliance (engine, unsubscribe, erasure, retention) | `src/server/growth/compliance/**`, `src/app/u/**`, `tests/growth/compliance*.test.ts` | 0036 | `evaluate_eligibility`, `retention` |
| AI and drafting (client, templates, footer, claim validator, report links, message review: approve / edit / cancel / schedule into the recipient-local window with `nextSendWindowStart` and enqueue `send_message` with key `send:<messageId>`; bulk approval needs `assertRecentStepUp(actor, 'bulk_approve')`) | `src/server/growth/ai/**`, `src/server/growth/drafting/**`, `src/app/l/**`, `tests/growth/{ai,drafting}*.test.ts` | 0037 | `draft_message`, `draft_reply`, `schedule_followups` |
| Mail (transports incl. sandbox outbox table, inbox, DSN, classifier; send handler = `ComplianceEngine.evaluate({ purpose: 'send', messageId })` then `canPerform('send_message', { consume: true })` then `transport.send`, then writes `growth_send_log` with `recipientHash`/`domainHash`, sets `growth_businesses.notified_at`; complaint → `engageKillSwitch(…, 'system')`) | `src/server/growth/mail/**`, `tests/growth/mail*.test.ts` | 0038 | `send_message`, `poll_inbox`, `classify_reply` |
| Analytics and revenue | `src/server/growth/analytics/**`, `tests/growth/analytics*.test.ts` | 0039 | `analytics_rollup` |
| Admin UI | `src/app/admin/**`, `src/components/admin/**` | none (asks the owning area) | none |

Shared files, **append-only**: `src/db/schema.ts` (mirror your migration at the end), `src/server/growth/jobs/modules.ts`
(one import + one entry for your `HandlerModule`), `.env.example` (names only). Everything else in another area is
read-only for you: ask its owner.

## 11. Rules for builders

1. Call `canPerform()` before every external action; use `{ consume: true }` right before performing it; release
   the reservation if you did not perform it. Throw `GateRefusedError(result)` from a handler: the runner
   reschedules (`retryAt`) or cancels (no `retryAt`), never counts it as a failure.
2. Never import `@/server/growth/admin-auth` from code the runner loads (it pulls in Next.js). Admin mutations take
   an `AdminActor` and check elevation/step-up themselves (see `settings.ts`).
3. Job payloads carry ids. Chained jobs use deterministic idempotency keys (`qualify:<businessId>:<scanId>`).
4. Status changes are compare-and-set. Handlers are idempotent (a job can run twice after a crash).
5. Untrusted text is rendered as text and given to AI only inside `AiRequest.data`.
6. Tests live in `tests/growth/**`, use `tests/growth/helpers.ts` (`resetGrowth`, `adminActor`, ...), the
   `faultline_test` database, and local stub servers on 127.0.0.1:4160-4199 for providers. Never set
   `GROWTH_ALLOW_REAL_SEND`.
7. Audit every admin action with `growthAudit({ action: 'growth.<area>.<verb>', ... })`: ids and hashes only.

## 12. Known gaps and requests to other areas

- **Lead-scan retention**: the scan worker's `runRetention` never deletes `origin = 'lead'` scans. The compliance
  area's `retention` job deletes lead scans linked to erased or expired businesses: delete the `scans` row **and**
  call `deletePrefix(scanArtifactPrefix(id))` (`src/server/storage.ts`, `src/server/scans/artifact-sink.ts`), as the
  worker does; deleting the row alone leaves screenshots on disk.
- **Lead scans for the runner**: `createLeadScan` requires a staff user id. The leads area writes an additive
  `requestLeadScan()` in growth code that mirrors it (normalizeTargetUrl, isOptedOut, `origin='lead'`,
  `createdBy` = staff or null, `limits = PLANS.starter.scan`, share token 90 days) and audits as `growth.scan.request`.
- **Privacy page**: the marketing team adds the "If we contacted you or scanned your website" section
  (COMPLIANCE_MATRIX 6.3 layer 2) and the sub-processor list.
- **Notification email**: in-app only until a product-email transport exists (setting shows "needs configuration").
- **Brand**: user-facing strings use `BRAND` from `src/lib/brand.ts` (currently "Nullora"); `sender.tradingName`
  defaults to it.
