import type { Viewport } from '@/engine/types';
import { EVIDENCE_ICON } from '@/components/icons';
import { ConfidenceBadge, SeverityBadge, SeverityGlyph } from '@/components/ui/badge';
import { cn } from '@/lib/cn';
import { MiniSite } from '@/components/marketing/demo/mini-site';
import { EXAMPLE, FOUND_ORDER, NATIVE, PAGE_PATH, keyEvidence, type ProblemId } from '@/components/marketing/demo/example';
import { BrowserFrame, PhoneFrame } from './device';
import { Crop } from './crop';
import st from './story.module.css';
import { LAYOUT, STAGE_SPOT, type StageDevice } from './stage-config';

const EVIDENCE_NAME = { screenshot: 'Screenshot', element: 'Element', http: 'HTTP status', comparison: 'Two pages compared', console: 'Console error', metric: 'Measurement' } as const;

const su = (n: number) => `calc(var(--su) * ${n})`;

/** A hairline fracture across a problem region: graphite core with a faint spectral edge (diagnostic only). */
function Crack({ seed }: { seed: number }) {
  const d = seed % 2 === 0 ? 'M0 62 L22 48 L31 57 L52 30 L63 41 L84 18 L100 26' : 'M0 30 L18 44 L34 33 L49 58 L67 45 L82 66 L100 54';
  return (
    <svg data-crack viewBox="0 0 100 80" preserveAspectRatio="none" className={cn(st.crack, 'inset-0 size-full')}>
      <path d={d} fill="none" stroke="var(--spectral-1)" strokeWidth="2.2" vectorEffect="non-scaling-stroke" opacity="0.5" transform="translate(0.8 0.8)" />
      <path d={d} fill="none" stroke="var(--spectral-4)" strokeWidth="2.2" vectorEffect="non-scaling-stroke" opacity="0.55" transform="translate(-0.8 -0.6)" />
      <path d={d} fill="none" stroke="var(--critical)" strokeWidth="1.6" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}

function stageSpots(dev: StageDevice) {
  return FOUND_ORDER.filter((p) => STAGE_SPOT[p.id].dev === dev).map((p) => p.id);
}

function LayerLabels({ labels, side = 'left' }: { labels: Array<[string, string]>; side?: 'left' | 'right' }) {
  return (
    <>
      {labels.map(([z, text], i) => (
        <span
          key={z} data-z={z} data-label
          className={cn(st.layerLabel, side === 'right' && st.layerLabelR)}
          style={side === 'left' ? { right: `calc(100% + ${su(10)})`, top: `${30 + i * 4}%`, transformOrigin: '100% 50%' } : { left: `calc(100% + ${su(10)})`, top: `${30 + i * 4}%`, transformOrigin: '0% 50%' }}
        >{text}</span>
      ))}
    </>
  );
}

const crackFor = (id: ProblemId) => <Crack seed={FOUND_ORDER.findIndex((p) => p.id === id)} />;
/** X-ray of the button under the cookie banner, drawn by the inspection (the visitor cannot see it). */
export const coveredGhost = (id: ProblemId) => id === 'cookie'
  ? <span className="absolute inset-[3px] flex items-center justify-center border border-dashed border-critical text-[0.62em] font-[650] uppercase tracking-[0.08em] text-critical-ink" style={{ fontSize: 'calc(var(--u) * 17)' }}>Book now · underneath</span>
  : null;
const SEV_TEXT = { critical: 'text-critical', high: 'text-high', medium: 'text-medium', low: 'text-low' } as const;

export function StageScene() {
  return (
    <div className={st.scene} data-scene>
      <div className={st.camera} data-camera>
        <div className={st.world} data-tilt>
        <div className={st.world} data-world>
          {(['notfound', 'contact', 'prices'] as const).map((page) => (
            <BrowserFrame
              key={page} data-dev={page} path={PAGE_PATH[page]} className={st.dev}
              style={{ left: su(LAYOUT.desktop.x), top: su(LAYOUT.desktop.y), width: su(LAYOUT.desktop.w), opacity: 0 }}
            >
              <MiniSite viewport="desktop" page={page} spots={stageSpots(page)} spotClassName={st.spotOutline} spotChildren={crackFor} />
              <span data-pagelabel className={cn(st.layerLabel)} style={{ right: `calc(100% + ${su(10)})`, top: '46%', transformOrigin: '100% 50%' }}>
                {page === 'notfound' ? `${PAGE_PATH[page]} · missing page` : PAGE_PATH[page]}
              </span>
            </BrowserFrame>
          ))}
          <BrowserFrame data-dev="desktop" path="/" className={st.dev} style={{ left: su(LAYOUT.desktop.x), top: su(LAYOUT.desktop.y), width: su(LAYOUT.desktop.w) }}>
            <MiniSite viewport="desktop" page="home" visitor spots={stageSpots('desktop')} spotClassName={st.spotOutline} spotChildren={crackFor} />
            <LayerLabels labels={[['page', 'The page'], ['controls', 'Links and buttons'], ['overlay', 'Banners on top']]} />
          </BrowserFrame>
          <PhoneFrame data-dev="phone" className={st.dev} style={{ left: su(LAYOUT.phone.x), top: su(LAYOUT.phone.y), width: su(LAYOUT.phone.w) }}>
            <MiniSite viewport="mobile" page="home" visitor ghost radius={44} spots={stageSpots('phone')} spotClassName={st.spotOutline} spotChildren={crackFor} />
            <LayerLabels side="right" labels={[['page', 'The page'], ['controls', 'Booking bar'], ['overlay', 'Cookie banner']]} />
          </PhoneFrame>
          <div className={st.beam} data-beam />
        </div>
        </div>
      </div>

      {/* 2D overlay: leader lines, pins and magnified loupes (positions measured by the director) */}
      <svg className={st.overlay2d} data-leaders width="100%" height="100%">
        {FOUND_ORDER.map((p) => <line key={p.id} data-leader={p.id} className={st.leader} x1="0" y1="0" x2="0" y2="0" />)}
      </svg>
      <div className={st.overlay2d}>
        {FOUND_ORDER.map((p) => (
          <span key={p.id} data-pin={p.id} className={st.pin}>
            <SeverityGlyph severity={p.severity} className={SEV_TEXT[p.severity]} />{p.short}
          </span>
        ))}
        {FOUND_ORDER.map((p) => {
          const { viewport } = STAGE_SPOT[p.id];
          const ev = p.evidence[viewport]!;
          const kinds = [...new Set(ev.map((e) => e.kind))];
          return (
            <div key={p.id} data-loupe={p.id} className={st.loupe}>
              <Crop id={p.id} viewport={viewport} aspect={16 / 9} spotChildren={coveredGhost} />
              <div className="border-t border-line px-3.5 pb-3.5 pt-3">
                <div className="flex flex-wrap items-center gap-1.5">
                  <SeverityBadge severity={p.severity} />
                  <ConfidenceBadge confidence={p.confidence} />
                </div>
                <p className="mt-2 text-sm font-[600] leading-5 text-ink">{p.title}</p>
                <p className="diag mt-2 text-ink">{keyEvidence(p, viewport)}</p>
                <p className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-ink-3">
                  {kinds.map((k) => { const I = EVIDENCE_ICON[k]; return <span key={k} className="inline-flex items-center gap-1"><I size={13} aria-hidden="true" />{EVIDENCE_NAME[k]}</span>; })}
                  <span className="diag text-ink-3">{viewport === 'mobile' ? 'phone' : 'desktop'} {NATIVE[viewport].w}×{NATIVE[viewport].h} · {p.spots[viewport]!.page === 'home' ? '/' : PAGE_PATH[p.spots[viewport]!.page]}</span>
                </p>
              </div>
            </div>
          );
        })}
      </div>

      <div className={st.caption} data-caption>
        <span className="text-xs font-[560] text-ink-3">{EXAMPLE.short}</span>
        <span className="h-3 w-px bg-line-strong" aria-hidden="true" />
        <span className={st.modeStack}>
          <span data-mode="0" className="text-xs text-ink-2">The owner’s view: desktop and phone</span>
          <span data-mode="1" className="text-xs text-ink-2 opacity-0">A first-time visitor’s view, layer by layer</span>
          <span data-mode="2" className="text-xs text-ink-2 opacity-0">Scanning: phone 390×844 and desktop 1366×800</span>
        </span>
      </div>
    </div>
  );
}
