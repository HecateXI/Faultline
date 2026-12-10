# Faultline — architecture

Status: local MVP. Nothing is deployed. Last updated 2026-12-10.

## Shape

```
 Browser ──► Next.js 16 app (one process) ───────────────► PostgreSQL 16
             ├─ marketing pages + free-scan form            ├─ tenant data (row-level security)
             ├─ /r/[token]  live scan + shareable report    ├─ job queue (scans table)
             ├─ /app        signed-in workspace             └─ rate limits, audit log, usage
             ├─ /api/*      JSON routes (docs/API.md)
             └─ server actions (zod-validated)
                                                    ▲
 Scan worker (separate Node process, `pnpm worker`) ┘ claims queued scans (FOR UPDATE SKIP LOCKED)
   └─ runScan() ── collectSite (Playwright/Chromium) ──► guard proxy ──► the public internet
               └── analyzeSite (pure, deterministic)
   └─ persistScanResult (one transaction) + artifacts ──► storage (local disk now, EU bucket later)
```

## Components

| Part | Where | Notes |
|---|---|---|
| Web app | `src/app/**` | App Router, server components by default, client islands for interaction and WebGL |
| Auth | `src/server/auth.ts` | Own sessions: argon2id passwords, random token in an httpOnly cookie, SHA-256 of the token in `sessions`, rate-limited sign-in |
| Tenancy | `src/db/tenant.ts`, `migrations/0002_rls.sql` | `withOrg` / `withUser` / `withAnon` set `app.*` settings in a transaction; RLS policies do the filtering |
| Scan service | `src/server/scans/*` | Free scans, site scans, plan limits, share links, issue status, privacy export/delete |
| Sites service | `src/server/sites/*` | Sites, schedules, domain verification (meta tag, file, DNS TXT) |
| Worker | `src/worker/*` | Queue claim, heartbeats, timeouts, retries, stale recovery, scheduler tick, retention, graceful shutdown |
| Engine | `src/engine/*` | Contract in `types.ts`. `collect/` (browser), `analyze/` (detectors, scoring, ranking), `safety/` (URL rules, DNS guard, egress proxy) |
| Storage | `src/server/storage.ts` | Server-generated keys only; swap for an S3-compatible EU bucket in production |
| Design system | `src/app/globals.css`, `src/components/ui`, `src/lib/motion.ts` | See `DESIGN_SYSTEM.md`, `CREATIVE_DIRECTION.md` |

## Two database roles

- `faultline_app` (NOBYPASSRLS): used by every tenant request. It cannot see another organization's rows even
  if a query forgets a `WHERE`, and it has no access at all to staff tables (leads, contact messages, opt-out
  requests, worker heartbeats).
- `faultline_owner` (BYPASSRLS, owns the schema): migrations, the worker, auth lookups, staff tools, rate
  limiting, seeds, tests. Never used to serve tenant data to a tenant.

## Scan lifecycle

1. A scan row is created `queued` with a snapshot of the plan's limits (free form, dashboard, schedule, retest).
2. The worker claims it (`running`, heartbeat every 5 s), runs the engine under a hard timeout, writes
   throttled progress to `scans.progress` (what the live scan view polls).
3. Results are persisted in one transaction: pages, checks (all of them, including not tested), findings
   with evidence, score breakdown, and long-lived issues reconciled by fingerprint (new / still open /
   resolved only if re-tested / came back).
4. Failures retry with backoff, then fail with a user-safe message. Stale running scans are recovered.

## Why these choices

- **Postgres as the queue**: no Redis to operate; the job and its results commit together.
- **RLS for isolation**: the database enforces tenancy, not developer discipline.
- **Pure analysis over a snapshot**: detectors are deterministic and unit-tested; no AI cost per scan.
- **Separate worker**: Chromium needs a long-running process; serverless hosts do not fit. The worker can
  be scaled and sandboxed independently of the web app.

## Production plan (not done; needs founder approval)

One host in an EU region running three services: web app, worker (non-root, isolated container, egress
firewall denying private/link-local/metadata ranges), managed Postgres with daily backups and point-in-time
recovery; an EU object-storage bucket for screenshots; transactional email for alerts; error monitoring on
a free tier. Recommended provider and costs are in `SETUP_STATUS.md`.

## Configuration

`.env` (never committed; `.env.example` has placeholders): database URLs for both roles (dev and test),
`APP_URL`, `SESSION_SECRET`, `IP_HASH_SALT`, `STORAGE_DIR`, scanner user-agent suffix,
`SCANNER_ALLOW_LOCAL_FIXTURES` (development only), worker settings (`WORKER_CONCURRENCY`,
`MAX_SCANS_PER_HOUR`, …), optional `ANTHROPIC_API_KEY` + `AI_MONTHLY_BUDGET_EUR` (AI is off by default).
