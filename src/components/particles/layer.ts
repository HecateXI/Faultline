/**
 * The particle field as a stage layer (loads three.js; import it lazily through useStageLayer / ParticleField).
 *
 * GPGPU: positions, velocities and per-particle attributes live in float (or half-float) textures, W x H texels,
 * one texel per particle. Each frame one full-screen pass with three render targets integrates them (ping-pong);
 * one draw renders them as points (gl_VertexID -> texel). The glow pass draws only the lantern particles.
 *
 * Counts follow the stage tier budget (tier.particles x share): ultra 96 000, high 55 808, medium 23 808,
 * low 7 936. The director (three-free) owns the state, so a tier change or a context loss rebuilds the GPU side
 * without losing formations, nodes or fractures.
 */
import * as THREE from 'three';
import type { StageContext, StageFrame, StageLayer, StageMode, StageSize, TierSettings } from '@/components/stage/types';
import { buildSite, buildSymbol, buildText, proceduralSite, rectsFromElement, type DataTargets } from './data';
import { MAX_FRACTURES, MAX_LINKS, MAX_NODES, MAX_PULSES, type ParticleDirector } from './director';
import { RENDER_FRAG, RENDER_VERT, SIM_FRAG, SIM_VERT } from './shaders';
import { DATA_FORMATIONS, FORMATION_ID, type FormationName, type ParticleStats, type Region } from './types';

export interface ParticleLayerOptions {
  id?: string;
  /** Compositing order (100-199 scenes). Default 140. */
  order?: number;
  /** Share of the tier's particle budget (default 1: the hero). */
  share?: number;
  /** Stage modes this layer runs in (default ['full']; the live scan page may add 'calm'). */
  modes?: StageMode[];
}

/** How strongly each formation takes the slow camera drift and pointer parallax (DOM-aligned ones take none). */
const VIEW_WEIGHT: Record<FormationName, number> = {
  waves: 1, streams: 1, fracture: 0.8, orbit: 1, lattice: 1, symbol: 0.35, site: 0, layers: 0.15, graph: 0.75, timeline: 0.4, fragments: 0.8, text: 0.2, scatter: 1,
};

const CAM = 3.6;

interface DataEntry { key: string; tex: THREE.DataTexture; fit: DataTargets['fit']; center: [number, number] }

export function sizeFor(tier: TierSettings, share: number) {
  const budget = Math.max(0, Math.floor(tier.particles * share));
  const W = budget >= 16384 ? 256 : 128;
  const H = Math.max(8, Math.floor(budget / W));
  return { W, H, count: W * H };
}

function regionCenter(region: Region | { x: number; y: number }, out: { x: number; y: number; r: number }, nodePx: (id: string) => [number, number] | null): boolean {
  if (typeof Element !== 'undefined' && region instanceof Element) {
    if (!region.isConnected) return false;
    const b = region.getBoundingClientRect();
    out.x = b.left + b.width / 2; out.y = b.top + b.height / 2; out.r = Math.max(24, Math.max(b.width, b.height) * 0.6);
    return true;
  }
  if ('node' in region) {
    const p = nodePx(region.node);
    if (!p) return false;
    out.x = p[0]; out.y = p[1]; out.r = 70;
    return true;
  }
  if ('width' in region) { out.x = region.x + region.width / 2; out.y = region.y + region.height / 2; out.r = Math.max(40, Math.max(region.width, region.height) * 0.6); return true; }
  out.x = region.x; out.y = region.y; out.r = 60;
  return true;
}

export function createParticleLayer(anchor: Element, director: ParticleDirector, opts: ParticleLayerOptions = {}): StageLayer {
  const share = opts.share ?? 1;
  let ctx: StageContext;
  let W = 0, H = 0, count = 0;
  let precision: ParticleStats['precision'] = 'none';
  let type: THREE.TextureDataType = THREE.FloatType;
  let rtRead: THREE.WebGLRenderTarget | null = null;
  let rtWrite: THREE.WebGLRenderTarget | null = null;
  let simMat: THREE.RawShaderMaterial | null = null;
  let simMesh: THREE.Mesh | null = null;
  let drawMat: THREE.RawShaderMaterial | null = null;
  let points: THREE.Points | null = null;
  let geometry: THREE.BufferGeometry | null = null;
  let graphTex: THREE.DataTexture | null = null;
  let emptyTex: THREE.DataTexture | null = null;
  const dataCache = new Map<string, DataEntry>();
  let needSeed = true;
  let graphUploaded = -1;
  let unsubscribe: (() => void) | null = null;
  let disposed = false;

  // per-frame scratch (no allocations in update/render)
  const view = new THREE.Matrix3();
  const center = { x: 0, y: 0 };
  let unit = 1, aspect = 1;
  const tmp = { x: 0, y: 0, r: 0 };
  const warmA = new THREE.Color(), warmB = new THREE.Color();
  let warmTheme = '';
  let jsEma = 0;
  let calls = 0, drawn = 0;
  let dataBuilds = 0, lastBuildMs = 0;
  let viewYaw = 0, viewPitch = 0;
  const stats: ParticleStats = { count: 0, textureSize: [0, 0], precision: 'none', jsMs: 0, calls: 0, points: 0, from: 'waves', to: 'waves', morph: 1, tier: '', dataBuilds: 0, lastBuildMs: 0 };

  const nodeLocal = (i: number, out: [number, number]): number => {
    const n = director.nodes[i];
    const xf = director.placement.graph;
    const sc = xf?.scale ?? 0.82, ox = xf?.offset?.[0] ?? 0, oy = xf?.offset?.[1] ?? 0;
    const stretch = graphStretch();
    const x = n.pos[0] * stretch * sc + ox, y = n.pos[1] * sc + oy, z = n.pos[2] * sc;
    const e = view.elements; // column-major
    const vx = e[0] * x + e[3] * y + e[6] * z, vy = e[1] * x + e[4] * y + e[7] * z, vz = e[2] * x + e[5] * y + e[8] * z;
    const s = CAM / Math.max(CAM - vz, 0.3);
    out[0] = vx * s * unit; out[1] = -vy * s * unit;
    return s;
  };
  const graphStretch = () => Math.min(1.5, Math.max(0.8, aspect * 0.75));
  const nodeTmp: [number, number] = [0, 0];
  const nodePx = (id: string): [number, number] | null => {
    const i = director.nodes.findIndex((n) => n.id === id);
    if (i < 0) return null;
    nodeLocal(i, nodeTmp);
    return [center.x + nodeTmp[0], center.y + nodeTmp[1]];
  };

  function allocate(tier: TierSettings) {
    freeGpu();
    ({ W, H, count } = sizeFor(tier, share));
    if (count <= 0) return;
    const rtOpts = { count: 3, type, format: THREE.RGBAFormat, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthBuffer: false, stencilBuffer: false, generateMipmaps: false } as const;
    rtRead = new THREE.WebGLRenderTarget(W, H, rtOpts);
    rtWrite = new THREE.WebGLRenderTarget(W, H, rtOpts);
    geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(new Uint8Array(count), 1));
    geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e6);
    if (points) points.geometry = geometry;
    simMat!.uniforms.uTexW.value = W;
    drawMat!.uniforms.uTexW.value = W;
    simMat!.uniforms.uCount.value = count;
    // data textures depend on the count
    for (const d of dataCache.values()) d.tex.dispose();
    dataCache.clear();
    needSeed = true;
    stats.count = count; stats.textureSize = [W, H];
  }

  function freeGpu() {
    rtRead?.dispose(); rtWrite?.dispose(); rtRead = rtWrite = null;
    geometry?.dispose(); geometry = null;
  }

  function dataFor(name: FormationName): DataEntry | null {
    const key = name === 'layers' ? 'site' : name;
    if (!DATA_FORMATIONS.has(key)) return null;
    const p = director.placement[key];
    const el = key === 'site' ? p?.element ?? null : null;
    const ab = key === 'site' && el ? anchor.getBoundingClientRect() : null;
    const cacheKey = `${key}:${director.dataVersion[key] ?? 1}:${count}${ab ? `:${Math.round(ab.width)}x${Math.round(ab.height)}` : ''}${key === 'text' ? `:${p?.text ?? ''}` : ''}`;
    const hit = dataCache.get(key);
    if (hit && hit.key === cacheKey) return hit;
    const t0 = performance.now();
    let built: DataTargets;
    let c: [number, number] = [0, 0];
    if (key === 'symbol') built = buildSymbol(count);
    else if (key === 'text') built = buildText(p?.text ?? '', count, p?.weight ?? 560);
    else {
      let rects;
      if (el && ab && el.isConnected) rects = rectsFromElement(el, ab, Math.max(1, ab.height / 2));
      else rects = proceduralSite();
      built = buildSite(rects, count, el ? 'exact' : 'width');
      if (rects.length) {
        let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
        for (const r of rects) { x0 = Math.min(x0, r.cx - r.w / 2); x1 = Math.max(x1, r.cx + r.w / 2); y0 = Math.min(y0, r.cy - r.h / 2); y1 = Math.max(y1, r.cy + r.h / 2); }
        c = [(x0 + x1) / 2, (y0 + y1) / 2];
      }
    }
    const tex = new THREE.DataTexture(built.data, W, H, THREE.RGBAFormat, THREE.FloatType);
    tex.minFilter = tex.magFilter = THREE.NearestFilter;
    tex.generateMipmaps = false;
    tex.needsUpdate = true;
    hit?.tex.dispose();
    const entry: DataEntry = { key: cacheKey, tex, fit: built.fit, center: c };
    dataCache.set(key, entry);
    dataBuilds++;
    lastBuildMs = performance.now() - t0;
    return entry;
  }

  function fitScale(entry: DataEntry | null): number {
    if (!entry) return 1;
    if (entry.fit === 'radius') return Math.min(aspect, 1) * 0.8;
    if (entry.fit === 'width') return Math.min(aspect * 0.86, 1.6);
    return 1;
  }

  function setXf(target: THREE.Vector4, name: FormationName, entry: DataEntry | null) {
    const p = director.placement[name];
    const def = name === 'graph' ? 0.82 : 1;
    target.set(p?.offset?.[0] ?? 0, p?.offset?.[1] ?? 0, p?.scale ?? def, fitScale(entry));
  }

  function uploadGraph() {
    if (!graphTex) return;
    const d = graphTex.image.data as Float32Array;
    const nodes = director.nodes;
    for (let i = 0; i < MAX_NODES; i++) {
      const o = i * 4, s = (MAX_LINKS + i) * 4;
      const n = nodes[i];
      if (!n) { d[o] = d[o + 1] = d[o + 2] = d[o + 3] = 0; d[s] = d[s + 1] = d[s + 2] = d[s + 3] = 0; continue; }
      const grow = Math.min(1, (director.time - n.born) / 0.9);
      d[o] = n.pos[0]; d[o + 1] = n.pos[1]; d[o + 2] = n.pos[2]; d[o + 3] = n.weight * (0.3 + 0.7 * grow);
      d[s] = n.lit; d[s + 1] = n.severity; d[s + 2] = n.certainty === 'confirmed' ? 1 : 0.5; d[s + 3] = n.fractureAge;
    }
    for (let j = 0; j < MAX_LINKS; j++) {
      const o = (MAX_LINKS * 2 + j) * 4;
      const l = director.links[j];
      if (!l) { d[o] = d[o + 1] = d[o + 2] = d[o + 3] = 0; continue; }
      d[o] = l.a; d[o + 1] = l.b; d[o + 2] = Math.min(1, (director.time - l.born) / 1.1); d[o + 3] = 0;
    }
    graphTex.needsUpdate = true;
  }

  function readWarm(theme: string) {
    if (theme === warmTheme) return;
    warmTheme = theme;
    const cs = getComputedStyle(document.documentElement);
    try { warmA.setStyle(cs.getPropertyValue('--high').trim() || '#ff9447'); } catch { warmA.setStyle('#ff9447'); }
    try { warmB.setStyle(cs.getPropertyValue('--critical').trim() || '#ff6a5c'); } catch { warmB.setStyle('#ff6a5c'); }
  }

  const layer: StageLayer = {
    id: opts.id ?? 'particles',
    order: opts.order ?? 140,
    glow: true,
    anchor,
    modes: opts.modes ?? ['full'],

    async init(c) {
      ctx = c;
      disposed = false;
      const ext = ctx.renderer.extensions;
      if (ext.has('EXT_color_buffer_float')) { type = THREE.FloatType; precision = 'float'; }
      else if (ext.has('EXT_color_buffer_half_float')) { type = THREE.HalfFloatType; precision = 'half'; }
      else { precision = 'none'; director.setStatus('unsupported'); throw new Error('particles: no renderable float textures'); }
      stats.precision = precision;

      emptyTex = new THREE.DataTexture(new Float32Array(4), 1, 1, THREE.RGBAFormat, THREE.FloatType);
      emptyTex.needsUpdate = true;
      graphTex = new THREE.DataTexture(new Float32Array(MAX_LINKS * 3 * 4), MAX_LINKS, 3, THREE.RGBAFormat, THREE.FloatType);
      graphTex.minFilter = graphTex.magFilter = THREE.NearestFilter;
      graphTex.needsUpdate = true;

      const shared = {
        uView: { value: view }, uUnit: { value: 1 }, uCam: { value: CAM }, uAspect: { value: 1 }, uTexW: { value: 1 }, uCount: { value: 1 }, uCenterPx: { value: new THREE.Vector2() },
      };
      simMat = new THREE.RawShaderMaterial({
        glslVersion: THREE.GLSL3,
        vertexShader: SIM_VERT,
        fragmentShader: SIM_FRAG,
        uniforms: {
          ...ctx.uniforms, ...shared,
          uPos: { value: null }, uVel: { value: null }, uDataFrom: { value: emptyTex }, uDataTo: { value: emptyTex }, uGraph: { value: graphTex },
          uNodeCount: { value: 0 }, uLinkCount: { value: 0 }, uGraphStretch: { value: 1 }, uSep: { value: 1 }, uSiteCenter: { value: new THREE.Vector2() },
          uFrom: { value: 0 }, uTo: { value: 0 }, uMorph: { value: 1 }, uSpread: { value: 0.5 }, uOrder: { value: 0 },
          uXfFrom: { value: new THREE.Vector4(0, 0, 1, 1) }, uXfTo: { value: new THREE.Vector4(0, 0, 1, 1) },
          uMode: { value: 1 }, uT: { value: 0 }, uDt: { value: 0 }, uStiff: { value: 9 }, uDamp: { value: 4.6 }, uTurb: { value: 0.07 },
          uPtr: { value: new THREE.Vector2(-1e4, -1e4) }, uPtrVel: { value: new THREE.Vector2() }, uPtrAmt: { value: 0 }, uPtrDown: { value: 0 }, uPtrRadius: { value: 150 },
          uInspect: { value: 0.85 },
          uFrac: { value: Array.from({ length: MAX_FRACTURES }, () => new THREE.Vector4()) },
          uFracB: { value: Array.from({ length: MAX_FRACTURES }, () => new THREE.Vector4()) },
          uPulse: { value: Array.from({ length: MAX_PULSES }, () => new THREE.Vector4()) },
          uBeam: { value: -1e6 }, uBeamAmt: { value: 0 }, uFocusPx: { value: new THREE.Vector3() }, uScrollV: { value: 0 },
        },
        depthTest: false, depthWrite: false, blending: THREE.NoBlending,
      });
      simMesh = ctx.fullscreen(simMat as unknown as THREE.ShaderMaterial);
      drawMat = new THREE.RawShaderMaterial({
        glslVersion: THREE.GLSL3,
        vertexShader: RENDER_VERT,
        fragmentShader: RENDER_FRAG,
        uniforms: {
          ...ctx.uniforms, ...shared,
          uPos: { value: null }, uVel: { value: null }, uAttr: { value: null },
          uSize: { value: 2 }, uGlowPass: { value: 0 }, uGlowScale: { value: 0.5 }, uHalo: { value: 0 }, uLight: { value: 0 }, uBright: { value: 1 },
          uWarmA: { value: warmA }, uWarmB: { value: warmB },
          uAvoid: { value: Array.from({ length: 4 }, () => new THREE.Vector4()) },
        },
        transparent: true, depthTest: false, depthWrite: false, blending: THREE.AdditiveBlending, premultipliedAlpha: true,
      });
      allocate(ctx.tier);
      points = new THREE.Points(geometry ?? new THREE.BufferGeometry(), drawMat);
      points.frustumCulled = false;
      await ctx.compile(simMesh);
      await ctx.compile(points);
      unsubscribe = director.subscribe(() => ctx.requestRender());
      director.debug = {
        // Lab only: wall time of the GPU work (gl.finish), averaged. The canvas is untouched (scratch target).
        bench(n = 10) {
          const r = ctx.renderer, gl = r.getContext();
          if (!simMesh || !points || !rtWrite) return { simMs: 0, drawMs: 0, count };
          r.setRenderTarget(rtWrite); ctx.draw(simMesh); gl.finish();
          let t = performance.now();
          for (let i = 0; i < n; i++) { r.setRenderTarget(rtWrite); ctx.draw(simMesh); }
          gl.finish();
          const simMs = (performance.now() - t) / n;
          const scratch = new THREE.WebGLRenderTarget(ctx.size.bufferWidth, ctx.size.bufferHeight, { depthBuffer: false });
          r.setRenderTarget(scratch); ctx.draw(points); gl.finish();
          t = performance.now();
          for (let i = 0; i < n; i++) ctx.draw(points);
          gl.finish();
          const drawMs = (performance.now() - t) / n;
          r.setRenderTarget(null);
          scratch.dispose();
          return { simMs: Math.round(simMs * 100) / 100, drawMs: Math.round(drawMs * 100) / 100, count };
        },
        memory: () => ({ geometries: ctx.renderer.info.memory.geometries, textures: ctx.renderer.info.memory.textures }),
      };
      director.setStatus('running');
    },

    setTier(tier) {
      allocate(tier);
      // Re-seed at the current targets: a tier change must not replay the entrance.
      ctx.requestRender();
    },

    resize(_size: StageSize) { /* sizes are read from the anchor every frame */ },

    update(f: StageFrame) {
      if (!simMat || !rtRead || !rtWrite || !simMesh || count === 0) return;
      const t0 = performance.now();
      calls = 0;
      director.tick(f.delta, f.reducedMotion);

      // anchor -> world mapping
      const b = anchor.getBoundingClientRect();
      center.x = b.left + b.width / 2; center.y = b.top + b.height / 2;
      unit = Math.max(40, b.height / 2);
      aspect = Math.max(0.3, b.width / Math.max(1, b.height));
      const u = simMat.uniforms;
      u.uUnit.value = unit; u.uAspect.value = aspect; (u.uCenterPx.value as THREE.Vector2).set(center.x, center.y);

      // formations (reduced motion: the composed still)
      const still = f.reducedMotion && director.stillFormation && !director.manual ? director.stillFormation : null;
      const from = still ?? director.from, to = still ?? director.to;
      const dFrom = dataFor(from), dTo = dataFor(to);
      u.uFrom.value = FORMATION_ID[from]; u.uTo.value = FORMATION_ID[to];
      u.uMorph.value = still ? 1 : director.morph;
      u.uSpread.value = director.spread;
      u.uOrder.value = director.order === 'radial' ? 2 : director.order === 'sweep' ? 1 : 0;
      u.uDataFrom.value = dFrom?.tex ?? emptyTex; u.uDataTo.value = dTo?.tex ?? emptyTex;
      setXf(u.uXfFrom.value as THREE.Vector4, from, dFrom);
      setXf(u.uXfTo.value as THREE.Vector4, to, dTo);
      const site = dTo && (to === 'site' || to === 'layers') ? dTo : dFrom && (from === 'site' || from === 'layers') ? dFrom : null;
      if (site) (u.uSiteCenter.value as THREE.Vector2).set(site.center[0], site.center[1]);
      u.uSep.value = director.separation;
      u.uT.value = director.time;
      u.uDt.value = f.delta;

      // view: slow drift + pointer parallax + the hero tilting away as it scrolls out
      const m = still ? 1 : director.morph;
      const vw = VIEW_WEIGHT[from] * (1 - m) + VIEW_WEIGHT[to] * m;
      const away = Math.min(1, Math.max(0, -b.top / Math.max(1, b.height)));
      const pa = f.pointer.active;
      const yawT = vw * (0.2 * Math.sin(director.time * 0.05) + (f.pointer.u - 0.5) * 0.24 * pa);
      const pitchT = vw * (0.1 + 0.06 * Math.sin(director.time * 0.037) - (f.pointer.v - 0.5) * 0.14 * pa) + away * 0.35;
      const k = f.reducedMotion ? 1 : 1 - Math.exp(-f.delta / 0.6);
      viewYaw += (yawT - viewYaw) * k; viewPitch += (pitchT - viewPitch) * k;
      const cy = Math.cos(viewYaw), sy = Math.sin(viewYaw), cp = Math.cos(viewPitch), sp = Math.sin(viewPitch);
      // M = Rx(pitch) * Ry(yaw), row-major arguments
      view.set(cy, 0, sy, sp * sy, cp, -sp * cy, -cp * sy, sp, cp * cy);

      // graph
      u.uNodeCount.value = director.nodes.length; u.uLinkCount.value = director.links.length;
      u.uGraphStretch.value = graphStretch();
      if (director.nodes.length && (graphUploaded !== director.graphVersion || director.time - (director.nodes[director.nodes.length - 1]?.born ?? 0) < 4 || director.nodes.some((n) => n.fractureAge < 2))) {
        uploadGraph();
        graphUploaded = director.graphVersion;
      }

      // pointer (local px); touch is a stronger, larger, shorter-lived body
      const touch = f.pointer.kind === 'touch';
      (u.uPtr.value as THREE.Vector2).set(f.pointer.x - center.x, f.pointer.y - center.y);
      (u.uPtrVel.value as THREE.Vector2).set(f.pointer.vx, f.pointer.vy);
      u.uPtrAmt.value = f.reducedMotion ? 0 : f.pointer.active * (touch ? 1.35 : 1);
      u.uPtrDown.value = f.pointer.down ? 1 : 0;
      u.uPtrRadius.value = Math.min(220, Math.max(90, Math.min(b.width, b.height) * 0.16)) * (touch ? 1.3 : 1);
      u.uInspect.value = director.inspect;

      // fractures, pulses
      const fr = u.uFrac.value as THREE.Vector4[], fb = u.uFracB.value as THREE.Vector4[];
      for (let i = 0; i < MAX_FRACTURES; i++) {
        const s = director.fractures[i];
        if (!s || !regionCenter(s.region, tmp, nodePx)) { fr[i].set(0, 0, 0, 0); continue; }
        fr[i].set(tmp.x - center.x, tmp.y - center.y, tmp.r, s.severity);
        fb[i].set(s.angle, s.age, s.soft ? 1 : 0, 0);
      }
      const pu = u.uPulse.value as THREE.Vector4[];
      for (let i = 0; i < MAX_PULSES; i++) {
        const p = director.pulses[i];
        if (!p || !regionCenter(p.at, tmp, nodePx)) { pu[i].set(0, 0, 0, 0); continue; }
        pu[i].set(tmp.x - center.x, tmp.y - center.y, p.age, p.warm ? -p.strength : p.strength);
      }
      if (director.beam !== null) { u.uBeam.value = (director.beam - 0.5) * b.height; u.uBeamAmt.value = 1; }
      else { u.uBeam.value = -1e6; u.uBeamAmt.value = 0; }
      const fu = ctx.uniforms;
      const fr4 = fu.uFocusRect.value as unknown as THREE.Vector4;
      const fx = (fr4.x + fr4.z / 2) * f.width - center.x, fy = (1 - (fr4.y + fr4.w / 2)) * f.height - center.y;
      (u.uFocusPx.value as THREE.Vector3).set(fx, fy, fu.uFocus.value as number);
      u.uScrollV.value = f.reducedMotion ? 0 : f.scroll.vy;
      u.uMode.value = needSeed ? 1 : f.reducedMotion ? 2 : 0;

      // simulate: read -> write, swap
      u.uPos.value = rtRead.textures[0]; u.uVel.value = rtRead.textures[1];
      const r = ctx.renderer;
      r.setRenderTarget(rtWrite);
      ctx.draw(simMesh);
      calls++;
      r.setRenderTarget(null);
      const swap = rtRead; rtRead = rtWrite; rtWrite = swap;
      needSeed = false;

      // node positions for DOM labels
      for (let i = 0; i < director.nodeViews.length && i < director.nodes.length; i++) {
        const v = director.nodeViews[i];
        nodeLocal(i, nodeTmp);
        v.x = center.x + nodeTmp[0]; v.y = center.y + nodeTmp[1];
        v.visible = v.x > -40 && v.y > -40 && v.x < f.width + 40 && v.y < f.height + 40;
      }

      // render uniforms
      const d = drawMat!.uniforms;
      d.uPos.value = rtRead.textures[0]; d.uVel.value = rtRead.textures[1]; d.uAttr.value = rtRead.textures[2];
      d.uUnit.value = unit; d.uAspect.value = aspect; (d.uCenterPx.value as THREE.Vector2).set(center.x, center.y);
      const light = f.theme === 'light';
      readWarm(f.theme);
      d.uLight.value = light ? 1 : 0;
      d.uBright.value = director.intensity * (light ? 0.95 : 1);
      // fewer particles -> slightly larger points, so a low tier still reads as a sculpture, not a sprinkle
      d.uSize.value = (count < 12000 ? 2.15 : count < 30000 ? 1.85 : 1.6) * Math.min(1.25, Math.max(0.8, unit / 380));
      const glowOn = f.mode === 'full' && f.tier.glow !== false && !light;
      d.uHalo.value = glowOn ? 0 : 1;
      d.uGlowScale.value = typeof f.tier.glow === 'number' ? f.tier.glow : 0.5;
      drawMat!.blending = light ? THREE.NormalBlending : THREE.AdditiveBlending;
      const av = d.uAvoid.value as THREE.Vector4[];
      for (let i = 0; i < 4; i++) {
        const el = director.avoid[i];
        if (!el || !el.isConnected) { av[i].set(0, 0, 0, 0); continue; }
        const ar = el.getBoundingClientRect();
        av[i].set(ar.left, ar.top, ar.right, ar.bottom);
      }

      if (!f.reducedMotion && director.busy) ctx.requestRender();
      jsEma = jsEma * 0.9 + (performance.now() - t0) * 0.1;
    },

    render(f: StageFrame) {
      if (!points || !drawMat || count === 0 || !rtRead) return;
      const t0 = performance.now();
      if (f.pass === 'glow') {
        if (f.theme === 'light') return;
        drawMat.uniforms.uGlowPass.value = 1;
        ctx.draw(points);
        drawMat.uniforms.uGlowPass.value = 0;
        calls++; drawn += count;
      } else {
        drawn = count;
        ctx.draw(points);
        calls++;
      }
      jsEma += (performance.now() - t0) * 0.1;
      stats.jsMs = Math.round(jsEma * 100) / 100;
      stats.calls = calls; stats.points = drawn;
      stats.from = director.from; stats.to = director.to; stats.morph = Math.round(director.morph * 100) / 100;
      stats.tier = f.tier.name; stats.dataBuilds = dataBuilds; stats.lastBuildMs = Math.round(lastBuildMs * 10) / 10;
      director.stats = stats;
    },

    dispose() {
      if (disposed) return;
      disposed = true;
      unsubscribe?.(); unsubscribe = null;
      director.debug = null;
      freeGpu();
      for (const d of dataCache.values()) d.tex.dispose();
      dataCache.clear();
      graphTex?.dispose(); graphTex = null;
      emptyTex?.dispose(); emptyTex = null;
      simMat?.dispose(); simMat = null;
      drawMat?.dispose(); drawMat = null;
      simMesh = null; points = null;
      graphUploaded = -1;
      needSeed = true;
    },
  };
  return layer;
}
