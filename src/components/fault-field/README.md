# The Fault Field

A procedural block of strata engraved in particles: a folded top surface, banded front and side faces, a
dipping fault with a scarp, and a network of hairline cracks hidden in the rock that only show under the
lens, the scan beam or a wave. Vanilla three.js and custom GLSL. All particle motion runs in the vertex
shader. Each frame the CPU steps a few springs and tweens and uploads the uniforms: one draw call, no
textures.

```
fault-field/
  index.ts           public surface (does NOT import three)
  fault-field.tsx    <FaultField> React wrapper: lazy load, lifecycle, events, still fallback
  static-field.tsx   <StaticField> server-rendered SVG still (same sculpture, same camera)
  engine.ts          FaultFieldEngine: imperative API, render loop, tier probe, disposal
  geometry.ts        sculpture, cracks, particle buffers, camera, SVG still paths
  shaders.ts         vertex + fragment GLSL
  tiers.ts           quality tiers and device heuristics
  colors.ts          palette from CSS variables
```

## Use it from React

```tsx
import { FaultField, StaticField, type FaultFieldHandle } from '@/components/fault-field';

const field = useRef<FaultFieldHandle>(null);

<FaultField
  ref={field}
  fallback={<StaticField />}      // server-rendered SVG: shown first, kept if WebGL is unavailable
  className="aspect-[16/10]"      // the field fills its frame; give the frame a size (no CLS)
  pointerTarget={sectionRef}      // optional: whose pointer events steer the lens (default window)
/>

field.current?.beginScan();
```

Props:

| prop | default | |
|---|---|---|
| `fallback` | required | Node shown before, and instead of, the live field. Use `<StaticField />`. |
| `pointerTarget` | `window` | Element whose pointer events steer the lens. The listeners are passive. |
| `tier` | from device | Force a starting tier: `'xl' \| 'l' \| 'm' \| 's'`. |
| `adaptive` | `true` | Lower the tier on sustained slow frames. |
| `eager` | `false` | Load as soon as mounted, not at idle time. Use this on the scan page. |
| `initialState` | `'idle'` | State to enter once live. |
| `onModeChange` | | `'still' \| 'loading' \| 'live'`. |
| `debug` | `false` | Exposes the engine as `window.__faultField`. For lab and tests only. |

The handle methods are safe to call at any time. Before the engine is live, and on the still, they do
nothing. `handle.ready` is true once the live engine runs.

## States

`idle | inspect | scanning | resolving | found` (`handle.state`, `setState(s)`).

| state | what it looks like |
|---|---|
| `idle` | The resting sculpture breathes with slow waves. The lens follows the pointer with spring inertia and lifts the surface to open the hidden cracks with spectral edges. About every 15–22 s with no pointer, the plates break apart along their cells and reconstruct. |
| `inspect` | Same as idle, but the cracks are a little more open everywhere. Use it when the visitor is engaged with the scanner. |
| `scanning` | The surface settles into order and a diagnostic beam sweeps across it. The fault trace fills with real progress, or with a moving head when progress is unknown. Findings appear as hairline fractures. |
| `resolving` | The beam goes out and the block reconstructs. It moves to `found` on its own after about 1.6 s. |
| `found` | Reconstructed. Findings stay open. The fault core turns the hot colour if any finding is critical or high. |

## Methods

| method | |
|---|---|
| `setPointer(clientX, clientY)` / `clearPointer()` | Lens position in client CSS pixels. The wrapper wires this up. For touch, pass the point only while it is down. |
| `setScroll(p)` | 0 = in place, 1 = scrolled away. The camera tilts and the plates split along the fault. |
| `pulseFracture(at?, strength = 1)` | A ring wave from a client point, or from the fault when `at` is omitted. Cracks flash as it passes. Ignored under reduced motion. |
| `beginScan()` | Clears findings and progress, enters `scanning` and sends one pulse from the fault. |
| `setScanProgress(p \| null)` | **Real** progress, 0..1. The trace never runs ahead of the value and never goes back. `null` means unknown: an indeterminate head, never fake numbers. |
| `addFinding(severity)` | `'critical' \| 'high' \| 'medium' \| 'low'`. Opens a fracture on a hidden crack near the beam, in the severity colour. Up to 8 are shown at once. |
| `resolve()` | `resolving`, then `found`. |
| `reset()` | Back to `idle` with no findings. |
| `stats()` | `{ tier, points, generated, dpr, jsMs, frameMs, drawCalls, frames, renderer }`. Times are medians over the last 60 frames. |

The engine also has `setRunning`, `setReducedMotion`, `refreshColors`, `resize` and `dispose`. The wrapper
calls them, so you normally never do.

## Use it on /r/[token] (the scan page)

The hero morphs into the scan page. The hero renders its field inside
`<ViewTransition name="fault-field" share="fl-field-morph">`, so the scan page should render the same:

```tsx
<ViewTransition name="fault-field" share="fl-field-morph">
  <FaultField ref={field} eager initialState="scanning" fallback={<StaticField />} />
</ViewTransition>
```

Drive it from the real scan stream only:

- `setScanProgress(progress.percent / 100)` when the server reports progress. Pass `null` while it is unknown.
- `addFinding(f.severity)` for each finding event.
- `resolve()` when the scan is done. Then render the report.

Never animate progress on a timer. The trace shows only what the server reported.

## Lifecycle and robustness

- **Loading.** Importing `index.ts` does not load three.js. The wrapper starts `import('./engine')` after
  `load` and at idle time, and only when the frame is within 200 px of the viewport. With `eager` it
  skips the idle wait. The SVG still is the server-rendered placeholder, and the canvas cross-fades in over it
  once the first WebGL frame is drawn. Both fill the same 16:10 frame, so there is no layout shift.
- **Static fallback.** The still stays when any of these hold:
  - WebGL2 is unavailable, or the shader program fails to link.
  - The device sends Save-Data.
  - The visitor prefers reduced motion. In this case three.js is not even downloaded.
  - Frames stay over 40 ms even at the lowest tier.
- **Reduced motion.** `<FaultField>` does not load the engine at all. If you use the engine directly with
  `reducedMotion: true`, it renders single still frames on change and never loops.
- **Running.** The loop runs only while the frame is in view and the tab is visible.
- **Tiers.**

  | tier | particles | surface rows | DPR cap |
  |---|---|---|---|
  | xl | 120k | 46 | 1.75 |
  | l | 64k | 42 | 1.75 |
  | m | 28k | 34 | 1.5 |
  | s | 12k | 26 | 1.5 |

  - The start tier comes from cores, memory, viewport, pointer and renderer. Software rasterisers start at `s`.
  - Tiers below 40k particles are drawn as an engraving: dotted bands and a hachured scarp, not stipple.
  - If the median frame is over 22 ms, the engine draws a subset at once, then rebuilds the particles for
    the lower tier in the background and swaps them in.
- **Context loss.** On context loss the wrapper shows the still. If the context is restored, the live field returns.
- **Theme.** On the `fl-theme` event, or a `data-theme` change on `<html>`, the palette is re-read from CSS
  variables. The variables are:
  - `--bg`, `--field-ink`, `--steel`, `--beam`, `--accent-text`
  - `--fracture`, `--fracture-hot`
  - `--spectral-1..5`
  - `--critical`, `--high`, `--medium`, `--low`

  They are read from the frame, so a `data-theme` scope works.
- **Touch.** All listeners are passive. A finger steers the lens only while it is down, and a tap sends a
  small wave. Scrolling is never blocked.
- **Disposal.** Unmount releases the loop, listeners, geometry, material, program and renderer, forces
  context loss and removes the canvas. The leak test in the lab (`/lab/field?view=engine`, mount toggle)
  ran 24 mount/unmount cycles with a stable heap and no lingering contexts.

## Lab

`/lab/field` (noindex):

- The default view is the hero with `debug`. Add `?tier=s|m|l|xl` to force a tier.
- `?view=engine&tier=…` shows the bare engine with buttons for states, progress, findings, pulse, stats
  and a mount toggle.
- `window.__faultField.stats()` gives tier, points, frame and JS medians, and draw calls.
