/**
 * Automated accessibility checks (axe-core results recorded by the collector). Wording follows the
 * messaging rules: "automated checks found N issues; automated checks cover only part of the criteria".
 * We never claim a site is accessible or compliant.
 */
import type { A11yViolation, CheckResult, Detector, Evidence, FindingDraft, PageSnapshot, Severity, Viewport } from '../../types';
import { WHO, capFindings, clip, cmpStr, compact, getCtx, isKeyPage, listUrls, mkCheck, pageShot, plural, uniq, viewsOf, worst } from '../util';
import type { CheckKey } from '../catalog';

type A11yKey = 'a11y.images_alt' | 'a11y.contrast' | 'a11y.form_labels' | 'a11y.document' | 'a11y.other';
const A11Y_KEYS: A11yKey[] = ['a11y.images_alt', 'a11y.contrast', 'a11y.form_labels', 'a11y.document', 'a11y.other'];

/** axe-core rule ids per check. Everything else goes to a11y.other (serious/critical only). */
export const AXE_RULES: Record<Exclude<A11yKey, 'a11y.other'>, string[]> = {
  'a11y.images_alt': ['image-alt', 'input-image-alt', 'area-alt', 'role-img-alt', 'svg-img-alt', 'object-alt'],
  'a11y.contrast': ['color-contrast', 'color-contrast-enhanced', 'link-in-text-block'],
  'a11y.form_labels': ['label', 'select-name', 'aria-input-field-name', 'form-field-multiple-labels', 'label-title-only', 'aria-toggle-field-name'],
  'a11y.document': ['html-has-lang', 'html-lang-valid', 'html-xml-lang-mismatch', 'valid-lang', 'document-title'],
};
export function a11yKeyFor(ruleId: string): A11yKey {
  for (const [k, ids] of Object.entries(AXE_RULES) as Array<[A11yKey, string[]]>) if (ids.includes(ruleId)) return k;
  return 'a11y.other';
}

/** Who is affected, in one plain sentence (no claim beyond what the rule tests). */
const WHO_AFFECTED: Record<A11yKey, string> = {
  'a11y.images_alt': 'This affects people who use a screen reader, which reads the page aloud.',
  'a11y.contrast': 'This affects people with less sharp eyesight, and anyone reading on a phone in bright light.',
  'a11y.form_labels': 'This affects people who use a screen reader or voice control to fill in forms.',
  'a11y.document': 'This affects people who use a screen reader, and anyone looking for the page among open tabs or in search results.',
  'a11y.other': 'This affects people who rely on assistive technology such as screen readers.',
};
/** Rule-specific impact and fix where one check covers rules with different consequences. */
const RULE_TEXT: Record<string, { impact: string; fix: string }> = {
  'html-has-lang': {
    impact: 'Screen readers have to guess the language of the page and may read it aloud with the wrong pronunciation.',
    fix: 'Set the page language (the lang attribute on the page, for example lang="en"), usually a single setting in the theme or site settings.',
  },
  'html-lang-valid': {
    impact: 'Screen readers may read the page aloud with the wrong pronunciation.',
    fix: 'Correct the page language code (the lang attribute, for example "en", "nl" or "fr-BE") in the theme or site settings.',
  },
  'document-title': {
    impact: 'A page without a title shows no name in the browser tab or in search results, and screen reader users hear no page name when it opens.',
    fix: 'Give the page a short descriptive title, usually in the page settings or the SEO settings of your site editor.',
  },
};

const PLAIN: Record<A11yKey, { what: string; impact: string; fix: string }> = {
  'a11y.images_alt': {
    what: 'images without a text description',
    impact: 'People who use a screen reader hear nothing useful for these images (or the file name), so information or links carried by the images are lost to them.',
    fix: 'Add a short description (alt text) to each meaningful image in your site editor; purely decorative images can be marked as decorative.',
  },
  'a11y.contrast': {
    what: 'text with too little contrast against its background',
    impact: 'Pale text on a light background (or dark on dark) is hard to read for many people, especially on a phone outdoors or with less sharp eyesight.',
    fix: 'Darken the text or lighten the background (or the other way round) until the contrast ratio is at least 4.5 to 1 for normal text. A free contrast checker shows the ratio.',
  },
  'a11y.form_labels': {
    what: 'form fields without a label',
    impact: 'Screen reader and voice-control users cannot tell what to type into these fields, so they may not be able to send the form.',
    fix: 'Give every field a visible label connected to it (most form builders have a "label" setting; a placeholder alone is not enough).',
  },
  'a11y.document': {
    what: 'pages without a declared language or title',
    impact: 'Screen readers may read the page with the wrong pronunciation, and a missing title makes the page hard to find among open tabs and in search results.',
    fix: 'Set the page language (the lang attribute on the page) and give every page a descriptive title, usually in the theme or SEO settings.',
  },
  'a11y.other': {
    what: 'other accessibility problems rated serious',
    impact: 'Some visitors who rely on assistive technology may be unable to use parts of these pages.',
    fix: 'Follow the rule explanation linked in the evidence; most of these are fixed in the theme or page template.',
  },
};

interface Hit { page: PageSnapshot; viewport: Viewport; v: A11yViolation }

const have = (n: number) => (n === 1 ? 'has' : 'have');
/** Titles say what a visitor experiences, with the element count from the automated rule. */
function titleFor(key: A11yKey, ruleId: string, nodes: number, help: string, pages: number): string {
  const onPages = pages > 1 ? ` on ${pages} pages` : '';
  switch (key) {
    case 'a11y.images_alt': return `${plural(nodes, 'image')}${onPages} ${have(nodes)} no text description for screen readers`;
    // The rule measures a contrast ratio below the WCAG minimum; how hard that is to read depends on the reader.
    case 'a11y.contrast': return `${plural(nodes, 'piece')} of text${onPages} ${have(nodes)} less contrast than the accessibility minimum`;
    case 'a11y.form_labels': return ruleId === 'select-name'
      ? `${nodes === 1 ? 'A drop-down list' : `${nodes} drop-down lists`}${onPages} in a form ${have(nodes)} no label for screen readers`
      : `${plural(nodes, 'form field')}${onPages} ${have(nodes)} no label for screen readers`;
    case 'a11y.document': return ruleId === 'document-title'
      ? `${pages > 1 ? `${pages} pages have` : 'A page has'} no title`
      : ruleId === 'html-has-lang'
        ? (pages > 1 ? `${pages} pages do not say which language they are written in` : 'A page does not say which language it is written in')
        : (pages > 1 ? `${pages} pages declare their language incorrectly` : 'A page declares its language incorrectly');
    default: return `Automated checks flagged ${plural(nodes, 'element')}${onPages}: ${clip(help, 80).replace(/\.$/, '')}`;
  }
}

export const accessibilityDetector: Detector = {
  id: 'accessibility',
  run(snapshot) {
    const ctx = getCtx(snapshot);
    const checks: CheckResult[] = [];
    const findings: FindingDraft[] = [];
    // One result per page: prefer the desktop run, fall back to mobile when only that one exists.
    const audited: Array<{ page: PageSnapshot; viewport: Viewport; violations: A11yViolation[] }> = [];
    for (const p of ctx.loaded) {
      const run = viewsOf(p).find(([, v]) => v.a11y !== null && v.a11y !== undefined);
      if (run) audited.push({ page: p, viewport: run[0], violations: run[1].a11y ?? [] });
    }
    if (audited.length === 0) {
      const why = ctx.loaded.length === 0 ? 'No page loaded' : 'Automated accessibility checks were not run in this scan';
      for (const k of A11Y_KEYS) checks.push(mkCheck(k as CheckKey, 'untested', `${why}, so this could not be checked.`));
      return { checks, findings };
    }
    const byKey = new Map<A11yKey, Map<string, Hit[]>>();
    for (const a of audited) {
      for (const v of a.violations) {
        const key = a11yKeyFor(v.id);
        if (key === 'a11y.other' && v.impact !== 'serious' && v.impact !== 'critical') continue;
        const rules = byKey.get(key) ?? new Map<string, Hit[]>();
        rules.set(v.id, [...(rules.get(v.id) ?? []), { page: a.page, viewport: a.viewport, v }]);
        byKey.set(key, rules);
      }
    }
    for (const key of A11Y_KEYS) {
      const rules = byKey.get(key);
      if (!rules || rules.size === 0) {
        checks.push(mkCheck(key as CheckKey, 'passed', `Automated checks of ${plural(audited.length, 'page')} found no ${PLAIN[key].what} (automated checks cover only part of accessibility).`, { pagesAudited: audited.length }));
        continue;
      }
      const own: FindingDraft[] = [];
      for (const [ruleId, hits] of Array.from(rules.entries()).sort((a, b) => cmpStr(a[0], b[0]))) {
        const pages = uniq(hits.map((h) => h.page.url));
        const nodes = hits.reduce((n, h) => n + Math.max(1, h.v.nodeCount), 0);
        const serious = hits.some((h) => h.v.impact === 'serious' || h.v.impact === 'critical');
        const keyPage = hits.some((h) => isKeyPage(h.page));
        const severity: Severity = serious && (keyPage || pages.length >= 3 || nodes >= 10) ? 'medium' : 'low';
        const first = hits.find((h) => isKeyPage(h.page)) ?? hits[0]!;
        own.push({
          checkKey: key, category: 'accessibility', fingerprintParts: [key, ruleId],
          severity, confidence: 'confirmed',
          title: titleFor(key, ruleId, nodes, first.v.help, pages.length),
          explanation: `The automated rule "${clip(first.v.help, 120)}" (${ruleId}) flagged ${plural(nodes, 'element')} on ${listUrls(pages)}. ${WHO_AFFECTED[key]} Automated checks cover only part of accessibility; this is not a full audit.`,
          impact: RULE_TEXT[ruleId]?.impact ?? PLAIN[key].impact,
          recommendation: `${RULE_TEXT[ruleId]?.fix ?? PLAIN[key].fix} ${key === 'a11y.contrast' || key === 'a11y.other' || ruleId.startsWith('html-') ? WHO.developer : WHO.editor}. Rule explanation: ${first.v.helpUrl}`,
          difficulty: key === 'a11y.images_alt' || key === 'a11y.form_labels' ? 'easy' : 'moderate',
          pageUrl: first.page.url, viewport: 'both',
          evidence: compact<Evidence>([
            { kind: 'element', selector: clip(first.v.sampleSelector, 300), pageUrl: first.page.url, html: clip(first.v.sampleHtml, 300), note: `Example element (rule ${ruleId}, impact: ${first.v.impact})` },
            { kind: 'metric', label: `Elements flagged by rule ${ruleId}`, value: nodes, unit: 'elements', pageUrl: first.page.url },
            ...hits.filter((h) => h !== first).slice(0, 3).map((h): Evidence => ({ kind: 'element', selector: clip(h.v.sampleSelector, 300), pageUrl: h.page.url, html: clip(h.v.sampleHtml, 300), note: `${plural(h.v.nodeCount, 'element')} on this page` })),
            pageShot(first.page, first.viewport, 'Page checked by the automated rule'),
          ]),
          reproSteps: [`Open ${first.page.url}.`, `Find the element ${clip(first.v.sampleSelector, 120)} (for example with the browser's "Inspect" tool).`, `Check it against the rule explanation at ${first.v.helpUrl}.`],
          affectedCount: pages.length,
        });
      }
      findings.push(...capFindings(own, (rest) => ({
        checkKey: key, category: 'accessibility', fingerprintParts: [key, 'more'],
        severity: worst(rest.map((f) => f.severity)), confidence: 'confirmed',
        title: `${plural(rest.length, 'more automated accessibility rule')} flagged problems`,
        explanation: `Besides the problems listed separately, ${plural(rest.length, 'further rule')} found issues. Automated checks cover only part of accessibility.`,
        impact: PLAIN[key].impact,
        recommendation: `Work through the listed rules with your developer. ${WHO.developer}.`,
        difficulty: 'moderate', viewport: 'both',
        evidence: rest.map((f) => f.evidence[0]!).slice(0, 15),
        reproSteps: ['Open each page listed in the evidence.', 'Inspect the element named there.'],
        affectedCount: rest.length,
      })));
      const nodes = Array.from(rules.values()).flat().reduce((n, h) => n + Math.max(1, h.v.nodeCount), 0);
      checks.push(mkCheck(key as CheckKey, 'failed', `Automated checks found ${plural(nodes, 'element')} with ${PLAIN[key].what} (${plural(rules.size, 'rule')}, ${plural(uniq(Array.from(rules.values()).flat().map((h) => h.page.url)).length, 'page')}).`,
        { pagesAudited: audited.length, rules: Array.from(rules.keys()).sort(), elements: nodes }));
    }
    return { checks, findings };
  },
};
