/**
 * Shared multilingual vocabulary (English, Dutch, French, German) used to prioritise the crawl,
 * classify pages, and infer what a control or form is for. Pure, no DOM.
 */
import type { ControlPurpose, FormPurpose, PageType } from '../types';

/** Lowercase, strip diacritics, turn URL separators into spaces so \b-style matching works on paths. */
export function fold(input: string): string {
  let s = input;
  try { s = decodeURIComponent(s); } catch { /* keep raw */ }
  return s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/ß/g, 'ss').replace(/[\/_\-.+?=&#:]+/g, ' ').replace(/\s+/g, ' ').trim();
}

const w = (alternatives: string) => new RegExp(`(?:^|[^a-z])(?:${alternatives})(?![a-z])`);

export const TOPIC: Record<'contact' | 'booking' | 'quote' | 'checkout' | 'pricing' | 'services' | 'about' | 'legal', RegExp> = {
  contact: w('contact(?:eer|eren|ez|er)?(?: us| ons)?|kontakt(?:ieren)?|nous contacter|get in touch|reach us|neem contact op|contactformulier|kontaktformular|contactgegevens|bereikbaarheid|locatie|location|find us|anfahrt'),
  booking: w('book(?:ing|ings)?(?: now| online| a table| an appointment)?|reserv(?:e|ation|ations|eer|eren|ering|eringen|er|ieren|ierung)|appointments?|schedule(?: a| an)?(?: call| visit| appointment)?|afspraak(?: maken)?|afspraken|boek(?:en)?(?: nu)?|rendez vous|prendre rdv|rdv|termin(?:e|buchung)?|buchen|buchung|tisch reservieren|tafel reserveren'),
  quote: w('quote|quotes|quotation|estimate|free estimate|offerte(?:s|aanvraag)?|prijsopgave|devis|angebot(?: anfordern| einholen)?|kostenvoranschlag'),
  checkout: w('checkout|check out|cart|basket|shop|store|webshop|winkel|winkelwagen|winkelmand|winkelmandje|afrekenen|kassa|panier|boutique|commande|commander|caisse|warenkorb|kasse|onlineshop'),
  pricing: w('pricing|price|prices|price list|rates|prijs|prijzen|prijslijst|tarief|tarieven|tarif|tarifs|preise|preisliste|menu|menus|menukaart|kaart|speisekarte|la carte|carte'),
  services: w('services?|our services|diensten|dienstverlening|onze diensten|behandelingen|treatments?|aanbod|leistungen|dienstleistungen|prestations|nos services|what we do|specialiteiten'),
  about: w('about(?: us)?|our story|our team|team|over ons|wie zijn wij|over mij|a propos|qui sommes nous|notre histoire|uber uns|ueber uns|das team'),
  legal: w('privacy|privacybeleid|privacyverklaring|terms|conditions|cookies?|cookiebeleid|legal|disclaimer|impressum|datenschutz|agb|mentions legales|algemene voorwaarden|voorwaarden|cgv|cgu|confidentialite'),
};

/** Crawl priority: higher = visit earlier (within the same depth). */
export function linkPriority(href: string, text: string, inNav: boolean): number {
  let path = href;
  try { const u = new URL(href); path = u.pathname + u.search; } catch { /* raw */ }
  const hay = `${fold(path)} | ${fold(text)}`;
  let p = 1;
  if (TOPIC.contact.test(hay) || TOPIC.booking.test(hay) || TOPIC.quote.test(hay)) p = 6;
  else if (TOPIC.pricing.test(hay) || TOPIC.checkout.test(hay)) p = 5;
  else if (TOPIC.services.test(hay)) p = 4;
  else if (TOPIC.about.test(hay)) p = 3;
  else if (TOPIC.legal.test(hay)) p = 0;
  return p + (inNav && p > 0 ? 1 : 0);
}

/** Classify a page from its URL first (most reliable), then title / first heading. */
export function classifyPageType(url: string, hints: { title?: string; h1?: string; isStart?: boolean } = {}): PageType {
  let path = '/';
  try { path = new URL(url).pathname; } catch { /* keep */ }
  if (hints.isStart || /^\/?(index\.(html?|php)|home\/?|start\/?)?$/i.test(path) || /^\/(en|nl|fr|de)(-[a-z]{2})?\/?$/i.test(path)) return 'home';
  const order: Array<[PageType, RegExp]> = [
    ['legal', TOPIC.legal], ['contact', TOPIC.contact], ['booking', TOPIC.booking], ['contact', TOPIC.quote],
    ['checkout', TOPIC.checkout], ['pricing', TOPIC.pricing], ['services', TOPIC.services], ['about', TOPIC.about],
  ];
  // Last path segments are the most specific: test them first, then the whole path, then the title.
  const segs = path.split('/').filter(Boolean);
  const candidates = [fold(segs[segs.length - 1] ?? ''), fold(path), fold(hints.h1 ?? ''), fold(hints.title ?? '')];
  for (const hay of candidates) {
    if (!hay) continue;
    for (const [type, re] of order) if (re.test(hay)) return type;
  }
  return 'other';
}

const CONTROL: Array<[ControlPurpose, RegExp]> = [
  ['call', w('call(?: us| now| today)?|bel(?: ons| nu| direct)?|bellen|telefoneer|appeler|appelez(?: nous)?|anrufen|ruf(?:en)?(?: sie)? (?:uns )?an|jetzt anrufen')],
  ['booking', TOPIC.booking],
  ['quote', TOPIC.quote],
  ['checkout', w('buy(?: now)?|order(?: now| online)?|checkout|check out|add to (?:cart|basket|bag)|shop now|purchase|pay(?: now)?|koop(?: nu)?|kopen|bestel(?: nu| online)?|bestellen|afrekenen|in winkelwagen|in winkelmand|naar de kassa|acheter|commander|ajouter au panier|payer|kaufen|jetzt kaufen|in den warenkorb|zur kasse|bezahlen')],
  ['contact', w('contact(?:eer|eren|ez|er)?(?: us| ons)?|kontakt(?:ieren)?(?: sie uns)?|nous contacter|get in touch|neem contact op|send (?:us )?(?:a )?message|stuur (?:ons )?(?:een )?bericht|envoyer un message|ecrivez nous|schreiben sie uns|nachricht senden|enquire|enquiry|inquiry|get started|request (?:a )?(?:call|callback|info)|bel me terug')],
  ['menu', w('menu|menus|menukaart|speisekarte|la carte|navigation|navigatie|toggle navigation|hamburger')],
];

export function inferControlPurpose(input: { text: string; href: string | null; ariaLabel?: string | null; title?: string | null }): ControlPurpose {
  const href = (input.href ?? '').trim().toLowerCase();
  if (href.startsWith('tel:')) return 'call';
  if (href.startsWith('mailto:')) return 'email';
  if (/^(https?:)?\/\/(wa\.me|api\.whatsapp\.com)\//.test(href)) return 'contact';
  const label = fold(`${input.text} ${input.ariaLabel ?? ''} ${input.title ?? ''}`).slice(0, 200);
  for (const [purpose, re] of CONTROL) if (re.test(label)) return purpose;
  if (href && !href.startsWith('#') && !href.startsWith('javascript:')) {
    let path = href;
    try { const u = new URL(href); path = u.pathname; } catch { /* raw */ }
    const hay = fold(path);
    if (hay) for (const [purpose, re] of CONTROL) if (purpose !== 'call' && purpose !== 'menu' && re.test(hay)) return purpose;
  }
  return 'other';
}

export interface FormSignals {
  fields: Array<{ name: string | null; type: string; label: string | null }>;
  submitText: string | null; heading: string | null; action: string | null; idClass: string; role: string | null;
}

export function inferFormPurpose(f: FormSignals): FormPurpose {
  const types = f.fields.map((x) => x.type.toLowerCase());
  const fieldText = fold(f.fields.map((x) => `${x.name ?? ''} ${x.label ?? ''}`).join(' '));
  const ctx = fold(`${f.submitText ?? ''} ${f.heading ?? ''} ${f.idClass}`);
  let actionPath = f.action ?? '';
  try { actionPath = new URL(actionPath).pathname; } catch { /* raw */ }
  const all = `${fieldText} | ${ctx} | ${fold(actionPath)}`;
  const visible = f.fields.length;

  if (types.includes('password')) return /(?:^|[^a-z])(card|cvv|cvc|billing|payment)(?![a-z])/.test(all) ? 'checkout' : 'login';
  if (f.role === 'search' || types.includes('search') || (visible <= 2 && w('search|zoek|zoeken|recherche|rechercher|suche|suchen|q|s|query').test(`${fieldText} | ${ctx}`))) return 'search';
  if (w('card ?number|kaartnummer|cvv|cvc|billing|shipping|payment|betaling|betalen|afrekenen|checkout|paiement|livraison|zahlung|lieferadresse|kasse|place order|bestelling plaatsen').test(all)) return 'checkout';
  const hasMessage = types.includes('textarea');
  const newsletter = w('newsletter|nieuwsbrief|subscribe|inschrijven|abonneer|abonner|s inscrire|infolettre|abonnieren|anmelden zum newsletter|mailing ?list|sign up for').test(all);
  if (newsletter && !hasMessage && visible <= 3) return 'newsletter';
  if (TOPIC.quote.test(all)) return 'quote';
  const hasDate = types.some((t) => t === 'date' || t === 'time' || t === 'datetime-local') || w('date|datum|time|tijd|tijdstip|heure|uhrzeit|guests|personen|personnes|party size|aantal personen').test(fieldText);
  if (TOPIC.booking.test(all) && (hasDate || TOPIC.booking.test(ctx))) return 'booking';
  if (hasDate && TOPIC.booking.test(all)) return 'booking';
  if (hasMessage || TOPIC.contact.test(all) || w('message|bericht|nachricht|vraag|question|opmerking|comment|commentaire|anfrage').test(all)) return 'contact';
  if (visible <= 2 && types.includes('email') && !hasMessage) return 'newsletter';
  return 'unknown';
}

/** Third-party form / booking widgets recognised by iframe (or script) host. */
export const EMBED_PROVIDERS: Array<{ name: string; host: RegExp; purpose: FormPurpose }> = [
  { name: 'Calendly', host: /(^|\.)calendly\.com$/, purpose: 'booking' },
  { name: 'Typeform', host: /(^|\.)typeform\.com$/, purpose: 'contact' },
  { name: 'HubSpot', host: /(^|\.)(hsforms\.(com|net)|hubspot\.com|hs-sites\.com|hubspotpagebuilder\.com)$/, purpose: 'contact' },
  { name: 'HubSpot Meetings', host: /(^|\.)meetings\.hubspot\.com$/, purpose: 'booking' },
  { name: 'Google Forms', host: /^docs\.google\.com$/, purpose: 'contact' },
  { name: 'Tally', host: /(^|\.)tally\.so$/, purpose: 'contact' },
  { name: 'Jotform', host: /(^|\.)jotform\.com$/, purpose: 'contact' },
  { name: 'OpenTable', host: /(^|\.)opentable\.(com|co\.uk|de|nl|fr)$/, purpose: 'booking' },
  { name: 'Booksy', host: /(^|\.)booksy\.com$/, purpose: 'booking' },
  { name: 'SimplyBook', host: /(^|\.)simplybook\.(me|it|asia|net)$/, purpose: 'booking' },
  { name: 'Acuity Scheduling', host: /(^|\.)(acuityscheduling\.com|as\.me)$/, purpose: 'booking' },
  { name: 'Treatwell', host: /(^|\.)treatwell\.(com|nl|be|de|fr|co\.uk)$/, purpose: 'booking' },
  { name: 'Resengo', host: /(^|\.)resengo\.com$/, purpose: 'booking' },
  { name: 'TheFork', host: /(^|\.)(thefork|lafourchette)\.(com|fr|be|nl)$/, purpose: 'booking' },
  { name: 'Zenchef', host: /(^|\.)zenchef\.com$/, purpose: 'booking' },
  { name: 'Formitable', host: /(^|\.)formitable\.com$/, purpose: 'booking' },
  { name: 'Mailchimp', host: /(^|\.)list-manage\.com$/, purpose: 'newsletter' },
];

export function detectEmbedProvider(src: string): { name: string; purpose: FormPurpose } | null {
  let u: URL;
  try { u = new URL(src); } catch { return null; }
  const host = u.hostname.toLowerCase();
  for (const p of EMBED_PROVIDERS) {
    if (!p.host.test(host)) continue;
    if (p.name === 'Google Forms' && !u.pathname.startsWith('/forms')) continue;
    if (p.name === 'HubSpot' && host === 'meetings.hubspot.com') continue;
    return { name: p.name, purpose: p.purpose };
  }
  return null;
}
