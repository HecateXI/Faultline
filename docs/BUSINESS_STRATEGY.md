> **Founder priorities (2026-12-10) override this document where they conflict:** see `FOUNDER_PRIORITIES.md` (US and UK first for outreach, minimal cost, accuracy first, recurring revenue via monitoring and agencies).

# Nullora: business strategy

Date: 2026-12-09. Product name: **Nullora** (chosen by the founder on 2026-12-10; formerly the codename "Faultline"). Trademark clearance pending: see `BRAND_CHECK.md`.

Evidence for every market claim is in [MARKET_RESEARCH.md](MARKET_RESEARCH.md) and the four notes in `docs/research/`. Source URLs are repeated here where a number is used.

**Trust level.** No source page could be opened in full in any research session; all figures come from web-search extracts. Every external price below needs a manual check before publication. Everything labelled **Assumption** is ours and has not been measured. Nothing in this document is legal advice.

**Review pass, 2026-12-09.** A skeptical review corrected this document. Direct page fetches failed again, so checks were fresh search extracts only; see [MARKET_RESEARCH.md, section 12](MARKET_RESEARCH.md). Three anchors changed status: the Insites price ($99 to $399, unverified), the Oh Dear price (EUR 49 or $27 for 10 sites, conflicting) and Clunky's £495 sprint (not a repair service, and not reconfirmed). FunnelsGuard's monthly prices were not reconfirmed. Section 8 was changed because its customer forecast contradicted sections 5.3 and 10.

## 1. Decisions in brief

| Question | Decision |
|---|---|
| Who do we sell to first? | Small web and marketing agencies and freelancers with 10 to 50 client sites on care plans, in Belgium. Direct sales only to incorporated SMBs with visible online revenue or high lead value. |
| What do we sell first? | An evidence report on customer-facing problems plus a weekly "what changed" watch. Passive only. |
| Pricing | Keep EUR 29 / 79 / 249. Strengthen Starter (daily key-page check, consistency checks included). Add a Studio tier at EUR 99 for freelancers. Add a one-off report at EUR 79 and a fixed-price repair service. |
| Outreach | Founder-reviewed, never automatic. Email only to impersonal addresses of incorporated companies, and only if the lawyer confirms that reading of the Belgian exemption. Until then, no cold email. |
| Name | Nullora (founder decision, 2026-12-10). Clear the trademark and secure a domain before launch. |
| Go / no-go | Decided by the experiments in section 7, at day 45 and day 90. |

## 2. Positioning

### 2.1 Positioning statement, owner version

> For owners of small businesses whose website brings in enquiries, bookings or orders, and who have no technical team, Nullora is a website check that shows, with screenshots, the places where a customer gets stuck or is told two different things. It visits the site the way a customer would on a phone and on a desktop, re-checks it on a schedule, and explains each finding in plain Dutch, French or English. Unlike SEO graders and uptime monitors, it reports what a customer experiences, not technical scores. Unlike tools that fill in your forms, it only looks, and never submits anything without your written authorisation.

### 2.2 Positioning statement, agency version

> For web agencies and freelancers who look after client sites, Nullora produces evidence-backed reports under your own brand: one to open a conversation with a prospect, and one every month to show a client what you caught before their customers did. Unlike audit generators, the report is not a generic SEO score, and it keeps working after the sale.

### 2.3 Why this position

- The quadrant "customer experience, usable by an owner" holds only human, per-visit services such as mystery shopping at $40 to $150 per visit (https://trocglobal.com/mystery-shopping-cost/). Automated products that test customer journeys are built for developers ([note 02, section 8](research/02-adjacent-categories.md)).
- No product found checks whether a business's own pages contradict each other on hours, prices or contact details ([note 01, section 5](research/01-direct-competitors.md)). This is absence of evidence, not proof.
- The direct competitor FunnelsGuard submits forms and confirms lead arrival (https://funnelsguard.com/). We cannot match that on day one, and in our reading doing it without the owner's authorisation carries a real risk under the Belgian unauthorised-access offence ([note 04, A.8](research/04-legal-ethics-brand.md)) [our inference; not confirmed by a lawyer]. "We only look" turns our constraint into a promise. FunnelsGuard's description is its own; its site was never opened.
- Clunky, Zuko and Insites are moving toward "AI visibility". We stay on human customers today.

### 2.4 Messaging rules

Derived from [note 04, sections D and H](research/04-legal-ethics-brand.md). These bind the marketing site, reports and outreach.

| Say | Do not say |
|---|---|
| "On 9 Dec 2026 at 14:02 the 'Book now' link on /contact returned a 404 error in two separate checks." | "Your website is broken." |
| "We found two different Saturday opening hours: /contact says 9-17, the footer says 9-13. Please check which is correct." | "Your opening hours are wrong." |
| "This could stop a customer on a phone from reaching your booking page." | "You are losing X customers / EUR Y a month." |
| "Automated accessibility checks found N issues. Automated checks cover only part of the criteria." | "WCAG compliant", "GDPR compliant", "secure". |
| "An automated, read-only visit to N public pages." | "Security scan", "we were asked to review your site". |

The tagline "Find the problems before your customers do" is consistent with these rules.

What we are not: an uptime monitor (Oh Dear and Semonto sell that at roughly EUR 7 to 49 [upper figure conflicting], https://ohdear.app/pricing ; https://www.g2.com/products/semonto-website-monitoring/pricing), an SEO suite, a security scanner, or a form-delivery monitor (yet).

## 3. Ideal customer profile, ranked

From [note 03, section 8](research/03-demand-and-icp.md).

| Rank | Segment | Why | Entry offer | Sales effort |
|---|---|---|---|---|
| 1 | Agencies and freelancers with 10 to 50 client sites on care plans. Belgium first, Netherlands by inbound and partners. | They bill roughly $50 to $150 per site per month (https://managewp.com/2020-wordpress-maintenance-survey-results-services-fees/ ; https://mainwp.com/web-care-survey-2022-results/) [vendor surveys, not Belgian]. Some already buy white-label audit tools: SEOptimer at $39 to $59/month [search extract of vendor page] (https://seoptimer.com/pricing) and Insites on an annual commitment at an unverified price of $99 to $399/month (https://insites.com/pricing/). They can fix what we find. One sale covers many sites. Against this: they already get monitoring and monthly white-label client reports for about EUR 2 per site (https://wp-umbrella.com/pricing), so the ranking is a hypothesis until E2. | Studio or Agency plan: white-label prospect report plus monthly client report. | High. Founder-led. |
| 2 | WooCommerce and WordPress shops with 2 to 20 staff and visible online revenue. | Money at stake is clear. Faults recur after plugin updates [our inference]. WooCommerce leads Belgian ecommerce platforms on two trackers that disagree on the share (https://www.wmtips.com/technologies/e-commerce/country/be/). | Free scan, then Starter or Professional. | Medium. |
| 3 | Appointment-driven services with high value per lead: dentists, clinics, lawyers, installers, contractors. | One lost enquiry can be worth more than a year of Starter [our inference]. | Free scan, then Starter; delivery-confirmed form test when it exists. | Medium. Many are sole traders, so email outreach is restricted (section 9.3). |
| 4 | Hospitality with own booking flow and several pages of hours and prices. | Consistency check has something to find. Thin margins; third-party booking widgets the owner cannot fix. | Free scan as lead magnet. | Low. |
| 5 | Solo micro-businesses with brochure sites. | Largest count, lowest spend, cannot fix findings. | Free scan only. | None. |

Qualification criteria are in [SALES_PLAYBOOK.md, section 2](SALES_PLAYBOOK.md).

## 4. Pricing recommendation

### 4.1 Verdict on Free / EUR 29 / 79 / 249

| Tier | Verdict | Reason |
|---|---|---|
| Free | Keep, but make it deeper than a homepage check and gate continuity, not evidence. | Clunky's free scan is reportedly homepage-only (https://www.clunky.ai/free-scan) [unverified]. Owners' anchor is free: PageSpeed, UptimeRobot's 50 monitors (https://uptimerobot.com/pricing/). |
| Starter EUR 29 | Keep the price. **Change the contents.** Add a daily check of key pages and include cross-page consistency checks. | Weekly-only monitoring is beaten on frequency by FunnelsGuard's reported free daily tier (https://appsumo.com/products/funnelsguard/) [unverified] and by Semonto at EUR 7 [third-party]. Those tools check different things, so this is a perception risk, not a like-for-like comparison. EUR 29 equals SEOptimer DIY and Ahrefs Starter at $29 (https://seoptimer.com/pricing ; https://ahrefs.com/pricing). Consistency is the one capability no cheap tool has, so it must not sit only in a dearer tier. |
| Professional EUR 79 | Keep the price, but see the warning below the table. | Below Ghost Inspector's entry at $109 to $125 (https://www.g2.com/compare/ghost-inspector-vs-testrigor) and FunnelsGuard Agency at $129 [unverified]; near Uptime.com's 5-transaction plan at $67 (https://g2.com/products/uptime-com/pricing) [third-party, conflicting]. |
| **Studio EUR 99 (new)** | Add. | A third of maintenance providers manage 6 to 20 sites (https://managewp.com/2021-wordpress-maintenance-survey/). Audit generators anchor at $39 to $109 (https://seoptimer.com/pricing ; https://pricingsaas.com/companies/mywebaudit). EUR 249 is too large a first step for a freelancer. |
| Agency EUR 249 | Keep, with a published allowance of 25 client sites and EUR 10 per extra site. | Without a site count it cannot be compared. EUR 249 for 25 sites is EUR 9.96 per site (our calculation), below AgencyAnalytics' $20 to $25 per client (https://www.agencyanalytics.com/pricing) [third-party] but five times WP Umbrella's EUR 1.99 per site (https://wp-umbrella.com/pricing). It must therefore be sold as a client-winning and client-keeping tool, not as monitoring. |

All prices exclude VAT. Prices are **provisional until experiments E2, E4 and E6 report** (section 7).

**Warning on Professional.** Its two distinguishing features (authorised journey tests, comparison against approved facts) do not exist yet, and this document moves consistency checks down into Starter. Until those features ship, Professional differs from Starter only by volume: 3 sites, 60 pages, daily full scans. Expect few Professional sales before then, and do not count on EUR 79 revenue in the 90-day plan.

**Warning on Studio and Agency.** At EUR 9.90 to 9.96 per client site they cost about five times what agencies reportedly pay for monitoring with white-label client reports. No evidence was found that agencies pay this much per site for a report tool; the AgencyAnalytics comparison is a client-reporting dashboard, a different product [third-party price]. E2 is the test.

### 4.2 Plan limits

Limits match `src/lib/plans.ts` where a plan already exists. Items marked (new) need code or plan changes.

| | Free | Starter | Professional | Studio (new) | Agency |
|---|---|---|---|---|---|
| Price per month | EUR 0 | EUR 29 | EUR 79 | EUR 99 | EUR 249 |
| Annual option (two months free) | - | EUR 290 | EUR 790 | EUR 990 | EUR 2,490 |
| Sites | 1 | 1 | 3 | 10 client sites | 25 client sites, then EUR 10 per extra site |
| Pages per scan | 5 | 25 | 60 | 25 | 60 |
| Viewports | Phone + desktop | Phone + desktop | Phone + desktop | Phone + desktop | Phone + desktop |
| Full scan schedule | Manual, 3 per month | Weekly | Daily | Weekly | Daily |
| Key-page check (home, contact, booking or checkout) (new) | - | Daily | Included in daily scan | Daily | Included in daily scan |
| Cross-page consistency (hours, prices, phone, address) | Yes, shown in the report | Yes | Yes | Yes | Yes |
| Comparison against owner-approved facts and uploaded documents | - | - | Yes, when shipped | - | Yes, when shipped |
| Authorised journey tests with delivery confirmation | - | - | Yes, when shipped; up to 5 journeys (assumption) | - | Yes, when shipped |
| Prospect scans (sites you do not monitor) | - | - | - | 30 per month | 150 per month |
| White-label reports | - | - | - | Yes | Yes |
| PDF export | - | Yes | Yes | Yes | Yes |
| History | 30 days | 180 days | 365 days | 365 days | 13 months (see note) |
| Seats | 1 | 2 | 5 | 3 | 15 |
| Alerts | - | Email, after re-verification | Email, after re-verification | Email | Email |

Notes:

- **History.** `plans.ts` gives Agency 730 days. [Note 04, B.4](research/04-legal-ethics-brand.md) recommends a rolling 13 months for data minimisation. Recommend 13 months unless the lawyer accepts longer.
- **"When shipped".** Journey tests and approved-facts comparison do not exist yet. They must not be advertised as available, and Professional must not be sold on them until they are.
- **Free.** A verified email is required before more than a teaser is shown; full evidence goes only to someone who proves control of the domain ([note 04, B.5](research/04-legal-ethics-brand.md)).

### 4.3 Commercial terms

Each term answers a documented complaint about existing tools ([MARKET_RESEARCH.md, section 5](MARKET_RESEARCH.md)).

- Month-to-month by default. Annual is optional. Insites is annual-only (https://insites.com/pricing/).
- Cancel in the app, in two clicks. Renewal reminder before any annual renewal. Semrush and Yext reviews centre on cancellation and renewal disputes (https://www.trustpilot.com/review/semrush.com?page=1 ; https://www.smartcustomer.com/reviews/www.yext.com).
- No credits and no per-run metering. Limits are published as sites, pages and schedule.
- Public price lock for existing subscribers. UptimeRobot's 2025 legacy price rise is the cautionary case (https://dev.to/daviddaadams/uptimerobot-alternatives-who-survived-the-2025-price-hike-4765).
- No lifetime deal. FunnelsGuard's $19 lifetime offer anchors some agencies very low; we compete on scope and report quality.
- Cancelling changes nothing on the customer's site.

### 4.4 One-off report

**EUR 79 one-off: full report for one site, valid 30 days with live re-checks, credited against the first month of any plan.**

Reason: the main market risk is that a passive scan is a one-off purchase. If owners prefer to pay once, we should learn that early and be paid for it. Clunky reportedly sells a one-off, though a different one: an AI-visibility sprint (https://www.clunky.ai/) [unverified]. The price sits inside the EUR 49 to 99 range that experiment E6 tests; it is an assumption.

### 4.5 Paid repair service add-on

Reason: owners often cannot act on findings; about one in four Belgian small businesses relied on a son or daughter for webshop or social media (https://press.telenet.be/one-in-four-smes-makes-use-of-son-or-daughter-to-manage-webshop-and-social-media) [2019]. The only comparable found is weak: Clunky's one paid product is reportedly an "AI Visibility Sprint" at £495 (https://www.clunky.ai/), which note 01 describes as an AI-visibility implementation sprint, not a repair of scan findings, and which the review pass could not reconfirm. **No price benchmark for small website repairs in Belgium was researched.**

| Offer | Price (assumption, to test in E9) | Scope |
|---|---|---|
| Developer brief | Included in every plan | Each finding exported as a short brief the owner can forward to their web person: page, evidence, expected behaviour. |
| Quick Fix | EUR 120 per finding | One finding from the report, on a supported platform, fixed and confirmed by a re-scan. |
| Fix Sprint | EUR 390 fixed | Up to 5 findings from one report, done within 5 working days, confirmed by a re-scan. The price is a guess; Clunky's £495 is not a like-for-like anchor. |

Conditions:

- Separate written authorisation and scoped access to the site. This is a different authorisation from the scan.
- Editing a customer's live site creates liability (breakage, data loss, access credentials) that this document has not analysed. Terms, insurance and a backup-first rule are needed before the first repair [for the lawyer].
- Supported platforms only at first (assumption: WordPress, WooCommerce, Wix, Squarespace, Shopify).
- Excluded: redesign, hosting moves, email deliverability, third-party booking or payment widgets, anything behind a login we were not given.
- No fix, no fee: if the re-scan does not show the finding resolved, the owner does not pay for that finding.
- Capacity cap (assumption): four sprints a month while the founder does them.
- **Channel rule.** Never offer repairs to the clients of an agency customer. Where a prospect already has a web agency, send the developer brief to that agency. Longer term, route repairs to partner agencies; a referral fee is a hypothesis, not a plan.

Risk: repairs are services revenue that does not scale and can pull the founder away from the product. Treat the service as a learning tool and a churn defence, and review at day 90.

## 5. Unit economics (assumptions)

**Everything in this section is an assumption or our calculation unless a source is given.** No scan has been measured for cost. Replace these numbers with measurements from experiment E1.

### 5.1 Inputs

| Input | Value used | Basis |
|---|---|---|
| Browser time, full scan, 25 pages, two viewports | 3 minutes | Assumption. `plans.ts` caps Starter scans at 5 minutes. |
| Browser time, full scan, 60 pages | 5 minutes | Assumption. Cap is 8 minutes. |
| Browser time, key-page check (3 pages) | 0.5 minute | Assumption. |
| Reference price of browser time | $1 per 100 browser minutes | Better Stack's retail price for hosted Playwright checks (https://betterstack.com/pricing) [search extract]. Used as an upper reference; self-hosting should cost less. |
| Self-hosted worker | Not priced | Hetzner raised cloud prices twice in 2026 and sources conflict (https://docs.hetzner.com/general/infrastructure-and-availability/price-adjustment/ ; https://heise.de/-11333037) [unverified]. Measure after choosing a host. |
| Screenshot size | 0.3 MB per page per viewport | Assumption. |
| Object storage | $0.015 per GB-month, egress free, first 10 GB free | Cloudflare R2 (https://developers.cloudflare.com/r2/pricing/) [search extract]. Whether R2 meets our EU-hosting promise is unchecked. |
| AI explanation (optional, off by default) | 1,500 input + 300 output tokens per finding | Assumption. |
| AI price | $1 input / $5 output per million tokens | Claude Haiku 4.5 as reported by third parties; later sources list different models and prices (https://platform.claude.com/docs/en/about-claude/pricing ; https://www.doit.com/blog/anthropic-api-pricing) [unverified]. Gives $0.003 per finding (our calculation). |
| Card fees | 1.5% + EUR 0.25 for EEA cards | Third-party sources only; Stripe changed EEA pricing in 2023 (https://help.studioninja.co/en/articles/10269673-stripe-fees-in-different-countries ; https://support.stripe.com/questions/pricing-updates-for-businesses-based-in-the-european-economic-area-(eea)) [unverified]. |

### 5.2 Monthly variable cost per customer (our calculation)

| Plan | Browser minutes per month | Browser cost at reference price | Storage at steady state | AI if enabled | Card fee |
|---|---|---|---|---|---|
| Starter EUR 29 | About 40: 4.35 weekly scans x 3 min + 30 key-page checks x 0.5 min + 4 re-checks x 3 min | $0.40 | 0.4 GB (65 MB a month, 180 days): under $0.01 | 15 findings in month one, about $0.05 | EUR 0.69 |
| Professional EUR 79 | About 500: 3 sites x 30 scans x 5 min, plus 10% re-verification | $5.00 | 39 GB (3.2 GB a month, 365 days): $0.59 | About $0.10 | EUR 1.44 |
| Studio EUR 99 | About 370: 10 sites x (4.35 x 3 min + 15 min of key-page checks) + 30 prospect scans x 3 min | $3.70 | About 9 GB (0.65 GB a month, 12 months, plus prospect scans kept 90 days): $0.14 | About $1 | EUR 1.74 |
| Agency EUR 249 | About 4,200: 750 daily scans x 5 min + 150 prospect scans x 3 | $42 | 356 GB (27 GB a month, 13 months): $5.34 | About $3.40 | EUR 3.99 |

Reading these numbers:

- On these assumptions, variable cost is under 10% of price for Starter, Professional and Studio.
- Agency is the exposed tier: about $50 a month at the retail reference price, roughly a fifth of the price. Two mitigations: self-host the workers, and store full screenshots only for pages with findings or changes instead of every page every day.
- The worst case allowed by the current caps is 900 scans x 8 minutes = 7,200 minutes, $72 at the reference price (our calculation).
- AI cost is negligible if the model only explains new findings. It stays optional; the product must work with no API key.
- The free scan costs about 1.5 browser minutes (assumption), under $0.02. Abuse, not cost, is the constraint; rate limits already exist in `FREE_SCAN_RATE`.

### 5.3 The cost that matters: founder time

| Item | Value | Basis |
|---|---|---|
| Time per outbound prospect (scan review, hand verification, registry check, draft, send) | 30 minutes | Assumption. |
| Paying customers per 50 prospects | 2 | The pass threshold of experiment E3, not a measured rate. |
| Founder hours per direct customer | 12.5 | Our calculation: 50 x 0.5 h / 2. |
| Lifetime revenue, Starter at 5% monthly churn | EUR 580 | Our calculation: 29 / 0.05. Churn benchmark 3 to 7% for SMB SaaS (https://www.venasolutions.com/blog/saas-churn-rate) [third-party]. |
| Revenue per founder hour, Starter | About EUR 46 | Our calculation: 580 / 12.5. Before support time. |
| Lifetime revenue, Studio at 3% monthly churn | EUR 3,300 | Our calculation: 99 / 0.03. The 3% is an assumption. |
| Lifetime revenue, Agency at 3% monthly churn | EUR 8,300 | Our calculation: 249 / 0.03. |

Conclusion: manual outreach to EUR 29 customers barely pays for the founder's time even if the experiment passes. Manual sales effort belongs with agencies and Professional-level direct customers. Starter must be sold self-serve from the free scan.

## 6. Smallest sellable product

The smallest thing someone will pay for is **"Evidence Report + Weekly Watch"**.

Included:

1. Passive scan of up to 25 linked public pages, on a phone and a desktop viewport, as an identified bot that respects robots.txt.
2. A short list of deterministic checks, each with evidence:
   - Links, buttons and images that lead to an error.
   - Contact, booking or checkout page that cannot be reached from the home page.
   - A call-to-action covered by another element on a phone.
   - Differing phone numbers, addresses, opening hours or prices across pages.
   - Page errors (HTTP and console) on key pages.
   - Slow key pages, measured over several runs.
   - Basic automated accessibility checks, labelled as partial.
3. Every finding labelled confirmed, likely, or possible, with date, time, viewport and screenshot. Anything blocked or seen once is listed as "could not check".
4. Automatic re-verification before a finding is shown or an alert is sent.
5. A private, tokenised, `noindex` report page with a "re-check now" action, a "dispute this finding" link and a "remove my site" link.
6. A health score whose arithmetic is shown.
7. A weekly re-scan and an email that says what is new, what is resolved and what is unchanged.
8. Dutch, French and English report text.
9. For agencies: logo and colours on the report, and a prospect-scan workflow.
10. Checkout and in-app cancellation.

Deliberately excluded until the experiments pass: journey tests, form submission, document upload, approved-facts comparison, integrations, AI explanations as a requirement, directory listings, SEO features.

Next feature after the first paying customers: **authorised form test with delivery confirmation**. The usual cause of lost enquiries is email delivery ([note 03, section 4.2](research/03-demand-and-icp.md)), which the passive scan cannot see, and it is what FunnelsGuard sells.

## 7. Validation experiments

Experiments E1 to E7 are from [note 03, section 9](research/03-demand-and-icp.md). E8 to E10 are added here. All thresholds are our judgement.

| # | Experiment | Method | Pass | Fail: stop or rethink |
|---|---|---|---|---|
| E1 | Prevalence scan | Run the scanner on 200 to 300 Belgian SMB sites from a public directory across four or five sectors. Count sites with a customer-blocking finding. Measure browser minutes and storage per scan. | 20% or more have a customer-blocking finding | Under 10% |
| E2 | Agency interviews | 15 conversations with Belgian and Dutch agencies and freelancers. Show a white-label sample report. Ask for a paid pilot at EUR 99 to 249. | 3 or more of 15 commit money or sign a pilot | Zero commitments, or all name EUR 2 per site as their ceiling |
| E3 | Manual report outreach | 50 personalised evidence reports to owners with a blocking finding, after legal sign-off, under the rules in the Sales Playbook. | 5 or more replies and 2 or more paying | Under 2 replies, or any formal complaint |
| E4 | Fake-door pricing | Landing page in Dutch and French with free scan and visible prices. After the scan, monitoring is offered behind a real payment form. | 2% or more of completed scans start checkout | Under 0.5% |
| E5 | Re-break rate | Re-scan the E1 sample weekly for six weeks. Count sites where a new customer-blocking finding appears. | 5% or more develop a new finding | Under 2%: sell audits and repairs, not monitoring |
| E6 | One-off versus subscription | Offer half of the E3 prospects the EUR 79 one-off report and half the EUR 29 subscription. | Subscription take-up is comparable | One-off clearly wins: lead with report plus repair |
| E7 | Reddit reading | Two hours reading r/smallbusiness, r/webdev, r/agency, r/Wordpress for owner and agency language. Record quotes with URLs. | Fills the evidence gap | n/a |
| E8 | Accuracy by hand | The founder re-checks every finding in the first 100 reports on a real phone and browser. | 95% or more of "confirmed" findings reproduce | Under 90%: no outreach until fixed |
| E9 | Repair upsell | Offer Quick Fix or Fix Sprint to the first 10 report recipients with a blocking finding and no web agency. | 2 or more buy | Zero buy |
| E10 | Competitor teardown | Use FunnelsGuard's free tier and Clunky's free check on our own test site. Confirm prices by hand. | Our report shows findings theirs do not | Their free product covers our paid one: reposition |

Order: E10, E8 and E1 first (no customer contact). E7 alongside. E2 next. E3, E4, E6 and E9 only after the lawyer has answered the outreach questions. E5 runs automatically from the end of E1.

## 8. 90-day plan to the first 10 paying customers

Day 1 is 2026-12-10. Day 90 is 2027-03-09. The year-end holidays fall inside phase 2, so customer contact is planned from January.

Definition: a paying customer is an organisation on a paid monthly or annual plan. One-off reports and repairs are counted separately.

### Phase 1, days 1 to 14 (10 to 23 December): make it safe to show

- Brief a Belgian IT lawyer with the list in [note 04, section F](research/04-legal-ethics-brand.md). Priority: the Royal Decree of 4 April 2003 exemption and sole traders, the art. 14 GDPR notice, wording of findings, the new Criminal Code article.
- Publish the bot information page, opt-out form and privacy notice with a "we scanned your site" section.
- E10: test FunnelsGuard and Clunky by hand. Re-check the prices that anchor our tiers.
- Start E1 on 250 Belgian sites. Start E8 on the results.
- Shortlist two names; order clearance and domain checks.
- Produce one real sample report on a consenting business's site or on our own site.

### Phase 2, days 15 to 35 (24 December to 13 January): evidence and preparation

- Finish E1 and E8. Write up prevalence and accuracy. **Gate A: if E1 is under 10% or E8 under 90%, stop outreach plans and fix the scanner or the thesis.**
- Start E5 weekly re-scans.
- Finalise Dutch and French report copy; have a native speaker of each review it.
- Build the pre-send gate: country, legal form, address type, suppression list.
- Book 15 agency conversations for January through the founder's own network, local meetups and LinkedIn. E7 in spare hours.
- Add the Studio plan, the daily key-page check and the one-off report to the product.

### Phase 3, days 36 to 60 (14 January to 7 February): first money

- E2: 15 agency conversations. Offer a 60-day paid pilot: Studio or Agency price, cancel any time, founder sets up the first five client sites.
- E3 batch 1: 50 prospects from E1 with a blocking finding, incorporated, with an impersonal address. E6 split. E9 offer where there is no web agency.
- E4: fake-door landing page live with a small ad budget.
- **Gate B, day 45: review E2 and E3.** If agencies commit and owners do not, move all manual effort to agencies. If neither, stop and rethink before building more.

### Phase 4, days 61 to 90 (8 February to 9 March): convert and decide

- Convert pilots to paid plans. Ask each for one referral and for consent to a named case study.
- E3 batches 2 and 3 (100 more prospects) only if batch 1 passed and founder time is not better spent on agency pilots.
- Deliver repair sprints sold. Record hours.
- Read E5. Decide monitoring-led or report-and-repair-led.
- Decide the name. File the trademark.
- **Gate C, day 90: go / no-go** on building authorised form tests.

### Where 10 customers come from (assumption, built from the pass thresholds)

| Source | Volume | Rate assumed | Paying customers |
|---|---|---|---|
| Agency conversations (E2) | 15 | 3 pilots, 2 to 3 convert | 2 to 3 |
| Direct outreach (E3, three batches) | 150 | 2 per 50 | 6 |
| Free scan and fake door (E4) | Unknown | Unknown | 0 to 2 |
| **Total, if every threshold is met** | | | **8 to 11** |

**Reviewer's correction: this table is a best case, not a forecast, and it contradicts the rest of this document.**

- Six of the ten customers come from cold outreach to owners. That is the channel the research rates worst: owners distrust unsolicited audits ([MARKET_RESEARCH.md, section 5](MARKET_RESEARCH.md)), the only public revenue figure for an owner-facing tool is about $400 MRR, and Belgian rules remove sole traders and named addresses from the list.
- "2 paying per 50" is a 4% conversion from a cold first email to a paid subscription. No source supports that rate. It was chosen as the pass threshold for E3 and then reused as the expected result.
- Section 5.3 concludes that manual outreach to EUR 29 customers barely pays for the founder's time, and section 3 ranks agencies first. A plan in which 60% of customers come from manual outreach to owners does not follow from either.
- 150 prospects at 30 minutes each is 75 founder hours, before replies, demos and the lawyer's conditions.
- E3 cannot start before legal sign-off, and the eligible list (incorporated, impersonal address, blocking finding, in the E1 sample) may be far smaller than 150. E1 will show how many qualify.

**Planning target: 3 to 5 paying agencies or freelancers by day 90, plus whatever direct and self-serve sales occur.** Treat 10 as a stretch outcome. E3 should be run as a small test of the motion (one batch of 50), not as the main source of customers.

## 9. International expansion sequence

The sequence follows the outreach rules per country ([MARKET_RESEARCH.md, section 10.3](MARKET_RESEARCH.md)), language already built, and competitor presence. It is a recommendation, not a finding.

**Legal caution.** Every "allowed" or "not allowed" in this table is a one-line reading of a secondary source seen as a search extract. None has been confirmed by a lawyer in that country, and which country's rule applies to a Belgian sender was not researched. Do not start outreach in any country on the strength of this table.

| Step | Market | Motion | Why here | Gate to enter |
|---|---|---|---|---|
| 1 | Belgium (Flanders, Brussels, Wallonia) | Agencies by network and interviews; direct email only to impersonal addresses of incorporated companies; phone after Do Not Call Me scrub | Home market, three languages force localisation early. About 1.19 million VAT-registered enterprises, 84% without employees (https://statbel.fgov.be/en/themes/enterprises/vat-registered-businesses/vat-registered-enterprises): a test bed, not the market. | Now |
| 2 | Netherlands | Inbound (free scan, Dutch content) and agency partners only. No cold email: prior consent reportedly applies to businesses since 2009 (https://www.dezaak.nl/marketing-sales/e-mailmarketing/welke-zakelijke-relaties-mag-u-nog-e-mailen/). | Dutch product already exists. | 10 paying Belgian customers; E4 conversion at pass level |
| 3 | France | Audit-led email to generic professional addresses with notice and opt-out, which French rules appear to allow [unconfirmed] (https://www.economie.gouv.fr/entreprises/obligation-entreprise-envoi-courriel-newsletters) | French product already exists; on the sources found, the most permissive EU regime for our motion [unconfirmed]. | French-speaking Belgian customers retained 3 months; lawyer check of CNIL guidance |
| 4 | UK and Ireland | Email to limited companies and LLPs only, which ICO guidance appears to permit [unconfirmed] (https://ico.org.uk/for-organisations/direct-marketing-and-privacy-and-electronic-communications/business-to-business-marketing/); GBP pricing | English product exists. Clunky is here (https://www.clunky.ai/). | Proven agency plan; UK representative and data-transfer questions answered [unverified what is needed] |
| 5 | Germany, Austria, Switzerland | Inbound and partners only. Cold email reportedly needs prior express consent (https://www.ihk-muenchen.de/email-marketing/). | Large market, needs German and a careful legal setup. | German localisation; self-serve funnel that works without outreach |
| 6 | United States and other English-speaking markets | Self-serve; opt-out email appears to be allowed under CAN-SPAM [unconfirmed; state laws not researched] (https://www.ftc.gov/business-guidance/resources/can-spam-act-compliance-guide-business) | Largest and most crowded; form monitors and FunnelsGuard price in USD. | Clear differentiation that survives US competition |

## 10. Key risks and mitigations

| # | Risk | Evidence | Mitigation | Early warning |
|---|---|---|---|---|
| 1 | The scan is a one-off purchase; customers fix the list and cancel. | [Note 03, section 7](research/03-demand-and-icp.md). | Measure re-break rate (E5). Sell the one-off report and repairs openly. Lead with agencies, whose need recurs across clients. Weekly "what changed" email even when nothing is wrong. | E5 under 2%; churn in month 2 |
| 2 | Micro-businesses will not pay. | SiteGuru about $400 MRR in 2019 (https://www.starterstory.com/seo-audit-tool). | No manual sales to rank-5 prospects. Starter is self-serve only. | E4 under 0.5% |
| 3 | Agencies value monitoring at EUR 1 to 2 per site. | WP Umbrella EUR 1.99 per site (https://wp-umbrella.com/pricing). | Sell the prospect report and the client report, not monitoring. Studio tier lowers the first step. | E2: "EUR 2 is my ceiling" |
| 4 | FunnelsGuard or a similar entrant adds passive checks, or its free daily tier makes our Starter look weak. | Reportedly launched 2026-12-08; prices unverified (https://www.newsminimalist.com/articles/zoro-launches-funnelsguard-to-test-website-funnels-and-tracking-cc41c2f5). | Daily key-page check in Starter. Consistency checks in every tier. Permission-first stance. EU languages. Re-run E10 monthly. | Agencies mention it in interviews |
| 5 | Outreach is read as spam. | An owner reports discarding five such pitches a week (https://lr.us.psf.lt/r/smallbusiness/comments/1bwkzv2/can_we_stop_with_the_cold_emailing_offering_seo) [via mirror]. | One reproducible finding first, real sender on a business domain, hosted report, no score in the opening lines. | E3 replies under 2 per 50 |
| 6 | Outreach breaks Belgian, Dutch or German rules. | [MARKET_RESEARCH.md, section 10.3](MARKET_RESEARCH.md). | Pre-send gate; impersonal addresses of legal persons only; one reminder; suppression list; lawyer sign-off before E3; founder approves every message. | Any complaint or regulator contact |
| 7 | A false finding sent to a prospect. | A practitioner reports rebuilding an audit engine after sending wrong data (https://dev.to/webperfdev/we-sent-a-prospect-4-emails-with-wrong-data-and-fixed-our-entire-audit-engine-3caa). | E8. Two reproductions for "confirmed". Hand verification before every send. Dispute link. | E8 under 95% |
| 8 | Scanning is challenged as unauthorised access. | [MARKET_RESEARCH.md, section 10.2](MARKET_RESEARCH.md). | Read-only by construction, robots.txt honoured, honest User-Agent, opt-out list, audit log, no security findings. Lawyer opinion on the new Criminal Code. | A cease-and-desist or a block |
| 9 | Owners cannot act on findings. | Telenet figure in section 4.5 [2019, sponsor survey]; the link from that figure to "cannot act on findings" is our inference. | Developer brief in every plan; repair add-on; agency channel. | Findings stay open across scans |
| 10 | The pain is email delivery, which we cannot see. | [Note 03, section 4.2](research/03-demand-and-icp.md). | Say so plainly. Build authorised delivery-confirmed form tests next. | Prospects ask "does my form work?" |
| 11 | Repairs eat the founder's time and compete with agencies. | Our inference. | Capacity cap, fixed scope, channel rule, review at day 90. | Over 30% of founder hours on repairs |
| 12 | The name must change after launch. | [MARKET_RESEARCH.md, section 9](MARKET_RESEARCH.md). | Decide by day 90; keep the name out of public materials until cleared. | - |
| 13 | Our evidence is unverified. | All sources were read as search extracts. | Manual check of anchor prices in phase 1. Never publish a statistic we have not opened. | - |
| 14 | Agency tier compute and storage cost. | Section 5.2 (assumptions). | Self-hosted workers; store screenshots only for findings and changes; measure in E1. | Variable cost over 20% of Agency price |
| 15 | Owners already have a free or bundled check from their host, site builder or web agency, or have been pitched by accessibility scanners, and see ours as the same thing. | Not researched ([MARKET_RESEARCH.md, section 2.8](MARKET_RESEARCH.md)). | Research the category before E3. Lead with findings those tools do not produce (obstructed buttons on a phone, differing facts). | Prospects say "my host already does this" |
| 16 | The 90-day customer target depends on cold outreach to owners. | Section 8, reviewer's correction. | Plan on 3 to 5 agencies; run E3 as one batch. | E3 batch 1 under threshold |

## 11. What this changes in the product

For the engineering owners of the affected modules. None of this has been changed by this document.

1. `src/lib/plans.ts`: add a Studio plan; add a daily key-page check to Starter and Studio; add prospect-scan allowances; consider 13-month history for Agency.
2. Consistency checks available in every tier, including the free report.
3. One-off report as a purchasable product.
4. Report: confirmed / likely / possible labels, "could not check" list, dispute and removal links, live re-check, developer brief export.
5. Outreach tooling: pre-send gate and suppression list; drafts only, never automatic sending.
