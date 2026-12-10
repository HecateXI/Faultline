# Nullora — setup status

Last audited: 2026-12-09. No secrets belong in this file.

## Where the project runs today

A temporary cloud container (Claude Code on the web). It is deleted after a period of inactivity, so
anything not pushed to GitHub is lost with it. Network access is "limited": package registries and
GitHub's API are reachable; Railway, Supabase, Stripe, Cloudflare, Resend, Fly and Hetzner are blocked.

## Audit results (tested, not assumed)

| Item | Result | How it was tested |
|---|---|---|
| Node.js 22, npm 10, pnpm 10, Git 2.43, Python 3.13 | Working | version commands |
| PostgreSQL 16 (local) | Working; `faultline` and `faultline_test` databases migrated | `pg_isready`, migrations applied |
| Playwright + Chromium 158 | Working | launched a headless browser |
| Docker | CLI installed, daemon not running | `docker info` failed; not needed (Postgres runs natively) |
| GitHub | Working — private repo `HecateXI/Nullora` attached with push access | pushed `main` and read it back |
| Railway, Supabase, Stripe, Cloudflare, Resend | **No access** — no CLI, no connector, no credentials, hosts blocked | CLI lookup, connector list (empty), HTTPS requests refused by the network policy |
| Claude connectors | None installed. Railway, Supabase, Stripe, Resend, Cloudflare, Neon and Vercel connectors exist in the directory and sign in through the browser | connector list and directory search |
| Secrets in the project | `.env` is git-ignored; `.env.example` holds placeholders only | `git check-ignore` |

## Services

| Service | Status | Needed | Blocker / next step |
|---|---|---|---|
| Local dev environment | Done | Now | — |
| GitHub (private repo) | Done | Now | — |
| Hosting: web app + worker + Postgres | Not started | At first public deploy | Founder approval, account, payment method |
| Object storage for screenshots | Local disk | At first public deploy | Decide with hosting |
| Email (alerts, reports) | Not started | Phase 3 | Needs a domain first |
| Stripe (test mode) | Not started | Phase 3 | Account sign-up |
| Domain + DNS | Founder prefers **nullora.io** (appeared unregistered on 2026-12-10; nullora.com is taken). Not purchased | Before public launch | Name decision (brand check in `research/04-legal-ethics-brand.md`), purchase approval |
| AI API (optional) | Off | Later, optional | Separate key and budget; product works without it |
| Error monitoring | Not started | At first public deploy | Choose a free tier |

## Recommendation: simpler than the proposed stack

- **Skip Supabase.** Nullora has its own sign-in and uses plain Postgres with two database roles for
  tenant isolation. Supabase's extras would go unused.
- **Railway for everything that runs**: web app, scan worker (needs a long-running process with
  Chromium, which serverless hosts do not offer) and Postgres, in an EU region. One account, one bill.
- **Cloudflare** for DNS and, later, R2 storage for screenshots. **Resend** for email. **Stripe** in test
  mode. All three have free tiers; current limits and prices must be confirmed at sign-up.
- Nothing above is needed until there is something to deploy. Until then the cost is zero.

## Cloud environment

This project now runs in a personal cloud environment named **faultline** (created 2026-12-09 with the
founder's approval). Same as Default, plus read access to: design references (antigravity.google,
www.apple.com, linear.app, stripe.com, www.awwwards.com and their asset hosts) and competitor sites
(funnelsguard.com, clunky.ai, insites.com, ohdear.app). Railway, Stripe, Cloudflare, Resend and Supabase
remain blocked until they are needed. No variables, secrets or setup script are stored on it.

## Completed configuration

- [x] Local Postgres roles (`faultline_owner`, `faultline_app`) and databases
- [x] Migrations 0001–0003 applied to dev and test
- [x] `.env` generated locally with random secrets; `.env.example` committed
- [x] Dev server on port 3000
- [x] Local git repository with first commit
- [x] GitHub remote `HecateXI/Nullora` (private); `main` pushed

## Open blockers

None right now.

## Approvals log

- 2026-12-09: founder created the private GitHub repo and connected it; code pushed to `main`.
- 2026-12-09: founder approved the `faultline` cloud environment (extra read-only hosts for design references and competitor pages).
- 2026-12-09: restore point before the frontend overhaul: commit `6ebe942` on `main`.

- 2026-12-10: founder named the product **Nullora** and chose **nullora.io** as the preferred domain (not purchased).

- 2026-12-10: founder compared Nullora with Nulora (nulora.io/.net/getnulora.com already registered in 2026) and confirmed **Nullora**.

Nothing else external has been created, purchased, deployed or contacted.
