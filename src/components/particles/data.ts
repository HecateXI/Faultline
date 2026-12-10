/**
 * CPU-built formation targets (three-free): the Nullora symbol, a website (from a DOM element or a generic
 * layout) and glyph points of a short string. Each builder fills `count` RGBA float texels: xyz (world units,
 * y up) + a tag the shaders read (symbol: ribbon position 0..1 or 2 for the ring; site: plane 0..3).
 *
 * `fit` tells the layer how to size the result in the anchor: 'exact' (already in anchor world units, e.g. DOM
 * boxes), 'radius' (unit radius, fit to the anchor's short side) or 'width' (x spans -1..1, fit to its width).
 */
import { mulberry32, sampleSymbol } from '@/components/brand/symbol-geometry';

export type DataFit = 'exact' | 'radius' | 'width';
export interface DataTargets { data: Float32Array; fit: DataFit; count: number }

/** Planes of the `layers` formation. */
export const SITE_LAYER = { content: 0, interactive: 1, media: 2, frame: 3 } as const;

export interface SiteRect {
  /** Centre and size in world units (y up). */
  cx: number; cy: number; w: number; h: number;
  kind: 'text' | 'box' | 'media' | 'button' | 'frame';
  layer: number;
}

/* ------------------------------------------------------------------ symbol */

export function buildSymbol(count: number): DataTargets {
  const s = sampleSymbol(count, { seed: 20261210, edgeBias: 0.32 });
  const data = new Float32Array(count * 4);
  for (let i = 0; i < count; i++) {
    const j = s.count > 0 ? i % s.count : 0;
    data[i * 4] = s.positions[j * 3];
    data[i * 4 + 1] = s.positions[j * 3 + 1];
    data[i * 4 + 2] = s.positions[j * 3 + 2];
    data[i * 4 + 3] = s.part[j] ? s.along[j] : 2;
  }
  return { data, fit: 'radius', count };
}

/* ------------------------------------------------------------------ site */

/** A generic website wireframe (nav, hero, media, cards, footer) in a 2 x 1.3 frame, centred. */
export function proceduralSite(): SiteRect[] {
  const r: SiteRect[] = [];
  const add = (x0: number, y0: number, x1: number, y1: number, kind: SiteRect['kind'], layer: number) =>
    r.push({ cx: (x0 + x1) / 2, cy: -(y0 + y1) / 2, w: Math.abs(x1 - x0), h: Math.abs(y1 - y0), kind, layer });
  // coordinates: x -1..1, y -0.65 (top) .. 0.65 (bottom), y down here, flipped by add()
  add(-1, -0.65, 1, 0.65, 'frame', SITE_LAYER.frame);
  add(-1, -0.65, 1, -0.53, 'box', SITE_LAYER.frame); // nav bar
  add(-0.93, -0.615, -0.8, -0.565, 'media', SITE_LAYER.media); // logo
  for (let i = 0; i < 4; i++) add(-0.2 + i * 0.2, -0.6, -0.07 + i * 0.2, -0.58, 'text', SITE_LAYER.interactive);
  add(0.68, -0.625, 0.93, -0.555, 'button', SITE_LAYER.interactive);
  // hero copy
  add(-0.9, -0.42, 0.02, -0.33, 'text', SITE_LAYER.content);
  add(-0.9, -0.3, -0.18, -0.21, 'text', SITE_LAYER.content);
  for (let i = 0; i < 3; i++) add(-0.9, -0.14 + i * 0.055, -0.08 - i * 0.12, -0.12 + i * 0.055, 'text', SITE_LAYER.content);
  add(-0.9, 0.06, -0.58, 0.14, 'button', SITE_LAYER.interactive);
  add(-0.53, 0.06, -0.25, 0.14, 'button', SITE_LAYER.interactive);
  // hero media
  add(0.14, -0.43, 0.92, 0.15, 'media', SITE_LAYER.media);
  // cards
  for (let c = 0; c < 3; c++) {
    const x0 = -0.9 + c * 0.62, x1 = x0 + 0.56;
    add(x0, 0.25, x1, 0.6, 'box', SITE_LAYER.frame);
    add(x0 + 0.04, 0.28, x0 + 0.16, 0.36, 'media', SITE_LAYER.media);
    add(x0 + 0.04, 0.4, x1 - 0.1, 0.43, 'text', SITE_LAYER.content);
    add(x0 + 0.04, 0.46, x1 - 0.04, 0.48, 'text', SITE_LAYER.content);
    add(x0 + 0.04, 0.51, x1 - 0.2, 0.53, 'text', SITE_LAYER.content);
  }
  return r;
}

/**
 * Boxes, text lines and media of a DOM element, in the anchor's world units (centre of `anchor` = origin,
 * `unit` CSS px per world unit). Text uses real line boxes (Range.getClientRects), so headings read as lines.
 */
export function rectsFromElement(el: Element, anchor: DOMRect, unit: number, max = 420): SiteRect[] {
  const out: SiteRect[] = [];
  const ax = anchor.left + anchor.width / 2, ay = anchor.top + anchor.height / 2;
  const push = (b: DOMRect | { left: number; top: number; width: number; height: number }, kind: SiteRect['kind'], layer: number) => {
    if (b.width < 2 || b.height < 2 || out.length >= max) return;
    out.push({ cx: (b.left + b.width / 2 - ax) / unit, cy: -(b.top + b.height / 2 - ay) / unit, w: b.width / unit, h: b.height / unit, kind, layer });
  };
  push(el.getBoundingClientRect(), 'frame', SITE_LAYER.frame);
  const walker = document.createTreeWalker(el, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT);
  const range = document.createRange();
  for (let n = walker.nextNode(); n && out.length < max; n = walker.nextNode()) {
    if (n.nodeType === Node.TEXT_NODE) {
      if (!n.textContent?.trim()) continue;
      const parent = n.parentElement;
      if (!parent) continue;
      const interactive = !!parent.closest('a,button,[role="button"],label,input,select,textarea');
      range.selectNodeContents(n);
      for (const line of Array.from(range.getClientRects())) push(line, 'text', interactive ? SITE_LAYER.interactive : SITE_LAYER.content);
      continue;
    }
    const e = n as Element;
    const tag = e.tagName;
    if (tag === 'SCRIPT' || tag === 'STYLE' || tag === 'TEMPLATE') continue;
    const b = e.getBoundingClientRect();
    if (b.width < 6 || b.height < 6) continue;
    if (tag === 'IMG' || tag === 'SVG' || tag === 'svg' || tag === 'VIDEO' || tag === 'CANVAS' || tag === 'PICTURE') { push(b, 'media', SITE_LAYER.media); continue; }
    const cs = getComputedStyle(e);
    if (cs.visibility === 'hidden' || cs.display === 'none' || cs.opacity === '0') continue;
    const isControl = tag === 'BUTTON' || tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA' || e.getAttribute('role') === 'button';
    const hasBg = cs.backgroundColor !== 'rgba(0, 0, 0, 0)' && cs.backgroundColor !== 'transparent';
    const hasBorder = parseFloat(cs.borderTopWidth) > 0 || parseFloat(cs.borderBottomWidth) > 0;
    const hasImage = cs.backgroundImage !== 'none';
    if (isControl) push(b, 'button', SITE_LAYER.interactive);
    else if (hasImage) push(b, 'media', SITE_LAYER.media);
    else if (hasBg || hasBorder) push(b, 'box', SITE_LAYER.frame);
  }
  range.detach?.();
  return out;
}

function perimeterPoint(rc: SiteRect, u: number, out: [number, number]) {
  const p = 2 * (rc.w + rc.h);
  let s = u * p;
  const x0 = rc.cx - rc.w / 2, y0 = rc.cy + rc.h / 2;
  if (s < rc.w) { out[0] = x0 + s; out[1] = y0; return; }
  s -= rc.w;
  if (s < rc.h) { out[0] = x0 + rc.w; out[1] = y0 - s; return; }
  s -= rc.h;
  if (s < rc.w) { out[0] = x0 + rc.w - s; out[1] = y0 - rc.h; return; }
  s -= rc.w;
  out[0] = x0; out[1] = y0 - rc.h + s;
}

/** Distribute `count` points over the rects: outlines for boxes, strokes with word gaps for text, dithered fills for media. */
export function buildSite(rects: SiteRect[], count: number, fit: DataFit): DataTargets {
  const data = new Float32Array(count * 4);
  if (rects.length === 0) return { data, fit, count };
  const rand = mulberry32(7331);
  const weights = rects.map((rc) => {
    const per = 2 * (rc.w + rc.h);
    switch (rc.kind) {
      case 'text': return rc.w * 2.4 + 0.01;
      case 'media': return per * 0.6 + rc.w * rc.h * 6;
      case 'button': return per * 1.3 + rc.w * rc.h * 4;
      case 'frame': return per * 0.55;
      default: return per * 0.8;
    }
  });
  const cum = new Float64Array(weights.length);
  let total = 0;
  weights.forEach((w, i) => { total += w; cum[i] = total; });
  const pt: [number, number] = [0, 0];
  for (let i = 0; i < count; i++) {
    const pick = rand() * total;
    let lo = 0, hi = cum.length - 1;
    while (lo < hi) { const mid = (lo + hi) >> 1; if (cum[mid] < pick) lo = mid + 1; else hi = mid; }
    const rc = rects[lo];
    let x = rc.cx, y = rc.cy;
    const jitter = 0.0025;
    if (rc.kind === 'text') {
      // A stroke along the line with word gaps; thickness ~38% of the line box.
      let s = 0;
      for (let tries = 0; tries < 6; tries++) {
        s = rand();
        const word = (s * rc.w) / 0.07;
        if (word - Math.floor(word) < 0.82) break;
      }
      x = rc.cx - rc.w / 2 + s * rc.w;
      y = rc.cy + (rand() - 0.5) * rc.h * 0.38;
    } else if (rc.kind === 'media') {
      if (rand() < 0.45) { perimeterPoint(rc, rand(), pt); x = pt[0]; y = pt[1]; }
      else {
        // dithered fill on a fine grid, denser toward one corner (an image's light)
        const gx = Math.floor(rand() * 40) / 40, gy = Math.floor(Math.pow(rand(), 0.8) * 26) / 26;
        x = rc.cx - rc.w / 2 + (gx + 0.0125) * rc.w;
        y = rc.cy - rc.h / 2 + (gy + 0.019) * rc.h;
      }
    } else if (rc.kind === 'button') {
      if (rand() < 0.75) {
        // capsule outline
        const r = rc.h / 2, straight = Math.max(0, rc.w - rc.h);
        const per = 2 * straight + 2 * Math.PI * r;
        let s = rand() * per;
        if (s < straight) { x = rc.cx - straight / 2 + s; y = rc.cy + r; }
        else if ((s -= straight) < Math.PI * r) { const a = Math.PI / 2 - s / r; x = rc.cx + straight / 2 + Math.cos(a) * r; y = rc.cy + Math.sin(a) * r; }
        else if ((s -= Math.PI * r) < straight) { x = rc.cx + straight / 2 - s; y = rc.cy - r; }
        else { s -= straight; const a = -Math.PI / 2 - s / r; x = rc.cx - straight / 2 + Math.cos(a) * r; y = rc.cy + Math.sin(a) * r; }
      } else { x = rc.cx + (rand() - 0.5) * rc.w * 0.5; y = rc.cy + (rand() - 0.5) * rc.h * 0.16; }
    } else {
      perimeterPoint(rc, rand(), pt); x = pt[0]; y = pt[1];
    }
    data[i * 4] = x + (rand() - 0.5) * jitter;
    data[i * 4 + 1] = y + (rand() - 0.5) * jitter;
    data[i * 4 + 2] = (rand() - 0.5) * 0.01;
    data[i * 4 + 3] = rc.layer;
  }
  return { data, fit, count };
}

/* ------------------------------------------------------------------ text */

/** Glyph points of `text` (x spans -1..1, y proportional). Uses the display face when it is available. */
export function buildText(text: string, count: number, weight = 560): DataTargets {
  const data = new Float32Array(count * 4);
  const W = 1600, H = 400;
  const canvas = document.createElement('canvas');
  canvas.width = W; canvas.height = H;
  const g = canvas.getContext('2d', { willReadFrequently: true });
  if (!g || !text) return { data, fit: 'width', count };
  const family = getComputedStyle(document.documentElement).getPropertyValue('--font-mona').trim() || 'system-ui, sans-serif';
  let size = 300;
  g.font = `${weight} ${size}px ${family}`;
  const w = g.measureText(text).width;
  if (w > W * 0.94) { size = Math.floor(size * (W * 0.94) / w); g.font = `${weight} ${size}px ${family}`; }
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillStyle = '#fff';
  g.fillText(text, W / 2, H / 2);
  const img = g.getImageData(0, 0, W, H).data;
  const px: number[] = [];
  let minX = W, maxX = 0;
  for (let y = 0; y < H; y += 2) for (let x = 0; x < W; x += 2) {
    if (img[(y * W + x) * 4 + 3] > 120) { px.push(x, y); if (x < minX) minX = x; if (x > maxX) maxX = x; }
  }
  if (px.length === 0) return { data, fit: 'width', count };
  const half = Math.max(1, (maxX - minX) / 2), cx = (minX + maxX) / 2;
  const rand = mulberry32(911);
  const n = px.length / 2;
  for (let i = 0; i < count; i++) {
    const j = Math.floor(rand() * n);
    data[i * 4] = (px[j * 2] + rand() * 2 - cx) / half;
    data[i * 4 + 1] = -(px[j * 2 + 1] + rand() * 2 - H / 2) / half;
    data[i * 4 + 2] = (rand() - 0.5) * 0.03;
    data[i * 4 + 3] = (px[j * 2] - minX) / Math.max(1, maxX - minX);
  }
  return { data, fit: 'width', count };
}
