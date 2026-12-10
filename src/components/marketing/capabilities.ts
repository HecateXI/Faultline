import type { Category } from '@/engine/types';

/** What a scan looks at, grouped by the eight report categories. Keep in step with the engine's detectors. */
export const CAPABILITIES: Array<{ category: Category; question: string; checks: string[] }> = [
  { category: 'availability', question: 'Can people get in at all?', checks: [
    'Whether the site can be reached at all',
    'Pages that answer with a server error or an error page',
    'Whether the site is served over a secure connection',
  ] },
  { category: 'navigation', question: 'Does everything lead somewhere?', checks: [
    'Links that lead to a missing page, internal first',
    'Images that fail to display',
    'Buttons and menu links with no destination',
  ] },
  { category: 'journeys', question: 'Can a customer reach you?', checks: [
    'A route from the home page to working contact details',
    'Main buttons such as “Book now” lead to a page that loads',
    'Forms are complete and can be sent (never submitted)',
  ] },
  { category: 'mobile', question: 'Does it work on a phone?', checks: [
    'Content wider than the screen, causing sideways scrolling',
    'Buttons covered by banners, chat bubbles or sticky bars',
    'Tap targets and text too small to use',
  ] },
  { category: 'performance', question: 'Is it quick enough to wait for?', checks: [
    'Time until the main content is visible, per page and device',
    'How quickly the server answers',
    'Pages that are heavier than they need to be',
  ] },
  { category: 'consistency', question: 'Does the site agree with itself?', checks: [
    'Phone numbers, emails and addresses that differ between pages',
    'Opening hours or prices stated two different ways',
    'Out-of-date copyright years and leftover placeholder text',
  ] },
  { category: 'accessibility', question: 'Can everyone use it?', checks: [
    'Automated checks using the open-source axe-core rules',
    'Missing form labels, image descriptions and low contrast',
    'Covers part of the criteria only: not a compliance audit',
  ] },
  { category: 'errors', question: 'Is anything visibly failing?', checks: [
    'Error messages shown to visitors on the page',
    'Script errors in the browser console',
    'Files that fail to load: scripts, styles, fonts',
  ] },
];
