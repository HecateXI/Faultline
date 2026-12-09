# Faultline: consolidated market research

Date: 2026-12-09. Working name "Faultline" (see section 9: rename before launch).
Consolidates four research notes in `docs/research/`:

- [01 Direct competitors](research/01-direct-competitors.md)
- [02 Adjacent categories](research/02-adjacent-categories.md)
- [03 Demand and ICP](research/03-demand-and-icp.md)
- [04 Legal, ethics and brand](research/04-legal-ethics-brand.md)

## 0. How far to trust this document

**No source page was opened in full.** All four research sessions, and this consolidation session, ran behind a network policy that refused direct page fetches. On 2026-12-09 a retry of funnelsguard.com, insites.com and developers.cloudflare.com failed the same way. Every figure below comes from a web-search extract of the cited URL.

Consequences:

- Every price and statistic needs a manual check on the cited page before it is used in a deck, on the pricing page or in outreach.
- Confidence tags used throughout:
  - **[vendor]**: the search extract came from the vendor's or publisher's own page.
  - **[third-party]**: aggregator, review site, press coverage. Often stale or conflicting.
  - **[vendor-biased]**: published by a company selling a related product.
  - **[unverified]**: could not be confirmed, or sources conflict.
  - **[our inference]**: reasoning by the research agents, not a sourced fact.
- No competitor sample report was seen. Statements about competitors' report quality are their own descriptions.
- Reddit could not be searched. One r/smallbusiness thread surfaced through a mirror. There are no verified Reddit quotes.
- No statistic, customer or quote in this document was invented. Calculations are marked "our calculation".

To redo the verification with an agent, allow these hosts in the session's network settings: funnelsguard.com, clunky.ai, insites.com, seoptimer.com, ohdear.app, semonto.com, checkview.io, appsumo.com, g2.com, capterra.com, trustpilot.com, reddit.com, webaim.org, almanac.httparchive.org, statbel.fgov.be, economie.fgov.be, ccb.belgium.be, ejustice.just.fgov.be, eur-lex.europa.eu, euipo.europa.eu, boip.int.

## 1. Summary

1. **The gap is real.** No product found combines a zero-setup passive scan, cross-page consistency of business facts, plain-language evidence for a non-technical owner, and EU localisation (note 01, sections 5 and 6). The only owner-usable offers that examine customer experience are human, per-visit services (note 02, section 8).
2. **A direct competitor launched the day before this research.** FunnelsGuard (funnelsguard.com) reportedly sells scheduled real-browser journey tests at $39 / $129 / $299 per month, with a free tier that includes daily checks and a $19 lifetime deal [third-party] (https://www.newsminimalist.com/articles/zoro-launches-funnelsguard-to-test-website-funnels-and-tracking-cc41c2f5 ; https://appsumo.com/products/funnelsguard/).
3. **Demand evidence is weakest where it matters most.** Good data exists for accessibility and speed. No credible figure exists for how often SMB contact forms or booking flows are broken (note 03, section 2.2).
4. **People pay for monitoring, but the payers are developers and agencies.** The one tool found that sold to small site owners reported about $400 MRR in 2019 (https://www.starterstory.com/seo-audit-tool) [self-reported].
5. **Agencies are the best first customer**, but they pay EUR 1-2 per site for monitoring and far more for tools that win clients (note 03, section 5.1).
6. **The cold "free audit" email is both distrusted and legally restricted.** In Belgium only impersonal addresses of legal persons are exempt from prior consent [search extract] (https://legalnews.be/handel-consument/toestemming-voor-elektronische-direct-marketing-claeys-engels/).
7. **"Faultline" is crowded in our own category.** Treat it as a codename (section 9).

## 2. Competitor landscape

### 2.1 The three competitors named in the brief

| Competitor | What was found | Verdict |
|---|---|---|
| **FunnelGuard** (funnelguard.co) | Paid-media anomaly and landing-page monitoring for mid-market SaaS. "Paid Media Team" tier at $999/month billed annually [vendor] (https://www.funnelguard.co/pricing). Founded 2019, Berkeley (https://www.crunchbase.com/organization/funnelguard). One directory extract said it was acquired and shut down in October 2023 [unverified] (https://serchen.com/company/funnelguard). | Not an SMB competitor. Name-collision risk only. |
| **Clunky AI** (clunky.ai) | UK. Free automated website check that reads the public homepage, robots.txt, llms.txt and sitemap and "never clicks, fills in or submits forms". Plus a "Customer Check" where "AI customers visit your site on a phone and a desktop, try the route to enquire or book, and send you a person-reviewed report with screenshots" [vendor] (https://www.clunky.ai/ ; https://www.clunky.ai/free-scan). Paid offer: "AI Visibility Sprint" at £495 one-off [vendor] (https://www.clunky.ai/). No monitoring subscription found [unverified that none exists]. Its wins page reportedly states there are no public wins yet (https://www.clunky.ai/wins). | Closest in tone and buyer. Different model: free check, then a paid fix sprint. Study its copy and report. |
| **Inquirail** | Not found in five differently worded searches. | Do not cite until the founder supplies a URL. |

Four different things share the FunnelGuard name: funnelguard.co (above), funnelsguard.com (below), funnelguard.net (managed tracking service, $49 to $450/month [vendor, not reconfirmed], https://funnelguard.net/home) and Edge Funnel Guard (https://edge-funnel-guard-site.pages.dev/, not investigated).

### 2.2 FunnelsGuard: the most direct competitor

Sources: https://funnelsguard.com/ ; https://appsumo.com/products/funnelsguard/ ; https://www.newsminimalist.com/articles/zoro-launches-funnelsguard-to-test-website-funnels-and-tracking-cc41c2f5 ; https://ohsem.me/2026/12/zoro-marketing-and-technology-dwc-l-l-c-launches-funnelsguard-a-platform-that-tests-website-funnels-and-tracking

| Item | Finding | Tag |
|---|---|---|
| Product | "A smoke alarm for your website's sales." A robot visitor runs each journey in a real browser on phone and desktop on a schedule. Paste a URL; it finds forms, checkout, booking and WhatsApp buttons. It fills in lead forms and checks whether the test lead reached the inbox or CRM. | vendor |
| Buyer | Freelancers and agencies first (plan names Freelancer, Agency, Agency Pro), plus site owners. | third-party |
| Free tier | 1 website, 2 journeys, daily checks. | third-party |
| Paid | $39 / $129 / $299 per month, 3-day trial, 10% off quarterly, 25% off annual. | third-party (launch press) |
| Lifetime deal | $19 one-time on AppSumo, 60-day refund. | third-party |
| Frequency | Up to every 15 minutes on the Agency tier. | third-party |
| Traction | Launch dated 2026-12-08. AppSumo lists a Dubai company founded 2026-11-25, 1-10 people, no reviews. Press attributes it to ZORO Marketing and Technology DWC L.L.C (link probable, not confirmed). | third-party |
| Not found | Broken links, mobile layout, accessibility, cross-page consistency, shareable health-score report, EU localisation, white-label. | absence of evidence |

Why it matters:

- Its price ladder brackets Faultline's EUR 29 / 79 / 249.
- Its free tier reportedly checks daily. Faultline's paid Starter checks weekly.
- It submits forms. That is Faultline's later "authorised journeys" phase, and it requires consent from the site owner (section 10.2).

### 2.3 Form and lead-delivery monitors

All answer one question: does the form still deliver?

| Product | Pricing as found | Tag | Source |
|---|---|---|---|
| CheckView | $35 / $70 / $110 per month, unlimited websites, 14-day trial. WordPress plugin; forms and WooCommerce checkout. | third-party | https://www.capterra.com/p/10033309/CheckView/ ; https://wordpress.org/plugins/checkview/ |
| FormStory | Free (1 site, 1 form); $9 / $29 / $79 per month (Agency: 15 sites, 100 forms). TrustRadius shows $119 / $299. | third-party, conflicting | https://www.capterra.com/p/10020241/FormStory/ ; https://www.trustradius.com/compare-products/formstory |
| FormStatus | From $10/month for 5 forms. WordPress plugin; tests daily and after updates. | mirror of vendor page | https://wordpress.org/plugins/formstatus/ ; https://www.gappsy.com/tools/formstatus/ |
| Velprove | Free (10 monitors); $19; $49. Uptime plus real-browser login monitors. | vendor | https://velprove.com/pricing |
| Flying Fish (Ireland) | Daily form test as a care-plan add-on, EUR 50 one-time setup. | vendor | https://flyingfish.ie/daily-form-testing/ |
| FlatLineForm, MoniForm, FormWatch | Prices not found. | unverified | https://wordpress.org/plugins/flatlineform/ ; https://alternativeto.net/software/moniform/about ; https://www.indiehackers.com/post/beyond-uptime-monitoring-a-set-it-and-forget-it-monitoring-stack-for-50-client-forms-t1h715a3t4TIv4dwJqCl |

Shared weaknesses [our inference]: WordPress-centric, need install or configuration, test only forms, no owner-readable report, no prospecting use.

### 2.4 Passive monitors and audit tools with an SMB or agency angle

| Product | What it does | Pricing as found | Tag | Source |
|---|---|---|---|---|
| Oh Dear (Belgian) | Uptime, broken links, mixed content, certificates. Developer-oriented. | EUR 49/month for up to 10 sites; aggregators show older EUR 15 / 25 / 50. 10-day trial, no free tier. | vendor, conflicts with third-party | https://ohdear.app/pricing ; https://www.softwareadvice.com/product/466089-Oh-Dear/ |
| Semonto (Belgian) | Uptime, broken links, SSL, server health. | EUR 7/month or EUR 70/year (3 monitors). | third-party | https://www.g2.com/products/semonto-website-monitoring/pricing |
| Hexometer | Broken pages, uptime, UX, SEO. | About $24 / $46 / $83 per month. | third-party, conflicting | https://pricingsaas.com/companies/hexometer ; https://www.xpay.sh/saas-pricing/hexometer/ |
| Insites | White-label website audits for agencies selling to SMBs. 200+ checks, lead-gen widgets. | Vendor extract: from $399/month, annual only. Older third-party listings: $99 to $800. | vendor; third-party stale | https://insites.com/pricing/ ; https://www.g2.com/products/insites-insites/pricing |
| Semrush AI Website Testing | Cross-browser, device and accessibility checks (App Center). | $69/month. | vendor | https://www.semrush.com/kb/1219-ai-website-testing |
| Huncher | Scans for lead-losing issues and writes AI fix prompts. | "Paid", no price. Minimal Product Hunt engagement. | unverified | https://www.producthunt.com/products/huncher |

Two Belgian incumbents already sell broken-link and uptime monitoring at EUR 7 to 49. Faultline must not be positioned as a cheaper or friendlier uptime monitor [our inference].

Insites is the incumbent for the agency prospecting motion (scan a prospect, send a branded report).

### 2.5 Synthetic monitoring and AI QA agents

- Agencies adapt Ghost Inspector, Uptime.com, Checkly, Datadog Synthetics and Pingdom to watch client lead forms, and must define every action and assertion themselves (https://editorialge.com/lead-form-monitoring-tools/).
- AI QA agents sell to engineering teams. Momentic: free with $50 usage, Scale $500/month [vendor] (https://momentic.ai/pricing). QA Wolf managed: median $83,100/year per Vendr [third-party] (https://www.vendr.com/marketplace/qa-wolf). They are not competitors for this buyer. They show that plain-language browser agents are getting cheap, which lowers the barrier for the next entrant [our inference].

### 2.6 Adjacent "AI mystery shopper" and agent-readiness offers

- My AI Front Desk phones a business posing as a customer and reports on call handling, free, to sell an AI receptionist (https://www.myaifrontdesk.com/mystery-shop).
- Zuko Agent Score tests whether AI agents can complete forms and checkouts; pricing conflicting [unverified] (https://www.producthunt.com/products/zuko-agent-score).
- Freelancers sell one-off manual "test your site like a customer" bug reports (https://comeup.com/en/service/570125/test-your-website-or-web-app-like-a-real-customer-and-send-a-clear-bug-report).
- Clunky, Zuko and Insites are re-angling toward "ready for AI agents / AI search". "You are losing human customers today" is the less crowded message [our inference].

### 2.7 Comparison table

Monthly list prices as found. See tags above. "?" means not found.

| Product | Buyer | Setup | Passive whole-site scan | Journey or form test | Cross-page fact consistency | Owner-readable report | Agency / white-label | Free tier | Entry paid | Top tier |
|---|---|---|---|---|---|---|---|---|---|---|
| **Faultline (plan)** | SMB owner, agency | URL only | Yes | Later phase, authorised | Planned | Yes, shareable, with score | Yes | Limited scan | EUR 29 | EUR 249 |
| FunnelsGuard | Freelancer, agency | URL, auto-discovers journeys | No | Yes, with lead-arrival check | No | Alert + screenshot | Agency tiers; white-label ? | 1 site, 2 journeys, daily | $39 (or $19 lifetime) | $299 |
| Clunky AI | UK SMB | URL only | Homepage only | Yes, human-reviewed | No | Yes | No | Free scan + free check | £495 one-off | - |
| FunnelGuard (.co) | Enterprise paid media | Ad-platform integration | Landing pages | Partly | No | Alerts | No | No | $999 | $999+ |
| CheckView | WordPress owner, agency | WP plugin | No | Forms, Woo checkout | No | Test logs | Unlimited sites | 14-day trial | $35 | $110 |
| FormStory | SMB, agency | Script or plugin | No | Form monitoring | No | Dashboard | Agency tier | 1 form | $9 | $79 |
| Velprove | Developer | Configure monitors | No | Login flows | No | Dashboard | ? | 10 monitors | $19 | $49 |
| Oh Dear | Developer, agency | Add sites | Links, mixed content | No | No | Technical dashboard | Team features | 10-day trial | EUR 49 (10 sites) | By site count |
| Semonto | Developer, SMB | Add monitors | Links, uptime, SSL | No | No | Technical dashboard | ? | Trial | EUR 7 | Add-ons |
| Insites | Agency selling to SMBs | URL only | Yes, 200+ checks | No | No | Yes, white-label | Core product | Free audit tool | $399 (annual only) | ? |
| SEOptimer | Owner, agency | URL only | SEO audit | No | No | Branded PDF | $39 to $59 | Homepage audit | $29 | $59 |
| Ghost Inspector | QA, agency | Record tests | No | Yes, scripted | No | Test results | Folders per client | Trial | $109 to $125 | $499 |
| Momentic / QA Wolf | Engineering teams | Author tests, CI | No | Yes | No | Engineering reports | No | Momentic only | $500 | $80k+/yr |

Sources for rows not covered above: SEOptimer https://seoptimer.com/pricing ; Ghost Inspector https://ghostinspector.com/pricing/ and https://www.g2.com/compare/ghost-inspector-vs-testrigor.

## 3. Adjacent categories

Full tables with every price and source are in [note 02](research/02-adjacent-categories.md). Summary:

| Category | Representative prices | Who buys | Why owners do not use it |
|---|---|---|---|
| Website audit tools | Screaming Frog GBP 199/year [vendor] (https://www.screamingfrog.co.uk/seo-spider/pricing/); Ahrefs $29 to $449 (https://ahrefs.com/pricing); Semrush $139.95 to $499.95 [third-party] (https://backlinko.com/semrush-pricing); SEOptimer $29 / $39 / $59 (https://seoptimer.com/pricing); Lighthouse free. | SEO practitioners, agencies; enterprise governance buyers for Siteimprove (average contract $15,572/year per Vendr, https://www.vendr.com/buyer-guides/siteimprove). | Expertise needed, SEO vocabulary, metered credits, billing friction. |
| Synthetic and uptime monitoring | UptimeRobot free 50 monitors (https://uptimerobot.com/pricing/); Uptime.com $20 and $67 with 1 and 5 transaction checks [third-party, conflicting] (https://g2.com/products/uptime-com/pricing); Checkly $24 and $64 annual plus usage (https://checklyhq.com/pricing); Datadog browser tests $12 to $18 per 1,000 runs [vendor] (https://datadoghq.com/pricing/list); Better Stack Playwright checks $1 per 100 browser minutes (https://betterstack.com/pricing). | Developers, SRE, QA. | Answers "is it up?", not "does it work for a customer?". Transaction checks need scripting. |
| Visual and change monitoring | Visualping free 5 pages, from $10, Business from $100 annual [vendor blog] (https://visualping.io/blog/visualping-pricing-explained). | People watching other people's pages. | A diff is not a diagnosis. False alerts. |
| Listing / NAP consistency | Moz Local $16 to $40 per location [third-party] (https://tekpon.com/software/moz-local/pricing/); Semrush Local $30 / $60 per location [vendor] (https://www.semrush.com/pricing/local/); BrightLocal about $39+ (https://www.brightlocal.com/pricing/); Yext custom (https://www.yext.com/knowledge-center/yext-faq). | Multi-location brands, local-SEO agencies, single-location SMBs. | Scope is third-party directories. None was found to check whether the owner's own pages contradict each other [absence of evidence]. |
| Human / AI mystery shopping, UX testing | UserTesting median about $39,870/year per Vendr (https://www.vendr.com/marketplace/usertesting); Userbrain $49 / $249 (https://www.capterra.com/p/141082/Userbrain/pricing/); mystery shop $40 to $150 per visit (https://trocglobal.com/mystery-shopping-cost/); Secret View EUR 29.99 per visit, Netherlands [vendor] (https://secretview.io/pricing). | UX researchers; multi-site retail and hospitality. | Episodic, per-visit, raw footage. |
| White-label audit tools for agencies | SEOptimer White Label $39, with embeddable lead form $59; My Web Audit $59 / $109 (https://pricingsaas.com/companies/mywebaudit); WooRank $79.99 to $199.99 [third-party] (https://www.capterra.com/p/176630/WooRank/pricing/); AgencyAnalytics $20 to $25 per client [third-party] (https://www.agencyanalytics.com/pricing ; https://www.reportingninja.com/blog/agency-analytics-pricing); Insites from $399 annual only (https://insites.com/pricing/). | Agencies and resellers. The SMB owner is the recipient, never the customer. | Generic output; one-shot. |

Positioning map conclusion (note 02, section 8) [our inference]: the quadrant "customer experience, usable by an owner" is occupied only by human, per-visit services. The quadrant "technical signals, usable by an owner" is crowded and cheap. If the free scan looks like the second quadrant it will be valued at EUR 0 to 15.

## 4. Demand evidence and its limits

### 4.1 Prevalence of problems

| Problem | Finding | Source | Limits |
|---|---|---|---|
| Accessibility | 94.8% of the top one million home pages had detectable WCAG 2 failures in 2025. Missing form labels on 48.2%. | https://webaim.org/projects/million/ | Top sites, not SMBs. Home page only. |
| Mobile speed | 48% of mobile sites passed Core Web Vitals in 2025. | https://almanac.httparchive.org/en/2025/performance | Small local sites under-represented. |
| Speed by platform | Duda 85%, Wix 80%, Shopify 79% pass. Self-hosted WordPress 33 to 40% in one compilation. | https://www.searchenginejournal.com/core-web-vitals-wordpress-and-astro/575818/ ; https://make.wordpress.org/core/2023/12/19/wordpress-performance-impact-on-core-web-vitals-in-2023/ | Mixed months and datasets. |
| Broken links | 35% of sites had broken internal links, 25% broken external links. | Semrush 2016 via https://www.smartcompany.com.au/technology/seo/the-most-common-seo-issues-on-websites-revealed/ | Ten years old; vendor sample. |
| Link decay | 25% of pages that existed between 2013 and 2023 were gone by October 2023. | https://www.pewresearch.org/data-labs/2024/05/17/when-online-content-disappears/ | News, government, Wikipedia. Supports recurring checks. |
| Conflicting business info | 77% of consumers saw conflicting information across directories. | BrightLocal 2021, https://www.brightlocal.com/research/business-listings-trust-report/ | US, vendor, about directories, not one site's pages. |
| Silent form failure | No prevalence figure exists. One developer reports having "audited dozens of production sites where contact forms silently failed for weeks or months". | https://dev.to/formhuntsman/your-contact-form-might-be-broken-and-youd-never-know-5532 | Anecdote from a form-monitor vendor. |

**There is no public figure for broken forms, obstructed buttons or mobile layout faults on SMB sites, and no Belgian or EU measurement of any of these** (note 03, section 2.2). Do not put a prevalence percentage for broken forms on the landing page.

### 4.2 Cost of problems

| Effect | Finding | Source | Limits |
|---|---|---|---|
| Checkout errors | 17% of US shoppers who abandoned a cart cited "website had errors / crashed" (other write-ups: 13 to 15%). | https://baymard.com/lists/cart-abandonment-rate | Self-reported, US. |
| Wrong information | 62% of consumers would avoid a business after finding incorrect information online. | BrightLocal 2023, https://www.brightlocal.com/research/local-business-discovery-trust-report/ | US, vendor, stated intent. |
| Wrong hours | 24% had arrived at a closed business because hours were wrong. | BrightLocal 2018, https://www.brightlocal.com/research/local-citations-trust-report/ | Eight years old, US. |
| Unanswered enquiries | More than 1 in 3 form enquiries to about 30 real-estate brokerages got no response. | https://inman.com/2024/07/30/delprete-secret-shopper-sting-reveals-agents-lose-hosts-of-leads | One industry, small sample. |
| Speed | 0.1 s mobile speed improvement associated with 8.4% more retail conversions. | https://web.dev/case-studies/milliseconds-make-millions | 37 large brands, Google-commissioned, correlational. |

The lead-response studies cannot separate "the form was broken" from "nobody replied". A passive scan detects neither. None of these figures may be applied to a specific prospect (section 10.4).

### 4.3 Do people pay?

| Tool | Public figure | Buyer | Source |
|---|---|---|---|
| Oh Dear (Belgium) | $1M+ ARR, two founders, no free tier [self-reported] | Developers, agencies | https://saasrat.com/blog/oh-dear-founder-interviews/ |
| StatusGator | $17k MRR after 7 years; 100 customers after 5 years [self-reported] | IT teams | https://www.indiehackers.com/post/show-ih-statusgator-a-monitoring-tool-making-17k-mrr-after-7-years-8b61e0f064 |
| SiteGuru | About $400 MRR in 2019 [self-reported] | Small site owners | https://www.starterstory.com/seo-audit-tool |
| Insites | From $399/month; Yell named as customer [vendor] | Agencies, directories | https://insites.com/pricing/ ; https://insites.com/success-stories/yell/ |

Community evidence (extract wording, treat as close paraphrase):

- A site owner had received no enquiries for weeks before staff noticed (https://wordpress.org/support/topic/contact-forms-not-sending-us-inquiries/).
- A form was down at least two months; the fix was a calendar reminder to test manually (https://copyblogger.com/my-contact-form-has-been-broken-for-months/).
- A client's form forwarded to a deleted mailbox for about three months (https://www.engageweb.co.uk/blog/why-you-should-test-your-contact-form).
- For agencies the real failure is "when a client notices a problem before the agency does" (https://www.indiehackers.com/post/i-thought-uptime-monitoring-was-solved-then-i-started-building-one-ab4f35fc35).

Two patterns [our inference from these posts]:

1. The usual cause of lost enquiries is email delivery (deleted mailbox, mail plugin), which a passive scan cannot see.
2. The usual remedy is free: a monthly test submission (https://skiptheagency.pages.dev/blog/contact-form-silently-failing-no-enquiries).

### 4.4 Belgium

| Item | Finding | Source | Limits |
|---|---|---|---|
| Businesses | 1,187,819 VAT-registered enterprises in 2024; 997,481 without employees, about 84% (our calculation). | https://statbel.fgov.be/en/themes/enterprises/vat-registered-businesses/vat-registered-enterprises | Legal units; includes side activities. |
| Websites, firms with 10+ staff | About 87% in 2023, 89% in 2025. | https://statbel.fgov.be/en/themes/enterprises/ict-and-e-commerce-enterprises | Excludes most of our market. |
| Websites, micro-businesses | 58% of Belgian SMEs had their own site. | Sortlist 2020 via https://www.computable.be/?p=10426 | About 100 firms per country. Weak. |
| Who runs the site | About one in four small businesses relied on a son or daughter for webshop or social media. | Telenet Business 2019, https://press.telenet.be/one-in-four-smes-makes-use-of-son-or-daughter-to-manage-webshop-and-social-media | Seven years old. |
| Platforms | WordPress leads: 40.7% (BuiltWith) to 67.8% (Wmtips) of detected CMS sites. | https://trends.builtwith.com/cms/country/Belgium ; https://www.wmtips.com/technologies/cms/country/be/ | Trackers disagree; rank order only. |
| Accessibility law | The European Accessibility Act has applied since June 2025. One Belgian agency reports that Belgian law gives micro-enterprises doing ecommerce a transition period to 2030 rather than an exemption. | https://www.levelaccess.com/compliance-overview/european-accessibility-act/ ; https://www.craftzing.com/our-insights/articles/european-accessibility-act-in-belgium-compliance-complaints-penalties | Belgian point **unverified**. Do not use in sales until checked. |

Belgium works as a test bed, not as the market [our inference, note 03 section 6].

## 5. Complaints about existing tools

| Complaint | Evidence | Source |
|---|---|---|
| Jargon, expertise needed | Screaming Frog ease-of-use is its lowest category score (4.3 vs 4.8 for functionality). Checkly feels too technical for non-developers. | https://www.capterra.com/compare/142169-185765/SE-Ranking-vs-Screaming-Frog-SEO-Spider ; https://g2.com/products/checkly/reviews |
| False positives | A Siteimprove reviewer reports links flagged as broken that were not. Visualping's top G2 con is false alerts from cookie banners, failed loads and Cloudflare challenge pages. | https://www.capterra.com/p/164806/Siteimprove/reviews/?page=2 ; https://www.g2.com/products/visualping/reviews |
| Score variance | Google documents that Lighthouse scores vary run to run without any page change. | https://developers.google.com/web/tools/lighthouse/variability |
| Metered billing | Ahrefs reviewers complain about charges for exceeding credits. Datadog reviewers cite unpredictable cost. | https://ca.trustpilot.com/review/ahrefs.com?page=6 ; https://www.g2.com/products/Datadog/reviews |
| Cancellation traps | Semrush Trustpilot reviews centre on confusing cancellation and refused refunds. Yext reviews describe a 30-day notice requirement and lock-in to another year. | https://www.trustpilot.com/review/semrush.com?page=1 ; https://www.smartcustomer.com/reviews/www.yext.com |
| Legacy price hikes | UptimeRobot reportedly moved legacy users from about $8 to $34/month in July 2025. | https://dev.to/daviddaadams/uptimerobot-alternatives-who-survived-the-2025-price-hike-4765 ; https://lowendtalk.com/discussion/221814/uptimerobot-raised-pricing-by-62-any-one-got-email |
| Annual lock-in | Insites is annual only. | https://insites.com/pricing/ |
| Generic audits read as spam | Search Engine Land calls the typical unsolicited audit email impersonal. An owner reports at least five such pitches a week and discards Gmail-sent ones (via a Reddit mirror, original not opened). | https://searchengineland.com/determine-free-audit-solicitation-email-legit-277833 ; https://lr.us.psf.lt/r/smallbusiness/comments/1bwkzv2/can_we_stop_with_the_cold_emailing_offering_seo |
| Wrong data in outreach | A practitioner sent a prospect four emails with incorrect audit data and rebuilt the audit engine [self-reported]. | https://dev.to/webperfdev/we-sent-a-prospect-4-emails-with-wrong-data-and-fixed-our-entire-audit-engine-3caa |
| Bot walls break tests | Ghost Inspector cannot bypass reCAPTCHA. | https://www.capterra.com/p/156853/Ghost-Inspector/reviews |

G2 pros-and-cons summaries are partly AI-generated by G2 and rest on small counts. They indicate themes, not prevalence.

## 6. Underserved segments

1. **Non-technical owners who need customer-facing problems explained.** Every automated product in the "customer experience" half of the map needs a developer or QA engineer (note 02, section 8).
2. **Dutch- and French-speaking owners.** Clunky is UK/GBP, FunnelsGuard is Dubai/USD, the form tools are US/WordPress, the Belgian tools address developers (note 01, section 5). Demand for localisation is a hypothesis [unverified].
3. **Small agencies and freelancers with 6 to 50 client sites.** A third of maintenance providers manage 6 to 20 sites and 22.5% manage 21 to 50 (https://managewp.com/2021-wordpress-maintenance-survey/) [vendor survey]. Audit generators anchor at $39 to $109 and Insites starts at $399 annual only, leaving the mid-range open [our inference, note 02 section 9.4].
4. **Businesses whose facts change often** (hospitality, clinics, multi-service trades). Listing tools ignore the business's own pages (note 02, section 5.3).
5. **WordPress and WooCommerce sites**, where breakage recurs after updates [our inference, note 03 section 5.2].

## 7. Differentiation we can own

| # | Differentiator | Basis | Status |
|---|---|---|---|
| 1 | "Your website contradicts itself": cross-page consistency of hours, prices, phone, address, shown side by side with screenshots. | No competitor found doing it (note 01, section 5). | Absence of evidence, not proof. Findings are heuristic and must be worded as "differing values" (section 10.4). |
| 2 | Passive first, permission first: "we only look, we never submit without your written authorisation". | No vendor found making this a headline promise (note 01, section 5). FunnelsGuard submits forms. | Also a legal requirement for us (section 10.2). |
| 3 | Owner-readable evidence report: one page, plain language, screenshot on a phone, what to tell the web developer. Publish a real sample. | No competitor sample report was retrievable. | We have not seen competitors' reports. |
| 4 | Live hosted report with "re-checked today: still present / now resolved". | No PDF audit tool has it [our inference, note 02 section 7.4]. | Product work needed. |
| 5 | Belgium/EU localisation: NL/FR/EN, EUR pricing, EU hosting. | Nobody found does this for owners. | Demand unverified. |
| 6 | Agency plan that covers both the prospect report and the monthly "what we caught" client report. | Insites covers the first, FunnelsGuard the form-monitoring half of the second. | Hypothesis; test in agency interviews. |
| 7 | Human-customer framing, not AI-agent readiness. | Competitors are moving to "AI visibility". | Positioning choice. |

What must not be the differentiator: uptime, broken links alone, an SEO score, or price.

## 8. Pricing benchmarks against EUR 29 / 79 / 249

Competitor prices in the currency found; no conversion applied. Sources and tags are in section 2, section 3 and [note 02, section 9](research/02-adjacent-categories.md).

| Faultline tier | Cheaper comparables | Level comparables | Dearer comparables | Assessment (our inference) |
|---|---|---|---|---|
| Free | PageSpeed, UptimeRobot 50 monitors, Screaming Frog 500 URLs, Clunky free scan, FunnelsGuard free daily checks | - | - | The free scan must show at least one screenshot-backed, customer-facing problem and be visibly deeper than a homepage-only check. |
| Starter EUR 29, weekly | Semonto EUR 7; Dead Link Checker $9.95; FormStatus about $10; Uptime.com $20; Velprove $19 | SEOptimer DIY $29; Ahrefs Starter $29; FormStory $29 | CheckView $35; FunnelsGuard $39; Oh Dear EUR 49 | Top of the owner-utility band. **Weekly cadence is the weak point** against free daily and minute-level tools. |
| Professional EUR 79, daily | Uptime.com Essential $67 (5 transaction checks); Checkly Team $64 | WooRank Pro $79.99; FormStory Agency $79 | Ghost Inspector $109 to $125; FunnelsGuard Agency $129 | Well placed. The risk is journey-setup effort, not price. |
| Agency EUR 249 | SEOptimer White Label $39 / $59; My Web Audit $59 / $109; CheckView $110 (unlimited sites) | Ahrefs Standard $249; Semrush Guru $249.95; AgencyAnalytics at 10 clients $200 to $250 | FunnelsGuard Agency Pro $299; Insites from $399 annual only | Credible only with a published client-site allowance. Agencies pay EUR 1.99 per site for WP Umbrella monitoring with white-label reports (https://wp-umbrella.com/pricing). |

Other anchors:

- Agencies bill clients roughly $50 to $150 per site per month for care plans [vendor surveys, WordPress, mostly US] (https://managewp.com/2020-wordpress-maintenance-survey-results-services-fees/ ; https://mainwp.com/web-care-survey-2022-results/). No Belgian figure found [unverified].
- One-off fix: Clunky's sprint at £495 (https://www.clunky.ai/).
- One human mystery-shop visit: $40 to $150 (https://trocglobal.com/mystery-shopping-cost/).
- Annual discounts of about 17 to 25% are common (Semrush, SEOptimer; FunnelsGuard 25%).
- Lifetime-deal anchoring: some agencies will have bought FunnelsGuard for $19 once.

## 9. Brand-name findings

Web-search checks only. Trademark registers (EUIPO, BOIP, UKIPO, USPTO) were not queried. Domain availability could not be observed.

| User of the name | What it is | Proximity | Source |
|---|---|---|---|
| Faultline ("the AI-native monitor your agent can actually operate") | HTTP, SSL, DNS monitoring and incidents for small teams. Very low traction. | Direct | https://www.producthunt.com/p/faultline-2 |
| Faultline (AI incident diagnosis) | Incident-diagnosis agent | Adjacent | https://faultline.chatwoot.com/ |
| Faultline Security | Penetration testing and AI red-teaming | Adjacent and harmful: we must not look like a pentest tool | https://www.producthunt.com/products/faultline-security |
| faultline (open source) | Error tracking; occupies GitHub org name | Adjacent | https://www.serverless.com/examples/faultline |
| Fault Line (London) | Clinical-AI safety testing, GBP 2.3m pre-seed in 2026 | Adjacent, funded, European | https://www.thesaasnews.com/news/fault-line-raises-2-3m-pre-seed/ |

Trademark extracts: no live FAULTLINE registration for software in class 9 or 42 surfaced at the USPTO; live FAULTLINES registration for game software (https://markinton.com/trademark/faultlines-90349344). EUIPO and BOIP: nothing found by web search, which proves nothing [unverified].

Assessment [our inference]: the name is reused by a direct (small) competitor and a pentest firm; search ownership of "Faultline monitoring" is unattainable; and the "fault" metaphor assigns blame, which cuts against the required neutral wording.

**Verdict: keep "Faultline" as an internal codename only. Rename before public launch, after a proper clearance search.**

Candidates, each with a single web search and no register or domain check:

| Name | Quick check | Comment |
|---|---|---|
| Tripstone | No software company hit | Says what the product finds without blaming the owner. Shortlist. |
| Frayline | No software hit; nearest Frayme, Frayt | Keeps the "-line" feel. Shortlist. |
| Loosethread | No product hit in software or website testing | Long; reserve. |
| Hairline | No monitoring product hit | Common word, weak mark. Reject. |
| Sitewarden | Close neighbours FlareWarden, Canary Warden, Siteward (https://www.capterra.com/p/10038772/FlareWarden/ ; https://alternativeto.net/software/canary-warden/about/) | Reject. |

All need: exact-match domain check, EUIPO/BOIP/UKIPO/USPTO search in classes 9 and 42, and a meaning check in Dutch, French and German.

## 10. Risks

### 10.1 Market risks

| Risk | Evidence |
|---|---|
| A passive scan is a one-off purchase: the owner fixes the list and cancels. | Our inference; static brochure sites rarely change (note 03, section 7). Re-break rate is unmeasured. |
| Low willingness to pay among micro-businesses. | SiteGuru about $400 MRR in 2019 (https://www.starterstory.com/seo-audit-tool). SMB SaaS churn benchmarks of 3 to 7% a month [third-party] (https://www.venasolutions.com/blog/saas-churn-rate). At EUR 29 and 5% monthly churn, lifetime revenue is about EUR 580 (our calculation). |
| The pain owners feel (missed enquiries) is mostly email delivery, which passive scanning cannot see. | Section 4.3. |
| Free alternatives. | Section 8, Free row. |
| Crowded low end, new direct entrant with daily free tier and lifetime deal. | Section 2.2, 2.3. |
| Owners cannot act on findings. | Telenet figure in section 4.4; our inference. |
| Evidence base is thin: mostly US, vendor-published or old. Nothing proves Belgian demand. | Section 4. |

### 10.2 Legal risks: scanning

Not legal advice. Statute texts were not read. Items need a Belgian IT lawyer.

- The old Belgian hacking offence (art. 550bis §1 Criminal Code) punishes accessing a system "knowing that he is not entitled to do so"; no special intent is required for external hacking [search extract] (https://ccb.belgium.be/sites/default/files/2024-12/Guide%20CVDP%20part%20II%20Legal%20aspects.pdf ; https://www.const-court.be/public/d/2004/2004-051d.pdf).
- A new Criminal Code entered into force on 1 September 2026 (https://www.justice.belgium.be/en/node/6451). The new article number for hacking was not found, including in a further search on 2026-12-09 [unverified].
- The Belgian ethical-hacking safe harbour (NIS2 Law of 26 April 2024, arts. 22-23) is for vulnerability reporting to the CCB (https://ccb.belgium.be/en/node/1871). It does not fit a commercial sales scanner [our inference].
- robots.txt rules "are not a form of access authorization" (https://www.rfc-editor.org/rfc/rfc9309), but ignoring them is evidence that access was known to be unwanted [our inference].
- Site terms can restrict scraping by contract (CJEU Ryanair v PR Aviation, https://www.pinsentmasons.com/out-law/news/website-operators-can-prohibit-screen-scraping-of-unprotected-data-via-terms-and-conditions-says-eu-court-in-ryanair-case).

Working line [our inference]: read-only loading of linked public pages as an identified, rate-limited, robots-respecting bot is defensible. Form submission, login, URL guessing, cart actions and vulnerability probing are over the line without the owner's authorisation.

### 10.3 Legal risks: outreach (the highest legal risk in the plan)

| Country | Rule for unsolicited B2B email | Source |
|---|---|---|
| Belgium | Prior consent required (art. XII.13 Code of Economic Law). Exemptions: own customers for similar products; impersonal addresses of legal persons. Fines reported up to EUR 200,000. That sole traders fall outside the exemption is our inference. | https://legalnews.be/handel-consument/toestemming-voor-elektronische-direct-marketing-claeys-engels/ ; https://cms.law/en/int/expert-guides/cms-expert-guide-to-data-protection-and-cyber-security-laws/belgium |
| Belgium, phone | Do Not Call Me list covers natural and legal persons; lists must be scrubbed; fines up to EUR 80,000. | https://www.dncm.be/en/purchase_the_list/legislation |
| Netherlands | Prior consent, applies to legal persons since 1 October 2009; narrow exception for addresses published for receiving offers. | https://www.dezaak.nl/marketing-sales/e-mailmarketing/welke-zakelijke-relaties-mag-u-nog-e-mailen/ |
| France | Allowed without prior consent to generic addresses or on a subject related to the recipient's profession, with notice and opt-out. | https://www.economie.gouv.fr/entreprises/obligation-entreprise-envoi-courriel-newsletters |
| Germany | Prior express consent required, B2B included (§ 7 UWG). | https://www.ihk-muenchen.de/email-marketing/ |
| UK | No consent needed for corporate subscribers; sole traders and most partnerships are treated as individuals. | https://ico.org.uk/for-organisations/direct-marketing-and-privacy-and-electronic-communications/business-to-business-marketing/ |
| US | Opt-out regime, no B2B exception; postal address and working opt-out required. | https://www.ftc.gov/business-guidance/resources/can-spam-act-compliance-guide-business |

### 10.4 Legal risks: data protection and claims

- GDPR applies to natural persons acting professionally, such as named work addresses (https://commission.europa.eu/law/law-topic/data-protection/rules-business-and-organisations/application-regulation/do-data-protection-rules-apply-data-about-company_en). Assume every scan contains personal data. We are controller for prospect and free scans, processor for customer monitoring [our analysis, unverified].
- Regulators differ on scraping: the Dutch AP is restrictive (https://iapp.org/news/a/netherlands-dpa-issues-guidance-against-web-scraping), CNIL accepts legitimate interest with safeguards (https://www.cnil.fr/en/legal-basis-legitimate-interests-focus-sheet-measures-implement-case-data-collection-web-scraping).
- Belgian commercial law prohibits acts contrary to fair market practices, including denigration (art. VI.104 CEL, https://economie.fgov.be/en/legislation/book-vi-code-economic-law). Whether truth is a defence was not confirmed [unverified].
- EU AI Act art. 50 transparency obligations became applicable on 2 August 2026 [exact dates unverified] (https://www.morganlewis.com/blogs/sourcingatmorganlewis/2026/08/eu-ai-acts-transparency-rules-what-went-into-effect-on-2-august).

Consequences for the product [our inference]: describe dated observations, never "your site is broken"; never quantify lost revenue for a specific business; say "differing values", not "wrong"; keep reports private, tokenised and `noindex`; let an LLM explain a finding but never create one.

## 11. Open items, in priority order

1. Open funnelsguard.com and its pricing page; sign up for the free tier and run it on a test site.
2. Run Clunky's free scan and request a Customer Check; look for any monitoring plan.
3. Founder to confirm whether Inquirail exists.
4. Re-check prices that anchor our tiers: SEOptimer, Insites, Oh Dear, Semonto, CheckView, FormStory, WP Umbrella, AgencyAnalytics, Uptime.com.
5. Lawyer: new Criminal Code article for hacking; Royal Decree of 4 April 2003 scope and sole traders; LIA and art. 14 notice; denigration wording; AI Act role.
6. Read Reddit by hand (r/smallbusiness, r/webdev, r/agency, r/Wordpress) and collect real quotes with URLs.
7. Trademark and domain clearance for the shortlisted names.
8. Verify the Belgian accessibility-law point at FPS Economy before any sales use.
