# 01 - Direct competitors

Research date: 2026-12-09. Scope: products that test websites, customer journeys or lead forms for SMBs or agencies using AI or browser automation.

## 0. Read this first: how far to trust this note

**No vendor page could be opened directly.** This session's network policy blocked every outbound fetch (funnelguard.co, clunky.ai, inquirail.com, appsumo.com, qawolf.com and others were all refused). Everything below comes from web-search result extracts of the cited URLs, not from reading the full pages. Consequences:

- Every price is tagged with a confidence level:
  - **[vendor-page extract]**: the search engine returned text from the vendor's own page. Likely right, but not seen in full context (billing period, VAT, limits may be missing).
  - **[third-party]**: from an aggregator, press release or review site. Often stale or contradictory.
  - **[unverified]**: could not be confirmed at all.
- Before any of these numbers go into a pitch deck or pricing decision, someone must open the pricing URL and check it. To let an agent do it, the vendor hosts need to be allowed in the session's network settings.
- No sample report from any competitor was seen. All statements about "evidence/report quality" are the vendors' own descriptions.
- No customer counts, revenue or user numbers are stated anywhere below unless a source gave one. None were invented.

## 1. Summary

1. **The three named competitors are much weaker threats than their names suggest.**
   - **FunnelGuard (funnelguard.co)** is an enterprise paid-media anomaly tool at $999/mo, not an SMB product, and one directory lists it as acquired and shut down in 2023 (unverified).
   - **Clunky AI (clunky.ai)** is the closest match in positioning (UK, SMB, "AI customers" try to enquire or book, screenshot report), but it sells a free check plus a £495 one-off fix sprint. No monitoring subscription was found.
   - **Inquirail** could not be found at all. Five differently worded searches returned nothing. It is either very new, unindexed, or misspelled.
2. **The real direct competitor is one nobody named: FunnelsGuard (funnelsguard.com, with an "s").** It launched on 2026-12-08, the day before this research. It does scheduled real-browser journey tests (forms, checkout, booking, WhatsApp buttons) on phone and desktop, confirms the lead actually arrived, has a free tier, and prices at $39 / $129 / $299 per month, plus a $19 lifetime deal on AppSumo. Its price ladder brackets Faultline's EUR 29 / 79 / 249 almost exactly.
3. **Form-monitoring point tools are cheap and numerous** (FormStatus about $10/mo, FormStory $9-79/mo, CheckView $35-110/mo, Velprove free-$49/mo). They test one thing, mostly on WordPress, and require the owner to install or configure something.
4. **AI QA agents (QA Wolf, Octomind, Momentic, Spur, Checksum, QA.tech, Ranger) are not competitors for this buyer.** They sell to engineering teams at $500/mo to $80k+/yr and need test authoring. They matter only as a signal that the underlying technology is commoditising.
5. **Nobody found combines** (a) zero-setup passive scan, (b) cross-page fact consistency (hours, prices, phone numbers), (c) plain-language evidence for a non-technical owner, and (d) EU/Belgian localisation. That combination is the gap.

## 2. The three named competitors

### 2.1 FunnelGuard (funnelguard.co)

| Item | Finding |
|---|---|
| What it does | Monitors ad campaigns and landing pages for anomalies and broken conversion points. Vendor case studies describe catching a roughly $3,000/day CPA spike on Google Ads, a broken sticky-bar CTA across about 20% of Typeform's landing pages, and duplicate Segment event firing. Source: https://app.instapage.com/route/23098479/www.funnelguard.co |
| Target customer | Paid-media teams at mid-market and larger SaaS companies. Named customers on its page: Typeform, Instapage, Coderbyte, Dr. Chrono (vendor claims, not independently verified). Same source. |
| Pricing | "Paid Media Team" tier at **$999/month, billed annually**, with Meta Ads anomaly detection, API alerting, two years of training data, unlimited seats, email support. **[vendor-page extract]** https://www.funnelguard.co/pricing |
| Free tier | None found. **[unverified]** |
| Evidence/report | Alert-driven (notifications when a page or campaign breaks). No shareable owner-facing report found. |
| Onboarding | Described on Crunchbase as "plug-and-play". Details **[unverified]**. https://www.crunchbase.com/organization/funnelguard |
| Traction | Founded 2019, Berkeley, California; Crunchbase names founders Vinicius Freitas and Oliver Armstrong. https://www.crunchbase.com/organization/funnelguard . Vendor claims: Instapage gained $75,000 in six weeks; Typeform "reclaimed 36% of productivity time". |
| Status | One search extract of the Serchen directory said it was **acquired and shut down in October 2023**. A follow-up search could not confirm this, and Dealroom shows no closure status. Treat as **[unverified]**; the pricing page is still indexed. https://serchen.com/company/funnelguard , https://app.dealroom.co/companies/funnelguard/team |
| Weaknesses | Priced about 34x Faultline's Starter. Requires ad-platform data. Not built for a restaurant, dentist or plumber. Possibly defunct. |

**Verdict:** not a competitor for SMB owners. Name collision risk only.

Name confusion to be aware of. Four separate things share this name:

| Name | What it is | Source |
|---|---|---|
| FunnelGuard (funnelguard.co) | The enterprise tool above | https://www.funnelguard.co/pricing |
| FunnelsGuard (funnelsguard.com) | New SMB/agency journey monitor, see section 3.1 | https://funnelsguard.com/ |
| Funnel Guard (funnelguard.net) | Managed tracking service: $450/mo managed partnership on a 12-month agreement, or $1,500 setup + $300/mo, or monitoring-only at $49/mo "founding pilot" pricing **[vendor-page extract, not reconfirmed in a second search]** | https://funnelguard.net/home |
| Edge Funnel Guard | Cloudflare Workers funnel tracer; not investigated | https://edge-funnel-guard-site.pages.dev/ |

### 2.2 Clunky AI (clunky.ai)

| Item | Finding |
|---|---|
| What it does | Two layers. (1) A free automated "AI website checker / website health check" that scores speed, SEO, accessibility, trust, action (calls to action) and copy, plus AI-search readiness. It reads the public homepage, robots.txt, llms.txt and sitemap and "never clicks, fills in or submits forms". (2) A "Customer Check": "Clunky's AI customers visit your site on a phone and a desktop, try the route to enquire or book, and send you a person-reviewed report with screenshots and what to fix first." Sources: https://www.clunky.ai/ , https://www.clunky.ai/free-scan |
| Target customer | UK small businesses (prices in GBP), with a strong angle on sites built with AI website builders. It publishes "AI Builder Rankings" and a "built with AI" detector. https://www.clunky.ai/builders , https://www.clunky.ai/built-with-ai-checker |
| Pricing | Free Website Readiness Scan at £0; free Customer Check offered on the homepage; paid **"AI Visibility Sprint" at £495** (a done-for-you implementation sprint, not the check itself). **[vendor-page extract]** https://www.clunky.ai/ |
| Subscription / monitoring | **None found.** It compares runs when a site is rescanned after changes, but no recurring monitoring plan surfaced. **[unverified that none exists]** |
| Free tier | Yes, and generous: the free scan, plus free side tools (agent-ready checker, AI-built detector). https://www.clunky.ai/agent-ready-checker |
| Evidence/report | Claims screenshots, phone + desktop runs, a human review step, and a prioritised "what to fix first" list. No sample report seen. |
| Onboarding | Paste a URL. No install. |
| Traction | Weak or early. Its "Website Readiness Wins" page reportedly states there are no public wins yet. No founder, legal entity or customer logos surfaced in search. No independent reviews found. https://www.clunky.ai/wins |
| Weaknesses | Monetises through services (£495 sprint), which does not scale and puts it in competition with the agencies Faultline wants as a channel. Free scan is homepage-only. Human review in the loop limits volume. Positioning is drifting toward "AI visibility / agent readiness" rather than "you are losing customers". No cross-page consistency checks mentioned. English/UK only as far as seen. |

**Verdict:** closest in tone and buyer, and the best one to study for copy and report design. It validates the "AI customer tries to book" framing. Its business model (free check, then a fix sprint) is different from Faultline's (free scan, then monitoring subscription).

### 2.3 Inquirail

**Not found.** Searches for "Inquirail", "inquirail.com", and the name combined with lead-form, enquiry, Product Hunt, Indie Hackers and LinkedIn terms returned no matching product. The domain inquirail.com could not be resolved from this session (which may only reflect the network block). Possibilities: very new and unindexed, a different spelling, or it does not exist.

**Action for the founder:** supply the URL or where the name was seen. Do not cite Inquirail in any material until confirmed.

## 3. Competitors that matter more than the named three

### 3.1 FunnelsGuard (funnelsguard.com) - the most direct competitor

| Item | Finding |
|---|---|
| What it does | "A smoke alarm for your website's sales." A "robot visitor" runs each journey in a real browser on phone and desktop on a schedule. You paste a URL; it finds forms, checkout, booking and WhatsApp buttons and suggests what to check. It fills in lead forms and checks whether the test lead reached the inbox or CRM. On failure it sends one confirmed alert with a screenshot and a likely cause. Also tests tracking. Sources: https://funnelsguard.com/ , https://appsumo.com/products/funnelsguard/ |
| Target customer | Freelancers and marketing agencies first (plan names: Freelancer, Agency, Agency Pro), plus site owners. |
| Pricing | **Free:** 1 website, 2 journeys, daily checks. **Freelancer $39/mo, Agency $129/mo, Agency Pro $299/mo**, each with a 3-day free trial; quarterly billing saves 10%, annual saves 25%. **[third-party: launch press coverage]** https://www.newsminimalist.com/articles/zoro-launches-funnelsguard-to-test-website-funnels-and-tracking-cc41c2f5 , https://ohsem.me/2026/12/zoro-marketing-and-technology-dwc-l-l-c-launches-funnelsguard-a-platform-that-tests-website-funnels-and-tracking |
| Lifetime deal | **$19 one-time** on AppSumo (listed as down from $468), 60-day refund window. **[third-party listing]** https://appsumo.com/products/funnelsguard/ |
| Check frequency | Up to every 15 minutes on the Agency tier (AppSumo listing). |
| Evidence/report | Alert with screenshot and probable cause. Homepage shows an illustrative "leads at risk" money estimate. No shareable health-score report found. |
| Onboarding | Paste URL, auto-discovery of journeys. Self-serve. |
| Traction | Brand new. Press coverage dates the launch to **2026-12-08**. AppSumo lists the company as Dubai-based, bootstrapped, 1-10 people, founded 2026-11-25, with no user reviews yet. Press releases attribute it to ZORO Marketing and Technology DWC L.L.C, a Dubai agency (one search could not link the AppSumo listing to ZORO; treat the link as probable, not confirmed). |
| Weaknesses | No track record. It **submits forms**, which means test leads in the client's CRM and needs consent; that is Faultline's later "authorised journeys" phase, not its passive entry point. Nothing found on broken links, mobile layout, accessibility, or cross-page consistency of hours/prices. A $19 lifetime deal signals a volume-grab that may not be sustainable and will anchor some agencies' price expectations very low. No EU localisation seen. |

**Why this matters:** the price points ($39/$129/$299) sit right next to Faultline's (EUR 29/79/249), the agency tier is the core of its pitch, and it has a free tier with daily checks, where Faultline plans weekly monitoring on the paid Starter plan. Faultline's Starter at "weekly" looks weak next to "free, daily".

### 3.2 Form and lead-delivery monitors

All of these answer one question: "does the form still deliver?" They are narrow but cheap, and agencies already buy them.

| Product | What it does | Pricing | Source |
|---|---|---|---|
| **CheckView** | WordPress plugin + platform. Automated form tests and WooCommerce checkout tests. A Trustpilot reviewer credits it with catching a broken notification email. | Essentials $35/mo (250 tests, forms only, 1 user), Plus $70/mo (1,000 tests, WooCommerce, 3 users), Advanced $110/mo (2,000 tests, 10 users); unlimited websites on all tiers; 14-day trial. **[third-party, consistent across Capterra/GetApp]** | https://www.capterra.com/p/10033309/CheckView/ , https://www.getapp.com/development-tools-software/a/checkview , https://wordpress.org/plugins/checkview/ , https://uk.trustpilot.com/review/checkview.io |
| **FormStory** | Form monitoring and capture of failed submissions. | Free (1 site, 1 form); Starter $9/mo (3 forms); Capture Pro $29/mo; Agency $79/mo (15 sites, 100 forms). TrustRadius shows much higher figures ($119 / $299). **[third-party, conflicting]** | https://www.capterra.com/p/10020241/FormStory/ , https://www.getapp.com/marketing-software/a/formstory/ , https://www.softwaresuggest.com/formstory , https://www.trustradius.com/compare-products/formstory |
| **FormStatus** | WordPress plugin. Tests forms daily and after every plugin/theme update. | From $10/mo for 5 forms, per-form price falls with volume; "agency-friendly pricing". **[extract from a mirror of the vendor page; verify on formstatus.co]** | https://wordpress.org/plugins/formstatus/ , https://www.gappsy.com/tools/formstatus/ |
| **Velprove** | Uptime plus real-browser login monitors and multi-step API checks. | Permanent free plan (10 monitors, incl. 1 browser login monitor at 15-min interval); Starter $19/mo; Pro $49/mo. **[vendor-page extract]** | https://velprove.com/pricing |
| **FlatLineForm** | Open-source Contact Form 7 plugin tied to a service that opens the form in a real browser, fills in labelled test data and submits. Does not support file uploads, multi-step or payment forms. | Not found. **[unverified]** | https://wordpress.org/plugins/flatlineform/ |
| **MoniForm** | Scheduled contact-form tests. | Listed as freemium; no prices found. **[unverified]** | https://alternativeto.net/software/moniform/about |
| **FormWatch** | Passive approach: BCC a unique address on form notifications; alerts if no submission arrives in the expected window. Pitched at agencies with 50+ client forms. | Not found. **[unverified]** | https://www.indiehackers.com/post/beyond-uptime-monitoring-a-set-it-and-forget-it-monitoring-stack-for-50-client-forms-t1h715a3t4TIv4dwJqCl |
| **Flying Fish (Ireland)** | Agency-run daily form test, sold only as an add-on to its website care plans. | EUR 50 one-time setup. **[vendor-page extract]** | https://flyingfish.ie/daily-form-testing/ |

Shared weaknesses: WordPress-centric, need install or configuration, test only forms, no owner-readable report, no prospecting use.

### 3.3 Passive site monitors with an SMB or agency angle

| Product | What it does | Pricing | Source |
|---|---|---|---|
| **Oh Dear** (Belgian) | Uptime, broken links, mixed content, certificates, scheduled tasks, performance. All features on every plan; priced by site count. Developer-oriented. | Official page extract: Freelance EUR 49/mo for up to 10 sites. Aggregators show older, lower tiers (EUR 15 / 25 / 50). 10-day free trial, no permanent free tier. **[vendor-page extract; conflicts with third-party]** | https://ohdear.app/pricing , https://www.softwareadvice.com/product/466089-Oh-Dear/ |
| **Semonto** (Belgian) | Uptime, broken links, TLS/SSL, server health, cron monitoring, status pages. | Basic EUR 7/mo or EUR 70/yr (3 pro website monitors); add-ons from EUR 0.50-2. **[third-party: G2]** | https://www.g2.com/products/semonto-website-monitoring/pricing , https://european-alternatives.eu/product/semonto |
| **Hexometer** | "AI sidekick" monitoring for broken pages, uptime, UX, SEO. | Conflicting: PricingSaaS lists Pro $24.17, Business $45.83, Business+ $83.25/mo; another tracker says no free tier and a $999 add-on. **[third-party, conflicting; verify]** | https://pricingsaas.com/companies/hexometer , https://www.xpay.sh/saas-pricing/hexometer/ |
| **Insites** (ex-Silktide Prospect) | White-label website audits for agencies selling to SMBs: 200+ checks, report in about 60 seconds, lead-gen widgets, adjustable score weighting. Now leaning into "AI visibility". | Official page: annual subscription, unlimited users, pay for audits run, white-label included; no public figure in the extract. Third-party: from $99/mo (yearly), $299/mo Growth, $800/mo enterprise. **[third-party, conflicting]** | https://insites.com/pricing/ , https://insites.com/features/white-label-audits/ , https://www.g2.com/products/insites-insites/pricing , https://www.spotsaas.com/product/insites/pricing |
| **Semrush AI Website Testing** | App Center app: cross-browser, device and location checks, accessibility and "AI testing". | $69/mo. **[vendor-page extract]** | https://www.semrush.com/kb/1219-ai-website-testing |
| **Huncher** | Scans a live site for lead-losing issues (conversion, design, SEO) and writes AI prompts to fix them in Cursor/Lovable/v0. | Listed only as "Paid". Product Hunt launch showed minimal engagement. **[unverified]** | https://www.producthunt.com/products/huncher , https://futuretools.io/tools/huncher-robuvb |

**Two Belgian incumbents (Oh Dear, Semonto) already own "broken links + uptime" at EUR 7-49/mo.** Both are developer and agency tools with technical dashboards. Faultline must not be positioned as a cheaper or friendlier uptime monitor; it would lose on price and maturity.

**Insites is the incumbent for the agency prospecting motion** (scan a prospect's site, send a branded report). It is the product Faultline's Agency plan will be compared with.

### 3.4 Synthetic monitoring platforms agencies adapt

An agency-focused roundup lists Ghost Inspector, Uptime.com, Checkly, Datadog Synthetics, New Relic Synthetics and Pingdom Transaction Monitoring as the tools agencies use to monitor client lead forms, and stresses that the agency has to define every action and assertion itself. Source: https://editorialge.com/lead-form-monitoring-tools/

- **Ghost Inspector:** Starter 10,000 runs, Growth 30,000, Scale 100,000 per month (official page). Prices reported as $125 / $249 / $499 per month. **[run limits: vendor-page extract; prices: third-party]** https://ghostinspector.com/pricing/ , https://www.g2.com/products/ghost-inspector/pricing

These require someone to record and maintain tests. Not viable for an owner, costly per client for a small agency.

### 3.5 AI QA agents (developer market)

| Product | Model | Pricing | Source |
|---|---|---|---|
| **QA Wolf** | Managed end-to-end test coverage plus a newer self-serve platform. | Managed: not public; Vendr reports a median of $83,100/yr. Self-serve credits reported from $50-65/mo. **[third-party]** | https://www.vendr.com/marketplace/qa-wolf , https://bug0.com/knowledge-base/qa-wolf-pricing |
| **Momentic** | AI test authoring and execution for engineering teams. | Free with $50 usage/mo; Scale $500/mo; Enterprise by quote. **[vendor-page extract]** | https://momentic.ai/pricing |
| **Octomind** | AI-generated Playwright tests. | Conflicting: free tier + about $146 and $299/mo tiers per one source; $89/mo per others; one aggregator says the service is being discontinued. **[third-party, conflicting, unverified]** | https://bug0.com/knowledge-base/octomind-pricing , https://stackpick.net/pricing/octomind/ |
| **Spur** | Browser agents for e-commerce release testing, plain-English tests. | Not public; one estimate $4,000-8,000/mo managed. **[third-party estimate]** | https://stackpick.net/pricing/spur/ , https://rywalker.com/research/spur |
| **Checksum** | AI-generated end-to-end tests. | Not public. | https://www.g2.com/products/checksum-ai/pricing |
| **QA.tech** | AI agent that runs goal-described tests. | Conflicting ($99/mo start per one tracker; pay-as-you-go $500 per G2). **[third-party, conflicting]** | https://qa.tech/pricing , https://www.g2.com/products/qa-tech/pricing |
| **Ranger** | AI QA with human review. | No pricing found. **[unverified]** | - |

None targets SMB owners. All assume a codebase, a staging environment, a CI pipeline and an engineer. They prove that plain-language browser agents work and are getting cheap, which lowers the barrier for the next FunnelsGuard-style entrant.

### 3.6 Adjacent "AI mystery shopper" and agent-readiness tools

- **My AI Front Desk - mystery shop:** free; they phone a business posing as a customer and report on call handling, to sell an AI receptionist. A different channel (phone), same psychology as Faultline's outbound report. Trustpilot score reported as 3.5/5. https://www.myaifrontdesk.com/mystery-shop , https://www.trustpilot.com/review/myaifrontdesk.com
- **S-PRO Mystery Shopper AI Suite:** AI shopper agents across email, forms, chat, phone and booking; aimed at banks and enterprises; no SMB pricing. https://s-pro.io/mystery-shopper-ai-suite
- **Zuko Agent Score** (launched June 2026): tests whether AI agents can complete a site's forms and checkouts. Pricing reported as free on Product Hunt and "from $49" elsewhere. **[conflicting, unverified]** https://www.producthunt.com/products/zuko-agent-score , https://theresanaiforthat.com/ai/zuko-agent-score/
- **Microsoft Clarity:** free analytics that now reports AI-agent activity and simulated task completion. https://nowoka.com/blog/microsoft-clarity-agentic-analytics-ai-agents/
- **Freelancers** on Fiverr and ComeUp sell one-off manual "test your site like a customer" bug reports. This is the manual substitute for Faultline's free scan. https://comeup.com/en/service/570125/test-your-website-or-web-app-like-a-real-customer-and-send-a-clear-bug-report

A trend worth noting: several of these (Clunky, Zuko, Insites) are re-angling toward "is your site ready for AI agents / AI search". That is a crowded, fashionable message. "You are losing human customers today" is less crowded.

## 4. Comparison table

Prices are monthly list prices as found; see the confidence tags in the sections above. "?" means not found.

| Product | Buyer | Setup needed | Passive whole-site scan | Journey / form test | Cross-page fact consistency | Owner-readable report | Agency / white-label | Free tier | Entry paid | Top tier |
|---|---|---|---|---|---|---|---|---|---|---|
| **Faultline (plan)** | SMB owner, agency | None (URL) | Yes | Phase 2, authorised | Yes (planned) | Yes, shareable + score | Yes | Limited scan | EUR 29 | EUR 249 |
| FunnelsGuard | Freelancer, agency | URL, auto-discovers journeys | No | Yes, incl. lead-arrival check | No | Alert + screenshot | Agency tiers; white-label ? | 1 site, 2 journeys, daily | $39 (or $19 lifetime) | $299 |
| Clunky AI | UK SMB | None (URL) | Homepage only | Yes (Customer Check, human-reviewed) | No | Yes, screenshots + priorities | No | Free scan + free check | £495 one-off sprint | - |
| FunnelGuard (.co) | Enterprise paid media | Ad-platform integration | Landing pages | Partly | No | Alerts | No | No | $999 | $999+ |
| Inquirail | not found | ? | ? | ? | ? | ? | ? | ? | ? | ? |
| CheckView | WordPress site owner, agency | WP plugin | No | Forms, Woo checkout | No | Test logs | Unlimited sites | 14-day trial | $35 | $110 |
| FormStory | SMB, agency | Script/plugin | No | Form monitoring | No | Dashboard | Agency tier | 1 form | $9 | $79 |
| FormStatus | WordPress agency | WP plugin | No | Daily form tests | No | ? | Yes (pricing angle) | ? | about $10 | ? |
| Velprove | Developer, small SaaS | Configure monitors | No | Login flows | No | Dashboard | ? | 10 monitors | $19 | $49 |
| Oh Dear | Developer, agency | Add sites | Crawl: links, mixed content | No | No | Technical dashboard | Team features | 10-day trial | EUR 49 (10 sites) | by site count |
| Semonto | Developer, SMB | Add monitors | Links, uptime, SSL | No | No | Technical dashboard | ? | Trial | EUR 7 | add-ons |
| Insites | Agency selling to SMBs | None (URL) | Yes, 200+ checks | No | No | Yes, white-label | Core product | Free audit tool | about $99-299 | about $800 |
| Hexometer | SMB, agency | Add site | Yes | No | No | Dashboard | ? | conflicting | about $24 | about $83+ |
| Ghost Inspector | QA, agency | Record tests | No | Yes, scripted | No | Test results | Folders per client | Trial | $125 | $499 |
| Momentic / QA Wolf / Spur | Engineering teams | Author tests, CI | No | Yes | No | Engineering reports | No | Momentic only | $500 | $80k+/yr |

## 5. Weaknesses and gaps across the field

1. **Everyone tests mechanics, nobody tests facts.** No product found checks whether opening hours, prices, phone numbers or addresses contradict each other across pages (or versus a menu PDF). This is the one capability with no competitor in the results.
2. **The owner is not the user.** Form monitors and synthetic tools produce dashboards and test logs for developers or agency staff. Only Clunky and Insites produce something an owner can read, and Insites' report is designed as an agency sales tool.
3. **Passive breadth and active depth live in different products.** Oh Dear/Semonto/Hexometer crawl passively but never try to book. FunnelsGuard/CheckView act but do not audit the site. Clunky does both only with a human in the loop.
4. **Consent is glossed over.** Tools that submit forms create fake leads in a business's CRM or inbox. FlatLineForm labels its test data; guides recommend server-side test flags (https://domain-monitor.io/blog/how-to-monitor-contact-forms-lead-capture/). No vendor found makes "we never submit anything without written authorisation" a headline promise. In the EU that is a trust asset.
5. **No EU-native, multilingual SMB product.** Clunky is UK/GBP, FunnelsGuard is Dubai/USD, the form tools are US/WordPress. The Belgian players (Oh Dear, Semonto) speak to developers. Nothing found is pitched to a Dutch- or French-speaking shop owner.
6. **Evidence quality is asserted, not shown.** No competitor's sample report was retrievable. A public, genuinely good sample report would itself be differentiating.
7. **The category is noisy with low-effort entrants.** Product Hunt shows a stream of "website audit" launches with near-zero traction (Huncher, WebScore360, SiteShamer, AuditZap and others: https://www.producthunt.com/products/huncher). Owners and agencies have seen many shallow scores. A score alone will not sell.

## 6. Gaps we can own

1. **"Your website contradicts itself."** Cross-page consistency of hours, prices, phone, address and booking links, shown side by side with screenshots. No direct competitor found. Lead the free report with this whenever a contradiction exists; it is instantly understood by an owner and impossible to dismiss as technical noise.
2. **Passive-first, permission-first.** Position the free scan as "we only look, we never submit". Make authorised journey tests an explicit, signed upgrade. This turns FunnelsGuard's core mechanic into a compliance question for the buyer.
3. **The owner-readable evidence report.** One page, plain language, the screenshot of the broken thing on a phone, what a customer experiences, what to tell the web developer. Publish a real sample. Competitors offer alerts or dashboards.
4. **Belgium/EU localisation.** Reports in Dutch, French and English; EUR pricing; EU data hosting; awareness of local booking and payment widgets. Nobody in the results does this for owners.
5. **Agency prospecting with ongoing proof.** Insites wins the first audit; FunnelsGuard wins form monitoring. An agency plan that does the prospect report *and* the monthly "here is what we caught and fixed for you" client report covers both halves of the agency's revenue cycle.
6. **Human-customer framing over AI-agent framing.** Competitors are chasing "AI visibility / agent readiness". Keep the message on lost bookings and enquiries today.

## 7. Implications for pricing and plan design

- **Starter (EUR 29, weekly) is exposed.** FunnelsGuard reportedly gives daily checks free for one site and sells at $39; Semonto is EUR 7; FormStatus about $10. Weekly monitoring at EUR 29 needs a clear reason to exist: either make Starter daily for a small page count, or justify it with the consistency checks that the cheap tools lack. Consider moving basic consistency checks down from Professional into Starter, since it is the differentiator.
- **Agency (EUR 249) is in range** of FunnelsGuard Agency Pro ($299) and Insites (about $99-800), but agencies will count sites. CheckView and FormStory offer unlimited or 15 sites at $35-79. State the client-site allowance explicitly.
- **Expect lifetime-deal anchoring.** Some agencies will have bought FunnelsGuard for $19 once. Do not compete on that; compete on scope and report quality.
- **The free scan must be visibly deeper than Clunky's homepage-only scan** (multi-page, mobile screenshots, at least one consistency finding) or it will look like another free checker.

## 8. Open items to verify (in priority order)

1. Open https://funnelsguard.com/ and its pricing page: confirm $39/$129/$299, free-tier limits, site counts per plan, white-label, and whether a report can be shared. Sign up for the free tier and run it against a test site.
2. Run Clunky's free scan and request a Customer Check on a test site to see the actual report and turnaround time. Check the footer for the legal entity and look for any monitoring plan.
3. Confirm whether Inquirail exists (founder to supply the URL).
4. Confirm whether funnelguard.co is still operating.
5. Open pricing pages for CheckView (checkview.io), FormStory, FormStatus, Oh Dear, Semonto, Hexometer and Insites; the third-party figures above conflict in several places.
6. Obtain one sample report from each of Clunky, FunnelsGuard and Insites for a side-by-side with Faultline's report.
7. Not researched here (other angles): general SEO audit suites, uptime monitors beyond the two Belgian ones, accessibility scanners, and review/listing-consistency tools.
