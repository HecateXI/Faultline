# Scanner accuracy notes (manual observations)

Input for the engine accuracy work and the end-to-end audit. Each entry: what was scanned, what was planted,
what the scanner reported.

## 2026-12-10 — fictional "Harbour Lane Dental" test site (local, port 4190, 5 pages, free-scan limits)

Planted and **found** (all correct, confirmed): cookie banner covering "Book appointment" on phones (critical);
"Services" menu link to a 404 (high, 4 pages); broken "Our team" image (high); low-contrast text (medium);
small tap targets on phones (low); copyright 2019 (low, suspected). Score 59. Zero non-GET requests reached the
site (passive behaviour confirmed).

Planted and **not reported**:
1. **Phone number differs by two transposed digits**: footer on every page says `020 7946 0123`, the contact page
   body says `020 7946 0132`. A careful auditor would flag this (suspected, "numbers differ by two digits,
   likely a typo"). The consistency detector should catch this case; add a regression test.
2. **"First check-up from £45" (home) vs "First check-up £55" (prices page).** Not flagging this is defensible
   because "from" prices are excluded on purpose to avoid false positives. Consider a suspected finding only when
   the "from" price is lower than every listed price for the same label *and* the labels match exactly, worded
   as "the home page says from £45; the prices page lists £55", never as an error. Founder decision for the audit.
