# Design system: Liquid Aurora

The practical rulebook. The concept, palettes, lighting model, materials, scene sequence, scan experience and
interaction specs are in **[LIQUID_AURORA.md](LIQUID_AURORA.md)** (binding). The earlier "Controlled Fracture"
direction ([CREATIVE_DIRECTION.md](CREATIVE_DIRECTION.md)) is superseded visually; its honesty, accessibility,
structure and voice rules still hold and are repeated here. The living reference is the unlinked, unindexed route
**`/styleguide`** (both themes, palettes, type, symbol, materials, stage, motion, components). When this document
and the code disagree, fix one of them in the same change.

## 0. Where things live

| What | Path |
|---|---|
| Tokens, theme variables, Tailwind `@theme`, base styles, materials (`.lg*`), stage CSS | `src/app/globals.css` |
| Fonts (next/font/local over npm @fontsource-variable), theme script, skip link, the Stage mount, metadata | `src/app/layout.tsx` |
| Motion values + spring solver (pure, server-safe) | `src/lib/motion.ts` |
| **The Stage** (one WebGL2 context, layers, input bus, tiers, poster): API in its README | `src/components/stage/**` |
| Symbol: `LogoMark` (states, tones), `Logo` (lockup), `LuminousMark`, geometry + `sampleSymbol` | `src/components/brand/**` |
| Motion hooks/components (client): `loadGsap`, `useReducedMotion`, `useCoarsePointer`, `usePageVisible`, `useInView`, `useAnimationGate`, `useMagnetic`, `Magnetic`, `AnimatedNumber`, `TextReveal` | `src/components/ui/motion.tsx` |
| Primitives: `Button`, `ButtonLink`, `Input`, `Field`, `Badge`s, `Panel`, `ScoreDial`… (restyled by tokens until the glass engine ships its components) | `src/components/ui/*` |
| Icons + `IconSeverity`, `CATEGORY_ICON`, `EVIDENCE_ICON`, `ALL_ICONS` | `src/components/icons/index.tsx` |
| Theme: `ThemeToggle`, `setTheme`, `themeScript` | `src/components/theme.tsx` |
| Favicon / app icons | `src/app/icon.svg`, `src/app/favicon.ico`, `src/app/apple-icon.png` |

The product name is Nullora: render it from `BRAND.name` (`src/lib/brand.ts`). Prices and limits come only from
`src/lib/plans.ts`; planned features only from `PLANNED_FEATURES`, labelled "Planned".

## 1. Colour

Dark is **Nocturne** (deep obsidian lit by turquoise and spectral emerald, restrained violet, iridescent
highlights). Light is **Pearl** (pearl white, clear glass, silver reflections, restrained cyan and emerald).
Each is art-directed, not inverted. `data-theme` on `<html>` sets the page theme; any element may carry
`data-theme` to scope a theme (scoped blocks are opaque and carry their own static glow, `--scope-glow`).

| Role | Utility | Pearl | Nocturne | Use |
|---|---|---|---|---|
| Page | `bg-bg` | `#f3f6f6` | `#05080b` | page colour under the stage (keep page roots transparent) |
| Deep | `bg-bg-deep` | `#e6eef0` | `#020305` | horizon, vignette |
| Surface 1/2/3 | `bg-surface`, `-2`, `-3` | `#fbfdfd` `#e9eff0` `#dde6e8` | `#0a1014` `#10181d` `#172127` | opaque containers (app, report, tables) |
| Line / strong | `border-line`, `border-line-strong` | `#d3dddf` / `#7c8f95` | `#1c272e` / `#52656f` | hairlines / control boundaries (>= 3:1) |
| Ink 1/2/3 | `text-ink`, `-2`, `-3` | `#08161a` `#33464c` `#4f6267` | `#eaf2f2` `#b3c0c3` `#9fadb1` | text (all >= 4.5:1 on every surface and on the field) |
| Inverse | `bg-inverse text-inverse-ink` | ink / pearl | pearl / obsidian | inverse blocks |
| Turquoise (accent) | `bg-accent` | `#1fd6c6` | `#3ee8d6` | the one scan action, live, focus; fill only, never text on pearl |
| Accent soft / ink / on | `bg-accent-soft`, `text-accent-ink`, `text-accent-on` | `#d3f5f1` / `#006b63` / `#02201d` | `#0a2826` / `#7af0e3` / `#021c19` | selected rows, links (5.9:1 / 14.7:1), text on accent |
| Focus | `--focus`, `--focus-glow` | `#006b63` | `#5df0e0` | global focus ring |
| Aurora | `aurora-a/b/c/d/iris` (`--aurora-*`) | pale tints | turquoise, emerald, violet, ice, iris | **illumination only**: the field, glows, rims, the symbol. Never text, never status |
| Silver | `bg-steel`, `-2`, `-3`, `.sheen` | cool silver | cool steel | instrument chrome, sparingly |
| Severity | `critical/high/medium/low/pass` + `-soft`, `-ink` | | | findings only; `-ink` on `-soft` >= 5.8:1 |
| Untested | `untested`, `untested-soft` | | | dashed outlines; never green, never red |
| Spectral | `spectral-1..5`, `--spectral`, `--iridescent` | | | diagnostic animations, dispersion edges |
| Glass | `--lg-*` | | | material layers (section 4) |

Rules:
- Light is meaning: turquoise = action/focus/live/inspection; severity colours = findings; aurora = atmosphere.
- Never text in `accent` on pearl; links use `text-accent-ink` or `.link`.
- **Luminance budget**: the Nocturne field stays <= 0.045 relative luminance behind any text, the Pearl field
  >= 0.70 (measured; LIQUID_AURORA.md section 4). Brighter light only in thin structures away from running text.
- Gradients are light, not decoration: allowed in the field, glass sheens/rims, `.ink-aurora`/`.ink-lumen`
  (one phrase per view), `.rule-light`, `.aurora-glow`, the symbol. No gradient fills on buttons or cards
  except the glass recipe.
- WebGL reads colours from CSS variables (the stage reads `--aurora-*` from the active `[data-aurora]` section,
  `--bg` and the budgets per theme) and re-reads on theme change (`data-theme` mutation / `fl-theme` event).

## 2. Type

| Family | Token / class | Axes | Role |
|---|---|---|---|
| **Mona Sans** (OFL) | `font-display`, `.display-*`, `.title`, `.numeral` | wdth 104-112 %, wght 360-580 | headlines (luminous light weights), page titles, numbers |
| **Instrument Sans** (OFL) | `font-sans` (default) | wdth 100 %, wght 400-600 | reading and UI |
| **Martian Mono** (OFL) | `font-mono`, `.mono`, `.diag` | wdth 87.5 %, wght 420 | URLs, selectors, statuses, timestamps, measurements **only** |

| Class | Size | Stretch / weight (Nocturne; Pearl +20) / tracking | Use |
|---|---|---|---|
| `.display-xl` | 48 -> 132 px, lh 0.95 | 112 % / 360 / -0.042em | one per page: the hero statement |
| `.display-l` | 40 -> 92 px, lh 0.98 | 112 % / 380 / -0.038em | scene headlines |
| `.display-m` | 32 -> 60 px, lh 1.03 | 110 % / 440 / -0.03em | section headlines |
| `.display-s` | 24 -> 38 px, lh 1.1 | 106 % / 520 / -0.02em | sub-heads, finding titles |
| `.lede` / `.body-lg` / `.prose-fl` | 18-24 / 16-18 / 16 px | Instrument 400, ink-2 | reading |
| `.ink-lumen` / `.ink-aurora` | | | light across one phrase / the field in the letters (marketing, one per view) |

Product scale (fixed, dense; app and report): `text-2xs` 11 · `xs` 12 · `sm` 13 · `base` 14 · `md` 16 · `lg` 20
· `xl` 24 · `2xl` 32 · `3xl` 44 · `4xl` 60. Page titles `.title`. Numbers in columns `.tabular`. Labels `.label`.
Rules: sentence case, left-aligned, balanced, max ~14 words per headline, 60-72ch measure, no mono labels above
headings, mono never for prose/buttons/headings. Latin subset: use `IconArrowRight`, not "→", in UI text.

## 3. Layout

- Containers: `max-w-page` (1440), `max-w-content` (1200, app/report), `max-w-prose` (640). Gutters `px-gutter`
  (20 -> 64 px). Marketing rhythm `py-section` (72 -> 144 px: scenes flow into each other; no empty voids).
- Marketing compositions are asymmetric and cinematic; vary structure scene to scene; no repeated
  left-text/right-image pairs. Pinned scenes only from 768 px (`SCROLL.pinMinWidth`), never longer than 1.2
  viewports. Nothing overflows horizontally from 360 px. Horizontal scroll wrappers must also be `relative`.
- Reserve space for every visual island (height or `aspect-ratio`): no layout shift.
- Page roots are transparent so the stage shows; opaque surfaces only for real containers.

## 4. Shape, depth and materials

Radius: `rounded-xs` 3 · `sm` 5 · `md` 8 · `lg` 12 · `xl` 16 (app/report) · `2xl` 22 · `3xl` 30 · `capsule`
(glass controls, nav, chips). Concentric: inner radius = outer radius - padding.

Liquid Glass materials (CSS tier in `globals.css`; the glass engine enhances per component):
`.lg` + `.lg-clear` (controls over rich backgrounds) · `.lg-frost` (anything with text) · `.lg-smoke` (light
text in both themes: toasts, console, Pearl primary) · `.lg-iris` (selection; one per view) · `.lg-optical`
(lenses; never text) · shapes `.lg-capsule`, `.lg-round`. Drive `--lg-x`/`--lg-y` from the pointer for the
specular, `--lg-angle` for the iridescent edge. Fallbacks for no backdrop-filter, reduced transparency, more
contrast and forced colours are built in. Glass is for interactive elements and important product experiences;
not every paragraph is a card. App and report: opaque surfaces, glass only for floating layers (menus, toasts,
toolbars, dialogs).

Depth: `shadow-sm/md/lg` (Pearl: soft spectral shadows; Nocturne: deep with a faint turquoise ambient),
`--lg-drop` for glass. Light behind content: `.aurora-glow` (max two per viewport). Texture: `.grain` on opaque
surfaces above the stage; `.rule-light` for a rule made of light.

## 5. Components (rules)

The primitives keep their APIs and accessibility; the Liquid Glass engine replaces their surfaces
(LIQUID_AURORA.md section 11 has the full interaction specs).
- **Button**: variants primary | accent | secondary | ghost | danger; sizes sm 28 | md 32 | lg 40 | xl 52.
  Marketing: capsule glass, >= 44 px targets; `accent` = the one scan action per view; press = `press` spring +
  `ui:ripple`; loading never changes width; success/error states as specified. App: compact, calm.
- **Inputs**: label above, hint or error below (`role="alert"`); marketing frosted capsules, app opaque fields;
  focus = turquoise rim + stage glow. Scan form works as a plain `<form>` without JS.
- **Badges**: severity = glyph + colour + word; certainty = solid (confirmed) / dashed (suspected, not tested).
  Not tested is never green or red.
- **Panels, tables, evidence frames, score instruments, sparklines**: unchanged structure; tokens give them the
  new palette. Scanned text is quoted as text, never HTML.
- **Nav**: floating glass capsule (desktop), stretching glass sheet (mobile). **Menus/dialogs**: glass that
  stretches out of its trigger. **Pricing**: the selection lens moves between plans (shared element).

## 6. Icons

`src/components/icons`: 24 grid, 1.5 stroke, square caps, mitre joins, `currentColor`; sizes 16/20/24.
Decorative by default; pass `title` when the icon alone carries meaning. Lucide only for incidental chrome inside
the app. No icons in circles or coloured tiles (glass capsules for icon buttons are controls, not tiles).

## 7. Motion

Light flows (slow, continuous, never bouncy); glass responds (fast springs, a trace of overshoot); data never
overshoots. Durations: instant 80 · quick 140 · base 220 · slow 420 · **liquid 520** · scene 900 · **wave 1100**
· epic 1600. Easings: standard, reconstruct, fracture, settle, beam, **liquid** (.32,.72,0,1), **lumen**
(.45,0,.2,1); CSS `ease-*`, GSAP names in `GSAP_EASE`. Springs: snappy, gentle, heavy, numeric (data), **press**,
**magnetic**, **liquid**, **drift** (`SPRING` in `src/lib/motion.ts`; ratios in LIQUID_AURORA.md section 10).

GSAP via `loadGsap()` (lazy; ScrollTrigger + SplitText + Flip). ScrollTrigger scenes: scrub 0.6, pins <= 1.2
viewports, desktop only, always a reduced-motion branch that renders the final state; kill on unmount.
Stagger: chars 18 ms, words 45 ms, lines 80 ms, rows 50 ms (max 8 animated), group total < 900 ms.

May animate: transform, opacity, clip-path, SVG stroke offsets, CSS variables read by materials/shaders, shader
uniforms. Never layout properties on scroll, box-shadow loops, filter loops. Every rAF loop runs through
`useAnimationGate` or the stage (paused offscreen and on hidden tabs).

**Reduced motion**: the stage renders still frames on demand; no scroll-scrubbed motion, parallax, ripples,
pointer light or loops (except an opacity "live" indicator); scenes render their final states; numbers jump;
reveals show text immediately; CSS transitions are globally cut to ~0 ms.

**Banned**: fade-up-on-scroll as a default; animating every element; scroll hijacking; long forced animations;
bouncing/childish motion; cursor trails; marquee logos; progress animations not tied to real data.

## 8. Imagery

Procedural and product-made only: the stage (aurora field, particle formations), the symbol, SVG diagrams built
from product parts, and real product UI rendered from our components. Real evidence screenshots only from real
scans (with permission) or clearly labelled fictional examples. No stock photos, AI illustrations, purchased
assets, device-mockup photos or fake logos.

## 9. Data visualisation

Hand-rolled SVG; no chart library. Series in ink / ink-3; semantic colours carry status only. Score history: line
with square point markers, gaps for missing scans (never interpolate), y 0-100 with 3 gridlines, axis labels
`.diag`. Always a text alternative (`role="img"` + `aria-label`, or a visually hidden table). In marketing scenes
data may be drawn as light (timeline streams), but values are still real or labelled examples.

## 10. Accessibility (product requirements)

- Text contrast >= 4.5:1 in both themes, including over the field and every glass material (measured; see the
  luminance budget); non-text UI >= 3:1.
- Focus: global 2 px `--focus` outline, 2 px offset; never removed; custom focus at least as visible.
- Keyboard: everything operable; one skip link (root layout) to `<main id="main" tabIndex={-1}>` in every layout.
- Touch targets >= 44 px on mobile (marketing), >= 32 px in the app. No horizontal overflow from 360 px.
- Severity never by colour alone; certainty by solid vs dashed.
- The stage and all canvases are `aria-hidden`; meaning lives in server-rendered text. Live scan updates: one
  `aria-live="polite"` region, throttled.
- `prefers-reduced-motion`, `prefers-reduced-transparency`, `prefers-contrast: more` and `forced-colors` are
  honoured. Theme respects `prefers-color-scheme` until the user chooses.

## 11. Performance budgets

| Budget | Target |
|---|---|
| Home first-load JS (excluding lazily loaded three/GSAP/engine chunks) | <= 170 KB gzip; the eager stage code is 3.7 KB |
| three.js + stage engine + layers | lazy, on idle after first paint: ~131 + 8.5 + layers (3.9-5.1 each) KB gzip |
| GSAP core + ScrollTrigger + SplitText + Flip | lazy via `loadGsap()` |
| Fonts | Mona Sans 98 KB + Instrument Sans 57 KB preloaded; Martian Mono 38 KB on demand |
| LCP (hero headline) | <= 2.0 s on a mid-tier phone, 4G; never behind JS or WebGL |
| CLS | <= 0.02 (reserved space for every island) |
| INP | <= 150 ms; stage JS <= 2 ms per frame |
| Particles | tier budgets: ultra 96 k · high 56 k · medium 24 k · low 8 k · static 0 (shared by all particle layers) |
| Frame time | governor drops a tier after 1.6 s above 25 ms; static after 4 s below 20 fps at `low` |
| Offscreen / hidden | layers anchored and paused offscreen; loop stops on hidden tabs; full disposal on unmount |

## 12. Do and don't

Do: one idea per viewport; light with direction and purpose; glass at the edges; organised particles; real
product UI; labelled examples; "confirmed / suspected / not tested"; a calm app and a readable report.

**Banned** (reject in review): flat black backgrounds; backdrop-blur rectangles presented as Liquid Glass;
ordinary rectangular marketing buttons; generic shadcn components; cyan glow on everything; neon or generic AI
gradients; coloured blobs; random floating particles; primitive wireframe models; cybersecurity dashboard
aesthetics; repetitive left-text/right-image layouts; huge empty sections; PowerPoint-like stacks; excessive
text; basic fade-ups; scroll hijacking; fake testimonials, logos, ratings, statistics, invented numbers or
simulated scans; severity colours as decoration; turquoise text on pearl; more than one iridescent element per
view; a second full-page WebGL context; paid assets, services or libraries.

## 13. Voice

Plain language for owners. Say what a customer experiences, then what to do. Exact about certainty. No alarmism,
no jargon without explanation, no invented figures. Headlines: short declaratives.
