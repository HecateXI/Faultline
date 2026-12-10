# Liquid Aurora: Nullora's visual identity and motion system

Date: 2026-12-10. Owner: creative direction / graphics architecture. **Binding** for the marketing site, the scan
experience, the report and the app. It supersedes the *visual* parts of the "Controlled Fracture" direction
([CREATIVE_DIRECTION.md](CREATIVE_DIRECTION.md)); that document's honesty, accessibility, voice and structure rules
still hold. The practical rulebook (tokens, sizes, components) is [DESIGN_SYSTEM.md](DESIGN_SYSTEM.md). The
living reference is the unlinked route **`/styleguide`**. The stage API is in
[`src/components/stage/README.md`](../src/components/stage/README.md).

The product name is Nullora. Render it only from `BRAND.name` (`src/lib/brand.ts`); this document writes "Nullora"
for readability.

---

## 0. Status and ownership

| System | What exists now (foundation) | Who builds the rest |
|---|---|---|
| Tokens, type, symbol, poster, CSS tier of the glass materials | `src/app/globals.css`, `src/app/layout.tsx`, `src/components/brand/**` | creative direction (this doc) |
| **The Stage** (one WebGL2 context, layers, input bus, tiers, governor, fallbacks) | `src/components/stage/**` | creative direction; engines register layers |
| **Aurora engine** (ambient light, atmosphere, spectral transitions) | placeholder layer `aurora` (`stage/layers/aurora-placeholder.ts`) | Aurora engineer: replace the placeholder, keep the id |
| **Liquid Glass engine** (materials, refraction, buttons, surfaces) | CSS tier `.lg` + 5 materials in `globals.css` | Glass engineer: components + SVG/WebGL refraction tiers |
| **Particle engine** (sculptures, diagnostics, scene transitions) | placeholder `symbol-particles` layer, `sampleSymbol()` | Particle engineer: GPGPU simulation, hero, scenes |
| Homepage scenes, nav, scan experience, pricing, report, app | existing pages (other teams) | page owners, following sections 8-12 |

Three engines, one stage, one set of tokens. No component ships its own full-screen canvas, its own noise
texture or its own colour constants.

## 1. What the references teach (studied in the browser, 2026-12-10)

Recordings, frame sheets and stills: `/tmp/claude-0/s/039331837386/scratchpad/aurora/cd/refs/*` (Apple HIG,
Apple Newsroom, Antigravity, Active Theory, Igloo, Lusion, Unseen; Chromium with software WebGL). Principles only;
no code, assets or layouts copied.

**Apple Liquid Glass** (HIG "Materials", Newsroom 2025-06-09).
- Glass is a *functional layer* for controls and navigation that floats above content; content scrolls and peeks
  through it. HIG: "Don't use Liquid Glass in the content layer"; "use Liquid Glass effects sparingly"; "only use
  clear Liquid Glass for components that appear over visually rich backgrounds". Two variants: **regular** (blurs
  and adjusts luminosity for legibility) and **clear** (more transparent, needs a dimming layer for legibility).
- It "reflects and refracts its surroundings", its "color is informed by surrounding content", it adapts between
  light and dark, and it "dynamically reacts to movement with specular highlights". Tab bars shrink on scroll and
  expand back; controls "dynamically morph as users need more options".
- What makes it read as glass (from the 9:41 clock and tab-bar captures): the *edge* does the work. Content behind
  bends at the rim (lensing is strongest at the curved edge, almost nil in the flat middle); a bright specular
  line sits on the edge facing the light; the opposite edge is darker; the body has a faint internal shadow
  (thickness); tint is low and adaptive. Shapes are capsules and concentric rounded rects that sit concentric with
  the device corners.
- Accessibility settings (reduce transparency, increase contrast) change the material. We mirror this with
  `prefers-reduced-transparency` and `prefers-contrast`.

**Google Antigravity** (antigravity.google, mouse sweeps and scroll recorded).
- Particles are short *dashes oriented along their velocity*, not dots: motion is legible in a still frame.
- Sparse field, density organised as a ring/vortex around the cursor that follows with lag (spring), so the
  cursor feels like a gravitational body, never a paint brush. Colour is restrained (Google's four hues at low
  saturation), sizes vary little; the drama is in the organisation, not in bloom.
- The particles later converge into the product mark inside dark media panels, and the mark carries a spectral
  gradient: formation into the logo is the climax. Panels have soft spectral edge glows, not hard borders.
- White, airy page; the effect never competes with the headline (the field thins out behind text).

**Active Theory** (fallback scene captured; WebGL gate in software mode).
- Even the fallback is lit: navy-obsidian gradient, never flat black; bokeh particles with depth of field (near =
  larger, softer, dimmer; far = small, sharp); warm dust as a second population.
- A glass ring with chromatic dispersion only on one side of its rim (where the light exits): dispersion is
  directional, not a rainbow outline. A single luminous line loops through space and gives the composition a path.

**Igloo Inc** (full scroll recorded).
- Scroll is a continuous camera move through one object; the object *separates into floating layers* (blocks lift
  and rotate), tiny mono UI labels with leader lines annotate parts, spectral dispersion appears only during
  transitions, then everything re-forms. Palette is near-monochrome; colour is an event. This is the model for our
  "website separates into floating layers" scene.

**Lusion** rendered blank under software WebGL; **Unseen** stopped at its sound gate (both noted, not used).

Taken together: (1) light has a direction and a source; (2) glass is defined at its edges; (3) particles must be
*organised* (flow, formation, depth), never random; (4) colour is scarce and meaningful; (5) the effect thins out
behind text; (6) transitions are continuous camera/scene moves, not section fades.

## 2. The concept

**A dark digital environment lit by an intelligent, flowing energy field.** The aurora is Nullora's signature:
curtains of light hang across the sky of every page, slowly folding and travelling. Translucent glass interfaces
float above it and catch its light. The field is *intelligent*: it leans toward the cursor, gathers behind what
the user is doing (a focused input, a pressed button), and when the scanner works, it works too.

**Faults appear as disturbances in the field**: a *fracture* (a structure splits along a clean line), a *spectral
shift* (the light locally shifts toward warm warning hues), a *warning pulse* (a ring travels out from the fault
once). Severity scales the disturbance; certainty scales its sharpness (confirmed = crisp, suspected = soft,
not tested = no disturbance at all, only a dashed outline). Light means "seen"; darkness means "not looked at".

The name: *Null* (the ring, the instrument, nothing wrong) + *aurora* (the light that reveals). The symbol is
exactly that (section 7).

## 3. Palettes

### Nocturne (dark): mysterious, immersive

| Role | Token | Value | Notes |
|---|---|---|---|
| Page (obsidian) | `--bg` | `#05080b` | never flat: the stage always draws on it |
| Deep | `--bg-deep` | `#020305` | vignette, poster horizon |
| Surfaces | `--surface/-2/-3` | `#0a1014` `#10181d` `#172127` | opaque, app/report |
| Lines | `--border` / `--border-strong` | `#1c272e` / `#52656f` (3.3:1) | |
| Ink | `--text/-2/-3` | `#eaf2f2` 17.7:1 · `#b3c0c3` 10.6:1 · `#9fadb1` 8.7:1 | |
| Turquoise (accent) | `--accent` / `-text` / `-on` / `-soft` | `#3ee8d6` / `#7af0e3` / `#021c19` / `#0a2826` | action, focus, live |
| Aurora key | `--aurora-a` | `#2fe3d0` turquoise | |
| Spectral emerald | `--aurora-b` | `#2ee59a` | |
| Violet (restrained) | `--aurora-c` | `#7b6cff` | upper curtains, depth |
| Specular ice | `--aurora-d` | `#a5f3ff` | rims, highlights |
| Iridescent | `--aurora-iris` | `#ff9ed8` | rare: dispersion edges only |

### Pearl (light): futuristic, elegant, almost architectural

| Role | Token | Value | Notes |
|---|---|---|---|
| Page (pearl) | `--bg` | `#f3f6f6` | |
| Deep | `--bg-deep` | `#e6eef0` | where light pools |
| Surfaces | `--surface/-2/-3` | `#fbfdfd` `#e9eff0` `#dde6e8` | clear, silver |
| Lines | `--border` / `--border-strong` | `#d3dddf` / `#7c8f95` (3.1:1) | |
| Ink | `--text/-2/-3` | `#08161a` 17:1 · `#33464c` 9.1:1 · `#4f6267` 5.9:1 | |
| Turquoise | `--accent` / `-text` / `-on` / `-soft` | `#1fd6c6` / `#006b63` (5.9:1) / `#02201d` / `#d3f5f1` | never text on pearl in `--accent` |
| Aurora | `--aurora-a..d`, `-iris` | `#19c9bc` `#13b98a` `#8a7cf4` `#a9dcff` `#f2a7d6` | pale tints only |

Light mode is not inverted: the field becomes pale spectral tints and silver light on pearl, shadows become soft
spectral shadows (teal key, violet fill: `--shadow-*`, `--lg-drop`), glass becomes clear with white rims and
iridescent edges, particles become ink-like motes with normal blending (additive light on pearl is invisible).

### Severity (findings only; never decoration)

`critical/high/medium/low/pass` with `-soft` and `-text` (`-ink` utilities), `untested`. Measured: every `-ink`
on its `-soft` >= 5.8:1 (Pearl) / >= 8.8:1 (Nocturne); glyph colours >= 3:1 on page and surface. Severity
never by colour alone (glyph + word); certainty by solid/dashed.

### Section palettes

A section with `data-aurora="scan | fault | evidence | monitor | symbol | quiet"` retints the field while it is
the active section (the stage reads the four `--aurora-*` values from the element and cross-fades over 1.2 s).
Values per theme are in `globals.css`. Use: `scan` (scan experience, form), `fault` (defects, warnings: warm
shift), `evidence` (evidence and report: cooler, bluer), `monitor` (timeline: emerald), `symbol` (closing
formation), `quiet` (dense reading: dimmer). A page without sections uses the root palette.

## 4. Lighting model

- **Key light** comes from the top (slightly left). Glass rims are brightest on the top edge, the body is
  lighter at the top (`--lg-sheen`), internal shadow sits at the bottom, specular highlights default to the top
  left (`--lg-x: 28%`, `--lg-y: -10%`) and follow the pointer when the glass engine drives them.
- **The sky**: aurora curtains hang in the upper half of the viewport; their lower edges are crisp and bright,
  rays rise from them and fade into violet; a faint horizon light returns from below. The lower half of the
  screen is mostly dark (Nocturne) or bright pearl (Pearl): content lives there.
- **Ambient fields per section**: section palettes (above). Transitions between sections are colour cross-fades
  of the light, never jumps, never a new background colour.
- **Interactive light**: the field gathers toward the cursor (soft spot + curtains lean), behind a focused input
  (`uFocusRect`), and releases ripples from presses (`ui:ripple`). Scanning adds energy (brighter, a descending
  band); findings add a single warm disturbance.
- **Light through glass**: glass never emits; it transmits (backdrop blur + saturate + brightness lift), reflects
  (rim and specular) and disperses (iridescent edge, optical lens). The field behind glass must be visible
  through clear and optical materials; frosted and smoked deliberately reduce it for legibility.
- **Luminance budget (measured)**. Nocturne field ceiling **0.045** relative luminance anywhere text may sit
  (soft knee from 0.025): `--text-3` stays >= 4.8:1, `--text-2` >= 5.9:1 on the brightest field pixel
  (measured max 0.0475 incl. grain on the homepage at 1440x900). Pearl field floor **0.70**: `--text-3` >= 4.7:1
  (measured min 0.70 on the light poster after tuning; 0.78 on the WebGL field). Brighter light only in thin
  structures (curtain rims, particles, glints) that never sit under running text. **Glow budget**: at most two
  `.aurora-glow` per viewport, one iridescent element per viewport, bloom only on particles and rims (shared
  glow pass), never on text.
- **Grain**: fine static grain in the stage (`.stage-grain`, overlay 7 % / multiply 9 %) and `.grain` for opaque
  surfaces above the stage; the WebGL field adds dither noise (no banding).

## 5. The five Liquid Glass materials

Every material is a stack of layers. The **CSS tier** (in `globals.css`, all browsers) is the baseline; the
**Liquid Glass engine** adds tiers per component. Tokens are per theme (`--lg-*`).

Base `.lg` layers (bottom to top):
1. **Backdrop**: `backdrop-filter: blur(var(--lg-blur)) saturate(var(--lg-saturate)) brightness(var(--lg-brightness))` (Nocturne saturate 1.7, brightness 1.1; Pearl 1.5 / 1.04).
2. **Tint**: `var(--lg-tint)` (material-specific; adaptive by theme).
3. **Sheen**: `linear-gradient(180deg, var(--lg-sheen), transparent 46%)`: light entering from the top edge.
4. **Rim light / rim shade**: `inset 0 1px 0 var(--lg-rim-hi)`, `inset 0 -1px 0 var(--lg-rim-lo)`.
5. **Edge definition**: `inset 0 0 0 1px var(--lg-hairline)`.
6. **Thickness**: internal shadow `inset 0 -14px 24px -18px var(--lg-inner)` and internal light `inset 0 16px 22px -20px var(--lg-inner-hi)`.
7. **Specular** (`::before`, under content): `radial-gradient(90% 70% at var(--lg-x) var(--lg-y), var(--lg-spec), transparent 52%)`.
8. **Edge reflection** (`::after`, 1 px masked ring): `var(--lg-edge)` (bright top-left, faint violet, bright again bottom-right).
9. **Dimensional shadow**: `var(--lg-drop)` (Nocturne: deep + faint turquoise ambient; Pearl: teal key + violet fill).

| Material | Class | Tint (Nocturne / Pearl) | Blur | Differences | Use |
|---|---|---|---|---|---|
| **Clear liquid** | `.lg.lg-clear` | white 3.5 % / white 18 % | 6 / 5 px | strongest refraction in engine tiers | controls over rich backgrounds: nav capsule over the hero, icon buttons, segmented controls. Text only >= 14 px / 560 |
| **Frosted liquid** | `.lg.lg-frost` | `rgb(11 18 23 / .60)` / `rgb(250 253 253 / .62)` | 24 / 22 px | default for text | menus, popovers, tooltips, nav when content scrolls behind, product cards, the report's floating toolbars |
| **Dark smoked** | `.lg.lg-smoke` | `rgb(2 5 7 / .74)` / `rgb(10 22 27 / .82)` | 18 px | light ink in both themes (`--lg-ink-smoke`, >= 9.9:1 worst case) | toasts, the scan console, the primary action in Pearl, dialogs over busy scenes |
| **Iridescent** | `.lg.lg-iris` | as frosted | as frosted | 1.25 px conic spectral edge, turns with `--lg-angle` | selection and the one signature action per view: selected pricing plan, the scan button rim |
| **Optical** | `.lg.lg-optical` | white 1.5 % / 6 % | 0 | crisp 1.5 px rim, specular x1.2, refraction from the engine; never text | lenses: evidence magnifier, screenshot zoom, the scan input's lens edge, interactive demos |

Shapes: `.lg-capsule` (controls, nav), `.lg-round` (30 px, cards), default 22 px (`--radius-2xl`). Concentric
rule: an inner element's radius = outer radius - padding.

**Engine tiers** (the glass engineer implements; per component, feature-detected):
- *Tier A, CSS* (everywhere): the recipe above.
- *Tier B, SVG displacement* (Chromium only: `backdrop-filter: url(#filter)` is not supported in Safari and
  Firefox): an `feDisplacementMap` driven by a generated edge-normal map (strong at the rim, zero in the middle)
  plus per-channel offsets for chromatic dispersion. Detect with a one-time probe (apply the filter to a test
  element and compare computed style) and a UA-independent `CSS.supports('backdrop-filter', 'url(#x)')` check;
  on failure stay on tier A. Never set it on more than ~6 elements at once (each filter re-rasterises the
  backdrop every frame the content behind moves).
- *Tier C, WebGL lens* (hero objects only: the scan input lens, the evidence magnifier): a stage layer renders the
  refraction from the stage's own render target, so it refracts the aurora (not DOM). One at a time.
- Safari/Firefox reasoning: they support `backdrop-filter: blur()` (Safari prefixed until 18) but not SVG
  filters in it; tier A is designed to read as glass without refraction (edges, thickness, specular). No
  user-agent sniffing; only feature tests.

**Fallbacks** (CSS, done): no `backdrop-filter` -> tint raised to 94 % surface; `prefers-reduced-transparency`
-> opaque surface, no blur; `prefers-contrast: more` -> opaque surface + strong hairline; `forced-colors` ->
Canvas + CanvasText border, no pseudo layers.

**Legibility rule**: text on glass is measured against the worst backdrop (the field's ceiling/floor plus the
brightest content that can scroll behind). Frosted and smoked always pass; clear only for short labels over the
stage (never over images or text); optical never carries text.

## 6. Typography

- **Display: Mona Sans** (OFL, `@fontsource-variable/mona-sans`, wdth 75-125, wght 200-900, 98 KB latin,
  preloaded). Luminous light weights at large sizes, slightly expanded (`font-stretch: 106-112%`). Classes
  `.display-xl` 360 · `.display-l` 380 · `.display-m` 440 · `.display-s` 520 (+20 in Pearl via `--display-wght`:
  dark ink on light reads thinner). Tracking -0.042em to -0.02em. `.title` 580 (app), `.numeral` 500 tabular.
- **Text: Instrument Sans** (kept: the app and report are laid out on it). **Mono: Martian Mono** (diagnostics only).
- Archivo is no longer loaded (the package stays installed; remove it in a dependency clean-up).
- **Luminous ink** (marketing display only, one phrase per view): `.ink-lumen` (a band of light crosses the
  words every 7 s, starts after 1.2 s, still under reduced motion) and `.ink-aurora` (the field caught in the
  letters; every stop >= 4.5:1). Never body text, never in the app or report, never on the LCP element's first
  paint (the static text is the LCP; light is added on top).
- Interactive typography (motion designer): masked line reveals (SplitText) at scene starts, light travelling
  across *one* heading per scene, variable weight +60 on hover for interactive text (links, tabs) over
  `--dur-quick`, characters emerging from particles only in the hero and the closing symbol scene (particle
  engine renders the glyph points; the DOM text is present and readable from the first paint underneath).

## 7. The symbol

A **ring of glass** (the null, the lens, the instrument) crossed by **one aurora ribbon** (the light that
reveals). The ribbon passes in front; the ring is cut where it passes. Geometry is code
(`src/components/brand/symbol-geometry.ts`, 32-unit grid, two optical cuts: `small` <= 24 px heavier ring and
wider cuts; `regular` above).

- `LogoMark` (`logo.tsx`): `tone="aurora"` (ribbon gradient emerald -> turquoise -> violet, ring in
  `currentColor`) or `"mono"`; states `idle`, `aligned` (one pulse of light along the ribbon), `scanning` (light
  loops along the ribbon, a sweep turns around the ring), `found` (a short ring arc turns critical, the ribbon
  dims). Hover/focus on a `.group` parent sends one pulse. Reduced motion: no loops.
- `Logo`: mark + wordmark (Mona Sans 112 %, 560, from `BRAND.name`).
- `LuminousMark` (`luminous-mark.tsx`, >= 48 px): glass ring (lit body, specular rim, inner edge, dispersion
  where light exits lower right), ribbon with glow and a travelling pulse.
- **Point-sampled**: `sampleSymbol(count, { seed, cut, ringShare, edgeBias })` returns positions (ring radius 1,
  y up, gentle z bulge on the ribbon), part (ring/ribbon), along, across: the particle engine's "streams reconnect
  into the symbol" target. Deterministic (seeded).
- Icons: `src/app/icon.svg` (obsidian tile + mark), `favicon.ico` (16/32/48), `apple-icon.png` (180, full bleed).

## 8. Particle formations and the homepage sequence

Particle language (all formations): points and short velocity-aligned dashes; sizes 1-4 px with a few bright
"lantern" particles (6-8 %) that bloom and softly light their surroundings (glow pass); depth by size, alpha and
blur; colour from the section palette (ribbon gradient for streams, ice for structure, warm only for faults);
motion from curl noise + springs toward targets (inertia, overshoot <= 4 %); the cursor is a body that
repels/attracts within a radius with a slight swirl; touch is a stronger, shorter-lived body.

Formations: **flow field** (idle streams following the aurora curtains: `auroraCurtainY` in `stage/glsl.ts`),
**site** (a wireframe of a website: header, hero block, columns, buttons as point outlines), **layers**
(the site separated into 4-5 parallel planes), **diagnostic lattice** (pages as nodes, links as streams),
**evidence fragments** (rectangles that carry screenshot crops), **timeline** (a horizontal river with daily
nodes), **symbol** (`sampleSymbol`).

### The homepage, one continuous scene (scroll-linked, never hijacked)

Native scroll; scenes are pinned at most ~1.2 viewports each on desktop (>= 768 px), not pinned on mobile.
Scrub smoothing 0.6 s. The DOM text for every scene is server-rendered and readable without the canvas.

| # | Scene | Visual | Technique | Section palette |
|---|---|---|---|---|
| 1 | Particles flow together to form a website | the idle flow field condenses into the *site* formation behind the hero copy | particle engine (target morph, spring), hero layer | default |
| 2 | The website separates into floating layers | the site splits into 4-5 planes (content, links, third-party, banners, page frame) with perspective and depth parallax; tiny mono labels with leader lines | particle planes + DOM labels, shared-element transform | `scan` |
| 3 | A scanning beam reveals hidden defects | a horizontal beam of light passes through the planes; where it passes, hidden defects light up | aurora band + particle brightness mask | `scan` |
| 4 | Defects emit warning signals | each defect fractures (points split along a line), shifts warm, emits one warning ring | particle fracture + `uFinding`-style pulse | `fault` |
| 5 | Fragments become diagnostic evidence | fractured pieces fly into glass evidence cards (frosted), each showing a real-looking but labelled-fictional crop | particle -> DOM shared-element (Flip) | `evidence` |
| 6 | Evidence assembles into the report | cards stack into the ranked report list (the real report component, example data, labelled) | Flip + spring | `evidence` |
| 7 | The report dissolves into a monitoring timeline | rows dissolve into points that stream into a horizontal timeline with daily nodes; one node flags a change | particle dissolve + SVG path draw | `monitor` |
| 8 | Particle streams reconnect into the Nullora symbol | the timeline streams curve and reconnect into the symbol; the closing CTA sits on it | particle morph to `sampleSymbol` + `LuminousMark` crossfade | `symbol` |

Timing: each beat 0.9 s of scroll-time at scrub (`DURATION.scene`), morphs 1.6 s (`epic`); no beat longer than
1.2 viewports of scroll; no gaps of empty space between scenes (each scene's last state is the next one's first).
Reduced motion: each scene renders its final composed state as a still (particles placed, no morph), text
visible; scroll changes only the section palette. Mobile: same sequence, unpinned, each scene a self-contained
6-10 s autoplay that starts when 60 % visible and pauses offscreen; particle counts per tier.

## 9. The scan experience (real events only)

The scanner's real progress drives everything; nothing is simulated, no percentage is invented, no finding is
shown before it is stored. Emit through the bus (`emitStageEvent`), from the same code that updates the DOM.

| Real event | Bus event | Visual |
|---|---|---|
| User submits the form (POST /api/scan accepted) | `scan:start { url, origin }` | the input's lens edge brightens; the button compresses and releases a ripple; the hero field reorganises into the *diagnostic lattice*; a scanning pulse travels through it; the page transitions into `/r/[token]` (View Transition: the input morphs into the report header) |
| Page discovered/visited (progress stream) | `scan:page { url, index, total? }` | a node lights up and connects to its parent with a stream; its URL appears as a small mono label (real URL, text-only) |
| Finding stored (confirmed/suspected) | `scan:finding { severity, certainty, page }` | that node's structure fractures (confirmed: crisp split; suspected: soft blur split), shifts warm by severity, emits one pulse; the live region announces it in text |
| Scan finished | `scan:done { findings }` | the lattice settles; streams reconnect; transition to the report (cards rise from the nodes they came from) |
| Error/cancel | `scan:error` | energy drains, the lattice dims, the error message is text |

Totals shown are counts of real things ("12 pages visited"), never "73 %". If the scanner sends no events for a
while, nothing moves except the ambient field (it is fine to look idle). The calm stage mode applies on
`/r/[token]` once the report is shown.

## 10. Motion language

**Light flows** (slow, continuous, never bouncy). **Glass responds** (fast springs with a trace of overshoot, like
a physical surface). **Data never overshoots** (over-damped numbers). Values live in `src/lib/motion.ts`; CSS
mirrors as `--dur-*` and `ease-*`.

| Duration | ms | Use |
|---|---|---|
| instant | 80 | press feedback, toggles |
| quick | 140 | hover, focus, weight changes |
| base | 220 | small state changes (app default) |
| slow | 420 | panels, reveals |
| **liquid** | 520 | glass changing shape (menus, capsule indicators, selected plan) |
| scene | 900 | one scene beat |
| **wave** | 1100 | theme illumination wave |
| epic | 1600 | formation morphs (marketing only) |

Easings: `standard` .22,1,.36,1 · `reconstruct` .16,1,.3,1 · `fracture` .7,0,.84,0 · `settle` .65,0,.35,1 ·
`beam` linear · **`liquid`** .32,.72,0,1 (glass stretching; quick departure, long soft arrival) · **`lumen`**
.45,0,.2,1 (light travelling).

Springs (k / c, damping ratio): `snappy` 520/38 (.83) · `gentle` 170/26 (1.0) · `heavy` 60/18 (1.16) ·
`numeric` 120/24 (1.1, data) · **`press`** 700/33 (.62: compress 1 -> 0.965, one rebound, ~250 ms) ·
**`magnetic`** 260/22.5 (.70: max 6 px, 10 px for the scan button, 90 px radius) · **`liquid`** 300/27 (.78:
shape morphs, indicators) · **`drift`** 40/12 (.95: ambient light and particles following at a distance).

May move: transform, opacity, clip-path, SVG stroke offsets, CSS variables read by shaders/materials, shader
uniforms. Never: layout properties on scroll, box-shadow loops, filter loops, anything not tied to input, data or
a scene beat. Every rAF loop pauses offscreen and on hidden tabs (the stage does this for its layers).

## 11. Interaction specs

- **Buttons** (glass engine, `GlassButton`): capsule; frosted (secondary), smoked (primary in Pearl), turquoise
  filled glass (accent: the scan action, one per view). Hover: specular gathers toward the cursor (`--lg-x/y`),
  rim brightens 20 %, light travels once around the perimeter (conic edge, 700 ms, `lumen`), magnetic pull
  (`magnetic`). Press: scale 0.965 with `press`, inner shadow deepens, rim dims; release: `ui:ripple` from the
  centre (strength 1, 1.4 for scan). Loading: label cross-fades to a travelling-light track inside the capsule
  (indeterminate, never a percentage); width does not change (reserve it). Success: one emerald rim pulse + check
  icon draw (`trace`), 900 ms, then back. Error: a 2-step horizontal shake of 3 px max (`fracture` then
  `reconstruct`), rim turns critical for 1.2 s, message as text. Icons animate on hover by 2 px or a stroke draw,
  never rotate for fun. Disabled: tint only, no specular.
- **Primary scan button**: as above plus: on hover light gathers *from the field* toward the cursor (stage pointer
  attraction is stronger within 160 px); on press the surface compresses, the stage receives `scan:start` with the
  button's rect (energy ripple), the button's glass morphs into the scanning console (View Transition, `liquid`).
- **Floating navigation** (desktop): a clear-glass capsule floating 12 px below the top, 56 px high; switches to
  frosted when content scrolls behind it (any text under it), shrinks to 48 px after 80 px of scroll and returns
  on scroll up (Apple tab bar behaviour); active indicator is a frosted capsule that slides between items with the
  `liquid` spring. Edge light from the top. Always >= 4.5:1 (frost under text).
- **Mobile menu**: the nav capsule stretches into a full-height frosted sheet from the menu button (clip-path +
  scale with `liquid`, 520 ms; content fades in after 160 ms with a 30 ms stagger); closes back into the button.
  Focus trapped, Escape closes, scroll locked, 48 px targets.
- **Menus and dialogs**: glass stretches out of the trigger into its shape (transform-origin at the trigger,
  scale 0.92 -> 1 + radius morph, `liquid`); backdrop dims to 40 % with a 6 px blur; dialogs are frosted (smoked
  over busy scenes). Return to the trigger on close.
- **Inputs**: frosted capsule (marketing) or opaque field (app); focus: rim brightens to turquoise, a soft glow
  gathers behind the field (stage `uFocus`), caret turquoise; the scan input has an optical lens edge.
  Errors: rim critical + text message; never colour alone.
- **Toggles**: a glass knob on a track; the knob stretches 20 % in the direction of travel while moving (`liquid`),
  the track fills with turquoise light. **Checkboxes**: frosted square (6 px radius), check draws in 220 ms.
- **Tabs and segmented controls**: a frosted capsule indicator slides (shared element) with `liquid`; label weight
  +60. **Accordions**: height via `grid-template-rows` 0fr -> 1fr (no JS measuring), chevron rotates 180 with
  `standard`, content fades 140 ms after. **Tooltips**: small frosted capsule, 120 ms delay, rise 4 px.
- **Pricing selection**: the selected plan gets the iridescent material; the selection lens *moves* between plans
  as a shared element (Flip / View Transition), never a border swap.
- **Report filters**: chips are frosted capsules; selecting slides an indicator; the list reorders with Flip
  (50 ms row stagger, max 8 rows animated). **Screenshot zoom**: optical lens follows the pointer with `gentle`;
  click opens a frosted dialog that grows from the thumbnail (shared element).
- **Notifications/toasts**: smoked capsules rising 12 px from the bottom with `liquid`; one ripple on success.
- **Theme switch**: the DOM and the field switch in the same frame (a cross-fade through grey would drop text
  contrast); a ring of light (the stage's `uWave`) travels outward from the toggle over 1.1 s. The theme owner
  may add a View Transition circular reveal from the toggle (`document.startViewTransition`); the stage is
  compatible (it renders the new theme immediately).
- **Page transitions**: View Transitions API (same-document navigation in the App Router): the nav and any
  shared glass elements morph (`view-transition-name`), content cross-fades 220 ms with a 6 px rise; the stage
  persists across navigations (mounted in the root layout) and only cross-fades its section palette.

## 12. Mobile

Same art direction, optimised: the stage at `medium`/`low` tier (DPR <= 1.5, field at 0.3-0.4 resolution,
particle budget 8-24 k), touch is a body for particles (stronger, shorter-lived than the cursor), the aurora
curtains sit higher so text sits on darker sky, the nav capsule spans the width minus 12 px margins and the menu
is the stretching glass sheet, cinematic scenes become unpinned autoplay vignettes, buttons and targets >= 44 px,
no hover-only information. The stage ignores URL-bar resizes (re-allocates only on width change or > 140 px
height change). Tested: 390x844 and 360x780 in Chromium mobile emulation.

## 13. Reduced motion

`prefers-reduced-motion: reduce` (or `?motion=reduce` for QA): the stage renders composed still frames on
demand (time frozen at a chosen moment; it re-renders only for theme, resize, palette or layer changes: verified
2 frames at load, 0 on pointer movement, +2 on theme switch); no ripples, no pointer light, no loops in CSS
(global rule in `globals.css`); scenes show their final states; `.ink-lumen` is static; the logo does not loop;
palettes switch without cross-fades. It still looks designed: the aurora is there, just still.

## 14. Performance budgets

| Tier | DPR cap | Field scale | Octaves | Particle budget (all layers) | Glow | FPS cap | Chosen when |
|---|---|---|---|---|---|---|---|
| ultra | 2 | 0.6 | 5 | 96 000 | 0.5x | display | strong desktop GPU, >= 10 cores, >= 8 GB |
| high | 1.75 | 0.5 | 5 | 56 000 | 0.5x | display | desktop default |
| medium | 1.5 | 0.4 | 4 | 24 000 | 0.25x | 60 | phones/tablets, modest desktops |
| low | 1 | 0.3 | 3 | 8 000 | off | 30 | software GPU, weak GPU, data saver, small devices |
| static | - | - | - | 0 | - | - | no WebGL2, `?quality=static`, governor gave up, 3 context losses |

Governor: frame-interval EMA; > 25 ms (or the cap's interval + 6 ms) for 1.6 s -> one tier down; at `low`,
> 50 ms for 4 s -> static (poster). Never upgrades within a visit. Calm mode (app, report, onboarding): 24 fps,
DPR 1, no glow, field at 45 % intensity, time at 40 % speed.

Measured (this environment: Chromium + SwiftShader software GL, so `low` tier):
- Stage JS per frame (update + render submission, EMA): **0.3-0.5 ms** with the aurora only, **1.0 ms** on the
  homepage, **1.5 ms** with aurora + 3 200 symbol particles. GPU time is not measurable here (software GL: 35 ms
  frame interval at 390x844, 84 ms at 1440x900); on hardware the field at 0.5 scale is a few hundred thousand
  fragment evaluations of 5-octave noise per frame.
- Bundle (esbuild, minified + gzip): eager stage code (Stage, poster, controller, bus, hooks) **3.7 KB**; lazy
  engine **8.5 KB**; aurora placeholder **3.9 KB**; symbol particle placeholder **5.1 KB**; three.js **~131 KB**
  (shared with the legacy Fault Field chunk; loaded on idle after first paint).
- Fonts: Mona Sans 98 KB + Instrument Sans 57 KB (preloaded), Martian Mono on demand. Archivo removed (-88 KB).

## 15. The Stage (architecture)

One fixed `<div class="stage">` (first child of `<body>`, z-index -1, aria-hidden, pointer-events none) holds:
the **poster** (server-rendered SVG aurora), the **canvas** (WebGL2, created on idle, fades in after its first
frame) and the **grain**. One `THREE.WebGLRenderer` for every full-page effect. Layers register (global ones in
`default-layers.ts`, page ones with `useStageLayer`), receive shared uniforms (time, pointer, scroll, theme,
wave, palette, focus, ripples, energy, finding, calm, reduced, quality) and render in order; glow layers share one
reduced-resolution bloom. Input bus: pointer/touch (spring-smoothed, velocity), scroll (position, velocity,
progress), focus (element, kind, `data-stage-focus` role), theme, reduced motion, app events. Modes: `full`,
`calm` (route default for `/app`, `/admin`, `/onboarding`, `/r`), `off`; `<StageMode mode/>` overrides. Pause on
hidden tab, anchors gate layers offscreen, on-demand frames under reduced motion, context-loss recovery (layers
re-initialised; static after 3 losses), full disposal on unmount. Overrides: `?quality=ultra|high|medium|low|static`,
`?governor=off`, `?stage=off`, `?motion=reduce`. Details and examples: `src/components/stage/README.md`.

## 16. Do not

- flat black backgrounds anywhere (the stage and poster always light the page); flat grey panels as "glass"
- a translucent rectangle with backdrop blur presented as Liquid Glass (use the full material recipe)
- ordinary rectangular buttons on marketing pages; generic shadcn-looking components
- cyan glow on everything; neon gradients; generic AI gradients; coloured blobs instead of light
- glass in the content layer for its own sake (not every paragraph is a card); glass under body copy over images
- repetitive left-text/right-image layouts; huge empty sections; PowerPoint-like slide stacks; excessive text
- random floating particles without art direction; primitive wireframe models; cybersecurity dashboard looks
- basic fade-up animations as a default; scroll hijacking; long forced animations; bouncing or childish motion
- fake progress, invented percentages, simulated findings, events emitted on timers
- severity colours as decoration; iridescence on more than one element per view; bloom on text
- more than one WebGL context for full-page effects; un-paused loops; layers that ignore reduced motion
- paid assets, paid libraries, recurring services; fonts outside @fontsource (OFL)

## 17. Dependencies

No new dependency was added for the foundation. Used: `three` 0.187 (MIT), `gsap` 3.15 (free licence since 3.13;
ScrollTrigger, SplitText, Flip), `@fontsource-variable/mona-sans` 5.3.1 (OFL-1.1, already installed). Any new
dependency must be free and open-source (MIT/BSD/Apache/OFL) and recorded here.

## 18. Verification log (2026-12-10)

Chromium (Playwright, SwiftShader WebGL) at 1440x900 and 390x844, both themes. Recordings and frame sheets in
`/tmp/claude-0/s/039331837386/scratchpad/aurora/cd2/rec/` (home hero pointer + theme switch + scroll; symbol
particles + pointer; stage events; mobile touch + scroll), stills in `.../cd2/shots/`. Checked: field responds to
pointer (curtains lean, light gathers) and touch; theme switch has no grey frame (8 frames at 80 ms); palettes
cross-fade per section; particle symbol assembles and parts around the cursor; ripples and scan energy show;
reduced motion renders on demand only; `?quality=static`, no-JS and no-WebGL show the poster (no flat black);
luminance ceiling/floor measured from pixels (section 4); no horizontal overflow on `/styleguide` at 1440 and
390; `npx tsc` clean for the owned files.
