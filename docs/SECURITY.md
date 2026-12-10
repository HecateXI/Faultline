# Faultline — security

What is implemented today, how, and what remains. Only true statements belong here.

## Scanning third-party websites safely

- **Passive only (public scans).** The browser navigates and observes. Navigations with a method other than
  GET/HEAD are blocked, so form submissions never leave the scanner; downloads are refused, service workers
  blocked, permissions denied, dialogs dismissed, pop-up windows cannot navigate. We never type into fields,
  log in, or probe for vulnerabilities.
- **SSRF protection, three layers** (`src/engine/safety/`):
  1. URL rules: http/https only, allowed ports 80/443/8080/8443, no credentials, no private/loopback/link-local/
     CGNAT/multicast/metadata IP literals in any encoding (decimal, octal, hex, IPv4-mapped IPv6), no
     `localhost`/`.local`/`.internal`/`.onion`.
  2. A per-scan DNS guard resolves each host once, rejects it if any address is non-public, and pins the
     answer for the whole scan (no DNS-rebinding window inside a scan).
  3. Chromium's only route to the network is an in-process egress proxy (loopback bypass disabled, random
     per-scan credential). Every connection, including redirect hops, iframes, WebSockets and workers, is
     checked and connected to the pinned addresses. The Node-side link checker and robots.txt fetch use the
     same guard, follow redirects manually (max 5 hops) and cap bodies at 2 MB.
- **Robots and politeness:** robots.txt is honoured for public scans (a disallowed start URL blocks the
  scan), crawl-delay respected up to 5 s, per-host delays and concurrency caps, page/depth/time limits per plan.
- **Honest identity:** the user agent carries `FaultlineBot` and a link explaining what it does. Site owners
  can request an opt-out; confirmed hostnames are never scanned.
- **Residual risk (accepted, documented):** a hostile authoritative DNS server can answer differently per
  scan; Chromium features that open their own sockets are not covered. Production must run the worker as
  non-root in an isolated container with an egress firewall denying private, link-local and metadata ranges.
  In this development container Chromium runs with `--no-sandbox` because it runs as root.

## Application security

- **Tenant isolation** enforced by Postgres row-level security with a non-bypass role; staff tables are not
  readable by the tenant role at all. Tested (see `tests/server`).
- **Authentication:** argon2id (OWASP minimum parameters), constant-time-ish failure path (dummy hash),
  session tokens stored hashed, httpOnly + SameSite=Lax cookies (Secure in production), 30-day expiry,
  sign-in rate-limited per IP and per email, sign-up rate-limited per IP.
- **Authorization:** roles owner > admin > member > viewer checked in services and repeated inside the
  tenant transaction.
- **Input validation** with zod on every route and server action; same-origin check on state-changing
  route handlers (server actions are same-origin by design).
- **Untrusted content:** text from scanned sites is rendered as text, never as HTML; evidence images are
  served with `nosniff` and only to the owning org or a valid share token; unknown ids return 404.
- **Share links:** 24+ random bytes, optional expiry, revocable, reports are `noindex`.
- **Privacy:** IP addresses are stored only as salted HMACs; free scans deleted after 30 days; org data export
  and deletion implemented; no third-party trackers.
- **Headers:** nosniff, frame denial, strict referrer policy, permissions policy.
- **Secrets:** only in `.env` (git-ignored) or the hosting provider's secret store; none in the repository.

## Not done yet (before public launch)

Content-Security-Policy with nonces, email verification and password reset (needs an email provider),
two-factor authentication, production egress firewall and container isolation for the worker, automated
backups and a tested restore, error monitoring, dependency vulnerability scanning in CI, an external
security review, and a lawyer-reviewed privacy policy, terms and data processing agreement.
