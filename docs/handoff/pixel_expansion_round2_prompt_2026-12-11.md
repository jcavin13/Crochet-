# Pixel crochet hand-off: review results and round 2

Your hand-off was applied to a scratch copy of the repository and reviewed by two independent
reviewers. It has not been merged. This note says what held up, what did not, and what to do next.
The original brief still applies in full, including its hard rules and report format.

## What held up

- All six registration diffs apply (two only with `git apply --recount`; see C7), the build and
  typecheck pass, 241 presets match, and the full suite passes: 5,536 tests, no regressions.
- No hard rule was broken: no edits to the parser, compiler, flatness, simulation, chart layout,
  existing generators or presets; no new dependency; `core/pixel` has no React or DOM.
- Rectangular tapestry, corner-to-corner, rectangular filet and round filet (seam at 0) rebuild
  their picture exactly from the compiled graph: 0 wrong cells in about 170,000.
- Image aspect compensation and polar resampling are correct.
- All 14 examples compile cleanly and regenerate exactly from their grid JSON.
- In the editor, round-grid touch mapping is exact, undo groups a stroke, image import gives a
  recognisable picture, and saved designs open as pattern text everywhere.

## A. Correctness defects (fix all of these first)

Each has a reproduction. For each, add a test that fails before your fix and passes after.

**A1. "Flat by construction" is false.** Compiling the written pattern and running the app's
flatness check (v0.4.4), where a pass means no round is flagged as cupping or ruffling:

- Round filet over a wide sweep: 4,808 of 5,720 grids pass (84.1%). hdc without a rim: 74.0%.
- In the range the editor can reach (dc; starting sectors 6, 8, 12; rings 4 to 14): 3,008 of
  3,168 pass (94.9%). The default (6 starting sectors) fails at rings 13 and 14 on every gauge.
- Reproductions: worsted, dc, 6 starting sectors, 14 rings, even rings filled → Rnd 13 cups
  (e = −0.113). hdc, 6 starting sectors, 3 rings, all filled → Rnd 3 cups (−0.153). dc, 8 starting
  sectors, 5 rings, alternate rings filled → Rnd 5 cups (−0.205).
- Solid rounds with a non-default start also fail (sc, 5 starting stitches → Rnd 1 cups, −0.162),
  and the planner's "at most double" clamp means it cannot recover.
- Your own test stops at 12 rings, just short of the failures.

Required: the planner must either produce a plan that passes for every setting the editor and
generators can reach, or refuse the setting with a reason the editor shows. Then state the
measured pass rate over a stated sweep, and include the sweep script. Remove "by construction"
unless you prove it. Rounds that pass only with chains pulled taut must be counted separately and
must not sit under an "OK" badge. Do not change the flatness rule.

**A2. dc relief loses a cell in every row or round.** The counting turning chain replaces the
first cell, so its stitch kind is never written. Rect: 358 wrong cells in 24,913; a 5×1 grid of
back-post stitches gives "Row 2 col 5: want dc:bp, got dc". Round: 184 wrong in 30,624. Two of
your shipped examples are affected (`round-relief-ribbed-wheel`: 5 cells; `round-relief-bobble-rosette`:
2 cells). Your relief test uses `some()`, so it cannot see this.

**A3. The relief writer emits text that does not compile.** Rect relief: 9 of 72 dc grids, 34 of
144 sc grids and 14 of 72 hdc grids fail. Two causes: (a) a range label for even rows written
before the odd range ("Rows 2-8 (even)" then "Rows 3-7 (odd)") gives `E_AFTER_FASTEN_OFF`, for
example 3 wide × 7 high, all front-post, hdc; (b) a grid 1 cell wide gives `E_NO_CHAIN` on the
setup row. Fix both in your writer; do not change the compiler or `blanket/write.ts`.

**A4. Moving the seam scrambles the picture.** `rotatedRing` rounds the seam shift separately for
each ring, so rings rotate by different amounts. Round filet with the seam at 1: 210 of 2,498
cells land at least one cell off; maximum error 1.67 cells. The editor's "Move join seam" button
sets this. The seam test only checks that the result compiles.

**A5. Turned-round tapestry is off by one stitch from Rnd 2.** With even rounds written in the
order `[c0, cN−1, …, c1]`, the second stitch of "2 sc in same st" lands on the far side of the
join. Establish registration for turned and unturned rounds with a test that rebuilds the picture
from the compiled graph by stitch position, not only by colour count.

**A6. Back-loop and front-loop cells are not swapped on wrong-side rows**, so the texture
alternates sides row by row. Front and back post are already swapped correctly.

**A7. Post or loop stitches painted on ring 1 of a round relief piece silently become plain.**
Either write them or tell the user.

## B. Checks that give the wrong crochet answer

**B1. The checks do not know how the yarn is handled.** Ends are counted as 2 per colour island
for every technique, so a carried-tapestry chevron reports "About 404 yarn ends"; carried tapestry
has about 2 per colour. The float warning fires on carried tapestry and advises carrying the yarn.
Add a yarn-handling setting (carried, separate bobbins, floated) and make ends, floats and the
carried-colour limit depend on it. Give yardage per colour.

**B2. The "OK" badge counts only warnings**, and `MANY_ENDS`, `ISOLATED_CELLS` and
`NARROW_FEATURE` are informational, so a design the checker dislikes shows "OK". Decide which
findings are real problems for each technique and make the badge reflect them.

**B3. The principles document and the check disagree** on the carried-colour limit (document: 3
is noticeably stiff; check: warns above 3).

## C. Tests and report

**C1.** Replace the tests that cannot fail: the aspect test (its metric is 0.064 with and without
compensation), the chart UK-terms test (the branch never runs for seed 1), and the count-only
tests for C2C, filet, round tapestry, round relief, the seam and the polar mapping. The standard:
rebuild the picture from the compiled graph, cell by cell, and compare it with the grid.

**C2.** Add a golden-hash test for the generators, as the existing generators have.

**C3.** The report's generator names do not match the code. The "120/120, 1,059/1,059 rounds"
stress script was not in the hand-off, so that figure is unverified: include every script behind
a number.

**C4.** Constants: 0.65 and 2.75 are labelled "derived" but your stated derivations give 0.5 and
2.70. List every constant, including the ones the report left out (the selection penalty, the
split heuristics, the 12/16 floors, the 1.2/1.4 fallback widths, the round dither factor 0.5), and
label each derived, assumed or tuned, honestly.

**C5.** Nine of the 14 examples are built from a seed at run time. Freeze them: the app's examples
must load from the stored grid or text, so a generator change cannot move them.

**C6.** The blocking appendix says loops rooted in another round are placed by straight
interpolation; the code places them on a rise arc (`app/src/core/sim/embedding.ts`). Correct or
withdraw that part.

**C7.** Two diffs in `CHANGES.md` (`icons.tsx`, `App.tsx`) have wrong hunk counts. Generate diffs
with `git diff`, do not hand-edit them.

## D. Design quality

**D1. About half the examples and many seeds are weak as designs:** one-cell checkerboards that
read as noise, filet diagonals that touch only at corners, random-looking scatter, blobs that do
not read as their title, and plain solid discs. Three of the six round examples fail your own
seam check, though the editor has a button that fixes it. Requirements:

- the generators reject a design that fails stated quality rules (minimum line width of 2 cells
  unless the motif is deliberately 1 wide and connected edge to edge; no cell connected only by
  corners in filet; a share of isolated cells below a stated limit; the seam in background);
- every example passes the checker with nothing flagged, and reads as its title;
- add what is missing: a round colour-by-ring design, an unturned round tapestry with a lean
  remedy, one larger picture (at least 40 cells wide), and one silhouette built from primitives.

Render a contact sheet of every example and 20 seeds per generator, look at it, and include it.

**D2. Filet cell shape.** The document says a filled 3-stitch mesh is 1.58 times as wide as it
is tall and that filled runs are 58% wider than open ones, and the chart's "true aspect" view and
the image import both use those figures. In fabric, open and filled meshes in one row share a
pitch, and filet meshes are conventionally near square. These numbers come only from nominal
stitch parameters. Rework the model so open and filled cells in a row have one width, say what the
aspect then is and why, and mark it unverified.

**D3. Lean.** Say that turned rounds show alternate sides of the stitch. Add pre-shifting the
chart against the lean as a remedy that needs no notation change, with the lean per round as a
labelled assumption. State where a colour change is made (on the last pull-through of the stitch
before) in the principles and in each tapestry pattern's notes.

## E. Editor

1. **Pattern terms.** Patterns are always written in US terms although the writers document a
   `terms` option. Add the "Pattern written in" switch the other designers have.
2. **Symmetry.** Offer only the folds that divide every ring of the current grid, or change the
   grid to fit the chosen fold. Today 8-fold on a 42-stitch ring paints unevenly spaced cells
   with no warning. Do not default to 6-fold with mirror on a new grid without showing it clearly.
3. **Zoom and pan** on the painting canvas. A 40×40 grid has 8 px cells on a phone. Interpolate
   drags so a fast stroke does not skip cells.
4. **Changing technique must convert the picture**, not clear it. "Surprise me" must keep the
   user's size.
5. **Reopening.** A saved pixel design cannot be reopened in the pixel editor. Store the design
   state with the saved text, as the doily designer does (`settings: {designer, state}`), without
   breaking the rule that the text is what is saved.
6. **Palette.** Allow editing, adding and naming colours; today it only switches presets.
7. **Layout and wording.** One row of tabs before the first control; real undo/redo icons;
   touch targets at least 44 px; no hard-coded colours (dark mode); remove coding words and
   shorthand from the screen ("Pattern compile: Valid", "grid JSON", ".cro", "1/6 rep",
   "Rot + Mirror", "nominal", "Stitch-lean remedy", "Clean 1-cell noise", matrix labels such as
   "Rectangular × Colour"). Follow `app/src/features/README.md`.
8. **Written pattern readability.** Write increases as "2 sc in next st", not "sc in same st"
   twice; compress repeats fully; give filet rows in blocks and spaces as well as stitch counts.
9. **A row-by-row counting view:** for each row or round, the colour runs or the blocks and
   spaces, in working direction. This is how these techniques are followed, and it needs no
   notation change.
10. **Chart numbering.** The grid chart's row numbers must match the written pattern's for relief
    and corner-to-corner.

## F. Not for this round

Do not start on: a grid tab in the existing Chart page, any notation extension, split single
crochet, the hoop round, or anything in the simulation. They stay as proposals.

## What to hand back

The same format as before: new files at their paths, `CHANGES.md` made with `git diff`,
`REPORT.md`. In the report, answer every item above by its label (A1 … E10) with: fixed / partly /
not done, the test that covers it, and the number before and after where one applies. Include
every script you used to produce a number. Work in the order A, B, C, D, E; a hand-off that
finishes A to C properly is worth more than one that touches everything.
