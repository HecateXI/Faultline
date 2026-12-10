# Nullora — development progress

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
| Visual identity: **Liquid Aurora** (founder request 2026-12-10; supersedes the Controlled Fracture look) | shared GPU stage + Particle, Liquid Glass and Aurora engines; homepage + scan experience; all pages; restrained app/report; video-based critique, fixes, release QA. The signed-in app is being finished in parallel |
| Detection engine accuracy | collector + analyzer done; fixture sites (incl. false-positive controls), accuracy harness, security audit, false-positive audit |
| Growth Engine | research done (compliance matrix, providers); architecture, pipeline, comms, analytics, lead report, Mission Control admin, security + compliance verification |
| Brand | founder chose **Nullora** (2026-12-10); trademark/conflict check of Nullora running |

## Next, in order
0. **Name sweep (Nullora):** replace any remaining hard-coded "Faultline" in code comments, docs and copy written by
   in-flight workflows; rename internal identifiers (databases, roles, cookie/storage keys, repository) in one
   controlled step with migrations of local data.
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
