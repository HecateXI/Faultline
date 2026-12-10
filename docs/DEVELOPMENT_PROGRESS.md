# Faultline — development progress

Updated 2026-12-10. Honest status; "verified" means tested for real, not just written.

## Done and verified
- Foundation: Postgres schema with row-level-security tenancy, auth (argon2id sessions), audit log, rate limits.
- Scan service, worker, HTTP API, seeds: 138 server tests; real end-to-end scan through the worker.
- Research: market, competitors, demand, legal (`MARKET_RESEARCH`, `BUSINESS_STRATEGY`, `SALES_PLAYBOOK`).
- Design identity "Controlled Fracture": tokens, type, logo, icons, motion, `/styleguide`.
- Homepage: Fault Field hero (WebGL), five-act scroll story, interactive demo.
- Live scan experience and shareable report (`/r/[token]`).

## In progress (background workflows)
| Workstream | Status |
|---|---|
| Frontend overhaul | remaining pages + site chrome, signed-in app, then art-director critique, fixes, release QA |
| Detection engine accuracy | collector + analyzer done; fixture sites (incl. false-positive controls), accuracy harness, security audit, false-positive audit |
| Growth Engine | research done (compliance matrix, providers); architecture, pipeline, comms, analytics, lead report, Mission Control admin, security + compliance verification |
| Brand check | domains (RDAP), trademarks, alternatives — no rename without founder approval |

## Next, in order
1. **Retention and revenue:** customer alerts after re-verification and weekly digests (transport abstraction;
   sandbox in development; a free-tier transactional provider later), change detection between scans, agency
   client reports on a schedule (white-label), prospect-scan limits, subscription billing with Stripe in test
   mode (checkout, customer portal, webhooks, plan sync), with manual activation as fallback.
2. **Comprehensive end-to-end audit:** functionality, security, design, scanner accuracy (fixtures plus a small
   real-world validation set, read-only, with founder-approved network access), subscription management,
   Growth Engine. Fix what it finds.
3. **Launch checklist:** one beginner-friendly list (essential vs optional), with realistic monthly cost
   estimates at several customer and outreach volumes.

## Not started / planned
Authorised customer-journey tests, consistency against owner-approved facts and documents, integrations,
Dutch/French interface, two-factor auth for customers.
