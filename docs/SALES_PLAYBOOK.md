# Faultline: sales playbook

Date: 2026-12-09. "Faultline" is a codename; use the final brand name in all templates (`{{brand}}`).

Companion documents: [MARKET_RESEARCH.md](MARKET_RESEARCH.md), [BUSINESS_STRATEGY.md](BUSINESS_STRATEGY.md), and the legal note [research/04-legal-ethics-brand.md](research/04-legal-ethics-brand.md).

## 0. Three rules that override everything below

1. **Nothing is sent automatically.** The product produces drafts only. Every email, LinkedIn message, letter and call is reviewed, approved and sent by the founder personally, one at a time. There is no sequence tool, no bulk send and no scheduled send.
2. **No outreach starts before a Belgian lawyer has reviewed these templates and the eligibility rules.** The legal findings behind this playbook come from web-search extracts of the cited pages, not from full statute texts. This playbook is not legal advice.
3. **Every finding in a message has been re-checked by hand by the founder within 24 hours before sending.** One wrong claim ends the conversation (https://dev.to/webperfdev/we-sent-a-prospect-4-emails-with-wrong-data-and-fixed-our-entire-audit-engine-3caa).

**Review pass, 2026-12-09.** A skeptical review changed four things here. (1) The first email said "I am sending it once" while section 6 planned a reminder and a call, and the reminder said "my last message" before a planned call; the templates and the touch limit now agree (two touches at most). (2) The Belgian exemption this playbook relies on has a conflicting reading in the sources; see section 13. (3) Competitor prices quoted in sections 8 and 9 were corrected or marked unverified. (4) Legal-sounding assurances were softened. Source checks were fresh search extracts only; see [MARKET_RESEARCH.md, section 12](MARKET_RESEARCH.md).

The templates are drafted to the content list in [note 04, C.3](research/04-legal-ethics-brand.md). "Compliant" here means "drafted to that list"; it is not a legal opinion.

## 1. Ideal customer profiles

| Rank | Segment | Entry offer | Sales effort |
|---|---|---|---|
| 1 | Web and marketing agencies and freelancers with 10 to 50 client sites on care plans | Studio (EUR 99) or Agency (EUR 249): white-label prospect report plus monthly client report | Founder-led, high touch |
| 2 | WooCommerce and WordPress shops, 2 to 20 staff, visible online revenue | Free scan, then Starter (EUR 29) or Professional (EUR 79) | Audit-led outreach |
| 3 | Appointment-driven services with high value per lead (dentists, clinics, lawyers, installers, contractors) | Free scan, then Starter | Audit-led outreach where the legal form allows; otherwise phone or post |
| 4 | Hospitality with own booking flow and several pages of hours and prices | Free scan | Inbound only |
| 5 | Solo micro-businesses with brochure sites | Free scan | None |

Reasoning and sources: [BUSINESS_STRATEGY.md, section 3](BUSINESS_STRATEGY.md) and [note 03, section 8](research/03-demand-and-icp.md).

## 2. Lead qualification

### 2.1 Agency or freelancer

Qualified when at least four are true:

- Manages 10 or more client sites and charges a recurring maintenance fee.
- Sends clients a monthly report, or wants to.
- Does outbound prospecting, or has lost a client after a fault the client found first.
- Clients are mostly on WordPress or WooCommerce.
- A named person decides on tools and can start a pilot within a month.

Disqualify: project-only agencies with no retainers; agencies already on Insites or with in-house QA; anyone whose stated ceiling is EUR 2 per site.

### 2.2 Direct SMB

Qualified when at least four are true:

- The website is a main source of enquiries, bookings or orders (ask what share).
- One lead or order is worth at least EUR 100.
- The site changes at least monthly, or runs on WordPress with plugins.
- A named person can fix problems within a week.
- The scan found at least one finding that blocks a customer action, labelled "confirmed", not only accessibility or speed warnings.

Disqualify: nobody to fix; a single static page; the owner cannot say where enquiries come from.

### 2.3 Outreach eligibility (separate from sales qualification)

A prospect can be a good customer and still not be contactable by email. Check all of these before drafting anything.

| Check | How | If it fails |
|---|---|---|
| Country | Registered seat, not the top-level domain | Apply that country's row in section 13 |
| Legal form | Public register: KBO/BCE in Belgium, Companies House in the UK | Sole trader or partnership without legal personality: no email. Phone (after Do Not Call Me scrub) or post only |
| Address type | Must be impersonal: info@, contact@, hello@, sales@ on the company's own domain | Named address (jan@, j.peeters@) or free-mail address (gmail, telenet, skynet): no email |
| Address source | Taken from the prospect's own public contact page; note the date | No purchased lists, no guessing addresses |
| Suppression list | Domain and address not on our opt-out list | No contact, no scan |
| robots.txt and blocks | The scan was allowed and not blocked | No outreach based on a blocked scan |
| Sector sensitivity | Clinics, therapists and similar: screenshots may show health-related context | Crop screenshots to the element; when unsure, skip |

## 3. The audit-led outreach workflow

```
select -> eligibility gate -> passive scan -> pick findings -> verify by hand
       -> draft -> founder review and approval -> founder sends -> log
       -> reply handling -> one reminder at most -> retention and deletion
```

| Step | What happens | Done by |
|---|---|---|
| 1. Select | Choose prospects that match section 2.1 or 2.2. Sources: the prevalence-scan sample, public business directories, the founder's network. | Founder |
| 2. Eligibility gate | Run the checks in section 2.3. Record country, legal form, address type and the date the address was seen. | Founder, with tool support |
| 3. Passive scan | Read-only scan of linked public pages on phone and desktop viewports, as an identified bot that respects robots.txt. No form is submitted, nothing is logged into, no state-changing control is clicked. | Product |
| 4. Pick findings | Choose two or three findings. Prefer ones that block a customer action. Only "confirmed" findings (reproduced in two runs, with evidence) lead the message. A consistency finding may be included, worded as "differing values". | Founder |
| 5. Verify by hand | Open the page on a real phone and a desktop browser, on a different network from the scanner. Reproduce each finding. Repeat within 24 hours before sending. Drop anything that does not reproduce. | Founder |
| 6. Draft | The product fills the template. It creates a private report link: unguessable token, `noindex`, 30-day expiry, no public listing. | Product (draft only) |
| 7. Review and approve | Read the whole message. Check names, language, dates, wording against section 4. Approve this one message. | **Founder, every message** |
| 8. Send | Send by hand from the founder's own mailbox on the company domain. No tracking pixel. | **Founder** |
| 9. Log | Record what was sent, when, to which address, on what legal basis, and the report link. | Founder, with tool support |
| 10. Reply handling | Answer personally within one working day. An objection or "STOP" goes on the suppression list at once and covers the whole domain. | Founder |
| 11. Retention | Delete prospect scan data after 90 days without reply; on objection delete immediately and keep only the suppression entry. These periods are our recommendation, not a legal requirement ([note 04, B.4](research/04-legal-ethics-brand.md)). | Product, checked by founder |

Never use a prospect's website contact form to send the pitch. It is a form submission, which the scanner principle forbids.

## 4. Wording standard for findings

From [note 04, D.3 and H](research/04-legal-ethics-brand.md).

| Level | When | Pattern |
|---|---|---|
| Confirmed | Reproduced in two runs separated in time, evidence attached | "On 9 Dec 2026 at 14:02 CET, the link 'Book now' on /contact returned an HTTP 404 error in two separate checks (phone and desktop)." |
| Likely | Depends on device or location | "On a 390-pixel-wide phone screen the cookie banner covered the 'Call us' button in our test. Real devices may differ." |
| Possible | Heuristic, such as differing hours or prices | "We found two different Saturday opening hours: /contact says 9-17, the footer says 9-13. Please check which is correct." |
| Not reported | Blocked, seen once, behind a consent we could not give | Listed as "could not check" |

Never write:

- "Your website is broken", "unprofessional" or "insecure".
- "You are losing X customers" or any euro amount for this business.
- That hours, prices or contact details are "wrong". Say they differ.
- "Compliant" with GDPR, WCAG or the European Accessibility Act.
- "We were asked to review your site" when we were not.
- Anything about the prospect's competitors.
- Any statistic without a source we have opened and checked.

## 5. Outreach templates

Placeholders: `{{brand}}`, `{{sender_name}}`, `{{city}}`, `{{domain}}`, `{{scan_date}}`, `{{pages}}`, `{{address_seen_date}}`, `{{finding_1}}`, `{{finding_2}}`, `{{short_finding}}`, `{{report_link}}`, `{{optout_link}}`, `{{privacy_link}}`, `{{bot_link}}`, `{{legal_name}}`, `{{company_number}}`, `{{postal_address}}`, `{{phone}}`.

Use the language of the prospect's website. If the site is bilingual, use the language of its default home page.

### 5.1 Email to an impersonal company address

Only for incorporated companies with an impersonal address. See section 2.3 and section 13.

**English**

```
Subject: Observation on {{domain}}: {{short_finding}} ({{brand}}, website checking service)

Dear Sir or Madam,

My name is {{sender_name}}. I am the founder of {{brand}} in {{city}}. We make a
service that checks business websites for things that can get in a customer's way.
This is a commercial message. I am sending it to this general address, which was
listed on your public contact page on {{address_seen_date}}. If I hear nothing I
will follow up once at most, and then stop.

On {{scan_date}} our software visited {{pages}} public pages of {{domain}}, the way
an ordinary visitor would. The visits were read-only: no form was filled in or sent
and we did not log in anywhere. I then checked the observations below myself, on a
phone and on a computer.

1. {{finding_1}}
2. {{finding_2}}

The screenshots are in a private report that can only be reached through this link
and expires after 30 days:
{{report_link}}

You can check each observation on your own phone. If one of them is not correct,
please tell me; every observation in the report has a "this is wrong" link.

The report is free and you owe us nothing. If you would like us to keep watching
your site, that is possible from EUR 29 a month (excluding VAT).

If you do not want to hear from us again, click {{optout_link}} or reply "STOP".
We will not contact {{domain}} again and will not scan the site again.

Kind regards,
{{sender_name}}
{{legal_name}}, company number {{company_number}}
{{postal_address}} | {{phone}}

How we handle data and your rights, including the right to object: {{privacy_link}}
About our scanner: {{bot_link}}
```

**Nederlands**

```
Onderwerp: Vaststelling op {{domain}}: {{short_finding}} ({{brand}}, websitecontrole)

Geachte heer, geachte mevrouw,

Mijn naam is {{sender_name}}. Ik ben de oprichter van {{brand}} in {{city}}. Wij
maken een dienst die websites van bedrijven nakijkt op zaken die klanten kunnen
hinderen. Dit is een commercieel bericht. Ik stuur het naar dit algemene adres, dat
op {{address_seen_date}} op uw openbare contactpagina stond. Hoor ik niets, dan
neem ik hoogstens één keer opnieuw contact op en daarna niet meer.

Op {{scan_date}} heeft onze software {{pages}} openbare pagina's van {{domain}}
bezocht, zoals een gewone bezoeker dat doet. De bezoeken waren alleen-lezen: er is
geen formulier ingevuld of verzonden en er is nergens ingelogd. Daarna heb ik de
onderstaande vaststellingen zelf nagekeken, op een telefoon en op een computer.

1. {{finding_1}}
2. {{finding_2}}

De schermafbeeldingen staan in een privérapport dat alleen via deze link bereikbaar
is en na 30 dagen vervalt:
{{report_link}}

U kunt elke vaststelling op uw eigen telefoon controleren. Klopt er iets niet, laat
het mij dan weten; bij elke vaststelling in het rapport staat een link "dit klopt
niet".

Het rapport is gratis en verplicht u tot niets. Wilt u dat wij uw site blijven
opvolgen, dan kan dat vanaf 29 euro per maand (excl. btw).

Wilt u geen berichten meer van ons ontvangen? Klik op {{optout_link}} of antwoord
met "STOP". Wij nemen dan geen contact meer op met {{domain}} en scannen de site
niet meer.

Met vriendelijke groeten,
{{sender_name}}
{{legal_name}}, ondernemingsnummer {{company_number}}
{{postal_address}} | {{phone}}

Hoe wij met gegevens omgaan en welke rechten u hebt, waaronder het recht van
bezwaar: {{privacy_link}}
Over onze scanner: {{bot_link}}
```

**Français**

```
Objet : Constat sur {{domain}} : {{short_finding}} ({{brand}}, contrôle de sites web)

Madame, Monsieur,

Je m'appelle {{sender_name}}. Je suis le fondateur de {{brand}}, à {{city}}. Nous
développons un service qui vérifie les sites web d'entreprises pour repérer ce qui
peut gêner leurs clients. Ceci est un message commercial. Je l'envoie à cette
adresse générale, qui figurait sur votre page de contact publique le
{{address_seen_date}}. Sans réponse de votre part, je ne vous recontacterai
qu'une seule fois au plus, puis plus du tout.

Le {{scan_date}}, notre logiciel a visité {{pages}} pages publiques de {{domain}},
comme le ferait un visiteur ordinaire. Ces visites étaient en lecture seule : aucun
formulaire n'a été rempli ni envoyé, et nous ne nous sommes connectés nulle part.
J'ai ensuite vérifié moi-même les constats ci-dessous, sur un téléphone et sur un
ordinateur.

1. {{finding_1}}
2. {{finding_2}}

Les captures d'écran se trouvent dans un rapport privé, accessible uniquement par
ce lien, qui expire après 30 jours :
{{report_link}}

Vous pouvez vérifier chaque constat sur votre propre téléphone. Si l'un d'eux est
inexact, dites-le-moi ; chaque constat du rapport comporte un lien « ce n'est pas
correct ».

Le rapport est gratuit et ne vous engage à rien. Si vous souhaitez que nous
continuions à suivre votre site, c'est possible à partir de 29 euros par mois
(hors TVA).

Vous ne souhaitez plus recevoir de message de notre part ? Cliquez sur
{{optout_link}} ou répondez « STOP ». Nous ne contacterons plus {{domain}} et nous
ne scannerons plus le site.

Cordialement,
{{sender_name}}
{{legal_name}}, numéro d'entreprise {{company_number}}
{{postal_address}} | {{phone}}

Comment nous traitons les données et quels sont vos droits, dont le droit
d'opposition : {{privacy_link}}
À propos de notre robot : {{bot_link}}
```

Checks before sending any of these:

- Subject line states the observation and the commercial sender. No "Re:" or "Fwd:".
- Each `{{finding}}` follows section 4 and carries date, time, page and device.
- The Dutch and French texts have been reviewed by a native speaker before first use. They were drafted by the research agent and have not been reviewed.
- Whether Belgian law requires a specific advertising label in the subject line was not found in research [unverified]; ask the lawyer.

### 5.2 LinkedIn message

**Legal status unverified.** A LinkedIn message goes to a named person, so GDPR applies, and it may count as electronic direct marketing. This was not researched. Ask the lawyer before using LinkedIn for prospects. Until then, use it only as a permission request: no findings, no link, no price in the first message.

Send the report link only after the person says yes.

**English**

```
Hello {{first_name}}, I am {{sender_name}}, founder of {{brand}} in {{city}}. We
check business websites for things that can get in a customer's way. During a
read-only check of {{domain}} on {{scan_date}} I noticed something on {{page}} that
may hinder visitors on a phone. Would you like me to send you the short report with
screenshots? It is free. If you would rather not be contacted, just say so and I
will leave it here.
```

**Nederlands**

```
Dag {{first_name}}, ik ben {{sender_name}}, oprichter van {{brand}} in {{city}}.
Wij kijken websites van bedrijven na op zaken die klanten kunnen hinderen. Bij een
alleen-lezen controle van {{domain}} op {{scan_date}} merkte ik op {{page}} iets op
dat bezoekers op een telefoon kan hinderen. Zal ik u het korte rapport met
schermafbeeldingen bezorgen? Het is gratis. Wordt u liever niet gecontacteerd, zeg
het gerust, dan laat ik het hierbij.
```

**Français**

```
Bonjour {{first_name}}, je suis {{sender_name}}, fondateur de {{brand}} à {{city}}.
Nous vérifions les sites web d'entreprises pour repérer ce qui peut gêner leurs
clients. Lors d'un contrôle en lecture seule de {{domain}} le {{scan_date}}, j'ai
remarqué sur {{page}} un élément qui peut gêner les visiteurs sur téléphone.
Souhaitez-vous que je vous envoie le court rapport avec captures d'écran ? Il est
gratuit. Si vous préférez ne pas être contacté, dites-le-moi et j'en resterai là.
```

For agencies (rank 1), LinkedIn is a common way to request a conversation, but the same unverified legal status applies: it is still a message to a named person. Keep it to a request to talk until the lawyer has answered. Use the agency pitch in section 9 instead of a finding about the agency's own site.

### 5.3 Phone opener

Before any call to a Belgian number: check it against the Do Not Call Me list. Natural and legal persons can register, and lists must be refreshed at least every three working days (https://www.dncm.be/en/purchase_the_list/legislation ; https://www.dncm.be/en/purchase_the_list/frequently_asked_questions). Call in business hours, once. Other rules on business calls were not researched [unverified].

**English**

```
Good afternoon, this is {{sender_name}} from {{brand}} in {{city}}. I am calling for
a commercial reason and I will keep it short. Is this a bad moment?

[If it is: "No problem. May I call back, or would you rather I did not?"]

We check business websites for things that can get in a customer's way. On
{{scan_date}} I looked at {{domain}} and saw that {{finding_1}}. I checked it myself
on a phone.

I have a short report with the screenshot. It is free. May I email it to you, and to
which address?

[If no: "Understood. I will note that you do not want to be contacted again. Have a
good day."]
```

**Nederlands**

```
Goedemiddag, u spreekt met {{sender_name}} van {{brand}} uit {{city}}. Ik bel met
een commerciële reden en hou het kort. Bel ik ongelegen?

[Indien ja: "Geen probleem. Mag ik later terugbellen, of hebt u liever dat ik dat
niet doe?"]

Wij kijken websites van bedrijven na op zaken die klanten kunnen hinderen. Op
{{scan_date}} heb ik {{domain}} bekeken en zag ik dat {{finding_1}}. Ik heb het zelf
nagekeken op een telefoon.

Ik heb een kort rapport met de schermafbeelding. Het is gratis. Mag ik het u mailen,
en naar welk adres?

[Indien nee: "Begrepen. Ik noteer dat u niet meer gecontacteerd wilt worden. Nog een
prettige dag."]
```

**Français**

```
Bonjour, {{sender_name}} de {{brand}}, à {{city}}. Je vous appelle pour une raison
commerciale et je serai bref. Est-ce que je vous dérange ?

[Si oui : « Pas de problème. Puis-je rappeler plus tard, ou préférez-vous que je ne
le fasse pas ? »]

Nous vérifions les sites web d'entreprises pour repérer ce qui peut gêner leurs
clients. Le {{scan_date}}, j'ai consulté {{domain}} et j'ai constaté que
{{finding_1}}. Je l'ai vérifié moi-même sur un téléphone.

J'ai un court rapport avec la capture d'écran. Il est gratuit. Puis-je vous
l'envoyer par e-mail, et à quelle adresse ?

[Si non : « Bien compris. Je note que vous ne souhaitez plus être contacté. Bonne
journée. »]
```

After the call: record date, time, who agreed and the address given. The sender bears the burden of proving consent under Belgian law (https://legalnews.be/handel-consument/toestemming-voor-elektronische-direct-marketing-claeys-engels/). How verbal consent should be evidenced is a question for the lawyer.

## 6. Follow-up sequence

One follow-up at most, and none after an objection ([note 04, C.3](research/04-legal-ethics-brand.md)). The cap of two touches in total (first message plus one follow-up) is our own rule, set so that the promise in the first message, "I will follow up once at most", is true.

| Day | Action | Condition |
|---|---|---|
| 0 | First message (email, or phone, or letter). | Eligibility gate passed; findings re-checked within 24 hours. |
| 0 to 30 | Any reply: answer personally within one working day. Offer a 20-minute call. | - |
| 6 to 8 | One follow-up: an email reminder **or** a phone call, not both. | Only if no reply, no objection, **and** the finding was re-checked that day and is still present. If the finding has gone, send nothing. A call only if the number is not on the Do Not Call Me list. |
| 30 | The report link expires. | - |
| 90 | Prospect scan data deleted. | No reply and no customer relationship. |

Maximum: two touches in total across all channels. Then stop for good unless the prospect contacts us.

**Reminder, English**

```
Subject: Reminder: observation on {{domain}} from {{scan_date}} ({{brand}})

Dear Sir or Madam,

On {{first_send_date}} I sent you two observations about {{domain}}. I re-checked
today, {{recheck_date}}: {{finding_1_status}}.

The private report is still available until {{expiry_date}}: {{report_link}}

This is my last message. If you would like to talk it through, reply to this email
or call me on {{phone}}.

To stop any further contact: {{optout_link}} or reply "STOP".

Kind regards,
{{sender_name}}
{{legal_name}}, company number {{company_number}}, {{postal_address}}
Privacy: {{privacy_link}}
```

**Herinnering, Nederlands**

```
Onderwerp: Herinnering: vaststelling op {{domain}} van {{scan_date}} ({{brand}})

Geachte heer, geachte mevrouw,

Op {{first_send_date}} stuurde ik u twee vaststellingen over {{domain}}. Ik heb ze
vandaag, {{recheck_date}}, opnieuw nagekeken: {{finding_1_status}}.

Het privérapport blijft beschikbaar tot {{expiry_date}}: {{report_link}}

Dit is mijn laatste bericht. Wilt u het even bespreken, antwoord dan op deze e-mail
of bel mij op {{phone}}.

Geen verder contact meer: {{optout_link}} of antwoord met "STOP".

Met vriendelijke groeten,
{{sender_name}}
{{legal_name}}, ondernemingsnummer {{company_number}}, {{postal_address}}
Privacy: {{privacy_link}}
```

**Rappel, français**

```
Objet : Rappel : constat sur {{domain}} du {{scan_date}} ({{brand}})

Madame, Monsieur,

Le {{first_send_date}}, je vous ai envoyé deux constats concernant {{domain}}. Je
les ai vérifiés à nouveau aujourd'hui, {{recheck_date}} : {{finding_1_status}}.

Le rapport privé reste disponible jusqu'au {{expiry_date}} : {{report_link}}

Ceci est mon dernier message. Si vous souhaitez en parler, répondez à cet e-mail ou
appelez-moi au {{phone}}.

Pour ne plus être contacté : {{optout_link}} ou répondez « STOP ».

Cordialement,
{{sender_name}}
{{legal_name}}, numéro d'entreprise {{company_number}}, {{postal_address}}
Vie privée : {{privacy_link}}
```

## 7. Demo script (20 minutes)

The prospect's own site is the demo. Do not use slides.

| Minutes | Step | What to do and say |
|---|---|---|
| 0 to 2 | Frame | "I will show you what we saw on your site, you check it on your own phone, and then you decide whether it is useful. We only looked at public pages. We did not fill in or send anything." |
| 2 to 5 | Ask | "Where do most of your enquiries or bookings come from? What is one worth to you? Who looks after the site?" Write the answers down; they decide the plan. |
| 5 to 10 | One finding, reproduced live | Open the report. Take the first confirmed finding. Ask them to open the page on their own phone and see it. Then show the screenshot, the time and the device we used. |
| 10 to 13 | The rest of the report | Show the remaining findings, the labels (confirmed, likely, possible), the "could not check" list and how the score is calculated. Show one consistency finding if there is one, worded as differing values. |
| 13 to 15 | What it does not do | "It does not test whether your form's email arrives. It does not judge whether your site is attractive. It is not a security scan. Automated accessibility checks cover only part of the criteria." |
| 15 to 17 | Monitoring | Show the weekly email: new, resolved, unchanged. Show the "re-check now" button. |
| 17 to 19 | Offer | Match the plan to the answers from minute 2. State the price and the terms: monthly, cancel in the app, no credits. Mention the EUR 79 one-off report if they hesitate over a subscription. Mention the developer brief and the repair service if nobody looks after the site. |
| 19 to 20 | Next step | One of: start the plan now; send the developer brief to their web person; or "no thanks", in which case ask whether to stop contact and delete the report. |

For an agency demo, scan one of the agency's client sites with the agency's permission, then show the same report with the agency's logo.

## 8. Objection handling

Answer with what is true. Do not invent customers, numbers or guarantees.

| Objection | Answer |
|---|---|
| "How did you get my address? Is this spam?" | "From your public contact page on {{address_seen_date}}. I sent one message to your general company address. If you prefer, I will stop now and add your domain to our no-contact list." Then do it. |
| "Did you hack my site?" | Describe what happened; do not give a legal opinion or say "this is perfectly legal". "No. Our software loaded your public pages the way a visitor's browser does, identified itself by name, and followed your robots.txt. It did not log in, send any form, or look for security weaknesses. This page explains it: {{bot_link}}." |
| "I already have uptime monitoring." | "That tells you the site answers. It does not tell you a button is covered on a phone or that two pages show different opening hours. Keep it; this is a different check." |
| "My web developer handles this." | "Good. The report has a brief for each finding that you can forward. Would you like me to send it to them?" If the developer is an agency, treat the agency as a rank 1 prospect. |
| "There are free tools for this." | "Yes, for speed scores, uptime and broken links. Use them. What we add is the rendered page on a phone with a screenshot, and differing facts across your pages." |
| "EUR 29 a month is a lot for my small site." | "Then the one-off report at EUR 79 may suit you better, or the free scan a few times a year. Monitoring earns its price when the site changes often or runs on plugins that update." Do not push a rank 5 prospect. |
| "I will fix these and cancel." | "That is fine. You can cancel in the app at any time. Some sites stay clean; others pick up new problems after updates. We do not yet have data on how often that happens." |
| "Another tool does this for $19 for life." | "FunnelsGuard reportedly has a lifetime deal starting at that price (https://appsumo.com/products/funnelsguard/). By its own description it tests forms by submitting them. We look at the whole site without submitting anything, including whether your pages contradict each other. Different jobs; you could use both." Check the competitor's current offer before saying this. |
| "Does it check that my contact form works?" | "Not yet. Today we check that the form page loads and that the route to it works. Testing delivery means sending a test message, which we only do with your written authorisation; that feature is planned." |
| "This finding is wrong." | "Thank you. Tell me what you see." Re-check by hand. If they are right, mark it disputed, remove it, and say so. Log it for the accuracy measure. |
| "Is it GDPR compliant? Are you GDPR compliant?" | "The report makes no compliance claim about your site. On our side: we keep prospect reports private, delete them after 90 days without reply, and delete at once if you object. Our privacy notice is here: {{privacy_link}}." |
| "How much business am I losing?" | "I cannot know that and I will not guess. I can show you what a visitor sees." |
| Agency: "We already pay EUR 2 per site for monitoring." | "Keep it. This is the report you send to a prospect and the monthly proof you send to a client. Compare it with what you pay for audit or reporting tools, not with uptime." Be ready for the follow-up: tools at that price reportedly already include a monthly white-label client report (https://wp-umbrella.com/pricing). The honest difference is what is in the report: what a customer sees on a phone, with screenshots, and differing facts across pages. If the agency does not value that, it is not a customer. |
| "My hosting company / website builder already checks my site." | "It may well check speed, uptime or SEO basics. Ask it whether it shows you a covered button on a phone or two different opening hours. If it does, you do not need us." We have not researched what hosts and builders bundle; do not claim they lack anything. |
| Agency: "Will you sell to my clients?" | "No. We do not approach clients of agency customers and we do not offer them repairs. That is written in the agency terms." Make sure it is. |

## 9. Agency partner pitch

### 9.1 The pitch in four sentences

> You are judged on the day a client finds a problem before you do. We scan each client site on a phone and a desktop, and give you a report under your own logo that shows what was caught, with screenshots. The same report, run on a prospect's site, opens a sales conversation with evidence instead of an SEO score. It is priced by client site, month to month.

The first sentence echoes an agency-tool builder's own words: the real failure is "when a client notices a problem before the agency does" (https://www.indiehackers.com/post/i-thought-uptime-monitoring-was-solved-then-i-started-building-one-ab4f35fc35) [search extract].

### 9.2 Talking points and their evidence

| Point | Evidence | Caveat to state |
|---|---|---|
| Agencies charge clients per site per month for care. | Vendor surveys put it at roughly $50 to $150 (https://managewp.com/2020-wordpress-maintenance-survey-results-services-fees/ ; https://mainwp.com/web-care-survey-2022-results/). | WordPress users, mostly US. No Belgian figure. Ask the agency what it charges. |
| Studio is EUR 9.90 per client site; Agency is EUR 9.96. | Our calculation from the plan limits. | - |
| Audit tools for agencies are either cheap and SEO-focused or annual commitments. | SEOptimer white label $39 to $59 [search extract of vendor page, reconfirmed on review] (https://seoptimer.com/pricing); Insites annual commitment only (https://insites.com/pricing/). | **Do not quote an Insites price.** Sources conflict between $99 and $399 a month. Do not call a competitor's product "SEO-only" to a prospect; we have not seen their reports. |
| Month to month. | Our terms. | - |

Do not quote Vendasta's claim that clients who receive regular reports churn 47% less (https://www.vendasta.com/blog/vendasta-client-churn-study/). It is a vendor analysis with no method shown.

### 9.3 Pilot offer

- 60 days at the Studio or Agency list price, cancel any time.
- The founder sets up the first five client sites and the white-label template.
- The agency runs prospect reports on at least five prospects.
- Review call at day 30 and day 60. Ask for one referral and for consent to a named case study. No case study without written consent.

### 9.4 Agency terms that must be in the contract

From [note 04, B.3 and D.4](research/04-legal-ethics-brand.md).

- Reports go only to the scanned business or to the agency's own client. No public posting, no sending to a business's competitors.
- The agency is responsible for the legality of its own outreach and must respect the same eligibility rules.
- The same scanning guardrails apply: passive only, robots.txt honoured, opt-out list honoured.
- Journey or form tests on a client site require that client's authorisation.
- We do not contact the agency's clients.

## 10. Repair-service upsell

Offers and conditions are defined in [BUSINESS_STRATEGY.md, section 4.5](BUSINESS_STRATEGY.md). Prices are assumptions under test.

When to offer:

- The owner says nobody looks after the site, or the previous builder is gone.
- A blocking finding has stayed open across two scans.
- Never to a client of an agency customer. Never when the prospect has a web agency: send that agency the developer brief instead.

How to offer:

1. "Each finding has a brief you can forward to anyone who can edit your site. That is included."
2. "If you have nobody, we can fix a single finding for EUR 120, or up to five from this report for EUR 390, within five working days. We confirm each one with a new scan. If the scan does not show it resolved, you do not pay for it."
3. "For that we need separate written permission and limited access to your site. It is a different permission from the scan."

What to exclude out loud: redesign, hosting moves, email deliverability, booking or payment widgets run by another company.

After the repair: send the before and after screenshots, remove our access, and offer monitoring as the way to know if it happens again.

## 11. Proposal outline

One or two pages. Send only after a conversation, to a named person who asked for it.

1. **What we observed.** Three to five findings with date, time, device and screenshot, each labelled confirmed, likely or possible.
2. **What we did not check.** Form delivery, logged-in areas, third-party booking or payment platforms, security, full accessibility conformance.
3. **What you get.** Plan name, sites, pages per scan, schedule, alerts, history, seats. For agencies: client-site allowance, prospect scans, white-label.
4. **How we work.** Read-only scanning, identified bot, robots.txt respected. Anything that submits data only with written authorisation. Findings are re-verified before any alert.
5. **Price and terms.** Monthly price excluding VAT, optional annual price, cancel in the app, price lock, no credits.
6. **Optional.** One-off report; Quick Fix; Fix Sprint, each with scope and exclusions.
7. **Data protection.** Our role (processor for your site's monitoring data; controller for account and billing data), retention periods, sub-processors, EU hosting, data-processing agreement. The role allocation is our analysis and awaits legal confirmation.
8. **Next step and validity.** How to start; proposal valid 30 days.
9. **Who we are.** Legal name, company number, address, founder's direct contact.

No testimonials, customer logos or statistics unless they are real, current and consented.

## 12. Onboarding checklist

### 12.1 Direct customer

- [ ] Account created; plan and price confirmed in writing.
- [ ] Domain ownership verified (DNS record, meta tag, or email to an address on the domain).
- [ ] Sites added; key pages named: home, contact, booking or checkout.
- [ ] Language of reports and alerts chosen (NL, FR, EN).
- [ ] Alert recipients set. If a web developer or agency exists, add them with the owner's agreement.
- [ ] First full scan run. Founder reviews it by hand before the customer sees alerts.
- [ ] 20-minute walkthrough of the first report. Agree which findings matter.
- [ ] Known exceptions recorded (for example, different hours per location or season) so they are not reported as differing values.
- [ ] Developer brief sent to whoever fixes things.
- [ ] Data-processing agreement accepted.
- [ ] Day 14: check that the weekly email arrived and was understood. Ask what was fixed.
- [ ] Day 30: review call. Ask for a referral only if something was actually fixed.

Authorised journey or form tests, when they exist: separate written scope, test data clearly marked, never on a payment step without sandbox confirmation.

### 12.2 Agency customer

- [ ] Agency terms signed (section 9.4).
- [ ] Logo, colours and sender name for white-label reports configured.
- [ ] First five client sites added by the founder with the agency; the agency confirms it is entitled to have each one scanned.
- [ ] Alert routing: alerts go to the agency, not to the agency's clients.
- [ ] Monthly client report template agreed, including the agency's own wording.
- [ ] Prospect-scan workflow shown, including the eligibility rules and the wording standard.
- [ ] Seats assigned.
- [ ] Day 30 and day 60 review calls booked.

## 13. Per-country compliance table

Summary of [note 04, section C](research/04-legal-ethics-brand.md). Based on web-search extracts of the cited pages. Statute texts were not read. Confirm with a lawyer before relying on any row.

| Country | Rule for unsolicited B2B email | Do | Do not | Source |
|---|---|---|---|---|
| **Belgium** | Advertising by email needs prior consent (art. XII.13 Code of Economic Law); the sender bears proof. A Royal Decree of 4 April 2003 exempts own customers for similar products and impersonal addresses of legal persons; a second guide adds that this is not a general B2B exemption (https://www.mailpro.com/legal/belgian-law-emailing.asp). **Conflicting source:** a vendor's EU chart says consent is not required for legal entities at all (https://www.zoominfo.com/wp-content/uploads/2022/08/EU-Member-State-Marketing-Laws.pdf) [vendor-biased]. We follow the narrower reading. Fines "up to EUR 200,000" are from a general summary, not tied to this article [unverified]. **Decree text not read; the lawyer must confirm before any send.** | Email only impersonal addresses (info@, sales@) of companies with legal personality (BV/SRL, NV/SA, VZW/ASBL), checked in the KBO/BCE. One message, one reminder. Clear identity and opt-out. | Email sole traders, named addresses or free-mail addresses. Treat "it is B2B" as an exemption. That sole traders are excluded is our inference from "legal persons"; ask the lawyer. | https://legalnews.be/handel-consument/toestemming-voor-elektronische-direct-marketing-claeys-engels/ ; https://www.lexgo.be/fr/actualites-et-articles/4554-email-marketing-kind-reminder-of-what-you-need-to-consider ; https://cms.law/en/int/expert-guides/cms-expert-guide-to-data-protection-and-cyber-security-laws/belgium |
| **Belgium, phone** | Do Not Call Me list; natural and legal persons can register; lists refreshed at least every three working days; fines up to EUR 80,000. | Scrub every number before calling. | Call unscrubbed numbers. | https://www.dncm.be/en/purchase_the_list/legislation |
| **Netherlands** | Prior consent (art. 11.7 Telecommunicatiewet), for legal persons since 1 October 2009. Exception only where the address was published for receiving commercial offers; a generic info@ is, per one source, not proof of that. | Inbound, agency partners, post. Identify the sender and offer unsubscribe in every message. | Assume info@ is free to email. | https://www.dezaak.nl/marketing-sales/e-mailmarketing/welke-zakelijke-relaties-mag-u-nog-e-mailen/ ; https://www.acm.nl/nl/onderwerpen/telecommunicatie/internet/veelgestelde-vragen-over-het-versturen-van-e-mailberichten/ |
| **France** | B2B email allowed without prior consent to a generic address or on a subject related to the recipient's profession, with information and a way to object. | Email professionals about their own business website, with notice and opt-out. Keep a suppression list (CNIL recommends keeping entries at least three years, https://cnil.fr/fr/comment-utiliser-une-liste-repoussoir-pour-respecter-lopposition-la-prospection). | Email personal addresses on unrelated matters. Omit the opt-out. | https://www.economie.gouv.fr/entreprises/obligation-entreprise-envoi-courriel-newsletters |
| **Germany** | Email advertising without prior express consent is an unacceptable nuisance, B2B included (§ 7 UWG). Enforced by competitors and associations through formal warnings. | Inbound only; post. | Send any cold email, including a free audit. | https://www.ihk-muenchen.de/email-marketing/ ; https://www.it-recht-kanzlei.de/b2b-e-mail-marketing-unterlassung-schadensersatz-uwg-dsgvo.html |
| **United Kingdom** | No consent needed for corporate subscribers (companies, LLPs). Sole traders and most partnerships are treated as individuals. | Email limited companies and LLPs, checked at Companies House. Honour objections; keep a do-not-email list. | Email sole traders or ordinary partnerships without consent. | https://ico.org.uk/for-organisations/direct-marketing-and-privacy-and-electronic-communications/business-to-business-marketing/ |
| **United States** | Opt-out regime with no B2B exception. Opt-out honoured within 10 business days; valid postal address; penalties up to USD 53,088 per email. | Accurate headers and subject, postal address, working opt-out. | Misleading subject lines. | https://www.ftc.gov/business-guidance/resources/can-spam-act-compliance-guide-business |

Applies in every country:

- Which country's rule governs a message from a Belgian company to a business abroad was not researched [unverified; for the lawyer].
- GDPR (or UK GDPR) applies whenever a named person is involved, including named work addresses (https://commission.europa.eu/law/law-topic/data-protection/rules-business-and-organisations/application-regulation/do-data-protection-rules-apply-data-about-company_en). The outreach message carries the notice: who we are, where the address came from, why, how long we keep data, the right to object.
- An objection stops all contact and all scanning for the whole domain, at once and permanently.
- Scanning stays passive: no form submission, no login, no guessing of unlinked addresses, no security probing ([note 04, A.8](research/04-legal-ethics-brand.md)).
- The founder reviews and approves every message. Nothing is sent automatically.

## 14. Pre-send checklist (print this)

- [ ] Lawyer has approved the template and eligibility rules currently in use.
- [ ] Country identified; that country's row in section 13 allows this channel.
- [ ] Legal form checked in the public register; it is a legal person.
- [ ] Address is impersonal, on the company's own domain, taken from its public contact page; date noted.
- [ ] Domain and address are not on the suppression list.
- [ ] Scan was not blocked; robots.txt was respected.
- [ ] This prospect has had no earlier follow-up (two touches at most).
- [ ] Two or three findings chosen; the lead finding is "confirmed".
- [ ] I reproduced each finding myself on a phone and a desktop within the last 24 hours.
- [ ] Wording follows section 4. No "broken", no "wrong", no money figure, no compliance claim.
- [ ] Report link is private, expiring, `noindex`; screenshots are cropped; faces and email addresses are blurred.
- [ ] Identity block, opt-out link, privacy link and bot link are present and work.
- [ ] Language matches the prospect's site; native-speaker-reviewed template.
- [ ] I have read the whole message and I am sending it myself.
- [ ] Logged: recipient, address source, date, legal basis, report link.
