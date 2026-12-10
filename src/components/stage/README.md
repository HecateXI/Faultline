# The Stage

One fixed, full-viewport WebGL2 canvas behind all page content, shared by every full-page effect (aurora,
particles, diagnostic scenes, lenses). Mounted once in `src/app/layout.tsx` (`<Stage/>`, first child of
`<body>`). Concept and rules: `docs/LIQUID_AURORA.md` (section 15).

```
<body>
  <div class="stage" aria-hidden data-mode data-ready? data-static?>   z-index -1, pointer-events none
    .stage-poster   server-rendered SVG aurora (always; what no-JS / no-WebGL / static visitors keep)
    canvas          WebGL2, created on idle after first paint, fades in after its 2nd frame
    .stage-grain    fine static grain
  </div>
  ...page content (paints above the stage; keep full-page wrappers transparent)
```

## Files

| File | What | Loads three? |
|---|---|---|
| `stage.tsx` | `<Stage/>` (client): poster + grain markup, mounts the controller, route mode | no |
| `poster.tsx` | `<StagePoster/>` static aurora (server-safe) | no |
| `controller.ts` | singleton `stage`: lazy engine, registrations, modes, static fallback, status | no (dynamic import) |
| `bus.ts` | events (`emitStageEvent`, `onStageEvent`, `rippleFrom`) + raw input state (`stageInput`) | no |
| `hooks.ts` | `useStageLayer`, `useStageEvent`, `useStageStatus`, `<StageMode/>` | no |
| `quality.ts` | tiers, `chooseTier`, `FrameGovernor` (pure) | no |
| `types.ts` | `StageLayer`, `StageContext`, `StageFrame`, `StageUniforms` (types only) | types only |
| `engine.ts` | renderer, loop, uniforms, glow, anchors, palettes, theme wave, context loss | yes |
| `glow.ts` | shared bloom pass | yes |
| `glsl.ts` | `STAGE_UNIFORMS_GLSL`, `NOISE_GLSL` (hash, value noise, fbm, curl), `AURORA_GLSL` | no (strings) |
| `default-layers.ts` | global layers (shared registration file: engine owners edit their own entry) | no |
| `layers/aurora-placeholder.ts` | PLACEHOLDER aurora field (id `aurora`) | yes |
| `layers/symbol-particles-placeholder.ts` | PLACEHOLDER particle symbol (anchored) | yes |

## Writing a layer

A layer is a plain object. Keep it in its own module so three.js and your shaders load only when needed.

```ts
// src/components/particles/hero-layer.ts   (owned by the particle engine)
import * as THREE from 'three';
import { NOISE_GLSL, STAGE_UNIFORMS_GLSL } from '@/components/stage/glsl';
import type { StageContext, StageFrame, StageLayer } from '@/components/stage/types';

export function createHeroLayer(anchor: Element): StageLayer {
  let ctx: StageContext;
  let points: THREE.Points;
  let material: THREE.ShaderMaterial;
  return {
    id: 'hero-particles',
    order: 120,            // 0-99 atmosphere, 100-199 scenes, 200-299 overlays
    glow: true,            // also rendered into the shared glow buffer
    anchor,                // paused while the anchor is offscreen (25 % margin)
    modes: ['full'],       // not in the calm app/report stage
    async init(c) {
      ctx = c;
      const count = Math.round(ctx.tier.particles * 0.6);   // your share of the tier budget
      material = new THREE.ShaderMaterial({
        vertexShader: `${STAGE_UNIFORMS_GLSL}\n${NOISE_GLSL}\n/* ... gl_Position in clip space ... */`,
        fragmentShader: `/* ... */`,
        uniforms: { ...ctx.uniforms, uMine: { value: 0 } },    // shared uniforms stay live
        transparent: true, depthTest: false, blending: THREE.AdditiveBlending,
      });
      points = new THREE.Points(/* geometry with `count` points */ new THREE.BufferGeometry(), material);
      points.frustumCulled = false;
      await ctx.compile(points);   // parallel shader compile where supported
    },
    update(f: StageFrame) { /* CPU work: springs, targets. No allocations. */ },
    render(f: StageFrame) {
      if (f.pass === 'glow') { /* draw only what should bloom, e.g. a uniform that keeps the bright few */ }
      ctx.draw(points);            // shared ortho camera, clip space -1..1
    },
    setTier(tier) { /* rebuild buffers for tier.particles */ },
    resize(size) { /* size.width/height (CSS px), bufferWidth/Height, dpr */ },
    dispose() { points.geometry.dispose(); material.dispose(); },
  };
}
```

Register it from the page (client component):

```tsx
'use client';
import { useRef } from 'react';
import { useStageLayer } from '@/components/stage/hooks';

export function HeroSculpture() {
  const ref = useRef<HTMLDivElement>(null);
  useStageLayer(() => import('./hero-layer').then((m) => m.createHeroLayer(ref.current!)), []);
  // Reserve the space (no layout shift); put the real, readable content in the DOM.
  return <div ref={ref} className="absolute inset-0" aria-hidden="true" />;
}
```

Global layers (every page) go in `default-layers.ts` (the Aurora engine replaces the `aurora` entry there).

### Context helpers

`ctx.renderer` (the one `WebGLRenderer`, `autoClear` off) · `ctx.uniforms` · `ctx.tier` · `ctx.size` ·
`ctx.bus` · `ctx.input` · `ctx.reducedMotion` · `ctx.requestRender()` (needed under reduced motion: frames are
on demand) · `ctx.fullscreen(material)` (full-screen triangle mesh) · `ctx.draw(object)` ·
`ctx.compile(object)` · `ctx.renderTarget(scale, { depth?, type? })` (follows the stage size; dispose it in
your `dispose`) · `ctx.blit(texture, { blending: 'normal' | 'additive' | 'opaque', opacity?, dither? })`.

Colour convention: layers write display-ready (sRGB) values; uniforms carry linear colours (three's `Color`).
Convert at the end of your shader. Light additive in Nocturne, normal (ink-like) in Pearl (`f.theme`).

### Shared uniforms (GLSL names; declare with `STAGE_UNIFORMS_GLSL`)

| Uniform | Meaning |
|---|---|
| `uTime`, `uDelta` | seconds (frozen and 0 under reduced motion; slowed in calm mode) |
| `uResolution`, `uViewport`, `uDpr` | drawing buffer px, CSS px, effective DPR |
| `uPointer`, `uPointerVel`, `uPointerActive` | spring-smoothed pointer UV (y up), velocity UV/s, presence 0..1 |
| `uScroll`, `uScrollVel`, `uScrollProgress` | px, px/s, 0..1 of the document |
| `uThemeMix`, `uWave` | 0 Nocturne / 1 Pearl; theme wave (origin UV, progress 0..1, 1 = idle) |
| `uAuroraA..D`, `uBg`, `uBgPrev` | active section palette (cross-faded), page background (linear) |
| `uIntensity`, `uCeiling`, `uFloor` | field intensity; Nocturne luminance ceiling; Pearl floor |
| `uEnergy`, `uScanning`, `uFinding` | scan energy 0..1; running 0/1; last finding (age s, severity, certainty) |
| `uFocusRect`, `uFocus` | focused input rect (UV, y up) and amount |
| `uRipples[4]` | ripples: origin UV, age s (<0 unused), strength |
| `uCalm`, `uReduced`, `uQuality` | calm mode amount, reduced motion, tier level (0 low .. 3 ultra) |

## Events (bus)

```ts
import { emitStageEvent, rippleFrom } from '@/components/stage/bus';
emitStageEvent('scan:start', { url, origin: buttonRect });   // real scan accepted
emitStageEvent('scan:page', { url, index, total });          // real page visited
emitStageEvent('scan:finding', { severity: 'high', certainty: 'confirmed', page });
emitStageEvent('scan:done', { findings });
rippleFrom(buttonElement, 1);                                 // energy ripple from a press
```

Scan events must mirror real scanner progress. Add your own events by augmenting `StageEventMap`
(`declare module '@/components/stage/bus' { interface StageEventMap { 'scene:beat': { n: number } } }`).
Stage events you can listen to: `stage:ready`, `stage:tier`, `stage:lost`, `stage:mode`, `theme:wave`.

Focus: any element inside `[data-stage-focus="role"]` counts as a stage focus target (the field gathers light
behind it); inputs count automatically.

## Modes, quality, fallbacks

- Modes: `full` (marketing), `calm` (route default for `/app`, `/admin`, `/onboarding`, `/r`: 24 fps, DPR 1, no
  glow, dimmer, slower), `off` (poster only). `<StageMode mode="calm" />` overrides while mounted.
- Tiers (`quality.ts`): ultra / high / medium / low / static, chosen from GPU string, memory, cores, screen,
  pointer and data saver; the governor drops one tier after 1.6 s of slow frames and goes static after 4 s at
  `low` below 20 fps. Layers read `ctx.tier` and get `setTier`.
- QA overrides: `?quality=ultra|high|medium|low|static`, `?governor=off`, `?stage=off`, `?motion=reduce`.
  In development `window.__stage.status()` returns tier, reason, GPU, buffer size, frame interval, JS ms and layers.
- Hidden tab: loop stops. Offscreen anchors: layer skipped. Reduced motion: frames on demand only.
- Context loss: loop stops, layers are disposed and re-initialised on restore; after 3 losses: static.
- No WebGL2, static tier, no JS: the poster stays. Print: the stage is hidden.

## Rules

- One context: never create another full-page canvas; register a layer.
- Budgets: share `tier.particles` across particle layers (hero takes most; others ask the hero to yield).
- No allocations in `update`/`render`; dispose everything in `dispose`.
- Respect `f.reducedMotion` (draw a composed still) and `f.mode`.
- Text never depends on the canvas: the DOM carries meaning; the canvas is `aria-hidden`.
- Keep full-page wrappers transparent (no `bg-bg` on page roots) so the stage shows; never give `<html>` a
  background (the body's background propagates to the viewport below the stage).
