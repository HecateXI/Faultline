# Growth Engine: compliance matrix for B2B commercial email (DRAFT)

Research date: 2026-12-10. Scope: commercial email sent by a small company established in **Belgium** to
businesses in BE, NL, LU, FR, DE, IE, ES, IT, the rest of the EU, UK, US, CA, AU, NZ, CH and an unknown country.
Machine-readable companion: [`compliance-rules.draft.json`](compliance-rules.draft.json) (same decisions, same IDs).

**This is not legal advice and the system is not legally certified.** It is a desk-research matrix to brief a
Belgian lawyer and to configure a conservative pre-send gate. Every rule below is marked with how well it is
sourced, and every point that needs a lawyer is marked **[LAWYER]**. No jurisdiction is cleared for automatic
sending until a lawyer has reviewed it (`legalReview.status = "approved"` in the rules file).

Companion documents: [research/04-legal-ethics-brand.md](../research/04-legal-ethics-brand.md) (scanning, claims,
brand), [SALES_PLAYBOOK.md](../SALES_PLAYBOOK.md) (templates, touch limits). Where this file and those disagree on
an email-eligibility rule, this file is newer and was built from more primary sources; the playbook's section 13
should be updated to point here.

---

## 0. How to read this file

### 0.1 Source status labels

| Label | Meaning |
|---|---|
| **[P]** | Primary or official source **read in full** in this session (regulator page or PDF fetched and read). |
| **[PX]** | Official source known only from a **search-engine extract**; the page itself could not be opened. |
| **[S]** | Secondary source (law firm, chamber of commerce, vendor) seen as a search extract. |
| **[R]** | My recollection of the official text. **Not verified in this session.** Must be checked before reliance. |

### 0.2 What could and could not be read

Read in full: `economie.fgov.be` (HTML pages; its file downloads are behind a CAPTCHA), `www.dataprotectionauthority.be`
(PDFs), `www.edpb.europa.eu`, `ico.org.uk`, `www.cnil.fr`, `osmfoundation.org`.

Not usable in this session, although the brief said they were reachable:
- `eur-lex.europa.eu` answers every request with an empty HTTP 202 AWS WAF challenge whose token host
  (`*.token.awswaf.com`) is blocked by the session proxy, so **no EU legislative text was read directly**. EU articles
  are cited from regulator documents that quote them (EDPB, Belgian DPA, WP29) or marked [R].
- `www.ftc.gov` returns 403 "resembles an abusive automated request"; `crtc.gc.ca` requires a Cloudflare challenge
  (`challenges.cloudflare.com` blocked); `www.acma.gov.au` returned "upstream request failed" twice.
- Not allowed by the session network: gesetze-im-internet.de, fedlex.admin.ch, laws-lois.justice.gc.ca,
  legislation.govt.nz, legislation.gov.au (not tried), wetten.overheid.nl, legislation.gov.uk, irishstatutebook.ie,
  boe.es, legilux.public.lu, legifrance.gouv.fr, opendatacommons.org, rfc-editor.org.

To upgrade the [PX]/[R] items, allow those hosts (and `*.token.awswaf.com` for eur-lex) and re-run the checks
listed in section 13.

### 0.3 Engine decision vocabulary

| Decision | Meaning for the engine |
|---|---|
| `allow_auto` | May be sent without per-message human approval. Requires **all** of: founder's recorded authorisation of autonomous mode (typed confirmation + 2FA), `legalReview.status = "approved"` for that jurisdiction, complete evidence (section 10). **No row is `allow_auto` today.** Rows that could become `allow_auto` after legal review carry `targetAfterLegalReview: "allow_auto"`. |
| `allow_with_review` | Eligible, but the founder must approve this specific message after seeing the eligibility evidence (country, legal form, address type, source URL + capture, rule ID). This is the normal supervised mode. |
| `review_only` | Not sendable by the engine. The contact is parked in the human review queue so a person can resolve a missing fact (country, legal form) and re-run the gate, record documented consent, or choose another channel (post, phone after a Do Not Call Me scrub). |
| `block` | Never sent and not queued for outreach. The reason is stored. Only a recorded consent (contact source `inbound_consent`) can change it. |

---

## 1. Summary of the decisions

1. **One sendable cell, eight jurisdictions.** Cold email is sendable (with founder approval) only to a **generic role
   address (info@, contact@, hello@, office@, sales@ ...) on the business's own domain, of an entity with legal
   personality**, in **Belgium, France, Ireland, the UK, the US, Canada, Australia and New Zealand**. In CA/AU/NZ
   only if the address is conspicuously published by the business itself with no "no unsolicited email" statement
   and the message is relevant to that mailbox's business role.
2. **Germany, Spain, Italy and Switzerland: block all cold email** (prior consent required even B2B). **Netherlands,
   Luxembourg, rest of EU, unknown country: `review_only`** for generic legal-person addresses, block otherwise.
3. **Natural persons are blocked everywhere** for cold email: sole traders, partnerships without legal personality,
   named employee addresses (jan.peeters@), free-mail addresses and consumers. Reason: Belgian art. XII.13 CEL
   protects every natural-person address and may govern all mail sent by a Belgian provider; GDPR applies to all
   our processing (art. 3(1)); the Belgian DPA says cold prospects in principle cannot reasonably expect direct
   marketing. Rows that the lawyer could reopen carry `ifSenderOverlayDisapplied` (section 2.3).
4. **Entity type or country unknown → `review_only`; classifier unsure → treat as a natural person** (ICO rule).
5. **Sources:** own-website address = baseline; OpenStreetMap-only address = `review_only` (block in CA/AU/NZ, where
   publication must be by the business itself) until the same address is found on the business's own site;
   guessed, pattern-built, enumerated, bought, third-party-directory or behind-login addresses = block.
6. **Every message**, even where GDPR may not apply: identity + KBO number + postal address, honest subject, visible
   commercial nature, source of the address, short art. 14 notice with the right to object shown separately,
   RFC 8058 one-click unsubscribe + visible link + "reply STOP", no tracking pixel, max two touches.
7. **Unsubscribe**: synchronous suppression on click; replies within 1 business day; links never expire (strictest
   statutory: AU/NZ 5 business days, US/CA 10, CASL mechanism valid 60 days).
8. **Suppression is permanent, hash-only** (keyed HMAC of normalised address and registrable domain), reviewed every
   36 months (CNIL minimum 3 years); an outreach objection also stops lead scans of that domain.
9. **Retention**: un-notified personal data ≤ 30 days (art. 14(3)(a)); prospect data 90 days without reply; on
   objection delete at once except the suppression hash; compliance send log 3 years **[LAWYER: up to 5]**.

---

## 2. Which law applies when a Belgian sender emails a business abroad

### 2.1 Data protection (GDPR)

- **GDPR applies to all our processing, wherever the recipient is.** Art. 3(1): processing in the context of an EU
  establishment is covered "regardless of the location or the nationality of the data subject". EDPB Guidelines
  3/2018, section 1(c) [P]
  https://www.edpb.europa.eu/sites/default/files/files/file1/edpb_guidelines_3_2018_territorial_scope_after_public_consultation_en_1.pdf
- Lead supervisory authority: the Belgian DPA (APD/GBA), our only establishment. Recipients can still complain to
  their own authority (art. 77) [R].
- **UK GDPR** may also apply if we target individuals in the UK (UK GDPR art. 3(2)); a UK representative (art. 27)
  is then required unless processing is occasional and low-risk. ICO overview [PX]
  https://ico.org.uk/for-organisations/data-protection-and-the-eu/overview-data-protection-and-the-eu/ . Our UK cell
  contains no personal data, so this should not be triggered **[LAWYER]**.
- **Swiss FADP** has an effects-based scope [R]; irrelevant while CH is blocked.

### 2.2 Electronic-marketing rules (ePrivacy art. 13 as implemented nationally, and non-EU anti-spam laws)

- ePrivacy art. 13(1): email "for the purposes of direct marketing may only be allowed in respect of subscribers or
  users who have given their prior consent" (English wording [R]); 13(2) is the existing-customer exception. Both are
  quoted verbatim in French ("ne peut être autorisée que si elle vise des abonnés ou des utilisateurs ayant donné leur
  consentement préalable") in Belgian DPA Recommendation 01/2026, Annex 1 §6 [P]
  https://www.dataprotectionauthority.be/publications/recommandation-01-2025-relative-aux-traitements-de-donnees-a-caractere-personnel-dans-le-cadre-du-marketing-direct.pdf
- Art. 13(5): the consent rule is mandatory for natural persons; protection of **legal persons** is left to each
  Member State [R] https://eur-lex.europa.eu/eli/dir/2002/58/oj . Hence the country-by-country differences below.
  The EDPB confirms that "direct marketing addressed to legal persons is only governed by the ePrivacy Directive"
  (not GDPR) and that national rules "may occasionally impose consent requirements that go beyond those laid down
  in that Directive (e.g. with respect to direct marketing towards professionals)". EDPB Guidelines 1/2024 v2.0
  (adopted 10 Nov 2026) §§113–116 [P]
  https://www.edpb.europa.eu/system/files/2026-11/edpb_guidelines_202401_legitimateinterest_v2_en.pdf
- **Country of origin does not settle it.** The e-Commerce Directive's internal-market clause (art. 3) excludes, in
  its Annex, "the permissibility of unsolicited commercial communications by electronic mail" [R]
  https://eur-lex.europa.eu/eli/dir/2000/31/oj . So the recipient Member State may apply its own rule to our mail.
- Non-EU laws reach inbound mail: CAN-SPAM covers any commercial email to US recipients [PX]; CASL applies where a
  computer system in Canada is used to send **or access** the message (s. 12) [R]; the Spam Act applies to messages
  with an "Australian link", which includes messages accessed in Australia (s. 7) [R/PX]; UEMA applies to messages
  with a "New Zealand link" [R]; UK PECR applies to marketing to UK subscribers [R].

### 2.3 Our rule: the strictest of the Belgian sender rule and the recipient rule

Because Belgian law (art. XII.13 CEL, binding on Belgian-established providers) may apply to **every** message we
send, and the recipient country's law may apply too, the engine takes the **strictest** decision of:
(a) the "Belgian sender overlay" (natural-person addresses need prior consent; impersonal addresses of legal persons
are exempt) and (b) the recipient country row. Where only the overlay causes a block, the rules file records what
the decision would be if a lawyer confirms the overlay does not apply abroad (`ifSenderOverlayDisapplied`). **[LAWYER
Q1]**

Country is the **registered seat** (registry or the site's legal notice), never the TLD.

---

## 3. Recipient types and contact sources

### 3.1 Recipient types

| Code | Definition | How the engine decides | Notes |
|---|---|---|---|
| `legal_person_generic` | Entity with legal personality (company, non-profit with legal personality, public body) **and** a role address on **its own domain** whose local part is on the role allowlist. | Legal form from a registry (KBO/BCE, Companies House, INSEE/SIRENE, CRO ...) or the legal notice on the site, stored with evidence. Role allowlist: `info, contact, hello, office, sales, enquiries, inquiries, mail, reception, accueil, bureau, kantoor, secretariaat, secretariat, team`. | Excluded role boxes (not designated for offers): `privacy, dpo, gdpr, abuse, postmaster, noreply, no-reply, security, legal, jobs, careers, hr, billing, invoices, facturen, factures, support, webmaster`. A functional address can still be personal data if one identifiable person uses it (Belgian DPA rec. 01/2026 §31 [P]), so we always add the art. 14 notice. |
| `named_employee` | Address that identifies a person (`firstname@`, `f.lastname@`, `firstname.lastname@`) at a legal person. | Local part matches a person's name on the site, or is not on the role allowlist. | Belgian FPS Economy: such addresses are natural-person addresses, consent needed [P]. |
| `sole_trader` | Natural person in business: sole trader / eenmanszaak / entreprise personne physique / EI / micro-entrepreneur / sole proprietorship, **and partnerships without legal personality** (UK ordinary partnerships and English LPs, BE société simple/maatschap). Any address of theirs, including info@. | Registry says natural person or non-personal partnership; or no legal form found. | ICO: sole traders and some partnerships are "individual subscribers" [P]. |
| `consumer` | Private individual. | Not our market. | Always block. |
| `unknown_entity` | Legal form cannot be determined with confidence. | Classifier confidence below threshold, registry miss. | `review_only`; for ePrivacy purposes treat as a natural person until resolved (ICO: "If you are unsure ... treat the details as belonging to an individual subscriber") [P]. |

Free-mail domains (gmail.com, outlook.com, hotmail.*, yahoo.*, icloud.com, telenet.be, skynet.be, proximus.be,
orange.fr, free.fr, gmx.*, web.de, t-online.de ...) are never `legal_person_generic`: block.

### 3.2 Contact sources

| Code | Definition | Effect |
|---|---|---|
| `own_website` | Address visible on a public page of the business's own website, found by the passive scanner (no login, no form, robots.txt honoured). We store page URL, capture time and a screenshot/DOM excerpt. | Baseline for every row below. |
| `osm_tag` | `email` / `contact:email` tag of an OpenStreetMap object. Entered by a mapper, not necessarily by the business. | Downgrade `allow_*` → `review_only`; **block** in CA/AU/NZ (publication must be by or with the agreement of the address holder). Engine should try to confirm the same address on the business's own site; if found, the source becomes `own_website`. Art. 14 notice must name OSM as source. |
| `registry_field` | Email shown in a public register (KBO/BCE, Companies House, PEC index ...). | `review_only` at best; **block in IT** (Garante: PEC index addresses may not be used for promotional email without consent [PX]). Registry reuse terms **[LAWYER]**. |
| `inbound_consent` | The business asked us for something or gave documented consent (double opt-in, logged). | `allow_with_review` in every jurisdiction including DE/ES/IT/CH/NL; DE: express consent, double opt-in recommended (BGH I ZR 164/09) [S]. Outside this matrix's cold-outreach scope. |
| `forbidden` | Guessed or pattern-built addresses, enumeration, bought or rented lists, third-party directories, data behind a login or against a site's terms/robots, the prospect's contact form. | **Block always.** CNIL treats reconstructing professional addresses as needing its own legitimate-interest test and safeguards [P] https://www.cnil.fr/fr/reconstitution-adresses-professionnelles-quel-cadre ; CAN-SPAM treats address harvesting as an aggravated violation [R]; contact forms are form submissions (scanner rule). |

---

## 4. The matrix (contact source = `own_website`)

Cell = current decision. `*` = `targetAfterLegalReview: allow_auto`. `†` = would become the value in brackets if the
lawyer confirms the Belgian sender overlay does not apply to that country **and** approves the LIA.

| Jurisdiction | Legal person, generic role address | Named employee | Sole trader / non-legal-person partnership | Consumer | Entity unknown |
|---|---|---|---|---|---|
| **BE** Belgium | `allow_with_review`* | `block` | `block` | `block` | `review_only` |
| **NL** Netherlands | `review_only` | `block` | `block` | `block` | `review_only` |
| **LU** Luxembourg | `review_only` | `block` | `block` | `block` | `review_only` |
| **FR** France | `allow_with_review`* | `block`† (`allow_with_review`) | `block`† (`review_only`) | `block` | `review_only` |
| **DE** Germany | `block` | `block` | `block` | `block` | `block` |
| **IE** Ireland | `allow_with_review`* | `block`† (`review_only`) | `block` | `block` | `review_only` |
| **ES** Spain | `block` | `block` | `block` | `block` | `block` |
| **IT** Italy | `block` | `block` | `block` | `block` | `block` |
| **EU** other Member States (default) | `review_only` | `block` | `block` | `block` | `review_only` |
| **UK** United Kingdom | `allow_with_review`* | `block`† (`allow_with_review`) | `block` | `block` | `review_only` |
| **US** United States | `allow_with_review`* | `block`† (`allow_with_review`) | `block`† (`review_only`) | `block` | `review_only` |
| **CA** Canada | `allow_with_review`* | `block`† (`allow_with_review`) | `block`† (`allow_with_review`) | `block` | `review_only` |
| **AU** Australia | `allow_with_review`* | `block`† (`allow_with_review`) | `block`† (`allow_with_review`) | `block` | `review_only` |
| **NZ** New Zealand | `allow_with_review`* | `block`† (`allow_with_review`) | `block`† (`allow_with_review`) | `block` | `review_only` |
| **CH** Switzerland | `block` | `block` | `block` | `block` | `block` |
| **XX** country unknown | `review_only` | `block` | `block` | `block` | `review_only` |

Global hard blocks that override every cell: address or registrable domain on the suppression list; hostname on
`scan_optouts`; publication accompanied by a "no unsolicited email / no solicitation" statement; source `forbidden`;
free-mail domain; scan of the site blocked by robots.txt or failed (no outreach based on a blocked scan); no verified
finding to report; touch limit reached.

---

## 5. Jurisdiction detail

Each block: law that applies, recipient distinctions, consent model, disclosures, unsubscribe deadline, record-keeping,
penalties (order of magnitude), engine decision, lawyer points.

### 5.1 Belgium (sender and recipient)

- **Law.** Code of Economic Law (CEL) art. XII.13 §1: "L'utilisation du courrier électronique à des fins de publicité
  est interdite, sans le consentement préalable, libre, spécifique et informé du destinataire des messages."
  Burden of proof on the sender (XII.13 §4). FPS Economy spam FAQ [P]
  https://economie.fgov.be/fr/themes/line/commerce-electronique/spam/questions-frequemment-posees ; Belgian DPA
  opinion 02/2026 §9 [P] https://www.dataprotectionauthority.be/publications/avis-n0-02-2026.pdf
- **Exemptions (Royal Decree of 4 April 2003, art. 1).** 1° own customers, similar products, opt-out offered at
  collection (quoted verbatim in APD opinion 02/2026 §9 [P]); 2° **legal persons, where the electronic contact
  details used are impersonal** (APD rec. 01/2026 Annex 1 §27 [P]; FPS FAQ [P]: "Cette exception s'applique même si
  la personne morale n'est pas cliente").
- **Recipient distinctions** (FPS FAQ [P]): info@, contact@, sales@ ... of a legal person may receive unsolicited
  advertising; `nom.prénom@company.be` "il s'agit d'adresses de personnes physiques ... Il n'est donc pas permis
  d'envoyer de publicités à ces adresses sans l'accord préalable". Sole traders are natural persons, so the legal
  person exemption does not cover them (inference from the text; **[LAWYER Q2]**). The APD warns that a functional
  address used by one identifiable person can be personal data (rec. 01/2026 §31, Annex 1 §27 [P]).
- **"Advertising"** = any communication intended to promote, directly or indirectly, goods, services or the image of
  a business (CEL I.18, 6°) [P, quoted in FPS FAQ and APD rec.]. Our audit email is advertising.
- **Consent-request email**: FPS accepts a first email asking for consent if it contains no advertising, is explicit
  about its purpose, ideally mentions the right to object, does not presume consent from silence, and is not
  repeated within 2 years [P FPS FAQ]. Not enabled; possible future path for sole traders **[LAWYER Q3]**.
- **Disclosures in every advertising email** (FPS FAQ [P]): advertising clearly identifiable on receipt, otherwise the
  word "publicité" legibly; the person on whose behalf it is sent clearly identifiable; clear information on the
  right to object for the future and an appropriate electronic means to exercise it; a reply address for opt-out.
  Prohibited: using a third party's address or identity; falsifying or masking the origin or transmission path.
  Provider identity data under Book III/XII CEL (name, geographic address, KBO/BCE number, VAT, email) [R] **[LAWYER Q5]**.
- **GDPR layer**: needed whenever personal data is processed (scan screenshots with staff names; single-user
  functional addresses). Prospects with no relationship "ne peuvent en principe raisonnablement s'attendre à
  recevoir une communication de marketing direct" (APD rec. 01/2026 §121 [P]); LIA must show safeguards.
- **Unsubscribe deadline**: no fixed number found in Belgian sources; GDPR art. 21(3) objection is effective at once
  ("directement et sans examen supplémentaire", APD rec. §139 [P]). Our SLA: immediate.
- **Record-keeping**: proof of the legal-person/impersonal basis (registry extract, address type, source evidence);
  burden on sender [P].
- **Penalties**: fines EUR 26–10,000, bad faith up to EUR 50,000, "à multiplier par les décimes additionnels,
  c'est-à-dire par 8" (so EUR 208–80,000, up to EUR 400,000) [P FPS FAQ]; GDPR art. 83 up to EUR 20M / 4% [R]. The
  APD claims competence over ePrivacy-derived rules involving personal data alongside the FPS (rec. Annex 1 §§4–5 [P]).
- **Engine**: `legal_person_generic` with KBO legal form in {SRL/BV, SA/NV, SC/CV, ASBL/VZW, AISBL/IVZW,
  fondation/stichting, SE, public-law entity} → `allow_with_review`*; SNC/VOF and SComm/CommV → `review_only` until
  the lawyer confirms legal personality under the Companies Code **[LAWYER Q2]**; all natural-person types → block;
  unknown → `review_only`. Phone outreach is out of scope (Do Not Call Me scrub; see playbook).

### 5.2 Netherlands

- **Law.** Telecommunicatiewet art. 11.7: prior consent; since 1 October 2009 art. 11.7(1) also covers legal persons
  [PX] (Rechtbank Rotterdam ECLI:NL:RBROT:2015:7739,
  https://uitspraken.rechtspraak.nl/api/pdfdownload/ECLI_NL_RBROT_2015_7739 ; ACM decisions,
  https://www.acm.nl/nl/spam). A narrow exception for contact details that a legal person designated and published
  for receiving such messages is reported [S, note 04] but its text was not read **[LAWYER Q12 / Dutch counsel]**.
  Statute: https://wetten.overheid.nl/BWBR0009950 [R].
- **Recipient distinctions**: none in favour of businesses beyond that exception.
- **Disclosures**: identity, valid opt-out address in each message [S/R].
- **Penalties**: ACM administrative fines, statutory maximum believed to be EUR 900,000 or 10% of turnover [R].
- **Engine**: `legal_person_generic` → `review_only` (a human may record evidence that the address was published for
  receiving offers, or consent); everything else block.

### 5.3 Luxembourg

- **Law.** Law of 30 May 2005 (electronic communications privacy), art. 11 [R], coordinated text
  https://cnpd.public.lu/content/dam/cnpd/fr/legislation/droit-lux/doc_loi30052005_en.pdf (not read). Whether art. 11
  protects legal persons was **not verified** [U].
- **Engine**: `review_only` for `legal_person_generic`; block otherwise. **[LAWYER / Luxembourg counsel]**

### 5.4 France

- **Law.** Code des postes et des communications électroniques art. L34-5 + GDPR. CNIL page updated 10 June 2026 [P]
  https://www.cnil.fr/fr/la-prospection-commerciale-par-courrier-electronique-sms-mms-et-automate-dappel :
  - B2C: prior consent.
  - **B2B: "La prospection à l'égard de professionnels peut être fondée sur l'intérêt légitime de l'organisme lorsque
    l'objet de la sollicitation est en rapport avec la profession de la personne démarchée"**, with information and a
    simple, free way to object.
  - **"Les adresses génériques de type info@nomsociete.fr, contact@nomsociete.fr ou commande@nomsociete.fr, qui
    concernent de personnes morales, ne sont pas soumises aux principes rappelés ci-dessus."**
  - Every message must show the sender's identity and a simple way to refuse further messages.
- **Recipient distinctions**: generic legal-person address: outside the rule; named professional: legitimate interest
  if related to the profession; sole traders (EI, micro-entrepreneurs): whether CNIL's "professionnel" tolerance
  covers them is unclear **[LAWYER Q2 / French counsel]**.
- **Penalties**: GDPR art. 83 levels; CNIL "simplified procedure" sanctions (38 new ones since June 2026 per the CNIL
  page [P]); DGCCRF administrative fines for L34-5 breaches, believed up to EUR 75,000 (natural person) / EUR 375,000
  (legal person) [R].
- **Engine**: `legal_person_generic` → `allow_with_review`*; named employee → block† (would be `allow_with_review`
  with a recorded relevance-to-role justification); sole trader → block† (`review_only`); consumer block.

### 5.5 Germany

- **Law.** UWG § 7(2) **Nr. 2** (formerly Nr. 3 before the 2022 renumbering): advertising by electronic mail without
  the addressee's **prior express consent** is an unacceptable nuisance, applying to businesses as well as consumers;
  only the narrow existing-customer exception in § 7(3). [S] https://www.ihk-muenchen.de/email-marketing/ ;
  https://www.it-recht-kanzlei.de/b2b-e-mail-marketing-unterlassung-schadensersatz-uwg-dsgvo.html ;
  renumbering [S] https://cms.law/de/deu/legal-updates/Inbox-Advertising-nur-noch-mit-informierter-Einwilligung ;
  statute https://www.gesetze-im-internet.de/uwg_2004/__7.html [R]. The EDPB itself flags national rules that go
  beyond the Directive "with respect to direct marketing towards professionals" [P].
- **Penalties**: mainly civil: competitor/association warning letters (Abmahnung), cease-and-desist undertakings with
  contractual penalties, injunctions, damages; plus GDPR fines [S].
- **Engine**: block every cold email, including a "free audit". Only `inbound_consent` (express, documented, double
  opt-in) may be emailed.

### 5.6 Ireland

- **Law.** S.I. No. 336/2011 (ePrivacy Regulations) reg. 13 [R] https://www.irishstatutebook.ie/eli/2011/si/336 . DPC
  FAQ [PX] https://www.dataprotection.ie/en/dpc-guidance/faq-consent-electronic-direct-marketing : marketing emails to
  businesses (as distinct from individuals) "may be sent until such time as the sender is requested by the recipient
  business to stop"; any subsequent message would then be an offence. Individuals (including sole traders): consent.
- **Named employees** at companies: the regulation's treatment is unclear; GDPR applies **[LAWYER / Irish counsel]**.
- **Penalties**: criminal offences prosecuted by the DPC (it publishes prosecutions [PX]); believed up to EUR 5,000
  per offence on summary conviction and up to EUR 250,000 for a company on indictment [R].
- **Engine**: `legal_person_generic` (Ltd, DAC, PLC, CLG, UC on CRO) → `allow_with_review`*; named employee → block†
  (`review_only`); sole trader/partnership → block.

### 5.7 Spain

- **Law.** LSSI (Ley 34/2002) art. 21: commercial communications by email prohibited unless previously requested or
  expressly authorised; art. 21.2 existing-customer exception [PX AEPD resolutions, e.g.
  https://www.aepd.es/documento/a-00031-2019.pdf]. AEPD resolution extract: publication of a company's email address
  "no obsta a la posterior necesidad del recabado de un consentimiento específico" [PX]. Statute
  https://www.boe.es/buscar/act.php?id=BOE-A-2002-13758 [R].
- **Penalties**: minor infringement up to EUR 30,000 (arts. 38.4.d, 39.1.c) [PX]; serious EUR 30,001–150,000 [R];
  warning instead of fine possible (art. 39 bis) [PX].
- **Engine**: block every cold email.

### 5.8 Italy

- **Law.** Codice privacy art. 130: consent for email marketing; protects the "contraente", which includes legal
  persons (art. 121(1-bis)(f)) [PX Garante decisions, e.g. https://garanteprivacy.it/garante/doc.jsp?ID=5834805 ;
  guidelines of 4 July 2013 https://www.garanteprivacy.it/web/guest/home/docweb/-/docweb-display/print/2542348].
  Garante: addresses from the national PEC index may not be used for promotional email without prior consent [PX].
- **Penalties**: GDPR art. 83 levels applied by the Garante [R]; frequent enforcement on unsolicited marketing [PX].
- **Engine**: block every cold email.

### 5.9 Rest of the EU (default)

National implementations differ on legal persons (art. 13(5)) [R]. Without a verified national rule, assume consent
is required for natural persons and possibly for legal persons. **Engine**: `legal_person_generic` → `review_only`;
everything else block. Add a country row only after counsel in that country confirms it.

### 5.10 United Kingdom

- **Law.** PECR reg. 22/23 + UK GDPR. ICO B2B guidance [P]
  https://ico.org.uk/for-organisations/direct-marketing-and-privacy-and-electronic-communications/business-to-business-marketing/ :
  - Corporate subscribers = companies, LLPs, Scottish partnerships, some government bodies, other bodies corporate;
    "the email address or telephone number of an employee at a corporate body would constitute a corporate
    subscriber". **"The PECR rule on direct marketing by electronic mail does not apply to corporate subscribers"**,
    but you must not disguise or conceal your identity and must give a valid address for opt-out; you should comply
    with a corporate subscriber's opt-out and keep a "do not email" list.
  - **Sole traders, certain partnerships (non-LLP English/Welsh/NI partnerships) and unincorporated bodies are
    individual subscribers**: consent or soft opt-in required.
  - "If you are unsure whether the contact details belong to an individual subscriber or a corporate subscriber ...
    you should treat the details as belonging to an individual subscriber."
  - UK GDPR applies to named work addresses (e.g. firstname.lastname@); the right to object to direct marketing is
    absolute; privacy information within a reasonable period and no later than one month when data comes from
    public sources; publicly available data does not imply agreement to marketing.
  - Tracking pixels in marketing emails fall under the PECR storage/access (cookie) rules for all subscribers.
  - The page states it is "under review" after the Data (Use and Access) Act.
- **Penalties**: since 5 February 2026, PECR fines up to **GBP 17.5 million or 4% of global turnover** [P]
  https://ico.org.uk/about-the-ico/media-centre/news-and-blogs/2026/02/statement-on-the-commencement-of-the-data-use-and-access-act-duaa
- **Engine**: `legal_person_generic` (Companies House: Ltd, plc, LLP; Scottish partnership → `review_only`) →
  `allow_with_review`*; named employee at a corporate → block† (`allow_with_review` under UK GDPR LI); sole trader /
  partnership → block (PECR consent).

### 5.11 United States

- **Law.** CAN-SPAM Act, FTC compliance guide [PX]
  https://www.ftc.gov/business-guidance/resources/can-spam-act-compliance-guide-business : opt-out regime; "makes no
  exception for business-to-business email"; no false or misleading header information; no deceptive subject lines;
  identify the message as an ad; include a **valid physical postal address** (street address, registered PO box or
  registered private mailbox); clear opt-out notice; **honour opt-outs within 10 business days**; the opt-out
  mechanism must work for at least 30 days after sending; no fee or extra data to opt out; never sell or transfer
  opted-out addresses [PX/R]. Harvesting addresses from websites is an aggravating factor [R].
- **Penalties**: up to **USD 53,088 per non-compliant email** (2025 inflation level); the FTC published that no 2026
  adjustment would be made [PX] https://public-inspection.federalregister.gov/2026-18853.pdf . State laws largely
  preempted except for falsity/deception [R].
- **GDPR**: still applies to us for US natural persons (art. 3(1)).
- **Engine**: `legal_person_generic` with evidence of incorporation (Inc., Corp., LLC, LLP, PC in the legal name or
  a state registry) → `allow_with_review`*; named employee → block† (`allow_with_review`); sole proprietor → block†
  (`review_only`); consumer block (not our market). Whether a Belgian postal address satisfies the "valid physical
  postal address" rule **[LAWYER Q15]**.

### 5.12 Canada

- **Law.** CASL s. 6: no commercial electronic message (CEM) without consent, identification and an unsubscribe
  mechanism [R] https://laws-lois.justice.gc.ca/eng/acts/E-1.6/ . **Implied consent by conspicuous publication**
  (s. 10(9)(b)): the recipient conspicuously published, or caused to be published, the address; the publication is
  not accompanied by a statement that they do not wish to receive unsolicited CEMs; and the message is relevant to
  their business, role, functions or duties in a business or official capacity [PX/S]. CRTC (Blackstone, CRTC
  2017-367; Compu-Finder, CRTC 2017-368) and the Federal Court of Appeal (2020): mere availability online is not
  enough, publication by a third party on its own initiative does not count, a job title alone does not prove
  relevance, and the sender must show evidence, not assumptions [S]
  https://www.bennettjones.com/Blogs-Section/CRTC-Assesses-Conspicuous-Publication-Basis-of-Implied-Consent-in-CASL-Enforcement-Decision ;
  ISED https://ised-isde.canada.ca/site/canada-anti-spam-legislation/en/node/7 [PX];
  fightspam https://www.fightspam.gc.ca/eic/site/030.nsf/eng/00008.html [PX].
- **Disclosures**: sender name (and on whose behalf), mailing address and one of phone/email/web address, valid for at
  least 60 days after sending; unsubscribe mechanism "readily performed", at no cost [PX]
  https://crtc.gc.ca/eng/com500/faq500.htm .
- **Unsubscribe**: give effect "without delay, and in any event no later than 10 business days" [PX/S].
- **Record-keeping**: the person relying on consent bears the onus of proving it (s. 13) [R/PX]: store the
  publication evidence (URL, capture, absence of a "no solicitation" statement) and the relevance justification.
- **Penalties**: administrative monetary penalties up to **CAD 10 million per violation** for businesses
  (CAD 1 million for individuals) [PX/S].
- **Engine**: `legal_person_generic` → `allow_with_review`* only with stored evidence that the address is on the
  business's own site, no "no solicitation" statement on that page, and a relevance justification ("message about
  the business's own public website, sent to its general business mailbox"); named employee / sole trader → block†
  (`allow_with_review` with the same evidence); `osm_tag` → block.

### 5.13 Australia

- **Law.** Spam Act 2003 s. 16 (consent, identification, functional unsubscribe) [R]
  https://www.legislation.gov.au/C2004A01214/latest/text . Schedule 2 clause 4 "When consent may be inferred from
  publication of an electronic address": inferred consent requires conspicuous publication, a reasonable assumption
  that it was published with the account-holder's agreement, no statement refusing unsolicited messages, and
  relevance to the work-related business, functions or duties of the person [R; heading confirmed PX]. ACMA: mere
  publication is not enough; Oneflare could not rely on it because its ads were not relevant to recipients' work [PX].
- **Disclosures**: identify the sender, include contact details, easy unsubscribe that does not require a login or
  extra personal information, functional for at least 30 days after sending [PX]
  https://www.acma.gov.au/avoid-sending-spam ;
  https://www.acma.gov.au/sites/default/files/2024-05/Fact%20sheet%20-%20email%20and%20SMS%20unsubscribe%20rules.pdf
- **Unsubscribe**: actioned within **5 working days** [PX].
- **Penalties**: civil penalties and infringement notices; e.g. Commonwealth Bank paid AUD 3.55 million for
  requiring a login to unsubscribe [PX]; statutory per-day maxima scale with prior record [R].
- **Engine**: as Canada (`allow_with_review`* for generic company addresses on the business's own site with no
  refusal statement; natural persons block†; `osm_tag` block).

### 5.14 New Zealand

- **Law.** Unsolicited Electronic Messages Act 2007 [R] https://www.legislation.govt.nz/act/public/2007/7/en/latest/ :
  consent may be express, inferred, or **deemed** where the address was conspicuously published in a business or
  official capacity, without a statement refusing unsolicited messages, and the message is relevant to the business,
  role, functions or duties [PX DIA FAQ https://dia.govt.nz/Spam-Frequently-Asked-Questions]. DIA: an address being
  findable on the internet does not necessarily mean it was "conspicuously published" [PX]. Onus of proving consent on
  the sender (s. 9(3)) [PX].
- **Disclosures**: accurate sender information; functional unsubscribe facility (s. 10, s. 11) [PX].
- **Unsubscribe**: believed effective within 5 working days [R].
- **Penalties**: DIA infringement notices; court civil pecuniary penalties, believed up to NZD 200,000 (individual) /
  NZD 500,000 (organisation) [R].
- **Engine**: as Canada/Australia.

### 5.15 Switzerland

- **Law.** UWG (Federal Act against Unfair Competition) art. 3 para. 1 lit. o: mass advertising by telecommunication
  without prior consent, without correct sender details or without an easy free way to refuse is unfair; existing
  customers exception [PX/S] https://www.bakom.admin.ch/en/when-is-mass-sending-allowed ;
  https://www.weka.ch/themen/datenschutz-und-it-recht/datenschutz-umsetzen/article/datenschutz-newsletter-rechtssicheres-e-mail-marketing-in-der-schweiz/ ;
  statute https://www.fedlex.admin.ch/eli/cc/1988/223_223_223/de [R]. BAKOM: explicit consent; no B2B exception found.
- **Penalties**: criminal on complaint (UWG art. 23), believed up to 3 years' custodial sentence or a monetary penalty
  [R].
- **Engine**: block. Whether individually reviewed, personalised emails are "Massenwerbung" **[LAWYER / Swiss counsel]**.

### 5.16 Unknown country

Eligibility cannot be determined → `review_only` for a generic legal-person address (a human sets the country from
the registry or legal notice and the gate re-runs); natural persons stay blocked by the Belgian sender overlay.

---

## 6. GDPR layer (applies on top of every row)

### 6.1 Lawful basis and the legitimate-interest assessment (LIA)

- Where ePrivacy rules require consent, legitimate interest cannot be used for the sending (EDPB LI v2.0 §113 [P];
  APD rec. Annex 1 §11 [P]). Where they do not (legal-person generic addresses in BE/FR/IE/UK/US/CA/AU/NZ), any
  personal data involved (e.g. incidental staff names in screenshots, a functional box used by one person) needs a
  basis: **art. 6(1)(f) legitimate interest**, documented **before** processing (EDPB LI v2.0 §117 [P]).
- **LIA elements** (EDPB LI v2.0, three cumulative conditions §111 [P]):
  1. *Legitimate interest*: promoting our monitoring service to businesses by showing evidence of problems on their
     own public website. Lawful, specific, present.
  2. *Necessity*: could the interest be achieved by less intrusive means (EDPB §118)? Safeguards: generic role
     addresses only; no named persons; no profiling or enrichment; no tracking; data limited to the business, its
     public site and the scan; post is a less intrusive alternative and stays available for blocked cells.
  3. *Balancing*: reasonable expectations (business publishing a contact address on its own site for business
     enquiries; but the APD says cold prospects in principle do not expect direct marketing, rec. §121 [P]); impact
     (one message, at most one follow-up, private expiring report); safeguards (opt-out in every message, immediate
     suppression, art. 14 notice in the first message, 90-day deletion, human approval, findings only from verified
     evidence, no fabricated statistics). Inform people that the LIA summary is available on request (EDPB §66 [P]).
- The right to object to direct marketing is **unconditional**; comply always, no balancing (art. 21(2)–(3); EDPB
  §121 [P]; APD rec. §§138–139 [P]).
- **[LAWYER Q6]**: sign off the LIA, in particular against the APD's §121 position.

### 6.2 Art. 14 information duty: timing

WP29/EDPB transparency guidelines (WP260 rev.01) §§ on art. 14(3) [P]
https://www.edpb.europa.eu/system/files/documents/2023-09/wp260rev01_en.pdf :
- within a reasonable period and **at the latest one month** after obtaining the data (14(3)(a));
- if used to communicate with the person, **at the latest at the first communication** (14(3)(b)), but the one-month
  maximum still applies if first contact would come later;
- art. 14(5)(b) "disproportionate effort" is read restrictively; the APD rejected it for a data broker that had contact
  details (Black Tiger, rec. §135 [P]).

**Engine rules**: the art. 14 notice is in the first email; personal data collected but not used within 30 days is
deleted (or the person is notified); the right to object is shown "explicitly ... clearly and separately from any
other information" at the latest at the first communication (art. 21(4), quoted in APD rec. §142 [P]).

### 6.3 Art. 14 notice: required content and draft text

Required items (art. 14(1)–(2), WP260 annex [P]): controller identity and contact; DPO contact if any; purposes and
legal basis; the legitimate interest pursued; categories of data; recipients (e.g. email provider); transfers outside
the EEA and safeguards; retention period; rights (access, rectification, erasure, restriction, objection,
portability where applicable); right to complain to a supervisory authority; **the specific source and whether it was
publicly accessible** ("The specific source of the data should be provided unless it is not possible", WP260 [P]);
existence of automated decision-making (none).

Layer 1, appended **by code** to every message (never by AI), in the message language; English draft:

> **Your right to object.** You can stop all messages from us at any time, free of charge: {{one_click_url}} or
> reply "STOP". We then delete what we hold about {{domain}} and keep only a one-way fingerprint of the address and
> domain so we never contact you again.
>
> **Why you received this and what we hold.** {{legal_name}} ("Faultline"), {{postal_address}}, enterprise number
> {{kbo_number}}, {{privacy_email}}, sends this business message to {{recipient_address}} because that address is
> published on {{source_url}} (seen on {{seen_date}}). On {{scan_date}} our automated browser, identified as
> FaultlineBot, visited {{pages}} public pages of {{domain}} without submitting forms or logging in. We use the
> business contact details and the scan results to offer website monitoring, on the basis of our legitimate interest
> (GDPR art. 6(1)(f)); a summary of our assessment is available on request. Our email provider {{esp_name}} processes
> them for us{{transfer_clause}}. We delete them after 90 days if you do not reply. You may ask for access,
> correction, deletion or restriction at {{privacy_email}} and complain to the Belgian Data Protection Authority
> (www.dataprotectionauthority.be) or your local authority. Full notice: {{privacy_url}}.

Layer 2: a "If we contacted you or scanned your website" section on the public privacy page, with all items above.
Translations (NL, FR, DE) and the wording itself **[LAWYER Q7]**.

### 6.4 Data subject rights handling

| Right | Handling | Deadline |
|---|---|---|
| Objection to direct marketing (art. 21(2)–(3)) | One-click unsubscribe (RFC 8058 POST and visible link), reply "STOP"/"unsubscribe"/"désinscrire"/"afmelden"/"abmelden" or any reply that may be an objection, privacy email, post. Suppress first, classify later. Covers the address **and** the registrable domain. No justification asked, no login, no fee. | Link: synchronous. Replies: ≤ 1 business day. |
| Erasure (art. 17) | Delete prospect, scan artefacts, drafts, send log entries that identify the person; keep only the suppression hash (APD rec. §141 [P]; CNIL [P]). | Without undue delay; ≤ 1 month (art. 12(3)) [R]. |
| Access (art. 15) | Export what we hold, including the source (15(1)(g)). Identity check proportionate: a request from the same mailbox suffices. | ≤ 1 month, extendable by 2 [R]. |
| Rectification, restriction | Manual, logged. | ≤ 1 month. |
| Unclear requests | Interpret in good faith; an imprecise request is not a reason to refuse (APD rec. §137 [P]). | — |

Every request and response is audit-logged (type, received, closed, outcome), without copying message bodies beyond
what is needed.

### 6.5 Retention

| Data | Retention | Basis |
|---|---|---|
| Personal data collected, not yet notified | ≤ 30 days, then delete or notify | Art. 14(3)(a) one-month maximum [P WP260] |
| Prospect record, lead scan artefacts, drafts | 90 days after last send without reply (`createLeadScan` share links already expire after 90 days) | Our policy; APD: prospect data should be kept shorter than customer data (rec. §61 [P]) |
| On objection or erasure | Delete at once, keep only the suppression hash | APD rec. §§62, 141 [P] |
| Compliance send log (rule ID, decision, evidence pointers, timestamps, template ID, content hash; no body copy) | 3 years after the last send, then delete | Proof of basis (BE XII.13 §4, CASL s. 13); **[LAWYER Q8: Belgian prescription periods may justify up to 5 years]** |
| Suppression list | Permanent while outreach exists; necessity review every 36 months; never used for any other purpose | CNIL: keep at least 3 years, hashes recommended, purpose-limited [P]; APD rec. §141 [P]; ICO: suppress rather than delete [P] |
| Re-contact cooldown for a domain that got 2 touches without reply | 2 years | Our policy, by analogy with the FPS 2-year rule for consent requests [P] |

### 6.6 Suppression data: hash-only design

CNIL [P] https://www.cnil.fr/fr/comment-utiliser-une-liste-repoussoir-pour-respecter-lopposition-la-prospection :
keep "uniquement les empreintes"; hashed data remain personal data and must be secured; use robust algorithms; at
least 3 years. APD rec. §141 [P]: keep only what is strictly necessary for the objection and protect it (e.g.
encryption).

Engine design:
- `hmac_sha256(key_vN, normalised_value)`, key from an environment variable (never logged, never sent to the client,
  backed up securely: losing it loses the suppression list). A keyed hash resists dictionary reversal better than a
  plain SHA-256 of an email address.
- Normalisation: trim, lowercase, IDN to punycode. Store a second hash with any `+tag` removed (over-suppression is
  the safe direction). Domain entries: registrable domain (eTLD+1).
- Row: `hash, kind (email|domain), key_version, reason (unsubscribe_link|reply_objection|complaint|manual|hard_bounce|scan_optout), created_at`.
  No plaintext, no name, no free text.
- Checked at draft time **and** at send time; also checked before `createLeadScan` (an outreach objection stops lead
  scans of that domain), and `scan_optouts` hostnames are treated as outreach suppression.

---

## 7. Message content and practices (superset applied to every jurisdiction)

Required, appended or enforced in code:
1. Real sender: `From` a real person at Faultline's own domain; legal name, trading name "Faultline", KBO/BCE number,
   VAT number, geographic postal address, reply-capable email, website (BE [P]/[R]; CASL; CAN-SPAM; ACMA; UEMA; CH).
2. Honest subject, no "Re:"/"Fwd:", no false urgency; commercial nature identifiable on receipt; a first-line label
   such as "Commercial message from Faultline" (covers BE "publicité" label rule [P] and CAN-SPAM ad identification).
3. Source of the address and what the scan did (section 6.3).
4. Only verified findings with dates; numbers and URLs must exist in stored evidence; no money-lost estimates, no
   fabricated statistics, no fake familiarity ([research note 04, D and H](../research/04-legal-ethics-brand.md)).
5. One-click unsubscribe: `List-Unsubscribe: <https://...>` (one HTTPS URI) and
   `List-Unsubscribe-Post: List-Unsubscribe=One-Click`, both covered by the DKIM signature, POST handled without a
   redirect [PX RFC 8058 https://www.rfc-editor.org/rfc/rfc8058.html ; Gmail sender guidelines
   https://support.google.com/mail/answer/81126]; plus a visible link in the body and "reply STOP". Tokens never
   expire (CASL needs ≥ 60 days, CAN-SPAM and ACMA ≥ 30 days).
6. Art. 14 layer-1 notice with the right to object shown separately (section 6.3).
7. Touch limit: first message plus at most one follow-up 6–8 days later, only if the finding was re-verified that day;
   nothing after an objection; 2-year cooldown afterwards ([SALES_PLAYBOOK.md §6](../SALES_PLAYBOOK.md)).

Prohibited: open-tracking pixels (PECR storage/access rules apply to pixels [P ICO]; CNIL recommendation of
14 April 2026 on email tracking pixels [P] https://www.cnil.fr/fr/recommandation-pixels-retour-dexperience);
click-tracking redirects for sales scoring; mailbox or domain rotation; spintax; fake engagement; using a third
party's identity or masking the origin (BE [P]); sending via the prospect's contact form; buying, renting or guessing
addresses; AI-written legal footers.

---

## 8. OpenStreetMap as a discovery source

- **Licence.** OSM data is under the ODbL. OSMF Licence FAQ [P]
  https://osmfoundation.org/wiki/Licence/Licence_and_Legal_FAQ :
  - Use for any purpose, including commercial.
  - "Public Use" = distributing OSM data, a Derivative Database or a Produced Work outside your organisation; "If you
    only use OSM data and any Derivative Databases privately ... within your ... company then it is not public use";
    "If you do not make Public Use of the data, then you do not have to share anything with anybody."
  - Derivative Database = adapting, modifying, enhancing, correcting or extending OSM data. A lead database built by
    adding our scan results, classifications and contact verification to OSM business objects is very likely a
    **Derivative Database** [our reading; Collective Database guideline may apply to clearly independent layers]
    https://osmfoundation.org/wiki/Licence/Community_Guidelines [P].
  - Produced Work: you may license it as you like, but recipients may request the underlying data and any Derivative
    Database under ODbL (FAQ [P]; Produced Work guideline, endorsed 2014-06-06 [P]
    https://osmfoundation.org/wiki/Licence/Community_Guidelines/Produced_Work_-_Guideline).
  - Attribution: databases must carry attribution to OpenStreetMap and the ODbL text or link; "© OpenStreetMap
    contributors" remains acceptable [P] https://osmfoundation.org/wiki/Licence/Attribution_Guidelines .
- **Engine decisions.**
  1. Keep the OSM-derived lead database **internal** (staff-only tables). Never export, sell or share it with agencies
     or customers; doing so is Public Use and triggers share-alike **[LAWYER Q13]**.
  2. Store, for every OSM-derived field, the OSM element type/ID/version and retrieval date, and keep an ODbL
     attribution record in the database.
  3. Reports sent to a prospect contain **no OSM data** (only the prospect's own scan). If any OSM-derived fact appears
     in a message (e.g. business name or address), add "Business data © OpenStreetMap contributors (ODbL)" and be ready
     to supply the relevant extract on request **[LAWYER Q13]**.
  4. Usage policies: Nominatim public server: absolute maximum 1 request/second for the whole application, a
     specific User-Agent, bulk geocoding discouraged [PX] https://operations.osmfoundation.org/policies/nominatim/ .
     Prefer regional extracts (Geofabrik) or a self-hosted instance; Overpass fair-use limits not verified [U].
  5. **Personal data in OSM**: sole traders' names, addresses and emails are personal data; OSM tags were entered by
     mappers, not necessarily by the business. Name OSM as the source in the art. 14 notice; for CA/AU/NZ an OSM-only
     address fails "published by the person" (block); elsewhere `review_only` until the address is confirmed on the
     business's own website.

## 9. Contact emails published on a business's own website

- Lawful to *read* as part of a passive scan; publication does not equal agreement to marketing (ICO [P]; AEPD [PX];
  Garante [PX]); the address remains subject to the country row.
- Use only addresses present in the rendered public page of the business's own domain; record URL, capture time,
  DOM excerpt/screenshot and whether the page contains a refusal statement (multilingual patterns, e.g. "no
  solicitation", "geen reclame", "pas de démarchage", "keine Werbung"). A refusal statement → block.
- Never derive an address from a name, never try `info@` because it "usually exists", never send to an address
  found only in page source comments, scripts, PDFs behind forms, or image text.
- Role allowlist and exclusions as in section 3.1.

## 10. Screenshots of their site in a private report

- **GDPR**: screenshots can contain staff names, faces, customer reviews: we are controller; crop to the element at
  issue, blur faces and email addresses, never extract people's data into fields; art. 14 notice covers the scan
  ([note 04 B.4](../research/04-legal-ethics-brand.md)).
- **Copyright**: a screenshot reproduces protected page content. Sending it privately to the site's owner, for review
  of that page, is low-risk; quotation for criticism or review (InfoSoc Directive art. 5(3)(d); CEL art. XI.189 [R])
  is the likely basis **[LAWYER Q11]**. Never use prospects' screenshots, names or logos in our marketing without
  written consent; reports stay private, `noindex`, expiring, revocable.
- **Report access logging**: log only for security and abuse prevention; do not use views for sales scoring
  (behavioural tracking) **[LAWYER Q14]**.

---

## 11. How the engine evaluates a contact (implemented from the rules file)

```
evaluate(contact, message):
  if suppressed(hmac(address)) or suppressed(hmac(domain)) or scanOptedOut(hostname): BLOCK "suppressed"
  if contact.source == forbidden or freeMail(address): BLOCK
  if refusalStatementOnSourcePage: BLOCK
  if not message.hasVerifiedFinding or scan.status != completed: BLOCK "no verified evidence"
  if touchesForDomain >= 2 or objectionRecorded: BLOCK
  country := registeredSeatCountry(contact) ?? "XX"
  type    := recipientType(contact)   # below confidence threshold -> unknown_entity
  row     := rules.jurisdictions[country] ?? rules.jurisdictions["EU" if euMember(country) else "XX"]
  d       := row.rules[type].decision
  d       := strictest(d, senderOverlay(type))            # section 2.3
  d       := applySourceModifier(d, contact.source, country)  # section 3.2
  if d == allow_auto and not (autonomousModeAuthorised and row.legalReview.status == "approved" and evidenceComplete): d := allow_with_review
  if d in (allow_auto, allow_with_review) and missingEvidence(row.requiredEvidence): d := review_only
  record(decision=d, ruleId, rulesVersion, evidencePointers)
  return d
```

`strictest` order: `block` > `review_only` > `allow_with_review` > `allow_auto`. The send path re-runs `evaluate`
immediately before transmission (state can change between approval and send).

## 12. Record-keeping (per message)

`rule_id`, `rules_version`, `decision`, `decided_at`, `approved_by` + `approved_at` (supervised), `country` + evidence
(registry ID/extract URL or legal-notice URL + capture), `legal_form` + evidence, `recipient_type` + classifier
confidence, `address_type` (role/named/free-mail), `source` + `source_url` + `captured_at` + evidence artefact ID,
`refusal_statement_checked` (bool + text excerpt if found), `relevance_justification` (CA/AU/NZ), `template_id`,
`content_sha256`, `finding_ids` used, `message_id`, `sent_at`, `transport`, unsubscribe/objection events with
timestamps and processing time, follow-up linkage. Retain per section 6.5.

---

## 13. What other areas must do

- **Growth/leads tables (0030–0039)**: fields in section 12; suppression table per 6.6 (hash, kind, key_version,
  reason, created_at; no plaintext); a `legal_review` table or config per jurisdiction with status, reviewer, date,
  notes; rules-file version pinned per decision.
- **Pre-send gate**: load `compliance-rules.draft.json` (validate with zod at startup; refuse to start if invalid),
  implement section 11, and test every matrix cell plus source modifiers and hard blocks in `tests/growth/`.
- **Transport**: RFC 8058 headers + DKIM; sandbox outbox only in development; real transports stay behind
  `GROWTH_ALLOW_REAL_SEND` (unset here).
- **Classifiers**: legal-form lookup adapters (KBO/BCE, Companies House, CRO, SIRENE) behind "needs configuration";
  role-address and free-mail lists; refusal-statement detector (multilingual); country from registry or legal notice.
- **Privacy page** (marketing team owns `src/app/(marketing)/**`): add the layer-2 "If we contacted you or scanned your
  website" section; request it from that team rather than editing.
- **Founder**: obtain the lawyer answers in section 14 before any real send; record approvals per jurisdiction.
- **Re-verification pass** once hosts are allowed: read GDPR arts. 3, 6, 12–14, 21 and ePrivacy art. 13 on eur-lex;
  e-Commerce Directive Annex; UWG § 7; Tw art. 11.7; LSSI art. 21; Codice art. 130; S.I. 336/2011 reg. 13; Law of
  30 May 2005 art. 11 (LU); CASL ss. 6, 10, 11, 12, 13 and the Regulations; Spam Act s. 7, s. 16, Sch. 2 cl. 4;
  UEMA ss. 9–11, 45; UWG CH art. 3(1)(o), 23; FTC CAN-SPAM guide; RFC 8058; ODbL 1.0 text; Royal Decree of
  4 April 2003 on the Belgian Official Journal.

## 14. Open questions for a Belgian lawyer

1. **Reach of Belgian law.** Do CEL art. XII.13 and the Royal Decree of 4 April 2003 govern emails sent by a
   Belgian-established provider to recipients in other EU states and outside the EU? How does that combine with the
   recipient country's rules (e-Commerce Directive Annex derogation)? This decides every `†` cell.
2. **Royal Decree art. 1, 2° scope.** Which entity forms count as "personnes morales" (SNC/VOF and SComm/CommV under
   the Companies and Associations Code; ASBL; public bodies)? Is a sole trader always excluded? Is an "impersonal"
   address limited to role boxes on the company's own domain; does sales@/hello@/office@ qualify; what if a one-person
   SRL's info@ is read only by its owner (APD rec. §31)?
3. **Advertising and consent requests.** Is our first email (verified findings + free private report + offer) "publicité"
   under CEL I.18, 6°? May we send sole traders a consent-request email under the FPS conditions, and may it mention
   that we found problems on their site?
4. **Labelling.** When is an email "clearly identifiable" as advertising so that the "publicité/reclame" label is not
   needed? Is our first-line label sufficient in NL/FR/DE?
5. **Identity data** required in each email (Books III and XII CEL): KBO number, VAT, geographic address, others?
6. **LIA** for legal-person generic addresses where incidental personal data is processed, given APD rec. 01/2026 §121
   ("prospects cannot in principle reasonably expect" direct marketing). Is LI defensible with our safeguards?
7. **Art. 14**: is the layer-1 notice in the first email plus the privacy page sufficient? How to inform people who
   appear incidentally in screenshots (14(5)(b) is read narrowly)?
8. **Retention**: send-log retention (3 vs 5 years) given Belgian prescription periods; permanent keyed-hash
   suppression list: acceptable under minimisation?
9. **Sanctions**: current XII.13 sanction levels after the Book XV restructuring; FPS Economy and APD both competent
   (risk of double proceedings)?
10. **Autonomous mode**: any legal requirement for per-message human review? Does the AI Act art. 50 transparency
    duty reach AI-drafted, human-approved private B2B emails?
11. **Screenshots**: copyright basis (quotation, CEL XI.189) for screenshots of a prospect's site in a private report
    sent to that prospect; site terms of use.
12. **Netherlands / Luxembourg / Ireland / France**: confirm the rows with local counsel (NL 11.7 exception for
    published business addresses; LU art. 11 and legal persons; IE named employees; FR sole traders).
13. **OSM**: is our internal lead DB a Derivative Database; does sending a prospect report (a Produced Work?) oblige
    us to offer data under ODbL; lawful basis and art. 14 for OSM data about sole traders.
14. **Report access logs**: may we log report views by token for security only; is any use for follow-up timing
    "tracking" requiring consent?
15. **Non-EU**: UK representative need if we only email corporate generic addresses; whether a Belgian postal address
    satisfies CAN-SPAM; whether CASL/Spam Act/UEMA "conspicuous publication" is met by a contact page on the
    business's own site; whether foreign enforcement (CRTC, ACMA, DIA, FTC) realistically reaches a Belgian SME (risk
    framing only, not a reason to relax rules).
16. **Switzerland**: are individually reviewed, personalised emails "Massenwerbung" under UWG art. 3(1)(o)?

## 15. Sources

| # | Source | Status | Used for |
|---|---|---|---|
| 1 | FPS Economy, "Questions fréquemment posées sur le spamming" https://economie.fgov.be/fr/themes/line/commerce-electronique/spam/questions-frequemment-posees | [P] | BE consent rule, legal-person and impersonal-address exemption, named addresses, consent-request email, disclosures, prohibited methods, fines |
| 2 | Belgian DPA, Recommendation 01/2026 on direct marketing (post-consultation version of draft 01/2025; PDF dated Apr–Jun 2026) https://www.dataprotectionauthority.be/publications/recommandation-01-2025-relative-aux-traitements-de-donnees-a-caractere-personnel-dans-le-cadre-du-marketing-direct.pdf | [P] | Functional addresses (§31), retention (§§61–62), prospects (§121), art. 14 exceptions (§135), objection (§§138–143), suppression data (§141), ePrivacy interplay (Annex 1), RD art. 1 2° (Annex 1 §27), CJEU C-654/23 |
| 3 | Belgian DPA, Opinion 02/2026 https://www.dataprotectionauthority.be/publications/avis-n0-02-2026.pdf | [P] | XII.13 text, RD art. 1 1° text, definitions |
| 4 | EDPB Guidelines 1/2024 on legitimate interest, v2.0 adopted 10 Nov 2026 https://www.edpb.europa.eu/system/files/2026-11/edpb_guidelines_202401_legitimateinterest_v2_en.pdf | [P] | LIA test, direct marketing §§108–121, ePrivacy precedence |
| 5 | EDPB Guidelines 3/2018 territorial scope https://www.edpb.europa.eu/sites/default/files/files/file1/edpb_guidelines_3_2018_territorial_scope_after_public_consultation_en_1.pdf | [P] | GDPR art. 3(1) regardless of data subject location |
| 6 | WP29 Transparency Guidelines WP260 rev.01 (EDPB-endorsed) https://www.edpb.europa.eu/system/files/documents/2023-09/wp260rev01_en.pdf | [P] | Art. 14(3) timing, art. 14 content, source disclosure |
| 7 | ICO, Business-to-business marketing https://ico.org.uk/for-organisations/direct-marketing-and-privacy-and-electronic-communications/business-to-business-marketing/ | [P] | UK corporate vs individual subscribers, UK GDPR, public data, objections, pixels |
| 8 | ICO, DUAA commencement statement (5 Feb 2026) https://ico.org.uk/about-the-ico/media-centre/news-and-blogs/2026/02/statement-on-the-commencement-of-the-data-use-and-access-act-duaa | [P] | PECR fines GBP 17.5M / 4% |
| 9 | CNIL, prospection par courrier électronique (10 Jun 2026) https://www.cnil.fr/fr/la-prospection-commerciale-par-courrier-electronique-sms-mms-et-automate-dappel | [P] | FR B2B rule, generic addresses |
| 10 | CNIL, liste repoussoir https://www.cnil.fr/fr/comment-utiliser-une-liste-repoussoir-pour-respecter-lopposition-la-prospection | [P] | Hash-only suppression, ≥ 3 years |
| 11 | CNIL, reconstitution d'adresses professionnelles https://www.cnil.fr/fr/reconstitution-adresses-professionnelles-quel-cadre | [P] | Address guessing constraints |
| 12 | CNIL, tracking pixels recommendation follow-up https://www.cnil.fr/fr/recommandation-pixels-retour-dexperience | [P] | Pixels recommendation of 14 Apr 2026 |
| 13 | OSMF Licence and Legal FAQ https://osmfoundation.org/wiki/Licence/Licence_and_Legal_FAQ ; Community Guidelines https://osmfoundation.org/wiki/Licence/Community_Guidelines ; Produced Work guideline https://osmfoundation.org/wiki/Licence/Community_Guidelines/Produced_Work_-_Guideline ; Attribution Guidelines https://osmfoundation.org/wiki/Licence/Attribution_Guidelines | [P] | ODbL public use, derivative DB, produced works, attribution |
| 14 | FTC CAN-SPAM guide https://www.ftc.gov/business-guidance/resources/can-spam-act-compliance-guide-business ; Federal Register 2026 no-adjustment notice https://public-inspection.federalregister.gov/2026-18853.pdf | [PX] | US rules and penalty |
| 15 | CASL: ISED https://ised-isde.canada.ca/site/canada-anti-spam-legislation/en/node/7 ; fightspam https://www.fightspam.gc.ca/eic/site/030.nsf/eng/00008.html ; CRTC FAQ https://crtc.gc.ca/eng/com500/faq500.htm ; Bennett Jones on CRTC 2017-367 | [PX]/[S] | CA implied consent, disclosures, unsubscribe, AMPs |
| 16 | ACMA https://www.acma.gov.au/avoid-sending-spam ; unsubscribe fact sheet; CBA report | [PX] | AU inferred consent, unsubscribe, penalties |
| 17 | DIA NZ FAQ https://dia.govt.nz/Spam-Frequently-Asked-Questions ; https://www.dia.govt.nz/Spam-NZ-Spam-Law-for-Businesses | [PX] | NZ deemed consent, onus, unsubscribe |
| 18 | BAKOM https://www.bakom.admin.ch/en/when-is-mass-sending-allowed ; WEKA | [PX]/[S] | CH UWG art. 3(1)(o) |
| 19 | IHK München https://www.ihk-muenchen.de/email-marketing/ ; IT-Recht Kanzlei; CMS | [S] | DE § 7 UWG |
| 20 | DPC Ireland FAQ https://www.dataprotection.ie/en/dpc-guidance/faq-consent-electronic-direct-marketing | [PX] | IE business opt-out |
| 21 | AEPD resolutions (e.g. https://www.aepd.es/documento/a-00031-2019.pdf) | [PX] | ES LSSI art. 21, fines |
| 22 | Garante decisions and 2013 guidelines | [PX] | IT art. 130, legal persons, PEC |
| 23 | Rechtbank Rotterdam ECLI:NL:RBROT:2015:7739; ACM | [PX] | NL legal persons since 2009 |
| 24 | ICO international overview (UK representative) https://ico.org.uk/for-organisations/data-protection-and-the-eu/overview-data-protection-and-the-eu/ | [PX] | UK GDPR art. 27 |
| 25 | Nominatim usage policy https://operations.osmfoundation.org/policies/nominatim/ | [PX] | OSM API limits |
| 26 | RFC 8058 https://www.rfc-editor.org/rfc/rfc8058.html ; Gmail sender guidelines https://support.google.com/mail/answer/81126 | [PX] | One-click unsubscribe |
| 27 | eur-lex: GDPR https://eur-lex.europa.eu/eli/reg/2016/679/oj ; ePrivacy https://eur-lex.europa.eu/eli/dir/2002/58/oj ; e-Commerce https://eur-lex.europa.eu/eli/dir/2000/31/oj | [R] (blocked) | Statutory text, corroborated via 2, 4, 5, 6 where marked |
