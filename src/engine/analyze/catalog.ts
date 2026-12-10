/**
 * Check catalogue: the shared vocabulary between analyzers, fixtures and UI.
 * Free of Node/browser imports so client components and docs can render it for transparency.
 */
import type { Category } from '../types';

export interface CheckCatalogEntry {
  category: Category;
  title: string;
  /** Relative importance inside its category (1..5). */
  weight: number;
  /** What is tested, in plain language. */
  description: string;
  howTested: string;
  limitations: string;
}

const def = (category: Category, title: string, weight: number, description: string, howTested: string, limitations: string): CheckCatalogEntry =>
  ({ category, title, weight, description, howTested, limitations });

export const CHECK_CATALOG = {
  /* ---------------------------------------------------------------- availability */
  'availability.site_reachable': def('availability', 'Website can be reached', 5,
    'Whether the address you gave us opens a working page.',
    'We open the start page in a real browser and record the HTTP status or the connection error.',
    'One visit from our scanner location at one point in time. A short outage or a block aimed at automated visitors can look the same as a broken site, so a start page that timed out or answered "temporarily unavailable" (502, 503, 504) is reported as suspected.'),
  'availability.pages_load': def('availability', 'Pages load without errors', 4,
    'Whether the pages we visited open normally instead of showing a server error or an error page.',
    'Every crawled page is loaded in a real browser. Server errors (5xx), failed navigations and pages that return "OK" but only show a "page not found" message are reported. Missing pages (404) that are reached through a link are reported under broken links instead.',
    'Only pages we discovered through links within the scan limits are covered. "Page not found" detection on pages that return status 200 is a text heuristic and is reported as suspected, as are pages that timed out or answered "temporarily unavailable" (502, 503, 504). Checkout pages are opened with an empty basket.'),
  'availability.https': def('availability', 'Secure connection (HTTPS)', 2,
    'Whether the site is served over a secure connection, so browsers do not warn visitors.',
    'We compare the address scheme of the start page before and after redirects.',
    'We do not grade certificate strength or security headers. Local test addresses are not applicable.'),

  /* ---------------------------------------------------------------- navigation */
  'links.internal_broken': def('navigation', 'Links inside the site work', 4,
    'Whether links to your own pages and files lead somewhere that exists.',
    'Each distinct internal link target is requested once (or visited in the browser) and its HTTP status recorded. A link is reported only when the target answered with a definite error.',
    'Limited to the number of link checks allowed by the scan. Targets that rate-limit or block automated requests are counted as "could not be judged", never as broken.'),
  'links.external_broken': def('navigation', 'Links to other websites work', 2,
    'Whether links to other websites (social profiles, partners, booking tools) still lead somewhere.',
    'Each distinct external target is requested once. Only "not found / gone" answers and domains that no longer exist count as broken.',
    'Many large sites block automated requests; those links are counted as "could not be judged" and never reported. External sites can change at any time.'),
  'links.dead_controls': def('navigation', 'Buttons and menu links do something', 3,
    'Whether buttons and navigation links that look clickable actually have a destination or an action.',
    'We inspect each control in the rendered page: a link without a usable address, or a button with no detectable action, is flagged. We never click state-changing controls.',
    'A heuristic: some controls are wired up in ways we cannot see without clicking, so these are always reported as suspected. Menu items that only open a drop-down sub-menu are not reported.'),
  'links.anchor_missing': def('navigation', 'Jump links find their section', 1,
    'Whether "jump to section" links (#section) point at something that exists on the page.',
    'For each in-page anchor link we look for an element with the matching id or name in the rendered page.',
    'Sections that are created only after a click or scroll may be missed. Links handled by scripts (such as "#/shop" routes or page-builder pop-up actions), "#top" and keyboard "skip to content" links are not judged.'),
  'links.contact_links_valid': def('navigation', 'Call and email links are valid', 3,
    'Whether tap-to-call and email links contain a usable phone number or email address.',
    'We check the syntax of every tel: and mailto: link.',
    'We verify the format only. We do not call numbers or send emails, so a well-formed but wrong number is not detected here.'),
  'images.broken': def('navigation', 'Images display', 3,
    'Whether the pictures on your pages actually appear.',
    'After the page has loaded and been scrolled, the browser reports for each image whether it has decoded pixel data.',
    'Invisible images, tracking pixels and background images set in CSS are not checked. A picture is confirmed broken only when its address answered with an error; one that simply had not loaded yet (for example in a slider) is reported as suspected. Image position on the page is not recorded, so "above the fold" is approximated by page type, image size and whether it is the first picture on the page.'),
  'layout.cta_obstructed': def('navigation', 'Buttons are not covered on desktop', 4,
    'Whether important buttons can be clicked on a desktop screen, or whether something sits on top of them.',
    'For each important control we scroll it into view at 1366 px width and ask the browser which element is on top at several points of the control.',
    'Tested in the state the page is in right after loading (banners and pop-ups not dismissed), at one screen size. A cookie banner or pop-up that visitors can close is rated lower than an element that stays on top, and lower still when it shows an obvious accept or close button.'),

  /* ---------------------------------------------------------------- journeys */
  'journeys.contact_reachable': def('journeys', 'Customers can reach your contact details', 5,
    'Whether a visitor starting on the home page can get to working contact information.',
    'We look for a contact page that loads and is linked from the home page, or for contact details on the home page itself.',
    'Based on the pages crawled within the scan limits. Contact details shown only inside images are not detected.'),
  'journeys.contact_method_present': def('journeys', 'A way to get in touch exists', 4,
    'Whether the site shows at least one way to contact the business: phone, email or a form.',
    'We search every crawled page for phone numbers, email addresses, call, email and messaging-app links (WhatsApp, Messenger), contact forms that can be sent, and embedded booking or form widgets.',
    'Contact details that appear only in images, or on pages outside the scan limits, are not detected.'),
  'journeys.primary_cta_works': def('journeys', 'Main call-to-action buttons lead somewhere', 5,
    'Whether buttons like "Book now", "Get a quote", "Contact us" or "Checkout" lead to a page that loads.',
    'We collect prominent booking, quote, checkout and contact controls and check the page each one points to. Controls with no destination are flagged as suspected.',
    'We follow links but never click buttons that could change something, so buttons that work purely through scripts are counted as not verified. Checkout steps are opened with an empty basket, and destinations that did not answer or answered "temporarily unavailable" may be passing problems, so those are reported as suspected.'),
  'journeys.forms_submission': def('journeys', 'Forms deliver messages', 3,
    'Whether a submitted form actually reaches the business.',
    'Not tested in public scans: we never submit forms on a website without authorization. Submissions are only tested in authorized journey tests for verified sites.',
    'Always shown as untested in public scans.'),
  'journeys.form_integrity': def('journeys', 'Forms are complete', 4,
    'Whether contact, quote, booking and checkout forms have a send button and a working destination.',
    'We inspect each form in the rendered page for a submit control, and compare its destination address with pages and links known to be broken.',
    'We do not submit forms. Forms that send through scripts may have no visible destination to verify. We only ever open a form\'s destination address; for forms that send with POST, an error there is a signal, not proof, and is reported as suspected.'),

  /* ---------------------------------------------------------------- mobile */
  'mobile.viewport_meta': def('mobile', 'Pages adapt to phone screens', 4,
    'Whether pages tell phones to display at phone width rather than as a shrunken desktop page.',
    'We look for the viewport meta tag on each page loaded at phone size.',
    'The tag being present does not guarantee a good phone layout; the other mobile checks look at the result.'),
  'mobile.horizontal_overflow': def('mobile', 'No sideways scrolling on phones', 4,
    'Whether content fits the width of a phone screen.',
    'At 390 px width we measure how much wider the page is than the screen and which elements stick out. More than 8 px is reported.',
    'Measured at one phone size, in the state right after loading.'),
  'mobile.cta_obstructed': def('mobile', 'Buttons are not covered on phones', 5,
    'Whether important buttons can be tapped on a phone, or whether a banner, chat bubble or other element sits on top.',
    'For each important control we scroll it into view at 390 px width and ask the browser which element is on top at several points of the control.',
    'Tested in the state the page is in right after loading (banners not dismissed), at one phone size. A cookie banner or pop-up that visitors can close is rated lower than an element that stays on top, and lower still when it shows an obvious accept or close button.'),
  'mobile.tap_targets': def('mobile', 'Buttons are big enough to tap', 2,
    'Whether links and buttons are large enough to tap with a finger.',
    'We measure every visible control at phone size against the 24 x 24 px minimum from WCAG 2.2.',
    'Reported only when main buttons or menu items are affected, or when it affects a large share of controls.'),
  'mobile.text_size': def('mobile', 'Text is readable on phones', 1,
    'Whether text is large enough to read on a phone without zooming.',
    'We measure the share of visible text rendered smaller than 12 px at phone size.',
    'A share-of-text heuristic; small print such as legal footers can raise it. Always reported as suspected.'),

  /* ---------------------------------------------------------------- performance */
  'performance.page_load': def('performance', 'Pages appear quickly', 4,
    'How long it takes until the main content of a page is visible.',
    'We record Largest Contentful Paint (or full load time when that is unavailable) in our scanner browser. Over 4 s is slow; 2.5-4 s is slower than recommended.',
    'A lab measurement from a single run on our scanner, not data from your real visitors. Results vary between runs, so we only call it confirmed when the main content (not just the full load) appeared late, by a wide margin or on both screen sizes, and never when the other screen size showed the same page quickly.'),
  'performance.server_response': def('performance', 'Server responds quickly', 3,
    'How long your server takes to start sending a page.',
    'We record time to first byte for each page. Over 1.8 s is reported.',
    'A lab measurement from a single run from our scanner location; network distance to your server is included. A slow answer is not confirmed when the other screen size got a quick one (for example after the server cache had warmed up).'),
  'performance.page_weight': def('performance', 'Pages are not oversized', 1,
    'How much data a visitor must download to view a page.',
    'We add up the bytes transferred while loading each page. Over 5 MB is reported.',
    'Measured for one load with an empty cache; lazy-loaded content further down the page may add more.'),

  /* ---------------------------------------------------------------- consistency */
  'consistency.phone': def('consistency', 'Phone number is consistent', 4,
    'Whether the same phone number is shown wherever your site states it.',
    'We compare phone numbers found in the same place (header, footer) across pages, numbers that differ by only one or two digits, and the number in the structured data search engines read.',
    'Several different numbers are normal (mobile and landline) and are not reported. We cannot know which number is correct.'),
  'consistency.email': def('consistency', 'Email address is consistent', 3,
    'Whether the same email address is shown wherever your site states it.',
    'We compare email addresses found in the same place across pages, near-identical spellings, and the address in structured data.',
    'Different mailboxes (info@, bookings@) are normal and not reported. We cannot know which address is correct.'),
  'consistency.address': def('consistency', 'Address is consistent', 3,
    'Whether the same street address is shown wherever your site states it.',
    'We compare addresses found in the same place across pages and in structured data, looking for near-identical addresses with a different number or postcode.',
    'Address detection is approximate and businesses with several locations are common, so results are always suspected.'),
  'consistency.opening_hours': def('consistency', 'Opening hours are consistent', 3,
    'Whether your opening hours are the same everywhere they are stated.',
    'We compare the hours we could read for each weekday across pages and structured data.',
    'Only hours written in a common format can be read. Seasonal or department-specific hours can look like a conflict. A summary without a lunch break and a detailed list with one count as the same hours.'),
  'consistency.prices': def('consistency', 'Prices are consistent', 3,
    'Whether the same item or service has the same price on every page.',
    'We compare prices that carry the same label on different pages. "From" prices, ranges, different currencies and different units are ignored.',
    'Labels are matched by wording, so two different things with the same name can look like a conflict. A price with and without VAT is recognised as one price. We never say which price is right.'),
  'consistency.copyright_year': def('consistency', 'Copyright year is current', 1,
    'Whether the copyright year in the footer looks up to date.',
    'We compare the latest copyright year on each page with the year of the scan.',
    'An old year is only a signal that a site may look unmaintained; it is not an error in itself.'),
  'consistency.placeholder_content': def('consistency', 'No leftover placeholder content', 2,
    'Whether template text such as "Lorem ipsum", "Coming soon" or example email addresses is still visible.',
    'We search the visible text and contact details of each page for well-known placeholder phrases.',
    'A phrase list; unusual placeholder text is not detected. "Coming soon" is only reported when it announces the page or site itself, not a product teaser on a finished page. Only whole passages of "Lorem ipsum" are confirmed; everything else is suspected.'),

  /* ---------------------------------------------------------------- accessibility */
  'a11y.images_alt': def('accessibility', 'Images have text descriptions', 3,
    'Whether images have a text alternative for people using screen readers.',
    'Automated axe-core rules for image alternatives, run in the rendered page.',
    'Automated checks find missing descriptions, not poor ones. This is not a full accessibility audit.'),
  'a11y.contrast': def('accessibility', 'Text has enough contrast', 3,
    'Whether text stands out enough from its background to be read comfortably.',
    'Automated axe-core colour contrast rules, run in the rendered page.',
    'Text over images or gradients cannot be judged automatically.'),
  'a11y.form_labels': def('accessibility', 'Form fields are labelled', 3,
    'Whether form fields say what they are for, for screen readers and voice control.',
    'Automated axe-core rules for form field names, run in the rendered page.',
    'Checks that a label exists, not that it is helpful.'),
  'a11y.document': def('accessibility', 'Page language and title are set', 2,
    'Whether each page declares its language and has a title.',
    'Automated axe-core rules for the page language and title.',
    'Does not check that the declared language matches the content.'),
  'a11y.other': def('accessibility', 'Other automated accessibility checks', 2,
    'Other serious problems found by automated accessibility rules.',
    'All remaining axe-core rules; only violations rated serious or critical are reported.',
    'Automated rules cover only part of accessibility. Passing is not proof of an accessible site.'),

  /* ---------------------------------------------------------------- errors */
  'errors.visible_error_text': def('errors', 'No error messages shown to visitors', 5,
    'Whether visitors see raw error messages (for example "Fatal error" or a database error) on your pages.',
    'We look at the visible text of each rendered page for well-known error message patterns.',
    'A pattern list. Technical error output (program file names, line numbers, database codes) is confirmed; wording that only reads like an error ("Something went wrong") is suspected, and error words inside ordinary sentences or questions are ignored. Unusual error messages are missed.'),
  'errors.console_errors': def('errors', 'Scripts run without crashing', 2,
    'Whether scripts on your pages stop with an error while the page loads.',
    'We record uncaught script exceptions reported by the browser while loading each page.',
    'A crash in the site\'s own code is confirmed as an error, but we cannot see which feature it affects because we do not click anything. Errors from third-party services, errors with no known origin and errors that followed a request our safety guard refused are reported as suspected. Errors that only happen after interaction are not seen.'),
  'errors.failed_requests': def('errors', 'Site files load', 3,
    'Whether the scripts, styles and data your own site requests are delivered.',
    'We record requests to your own domain for scripts, style sheets and data that answered with an error.',
    'Third-party requests (analytics, ads, widgets) and requests blocked by our own safety guard are not reported. A data request answered "not found" is often harmless and is reported as suspected.'),
  'errors.mixed_content': def('errors', 'No insecure content on secure pages', 2,
    'Whether secure (HTTPS) pages load parts over an insecure connection, which browsers block or warn about.',
    'We look for browser "mixed content" messages and for images or forms using http:// addresses on https:// pages.',
    'Only applies to pages served over HTTPS. Pictures the browser upgraded to a secure connection and displayed are not reported.'),
} satisfies Record<string, CheckCatalogEntry>;

export type CheckKey = keyof typeof CHECK_CATALOG;
export const CHECK_KEYS = Object.keys(CHECK_CATALOG) as CheckKey[];

/** Category weights used for the overall score and for ranking. Sum = 100. */
export const CATEGORY_WEIGHTS: Record<Category, number> = {
  journeys: 22, availability: 18, navigation: 15, mobile: 15, errors: 10, consistency: 8, performance: 7, accessibility: 5,
};

export const CATEGORY_ORDER: Category[] = ['availability', 'journeys', 'navigation', 'mobile', 'errors', 'consistency', 'performance', 'accessibility'];
