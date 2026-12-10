import type { ReactNode } from 'react';
import { EVIDENCE_ICON } from '@/components/icons';
import { ConfidenceBadge, SeverityBadge } from '@/components/ui/badge';
import { BRAND } from '@/lib/brand';
import { cn } from '@/lib/cn';
import { MiniSite } from '@/components/marketing/demo/mini-site';
import { EXAMPLE, FOUND_ORDER, NATIVE, PAGE_PATH } from '@/components/marketing/demo/example';
import { Crop } from './crop';
import { BrowserFrame, PhoneFrame } from './device';
import { StoryDirector } from './director';
import { InViewMarker } from './in-view';
import { ExampleReport } from './report';
import { StageScene, coveredGhost } from './scene';
import { STAGE_SPOT } from './stage-config';
import st from './story.module.css';

const STORY_ID = 'story';
const EVIDENCE_NAME = { screenshot: 'Screenshot', element: 'Element', http: 'HTTP status', comparison: 'Two pages compared', console: 'Console error', metric: 'Measurement' } as const;

/**
 * Homepage acts 1-4: "Everything looks fine." -> "Until you look closer." -> "{BRAND} finds what others miss."
 * -> "Know exactly what to fix." One server-rendered story; on large screens with motion allowed it becomes
 * a sticky stage driven by scroll (director.tsx), everywhere else it is a readable stack of scenes.
 */
export function Story() {
  return (
    <section id={STORY_ID} aria-label={`How ${BRAND.name} inspects a website: a fictional example`} className={st.story}>
      <div className={st.track} data-track>
        <div className={st.sticky} data-sticky>
          <div className={st.frame}>
            <div className={st.sceneSlot} aria-hidden="true"><StageScene /></div>

            <div className={st.acts}>
              <Act n={0} title="Everything looks fine.">
                Meet {EXAMPLE.name}, a made-up physiotherapy studio. The site loads, looks sharp and puts “Book now” front and centre. On the owner’s own laptop and phone, nothing seems wrong.
              </Act>
              <FlowBlock><FlowComposition /></FlowBlock>

              <Act n={1} title="Until you look closer.">
                A page is built in layers: the content, the links and buttons on it, things loaded from elsewhere, and banners that sit on top. A first-time visitor gets all of them, on a phone as well as a desktop.
              </Act>
              <FlowBlock><FlowExplode /></FlowBlock>

              <Act n={2} title={`${BRAND.name} finds what others miss.`} after={<FindingsLog />}>
                A real browser visits like a customer would, page by page, at phone and desktop size. Every problem is kept with its evidence and labelled confirmed or suspected.
              </Act>

              <Act n={3} title="Know exactly what to fix.">
                Ranked by how badly each problem stops someone booking, buying or getting in touch. Each one says what a customer runs into and what to do about it.
              </Act>
            </div>

            <ExampleReport className={cn(st.report, 'mx-auto w-full max-w-page px-gutter pb-section pt-12 sm:pt-16')} panelClassName={st.reportPanel} />
          </div>
        </div>
      </div>
      <StoryDirector id={STORY_ID} />
      <InViewMarker scope={STORY_ID} />
    </section>
  );
}

function Act({ n, title, children, after }: { n: number; title: string; children: ReactNode; after?: ReactNode }) {
  return (
    <div className={cn(st.act, 'mx-auto w-full max-w-page px-gutter pt-section')} data-act={n}>
      <div className={st.actInner} data-act-inner>
        <h2 className={cn(st.actHeadline, 'display-l max-w-[14ch] text-ink')}>{title}</h2>
        <p className="lede mt-6 max-w-[34rem] lg:mt-7">{children}</p>
        {after}
      </div>
    </div>
  );
}

function FlowBlock({ children }: { children: ReactNode }) {
  return <div className={cn(st.flowOnly, 'mx-auto w-full max-w-page px-gutter pt-12 sm:pt-16')}>{children}</div>;
}

/** Act 1 (flow): desktop and phone side by side, the owner's view. */
function FlowComposition() {
  return (
    <figure className="m-0">
      <div aria-hidden="true" className={st.flowStage}>
        <BrowserFrame path="/" className="absolute" style={{ left: 'calc(var(--su) * 10)', top: 'calc(var(--su) * 30)', width: 'calc(var(--su) * 760)' }}>
          <MiniSite viewport="desktop" page="home" />
        </BrowserFrame>
        <PhoneFrame className="absolute" style={{ left: 'calc(var(--su) * 724)', top: 'calc(var(--su) * 150)', width: 'calc(var(--su) * 262)' }}>
          <MiniSite viewport="mobile" page="home" radius={44} />
        </PhoneFrame>
      </div>
      <figcaption className="mt-3 text-xs font-[560] text-ink-3">{EXAMPLE.label}. The owner’s view on a laptop and a phone.</figcaption>
    </figure>
  );
}

/** Act 2 (flow): the phone page pulled apart into its layers. */
function FlowExplode() {
  const labels: Array<[string, string]> = [['page', 'The page'], ['controls', 'Links and buttons'], ['overlay', 'Cookie banner on top']];
  return (
    <figure className="m-0">
      <div aria-hidden="true" className={cn(st.explode, 'relative mx-auto flex aspect-[1/1] max-w-[34rem] items-center justify-center overflow-hidden sm:aspect-[5/4]')} data-observe>
        <div className={cn(st.explodeWorld, 'relative w-[40%]')}>
          <PhoneFrame>
            <MiniSite viewport="mobile" page="home" visitor ghost radius={44} />
            {labels.map(([z, text], i) => (
              <span key={z} data-z={z} className="absolute left-[104%] flex items-center gap-2 whitespace-nowrap text-[11px] font-[560] text-ink-2 sm:text-xs" style={{ top: `${58 + i * 3}%` }}>
                <span className="h-px w-5 bg-line-strong" />{text}
              </span>
            ))}
          </PhoneFrame>
        </div>
      </div>
      <figcaption className="mt-3 text-xs font-[560] text-ink-3">{EXAMPLE.short}. A first-time visitor’s phone, layer by layer: the cookie banner sits on top of “Book now”, and the opening-hours table runs past the edge of the screen.</figcaption>
    </figure>
  );
}

/** Act 3: the problems, in the order the scan comes across them. Compact log on the stage; evidence rows in flow. */
function FindingsLog() {
  return (
    <ol className={cn(st.log, 'mt-8')} aria-label={`Problems found on the ${EXAMPLE.name} example`}>
      {FOUND_ORDER.map((p) => {
        const { viewport } = STAGE_SPOT[p.id];
        const spot = p.spots[viewport]!;
        const kinds = [...new Set(p.evidence[viewport]!.map((e) => e.kind))];
        return (
          <li key={p.id} data-log={p.id} className={st.logRow}>
            <span data-log-mark aria-hidden="true" className={st.logMark} />
            <div className={cn(st.flowOnly, st.cropDraw)} data-observe>
              <Crop id={p.id} viewport={viewport} aspect={16 / 10} className="rounded-md border border-line" spotClassName={st.drawSpot} spotChildren={coveredGhost} />
            </div>
            <div className="min-w-0">
              <div className={cn(st.logBadges, 'flex flex-wrap items-center gap-1.5')}>
                <SeverityBadge severity={p.severity} />
                <ConfidenceBadge confidence={p.confidence} />
              </div>
              <h3 className={cn(st.logTitle, 'mt-2 font-[600] text-ink')}>{p.title}</h3>
              <p className={cn(st.flowOnly, 'diag mt-1.5')}>{viewport === 'mobile' ? 'phone' : 'desktop'} {NATIVE[viewport].w}×{NATIVE[viewport].h} · {spot.page === 'home' ? '/' : PAGE_PATH[spot.page]}</p>
              <p className={cn(st.flowOnly, 'mt-2 text-sm leading-6 text-ink-2')}>{p.impact}</p>
              <p className={cn(st.flowOnly, 'mt-2 flex flex-wrap gap-x-3 gap-y-1 text-xs text-ink-3')}>
                {kinds.map((k) => { const I = EVIDENCE_ICON[k]; return <span key={k} className="inline-flex items-center gap-1"><I size={13} aria-hidden="true" />{EVIDENCE_NAME[k]}</span>; })}
              </p>
            </div>
          </li>
        );
      })}
    </ol>
  );
}
