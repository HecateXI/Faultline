export interface FaqItem { q: string; a: string }
export interface FaqGroup { id: string; title: string; items: FaqItem[] }

export const FAQ_GROUPS: FaqGroup[] = [
  { id: 'scan', title: 'The scan', items: [
    { q: 'What does Faultline actually do to my website?', a: 'It opens your public pages in a real browser, once at phone size and once at desktop size, the way a visitor would. It follows links it finds on your own site, checks that links and images load, measures how long pages take, reads the text for contradictions, and takes screenshots. It does not type into anything, press submit, sign in or buy.' },
    { q: 'Is it safe to run on a live website?', a: 'Yes. A scan is read-only and deliberately small: a free scan visits at most five pages, waits between requests, and stops after ninety seconds. To your server it looks like one slow, polite visitor.' },
    { q: 'Do I need to install anything or give you access?', a: 'No. A scan needs only the public address of the site. There is no plugin, no script to add, and no password to share.' },
    { q: 'How long does a scan take?', a: 'A free scan is capped at ninety seconds of browsing, plus a short wait if other scans are queued. Larger scans on paid plans are capped at five to eight minutes depending on the plan.' },
    { q: 'Can I scan a website that is not mine?', a: 'Only if you own it or are permitted to assess it. Scans only ever read public pages, but our terms ask you to scan sites you are responsible for or have a legitimate reason to review, such as an agency preparing a proposal. Any site owner can block the scanner or ask to be excluded on the scanner page.' },
    { q: 'Does it test my contact form or checkout?', a: 'It checks that the form or checkout can be found, is visible, is not covered by something else, and has a way to send it. It never sends it. Testing a real submission needs your permission and proof that the site is yours; that is on the roadmap, not in the product today.' },
  ] },
  { id: 'report', title: 'The report', items: [
    { q: 'What is the difference between confirmed, suspected and not tested?', a: 'Confirmed means the scanner observed the failure directly and kept the evidence, for example a link that answered with a 404. Suspected means there is a strong signal a person should look at, for example two different prices on two pages, where only you know which is right. Not tested means the check could not run, and it is shown as exactly that: never as a pass, never as a fail.' },
    { q: 'How is the health score calculated?', a: 'Each of the eight categories starts at 100 and loses points for every failed or suspected check, weighted by how much the check matters. The overall score combines the categories that could be tested. Checks that could not run are excluded and listed separately, and every deduction is shown in the report so you can trace the number back to its causes.' },
    { q: 'Can a finding be wrong?', a: 'Yes. A scan is one automated visit from one location at one moment. Sites sometimes behave differently for different visitors, and a "suspected" finding is by definition a question for you. Every finding shows its evidence so you can judge it yourself in a few seconds.' },
    { q: 'Will it tell me how much money I am losing?', a: 'No. Nobody can know that from the outside, and a figure would be invented. The report describes what a customer would run into and ranks issues by how badly they block someone from contacting, booking or buying.' },
    { q: 'Is this an SEO audit or a security scan?', a: 'Neither. Faultline does not score keywords or rankings, and it does not look for security vulnerabilities. It looks for things that stop or confuse a customer who is already on your site.' },
    { q: 'Who can see my report?', a: 'Anyone who has the link, and nobody else. The address contains a long random token, reports are excluded from search engines, and there is no public list of scanned sites.' },
  ] },
  { id: 'plans', title: 'Accounts and pricing', items: [
    { q: 'What do I get by creating an account?', a: 'A place where your site and its reports are kept, a history of issues from one scan to the next, and the ability to re-test after a fix. Paid plans add scheduled scans, more pages per scan and longer history.' },
    { q: 'How do I pay?', a: 'Online checkout is not live yet. During early access, paid plans are switched on by hand: request access, we reply personally, and you receive an ordinary invoice. Prices are introductory and exclude VAT.' },
    { q: 'Do you fix the problems too?', a: 'The report is written so that you, your web builder or your agency can fix things without us. If you would rather hand it over, a fix-it service is available on request and quoted individually. Ask through the contact page.' },
  ] },
  { id: 'scanned', title: 'If your site was scanned', items: [
    { q: 'I saw FaultlineBot in my logs. What is it?', a: 'It is this scanner. Someone asked for a report on that address, or the site is being monitored from a Faultline account. The scanner page explains exactly what it does, and how to block it.' },
    { q: 'How do I stop Faultline scanning my site?', a: 'Add two lines to your robots.txt file (the exact lines are on the scanner page); the scanner reads that file before every scan, so it takes effect immediately. You can also send an opt-out request from that page. Requests are reviewed by hand, confirmed by email, and then apply to the whole domain.' },
  ] },
];

export const FAQ_TEASER: string[] = [
  'What does Faultline actually do to my website?',
  'What is the difference between confirmed, suspected and not tested?',
  'Does it test my contact form or checkout?',
  'Will it tell me how much money I am losing?',
];

export const ALL_FAQ = FAQ_GROUPS.flatMap((g) => g.items);
