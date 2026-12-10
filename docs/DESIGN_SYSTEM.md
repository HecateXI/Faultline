# Design system: Controlled Fracture

The practical rulebook. The idea, the homepage storyboard, the Fault Field and the scan experience are in
[CREATIVE_DIRECTION.md](CREATIVE_DIRECTION.md). The living reference is the unlinked, unindexed route
**`/styleguide`** (both themes, every token, icon, motion primitive and component). When this document and
the code disagree, fix one of them in the same change.

## 0. Where things live

| What | Path |
|---|---|
| Tokens, theme variables, Tailwind `@theme`, base styles, component classes | `src/app/globals.css` |
| Fonts (next/font/local over npm @fontsource-variable files), theme script, skip link, metadata | `src/app/layout.tsx` |
| Motion values + spring solver (pure, server-safe) | `src/lib/motion.ts` |
| Motion hooks/components (client): `loadGsap`, `useReducedMotion`, `useCoarsePointer`, `usePageVisible`, `useInView`, `useAnimationGate`, `useMagnetic`, `Magnetic`, `AnimatedNumber`, `TextReveal` | `src/components/ui/motion.tsx` |
| Primitives: `Button`, `ButtonLink`, `buttonClass`, `Spinner` | `src/components/ui/button.tsx` |
| `Input`, `Textarea`, `Select`, `Field`, `inputClass`, `inputClassLg` | `src/components/ui/form.tsx` |
| `Badge`, `SeverityBadge`, `SeverityGlyph`, `ConfidenceBadge`, `CheckStatusBadge` | `src/components/ui/badge.tsx` |
| `Panel`, `PanelHeader`, `PageHeader`, `EmptyState`, `Skeleton`, `Kbd`, `Callout` | `src/components/ui/panel.tsx` |
| `ScoreDial`, `ScoreMeter`, `Sparkline`, `scoreTone`, `scoreWord` | `src/components/ui/score.tsx` |
| `FractureDivider` (zero JS) | `src/components/ui/fracture-divider.tsx` |
| Icons (48) + `IconSeverity`, `CATEGORY_ICON`, `EVIDENCE_ICON`, `ALL_ICONS` | `src/components/icons/index.tsx` |
| Logo: `LogoMark` (states), `Logo` (lockup) | `src/components/brand/logo.tsx` |
| Theme: `ThemeToggle`, `setTheme`, `themeScript` | `src/components/theme.tsx` |
| Favicon / app icons | `src/app/icon.svg`, `src/app/favicon.ico`, `src/app/apple-icon.png` |

The product name is a codename: render it from `BRAND.name` (`src/lib/brand.ts`). Prices and limits come
only from `src/lib/plans.ts`; planned features only from `PLANNED_FEATURES`, labelled "Planned".

## 1. Colour

Light is **Paper** (warm off-white, graphite ink). Dark is **Graphite** (an instrument at night: warm
paper-white ink, cool graphite surfaces, brighter beam). Each is designed, not inverted. `data-theme` on
`<html>` sets the page theme; **any element** may carry `data-theme="dark"|"light"` to scope a theme (a
Graphite act inside a Paper page). Scoped elements get the theme's background and text automatically.

| Role | Utility | Paper | Graphite | Use |
|---|---|---|---|---|
| Page | `bg-bg` | `#f2efe9` | `#0e0f11` | page background |
| Surface | `bg-surface` | `#faf8f4` | `#141518` | raised paper: tables, evidence frames, inputs |
| Surface 2 / 3 | `bg-surface-2/-3` | `#eae6de` / `#e0dbd1` | `#1b1c20` / `#232529` | hover, subtle fills, tracks |
| Line | `border-line` | `#dad4c9` | `#272a2f` | hairlines |
| Line strong | `border-line-strong` | `#beb7aa` | `#3a3d44` | control borders, rules that matter |
| Ink | `text-ink` | `#131416` | `#edeae3` | primary text (16:1) |
| Ink 2 | `text-ink-2` | `#44464b` | `#aaa7a0` | secondary text (8:1) |
| Ink 3 | `text-ink-3` | `#5e5e5b` | `#908e89` | meta text (>= 4.7:1 on bg, surface, surface-2) |
| Inverse | `bg-inverse text-inverse-ink` | graphite / paper | paper / graphite | primary button, inverse blocks |
| **Beam** (accent) | `bg-accent` | `#19dcea` | `#2ee6f3` | fill only: the one scan action, live, beam; **never text on paper** |
| Beam soft | `bg-accent-soft` | `#d2f3f4` | `#0a2a2e` | selected rows, live badges |
| Beam ink | `text-accent-ink` | `#00687a` | `#66eef7` | links, selected text (5.6:1 / 13.8:1) |
| On beam | `text-accent-on` | `#04181b` | `#031417` | text on a Beam fill (10.8:1) |
| Focus | `outline-focus`, `--focus` | `#00687a` | `#2ee6f3` | focus rings (global) |
| Steel | `bg-steel`, `-2`, `-3`, `.sheen` | cool greys | cool greys | instrument chrome only, sparingly |
| Severity | `critical/high/medium/low/pass` + `-soft`, `-ink` | see `/styleguide` | | findings only; `-ink` on `-soft` >= 5.8:1 |
| On critical | `text-critical-on` | white | near-black | text on a critical fill (danger button) |
| Untested | `untested`, `untested-soft` | | | dashed outlines; never green, never red |
| Spectral | `spectral-1..5`, `var(--spectral)` | | | **diagnostic animations only** (beam dispersion, fracture edges) |
| Fracture / beam | `--fracture`, `--fracture-hot`, `--beam`, `--beam-glow`, `--field-ink` | | | canvas/SVG scenes read these |

Rules:
- Colour is meaning. Beam = inspection/action/focus/live. Severity colours = findings. Nothing else is coloured.
- Never put text in `accent` on paper (1.5:1). Links use `text-accent-ink` (or the `.link` class).
- Migration: replace `bg-accent text-white` with `bg-accent text-accent-on` (white on Beam fails contrast).
- No gradients on UI. The only gradients: `.sheen` (steel, tiny areas) and `--spectral` (inside diagnostics).
- WebGL/canvas read colours from CSS variables at start and on the `fl-theme` window event (`setTheme`).

## 2. Type

| Family | Token / class | Axes used | Role |
|---|---|---|---|
| **Archivo** (OFL) | `font-display`, `.display-*`, `.title`, `.numeral` | wdth 112-125 %, wght 560-660 | headlines, page titles, big numbers |
| **Instrument Sans** (OFL) | `font-sans` (default) | wdth 100 %, wght 400-600 | reading and UI |
| **Martian Mono** (OFL) | `font-mono`, `.mono`, `.diag` | wdth 87.5 %, wght 420 | URLs, selectors, HTTP statuses, timestamps, measurements **only** |

Loaded with `next/font/local` from `node_modules/@fontsource-variable/*/files/*-latin-wdth-normal.woff2`
(display and text preloaded; metric-adjusted fallbacks). Latin subset: arrows such as "→" are not in the
fonts; use `IconArrowRight`.

Marketing scale (fluid, 360 -> 1600 px). Use the class (it sets family, stretch, weight, tracking, leading):

| Class | Size | Stretch / weight / tracking | Use |
|---|---|---|---|
| `.display-xl` | 48 -> 132 px, lh 0.94 | 125 % / 660 / -0.045em | one per page: the hero statement |
| `.display-l` | 40 -> 92 px, lh 0.98 | 125 % / 640 / -0.04em | act headlines |
| `.display-m` | 32 -> 60 px, lh 1.02 | 118 % / 620 / -0.03em | section headlines |
| `.display-s` | 24 -> 38 px, lh 1.08 | 112 % / 600 / -0.022em | sub-heads, finding titles in evidence views |
| `.lede` | 18 -> 24 px, lh 1.42 | Instrument 400, ink-2 | the one paragraph under a headline |
| `.body-lg` | 16 -> 18 px, lh 1.6 | Instrument 400, ink-2 | marketing body |
| `.prose-fl` | 16 px, lh 1.65 | | legal and long-form pages |

Product scale (fixed, dense; app and report): `text-2xs` 11 · `xs` 12 · `sm` 13 · `base` 14 (body) · `md` 16
· `lg` 20 · `xl` 24 · `2xl` 32 · `3xl` 44 · `4xl` 60. Page titles: `.title` (`PageHeader` does this).
Numbers in columns: `.tabular`. Small labels: `.label` (text face, 12 px, ink-3).

Rules: headlines left-aligned and balanced, sentence case, never all caps, max ~14 words. Measure 60-72ch
for body. **No mono label above headings** (`.eyebrow` now renders as `.label` for old code; do not add new
ones). Mono never for prose, buttons or headings.

## 3. Layout

- Containers: `max-w-page` (1440, marketing frame), `max-w-content` (1200, app pages and reports),
  `max-w-prose` (640). Gutters: `px-gutter` (20 -> 64 px fluid). Marketing section rhythm: `py-section`
  (80 -> 176 px fluid). App: 24 px between blocks, 16 px panel padding.
- 12-column grid. Marketing compositions are **asymmetric and editorial**: e.g. headline in columns 1-8,
  copy in 2-6, scene in 6-12 overlapping; vary the composition from act to act. No two consecutive sections
  with the same structure.
- Breakpoints: Tailwind defaults (sm 640, md 768, lg 1024, xl 1280). Nothing may overflow horizontally from
  360 px up. Pinned/3D scenes only from 768 px (`SCROLL.pinMinWidth`).
- Every horizontal scroll wrapper (`overflow-x-auto` around a table or rail) must also be `relative`.
  Otherwise `sr-only` captions/labels inside it (position: absolute) take their containing block from an
  outer element, escape the scroll box and widen the page (seen on the old /pricing table: 861 px at 390).
- Reserve space for every visual island (explicit height or `aspect-ratio`) so nothing shifts on mount.

## 4. Shape, lines and depth

Radius: `rounded-xs` 2 (badges), `rounded-sm` 3, `rounded-md` 4 (buttons, inputs), `rounded-lg` 6 (panels),
`rounded-xl` 10 (dialogs). No pills; `rounded-full` only for dots and avatars. Hairlines over shadows;
shadows (`shadow-md`, `shadow-lg`) only for overlays (menus, dialogs, toasts). `FractureDivider` replaces a
plain rule at most once per screen.

## 5. Components (rules)

- **Button** (`variant`: primary | accent | secondary | ghost | danger; `size`: sm 28 | md 32 | lg 40 | xl 52;
  `icon`, `iconRight`, `loading`). `primary` (graphite) is the signature: hover = a Beam line inspects the
  lower edge; press = a hairline fault + 1 px slip (`.btn-fault`). `accent` (Beam fill) = **one per view**: the
  scan action. Marketing touch targets: `lg`/`xl` (>= 44 px). Buttons never shrink in flex rows.
  `Magnetic` may wrap at most one primary action per view (desktop pointer only).
- **Inputs**: `Input`/`Textarea`/`Select` in `Field` (label above, hint or error below, `role="alert"`).
  Marketing forms use `inputClassLg` (52 px, 16 px text). Scan form: works as a plain `<form>` without JS.
- **Badges**: `Badge` tones neutral | outline | accent | critical | high | medium | low | pass | untested.
  `SeverityBadge` = amplitude glyph + colour + word (`quiet` for dense tables). `ConfidenceBadge`:
  confirmed = solid square mark; suspected = dashed outline. `CheckStatusBadge` for checks; "Not tested" is
  dashed and neutral, never green or red.
- **Panel** `variant` box (default) | rule | plain. Box only for real containers. `PanelHeader` 44 px.
  `PageHeader` title in `.title`; its `eyebrow` renders as a quiet breadcrumb.
- **ScoreDial**: a 270-degree tick instrument, band thresholds (50/70/85) as long ticks, a graphite needle,
  numeral in Archivo. Null = sparse dashed scale and "—". `showWord` adds the score word; `numeral` accepts
  `<AnimatedNumber value from={0} />`. **ScoreMeter**: category track with band ticks; null = dashed
  "not tested". **Sparkline**: 0-100 absolute scale, gaps for missing scans, square end marker.
- **EmptyState**: icon on a dashed outline, one sentence, one action. **Skeleton**: matches final layout;
  beam shimmer. **Callout**: 2 px rule in tone colour (note | accent | critical | pass | medium).
  **Kbd**: mono, 2 px bottom edge.
- **Tables**: `.tbl` (sticky header, 13 px, hairline rows, hover = surface-2). Issue row pattern:
  number · `SeverityBadge quiet` · title (ink, 560) + category icon + mono path · `ConfidenceBadge` · arrow.
  The whole row is the link.
- **Evidence frame**: `bg-surface-2` frame, mono caption (kind · viewport · path), highlight drawn in
  `critical`, 2 px. Scanned text is quoted as text, never HTML.

## 6. Icons

`src/components/icons`: 24 grid, 1.5 stroke (1 px at 16), square caps, mitre joins, straight segments and
45-degree angles, `currentColor`. Sizes 16 (UI), 20 (lists), 24 (feature rows). Decorative by default;
pass `title` when the icon alone carries meaning. Category icons: `CATEGORY_ICON[category]`; evidence:
`EVIDENCE_ICON[kind]`; severity: `IconSeverity` / `SeverityGlyph` (1-4 rising bars). Lucide is allowed only
for incidental chrome inside the app; never on marketing pages, never for categories, severity or evidence.
No icons in circles or coloured tiles.

## 7. Motion

Motion explains the product (inspection, fracture, slip, reconstruction). It is never decoration.

| Duration | ms | Use |
|---|---|---|
| `instant` | 80 | press feedback, toggles |
| `quick` | 140 | hover, focus |
| `base` | 220 | menus, tabs, small state changes (app default) |
| `slow` | 420 | panels, button beam, line reveals |
| `scene` | 900 | marketing scene beats (one headline, one group) |
| `epic` | 1600 | break-apart / reconstruction (marketing only) |

| Easing | Bezier | CSS utility | GSAP | Use |
|---|---|---|---|---|
| standard | .22,1,.36,1 | `ease-standard` | `power4.out` | anything arriving or responding |
| reconstruct | .16,1,.3,1 | `ease-reconstruct` | `expo.out` | fragments returning to order |
| fracture | .7,0,.84,0 | `ease-fracture` | `expo.in` | surfaces giving way, snapping exits |
| settle | .65,0,.35,1 | `ease-settle` | `power2.inOut` | camera moves, loops |
| beam | linear | `ease-linear` | `none` | beam sweeps, drawn traces |

Springs (`SPRING` in `src/lib/motion.ts`; solver `createSpring`/`stepSpring`/`animateSpring`, semi-implicit
Euler at 240 Hz): **snappy** k 520 c 38 (zeta 0.83: buttons, magnetic) · **gentle** k 170 c 26 (zeta 1.0:
cursor following, lenses) · **heavy** k 60 c 18 (zeta 1.16: the Fault Field surface) · **numeric** k 120 c 24
(zeta 1.1: every number that represents data; over-damped so it never overshoots the real value).

GSAP: load with `loadGsap()` (lazy; registers ScrollTrigger + SplitText; defaults 0.42 s `power4.out`).
ScrollTrigger scenes: `scrub: 0.6`, pin length ~1.6 viewports, desktop only (>= 768 px) via
`gsap.matchMedia()`, always with a `(prefers-reduced-motion: reduce)` branch that renders the final state.
Kill timelines and triggers on unmount (`ctx.revert()`).

Stagger: chars 18 ms (lines <= 24 chars), words 45 ms, lines 80 ms, rows 50 ms (max 8 rows animated; the rest
arrive with the 8th). A group's total stagger stays under 900 ms.

What may animate: `transform`, `opacity`, `clip-path`, `stroke-dashoffset` on small SVGs, and shader uniforms.
Never layout properties on scroll, never `box-shadow` loops, never `filter: blur` loops.

Primitives: `TextReveal` (SplitText mask; once per act headline; never the LCP headline; never in the
app/report) · `AnimatedNumber` · `Magnetic`/`useMagnetic` · `useAnimationGate` (in view && tab visible &&
motion allowed: required for every rAF/WebGL loop) · `FractureDivider animate` (CSS scroll-driven) ·
`.live-dot`, `.beam-track` (indeterminate), `.skeleton` · `LogoMark state`.

**Reduced motion** (`prefers-reduced-motion: reduce`): no scroll-scrubbed motion, no parallax, no loops other
than an opacity change for "live"; scenes render their final frame; the Fault Field renders one still frame;
numbers jump to their value; reveals show text immediately. CSS transitions are globally cut to ~0 ms.

**Banned motion**: fade-up-on-scroll as a default for every block; animating every element of a section;
parallax for its own sake; looping decorative particles in the app; marquee logos; cursor trails; scroll
hijacking (native scroll always; pinning is fine); progress animations not tied to real data.

## 8. Imagery

Procedural only: the Fault Field (WebGL), SVG diagrams built from product parts (strata, fractures, beams,
nodes, traces), and real product UI rendered from our components. Real evidence screenshots only from real
scans (with permission) or clearly labelled fictional examples. **No stock photos, no AI illustrations, no
3D blobs, no device mockup photos, no fake logos.**

## 9. Data visualisation

Hand-rolled SVG; no chart library. Series in ink / ink-3; semantic colours carry status only. Score history:
line with square point markers, gaps for missing scans (never interpolate), y 0-100 with 3 gridlines
(`--grid-line`), axis labels `.diag`. A change between scans may be marked as a fault slip (critical, with
a 1.5 px spectral edge only on marketing). Category scores: `ScoreMeter`. Always a text alternative
(`role="img"` + `aria-label`, or a visually hidden table).

## 10. Accessibility (product requirements)

- Text contrast >= 4.5:1 in both themes (tokens above are measured); non-text UI >= 3:1.
- Focus: global 2 px `--focus` outline, 2 px offset. Never remove it; custom focus styles must be at least
  as visible.
- Keyboard: everything operable; logical order; one skip link (root layout) to `<main id="main"
  tabIndex={-1}>`, which **every layout must render** (remove per-layout skip links).
- Touch targets >= 44 px on mobile (marketing), >= 32 px in the app. No horizontal overflow from 360 px.
- Severity never by colour alone; certainty by solid vs dashed.
- Canvas/WebGL is `aria-hidden`; meaning lives in text. Live scan updates: one `aria-live="polite"` region,
  throttled.
- `prefers-reduced-motion` fully honoured (section 7). Theme respects `prefers-color-scheme` until the user
  chooses.

## 11. Performance budgets

| Budget | Target |
|---|---|
| Home first-load JS (excluding the lazily loaded field and GSAP chunks) | <= 170 KB gzip |
| three.js + Fault Field chunk | lazy, after first paint and only when the hero is visible; ~160 KB gzip |
| GSAP core + ScrollTrigger + SplitText | lazy via `loadGsap()`; ~50 KB gzip |
| Fonts | 3 latin woff2: Archivo 88 KB, Instrument 56 KB (both preloaded), Martian 38 KB (on demand) |
| LCP (hero headline) | <= 2.0 s on a mid-tier phone, 4G; never behind JS |
| CLS | <= 0.02 (reserved space for every island) |
| INP | <= 150 ms; no main-thread work on scroll other than GSAP's |
| Fault Field particles | XL 60 k · L 32 k · M 14 k · S 6 k · static SVG fallback (see CREATIVE_DIRECTION section 6) |
| Field frame time | median <= 8 ms at tier L on a desktop; drop a tier above 20 ms |
| Offscreen | every loop pauses (IntersectionObserver + `visibilitychange`); WebGL disposed on unmount |

## 12. Do and don't

Do: one idea per viewport on marketing pages; let type carry hierarchy; use rules and alignment instead of
boxes; show the real product; label examples; say "confirmed / suspected / not tested"; keep the app calm.

**Banned patterns** (reject in review):
- generic bento grids; endless feature-card grids; eight equal cards for eight categories
- purple/blue gradient blobs, glows, glassmorphism, noise-gradient hero backgrounds
- graph-paper or dot-grid page backgrounds (`.paper-grid` is retired and now a no-op)
- mono eyebrow labels above every heading; "01 — SECTION" rhythms repeated per section
- repetitive "heading left, paragraph right" two-column sections
- everything fading up on scroll; decorative motion without product meaning
- pills, oversized rounded cards, icons in circles, drop shadows on cards
- fake testimonials, logos, ratings, statistics, "trusted by"; invented money or numbers; simulated scans
- Beam cyan as text on paper; severity colours as decoration; spectral colours outside diagnostics
- centred walls of text; exclamation marks; "AI-powered"

## 13. Voice

Plain language for owners. Say what a customer experiences, then what to do. Exact about certainty. No
alarmism, no jargon without explanation, no invented figures. Headlines: short declaratives.
