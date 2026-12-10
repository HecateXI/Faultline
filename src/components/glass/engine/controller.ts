/**
 * The Liquid Glass engine: one tiny controller shared by every glass surface on the page.
 *
 *  1. Light: a single pointer listener (passive) and one rAF loop that runs only while something moves. For each
 *     tracked surface it springs the specular toward the cursor (`--lg-x`/`--lg-y`), the proximity of the cursor
 *     (`--lg-near`, light gathering as it approaches), the angle to the cursor (`--lg-angle`, iridescent edge and
 *     perimeter light), the pointer in local px (`--lg-px`/`--lg-py`), magnetic attraction (`--lg-mx`/`--lg-my`,
 *     applied with the `translate` property so it composes with press `scale`) and press compression
 *     (`--lg-press` 0..1 on the `press` spring, origin `--lg-ox`/`--lg-oy`). Untracked elements with
 *     `data-lg-track` (e.g. server-rendered Buttons) are picked up on hover by delegation.
 *  2. Refraction: surfaces registered with `refract()` get an SVG displacement filter generated for their exact
 *     shape (maps.ts, filters.ts) in `backdrop-filter`, within a budget of MAX_REFRACT visible surfaces, by
 *     priority. Chromium only (capability.ts); everyone else keeps the CSS tier.
 *  3. Adaptive transparency: floating surfaces registered with `adapt()` learn what is behind them (page content or
 *     only the field) from the DOM, not from pixels, and pick up the colour of the active aurora section.
 *  4. The theme wave: rims light up in sequence as the illumination wave passes them.
 *
 * Writes are batched after reads (no layout thrash). Reduced motion: no pointer light, no magnetic pull, presses
 * snap. Nothing runs on the server; `installGlass()` is reference-counted.
 */
import { onStageEvent } from '@/components/stage/bus';
import { stage } from '@/components/stage/controller';
import { createSpring, SPRING, type Spring } from '@/lib/motion';
import { detectGlass, prefersSolidGlass, tierForStage, type GlassCapability, type GlassTier } from './capability';
import { filterMarkup, type FilterLook } from './filters';
import { getRefractionMaps, type RefractionMaps, type RefractionOptions } from './maps';

export interface TrackOptions {
  /** Max magnetic travel in px (0 = off). Buttons 6, the scan button 10. */
  magnetic?: number;
  /** How far beyond its edge the surface feels the cursor (px). */
  radius?: number;
  /** Specular rest position when the cursor is away (CSS percentages). Default: the key light, top left. */
  rest?: { x: number; y: number };
}

export interface RefractOptions extends Partial<RefractionOptions> {
  /** Higher wins when more surfaces want refraction than the budget allows (nav 10, scan button 9, dialogs 8). */
  priority?: number;
  /** Light the rim with feSpecularLighting (refract-full tier only). */
  lighting?: boolean;
}

interface Tracked {
  el: HTMLElement;
  opts: Required<Pick<TrackOptions, 'magnetic' | 'radius'>> & { rest: { x: number; y: number } };
  sx: Spring; sy: Spring; near: Spring; mx: Spring; my: Spring; press: Spring;
  angle: number;
  visible: boolean;
  auto: boolean;
  /** Cached layout box in DOCUMENT px (viewport px for fixed elements), without our own magnetic offset.
   *  Measured only when layout changed (ResizeObserver, resize, registration), never on scroll. */
  rect: { left: number; top: number; width: number; height: number } | null;
  fixed: boolean;
  settled: boolean;
  refs: number;
  written: Record<string, string>;
}

interface Refracted {
  el: HTMLElement;
  opts: RefractOptions;
  priority: number;
  visible: boolean;
  width: number; height: number; radius: number;
  filterId: string | null;
  mapKey: string | null;
  light: SVGFEDistantLightElement | null;
  azimuth: number;
  ro: ResizeObserver | null;
  resizeTimer: number;
}

interface Adapted { el: HTMLElement; behind: string; ambient: string; section: Element | null }

const MAX_REFRACT = 6;
const KEY_AZIMUTH = 225;
const SVG_NS = 'http://www.w3.org/2000/svg';
const springOf = (v: number, c = SPRING.gentle) => { const s = createSpring(v, { ...c, precision: 0.05 }); return s; };

class GlassEngine {
  private installs = 0;
  private cleanup: Array<() => void> = [];
  private cap: GlassCapability = { svgBackdrop: false, tier: 'css', reason: 'not installed', override: null };
  private stageTier: string | null = null;
  private tierValue: GlassTier = 'css';
  private listeners = new Set<() => void>();

  private tracked = new Map<HTMLElement, Tracked>();
  private refracted = new Map<HTMLElement, Refracted>();
  /** Refracted glass bodies by the tracked control that owns them (a button's body, an input's lens). */
  private lightOwner = new Map<HTMLElement, Refracted>();
  private adapted = new Map<HTMLElement, Adapted>();
  private io: IntersectionObserver | null = null;
  private ro: ResizeObserver | null = null;
  private rectsDirty = true;
  private defs: SVGDefsElement | null = null;
  private filterSeq = 0;

  private pointer = { x: -1e4, y: -1e4, inside: false, coarse: false };
  private raf = 0;
  private last = 0;
  private reduced = false;
  private assignQueued = false;
  private adaptTimer = 0;
  private adaptLast = 0;
  /** JS cost of the last frames (ms, EMA), for the lab's perf readout. */
  stats = { frameMs: 0, frames: 0, mapMs: 0, maps: 0, active: 0 };

  /* ---------------------------------------------------------------- lifecycle */

  install(): () => void {
    if (typeof window === 'undefined') return () => {};
    this.installs++;
    if (this.installs === 1) this.start();
    return () => { this.installs = Math.max(0, this.installs - 1); if (this.installs === 0) this.stop(); };
  }

  private start() {
    this.cap = detectGlass();
    const rm = window.matchMedia('(prefers-reduced-motion: reduce)');
    const readReduced = () => { this.reduced = rm.matches || new URLSearchParams(location.search).get('motion') === 'reduce'; };
    readReduced();
    const solid = ['(prefers-reduced-transparency: reduce)', '(prefers-contrast: more)', '(forced-colors: active)'].map((q) => window.matchMedia(q));
    const onSolid = () => { this.cap = detectGlass(); this.updateTier(); };
    rm.addEventListener('change', readReduced);
    solid.forEach((m) => m.addEventListener('change', onSolid));

    const st = stage.status();
    this.stageTier = st.state === 'static' ? 'static' : st.info?.tier ?? null;
    const offReady = onStageEvent('stage:ready', (d) => { this.stageTier = d.tier; this.updateTier(); });
    const offTier = onStageEvent('stage:tier', (d) => { this.stageTier = d.tier; this.updateTier(); });
    this.updateTier();

    this.io = new IntersectionObserver((entries) => {
      for (const e of entries) {
        const el = e.target as HTMLElement;
        const t = this.tracked.get(el); if (t) t.visible = e.isIntersecting;
        const r = this.refracted.get(el); if (r) { r.visible = e.isIntersecting; this.queueAssign(); }
      }
    }, { rootMargin: '64px' });
    // ResizeObserver callbacks run right after layout, so measuring there never forces an extra layout. The body is
    // observed too: content above a surface changing height moves it.
    if (typeof ResizeObserver !== 'undefined') {
      this.ro = new ResizeObserver(() => { this.measureAll(); this.kick(); });
      this.ro.observe(document.body);
    }

    const onMove = (e: PointerEvent) => {
      this.pointer.x = e.clientX; this.pointer.y = e.clientY; this.pointer.inside = true;
      this.pointer.coarse = e.pointerType === 'touch';
      this.kick();
    };
    const onLeave = (e: PointerEvent) => { if (!e.relatedTarget) { this.pointer.inside = false; this.kick(); } };
    const onOver = (e: PointerEvent) => {
      if (e.pointerType === 'touch') return;
      const el = (e.target as Element | null)?.closest?.('[data-lg-track]') as HTMLElement | null;
      if (el && !this.tracked.has(el)) { this.track(el, {}, true); }
    };
    const onScroll = () => { this.kick(); this.scheduleAdapt(); };
    const onResize = () => { this.rectsDirty = true; this.kick(); this.scheduleAdapt(true); };
    window.addEventListener('pointermove', onMove, { passive: true });
    window.addEventListener('pointerdown', onMove, { passive: true });
    document.documentElement.addEventListener('pointerleave', onLeave, { passive: true });
    document.addEventListener('pointerover', onOver, { passive: true });
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onResize, { passive: true });
    const themeObs = new MutationObserver(() => { for (const a of this.adapted.values()) a.section = null; this.scheduleAdapt(true); this.rebuildFilters(); });
    themeObs.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });

    this.cleanup.push(() => {
      rm.removeEventListener('change', readReduced);
      solid.forEach((m) => m.removeEventListener('change', onSolid));
      offReady(); offTier();
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerdown', onMove);
      document.documentElement.removeEventListener('pointerleave', onLeave);
      document.removeEventListener('pointerover', onOver);
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onResize);
      themeObs.disconnect();
    });
    if (process.env.NODE_ENV !== 'production') (window as unknown as { __glass?: unknown }).__glass = this;
  }

  private stop() {
    cancelAnimationFrame(this.raf); this.raf = 0;
    for (const r of [...this.refracted.values()]) this.unrefract(r.el);
    for (const t of [...this.tracked.values()]) this.clearTracked(t);
    this.tracked.clear(); this.adapted.clear();
    this.io?.disconnect(); this.io = null;
    this.ro?.disconnect(); this.ro = null;
    this.defs?.ownerSVGElement?.remove(); this.defs = null;
    this.cleanup.forEach((f) => f()); this.cleanup = [];
    window.clearTimeout(this.adaptTimer);
  }

  /* ---------------------------------------------------------------- tier */

  get tier(): GlassTier { return this.tierValue; }
  get capability(): GlassCapability { return this.cap; }
  subscribe(fn: () => void) { this.listeners.add(fn); return () => { this.listeners.delete(fn); }; }

  private updateTier() {
    const next = prefersSolidGlass() && !this.cap.override ? 'css' : tierForStage(this.cap.tier, this.stageTier, this.cap.override);
    if (next === this.tierValue) return;
    this.tierValue = next;
    document.documentElement.dataset.glass = next;
    this.rebuildFilters();
    this.listeners.forEach((f) => f());
  }

  /* ---------------------------------------------------------------- tracking (light, magnetic, press) */

  track(el: HTMLElement, opts: TrackOptions = {}, auto = false): () => void {
    let t = this.tracked.get(el);
    if (!t) {
      const rest = opts.rest ?? { x: 28, y: -10 };
      t = {
        el, auto, refs: 0, angle: 225, visible: true, written: {}, rect: null, settled: false, fixed: isFixed(el),
        opts: { magnetic: opts.magnetic ?? 0, radius: opts.radius ?? 90, rest },
        sx: springOf(rest.x), sy: springOf(rest.y), near: springOf(0, SPRING.gentle),
        mx: springOf(0, SPRING.magnetic), my: springOf(0, SPRING.magnetic), press: createSpring(0, { ...SPRING.press, precision: 0.002 }),
      };
      this.tracked.set(el, t);
      this.io?.observe(el);
      this.ro?.observe(el);
      this.rectsDirty = true;
    } else if (!auto) {
      t.auto = false;
      t.opts = { magnetic: opts.magnetic ?? t.opts.magnetic, radius: opts.radius ?? t.opts.radius, rest: opts.rest ?? t.opts.rest };
    }
    if (!auto) t.refs++;
    this.kick();
    const tt = t;
    return () => {
      tt.refs = Math.max(0, tt.refs - 1);
      if (tt.refs === 0 && !tt.auto) { this.clearTracked(tt); this.tracked.delete(el); this.ro?.unobserve(el); if (!this.refracted.has(el)) this.io?.unobserve(el); }
    };
  }

  private clearTracked(t: Tracked) {
    for (const k of Object.keys(t.written)) t.el.style.removeProperty(k);
    t.written = {};
  }

  /** Press compression. `point` = client coordinates of the press (deformation origin). */
  press(el: HTMLElement, down: boolean, point?: { x: number; y: number }) {
    const t = this.tracked.get(el) ?? (this.track(el, {}, true), this.tracked.get(el)!);
    if (down && point) {
      const r = el.getBoundingClientRect();
      this.write(t, '--lg-ox', `${(point.x - r.left).toFixed(1)}px`);
      this.write(t, '--lg-oy', `${(point.y - r.top).toFixed(1)}px`);
      // A touch press also places the light under the finger.
      if (this.pointer.coarse) { t.sx.snap(((point.x - r.left) / r.width) * 100); t.sy.snap(((point.y - r.top) / r.height) * 100); }
    } else if (down) { this.write(t, '--lg-ox', '50%'); this.write(t, '--lg-oy', '50%'); }
    if (this.reduced) t.press.snap(down ? 1 : 0); else t.press.target = down ? 1 : 0;
    t.settled = false;
    this.kick();
  }

  private kick() {
    if (!this.raf && this.installs > 0) { this.raf = requestAnimationFrame(this.frame); }
  }

  private write(t: Tracked, prop: string, value: string) {
    if (t.written[prop] === value) return;
    t.written[prop] = value;
    t.el.style.setProperty(prop, value);
  }

  private measureAll() {
    this.rectsDirty = false;
    const sx = window.scrollX, sy = window.scrollY;
    for (const t of this.tracked.values()) {
      if (!t.el.isConnected) { t.rect = null; continue; }
      const r = t.el.getBoundingClientRect();
      const ox = t.fixed ? 0 : sx, oy = t.fixed ? 0 : sy;
      t.rect = { left: r.left - t.mx.value + ox, top: r.top - t.my.value + oy, width: Math.max(1, r.width), height: Math.max(1, r.height) };
      t.settled = false;
    }
  }

  private frame = (now: number) => {
    this.raf = 0;
    const t0 = performance.now();
    const dt = this.last ? Math.min(0.05, (now - this.last) / 1000) : 1 / 60;
    this.last = now;
    const { x: px, y: py, inside } = this.pointer;
    const usePointer = inside && !this.reduced && !this.pointer.coarse;
    let busy = false;

    // Measure only after a resize or for surfaces registered since the last layout (normally done by the
    // ResizeObserver callback, where layout is already clean).
    if (this.rectsDirty) this.measureAll();
    const sx = window.scrollX, sy = window.scrollY;
    // Simulate + write phase (no layout reads).
    for (const t of this.tracked.values()) {
      const rect = t.rect;
      if (!rect || !t.visible) continue;
      const left = t.fixed ? rect.left : rect.left - sx, top = t.fixed ? rect.top : rect.top - sy;
      const { width: w, height: h } = rect;
      const cx = left + w / 2, cy = top + h / 2;
      const dx = px - cx, dy = py - cy;
      // Distance from the cursor to the box edge (0 inside).
      const ex = Math.max(0, Math.abs(dx) - w / 2), ey = Math.max(0, Math.abs(dy) - h / 2);
      const edgeDist = Math.hypot(ex, ey);
      // Far away and at rest: nothing to do.
      if (t.settled && (!usePointer || edgeDist > t.opts.radius) && t.near.value === 0) continue;
      const nearT = usePointer ? Math.max(0, 1 - edgeDist / t.opts.radius) : 0;
      const near = nearT * nearT * (3 - 2 * nearT);
      t.near.target = near;
      if (usePointer && near > 0) {
        const lx = ((px - left) / w) * 100, ly = ((py - top) / h) * 100;
        // Light gathers toward the cursor; it never leaves the glass entirely (clamped a little outside).
        t.sx.target = t.opts.rest.x + (Math.max(-25, Math.min(125, lx)) - t.opts.rest.x) * near;
        t.sy.target = t.opts.rest.y + (Math.max(-30, Math.min(130, ly)) - t.opts.rest.y) * near;
        t.angle = (Math.atan2(dy, dx) * 180) / Math.PI + 90;
        if (t.opts.magnetic > 0) {
          const pull = 0.22 * near;
          t.mx.target = Math.max(-t.opts.magnetic, Math.min(t.opts.magnetic, dx * pull));
          t.my.target = Math.max(-t.opts.magnetic, Math.min(t.opts.magnetic, dy * pull));
        }
      } else {
        t.sx.target = t.opts.rest.x; t.sy.target = t.opts.rest.y;
        t.mx.target = 0; t.my.target = 0;
      }
      if (this.reduced) { t.sx.snap(t.sx.target); t.sy.snap(t.sy.target); t.near.snap(t.near.target); t.mx.snap(0); t.my.snap(0); }
      const settled = [t.sx.step(dt), t.sy.step(dt), t.near.step(dt), t.mx.step(dt), t.my.step(dt), t.press.step(dt)].every(Boolean);
      t.settled = settled;
      if (!settled) busy = true;
      this.write(t, '--lg-x', `${t.sx.value.toFixed(1)}%`);
      this.write(t, '--lg-y', `${t.sy.value.toFixed(1)}%`);
      this.write(t, '--lg-near', t.near.value.toFixed(3));
      this.write(t, '--lg-angle', `${t.angle.toFixed(0)}deg`);
      if (usePointer && near > 0) {
        this.write(t, '--lg-px', `${(px - left).toFixed(0)}px`);
        this.write(t, '--lg-py', `${(py - top).toFixed(0)}px`);
      }
      if (t.opts.magnetic > 0) {
        this.write(t, '--lg-mx', `${t.mx.value.toFixed(2)}px`);
        this.write(t, '--lg-my', `${t.my.value.toFixed(2)}px`);
      }
      this.write(t, '--lg-press', t.press.value.toFixed(4));
      // The rim glint follows the cursor around the rim while it is near.
      const r = this.refracted.get(t.el) ?? this.lightOwner.get(t.el);
      if (r?.light) {
        const az = near > 0.02 ? lerpAngle(KEY_AZIMUTH, t.angle - 90, near) : KEY_AZIMUTH;
        if (Math.abs(az - r.azimuth) > 1.5) { r.azimuth = az; r.light.setAttribute('azimuth', az.toFixed(1)); }
      }
      // Auto-tracked (delegated) surfaces drop out once the cursor has left and everything settled.
      if (t.auto && settled && t.near.value === 0 && t.press.value === 0 && t.refs === 0) {
        this.clearTracked(t); this.tracked.delete(t.el); this.io?.unobserve(t.el); this.ro?.unobserve(t.el);
      }
    }
    const ms = performance.now() - t0;
    this.stats.frameMs = this.stats.frameMs ? this.stats.frameMs * 0.9 + ms * 0.1 : ms;
    this.stats.frames++;
    if (busy) this.kick();
  };

  /* ---------------------------------------------------------------- refraction */

  refract(el: HTMLElement, opts: RefractOptions = {}): () => void {
    if (this.refracted.has(el)) this.unrefract(el);
    const entry: Refracted = {
      el, opts, priority: opts.priority ?? 0, visible: true, width: 0, height: 0, radius: 0,
      filterId: null, mapKey: null, light: null, azimuth: KEY_AZIMUTH, ro: null, resizeTimer: 0,
    };
    this.refracted.set(el, entry);
    const owner = el.hasAttribute('data-lg-live') ? el : (el.parentElement?.closest('[data-lg-live]') as HTMLElement | null);
    if (owner && owner !== el) this.lightOwner.set(owner, entry);
    this.measure(entry);
    if (typeof ResizeObserver !== 'undefined') {
      entry.ro = new ResizeObserver(() => {
        const pw = entry.width, ph = entry.height;
        this.measure(entry);
        if (Math.abs(pw - entry.width) < 2 && Math.abs(ph - entry.height) < 2) return;
        // While a size is animating, stretch the current map; regenerate once it settles.
        this.stretchFilter(entry);
        window.clearTimeout(entry.resizeTimer);
        entry.resizeTimer = window.setTimeout(() => { if (entry.filterId) this.applyFilter(entry); }, 140);
      });
      entry.ro.observe(el);
    }
    this.io?.observe(el);
    this.queueAssign();
    return () => this.unrefract(el);
  }

  private unrefract(el: HTMLElement) {
    const e = this.refracted.get(el);
    if (!e) return;
    e.ro?.disconnect();
    window.clearTimeout(e.resizeTimer);
    this.removeFilter(e);
    this.refracted.delete(el);
    for (const [owner, v] of this.lightOwner) if (v === e) this.lightOwner.delete(owner);
    if (!this.tracked.has(el)) this.io?.unobserve(el);
    this.queueAssign();
  }

  private measure(e: Refracted) {
    const cs = getComputedStyle(e.el);
    e.width = e.el.offsetWidth; e.height = e.el.offsetHeight;
    const r = parseFloat(cs.borderTopLeftRadius) || 0;
    e.radius = Math.min(r, e.width / 2, e.height / 2);
  }

  private queueAssign() {
    if (this.assignQueued) return;
    this.assignQueued = true;
    requestAnimationFrame(() => { this.assignQueued = false; this.assign(); });
  }

  /** Give filters to the highest-priority visible surfaces within the budget; take them from the rest. */
  private assign() {
    const on = this.tierValue !== 'css';
    const ranked = [...this.refracted.values()]
      .filter((e) => on && e.visible && e.el.isConnected && e.width > 8 && e.height > 8)
      .sort((a, b) => b.priority - a.priority || a.width * a.height - b.width * b.height);
    const winners = new Set(ranked.slice(0, MAX_REFRACT));
    for (const e of this.refracted.values()) {
      if (winners.has(e)) { if (!e.filterId) this.applyFilter(e); }
      else if (e.filterId) this.removeFilter(e);
    }
    this.stats.active = winners.size;
  }

  private rebuildFilters() {
    for (const e of this.refracted.values()) if (e.filterId) this.removeFilter(e);
    this.queueAssign();
  }

  private ensureDefs(): SVGDefsElement {
    if (this.defs?.isConnected) return this.defs;
    const svg = document.createElementNS(SVG_NS, 'svg');
    svg.setAttribute('aria-hidden', 'true');
    svg.setAttribute('focusable', 'false');
    svg.setAttribute('width', '0'); svg.setAttribute('height', '0');
    svg.setAttribute('data-glass-defs', '');
    svg.style.cssText = 'position:absolute;width:0;height:0;overflow:hidden;pointer-events:none';
    const defs = document.createElementNS(SVG_NS, 'defs');
    svg.appendChild(defs);
    document.body.appendChild(svg);
    this.defs = defs;
    return defs;
  }

  private look(e: Refracted): FilterLook {
    const light = document.documentElement.dataset.theme === 'light';
    return {
      lighting: this.tierValue === 'refract-full' && e.opts.lighting !== false,
      azimuth: e.azimuth,
      elevation: 15,
      lightColor: light ? '#ffffff' : '#dcfffa',
      specular: light ? 0.75 : 0.5,
    };
  }

  private applyFilter(e: Refracted) {
    const look = this.look(e);
    const maps: RefractionMaps | null = getRefractionMaps(
      { width: e.width, height: e.height, radius: e.radius },
      { ...e.opts, height: look.lighting, dispersion: e.opts.dispersion ?? 0.09 },
    );
    if (!maps) { this.removeFilter(e); return; }
    if (e.filterId && e.mapKey === maps.key) return;
    if (maps.ms > 0) { this.stats.mapMs = maps.ms; this.stats.maps++; }
    const defs = this.ensureDefs();
    const id = e.filterId ?? `lg-refract-${++this.filterSeq}`;
    const holder = document.createElementNS(SVG_NS, 'svg');
    holder.innerHTML = filterMarkup(id, maps, look);
    const filter = holder.firstElementChild;
    if (!filter) return;
    defs.querySelector(`#${id}`)?.remove();
    defs.appendChild(filter);
    e.filterId = id; e.mapKey = maps.key;
    e.light = filter.querySelector('feDistantLight');
    e.el.style.setProperty('--lg-filter', `url(#${id})`);
    e.el.setAttribute('data-lg-refract', '');
  }

  private stretchFilter(e: Refracted) {
    if (!e.filterId || !this.defs) return;
    const f = this.defs.querySelector(`#${e.filterId}`);
    if (!f) return;
    for (const node of [f, ...Array.from(f.querySelectorAll('feImage'))]) {
      node.setAttribute('width', String(e.width)); node.setAttribute('height', String(e.height));
    }
  }

  private removeFilter(e: Refracted) {
    if (e.filterId) this.defs?.querySelector(`#${e.filterId}`)?.remove();
    e.filterId = null; e.mapKey = null; e.light = null;
    e.el.style.removeProperty('--lg-filter');
    e.el.removeAttribute('data-lg-refract');
  }

  /**
   * Temporarily drop the SVG refraction from every surface (the CSS material stays). Chromium cannot snapshot
   * elements whose backdrop-filter references an SVG filter for a View Transition (the old snapshot comes out
   * empty), so the theme wave suspends refraction for its duration. Returns the resume function.
   */
  suspendRefraction(): () => void {
    const paused: HTMLElement[] = [];
    for (const e of this.refracted.values()) {
      if (e.filterId && e.el.hasAttribute('data-lg-refract')) { e.el.removeAttribute('data-lg-refract'); paused.push(e.el); }
    }
    return () => { for (const el of paused) if (this.refracted.get(el)?.filterId) el.setAttribute('data-lg-refract', ''); };
  }

  /* ---------------------------------------------------------------- adaptive transparency */

  /** Floating surfaces (nav, toolbars): learn what scrolls behind and the colour of the light there. */
  adapt(el: HTMLElement): () => void {
    this.adapted.set(el, { el, behind: '', ambient: '', section: null });
    this.scheduleAdapt(true);
    return () => { this.adapted.delete(el); };
  }

  private scheduleAdapt(now = false) {
    if (!this.adapted.size) return;
    const wait = now ? 0 : Math.max(0, 110 - (performance.now() - this.adaptLast));
    if (this.adaptTimer && !now) return;
    window.clearTimeout(this.adaptTimer);
    this.adaptTimer = window.setTimeout(() => { this.adaptTimer = 0; this.adaptLast = performance.now(); this.runAdapt(); }, wait);
  }

  private runAdapt() {
    for (const a of this.adapted.values()) {
      if (!a.el.isConnected) continue;
      const r = a.el.getBoundingClientRect();
      if (r.width < 4 || r.bottom < 0 || r.top > innerHeight) continue;
      const y = r.top + r.height / 2;
      let content = false; let section: Element | null = null;
      for (let i = 1; i <= 5 && !content; i++) {
        const x = r.left + (r.width * i) / 6;
        for (const hit of document.elementsFromPoint(x, y)) {
          if (hit === a.el || a.el.contains(hit) || hit.contains(a.el)) continue;
          if (hit === document.body || hit === document.documentElement || hit.closest('.stage, [data-lg-ignore]')) continue;
          section ??= hit.closest('[data-aurora]');
          if (isContent(hit)) { content = true; break; }
        }
      }
      const behind = content ? 'content' : 'field';
      if (behind !== a.behind) { a.behind = behind; a.el.dataset.lgBehind = behind; }
      if (section !== a.section || !a.ambient) {
        a.section = section;
        const src = section ?? document.documentElement;
        const cs = getComputedStyle(src);
        const amb = cs.getPropertyValue('--aurora-a').trim();
        const amb2 = cs.getPropertyValue('--aurora-c').trim();
        if (amb && amb !== a.ambient) { a.ambient = amb; a.el.style.setProperty('--lg-ambient', amb); a.el.style.setProperty('--lg-ambient-2', amb2 || amb); }
      }
    }
  }

  /* ---------------------------------------------------------------- theme wave */

  /** Light the rims of visible glass in sequence, outward from `origin` (viewport px), over `--dur-wave`. */
  waveFrom(origin: { x: number; y: number }) {
    if (this.reduced || typeof document === 'undefined') return;
    const els = Array.from(document.querySelectorAll<HTMLElement>('.lg, .lgb, [data-lg-track]')).slice(0, 80);
    const diag = Math.hypot(innerWidth, innerHeight);
    for (const el of els) {
      const r = el.getBoundingClientRect();
      if (r.bottom < 0 || r.top > innerHeight || r.width === 0) continue;
      const d = Math.hypot(r.left + r.width / 2 - origin.x, r.top + r.height / 2 - origin.y);
      el.style.setProperty('--lg-flash-delay', `${Math.round((d / diag) * 950)}ms`);
      el.classList.remove('lg-flash');
      void el.offsetWidth;
      el.classList.add('lg-flash');
      window.setTimeout(() => el.classList.remove('lg-flash'), 1900);
    }
  }
}

/** Is the element (or an ancestor) position: fixed? Then its viewport box does not move with scroll. */
function isFixed(el: Element): boolean {
  for (let n: Element | null = el; n && n !== document.body; n = n.parentElement) {
    const p = getComputedStyle(n).position;
    if (p === 'fixed') return true;
  }
  return false;
}

function isContent(el: Element): boolean {
  const tag = el.tagName;
  if (tag === 'IMG' || tag === 'VIDEO' || tag === 'CANVAS' || tag === 'PICTURE' || tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'svg' || tag === 'IFRAME') return true;
  for (const n of Array.from(el.childNodes)) if (n.nodeType === 3 && (n.textContent ?? '').trim()) return true;
  const cs = getComputedStyle(el);
  if (cs.backgroundImage !== 'none') return true;
  const m = cs.backgroundColor.match(/rgba?\(([^)]+)\)/);
  if (m) { const parts = m[1].split(/[\s,/]+/).filter(Boolean); const a = parts.length > 3 ? parseFloat(parts[3]) : 1; if (a > 0.35) return true; }
  return false;
}

function lerpAngle(a: number, b: number, t: number) {
  const d = ((b - a) % 360 + 540) % 360 - 180;
  return a + d * t;
}

export const glass = new GlassEngine();
export type { GlassEngine };
export function installGlass() { return glass.install(); }
