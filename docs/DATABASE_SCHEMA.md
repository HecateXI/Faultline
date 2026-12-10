# Faultline — database schema

Source of truth: `migrations/*.sql` (forward-only, applied by `scripts/migrate.ts`, tracked in
`_migrations`). `src/db/schema.ts` mirrors them for typed Drizzle queries. Ranges reserved per module:
0001–0009 foundation, 0010–0019 scan service, 0020–0029 marketing, 0030–0039 admin/leads, 0040–0049 app.

## Tables

| Table | Tenant-scoped | Purpose |
|---|---|---|
| `users` | — | Accounts (email citext unique, argon2id hash, `is_staff`, locale) |
| `sessions` | — | Hashed session tokens, active org, hashed IP, expiry |
| `organizations` | RLS: members only | Name, slug, `kind` (business/agency), `plan` (free/starter/professional/studio/agency), `branding` (white-label), `is_demo` |
| `memberships` | RLS | (org, user, role owner/admin/member/viewer). A user may add themselves only to an org with no members yet (org creation) |
| `sites` | RLS `org_id` | Monitored site: normalised URL/hostname (unique per org), client name, verification token/state, schedule, next scan, last score |
| `scans` | RLS `org_id` or anonymous scope | One scan run: kind (public/authorized), origin (free/dashboard/scheduled/retest/lead), status, limits snapshot, live progress, stats, score + breakdown, worker lock/heartbeat, share token + expiry, hashed requester IP |
| `scan_pages` | RLS | Pages visited: URL, final URL, status, type, metrics, screenshot artifact ids |
| `artifacts` | RLS | Stored evidence files (storage key, type, size, dimensions) |
| `checks` | RLS | Every check evaluated in a scan with status passed/failed/suspected/untested/not_applicable, so scores are explainable |
| `findings` | RLS | Immutable observation of a problem in one scan: severity, confidence, plain-language texts, evidence JSON, repro steps, rank |
| `issues` | RLS `org_id` | Long-lived problem per site keyed by fingerprint: open/resolved/ignored, recurrences, first/last seen |
| `leads` | staff only (no tenant access) | Founder's prospect list: scan, hand-verified findings, outreach draft, approval timestamp |
| `audit_logs` | RLS read own org | Security-relevant actions (sign-in, org changes, share links, deletions) |
| `rate_limits` | owner role only | Fixed-window counters |
| `usage_events` | RLS | Scans, pages, AI calls per org (cost control) |
| `scan_optouts` | read-only for tenant role | Hostnames that must never be scanned |
| `scan_optout_requests` | staff only | Public opt-out requests awaiting staff confirmation |
| `contact_messages` | staff only | Contact and demo-request form submissions |
| `worker_heartbeats` | staff only | Worker liveness for `/api/health` |

## Key constraints and indexes

- One active (queued/running) scan per site: `scans_one_active_per_site` (partial unique index).
- Queue order: `scans_queue_idx (status, queued_at)` for `queued`/`running`.
- `issues (site_id, fingerprint)` unique: the same problem maps to the same issue across scans.
- Share links: `scans.share_token` unique, ≥ 24 random bytes, resolved only through the
  `resolve_share_token()` security-definer function.

## Security-definer functions

`app_org_id()`, `app_user_id()`, `app_anon_scope()` (read request settings), `resolve_share_token(token)`,
`user_memberships(user)` (membership bootstrap at sign-in), `org_has_members(org)` (membership insert
policy). All have `search_path` pinned and are granted only to `faultline_app`.

## Retention (implemented in the worker's daily task)

Anonymous free scans and their files: 30 days. Org scans: the plan's history (30 days to 13 months).
Expired sessions and old rate-limit windows are pruned. Organization deletion removes rows and files.
