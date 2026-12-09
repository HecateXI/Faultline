# Faultline design system

**Character.** A precise diagnostic instrument: calm, dense, exact. Think seismograph paper and lab
equipment, not "AI SaaS". Monochrome ink-on-paper surfaces; colour is reserved for meaning (severity,
pass, links). Quality reference points: Linear, Stripe, Vercel, Apple — for rigour, not for imitation.

**The mark.** A level trace that slips at a fault (`src/components/brand/logo.tsx`). The same motif — a
horizontal line with a single offset step — may be used as a divider or progress trace. Nothing else is
decorative.

## Principles
1. Evidence first: screenshots, URLs and quoted text are the heroes; chrome recedes.
2. One accent. `accent` (cobalt) is for links, focus rings, selection and the single primary action on
   marketing pages. Primary buttons in the app are ink (`bg-inverse`).
3. Severity is never colour alone: always colour + glyph/shape + word (`SeverityBadge`).
4. "Suspected" and "not tested" use dashed outlines / hollow marks; "confirmed" uses solid marks.
5. Density with air: 14px base, 13px tables, generous line-height, tight headings. No wasted hero space
   inside the app; marketing pages may breathe but every section must carry information.
6. Hairlines over shadows. 1px `border-line` separates; shadows only for overlays (dialogs, popovers).
7. Motion is feedback, 120–260ms, `ease-out-quint`; honour `prefers-reduced-motion`. No looping
   decoration except skeleton shimmer and live-scan activity.

## Do not
Gradients as decoration, glows, purple, glassmorphism (a subtle `backdrop-blur` is allowed only on the
sticky top bar and command palette), pill-shaped everything, oversized rounded cards, emoji as icons,
stock/AI illustrations, centered walls of text, fake logos/testimonials/statistics, drop shadows on cards.

## Tokens (Tailwind utilities, defined in `globals.css`)
- Surfaces: `bg-bg` (page), `bg-surface` (panels), `bg-surface-2` (hover/subtle), `bg-surface-3`.
- Lines: `border-line`, `border-line-strong`. Text: `text-ink`, `text-ink-2` (secondary), `text-ink-3` (meta).
- Inverse: `bg-inverse text-inverse-ink`. Accent: `text-accent-ink`, `bg-accent`, `bg-accent-soft`.
- Semantic (each has `-soft` background and `-ink` text): `critical`, `high`, `medium`, `low`, `pass`,
  plus `untested`. Example: `bg-critical-soft text-critical-ink`.
- Type sizes: `text-2xs` 11, `text-xs` 12, `text-sm` 13, `text-base` 14, `text-md` 16, `text-lg` 20,
  `text-xl` 24, `text-2xl` 32, `text-3xl` 44, `text-4xl` 60. Headings: weight 600, negative tracking.
  `.display` for marketing headlines, `.eyebrow` for mono uppercase labels, `.mono` for URLs, selectors,
  status codes and metrics, `.tabular` for numbers in columns.
- Radius: `rounded-xs` 3, `rounded-sm` 5, `rounded-md` 7 (controls), `rounded-lg` 10 (panels),
  `rounded-xl` 14 (dialogs). Never `rounded-full` on rectangles other than dots/avatars.
- Spacing rhythm: 4px grid. Panel padding 16px (`p-4`), page gutters 24px desktop / 16px mobile, section
  gaps 24px in app, 96–128px between marketing sections. Max content width 1200px (app pages 1280px).
- Animations: `animate-fade-in`, `animate-rise`, `animate-shimmer`, `.skeleton`, `.paper-grid`.

## Primitives (`src/components/ui`)
`Button`, `ButtonLink`, `buttonClass` (variants primary|accent|secondary|ghost|danger; sizes sm|md|lg) ·
`Input`, `Textarea`, `Select`, `Field` · `Badge`, `SeverityBadge`, `SeverityGlyph`, `ConfidenceBadge`,
`CheckStatusBadge` · `Panel`, `PanelHeader`, `PageHeader`, `EmptyState`, `Skeleton`, `Kbd`, `Callout` ·
`ScoreDial`, `Sparkline`, `scoreTone`, `scoreWord` · `Logo`, `LogoMark` · `ThemeToggle`.
Tables use the `.tbl` class. Add new shared primitives only if genuinely reusable; otherwise keep
components inside your module folder.

## Patterns
- **Page**: `PageHeader` (title, one-line description, actions right) then panels on a 12-col grid.
- **Stat tile**: eyebrow label, large tabular number (`text-xl`/`text-2xl`, weight 600), one line of
  context beneath (delta or "of N"). No icons-in-circles. Hairline dividers between tiles in one panel
  rather than separate floating cards.
- **Issue row**: severity glyph · title (ink, medium weight) · mono page path (ink-3) · confidence ·
  first seen · chevron. Whole row is the click target; keyboard focusable.
- **Evidence card**: caption row (kind, viewport, page URL in mono) above the artefact; screenshots sit
  in a `bg-surface-2` frame with a 1px border, highlight rectangle drawn in `critical` with 2px stroke.
- **Empty state**: says what will appear here and offers exactly one next action.
- **Loading**: skeletons that match final layout; never spinners for page loads.
- **Forms**: label above control, hint below, errors in `critical-ink` with `role="alert"`.
- **Dark mode**: every screen must be checked in both themes (`data-theme` on `<html>`).
- **Accessibility**: visible focus (already global), semantic landmarks, `aria-label` on icon buttons,
  contrast ≥ 4.5:1 for text, full keyboard operation, hit targets ≥ 32px in app, ≥ 44px on mobile.

## Data visualisation
Hand-rolled SVG. Categorical colour is avoided: series are ink/ink-3, and semantic colours carry status
only. Score history = line with point markers, gaps for missing scans (never interpolate through missing
data), y-axis 0–100 with 3 gridlines (`--grid-line`), axis labels in `text-2xs text-ink-3 mono`. Category
scores = horizontal bars with the number at the end; untested categories render a dashed empty track with
"not tested". Always include a text alternative (`role="img"` + `aria-label`, or a visually hidden table).

## Voice
Plain language for non-technical owners. Say what a customer experiences ("Visitors on phones cannot tap
'Book now' — a cookie banner covers it"), then what to do. No jargon without explanation, no alarmism,
no exclamation marks. Be exact about certainty: "confirmed", "suspected", "not tested".
