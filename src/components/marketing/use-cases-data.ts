import type { Category, Confidence, Severity } from '@/engine/types';
import { BRAND } from '@/lib/brand';

const N = BRAND.name;

/** One step of an illustrative journey trace. */
export interface TraceStep { label: string; path: string; note: string; state: 'ok' | 'fault' | 'unreached' }

export interface UseCaseFailure { title: string; detail: string; category: Category; severity: Severity; confidence: Confidence }
export interface UseCase {
  slug: string;
  /** Short name for lists and navigation. */
  name: string;
  /** Page headline. */
  headline: string;
  lead: string;
  metaTitle: string;
  metaDescription: string;
  /** One line for the index page. */
  summary: string;
  /** Critical customer journeys. `faultAt` is the step where the risk shows (default: the last step). */
  journeys: Array<{ name: string; steps: string[]; risk: string; faultAt?: number }>;
  /** Illustrative examples of what a scan can surface. Not statistics, not real businesses. */
  failures: UseCaseFailure[];
  trace: { title: string; steps: TraceStep[] };
  outOfReach: string;
}

export const USE_CASES: UseCase[] = [
  {
    slug: 'restaurants', name: 'Restaurants',
    headline: 'A table for four, if the booking button works.',
    lead: `Most people decide where to eat on a phone, a few hours before. ${N} walks the same path: menu, opening hours, book a table. It tells you where it stops.`,
    metaTitle: 'Website checks for restaurants', metaDescription: `${N} checks a restaurant website the way a hungry customer would: the menu, the opening hours, the booking button, on a phone and on a desktop.`,
    summary: 'Menus that will not open, hours that disagree, booking buttons hidden on phones.',
    journeys: [
      { name: 'Book a table', steps: ['Home', 'Reservations', 'Booking widget'], risk: 'The widget comes from a booking service. If the button that opens it is covered or leads nowhere, the page still looks fine to you.' },
      { name: 'Read the menu', steps: ['Home', 'Menu', 'Menu PDF'], risk: 'Menu links are replaced every season. The old file is deleted and the link still points to it.' },
      { name: 'Check you are open', steps: ['Home', 'Contact', 'Opening hours'], risk: 'Hours are typed into the footer, the contact page and a holiday notice, and edited in only one of them.' },
    ],
    failures: [
      { title: 'The "Menu" link opens a file that no longer exists', detail: 'The link in the main menu answers 404 after last season\'s PDF was removed.', category: 'navigation', severity: 'high', confidence: 'confirmed' },
      { title: 'Sunday hours differ between two pages', detail: 'The footer says closed on Sunday; the contact page lists 12:00 to 15:00.', category: 'consistency', severity: 'high', confidence: 'suspected' },
      { title: '"Reserve" is covered by a newsletter pop-up on phones', detail: 'On a 390-pixel screen the pop-up sits over the button when the page loads.', category: 'mobile', severity: 'critical', confidence: 'confirmed' },
      { title: 'The menu page is slow to show on a phone', detail: 'The main content appears only after a long wait, while a large photo of the menu loads first.', category: 'performance', severity: 'medium', confidence: 'confirmed' },
    ],
    trace: { title: 'Journey trace · booking a table on a phone', steps: [
      { label: 'Home', path: '/', note: 'Loaded · 200', state: 'ok' },
      { label: 'Menu', path: '/menu', note: 'Loaded · 200', state: 'ok' },
      { label: 'Reservations', path: '/reserve', note: '"Reserve" is covered', state: 'fault' },
      { label: 'Booking widget', path: 'third-party', note: 'Seen, never used', state: 'unreached' },
    ] },
    outOfReach: `${N} never makes a reservation. It checks that the booking widget loads and that the button leading to it can be tapped. Whether a booking arrives in your system is something only an authorised test could confirm, and that is on the roadmap.`,
  },
  {
    slug: 'hotels', name: 'Hotels and B&Bs',
    headline: 'Direct bookings start on your own site. Check that they can.',
    lead: `A guest who wants to book direct has to find rooms, rates and a "check availability" button that works. ${N} follows that route and records where it gets harder than it should be.`,
    metaTitle: 'Website checks for hotels and B&Bs', metaDescription: `${N} checks a hotel or B&B website the way a guest would: rooms, rates and the booking button, on a phone and a desktop, with evidence for every problem.`,
    summary: 'Booking-engine links that fail, room rates that disagree, galleries that never load.',
    journeys: [
      { name: 'Check availability', steps: ['Home', 'Rooms', 'Booking engine'], risk: 'The link to the external booking engine carries an old property code or an expired address.' },
      { name: 'Compare rooms', steps: ['Home', 'Rooms', 'Room detail'], risk: 'Large photo galleries make room pages very slow on a phone connection.' },
      { name: 'Find the way', steps: ['Home', 'Location', 'Map and phone'], risk: 'The address in the footer and the one on the location page drift apart after a rebrand or move.' },
    ],
    failures: [
      { title: '"Book now" leads to an error page at the booking engine', detail: 'The external booking address answers 404. Every "Book now" button on the site points to it.', category: 'journeys', severity: 'critical', confidence: 'confirmed' },
      { title: 'Two different prices for the same room', detail: 'The rooms overview lists the Garden Room at €95 a night; the room’s own page lists it at €109.', category: 'consistency', severity: 'high', confidence: 'suspected' },
      { title: 'The rooms page takes 9 seconds to show on a phone', detail: 'Twenty-four full-size photos are loaded before anything can be read.', category: 'performance', severity: 'medium', confidence: 'confirmed' },
      { title: 'Gallery images fail to display', detail: 'Six photos on the suite page return errors and show as empty frames.', category: 'navigation', severity: 'medium', confidence: 'confirmed' },
    ],
    trace: { title: 'Journey trace · checking availability', steps: [
      { label: 'Home', path: '/', note: 'Loaded · 200', state: 'ok' },
      { label: 'Rooms', path: '/rooms', note: 'Loaded · slow on phone', state: 'ok' },
      { label: 'Book now', path: '/rooms/suite', note: 'Link answers 404', state: 'fault' },
      { label: 'Booking engine', path: 'third-party', note: 'Not reached', state: 'unreached' },
    ] },
    outOfReach: `${N} does not search dates or start a booking. It checks that the link to your booking engine answers and that the button can be reached. What happens inside the booking engine is outside a passive scan.`,
  },
  {
    slug: 'webshops', name: 'Webshops',
    headline: 'From the home page to the buy button, checked before a shopper trips.',
    lead: `${N} browses your shop like a first-time visitor: category, product, a look at the cart and checkout pages. It adds nothing to a basket and pays for nothing.`,
    metaTitle: 'Website checks for webshops', metaDescription: `${N} browses a webshop like a first-time shopper and reports broken product links, missing images, phone layout problems and conflicting prices, with evidence.`,
    summary: 'Dead product links, missing images, prices that disagree, buttons off-screen on phones.',
    journeys: [
      { name: 'Find a product', steps: ['Home', 'Category', 'Product page'], risk: 'Discontinued products stay linked from banners and category pages long after they are removed.' },
      { name: 'Decide to buy', steps: ['Product page', 'Price and delivery', 'Add-to-cart button'], risk: 'A chat bubble or a sticky bar sits on top of the button at phone size.' },
      { name: 'Trust the shop', faultAt: 1, steps: ['Footer', 'Delivery and returns', 'Contact'], risk: 'Delivery costs or return periods are stated differently on the product page and the policy page.' },
    ],
    failures: [
      { title: 'The home page banner links to a removed product', detail: 'The main promotion on the home page answers 404.', category: 'navigation', severity: 'high', confidence: 'confirmed' },
      { title: '"Add to cart" is partly off-screen on a phone', detail: 'The product page is wider than the screen, so the button is cut off unless the visitor scrolls sideways.', category: 'mobile', severity: 'critical', confidence: 'confirmed' },
      { title: 'Free-delivery threshold differs between pages', detail: 'The header bar says free delivery over €40; the delivery page says over €50.', category: 'consistency', severity: 'high', confidence: 'suspected' },
      { title: 'Product images fail to display', detail: 'Three of eight images on a category page return errors.', category: 'navigation', severity: 'medium', confidence: 'confirmed' },
      { title: 'A script error on product pages', detail: 'The browser reports an uncaught error from the reviews widget on every product page. It may or may not affect buyers, so a person should look.', category: 'errors', severity: 'medium', confidence: 'suspected' },
    ],
    trace: { title: 'Journey trace · from home page to product on a phone', steps: [
      { label: 'Home', path: '/', note: 'Loaded · 200', state: 'ok' },
      { label: 'Category', path: '/collections/new', note: 'Loaded · 200', state: 'ok' },
      { label: 'Product', path: '/products/…', note: 'Button cut off', state: 'fault' },
      { label: 'Cart', path: '/cart', note: 'Seen, nothing added', state: 'unreached' },
    ] },
    outOfReach: `${N} never adds to a cart, creates an account or reaches a payment step. Those create real records in your shop. It reports what it can see by looking.`,
  },
  {
    slug: 'gyms', name: 'Gyms and studios',
    headline: 'The timetable, the trial offer and the sign-up button, checked from a phone.',
    lead: `New members look up classes and prices on a phone, often outside your opening hours. ${N} checks that the timetable shows, the prices agree, and the trial button leads somewhere.`,
    metaTitle: 'Website checks for gyms and studios', metaDescription: `${N} checks a gym or studio website like a prospective member: timetable, membership prices and the trial sign-up, on a phone and a desktop.`,
    summary: 'Timetable scripts that crash, membership prices that disagree, trial buttons that lead nowhere.',
    journeys: [
      { name: 'Start a trial', steps: ['Home', 'Memberships', 'Trial sign-up'], risk: 'The sign-up form lives at a membership platform, and the link to it changes when the platform is reconfigured.' },
      { name: 'Find a class', faultAt: 1, steps: ['Home', 'Timetable', 'Class detail'], risk: 'The timetable is an embedded widget. When its script crashes, visitors see a heading and nothing under it.' },
      { name: 'Compare prices', steps: ['Home', 'Memberships', 'Price table'], risk: 'A promotional price on the home page outlives the promotion.' },
    ],
    failures: [
      { title: 'The timetable page reports a script error', detail: 'The browser reports an uncaught error while the timetable page loads. The schedule may stay empty for visitors, so a person should look.', category: 'errors', severity: 'medium', confidence: 'suspected' },
      { title: 'Two monthly prices for the same membership', detail: 'The home page says €29 a month; the memberships page says €34.', category: 'consistency', severity: 'high', confidence: 'suspected' },
      { title: '"Start free trial" has no destination', detail: 'The button on the home page is a link without an address.', category: 'journeys', severity: 'critical', confidence: 'suspected' },
      { title: 'The price table scrolls sideways on a phone', detail: 'The table is 620 pixels wide on a 390-pixel screen, hiding the last two columns.', category: 'mobile', severity: 'medium', confidence: 'confirmed' },
    ],
    trace: { title: 'Journey trace · starting a trial', steps: [
      { label: 'Home', path: '/', note: 'Loaded · 200', state: 'ok' },
      { label: 'Memberships', path: '/memberships', note: 'Loaded · 200', state: 'ok' },
      { label: 'Start trial', path: '/memberships', note: 'Button has no address', state: 'fault' },
      { label: 'Sign-up form', path: 'third-party', note: 'Not reached', state: 'unreached' },
    ] },
    outOfReach: `${N} does not sign up for a trial or book a class. It checks that the way there exists and can be used.`,
  },
  {
    slug: 'construction-and-trades', name: 'Construction and trades',
    headline: 'Someone with a leak wants a phone number that works. Now.',
    lead: `For builders, plumbers, electricians and roofers, the website has one job: get a call or a quote request. ${N} checks the phone links, the quote form and the pages in between.`,
    metaTitle: 'Website checks for construction and trades', metaDescription: `${N} checks a trade business website like someone who needs a quote: tap-to-call links, the quote form and the service pages, with evidence for every problem.`,
    summary: 'Tap-to-call links that are malformed, quote forms with no send button, old phone numbers.',
    journeys: [
      { name: 'Call now', steps: ['Home', 'Phone number', 'Tap to call'], risk: 'The number shown is right, but the link behind it holds an old number or is not a call link at all.' },
      { name: 'Request a quote', steps: ['Home', 'Services', 'Quote form'], risk: 'A form plugin update removes the send button or breaks the form script.' },
      { name: 'Check you cover my area', steps: ['Home', 'Service area', 'Contact'], risk: 'Service-area pages are added over the years and some end up linking to pages that were renamed.' },
    ],
    failures: [
      { title: 'Two different phone numbers on the site', detail: 'The header shows one mobile number; the contact page shows another.', category: 'consistency', severity: 'high', confidence: 'suspected' },
      { title: 'The "Call us" link is not a valid phone link', detail: 'The link contains text instead of a number, so tapping it does nothing.', category: 'navigation', severity: 'critical', confidence: 'confirmed' },
      { title: 'The quote form has no way to send it', detail: 'The form shows its fields but no submit button is present on the page.', category: 'journeys', severity: 'critical', confidence: 'confirmed' },
      { title: 'The footer says © 2019', detail: 'An old year can make a working business look closed.', category: 'consistency', severity: 'low', confidence: 'confirmed' },
    ],
    trace: { title: 'Journey trace · requesting a quote', steps: [
      { label: 'Home', path: '/', note: 'Loaded · 200', state: 'ok' },
      { label: 'Services', path: '/services', note: 'Loaded · 200', state: 'ok' },
      { label: 'Quote form', path: '/quote', note: 'No send button', state: 'fault' },
      { label: 'Enquiry sent', path: '—', note: 'Never attempted', state: 'unreached' },
    ] },
    outOfReach: `${N} never sends a quote request or calls a number. It can tell you a form is incomplete; it cannot tell you whether a complete form delivers its message.`,
  },
  {
    slug: 'recruitment', name: 'Recruitment',
    headline: 'Candidates and clients both arrive at your site. Check both doors.',
    lead: `A recruitment site has two journeys that matter: a candidate finding a vacancy and applying, and a company getting in touch. ${N} follows both as far as a visitor can go without filling anything in.`,
    metaTitle: 'Website checks for recruitment agencies', metaDescription: `${N} checks a recruitment website like a candidate and like a client: vacancy links, apply buttons and contact routes, on a phone and a desktop.`,
    summary: 'Vacancy links that have expired, apply buttons hidden on phones, error messages where a job should be.',
    journeys: [
      { name: 'Apply for a job', faultAt: 2, steps: ['Home', 'Vacancies', 'Vacancy', 'Apply'], risk: 'Vacancies close and their pages are removed, but they stay linked from the home page and from other vacancies.' },
      { name: 'Hire through you', steps: ['Home', 'For employers', 'Contact'], risk: 'The employer page was built later and its contact button points at a page that was renamed.' },
      { name: 'Browse on a phone', steps: ['Vacancies', 'Filters', 'Results'], risk: 'Filter panels and cookie banners overlap on small screens and cover the results.' },
    ],
    failures: [
      { title: 'Featured vacancies lead to missing pages', detail: 'Three of the five vacancies featured on the home page answer 404.', category: 'navigation', severity: 'high', confidence: 'confirmed' },
      { title: 'A vacancy page shows a database error', detail: 'Instead of the job description, visitors see a raw “database connection” message.', category: 'errors', severity: 'high', confidence: 'suspected' },
      { title: '"Apply" is covered by the cookie banner on phones', detail: 'On vacancy pages the banner overlaps the apply button until it is dismissed.', category: 'mobile', severity: 'high', confidence: 'confirmed' },
      { title: 'Two different office addresses', detail: 'The footer and the contact page give different street addresses.', category: 'consistency', severity: 'medium', confidence: 'suspected' },
    ],
    trace: { title: 'Journey trace · applying for a vacancy', steps: [
      { label: 'Home', path: '/', note: 'Loaded · 200', state: 'ok' },
      { label: 'Vacancies', path: '/jobs', note: 'Loaded · 200', state: 'ok' },
      { label: 'Vacancy', path: '/jobs/…', note: 'Answers 404', state: 'fault' },
      { label: 'Apply', path: '/apply', note: 'Not reached', state: 'unreached' },
    ] },
    outOfReach: `${N} never submits an application or uploads a CV. It checks that vacancies open and that the apply button can be reached.`,
  },
  {
    slug: 'agencies-and-freelancers', name: 'Agencies and freelancers',
    headline: 'You built it. Know when it breaks.',
    lead: `Client sites break after hand-over: an editor removes a page, a plugin updates, a banner is added. ${N} re-scans them on a schedule so you hear about it from a report, not from the client.`,
    metaTitle: 'Website monitoring for agencies and freelancers', metaDescription: `${N} lets agencies and freelancers watch client websites for broken links, phone layout problems and contradictions, with evidence and white-label reports.`,
    summary: 'Client sites watched on a schedule, issues tracked over time, reports under your own name.',
    journeys: [
      { name: 'After launch', steps: ['Hand-over', 'Weekly scan', 'Issue list'], risk: 'The client edits content for months. Nobody re-tests the booking button after each change.' },
      { name: 'Monthly care report', steps: ['Scan history', 'What was fixed', 'Report to client'], risk: 'Showing what maintenance achieved takes manual work that often does not get done.' },
      { name: 'A new prospect', steps: ['Public scan', 'Your review', 'A conversation'], risk: 'An unchecked automated report sent cold reads like spam and can be wrong.' },
    ],
    failures: [
      { title: 'A client removed a page that the menu still links to', detail: 'The scan after the edit reports a 404 from the main menu, with the date it first appeared.', category: 'navigation', severity: 'high', confidence: 'confirmed' },
      { title: 'A new chat widget covers the contact button on phones', detail: 'The issue is new since the previous scan, which makes the cause easy to find.', category: 'mobile', severity: 'critical', confidence: 'confirmed' },
      { title: 'A plugin update introduced a script error', detail: 'A script error appears on every page from one scan to the next. Whether visitors notice it needs a person to look.', category: 'errors', severity: 'medium', confidence: 'suspected' },
      { title: 'An issue you fixed is confirmed resolved', detail: 'A re-test after the fix marks the issue resolved and keeps its history.', category: 'journeys', severity: 'low', confidence: 'confirmed' },
    ],
    trace: { title: 'Journey trace · a client contact route after a content edit', steps: [
      { label: 'Home', path: '/', note: 'Loaded · 200', state: 'ok' },
      { label: 'About', path: '/about', note: 'Loaded · 200', state: 'ok' },
      { label: 'Contact', path: '/contact-us', note: 'Removed · 404', state: 'fault' },
      { label: 'Contact form', path: '/contact-us', note: 'Not reached', state: 'unreached' },
    ] },
    outOfReach: `${N} sends nothing to your clients or prospects on its own. Reports are yours to review and share.`,
  },
  {
    slug: 'local-services', name: 'Local services',
    headline: 'Hours, address, phone, a way to book. The basics, verified.',
    lead: `For a salon, a practice, a garage or a shop, customers come to the website for four facts and one action. ${N} checks that the facts agree with each other and that the action can be taken.`,
    metaTitle: 'Website checks for local service businesses', metaDescription: `${N} checks a local business website for conflicting opening hours, phone numbers and addresses, broken booking links and phone layout problems.`,
    summary: 'Opening hours, phone numbers and addresses that disagree; booking links that fail.',
    journeys: [
      { name: 'Book an appointment', steps: ['Home', 'Book', 'Booking tool'], risk: 'The booking tool is a separate service and the link to it breaks when the account or plan changes.' },
      { name: 'Find the details', steps: ['Home', 'Contact', 'Hours and address'], risk: 'Hours change for holidays and are updated on one page only.' },
      { name: 'See the prices', steps: ['Home', 'Services', 'Price list'], risk: 'A price rise is applied to the price list and not to the service descriptions.' },
    ],
    failures: [
      { title: 'Saturday hours differ between the footer and the contact page', detail: 'The footer says 9:00 to 17:00; the contact page says 9:00 to 13:00.', category: 'consistency', severity: 'high', confidence: 'suspected' },
      { title: '"Book online" leads to an expired booking page', detail: 'The external booking address answers 404.', category: 'journeys', severity: 'critical', confidence: 'confirmed' },
      { title: '“Get directions” leads to a page that no longer exists', detail: 'The link to a route page on another website answers “not found”.', category: 'navigation', severity: 'medium', confidence: 'confirmed' },
      { title: 'Text is small to read on a phone', detail: 'Much of the text on the price list is smaller than 12 pixels at phone size.', category: 'mobile', severity: 'low', confidence: 'suspected' },
    ],
    trace: { title: 'Journey trace · booking an appointment', steps: [
      { label: 'Home', path: '/', note: 'Loaded · 200', state: 'ok' },
      { label: 'Services', path: '/services', note: 'Loaded · 200', state: 'ok' },
      { label: 'Book online', path: '/book', note: 'Link answers 404', state: 'fault' },
      { label: 'Booking tool', path: 'third-party', note: 'Not reached', state: 'unreached' },
    ] },
    outOfReach: `${N} does not make an appointment. It also cannot know which opening hours are the right ones: it shows you both, and where each was found.`,
  },
];

export const useCaseBySlug = (slug: string) => USE_CASES.find((u) => u.slug === slug);
