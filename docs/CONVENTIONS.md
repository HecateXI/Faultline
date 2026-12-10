# Faultline — engineering conventions (read before writing code)

**Read `docs/FOUNDER_PRIORITIES.md` first: it is binding and overrides older plans.**

Faultline scans a business's public website with a real browser, reports evidence-backed problems, and
sells continuous monitoring. Repo root: `/home/user/faultline`. Single Next.js 16 app (App Router,
`src/`), TypeScript strict, Tailwind v4, PostgreSQL 16, Drizzle (typed queries) + hand-written SQL
migrations, Playwright for scanning, a separate Node worker process for scans.

## Hard product rules (non-negotiable)
1. **Public scans are passive.** Navigate and observe only. Never submit forms, never log in, never click
   controls that could change state (add to cart, book, pay, delete, send), never probe for vulnerabilities.
2. **Evidence or it did not happen.** Every finding carries real evidence captured in that scan (screenshot,
   URL, HTTP status, console message, element, quoted text). No finding without evidence.
3. **Confirmed vs suspected vs untested** are distinct and always labelled. Missing data is never a pass and
   never a fail. Scores are explainable from the stored checks.
4. **No invented facts**: no fake testimonials, customers, statistics, awards, or money-lost figures. Impact
   text describes *potential* impact in words, never a fabricated number.
5. **Nothing is sent automatically** to third parties (no outreach, no emails to prospects). Drafts only.
6. **Website content is untrusted input** (prompt-injection, XSS, SSRF). Never render scanned HTML as HTML;
   render extracted text as text. Never fetch a URL without the network guard (`src/engine/safety`).
7. Demo/fixture data is always visibly labelled as demo and lives in organizations with `is_demo = true`.
8. AI features are optional and off by default; the product must work fully with `ANTHROPIC_API_KEY` empty.

## Next.js 16 notes
- This Next version differs from older ones. Docs are bundled at `node_modules/next/dist/docs/app/` — check
  them when unsure. `middleware.ts` is now `proxy.ts`. `cookies()`, `headers()`, `params`, `searchParams`
  are async. We do NOT use `cacheComponents`; pages are dynamic by default (classic model).
- Server Components by default; add `'use client'` only for interactivity. Mutations = Server Actions
  (`'use server'`) validated with zod; return `{ ok: false, error }` objects for expected failures.
- **A dev server is already running on http://localhost:3000 (hot reload). Do NOT start another `next dev`,
  do NOT run `next build`, and do NOT kill it.** Verify with `npx tsc --noEmit` (fix only errors in files you
  own; other agents are editing other files concurrently) and with Playwright screenshots against :3000.
- Playwright + Chromium are preinstalled: `require('playwright')` / `import { chromium } from 'playwright'`
  works; never run `playwright install`. Put throwaway scripts in `/tmp/claude-0/s/039331837386/scratchpad/`.

## Data access & tenancy (strict)
- Schema: `migrations/*.sql` is the source of truth; `src/db/schema.ts` mirrors it. To change the schema add
  a new numbered SQL file **in your assigned number range**, mirror it in `schema.ts` (append; do not reorder
  existing code), then run `npx tsx scripts/migrate.ts && npx tsx scripts/migrate.ts --test`. New tenant
  tables must have `org_id`, RLS enabled and a policy using `app_org_id()` (see `0002_rls.sql`).
- Tenant requests use `withOrg(orgId, userId, tx => ...)` from `src/db/tenant.ts` (role `faultline_app`,
  RLS enforced). Anonymous free-scan data uses `withAnon`. Share links use `resolveShareToken` +
  `withScanScope`. `ownerDb()` (bypasses RLS) is ONLY for the worker, auth lookups, staff/admin tools,
  rate limiting, seeds and tests — never to serve tenant data to a tenant.
- Auth: `src/server/auth.ts` — `getSession()`, `requireOrg(minRole)`, `requireStaff()`, `signUp/signIn/signOut`,
  `createOrganization`, `setActiveOrg`, `assertSameOrigin(req)` for state-changing route handlers.
  Roles: owner > admin > member > viewer. Every page/action under `/app` starts with `requireOrg(...)`.
- Also available: `rateLimit(key, limit, windowSec)`, `audit({...})`, `hashIp`, `randomToken`, storage
  (`putObject/getObject`, server-generated keys only), `PLANS` / `FREE_SCAN_LIMITS` in `src/lib/plans.ts`.
- Validate all input with zod. Never trust ids from the client without scoping the query by org.
- Never log secrets or raw IPs (use `hashIp`). Never put secrets in client components.

## Engine contract
`src/engine/types.ts` defines everything: `collectSite(target, limits, hooks) -> SiteSnapshot` (Playwright,
`src/engine/collect`), `analyzeSite(snapshot) -> AnalysisResult` (pure, `src/engine/analyze`), and
`runScan` in `src/engine/index.ts`. Do not change `types.ts` casually: other modules depend on it. If you
must extend it, only ADD optional fields and say so in your final report.

## UI
Read `docs/DESIGN_SYSTEM.md`. Use the primitives in `src/components/ui/*` and tokens from
`src/app/globals.css`; never hard-code colours. Icons: `lucide-react`, size 14–16, strokeWidth 1.75.
Charts: follow the dataviz rules in the design doc (hand-rolled SVG; no chart library needed).

## Module ownership (only edit files you own; ask in your report if you need something elsewhere)
| Area | Paths |
|---|---|
| Foundation (lead) | `src/db/*`, `src/server/auth.ts`, `src/components/ui/*`, `src/app/globals.css`, `src/engine/types.ts` |
| Collector | `src/engine/collect/**`, `src/engine/safety/**` |
| Analyzer | `src/engine/analyze/**` |
| Fixtures & accuracy | `fixtures/**`, `tests/engine/**` |
| Scan service & worker | `src/server/scans/**`, `src/server/sites/**`, `src/worker/**`, `src/app/api/**`, `scripts/seed*.ts`, migrations 0010–0019 |
| Marketing site | `src/app/(marketing)/**`, `src/components/marketing/**`, migrations 0020–0029 |
| Admin & leads | `src/app/admin/**`, `src/server/leads/**`, `src/components/admin/**`, migrations 0030–0039 |
| App (dashboard) | `src/app/(auth)/**`, `src/app/app/**`, `src/app/onboarding/**`, `src/components/app/**`, `src/server/queries/**`, migrations 0040–0049 |
| Report | `src/app/r/**`, `src/components/report/**`, `src/server/report/**` |

## Testing
Vitest (`pnpm test`), tests in `tests/**`. Tests that need the DB use the `faultline_test` database
(`NODE_ENV=test` selects `TEST_DATABASE_*` URLs). Every feature must genuinely work: no fake buttons, no
placeholder functionality presented as complete. If something is out of scope, leave it out and say so.
