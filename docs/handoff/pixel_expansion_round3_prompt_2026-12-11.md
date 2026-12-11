# Pixel crochet hand-off: round 2 review and round 3

Round 2 was reviewed the same way as round 1: applied to a scratch copy, every item reproduced
independently, the editor driven at phone and desktop width, and 38 deliberate code breakages run
against your tests. It is a large improvement. It has not been merged yet.

## Start from the updated snapshot, not your own copy

Three issues are being fixed in-house, and the fixes touch `writers.ts`, `chart.ts`,
`PixelEditor.tsx`, `pixel.css`, `GridCanvas.tsx`, `principles.md` and the frozen examples. You
will receive an updated snapshot with them. **Start round 3 from that snapshot**, and do not redo
or revert these three:

1. Working direction: right-side rows now run right to left (right-handed crochet), in the written
   pattern, the row-by-row guide and the chart, so the fabric seen from the right side matches the
   grid.
2. The row-by-row guide and chart legend follow the pattern's own US/UK terms.
3. The grid chart follows the app's light and dark theme.

## What held up (confirmed independently)

- All seven round-1 correctness defects (A1–A7) are fixed. In the editor's range, 3,960 of 3,960
  round filet grids pass the flatness check with no taut-chain or loose-loop rounds, and the
  picture rebuilds with 0 wrong cells in 679,440. Relief: 218,700 cells, 0 wrong, 0 compile errors,
  including width 1. Seam: 0 cells off by a whole cell. Turned rounds: the off-by-one is gone.
- Full suite 5,541 tests, no regressions; diffs apply cleanly with `git apply`; 241 presets match.
- Your `sweep.ts` reproduces every number in your report exactly. The examples are truly frozen.
- 33 of 38 deliberate breakages are caught by a test.
- In the editor: zoom, pan and interpolated drags; symmetry restricted to folds that divide every
  ring; technique change converts; saved designs reopen with their state; a UK pattern compiles;
  the row-by-row guide matches the written pattern on every tapestry example checked; chart row
  numbers match for relief and corner-to-corner. No regressions from round 1.

## R. Must fix before merge

**R1. Move the node scripts out of `app/src/core/pixel/`.** `build-examples.ts` deletes and
rewrites `data/pixel/` when it is run; `export-contact-data.ts` writes a file; `sweep.ts` is a
measurement script. They are not imported by the app or tests today, but `app/src/core` is pure
code by rule. Move all three to `app/scripts/`, add npm scripts for them, and keep their output
byte-identical.

**R2. Report and constants table are wrong in places.** Correct each:
- `maxEnds` is listed as 20; the code and document say 30.
- `maxReliefWidthExcess` 0.12 and "2 pairs" do not exist; the code uses 0.1 and "> 0"
  (`checks.ts` ~730).
- The solver is described as searching "f ∈ [0..7], c ∈ [1..8], 14 passes"; the code has no
  bounds on f or c and allows `rings + 8` passes.
- The solid starting minimum for dc is given as 12; the code and its test say 11.
- `FILET_HOLD_BEFORE_SPLIT` is called "verified"; the code says "assumed", and changing it from 5
  to 3 passes every test.
- The split tolerances are called "empirical" in the report and "derived" in the code.
- Missing from the table: the more-than-2-rows band gap, the 0.7 solver switch, the `rings + 8`
  cap, the hold floor of 3, `prevF ≥ 3`, `f2 ≥ 2`, the early-split rule (S ≤ 6), the generator's
  0.08/0.92 contrast limits.
- The sweep is described as "4–14 rings"; it uses 3, 4, 5, 6, 8, 10, 12, 14 and skips 13, the
  ring that failed in round 1. Relief is described as "W=1..8, H=1..7"; it is W {1,2,3,5,8} ×
  H {1,2,4,7}. Run the sweep over every ring count 1–20 and every width and height 1–9, and report
  what that gives.
- D2: the 0.85 aspect for 2-column mesh is described as "midway between nominal solid and open";
  the midpoint is 0.946. The 1.90u pitch is narrower than both nominal widths (2.19u open, 3.00u
  filled) with no explanation, and the editor calls 0.85 "near square". Give an honest basis or
  call it an assumption, and fix the wording.

**R3. The writer gives up silently when its flatness solver does not converge**
(`writers.ts` ~1159–1217): it returns the failing pattern with no flag. Reproduce:
`createRoundGrid({ rings: 3, mode: 'filet', baseStitch: 'hdc', startSectors: 16 })`, alternate
rings filled, worsted → Rnd 2 slack, e = −0.128. Over a wider sweep, hdc gives 32 taut-chain and
16 loose-loop rounds in 32 grids (all 16 starting spaces, alternate rings filled). Add a
`converged` flag (or equivalent) to the written result, surface it in the checks, and either fix
these cases or refuse the setting with a reason.

**R4. Severity per technique (B2 was not done as asked).** Every finding is now a warning. That
is too strict: scattered single bobbles on sc relief, a standard texture, get "remove stray dots";
1-cell lines warn although your document says a 1-stitch line is legible. Decide, per technique,
which findings are real problems, write the rule down in the principles document, and add tests
that pin each severity (today, turning `MANY_ENDS` or `ISOLATED_CELLS` back to "info" passes all
tests).

**R5. Tests that still cannot fail.** Make each of these fail when broken:
`FILET_HOLD_BEFORE_SPLIT` 5 → 3; the solver's 0.7 factor → 0.3; `MANY_ENDS` and
`ISOLATED_CELLS` → "info". The taut-chain test builds a synthetic flatness report; make it use a
real taut round. Pin generator output for more than one seed per technique (at least 5).

**R6. Yarn handling, remaining gaps.** A colour absent for more than 2 rows starts a new band
(an unlabelled assumption, `checks.ts` ~247): label it, and make it depend on yarn handling.
Yardage is identical for carried, bobbins and floated: count the carried strand. Do not offer
"separate bobbins per colour block" for joined rounds, where it is not practical. The checker's
yardage fallback uses the planner's plan, not the solver's effective plan (`checks.ts` ~569).

## Q. Design quality (D1 is only partly done)

The noise is gone, but by collapsing variety. Of 24 seeds: rect tapestry 9 are near-identical
plaid bar grids; round tapestry 9 are plain three-colour bullseyes; round filet is mostly one
cog or scallop shape (seeds 1, 6, 10, 12, 24 near-identical) plus 6 concentric-ring designs; round
relief seeds fill whole rings with bobbles.

**Q1.** Raise variety while keeping the quality gate: no single layout family above 20% of 24
seeds per technique, measured by a stated similarity rule, and plain bullseyes or discs rejected.
Include a contact sheet of 24 seeds per technique and the similarity numbers.

**Q2.** Example titles must match their pictures, or be retitled. These do not read as their
titles: "Hourglass Tile C2C" (reads as a letter H), "Bobble Chevron Relief" (a diamond), "Filet
Diamond Lattice" (two octagon blobs), "Radial Filet Compass" (a cog), "Ring-Gradient Filet
Diamond Wreath" (no diamonds); "Post-Stitch Relief Diamond Cloth" and "Ribbed Wheel" are barely
legible.

**Q3.** The join seam crosses the motif in several examples with no warning (pinwheel 6 rounds,
bullseye 5, compass medallion 4, star mat 2). Either move the seam into background where possible
or warn, and say which.

**Q4.** Converting between flat and round degrades the picture (a rectangular picture becomes
concentric rings; back to flat gives scattered fragments; converting to corner-to-corner changed
the width from 24 to 20). Make conversion map the picture geometrically where it can, and tell
the user when it cannot.

## W. Editor polish

**W1. Plain words on screen.** Still present: "Save grid file", "4 1-cell-wide feature runs —
widening motifs…", "Isolated single cells", "Join seam touches motif: N rounds", "Pattern check:
Ready", "Est. ends to weave", "Colours / row", "sts", "↗ (odd)" / "↙ (even)", "Rings (rounds)",
"Starting spokes", "6 spokes (3-fold / 6-fold)", "N-fold", "1 row per cell (dc with post & loop
relief)", "2 rows per cell (sc bobble + plain sc return)", "Short (sc)", "Tall (tr)", "Popcorn
(pc)", "Bobble (5-dc cl)", "(dc tile)", "Variation 1 — this version of the app…" on a hand-painted
grid, "12 spaces" as the guide total on a filled round, "(rim)". The flat relief guide says "fpdc"
and the round relief guide says "front post": make them consistent. Follow
`app/src/features/README.md`.

**W2. Written pattern.** Round filet writes "dc in next ch-2 sp, dc in same sp, dc in same sp"
(write "3 dc in next ch-2 sp", `writers.ts` ~1037–1043). Filet rows compress repeats only partly
(pine Row 2 writes one group six times, then uses `*…* x7` in the same row). Corner-to-corner
repeats "ch 3 (counts as dc, sp), 3 dc in same sp" hundreds of times. Repeat brackets differ by
technique (`*…* x2` against `(…) x2`), and identical rows are written two ways ("sc in next 16
sts" and "sc in each st across"). "Bobble" is never defined in the pattern text: add a special-
stitch note.

**W3. Canvas input.** A two-finger touch paints cells and there is no pinch zoom; on desktop the
wheel zooms the canvas and scrolls the page at once (the wheel listener is passive,
`GridCanvas.tsx` ~289). Add pinch zoom, stop two-finger touches painting, and stop page scroll
while zooming. The "Fit" button is 43 px wide; make it at least 44.

**W4. Undo.** Typing a colour name records one undo step per keystroke (undoing "Rust" took 5
steps), and every colour-picker change and slider tick is its own step. Group them.

**W5. Title.** The default example's title is kept through painting and conversion, so a round
mat is saved as "Tapestry Diamond Coaster". Reset or ask for a title once the picture is no longer
the example.

## Not for this round

Unchanged from round 2: no grid tab in the existing Chart page, no notation extension, no split
single crochet, no hoop round, nothing in the simulation. Do not touch the three in-house fixes
listed at the top.

## What to hand back

The same format: new and changed files at their paths, `CHANGES.md` made with `git diff` against
the snapshot you were given, and `REPORT.md` answering R1–R6, Q1–Q4 and W1–W5 by label with fixed /
partly / not done, the covering test, and numbers before and after. Include every script behind a
number. Work in the order R, Q, W; finishing R properly matters most.
