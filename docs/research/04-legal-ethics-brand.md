# 04 — Legal, ethical and brand constraints

Research date: 2026-12-09. Author: research agent. **This is not legal advice.** It is a desk-research note to brief a Belgian IT/commercial lawyer and to derive engineering guardrails. Items that need a lawyer are marked **[LAWYER]**.

## 0. How to read this note (verification status)

Direct page fetching was blocked in this research session: every host tried (ccb.belgium.be, economie.fgov.be, ico.org.uk, www.cnil.fr, www.gesetze-im-internet.de, www.ftc.gov) failed DNS resolution because it is outside the session's network allowlist. All findings below therefore come from **web-search result extracts**, not from reading the full primary page. Consequences:

- **[S]** = supported by a search extract from the cited URL (the URL is given; the full page was not read by me).
- **[U]** = unverified: I could not find a source, or the only basis is my own reasoning/recollection.
- No statute text was read in full. Article numbers and quoted wording must be checked against the official text before anything is relied on.
- Domain availability (faultline.com/.io/.ai/.app) could **not** be observed at all (no DNS/WHOIS/HTTP access). Trademark registers (EUIPO eSearch, USPTO TSDR, BOIP) were **not** queried directly.

To redo this properly, allow those hosts plus eur-lex.europa.eu, ejustice.just.fgov.be, euipo.europa.eu, tmsearch.uspto.gov, boip.int and rfc-editor.org.

---

## 1. Executive summary

1. **Passive scanning of public pages is defensible but not risk-free.** Belgian external hacking (old art. 550bis §1 Criminal Code) punishes accessing a system "knowing that he is not entitled to do so", with no special intent required. Loading public pages like a visitor is on the safe side; submitting forms, logging in, guessing URLs, or probing for vulnerabilities is not. The Belgian ethical-hacking safe harbour does **not** cover a commercial sales scanner.
2. **Belgium's Criminal Code was replaced on 1 September 2026.** "Art. 550bis" is the old number; I could not find the new article number. **[LAWYER]**
3. **The founder-led cold-email motion is the highest legal risk in the plan**, not the scanning. Belgium only exempts *impersonal addresses of legal persons* (info@company) from prior consent; many target SMBs are sole traders (natural persons) or publish personal addresses. Germany requires prior express consent even B2B; the Netherlands has required it for businesses since 1 October 2009 with a narrow exception.
4. **GDPR applies** to screenshots and extracted contact details whenever they relate to identifiable people (named staff, sole traders, name.surname@ addresses). We are *controller* for prospect scans and free scans, *processor* for monitoring of a customer's own site.
5. **"Faultline" is crowded** in exactly our category: at least two monitoring/incident products, a pentest firm, an open-source error tracker and a funded AI-testing startup use the name. Recommend renaming before launch.

---

## A. Scanning third-party public websites without prior consent

### A.1 Belgium

| Point | Finding | Status |
|---|---|---|
| Offence | Old art. 550bis §1 punishes a person who "knowing that he is not entitled to do so, accesses or maintains access to an IT system" (external hacking). | [S] CCB CVD guide part II: https://ccb.belgium.be/sites/default/files/2024-12/Guide%20CVDP%20part%20II%20Legal%20aspects.pdf |
| Intent | For external hacking, special intent (fraud/harm) is **not** an element; it is for internal hacking (§2). Constitutional Court judgment 51/2004. | [S] https://www.const-court.be/public/d/2004/2004-051d.pdf (German-language extract) |
| Penalty | Prison range truncated in the source I saw; a fine range of EUR 26 to EUR 100,000 appears in one translation. Exact current penalties and attempt liability not confirmed. | [U] partial: https://sas-space.sas.ac.uk/5248/1/2010-2883-1-SM.pdf |
| New Criminal Code | The new Belgian Criminal Code entered into force on 1 September 2026 (postponed from 8 April 2026). Facts from that date fall under the new code. New article number for hacking: not found. | [S] date: https://www.justice.belgium.be/en/node/6451 and https://www.vrt.be/vrtnws/nl/2026/08/13/vanaf-morgen-treedt-nieuw-strafwetboek-in-werking-diep-ademhal/ ; number [U] |
| Safe harbour origin | Introduced via the whistleblower Act of 28 November 2022; ethical hacking legal under conditions since 15 February 2023. | [S] https://www.intigriti.com/blog/news/new-belgian-legal-framework-gives-safe-harbor-to-ethical-hackers-and-bug-bounty-hunters ; https://www.dlapiper.com/en/insights/publications/2023/06/ethical-hacking-is-now-allowed-under-belgian-law |
| Safe harbour today | Now in arts. 22-23 of the NIS2 Law of 26 April 2024. Conditions reported: no fraudulent intent or intent to harm; simplified notice to the organisation and CCB within 24h and full notice within 72h of discovering a potential vulnerability; no public disclosure without CCB agreement. The 2024 law narrowed the exemption to a defined list of offences including 550bis. | [S] https://ccb.belgium.be/en/node/1871 ; https://www.enisa.europa.eu/sites/default/files/ncss-map/strategies/national-implementation/BE_CVD_POLICY_en.pdf ; Chambers Cybersecurity 2025: https://gpg-pdf.chambers.com/view/902006512/60/ |

**Interpretation (mine, [U], [LAWYER]):** the safe harbour is built for good-faith vulnerability research followed by prompt reporting to the CCB and the owner. A commercial product that scans prospects to sell monitoring does not fit that purpose, and its conditions (24h/72h reporting, no disclosure) are incompatible with a sales report. **We must design so that we never need the safe harbour**: only do what an ordinary anonymous visitor's browser does. If the scanner incidentally sees something that looks like a security vulnerability (exposed admin panel, directory listing, leaked credentials), we should not explore it further; whether and how to report it needs legal advice.

### A.2 EU Directive 2013/40/EU

Art. 3 requires Member States to criminalise intentional access without right to an information system "where committed by infringing a security measure, at least for cases which are not minor". [S] https://www.legislation.gov.uk/eudr/2013/40/article/3/data.xht ; https://eur-lex.europa.eu/eli/dir/2013/40. This is a *minimum*: Belgium's offence, as extracted above, turns on knowledge of lacking entitlement, and I found no "security measure" element in it, so Belgian law may be broader than the Directive's floor. [U] **[LAWYER]**

### A.3 United Kingdom (Computer Misuse Act 1990)

Section 1 is the main hacking offence (causing a computer to perform a function to secure unauthorised access); maximum 2 years on indictment per CPS guidance. No security-measure element was found in the extracts. [S] https://www.cps.gov.uk/legal-guidance/computer-misuse. Practical reading [U]: authorisation is implied for publicly served pages, and withdrawn by explicit blocks or notices.

### A.4 United States (CFAA)

- *Van Buren v. United States* (2021): the Ninth Circuit described its "gates-up-or-down" inquiry when re-deciding hiQ. [S] https://www.fenwick.com/insights/publications/hiq-labs-scrapes-by-again-the-ninth-circuit-reaffirms-that-data-scraping-does-not-violate-the-cfaa-1
- *hiQ Labs v. LinkedIn* (9th Cir., 18 April 2022): scraping publicly available pages likely not "without authorization" under the CFAA; violating a public site's user agreement alone is insufficient for CFAA liability. [S] https://law.justia.com/cases/federal/appellate-courts/ca9/17-16783/17-16783-2022-04-18.html ; https://www.goodwinlaw.com/en/insights/publications/2022/04/04_20-ninth-circuit-limits
- But the case ended in December 2022 with a consent judgment and permanent injunction against hiQ; breach-of-contract and tort claims remain available to site operators. [S] https://www.morganlewis.com/blogs/sourcingatmorganlewis/2022/12/linkedin-v-hiq-landmark-data-scraPing-suit-provides-guidance-to-data-scrapers-and-web-operators

Takeaway: in the US the criminal risk for public pages is low, the contract/tort risk is real, and a cease-and-desist changes the picture.

### A.5 robots.txt and RFC 9309

- RFC 9309 (September 2022) standardises the Robots Exclusion Protocol and states the rules "are not a form of access authorization". [S] https://www.rfc-editor.org/rfc/rfc9309
- Google enforces a 500 KiB robots.txt size limit. [S] https://developers.google.com/search/reference/robots_txt
- The RFC's rule for an unreachable robots.txt (5xx) was not confirmed from the extract. My recollection is that crawlers must then assume complete disallow, and may treat 4xx as "no restrictions". [U]

robots.txt is not law, but ignoring it is evidence that we knew access was unwanted, which is exactly the Belgian mental element. **Policy: obey it for scheduled and prospect scans.** A scanner that renders one page on explicit user request is closer to a user-agent than a crawler, but we should not rely on that distinction. [U]

### A.6 Terms of service and database rights

CJEU *Ryanair v PR Aviation* (C-30/14, 15 January 2015): where a database is protected by neither copyright nor the sui generis right, the operator can still restrict screen scraping by contract through site terms. [S] https://www.pinsentmasons.com/out-law/news/website-operators-can-prohibit-screen-scraping-of-unprotected-data-via-terms-and-conditions-says-eu-court-in-ryanair-case. Whether browse-wrap terms bind a scanner that never accepted them is jurisdiction-specific. [U] **[LAWYER]** For small-business brochure sites, anti-bot terms are rare; the realistic risk is large platforms (booking engines, marketplaces) embedded in or linked from the site. Do not crawl into third-party platforms.

### A.7 Bot identification and rate-limit norms

- IETF Internet-Draft "Crawler best practices" (draft-illyes-webbotauth-cbcp-01, individual draft, not an RFC): the User-Agent SHOULD clearly identify the crawler, usually with a URL to a description page that includes a contact address and an example robots.txt rule to block it; crawl on a best-effort basis when the site has fewer visitors. It also notes User-Agent is trivially spoofed. [S] https://datatracker.ietf.org/doc/html/draft-illyes-webbotauth-cbcp-01
- "Best Practices for Responsible Web Data Collection" draft lists rate-limiting methods including honouring `Crawl-delay`. [S] https://datatracker.ietf.org/doc/draft-farzdusa-webbot-datacollection/
- Web Bot Auth drafts propose signed requests and a "Signature Agent card" with contacts and rate expectations. [S] https://www.ietf.org/archive/id/draft-meunier-webbotauth-registry-01.html

### A.8 Where the line is

| Clearly acceptable (do) | Grey (only with site-owner authorisation) | Over the line (never) |
|---|---|---|
| GET/HEAD of pages linked from the public site, as an identified bot, at low rate | Clicking buttons that open modals/navigation but could trigger server-side effects | Submitting any form (contact, booking, newsletter, search with side effects, checkout) on a site whose owner has not authorised it |
| Rendering in desktop and mobile viewports, taking screenshots | Following links into third-party booking/payment platforms | Logging in, creating accounts, using found or default credentials |
| Recording console errors and HTTP status of the page's own sub-resources | Checking a `tel:`/`mailto:` target exists (no call, no email) | Guessing unlinked URLs (/admin, /.env, /backup.zip, /wp-login.php), directory brute-forcing, port scans |
| HEAD/GET of outbound links to check they resolve (one request each) | Load-testing-like behaviour, even accidental (parallel crawl of a tiny shared host) | Vulnerability probing: injection strings, fuzzing parameters, CMS/plugin version exploitation checks, TLS/cipher attacks |
| Reading robots.txt, sitemap.xml, publicly declared metadata | Adding items to a cart (creates server state) | Evading blocks: rotating IPs, spoofing a human User-Agent, solving CAPTCHAs, ignoring 403/429 |

Authorised journey simulations (Professional tier) move the grey column into "allowed" only after domain-ownership verification plus a written scope accepted in-app.

### A.9 Engineering guardrails derived from A

1. Scanner is read-only by construction: block all non-GET/HEAD requests at the Playwright network layer for unauthorised scans (allowlist only what a page load itself emits; never dispatch form submits).
2. URL frontier = start URL + same-site links discovered in rendered HTML + sitemap. No wordlists, no path guessing, no parameter mutation.
3. Honour robots.txt per RFC 9309 with our own product token; treat robots 5xx as "do not scan".
4. Honest User-Agent containing product name and a `+https://…/bot` URL with purpose, contact email, IP ranges and block instructions. Fixed egress IPs. No stealth plugins.
5. Rate limits: one browser context per host, low concurrency, delay between navigations, hard page cap (for example 25 pages free, more for customers), back off on 429/503, stop on 401/403/CAPTCHA and record "blocked" as a non-finding.
6. Global opt-out list (domain-level) honoured immediately and permanently; a public opt-out form on the bot page.
7. Never store or replay cookies/credentials across scans of unauthorised sites; fresh context every time.
8. Do not test for security vulnerabilities and do not report "security" findings beyond what any browser shows (mixed content, expired certificate).
9. SSRF protection for user-supplied URLs (block private/link-local ranges, cloud metadata, non-HTTP schemes, redirects to them).
10. Immutable audit log per scan: requester, time, IP egress, URLs requested, robots decision.

---

## B. GDPR and the AI Act

### B.1 Is the data personal?

- GDPR does not apply to data about legal persons, but does apply to natural persons acting professionally: `forename.surname@company` and employees' business phone numbers are personal data. [S] European Commission: https://commission.europa.eu/law/law-topic/data-protection/rules-business-and-organisations/application-regulation/do-data-protection-rules-apply-data-about-company_en
- Sole traders are natural persons, so their business name, address, phone and email are normally personal data. [U] (reasoned; no direct source found). KvK makes the related point that a self-employed person's business address is often their home address. [S] https://www.kvk.nl/en/about-kvk/direct-marketing-and-the-law/
- Screenshots will capture staff names and photos, customer testimonials, reviewer names, sometimes health-related context (clinics, therapists). [U] (reasoned)

So: assume every scan contains personal data.

### B.2 Legal basis and regulator mood on scraping

- Dutch AP (May 2024) guidance is headlined "scraping is almost always illegal" and treats purely commercial interests as not legitimate; this has been criticised, including by the European Commission per commentary. [S] https://www.pinsentmasons.com/out-law/news/dutch-web-scraping-guidance-warn-businesses-gdpr-breach-risk ; https://iapp.org/news/a/netherlands-dpa-issues-guidance-against-web-scraping
- CNIL is more permissive: collection by web scraping "is generally based on legitimate interest", subject to safeguards. [S] https://www.cnil.fr/en/legal-basis-legitimate-interests-focus-sheet-measures-implement-case-data-collection-web-scraping
- EDPB adopted draft Guidelines 03/2026 on web scraping in the context of generative AI on 7 July 2026 (consultation to 30 October 2026). They read the art. 14(5)(b) "disproportionate effort" exemption narrowly and expect individual notice where direct identifiers such as email addresses are collected. They address AI training, not site auditing, but show the direction. [S] https://www.edpb.europa.eu/system/files/2026-07/edpb_guidelines_2020603_webscraping_v1_en_0.pdf ; https://datamatters.sidley.com/2026/07/23/what-do-the-european-data-protection-boards-web-scraping-guidelines-mean-for-ai-training-datasets/
- Belgian DPA published a draft update of Recommendation 01/2020 on direct marketing on 10 March 2025; legitimate interest can remain a basis, purposes must be specific, reasonable expectations matter. Final adoption not confirmed. [S] https://vbb.com/articles/belgian-data-protection-authority-publishes-draft-recommendation-on-direct-marketing/ ; https://www.freshfields.com/en/our-thinking/blogs/technology-quotient/belgian-data-protection-authority-updates-direct-marketing-guidelines-102k746

Our position is stronger than generic scraping: narrow purpose (site quality audit), small volume per site, data is about the business's own public presentation, and the output goes back to that business. A written legitimate-interest assessment (LIA) is still required. **[LAWYER]**

### B.3 Roles

| Scenario | Our role | Notes |
|---|---|---|
| Founder scans a prospect and sends a report | Controller | Art. 14 notice needed; the outreach message itself can carry it (source, purpose, retention, right to object). |
| Anonymous visitor requests a free scan of any domain | Controller for the scan data; the visitor is not our "customer" yet | Abuse vector: scanning a competitor, harvesting contacts, using us as a proxy. See guardrails. |
| Paying customer monitors own verified site | Processor for personal data on their site; controller for account/billing data | Art. 28 DPA, sub-processor list, EU hosting, SCCs/DPF for any US sub-processor (LLM, email). |
| Agency scans client or prospect sites | Agency is controller (or processor for its client); we are (sub-)processor | Agency terms must pass down the guardrails and forbid unsolicited-mail misuse. |
| Uploaded documents / approved facts (later phase) | Processor | Higher sensitivity; separate retention. |

(Role allocation is my analysis. [U] **[LAWYER]**)

### B.4 Data minimisation and retention recommendations (ours, not legal requirements)

- Do not build a contact database. Extract contact details only to compare them across pages; store the *finding* ("phone on /contact differs from footer") and prefer generic over personal addresses.
- Never extract or store: customer reviews with names as data fields, staff directories, special-category hints. They may appear inside a screenshot only.
- Screenshots: crop to the element at issue where possible; blur detected faces and email addresses in screenshots used in shared reports.
- Free anonymous scan: delete raw artefacts after 30 days; keep aggregate score only.
- Prospect scans (outbound): delete after 90 days without reply; delete immediately on objection, keeping only the domain/address on the suppression list.
- Customers: rolling 13 months of history; delete within 30 days of contract end.
- Suppression list: keep as long as needed to honour the objection. CNIL's note on "listes repoussoir" calls the right to object to prospecting absolute and recommends keeping the entry at least 3 years. [S] https://cnil.fr/fr/comment-utiliser-une-liste-repoussoir-pour-respecter-lopposition-la-prospection
- Maintain a record of processing, the LIA, a DPIA screening note, and a public privacy notice with a section "If we scanned your website".

### B.5 Free scans for arbitrary domains

- Require a verified email before showing more than a teaser; log requester and IP.
- Rate limit per requester, per IP and per target domain (for example one scan per domain per 24h across all requesters).
- Full evidence (screenshots, extracted details) only to someone who proves control of the domain (DNS TXT, meta tag, or email to an address on that domain). Others see score and headline categories.
- Reports are private, tokenised, `noindex`, expiring.
- "Report abuse / remove my site" link on every report and on the bot page.

### B.6 EU AI Act (transparency only, high level)

- Art. 50 transparency obligations became applicable on 2 August 2026. Commentary says the Digital Omnibus left arts. 50(1), (3), (4) on schedule and deferred only the art. 50(2) machine-readable marking duty for systems already on the market, to 2 December 2026. One firm states a different date; treat exact dates as unverified. Fines up to EUR 15 million or 3% of worldwide turnover. [S] https://www.ropesgray.com/en/insights/viewpoints/102nfqm/you-talkin-to-me-operationalising-the-eu-ai-acts-transparency-obligations ; https://www.morganlewis.com/blogs/sourcingatmorganlewis/2026/08/eu-ai-acts-transparency-rules-what-went-into-effect-on-2-august ; https://artificialintelligenceact.eu/it/transparency-rules-article-50/
- Relevance to us [U] **[LAWYER]**: (a) any chat/assistant feature must tell users they are talking to AI; (b) LLM-written explanations in reports should be labelled "AI-generated explanation, based on the evidence shown", and we should check whether the art. 50(2) marking duty reaches us or only our model provider; (c) the "text on matters of public interest" rule is not aimed at private audit reports. An SMB site auditor is not an obviously high-risk use case.
- Product rule regardless of the Act: the LLM may *explain* a deterministic finding; it may not *create* a finding.

---

## C. B2B cold outreach with a personalised audit report

A personalised report whose purpose is to sell monitoring is advertising/direct marketing in every jurisdiction below. [U] (reasoned from the Belgian definition: "any communication directly or indirectly aimed at promoting the sale of products". [S] https://www.mondaq.com/data-protection/1292526/can-i-send-marketing-e-mails-without-consent-opt-in-to-former-customers)

### C.1 Country table

| Country | Rule for unsolicited B2B email | Do | Don't | Status / source |
|---|---|---|---|---|
| **Belgium** | Art. XII.13 Code of Economic Law: advertising by email needs prior, free, specific, informed consent; sender bears proof. Royal Decree of 4 April 2003 exempts (i) own customers for similar products and (ii) **impersonal addresses of legal persons** (info@, sales@). Fines reported up to EUR 200,000. | Email only generic addresses of companies with legal personality (BV/SRL, NV/SA, VZW…), checked against the KBO/BCE entry. One message, clear identity, opt-out. | Email sole traders (eenmanszaak / personne physique), named addresses (jan@…, jan.peeters@…), or gmail/telenet addresses. Do not treat "it's B2B" as an exemption. | [S] https://legalnews.be/handel-consument/toestemming-voor-elektronische-direct-marketing-claeys-engels/ ; https://www.lexgo.be/fr/actualites-et-articles/4554-email-marketing-kind-reminder-of-what-you-need-to-consider ; fine: https://cms.law/en/int/expert-guides/cms-expert-guide-to-data-protection-and-cyber-security-laws/belgium . RD text not read. Sole-trader exclusion is my inference from "legal persons". [U] **[LAWYER]** |
| Belgium, phone | Do Not Call Me list: natural **and legal** persons can register; advertisers must scrub call lists (refresh at least every 3 working days); fines up to EUR 80,000. | Scrub against DNCM before any call. | Call unscrubbed numbers. | [S] https://www.dncm.be/en/purchase_the_list/legislation ; https://www.dncm.be/en/purchase_the_list/frequently_asked_questions |
| **Netherlands** | Art. 11.7 Telecommunicatiewet: prior consent; applies to legal persons since 1 October 2009. Exception (11.7(3)) only where the contact details were designated and published by the recipient for receiving unsolicited commercial communication. A generic info@ on a contact page is, per one source, not proof of that. ACM: identify sender, easy unsubscribe in every message. | Prefer post, inbound, LinkedIn, or addresses explicitly published for offers. | Assume info@ is free to mail. | [S] https://www.eerstekamer.nl/9370000/1/j9vvkfvj6b325az/vhwoltqy2qzl/f=y.pdf ; https://www.dezaak.nl/marketing-sales/e-mailmarketing/welke-zakelijke-relaties-mag-u-nog-e-mailen/ ; https://www.acm.nl/nl/onderwerpen/telecommunicatie/internet/veelgestelde-vragen-over-het-versturen-van-e-mailberichten/ |
| **France** | B2B prospecting by email allowed without prior consent if the address is generic (contact@, info@) or the subject relates to the recipient's profession; recipient must be informed and able to object. | Email professionals about their own business website, with notice and opt-out; keep a suppression list. | Mail personal addresses about matters unrelated to their role; omit opt-out. | [S] https://www.economie.gouv.fr/entreprises/obligation-entreprise-envoi-courriel-newsletters ; CNIL page not read: https://www.cnil.fr/fr/la-prospection-commerciale-par-courrier-electronique |
| **Germany** | § 7(2) UWG: email advertising without prior express consent is an unacceptable nuisance, in business as well as consumer contexts; only the narrow existing-customer exception of § 7(3). Enforced by competitors/associations via Abmahnung. Sources cite "Nr. 3"; current numbering after the 2021/22 reform may be Nr. 2. [U] Phone to businesses: presumed consent can suffice. | Inbound only; post; possibly phone with genuine presumed interest. | Send any cold email, including a "free audit". | [S] https://www.it-recht-kanzlei.de/b2b-e-mail-marketing-unterlassung-schadensersatz-uwg-dsgvo.html ; https://www.ra-plutte.de/uebersicht-zu-rechtskonformer-emailwerbung-und-die-ansprueche-bei-spam/amp/ ; https://www.ihk-muenchen.de/email-marketing/ |
| **UK** | PECR: no consent needed to email **corporate subscribers** (companies, LLPs, Scottish partnerships, some public bodies); an employee's work address counts as corporate. **Sole traders and most partnerships are treated as individuals** and need consent. Keep a do-not-email list; UK GDPR still applies to named people. | Email limited companies/LLPs (check Companies House); honour objections. | Email sole traders or ordinary partnerships without consent. | [S] https://ico.org.uk/for-organisations/direct-marketing-and-privacy-and-electronic-communications/business-to-business-marketing/ ; https://ico.org.uk/for-organisations/direct-marketing-and-privacy-and-electronic-communications/guide-to-pecr/electronic-and-telephone-marketing/ |
| **US** | CAN-SPAM: opt-out regime, "makes no exception for business-to-business email". Opt-out honoured within 10 business days; mechanism must work for 30 days; valid physical postal address; penalties up to USD 53,088 per email. | Accurate headers/subject, postal address, working opt-out. | Misleading subject lines ("Re: your website"). | [S] https://www.ftc.gov/business-guidance/resources/can-spam-act-compliance-guide-business |

### C.2 What this means for the sales motion

- In Belgium the motion only works by email for **incorporated businesses with a generic address**. A large share of local SMBs (trades, salons, practices) are sole traders: for them use post, a phone call after DNCM scrub, a walk-in, or LinkedIn. **[LAWYER]** to confirm the sole-trader reading and whether a single consent-request email is tolerated (one secondary source says the FPS Economy accepts this; unverified: https://legalnews.be/handel-consument/toestemming-voor-elektronische-direct-marketing-claeys-engels/).
- Never use the prospect's website contact form for the pitch: it is a form submission (violates the scanner principle) and still an electronic message. [U]
- Germany and the Netherlands: inbound-led only (free scan, content, partners/agencies).
- Build the classification into tooling: legal form lookup (KBO/BCE, Companies House), address type (generic vs personal), country, suppression check, before a send is allowed.

### C.3 Required content of the message (superset across jurisdictions)

1. Real sender: legal name, company number (KBO/BCE), postal address, reply-capable email.
2. Honest subject line that makes the commercial nature recognisable; no fake "Re:"/"Fwd:".
3. Why they are receiving it and where the address came from ("found on your public contact page on <date>").
4. What we did: "an automated, read-only visit to N public pages of <domain> on <date>, identified as <bot name>; we did not submit forms or log in".
5. Two or three findings with evidence and dates; careful wording (see D).
6. One-click opt-out in every message, plus a plain "reply STOP"; honoured immediately and applied to the whole domain.
7. Short privacy notice or link: controller identity, purpose, legitimate interest, retention, right to object, DPA complaint right (art. 14 GDPR).
8. Link to a private, expiring, `noindex` report; no tracking pixels without a legal basis. [U]
9. No follow-up sequence beyond one reminder; none after objection.

---

## D. Claims risk: telling a business its site is "broken"

### D.1 Legal hooks

- Belgium, criminal: defamation/calumny (old arts. 443-444: malicious imputation of a specific fact damaging honour; 8 days to 1 year plus fine). The new Criminal Code reportedly merges these into one offence. [S] secondary only: https://www.recordinglaw.com/nl/belgium/defamation-law/ ; new numbering [U]
- Belgium, commercial: art. VI.104 CEL prohibits acts contrary to fair market practices that harm or may harm another company's professional interests; denigration falls under it; injunction available from the court president. Denigrating comparative advertising: art. VI.17. Whether a *true* disparaging statement is actionable was not confirmed. [S] https://corp-intl.com/news/newsitem.aspx?ID=556 ; https://economie.fgov.be/en/legislation/book-vi-code-economic-law ; truth point [U] **[LAWYER]**
- UK: Defamation Act 2013 s.1(2): for a body trading for profit, harm is not "serious harm" unless it caused or is likely to cause serious financial loss. [S] https://www.legislation.gov.uk/ukpga/2013/26/section/1/notes
- Germany: same Abmahnung culture as in C; public negative statements about a business invite competitor/target action. [U]

### D.2 Where the risk actually sits

Sending a report privately to the business itself is low risk: there is no publication to third parties. Risk rises when (a) a report URL is guessable, indexed or shared publicly; (b) an agency sends our branded report about a business to that business's competitors or posts it; (c) we publish league tables, "worst sites in Ghent" content, or case studies naming businesses without consent; (d) findings are false positives (our bot was blocked, geo-fenced, A/B variant, cookie wall, temporary outage) but worded as fact; (e) "inconsistent price/opening hours" findings are wrong because of seasonal or per-location differences.

### D.3 Wording standard

| Tier | Criteria | Wording pattern |
|---|---|---|
| **Confirmed** | Deterministic, reproduced on at least 2 runs separated in time, evidence attached (HTTP status, screenshot, DOM selector) | "On 9 Dec 2026 at 14:02 CET, the link 'Book now' on /contact returned HTTP 404 in two separate checks (mobile and desktop)." |
| **Likely** | Deterministic signal but environment-dependent (layout overlap at one viewport, slow load from one location) | "On a 390px-wide mobile viewport the cookie banner covered the 'Call us' button in our test. Real devices may differ." |
| **Possible / to verify** | Heuristic or LLM-assisted (conflicting hours, prices, phone numbers) | "We found two different opening hours for Saturday: /contact says 9-17, the footer says 9-13. Please check which is correct." |
| **Not reported** | Anything blocked, behind consent we could not give, or seen once only | Listed as "could not check". |

Rules: describe observations, not the business ("the page returned an error", never "your site is broken/unprofessional/losing you customers"); always state date, time, viewport, location and that the test was automated; never quantify lost revenue for a specific business; no security accusations; offer a one-click "this is wrong" dispute link that suppresses the finding.

### D.4 Report privacy controls

Unguessable token URLs (at least 128 bits), `X-Robots-Tag: noindex, nofollow, noarchive`, no listing in sitemap, expiry (30 days for prospects), revocable, no Open Graph preview leaking findings, optional passcode, access log, and no public gallery of scanned sites. Agency white-label: contract clause that reports go only to the scanned business or the agency's own client, and that the agency is responsible for its outreach compliance.

---

## E. Brand check: "Faultline"

### E.1 What exists (web search only)

| User of the name | What it is | Proximity to us | Source |
|---|---|---|---|
| Faultline ("the AI-native monitor your agent can actually operate") | Monitoring + incidents for small teams: HTTP, Docker, ECS, TCP, SSL, DNS, heartbeats; MCP server. Solo maker, very low traction on tracker (3 upvotes). | **Direct**: website/uptime monitoring for small teams | [S] https://www.producthunt.com/p/faultline-2 ; https://www.hunted.space/product/faultline-2 |
| Faultline (AI incident diagnosis) | AI agent pulling from PagerDuty, New Relic, AWS, Sentry, GitHub to diagnose incidents | Adjacent: observability | [S] https://faultline.chatwoot.com/ |
| Faultline Security | Penetration testing and AI red-teaming for startups/SaaS | Adjacent, and harmful association: we must *not* look like a pentest tool | [S] https://www.producthunt.com/products/faultline-security |
| faultline (open source) | Error tracking on AWS managed services (k1LoW / Fusic, circa 2017); separate Rails engine `dlt/faultline` | Adjacent: error monitoring; occupies GitHub org `faultline` | [S] https://www.serverless.com/examples/faultline ; https://speakerdeck.com/k1low/serverless-meetup-fukuoka-number-1 |
| Fault Line (London) | Clinical-AI safety testing startup, GBP 2.3m pre-seed in 2026 | Adjacent: "testing" + funded, European | [S] https://www.thesaasnews.com/news/fault-line-raises-2-3m-pre-seed/ ; https://www.startupmag.co.uk/funding/fault-line-2026-pre-seed-funding/ |
| Other Product Hunt / GitHub "Faultline" projects | OpenWebUI memory layer; resilience console for agent operators (`voidd0/faultline`); hackathon project | Noise, but shows the name is a popular pick in 2026 | [S] https://www.producthunt.com/products/faultline-3 ; https://github.com/voidd0/faultline ; https://lablab.ai/ai-hackathons/nativebuilder-build-without-limits/jarsk/faultline-stress-test-your-future |
| The Faultline Group, Faultline Studios, Faultline Geologic Consultants, Faultline Brewing | Unrelated US businesses | Low | [S] https://mapquest.com/us/washington/faultline-group-413970253 ; https://builtwith.com/meta/faultlinestudios.com |

Also from memory, not confirmed in search: "Faultline" is the name of an analyst newsletter from Rethink Technology Research. [U]

### E.2 Trademarks (aggregator extracts only; registers not queried)

- USPTO: no live FAULTLINE registration for software in class 9 or 42 surfaced. Dead/abandoned: FAULTLINE class 42 (Stud, Incorporated, cancelled 31 March 2023); FAULTLINE class 9 (Computer Sciences Corporation, abandoned). Live: FAULTLINES (NO STUDIOS LLC, classes 9 and 41, game software, registered February 2023). [S] https://markinton.com/trademark/faultline-75618113 ; https://markinton.com/trademark/faultline-75925771 ; https://markinton.com/trademark/faultlines-90349344
- EUIPO, BOIP (Benelux), UKIPO: nothing found by web search, which proves nothing. [U]
- Domains faultline.com / .io / .ai / .app / .dev: **not observable** from this session. Given the number of active users of the name, assume the good ones are taken. [U]

### E.3 Assessment

The name is descriptive-metaphorical, heavily reused, and already used by a direct (if tiny) competitor and by a pentest firm. Even with no blocking registered mark found, (a) search/SEO ownership of "Faultline monitoring" is unattainable, (b) unregistered-use conflicts and later filings by any of these parties are plausible, (c) the seismic/"fault" metaphor also assigns blame, which cuts against the careful tone in section D. **Recommendation: treat "Faultline" as a codename and rename before public launch. [LAWYER]/trademark attorney for a proper clearance search in classes 9 and 42 (EUIPO + BOIP + UKIPO + USPTO).**

### E.4 Five alternatives with quick collision check (single web search each; no register or domain check)

| Name | Idea | Quick collision check | Source |
|---|---|---|---|
| **Frayline** | Where things start to fray; keeps the "-line" feel | No software/SaaS/company hit; nearest are Frayme, Frayt | [S] search "Frayline software OR SaaS OR company OR trademark", 2026-12-09 (no result URL to cite) |
| **Loosethread** | Small visible flaw worth pulling on | No product hit in software/website testing | [S] same method (no result URL to cite) |
| **Hairline** | Hairline crack: small, early, fixable | No monitoring/QA product hit; common English word, so weak mark and likely crowded in cosmetics/medical classes | [S] same method; other classes [U] |
| **Tripstone** | The thing customers trip over | No software company hit | [S] same method (no result URL to cite) |
| **Sitewarden** | Plain, descriptive, SMB-friendly, translates poorly but is understandable | No exact hit, but close neighbours in the same category: FlareWarden and Canary Warden (agency website monitoring), Siteward | [S] https://www.capterra.com/p/10038772/FlareWarden/ ; https://alternativeto.net/software/canary-warden/about/ ; https://sourceforge.net/software/product/Siteward/ |

Rejected after check: "Snagly" (existing "Snaggly" at getsnaggly.com, plus SnagRelay bug-reporting tool: https://www.saasworthy.com/product/snaggly ; https://www.capterra.com/p/10045802/SnagRelay/).

All five need: exact-match domain check, EUIPO/BOIP/USPTO search, and a check of meaning in Dutch, French and German.

---

## F. Items for a lawyer (consolidated)

1. New Belgian Criminal Code: article replacing 550bis, its elements, penalties, attempt; does automated loading of public pages by an identified bot ever meet it; effect of robots.txt and of an explicit objection.
2. Whether and how to handle incidental discovery of a security vulnerability (CCB reporting route, NIS2 Law arts. 22-23).
3. Royal Decree of 4 April 2003: exact scope of the legal-person impersonal-address exemption; sole traders; whether a one-off consent-request email is tolerated; required labelling of advertising emails (not found in my search).
4. GDPR: LIA for prospect scans; art. 14 notice mechanics; controller/processor allocation including agencies; DPIA need; DPA template.
5. Liability wording for findings; VI.104 CEL denigration and whether truth is a defence; terms for agencies.
6. AI Act art. 50: are we "provider" or "deployer" for LLM explanations; marking duty.
7. Terms-of-service exposure in target sites; our own ToS (acceptable use, authorisation warranty for journey tests).
8. Trademark clearance and filing for the final name.

---

## G. Guardrails the product must implement (checklist)

Scanner
- [ ] Read-only: non-GET/HEAD requests blocked at network layer for unverified domains; no form submission, no login, no cart actions.
- [ ] URL discovery limited to linked same-site pages and sitemap; no path guessing or parameter fuzzing; no security probing.
- [ ] robots.txt honoured (RFC 9309), with a dedicated product token; robots 5xx means no scan.
- [ ] Honest User-Agent with info URL and contact; fixed, published IP ranges; no evasion of blocks, CAPTCHAs or rate limits.
- [ ] Per-host concurrency 1-2, delay between page loads, page cap, back-off on 429/503, stop on 401/403.
- [ ] Do not follow into third-party platforms beyond a single reachability check of the link target.
- [ ] SSRF protections on all user-supplied URLs.
- [ ] Global domain opt-out list, public opt-out form, enforced before every scan.
- [ ] Immutable per-scan audit log.

Authorised features
- [ ] Journey tests, form tests and higher crawl budgets only after domain-ownership verification and explicit in-app scope acceptance; test data clearly marked; never on payment steps without sandbox confirmation.

Data protection
- [ ] No contact database; store findings, not harvested contacts.
- [ ] Face/email blurring in shared screenshots; element-level crops.
- [ ] Retention jobs: 30 days (anonymous free scans), 90 days (prospects), 13 months rolling (customers), 30 days post-termination.
- [ ] Suppression list separate from deletable data.
- [ ] Privacy notice with "we scanned your site" section; DPA for customers; sub-processor list; EU hosting by default.
- [ ] Free scan: verified email, rate limits per requester/IP/target, full evidence only to verified domain owners.

Reports and claims
- [ ] Every finding carries tier (confirmed/likely/possible), timestamp, viewport, location, evidence.
- [ ] "Confirmed" requires two reproductions; blocked or one-off observations are never findings.
- [ ] LLM explains findings only; cannot create them; explanations labelled as AI-generated.
- [ ] Reports private by default: token URL, noindex headers, expiry, revocation, access log; no public directory.
- [ ] "Dispute this finding" and "remove my site" links on every report.

Outreach tooling
- [ ] Pre-send gate: country, legal form (registry lookup), address type (generic/personal), suppression check; block Germany and personal/sole-trader addresses by default.
- [ ] Message template with identity, source of address, method statement, opt-out, privacy notice.
- [ ] One reminder maximum; domain-wide stop on objection.
- [ ] DNCM scrub before any Belgian phone outreach.
- [ ] Agency terms passing all of the above down.

---

## H. What we must not claim

- Not "your website is broken", "unprofessional", "insecure" or "losing you X customers / EUR Y": only dated observations.
- Not a security scan, vulnerability scan, penetration test or "hack-proof" check; no "secure" badge.
- Not "legally compliant", "GDPR compliant" or "WCAG/EAA compliant" on the basis of automated checks; say "automated accessibility checks found N issues; automated checks cover only part of the criteria".
- Not that prices, opening hours or contact details are *wrong*: only that we found *differing* values on named pages.
- Not that findings reflect what all visitors see: state device, location and time.
- Not that a scan was "authorised" or "requested" by the business when it was not; not "we were asked to review your site".
- Not uptime or revenue guarantees; not "we find every problem".
- Not that the AI "verified" anything; AI text is explanation only.
- Not that robots.txt compliance or the hiQ ruling makes scanning "legal everywhere".
- Not any statistic about lost customers or conversion unless it has a cited, current source.
- No comparison with or naming of a prospect's competitors in outreach; no public rankings of named businesses.
- No use of scanned businesses' names, logos or screenshots in our marketing without written consent.
