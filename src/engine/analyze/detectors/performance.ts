import type { CheckResult, Detector, Evidence, FindingDraft, PageSnapshot, Viewport } from '../../types';
import { WHO, cmpStr, compact, every, getCtx, listUrls, mkCheck, pageShot, placeOf, plural, upperFirst, verb, viewsOf } from '../util';

export const PERF_THRESHOLDS = {
  /** Largest Contentful Paint (or load time) above this is "slower than recommended". */
  loadRecommendedMs: 2500,
  /** Above this the page is slow. */
  loadSlowMs: 4000,
  ttfbSlowMs: 1800,
  pageWeightBytes: 5_000_000,
  /** A single lab run is only called confirmed when the limit is exceeded by this factor, or on both viewports. */
  wideMargin: 1.5,
} as const;

const LAB_NOTE = 'These are lab measurements from a single run in our scanner browser, not data from your real visitors; results vary with network and device.';
const VP_LABEL: Record<Viewport, string> = { mobile: 'phone', desktop: 'desktop' };
const secs = (ms: number) => `${(ms / 1000).toFixed(1)} s`;

interface Sample { p: PageSnapshot; viewport: Viewport; value: number; metric: 'lcp' | 'load' }

export const performanceDetector: Detector = {
  id: 'performance',
  run(snapshot) {
    const ctx = getCtx(snapshot);
    const checks: CheckResult[] = [];
    const findings: FindingDraft[] = [];
    const T = PERF_THRESHOLDS;

    /* ---- page_load */
    {
      const perPage = ctx.loaded.map((p) => {
        const samples: Sample[] = [];
        for (const [vp, v] of viewsOf(p)) {
          // LCP when the browser reported one; otherwise full load time (a missing or zero LCP is "not reported").
          const usable = (n: number | null): n is number => typeof n === 'number' && Number.isFinite(n) && n > 0;
          const { lcpMs, loadMs } = v.timings;
          if (usable(lcpMs)) samples.push({ p, viewport: vp, value: lcpMs, metric: 'lcp' });
          else if (usable(loadMs)) samples.push({ p, viewport: vp, value: loadMs, metric: 'load' });
        }
        return { p, samples };
      }).filter((x) => x.samples.length > 0);
      const slow: Array<{ p: PageSnapshot; samples: Sample[]; max: number; confirmed: boolean }> = [];
      const borderline: Array<{ p: PageSnapshot; samples: Sample[]; max: number }> = [];
      for (const x of perPage) {
        const max = Math.max(...x.samples.map((s) => s.value));
        const over = x.samples.filter((s) => s.value > T.loadSlowMs);
        // Confirmed only from paint timings (LCP), never from the load event alone (a slow chat widget or map can hold
        // that up while the page is already visible), and never when the other screen size showed the same page
        // quickly: then the slow run may have been a one-off (an empty cache, a busy moment).
        const paintOnly = x.samples.every((s) => s.metric === 'lcp');
        const contradicted = x.samples.some((s) => s.value <= T.loadRecommendedMs);
        if (over.length > 0) slow.push({ ...x, max, confirmed: paintOnly && !contradicted && (max >= T.loadSlowMs * T.wideMargin || over.length >= 2) });
        else if (max > T.loadRecommendedMs) borderline.push({ ...x, max });
      }
      const byMax = <X extends { max: number; p: PageSnapshot }>(a: X, b: X) => b.max - a.max || cmpStr(a.p.url, b.p.url);
      slow.sort(byMax); borderline.sort(byMax);
      // Slowest sample first; the other viewport of the same page is kept as context.
      const metricEvidence = (list: Array<{ samples: Sample[] }>, threshold: number): Evidence[] => list.slice(0, 5).flatMap((x) => [...x.samples].sort((a, b) => b.value - a.value).map((s): Evidence => ({
        kind: 'metric', label: `${s.metric === 'lcp' ? 'Time until main content is visible (LCP)' : 'Time until the page finished loading'}, ${VP_LABEL[s.viewport]}`,
        value: Math.round(s.value), unit: 'ms', threshold, pageUrl: s.p.url,
      })));
      if (slow.length) {
        const top = slow.find((x) => x.p === ctx.home) ?? slow[0]!;
        const confirmed = slow.some((x) => x.confirmed);
        const onHome = slow.some((x) => x.p === ctx.home);
        // When most of the wait is the server's first answer, say so: one fix (the server) solves both findings.
        const ttfb = Math.max(0, ...viewsOf(slow[0]!.p).map(([, v]) => v.timings.ttfbMs ?? 0));
        const serverShare = ttfb > T.ttfbSlowMs && ttfb >= slow[0]!.max * 0.6
          ? ` Most of that time (${secs(ttfb)}) was spent waiting for your server to start answering, which is reported separately under server response; speeding up the server fixes both.` : '';
        // What the slowest number measures: the main content appearing (LCP), or only the whole page finishing (load).
        const topMetric = [...top.samples].sort((a, b) => b.value - a.value)[0]!.metric;
        const what = (m: Sample['metric'], their = 'its') => m === 'lcp' ? `to show ${their} main content` : 'to finish loading';
        const fast = slow[0]!.samples.find((s) => s.value <= T.loadRecommendedMs);
        const why = confirmed
          ? ' We count this as confirmed because the limit was exceeded by a wide margin or at both screen sizes.'
          : fast ? ` On ${VP_LABEL[fast.viewport]} the same page took only ${secs(fast.value)}, so the slow run may have been a one-off; treat this as a signal to verify.`
            : slow.every((x) => x.samples.every((s) => s.metric === 'load'))
              ? ' The browser did not report when the main content appeared, so this is the time until everything on the page (including slow add-ons such as maps or chat widgets) had loaded; the main content may have appeared sooner.'
              : ' The limit was exceeded at one screen size only and not by a wide margin, so treat this as a signal to verify.';
        findings.push({
          checkKey: 'performance.page_load', category: 'performance', fingerprintParts: ['performance.page_load', 'slow'],
          severity: onHome ? 'high' : 'medium', confidence: confirmed ? 'confirmed' : 'suspected',
          title: onHome ? `Your home page took ${secs(top.max)} ${what(topMetric)} in our test`
            : slow.length === 1 ? `${upperFirst(placeOf(top.p))} took ${secs(top.max)} ${what(topMetric)} in our test`
              : `${plural(slow.length, 'page')} took more than 4 seconds ${what(topMetric, 'their')} in our test`,
          explanation: `In our test, ${plural(slow.length, 'page')} needed more than 4 seconds ${slow.every((x) => x.samples.every((s) => s.metric === 'load')) ? 'to finish loading' : 'before the main content was visible'} (slowest: ${secs(slow[0]!.max)} on ${listUrls([slow[0]!.p.url], 1)}); 2.5 seconds or less is the usual recommendation.${serverShare} ${LAB_NOTE}${why}`,
          impact: 'Visitors on phones and slower connections may give up before the page appears, and slow pages can rank lower in search results.',
          recommendation: `Run the page through Google PageSpeed Insights to see what is slow for real visitors. The usual wins are compressing and resizing large pictures, removing unused scripts and widgets, and enabling caching. ${WHO.developer}.`,
          difficulty: 'hard', pageUrl: top.p.url, viewport: slow.some((x) => x.samples.filter((s) => s.value > T.loadSlowMs).length >= 2) ? 'both' : top.samples.find((s) => s.value > T.loadSlowMs)!.viewport,
          evidence: compact<Evidence>([...metricEvidence(slow, T.loadSlowMs), pageShot(top.p, undefined, 'The page that was measured')]),
          reproSteps: [`Open https://pagespeed.web.dev and enter ${top.p.url}.`, 'Compare the "Largest Contentful Paint" value with the 2.5 s recommendation.', 'Or open the page on a phone using mobile data and count the seconds until the main content appears.'],
          affectedCount: slow.length,
        });
      }
      if (borderline.length) {
        const top = borderline.find((x) => x.p === ctx.home) ?? borderline[0]!;
        findings.push({
          checkKey: 'performance.page_load', category: 'performance', fingerprintParts: ['performance.page_load', 'slower_than_recommended'],
          severity: 'low', confidence: 'suspected',
          title: `${plural(borderline.length, 'page')} loaded slower than recommended in our test`,
          explanation: `In our test, ${plural(borderline.length, 'page')} took between 2.5 and 4 seconds ${borderline.every((x) => x.samples.every((sm) => sm.metric === 'load')) ? 'to finish loading' : 'to show the main content'} (slowest: ${secs(borderline[0]!.max)} on ${listUrls([borderline[0]!.p.url], 1)}). ${LAB_NOTE}`,
          impact: 'Slightly slow pages can feel sluggish on phones and may cost some visitors, though many will still wait.',
          recommendation: `Check the page in Google PageSpeed Insights, which also shows data from real visitors when available. Compressing large pictures is usually the quickest improvement. ${WHO.developer}.`,
          difficulty: 'moderate', pageUrl: top.p.url, viewport: top.samples.filter((s) => s.value > T.loadRecommendedMs).length >= 2 ? 'both' : top.samples.find((s) => s.value > T.loadRecommendedMs)!.viewport,
          evidence: metricEvidence(borderline, T.loadRecommendedMs),
          reproSteps: [`Open https://pagespeed.web.dev and enter ${top.p.url}.`, 'Compare the "Largest Contentful Paint" value with the 2.5 s recommendation.'],
          affectedCount: borderline.length,
        });
      }
      const details = { pagesMeasured: perPage.length, slow: slow.length, slowerThanRecommended: borderline.length, thresholdsMs: { recommended: T.loadRecommendedMs, slow: T.loadSlowMs }, measurement: 'lab, single run' };
      if (perPage.length === 0) checks.push(mkCheck('performance.page_load', 'untested', 'No load timings were recorded, so speed could not be judged.'));
      else if (slow.some((x) => x.confirmed)) checks.push(mkCheck('performance.page_load', 'failed', `${plural(slow.length, 'page')} of ${perPage.length} took more than 4 s to show the main content in our single lab run.`, details));
      else if (slow.length || borderline.length) checks.push(mkCheck('performance.page_load', 'suspected', `${plural(slow.length + borderline.length, 'page')} of ${perPage.length} loaded slower than the 2.5 s recommendation in our single lab run.`, details));
      else checks.push(mkCheck('performance.page_load', 'passed', `${every(perPage.length, 'page')} measured showed ${verb(perPage.length, 'its', 'their')} main content within 2.5 s in our single lab run.`, details));
    }

    /* ---- server_response */
    {
      const rows = ctx.loaded.map((p) => {
        const vals = viewsOf(p).map(([vp, v]) => ({ vp, ttfb: v.timings.ttfbMs })).filter((x): x is { vp: Viewport; ttfb: number } => typeof x.ttfb === 'number' && Number.isFinite(x.ttfb) && x.ttfb >= 0);
        return { p, vals, max: vals.length ? Math.max(...vals.map((x) => x.ttfb)) : 0 };
      }).filter((x) => x.vals.length > 0);
      // As for load times: one slow answer while the other screen size got a quick one (a cold cache, a busy moment)
      // is a signal, not a confirmed slow server.
      const slow = rows.filter((x) => x.max > T.ttfbSlowMs).map((x) => ({
        ...x, confirmed: !x.vals.some((v) => v.ttfb <= T.ttfbSlowMs) && (x.max >= T.ttfbSlowMs * T.wideMargin || x.vals.filter((v) => v.ttfb > T.ttfbSlowMs).length >= 2),
      })).sort((a, b) => b.max - a.max || cmpStr(a.p.url, b.p.url));
      if (rows.length === 0) checks.push(mkCheck('performance.server_response', 'untested', 'No server response timings were recorded.'));
      else if (slow.length === 0) checks.push(mkCheck('performance.server_response', 'passed', `The server started responding within 1.8 s on all ${plural(rows.length, 'page')} in our single lab run.`, { pagesMeasured: rows.length, thresholdMs: T.ttfbSlowMs }));
      else {
        const confirmed = slow.some((x) => x.confirmed);
        const top = slow[0]!;
        findings.push({
          checkKey: 'performance.server_response', category: 'performance', fingerprintParts: ['performance.server_response'],
          severity: 'medium', confidence: confirmed ? 'confirmed' : 'suspected',
          title: `Your server took ${secs(top.max)} to start responding in our test`,
          explanation: `On ${listUrls(slow.map((x) => x.p.url))} the server needed more than 1.8 seconds before sending the first byte of the page (slowest: ${secs(top.max)}). Nothing can appear on screen until then. ${LAB_NOTE}${(() => {
            const quick = top.vals.find((v) => v.ttfb <= T.ttfbSlowMs);
            return confirmed ? '' : quick ? ` On ${VP_LABEL[quick.vp]} the same page answered in ${secs(quick.ttfb)}, so the slow answer may have been a one-off (for example an empty cache); treat this as a signal to verify.` : ' The limit was exceeded once and not by a wide margin, so treat this as a signal to verify.';
          })()}`,
          impact: 'Every visitor waits this long before anything happens, on top of the time the page itself needs to display.',
          recommendation: `Ask your hosting provider about server response time. Common fixes are enabling page caching, upgrading an overloaded hosting plan, or removing slow plugins. ${WHO.host}.`,
          difficulty: 'hard', pageUrl: top.p.url, viewport: 'both',
          evidence: slow.slice(0, 5).flatMap((x) => x.vals.map((v): Evidence => ({ kind: 'metric', label: `Server response time (time to first byte), ${VP_LABEL[v.vp]}`, value: Math.round(v.ttfb), unit: 'ms', threshold: T.ttfbSlowMs, pageUrl: x.p.url }))),
          reproSteps: [`Open https://pagespeed.web.dev and enter ${top.p.url}.`, 'Look for "Reduce initial server response time" in the results.'],
          affectedCount: slow.length,
        });
        checks.push(mkCheck('performance.server_response', confirmed ? 'failed' : 'suspected', `The server took more than 1.8 s to start responding on ${plural(slow.length, 'page')} of ${rows.length} in our single lab run.`, { pagesMeasured: rows.length, slow: slow.length, thresholdMs: T.ttfbSlowMs }));
      }
    }

    /* ---- page_weight */
    {
      const rows = ctx.loaded.map((p) => {
        const vals = viewsOf(p).map(([, v]) => v.timings.transferBytes).filter((b): b is number => typeof b === 'number' && Number.isFinite(b) && b > 0);
        return { p, bytes: vals.length ? Math.max(...vals) : 0 };
      }).filter((x) => x.bytes > 0);
      const heavy = rows.filter((x) => x.bytes > T.pageWeightBytes).sort((a, b) => b.bytes - a.bytes || cmpStr(a.p.url, b.p.url));
      if (rows.length === 0) checks.push(mkCheck('performance.page_weight', 'untested', 'Download size was not recorded for any page.'));
      else if (heavy.length === 0) checks.push(mkCheck('performance.page_weight', 'passed', `${every(rows.length, 'page')} measured ${verb(rows.length, 'is', 'are')} under 5 MB to download.`, { pagesMeasured: rows.length }));
      else {
        const top = heavy[0]!;
        const mb = (b: number) => Math.round(b / 100_000) / 10;
        findings.push({
          checkKey: 'performance.page_weight', category: 'performance', fingerprintParts: ['performance.page_weight'],
          severity: 'low', confidence: 'suspected',
          title: `${plural(heavy.length, 'page')} ${heavy.length === 1 ? 'is' : 'are'} very large to download (up to ${mb(top.bytes)} MB)`,
          explanation: `Loading ${listUrls(heavy.map((x) => x.p.url))} transferred more than 5 MB of data in our test (largest: ${mb(top.bytes)} MB). Large pictures or videos are the usual cause. This was measured for one load with an empty cache.`,
          impact: 'Heavy pages load slowly on mobile data and use up visitors\' data allowance.',
          recommendation: `Resize and compress large pictures before uploading (most should be well under 300 KB) and let videos load only when played. ${WHO.editor}.`,
          difficulty: 'moderate', pageUrl: top.p.url, viewport: 'both',
          evidence: heavy.slice(0, 5).map((x): Evidence => ({ kind: 'metric', label: 'Data downloaded to show the page', value: mb(x.bytes), unit: 'MB', threshold: 5, pageUrl: x.p.url })),
          reproSteps: [`Open https://pagespeed.web.dev and enter ${top.p.url}.`, 'Look for "Avoid enormous network payloads" in the results.'],
          affectedCount: heavy.length,
        });
        checks.push(mkCheck('performance.page_weight', 'suspected', `${plural(heavy.length, 'page')} of ${rows.length} transferred more than 5 MB.`, { pagesMeasured: rows.length, heavy: heavy.length }));
      }
    }

    return { checks, findings };
  },
};
