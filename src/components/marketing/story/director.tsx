'use client';
import { useEffect } from 'react';
import { loadGsap } from '@/components/ui/motion';
import { SCROLL } from '@/lib/motion';
import { FOUND_ORDER, NATIVE, RANKED, type ProblemId } from '@/components/marketing/demo/example';
import { LAYOUT, STAGE_QUERY, STAGE_SPOT, STAGE_TOTAL, type StageDevice } from './stage-config';

type Gsap = Awaited<ReturnType<typeof loadGsap>>;

/**
 * Drives the story stage: one scrubbed GSAP timeline over the sticky track. Built only when the stage layout
 * is active (STAGE_QUERY + html.js); rebuilt on resize (positions are measured), reverted when the layout
 * switches to flow (narrow window, reduced motion) and on unmount. If GSAP cannot load, the story falls back to
 * the flow layout (data-static), which is complete on its own.
 *
 * Every motion here stands for a product idea: the owner's view (whole), a visitor's layers (inspected), the
 * beam passing and hairlines appearing (fractured), each problem magnified with its evidence, and the
 * fragments reconstructed into the ranked report. Scroll position is the only clock: no timers.
 */
export function StoryDirector({ id }: { id: string }) {
  useEffect(() => {
    const root = document.getElementById(id);
    if (!root) return;
    const mq = window.matchMedia(STAGE_QUERY);
    let revert: (() => void) | null = null;
    let disposed = false;
    let token = 0;

    const build = async () => {
      const my = ++token;
      revert?.(); revert = null;
      if (!mq.matches || root.dataset.static !== undefined) return;
      let bundle: Gsap;
      try { bundle = await loadGsap(); } catch { root.dataset.static = ''; return; }
      if (document.fonts?.ready) await document.fonts.ready;
      if (disposed || my !== token || !mq.matches) return;
      const ctx = bundle.gsap.context(() => buildStage(bundle, root), root);
      revert = () => ctx.revert();
      root.dataset.stage = 'ready';
    };

    let lastW = window.innerWidth, lastH = window.innerHeight, t = 0;
    const onResize = () => {
      window.clearTimeout(t);
      t = window.setTimeout(() => {
        if (Math.abs(window.innerWidth - lastW) < 2 && Math.abs(window.innerHeight - lastH) < 60) return;
        lastW = window.innerWidth; lastH = window.innerHeight;
        void build();
      }, 220);
    };
    const onMq = () => { void build(); };

    void build();
    mq.addEventListener('change', onMq);
    window.addEventListener('resize', onResize);
    return () => {
      disposed = true;
      window.clearTimeout(t);
      mq.removeEventListener('change', onMq);
      window.removeEventListener('resize', onResize);
      revert?.();
      delete root.dataset.stage;
    };
  }, [id]);
  return null;
}

/* ------------------------------------------------------------------ the timeline */

function buildStage({ gsap, ScrollTrigger }: Gsap, root: HTMLElement) {
  const q = <T extends Element = HTMLElement>(sel: string) => root.querySelector<T>(sel)!;
  const qa = <T extends Element = HTMLElement>(sel: string) => [...root.querySelectorAll<T>(sel)];
  const track = q('[data-track]');
  const scene = q('[data-scene]');
  const camera = q('[data-camera]');
  const tilt = q('[data-tilt]');
  const world = q('[data-world]');
  const beam = q('[data-beam]');
  const acts = qa('[data-act-inner]');
  const dev = (d: StageDevice) => q(`[data-dev="${d}"]`);
  const layers = (d: StageDevice, l: string) => qa(`[data-dev="${d}"] [data-layer="${l}"], [data-dev="${d}"] [data-z="${l}"]`);
  const S = scene.clientWidth / 1000; // px per scene unit
  const W = scene.clientWidth, H = scene.clientHeight;

  const tl = gsap.timeline({ paused: true, defaults: { ease: 'none', duration: 0.2 } });

  /* initial state (act 1: the owner's view) */
  gsap.set(beam, { rotationY: -90, transformOrigin: '0% 50%', x: -60 * S });
  acts.slice(1).forEach((a) => gsap.set(a, { opacity: 0 }));
  const phoneBanner = q('[data-dev="phone"] [data-layer="overlay"] > div');
  const deskBanner = q('[data-dev="desktop"] [data-layer="overlay"] > div');
  gsap.set(phoneBanner, { yPercent: 104 });
  gsap.set(deskBanner, { opacity: 0, y: 20 * S });
  const ghost = qa('[data-dev="phone"] [data-layer="ghost"]');
  gsap.set(ghost, { opacity: 0 });
  const logRows = qa('[data-log]');
  gsap.set(logRows, { opacity: 0, x: -10 });
  const modes = qa('[data-mode]');

  const textOut = (el: HTMLElement, at: number) => tl.to(el, { opacity: 0, y: -36, duration: 0.18, ease: 'power2.in' }, at);
  const textIn = (el: HTMLElement, at: number) => tl.fromTo(el, { opacity: 0, y: 44, clipPath: 'inset(0% 0% 100% 0%)' }, { opacity: 1, y: 0, clipPath: 'inset(0% 0% 0% 0%)', duration: 0.3, ease: 'power3.out' }, at);
  const modeTo = (i: number, at: number) => {
    modes.forEach((m, j) => { if (j !== i) tl.to(m, { opacity: 0, duration: 0.08 }, at); });
    tl.to(modes[i], { opacity: 1, duration: 0.1 }, at + 0.06);
  };

  /* ---- Act 1 -> 2: a first-time visitor's view, pulled apart into layers (0.45 - 1.1) */
  const P2 = { tiltX: 57, rotZ: -24, scale: 0.7, x: -18, y: 64, phoneX: 86, phoneY: 30 };
  const Z1 = { desktop: { controls: 92, overlay: 184 }, phone: { controls: 78, overlay: 156 } };
  const DECK2: Record<'prices' | 'contact' | 'notfound', { x: number; y: number; z: number }> = {
    prices: { x: -14, y: 14, z: -110 }, contact: { x: -28, y: 28, z: -220 }, notfound: { x: -42, y: 42, z: -330 },
  };
  const billboard = { rotationZ: -P2.rotZ, rotationX: -P2.tiltX, scale: 1 / P2.scale, opacity: 0 };
  gsap.set(qa('[data-label], [data-pagelabel]'), billboard);
  textOut(acts[0], 0.45);
  textIn(acts[1], 0.62);
  modeTo(1, 0.5);
  tl.to(phoneBanner, { yPercent: 0, duration: 0.16, ease: 'power3.out' }, 0.48);
  tl.to(deskBanner, { opacity: 1, y: 0, duration: 0.14, ease: 'power3.out' }, 0.5);
  tl.to(tilt, { rotationX: P2.tiltX, duration: 0.5, ease: 'power2.inOut' }, 0.6);
  tl.to(world, { rotationZ: P2.rotZ, scale: P2.scale, x: P2.x * S, y: P2.y * S, duration: 0.5, ease: 'power2.inOut' }, 0.6);
  tl.to(dev('phone'), { x: P2.phoneX * S, y: P2.phoneY * S, duration: 0.45, ease: 'power2.inOut' }, 0.65);
  tl.to(layers('desktop', 'controls'), { z: Z1.desktop.controls * S, duration: 0.4, ease: 'power3.inOut' }, 0.74);
  tl.to(layers('desktop', 'overlay'), { z: Z1.desktop.overlay * S, duration: 0.4, ease: 'power3.inOut' }, 0.78);
  tl.to(layers('phone', 'controls'), { z: Z1.phone.controls * S, duration: 0.4, ease: 'power3.inOut' }, 0.76);
  tl.to(layers('phone', 'overlay'), { z: Z1.phone.overlay * S, duration: 0.4, ease: 'power3.inOut' }, 0.8);
  tl.to(qa('[data-dev="desktop"] [data-label], [data-dev="phone"] [data-label]'), { opacity: 1, duration: 0.1, stagger: 0.03 }, 1.04);
  tl.to(ghost, { opacity: 1, duration: 0.1 }, 1.0);
  (['prices', 'contact', 'notfound'] as const).forEach((p, i) => {
    tl.to(dev(p), { opacity: 1, duration: 0.04 }, 0.8 + i * 0.05);
    tl.to(dev(p), { x: DECK2[p].x * S, y: DECK2[p].y * S, z: DECK2[p].z * S, duration: 0.4, ease: 'power3.out' }, 0.8 + i * 0.05);
    tl.to(qa(`[data-dev="${p}"] [data-pagelabel]`), { opacity: 1, duration: 0.1 }, 1.06 + i * 0.03);
  });

  /* ---- Act 2: the beam sweeps the layers; hairline fractures appear where it passes (1.15 - 1.75) */
  const worldX = (id: ProblemId, offsets: Partial<Record<StageDevice, { x: number }>>) => {
    const { dev: d, viewport } = STAGE_SPOT[id];
    const r = FOUND_ORDER.find((p) => p.id === id)!.spots[viewport]!.rect;
    const off = offsets[d]?.x ?? 0;
    if (d === 'phone') return LAYOUT.phone.x + off + LAYOUT.phone.bezel + ((r.x + Math.min(r.w, 370) / 2) / NATIVE.mobile.w) * (LAYOUT.phone.w - 2 * LAYOUT.phone.bezel);
    return LAYOUT.desktop.x + off + ((r.x + r.w / 2) / NATIVE.desktop.w) * LAYOUT.desktop.w;
  };
  const sweepFrom = -60, sweepTo = 1060, sweepAt = 1.15, sweepDur = 0.6;
  tl.to(beam, { opacity: 1, duration: 0.05 }, sweepAt);
  tl.fromTo(beam, { x: sweepFrom * S }, { x: sweepTo * S, duration: sweepDur, ease: 'none', immediateRender: false }, sweepAt);
  tl.to(beam, { opacity: 0, duration: 0.05 }, sweepAt + sweepDur - 0.05);
  const offs2 = { phone: { x: P2.phoneX }, ...DECK2 };
  FOUND_ORDER.forEach((p) => {
    const x = worldX(p.id, offs2);
    const at = sweepAt + ((x - sweepFrom) / (sweepTo - sweepFrom)) * sweepDur;
    const crack = qa(`[data-dev="${STAGE_SPOT[p.id].dev}"] [data-spot="${p.id}"] ~ [data-crack]`);
    tl.to(crack, { clipPath: 'inset(-20% 0% -20% 0%)', duration: 0.08, ease: 'power2.out' }, at);
  });

  /* ---- Act 2 -> 3: settle into a calm, nearly frontal view for inspection (1.8 - 2.2) */
  const P3 = { tiltX: 16, rotZ: -4, scale: 0.9, x: 6, y: -6, phoneX: 34, phoneY: 6, zf: 0.22 };
  const DECK3: Record<'prices' | 'contact' | 'notfound', { x: number; y: number; z: number }> = {
    prices: { x: -8, y: 8, z: -30 }, contact: { x: -16, y: 16, z: -60 }, notfound: { x: -24, y: 24, z: -90 },
  };
  textOut(acts[1], 1.8);
  textIn(acts[2], 1.96);
  modeTo(2, 1.84);
  tl.to(qa('[data-label], [data-pagelabel]'), { opacity: 0, duration: 0.06 }, 1.78);
  tl.to(tilt, { rotationX: P3.tiltX, duration: 0.4, ease: 'power2.inOut' }, 1.82);
  tl.to(world, { rotationZ: P3.rotZ, scale: P3.scale, x: P3.x * S, y: P3.y * S, duration: 0.4, ease: 'power2.inOut' }, 1.82);
  tl.to(dev('phone'), { x: P3.phoneX * S, y: P3.phoneY * S, duration: 0.4, ease: 'power2.inOut' }, 1.82);
  tl.to(layers('desktop', 'controls'), { z: Z1.desktop.controls * P3.zf * S, duration: 0.36, ease: 'power2.inOut' }, 1.84);
  tl.to(layers('desktop', 'overlay'), { z: Z1.desktop.overlay * P3.zf * S, duration: 0.36, ease: 'power2.inOut' }, 1.84);
  tl.to(layers('phone', 'controls'), { z: Z1.phone.controls * P3.zf * S, duration: 0.36, ease: 'power2.inOut' }, 1.84);
  tl.to(layers('phone', 'overlay'), { z: Z1.phone.overlay * P3.zf * S, duration: 0.36, ease: 'power2.inOut' }, 1.84);
  (['prices', 'contact', 'notfound'] as const).forEach((p) => {
    tl.to(dev(p), { x: DECK3[p].x * S, y: DECK3[p].y * S, z: DECK3[p].z * S, duration: 0.4, ease: 'power2.inOut' }, 1.84);
  });
  tl.set(beam, { x: sweepFrom * S }, 2.21);

  /* ---- Act 3: the lens finds each problem in crawl order (2.25 - 4.55) */
  const inspectAt = 2.25, per = 0.48;
  const marks = qa('[data-log-mark]');
  const offs3: Partial<Record<StageDevice, { x: number }>> = { phone: { x: P3.phoneX } };
  const CONTACT_OUT = { x: -96, y: 70, z: 150 };
  const sRect = scene.getBoundingClientRect();
  const anchors = {} as Record<ProblemId, { x: number; y: number; w: number; h: number }>;
  const measure = (id: ProblemId, at: number) => {
    tl.seek(at); // renders the pose at that moment (past the end = the latest end state)
    const r = q(`[data-dev="${STAGE_SPOT[id].dev}"] [data-spot="${id}"]`).getBoundingClientRect();
    anchors[id] = { x: r.left - sRect.left, y: r.top - sRect.top, w: r.width, h: r.height };
    return anchors[id];
  };

  FOUND_ORDER.forEach((p, i) => {
    const t0 = inspectAt + i * per;
    if (p.id === 'map') {
      // The scan opens /contact: that page is pulled out of the deck, in front of the others.
      tl.to(dev('contact'), { x: CONTACT_OUT.x * S, y: CONTACT_OUT.y * S, z: CONTACT_OUT.z * S, duration: 0.12, ease: 'power3.inOut' }, t0 - 0.06);
      offs3.contact = { x: CONTACT_OUT.x };
    }
    const a = measure(p.id, t0 + 0.07);
    const loupe = q(`[data-loupe="${p.id}"]`);
    const pin = q(`[data-pin="${p.id}"]`);
    const line = q<SVGLineElement>(`[data-leader="${p.id}"]`);
    const outline = q(`[data-dev="${STAGE_SPOT[p.id].dev}"] [data-spot="${p.id}"]`);
    const lw = loupe.offsetWidth, lh = loupe.offsetHeight;
    const acx = a.x + a.w / 2, acy = a.y + a.h / 2;
    const margin = 12;
    // Put the loupe beside the region, on the side with more room.
    const leftRoom = a.x, rightRoom = W - (a.x + a.w);
    const lx = rightRoom >= leftRoom ? Math.min(W - lw - margin, a.x + a.w + 30) : Math.max(margin, a.x - lw - 30);
    const ly = Math.max(margin + 24, Math.min(H - lh - margin, acy - lh * 0.4));
    const ex = lx > acx ? lx : lx + lw;
    const ey = Math.max(ly + 18, Math.min(ly + lh - 18, acy));
    const len = Math.hypot(ex - acx, ey - acy);
    gsap.set(line, { attr: { x1: acx, y1: acy, x2: ex, y2: ey }, strokeDasharray: len, strokeDashoffset: len });
    gsap.set(pin, { x: a.x, y: Math.max(0, a.y - 26) });
    const small = Math.max(0.1, Math.min(1, a.w / lw));

    tl.to(beam, { opacity: 1, x: worldX(p.id, offs3) * S, duration: 0.08, ease: 'power2.inOut' }, t0);
    tl.to(outline, { clipPath: 'inset(0% 0% 0% 0%)', duration: 0.06, ease: 'power2.out' }, t0 + 0.05);
    tl.to(line, { opacity: 1, strokeDashoffset: 0, duration: 0.06 }, t0 + 0.08);
    tl.fromTo(loupe, { opacity: 0, scale: small, x: a.x, y: a.y }, { opacity: 1, scale: 1, x: lx, y: ly, duration: 0.1, ease: 'expo.out', immediateRender: false }, t0 + 0.08);
    tl.to(logRows[i], { opacity: 1, x: 0, duration: 0.06, ease: 'power2.out' }, t0 + 0.1);
    tl.to(marks[i], { scaleY: 1, duration: 0.05 }, t0 + 0.1);
    tl.to(marks[i], { scaleY: 0, duration: 0.05 }, t0 + 0.42);
    tl.to(loupe, { opacity: 0, scale: small, x: a.x, y: a.y, duration: 0.07, ease: 'expo.in' }, t0 + 0.4);
    tl.to(line, { opacity: 0, duration: 0.04 }, t0 + 0.4);
    tl.to(pin, { opacity: 1, duration: 0.05 }, t0 + 0.44);
  });
  const endInspect = inspectAt + FOUND_ORDER.length * per; // 4.65
  tl.to(beam, { opacity: 0, duration: 0.05 }, endInspect - 0.04);

  /* ---- Act 3 -> 4: the surface gives way, and the evidence reconstructs into the ranked report (4.7 - 5.5) */
  const breakAt = endInspect + 0.05;
  textOut(acts[2], breakAt);
  textIn(acts[3], breakAt + 0.16);
  tl.to(q('[data-caption]'), { opacity: 0, duration: 0.08 }, breakAt);
  // Break: the layers come apart in depth (fracture ease: slow start, sudden give), the world falls away.
  tl.to(tilt, { rotationX: 48, duration: 0.34, ease: 'expo.in' }, breakAt);
  tl.to(world, { scale: 0.74, y: 90 * S, duration: 0.34, ease: 'expo.in' }, breakAt);
  const devs: StageDevice[] = ['desktop', 'phone', 'prices', 'contact', 'notfound'];
  devs.forEach((d, i) => {
    const dir = d === 'phone' ? 1 : -1;
    tl.to(dev(d), { z: `-=${(120 + i * 90) * S}`, x: `+=${dir * (40 + i * 30) * S}`, rotationZ: dir * (4 + i * 2), duration: 0.34, ease: 'expo.in' }, breakAt + i * 0.015);
  });
  tl.to(qa('[data-layer="controls"]'), { z: `+=${110 * S}`, duration: 0.34, ease: 'expo.in' }, breakAt);
  tl.to(qa('[data-layer="overlay"]'), { z: `+=${230 * S}`, duration: 0.34, ease: 'expo.in' }, breakAt);
  tl.to(camera, { opacity: 0, duration: 0.14, ease: 'power2.in' }, breakAt + 0.22);

  // Reconstruct: each pin (the evidence that survived) flies to its place in the ranked list.
  const panel = q('[data-report-panel]');
  const head = q('[data-report-head]');
  const rows = qa('[data-row]');
  const reconAt = breakAt + 0.3;
  tl.set(panel, { visibility: 'visible' }, reconAt);
  tl.fromTo(panel, { opacity: 0 }, { opacity: 1, duration: 0.08, immediateRender: false }, reconAt);
  tl.fromTo(head, { opacity: 0, y: 10 }, { opacity: 1, y: 0, duration: 0.14, ease: 'expo.out', immediateRender: false }, reconAt + 0.02);
  gsap.set(rows, { opacity: 0, y: 10 });
  RANKED.forEach((p, i) => {
    const pin = q(`[data-pin="${p.id}"]`);
    const sev = q(`[data-row-sev="${p.id}"]`);
    const sr = sev.getBoundingClientRect();
    const tx = sr.left - sRect.left, ty = sr.top - sRect.top - 1;
    const at = reconAt + 0.04 + i * 0.05;
    tl.to(pin, { x: tx, y: ty, duration: 0.26, ease: 'expo.out' }, at);
    tl.to(rows[i], { opacity: 1, y: 0, duration: 0.16, ease: 'expo.out' }, at + 0.12);
    // The pin hands over to the row's badge as soon as it lands, so its wider label never sits on the row title.
    tl.to(pin, { opacity: 0, duration: 0.04 }, at + 0.14);
  });
  // Hold on the report until the end of the track.
  tl.to({}, { duration: Math.max(0, STAGE_TOTAL - tl.duration()) });

  tl.seek(0);
  ScrollTrigger.create({ trigger: track, start: 'top top', end: 'bottom bottom', scrub: SCROLL.scrub, animation: tl, invalidateOnRefresh: false });
}
