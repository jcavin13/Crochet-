# Edging and insertion designer — design note

Status: **first version built** 2026-12-09 (issue N5): `app/src/core/edging/`, `app/src/features/edging/`
(route `#/edging`, nav entry "Edgings"); **round 2** 2026-12-10 (corpus vocabulary, mitred frames,
crosswise edgings); **round 3** 2026-12-11 (knot and roll stitches, fitted arch heading, crosswise shapes,
insertion and corners); **round 4** 2026-12-11 (ring band, two-row fan travel); **round 5** 2026-12-12
(generator 2: frames that turn and close). The original proposal (2026-12-06) follows the "As built" sections.

## Round 5 (2026-12-12): generator 2

The blocked view (round 11, `docs/feedback/2026-12-12-blocked-round11.jpg`) found three faults of the
generator. Decision 55 holds: everything live keeps its text. The fixes are behind a **generator version**
(`EdgingSpec.gen`. Absent means 1, frozen; `GEN_LATEST = 2`), and generator 2 changes only frames. Every other
design writes the same text under both. Contact sheet: `docs/feedback/2026-12-12-edging-round5.jpg`.

**Mitred frames (`frame.ts` `frameHeading`, `generate.ts`).** In generator 1 Row 1 had no corner increase, so the
foundation and Row 1 were a straight strip bent round each corner and the inner corner could not be sharp.
The increases were sized from Row 1's centre line. Row 2's `(a dc, ch 1, a dc) in next st` gains 2a − 1
stitches and a chain, not 2a, and the check counted that chain as a stitch. Row 2 came out short of its place:
the frame-scallop swatch's Row 2 was stretched 9.3 % in the blocked view's reference and 5.4 % blocked.
Generator 2 takes the foundation as the sharp inner edge. A row's course is its top, so a row whose top stands
Y above the foundation needs 2·Y more at each corner. Row 1 works (2a + 1) sts in each corner chain and a + 1
in the first and last. Row 2 works (a, ch 1, a) in each corner's centre stitch, which gains (2a − 1)·w plus a
chain's width. Later rows work (a, ch 1, a) in the corner chain, and the ends take a more each row. a follows
the running total in mm against 2·Y. The row check is now (course − 3 corner chains × (1 − ch/sc width)) over
(foundation + 8·Y), and every row of the four presets is within ±3 %. The chart still finds the ch-1 corner
stacks from Row 2 and draws the frames mitred. All four headings with five body layers compile, lie flat
and are drawn mitred (tested).

| frame (small frame swatch, sim) | blocked, old → new | Row 2 strain blocked, old → new |
|---|---|---|
| scallop | 5.4 % → 4.6 % | +5.4 % → −0.2 % (reference +9.3 % → −1.7 %) |
| fans on arches | 3.6 % → 2.8 % | +3.6 % → +1.8 % |
| filet (insertion, dc heading) | 6.4 % → 6.9 % | +1.1 % → +1.6 % |
| corded border | 2.8 % → 2.8 % | +2.3 % → +2.5 % |

All four block flat as full patterns too (3.0, 4.0, 5.0, 2.3 %). The split fourth corner is still sewn by
hand and is open in the blocked view, as before.

**Crosswise corners (`crosswise.ts` `cornerPlan2`).** A pair of short rows over the outer k stitches turns
the strip by 2h/(k·w), where h/w is about 1.9 for dc. A 5-stitch band can only reach 73° (one pair over 3) or
109°. The preset's four corners turned about 292° and its ends lay 82° and 16 stitch widths apart. Generator 2
combines pairs of different widths (up to four, widest first) and takes the sum nearest 90°: 7 sts gives 6 then
4 (90.7°), and 9–12 sts give within 0.6°. Pairs of different widths are separated by one whole shape, because
nested short rows of different widths form a bump rather than a wedge (the blocked view's `findWedges` reads
them the same way). A corner more than `CROSS_CORNER_TOL_DEG` = 1.5° from a right angle is not turned. Bands
of 3 to 6 stitches (6 reaches only 87°) give a warning that names the nearest band that works, and the
strip is worked straight to be eased round the corners. The new preset has a 7-stitch band. In the sim's
reference each corner is 36° + 54°, the ends meet within 3° and it blocks flat (2.7 %). Blocked, the corners
relax to 83–86° and the open ends lie 16° and 3 stitch widths apart (old: 82°, 16 widths).

**Presets.** `frame-scallop-2`, `frame-fan-arches-2`, `frame-filet-2`, `frame-crab-2` and `crosswise-frame-2`
replace the faulty five in the gallery (`EDGING_PRESET_GALLERY`, still 31) under the same labels.
`EDGING_PRESETS` stays the frozen 31. The old ids are `hidden` in `ALL_EDGING_PRESETS` and open unchanged
by link or saved state (`edgingPresetById`).

**Surprise me version 5** (`RANDOM_LATEST = 5`) draws as version 4 and writes with generator 2. It never
draws a frame, so its rows are version 4's and only the header says "surprise v5". In the UI, any edit
other than terms or title writes with the latest generator. A saved design keeps its `gen` until it is
changed.

**Identity.** Hashes recorded before the change (edging equalled origin/main): the text and the full result
(rows, warnings, notes, stats) of all 31 presets, and of random v1–v4 seeds 0–99 (400 draws), are
byte-identical after it. They are pinned in `round5.test.ts` alongside the earlier pins.

**Roll fans: nominal width, not changed.** The blocked view reads roll fans "firm pinning" (10.7 % swatch,
17.5 % full). The two sides assume different widths and neither has a measurement:
- the generator takes a roll as `rollWidthSc(w) = max(1, w / ROLL_WRAPS_PER_SC)` sc wide, which is 2 at 10 wraps
  (`check.ts`, now a named, documented constant). This is an inference from the 1915 border's proportions
  (`docs/round_catalogue.md` #11), and the layer sizes its fans with it (`layers.ts`).
- the sim builds a roll as the compiler's hdc node (`graph/compile.ts`) and gives it an hdc's width; only the
  height grows with the wraps (`sim/network.ts` and `flatness` `rollHeight`). So it reads the fan as about
  half as long.
The pattern is unchanged. A sample measured in thread would settle it.

**Left / for other modules.** The blocked view's mitre rule (physics E1r(a), `evenMitre`) puts the corner
apex on Row 1's centre line, as generator 1 sized it. For generator-2 frames the apex is the foundation, so
the reference layout crowds Row 1's corner fans (the filet frame's Row 1 is +6.9 % blocked, +6.4 % before).
The chart draws a crosswise frame straight (the designer's chart shows a straight 4-shape swatch), so its
corners are seen only in the blocked view.

## Round 4 (2026-12-11)

**Two-row fan: no staircase.** The travel row read `sl st in next 7 sts, ch 3 (counts as dc), dc in next 4
sts`: the counting chain stood on the fan's last dc, so the band moved one stitch toward the fan every
fourth row (found by the chart owner). It now slips over the F fan stitches **and into the band's edge
stitch** — `sl st in next 8 sts, ch 3 (counts as dc), dc in next 4 sts` — so the chain stands where the band
starts and the row works exactly the band. This also clears the W_UNWORKED warnings the V-stitch and mesh
bands had. Changed in place (the shape was not live); no preset or random draw uses it, so no pins moved.

**Ring band** (`ring-band`, body). The notation owner settled rings made mid-row (`spec/notation.md` §3.4,
`spec/fixtures/extra/n9/ring_row_edging.cro`): a later row's `each st across` / `next st` / `sk next st` pass
over the stitches covering the ring. The writer now marks those stitches (`Entry.ring`): they count in their
row (`(57, 8 ch-1 sps)`) but are no columns of it, and the next row is written over the line only — the sc and
each ring's two 1-chain stems (`dc in next ch-1 sp, dc in next ch-1 sp`). Arithmetic as the ring trim: period
4, 6 or 8, sc (p−2)/2, a ring on a 1-chain stem (10 sc, or 3 dc, picot, 3 dc, picot, 3 dc for a clover), sk 2,
sc (p−2)/2: a block covers p and leaves p. Row check: the ring and its stems are off the course, the stems'
feet bridge the 2 skipped stitches, so the row keeps the length (|e| < 2 %); the rings sit on the face of the
band, not at an edge, so the depth rule does not count them. Checked with dc, V-stitch and sc rows above, in
an insertion (mirrored), and round a mitred frame (corner stitch sc). In "Surprise me" **version 4**
(`RANDOM_LATEST = 4`; `BODY_ORDER_V3` / `EDGE_ORDER_V3` freeze version 3); versions 1–3 are byte-identical
(pinned; generators v7 removed versions 1–5 and their pins, see below). Preset **Ring band** (dc heading, ring band, dc row, scallops). The preset gallery's bound in the
test is now 31.

**Joins (docs/notation_for_motif_and_edging.md).** Not offered; note only:
- *Joining a frame's two ends* is a join inside one piece. Project joins are between pieces, on whole sides
  of a last round (`spec/project.md` §6 puts "joining in the middle of a piece" and rows other than the last
  out of scope), so the strip's ends are still sewn.
- *Strip-to-strip at picots*: a row piece's side 1 (its last row) lists only its stitches, not its picots
  (`sidesOf` in core/project), so `make Strip 2: Edging, joining side 1 to side 1 of Strip 1 at picots`
  stops with E_JOIN_MISMATCH ("side 1 … has no picots") even for a picot-scallop edge. Reported to the
  project owner. The same join `at loops` on a picot-arch edge compiles clean and makes join slip stitches
  into Strip 1's chain spaces, so "two edgings joined at their loops" could be offered later; it would make
  the generator's output a project (pieces and make lines), which this designer's chart and 3D view do not
  show yet.

## Round 3 (2026-12-11)

**Frame charts.** The chart and the 3D view now show a small frame of 3 × 2 repeats a side (it was 2 × 1),
so the sides outweigh the corners; the chart draws it mitred (the chart's `layout.mitre`), and the caption
says so ("each row turned at the four mitred corners"). At 390 px every frame preset stays legible.

**Knot-stitch and roll-stitch edges** (notation §3.15; `docs/round_catalogue.md` #30 knot-stitch scallops,
#11 roll-stitch clusters; generated from parameters):

| element | kind | period | arithmetic |
|---|---|---|---|
| Knot-stitch scallops (`knot-loops`) | edge | 4, 6, 8 | sc, `2 knot sts (m mm)`, sk p−1, sc; m = round(0.65·(p−1)·stitch width), whole mm (the notation takes integer mm). Knots are not stitches: the count is the sc only. Row check: a knot's course is its drawn length, so the two knots are ≈ 30 % longer than the gap and droop (a scallop edge, flat). |
| Roll-stitch fans (`roll-fans`) | edge | 4, 6, 8 (wraps 10 by default) | sk, `n roll sts (w wraps)` in one st, sk, sc; n = max(1, round((1.25p − 1)/max(1, w/5))): more wraps, fewer rolls. A roll counts as a stitch; the row check takes a roll as max(1, w/5) sc wide (an inference from #11's proportions, not a measurement). |

Both are in "Surprise me" version 3 and in the presets (knot loops on shell-and-V, roll fans on V-stitches).

**The arch heading fitted to the rows above.** The arch heading had period 4 (sc, ch 3, sk 3), so a layer
with repeat 5 (shell-and-V lace) or 3 clashed and was only reported. The solver now tries the arch periods
[4, 5, 3] (ch-3, ch-4, ch-2 arches) and takes the first that fits without a clash, preferring the ch-3 arch;
the text writes `ch L, sk next L ch` with L = period − 1, the Row 1 explanation and a note say which arch was
used and why (`stats.headingPeriod`). An insertion closing with chain arches closes with arches of the same
size. The frozen behaviour is kept for Surprise me versions 1 and 2 (`fixedHeading`): their texts are
byte-identical (pinned).

**Crosswise: shapes, insertion, corners** (`crosswise.ts`).
- Shapes (`crosswise.shape`): *fan* (as before; text unchanged), *graduated point* (sc, hdc, F−4 dc, hdc, sc
  in the loop), *picot point* (sc, hdc, dc…, tr, ch-3 picot, tr, …, sc in the loop), *shell* (no loop: `ch 3,
  F dc in next st` into the band's end stitch, the next row leaves it), *two-row fan* (the fan in the loop,
  then the band and `ch 1, (dc, ch 1) in each st across` round it, then `sl st in next F sts, ch 3 (counts as
  dc)` back over it and the band: a deeper scallop every four rows). Each is checked against a half circle
  over its rows (the two-row fan's second row against 2πh).
- Insertion: "Worked: Crosswise" is offered for insertions; whole rows across the band, no loop, no short
  rows, both long sides row ends; the last row is the row-end heading along one side, the other side is sewn
  through its row ends.
- Corners (length mode "Frame", loop shapes on a dc band): whole shapes on each side; each corner is m pairs
  of short rows over the outer W − s stitches (`dc in next W−s sts, leave rem sts unworked`), the inner s held
  at the pivot and picked up by the next full row. The wedge opens the outer edge by θ = 2·m·h / ((W − s)·w);
  (s, m) is chosen closest to 90° and the corner row is checked like any row (flat within ±25 %; every dc band
  from 3 to 12 is). The row-end heading passes each corner's rows (`sk next 2 row ends`), and the ends meet at
  the fourth corner. The chart shows a straight swatch of four repeats; the caption gives the sides.

**Rings in the last row only** (superseded in round 4: the ring band). Rings are offered only as the last row of an edge. A row worked after a ring
row would read `each st across`, and the notation owner is deciding how that phrase treats the ring's cover
stitches (`docs/corpus_batch7.md`, "Stitches covering a ring made mid-row"; `spec/notation.md` §3.4). This
designer does not work around it: once the rule is settled, a ring layer can be followed by an ordinary row.

**Surprise me version 3** adds the knot and roll edges and the fitted arch heading (`RANDOM_LATEST = 3`, header
"surprise v3"); versions 1 and 2 still draw by number and are byte-identical (pinned hashes).

**Presets** (+4, 30 in all): knot loops on shell-and-V with a ch-4 arch heading, roll-stitch fans, crosswise
V insertion, crosswise points frame. The other crosswise shapes are one click from a crosswise preset.

**Left**: batch 7 #9 (V points that grow while the sc valleys shrink, ch-5 loops re-spanned over them) does
not keep the column model — each row changes its own width — and needs a multi-row edge whose rows work into
loops rather than columns; the knot-stitch net (two rows of knots) and roll stitches in body rows (a roll's
width depends on its wraps, which would break the solver's columns) are likewise left. Crosswise corners are
turned only for loop shapes on a dc band; shells, two-row fans, mesh and V bands go round a frame eased.

## Round 2 (2026-12-10)

**Vocabulary learned from the corpus** (Beeton No. 252 clover border, the Beeton doyley rounds, Clark,
`docs/technique_mining.md`: chain loops, graduated fans, picot-topped arches, triple-picot points, rings
closed mid-row). Generated from parameters; nothing transcribed. Each element carries its repeat arithmetic
(a block covers its period and, for a body row or any edge row but the last, leaves it) and passes the row
check:

| element | kind | period | arithmetic |
|---|---|---|---|
| Arch heading | heading | 4 | sc, ch 3, sk 3 ch: sc + 3 ch per 4 columns |
| Chain arches | body | L+1 (L = 3, 5) | sc, ch L, sk L |
| Shell and V lace | body | 10 | sk 1, V (dc, ch 1, dc), sk 1, dc, sk 2, (2 dc, ch 1, 2 dc), sk 2, dc: 10 for 10 |
| Fans on arches | edge, 2 rows | L+1 (L = 3, 5, 7) | arches, then L+2 dc in each arch, sc on sc (+25…+50 %, scallop) |
| Graduated fans | edge, 2 rows | L+1 | arches, then (sc, hdc, L−2 dc, hdc, sc) in each arch, sc on sc |
| Picot arches | edge | 2a+1 (a = 2, 3, 4) | sc, ch a, picot, ch a, sk 2a: the picot parts the chain into two spaces |
| Trefoil points | edge | 4, 6 | ch c, (dc or tr, three ch-4 picots, same) in one st, ch c, sc; c = (p−2)/2 |
| Ring trim | edge | 4, 6, 8 | sc (p−2)/2, a ring on a 1-chain stem (ch 7, sl st in 6th ch from hook, 10 sc in ring, ch 1 — or an 8-ch ring covered 3 dc, picot, 3 dc, picot, 3 dc: "clover"), sk 2, sc (p−2)/2 |

"Mesh with filled blocks" is the existing filet layer (`blocks` and `checks` motifs); "graduated points"
are the existing points layer plus the graduated fans above. The row check now leaves a ring's cover and
its stem chains off the course (`midRingStitches`, `midRingStalks` of core/flatness) — only each stem's
foot, which bridges the stitches skipped under the ring, counts — and adds the ring's drop to the edge's
depth, so a ring trim on a single heading row is flagged as too deep. The depth rule sums all rows of a
two-row edge. A picot between chains now parts them into two spaces in the writer's counts, as the
compiler counts them.

**Presets** (+14): fans on arches, graduated fans, shell-and-V lace, trefoil points, ring trim, clover
rings, arched insertion, shell-and-V insertion, two crosswise and four mitred frames. **Surprise me**
`randomEdging(seed, version)`: version 1 (the default argument) draws from the frozen version-1 catalogue
(`BODY_ORDER_V1`, `EDGE_ORDER_V1`) and every old seed's text is byte-identical (pinned); version 2 (the UI's)
adds the arch heading and the new layers and records `seedVersion: 2` (header "seed N, surprise v2").
*Generators v7 (2026-12-10):* only the latest draw is kept — `randomEdging(seed)` draws version 6 (the
whole catalogue, generator 3); versions 1–5 and the frozen `*_ORDER_V*` lists were removed under the seed
contract (decision 65). Saved edgings keep their spec and text; presets are frozen as text.

**Mitred corners** (`frame.ts`, length mode "Mitred frame" {widthCm, heightCm}). Row 1 is the ordinary
heading round the inner edge: 2·kW + 2·kH whole repeats + 1, so every corner is a block boundary — a stitch
of every layer. From Row 2 a row is worked in segments: each side works its layer exactly as a straight
strip of kW (or kH) repeats (its two end stitches belong to the corners); each corner works a stitch in each
stitch of the corner below and (a sts, ch 1, a sts) in its centre chain (in the corner stitch on Row 2); the
strip starts and ends at the fourth corner, split, so the first and last stitch take a extra and the ends
are sewn together. A row whose centre is d from Row 1's needs 8·d more length (2·d at each corner), so a is
chosen by the running total, a_j = round(d_j / stitch width) − Σ earlier a (≈ 1 a row for sc, 2 for dc). The
row check compares each row with Row 1 + 8·d: every preset and every layer × heading on a small frame is
flat. A square is written `[side, corner] x3, side`. The chart and the 3D view show a small frame
(2 × 1 repeats a side; 3 × 2 and mitred since round 3).

**Crosswise edgings** (`crosswise.ts`, "Worked: Crosswise"). Feasible with notation 3.15: Row 1 a short
band on a foundation chain (dc, open mesh or V-stitch, any lengthwise layer over the band's columns); even
rows the band and a ch-L loop at the free side, then `leave rem sts unworked` (the fan below stays out);
odd rows `ch 1, F dc in next ch-L sp` (optionally parted by two picots) and the band back; written as
`Rows 3-N (odd)` / `Rows 4-M (even)` ranges; last `ch 1, 2 sc in each row end across` along the straight
side (3.15 row ends) as the heading. Checked: each fan against a half circle on its two rows (−10 % pulls
flat, over +60 % frills), the row-end heading against the rows' height. Not mitred (eased round corners).

**Left**: the eased "square" mode is kept for old states; crosswise has one edge shape (fans in loops) and no
corners; arch heading with periods that do not divide 4 still clashes (the solver says so, the random draw
rejects it).

## As built (2026-12-09)

**Method 1 only (lengthwise).** A foundation chain the length of the edge, Row 1 (the heading: sc, dc or
open mesh) into it, body rows, then for an edging a finishing row along the free side; an insertion ends
with a row like its heading so both long sides are straight, and (by default) works its body rows again
in reverse after the middle one. Crosswise scallops (Kerzman No. 16) are not built (round 2 adds crosswise fans).

- **Layers** (`layers.ts`): body — solid row (sc/hdc/dc/tr), open mesh (dc ch 2 / tr ch 3), filet motif
  (diamond, checks, blocks; several rows), V-stitch, shells (3/5/7 dc), clusters (puff or 3-dc cl, ch 1/2),
  popcorns; edge — scallops (5/7/9 dc), picot scallops, shells and picots, points (to a tr or dtr pair with
  a picot), loop fringe, crab stitch. Each block covers exactly its period in columns of the row below and
  leaves exactly that many (stitches, plus one per chain), and every row starts and ends on a stitch, so
  a strip of `width·k + 1` stitches keeps that many columns in every row.
- **Writer** (`emit.ts`): a layer's operations are by column of the row below; a column inside a chain
  space is worked "in next ch-2 sp", passed stitches and spaces are skipped explicitly, work in one place is
  grouped, runs become "dc in next 3 sts" / "each st across", identical blocks a starred repeat. Absolute
  columns (for filet motifs) follow the turning direction. UK terms are written directly.
- **Repeat solver** (`solve.ts`): repeat width = lcm of the heading's and every layer's period (≥ 4); where a
  parameter is left "auto", the options are searched for (1) no adjacent rows whose blocks do not nest,
  (2) the narrowest repeat, (3) the layer defaults. Length in repeats, in cm (from the param set's stitch
  width) or round a square.
- **Row check** (`check.ts`), on the compiled graph: course of a row = Σ stitch widths + one stitch width per
  chain of a chain space (the filet convention; fringe loops and picots off the course) against Row 1:
  ±10 % keeps the length, longer waves, shorter pulls in; a fan / point edge may be up to +60 % (the
  fullness goes into the scallops). Scallop depth ≤ 1.5 × the rows carrying it. core/flatness is run too and
  must report every row n/a (it does). Puffs are 1.2 stitch widths, so a puff row with one chain between
  puffs is +10 % and is flagged; the solver uses two chains unless the user fixes one.
- **Corners**: not turned. "Round a square" sizes the strip as 4 × (repeats a side) + 4 and says to ease one
  repeat in at each corner and join the ends (round 2 adds mitred frames, which increase at the corners).
- **Presets** (12) and a seeded "Surprise me" (`random.ts`, redraws until the repeat is ≤ 24, blocks nest
  and the edge is not too deep). Tests: every preset and 100 seeds compile with zero diagnostics, every row
  flat, counts as modelled, US/UK (and the printer's US→UK) give the same graph; texts pinned by hash;
  solver unit tests; every layer option keeps N columns.
- **UI**: Build (kind, heading chips, body rows with per-parameter "auto (solver's pick)" selects,
  finishing row chips, mirror toggle), Surprise me, Presets; length / yarn / terms / title; results: repeat,
  length, depth, yarn total and per repeat, the chart of a short swatch, warnings and notes, row check
  table, notation with copy, counter and editor hand-off, row-by-row explanations, blocked 3D view of the
  swatch. Contact sheet: `docs/feedback/2026-12-09-edging-designer.jpg`.

## The proposal (2026-12-06)

Status then: proposal, 2026-12-06 (design elements round three). The owner asked whether a small
edging / insertion designer fits next to the doily and motif designers. It does not fit cleanly yet,
so this note records why, what it would take, and what the round-three work already gives a later
attempt.

## What the corpus shows

Batch 5 brought four row-worked pieces: Kerzman's lace edging No. 16 (1883, worked crosswise, a
scallop of 11 sc round a ch-5 loop every two rows on a heading of ch-4 loops and dc), Clark's popcorn
belt No. 237 (1915, a strip of popcorn rows), Kerzman's shell stitch (rows of raised clusters) and
Dillmont's cluster stitch, plus Kirchmaier's filet insertion. Two build methods appear:

1. **Lengthwise**: a foundation chain the length of the edge, then a few rows along it (belt, shell
   stitch, filet insertion). Every row is a repeat of a short stitch block across the width.
2. **Crosswise**: a few stitches wide, worked back and forth along the edge; every pair of rows adds one
   scallop (Kerzman No. 16). Rows are short and each row works into the row below *and* into a loop
   of two rows below.

## Why it is not built in this round

- **No row designer to extend.** The doily designer plans rounds by sector repeats; the motif designer
  plans cornered rounds and only uses rows to cut a whole motif into halves and quarters
  (`core/motif/family.ts`). Neither has a straight strip whose ends are free, a per-row repeat across a
  width, or a scallop that grows along the length.
- **Flatness is the wrong check.** Both designers are driven by the round flatness solve (rule v0.3,
  decision F1). An edging is flat by construction along its length; what matters is the scallop
  depth against the heading and, for an edging sewn round a doily, the length per repeat against the
  doily's last round. That needs its own predictor; reusing the round rule would pass everything.
- **Crosswise edgings need addressing that the designer emitters do not write yet**: "dc in the ch-4
  sp of 2 rows below" and turning chains that form loops ("(skipped ch form a ch-4 sp)", notation
  3.4). The compiler reads them (Kerzman No. 16 compiles), but neither emitter writes them.

## What would make it fit

1. A strip planner in `core/generate/edging/`: width in stitches, a repeat block per row (taken from
   the doily layers that already work on a straight run — solid, mesh, shells, popcorn / puff rings,
   raised clusters, picot scallops, fringe), rows written with `Row n:` and turning chains.
2. A scallop-and-heading check: scallop depth ≤ about 1.5 × heading height; for edgings meant for a
   motif or doily, the repeat length matched to the edge it goes round (the motif designer already
   reports stitches per side, `edge.stitchesPerSide`).
3. Crosswise scallops as a second mode, emitting the two-rows-below space addressing; this is the same
   "into an earlier round" machinery the raised-cluster layer uses (`Place { below: 2 }`).
4. Presets generated by the rules above, credited to the corpus pieces as evidence of technique, never
   transcribed from them.

## What round three already gives it

- Raised clusters two rounds down (`raised`), popcorn / puff / bobble rings (`bumps`), turned rounds
  (`ridges`, and the motif `turned` layer) and picot scallops / loop fringe edges are all row-safe
  blocks: the motif designer's half / quarter rows already work the new polygon layers (turned rounds
  become back-loop rows). Checked on the four new motif presets: every half and quarter compiles with
  zero diagnostics, but two halves miss the whole motif's edge count by one (turned hexagon 9/8/8
  against 8; picot-scallop square 11/11 against 12), which an edging planner would have to fix.
- The motif designer's `edge-scallop` and `edge-fringe` give an applied edging round for a motif; that
  covers the common "edge a square" case without a strip designer.
