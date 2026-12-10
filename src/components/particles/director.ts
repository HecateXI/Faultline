/**
 * The particle director: the three-free brain of a particle field. Page code talks to it (setFormation, scrub,
 * pulse, fracture, addNode, ...); the stage layer (./layer, loaded lazily with three.js) reads its state every
 * frame and simulates on the GPU. State lives here, not in the layer, so calls made before WebGL is ready (or
 * across a context loss / tier change, when the layer is rebuilt) are never lost.
 *
 * Honesty: the scan bindings (listenToScan) only mirror real stage bus events (scan:start/page/finding/done/
 * error), which page code emits from real scanner progress. Nothing here invents pages or findings.
 */
import { onStageEvent } from '@/components/stage/bus';
import {
  DATA_FORMATIONS, type Certainty, type FormationName, type FormationOptions, type GraphNodeInput, type GraphNodeView,
  type MorphOrder, type ParticleStats, type Region, type Severity,
} from './types';

export const MAX_NODES = 48;
export const MAX_LINKS = 64;
export const MAX_FRACTURES = 6;
export const MAX_PULSES = 6;

const SEVERITY_LEVEL: Record<Severity, number> = { critical: 1, high: 0.74, medium: 0.48, low: 0.24 };

export interface DirectorOptions {
  /** Autoplay through these formations (continuous evolution). Empty = hold the first formation. */
  sequence?: FormationName[];
  /** Seconds each formation holds in autoplay (default 6.5). */
  hold?: number;
  /** Morph seconds in autoplay (default 2.8). */
  morph?: number;
  /** First formation (default: the first of `sequence`, else 'waves'). */
  initial?: FormationName;
  /** Enter from a scattered cloud (default true). */
  enter?: boolean;
  /** Per-formation placement and data options (offset, scale, element, text). */
  formations?: Partial<Record<FormationName, FormationOptions>>;
  /** 0..1 how strongly the pointer reveals the hidden lattice (default 0.85). */
  inspect?: number;
  /** Elements the field thins out behind (headlines, body copy). Up to 4. */
  avoid?: Array<Element | null | undefined>;
  /** React to stage scan events (scan:start -> graph, scan:page -> node, scan:finding -> fracture). Default false. */
  scan?: boolean;
  /** Overall brightness 0..1.5 (default 1). */
  intensity?: number;
  /** The composed still used under reduced motion (default: the current formation). */
  still?: FormationName;
}

export interface GraphNode {
  id: string;
  url: string | null;
  parent: number; // index, -1 for the root
  depth: number;
  weight: number;
  target: [number, number, number];
  pos: [number, number, number];
  vel: [number, number, number];
  born: number;
  lit: number;
  litTarget: number;
  severity: number; // 0 none .. 1 critical
  severityName: Severity | null;
  certainty: Certainty | null;
  fractureAge: number;
}

export interface GraphLink { a: number; b: number; born: number }

export interface FractureSpec { region: Region; severity: number; soft: boolean; angle: number; age: number }
export interface PulseSpec { at: Region | { x: number; y: number }; age: number; strength: number; warm: number }

type Listener = () => void;

const GOLDEN = Math.PI * (3 - Math.sqrt(5));

function fib(k: number, n = MAX_NODES): [number, number, number] {
  const y = 1 - ((k + 0.5) / n) * 2;
  const r = Math.sqrt(Math.max(0, 1 - y * y));
  const th = GOLDEN * k * 7.0;
  return [Math.cos(th) * r, y, Math.sin(th) * r];
}

function pathOf(url: string | null): string {
  if (!url) return '';
  try { const u = new URL(url); return u.pathname.replace(/\/+$/, '') || '/'; } catch { return url; }
}

export class ParticleDirector {
  /* formation state (read by the layer) */
  from: FormationName;
  to: FormationName;
  morph = 1;
  duration = 2.4;
  spread = 0.55;
  order: MorphOrder = 'random';
  manual = false;
  readonly placement: Partial<Record<FormationName, FormationOptions>> = {};
  /** Data formation versions (bumped when their source changes). */
  readonly dataVersion: Partial<Record<FormationName, number>> = {};
  separation = 1;
  inspect: number;
  intensity: number;
  private intensityTarget: number;
  beam: number | null = null;
  readonly avoid: Element[] = [];
  readonly stillFormation: FormationName | null;

  /* autoplay */
  sequence: FormationName[];
  hold: number;
  autoMorph: number;
  autoplay: boolean;
  private seqIndex = 0;
  private holdLeft: number;

  /* graph */
  readonly nodes: GraphNode[] = [];
  readonly links: GraphLink[] = [];
  graphVersion = 0;
  /** Viewport positions of nodes (written by the layer each rendered frame). */
  readonly nodeViews: GraphNodeView[] = [];

  /* events in the field */
  readonly fractures: FractureSpec[] = [];
  readonly pulses: PulseSpec[] = [];

  /* runtime */
  /** Lab hooks set by the layer while it runs (GPU timing with gl.finish, renderer memory). Not for product code. */
  debug: { bench(n?: number): { simMs: number; drawMs: number; count: number }; memory(): { geometries: number; textures: number } } | null = null;
  time = 0;
  status: 'pending' | 'running' | 'unsupported' = 'pending';
  stats: ParticleStats | null = null;
  version = 0;
  private readonly listeners = new Set<Listener>();
  private readonly statusListeners = new Set<Listener>();
  private unsubs: Array<() => void> = [];
  private readonly wantScan: boolean;

  constructor(opts: DirectorOptions = {}) {
    this.sequence = opts.sequence ?? [];
    this.hold = opts.hold ?? 6.5;
    this.autoMorph = opts.morph ?? 2.8;
    this.autoplay = this.sequence.length > 1;
    const first = opts.initial ?? this.sequence[0] ?? 'waves';
    this.from = opts.enter === false ? first : 'scatter';
    this.to = first;
    this.morph = opts.enter === false ? 1 : 0;
    this.duration = opts.enter === false ? 0 : 3.4;
    this.spread = 0.7;
    this.order = 'radial';
    this.holdLeft = this.hold + this.duration;
    this.inspect = opts.inspect ?? 0.85;
    this.intensity = this.intensityTarget = opts.intensity ?? 1;
    this.stillFormation = opts.still ?? null;
    this.wantScan = !!opts.scan;
    for (const [k, v] of Object.entries(opts.formations ?? {})) this.placement[k as FormationName] = { ...v };
    for (const el of opts.avoid ?? []) if (el) this.avoid.push(el);
    for (const name of DATA_FORMATIONS) this.dataVersion[name] = 1;
    if (this.from === 'scatter' && this.sequence.length === 0) this.autoplay = false;
  }

  /* ------------------------------------------------------------------ subscriptions */

  /** State changed (the layer requests a frame; needed under reduced motion). */
  subscribe(fn: Listener): () => void { this.listeners.add(fn); return () => { this.listeners.delete(fn); }; }
  /** Status changed (pending / running / unsupported). */
  onStatus(fn: Listener): () => void { this.statusListeners.add(fn); return () => { this.statusListeners.delete(fn); }; }
  setStatus(s: ParticleDirector['status']) { if (s !== this.status) { this.status = s; for (const f of this.statusListeners) f(); } }
  private changed() { this.version++; for (const f of this.listeners) f(); }

  /** Attach bus listeners (scan events when enabled). Call once while mounted; returns the detach. */
  connect(): () => void {
    if (this.wantScan && this.unsubs.length === 0) this.listenToScan();
    return () => { for (const u of this.unsubs.splice(0)) u(); };
  }

  /* ------------------------------------------------------------------ formations */

  /** Morph to a formation. Stops autoplay unless `keepAutoplay`. */
  setFormation(name: FormationName, opts: FormationOptions & { keepAutoplay?: boolean } = {}) {
    this.applyOptions(name, opts);
    if (!opts.keepAutoplay) this.autoplay = false;
    this.manual = false;
    if (name === this.to && this.morph < 1) { this.changed(); return; }
    if (name === this.to && this.morph >= 1) {
      // Same formation: re-assemble only if its data changed.
      if (DATA_FORMATIONS.has(name) && (opts.element !== undefined || opts.text !== undefined)) { this.from = name; this.morph = 1; }
      this.changed();
      return;
    }
    this.from = this.morph >= 0.5 ? this.to : this.from;
    this.to = name;
    this.morph = 0;
    this.duration = opts.duration ?? 2.4;
    this.spread = opts.spread ?? 0.55;
    this.order = opts.order ?? 'random';
    if (this.duration <= 0) this.morph = 1;
    this.changed();
  }

  /** Scroll scrubbing: hold the blend between two formations at `progress` (0..1). Stops autoplay. */
  scrub(from: FormationName, to: FormationName, progress: number, opts: { spread?: number; order?: MorphOrder } = {}) {
    this.autoplay = false;
    this.manual = true;
    this.from = from;
    this.to = to;
    this.morph = Math.min(1, Math.max(0, progress));
    if (opts.spread !== undefined) this.spread = opts.spread;
    if (opts.order) this.order = opts.order;
    this.changed();
  }

  /** Scrub along a sequence: value 0 = names[0], 1 = names[1], 2.5 = halfway from names[2] to names[3]. */
  scrubSequence(names: FormationName[], value: number, opts: { spread?: number; order?: MorphOrder } = {}) {
    if (names.length === 0) return;
    const v = Math.min(names.length - 1, Math.max(0, value));
    const i = Math.min(names.length - 2, Math.floor(v));
    if (names.length === 1) { this.scrub(names[0], names[0], 1, opts); return; }
    this.scrub(names[i], names[i + 1], v - i, opts);
  }

  /** Resume (or start) autoplay through a sequence. */
  play(sequence?: FormationName[], opts: { hold?: number; morph?: number } = {}) {
    if (sequence) { this.sequence = sequence; this.seqIndex = Math.max(0, sequence.indexOf(this.to)); }
    if (opts.hold) this.hold = opts.hold;
    if (opts.morph) this.autoMorph = opts.morph;
    this.autoplay = this.sequence.length > 1;
    this.manual = false;
    this.holdLeft = this.morph < 1 ? this.hold + this.duration * (1 - this.morph) : this.hold;
    this.changed();
  }

  pause() { this.autoplay = false; this.changed(); }

  /** Placement and data options for a formation (without morphing to it). */
  prepare(name: FormationName, opts: FormationOptions) { this.applyOptions(name, opts); this.changed(); }

  private applyOptions(name: FormationName, opts: FormationOptions) {
    const cur = this.placement[name] ?? {};
    const next = { ...cur };
    if (opts.offset) next.offset = opts.offset;
    if (opts.scale !== undefined) next.scale = opts.scale;
    if (opts.weight !== undefined) next.weight = opts.weight;
    const dataKey = name === 'layers' ? 'site' : name;
    if (opts.element !== undefined && opts.element !== cur.element) {
      next.element = opts.element;
      this.placement[dataKey] = { ...(this.placement[dataKey] ?? {}), element: opts.element };
      this.dataVersion[dataKey] = (this.dataVersion[dataKey] ?? 1) + 1;
    }
    if (opts.text !== undefined && opts.text !== cur.text) { next.text = opts.text; this.dataVersion.text = (this.dataVersion.text ?? 1) + 1; }
    if (opts.separation !== undefined) this.separation = opts.separation;
    this.placement[name] = next;
  }

  /** Re-sample a data formation (e.g. after the source element's layout changed). */
  invalidate(name: FormationName) {
    const key = name === 'layers' ? 'site' : name;
    if (DATA_FORMATIONS.has(key)) { this.dataVersion[key] = (this.dataVersion[key] ?? 1) + 1; this.changed(); }
  }

  /** `layers`: how far the planes stand apart (0 = flat site, 1 = fully separated). Scroll-scrubbable. */
  setLayerSeparation(v: number) { this.separation = Math.min(1.5, Math.max(0, v)); this.changed(); }

  /* ------------------------------------------------------------------ effects */

  /** Overall brightness (eased over ~0.8 s). */
  setIntensity(v: number) { this.intensityTarget = Math.min(1.5, Math.max(0, v)); this.changed(); }

  /** How strongly the pointer reveals the hidden lattice (0 = never). */
  setInspect(v: number) { this.inspect = Math.min(1, Math.max(0, v)); this.changed(); }

  /** A scanning beam at a height in the anchor (0 top .. 1 bottom), or null for none (auto while a scan runs). */
  setBeam(v: number | null) { this.beam = v === null ? null : Math.min(1.2, Math.max(-0.2, v)); this.changed(); }

  /** Elements the field thins out behind (up to 4). */
  setAvoid(els: Array<Element | null | undefined>) { this.avoid.length = 0; for (const e of els) if (e && this.avoid.length < 4) this.avoid.push(e); this.changed(); }

  /** One energy pulse: a ring that pushes particles outward and lights them as it passes. */
  pulse(at: Region | { x: number; y: number }, opts: { strength?: number; warm?: boolean } = {}) {
    if (this.pulses.length >= MAX_PULSES) this.pulses.shift();
    this.pulses.push({ at, age: 0, strength: opts.strength ?? 1, warm: opts.warm ? 1 : 0 });
    this.changed();
  }

  /**
   * Fracture the particles inside a region: they split along a line, shift warm by severity and emit one pulse.
   * Confirmed = crisp split, suspected = soft. Persistent until clearFractures().
   */
  fracture(region: Region, severity: Severity = 'high', certainty: Certainty = 'confirmed') {
    if ('node' in region) { this.fractureNode(region.node, severity, certainty); return; }
    if (this.fractures.length >= MAX_FRACTURES) this.fractures.shift();
    const seed = this.fractures.length * 1.7 + this.time;
    this.fractures.push({ region, severity: SEVERITY_LEVEL[severity], soft: certainty === 'suspected', angle: 0.35 + (Math.sin(seed * 12.9898) * 0.5 + 0.5) * 0.9, age: 0 });
    this.pulse(region, { warm: true, strength: 0.6 + SEVERITY_LEVEL[severity] * 0.6 });
  }

  clearFractures() {
    this.fractures.length = 0;
    for (const n of this.nodes) { n.severity = 0; n.severityName = null; n.certainty = null; }
    this.graphVersion++;
    this.changed();
  }

  /* ------------------------------------------------------------------ graph (scan) */

  /** Remove all nodes and links. */
  clearGraph() { this.nodes.length = 0; this.links.length = 0; this.nodeViews.length = 0; this.graphVersion++; this.changed(); }

  /** Add a node (a real page). Returns its id. The first node is the root. */
  addNode(input: GraphNodeInput): string | null {
    const id = input.id ?? input.url ?? `n${this.nodes.length}`;
    const existing = this.nodes.findIndex((n) => n.id === id);
    if (existing >= 0) { this.light(existing, 1); return id; }
    if (this.nodes.length >= MAX_NODES) return null;
    let parent = -1;
    if (this.nodes.length > 0) {
      if (input.parent !== undefined && input.parent !== null) parent = Math.max(0, this.nodes.findIndex((n) => n.id === input.parent));
      else {
        // Longest URL path prefix among existing nodes, else the root.
        const p = pathOf(input.url ?? null);
        let best = 0, bestLen = -1;
        this.nodes.forEach((n, i) => {
          const np = pathOf(n.url);
          if (!np || np === p) return;
          const prefix = np === '/' ? '/' : `${np}/`;
          if ((np === '/' || p.startsWith(prefix)) && np.length > bestLen) { best = i; bestLen = np.length; }
        });
        parent = best;
      }
    }
    const k = this.nodes.length;
    const depth = parent < 0 ? 0 : this.nodes[parent].depth + 1;
    let target: [number, number, number] = [0, 0, 0];
    if (parent >= 0) {
      const pp = this.nodes[parent].target;
      const f = fib(k * 5 + 3);
      const pl = Math.hypot(pp[0], pp[1], pp[2]);
      const radius = Math.min(0.98, depth === 1 ? 0.62 : pl + 0.28 / Math.sqrt(depth));
      let dx = f[0] + (pl > 0 ? (pp[0] / pl) * 1.1 : 0), dy = f[1] + (pl > 0 ? (pp[1] / pl) * 1.1 : 0), dz = f[2] + (pl > 0 ? (pp[2] / pl) * 1.1 : 0);
      const dl = Math.hypot(dx, dy, dz) || 1;
      dx /= dl; dy /= dl; dz /= dl;
      target = [dx * radius, dy * radius * 0.86, dz * radius * 0.7];
    }
    const start: [number, number, number] = parent >= 0 ? [...this.nodes[parent].pos] : [0, 0, 0];
    this.nodes.push({
      id, url: input.url ?? null, parent, depth, weight: Math.min(2, Math.max(0.5, input.weight ?? (parent < 0 ? 1.6 : 1))),
      target, pos: start, vel: [0, 0, 0], born: this.time, lit: 1, litTarget: 0.35, severity: 0, severityName: null, certainty: null, fractureAge: 0,
    });
    if (parent >= 0) this.pushLink(parent, k);
    this.nodeViews.push({ id, url: input.url ?? null, parent: parent >= 0 ? this.nodes[parent].id : null, x: 0, y: 0, visible: false, severity: null, certainty: null });
    this.graphVersion++;
    this.pulse({ node: id }, { strength: parent < 0 ? 1.2 : 0.7 });
    return id;
  }

  /** Extra link between two existing nodes (by id). */
  addLink(a: string, b: string) {
    const ia = this.nodes.findIndex((n) => n.id === a), ib = this.nodes.findIndex((n) => n.id === b);
    if (ia < 0 || ib < 0 || ia === ib) return;
    if (this.links.some((l) => (l.a === ia && l.b === ib) || (l.a === ib && l.b === ia))) return;
    this.pushLink(ia, ib);
    this.graphVersion++;
    this.changed();
  }

  private pushLink(a: number, b: number) { if (this.links.length < MAX_LINKS) this.links.push({ a, b, born: this.time }); }

  /** Light a node (and dim the others), or null to return to the resting light. */
  illuminate(id: string | null) {
    for (const n of this.nodes) n.litTarget = id === null ? 0.35 : n.id === id ? 1 : 0.18;
    this.graphVersion++;
    this.changed();
  }

  private light(i: number, v: number) { this.nodes[i].lit = Math.max(this.nodes[i].lit, v); this.graphVersion++; this.changed(); }

  /** Fracture a node's structure (a verified finding on that page). */
  fractureNode(id: string, severity: Severity, certainty: Certainty) {
    const n = this.nodes.find((x) => x.id === id);
    if (!n) return;
    const s = SEVERITY_LEVEL[severity];
    if (s >= n.severity) { n.severity = s; n.severityName = severity; n.certainty = certainty; }
    else if (certainty === 'confirmed' && n.certainty === 'suspected') n.certainty = 'confirmed';
    n.fractureAge = 0;
    n.lit = 1;
    const v = this.nodeViews.find((x) => x.id === id);
    if (v) { v.severity = n.severityName; v.certainty = n.certainty; }
    this.graphVersion++;
    this.pulse({ node: id }, { warm: true, strength: 0.7 + s * 0.6 });
  }

  /** Bind to the stage's scan events (real progress only). Called by connect() when `scan: true`. */
  listenToScan() {
    this.unsubs.push(onStageEvent('scan:start', (d) => {
      this.clearGraph();
      this.clearFractures();
      this.setIntensity(1);
      this.setFormation('graph', { duration: 2.2, order: 'radial', spread: 0.6 });
      let rootUrl: string | null = null;
      try { rootUrl = d.url ? new URL(d.url).origin + '/' : null; } catch { rootUrl = d.url ?? null; }
      this.addNode({ id: 'root', url: rootUrl });
      if (d.origin) this.pulse({ x: d.origin.x + d.origin.width / 2, y: d.origin.y + d.origin.height / 2 }, { strength: 1.4 });
    }));
    this.unsubs.push(onStageEvent('scan:page', (d) => {
      if (this.to !== 'graph') this.setFormation('graph', { duration: 2.2, order: 'radial' });
      if (this.nodes.length === 0) this.addNode({ id: 'root', url: null });
      const sameAsRoot = this.nodes[0].url && pathOf(this.nodes[0].url) === pathOf(d.url) && this.originOf(d.url) === this.originOf(this.nodes[0].url);
      if (sameAsRoot) { this.light(0, 1); return; }
      this.addNode({ url: d.url });
    }));
    this.unsubs.push(onStageEvent('scan:finding', (d) => {
      let id: string | null = null;
      if (d.page) {
        const want = pathOf(d.page);
        const hit = this.nodes.find((n) => n.url === d.page) ?? this.nodes.find((n) => pathOf(n.url) === want);
        id = hit?.id ?? null;
      }
      id ??= this.nodes[this.nodes.length - 1]?.id ?? null;
      if (id) this.fractureNode(id, d.severity, d.certainty);
    }));
    this.unsubs.push(onStageEvent('scan:done', () => {
      for (const n of this.nodes) n.litTarget = 0.5;
      if (this.nodes[0]) this.pulse({ node: this.nodes[0].id }, { strength: 1 });
      this.graphVersion++;
      this.changed();
    }));
    this.unsubs.push(onStageEvent('scan:error', () => { this.setIntensity(0.45); for (const n of this.nodes) n.litTarget = 0.1; this.graphVersion++; }));
  }

  private originOf(u: string | null) { try { return u ? new URL(u).origin : ''; } catch { return ''; } }

  getNodes(): readonly GraphNodeView[] { return this.nodeViews; }

  /* ------------------------------------------------------------------ per frame (called by the layer) */

  /** Advance time-based state. `dt` = 0 under reduced motion (everything snaps to its end state). */
  tick(dt: number, reduced: boolean) {
    this.time += dt;
    if (reduced) {
      // A composed still: morphs complete at once (the layer shows `still` when one is set).
      if (!this.manual && this.morph < 1) { this.morph = 1; this.from = this.to; }
      this.intensity = this.intensityTarget;
      for (const n of this.nodes) { n.pos[0] = n.target[0]; n.pos[1] = n.target[1]; n.pos[2] = n.target[2]; n.lit = n.litTarget; n.fractureAge = 9; }
      for (const f of this.fractures) f.age = 9;
      this.pulses.length = 0;
      return;
    }
    if (!this.manual && this.morph < 1) {
      this.morph = this.duration > 0 ? Math.min(1, this.morph + dt / this.duration) : 1;
      if (this.morph >= 1) this.from = this.to;
    }
    if (this.autoplay && this.sequence.length > 1) {
      this.holdLeft -= dt;
      if (this.holdLeft <= 0) {
        const cur = this.sequence.indexOf(this.to);
        this.seqIndex = ((cur >= 0 ? cur : this.seqIndex) + 1) % this.sequence.length;
        const next = this.sequence[this.seqIndex];
        this.from = this.morph >= 0.5 ? this.to : this.from;
        this.to = next;
        this.morph = 0;
        this.duration = this.autoMorph;
        this.spread = 0.62;
        this.order = (['random', 'sweep', 'radial'] as const)[this.seqIndex % 3];
        this.holdLeft = this.hold + this.autoMorph;
      }
    }
    this.intensity += (this.intensityTarget - this.intensity) * (1 - Math.exp(-dt / 0.8));
    // Nodes grow out of their parents with a gentle spring (k 30, c 10).
    for (const n of this.nodes) {
      for (let a = 0; a < 3; a++) {
        const acc = -30 * (n.pos[a] - n.target[a]) - 10 * n.vel[a];
        n.vel[a] += acc * dt;
        n.pos[a] += n.vel[a] * dt;
      }
      n.lit += (n.litTarget - n.lit) * (1 - Math.exp(-dt / 1.4));
      n.fractureAge += dt;
    }
    for (const f of this.fractures) f.age += dt;
    for (let i = this.pulses.length - 1; i >= 0; i--) { this.pulses[i].age += dt; if (this.pulses[i].age > 2.6) this.pulses.splice(i, 1); }
  }

  /** True while something time-based is still moving (the layer keeps requesting frames). */
  get busy(): boolean { return this.morph < 1 || this.autoplay || this.pulses.length > 0; }
}
