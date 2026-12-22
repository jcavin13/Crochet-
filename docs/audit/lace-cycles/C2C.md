# Bordered corner-to-corner pieces read "will not block flat"

`blanket/c2c-square` (138 % stretch) and `c2c-stripes` (50 %) are good flat pieces. Until cycle 1 the engine laid them out wrongly; this page describes that state, then the fix.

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

## The fix (applied in cycle 1; `core/sim`, `lab/src/crolab`, `spec/physics.md` 7.1, lab/SPEC_NOTES N23)

1. **Detect.** The body is the leading rows; only rounds may follow (the chart's rule).
2. **Lay the border out.** `c2cBorder` puts the border round the tile rectangle with the existing `outlineRound`. The pattern's
   own corner entries are no use: they are the ends of the last and first tiles, one tile apart. The corners are found where
   the hook makes them: the place nearest each vertex that takes two or more stitches, else simply the nearest place.
3. **Fit the border's springs.** A border stitch in a row end hangs in the net on the tile's top stitch, up to a cell from the
   edge it is worked over. Its springs take the layout's distance, as an outline's rows already do.

| step | c2c-square | c2c-stripes |
|---|---|---|
| before | NO, 138 % | NO, 50 % |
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

## Found while applying it

- **Small pieces still read NO** (36 % for 5 x 5 tiles), although large ones were flat. The "too full along the side it is
  worked on" check measured a side between the row ends' nodes, which for tiles may stand a cell away from it. It now takes
  the side from the layout (`tileSide`). A border half as full again is still read as too full.
- **Rectangles two tiles wide** had their third row on the wrong side of the grid, bordered or not. Fixed in `c2cPlan`; all 36
  sizes from 2 x 2 to 7 x 7 now fill their rectangle.
- **Corners that fit nowhere** (40 sc in one row end): "not judged", naming the round, never "will not block flat".
- **The stitch-count check** no longer judges a border round tiles; it says it does not apply. Nothing else it reads changed
  (every pattern in `data` and `spec`, and both audit samples, under rules v0.4 and v0.4.4).
- **Time.** c2c-square takes 6.5 s instead of 1.5 s because it now blocks: a piece that will not stops after one solve, a flat
  one goes through the search for its size (8 solves of about 0.8 s). The same piece without a border takes 5.1 s.

## Still open

- Strips one tile wide are not read as tiles (nor by the chart). They read NO, bordered.
- A 2 x 2 tile coaster (4 cm) with a one-round border reads NO, 23 %.
- In unbordered pieces the tiles on the finishing edges sag and some pins stand inside them.
