/**
 * Email address classification for the growth pipeline. Pure functions, no I/O.
 *
 *   classifyLocalPart   role (info@, kantoor@, accueil@ ...) / excluded role (privacy@, jobs@ ...) / personal
 *                       (first.last@, j.peeters@, a first name) / unknown. Multilingual role vocabulary EN/NL/FR/DE/ES/IT.
 *   isFreeMailDomain    consumer / ISP mailbox providers (gmail.com, telenet.be, hotmail.*, gmx.* ...)
 *   domainRelation      own (same registrable domain as the business website) / third_party / free_mail
 *   findRefusalStatement "no unsolicited email / geen reclame / pas de démarchage / keine Werbung ..." in page text
 *
 * Addresses are never constructed or guessed here: these functions only label an address that was found verbatim.
 * When unsure, the label is the conservative one ('unknown' is treated like 'personal' for storage and compliance).
 */
import { registrableDomain } from '../suppression';
import { COMPLIANCE_RULES, ROLE_ADDRESS_ALLOWLIST, ROLE_ADDRESS_EXCLUDED } from '../compliance/rules';

/** Role mailboxes meant for business enquiries (broad, multilingual). Compliance uses the stricter rules allowlist. */
export const ROLE_WORDS: ReadonlySet<string> = new Set([
  ...COMPLIANCE_RULES.global.roleAddressAllowlist,
  // English
  'information', 'contacts', 'hi', 'enquiry', 'inquiry', 'email', 'admin', 'administration', 'bookings', 'booking', 'book',
  'reservations', 'reservation', 'reserve', 'appointments', 'appointment', 'orders', 'order', 'shop', 'store', 'service',
  'services', 'customerservice', 'customercare', 'care', 'desk', 'frontdesk', 'general', 'studio', 'agency', 'practice',
  'clinic', 'hotel', 'restaurant', 'events', 'marketing', 'press', 'media', 'partners', 'accounts', 'quotes', 'quote',
  'welcome', 'office1', 'post', 'enquiries',
  // Dutch
  'receptie', 'onthaal', 'administratie', 'verkoop', 'bestellingen', 'bestelling', 'reservaties', 'reservatie', 'reserveren',
  'afspraak', 'afspraken', 'praktijk', 'winkel', 'klantendienst', 'klantenservice', 'offerte', 'offertes', 'algemeen', 'tandarts',
  // French
  'ventes', 'vente', 'commandes', 'commande', 'reservations', 'rendezvous', 'rdv', 'cabinet', 'boutique', 'magasin',
  'serviceclient', 'devis', 'direction', 'bonjour', 'contactez-nous',
  // German
  'kontakt', 'buero', 'buro', 'verkauf', 'vertrieb', 'empfang', 'sekretariat', 'anfrage', 'anfragen', 'termin', 'termine',
  'praxis', 'rezeption', 'kundenservice', 'kundendienst', 'verwaltung', 'zentrale', 'hallo',
  // Spanish
  'contacto', 'ventas', 'oficina', 'recepcion', 'reservas', 'administracion', 'pedidos', 'citas', 'consultas', 'atencion', 'clientes', 'hola',
  // Italian
  'contatti', 'contatto', 'vendite', 'ufficio', 'segreteria', 'prenotazioni', 'amministrazione', 'ordini', 'ciao', 'commerciale', 'accoglienza', 'clienti',
]);

/** Role mailboxes NOT designated for offers: never stored as an outreach contact (rules roleAddressExcluded + more). */
export const EXCLUDED_ROLE_WORDS: ReadonlySet<string> = new Set([
  ...COMPLIANCE_RULES.global.roleAddressExcluded,
  'donotreply', 'do-not-reply', 'hostmaster', 'mailer-daemon', 'bounce', 'bounces', 'unsubscribe', 'newsletter', 'notifications',
  'alerts', 'root', 'sysadmin', 'recruitment', 'recruiting', 'vacatures', 'sollicitatie', 'emploi', 'recrutement', 'stellen',
  'karriere', 'bewerbung', 'invoice', 'facturatie', 'facturation', 'rechnung', 'rechnungen', 'boekhouding', 'comptabilite',
  'accounting', 'finance', 'helpdesk', 'it', 'dataprotection', 'datenschutz', 'privacidad', 'compliance', 'whistleblower',
]);

/**
 * Common given names (EN/NL/FR/DE/ES/IT), used only to recognise that a one-word local part ("sophie@") is a person.
 * Not exhaustive on purpose: a name that is not listed is labelled 'unknown', which is handled like 'personal'.
 */
const GIVEN_NAMES: ReadonlySet<string> = new Set([
  'jan', 'piet', 'peter', 'pieter', 'jef', 'jos', 'wim', 'tom', 'bart', 'koen', 'luc', 'marc', 'mark', 'geert', 'dirk', 'kris',
  'filip', 'philippe', 'stijn', 'wouter', 'joris', 'pieterjan', 'lieven', 'hans', 'johan', 'johannes', 'jeroen', 'thomas',
  'lucas', 'louis', 'noah', 'liam', 'arthur', 'jules', 'victor', 'adam', 'mohamed', 'ahmed', 'ali', 'david', 'daniel', 'michael',
  'john', 'james', 'robert', 'william', 'richard', 'charles', 'joseph', 'paul', 'steven', 'kevin', 'brian', 'george', 'edward',
  'pierre', 'jean', 'jacques', 'michel', 'nicolas', 'julien', 'antoine', 'francois', 'laurent', 'olivier', 'christophe', 'alain',
  'patrick', 'eric', 'stephane', 'sebastien', 'frederic', 'vincent', 'guillaume', 'benoit', 'hugo', 'raphael', 'gabriel',
  'klaus', 'jurgen', 'juergen', 'stefan', 'andreas', 'markus', 'matthias', 'wolfgang', 'uwe', 'jorg', 'joerg', 'sven', 'lukas',
  'jose', 'antonio', 'manuel', 'francisco', 'javier', 'carlos', 'miguel', 'pablo', 'marco', 'luca', 'giuseppe', 'giovanni',
  'andrea', 'alessandro', 'matteo', 'francesco', 'lorenzo',
  'anna', 'an', 'ann', 'annick', 'els', 'ellen', 'eva', 'eline', 'emma', 'lisa', 'lies', 'liesbeth', 'katrien', 'kathleen', 'karen',
  'sofie', 'sophie', 'sarah', 'sara', 'laura', 'julie', 'marie', 'maria', 'mia', 'nina', 'lotte', 'ines', 'charlotte', 'louise',
  'camille', 'chloe', 'manon', 'lea', 'nathalie', 'isabelle', 'caroline', 'catherine', 'christine', 'sandrine', 'valerie',
  'veronique', 'helene', 'claire', 'elise', 'emilie', 'mary', 'patricia', 'jennifer', 'linda', 'elizabeth', 'susan', 'jessica',
  'karin', 'petra', 'sabine', 'monika', 'ursula', 'andrea', 'stefanie', 'katharina', 'julia', 'hanna', 'hannah', 'lena',
  'carmen', 'lucia', 'elena', 'paola', 'giulia', 'francesca', 'chiara', 'martina', 'silvia', 'tineke', 'griet', 'hilde', 'inge',
  'veerle', 'nele', 'joke', 'marleen', 'martine', 'mieke', 'ingrid', 'greet', 'evelien', 'jolien', 'hanne', 'femke', 'fien',
]);

export type LocalPartClass = 'role' | 'excluded_role' | 'personal' | 'unknown';
export interface LocalPartResult {
  kind: LocalPartClass;
  /** The local part without a "+tag", lower case. */
  base: string;
  /** True only when the base is on the rules' role allowlist (COMPLIANCE_MATRIX 3.1). */
  onRulesAllowlist: boolean;
  /** True when the base is on the rules' excluded list (privacy@, jobs@ ...). */
  onRulesExcluded: boolean;
  reason: string;
}

const ASCII_FOLD: Record<string, string> = { à: 'a', á: 'a', â: 'a', ä: 'a', ã: 'a', å: 'a', ç: 'c', è: 'e', é: 'e', ê: 'e', ë: 'e', ì: 'i', í: 'i', î: 'i', ï: 'i', ñ: 'n', ò: 'o', ó: 'o', ô: 'o', ö: 'o', õ: 'o', ù: 'u', ú: 'u', û: 'u', ü: 'u', ý: 'y', ÿ: 'y', ß: 'ss' };
export function fold(s: string): string {
  return s.toLowerCase().replace(/[àáâäãåçèéêëìíîïñòóôöõùúûüýÿß]/g, (c) => ASCII_FOLD[c] ?? c);
}

const isAlpha = (t: string) => /^[a-z]+$/.test(t);
const COUNTRY_SUFFIX = /^[a-z]{2}$/;

/**
 * Classify the part before "@". `contextWords` are capitalised words found next to the address on the page (e.g.
 * "Dr. Sophie Martens"): a local part made of such a word is a person.
 */
export function classifyLocalPart(local: string, contextWords: ReadonlySet<string> = new Set()): LocalPartResult {
  const base = fold(String(local ?? '').trim()).replace(/\+.*$/, '');
  const onRulesAllowlist = ROLE_ADDRESS_ALLOWLIST.has(base);
  const onRulesExcluded = ROLE_ADDRESS_EXCLUDED.has(base);
  const res = (kind: LocalPartClass, reason: string): LocalPartResult => ({ kind, base, onRulesAllowlist, onRulesExcluded, reason });
  if (!base) return res('unknown', 'empty local part');
  if (onRulesExcluded || EXCLUDED_ROLE_WORDS.has(base)) return res('excluded_role', `"${base}" is a mailbox not meant for business offers`);
  if (ROLE_WORDS.has(base)) return res('role', `"${base}" is a role mailbox`);

  const tokens = base.split(/[._-]+/).filter(Boolean);
  if (tokens.some((t) => EXCLUDED_ROLE_WORDS.has(t))) return res('excluded_role', `contains "${tokens.find((t) => EXCLUDED_ROLE_WORDS.has(t))}", a mailbox not meant for business offers`);
  // info-be, sales.nl, info2: a role word plus a country code or a number.
  if (tokens.length >= 2 && ROLE_WORDS.has(tokens[0]) && tokens.slice(1).every((t) => /^\d+$/.test(t) || COUNTRY_SUFFIX.test(t) || ROLE_WORDS.has(t))) {
    return res('role', `"${base}" is a role mailbox with a suffix`);
  }
  if (/^[a-z]+\d{1,3}$/.test(base) && ROLE_WORDS.has(base.replace(/\d+$/, ''))) return res('role', `"${base}" is a numbered role mailbox`);

  // first.last, j.peeters, jan_peeters, jan-peeters, jan.van.dam
  if (tokens.length >= 2 && tokens.length <= 4 && tokens.every(isAlpha) && !tokens.some((t) => ROLE_WORDS.has(t))) {
    const initial = tokens[0].length === 1;
    if (initial || tokens.every((t) => t.length >= 2)) return res('personal', initial ? `"${base}" looks like an initial and a surname` : `"${base}" looks like a person's name (first.last pattern)`);
  }
  if (isAlpha(base) && (GIVEN_NAMES.has(base) || contextWords.has(base))) {
    return res('personal', contextWords.has(base) ? `"${base}" matches a person's name shown next to the address` : `"${base}" is a common given name`);
  }
  if (tokens.length >= 2 && tokens.some((t) => GIVEN_NAMES.has(t) || contextWords.has(t))) return res('personal', `"${base}" contains a person's name`);
  return res('unknown', `"${base}" is neither a known role mailbox nor clearly a person's name`);
}

/** Capitalised words in a short text (for classifyLocalPart's contextWords), folded to lower case. */
export function nameWords(context: string | null | undefined): Set<string> {
  const out = new Set<string>();
  for (const m of String(context ?? '').match(/\b[A-ZÀ-ÖØ-Ý][a-zà-öø-ÿ]{1,20}\b/g) ?? []) {
    const w = fold(m);
    if (!ROLE_WORDS.has(w) && w.length >= 2) out.add(w);
  }
  return out;
}

/* ------------------------------------------------------------------ free mail */

const FREE_MAIL_EXACT: ReadonlySet<string> = new Set([
  ...COMPLIANCE_RULES.global.freeMailDomainsExamples,
  'msn.com', 'aol.com', 'protonmail.com', 'proton.me', 'pm.me', 'mac.com', 'mail.com', 'gmx.com', 'gmx.at', 'gmx.ch', 'gmx.fr',
  'yandex.com', 'yandex.ru', 'mail.ru', 'zoho.com', 'tutanota.com', 'tuta.io', 'fastmail.com', 'hey.com',
  'scarlet.be', 'voo.be', 'pandora.be', 'belgacom.net', 'online.be', 'base.be', 'telenet.net',
  'ziggo.nl', 'kpnmail.nl', 'kpnplanet.nl', 'home.nl', 'planet.nl', 'xs4all.nl', 'hetnet.nl', 'chello.nl', 'zonnet.nl', 'casema.nl', 'upcmail.nl',
  'wanadoo.fr', 'sfr.fr', 'neuf.fr', 'bbox.fr', 'numericable.fr', 'aliceadsl.fr', 'club-internet.fr',
  'freenet.de', 'arcor.de', 'online.de', 'posteo.de', 'mailbox.org', 'vodafone.de', '1und1.de',
  'libero.it', 'virgilio.it', 'tiscali.it', 'alice.it', 'tin.it', 'fastwebnet.it',
  'terra.es', 'telefonica.net', 'bluewin.ch', 'sunrise.ch', 'pt.lu', 'eircom.net', 'btinternet.com', 'sky.com', 'virginmedia.com',
  'comcast.net', 'verizon.net', 'att.net', 'sbcglobal.net', 'bigpond.com', 'optusnet.com.au', 'xtra.co.nz', 'shaw.ca', 'rogers.com',
]);
/** Providers with many country domains (hotmail.be, yahoo.co.uk, outlook.fr, live.nl, gmx.net ...). */
const FREE_MAIL_BRANDS = /^(hotmail|outlook|live|yahoo|ymail|gmx|googlemail|gmail|icloud|aol|orange|laposte|t-online|web)\./;

export function isFreeMailDomain(domain: string): boolean {
  const d = fold(domain).replace(/\.$/, '');
  if (FREE_MAIL_EXACT.has(d)) return true;
  const reg = registrableDomain(d);
  if (reg && FREE_MAIL_EXACT.has(reg)) return true;
  return FREE_MAIL_BRANDS.test(reg ?? d);
}

export type DomainRelation = 'own' | 'third_party' | 'free_mail';
/** How the address's domain relates to the business's own registrable domain. */
export function domainRelation(emailDomain: string, businessRegistrableDomain: string | null): DomainRelation {
  if (isFreeMailDomain(emailDomain)) return 'free_mail';
  const reg = registrableDomain(emailDomain);
  return reg && businessRegistrableDomain && reg === businessRegistrableDomain.toLowerCase() ? 'own' : 'third_party';
}

/* ------------------------------------------------------------------ refusal statements */

/**
 * "We do not want unsolicited commercial messages" statements (COMPLIANCE_MATRIX 9; CASL/Spam Act/UEMA conspicuous
 * publication). Over-detection is the safe direction: a match blocks outreach to that business.
 */
const REFUSAL_PATTERNS: ReadonlyArray<{ lang: string; re: RegExp }> = [
  { lang: 'en', re: /\bno (?:unsolicited|commercial|marketing|sales|cold)\b[^.!?\n]{0,40}\b(?:e-?mails?|messages?|calls?|offers?|solicitations?|approaches|advertising|outreach)\b/i },
  { lang: 'en', re: /\b(?:do not|don't|please don't|please do not)\s+(?:send|e-?mail|contact)\b[^.!?\n]{0,40}\b(?:unsolicited|commercial|marketing|sales|advertising|promotional|offers?)\b/i },
  { lang: 'en', re: /\b(?:no|not accepting|we do not accept|we don't accept)\s+(?:solicitations?|unsolicited (?:e-?mails?|offers?|proposals?))\b/i },
  { lang: 'en', re: /\bunsolicited (?:commercial |marketing |sales )?(?:e-?mails?|messages?|offers?) (?:are|is|will be) (?:not (?:welcome|accepted|wanted|appreciated)|ignored|unwelcome)\b/i },
  { lang: 'nl', re: /\bgeen (?:ongevraagde |commerciële |commerciele )?(?:reclame|acquisitie|verkoopgesprekken|verkoop-?e-?mails?|commerciële berichten|commerciele berichten|aanbiedingen)(?![a-zà-ÿ])/i },
  { lang: 'nl', re: /\b(?:acquisitie|ongevraagde (?:reclame|e-?mails?|aanbiedingen)) (?:wordt|worden|is|zijn) niet (?:op prijs gesteld|gewenst|toegestaan)(?![a-zà-ÿ])/i },
  { lang: 'nl', re: /\bniet gediend van (?:acquisitie|reclame|ongevraagde)/i },
  { lang: 'fr', re: /\b(?:pas de|aucun|aucune|non au) (?:démarchage|demarchage|prospection|publicité|publicite|sollicitation)s?(?![a-zà-ÿ])/i },
  { lang: 'fr', re: /\b(?:démarchage|demarchage|prospection|sollicitations?) (?:commerciale?s? )?(?:interdite?s?|non (?:sollicitée?s?|souhaitée?s?|désirée?s?|desiree?s?)|refusée?s?)(?![a-zà-ÿ])/i },
  { lang: 'fr', re: /\bmerci de ne pas (?:nous )?(?:démarcher|demarcher|solliciter|envoyer de (?:publicité|publicite|messages? commerciaux))/i },
  { lang: 'de', re: /\bkeine (?:werbung|werbe-?e-?mails?|werbemails?|akquise|kaltakquise|werbeanrufe|angebote)(?![a-zà-ÿ])/i },
  { lang: 'de', re: /\b(?:werbung|akquise|werbe-?e-?mails?) (?:ist |sind )?(?:unerwünscht|unerwuenscht|nicht erwünscht|nicht erwuenscht|untersagt)(?![a-zà-ÿ])/i },
  { lang: 'de', re: /\bwir wünschen keine (?:werbung|akquise|angebote)/i },
  { lang: 'es', re: /\bno (?:deseamos recibir|aceptamos) (?:publicidad|ofertas comerciales|comunicaciones comerciales)(?![a-zà-ÿ])/i },
  { lang: 'es', re: /\b(?:prohibido|no se permite) (?:el )?(?:envío|envio) de (?:publicidad|comunicaciones comerciales)(?![a-zà-ÿ])/i },
  { lang: 'it', re: /\b(?:no|vietat[ao]) (?:pubblicità|pubblicita|proposte commerciali|offerte commerciali)(?![a-zà-ÿ])/i },
  { lang: 'it', re: /\bnon si accettano (?:proposte|offerte|comunicazioni) commerciali\b/i },
];

export interface RefusalMatch { lang: string; excerpt: string }
/** First refusal statement in `text`, with a short excerpt (untrusted: render as text). */
export function findRefusalStatement(text: string | null | undefined): RefusalMatch | null {
  const t = String(text ?? '');
  if (!t) return null;
  for (const p of REFUSAL_PATTERNS) {
    const m = p.re.exec(t);
    if (m) {
      const start = Math.max(0, m.index - 60);
      return { lang: p.lang, excerpt: t.slice(start, m.index + m[0].length + 60).replace(/\s+/g, ' ').trim().slice(0, 240) };
    }
  }
  return null;
}
