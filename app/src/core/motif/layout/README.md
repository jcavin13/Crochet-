# core/motif/layout — the motif layout planner

Pure TypeScript (no DOM). Arranges `MotifDesign`s (contract: `../types.ts`) into a project.

```ts
planLayout(spec, designs, params, yarn?) → {
  slots, contacts, nbrs, placements, compat, alike, totals, yarn /* YarnEstimate */, joining, border,
  size, outline, warnings, notes, …
}
TILINGS, PROJECT_TEMPLATES, JOIN_METHODS, BORDER_ROUNDS, COLORWAY_GENS
suggestLayouts(designs, { widthCm?, heightCm? }), applyTemplate(template, spec, designs)
generateColorways(design, palette, gen), projectText(plan), sampleMotifs(paramsId)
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

## Joining (`join.ts`) and border (`border.ts`) — estimates in words

The notation cannot join pieces (docs/issues.md B1), so **nothing here is compiled, checked or
simulated**. Seam instructions are generated from the edges (`stitchesPerSide`, `stitch`,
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
  is assigned.
* Circle layouts' borders are estimated from the convex hull.
* The border and joins are words and counts, not patterns that compile.
