# Creative direction: Controlled Fracture

> **SUPERSEDED VISUALLY (2026-12-10) by [LIQUID_AURORA.md](LIQUID_AURORA.md).** The new identity "Liquid Aurora"
> replaces this document's look: palette (Paper/Graphite/Beam cyan -> Nocturne/Pearl/turquoise and the aurora),
> display face (Archivo Expanded -> Mona Sans), the mark (three slipped strata -> the glass ring and aurora
> ribbon), the hero visual (the wireframe Fault Field -> the particle sculpture on the shared Stage), the "no
> gradients / no glass / no pills" rules (-> light as gradients, Liquid Glass materials, capsule controls) and
> the motion vocabulary (fracture/slip -> flowing light, responsive glass).
>
> **Still binding from this document**: section 1 (the audit's lessons), the honesty rules (no invented facts,
> examples labelled, real progress only), the five-act *narrative* of section 5 as content (now told through the
> eight-scene sequence in LIQUID_AURORA.md section 8), the scan storyboard's honesty constraints (section 7),
> the calm app/report principle (section 8) and the voice (section 9). Faults still appear as fractures, but as
> disturbances in the aurora field, not as a cracked paper surface. Sections marked **[superseded]** below are
> kept for history only.

Date: 2026-12-10. Owner: creative direction / design system. Binding for the marketing site, the scan
experience, the report and the app. The practical rulebook (tokens, sizes, timings, components) is
[DESIGN_SYSTEM.md](DESIGN_SYSTEM.md). The living reference is the unlinked route `/styleguide`.

The product name is Nullora (formerly the codename Faultline). Always render it from `BRAND.name` (`src/lib/brand.ts`); this document says
"Nullora" only for readability.

---

## 1. Why the old site had to go (audit)

Screenshots of home, pricing, FAQ and use-cases at 1440 px (pre-overhaul, commit `6ebe942`) showed a
competent template, not a brand:

1. **Graph-paper everywhere.** A 24 px grid under the hero, the pricing header and the final CTA, plus
   vertical frame lines at the 1200 px edges. "Engineering" signalled by wallpaper instead of by work.
2. **Inter at every level.** Headline, body, buttons and table cells in one neutral face. The hero
   ("Find out what's broken in your business. Before a customer does.") could belong to any product;
   the grey second sentence is a pattern from a thousand SaaS heroes.
3. **A mono eyebrow above every heading** ("01 —— HOW IT WORKS", "02 —— WHAT IT CHECKS", "PRICING ·
   INTRODUCTORY, EXCL. VAT"). Six sections, six identical rhythms: eyebrow, H2 left, paragraph right.
4. **Rectangles in rectangles.** The fact sheet, the demo report, the three steps, the eight categories
   and the audience split are all rounded boxes with hairline borders. Eight equal category cards in a
   4 x 2 grid; five equal pricing cards. Nothing is more important than anything else.
5. **Predictable two-column sections**: "big heading left, grey paragraph right" five times on one page.
6. **No motion, no point of view.** No moment that shows the idea (finding hidden faults); the most
   distinctive thing on the page is a cobalt button.
7. **Accent was generic SaaS blue** (#2450E6). The logo (two offset strokes) read as "≈" at 16 px.

What survives: the copy discipline (plain words, "confirmed / suspected / not tested", no invented
numbers), the data in `src/components/marketing/*-data.ts` and `capabilities.ts`, and the fictional
example business. The visual design is discarded.

## 2. What we took from the references (principles, not layouts) **[superseded: see LIQUID_AURORA.md section 1]**

Studied in headless Chromium (swiftshader) at 1440 x 900, over time and at scroll positions, with the
cursor moved programmatically across Antigravity's field. Linear's stylesheets were blocked by this
environment's network policy (page rendered unstyled), so its notes rely on the DOM and on prior
familiarity; Awwwards timed out (blank frames). Nothing here is to be copied: no layouts, code, assets,
colours or copy.

| Reference | What makes it exceptional | What we take |
|---|---|---|
| antigravity.google | One idea per viewport. A sparse field of short oriented dashes forms a ring around the headline; dashes are radially oriented like iron filings, banded in colour by angle. The empty "eye" of the field drifts toward the cursor with heavy damping and relaxes back over ~1.5 s after the cursor stops: the field feels like it has mass. Display type ~88 px with very tight tracking; huge white space; the field never competes with the headline (the text sits in the calm centre). | Interaction with **inertia** (springs, not lerp-to-cursor). A field whose *structure* (orientation, density) carries the idea. Keep the headline zone calm. Density low enough that the page still reads as paper. |
| apple.com + AirPods Pro 3 page | Restraint and pacing: a single statement per scene ("Take a closer look."), long pinned scroll scenes, product shown huge. Where spectral colour appears (noise-cancelling rings) it *explains* a physical effect; it is never decoration. | Pinned scroll scenes with one sentence each. Spectral colour **only** where it diagnoses something (beam dispersion, fracture edges). |
| linear.app | Precision: the hero is the real product UI (an issue with status, priority, members), not an illustration; dense, quiet UI; tight display type; keyboard-first details. | Show the real report as the hero object of Act 4. App UI calm and dense; no illustrations of the product. |
| stripe.com | Engineering visuals that are animated product demos (a live form, a dashboard table, a particle globe, a radial burst of lines). A live ticking number turns a statistic into instrumentation. Light-weight large type (300) with -0.02 em tracking; two-tone headlines. | Visuals built from the product's own parts (evidence frame, ranked rows, page nodes). Numbers that *move only when real data moves* (we have no real global statistics to tick, so we never fake one). |

## 3. The idea **[superseded visually: faults are now disturbances in the aurora field]**

**Nullora reveals invisible faults.** A website looks whole. Inspected by a diagnostic beam, the surface
shows hairline fractures; under pressure the fractures displace, the surface breaks into fragments, and
Nullora reconstructs the fragments into order: a ranked, evidenced list of what to fix.

Everything visual follows one cycle: **whole → inspected → fractured → displaced → reconstructed**.

- *Whole*: warm paper, graphite ink, calm. The default state of every page.
- *Inspected*: the **beam** (our accent, "Beam cyan"), a thin line of light that sweeps. Hover states,
  focus, the scan in progress.
- *Fractured*: hairline cracks with faint spectral dispersion at their edges. Only where a fault exists
  (a finding, an error, a broken path, a change between scans).
- *Displaced*: a small, exact offset along the crack (the "slip"), the signature of the logo and of the
  primary button press.
- *Reconstructed*: order. Aligned rows, ranked lists, a closed crack. The report and the app live here.

Rule of meaning: **a fracture is never decoration.** In the app and report it appears only where there is a
fault (severity, change, a broken path). On marketing pages it appears in the hero field and in scenes
that explain what the scanner does.

## 4. Identity in one paragraph **[superseded: palette, type and mark are in LIQUID_AURORA.md sections 3, 6, 7]**

Warm off-white **Paper** and deep **Graphite** carry 95 % of every screen. Cool **Steel** neutrals with a
faint sheen appear sparingly (instrument chrome, the logo tile, rules). One electric accent, **Beam cyan**,
marks inspection: the scan action, focus, the beam, live state. Severity colours (red, orange, amber,
steel, green) are reserved for findings and are never used decoratively. A **spectral** set exists only
inside diagnostic animations. Display type is **Archivo Expanded** (wide, engineered, stamped-on-the-
instrument), text is **Instrument Sans**, diagnostics are **Martian Mono**, used only for URLs, status
codes, selectors, timestamps and measurements. The mark is a stack of three strata cut by a fault, the
right side slipped by half a stratum: lines of a page, layers of rock, one break.

Why Beam cyan (#19DCEA light fill / #2EE6F3 dark): it is the only saturated hue band not already taken by
a severity meaning (red, orange, amber, green) and it is neither the purple nor the cobalt of generic SaaS.
It reads as light (phosphor, laser, scanner), which is exactly its job: the beam that inspects. Because a
bright cyan cannot carry text on paper, light mode pairs it with a deep teal ink (`accent-ink` #00687A,
5.5:1 on paper) for links and focus rings, and fills always carry graphite text.

## 5. Homepage narrative: five acts **[narrative still valid; visuals superseded by LIQUID_AURORA.md section 8]**

Structure: five acts, each one viewport-sized statement in display type, each with one scene. Scroll drives
scenes (GSAP ScrollTrigger, `scrub`), but **every act is complete as static, server-rendered HTML**: the
text, the scan form, the example report and the category list exist without JavaScript. Visual islands are
client components that enhance a reserved, fixed-size area (no layout shift).

Global rules for all acts:
- One headline per act, display type, left-aligned on an asymmetric grid (text in columns 1-7 of 12,
  scene in 5-12, overlapping is allowed). No centred walls of text. No mono eyebrow above headings: the
  act number is part of the scene's instrument chrome if it appears at all.
- Example content is always labelled "Example · fictional business" in the scene itself.
- Mobile (< 768 px): no pinning. Each act is a stacked headline + a short, non-pinned scene with a lower
  particle tier or a static SVG frame. Touch targets >= 44 px.
- Reduced motion: no scroll-scrubbed motion. Each scene renders its final, resolved frame (static), and
  the field renders one still frame (no drift, no waves).

### Act 1. Everything looks fine.
| | |
|---|---|
| On screen | Header (logo, 3-4 links, theme toggle, "Sign in"). Headline "Everything looks fine." at display-xl. Lede: what Nullora does in one sentence. **Scan form** (address field + "Crash-test my site" in Beam cyan) and one line of trust copy ("Free. Read-only: it never submits forms, logs in or buys."). The **Fault Field** fills the viewport behind/right of the text. |
| Moves | The field breathes: low-amplitude travelling waves across a tilted sheet of particles. A hairline fracture runs through it, aligned and invisible at rest. The cursor acts as a lens with spring inertia: near it, particles displace and the fracture opens a few pixels, its edges catching faint spectral colour. When the cursor leaves, the surface re-closes over ~1.2 s (heavy spring). |
| Scroll drives | 0 → 1 over the first viewport: the camera tilts slightly toward the surface and the waves calm (prepares Act 2). |
| Mobile | Field at tier S (<= 6 k particles), static camera, no cursor; a slow single wave passes every 6 s. Headline display-xl clamps to ~48 px. Form stacks; button full width, 52 px tall. |
| Honesty | No numbers, no logos, no fake social proof. The field shows no "findings" here. |

### Act 2. Until you look closer.
| | |
|---|---|
| On screen | Headline. One paragraph: a real browser visits like a customer, on a phone and a desktop. Pinned scene: the field seen closer, a **diagnostic beam** (a plane of Beam cyan light) sweeping across it. |
| Moves | Where the beam passes, hairline fractures appear in the surface. 3 fractures get DOM annotations (text, not canvas text) describing the *kinds* of fault Nullora finds, written as one example ("Example: 'Book now' leads to a missing page"; "Example: two different Saturday hours"; "Example: a cookie banner covers the button on phones"). |
| Scroll drives | Beam position 0 → 1 (scrub 0.6). Each annotation appears when the beam crosses its fracture, with a 220 ms clip reveal. |
| Mobile | No pin. A 4:5 still of the beamed surface (static SVG or tier-S canvas) with the three annotations as a list beneath. |

### Act 3. Nullora finds what others miss.
| | |
|---|---|
| On screen | Headline. The **eight categories** as a typographic index (large text rows with the custom category icon, one line of plain-language question each, e.g. "Links & buttons: does everything lead somewhere?"). No cards. Right: the scene. |
| Moves | The surface breaks along its fractures into fragments (particle clusters = pages of an example site); fragments separate in depth with an ease-in (break) then hold. Hovering/focusing a category row lights the fragments that category examines (e.g. Mobile → the phone-sized fragments). |
| Scroll drives | Break-apart progress 0 → 1; fragments drift apart slightly with scroll. |
| Mobile | No 3D break; the category index alone, with icons; a small static fragment illustration (SVG). |
| Honesty | Category descriptions come from `capabilities.ts`. Accessibility always carries "automated checks cover only part of the criteria". |

### Act 4. Know exactly what to fix.
| | |
|---|---|
| On screen | Headline. The **example report** (fictional business, labelled) as the real product UI built from `src/components/ui` primitives: score instrument, ranked findings with severity glyphs, Confirmed / Suspected / Not tested, one evidence screenshot frame with the highlighted region, "What a customer experiences" and "What to do". |
| Moves | Fragments **reconstruct** into order: particles condense into the rows of the ranked list (expo-out), the crack closes. Then the DOM report fades in over the particle rows (opacity only, 420 ms), and the canvas releases (stops rendering). |
| Scroll drives | Reconstruct progress 0 → 1. Afterwards the report is ordinary, interactive DOM (select a finding to see its evidence). |
| Mobile | No particles; the report component itself, compact. |
| Honesty | Never imply the example is a real customer. Score and findings match the example data exactly. |

### Act 5. Stay ahead of the next problem.
| | |
|---|---|
| On screen | Headline. Monitoring explained as a **seismograph timeline** of an example site: one trace per scheduled scan, flat while nothing changed, a single slip where something broke ("Example: the booking link started returning an error"). Then pricing teaser (from `PLANS` only; planned features marked "Planned") and the final scan form. |
| Moves | The trace draws left → right (stroke-dashoffset, linear) as the act enters; the slip is drawn as a fault offset with the critical colour and a faint spectral edge. The field returns, calm and whole, behind the final CTA. |
| Scroll drives | Trace progress 0 → 1 (scrub). |
| Mobile | Trace as static SVG, already drawn. |
| Honesty | Schedules and alert wording must match what exists: email alerts are **Planned** (see `PLANNED_FEATURES`); scheduled scans exist per plan. |

## 6. The Fault Field (hero visual) **[superseded: replaced by the particle sculpture on the Stage]**

A WebGL scene in vanilla three.js with custom GLSL (no React Three Fiber). Client island, lazy-loaded after
first paint (dynamic import when the hero is in view and the main thread is idle). The hero is fully usable
before and without it.

**Geometry.** A tilted surface (a gently curved sheet, like paper or a terrain patch seen at ~28° from the
horizontal) sampled as a jittered grid of points arranged along *strata lines*: rows of particles, slightly
denser along each row than between rows, so at a distance the surface reads as fine horizontal lines (the
same strata as the mark). One **fault curve** (a smooth spline) crosses the surface diagonally. Each particle
stores: rest position, side of the fault (-1 / +1), distance to the fault, random seed, row index.

**Rendering.** `THREE.Points` with a custom `ShaderMaterial`. Vertex shader computes all motion from
uniforms (no per-frame CPU work on particles). Point sprites: short dashes oriented along the strata
(rotate in fragment shader via `gl_PointCoord`), 1-2.5 px, ink colour at 45-80 % opacity on paper;
paper-white at 55-85 % on graphite. Fault-edge particles (distance < threshold) get a spectral tint whose
hue depends on displacement (dispersion), max 35 % saturation, only while the fault is open.

**Uniforms (contract for the WebGL engineer):**
`uTime`, `uPointer` (vec2, world-space, spring-smoothed on CPU), `uPointerStrength` (0-1, spring), `uWave`
(amplitude), `uOpen` (fault opening 0-1), `uBreak` (fragmentation 0-1), `uReform` (reconstruction 0-1),
`uScan` (scanning state 0-1), `uBeam` (beam position 0-1), `uScroll` (0-1), `uInk`, `uPaper`, `uBeamColor`
(from CSS variables, re-read on theme change), `uPixelRatio`.

**Behaviours.**
1. *Breathing*: two travelling sine waves across rows (periods ~9 s and ~14 s, amplitude 0.6 % of surface
   height). Disabled under reduced motion.
2. *Cursor lens*: CPU spring (preset `gentle`: stiffness 170, damping 26) smooths the pointer; the shader
   displaces particles away from the pointer within a radius (repulsion), and particles near the fault
   *across* the fault in opposite directions (the fault opens locally: `uOpen` local term). The lens
   strength itself is a spring (`heavy`: stiffness 60, damping 18), so the surface keeps moving briefly
   after the pointer stops and re-closes in ~1.2 s.
3. *Travelling waves on events*: `pulse(origin)` sends a ring wave (speed 0.6 surface widths/s, 1.4 s decay).
   Used for input focus and form submit.
4. *Break apart*: `uBreak` 0 → 1 separates the surface into fragments (Voronoi cells precomputed on CPU,
   cell id per particle); each cell translates along its normal and slightly rotates; easing `fracture`
   (expo-in) for the break, then a 600 ms hold.
5. *Reconstruct*: `uReform` 0 → 1 moves particles from fragment positions to a target layout supplied as a
   second position attribute (e.g. rows of the ranked list), easing `reconstruct` (expo-out), and closes the
   fault. Must be seamless: no pop between attributes.
6. *Scroll response*: `uScroll` tilts the camera 28° → 18° and lowers wave amplitude.
7. *Scanning state*: see section 7.

**Tiers and budgets** (choose at start from `navigator.hardwareConcurrency`, `deviceMemory`, viewport width
and a 30-frame warm-up measurement; drop a tier if the median frame exceeds 20 ms):

| Tier | Particles | DPR cap | Used for |
|---|---|---|---|
| XL | 60 000 | 2 | desktop, >= 8 cores, wide viewport |
| L | 32 000 | 1.75 | default desktop |
| M | 14 000 | 1.5 | small laptops, tablets |
| S | 6 000 | 1.25 | phones; reduced pointer behaviours |
| Static | 0 | - | WebGL unavailable, context lost, Save-Data, reduced motion: a server-rendered SVG still of the surface (strata lines + closed fault) |

Lifecycle: render only while in view (IntersectionObserver) and the document is visible
(`visibilitychange`); pause on `blur` of the tab; dispose geometry, material, textures and renderer on
unmount; handle `webglcontextlost` by swapping to the static still. Fixed-size container (aspect-ratio or
explicit height) reserved in SSR markup so nothing shifts when the canvas mounts. The canvas is
`aria-hidden="true"`; the meaning is in the text.

## 7. The scan experience (storyboard) **[honesty rules binding; visuals superseded by LIQUID_AURORA.md section 9]**

The scan form posts to `POST /api/scan {url}`; the visitor lands on `/r/[token]`, which polls
`GET /api/r/[token]/status`. Every visual change below is driven by a real field of that response; when a
field is missing the visual stays in an honest indeterminate state. **No timers that pretend progress.**

| Step | Trigger (real data) | What the visitor sees |
|---|---|---|
| 1. Input reaction | focus / typing | The input's bottom rule becomes a Beam line; the field sends one soft pulse from the input's position. Validation errors in plain words beneath the field (`role="alert"`). |
| 2. Submit | click / Enter | Primary button press: fault slip micro-interaction; label "Starting…" with spinner. On 400/403/429 the error message from the API is shown verbatim (it is written for visitors); 429 shows when to retry from `Retry-After`. |
| 3. Field reorganises | `200 {token}` | Navigation to `/r/[token]` (View Transition where supported: the field morphs; otherwise a plain navigation). The surface flattens and pulls back, waves stop: "scanning" mode (`uScan` 0 → 1, 900 ms). |
| 4. Structure emerges | `status: queued` / `phase: queued, preflight` | Caption from `progress.message`. A single node (the site's address, in mono) at the centre. While queued, an indeterminate beam sweeps slowly (clearly a "waiting" loop, labelled "Waiting for a scanner"). |
| 5. Beams sweep | `phase: crawling` | Diagnostic beams sweep across the structure. The sweep is a loop that signals activity, never a fake percentage. `currentUrl` is shown in mono, truncated. |
| 6. Pages light up | each `events[]` item with `kind: 'page'`, and `pagesVisited / pagesPlanned` | Each new page event adds a node/fragment and lights it (220 ms). The counter "3 of 5 pages" uses `AnimatedNumber` with the numeric spring (no overshoot). If `pagesPlanned` is 0 or missing, show "pages visited: N" only. |
| 7. Findings appear | `kind: 'finding'` / `'warning'` events | A finding event makes a hairline fracture appear on the current node (critical colour core, faint spectral edge) and its `text` enters the live log (rendered as text, never HTML). Warnings appear in the medium tone without a fracture. |
| 8. Checking links, analysing | `phase: checking_links, analyzing, saving` | Phase captions change; the structure stops growing; the beam narrows. `percent` drives a thin determinate rule only because the engine guarantees it is monotonic; it is never smoothed past the real value. |
| 9. Resolve into the report | `status: done` (score, stats) | Fragments reconstruct into ranked order (`uReform`), then the report DOM replaces the canvas. The score instrument settles to the real score. |
| Failure | `status: failed` / `error` | The structure stays as it is; the beam stops; plain-language error and a retry action. No dramatic break animation for our own failures. |

Accessibility: an `aria-live="polite"` region announces phase changes and new findings (throttled to one
announcement per 3 s); the visual canvas is `aria-hidden`. Reduced motion: no sweeps; nodes appear without
animation; the log and counters update as text.

## 8. The app and the report workspace

Calm, dense, precise. The marketing site is the theatre; the app is the instrument.

- No particles, no beams, no scroll scenes. The fracture motif appears **only as meaning**: severity glyphs
  (amplitude bars), the crack in a broken step of a journey trace, the slip in a history line where a score
  changed between scans, the dashed outline of something not tested.
- Paper and graphite surfaces with hairline separators; panels are used for real containers (a table, an
  evidence frame), not for every group. Hierarchy through alignment, type weight and rules.
- Type: Instrument Sans at the dense scale (13-14 px body), Archivo Expanded only for page titles, the score
  numeral and large stats. Martian Mono for URLs, selectors, HTTP statuses, timestamps, measurements.
- Motion is feedback only: 80-220 ms, no decorative loops. Live scan activity and skeletons are the only
  repeating animations.
- Evidence is the hero: screenshots in a neutral frame with the highlighted region outlined in the critical
  colour (2 px), captions in mono. Scanned text is quoted as text.
- Beam cyan is used for the one primary action per view, focus, selection and "live" indicators. Never for
  severity.

## 9. Voice

Short declarative headlines, one idea each ("Everything looks fine." "Until you look closer."). Body copy
says what a customer experiences, then what to do. No exclamation marks, no invented figures, no
"AI-powered". Certainty words are exact: confirmed, suspected, not tested.
