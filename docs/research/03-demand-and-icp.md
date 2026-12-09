# 03 - Demand evidence and ideal customer profile

Research date: 2026-12-09. Scope: is there evidence that SMB websites are broken often enough, and that someone pays to be told, to justify Faultline? Who should we sell to first?

## 0. Read this first: how far to trust this note

- **No source page could be opened.** This session's network policy refused every direct fetch (webaim.org, baymard.com, ec.europa.eu, statbel.fgov.be, almanac.httparchive.org all failed to resolve). Every number below comes from web-search extracts of the cited URL, not from reading the page in full. Open the URL before putting a number in a deck.
- **Reddit could not be searched at all** (the search tool rejects reddit.com). The brief asked for r/smallbusiness, r/webdev and r/agency quotes. There are none here. That gap is real and is listed as a validation task in section 9.
- **Forum "quotes" are search-extract wording.** Where text is in quotation marks it is as the search tool returned it. Treat it as close paraphrase until checked against the page.
- Confidence tags used below:
  - **[primary extract]**: text returned from the original publisher's own page.
  - **[secondary]**: a third party reporting someone else's number.
  - **[vendor]**: published by a company that sells a related product. Expect bias.
  - **[unverified]**: could not be confirmed.
- No statistic, customer or quote was invented. Where I calculated something, it says "my calculation".

## 1. Summary

1. **The problem is real but the best prevalence data is about large samples of all websites, not SMB sites specifically.** Nobody has published a credible, recent measurement of "what share of small-business sites have a broken contact form". That number does not exist in public. Faultline's own scans could produce it, which is both a gap and a marketing asset.
2. **The strongest hard numbers are for accessibility and speed.** 94.8% of the top one million home pages had automatically detectable WCAG failures in 2025 (WebAIM). Only 48% of mobile sites passed Core Web Vitals in 2025 (HTTP Archive). These are the checks owners care about least.
3. **The evidence for the thing owners care about most (lost enquiries) is anecdotal.** Many developer and agency posts describe forms that silently failed for weeks or months. They are consistent with each other, but they are stories, and several come from people selling form monitors.
4. **Proof that people pay for monitoring exists, but the payers are technical.** Oh Dear (Belgian, two founders, no free tier) reports $1M+ ARR. Its buyers are developers and agencies. I found no public revenue figure for any tool selling website monitoring directly to non-technical owners.
5. **Agencies are the best first customer, and the numbers show why.** They already charge clients roughly $25-160 per site per month for care plans, manage 6-50 sites each, and already buy white-label audit tools as sales aids at up to $399/month. But their monitoring tooling costs EUR 1-2 per site, so the Agency plan must be sold as a client-winning and client-keeping tool, not as monitoring.
6. **Belgium is a small market with a weak micro-business tail.** About 1.19 million VAT-registered enterprises, of which about 84% have no employees. Official website statistics only cover firms with 10+ staff (about 87-89% have a site). For micro-businesses the only figure found is a small 2020 survey (58%).
7. **Biggest risk: a passive scan is a one-off purchase.** The owner fixes the list and cancels. Monitoring only stays valuable if things keep breaking, and for a five-page brochure site they mostly do not.

## 2. How often are SMB websites broken?

### 2.1 What the data says

| Problem | Finding | Source, year | Tag | Limits |
|---|---|---|---|---|
| Accessibility | 94.8% of home pages had detectable WCAG 2 failures (95.9% in 2024). Low-contrast text on 79.1%, missing alt text 55.5%, missing form labels 48.2%, empty links 45.4%. | WebAIM Million, 2025. https://webaim.org/projects/million/ | primary extract | Top one million home pages, not SMB sites. Automated detection only, so a floor. Home page only. |
| Slow pages (mobile) | 48% of mobile sites had good Core Web Vitals in 2025, up from 44% (2024) and 36% (2023). So about half fail. | HTTP Archive Web Almanac, 2025. https://almanac.httparchive.org/en/2025/performance | primary extract | Only sites with enough Chrome traffic to appear in the dataset. Tiny local sites are under-represented. |
| Slow pages by platform | Good Core Web Vitals: Duda 85%, Wix 80%, Shopify 79%. Self-hosted WordPress far lower (33-40% in one compilation; 36.4% on mobile in WordPress's own 2023 report). | SEJ on HTTP Archive technology report, 2026. https://www.searchenginejournal.com/core-web-vitals-wordpress-and-astro/575818/ ; WordPress core team, 2023. https://make.wordpress.org/core/2023/12/19/wordpress-performance-impact-on-core-web-vitals-in-2023/ ; https://colorlib.com/wp/site-speed-statistics/ | secondary | Figures from different months and datasets. The WordPress gap is consistent across all of them. |
| Broken links | 35% of sites had broken internal links, 25% had broken external links. | Semrush, 100,000 sites / 450 million pages, 2016, via https://www.smartcompany.com.au/technology/seo/the-most-common-seo-issues-on-websites-revealed/ ; original at https://www.semrush.com/blog/semrush-study-on-site-seo-issues/ | secondary, vendor | Ten years old. Sample is sites that Semrush users chose to audit. |
| Link decay over time | 25% of pages that existed between 2013 and 2023 were gone by October 2023. 23% of news pages and 21% of government pages contained at least one broken link. | Pew Research Center, 2024. https://www.pewresearch.org/data-labs/2024/05/17/when-online-content-disappears/ | primary extract | News, government and Wikipedia pages. Shows links rot continuously, which supports recurring checks. |
| Checkout quality | 91% of European ecommerce sites made at least five "basic errors" in checkout (94% in 2021). | Stripe, State of European Checkouts 2022. https://stripe.com/guides/state-of-european-checkouts-2022 | vendor | Top ecommerce sites, not SMBs. "Errors" are mostly UX omissions (no wallet, no address autocomplete), not broken functionality. Do not present as "91% of checkouts are broken". |
| Conflicting business info | 85% of consumers found incorrect or incomplete information on a business listing in the past year; 77% saw conflicting information across directories. | BrightLocal Business Listings Trust Report, 2021. https://www.brightlocal.com/research/business-listings-trust-report/ | vendor | US consumers, about 1,000 respondents. About directory listings, not conflicts between pages of one website. Closest available proxy for Faultline's consistency check. |
| Silent form failure | No prevalence figure exists. One developer reports having "audited dozens of production sites where contact forms silently failed for weeks or months". | https://dev.to/formhuntsman/your-contact-form-might-be-broken-and-youd-never-know-5532 | vendor, anecdote | Author sells a form monitor. Not a measurement. |

### 2.2 What is missing

- **No public figure for broken forms, obstructed buttons, or mobile layout faults on SMB sites.** Vendor blogs assert these are "one of the most common technical issues" (https://www.shotlistmarketing.com/post/broken-contact-form-small-business) without data.
- **No Belgian or EU measurement of any of these.**
- Consequence: do not put a prevalence percentage for broken forms on the landing page. Instead, run our own scan of a few hundred Belgian SMB sites and publish it (section 9, experiment 1).

## 3. What does a broken or slow site cost?

| Effect | Finding | Source, year | Tag | Limits |
|---|---|---|---|---|
| Checkout errors | 17% of US shoppers who abandoned a cart said "website had errors / crashed". Other write-ups of the same research give 13-15%. | Baymard Institute. https://baymard.com/lists/cart-abandonment-rate | primary extract | Self-reported survey, US adults. Study year behind the 17% not confirmed. |
| Speed and conversion | A 0.1 second mobile speed improvement was associated with 8.4% more retail conversions and 10.1% more in travel. | Deloitte and 55 for Google, "Milliseconds Make Millions", 2020. https://web.dev/case-studies/milliseconds-make-millions | primary extract | 37 large brands, four weeks, commissioned by Google. Correlational. Not small businesses. |
| Speed and abandonment | 53% of mobile visits abandoned if a page takes over 3 seconds. | Google, 2016. https://blog.google/products/admanager/the-need-for-mobile-speed/ | primary extract | Ten years old, 3,700 sites, Google's own data. Heavily over-quoted. Avoid leaning on it. |
| Slow lead response | Firms that contacted a lead within one hour were about 7 times more likely to qualify it. 23% of 2,241 audited US companies never responded. | Oldroyd, McElheran, Elkington, Harvard Business Review, 2011. https://scholarsarchive.byu.edu/facpub/9711 | secondary | 15 years old. Figures taken from summaries, not the article. |
| Leads never answered | 33% of companies made no attempt to respond to a web enquiry (up from 5% in 2020). | Conversica, 2023. https://www.conversica.com/wp-content/uploads/2023/05/2023-Conversica-Sales-Effectiveness-Report.pdf | vendor | Vendor sells AI follow-up. Mid-size and large firms. |
| Leads never answered | More than 1 in 3 online form enquiries to about 30 real-estate brokerages got no response. | Mike DelPrete, reported by Inman, 2024. https://inman.com/2024/07/30/delprete-secret-shopper-sting-reveals-agents-lose-hosts-of-leads | secondary | One industry, US, small sample. |
| Wrong information | 62% of consumers would avoid a business after finding incorrect information online. | BrightLocal, 2023. https://www.brightlocal.com/research/local-business-discovery-trust-report/ | vendor | US survey, stated intent. |
| Wrong opening hours | 51% said incorrect opening hours damaged trust; 24% had arrived when a business was closed because hours were wrong. | BrightLocal, 2018. https://www.brightlocal.com/research/local-citations-trust-report/ | vendor | Eight years old, US. |
| Restaurants | 77% of diners likely to visit a restaurant's website first; 68% had been discouraged from visiting by a website. | MGH survey of 1,101 US adults, 2019. https://www.restaurantdive.com/news/77-of-diners-visit-restaurant-websites-before-going-survey-finds/562008/ | secondary | Agency-run survey, US, 2019. Toast found only 32% "always" check (https://pos.toasttab.com/blog/on-the-line/restaurant-reviews-and-ratings-data). |

**Reading this honestly:** the lead-response studies show that enquiries often go unanswered, but they cannot separate "the form was broken" from "nobody replied". Passive scanning cannot detect either. Only the Professional tier's authorised journey test, which confirms the message arrived, addresses the pain these studies describe. That is an argument for making delivery confirmation the core paid feature.

## 4. Do people pay for monitoring?

### 4.1 Public revenue and customer figures

| Tool | What it sells | Public figure | Source | Buyer |
|---|---|---|---|---|
| Oh Dear (Belgium) | Uptime, broken links, mixed content, certificates | $1M+ ARR, two founders, no employees, no funding, no free tier | https://saasrat.com/blog/oh-dear-founder-interviews/ ; https://www.indiehackers.com/post/X876kKI7Olsf4YBI8FWb [secondary, self-reported] | Developers and agencies |
| UptimeRobot | Uptime | "3.5M+ users". Free tier of 50 monitors. Paying count not disclosed. | https://uptimerobot.com/customers/ [vendor] | Developers |
| Pingdom | Uptime, speed | Acquired by SolarWinds in 2014 for about $67M cash; "more than 500,000 users" | SEC 10-Q https://www.sec.gov/Archives/edgar/data/0001428669/000142866914000054/swi-2014930x10q.htm ; https://www.apmdigest.com/solarwinds-acquires-pingdom | Developers, IT |
| StatusGator | Status-page aggregation | $17k MRR after 7 years; "100 customers finally after 5 years" | https://www.indiehackers.com/post/show-ih-statusgator-a-monitoring-tool-making-17k-mrr-after-7-years-8b61e0f064 [self-reported, undated] | IT teams |
| Hyperping | Uptime | $15K MRR | https://superframeworks.com/blog/hyperping [secondary, undated] | Developers |
| SiteGuru | SEO audit plus broken links | About $400 MRR | https://www.starterstory.com/seo-audit-tool [self-reported, 2019] | Small site owners, marketers |
| Unnamed | Website proofreading and broken-link SaaS | $64.4k trailing-twelve-month revenue, listed for sale | https://app.acquire.com/public/ox7klkm0w4-automated-website-proofreading-broken-link-saas-64k-arr-80-growth [seller claim] | Unknown |
| Insites | White-label website audits for agencies | Pricing "starts at $399 a month", annual only. Customer count not found. Yell named as a customer. | https://insites.com/pricing/ ; https://insites.com/success-stories/yell/ [vendor] | Agencies, directories |

What this shows:

- **Monitoring is a proven category, but it took years and the buyers are technical.** StatusGator needed five years to reach 100 customers. Oh Dear's founders credit an audience built over about 20 years.
- **The one tool aimed at small site owners (SiteGuru) was at $400 MRR in 2019.** That is one data point and seven years old, but it is the only one found for our intended end customer, and it is not encouraging.
- **The highest price point found (Insites at $399/month) is paid by agencies for a sales tool,** not by owners for monitoring.
- The direct competitor found in note 01, FunnelsGuard, launched on 2026-12-08 and has no traction data.

### 4.2 Forum and community evidence

Reddit could not be searched. What was found elsewhere:

- Hacker News, "Ask HN: Why is hosting a contact form so difficult?": a commenter's list of how a self-built form evolves includes "realize messages wern't being sent for a few weeks, because something went wrong/out of disk space/some random glitch, and add monitoring". https://news.ycombinator.com/item?id=39664483 [extract]
- Hacker News: "sometimes, the people running the business don't even know they have a website, or that the leads are going somewhere". https://news.ycombinator.com/item?id=46638596 [extract; thread started by a vendor of an AI chat widget]
- Shopify Community, "PSA: your Shopify contact form might be silently dropping leads": describes a store whose form stopped delivering for nine days. https://community.shopify.com/t/psa-your-shopify-contact-form-might-be-silently-dropping-leads-heres-how-to-check/666996 [extract; may be a vendor post, unverified]
- WordPress.org support, "Contact Forms Not Sending Us Inquiries": site owner had received no enquiries for weeks before staff noticed. https://wordpress.org/support/topic/contact-forms-not-sending-us-inquiries/ [extract]
- Copyblogger, "My contact form has been broken for months": form down at least two months; the author's fix was a calendar reminder to test manually. https://copyblogger.com/my-contact-form-has-been-broken-for-months/ [extract]
- Engage Web (UK agency): a client's form forwarded to a deleted mailbox, losing about three months of leads. https://www.engageweb.co.uk/blog/why-you-should-test-your-contact-form [extract]
- Indie Hackers, February 2026: founder of a three-client side agency built an uptime monitor after "one of their clients' sites went down and they didn't know about it until the client called". https://www.indiehackers.com/post/i-built-an-uptime-monitor-for-web-agencies-heres-what-i-learned-587f26e415 [extract]
- Indie Hackers, builder of an agency monitor: the real failure for agencies is "when a client notices a problem before the agency does". https://www.indiehackers.com/post/i-thought-uptime-monitoring-was-solved-then-i-started-building-one-ab4f35fc35 [extract]

Two patterns matter:

1. **The typical cause is email delivery, not a visibly broken form** (deleted mailbox, SPF record, mail plugin). A passive scan cannot see this.
2. **The usual remedy people reach for is free:** a calendar reminder and a monthly test submission. One source says so directly: "a monthly test submission from your phone tells you the same thing for free if form volume is low" (https://skiptheagency.pages.dev/blog/contact-form-silently-failing-no-enquiries).

Also note how many of these posts are written by people launching form monitors. That signals a crowded field of small entrants more than it signals buyer demand.

## 5. Segments

### 5.1 Agencies and freelancers running care plans

**What they charge clients:**

| Source | Finding | Tag |
|---|---|---|
| ManageWP survey, 2020 | Average $67 per site per month for single-tier plans (457 respondents); median $160 for the top tier. https://managewp.com/2020-wordpress-maintenance-survey-results-services-fees/ | vendor survey |
| ManageWP survey, 2021 | Single-tier average about $153 per site per month (408 respondents). 33% of providers maintain 6-20 sites, 22.5% maintain 21-50. https://managewp.com/2021-wordpress-maintenance-survey/ | vendor survey |
| MainWP survey, 2021 and 2022 | 61.1% charged $25-100 per month in 2021, 56.9% in 2022; 27.5% charged $100-200 in 2021. Priced per client. https://mainwp.com/the-mainwp-2021-web-care-survey-learned/ ; https://mainwp.com/web-care-survey-2022-results/ | vendor survey |
| Codeable, via BSS Commerce | Typical small-business care plan $100-300 per month. https://bsscommerce.com/services/blog/wordpress-maintenance-pricing/ | secondary |
| Seahawk Media | $49 to $299 per month. https://seahawkmedia.com/maintenance/wordpress-website-care-plans-guide/ | vendor |

The jump from $67 (2020) to $153 (2021) in ManageWP's survey is too large to be a real one-year change. Treat the range as roughly $50-150 per site per month. All are self-selected surveys of each vendor's own users, WordPress-only, mostly US. No Belgian care-plan pricing was found. **[unverified for Belgium]**

**What they pay for tooling:**

| Tool | Price | Source |
|---|---|---|
| WP Umbrella | EUR 1.99 per site per month, including uptime, performance, PHP error monitoring and white-label client reports | https://wp-umbrella.com/pricing [vendor] |
| ManageWP | Add-ons from $1 per site per month (uptime, white label, client reports, link monitor) | https://managewp.com/pricing ; https://www.g2.com/products/managewp/pricing |
| SE Ranking Agency Pack | $69 per month add-on (older pages say $50), annual plans only, on top of a base plan | https://seranking.com/pricing.html ; https://help.seranking.com/hc/en-us/articles/16333590268572-Agency-Pack-FAQ |
| SEOptimer white label | From $39 per month; $59 with embeddable audit widget | https://dev.to/2gelbuy/best-white-label-seo-software-for-agencies-in-2026-2afb [third-party] |
| Insites | From $399 per month, annual only, pay per audit, white-label reports, lead-generation widgets | https://insites.com/pricing/ [vendor] |
| Vendasta Snapshot Report | Automated prospect audit where each gap maps to a product the agency resells. Price not found. | https://vendasta.com/platform/snapshot [vendor] |

**How agencies resell these tools.** Two distinct uses, with very different budgets:

- **Monitoring as cost of goods.** Bundled invisibly into the care plan and reported monthly under the agency's brand. Budget is EUR 1-2 per site. Faultline's Agency plan at EUR 249 works out to EUR 12.45 per site for a 20-site agency (my calculation), six times the going rate and 8-25% of what the agency bills that client.
- **Audit as sales tool.** A branded audit of a prospect's site, used to open a conversation or embedded as a lead-capture widget. Insites charges $399 a month for this and names a churn reduction at Yell as a result. Vendasta claims clients who receive regular reports churn 47% less (https://www.vendasta.com/blog/vendasta-client-churn-study/, vendor analysis, method not shown).

**Implication:** agencies will not pay EUR 249 for monitoring. They may pay it for a tool that wins and keeps clients. The Agency plan should lead with white-label prospect reports and monthly client reports, and Faultline's founder-led sales motion (scan a prospect, send an evidence-backed report) is exactly the workflow agencies already pay for. Consider a lower entry tier for freelancers with 5-10 sites; the ManageWP data says a third of providers are in the 6-20 site band.

### 5.2 WordPress local businesses with booking or quote forms

- **Why they fit:** WordPress has the worst speed pass rates of the major platforms (section 2.1) and the most moving parts (plugins, themes, self-managed mail). Breakage recurs after updates, which supports monitoring over a one-off scan.
- **Why they are hard:** micro-businesses, low software spend, and the fix requires a developer they may not have. The form-monitoring tools in note 01 already serve this group at $9-49 per month.
- **Best reached through** their agency or freelancer (segment 5.1), not directly.

### 5.3 Ecommerce (Shopify, WooCommerce)

- **Why they fit:** revenue is directly tied to the site, so the cost of a fault is easy to state. Baymard's 13-17% "errors / crashed" figure is the best outcome statistic in this note.
- **Why they are hard:** Shopify sites already score well on speed (79% pass) and the checkout is hosted by Shopify, so there is less to find. WooCommerce stores have more faults but checkout testing needs authorisation (a later phase).
- **Belgium:** about 10,489 Shopify stores (StoreCensus, September 2026, https://api.storecensus.com/stores/country/belgium **[third-party, unverified]**). WooCommerce leads Belgian ecommerce platforms at 41.2% versus Shopify 8.3% on one tracker (https://www.wmtips.com/technologies/e-commerce/country/be/) and 19% versus 16% on another (BuiltWith via Statista, 2023, https://statista.com/statistics/1053152/e-commerce-software-market-share-in-belgium). The trackers disagree widely; treat as directional.

### 5.4 Hospitality (restaurants, hotels, B&Bs)

- **Why they fit:** opening hours, menus and prices change often and live on several pages, so the consistency check has something to find. Consumer surveys link wrong hours to lost visits (section 3).
- **Why they are hard:** bookings usually run through a third-party widget the owner cannot fix. Margins are thin and owner attention is scarce. Hotel "booking friction" figures are all vendor reports (for example RateGain's "up to 25% of direct revenue", https://uno.rategain.com/direct-booking-friction-report-apmea-2026/).
- No evidence found of hospitality owners paying for website monitoring. **[unverified]**

## 6. Belgium and EU specifics

| Item | Finding | Source | Limits |
|---|---|---|---|
| Number of businesses | 1,187,819 VAT-registered enterprises in 2024. 997,481 have no employees, about 84% (my calculation). | Statbel table, https://bestat.statbel.fgov.be/bestat/api/views/7347cfd8-225b-4a90-8eaa-0c9c67ea3023/result/HTML ; context at https://statbel.fgov.be/en/themes/enterprises/vat-registered-businesses/vat-registered-enterprises | Table title and definitions not seen. Legal units, includes side activities and holding entities. |
| Website share, firms with 10+ staff | Belgium about 86.6-87% in 2023, 89% in 2025. Flanders 90%, Wallonia 80%, Brussels 83% (2023). | Statbel, https://statbel.fgov.be/en/themes/enterprises/ict-and-e-commerce-enterprises ; mirror of Eurostat isoc_ciweb at https://web-directory.net/en/insights/indicators/enterprises-with-a-website/ | Excludes firms under 10 staff, which is most of our market. |
| Website share, EU | 78.1% of enterprises in 2023; 75.6% of small versus 94.7% of large. | Eurostat, https://ec.europa.eu/eurostat/statistics-explained/index.php/E-business_integration | Same 10+ staff limit. |
| Website share, micro-businesses | 58% of Belgian SMEs had their own website. | Sortlist, 2020, via https://www.computable.be/?p=10426 | 500 firms across five countries, so roughly 100 per country. Old. Weak. An FCR Media study reportedly found one in four Belgian SMEs without a site (https://www.fcrmedia.com/press-barely-involved-in-e-commerce, **unverified**). |
| Digital maturity | 84.35% of Belgian SMEs reached basic digital intensity in 2025 (EU SME average 71%). Only 20% of micro-enterprises use basic digital tools versus 65% of medium-sized ones. | UNIZO citing the Belgian Digital Economy Overview, https://www.unizo.be/ondernemersgids/bedrijfsvoering/digitalisering/digitale-strategie ; Eurostat, https://ec.europa.eu/eurostat/web/interactive-publications/digitalisation-2026 ; https://blog.forumforthefuture.be/nl/article/digitalisering-van-kmos-belgie-bij-de-top-van-europa-maar-de-kleinste-bedrijven-hebben-wel-achterstand-op-de-grotere/28271 | "SME" in the 84% figure again means 10+ staff. The micro gap is the important part. |
| Who runs the site | About one in four Belgian small businesses relied on a son or daughter for webshop or social media. 46% had no time for digital commerce. | Telenet Business / Indiville, 500+ managers of firms under 50 staff, 2019. https://press.telenet.be/one-in-four-smes-makes-use-of-son-or-daughter-to-manage-webshop-and-social-media | Seven years old. Sponsor sells business connectivity. |
| Retail webshops | 88% of surveyed SME retailers had a webshop in 2024 (69% in 2018). Only four in ten call it profitable. | UNIZO, 276 retailers in Flanders and Brussels. https://www.unizo.be/berichten/pers/recordaantal-webshops-bij-kmos | Small, self-selected member sample. |
| .be domains | About 1.7 million active .be names at end of 2025; 207,776 new registrations in 2025; total down 1%. | DNS Belgium, https://www.dnsbelgium.be/en/annual-report-2025 ; total via https://btw.media/en/dns-belgium-and-the-price-of-boring-trust | Total is from a third-party blog. Domains are not websites. |
| Platforms | WordPress is the leading CMS in Belgium: 40.7% (BuiltWith) to 67.8% (Wmtips) of detected CMS sites. Wix about 11-12%. Drupal 14.7% on Wmtips. | https://trends.builtwith.com/cms/country/Belgium ; https://www.wmtips.com/technologies/cms/country/be/ ; https://www.aguko.com/tech/wix/be | Trackers disagree by 27 points on WordPress. Agree on rank order only. |
| Accessibility law | The European Accessibility Act has applied since June 2025. The EU text exempts micro-enterprises providing services. One Belgian agency reports that Belgian law gives micro-enterprises doing ecommerce only a transition period to 2030, not an exemption. | https://www.levelaccess.com/compliance-overview/european-accessibility-act/ ; https://www.craftzing.com/our-insights/articles/european-accessibility-act-in-belgium-compliance-complaints-penalties | The Belgian point is from one secondary source. **Unverified.** Check the FPS Economy text before using it in sales. If true, it is a dated, legal reason for Belgian webshops to buy. |

**Rough market shape (my reasoning, not a sourced figure):** firms with 10+ staff are a small minority of the 1.19 million and mostly have agencies or in-house staff. The 997,000 no-employee entities include many with no customer-facing site at all. The reachable direct market in Belgium is therefore far smaller than the headline count suggests, and three languages split it further. Belgium works as a test bed, not as the market.

## 7. Risks

1. **Low willingness to pay among micro-businesses.** No tool selling monitoring to non-technical owners has published meaningful revenue. The only data point is SiteGuru at $400 MRR (2019). Benchmarks put SMB SaaS monthly churn at 3-7% (https://www.venasolutions.com/blog/saas-churn-rate, secondary); SaaStr says about 3% a month "almost no matter what you do" (https://www.saastr.com/the-challenge-with-smb-saas). At EUR 29 a month and 5% monthly churn, lifetime revenue is about EUR 580 per customer (my calculation: 29 / 0.05). That does not pay for founder-led manual outreach.
2. **Churn after fixes.** A passive scan produces a finite list. Once fixed, weekly reports say "all good" and the subscription looks pointless. Static brochure sites rarely change.
3. **Vitamin, not painkiller.** The checks with the best data (accessibility, speed) are ones owners do not feel. The pain owners do feel (missed enquiries) is mostly caused by mail delivery, which passive scanning cannot detect.
4. **Free alternatives.** UptimeRobot gives 50 monitors free. Google's PageSpeed and Lighthouse are free. Free broken-link checkers are plentiful. Clunky AI offers a free website check (note 01). A monthly manual test submission costs nothing.
5. **Crowded low end.** Form monitors at $9-49 a month, and FunnelsGuard at $39/129/299 with a $19 lifetime deal (note 01). Indie Hackers lists many new uptime tools with $0 revenue.
6. **Owners cannot act on findings.** If a son, daughter or long-gone freelancer built the site, a list of faults creates anxiety but no fix. The buyer who can act is the agency.
7. **Unsolicited reports can backfire.** Cold "your website is broken" messages resemble a well-known spam pattern. Under GDPR and Belgian rules on unsolicited electronic communication, emailing sole traders needs care. **Not researched here; needs legal input.**
8. **Evidence base is thin.** Most supportive statistics are US, vendor-published, or over five years old. Nothing here proves Belgian demand.

## 8. Ranked ICP and qualification criteria

| Rank | Segment | Why this rank | Entry offer |
|---|---|---|---|
| 1 | Small web and marketing agencies and freelancers with 10-50 client sites on care plans (Belgium, Netherlands first) | Already bill $50-150 per site. Already buy audit tools. Can act on findings. One sale covers many sites. Churn is tied to their client base, not to one fixed list. | White-label prospect audits plus monthly client report |
| 2 | WooCommerce and WordPress shops with 2-20 staff and visible online revenue | Clear money at stake. Faults recur after plugin updates. Possible Belgian accessibility deadline. | Free scan, then Professional with authorised checkout test |
| 3 | Appointment-driven local services with high value per lead (dentists, clinics, lawyers, installers, contractors) | One lost enquiry is worth more than a year of Starter. | Scan plus delivery-confirmed form test |
| 4 | Hospitality with own booking flow and several pages of hours and prices | Consistency check finds real faults. Thin margins and third-party widgets limit action. | Free scan as lead magnet only |
| 5 | Solo micro-businesses with brochure sites | Largest count, lowest spend, highest churn, cannot fix findings. | Free scan only. Do not spend sales time. |

**Qualification criteria (agency):**

- Manages 10 or more client sites and charges a recurring maintenance fee.
- Already sends clients some monthly report, or wants to.
- Does outbound prospecting, or has lost a client after a fault the client found first.
- Mostly WordPress or WooCommerce clients.
- Disqualify: project-only agencies with no retainers; agencies already on Insites or with in-house QA.

**Qualification criteria (direct SMB):**

- The website is a primary source of enquiries, bookings or orders (ask what share).
- A lead or order is worth at least EUR 100.
- The site changes at least monthly, or runs on WordPress with plugins.
- Someone is named who can fix problems within a week.
- The free scan found at least one fault that blocks a customer action, not just accessibility or speed warnings.
- Disqualify: no one to fix; site is a static page; owner cannot say where enquiries come from.

## 9. Cheapest validation experiments, in order

Run these before building anything beyond the current scanner.

| # | Experiment | Cost | Proceed if | Stop or rethink if |
|---|---|---|---|---|
| 1 | **Prevalence scan.** Run the existing scanner on 200-300 Belgian SMB sites sampled from a public directory, across four or five sectors. Record the share with a customer-blocking fault (dead contact link, form that will not submit, unreachable booking page, conflicting hours). | A few days, no spend | 20% or more have a customer-blocking fault | Under 10%. Then passive scanning has too little to sell. |
| 2 | **Agency interviews.** Fifteen conversations with Belgian and Dutch agencies and freelancers. Ask what they pay for monitoring and audits today, and show a white-label sample report. Ask for a paid pilot at EUR 99-249. | Two weeks | 3 or more of 15 commit money or a signed pilot | Zero commitments, or all say EUR 2 per site is their ceiling |
| 3 | **Manual report outreach.** Send 50 personalised evidence reports from experiment 1 to owners with a blocking fault. Track replies, calls booked, and payments. Get legal advice on the outreach first. | One to two weeks | 5 or more replies and 2 or more paying | Under 2 replies, or complaints |
| 4 | **Fake-door pricing test.** Landing page in Dutch and French with a free scan and visible prices. After the scan, offer monitoring behind a real payment form. | A weekend plus a small ad budget | 2% or more of completed scans start checkout | Under 0.5% |
| 5 | **Re-break rate.** Rescan the experiment-1 sample weekly for six weeks. Count sites where a new customer-blocking fault appears. | Automated | 5% or more develop a new fault in six weeks | Under 2%. Then sell audits, not monitoring. |
| 6 | **One-off versus subscription.** Offer half of experiment-3 prospects a one-off EUR 49-99 report and half the EUR 29 subscription. | No extra cost | Subscription take-up is comparable | One-off wins clearly. Then follow Clunky's model (note 01) of paid audit plus fix. |
| 7 | **Read the Reddit threads by hand.** Search r/smallbusiness, r/webdev, r/agency, r/Wordpress for "contact form not working", "care plan pricing", "client found the bug first". Collect real quotes with URLs. | Two hours | Fills the gap this note could not | n/a |

Experiments 1 and 5 use what is already built and answer the two questions the public evidence cannot: how often SMB sites are broken, and how often they break again.

## 10. Sources that must be opened before reuse

Allow these hosts in the session's network settings, or check by hand: webaim.org, almanac.httparchive.org, baymard.com, ec.europa.eu, statbel.fgov.be, bestat.statbel.fgov.be, managewp.com, mainwp.com, insites.com, wp-umbrella.com, saasrat.com, indiehackers.com, news.ycombinator.com, dnsbelgium.be, unizo.be, craftzing.com, reddit.com.
