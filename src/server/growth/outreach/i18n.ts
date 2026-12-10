/**
 * Deterministic outreach wording in EN, NL, FR and DE (no AI). Every sentence follows the wording standard of
 * docs/SALES_PLAYBOOK.md section 4: say what was observed, on which page, in which view; no numbers that are not in
 * the stored evidence; no "broken", "unprofessional", "insecure", "compliant", no loss estimates, no urgency.
 *
 * Placeholders are filled by code from VERIFIED facts only (src/server/growth/outreach/facts.ts). Site-provided
 * strings (link text, button labels) are quoted only after sanitising (quoteSiteText); otherwise a generic
 * description is used.
 *
 * NOTE: the Dutch, French and German texts were written by an engineer, not a native-speaker copywriter. They must be
 * reviewed by a native speaker before the first real send (playbook 5.1 says the same of its own templates).
 */
import type { Language } from '../types';

export type Viewport = 'mobile' | 'desktop' | 'both' | null;

/** Per-finding parameters (all from stored evidence). */
export interface PhraseParams {
  page: string;          // page path as shown to the reader, e.g. "/contact" or "the home page" (already localised)
  label: string | null;  // sanitised quote of the link/button/image text, or null
  status: number | null; // HTTP status from evidence
  view: Viewport;
}

interface FindingPhrases {
  /** Short subject fragment (no numbers). */
  short: (p: PhraseParams) => string;
  /** One sentence: what we observed. */
  observed: (p: PhraseParams) => string;
  /** One sentence: why it matters to a customer (no numbers, no loss estimates). */
  why: string;
}

const q = (lang: Language, s: string): string => (lang === 'fr' ? `« ${s} »` : lang === 'de' ? `„${s}“` : `'${s}'`);

export const HOME_PAGE: Record<Language, string> = { en: 'your home page', nl: 'uw startpagina', fr: 'votre page d\'accueil', de: 'Ihrer Startseite' };
export const SOME_PAGE: Record<Language, string> = { en: 'one of your pages', nl: 'een van uw pagina\'s', fr: 'l\'une de vos pages', de: 'einer Ihrer Seiten' };
export const PAGE_PREFIX: Record<Language, (path: string) => string> = {
  en: (p) => `the page ${p}`, nl: (p) => `de pagina ${p}`, fr: (p) => `la page ${p}`, de: (p) => `der Seite ${p}`,
};
const ON: Record<Language, string> = { en: 'On', nl: 'Op', fr: 'Sur', de: 'Auf' };
const VIEW: Record<Language, Record<'mobile' | 'desktop' | 'both', string>> = {
  en: { mobile: 'on a phone-size screen', desktop: 'on a computer screen', both: 'on phone and computer screens' },
  nl: { mobile: 'op een gsm-scherm', desktop: 'op een computerscherm', both: 'op gsm- en computerschermen' },
  fr: { mobile: 'sur un écran de téléphone', desktop: 'sur un écran d\'ordinateur', both: 'sur téléphone et sur ordinateur' },
  de: { mobile: 'auf einem Smartphone-Bildschirm', desktop: 'auf einem Computerbildschirm', both: 'auf Smartphone- und Computerbildschirmen' },
};
const view = (lang: Language, v: Viewport): string => (v ? ` ${VIEW[lang][v]}` : '');
const cap = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1);

type PhraseTable = Partial<Record<string, FindingPhrases>>;

const EN: PhraseTable = {
  'links.internal_broken': {
    short: (p) => (p.label ? `the link ${q('en', p.label)} leads nowhere` : 'a link leads to a missing page'),
    observed: (p) => `On ${p.page}, the link ${p.label ? q('en', p.label) + ' ' : ''}leads to a page that does not exist${p.status ? ` (the server answers ${p.status})` : ''}.`,
    why: 'A visitor who clicks it reaches a dead end instead of the information they were looking for.',
  },
  'mobile.cta_obstructed': {
    short: (p) => (p.label ? `${q('en', p.label)} is covered on phones` : 'a button is covered on phones'),
    observed: (p) => `On ${p.page}, ${p.label ? `the ${q('en', p.label)} button` : 'a main button'} is covered by another element${view('en', p.view ?? 'mobile')}.`,
    why: 'A customer who wants to act on it cannot easily tap it.',
  },
  'layout.cta_obstructed': {
    short: (p) => (p.label ? `${q('en', p.label)} is covered` : 'a button is covered'),
    observed: (p) => `On ${p.page}, ${p.label ? `the ${q('en', p.label)} button` : 'a main button'} is covered by another element${view('en', p.view)}.`,
    why: 'A customer who wants to act on it cannot easily click it.',
  },
  'images.broken': {
    short: () => 'an image does not display',
    observed: (p) => `On ${p.page}, ${p.label ? `the image ${q('en', p.label)}` : 'an image'} does not display${p.status ? ` (the server answers ${p.status})` : ''}.`,
    why: 'Visitors see an empty space where you meant to show something.',
  },
  'journeys.contact_reachable': {
    short: () => 'the contact page is hard to reach',
    observed: (p) => `Starting from ${p.page}, we could not reach a working contact page the way a visitor would${view('en', p.view)}.`,
    why: 'A customer who wants to get in touch may give up before finding how.',
  },
  'journeys.primary_cta_works': {
    short: (p) => (p.label ? `${q('en', p.label)} does not lead anywhere` : 'a main button does not work'),
    observed: (p) => `On ${p.page}, ${p.label ? `the ${q('en', p.label)} button` : 'a main button'} did not lead to a working page in our test${view('en', p.view)}.`,
    why: 'This is the step where a customer tries to book, buy or ask, and it stops there.',
  },
  'journeys.form_integrity': {
    short: () => 'a form looks incomplete',
    observed: (p) => `On ${p.page}, a form is missing parts a visitor needs to send it (we did not submit it).`,
    why: 'Customers who fill it in may not be able to reach you.',
  },
  'links.contact_links_valid': {
    short: () => 'a phone or email link does not work',
    observed: (p) => `On ${p.page}, a phone or email link is not set up in a way that phones and mail programs can use.`,
    why: 'A customer who taps it to call or write to you gets nothing.',
  },
  'links.dead_controls': {
    short: () => 'a button does nothing',
    observed: (p) => `On ${p.page}, ${p.label ? `the control ${q('en', p.label)}` : 'a button'} does not do anything when used${view('en', p.view)}.`,
    why: 'Visitors expect it to work and may think the site has stopped responding.',
  },
  'availability.pages_load': {
    short: () => 'a page does not load',
    observed: (p) => `${cap(p.page)} did not load${p.status ? ` (the server answered ${p.status})` : ''} in our visits.`,
    why: 'Anyone who arrives there from a search or a link sees an error instead of your content.',
  },
  'availability.https': {
    short: () => 'the secure (https) version has a problem',
    observed: () => 'Your site does not open correctly over a secure https connection.',
    why: 'Browsers show warnings on such pages, which makes some visitors leave.',
  },
  'mobile.viewport_meta': {
    short: () => 'a page is not set up for phone screens',
    observed: (p) => `${cap(p.page)} is not set up to fit phone screens, so phones show a shrunken desktop version.`,
    why: 'Visitors on a phone have to zoom and scroll sideways to read it.',
  },
  'mobile.horizontal_overflow': {
    short: () => 'content runs off the screen on phones',
    observed: (p) => `On ${p.page}, part of the content runs off the side of the screen${view('en', p.view ?? 'mobile')}.`,
    why: 'Visitors on a phone have to scroll sideways and may miss information.',
  },
  'errors.visible_error_text': {
    short: () => 'an error message is visible',
    observed: (p) => `On ${p.page}, visitors can see a technical error message in the page.`,
    why: 'It makes the page look unfinished to a customer.',
  },
  'errors.mixed_content': {
    short: () => 'a secure page loads insecure files',
    observed: (p) => `On ${p.page}, the secure page loads some files over an insecure connection.`,
    why: 'Browsers may block those files or warn visitors.',
  },
  'consistency.phone': {
    short: () => 'different phone numbers on your pages',
    observed: () => 'Your pages show more than one phone number for what looks like the same contact. Please check which one is current.',
    why: 'A customer may call a number that is no longer used.',
  },
  'consistency.opening_hours': {
    short: () => 'different opening hours on your pages',
    observed: () => 'Your pages show different opening hours. Please check which ones are current.',
    why: 'A customer may arrive or call when you are closed.',
  },
  'consistency.prices': {
    short: () => 'different prices on your pages',
    observed: () => 'Your pages show different prices for what looks like the same item. Please check which one is current.',
    why: 'Customers may be unsure what they will pay.',
  },
  'consistency.email': {
    short: () => 'different email addresses on your pages',
    observed: () => 'Your pages show more than one email address for what looks like the same contact. Please check which one is current.',
    why: 'A customer may write to an address nobody reads.',
  },
  'consistency.address': {
    short: () => 'different addresses on your pages',
    observed: () => 'Your pages show different street addresses. Please check which one is current.',
    why: 'A customer may go to the wrong place.',
  },
};

const NL: PhraseTable = {
  'links.internal_broken': {
    short: (p) => (p.label ? `de link ${q('nl', p.label)} leidt nergens heen` : 'een link leidt naar een ontbrekende pagina'),
    observed: (p) => `Op ${p.page} leidt de link ${p.label ? q('nl', p.label) + ' ' : ''}naar een pagina die niet bestaat${p.status ? ` (de server antwoordt ${p.status})` : ''}.`,
    why: 'Een bezoeker die erop klikt, loopt vast in plaats van de informatie te vinden die hij zocht.',
  },
  'mobile.cta_obstructed': {
    short: (p) => (p.label ? `${q('nl', p.label)} is bedekt op gsm` : 'een knop is bedekt op gsm'),
    observed: (p) => `Op ${p.page} wordt ${p.label ? `de knop ${q('nl', p.label)}` : 'een hoofdknop'} bedekt door een ander element${view('nl', p.view ?? 'mobile')}.`,
    why: 'Een klant die erop wil tikken, kan dat niet goed.',
  },
  'layout.cta_obstructed': {
    short: (p) => (p.label ? `${q('nl', p.label)} is bedekt` : 'een knop is bedekt'),
    observed: (p) => `Op ${p.page} wordt ${p.label ? `de knop ${q('nl', p.label)}` : 'een hoofdknop'} bedekt door een ander element${view('nl', p.view)}.`,
    why: 'Een klant die erop wil klikken, kan dat niet goed.',
  },
  'images.broken': {
    short: () => 'een afbeelding wordt niet getoond',
    observed: (p) => `Op ${p.page} wordt ${p.label ? `de afbeelding ${q('nl', p.label)}` : 'een afbeelding'} niet getoond${p.status ? ` (de server antwoordt ${p.status})` : ''}.`,
    why: 'Bezoekers zien een lege plek waar u iets wilde tonen.',
  },
  'journeys.contact_reachable': {
    short: () => 'de contactpagina is moeilijk te bereiken',
    observed: (p) => `Vanaf ${p.page} konden we, zoals een bezoeker, geen werkende contactpagina bereiken${view('nl', p.view)}.`,
    why: 'Een klant die contact wil opnemen, kan afhaken voor hij weet hoe.',
  },
  'journeys.primary_cta_works': {
    short: (p) => (p.label ? `${q('nl', p.label)} leidt nergens heen` : 'een hoofdknop werkt niet'),
    observed: (p) => `Op ${p.page} leidde ${p.label ? `de knop ${q('nl', p.label)}` : 'een hoofdknop'} in onze test niet naar een werkende pagina${view('nl', p.view)}.`,
    why: 'Dat is net de stap waar een klant wil boeken, kopen of iets vragen.',
  },
  'journeys.form_integrity': {
    short: () => 'een formulier lijkt onvolledig',
    observed: (p) => `Op ${p.page} mist een formulier onderdelen die een bezoeker nodig heeft om het te versturen (wij hebben het niet verstuurd).`,
    why: 'Klanten die het invullen, bereiken u misschien niet.',
  },
  'links.contact_links_valid': {
    short: () => 'een telefoon- of e-maillink werkt niet',
    observed: (p) => `Op ${p.page} is een telefoon- of e-maillink niet zo ingesteld dat gsm's en mailprogramma's hem kunnen gebruiken.`,
    why: 'Een klant die erop tikt om te bellen of te mailen, krijgt niets.',
  },
  'links.dead_controls': {
    short: () => 'een knop doet niets',
    observed: (p) => `Op ${p.page} doet ${p.label ? `het element ${q('nl', p.label)}` : 'een knop'} niets wanneer men het gebruikt${view('nl', p.view)}.`,
    why: 'Bezoekers verwachten dat het werkt en denken misschien dat de site hapert.',
  },
  'availability.pages_load': {
    short: () => 'een pagina laadt niet',
    observed: (p) => `${cap(p.page)} laadde niet bij onze bezoeken${p.status ? ` (de server antwoordde ${p.status})` : ''}.`,
    why: 'Wie daar via een zoekmachine of link terechtkomt, ziet een fout in plaats van uw inhoud.',
  },
  'availability.https': {
    short: () => 'de beveiligde (https) versie heeft een probleem',
    observed: () => 'Uw site opent niet correct via een beveiligde https-verbinding.',
    why: 'Browsers tonen dan waarschuwingen, waardoor sommige bezoekers vertrekken.',
  },
  'mobile.viewport_meta': {
    short: () => 'een pagina is niet ingesteld voor gsm-schermen',
    observed: (p) => `${cap(p.page)} is niet ingesteld voor gsm-schermen, waardoor gsm's een verkleinde computerversie tonen.`,
    why: 'Bezoekers op een gsm moeten inzoomen en zijwaarts scrollen.',
  },
  'mobile.horizontal_overflow': {
    short: () => 'inhoud valt van het scherm op gsm',
    observed: (p) => `Op ${p.page} valt een deel van de inhoud buiten het scherm${view('nl', p.view ?? 'mobile')}.`,
    why: 'Bezoekers op een gsm moeten zijwaarts scrollen en missen mogelijk informatie.',
  },
  'errors.visible_error_text': {
    short: () => 'er staat een foutmelding zichtbaar',
    observed: (p) => `Op ${p.page} zien bezoekers een technische foutmelding in de pagina.`,
    why: 'Daardoor lijkt de pagina voor een klant onaf.',
  },
  'errors.mixed_content': {
    short: () => 'een beveiligde pagina laadt onbeveiligde bestanden',
    observed: (p) => `Op ${p.page} laadt de beveiligde pagina sommige bestanden via een onbeveiligde verbinding.`,
    why: 'Browsers kunnen die bestanden blokkeren of bezoekers waarschuwen.',
  },
  'consistency.phone': {
    short: () => 'verschillende telefoonnummers op uw pagina\'s',
    observed: () => 'Uw pagina\'s tonen meer dan één telefoonnummer voor wat hetzelfde contact lijkt. Kijkt u even na welk nummer actueel is?',
    why: 'Een klant belt misschien een nummer dat niet meer gebruikt wordt.',
  },
  'consistency.opening_hours': {
    short: () => 'verschillende openingsuren op uw pagina\'s',
    observed: () => 'Uw pagina\'s tonen verschillende openingsuren. Kijkt u even na welke actueel zijn?',
    why: 'Een klant komt of belt misschien wanneer u gesloten bent.',
  },
  'consistency.prices': {
    short: () => 'verschillende prijzen op uw pagina\'s',
    observed: () => 'Uw pagina\'s tonen verschillende prijzen voor wat hetzelfde lijkt. Kijkt u even na welke actueel is?',
    why: 'Klanten weten dan niet goed wat ze zullen betalen.',
  },
  'consistency.email': {
    short: () => 'verschillende e-mailadressen op uw pagina\'s',
    observed: () => 'Uw pagina\'s tonen meer dan één e-mailadres voor wat hetzelfde contact lijkt. Kijkt u even na welk adres actueel is?',
    why: 'Een klant schrijft misschien naar een adres dat niemand leest.',
  },
  'consistency.address': {
    short: () => 'verschillende adressen op uw pagina\'s',
    observed: () => 'Uw pagina\'s tonen verschillende adressen. Kijkt u even na welk adres actueel is?',
    why: 'Een klant gaat misschien naar de verkeerde plek.',
  },
};

const FR: PhraseTable = {
  'links.internal_broken': {
    short: (p) => (p.label ? `le lien ${q('fr', p.label)} ne mène nulle part` : 'un lien mène à une page absente'),
    observed: (p) => `Sur ${p.page}, le lien ${p.label ? q('fr', p.label) + ' ' : ''}mène à une page qui n'existe pas${p.status ? ` (le serveur répond ${p.status})` : ''}.`,
    why: 'Un visiteur qui clique arrive dans une impasse au lieu de trouver l\'information cherchée.',
  },
  'mobile.cta_obstructed': {
    short: (p) => (p.label ? `${q('fr', p.label)} est masqué sur mobile` : 'un bouton est masqué sur mobile'),
    observed: (p) => `Sur ${p.page}, ${p.label ? `le bouton ${q('fr', p.label)}` : 'un bouton principal'} est recouvert par un autre élément${view('fr', p.view ?? 'mobile')}.`,
    why: 'Un client qui veut l\'utiliser ne peut pas facilement appuyer dessus.',
  },
  'layout.cta_obstructed': {
    short: (p) => (p.label ? `${q('fr', p.label)} est masqué` : 'un bouton est masqué'),
    observed: (p) => `Sur ${p.page}, ${p.label ? `le bouton ${q('fr', p.label)}` : 'un bouton principal'} est recouvert par un autre élément${view('fr', p.view)}.`,
    why: 'Un client qui veut l\'utiliser ne peut pas facilement cliquer dessus.',
  },
  'images.broken': {
    short: () => 'une image ne s\'affiche pas',
    observed: (p) => `Sur ${p.page}, ${p.label ? `l'image ${q('fr', p.label)}` : 'une image'} ne s'affiche pas${p.status ? ` (le serveur répond ${p.status})` : ''}.`,
    why: 'Les visiteurs voient un espace vide là où vous vouliez montrer quelque chose.',
  },
  'journeys.contact_reachable': {
    short: () => 'la page de contact est difficile à atteindre',
    observed: (p) => `Depuis ${p.page}, nous n'avons pas pu atteindre une page de contact fonctionnelle comme le ferait un visiteur${view('fr', p.view)}.`,
    why: 'Un client qui veut vous joindre risque d\'abandonner avant de trouver comment.',
  },
  'journeys.primary_cta_works': {
    short: (p) => (p.label ? `${q('fr', p.label)} ne mène nulle part` : 'un bouton principal ne fonctionne pas'),
    observed: (p) => `Sur ${p.page}, ${p.label ? `le bouton ${q('fr', p.label)}` : 'un bouton principal'} n'a pas mené à une page fonctionnelle lors de notre test${view('fr', p.view)}.`,
    why: 'C\'est justement l\'étape où un client veut réserver, acheter ou poser une question.',
  },
  'journeys.form_integrity': {
    short: () => 'un formulaire semble incomplet',
    observed: (p) => `Sur ${p.page}, il manque à un formulaire des éléments nécessaires pour l'envoyer (nous ne l'avons pas envoyé).`,
    why: 'Les clients qui le remplissent ne pourront peut-être pas vous joindre.',
  },
  'links.contact_links_valid': {
    short: () => 'un lien de téléphone ou d\'e-mail ne fonctionne pas',
    observed: (p) => `Sur ${p.page}, un lien de téléphone ou d'e-mail n'est pas configuré de façon utilisable par les téléphones et les logiciels de messagerie.`,
    why: 'Un client qui appuie dessus pour appeler ou écrire n\'obtient rien.',
  },
  'links.dead_controls': {
    short: () => 'un bouton ne fait rien',
    observed: (p) => `Sur ${p.page}, ${p.label ? `l'élément ${q('fr', p.label)}` : 'un bouton'} ne fait rien quand on l'utilise${view('fr', p.view)}.`,
    why: 'Les visiteurs s\'attendent à ce qu\'il fonctionne et peuvent croire que le site ne répond plus.',
  },
  'availability.pages_load': {
    short: () => 'une page ne se charge pas',
    observed: (p) => `${cap(p.page)} ne s'est pas chargée lors de nos visites${p.status ? ` (le serveur a répondu ${p.status})` : ''}.`,
    why: 'Quiconque y arrive depuis un moteur de recherche ou un lien voit une erreur au lieu de votre contenu.',
  },
  'availability.https': {
    short: () => 'la version sécurisée (https) pose problème',
    observed: () => 'Votre site ne s\'ouvre pas correctement via une connexion https sécurisée.',
    why: 'Les navigateurs affichent alors des avertissements, ce qui fait partir certains visiteurs.',
  },
  'mobile.viewport_meta': {
    short: () => 'une page n\'est pas adaptée aux téléphones',
    observed: (p) => `${cap(p.page)} n'est pas configurée pour les écrans de téléphone, qui affichent donc une version d'ordinateur réduite.`,
    why: 'Les visiteurs sur téléphone doivent zoomer et faire défiler latéralement.',
  },
  'mobile.horizontal_overflow': {
    short: () => 'le contenu dépasse de l\'écran sur mobile',
    observed: (p) => `Sur ${p.page}, une partie du contenu dépasse du bord de l'écran${view('fr', p.view ?? 'mobile')}.`,
    why: 'Les visiteurs sur téléphone doivent faire défiler latéralement et peuvent manquer des informations.',
  },
  'errors.visible_error_text': {
    short: () => 'un message d\'erreur est visible',
    observed: (p) => `Sur ${p.page}, les visiteurs voient un message d'erreur technique dans la page.`,
    why: 'La page paraît inachevée aux yeux d\'un client.',
  },
  'errors.mixed_content': {
    short: () => 'une page sécurisée charge des fichiers non sécurisés',
    observed: (p) => `Sur ${p.page}, la page sécurisée charge certains fichiers via une connexion non sécurisée.`,
    why: 'Les navigateurs peuvent bloquer ces fichiers ou avertir les visiteurs.',
  },
  'consistency.phone': {
    short: () => 'des numéros de téléphone différents sur vos pages',
    observed: () => 'Vos pages affichent plus d\'un numéro de téléphone pour ce qui semble être le même contact. Pourriez-vous vérifier lequel est à jour ?',
    why: 'Un client risque d\'appeler un numéro qui n\'est plus utilisé.',
  },
  'consistency.opening_hours': {
    short: () => 'des horaires différents sur vos pages',
    observed: () => 'Vos pages affichent des horaires d\'ouverture différents. Pourriez-vous vérifier lesquels sont à jour ?',
    why: 'Un client risque de venir ou d\'appeler quand vous êtes fermé.',
  },
  'consistency.prices': {
    short: () => 'des prix différents sur vos pages',
    observed: () => 'Vos pages affichent des prix différents pour ce qui semble être le même article. Pourriez-vous vérifier lequel est à jour ?',
    why: 'Les clients ne savent pas bien ce qu\'ils vont payer.',
  },
  'consistency.email': {
    short: () => 'des adresses e-mail différentes sur vos pages',
    observed: () => 'Vos pages affichent plus d\'une adresse e-mail pour ce qui semble être le même contact. Pourriez-vous vérifier laquelle est à jour ?',
    why: 'Un client risque d\'écrire à une adresse que personne ne lit.',
  },
  'consistency.address': {
    short: () => 'des adresses différentes sur vos pages',
    observed: () => 'Vos pages affichent des adresses différentes. Pourriez-vous vérifier laquelle est à jour ?',
    why: 'Un client risque de se rendre au mauvais endroit.',
  },
};

const DE: PhraseTable = {
  'links.internal_broken': {
    short: (p) => (p.label ? `der Link ${q('de', p.label)} führt ins Leere` : 'ein Link führt zu einer fehlenden Seite'),
    observed: (p) => `Auf ${p.page} führt der Link ${p.label ? q('de', p.label) + ' ' : ''}zu einer Seite, die nicht existiert${p.status ? ` (der Server antwortet ${p.status})` : ''}.`,
    why: 'Wer darauf klickt, landet in einer Sackgasse statt bei der gesuchten Information.',
  },
  'mobile.cta_obstructed': {
    short: (p) => (p.label ? `${q('de', p.label)} ist auf dem Smartphone verdeckt` : 'eine Schaltfläche ist auf dem Smartphone verdeckt'),
    observed: (p) => `Auf ${p.page} wird ${p.label ? `die Schaltfläche ${q('de', p.label)}` : 'eine Hauptschaltfläche'} von einem anderen Element verdeckt${view('de', p.view ?? 'mobile')}.`,
    why: 'Wer sie nutzen möchte, kann sie nicht gut antippen.',
  },
  'layout.cta_obstructed': {
    short: (p) => (p.label ? `${q('de', p.label)} ist verdeckt` : 'eine Schaltfläche ist verdeckt'),
    observed: (p) => `Auf ${p.page} wird ${p.label ? `die Schaltfläche ${q('de', p.label)}` : 'eine Hauptschaltfläche'} von einem anderen Element verdeckt${view('de', p.view)}.`,
    why: 'Wer sie nutzen möchte, kann sie nicht gut anklicken.',
  },
  'images.broken': {
    short: () => 'ein Bild wird nicht angezeigt',
    observed: (p) => `Auf ${p.page} wird ${p.label ? `das Bild ${q('de', p.label)}` : 'ein Bild'} nicht angezeigt${p.status ? ` (der Server antwortet ${p.status})` : ''}.`,
    why: 'Besucher sehen eine leere Stelle, wo Sie etwas zeigen wollten.',
  },
  'journeys.contact_reachable': {
    short: () => 'die Kontaktseite ist schwer erreichbar',
    observed: (p) => `Von ${p.page} aus konnten wir, wie ein Besucher, keine funktionierende Kontaktseite erreichen${view('de', p.view)}.`,
    why: 'Wer Kontakt aufnehmen möchte, gibt vielleicht auf, bevor er weiß, wie.',
  },
  'journeys.primary_cta_works': {
    short: (p) => (p.label ? `${q('de', p.label)} führt nirgendwohin` : 'eine Hauptschaltfläche funktioniert nicht'),
    observed: (p) => `Auf ${p.page} führte ${p.label ? `die Schaltfläche ${q('de', p.label)}` : 'eine Hauptschaltfläche'} in unserem Test nicht zu einer funktionierenden Seite${view('de', p.view)}.`,
    why: 'Genau an dieser Stelle möchte ein Kunde buchen, kaufen oder etwas fragen.',
  },
  'journeys.form_integrity': {
    short: () => 'ein Formular wirkt unvollständig',
    observed: (p) => `Auf ${p.page} fehlen einem Formular Teile, die ein Besucher zum Absenden braucht (wir haben es nicht abgeschickt).`,
    why: 'Kunden, die es ausfüllen, erreichen Sie möglicherweise nicht.',
  },
  'links.contact_links_valid': {
    short: () => 'ein Telefon- oder E-Mail-Link funktioniert nicht',
    observed: (p) => `Auf ${p.page} ist ein Telefon- oder E-Mail-Link nicht so eingerichtet, dass Smartphones und Mailprogramme ihn nutzen können.`,
    why: 'Wer darauf tippt, um anzurufen oder zu schreiben, erreicht nichts.',
  },
  'links.dead_controls': {
    short: () => 'eine Schaltfläche reagiert nicht',
    observed: (p) => `Auf ${p.page} reagiert ${p.label ? `das Element ${q('de', p.label)}` : 'eine Schaltfläche'} nicht, wenn man es benutzt${view('de', p.view)}.`,
    why: 'Besucher erwarten, dass es funktioniert, und denken vielleicht, die Seite hängt.',
  },
  'availability.pages_load': {
    short: () => 'eine Seite lädt nicht',
    observed: (p) => `${cap(p.page)} wurde bei unseren Besuchen nicht geladen${p.status ? ` (der Server antwortete ${p.status})` : ''}.`,
    why: 'Wer über eine Suche oder einen Link dorthin kommt, sieht einen Fehler statt Ihrer Inhalte.',
  },
  'availability.https': {
    short: () => 'die sichere (https) Version hat ein Problem',
    observed: () => 'Ihre Website öffnet sich über eine sichere https-Verbindung nicht korrekt.',
    why: 'Browser zeigen dann Warnungen, und manche Besucher gehen wieder.',
  },
  'mobile.viewport_meta': {
    short: () => 'eine Seite ist nicht für Smartphones eingerichtet',
    observed: (p) => `${cap(p.page)} ist nicht für Smartphone-Bildschirme eingerichtet, daher zeigen Smartphones eine verkleinerte Desktop-Version.`,
    why: 'Besucher am Smartphone müssen zoomen und seitlich scrollen.',
  },
  'mobile.horizontal_overflow': {
    short: () => 'Inhalte ragen auf dem Smartphone über den Rand',
    observed: (p) => `Auf ${p.page} ragt ein Teil des Inhalts über den Bildschirmrand hinaus${view('de', p.view ?? 'mobile')}.`,
    why: 'Besucher am Smartphone müssen seitlich scrollen und übersehen womöglich Informationen.',
  },
  'errors.visible_error_text': {
    short: () => 'eine Fehlermeldung ist sichtbar',
    observed: (p) => `Auf ${p.page} sehen Besucher eine technische Fehlermeldung in der Seite.`,
    why: 'Für Kunden wirkt die Seite dadurch unfertig.',
  },
  'errors.mixed_content': {
    short: () => 'eine sichere Seite lädt unsichere Dateien',
    observed: (p) => `Auf ${p.page} lädt die sichere Seite einige Dateien über eine unsichere Verbindung.`,
    why: 'Browser können diese Dateien blockieren oder Besucher warnen.',
  },
  'consistency.phone': {
    short: () => 'unterschiedliche Telefonnummern auf Ihren Seiten',
    observed: () => 'Ihre Seiten zeigen mehr als eine Telefonnummer für scheinbar denselben Kontakt. Könnten Sie prüfen, welche aktuell ist?',
    why: 'Ein Kunde ruft vielleicht eine Nummer an, die nicht mehr genutzt wird.',
  },
  'consistency.opening_hours': {
    short: () => 'unterschiedliche Öffnungszeiten auf Ihren Seiten',
    observed: () => 'Ihre Seiten zeigen unterschiedliche Öffnungszeiten. Könnten Sie prüfen, welche aktuell sind?',
    why: 'Ein Kunde kommt oder ruft vielleicht an, wenn geschlossen ist.',
  },
  'consistency.prices': {
    short: () => 'unterschiedliche Preise auf Ihren Seiten',
    observed: () => 'Ihre Seiten zeigen unterschiedliche Preise für scheinbar dasselbe Angebot. Könnten Sie prüfen, welcher aktuell ist?',
    why: 'Kunden wissen dann nicht genau, was sie zahlen werden.',
  },
  'consistency.email': {
    short: () => 'unterschiedliche E-Mail-Adressen auf Ihren Seiten',
    observed: () => 'Ihre Seiten zeigen mehr als eine E-Mail-Adresse für scheinbar denselben Kontakt. Könnten Sie prüfen, welche aktuell ist?',
    why: 'Ein Kunde schreibt vielleicht an eine Adresse, die niemand liest.',
  },
  'consistency.address': {
    short: () => 'unterschiedliche Adressen auf Ihren Seiten',
    observed: () => 'Ihre Seiten zeigen unterschiedliche Adressen. Könnten Sie prüfen, welche aktuell ist?',
    why: 'Ein Kunde fährt vielleicht an den falschen Ort.',
  },
};

const TABLES: Record<Language, PhraseTable> = { en: EN, nl: NL, fr: FR, de: DE };

export function findingPhrases(lang: Language, checkKey: string): FindingPhrases | null {
  return TABLES[lang][checkKey] ?? null;
}
export function supportsCheck(lang: Language, checkKey: string): boolean {
  return !!TABLES[lang][checkKey];
}
export const SUPPORTED_CHECKS: readonly string[] = Object.keys(EN);

/** Generic English wording for a finding the phrase table does not cover: its own plain-language title. */
export function genericEnglish(title: string, page: string): { short: string; observed: string; why: string } {
  const t = title.replace(/\s+/g, ' ').trim().replace(/[.!?]+$/, '');
  return { short: t.charAt(0).toLowerCase() + t.slice(1), observed: `On ${page}: ${t}.`, why: 'It can get in the way of a customer who visits that page.' };
}

const MONTHS: Record<Language, string[]> = {
  en: ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'],
  nl: ['januari', 'februari', 'maart', 'april', 'mei', 'juni', 'juli', 'augustus', 'september', 'oktober', 'november', 'december'],
  fr: ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'],
  de: ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'],
};
/** 'YYYY-MM-DD' -> "10 December 2026" / "10 december 2026" / "10 décembre 2026" / "10. Dezember 2026". */
export function formatDate(lang: Language, isoDay: string): string {
  const [y, m, d] = isoDay.split('-').map((x) => Number.parseInt(x, 10));
  const month = MONTHS[lang][(m || 1) - 1];
  return lang === 'de' ? `${d}. ${month} ${y}` : `${d} ${month} ${y}`;
}

/** Fixed parts of the message, per language. {brand}, {name}, {domain} ... are filled in code. */
export const COPY: Record<Language, {
  greeting: string;
  intro: string;                 // who we are + commercial purpose (required elements)
  passive: string;               // how we looked (read-only)
  findingsLead: string;
  verifyYourself: string;
  report: string;                // {url} {date}
  closingWithFollowup: string;
  closingNoFollowup: string;
  signoff: string;
  subject: string;               // {domain} {short} {brand}
  followupSubject: string;       // {domain} {brand}
  followupWho: string;           // {name} {brand}
  followupIntro: string;         // {date} {domain}
  recheckStill: string;          // {date}
  newFinding: string;
  reportReminder: string;        // {url} {date}
  followupClosing: string;
}> = {
  en: {
    greeting: 'Dear Sir or Madam,',
    intro: 'I am {name} from {brand}. We check business websites for problems that get in a customer\'s way; this is a commercial message.',
    passive: 'On {date} our software visited {domain} like an ordinary visitor (read-only). We noticed:',
    findingsLead: '',
    verifyYourself: 'You can check this yourself on a phone or computer.',
    report: 'Screenshots are in a private report, available until {date}: {url}',
    closingWithFollowup: 'If this is useful, just reply. Otherwise I will write once more at most.',
    closingNoFollowup: 'If this is useful, just reply. Otherwise you will not hear from us again.',
    signoff: 'Kind regards,',
    subject: '{domain}: {short} ({brand})',
    followupSubject: 'Follow-up on {domain} ({brand})',
    followupWho: 'I am {name} from {brand}; this is a commercial message.',
    followupIntro: 'On {date} I wrote to you about {domain}.',
    recheckStill: 'I checked again on {date} and the problem is still there.',
    newFinding: 'One more observation:',
    reportReminder: 'The private report with screenshots is available until {date}: {url}',
    followupClosing: 'This is my last message unless you reply.',
  },
  nl: {
    greeting: 'Geachte heer, mevrouw,',
    intro: 'Ik ben {name} van {brand}. Wij kijken websites van bedrijven na op zaken die klanten hinderen; dit is een commercieel bericht.',
    passive: 'Op {date} bezocht onze software {domain} zoals een gewone bezoeker (alleen lezen). We zagen:',
    findingsLead: '',
    verifyYourself: 'U kunt dit zelf nakijken op een gsm of computer.',
    report: 'Schermafbeeldingen staan in een privérapport, beschikbaar tot {date}: {url}',
    closingWithFollowup: 'Is dit nuttig, antwoord dan gewoon. Anders schrijf ik hoogstens nog één keer.',
    closingNoFollowup: 'Is dit nuttig, antwoord dan gewoon. Anders hoort u niets meer van ons.',
    signoff: 'Met vriendelijke groeten,',
    subject: '{domain}: {short} ({brand})',
    followupSubject: 'Opvolging over {domain} ({brand})',
    followupWho: 'Ik ben {name} van {brand}; dit is een commercieel bericht.',
    followupIntro: 'Op {date} schreef ik u over {domain}.',
    recheckStill: 'Ik heb het op {date} opnieuw nagekeken en het probleem is er nog.',
    newFinding: 'Nog een vaststelling:',
    reportReminder: 'Het privérapport met schermafbeeldingen is beschikbaar tot {date}: {url}',
    followupClosing: 'Dit is mijn laatste bericht, tenzij u antwoordt.',
  },
  fr: {
    greeting: 'Madame, Monsieur,',
    intro: 'Je suis {name}, de {brand}. Nous vérifions les sites d\'entreprises pour repérer ce qui gêne leurs clients ; ceci est un message commercial.',
    passive: 'Le {date}, notre logiciel a visité {domain} comme un visiteur ordinaire (lecture seule). Nous avons constaté :',
    findingsLead: '',
    verifyYourself: 'Vous pouvez le vérifier vous-même sur un téléphone ou un ordinateur.',
    report: 'Les captures d\'écran sont dans un rapport privé, disponible jusqu\'au {date} : {url}',
    closingWithFollowup: 'Si c\'est utile, répondez simplement. Sinon, je vous écrirai au plus une autre fois.',
    closingNoFollowup: 'Si c\'est utile, répondez simplement. Sinon, nous ne vous écrirons plus.',
    signoff: 'Cordialement,',
    subject: '{domain} : {short} ({brand})',
    followupSubject: 'Suivi concernant {domain} ({brand})',
    followupWho: 'Je suis {name}, de {brand} ; ceci est un message commercial.',
    followupIntro: 'Le {date}, je vous ai écrit au sujet de {domain}.',
    recheckStill: 'J\'ai vérifié à nouveau le {date} et le problème est toujours présent.',
    newFinding: 'Un autre constat :',
    reportReminder: 'Le rapport privé avec les captures d\'écran est disponible jusqu\'au {date} : {url}',
    followupClosing: 'Ceci est mon dernier message, sauf si vous répondez.',
  },
  de: {
    greeting: 'Sehr geehrte Damen und Herren,',
    intro: 'Ich bin {name} von {brand}. Wir prüfen Unternehmenswebsites auf Probleme, die Kunden behindern; dies ist eine Werbenachricht.',
    passive: 'Am {date} hat unsere Software {domain} wie ein gewöhnlicher Besucher aufgerufen (nur lesend). Dabei fiel auf:',
    findingsLead: '',
    verifyYourself: 'Sie können das selbst auf einem Smartphone oder Computer prüfen.',
    report: 'Screenshots finden Sie in einem privaten Bericht, verfügbar bis {date}: {url}',
    closingWithFollowup: 'Wenn das nützlich ist, antworten Sie einfach. Sonst schreibe ich höchstens noch ein Mal.',
    closingNoFollowup: 'Wenn das nützlich ist, antworten Sie einfach. Sonst hören Sie nichts mehr von uns.',
    signoff: 'Mit freundlichen Grüßen',
    subject: '{domain}: {short} ({brand})',
    followupSubject: 'Nachfrage zu {domain} ({brand})',
    followupWho: 'Ich bin {name} von {brand}; dies ist eine Werbenachricht.',
    followupIntro: 'Am {date} habe ich Ihnen zu {domain} geschrieben.',
    recheckStill: 'Ich habe am {date} erneut geprüft, und das Problem besteht weiterhin.',
    newFinding: 'Eine weitere Beobachtung:',
    reportReminder: 'Der private Bericht mit Screenshots ist verfügbar bis {date}: {url}',
    followupClosing: 'Dies ist meine letzte Nachricht, sofern Sie nicht antworten.',
  },
};

/** Legal footer wording (appended in code, never by AI). */
export const FOOTER: Record<Language, {
  identity: string;        // {legalName} {enterpriseNumber} {vatNumber}
  address: string;         // {postalAddress}
  why: string;             // {email} {source} {date}
  whyInbound: string;
  privacy: string;         // {url}
  unsubscribe: string;     // {url} {domain}
}> = {
  en: {
    identity: '{legalName}, enterprise number {enterpriseNumber}, VAT {vatNumber}',
    address: '{postalAddress}',
    why: 'Why you received this: we found {email} as the general contact address on {source} on {date}, and we write to businesses about their public website.',
    whyInbound: 'You received this because you wrote to us.',
    privacy: 'How we handle data and your rights, including the right to object (GDPR art. 14): {url}',
    unsubscribe: 'Unsubscribe with one click: {url} (or reply STOP). We will then not contact {domain} again.',
  },
  nl: {
    identity: '{legalName}, ondernemingsnummer {enterpriseNumber}, btw {vatNumber}',
    address: '{postalAddress}',
    why: 'Waarom u dit ontvangt: we vonden {email} als algemeen contactadres op {source} op {date}, en we schrijven bedrijven aan over hun openbare website.',
    whyInbound: 'U ontvangt dit omdat u ons schreef.',
    privacy: 'Hoe wij met gegevens omgaan en uw rechten, waaronder het recht van bezwaar (AVG art. 14): {url}',
    unsubscribe: 'Afmelden met één klik: {url} (of antwoord STOP). We nemen dan geen contact meer op met {domain}.',
  },
  fr: {
    identity: '{legalName}, numéro d\'entreprise {enterpriseNumber}, TVA {vatNumber}',
    address: '{postalAddress}',
    why: 'Pourquoi vous recevez ce message : nous avons trouvé {email} comme adresse de contact générale sur {source} le {date}, et nous écrivons aux entreprises au sujet de leur site public.',
    whyInbound: 'Vous recevez ce message parce que vous nous avez écrit.',
    privacy: 'Comment nous traitons les données et vos droits, dont le droit d\'opposition (RGPD art. 14) : {url}',
    unsubscribe: 'Désinscription en un clic : {url} (ou répondez STOP). Nous ne contacterons alors plus {domain}.',
  },
  de: {
    identity: '{legalName}, Unternehmensnummer {enterpriseNumber}, USt-IdNr. {vatNumber}',
    address: '{postalAddress}',
    why: 'Warum Sie diese Nachricht erhalten: Wir haben {email} am {date} als allgemeine Kontaktadresse auf {source} gefunden und schreiben Unternehmen zu ihrer öffentlichen Website.',
    whyInbound: 'Sie erhalten diese Nachricht, weil Sie uns geschrieben haben.',
    privacy: 'Wie wir mit Daten umgehen und Ihre Rechte, einschließlich des Widerspruchsrechts (DSGVO Art. 14): {url}',
    unsubscribe: 'Mit einem Klick abmelden: {url} (oder antworten Sie mit STOP). Wir kontaktieren {domain} dann nicht mehr.',
  },
};

/** Replace {key} placeholders; unknown keys are left visible so the validator catches them. */
export function fill(template: string, values: Record<string, string | number | null | undefined>): string {
  return template.replace(/\{([a-zA-Z_]+)\}/g, (m, k: string) => (values[k] === undefined || values[k] === null ? m : String(values[k])));
}
