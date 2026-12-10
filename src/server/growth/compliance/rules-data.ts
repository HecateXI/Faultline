/**
 * GENERATED DATA, do not edit by hand: the compliance rules of docs/growth/compliance-rules.draft.json as a TypeScript
 * module (so the runner, the web app and tests load the same rules without file-system access). To change a rule,
 * edit the JSON, bump `meta.rulesVersion`, and paste the JSON verbatim as RULES_DATA below. tests/growth/pipeline/compliance-rules.test.ts
 * fails when this file and the JSON drift apart. Typed and validated in ./rules.ts.
 *
 * DRAFT: not legal advice; no jurisdiction is approved (COMPLIANCE_MATRIX.md).
 */
/* eslint-disable */
export const RULES_DATA: unknown = {
  "$comment": "DRAFT compliance rules for Faultline Growth Engine B2B email. NOT legal advice; the system is not legally certified. Human-readable rationale: docs/growth/COMPLIANCE_MATRIX.md. No jurisdiction is approved: legalReview.status must be set to 'approved' by the founder after a lawyer's review before any allow_auto applies.",
  "meta": {
    "schemaVersion": 1,
    "rulesVersion": "2026-12-10.draft.1",
    "status": "draft_pending_legal_review",
    "researchedOn": "2026-12-10",
    "senderEstablishment": "BE",
    "matrixDoc": "docs/growth/COMPLIANCE_MATRIX.md",
    "sourceStatusLegend": {
      "P": "official source read in full this session",
      "PX": "official source seen only as search extract",
      "S": "secondary source (search extract)",
      "R": "recollection of official text, not verified this session",
      "U": "unverified / not researched"
    }
  },
  "vocabulary": {
    "decisions": {
      "allow_auto": "Send without per-message approval. Only if autonomous mode is authorised by the founder (typed confirmation + 2FA), the jurisdiction's legalReview.status is 'approved' and all requiredEvidence is present. No rule currently has this decision.",
      "allow_with_review": "Founder approves this specific message after seeing the evidence.",
      "review_only": "Never sent by the engine; parked for a human to resolve facts, record consent, or choose another channel.",
      "block": "Never sent, not queued; only inbound_consent can change it."
    },
    "strictnessOrder": [
      "block",
      "review_only",
      "allow_with_review",
      "allow_auto"
    ],
    "recipientTypes": {
      "legal_person_generic": "Entity with legal personality + role address (allowlist) on its own domain.",
      "named_employee": "Address identifying a person at a legal person.",
      "sole_trader": "Natural person in business, or partnership without legal personality; any of their addresses including info@.",
      "consumer": "Private individual.",
      "unknown_entity": "Legal form not determined with confidence (treat as natural person for ePrivacy until resolved)."
    },
    "contactSources": {
      "own_website": "Published on a public page of the business's own website; URL, capture time and evidence stored.",
      "osm_tag": "OpenStreetMap email/contact:email tag (entered by a mapper).",
      "registry_field": "Email shown in a public business register.",
      "inbound_consent": "Business contacted us or gave documented consent.",
      "forbidden": "Guessed/pattern-built/enumerated/bought/rented/third-party directory/behind login/against terms or robots/contact-form."
    }
  },
  "global": {
    "operatingModeDefault": "supervised",
    "precedence": "Final decision = strictest(recipient-country rule, Belgian sender overlay, source modifier, hard blocks). Re-evaluated at draft time and immediately before transmission.",
    "countryDetermination": "Registered seat from a registry or the site's legal notice; never the TLD. Unknown => XX.",
    "classifierConfidenceThreshold": 0.9,
    "belowThresholdTreatAs": "unknown_entity",
    "senderOverlay": {
      "id": "BE_SENDER_OVERLAY",
      "rule": "Natural-person addresses (named_employee, sole_trader, consumer, free-mail) need prior consent; impersonal addresses of legal persons exempt.",
      "decisionFor": {
        "legal_person_generic": "allow_with_review",
        "named_employee": "block",
        "sole_trader": "block",
        "consumer": "block",
        "unknown_entity": "review_only"
      },
      "appliesTo": "all jurisdictions until lawyer answers Q1",
      "sources": [
        "SPF",
        "APD_REC",
        "ECOM"
      ]
    },
    "roleAddressAllowlist": [
      "info",
      "contact",
      "hello",
      "office",
      "sales",
      "enquiries",
      "inquiries",
      "mail",
      "reception",
      "accueil",
      "bureau",
      "kantoor",
      "secretariaat",
      "secretariat",
      "team"
    ],
    "roleAddressExcluded": [
      "privacy",
      "dpo",
      "gdpr",
      "abuse",
      "postmaster",
      "noreply",
      "no-reply",
      "security",
      "legal",
      "jobs",
      "careers",
      "hr",
      "billing",
      "invoices",
      "facturen",
      "factures",
      "support",
      "webmaster"
    ],
    "freeMailDomainsExamples": [
      "gmail.com",
      "googlemail.com",
      "outlook.com",
      "hotmail.com",
      "live.com",
      "yahoo.com",
      "icloud.com",
      "me.com",
      "gmx.de",
      "gmx.net",
      "web.de",
      "t-online.de",
      "telenet.be",
      "skynet.be",
      "proximus.be",
      "orange.fr",
      "free.fr",
      "laposte.net",
      "hotmail.be",
      "hotmail.fr"
    ],
    "hardBlocks": [
      {
        "id": "SUPPRESSED",
        "when": "HMAC of normalised address, of +tag-stripped address, or of registrable domain is on the suppression list"
      },
      {
        "id": "SCAN_OPTOUT",
        "when": "hostname (or parent) is in scan_optouts"
      },
      {
        "id": "FORBIDDEN_SOURCE",
        "when": "contact source is 'forbidden'"
      },
      {
        "id": "FREE_MAIL",
        "when": "address domain is a free-mail/consumer ISP domain"
      },
      {
        "id": "REFUSAL_STATEMENT",
        "when": "the source page states that unsolicited/commercial messages are not wanted"
      },
      {
        "id": "NO_VERIFIED_FINDING",
        "when": "no stored verified finding from a completed, unblocked scan, re-verified within 24h of send"
      },
      {
        "id": "TOUCH_LIMIT",
        "when": "2 messages already sent to the domain, or any objection/complaint recorded, or within 2-year cooldown"
      },
      {
        "id": "CONSUMER",
        "when": "recipientType == consumer"
      }
    ],
    "sourceModifiers": {
      "own_website": {
        "effect": "none"
      },
      "osm_tag": {
        "effect": "cap",
        "cap": "review_only",
        "exceptions": {
          "CA": "block",
          "AU": "block",
          "NZ": "block"
        },
        "action": "try to confirm the same address on the business's own site; if found, source becomes own_website",
        "sources": [
          "OSM_FAQ",
          "CASL_BJ",
          "ACMA",
          "NZ_DIA"
        ]
      },
      "registry_field": {
        "effect": "cap",
        "cap": "review_only",
        "exceptions": {
          "IT": "block"
        },
        "sources": [
          "IT_G1"
        ]
      },
      "inbound_consent": {
        "effect": "override",
        "decision": "allow_with_review",
        "requires": [
          "consentRecord (who, when, what, how; DE: express, double opt-in)"
        ],
        "note": "Overrides country blocks; consumer still out of market scope."
      },
      "forbidden": {
        "effect": "override",
        "decision": "block",
        "sources": [
          "CNIL_RECON"
        ]
      }
    },
    "autoSendRequires": [
      "autonomousModeAuthorised (typed confirmation + 2FA, recorded)",
      "jurisdiction.legalReview.status == 'approved'",
      "rule.targetAfterLegalReview == 'allow_auto'",
      "all requiredEvidence present",
      "GROWTH_ALLOW_REAL_SEND set (never in development)"
    ],
    "requiredMessageElements": [
      {
        "id": "SENDER_IDENTITY",
        "text": "Real person From at Faultline's own domain; legal name, trading name Faultline, KBO/BCE number, VAT, geographic postal address, reply-capable email, website",
        "appendedBy": "code"
      },
      {
        "id": "COMMERCIAL_LABEL",
        "text": "First line identifies a commercial message from Faultline; subject honest, no Re:/Fwd:",
        "appendedBy": "code"
      },
      {
        "id": "ADDRESS_SOURCE",
        "text": "Where and when the address was found",
        "appendedBy": "code"
      },
      {
        "id": "SCAN_STATEMENT",
        "text": "Automated read-only visit of N public pages on date, as FaultlineBot; no forms, no logins",
        "appendedBy": "code"
      },
      {
        "id": "ART14_LAYER1",
        "text": "Short art. 14 notice; right to object shown separately and first",
        "appendedBy": "code"
      },
      {
        "id": "UNSUBSCRIBE",
        "text": "List-Unsubscribe (single HTTPS URI) + List-Unsubscribe-Post: List-Unsubscribe=One-Click, DKIM-signed; visible link; 'reply STOP'; tokens never expire",
        "appendedBy": "code",
        "sources": [
          "RFC8058",
          "GMAIL"
        ]
      }
    ],
    "prohibitedPractices": [
      "open-tracking pixels",
      "click-tracking redirects for sales scoring",
      "mailbox or domain rotation",
      "spintax / content randomisation for filter evasion",
      "fake engagement",
      "deceptive subjects or fake Re:/Fwd:",
      "fabricated statistics or revenue-loss estimates",
      "fake familiarity",
      "using a third party's identity or masking origin",
      "sending via a contact form",
      "AI-written legal footers"
    ],
    "prohibitedPracticesSources": [
      "ICO_B2B",
      "CNIL_PIX",
      "SPF"
    ],
    "touchLimits": {
      "maxMessagesPerDomain": 2,
      "followUpAfterDays": [
        6,
        8
      ],
      "followUpRequiresFindingReverifiedSameDay": true,
      "cooldownDaysAfterCap": 730,
      "noMessageAfterObjection": true
    },
    "unsubscribe": {
      "linkProcessing": "synchronous",
      "replyObjectionMaxBusinessDays": 1,
      "strictestStatutory": {
        "businessDays": 5,
        "jurisdictions": [
          "AU",
          "NZ"
        ]
      },
      "mechanismValidity": "permanent (CASL >= 60 days, CAN-SPAM/ACMA >= 30 days)",
      "scope": [
        "address",
        "registrable domain"
      ],
      "alsoBlocksLeadScans": true
    },
    "art14": {
      "deliverAt": "first communication, and in any case within one month of obtaining personal data",
      "uncontactedPersonalDataMaxDays": 30,
      "objectionRightPresentation": "explicit, clear and separate from other information, at the latest at first communication (art. 21(4))",
      "contentItems": [
        "controller identity and contact",
        "DPO contact if any",
        "purposes and legal basis (art. 6(1)(f))",
        "legitimate interest pursued",
        "categories of data",
        "recipients (email provider)",
        "third-country transfers and safeguards",
        "retention period",
        "rights: access, rectification, erasure, restriction, objection",
        "right to complain to a supervisory authority",
        "specific source and whether publicly accessible",
        "no automated decision-making"
      ],
      "sources": [
        "WP260",
        "APD_REC",
        "EDPB_LI"
      ]
    },
    "dataSubjectRights": {
      "objection": "immediate suppression, no justification, no login, no fee; address + domain",
      "erasure": "delete all except suppression hash; within one month",
      "access": "within one month (extendable by two); include source",
      "identityCheck": "request from the same mailbox suffices",
      "audit": "log type, received, closed, outcome"
    },
    "retention": {
      "uncontactedPersonalDataDays": 30,
      "prospectNoReplyDays": 90,
      "leadScanArtifactsDays": 90,
      "onObjection": "delete immediately except suppression hash",
      "sendLogDays": 1095,
      "sendLogNote": "LAWYER Q8: Belgian prescription may justify up to 5 years",
      "suppression": "permanent while outreach exists; necessity review every 36 months",
      "recontactCooldownDays": 730
    },
    "suppression": {
      "storage": "hash_only",
      "algorithm": "HMAC-SHA-256",
      "keyEnvVar": "GROWTH_SUPPRESSION_HMAC_KEY",
      "keyVersioned": true,
      "normalisation": [
        "trim",
        "lowercase",
        "IDN to punycode",
        "also store +tag-stripped variant",
        "domain = registrable domain (eTLD+1)"
      ],
      "fields": [
        "hash",
        "kind(email|domain)",
        "keyVersion",
        "reason",
        "createdAt"
      ],
      "reasons": [
        "unsubscribe_link",
        "reply_objection",
        "complaint",
        "manual",
        "hard_bounce",
        "scan_optout"
      ],
      "purposeLimitation": "only to honour objections",
      "minimumRetentionMonths": 36,
      "sources": [
        "CNIL_REP",
        "APD_REC",
        "ICO_B2B"
      ]
    },
    "recordKeeping": {
      "perMessageFields": [
        "ruleId",
        "rulesVersion",
        "decision",
        "decidedAt",
        "approvedBy",
        "approvedAt",
        "country",
        "countryEvidence",
        "legalForm",
        "legalFormEvidence",
        "recipientType",
        "classifierConfidence",
        "addressType",
        "source",
        "sourceUrl",
        "capturedAt",
        "evidenceArtifactId",
        "refusalStatementChecked",
        "relevanceJustification",
        "templateId",
        "contentSha256",
        "findingIds",
        "messageId",
        "sentAt",
        "transport",
        "unsubscribeEvents"
      ],
      "retentionDays": 1095
    },
    "osm": {
      "lawfulUse": "internal only; no Public Use of the derived lead database",
      "attributionRecord": "keep '© OpenStreetMap contributors, ODbL' with element type/id/version and retrieval date per OSM-derived field",
      "inMessages": "no OSM data in prospect reports; if any OSM-derived fact appears, add attribution and be ready to supply the extract",
      "apiLimits": {
        "nominatimPublicMaxRequestsPerSecond": 1,
        "userAgent": "specific, identifying",
        "bulk": "prefer regional extracts or self-hosted"
      },
      "sources": [
        "OSM_FAQ",
        "OSM_GL",
        "OSM_PW",
        "OSM_ATTR",
        "NOMINATIM"
      ],
      "lawyer": [
        "Q13"
      ]
    }
  },
  "jurisdictions": [
    {
      "code": "BE",
      "name": "Belgium",
      "match": {
        "countryCodes": [
          "BE"
        ]
      },
      "legalReview": {
        "status": "pending",
        "reviewer": null,
        "date": null
      },
      "applicableLaw": [
        {
          "instrument": "Code of Economic Law art. XII.13 + Royal Decree of 4 April 2003",
          "why": "Sender established in Belgium; recipient in Belgium.",
          "sources": [
            "SPF",
            "APD_OP",
            "APD_REC"
          ]
        },
        {
          "instrument": "GDPR",
          "why": "Art. 3(1): controller established in Belgium.",
          "sources": [
            "EDPB_TERR",
            "GDPR"
          ]
        }
      ],
      "consentModel": "opt_in; exemption for impersonal addresses of legal persons (RD 4 Apr 2003 art. 1, 2°) and own customers (art. 1, 1°)",
      "legalPersonForms": {
        "allow": [
          "SRL/BV",
          "SA/NV",
          "SC/CV",
          "ASBL/VZW",
          "AISBL/IVZW",
          "Fondation/Stichting",
          "SE",
          "public-law legal person"
        ],
        "reviewOnly": [
          "SNC/VOF",
          "SComm/CommV"
        ],
        "naturalPerson": [
          "entreprise personne physique / onderneming natuurlijk persoon",
          "société simple / maatschap (no legal personality)"
        ]
      },
      "rules": {
        "legal_person_generic": {
          "decision": "allow_with_review",
          "basis": "Legal persons may receive advertising email without prior consent where the contact details are impersonal (RD 4 Apr 2003 art. 1, 2°; FPS FAQ: applies even if not a customer).",
          "sources": [
            "SPF",
            "APD_REC"
          ],
          "targetAfterLegalReview": "allow_auto",
          "conditions": [
            "KBO/BCE legal form in legalPersonForms.allow",
            "role address on the entity's own domain",
            "art. 14 notice included (functional address may be personal data: APD rec. §31)"
          ],
          "requiredEvidence": [
            "registeredSeatCountry",
            "legalFormWithEvidence",
            "roleAddressOnOwnDomain",
            "sourceUrlAndCapture",
            "refusalStatementChecked",
            "verifiedFindingIds"
          ],
          "lawyer": [
            "Q2"
          ]
        },
        "named_employee": {
          "decision": "block",
          "basis": "nom.prénom@company.be are natural-person addresses: prior consent required (FPS FAQ).",
          "sources": [
            "SPF"
          ]
        },
        "sole_trader": {
          "decision": "block",
          "basis": "Natural persons are outside the legal-person exemption; prior consent required (inference from RD art. 1, 2°).",
          "sources": [
            "SPF",
            "APD_REC"
          ],
          "lawyer": [
            "Q2",
            "Q3"
          ]
        },
        "consumer": {
          "decision": "block",
          "basis": "Consumers are not our market; consent required for natural persons under ePrivacy art. 13(1) and every national regime covered.",
          "sources": [
            "EPRIV",
            "APD_REC"
          ]
        },
        "unknown_entity": {
          "decision": "review_only",
          "basis": "Legal form unknown: a human must look it up in KBO/BCE; treat as natural person until resolved.",
          "sources": [
            "SPF",
            "ICO_B2B"
          ]
        }
      },
      "disclosures": [
        "advertising clearly identifiable on receipt, otherwise the word 'publicité'/'reclame' legibly",
        "identity of the person on whose behalf it is sent",
        "clear information on the right to object and an electronic means to exercise it",
        "reply address for opt-out",
        "provider identity data (name, geographic address, KBO/BCE, VAT, email) [R, LAWYER Q5]"
      ],
      "prohibited": [
        "using a third party's address or identity",
        "falsifying or masking origin or transmission path"
      ],
      "unsubscribe": {
        "statutoryDeadline": "not fixed in the sources read; GDPR art. 21(3) objection effective immediately",
        "ourSlaBusinessDays": 0
      },
      "recordKeeping": [
        "burden of proof of consent/exemption on the sender (XII.13 §4)"
      ],
      "penalties": {
        "summary": "EUR 26-10,000; bad faith up to EUR 50,000; multiplied by 8 (décimes additionnels) => EUR 208-80,000 / up to EUR 400,000. GDPR art. 83 up to EUR 20M or 4%.",
        "sources": [
          "SPF",
          "GDPR"
        ]
      },
      "lawyerQuestions": [
        "Q1",
        "Q2",
        "Q3",
        "Q4",
        "Q5",
        "Q6",
        "Q8",
        "Q9"
      ]
    },
    {
      "code": "NL",
      "name": "Netherlands",
      "match": {
        "countryCodes": [
          "NL"
        ]
      },
      "legalReview": {
        "status": "pending",
        "reviewer": null,
        "date": null
      },
      "applicableLaw": [
        {
          "instrument": "Telecommunicatiewet art. 11.7",
          "why": "Recipient-state rule (e-Commerce Directive Annex derogation) [R].",
          "sources": [
            "NL_RB",
            "NL_ACM",
            "NL_TW",
            "ECOM"
          ]
        }
      ],
      "consentModel": "opt_in for natural AND legal persons since 1 Oct 2009; narrow exception for addresses a legal person designated and published for receiving such messages (text not read)",
      "rules": {
        "legal_person_generic": {
          "decision": "review_only",
          "basis": "Consent applies to legal persons; a human may record evidence of the published-for-offers exception or consent.",
          "sources": [
            "NL_RB",
            "NL_ACM",
            "NL_TW"
          ],
          "lawyer": [
            "Q12"
          ]
        },
        "named_employee": {
          "decision": "block",
          "basis": "Prior consent required.",
          "sources": [
            "NL_RB",
            "NL_TW"
          ]
        },
        "sole_trader": {
          "decision": "block",
          "basis": "Prior consent required.",
          "sources": [
            "NL_RB",
            "NL_TW"
          ]
        },
        "consumer": {
          "decision": "block",
          "basis": "Consumers are not our market; consent required for natural persons under ePrivacy art. 13(1) and every national regime covered.",
          "sources": [
            "EPRIV",
            "APD_REC"
          ]
        },
        "unknown_entity": {
          "decision": "review_only",
          "basis": "Resolve legal form; even then legal persons need consent.",
          "sources": [
            "NL_RB"
          ]
        }
      },
      "disclosures": [
        "sender identity",
        "valid opt-out address in every message"
      ],
      "unsubscribe": {
        "statutoryDeadline": "not verified",
        "ourSlaBusinessDays": 0
      },
      "penalties": {
        "summary": "ACM administrative fines; maximum believed EUR 900,000 or 10% of turnover [R]. GDPR art. 83.",
        "sources": [
          "NL_ACM",
          "NL_TW"
        ]
      },
      "lawyerQuestions": [
        "Q1",
        "Q12"
      ]
    },
    {
      "code": "LU",
      "name": "Luxembourg",
      "match": {
        "countryCodes": [
          "LU"
        ]
      },
      "legalReview": {
        "status": "pending",
        "reviewer": null,
        "date": null
      },
      "applicableLaw": [
        {
          "instrument": "Law of 30 May 2005, art. 11",
          "why": "Recipient-state ePrivacy implementation; legal-person scope NOT verified.",
          "sources": [
            "LU_LAW",
            "EPRIV"
          ]
        }
      ],
      "consentModel": "unverified",
      "rules": {
        "legal_person_generic": {
          "decision": "review_only",
          "basis": "National rule on legal persons not verified.",
          "sources": [
            "LU_LAW"
          ],
          "lawyer": [
            "Q12"
          ]
        },
        "named_employee": {
          "decision": "block",
          "basis": "Natural person: ePrivacy art. 13(1) consent + Belgian sender overlay.",
          "sources": [
            "EPRIV",
            "SPF"
          ]
        },
        "sole_trader": {
          "decision": "block",
          "basis": "Natural person: ePrivacy art. 13(1) consent + Belgian sender overlay.",
          "sources": [
            "EPRIV",
            "SPF"
          ]
        },
        "consumer": {
          "decision": "block",
          "basis": "Consumers are not our market; consent required for natural persons under ePrivacy art. 13(1) and every national regime covered.",
          "sources": [
            "EPRIV",
            "APD_REC"
          ]
        },
        "unknown_entity": {
          "decision": "review_only",
          "basis": "Resolve legal form.",
          "sources": [
            "ICO_B2B"
          ]
        }
      },
      "disclosures": [
        "sender identity",
        "opt-out in every message"
      ],
      "unsubscribe": {
        "statutoryDeadline": "not verified",
        "ourSlaBusinessDays": 0
      },
      "penalties": {
        "summary": "Not researched [U]. GDPR art. 83.",
        "sources": [
          "GDPR"
        ]
      },
      "lawyerQuestions": [
        "Q1",
        "Q12"
      ]
    },
    {
      "code": "FR",
      "name": "France",
      "match": {
        "countryCodes": [
          "FR"
        ]
      },
      "legalReview": {
        "status": "pending",
        "reviewer": null,
        "date": null
      },
      "applicableLaw": [
        {
          "instrument": "CPCE art. L34-5 + GDPR (CNIL doctrine)",
          "why": "Recipient-state rule [R] + Belgian sender overlay.",
          "sources": [
            "CNIL_PROSP",
            "ECOM"
          ]
        }
      ],
      "consentModel": "B2C opt-in; B2B legitimate interest if related to the person's profession, with information and opt-out; generic addresses of legal persons outside the rule",
      "rules": {
        "legal_person_generic": {
          "decision": "allow_with_review",
          "basis": "CNIL: generic addresses (info@, contact@) of legal persons are not subject to the prospecting rules.",
          "sources": [
            "CNIL_PROSP"
          ],
          "targetAfterLegalReview": "allow_auto",
          "requiredEvidence": [
            "registeredSeatCountry",
            "legalFormWithEvidence",
            "roleAddressOnOwnDomain",
            "sourceUrlAndCapture",
            "refusalStatementChecked",
            "verifiedFindingIds"
          ]
        },
        "named_employee": {
          "decision": "block",
          "basis": "Blocked by the Belgian sender overlay (natural-person address). CNIL would allow legitimate interest if the message relates to the person's profession.",
          "sources": [
            "CNIL_PROSP",
            "SPF"
          ],
          "ifSenderOverlayDisapplied": "allow_with_review",
          "requiredEvidence": [
            "registeredSeatCountry",
            "legalFormWithEvidence",
            "roleAddressOnOwnDomain",
            "sourceUrlAndCapture",
            "refusalStatementChecked",
            "verifiedFindingIds",
            "relevanceJustification"
          ],
          "lawyer": [
            "Q1",
            "Q6"
          ]
        },
        "sole_trader": {
          "decision": "block",
          "basis": "Blocked by the Belgian sender overlay; whether CNIL's B2B tolerance covers EI/micro-entrepreneurs is unclear.",
          "sources": [
            "CNIL_PROSP",
            "SPF"
          ],
          "ifSenderOverlayDisapplied": "review_only",
          "lawyer": [
            "Q1",
            "Q12"
          ]
        },
        "consumer": {
          "decision": "block",
          "basis": "Consumers are not our market; consent required for natural persons under ePrivacy art. 13(1) and every national regime covered.",
          "sources": [
            "EPRIV",
            "APD_REC"
          ]
        },
        "unknown_entity": {
          "decision": "review_only",
          "basis": "Resolve legal form (SIRENE).",
          "sources": [
            "CNIL_PROSP"
          ]
        }
      },
      "disclosures": [
        "identity of the sending organisation",
        "simple means to refuse further messages",
        "GDPR art. 14 information"
      ],
      "unsubscribe": {
        "statutoryDeadline": "not fixed in CNIL page; rights requests within one month",
        "ourSlaBusinessDays": 0
      },
      "penalties": {
        "summary": "GDPR art. 83; CNIL simplified-procedure sanctions; DGCCRF administrative fines for L34-5 believed up to EUR 75,000 / 375,000 [R].",
        "sources": [
          "CNIL_PROSP"
        ]
      },
      "lawyerQuestions": [
        "Q1",
        "Q6",
        "Q12"
      ]
    },
    {
      "code": "DE",
      "name": "Germany",
      "match": {
        "countryCodes": [
          "DE"
        ]
      },
      "legalReview": {
        "status": "pending",
        "reviewer": null,
        "date": null
      },
      "applicableLaw": [
        {
          "instrument": "UWG § 7(2) Nr. 2 (formerly Nr. 3), § 7(3)",
          "why": "Recipient-state unfair-competition rule [R].",
          "sources": [
            "DE_IHK",
            "DE_ITR",
            "DE_CMS",
            "DE_UWG",
            "EDPB_LI"
          ]
        }
      ],
      "consentModel": "prior express consent for email advertising, B2B included",
      "rules": {
        "legal_person_generic": {
          "decision": "block",
          "basis": "Email advertising without prior express consent is an unacceptable nuisance, also towards businesses.",
          "sources": [
            "DE_IHK",
            "DE_ITR",
            "DE_UWG"
          ]
        },
        "named_employee": {
          "decision": "block",
          "basis": "Email advertising without prior express consent is an unacceptable nuisance, also towards businesses.",
          "sources": [
            "DE_IHK",
            "DE_ITR",
            "DE_UWG"
          ]
        },
        "sole_trader": {
          "decision": "block",
          "basis": "Email advertising without prior express consent is an unacceptable nuisance, also towards businesses.",
          "sources": [
            "DE_IHK",
            "DE_ITR",
            "DE_UWG"
          ]
        },
        "consumer": {
          "decision": "block",
          "basis": "Consumers are not our market; consent required for natural persons under ePrivacy art. 13(1) and every national regime covered.",
          "sources": [
            "EPRIV",
            "APD_REC"
          ]
        },
        "unknown_entity": {
          "decision": "block",
          "basis": "Email advertising without prior express consent is an unacceptable nuisance, also towards businesses.",
          "sources": [
            "DE_IHK",
            "DE_ITR",
            "DE_UWG"
          ]
        }
      },
      "disclosures": [
        "sender identity not concealed",
        "valid address for opt-out"
      ],
      "unsubscribe": {
        "statutoryDeadline": "n/a (no cold email)",
        "ourSlaBusinessDays": 0
      },
      "penalties": {
        "summary": "Civil: warning letters (Abmahnung), cease-and-desist with contractual penalties, injunctions, damages; GDPR fines.",
        "sources": [
          "DE_ITR"
        ]
      },
      "lawyerQuestions": []
    },
    {
      "code": "IE",
      "name": "Ireland",
      "match": {
        "countryCodes": [
          "IE"
        ]
      },
      "legalReview": {
        "status": "pending",
        "reviewer": null,
        "date": null
      },
      "applicableLaw": [
        {
          "instrument": "S.I. No. 336/2011 reg. 13 + GDPR",
          "why": "Recipient-state rule [R] + Belgian sender overlay.",
          "sources": [
            "IE_DPC",
            "IE_SI"
          ]
        }
      ],
      "consentModel": "individuals opt-in; businesses (non-individuals) may be emailed until they ask to stop",
      "legalPersonForms": {
        "allow": [
          "LTD",
          "DAC",
          "PLC",
          "CLG",
          "UC"
        ],
        "naturalPerson": [
          "sole trader",
          "partnership"
        ]
      },
      "rules": {
        "legal_person_generic": {
          "decision": "allow_with_review",
          "basis": "DPC: marketing emails to businesses may be sent until the business asks to stop.",
          "sources": [
            "IE_DPC"
          ],
          "targetAfterLegalReview": "allow_auto",
          "requiredEvidence": [
            "registeredSeatCountry",
            "legalFormWithEvidence",
            "roleAddressOnOwnDomain",
            "sourceUrlAndCapture",
            "refusalStatementChecked",
            "verifiedFindingIds"
          ]
        },
        "named_employee": {
          "decision": "block",
          "basis": "Belgian sender overlay; Irish treatment of named employee addresses unclear; GDPR applies.",
          "sources": [
            "IE_DPC",
            "SPF"
          ],
          "ifSenderOverlayDisapplied": "review_only",
          "lawyer": [
            "Q1",
            "Q12"
          ]
        },
        "sole_trader": {
          "decision": "block",
          "basis": "Individuals need consent.",
          "sources": [
            "IE_DPC"
          ]
        },
        "consumer": {
          "decision": "block",
          "basis": "Consumers are not our market; consent required for natural persons under ePrivacy art. 13(1) and every national regime covered.",
          "sources": [
            "EPRIV",
            "APD_REC"
          ]
        },
        "unknown_entity": {
          "decision": "review_only",
          "basis": "Resolve legal form (CRO).",
          "sources": [
            "IE_DPC"
          ]
        }
      },
      "disclosures": [
        "sender identity",
        "valid opt-out address",
        "GDPR information where personal data"
      ],
      "unsubscribe": {
        "statutoryDeadline": "objection ends lawful sending; not fixed in sources read",
        "ourSlaBusinessDays": 0
      },
      "penalties": {
        "summary": "Criminal offences prosecuted by the DPC; believed up to EUR 5,000 per offence summarily, up to EUR 250,000 for a company on indictment [R].",
        "sources": [
          "IE_DPC",
          "IE_SI"
        ]
      },
      "lawyerQuestions": [
        "Q1",
        "Q12"
      ]
    },
    {
      "code": "ES",
      "name": "Spain",
      "match": {
        "countryCodes": [
          "ES"
        ]
      },
      "legalReview": {
        "status": "pending",
        "reviewer": null,
        "date": null
      },
      "applicableLaw": [
        {
          "instrument": "LSSI (Ley 34/2002) art. 21",
          "why": "Recipient-state rule [R].",
          "sources": [
            "ES_AEPD",
            "ES_LSSI"
          ]
        }
      ],
      "consentModel": "prior request or express authorisation; publication of a company address does not remove the need for consent (AEPD)",
      "rules": {
        "legal_person_generic": {
          "decision": "block",
          "basis": "LSSI art. 21: commercial email needs prior request or express authorisation; published company address is not consent.",
          "sources": [
            "ES_AEPD",
            "ES_LSSI"
          ]
        },
        "named_employee": {
          "decision": "block",
          "basis": "LSSI art. 21: commercial email needs prior request or express authorisation; published company address is not consent.",
          "sources": [
            "ES_AEPD",
            "ES_LSSI"
          ]
        },
        "sole_trader": {
          "decision": "block",
          "basis": "LSSI art. 21: commercial email needs prior request or express authorisation; published company address is not consent.",
          "sources": [
            "ES_AEPD",
            "ES_LSSI"
          ]
        },
        "consumer": {
          "decision": "block",
          "basis": "Consumers are not our market; consent required for natural persons under ePrivacy art. 13(1) and every national regime covered.",
          "sources": [
            "EPRIV",
            "APD_REC"
          ]
        },
        "unknown_entity": {
          "decision": "block",
          "basis": "LSSI art. 21: commercial email needs prior request or express authorisation; published company address is not consent.",
          "sources": [
            "ES_AEPD",
            "ES_LSSI"
          ]
        }
      },
      "disclosures": [
        "n/a (no cold email)"
      ],
      "unsubscribe": {
        "statutoryDeadline": "n/a",
        "ourSlaBusinessDays": 0
      },
      "penalties": {
        "summary": "Minor infringement up to EUR 30,000 (arts. 38.4.d, 39.1.c) [PX]; serious EUR 30,001-150,000 [R]; warning possible (art. 39 bis).",
        "sources": [
          "ES_AEPD"
        ]
      },
      "lawyerQuestions": []
    },
    {
      "code": "IT",
      "name": "Italy",
      "match": {
        "countryCodes": [
          "IT"
        ]
      },
      "legalReview": {
        "status": "pending",
        "reviewer": null,
        "date": null
      },
      "applicableLaw": [
        {
          "instrument": "Codice privacy art. 130 (contraente incl. legal persons, art. 121(1-bis)(f))",
          "why": "Recipient-state rule [R].",
          "sources": [
            "IT_G1",
            "IT_G2"
          ]
        }
      ],
      "consentModel": "consent for natural and legal persons; publicly listed addresses (e.g. PEC index) not usable without consent",
      "rules": {
        "legal_person_generic": {
          "decision": "block",
          "basis": "Art. 130 consent applies to legal and natural persons; public listing is not consent.",
          "sources": [
            "IT_G1",
            "IT_G2"
          ]
        },
        "named_employee": {
          "decision": "block",
          "basis": "Art. 130 consent applies to legal and natural persons; public listing is not consent.",
          "sources": [
            "IT_G1",
            "IT_G2"
          ]
        },
        "sole_trader": {
          "decision": "block",
          "basis": "Art. 130 consent applies to legal and natural persons; public listing is not consent.",
          "sources": [
            "IT_G1",
            "IT_G2"
          ]
        },
        "consumer": {
          "decision": "block",
          "basis": "Consumers are not our market; consent required for natural persons under ePrivacy art. 13(1) and every national regime covered.",
          "sources": [
            "EPRIV",
            "APD_REC"
          ]
        },
        "unknown_entity": {
          "decision": "block",
          "basis": "Art. 130 consent applies to legal and natural persons; public listing is not consent.",
          "sources": [
            "IT_G1",
            "IT_G2"
          ]
        }
      },
      "disclosures": [
        "n/a (no cold email)"
      ],
      "unsubscribe": {
        "statutoryDeadline": "n/a",
        "ourSlaBusinessDays": 0
      },
      "penalties": {
        "summary": "GDPR art. 83 levels applied by the Garante [R].",
        "sources": [
          "IT_G1"
        ]
      },
      "lawyerQuestions": []
    },
    {
      "code": "EU",
      "name": "Other EU Member States (default)",
      "match": {
        "euMemberNotListed": true
      },
      "legalReview": {
        "status": "pending",
        "reviewer": null,
        "date": null
      },
      "applicableLaw": [
        {
          "instrument": "National implementation of ePrivacy art. 13 (legal persons left to Member States, art. 13(5) [R]) + GDPR",
          "why": "Recipient-state rule unknown.",
          "sources": [
            "EPRIV",
            "EDPB_LI"
          ]
        }
      ],
      "consentModel": "assume opt-in for natural persons; legal persons unknown",
      "rules": {
        "legal_person_generic": {
          "decision": "review_only",
          "basis": "National legal-person rule unverified; add a country row only after local counsel confirms.",
          "sources": [
            "EPRIV",
            "EDPB_LI"
          ]
        },
        "named_employee": {
          "decision": "block",
          "basis": "Natural person: consent.",
          "sources": [
            "EPRIV",
            "SPF"
          ]
        },
        "sole_trader": {
          "decision": "block",
          "basis": "Natural person: consent.",
          "sources": [
            "EPRIV",
            "SPF"
          ]
        },
        "consumer": {
          "decision": "block",
          "basis": "Consumers are not our market; consent required for natural persons under ePrivacy art. 13(1) and every national regime covered.",
          "sources": [
            "EPRIV",
            "APD_REC"
          ]
        },
        "unknown_entity": {
          "decision": "review_only",
          "basis": "Resolve legal form and country rule.",
          "sources": [
            "EPRIV"
          ]
        }
      },
      "disclosures": [
        "sender identity",
        "opt-out in every message",
        "GDPR art. 14 information"
      ],
      "unsubscribe": {
        "statutoryDeadline": "varies",
        "ourSlaBusinessDays": 0
      },
      "penalties": {
        "summary": "Varies; GDPR art. 83.",
        "sources": [
          "GDPR"
        ]
      },
      "lawyerQuestions": [
        "Q1"
      ]
    },
    {
      "code": "UK",
      "name": "United Kingdom",
      "match": {
        "countryCodes": [
          "GB",
          "UK"
        ]
      },
      "legalReview": {
        "status": "pending",
        "reviewer": null,
        "date": null
      },
      "applicableLaw": [
        {
          "instrument": "PECR regs. 22-23 (as amended by DUAA 2025)",
          "why": "Marketing to UK subscribers [R].",
          "sources": [
            "ICO_B2B",
            "ICO_DUAA"
          ]
        },
        {
          "instrument": "UK GDPR (art. 3(2), art. 27 representative) and EU GDPR art. 3(1)",
          "why": "Only if UK personal data is processed.",
          "sources": [
            "ICO_REP",
            "EDPB_TERR"
          ]
        }
      ],
      "consentModel": "corporate subscribers: no consent for email (identity + opt-out address required); individual subscribers (sole traders, some partnerships): consent or soft opt-in",
      "legalPersonForms": {
        "allow": [
          "Ltd",
          "plc",
          "LLP"
        ],
        "reviewOnly": [
          "Scottish partnership",
          "public body"
        ],
        "naturalPerson": [
          "sole trader",
          "ordinary partnership",
          "limited partnership (E&W/NI)",
          "unincorporated association"
        ]
      },
      "rules": {
        "legal_person_generic": {
          "decision": "allow_with_review",
          "basis": "PECR email rule does not apply to corporate subscribers; must not conceal identity; valid opt-out address; honour opt-outs.",
          "sources": [
            "ICO_B2B"
          ],
          "targetAfterLegalReview": "allow_auto",
          "requiredEvidence": [
            "registeredSeatCountry",
            "legalFormWithEvidence",
            "roleAddressOnOwnDomain",
            "sourceUrlAndCapture",
            "refusalStatementChecked",
            "verifiedFindingIds"
          ]
        },
        "named_employee": {
          "decision": "block",
          "basis": "Belgian sender overlay. PECR treats the employee address as corporate; UK GDPR applies (LI, privacy info within one month, absolute objection right).",
          "sources": [
            "ICO_B2B",
            "SPF"
          ],
          "ifSenderOverlayDisapplied": "allow_with_review",
          "lawyer": [
            "Q1",
            "Q6",
            "Q15"
          ]
        },
        "sole_trader": {
          "decision": "block",
          "basis": "Individual subscribers: consent or soft opt-in required.",
          "sources": [
            "ICO_B2B"
          ]
        },
        "consumer": {
          "decision": "block",
          "basis": "Consumers are not our market; consent required for natural persons under ePrivacy art. 13(1) and every national regime covered.",
          "sources": [
            "EPRIV",
            "APD_REC"
          ]
        },
        "unknown_entity": {
          "decision": "review_only",
          "basis": "ICO: if unsure whether corporate or individual subscriber, treat as individual.",
          "sources": [
            "ICO_B2B"
          ]
        }
      },
      "disclosures": [
        "do not disguise or conceal identity",
        "valid address for opt-out",
        "UK GDPR privacy information where personal data"
      ],
      "unsubscribe": {
        "statutoryDeadline": "not fixed for corporate subscribers; comply with opt-outs; UK GDPR objection absolute",
        "ourSlaBusinessDays": 0
      },
      "penalties": {
        "summary": "PECR fines up to GBP 17.5M or 4% of global turnover since 5 Feb 2026.",
        "sources": [
          "ICO_DUAA"
        ]
      },
      "lawyerQuestions": [
        "Q1",
        "Q15"
      ]
    },
    {
      "code": "US",
      "name": "United States",
      "match": {
        "countryCodes": [
          "US"
        ]
      },
      "legalReview": {
        "status": "pending",
        "reviewer": null,
        "date": null
      },
      "applicableLaw": [
        {
          "instrument": "CAN-SPAM Act (15 U.S.C. 7701 ff.)",
          "why": "Commercial email to US recipients; no B2B exception.",
          "sources": [
            "FTC"
          ]
        },
        {
          "instrument": "EU GDPR art. 3(1)",
          "why": "Our processing of US natural persons' data.",
          "sources": [
            "EDPB_TERR"
          ]
        }
      ],
      "consentModel": "opt-out",
      "legalPersonForms": {
        "allow": [
          "Inc.",
          "Corp.",
          "LLC",
          "LLP",
          "PC"
        ],
        "naturalPerson": [
          "sole proprietorship",
          "DBA of an individual"
        ]
      },
      "rules": {
        "legal_person_generic": {
          "decision": "allow_with_review",
          "basis": "CAN-SPAM permits commercial email with accurate headers, non-deceptive subject, ad identification, postal address and working opt-out.",
          "sources": [
            "FTC"
          ],
          "targetAfterLegalReview": "allow_auto",
          "requiredEvidence": [
            "registeredSeatCountry",
            "legalFormWithEvidence",
            "roleAddressOnOwnDomain",
            "sourceUrlAndCapture",
            "refusalStatementChecked",
            "verifiedFindingIds"
          ]
        },
        "named_employee": {
          "decision": "block",
          "basis": "Belgian sender overlay + GDPR; CAN-SPAM alone would allow.",
          "sources": [
            "FTC",
            "SPF",
            "EDPB_TERR"
          ],
          "ifSenderOverlayDisapplied": "allow_with_review",
          "lawyer": [
            "Q1",
            "Q6"
          ]
        },
        "sole_trader": {
          "decision": "block",
          "basis": "Belgian sender overlay + GDPR (natural person).",
          "sources": [
            "FTC",
            "SPF",
            "EDPB_TERR"
          ],
          "ifSenderOverlayDisapplied": "review_only",
          "lawyer": [
            "Q1",
            "Q6"
          ]
        },
        "consumer": {
          "decision": "block",
          "basis": "Consumers are not our market; consent required for natural persons under ePrivacy art. 13(1) and every national regime covered.",
          "sources": [
            "EPRIV",
            "APD_REC"
          ]
        },
        "unknown_entity": {
          "decision": "review_only",
          "basis": "Resolve incorporation evidence.",
          "sources": [
            "FTC"
          ]
        }
      },
      "disclosures": [
        "accurate From/Reply-To/routing",
        "non-deceptive subject",
        "identify message as an advertisement",
        "valid physical postal address",
        "clear opt-out notice"
      ],
      "unsubscribe": {
        "statutoryDeadline": "10 business days; mechanism working >= 30 days after send; no fee or extra data; never sell/transfer opted-out addresses",
        "businessDays": 10,
        "mechanismMinValidityDays": 30,
        "ourSlaBusinessDays": 0
      },
      "penalties": {
        "summary": "Up to USD 53,088 per non-compliant email (2025 level; no 2026 adjustment).",
        "sources": [
          "FTC",
          "FR2026"
        ]
      },
      "lawyerQuestions": [
        "Q1",
        "Q15"
      ]
    },
    {
      "code": "CA",
      "name": "Canada",
      "match": {
        "countryCodes": [
          "CA"
        ]
      },
      "legalReview": {
        "status": "pending",
        "reviewer": null,
        "date": null
      },
      "applicableLaw": [
        {
          "instrument": "CASL ss. 6, 10(9)(b), 11, 13; Electronic Commerce Protection Regulations",
          "why": "Applies where a computer system in Canada is used to access the message (s. 12) [R].",
          "sources": [
            "CASL_ACT",
            "CASL_ISED",
            "CASL_FS",
            "CRTC_FAQ",
            "CASL_BJ"
          ]
        }
      ],
      "consentModel": "opt-in; implied consent by conspicuous publication + no refusal statement + relevance to role (s. 10(9)(b))",
      "rules": {
        "legal_person_generic": {
          "decision": "allow_with_review",
          "basis": "Implied consent: address conspicuously published by the recipient, no refusal statement, message relevant to business role; CRTC requires evidence, not assumptions.",
          "sources": [
            "CASL_FS",
            "CASL_ISED",
            "CASL_BJ"
          ],
          "targetAfterLegalReview": "allow_auto",
          "conditions": [
            "address published on the business's own website (not by a third party)",
            "no statement refusing unsolicited messages on that page",
            "message relevant to the mailbox's business role (message about the business's own public website)"
          ],
          "requiredEvidence": [
            "registeredSeatCountry",
            "legalFormWithEvidence",
            "roleAddressOnOwnDomain",
            "sourceUrlAndCapture",
            "refusalStatementChecked",
            "verifiedFindingIds",
            "relevanceJustification",
            "publishedByAddressHolder"
          ]
        },
        "named_employee": {
          "decision": "block",
          "basis": "Belgian sender overlay + GDPR; local law alone would allow with conspicuous publication + relevance.",
          "sources": [
            "CASL_FS",
            "CASL_ISED",
            "CASL_BJ",
            "SPF"
          ],
          "ifSenderOverlayDisapplied": "allow_with_review",
          "requiredEvidence": [
            "registeredSeatCountry",
            "legalFormWithEvidence",
            "roleAddressOnOwnDomain",
            "sourceUrlAndCapture",
            "refusalStatementChecked",
            "verifiedFindingIds",
            "relevanceJustification",
            "publishedByAddressHolder"
          ],
          "lawyer": [
            "Q1",
            "Q6",
            "Q15"
          ]
        },
        "sole_trader": {
          "decision": "block",
          "basis": "Belgian sender overlay + GDPR; local law alone would allow with conspicuous publication + relevance.",
          "sources": [
            "CASL_FS",
            "CASL_ISED",
            "CASL_BJ",
            "SPF"
          ],
          "ifSenderOverlayDisapplied": "allow_with_review",
          "requiredEvidence": [
            "registeredSeatCountry",
            "legalFormWithEvidence",
            "roleAddressOnOwnDomain",
            "sourceUrlAndCapture",
            "refusalStatementChecked",
            "verifiedFindingIds",
            "relevanceJustification",
            "publishedByAddressHolder"
          ],
          "lawyer": [
            "Q1",
            "Q6",
            "Q15"
          ]
        },
        "consumer": {
          "decision": "block",
          "basis": "Consumers are not our market; consent required for natural persons under ePrivacy art. 13(1) and every national regime covered.",
          "sources": [
            "EPRIV",
            "APD_REC"
          ]
        },
        "unknown_entity": {
          "decision": "review_only",
          "basis": "Resolve legal form.",
          "sources": [
            "CASL_FS",
            "CASL_ISED",
            "CASL_BJ"
          ]
        }
      },
      "sourceOverrides": {
        "osm_tag": "block",
        "registry_field": "review_only"
      },
      "disclosures": [
        "sender name and on whose behalf",
        "mailing address + phone/email/web, valid >= 60 days",
        "unsubscribe mechanism readily performed, no cost"
      ],
      "unsubscribe": {
        "statutoryDeadline": "without delay, at most 10 business days; mechanism and contact info valid >= 60 days",
        "businessDays": 10,
        "mechanismMinValidityDays": 60,
        "ourSlaBusinessDays": 0
      },
      "recordKeeping": [
        "onus of proving consent on the sender: keep publication evidence, refusal-statement check and relevance justification"
      ],
      "penalties": {
        "summary": "AMPs up to CAD 10M per violation (business), CAD 1M (individual).",
        "sources": [
          "CASL_ISED",
          "CRTC_FAQ"
        ]
      },
      "lawyerQuestions": [
        "Q1",
        "Q15"
      ]
    },
    {
      "code": "AU",
      "name": "Australia",
      "match": {
        "countryCodes": [
          "AU"
        ]
      },
      "legalReview": {
        "status": "pending",
        "reviewer": null,
        "date": null
      },
      "applicableLaw": [
        {
          "instrument": "Spam Act 2003 ss. 7, 16, Sch. 2 cl. 4",
          "why": "Australian link includes messages accessed in Australia [R].",
          "sources": [
            "SPAM_ACT",
            "ACMA",
            "ACMA_FS"
          ]
        }
      ],
      "consentModel": "opt-in; consent inferred from conspicuous publication + agreement of account-holder + no refusal statement + work-related relevance (Sch. 2 cl. 4)",
      "rules": {
        "legal_person_generic": {
          "decision": "allow_with_review",
          "basis": "Inferred consent from conspicuous publication with work-related relevance; mere publication is not enough (ACMA).",
          "sources": [
            "ACMA",
            "ACMA_FS",
            "SPAM_ACT"
          ],
          "targetAfterLegalReview": "allow_auto",
          "conditions": [
            "address published on the business's own website (not by a third party)",
            "no statement refusing unsolicited messages on that page",
            "message relevant to the mailbox's business role (message about the business's own public website)"
          ],
          "requiredEvidence": [
            "registeredSeatCountry",
            "legalFormWithEvidence",
            "roleAddressOnOwnDomain",
            "sourceUrlAndCapture",
            "refusalStatementChecked",
            "verifiedFindingIds",
            "relevanceJustification",
            "publishedByAddressHolder"
          ]
        },
        "named_employee": {
          "decision": "block",
          "basis": "Belgian sender overlay + GDPR; local law alone would allow with conspicuous publication + relevance.",
          "sources": [
            "ACMA",
            "ACMA_FS",
            "SPAM_ACT",
            "SPF"
          ],
          "ifSenderOverlayDisapplied": "allow_with_review",
          "requiredEvidence": [
            "registeredSeatCountry",
            "legalFormWithEvidence",
            "roleAddressOnOwnDomain",
            "sourceUrlAndCapture",
            "refusalStatementChecked",
            "verifiedFindingIds",
            "relevanceJustification",
            "publishedByAddressHolder"
          ],
          "lawyer": [
            "Q1",
            "Q6",
            "Q15"
          ]
        },
        "sole_trader": {
          "decision": "block",
          "basis": "Belgian sender overlay + GDPR; local law alone would allow with conspicuous publication + relevance.",
          "sources": [
            "ACMA",
            "ACMA_FS",
            "SPAM_ACT",
            "SPF"
          ],
          "ifSenderOverlayDisapplied": "allow_with_review",
          "requiredEvidence": [
            "registeredSeatCountry",
            "legalFormWithEvidence",
            "roleAddressOnOwnDomain",
            "sourceUrlAndCapture",
            "refusalStatementChecked",
            "verifiedFindingIds",
            "relevanceJustification",
            "publishedByAddressHolder"
          ],
          "lawyer": [
            "Q1",
            "Q6",
            "Q15"
          ]
        },
        "consumer": {
          "decision": "block",
          "basis": "Consumers are not our market; consent required for natural persons under ePrivacy art. 13(1) and every national regime covered.",
          "sources": [
            "EPRIV",
            "APD_REC"
          ]
        },
        "unknown_entity": {
          "decision": "review_only",
          "basis": "Resolve legal form.",
          "sources": [
            "ACMA",
            "ACMA_FS",
            "SPAM_ACT"
          ]
        }
      },
      "sourceOverrides": {
        "osm_tag": "block",
        "registry_field": "review_only"
      },
      "disclosures": [
        "identify the sender",
        "sender contact details",
        "functional unsubscribe without login or extra data, working >= 30 days"
      ],
      "unsubscribe": {
        "statutoryDeadline": "5 working days; facility functional >= 30 days",
        "businessDays": 5,
        "mechanismMinValidityDays": 30,
        "ourSlaBusinessDays": 0
      },
      "recordKeeping": [
        "onus of proving consent on the sender: keep publication evidence, refusal-statement check and relevance justification"
      ],
      "penalties": {
        "summary": "Civil penalties and infringement notices, e.g. CBA paid AUD 3.55M; statutory per-day maxima scale with prior record [R].",
        "sources": [
          "ACMA"
        ]
      },
      "lawyerQuestions": [
        "Q1",
        "Q15"
      ]
    },
    {
      "code": "NZ",
      "name": "New Zealand",
      "match": {
        "countryCodes": [
          "NZ"
        ]
      },
      "legalReview": {
        "status": "pending",
        "reviewer": null,
        "date": null
      },
      "applicableLaw": [
        {
          "instrument": "Unsolicited Electronic Messages Act 2007 ss. 9-11, 45",
          "why": "Messages with a New Zealand link [R].",
          "sources": [
            "NZ_ACT",
            "NZ_DIA"
          ]
        }
      ],
      "consentModel": "opt-in; deemed consent by conspicuous publication in a business capacity + no refusal statement + relevance",
      "rules": {
        "legal_person_generic": {
          "decision": "allow_with_review",
          "basis": "Deemed consent from conspicuous publication in a business capacity, relevant to role; findable online is not necessarily conspicuously published (DIA); onus on sender.",
          "sources": [
            "NZ_DIA",
            "NZ_ACT"
          ],
          "targetAfterLegalReview": "allow_auto",
          "conditions": [
            "address published on the business's own website (not by a third party)",
            "no statement refusing unsolicited messages on that page",
            "message relevant to the mailbox's business role (message about the business's own public website)"
          ],
          "requiredEvidence": [
            "registeredSeatCountry",
            "legalFormWithEvidence",
            "roleAddressOnOwnDomain",
            "sourceUrlAndCapture",
            "refusalStatementChecked",
            "verifiedFindingIds",
            "relevanceJustification",
            "publishedByAddressHolder"
          ]
        },
        "named_employee": {
          "decision": "block",
          "basis": "Belgian sender overlay + GDPR; local law alone would allow with conspicuous publication + relevance.",
          "sources": [
            "NZ_DIA",
            "NZ_ACT",
            "SPF"
          ],
          "ifSenderOverlayDisapplied": "allow_with_review",
          "requiredEvidence": [
            "registeredSeatCountry",
            "legalFormWithEvidence",
            "roleAddressOnOwnDomain",
            "sourceUrlAndCapture",
            "refusalStatementChecked",
            "verifiedFindingIds",
            "relevanceJustification",
            "publishedByAddressHolder"
          ],
          "lawyer": [
            "Q1",
            "Q6",
            "Q15"
          ]
        },
        "sole_trader": {
          "decision": "block",
          "basis": "Belgian sender overlay + GDPR; local law alone would allow with conspicuous publication + relevance.",
          "sources": [
            "NZ_DIA",
            "NZ_ACT",
            "SPF"
          ],
          "ifSenderOverlayDisapplied": "allow_with_review",
          "requiredEvidence": [
            "registeredSeatCountry",
            "legalFormWithEvidence",
            "roleAddressOnOwnDomain",
            "sourceUrlAndCapture",
            "refusalStatementChecked",
            "verifiedFindingIds",
            "relevanceJustification",
            "publishedByAddressHolder"
          ],
          "lawyer": [
            "Q1",
            "Q6",
            "Q15"
          ]
        },
        "consumer": {
          "decision": "block",
          "basis": "Consumers are not our market; consent required for natural persons under ePrivacy art. 13(1) and every national regime covered.",
          "sources": [
            "EPRIV",
            "APD_REC"
          ]
        },
        "unknown_entity": {
          "decision": "review_only",
          "basis": "Resolve legal form.",
          "sources": [
            "NZ_DIA",
            "NZ_ACT"
          ]
        }
      },
      "sourceOverrides": {
        "osm_tag": "block",
        "registry_field": "review_only"
      },
      "disclosures": [
        "accurate sender information",
        "functional unsubscribe facility"
      ],
      "unsubscribe": {
        "statutoryDeadline": "believed 5 working days [R]",
        "businessDays": 5,
        "ourSlaBusinessDays": 0
      },
      "recordKeeping": [
        "onus of proving consent on the sender: keep publication evidence, refusal-statement check and relevance justification"
      ],
      "penalties": {
        "summary": "DIA infringement notices; court penalties believed up to NZD 200,000 (individual) / NZD 500,000 (organisation) [R].",
        "sources": [
          "NZ_DIA",
          "NZ_ACT"
        ]
      },
      "lawyerQuestions": [
        "Q1",
        "Q15"
      ]
    },
    {
      "code": "CH",
      "name": "Switzerland",
      "match": {
        "countryCodes": [
          "CH",
          "LI"
        ]
      },
      "legalReview": {
        "status": "pending",
        "reviewer": null,
        "date": null
      },
      "applicableLaw": [
        {
          "instrument": "UWG art. 3 para. 1 lit. o",
          "why": "Swiss unfair-competition law on mass advertising by telecommunication [R].",
          "sources": [
            "CH_BAKOM",
            "CH_UWG"
          ]
        }
      ],
      "consentModel": "prior consent for mass advertising, correct sender, free opt-out; no B2B exception found",
      "rules": {
        "legal_person_generic": {
          "decision": "block",
          "basis": "Mass advertising by email requires prior consent; no B2B exception found.",
          "sources": [
            "CH_BAKOM",
            "CH_UWG"
          ],
          "lawyer": [
            "Q16"
          ]
        },
        "named_employee": {
          "decision": "block",
          "basis": "Mass advertising by email requires prior consent; no B2B exception found.",
          "sources": [
            "CH_BAKOM",
            "CH_UWG"
          ],
          "lawyer": [
            "Q16"
          ]
        },
        "sole_trader": {
          "decision": "block",
          "basis": "Mass advertising by email requires prior consent; no B2B exception found.",
          "sources": [
            "CH_BAKOM",
            "CH_UWG"
          ],
          "lawyer": [
            "Q16"
          ]
        },
        "consumer": {
          "decision": "block",
          "basis": "Consumers are not our market; consent required for natural persons under ePrivacy art. 13(1) and every national regime covered.",
          "sources": [
            "EPRIV",
            "APD_REC"
          ]
        },
        "unknown_entity": {
          "decision": "block",
          "basis": "Mass advertising by email requires prior consent; no B2B exception found.",
          "sources": [
            "CH_BAKOM",
            "CH_UWG"
          ],
          "lawyer": [
            "Q16"
          ]
        }
      },
      "disclosures": [
        "n/a (no cold email)"
      ],
      "unsubscribe": {
        "statutoryDeadline": "n/a",
        "ourSlaBusinessDays": 0
      },
      "penalties": {
        "summary": "Criminal on complaint (UWG art. 23), believed up to 3 years or monetary penalty [R].",
        "sources": [
          "CH_UWG"
        ]
      },
      "lawyerQuestions": [
        "Q16"
      ],
      "note": "Liechtenstein mapped here provisionally (not researched)."
    },
    {
      "code": "XX",
      "name": "Country unknown or not covered",
      "match": {
        "fallback": true
      },
      "legalReview": {
        "status": "pending",
        "reviewer": null,
        "date": null
      },
      "applicableLaw": [
        {
          "instrument": "Unknown recipient law + Belgian sender overlay + GDPR",
          "why": "Eligibility cannot be determined.",
          "sources": [
            "EDPB_TERR",
            "SPF"
          ]
        }
      ],
      "consentModel": "unknown",
      "rules": {
        "legal_person_generic": {
          "decision": "review_only",
          "basis": "Country unknown: a human sets the registered-seat country and the gate re-runs.",
          "sources": [
            "SPF"
          ]
        },
        "named_employee": {
          "decision": "block",
          "basis": "Belgian sender overlay.",
          "sources": [
            "SPF"
          ]
        },
        "sole_trader": {
          "decision": "block",
          "basis": "Belgian sender overlay.",
          "sources": [
            "SPF"
          ]
        },
        "consumer": {
          "decision": "block",
          "basis": "Consumers are not our market; consent required for natural persons under ePrivacy art. 13(1) and every national regime covered.",
          "sources": [
            "EPRIV",
            "APD_REC"
          ]
        },
        "unknown_entity": {
          "decision": "review_only",
          "basis": "Resolve country and legal form.",
          "sources": [
            "SPF"
          ]
        }
      },
      "disclosures": [],
      "unsubscribe": {
        "statutoryDeadline": "unknown",
        "ourSlaBusinessDays": 0
      },
      "penalties": {
        "summary": "unknown",
        "sources": []
      },
      "lawyerQuestions": [
        "Q1"
      ]
    }
  ],
  "openLegalQuestions": {
    "Q1": "Do CEL art. XII.13 and the Royal Decree of 4 April 2003 govern emails sent by a Belgian provider to recipients in other EU states and outside the EU, and how does that combine with the recipient-country rule (e-Commerce Directive Annex derogation)? Decides every ifSenderOverlayDisapplied cell.",
    "Q2": "Scope of RD 4 April 2003 art. 1, 2°: which entity forms are 'personnes morales' (SNC/VOF, SComm/CommV, ASBL, public bodies); are sole traders always excluded; which role addresses are 'impersonnelles'; one-person SRL whose info@ is read by its owner (APD rec. §31).",
    "Q3": "Is our first email 'publicité' (CEL I.18, 6°)? May we send sole traders a consent-request email under the FPS conditions, and may it mention problems found on their site?",
    "Q4": "When is an email 'clearly identifiable' as advertising so that the 'publicité/reclame' label is unnecessary; is a first-line label enough in NL/FR/DE?",
    "Q5": "Identity data required in each email under Books III and XII CEL (KBO, VAT, geographic address, other).",
    "Q6": "Is legitimate interest defensible for incidental personal data in B2B cold outreach given APD rec. 01/2026 §121; sign off the LIA.",
    "Q7": "Is the layer-1 art. 14 notice in the first email plus the privacy page sufficient; how to inform people visible in screenshots (art. 14(5)(b) narrow).",
    "Q8": "Send-log retention (3 vs 5 years, Belgian prescription); permanent keyed-hash suppression list under minimisation.",
    "Q9": "Current XII.13 sanction levels after the Book XV restructuring; FPS Economy and APD both competent?",
    "Q10": "Any legal requirement for per-message human review; does AI Act art. 50 reach AI-drafted, human-approved private B2B emails?",
    "Q11": "Copyright basis (quotation, CEL XI.189) for screenshots of a prospect's site in a private report to that prospect; site terms of use.",
    "Q12": "Confirm NL (11.7 exception), LU (art. 11 and legal persons), IE (named employees), FR (sole traders) rows with local counsel.",
    "Q13": "OSM: is the internal lead DB a Derivative Database; does sending a prospect report oblige us to offer data under ODbL; lawful basis and art. 14 for OSM data about sole traders.",
    "Q14": "May report views be logged by token for security only; is any use for follow-up timing tracking that needs consent?",
    "Q15": "Non-EU: UK representative need; Belgian postal address under CAN-SPAM; whether a contact page on the business's own site is 'conspicuous publication' under CASL / Spam Act / UEMA.",
    "Q16": "Switzerland: are individually reviewed, personalised emails 'Massenwerbung' under UWG art. 3(1)(o)?"
  },
  "sources": {
    "SPF": {
      "url": "https://economie.fgov.be/fr/themes/line/commerce-electronique/spam/questions-frequemment-posees",
      "status": "P"
    },
    "APD_REC": {
      "url": "https://www.dataprotectionauthority.be/publications/recommandation-01-2025-relative-aux-traitements-de-donnees-a-caractere-personnel-dans-le-cadre-du-marketing-direct.pdf",
      "status": "P",
      "note": "Recommendation 01/2026 (post-consultation version of draft 01/2025)"
    },
    "ECOM": {
      "url": "https://eur-lex.europa.eu/eli/dir/2000/31/oj",
      "status": "R",
      "note": "Annex derogation for unsolicited email; not read"
    },
    "OSM_FAQ": {
      "url": "https://osmfoundation.org/wiki/Licence/Licence_and_Legal_FAQ",
      "status": "P"
    },
    "CASL_BJ": {
      "url": "https://www.bennettjones.com/Blogs-Section/CRTC-Assesses-Conspicuous-Publication-Basis-of-Implied-Consent-in-CASL-Enforcement-Decision",
      "status": "S"
    },
    "ACMA": {
      "url": "https://www.acma.gov.au/avoid-sending-spam",
      "status": "PX"
    },
    "NZ_DIA": {
      "url": "https://dia.govt.nz/Spam-Frequently-Asked-Questions",
      "status": "PX"
    },
    "IT_G1": {
      "url": "https://garanteprivacy.it/garante/doc.jsp?ID=5834805",
      "status": "PX"
    },
    "CNIL_RECON": {
      "url": "https://www.cnil.fr/fr/reconstitution-adresses-professionnelles-quel-cadre",
      "status": "P"
    },
    "RFC8058": {
      "url": "https://www.rfc-editor.org/rfc/rfc8058.html",
      "status": "PX"
    },
    "GMAIL": {
      "url": "https://support.google.com/mail/answer/81126",
      "status": "PX"
    },
    "ICO_B2B": {
      "url": "https://ico.org.uk/for-organisations/direct-marketing-and-privacy-and-electronic-communications/business-to-business-marketing/",
      "status": "P"
    },
    "CNIL_PIX": {
      "url": "https://www.cnil.fr/fr/recommandation-pixels-retour-dexperience",
      "status": "P"
    },
    "WP260": {
      "url": "https://www.edpb.europa.eu/system/files/documents/2023-09/wp260rev01_en.pdf",
      "status": "P"
    },
    "EDPB_LI": {
      "url": "https://www.edpb.europa.eu/system/files/2026-11/edpb_guidelines_202401_legitimateinterest_v2_en.pdf",
      "status": "P",
      "note": "Guidelines 1/2024 v2.0, adopted 10 Nov 2026"
    },
    "CNIL_REP": {
      "url": "https://www.cnil.fr/fr/comment-utiliser-une-liste-repoussoir-pour-respecter-lopposition-la-prospection",
      "status": "P"
    },
    "OSM_GL": {
      "url": "https://osmfoundation.org/wiki/Licence/Community_Guidelines",
      "status": "P"
    },
    "OSM_PW": {
      "url": "https://osmfoundation.org/wiki/Licence/Community_Guidelines/Produced_Work_-_Guideline",
      "status": "P"
    },
    "OSM_ATTR": {
      "url": "https://osmfoundation.org/wiki/Licence/Attribution_Guidelines",
      "status": "P"
    },
    "NOMINATIM": {
      "url": "https://operations.osmfoundation.org/policies/nominatim/",
      "status": "PX"
    },
    "APD_OP": {
      "url": "https://www.dataprotectionauthority.be/publications/avis-n0-02-2026.pdf",
      "status": "P"
    },
    "EDPB_TERR": {
      "url": "https://www.edpb.europa.eu/sites/default/files/files/file1/edpb_guidelines_3_2018_territorial_scope_after_public_consultation_en_1.pdf",
      "status": "P"
    },
    "GDPR": {
      "url": "https://eur-lex.europa.eu/eli/reg/2016/679/oj",
      "status": "R",
      "note": "eur-lex blocked; corroborated via EDPB/WP29/APD documents"
    },
    "EPRIV": {
      "url": "https://eur-lex.europa.eu/eli/dir/2002/58/oj",
      "status": "R",
      "note": "eur-lex blocked by WAF; art. 13(1)-(2) quoted verbatim in APD rec. Annex 1"
    },
    "NL_RB": {
      "url": "https://uitspraken.rechtspraak.nl/api/pdfdownload/ECLI_NL_RBROT_2015_7739",
      "status": "PX"
    },
    "NL_ACM": {
      "url": "https://www.acm.nl/nl/spam",
      "status": "PX"
    },
    "NL_TW": {
      "url": "https://wetten.overheid.nl/BWBR0009950",
      "status": "R"
    },
    "LU_LAW": {
      "url": "https://cnpd.public.lu/content/dam/cnpd/fr/legislation/droit-lux/doc_loi30052005_en.pdf",
      "status": "U",
      "note": "not read"
    },
    "CNIL_PROSP": {
      "url": "https://www.cnil.fr/fr/la-prospection-commerciale-par-courrier-electronique-sms-mms-et-automate-dappel",
      "status": "P"
    },
    "DE_IHK": {
      "url": "https://www.ihk-muenchen.de/email-marketing/",
      "status": "S"
    },
    "DE_ITR": {
      "url": "https://www.it-recht-kanzlei.de/b2b-e-mail-marketing-unterlassung-schadensersatz-uwg-dsgvo.html",
      "status": "S"
    },
    "DE_CMS": {
      "url": "https://cms.law/de/deu/legal-updates/Inbox-Advertising-nur-noch-mit-informierter-Einwilligung",
      "status": "S"
    },
    "DE_UWG": {
      "url": "https://www.gesetze-im-internet.de/uwg_2004/__7.html",
      "status": "R"
    },
    "IE_DPC": {
      "url": "https://www.dataprotection.ie/en/dpc-guidance/faq-consent-electronic-direct-marketing",
      "status": "PX"
    },
    "IE_SI": {
      "url": "https://www.irishstatutebook.ie/eli/2011/si/336",
      "status": "R"
    },
    "ES_AEPD": {
      "url": "https://www.aepd.es/documento/a-00031-2019.pdf",
      "status": "PX"
    },
    "ES_LSSI": {
      "url": "https://www.boe.es/buscar/act.php?id=BOE-A-2002-13758",
      "status": "R"
    },
    "IT_G2": {
      "url": "https://www.garanteprivacy.it/web/guest/home/docweb/-/docweb-display/print/2542348",
      "status": "PX"
    },
    "ICO_DUAA": {
      "url": "https://ico.org.uk/about-the-ico/media-centre/news-and-blogs/2026/02/statement-on-the-commencement-of-the-data-use-and-access-act-duaa",
      "status": "P"
    },
    "ICO_REP": {
      "url": "https://ico.org.uk/for-organisations/data-protection-and-the-eu/overview-data-protection-and-the-eu/",
      "status": "PX"
    },
    "FTC": {
      "url": "https://www.ftc.gov/business-guidance/resources/can-spam-act-compliance-guide-business",
      "status": "PX"
    },
    "FR2026": {
      "url": "https://public-inspection.federalregister.gov/2026-18853.pdf",
      "status": "PX"
    },
    "CASL_ACT": {
      "url": "https://laws-lois.justice.gc.ca/eng/acts/E-1.6/",
      "status": "R"
    },
    "CASL_ISED": {
      "url": "https://ised-isde.canada.ca/site/canada-anti-spam-legislation/en/node/7",
      "status": "PX"
    },
    "CASL_FS": {
      "url": "https://www.fightspam.gc.ca/eic/site/030.nsf/eng/00008.html",
      "status": "PX"
    },
    "CRTC_FAQ": {
      "url": "https://crtc.gc.ca/eng/com500/faq500.htm",
      "status": "PX"
    },
    "SPAM_ACT": {
      "url": "https://www.legislation.gov.au/C2004A01214/latest/text",
      "status": "R"
    },
    "ACMA_FS": {
      "url": "https://www.acma.gov.au/sites/default/files/2024-05/Fact%20sheet%20-%20email%20and%20SMS%20unsubscribe%20rules.pdf",
      "status": "PX"
    },
    "NZ_ACT": {
      "url": "https://www.legislation.govt.nz/act/public/2007/7/en/latest/",
      "status": "R"
    },
    "CH_BAKOM": {
      "url": "https://www.bakom.admin.ch/en/when-is-mass-sending-allowed",
      "status": "PX"
    },
    "CH_UWG": {
      "url": "https://www.fedlex.admin.ch/eli/cc/1988/223_223_223/de",
      "status": "R"
    }
  }
};
