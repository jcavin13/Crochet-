# Edging and insertion designer — design note

Status: **first version built** 2026-12-09 (issue N5): `app/src/core/edging/`, `app/src/features/edging/`
(route `#/edging`, nav entry "Edgings"). The original proposal (2026-12-06) follows the "As built" section.

## As built (2026-12-09)

**Method 1 only (lengthwise).** A foundation chain the length of the edge, Row 1 (the heading: sc, dc or
open mesh) into it, body rows, then for an edging a finishing row along the free side; an insertion ends
with a row like its heading so both long sides are straight, and (by default) works its body rows again
in reverse after the middle one. Crosswise scallops (Kerzman No. 16) are not built.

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
  repeat in at each corner and join the ends; a mitred corner needs short rows, which this designer does
  not write.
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
