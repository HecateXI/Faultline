/**
 * Screenshot model for the evidence inspector. Pure (server and client) so the first frame is server-rendered
 * exactly as the client will show it: no layout shift, and a useful crop without JavaScript and in print.
 *
 * Coordinates (engine contract, src/engine/collect/page.ts): a highlight Rect is in CSS px of the page as laid out
 * in its viewport (desktop 1366 wide, phone 390 wide). Stored images are captured at the viewport's device scale
 * (desktop 1, phone 2), so image px = CSS px * (image width / viewport CSS width). Full-page images are cut at
 * 6000 CSS px; a highlight below the cut is reported as outside the captured part, never drawn somewhere else.
 */
import { VIEWPORTS, type Rect, type Viewport } from '@/engine/types';
import type { ArtifactInfo, ReportFinding, ReportPage } from '@/server/report/types';

export interface Shot {
  key: string;
  artifactId: string;
  viewport: Viewport;
  /** Stored image size in px. */
  imgW: number;
  imgH: number;
  /** 'page' = full-page capture (a coordinate frame); 'element' = a close-up crop (no coordinates). */
  kind: 'page' | 'element';
  caption: string;
  pageUrl: string;
  /** Highlight in fractions of the image (0..1), when it lies inside the captured image. */
  mark: { x: number; y: number; w: number; h: number } | null;
  /** The finding had a highlight, but it lies outside the captured part of the page. */
  markOutside: boolean;
  /** Added for comparison (the same page in the other viewport), not part of the finding's own evidence. */
  context: boolean;
}

export interface View { z: number; x: number; y: number }

export function frameAspect(shot: Pick<Shot, 'kind' | 'viewport' | 'imgW' | 'imgH'>, large = false): number {
  if (shot.kind === 'element') return Math.max(0.5, Math.min(3, shot.imgW / Math.max(1, shot.imgH)));
  if (shot.viewport === 'mobile') return large ? 9 / 17 : 9 / 15;
  return 16 / 10;
}

/** Frame height expressed in canvas-height units (canvas = the image scaled to the frame width at zoom 1). */
export const frameInCanvas = (aspect: number, shot: Pick<Shot, 'imgW' | 'imgH'>) => (shot.imgW / Math.max(1, shot.imgH)) / aspect;

export function clampView(v: View, F: number, maxZ = 5): View {
  const z = Math.max(1, Math.min(maxZ, v.z));
  const x = Math.max(1 - z, Math.min(0, v.x));
  const y = z >= F ? Math.max(F - z, Math.min(0, v.y)) : (F - z) / 2;
  return { z, x, y };
}

/** First view: the highlight centred (zoomed in a little when it is tiny on a desktop capture), else the top of the page. */
export function initialView(shot: Shot, aspect: number): View {
  const F = frameInCanvas(aspect, shot);
  if (!shot.mark || shot.kind === 'element') return clampView({ z: 1, x: 0, y: 0 }, F);
  const m = shot.mark;
  const z = shot.viewport === 'desktop' ? Math.max(1, Math.min(1.8, 0.28 / Math.max(0.01, m.w))) : 1;
  const cx = m.x + m.w / 2, cy = m.y + m.h / 2;
  return clampView({ z, x: 0.5 - cx * z, y: F / 2 - cy * z }, F);
}

function toShot(key: string, a: { artifactId: string; viewport: Viewport; width?: number | null; height?: number | null; caption: string; pageUrl: string; highlight?: Rect }, info: ArtifactInfo | undefined, context: boolean): Shot | null {
  const imgW = a.width ?? info?.width ?? null;
  const imgH = a.height ?? info?.height ?? null;
  if (!imgW || !imgH) return null;
  const kind: Shot['kind'] = info?.kind === 'element_screenshot' ? 'element' : 'page';
  let mark: Shot['mark'] = null;
  let markOutside = false;
  const h = a.highlight;
  if (kind === 'page' && h && h.width > 0 && h.height > 0) {
    const cssW = VIEWPORTS[a.viewport]?.width ?? imgW;
    const scale = imgW / cssW;
    const m = { x: (h.x * scale) / imgW, y: (h.y * scale) / imgH, w: (h.width * scale) / imgW, h: (h.height * scale) / imgH };
    if (m.y >= 1 || m.x >= 1 || m.y + m.h <= 0 || m.x + m.w <= 0) markOutside = true;
    else mark = { x: Math.max(0, m.x), y: Math.max(0, m.y), w: Math.min(1 - Math.max(0, m.x), m.w), h: Math.min(1 - Math.max(0, m.y), m.h) };
  }
  return { key, artifactId: a.artifactId, viewport: a.viewport, imgW, imgH, kind, caption: a.caption, pageUrl: a.pageUrl, mark, markOutside, context };
}

const normUrl = (u: string) => { try { const x = new URL(u); return `${x.host}${x.pathname.replace(/\/+$/, '') || '/'}${x.search}`; } catch { return u; } };

/**
 * The finding's own screenshots, then (for comparison) the full-page capture of the same page in each viewport
 * the finding has no full-page screenshot for.
 */
export function shotsForFinding(f: Pick<ReportFinding, 'id' | 'evidence' | 'pageUrl'>, pages: ReportPage[], artifacts: Record<string, ArtifactInfo>): Shot[] {
  const out: Shot[] = [];
  f.evidence.forEach((e, i) => {
    if (e.kind !== 'screenshot') return;
    const s = toShot(`${f.id}:${i}`, e, artifacts[e.artifactId], false);
    if (s) out.push(s);
  });
  const pageUrl = f.pageUrl ?? out.find((s) => s.kind === 'page')?.pageUrl ?? null;
  if (!pageUrl) return out;
  const page = pages.find((p) => normUrl(p.url) === normUrl(pageUrl) || (p.finalUrl && normUrl(p.finalUrl) === normUrl(pageUrl)));
  if (!page) return out;
  for (const vp of ['desktop', 'mobile'] as Viewport[]) {
    if (out.some((s) => s.viewport === vp && s.kind === 'page')) continue;
    const a = page.screenshots[vp];
    if (!a) continue;
    const caption = vp === 'mobile' ? 'The same page on a phone, for comparison' : 'The same page on a desktop screen, for comparison';
    const s = toShot(`${f.id}:ctx:${vp}`, { artifactId: a.id, viewport: vp, width: a.width, height: a.height, caption, pageUrl: page.url }, a, true);
    if (s) out.push(s);
  }
  return out;
}
