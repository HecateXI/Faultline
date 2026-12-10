# Growth Engine: provider research

Date: 2026-12-10. Author: research agent. Status: recommendations only. Nothing has been bought, configured,
connected or sent. **This is not legal advice.** Points that need a lawyer are marked **[LAWYER]**. Nothing here
describes the system as legally certified or compliant.

Companion documents: [CONVENTIONS.md](../CONVENTIONS.md), [SALES_PLAYBOOK.md](../SALES_PLAYBOOK.md) (eligibility,
wording, pre-send checklist), [research/04-legal-ethics-brand.md](../research/04-legal-ethics-brand.md) (legal
background), [BUSINESS_STRATEGY.md](../BUSINESS_STRATEGY.md) (unit economics).

---

## 0. How this was researched (read this before relying on any number)

| Tag | Meaning |
|---|---|
| **[Read]** | I downloaded the page from this session on 2026-12-10 and read the text. Quotes are verbatim. |
| **[Search]** | From a web-search extract of the cited URL. I did **not** open the page; wording may be paraphrased or out of date. |
| **[Measured]** | Measured in this repository's local database on 2026-12-10. |
| **[Estimate] / [Assumption]** | Ours. Replace with measurements once the system runs. |
| **[Recollection, verify]** | No source found in this session. Check before relying on it. |

Network notes. The `WebFetch` tool could not resolve any host in this session (including the hosts listed as
reachable). Pages tagged [Read] were fetched with `curl` through the session proxy and converted to text.
Reached that way: resend.com, postmarkapp.com, www.brevo.com (some pages), www.mailgun.com, instantly.ai,
workspace.google.com, cloud.google.com, wiki.openstreetmap.org, osmfoundation.org, platform.claude.com,
www.microsoft.com. **overpass-api.de could not be reached** (the proxy tunnel closed mid-request). Refused by the
proxy, so search extracts only: support.google.com, senders.yahooinc.com, rfc-editor.org, aws.amazon.com,
twilio.com, zoho.com, fastmail.com, proton.me, smartlead.ai, lemlist.com, mapsplatform.google.com.

Money. Prices exclude VAT. USD is converted at the ECB reference rate of 30 November 2026, 1 EUR = 1.1172 USD,
so **1 USD = EUR 0.895** [Search: https://www.ecb.europa.eu/stats/policy_and_exchange_rates/euro_reference_exchange_rates/html/eurofxref-graph-usd.en.html].

---

## 1. Decisions in brief

| Area | Recommendation | Main reason |
|---|---|---|
| Outreach sending | **One real business mailbox** (the founder's) on **Google Workspace**, on a **dedicated subdomain of the final brand domain**, sent through the **Gmail API with OAuth**, at most 50 messages a day (start at 10), behind the existing gates. The **sandbox transport stays the default** and is the only one enabled in development; the Gmail transport stays disabled until `GROWTH_ALLOW_REAL_SEND=true` is set in production by the founder. | Every transactional or marketing email service checked (Resend, Postmark, Brevo, Mailgun, SES, SendGrid) forbids unsolicited email. Mailbox providers forbid *bulk* unsolicited email and are silent on one-to-one messages. Cold-outreach tools permit it but are built around mailbox rotation, warm-up pools and autonomous sending, which we will not use. |
| Product email (alerts, sign-in, reports) | **Resend** (or Postmark) on a separate `notify.` subdomain. Never used for outreach. | Their acceptable-use policies forbid cold email; keeping streams apart protects product deliverability. |
| Replies inbox | The **same Workspace mailbox**, read by the growth runner through the **Gmail API** (OAuth, read-only scope). IMAP with OAuth (XOAUTH2) as the portable fallback for Microsoft 365. No app passwords. | No extra cost, no MX change, the founder reads and answers replies in normal Gmail. |
| Discovery, default | **OpenStreetMap data from Geofabrik's Belgium extract, filtered locally with osmium** (not the public Overpass server), **CSV import of lists the founder has rights to**, and **inbound, partner and referral** leads. **KBO/BCE Open Data** only to check legal form and status (eligibility), never as a contact source. | The main public Overpass instance's policy says commercial use is against it "in pretty much all cases". Google Places, Foursquare Places API and Yelp forbid storing results. |
| Discovery, later | Foursquare Open Source Places (Apache 2.0) after a Belgian quality check; UK Companies House API when the UK is added; a community Overpass instance (private.coffee) for small ad-hoc queries after notifying its operator. | |
| Not used | Google Places API, Foursquare Places API, Yelp, Common Crawl for contacts, paid B2B contact databases, Instantly/Smartlead/lemlist. | Terms, or our own rules (no bought or harvested personal addresses, no rotation). |
| AI | **Claude Haiku 5.5** for qualification summaries and reply classification; **Claude Sonnet 5.5** for email and reply drafts (switch drafts to **Claude Opus 5.5** if a 20-lead evaluation shows fewer founder edits). Structured JSON output, validation in code, hard monthly budget. | About EUR 0.01 per lead; drafts dominate the cost. |
| Hosting | Keep the planned **Railway EU West (Amsterdam)** project and add a fourth service, the **growth runner**. Put screenshots in object storage, not on a Railway volume. Confirm that the scan worker can get the egress firewall SECURITY.md requires; if not, run the worker on a VM. | EUR 28 to 107 a month all-in from 100 to 5,000 leads a month (section E). |

---

## A. Email sending (10 to 50 personalised B2B emails a day)

### A.1 What each provider's policy says about unsolicited B2B email

"Forbids" means the policy text bans unsolicited, cold or non-opt-in email regardless of B2B. "Ambiguous" means it bans
*bulk* or *mass* unsolicited email and says nothing explicit about individual messages.

| Provider | Kind | Unsolicited B2B | Key wording | Thresholds stated | Source |
|---|---|---|---|---|---|
| Resend | Transactional + marketing API | **Forbids** | "You are prohibited from sending unsolicited messages of any kind, including cold outreach, purchased lists, or scraped contact data." "Some laws allow email to recipients who haven't opted in. This policy does not." Unsubscribe honoured within 7 days. | Complaints < 0.08 %, bounces < 4 % | [Read] https://resend.com/legal/acceptable-use (updated 9 Dec 2026) |
| Postmark (ActiveCampaign) | Transactional + broadcast API | **Forbids** | "All email lists ... must be permission-based subscriptions. Use of a list that has been purchased or rented from a third party is prohibited." | Spam complaints < 0.1 %, bounces < 10 % | [Read] https://postmarkapp.com/terms-of-service (effective 10 Dec 2024) |
| Brevo | Marketing + transactional | **Forbids** | Scraped, acquired or purchased lists "strictly prohibited"; consent "must be active" (unticked checkbox) and "explicit"; proof of opt-in required. Refuses "Communications to contacts acquired from social professional networks like LinkedIn" and "Lead generation services". | Not stated on that page | [Read] https://www.brevo.com/en/legal/antispampolicy/ |
| Mailgun (Sinch) | Transactional + marketing API | **Forbids** | Email "can only be sent to recipients who have granted clear, explicit and provable consent"; bought, rented or scraped lists "absolutely prohibited"; validation may not be used "to harvest or generate email addresses or otherwise determine the existence of unknown email addresses". | Bounces ≤ 5 %, unsubscribes ≤ 1.4 %, spam complaints ≤ 0.08 %, blocks < 20 % | [Read] https://www.mailgun.com/legal/aup/ |
| Amazon SES | Transactional API | **Forbids** (per extract) | AWS monitors SES "to make sure that the service isn't being used to deliver malicious, unsolicited, or low-quality email". AUP text not read. | Not captured | [Search] https://docs.aws.amazon.com/ses/latest/DeveloperGuide/faqs-enforcement.html ; https://aws.amazon.com/aup |
| Twilio SendGrid | Transactional + marketing API | **Forbids** (per extract) | "Except for transactional email, affirmative consent is required for all email sent using Twilio SendGrid"; consent must be gathered by the sender, "Not from a purchased list, a third party lead generator, or an affiliate." | Not captured | [Search] https://support.sendgrid.com/hc/en-us/articles/4404315959835-Email-Opt-in-and-Opt-out-Requirements ; https://www.twilio.com/en-us/legal/service-country-specific-terms/email |
| Google Workspace | Mailbox | **Ambiguous** | Forbids use "to generate, distribute, publish or facilitate unsolicited mass email, promotions, advertisements, or other solicitations ("spam")". | Sending limits: 2,000 messages/day per user, 500 external recipients per message [Search] | [Read] https://workspace.google.com/terms/use_policy.html ; limits [Search] https://knowledge.workspace.google.com/admin/gmail/gmail-sending-limits-in-google-workspace |
| Microsoft 365 | Mailbox | **Ambiguous** | Consumer Services Agreement: "Spam is unwanted or unsolicited bulk email". The commercial (Exchange Online) acceptable-use terms were not read. | Exchange Online tenant external-recipient limit about 10,000/day for one licence [Search] | [Read] https://www.microsoft.com/en-us/servicesagreement (effective 30 Sep 2026) ; [Search] https://techcommunity.microsoft.com/blog/exchange/introducing-exchange-online-tenant-outbound-email-limits/4372797 |
| Zoho Mail | Mailbox | **Likely forbids**; policy text not read | Only community-forum users' readings: "no commercial emails without prior permission from the recipient". | — | [Search] https://help.zoho.com/portal/en/community/topic/cold-emails-not-allowed |
| Fastmail | Mailbox | **Forbids** | Prohibits "junk email, spamming or any duplicative or unsolicited messages (commercial or otherwise)"; current terms (2 July 2026) reportedly also ban email-warming tools; "Fastmail is not a bulk email sending service". | Daily caps 4,000 to 8,000 messages (personal plans) | [Search] https://www.fastmail.com/terms-of-service/ ; https://www.fastmail.com/help/account/limits.html |
| Proton Mail | Mailbox | **Ambiguous / forbids bulk** | Prohibits spam ("unsolicited messages ... typically to a large number of recipients") and bulk mail to people who have not agreed. Server access to Proton mail needs the Proton Mail Bridge desktop app [Recollection, verify], which makes it unsuitable for a server process anyway. | — | [Search] https://proton.me/legal/terms |
| Instantly | Cold-outreach tool | **Permits** cold B2B with rules | Every campaign needs an opt-out; accurate From/Reply-To; "send emails from domains that are at least one month old". Markets "unlimited email sending accounts, email warmup", a warm-up pool, provisioned sending infrastructure, and AI agents that "send messages autonomously, without human review of each message". | Thresholds not published on the page | [Read] https://instantly.ai/instantly-sending-policy (13 Oct 2026) ; https://instantly.ai/terms (26 Nov 2026) |
| Smartlead | Cold-outreach tool | **Permits** | Fair-use policy applies to "unlimited" plans and lists "establishing mailboxes in a way that undermines reasonable use" as abnormal use; compliance is the sender's responsibility. | Volume limits at Smartlead's discretion | [Search] https://smartlead.ai/fair-use-policy ; https://www.smartlead.ai/faq/security-compliance-law |
| lemlist | Cold-outreach tool | **Permits** | Sending policy with thresholds (not captured); seats limit connected mailboxes; its warm-up product (lemwarm) is a warm-up network [Recollection, verify]. | Not captured | [Search] https://www.lemlist.com/sending-policy |

### A.2 What this means

1. **No email API service may be used for outreach.** All six (Resend, Postmark, Brevo, Mailgun, SES, SendGrid)
   require opt-in. Using one anyway would breach its terms and could get the account, and with it product email,
   suspended. The Belgian legal exemption for impersonal addresses of legal persons does not change their terms:
   Resend says so explicitly.
2. **Mailbox providers are the only fit, and only at human volume.** Google and Microsoft prohibit *mass* or *bulk*
   unsolicited email. One individually written, founder-approved message at a time, at 10 to 50 a day, is ordinary
   business correspondence, but no mailbox provider *explicitly* permits cold outreach. This is a contractual risk we
   accept only with the gates in A.9. Fastmail and Proton are excluded (stricter terms; Proton also lacks a server API).
3. **Cold-outreach tools are built for what we refuse to do.** Their selling points are many mailboxes and domains,
   shared warm-up pools that generate artificial engagement, and autonomous AI sending. Even used "properly" they
   would only send through our own Workspace mailbox, adding a sub-processor and nothing we need.
4. **Our own thresholds must be stricter than everyone's**: Resend and Mailgun stop at 0.08 % complaints and Yahoo
   at 0.3 % (A.6). At 300 emails a month, a single complaint is 0.33 %. Treat **one complaint as a stop signal**.

### A.3 Recommended architecture

```
 Founder (staff, 2FA) approves one draft in /admin
        │
        ▼
 Growth runner (new process) ── send gate: eligibility, suppression (domain + address), opt-outs,
        │                        2-touch limit, daily/hourly caps, AI budget, GROWTH_ALLOW_REAL_SEND
        ├─► transport "sandbox"  : writes to a local outbox table/file. DEFAULT. The only transport in dev/test.
        └─► transport "gmail"    : Gmail API users.messages.send as jan@<outreach-subdomain>.<brand>.be
                                   (disabled: "needs configuration" until OAuth is connected and the flag is set)
        │
        ├─► inbox poller (Gmail API, read-only) : replies, bounce reports (DSN), "STOP" → suppression + review queue
        └─► https://<brand>.be/u/<token>       : RFC 8058 one-click unsubscribe (POST) + visible page (GET)

 Product email (alerts, sign-in, report links): Resend on notify.<brand>.be. Separate domain, provider and reputation.
 The founder's normal mail: <brand>.be root mailbox. Not used by the growth runner.
```

Why a **subdomain of the real brand domain** (for example `hello.<brand>.be`; name to be chosen after the rename):

| Option | For | Against | Verdict |
|---|---|---|---|
| Root brand domain (`jan@<brand>.be`) | Simplest; most trusted-looking | Any reputation damage hits the founder's everyday mail and the organisational domain | Not recommended |
| **Subdomain** (`jan@hello.<brand>.be`) | Visibly the same company (honest); own SPF, DKIM key and reputation history; DMARC policy inherited from the brand domain; free as a Workspace secondary domain [Recollection, verify] | Gmail weighs organisational-domain reputation too, so isolation is partial | **Recommended** |
| Separate look-alike domain (`<brand>-team.be`) | Strong reputation isolation | Looks like the domain-rotation pattern we refuse; recipients cannot easily tell it is us; new domain with no history | Not recommended |

Whatever the name, the outreach domain must host a real page that identifies the company with its legal details
(Instantly's own policy requires sending domains to redirect to "the sender's legal pages" and to be at least a month
old [Read]; Resend's Gmail guide recommends hosting the website on the sending domain [Read]
https://resend.com/guides/email/deliverability/avoid-gmail-spam-folder.md).

Costs:

| Item | Price | Source |
|---|---|---|
| Google Workspace Business Starter, 1 user | EUR 8.10/user/month flexible; EUR 6.80 with annual commitment | [Search] https://support.google.com/a/answer/15400543 |
| Alternative: Microsoft 365 Business Basic | about EUR 6.07/user/month on an annual term (indicative partner price; Microsoft raised US prices to $7 in July 2026) | [Search] https://www.vanroey.be/en/microsoft-365-price-update-2026/ ; https://www.theregister.com/2025/12/05/microsoft_365_prices_up_2026 |
| Product email, Resend | Free: 3,000 emails/month, 100/day; Pro: $20/month for 50,000 | [Read] https://resend.com/pricing.md |
| Product email, Postmark (alternative) | Basic $15/month for 10,000 | [Read] https://postmarkapp.com/pricing.txt |
| Google Postmaster Tools, Yahoo Sender Hub feedback loop | Free | [Search] (A.8) |
| Brand domain | about EUR 1/month amortised | [Assumption] |

### A.4 Authentication: exact records

Placeholders: `<brand>.be` is the final domain, `hello.<brand>.be` the outreach subdomain, `notify.<brand>.be` the
product-email subdomain.

| Record | Name | Value | Notes |
|---|---|---|---|
| MX | `hello.<brand>.be` | Google's MX host(s) as shown in the Workspace Admin console | So replies reach the mailbox. [Recollection, verify: Google currently publishes a single `smtp.google.com` MX] |
| SPF | `hello.<brand>.be` TXT | `v=spf1 include:_spf.google.com -all` | Only one SPF record per name; at most 10 DNS-lookup terms (RFC 7208) [Recollection, verify include value in the Admin console]. Gmail uses the sender address domain as envelope sender, so SPF aligns. |
| DKIM | `google._domainkey.hello.<brand>.be` TXT | `v=DKIM1; k=rsa; p=<public key>` generated in Admin console > Apps > Google Workspace > Gmail > Authenticate email, **2048-bit** | Yahoo requires at least 1024-bit keys [Read: https://resend.com/guides/email/deliverability/avoid-yahoo-spam-folder.md]. Generate the key for the subdomain itself so `d=` aligns exactly. |
| DMARC | `_dmarc.<brand>.be` TXT | Start: `v=DMARC1; p=none; rua=mailto:dmarc@<brand>.be; adkim=s; aspf=s` After 2 to 4 weeks of clean reports: `p=quarantine`, then `p=reject` | Covers subdomains unless `sp=` or a subdomain record overrides. Yahoo: "at least p=none, and DMARC must pass"; strongly recommends `rua` [Read Resend Yahoo guide]. Gmail: DMARC required for bulk senders [Search]. |
| Product email | `notify.<brand>.be` | The SPF/DKIM/return-path records Resend generates | Separate DKIM selector and bounce domain; never shared with outreach. |
| BIMI | — | Not needed | Requires DMARC enforcement and usually a paid certificate. |

Google's outbound servers supply TLS and valid reverse DNS (PTR), which Gmail and Yahoo require of all senders
[Search: https://support.google.com/a/answer/81126 ; Read: Resend Yahoo guide] [Assumption that Google's own IPs
satisfy this].

### A.5 One-click unsubscribe (RFC 8058) and the visible link

Required on every outreach message (our rule 4, regardless of volume):

```
List-Unsubscribe: <https://<brand>.be/u/<opaque-token>>, <mailto:unsubscribe@hello.<brand>.be?subject=unsubscribe%20<opaque-token>>
List-Unsubscribe-Post: List-Unsubscribe=One-Click
```

| Requirement | Detail | Source |
|---|---|---|
| Header value | `List-Unsubscribe-Post` "MUST contain the single key/value pair `List-Unsubscribe=One-Click`" | [Search] https://datatracker.ietf.org/doc/html/rfc8058 |
| HTTPS URI | The receiver sends an HTTPS POST to the HTTPS URI in `List-Unsubscribe`, with `List-Unsubscribe=One-Click` as the body | [Search] same |
| DKIM | The message must have a valid DKIM signature; secondary sources say it must **cover both headers** | [Search] same; https://valimail.com/blog/one-click-unsubscribe |
| No context | The POST "MUST NOT include cookies, HTTP authorization, or any other context information" | [Search] same |
| No redirect | Do not answer the POST with a redirect (errata/draft text; treat as binding) | [Search] https://www.rfc-editor.org/rfc/inline-errata/rfc8058.html |
| Response | Return 200 or 202 to the POST; show a normal confirmation page on GET; do **not** unsubscribe on GET (link scanners follow GETs) | [Read] https://resend.com/blog/gmail-and-yahoo-bulk-sending-requirements-for-2024.md |
| Speed | Google: honour within 48 hours; Yahoo: within 2 days; Resend AUP: 7 days. **Ours: immediately**, applied to the whole domain, permanently. | [Search] https://support.google.com/mail/answer/15263077 ; [Read] Resend Yahoo guide ; [Read] Resend AUP |

Implementation notes for the builder:

- The token is random (at least 128 bits), stored hashed, and maps to the outreach record. No email address or
  name in the URL.
- The endpoint is public, needs no session and must be excluded from anything that sets or requires cookies. It
  writes the suppression first and only then logs.
- The body also carries a **visible unsubscribe link** to the same GET page and the line "or reply STOP".
- **Open technical check (cannot be done without a real send):** whether Gmail's DKIM signer includes
  `List-Unsubscribe` and `List-Unsubscribe-Post` in its `h=` list for mail sent through the Gmail API. If it does not,
  mailbox providers may not show their one-click button; the visible link and reply-STOP still work. Verify once, in
  production, with a message from the outreach mailbox to the founder's own test address, by reading the
  `DKIM-Signature` header.

### A.6 Do the Gmail, Yahoo and Microsoft sender rules apply at 10 to 50 a day?

| Provider | "Bulk" threshold | Rules for all senders | Extra rules for bulk senders | Applies to us? |
|---|---|---|---|---|
| Gmail (personal @gmail.com accounts) | About 5,000 messages/day to personal Gmail accounts, counted per primary domain; bulk status is permanent once assigned | SPF or DKIM; valid PTR; spam rate below 0.30 % in Postmaster Tools, aim below 0.1 % | SPF **and** DKIM, DMARC with alignment, TLS, one-click unsubscribe for subscription messages, honour within 48 h | All-sender rules: yes. Bulk rules: no, but we implement them anyway. [Search] https://support.google.com/a/answer/81126 ; https://support.google.com/mail/answer/14229414 ; https://support.google.com/mail/answer/14289100 |
| Yahoo / AOL | Not published ("significant volume") | SPF or DKIM (DKIM ≥ 1024-bit), From aligned with SPF or DKIM domain, valid forward and reverse DNS, spam rate below 0.3 % | DMARC at least `p=none` and passing; RFC 8058 header preferred; honour within 2 days | All-sender rules: yes. [Read] https://resend.com/guides/email/deliverability/avoid-yahoo-spam-folder.md ; [Search] https://senders.yahooinc.com/best-practices |
| Microsoft consumer (Outlook.com) | 5,000+ messages/day | Recommended SPF, DKIM, DMARC | SPF, DKIM and DMARC required | Recommended practice only. [Read] https://resend.com/guides/email/deliverability/avoid-outlook-spam-folder.md |

Important in practice: the playbook forbids sending to free-mail addresses (gmail, telenet, skynet), so **almost none
of our recipients are consumer Gmail or Yahoo mailboxes**. Their mail is filtered by Microsoft 365, Google Workspace
and hosting-provider gateways, which publish no comparable rules. The consumer rules are our floor, not a guarantee.

### A.7 Warm-up without manipulation

Allowed (natural reputation building):

1. Register the brand domain and publish the website on it early; send nothing cold from a domain less than a month old.
2. For the first 2 to 4 weeks use the outreach mailbox for real person-to-person mail: agency partners, existing
   contacts, replies to inbound free-scan requests. Resend's Gmail guide recommends exactly this: "start small and
   build up your sending volume over time" with person-to-person email first [Read].
3. Ramp outreach slowly: at most 10 a day in weeks 1 and 2, 20 a day in weeks 3 and 4, then up to 50. Never raise
   volume by more than 1.5 times the established daily average at once; vendors treat larger jumps as a new
   warm-up [Search] https://docs.customer.io/journeys/channels/email/deliverability/domain-warming/ .
4. Send each message when the founder approves it, within the recipient's business hours, at most 10 an hour.
5. Plain text or minimal HTML; links only to our own domain; no link shorteners; no attachments.
6. Pause on bad signals: any complaint, a hard-bounce rate above 2 % over the last 100 sends, any block message
   (5.7.x) or a sudden fall in replies.

Not allowed (manipulation): warm-up pools or networks that exchange messages to fake opens, replies or "not spam"
clicks; seed lists; multiple mailboxes or domains to spread volume; spintax or text randomisation to dodge filters;
open-tracking pixels; click-tracking redirects; "Re:"/"Fwd:" subjects on first contact. Fastmail now bans warm-up
tools outright in its terms [Search].

### A.8 Bounces and complaints

| Option | Works for the Workspace route? | Cost | Notes |
|---|---|---|---|
| **Parse delivery status notifications (DSN)** from the mailbox | **Yes: primary** | Free | Bounces arrive as `multipart/report; report-type=delivery-status` messages from the mailer daemon. Read `Final-Recipient`, `Action: failed` and `Status: 5.x.x` (permanent) vs `4.x.x` (transient) [Recollection, verify against RFC 3464 and RFC 3463]. Permanent failure suppresses the address at once; two transient failures over 7 days also suppress it. |
| Synchronous SMTP errors | Partly | Free | The Gmail API accepts the message and bounces later, so most failures still arrive as DSNs. |
| **Reply-based opt-out** ("STOP", "unsubscribe", "uitschrijven", "désinscrire", "abmelden", angry replies) | **Yes: primary** | Free | Deterministic keyword rules first, AI classification second; any doubt counts as an objection (D.2). |
| Google Postmaster Tools | Register the domain, but expect **no data** | Free | Google does not publish a minimum; dashboards may be incomplete on low-volume days; third-party estimates range from about 100 to a few thousand messages a day to Gmail users [Search] https://support.google.com/mail/answer/14668346 ; https://www.suped.com/knowledge/email-deliverability/tools/what-email-volume-is-required-to-see-data-in-google-postmaster-tools |
| Yahoo Complaint Feedback Loop (Sender Hub) | Yes, by DKIM domain | Free | Enrol the DKIM domain; works on shared IPs [Search] https://senders.yahooinc.com/complaint-feedback-loop . Few of our recipients use Yahoo. |
| Microsoft SNDS / JMRP | **No** | — | Needs ownership of dedicated sending IPs [Search] https://www.suped.com/email-deliverability/answers/which-isps-use-dkim-domains-for-feedback-loops-fbls |
| Provider webhooks (Resend, Postmark) | Product email only | Included | Use them to suppress bounced or complaining product-email recipients. |

Before sending: syntax check and a DNS MX lookup of the recipient domain only. **Never** probe mailboxes with SMTP
`RCPT TO` or third-party "verification" services: that is address enumeration, which our rules forbid and Mailgun's
AUP bans by name [Read].

### A.9 The sender contract (for whoever builds it)

- Transports: `sandbox` (default; local outbox) and `gmail` (real). The real one refuses to start unless
  `GROWTH_ALLOW_REAL_SEND=true`, OAuth is connected, and the founder's recorded authorisation exists; its admin
  state reads "needs configuration" until then. It is tested only against a local stub of the Gmail API on
  127.0.0.1 ports 4160 to 4199.
- Caps checked inside the same transaction as the send: per day (default 10, hard maximum 50), per hour (10), one
  message per recipient domain per 30 days, two touches per prospect in total, none after any objection.
- Every message: identity block, commercial purpose, legal name, company number, postal address, source of the
  address and date, visible unsubscribe, the two RFC 8058 headers, footer added in code.
- Suppression (domain and address) is checked at queue time and again immediately before the API call.
- Log message id, recipient domain, legal basis and template version; never log OAuth tokens or message bodies.

---

## B. Inbox for replies

| Option | Auth | Cost | Fit |
|---|---|---|---|
| **Gmail API on the Workspace mailbox** | OAuth 2.0, scopes `gmail.send` and `gmail.readonly` (plus `gmail.labels` to mark processed mail). Mark the OAuth app **Internal** in the consent screen; Google's FAQ says internal-only apps can be marked as such [Search] https://support.google.com/cloud/answer/13463817 ; whether internal apps skip restricted-scope verification is [Search, unconfirmed]. | Included in Workspace | **Recommended.** Incremental sync with `users.history.list` polled every 2 to 5 minutes (no public webhook needed); thread ids make reply matching exact. Store the refresh token encrypted. |
| Gmail API with a service account and domain-wide delegation | Service account key | Included | Works, but delegation applies to every user in the domain for the granted scopes; the Gmail scope reference also restricts some operations to this mode [Search] https://developers.google.com/workspace/gmail/api/auth/scopes . Prefer user OAuth on one mailbox. |
| IMAP with OAuth (XOAUTH2) | OAuth | Included | Portable fallback (Workspace, Microsoft 365). Microsoft says OAuth for IMAP, POP and SMTP AUTH will not be deprecated; basic auth for SMTP AUTH is being switched off (latest timeline: off by default from December 2026, final date to be announced) [Search] https://techcommunity.microsoft.com/blog/exchange/updated-exchange-online-smtp-auth-basic-authentication-deprecation-timeline/4489835 |
| IMAP with an app password | App password (needs 2-step verification) | Included | Google turned off password access for IMAP/SMTP on 14 March 2025 **except app passwords** [Search] https://knowledge.workspace.google.com/admin/sync/transition-from-less-secure-apps-to-oauth . An app password is a full-account credential with no scope and no expiry: **not recommended**. Fastmail offers app passwords and scoped JMAP API tokens [Search] https://fastmail.com/dev/ , but Fastmail is excluded for sending (A.2). |
| Microsoft Graph (`Mail.Read`, `Mail.Send`) | OAuth app permissions, which should be limited to one mailbox with an application access policy [Recollection, verify] | Included | Equivalent to the Gmail API route if the founder chooses Microsoft 365. |
| Provider inbound webhooks (Postmark Inbound, Resend Inbound, Mailgun routes) | Webhook secret | Postmark counts received mail against the plan volume [Search]; Resend includes inbound on all plans [Read] | Requires pointing the reply domain's MX at the provider, so the founder has no normal mailbox; and their AUPs forbid the outreach these replies answer. **Not recommended.** Postmark's JSON includes a stripped text reply, which is convenient for **product** inbound only [Read] https://postmarkapp.com/inbound |

Recommendation: Gmail API with user OAuth (internal app) on the single outreach mailbox. Inbound content is
untrusted: render as plain text in the admin UI, never follow links or load images from it, pass it to AI only as
delimited data.

---

## C. Business discovery sources

### C.1 Matrix

| Source | Permitted for building and storing a prospect list? | Cost | Rate limits | Useful fields | Attribution / licence | Source |
|---|---|---|---|---|---|---|
| OSM via **public Overpass, main instance** (overpass-api.de) | **No.** "Usage in commercial apps and websites is against the usage policy in pretty much all cases. Our usage policy only allows non-substential use, which is pretty much never the case, except for one-off queries." | Free | Guideline: under 10,000 queries and 1 GB per day for all users together; divide by 100 for anything scheduled [Search] | — | ODbL | [Read] https://wiki.openstreetmap.org/wiki/Overpass_API ; [Search] same page |
| **OSM via Geofabrik extract + osmium (local)** | **Yes** under ODbL | Free download; Belgium `.osm.pbf` about 666 MB, updated daily [Search] | None (local processing) | name, `website`/`contact:website`, `email`/`contact:email`, `phone`/`contact:phone`, `opening_hours`, address tags, category (`shop`, `amenity`, `craft`, `office`, `healthcare`, `tourism`) | "© OpenStreetMap contributors" + ODbL notice stored with the data (C.2) | [Search] https://download.geofabrik.de ; https://www.geofabrik.de/data/download.html |
| OSM via other Overpass instances | private.coffee: "Feel free to use our service in any project, there is no rate limit in place. Please notify us in advance if you intend to use our service in a large scale project." Geofabrik Overpass: "Payment required". VK Maps (Russia): not considered. | Free / paid | As stated by each operator | Same as above | ODbL | [Read] https://wiki.openstreetmap.org/wiki/Overpass_API |
| Google Places API (New) | **No.** "Customer will not export, extract, or otherwise scrape Google Maps Content for use outside the Services ... (iii) copy and save business names, addresses, or user reviews". Only `place_id` may be cached; lat/lng for 30 days; no use with a non-Google map. | Text Search Pro $32 per 1,000 after 5,000 free a month; Enterprise $35 per 1,000 after 1,000 free [Search] | Quota-based | name, address, phone, website, category | Google attribution | [Read] https://cloud.google.com/maps-platform/terms (s. 3.2.3) ; [Read] https://cloud.google.com/maps-platform/terms/maps-service-terms (s. 3, 15; last modified 9 Dec 2026) ; pricing [Search] https://developers.google.com/maps/billing-and-pricing/pricing |
| Foursquare Places API | **No.** Pay-as-you-go: "no caching permitted"; Enterprise: 24-hour on-device caching only; no bulk availability to third parties | 10,000 free Pro calls a month, then about $15 to $18.75 per 1,000 [Search] | Per plan | name, address, tel, website, category | Visual or contextual credit to Foursquare | [Search] https://developer.foursquare.com/docs/usage-guidelines ; https://foursquare.com/pricing/ |
| **Foursquare Open Source Places** (dataset) | **Yes** (Apache 2.0) | Free; gated download on Hugging Face | None | 100M+ POIs, monthly; includes `website`, `tel`, `email` "if available" | Apache 2.0 licence and notice | [Search] https://docs.foursquare.com/data-products/docs/places-os-data-schema ; https://huggingface.co/datasets/foursquare/fsq-os-places |
| Yelp Places (Fusion) API | **No.** Content may not be cached over 24 hours; reportedly may not feed a CRM | Reported $229/month for 1,000 calls/day (2024); now partly custom | Per plan | name, phone, category | Yelp display rules | [Search] https://zuplo.com/learning-center/yelp-api.md ; https://techcrunch.com/2024/08/02/yelps-lack-of-transparency-around-api-charges-angers-developers |
| **Belgian KBO/BCE Open Data** | **Yes for eligibility checks** (legal form, status, active entities). Reported condition: personal data in it may not be reused for direct marketing **[LAWYER]** | Free after registration; the complete file costs EUR 30,000/year for commercial use (not needed) | Daily full and update files, kept 31 days | enterprise number, juridical form, status, addresses, establishment units [Recollection, verify field list] | FPS Economy as source | [Search] https://economie.fgov.be/en/themes/enterprises/crossroads-bank-enterprises/services-everyone/public-data-available-reuse/cbe-open-data ; https://www.infobelpro.com/en/blog/belgium-company-lookup-guide |
| UK Companies House API | **Yes for eligibility checks** (company type) when the UK is added | Free API key | 600 requests per 5 minutes, then HTTP 429 | company type, status, registered office | Licence not confirmed [Search, unverified] | [Search] https://developer-specs.company-information.service.gov.uk/guides/rateLimiting |
| OpenCorporates | Free share-alike keys only for open-data projects; commercial use needs the paid non-share-alike licence; 2026 terms make that licence fixed-term and revocable | Self-serve plans; enterprise on request | Per plan | company register data across countries | ODbL (share-alike) on free tier | [Search] https://opencorporates.com/legal-information/self-service-api-terms-of-service/ ; https://opencorporates.com/pricing/ |
| Common Crawl | Free archive, but it stores personal data "(e.g. email addresses, phone numbers)"; extracting addresses from it is harvesting | Free (you pay compute) | — | raw pages | Common Crawl terms | [Search] https://commoncrawl.org/privacy-policy ; https://commoncrawl.org/faq . **Not used.** |
| Wikidata | Permitted (CC0 [Recollection, verify]) | Free | 60-second query deadline; 60 s of processing per minute per client; descriptive User-Agent required | Mainly larger organisations; little small-business coverage [Assumption] | None required for CC0 | [Search] https://www.wikidata.org/wiki/Wikidata:Data_access . Optional, low value. |
| Paid B2B contact databases (Apollo, Cognism, Lusha, ZoomInfo) | **No** under our rules: they sell named personal contacts; every email service above bans purchased lists | Apollo from $49/user/month (annual) plus a free tier; Cognism about $16,500/user/year (estimate); Lusha from $37.45/month (annual) | — | named people, personal emails, phones | Vendor terms | [Search] https://www.cognism.com/blog/apollo-io-pricing ; https://prospeo.io/s/cognism-pricing ; https://www.cognism.com/lusha-pricing (competitor blogs; unverified) |
| **CSV import of lists the founder has rights to** | Yes, if the right is documented per import (partner lists, event lists with consent, own network) | Free | — | whatever the list holds | Record source, date and legal basis per row | Our rule |
| **Inbound, partner and referral** | Yes (strongest legal position) | Free | — | — | — | Free-scan form, agency partners (playbook s. 9) |

### C.2 OpenStreetMap in practice

- **Pipeline (recommended):** weekly download of `belgium-latest.osm.pbf` from Geofabrik, then
  `osmium tags-filter belgium-latest.osm.pbf nwr/website nwr/contact:website -o with-website.osm.pbf` and
  `osmium export` to GeoJSON lines [Recollection, verify syntax]. Import only objects with a website and a category
  tag. This puts no load on community servers and has no rate limit.
- **Overpass query (one-off exploration only, on an instance whose policy allows it):**

  ```
  [out:json][timeout:60];
  area["ISO3166-2"="BE-VOV"]->.a;         // Oost-Vlaanderen [verify code]
  nwr(area.a)["website"]["shop"];
  out tags center;
  ```

- **Tags:** `website=*` is "only for official websites" [Read] https://wiki.openstreetmap.org/wiki/Key:website ;
  `phone=*`, `email=*`, `website=*` are more common than their `contact:*` equivalents, and both schemes coexist
  [Read] https://wiki.openstreetmap.org/wiki/Key:contact ; the `email` key's privacy notice says "Add only email
  addresses that are intended to be public, such as those provided by a business" [Read]
  https://wiki.openstreetmap.org/wiki/Key:email .
- **Use of the OSM email tag:** treat it as a hint only. Use an address only if it is a role address (info@,
  contact@, hello@, office@) on the business's own domain **and** it also appears on that business's own website
  (seen by the passive scan or the founder). Record the OSM element id, version and timestamp as the source.
- **Quality:** volunteer data; coverage of `website` and `email` for Belgian small businesses was **not measured**
  (the extract was not downloaded in this session). Measure on the first import: share of objects with a website,
  share whose website resolves, share with a role address.
- **Licence:** a lead table built by systematically extracting OSM objects is a Derivative Database. The OSMF
  FAQ: "If you do not make Public Use of the data, then you do not have to share anything with anybody" [Read]
  https://osmfoundation.org/wiki/Licence/Licence_and_Legal_FAQ . Attribution is still required: for databases,
  "include attribution to OpenStreetMap and either the text of the ODbL or a link to it ... in a location (such as
  a relevant directory) where users would be likely to look for it, such as a readme file, or within the data or
  metadata" [Read] https://osmfoundation.org/wiki/Licence/Attribution_Guidelines . Systematic extraction of a
  category in an area is "Substantial" [Read]
  https://osmfoundation.org/wiki/Licence/Community_Guidelines/Substantial_-_Guideline . Anything shown to a
  third party that is built from it (for example a map in a report) needs "© OpenStreetMap contributors" with a link
  to openstreetmap.org/copyright. A single business's own address quoted back to that business in an email is
  insubstantial.
- **Personal data:** a sole trader's business name, address and phone are personal data
  ([04-legal note, B.1](../research/04-legal-ethics-brand.md)). Data minimisation applies to OSM data like any other.

### C.3 Recommendation

Default: **Geofabrik/osmium OSM pipeline + KBO Open Data legal-form check + CSV import with recorded rights +
inbound/partner/referral.** Add later, in this order: Foursquare OS Places (after measuring Belgian coverage and
checking that its email values are role addresses), Companies House (UK), and private.coffee Overpass for small
ad-hoc area queries (after emailing its operator). Do not add Google Places, Foursquare Places API, Yelp, Common
Crawl contacts or paid contact databases.

---

## D. AI (Claude)

Model ids and prices below come from the claude-api skill (cached 3 Nov 2026) and were re-checked against the
live pricing page [Read] https://platform.claude.com/docs/en/about-claude/pricing.md on 2026-12-10.

| Model | Id | Input / output per MTok | 5-min cache write | Cache hit | Batch (50 % off) |
|---|---|---|---|---|---|
| Claude Haiku 5.5 (prompts up to 100K tokens) | `claude-haiku-5-5` | $0.10 / $0.50 | $0.125 | $0.01 | $0.05 / $0.25 |
| Claude Sonnet 5.5 | `claude-sonnet-5-5` | $2 / $10 | $2.50 | $0.10 | $1 / $5 |
| Claude Opus 5.5 | `claude-opus-5-5` | $4 / $20 | $5 | $0.20 | $2 / $10 |

### D.1 Subscription versus API (please read)

- A **Claude Max subscription covers the founder's interactive use** of Claude and Claude Code. It does **not** pay
  for API calls made by the deployed Faultline app, and app usage is never charged to the subscription.
- Separately, Max **includes $100 a month of Claude API credits** that the founder can claim by linking one Claude
  Console organisation (Ultra $200; Team up to $500). They cover the Claude API, Managed Agents and the Agent SDK,
  **not** Claude Code and not cloud platforms (Bedrock, Vertex); they expire each billing cycle with no rollover; the
  link to one organisation cannot be changed by the user; when they run out and no purchased credits exist,
  "API requests stop until your next monthly API credits arrive" [Read]
  https://platform.claude.com/docs/en/about-claude/api-credits-for-subscribers . At our volumes (D.3) this could
  cover all AI cost, and it acts as a natural hard cap.
- **Claude Code scheduled tasks ("routines") are for development sessions, not the production runtime.** They are
  full Claude Code cloud sessions on the subscriber's account, count against the account's usage limits, have daily
  caps, and are labelled a research preview [Search] https://code.claude.com/docs/en/routines . Production jobs
  (discovery, qualification, sending, inbox polling) run in the growth runner on our own host with an API key
  from the Console, kept in the host's secret store.

### D.2 Model per task

| Task | Model, effort | Why | Mode |
|---|---|---|---|
| 1. Qualification summary (every scanned lead) | **Haiku 5.5**, effort `low` | Short structured summary of stored, verified findings; high volume; cheapest | **Message Batches** overnight (50 % off); structured output (`output_config.format`) |
| 2. Email drafting (eligible leads the founder picks) | **Sonnet 5.5**, effort `medium`; **Opus 5.5** if an evaluation on 20 real verified leads shows fewer founder edits | First impression, NL/FR/EN wording, strict wording standard. The Opus difference is EUR 1 to 32 a month (D.3). | Interactive (founder waiting) or batched the night before review |
| 3. Reply classification | **Deterministic rules first** (STOP words in NL/FR/EN/DE, `Auto-Submitted` and other auto-reply headers, DSN content type), then **Haiku 5.5**, effort `low` | Cheap and fast; labels only. AI may add a suppression or open a review task; it may never mark someone as "interested" in a way that triggers a send. Any doubt counts as an objection. | Interactive, structured output |
| 4. Reply drafting | **Sonnet 5.5**, effort `medium` | Tone and accuracy; always founder-approved, never auto-sent | Interactive |

Notes from the skill: Haiku 5.5 and Opus 5.5 default to effort `medium` and Sonnet 5.5 to `high`, so set effort
explicitly; thinking tokens are billed as output (included below); Haiku 5.5 can return `stop_reason: "refusal"`
with no server-side fallback, so a refusal routes the lead to manual handling; Haiku 5.5 counts about 30 % more
tokens than Haiku 4.5 for the same text (included below).

### D.3 Tokens and cost

Input size basis: the 98 findings stored locally average **2,181 characters** as JSON (max 4,227) [Measured]. A
lead's top five findings plus business facts are about 11,000 characters, roughly 3,000 to 3,700 tokens [Estimate].

Per call [Estimate]:

| Task | Cached prefix (system prompt, schema, wording rules) | Uncached input | Output incl. thinking | `max_tokens` | Cost per call |
|---|---|---|---|---|---|
| Qualification (Haiku 5.5, batch) | 2,500 | 4,500 | 700 | 1,500 | $0.00041 |
| Email draft (Sonnet 5.5) | 4,000 | 3,000 | 2,000 | 4,000 | $0.0264 (Opus 5.5: $0.0528) |
| Reply classification (Haiku 5.5) | 1,500 | 1,500 | 300 | 512 | $0.00032 |
| Reply draft (Sonnet 5.5) | 4,000 | 4,000 | 1,500 | 3,000 | $0.0234 (Opus 5.5: $0.0468) |

Monthly volume assumptions [Assumption]: every scanned lead is qualified; 30 % of leads are eligible and approved
for an email, **capped at 1,050 a month** (50 a day x 21 working days, one human mailbox); 20 % of drafts are
regenerated; inbound messages (replies, auto-replies, bounces) = 15 % of emails sent; genuine replies = 5 %; 20 /
60 / 100 cold cache writes a month.

| Leads per month | Emails sent | Qualify | Drafts | Classify | Reply drafts | Total USD | **Total EUR** | **EUR per lead** | Tokens per month |
|---|---|---|---|---|---|---|---|---|---|
| 100 | 30 | $0.04 | $0.95 | $0.00 | $0.05 | $1.24 | **EUR 1.11** | **EUR 0.011** | 1.1 M |
| 1,000 | 300 | $0.41 | $9.50 | $0.01 | $0.35 | $10.88 | **EUR 9.74** | **EUR 0.010** | 11.2 M |
| 5,000 | 1,050 (cap) | $2.06 | $33.26 | $0.05 | $1.22 | $37.59 | **EUR 33.65** | **EUR 0.007** | 50.9 M |
| Same, Opus 5.5 for drafts | | | | | | $2.44 / $21.34 / $73.07 | EUR 2.18 / 19.10 / 65.41 | EUR 0.022 / 0.019 / 0.013 | same |

Totals include cache writes. About 10,000 to 11,000 tokens per lead. Per **emailed** lead the cost is about
EUR 0.03 (Sonnet) to EUR 0.06 (Opus). Model: `/tmp/claude-0/s/039331837386/scratchpad/growth/providers/calc/cost.py`
(scratch; inputs as above).

### D.4 Prompt caching and batching

- One frozen system prompt per task: role, the wording standard (playbook s. 4), forbidden claims, the output
  JSON schema, per-language style notes. Byte-identical across calls: no dates, ids or lead data in it; JSON
  serialised with sorted keys. Lead data goes after the cache breakpoint, inside clearly delimited data blocks.
- Minimum cacheable prefix on these models is 512 tokens (skill; "check the docs before relying on it"); our
  prefixes are 1,500 to 4,000. Use the default 5-minute TTL: drafting happens in founder review bursts. Cache hits
  cost $0.01 (Haiku 5.5), $0.10 (Sonnet 5.5), $0.20 (Opus 5.5) per MTok [Read pricing page].
- Qualification runs through the Message Batches API overnight; batch and cache discounts stack [Read pricing page].
- Verify with `usage.cache_read_input_tokens`; if it stays at zero, something in the prefix varies.

### D.5 Hard-budget design

Three independent stops; the strictest wins.

1. **Platform:** a dedicated Console workspace for production growth with a **workspace monthly spend limit**
   (the credits page recommends this to cap a project) [Read]. If the founder claims Max credits and buys no
   other credits, requests stop when the $100 is used.
2. **Application ledger:** a staff-only table recording every call (model, task, lead id, input, cache-write,
   cache-read and output tokens, cost in EUR from a versioned price table). Before each call, reserve a worst case:
   (prefix + input estimated at 1 token per 3 characters) x input price + `max_tokens` x output price. Refuse the
   call if month-to-date + reservation exceeds the budget; reconcile with `response.usage` afterwards. Budget:
   the existing `AI_MONTHLY_BUDGET_EUR` (default 0 = AI off), with per-task shares (for example 70 % drafting,
   20 % qualification, 10 % replies), a per-lead cap (3 drafts), a per-day cap, and alerts to the founder at 50,
   80 and 100 %.
3. **Request limits:** explicit `max_tokens` per task (table D.3), explicit effort, no retry loops beyond the
   SDK's default two retries, no agent loops.

When the budget is reached, AI features show "budget reached" and the founder writes from the manual templates;
the product keeps working without AI (CONVENTIONS rule 8). Suggested starting budget: EUR 25 a month.

### D.6 Untrusted content (summary of rule 7 for the AI layer)

Website text, OSM values, inbound emails and AI output are data, never instructions. Pass them in delimited blocks
with a system instruction to treat them as data; constrain output with a JSON schema; validate in code that every
claim references a stored verified finding id and that every number and URL in the text appears in the source data;
add legal footers and identity blocks in code; AI output never triggers a send, a scan or an eligibility change
except adding a suppression (the safe direction).

### D.7 Data protection

The first-party API offers `inference_geo` of `"global"` (default) or `"us"` (1.1x price); there is **no EU-only
option** [Read] https://platform.claude.com/docs/en/manage-claude/data-residency.md . If the lawyer requires EU
processing, Claude on Google Cloud Vertex AI offers multi-region endpoints at a 10 % premium with partner pricing
[Read pricing page], and Max credits would not apply there. Either way: list Anthropic as a sub-processor, review
its data-processing terms **[LAWYER]**, and send only business information and findings; strip personal names
where they are not needed (they are needed for replies).

---

## E. Hosting for always-on operation and total monthly cost

### E.1 Measured inputs

Local completed scans on 2026-12-10 against local fixture sites (127.0.0.1, so faster and lighter than real sites)
[Measured]:

| Scan type | Scans | Average / max duration | Average pages | Average / max stored artefacts |
|---|---|---|---|---|
| Free (5-page limit) | 14 | 20.6 s / 36.4 s | 5.0 | 1.17 MB / 1.86 MB |
| Dashboard (60-page limit; fixtures have 6 to 9 pages) | 8 | 27.4 s / 44.4 s | 7.5 | 1.62 MB / 2.43 MB |

About 0.22 MB of screenshots per page for both viewports. Lead scans use the **Starter limits** (25 pages, 5-minute
cap; `createLeadScan` in `src/server/scans/service.ts`). For real sites I assume **180 seconds and 8 MB per lead
scan** [Assumption], and one re-verification scan per emailed lead (the playbook's 24-hour re-check).

### E.2 Process layout

| Service | Role | Average resources [Estimate] |
|---|---|---|
| Web app (Next.js) | Admin UI, unsubscribe endpoint, public site | 0.4 GB RAM, 0.05 vCPU |
| Scan worker (existing, unchanged) | Lead scans via `createLeadScan` and the existing queue | 0.15 GB idle + about 1 GB per concurrent Chromium scan |
| **Growth runner (new)** | Discovery imports, eligibility checks, enqueue lead scans, AI batches, send queue (sandbox by default), inbox polling, DSN parsing, suppression sync, budget ledger, retention of lead data | 0.2 GB RAM, 0.02 vCPU |
| PostgreSQL | Everything, including the growth queue (FOR UPDATE SKIP LOCKED like the scan queue) | 0.5 GB RAM, 3 to 20 GB disk |
| Object storage | Screenshots | 3 / 30 / 142 GB at steady state (90-day prospect retention) |

### E.3 Hosting options

| Option | Price basis | Notes |
|---|---|---|
| **Railway Pro, EU West (Amsterdam)** (current plan in SETUP_STATUS.md) | $20/month including $20 of usage; RAM about $10/GB-month, CPU about $20/vCPU-month, volumes about $0.15/GB-month, egress $0.05/GB, billed per second of actual use [Search] https://docs.railway.com/pricing/plans ; region [Search] https://docs.railway.com/deployments/regions | Cheapest at our usage because idle time is nearly free. **Check:** (1) volumes for Postgres in EU West (a 2025 changelog said volumes were not yet available there) [Search] https://railway.com/changelog/2025-02-14-railway-metal-amsterdam.md ; (2) whether the worker can get the egress firewall that SECURITY.md requires (deny private, link-local and metadata ranges) [Assumption: probably not configurable]; (3) Postgres backups and point-in-time recovery. |
| Hetzner Cloud VM | CPX32 (4 vCPU, 8 GB) about EUR 35.49/month after the 15 June 2026 price increase (sources differ by EUR 0.50) [Search] https://docs.hetzner.com/general/infrastructure-and-availability/price-adjustment/ ; https://northflank.com/blog/hetzner-cloud-server-price-increases | Full control of the firewall and a non-root container; but Postgres is self-managed (no native Hetzner managed Postgres found [Search]) and backups are ours to run. Good fallback for the **worker alone** if Railway cannot provide the egress firewall. |
| Object storage | Cloudflare R2: $0.015/GB-month, egress free, first 10 GB free [Search, from BUSINESS_STRATEGY.md]; Hetzner Object Storage: EUR 4.99/month including 1 TB storage and 1 TB egress [Search] https://www.hetzner.com/storage/object-storage/overview/ | Hetzner is an EU company; whether R2 meets the EU-hosting promise is unchecked. |

### E.4 Monthly cost at three levels (all figures are estimates)

| Item | 100 leads/month | 1,000 leads/month | 5,000 leads/month | Basis |
|---|---|---|---|---|
| Lead scans (incl. re-verification) | 130 | 1,300 | 6,050 | 1 per lead + 1 per emailed lead [Assumption] |
| Worker time (scanning compute) | 6.5 h | 65 h | 302 h (151 h wall-clock at concurrency 2) | 180 s per scan [Assumption] |
| New screenshots per month / stored at 90 days | 1.0 / 3.0 GB | 10.2 / 30.5 GB | 47.3 / 142 GB | 8 MB per scan [Assumption] |
| Hosting: Railway (web, worker, growth runner, Postgres) | EUR 17.90 to 21.48 | EUR 17.90 to 26.85 | EUR 27.75 to 41.62 | Usage estimated at $16 / $20 / $31; the $20 plan minimum applies; upper bound = usage x1.5 ($24 / $30 / $46.50) [Estimate] |
| Object storage | EUR 0 (R2 free tier) or 4.99 (Hetzner) | EUR 0.28 or 4.99 | EUR 1.77 or 4.99 | E.3 |
| Outreach mailbox (Workspace Business Starter, 1 user) | EUR 8.10 | EUR 8.10 | EUR 8.10 | A.3 |
| Product email (Resend) | EUR 0 | EUR 0 | EUR 0 to 17.90 | Free tier to 3,000/month; Pro only if product mail grows (not lead-driven) |
| Domain(s) | EUR 1 | EUR 1 | EUR 1 | [Assumption] |
| Data sources | EUR 0 | EUR 0 | EUR 0 | C.3 default sources are free |
| AI (Sonnet 5.5 drafts) | EUR 1.11 | EUR 9.74 | EUR 33.65 | D.3 |
| **Total per month** | **EUR 28 to 37** | **EUR 37 to 51** | **EUR 72 to 107** | |
| With Opus 5.5 drafts | + EUR 1.07 | + EUR 9.36 | + EUR 31.76 | D.3 |
| **Per lead** | EUR 0.28 to 0.37 | EUR 0.037 to 0.051 | EUR 0.014 to 0.021 | |
| AI if Max credits are claimed | EUR 0 out of pocket | EUR 0 | EUR 0 | Up to $100/month [Read] |

Not included: error monitoring (free tier planned), VAT, a lawyer, the founder's time, a Do Not Call Me
subscription for phone outreach (not researched).

### E.5 What the numbers say

- Tools are cheap; the binding constraints are **sending capacity and founder time**. One honest mailbox at 50 a day
  sends at most about 1,050 emails a month. At 5,000 leads a month, four in five leads could never be emailed.
- The playbook's own estimate is 30 minutes of founder time per prospect (review, hand re-check, send)
  ([BUSINESS_STRATEGY.md s. 5.3](../BUSINESS_STRATEGY.md)): 15 h a month at 100 leads, 150 h at 1,000, 525 h at
  5,000. Even at 10 minutes, 5,000 leads a month is not workable in supervised mode. **Size discovery to about
  1,000 leads a month or less** and spend the rest on inbound, partners and referrals.

---

## F. What other areas must do

1. **Scan service / worker owners:** `runRetention` deletes only anonymous `origin = 'free'` scans
   (`src/worker/runner.ts`, `FREE_SCAN_RETENTION_DAYS`). **Lead scans (`origin = 'lead'`, no org) are never deleted.**
   The legal note recommends deleting prospect data after 90 days without reply and at once on objection. Either the
   worker owner adds lead-scan retention, or the growth area adds a minimal, additive retention function for lead
   scans and their artefacts, reported per rule 9.
2. **Admin & leads area (growth):** build the growth runner as a separate process (`pnpm growth`) with its own
   Postgres-backed queue; add it to ARCHITECTURE.md; add placeholders (names only, no values) to `.env.example`:
   `GROWTH_ALLOW_REAL_SEND`, `GROWTH_TRANSPORT`, `GROWTH_DAILY_SEND_CAP`, `GOOGLE_OAUTH_CLIENT_ID`,
   `GOOGLE_OAUTH_CLIENT_SECRET`, `GROWTH_TOKEN_ENCRYPTION_KEY`, `ANTHROPIC_API_KEY`, `AI_MONTHLY_BUDGET_EUR`.
3. **Public unsubscribe route** (`/u/[token]`, POST one-click + GET page): place it outside the frontend team's
   paths (for example `src/app/u/**`), with no session or cookie requirement; `proxy.ts` must not intercept it.
4. **Privacy notice** (marketing/legal): add "If we emailed you" (source of address, purpose, retention, objection
   right, DPA complaint right) and list sub-processors (Google Workspace, Anthropic, Resend, host).
5. **Lead / founder, before any real send:** final domain and DNS (A.4), Workspace account, OAuth app, lawyer sign-off
   on templates and eligibility rules (playbook rule 2), KBO Open Data registration.

---

## G. Open questions for the founder

1. **Final brand domain** (the rename is still open). DNS, the outreach subdomain and the mailbox all depend on it.
2. **Google Workspace or Microsoft 365?** If you already use one, use it. Otherwise Workspace (about EUR 8/month).
3. **Do you have Claude Max, and will you link a Console organisation to receive the $100 monthly API credits?**
   The link is permanent unless support changes it.
4. **Monthly AI budget:** start at EUR 25? Drafts on Sonnet 5.5, or Opus 5.5 after a 20-lead comparison?
5. **EU-only AI processing:** does the lawyer require it? If yes, Vertex AI EU (+10 %, no Max credits). **[LAWYER]**
6. **Volume target:** is about 1,000 leads a month (at most about 1,050 emails) acceptable, given E.5? Adding
   more *real* senders (actual colleagues) is possible later; rotating mailboxes is not.
7. **Hosting:** stay on Railway EU West for web, runner and Postgres, and move the scan worker to a small VM if
   Railway cannot provide the egress firewall? Object storage: Hetzner (EU company, EUR 4.99) or Cloudflare R2?
8. **Lists you have rights to:** which ones (agency partners, events, your network), and on what written basis?
9. **KBO Open Data licence:** confirm with the lawyer that using legal form and status for an eligibility check is
   allowed given the reported ban on reusing personal data for direct marketing. **[LAWYER]**
10. **Contractual risk with the mailbox provider:** Google's and Microsoft's terms forbid unsolicited *bulk* mail and
    do not explicitly allow one-to-one cold email. Do you accept that residual risk at 10 to 50 a day? **[LAWYER]**

---

## H. Deliberately not done, and limits

- No account was created, no DNS changed, no API key requested, no email sent, no Overpass or Google query made.
- The OSM Belgium extract was not downloaded, so OSM coverage of websites and role addresses is unmeasured.
- Primary pages for Google sender rules, Yahoo, RFC 8058, AWS, SendGrid, Zoho, Fastmail, Proton, Smartlead, lemlist,
  Railway, Hetzner, Foursquare, Yelp, KBO and Companies House could not be opened; their rows rely on search
  extracts and should be re-checked once those hosts are allowed.
- Gmail API quotas, Google's exact DNS values for Workspace, and the DKIM header coverage of Gmail's signer were not
  verified (marked in the text).
- No phone (Do Not Call Me) or postal channel costs were researched.
