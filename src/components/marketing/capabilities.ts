import type { Category } from '@/engine/types';

/** What a scan looks at, grouped by the eight report categories. Keep in step with the engine's detectors. */
export const CAPABILITIES: Array<{ category: Category; question: string; checks: string[] }> = [
  { category: 'availability', question: 'Can people get in at all?', checks: [
    'Whether each page loads, and the status code it answers with',
    'Redirects that end in an error or loop',
    'A site that cannot be reached: address, certificate or timeout',
  ] },
  { category: 'navigation', question: 'Does everything lead somewhere?', checks: [
    'Links that answer with an error, internal first',
    'Images that fail to load',
    'Buttons and links with no destination',
  ] },
  { category: 'journeys', question: 'Can a customer reach you?', checks: [
    'A route from the home page to contact, booking or checkout',
    'Main call-to-action buttons present and reachable on both screens',
    'Forms that have a visible way to send them (never submitted)',
  ] },
  { category: 'mobile', question: 'Does it work on a phone?', checks: [
    'Content wider than the screen, causing sideways scrolling',
    'Buttons covered by banners, chat bubbles or sticky bars',
    'Tap targets and text too small to use',
  ] },
  { category: 'performance', question: 'Is it quick enough to wait for?', checks: [
    'Time until the main content is visible, per page and device',
    'Layout that jumps around while loading',
    'Page weight and number of requests',
  ] },
  { category: 'consistency', question: 'Does the site agree with itself?', checks: [
    'Phone numbers, emails and addresses that differ between pages',
    'Opening hours or prices stated two different ways',
    'Out-of-date copyright years',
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
