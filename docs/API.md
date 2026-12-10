# HTTP API

Route handlers live in `src/app/api/**` and are thin: they validate input with zod and call the scan, site
and privacy services in `src/server/scans/**` and `src/server/sites/**`. This document is the contract the
marketing site, the report page and the dashboard code against. Keep it in step with the code.

## Conventions (all routes)

- **JSON errors.** Every error is `{ "error": { "code": string, "message": string } }`. `message` is plain
  language and safe to show to the visitor as-is. No stack traces or internals ever appear in a response;
  unexpected failures are `500 internal_error` ("Something went wrong on our side. Please try again.") and
  the details go to the server log only.
- **Caching.** Every JSON response carries `Cache-Control: no-store`.
- **Same origin.** State-changing routes (`POST`) require an `Origin` header whose host equals the request's
  `Host` (or `X-Forwarded-Host`). A missing or foreign `Origin` gives `403 forbidden` ("Cross-origin request
  rejected."). Browsers send `Origin` on `fetch` POSTs automatically; plain `curl` must add it.
- **Bodies.** JSON, at most 20 000 bytes (`413 too_large` above that). Malformed JSON or a schema violation
  gives `400 invalid_request` with a message naming the first bad field, e.g.
  `Please check the "url" field: enter a website address`.
- **Client address.** Rate limits key on a salted hash of the first hop of `X-Forwarded-For`. Without that
  header (local development) every client shares one constant bucket (`'local'`). Raw IPs are never stored.
- **Rate-limited** responses are `429 rate_limited` with a `Retry-After` header (seconds).
- **Not found** is always a plain `404 not_found`: routes never reveal whether something exists but belongs to
  someone else.

| Code | HTTP | Meaning |
|---|---|---|
| `invalid_request` | 400 | Body is not valid JSON or fails validation |
| `too_large` | 413 | Body over 20 000 bytes |
| `invalid_url` | 400 | Not a website address (`POST /api/scan`) |
| `forbidden_target` | 400 | Private, local or otherwise unscannable address, or a port other than 80/443/8080/8443 |
| `opted_out` | 403 | The site's owner asked not to be scanned |
| `forbidden` | 403 | Cross-origin request, or the signed-in user lacks the role |
| `unauthorized` | 401 | No valid session (session routes only) |
| `not_found` | 404 | Unknown, expired, revoked or not yours |
| `rate_limited` | 429 | Too many requests; see `Retry-After` |
| `internal_error` | 500 | Unexpected failure (details only in the server log) |

---

## Public routes (no account)

### `POST /api/scan` — start a free scan

Starts (or reuses) an anonymous, passive scan of a public website. The scan runs in the worker; poll
`GET /api/r/{token}/status` and show the report at `/r/{token}`.

Request

```json
{ "url": "example.com" }
```

`url`: string, 1–2048 characters. Scheme optional (`https://` is assumed); `http`/`https` only.

Response `200`

```json
{ "token": "Qm9v...32 characters, base64url", "reused": false }
```

- `token` is the report's share token (32 characters, `[A-Za-z0-9_-]`). It expires 30 days after the scan
  was created. It is the only key to the report: treat it like a password in URLs you log.
- `reused: true` means no new scan was started because one of the same host already exists:
  a queued or running free scan (in-flight dedupe), or a **completed** free scan that finished in the last
  24 hours. Simultaneous requests for one host also share a single scan. Failed, blocked and canceled scans
  are never reused, so a visitor can try again after fixing the problem (the rate limits below still apply).
- "Host" means host plus non-default port (`example.com`, `example.com:8080`); `www.example.com` and
  `example.com` are different hosts for dedupe and rate limiting.

Errors: `400 invalid_request`, `400 invalid_url`, `400 forbidden_target`, `403 opted_out`,
`403 forbidden` (cross-origin), `413 too_large`, `429 rate_limited` (+ `Retry-After`), `500 internal_error`.

Rate limits (from `FREE_SCAN_RATE` in `src/lib/plans.ts`):

| Limit | Value | Counted when |
|---|---|---|
| Requests per client | 30 per 10 minutes | every valid, non-opted-out request, reused or not |
| New scans per client | 3 per hour, 6 per day | only when a new scan is created |
| New scans per website (host incl. port) | 2 per day | only when a new scan is created |
| New scans, whole system | 60 per hour | only when a new scan is created |

Each limit has its own plain-language message (for example "You have started several free scans in the last
hour. Please try again later, or create an account to scan more.").

What a free scan does: at most 5 pages, depth 1, 90 seconds, desktop and mobile, robots.txt always honoured,
no form submissions, no logins, no state-changing clicks. Free scans and their screenshots are deleted after
30 days.

### `GET /api/r/{token}/status` — poll a shared report

For a share token (free scans, and organization scans whose owner created a share link).

Response `200` (headers: `Cache-Control: no-store`, `X-Robots-Tag: noindex`)

```json
{
  "status": "running",
  "progress": {
    "phase": "crawling",
    "message": "Visiting pages",
    "percent": 35,
    "pagesVisited": 2,
    "pagesPlanned": 5,
    "currentUrl": "https://example.com/contact",
    "events": [{ "at": "2026-12-09T10:00:01.000Z", "kind": "page", "text": "Visited /contact" }]
  },
  "score": null,
  "stats": {},
  "error": null,
  "finishedAt": null
}
```

| Field | Type | Notes |
|---|---|---|
| `status` | `queued` \| `running` \| `completed` \| `failed` \| `blocked` \| `canceled` | Last four are terminal: stop polling |
| `progress` | partial `ScanProgress` (`src/engine/types.ts`) | `phase`: `queued`, `preflight`, `crawling`, `checking_links`, `analyzing`, `saving`, `done`. `percent` 0–100 and never goes backwards. `events` newest last, at most 30. All fields optional. Text comes from the scanned site: render as text, never as HTML |
| `score` | integer 0–100 or `null` | `null` until completed, and when too little could be tested (never a pass or a fail) |
| `stats` | partial `ScanStats` | `{}` until completed |
| `error` | string or `null` | Plain-language reason for `failed`/`blocked`/`canceled`, safe to show (e.g. "This website asks automated visitors not to crawl it (robots.txt), so we did not scan it.") |
| `finishedAt` | ISO 8601 string or `null` | |

`blocked` means the scan was not run on purpose: robots.txt disallows it, the owner opted out, the address is
not scannable, or bot protection stopped it (see `error`). A site that cannot be reached at all is reported by
the engine as `completed` with a finding that says so and `score: null` (observed with engine 0.1.0), so the
report page must handle `score: null` on completed scans.

While queued, a scan may wait for a retry ("Something went wrong; trying again shortly"): a failed attempt
is retried twice with backoff before the scan is marked `failed`.

Errors: `404 not_found` for unknown, expired or revoked tokens ("This report link does not exist or has
expired."). Suggested polling interval: 2 seconds while `queued`/`running`.

### `GET /api/artifacts/{id}?t={token}` — evidence image

Streams a stored screenshot referenced by `Evidence.artifactId` or `scan_pages.screenshots`.

Access: allowed when the share token `t` resolves to the scan the artifact belongs to, OR the signed-in
user's active organization owns it (session cookie). Everything else, including a valid token of another
scan, is `404 not_found`.

Response `200`: the image bytes, with
`Content-Type: image/jpeg | image/png | image/webp`, `Content-Length`,
`Cache-Control: private, max-age=3600`, `X-Content-Type-Options: nosniff`,
`Content-Disposition: inline; filename="faultline-{id}.{ext}"` (prefix derived from the brand constant),
`Content-Security-Policy: default-src 'none'; sandbox`, `X-Robots-Tag: noindex`.

Usage in a report: `<img src="/api/artifacts/{artifactId}?t={token}">`. Inside the dashboard the `t`
parameter can be left out.

### `POST /api/optout` — ask not to be scanned

Records an opt-out **request** in `scan_optout_requests` (status `pending`). It does not block the domain by
itself (anyone could otherwise block anyone): staff confirm requests in the admin area, which writes
`scan_optouts`. Confirmed opt-outs cover the domain, `www.` and all subdomains. robots.txt is honoured on
every scan regardless.

Request

```json
{ "hostname": "https://www.example.com/about", "email": "owner@example.com", "reason": "optional, up to 2000 characters" }
```

`hostname`: 3–300 characters; a URL is accepted and reduced to its host (`www.example.com`); must be a
public-looking domain name: private or loopback IP addresses, `localhost`, single-label names and reserved
suffixes (`.local`, `.internal`, `.test`, ...) are refused with `400 invalid_request` ("Enter the domain name of
the website, for example example.com."). `email`: valid address, max 254. `reason`: optional, max 2000.

Response `200`

```json
{ "ok": true, "message": "We have received your request. We review opt-out requests by hand and will confirm by email once the domain is excluded. Our scanner always follows robots.txt in the meantime." }
```

No email is sent automatically; the confirmation is sent by a person.

Errors: `400 invalid_request`, `403 forbidden`, `413 too_large`, `429 rate_limited`.
Rate limit: 5 requests per client per hour (counted before validation).

### `POST /api/contact` — contact or demo request

Stores the message in `contact_messages` (staff-only table). **No email is sent**; staff read messages in the
admin area. The page should show the returned `message`: "We have received your message."

Request

```json
{ "name": "Ann", "email": "ann@example.com", "company": "Ann BV", "message": "Can I see a demo?", "kind": "demo", "website": "" }
```

| Field | Rules |
|---|---|
| `name` | 1–120 characters |
| `email` | valid address, max 254 |
| `company` | optional, max 160 |
| `message` | 5–5000 characters |
| `kind` | `contact` or `demo` |
| `website` | **honeypot**: render it hidden from people (off-screen, `tabindex="-1"`, `autocomplete="off"`) and always send it empty. When it is filled in, the response is identical to a success but nothing is stored |

Response `200`

```json
{ "ok": true, "message": "We have received your message." }
```

Errors: `400 invalid_request`, `403 forbidden`, `413 too_large`, `429 rate_limited`.
Rate limit: 5 messages per client per hour (counted before validation).

### `GET /api/health` — liveness

No authentication; system counts only (no tenant data, no secrets).

```json
{ "ok": true, "db": true, "queue": { "queued": 0, "running": 0, "oldestQueuedSec": 0 }, "worker": { "lastHeartbeatSec": 3 } }
```

`worker.lastHeartbeatSec` is `null` when no worker has ever reported (or none is registered). A running
worker reports every 5 seconds. When the database is unreachable: `503` with `ok: false, db: false`.

---

## Session routes (dashboard)

Authenticated by the `fl_session` cookie; they act on the user's **active organization**.

### `GET /api/app/scans/{id}/status`

Same response body as `GET /api/r/{token}/status`. Role: any member (viewer and up).
Errors: `401 unauthorized` (no session), `404 not_found` (unknown id, malformed id, or a scan of another
organization).

### `GET /api/app/export`

GDPR export of everything stored for the active organization, as a download
(`Content-Disposition: attachment; filename="faultline-export-{org-slug}-{YYYY-MM-DD}.json"`).
Role: **owner**. Audit logged (`org.export`). Rate limit: 10 per organization per hour.

Body (`OrgDataExport`, `formatVersion: 1`): `organization`, `members` (user id, name, email, role, joinedAt),
`sites`, `scans` (without internal queue fields and IP hashes), `scanPages`, `checks`, `findings`, `issues`,
`artifacts` (ids and storage keys; the files are served by `/api/artifacts/{id}`), `auditLogs` (without IP
hashes), `usageEvents`.

Errors: `401 unauthorized`, `403 forbidden` (not an owner), `404 not_found` (no active organization),
`429 rate_limited`.

---

## Not HTTP: service functions for Server Actions

Dashboard mutations are Server Actions that call the services directly after `requireOrg(role)`:

| Function | Module | Role |
|---|---|---|
| `createSiteScan`, `requestRetest`, `setIssueStatus`, `ensureShareLink` | `src/server/scans/service.ts` | member+ |
| `revokeShareLink` | `src/server/scans/service.ts` | admin+ |
| `createSite`, `updateSite`, `archiveSite`, `restoreSite`, `verifySite` | `src/server/sites/service.ts` | admin+ |
| `exportOrgData`, `deleteOrganization` | `src/server/scans/privacy.ts` | owner |
| `deleteUserAccount` | `src/server/scans/privacy.ts` | the user themselves |
| `createLeadScan`, `addOptOut` | `src/server/scans/service.ts` | staff |

Every function returns `{ ok: true, ... }` or `{ ok: false, code, message }` for expected failures, with a
plain-language `message`.
