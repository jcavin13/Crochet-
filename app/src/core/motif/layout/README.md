# core/motif/layout — the motif layout planner

Pure TypeScript (no DOM). Arranges `MotifDesign`s (contract: `../types.ts`) into a project.

```ts
planLayout(spec, designs, params, yarn?) → {
  slots, contacts, nbrs, placements, compat, alike, totals, yarn /* YarnEstimate */, joining, border,
  size, outline, warnings, notes, …
}
TILINGS, PROJECT_TEMPLATES, JOIN_METHODS, BORDER_ROUNDS, COLORWAY_GENS
suggestLayouts(designs, { widthCm?, heightCm? }), applyTemplate(template, spec, designs)
generateColorways(design, palette, gen), projectText(plan) (the sheet as text), sampleMotifs(paramsId)
emitProject(plan) → the project notation; checkProject(plan, { params }) → compiled check (compiled.ts)
migrateSpec / migratePlanner (versioned state), historyOf / record / undo / redo
```

A 20 × 25 layout plans in about 15 ms (warm); the test asserts < 50 ms.

## Tilings (`tilings.ts`)

Each tiling is data (name, slot kinds with their shape and role, allowed regions, a
"straighten" option) plus a generator of piece outlines from one side length `s` — the main
motif's `edge.sideMm` (circles: the diameter). All kinds of a tiling share `s`; that is what
makes them tile, and what the compatibility check holds the real motifs to.

| id | kinds | notes |
|---|---|---|
| `square-grid` | squares | |
| `square-diamond` | squares on point | setting triangles (half) and corner quarters when straightened |
| `square-brick` | squares | offset rows; half squares at the ends when straightened |
| `hex-pointy`, `hex-flat` | hexagons | rect, hexagon (3n(n−1)+1) and diamond regions; half hexagons straighten two sides, the other two stay zig-zag |
| `triangle-grid` | triangles | one row = a strip; hexagon region = six big triangles (6n²); half triangles at row ends |
| `oct-square` | octagons + small squares (4.8.8) | half / quarter squares along the edge |
| `trihex` | hexagons + triangles (3.6.3.6) | |
| `rhombitrihex` | hexagons + squares + triangles (3.4.6.4) | |
| `circle-square`, `circle-hex` | circles (+ optional gap fillers) | joined at touch points only; gaps 21 % / 9 % of the area |
| `strip`, `ring` | any shape | ring adds a closing seam (drawn opened out) |
| `bunting` | any shape | pennants on a chain cord, with a gap |
| `rows` | any shape | free rows: count and shift (half motifs) per row |

Regions: cols × rows, a finished size in cm (counts fitted from closed-form extents; the
achieved size is reported), hexagon / diamond regions, and a mask of switched-off slot keys.
Pieces cut by a straight edge become part slots (`A/half`, `S/quarter`, …) with their area
fraction; a half/quarter `MotifDesign` (`part: 'half'`) can be assigned to them, otherwise their
yarn is that fraction of the whole motif.

Which sides meet is not hand-coded: `findContacts` finds pairs of opposite edges on the same line
that overlap (so brick rows, where a side meets two neighbours half each, come out right), and
`freeSegments` / `outlineLoops` give the free boundary with each vertex classed convex / concave
/ seam. The tests check, for every tiling, that pieces do not overlap and every reported contact
lies on both sides.

## Compatibility (`compat.ts`)

For each pair of designs that share a seam: side lengths (blocked, `edge.sideMm`) within 4 % fit;
4–10 % can be eased in while joining; beyond 10 % the seam puckers. The fix is concrete — "re-solve
B to round(B.stitchesPerSide × A.side / B.side) stitches per side" — and the UI hands it to the
Design tab via `onEditMotif(design, { matchSideMm, stitchesPerSide, … })`. Stitch-for-stitch
joins also compare `stitchesPerSide`; corner kinds and edge stitches are noted; circles are
"touch points"; a design of the wrong shape for its slots is an error.

## Placement (`placement.ts`, `colorways.ts`)

A colourway maps a design's colour keys to project palette keys. Generators (seeded): rotate,
shuffle, fixed centre, gradient (neighbouring colourways similar), scrappy (random, constant
joining colour). Block rules spread several designs over a slot kind (checkerboard, alternate,
rows, columns, centre medallion, weighted random). Placement rules spread a design's colourways
over its slots: no-two-adjacent-alike, random, checkerboard, diagonal, concentric rings, rows,
columns, gradient left→right / from the centre (optionally dithered), mirror; manual paint
overrides any slot. "No two alike" is graph colouring: randomised DSatur with 24 seeded retries
(exact on bipartite graphs such as a square grid), balancing counts; if conflicts remain, the
plan says how many colourways the layout needs (DSatur's count — an upper bound).

## Totals and yarn (`plan.ts`)

Counts per (design, colourway, part) × panels. Yarn per colour = Σ placements of the motif's
`yarnByColor` (× part fraction) remapped through the colourway, + join yarn (join colour) +
border yarn (per round colour), returned as a `YarnEstimate` (`byColor`, `byStitch` = motifs /
joins / border, allowance and nominal/calibrated status from `resolveYarn`) that `YarnPanel`
accepts. Σ colours = motifs + joins + border is tested. Time = stitches ÷ pace (sewn joins at
half pace).

## The compiled project (`emit.ts`, `compiled.ts`)

The plan is written as a real multi-piece pattern (spec/project.md) and compiled; the Results are
built on it.

* `emitProject(plan, { easing?, only?, noColorways? }) → EmitResult` — pure, deterministic. One
  `piece` definition per design (its rounds, colour comments upgraded to `Rnd 3 (B):`, `shape:`
  declared; half motifs as row pieces `shape: half hexagon`), one `make` line per slot in the
  planner's assembly order (names `Motif N` = the numbers on the preview) with its colourway remap
  (`colours A=C …`, design key → palette key) and, for join as you go, its joins to motifs
  already made; or all `make` lines then `seam (K):` lines grouped into long continuous lines
  (`# Seam line 3 of 8`); then `assembly: place Motif N at x,y,rot; …` (mm, the motif's centre as
  drawn, rot clockwise). The grid / honeycomb sugar is never used: it starts bottom-left and
  places by stitch widths, so it never reproduces the planner's order and places (tested).
* Side numbering (`sideMap`): the planner's slot polygons run clockwise on the page; core sides
  run counter-clockwise with side 1 facing down at rot 0. Side 1 is the poly side facing most
  nearly down (rot = its normal − 90°); a half motif's side 1 is the full side after its cut edge
  (counter-clockwise), its cut edge is side n/2 + 1; circles join at touch points (point k faces
  90° − (k − 1)·30° at rot 0). Tested for every tiling: every poly side ↔ core side round trip,
  the core normal (from `place.rot`) equals the poly normal, and the two sides of every emitted
  join have the same midpoint and opposite normals.
* Methods: whip back/both loops → `whip stitch[, blo]`, mattress, slip-stitch → `sl st seam`,
  sc ridge → `sc seam`, JAYG → `as you go`. Flat braid, chain cord and "not joined" have no
  compiled form: in words, labelled "not checked", with the reason (`fallbacks`), as are partial
  sides (brick, shifted free rows), quarter / unsupported part slots, circle contacts between
  touch points (circle-square fillers at 45°), and half slots without a half design.
* JAYG order: the planner's serpentine order, with two workarounds for core/project — half motifs
  (worked in rows: only side 1 can join as you go) are made before their neighbours, which join
  into them (two halves meeting: an sc seam); and motifs with stitch corners are made before
  motifs with chain-space corners (a stitch-corner motif joined into a chain-space corner keeps a
  phantom chain in `pieceGraph`, so a third motif joining its next side finds one target too many).
* `checkProject(plan, { params, easing?, mode? })` — emit, compile (E_JOIN_MISMATCH → `status:
  'mismatch'`, mapped to the slots and designs), the border, totals, views, join fit, the guide.
  Border: round 1 over the compiled outline (`assemblyPerimeter`): `N sc in corner` by the corner
  rule, `sc in inner corner`, straight runs `sc in each st [and sp] across to corner` (per run,
  the better by the edge fit), runs along row ends counted explicitly; then one correction from
  `analyzeFlatness(...).border` (row-end rate, ± stitches spread over the run). Later sc / hdc /
  dc rounds: corner groups by the rule; shell / picot rounds stay in words.
* Scale: a project over `FULL_BUDGET` (30 000 nodes, estimated from the definitions) is checked on
  patches: the shortest make-order prefix holding every situation (definition × the sides it
  joins as it goes, with its neighbours' definitions) and every kind of seam — totals summed per
  situation, per definition colour key remapped per motif; the frame (motifs with a corner on the
  outline + the first motif's neighbours) for the border; the ~9 motifs nearest the first for the
  views. Tested equal to the whole compile (nodes, stitches, join stitches, seams, metres per
  colour, border) on projects small enough for both.
* `joinGuide`: motifs grouped by how many sides they join, each with its real last round from
  the counter's step text (`buildSteps`, group granularity).

## Joining (`join.ts`) and border (`border.ts`) — the planning estimate in words

The planner's quick estimate, and the fallback for what has no compiled form. Seam instructions are generated from the edges (`stitchesPerSide`, `stitch`,
`cornerKind`): whip stitch (back / both loops), mattress, slip-stitch, sc ridge, flat braid,
join-as-you-go, chain cord, not joined. Join yarn: crochet joins from stitch counts through
`estimateYarnFromCounts`; sewn seams as 2.5–3.5 × the seam length; plus tails per continuous
seam line. Assembly order: rows then long seams (grids), strips (hexagons, triangles), spiral
outward (hexagon regions, medallions), and for JAYG a serpentine order that always continues with
a motif touching a finished one, listing per motif the sides joined to finished neighbours
(tested: every motif once, every join to an earlier motif) and the last round rewritten for 1,
2, 3 joined sides.

The border counts its first round from the free motif sides (stitches per side, or length for
cut edges), plus one stitch in each motif corner at a seam; each outline corner that turns by θ
gains 2·h·tan(θ/2) of edge per round of height h, i.e. that many stitch widths more (outer) or
fewer (inner — a honeycomb edge has both). For a c × r rectangle of squares with n stitches per
side round 1 is 2(c+r)(n+2)+4 (tested). Shell and picot rounds are rounded to their multiple.

## Limits

* Geometry is ideal (regular polygons at the blocked size); real motifs stretch, and easing is
  only reported, not modelled.
* Part motifs (half hexagons, setting triangles) are estimated as fractions unless a half design
  is assigned (`sample:granny-hexagon-half` is one).
* Circle layouts' borders are estimated from the convex hull (core/project borders need straight
  sides).
* The words-and-counts joins and border remain as the estimate shown while the check runs, and
  for what does not compile (above).
