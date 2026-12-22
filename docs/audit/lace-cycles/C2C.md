# Bordered corner-to-corner pieces read "will not block flat"

`blanket/c2c-square` (138 % stretch) and `c2c-stripes` (50 %) are good flat pieces. The engine lays them out wrongly.

## Cause

The colleague is right that a border costs a corner-to-corner piece its tile layout. The fallback is not a crumpled layout
but a wrong one: ordinary straight rows.

1. `core/sim/c2c.ts`, `c2cTilesSim`: `if (!g.rounds.every((r) => r.kind === 'row')) return null;`. One border round and there
   are no tiles. The chart's own detector (`core/chart/c2c.ts`, `bodyEnd`) allows trailing rounds, so the chart is right.
2. `core/sim/outline.ts`, `buildLayout`: with no tiles the piece passes `!c2cTilesSim(g)` and is taken for a row piece begun on
   its own chains (N8a). The diagonal rows are stacked as straight rows, 1 tile wide, then 23, then 1.
3. `core/sim/embedding.ts`: `net.outline` is set, so that layout wins, and `network.ts` fits the springs to it. The solve then
   settles into the lozenge in `img/c2c-before.jpg`.

Without their borders the same two patterns get tiles and read FLAT, 0 %.

## Proposed fix

`c2c.patch` (four files in `app/src/core/sim`, about 75 lines). **Not applied.** Three parts, all needed:

1. **Detect.** The body is the leading rows; only rounds may follow (the chart's rule).
2. **Lay the border out.** `c2cBorder` puts the border round the tile rectangle with the existing `outlineRound`. The pattern's
   own corner entries are no use: they are the ends of the last and first tiles, one tile apart. The corners are found where
   the hook makes them: the place nearest each vertex that takes two or more stitches.
3. **Fit the border's springs.** A border stitch in a row end hangs in the net on the tile's top stitch, up to a cell from the
   edge it is worked over. Its springs take the layout's distance, as an outline's rows already do.

| step | c2c-square | c2c-stripes |
|---|---|---|
| now | NO, 138 % | NO, 50 % |
| 1 | NO, 54 % | NO, 30 % |
| 1 + 2 (`img/c2c-layout-only.jpg`) | NO, 66 % | NO, 22 % |
| 1 + 2 + 3 (`img/c2c-after.jpg`) | **FLAT, 3 %** | **FLAT, 3 %** |

| after the fix | before | after |
|---|---|---|
| c2c-square: new crossings per 100, longest stitch, pins inside | 27.6, 5.3x, 36 | 0.1, 1.9x, 0 |
| c2c-stripes: the same | 13.2, 4.7x, 27 | 0.1, 1.8x, 0 |
| `new/c2c-border` (cycle 1) | NO, 132 % | FLAT, 3 % |
| `new/c2c-border'` (cycle 1) | NO, 106 % | FLAT, 2 % |

c2c-square then measures 42.0 cm across; its pattern says 40.8. Eight more blankets from the app's designer (four borders, two
corner settings, 876 to 3,176 stitches) all read FLAT at 1 to 3 %. The other 33 control pieces and two unbordered cycle-1
C2C pieces give identical results.

## Before applying it

- With the patch, 21 test files pass (484 tests): outline, network, blocking, start, edge pins and flatness. `project`,
  `audit`, `corpus`, `snowflake` and the other `sim` tests, the `graph` tests and the Python comparison were not run to the end.
- The headline still adds "the stitch-count check disagrees": the count rule judges the border as a circle and calls Rnd 1 far
  too full (15.6). That is a separate fault in `core/flatness`.
- Blocking takes about 3 to 5 times longer (2.6 s to 9.4 s for c2c-square on the busy machine).
- The free (unblocked) state uses the same springs. It did not settle within 100 s with or without the patch, so it was not judged.
- A border whose corners are not found leaves the tiles right and the border unplaced, which still reads badly (step 1 in the
  table). None of the 12 bordered pieces did this; a hand-written pattern could.
- `lab/src/crolab` mirrors these files, and `spec/physics.md` 7.1 (E5, E5c) and N23 describe the present rule. All need the same change.
- In unbordered pieces the tiles on the finishing edges sag and some pins stand inside them. The patch does not touch that.
