# Notation for the motif and edging designers

These are two notation additions from 2026-12-07 that designers can emit. The rules are in
`spec/project.md` §4 and `spec/notation.md` §3.4. Examples are in `spec/fixtures/extra/projects/`
and `spec/fixtures/extra/n9/`.

## Motif designer: join only at picots or at loops

Emit one `make` line per motif:

- **Polygons** join along a side. Add `at picots` or `at loops` to the side join:
  `make Motif 2: Square, joining side 4 to side 2 of Motif 1 at picots.`
  - `at picots`: the j-th picot of the side meets the j-th picot of the neighbour's side, counted
    in facing order.
  - `at loops`: every chain space of the side is joined, the corner spaces included. Corners that
    are stitches stay free.
  - The two sides must have the same number of picots (or loops); `, easing` allows a difference
    of up to 10 %.
  - A picot belongs to the side of the stitch it sits on, which is the stitch made just before it.
- **Circles** (flowers, wheels) have no sides, so join picot to picot (or loop to loop):
  `make Flower 3: Flower, joining picot 1 to picot 3 of Flower 1 and picot 2 to picot 2 of Flower 2.`
  - Picots are numbered in the last round's working order, from the start of the round.
  - Each picot takes one join. A loop may take two (a loop meeting two neighbours).
  - The placement solver puts circles at the pair of touch points that brings the two joined
    picots together. It works from touch points only. As a result, it reports `W_JOIN_LOOP` for a
    second join between the same two circles, and usually for three flowers joined in a triangle.
    The stitches are right either way; add `assembly: place …` hints if you need the layout.
- **The definition is unchanged.** Write the picot as usual (`picot`, `ch-3 picot`). The compiler
  turns a joined ch-3 picot into "ch 1, sl st in the neighbour's picot, ch 1, close", and the
  round keeps its stitch and picot counts.
- A ch-1 picot cannot be joined at its middle chain (`E_SYNTAX`). Use picots of 2 or more chains.
- To check that two designs can join, compare the length of `sidesOf(graph, piece).sides[k].picots`
  (picots), or the number of `space` entries on the side (loops).

## Edging designer: rows after a row of rings

A ring made mid-row (`ch 6, join to form ring, 10 sc in ring just made`) belongs to the row it is
made in. Its 10 covering sc count in that row's stitch count: 13 + 2 × 10 = 33. However, the next
row's `sc in each st across` passes over them, so it works 13 stitches, as a crocheter would. You
no longer need to subtract them.

- **To work into a covering stitch,** name it: `sl st in 5th st of next ring`. For a ring of an
  earlier row: `… of next ring of Row 2`. For a ring made earlier in the same row:
  `3rd st of last ring`.
  - Only ordinals, `first` and `last` work; `each st of next ring` is not supported.
  - The cursor passes the ring when you use it this way. Pass over a ring you do not work with
    `sk next ring`.
- **Rings made in one row and covered in the next** keep the old reading. Beeton No. 252's clover
  leaves are an example: the covering stitches there are that next row's own stitches, and the
  rows after it work into them as before.
