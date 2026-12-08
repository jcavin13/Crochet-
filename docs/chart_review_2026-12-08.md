# Chart review, 2026-12-08

Pictures: `docs/feedback/2026-12-08-chart-review.jpg` (defects) and
`docs/feedback/2026-12-08-chart-overfull.jpg` (over-full options).

## What was looked at

- Every `.cro` in `data/corpus` and `spec/fixtures`: 176 charts, viewed on contact sheets.
- A sample of designer presets:
  - doily: classic-12, irish-rose, petal-flower, shell-fan, tiered-star, victorian-fans
  - mandala: sunburst, starburst, petal-wheel, popcorn-garden
  - snowflake: fern, lacy-hexagon, bold-star
  - motif: rose-square, flower-hexagon, wheel-square, scallop-square
  - edging: scallop, fan-arches, graduated-fans, frame-scallop
  - oval: all three presets
  - a 12-round amigurumi ball

Most charts read correctly. The defects found fall into the kinds below.

## Defect list

| id | kind | severity | where | status |
|----|------|----------|-------|--------|
| D1 | A stem standing on a single crochet (sc) starts 0.27 units above the sc's cross. An increase's V hangs the same way over the cross below it. | medium (widespread) | Beeton gap wheel round 3, hyperbolic plane, every row edging with dc on sc | **fixed** |
| J1 | Over-full fans ("9 dc in next ch-5 sp", UK dc = US sc) are drawn as pinwheels: every stitch starts at one point and the round is pushed far outward. | high (about 20 vintage pieces) | Beeton rosettes 4/6/8, petal-5, trefoil-3, wheel-10, Riego rose, Rundall fan | judgement, see below |
| J2 | "2 dc between next 2 sts" has long V legs. | low | gap wheel round 2 | judgement |
| J3 | Layered pieces are too busy to read: three or more layers of petals and loops lie on top of each other. | medium | star-petals-8, loop-rose-5, lady-star-5, mat-leaves-8 | judgement |
| J4 | Round 7's crosses stand well outside the chain arcs they are worked into, with no leg drawn. | medium | `doily:tiered-star` | possible error, not investigated |
| J5 | Where the straight side meets an end fan, one dc stands alone in the gap. | low | oval-beaded and oval-runner presets | possible error |
| J5b | Round 3's picots and their chains float outside the petals instead of sitting at the petal tips. | low | fixture `extra/earlier/joined_petals` | possible error |

Not defects:
- Assemblies look blurry only on the contact sheets, which shrink them.
- The Kerzman scallop edging's covered loops are correct.

### D1: the fix

**The rule:** a stem standing on an sc starts at the top of the sc's cross.

**The cause:** the next round anchors to an sc's top point, but the cross is drawn 0.42 units below that point. Before the fix, the stem began at the anchor point. That left a gap of about 0.3 units, plus the usual 0.1-unit gap, between the stem and the cross.

**How the fix works:**
- It changes the drawing only. The layout is untouched: legs and anchors stay where they were, and so do all layout tests.
- `scFeet(nodes, options)` in `symbols.ts` maps each sc's top to the top of its cross. It accounts for the mark scale, so the feet follow the crosses when the app enlarges marks.
- `glyph` takes the map through `SymbolOptions.feet`. The callers that pass it are:
  - `chartToSvg`
  - `assemblyToSvg`
  - `ChartView`, except at low detail
  - `ProjectChart`

**What is excluded:**
- Spikes, which already have their own dip.
- sc decreases.
- Knot, roll and other tagged stitches.
- A plain sc on an sc: it is drawn exactly as before, because its own cross position does not depend on the anchor.
- FLO, BLO, FP and BP loop marks: they stay at the old anchor point, so they do not land on the cross below (the cup basket's BLO arcs).

**Tests:** `app/src/core/chart/review8.test.ts` checks that:
- the gap-wheel stems end within 0.12 of the cross, and were more than 0.25 away before;
- the hyperbolic plane's V apexes reach their crosses;
- the feet follow the mark scale;
- plain sc and BLO marks are unchanged;
- anchors that are not on an sc are left alone.

**Hash comparison:** SVG hashes of 333 charts were compared before and after. The set is the corpus, the fixtures, and the doily, recipe, mandala, snowflake, motif, edging and edging-swatch presets. 112 charts changed, all from D1 alone. That is every chart with a non-sc stem, or a long V, standing on an sc:

- **Corpus:** solid-centre-lace-border-24, and these vintage pieces:
  - Beeton: antimacassar-circle-8, gap-wheel-28, rosette-11, rosette-4, wheel-24
  - Clark: coaster-doily-11
  - Dillmont: cluster-stitch, hexagon-6
  - Irish: rosette-6
  - Kerzman: leaf-rosette-8, ridged-square-4, rosette-8, shell-stitch
  - Priscilla: irish-doily-16, star-medallion-8
  - White: cosy-rosette-8, fringe-wheel-20, mat-leaves-8, wheel-12
- **Fixtures:** hyperbolic_plane, sc_cone, and these under `extra/`:
  - top level: blanket_border, mitred_square
  - blocking: doily_spikes_8, edging_frame_scallop, edging_ring_band, motif_leaf_square, vintage_kerzman_8, vintage_mat_leaves_8
  - earlier: gap_flower, layered_flower, picot_gather, turned_hexagon, unturned_rows
  - flatness: dillmont_hexagon, fringe_wheel, motif_circle_in_square, rectangle_in_the_round, ridged_square, square_corners_off
  - n8: side_edge
  - notation1: blanket_border, vintage-dillmont-hexagon-6, vintage-white-cosy-rosette-8
- **Presets:**
  - doily: fringe-rosette, leaf-rosette, point-rosette, raised-coaster, ridged-rosette
  - 13 recipes
  - mandala: moss-medallion, petal-wheel, popcorn-garden, ribbed-spokes, ripple-rings, starburst, sunburst
  - motif: circle-in-square, leaf-square, octagon-square, ridged-cross-square, rose-hexagon, rose-square, solid-triangle, turned-hexagon
  - edging: 17 presets, and the same 17 as swatches

Patterns are not touched; only the drawings changed.

### J2 is the same family as J1

The point "between" two stitches is placed correctly, half-way between the two dtr tops. The long legs come from the room rule:
- 56 sc need 56 × 0.64 units of circumference;
- that forces the round 1.1 units beyond its natural height of 4.86, out to 5.94;
- yet the drawn cross is only about 0.3 units wide.

A narrower room width for sc would shorten these legs. But it would move every sc-heavy round in every chart, so it is a decision for the owner, not a bug fix.

## Over-full rounds (J1)

**Why the rounds are over-full:** in rosette-8, rounds 6, 9 and 12 are only fans: "9 / 15 / 21 dc in next ch-5 / 11 / 17 sp", where UK dc = US sc. At present:
- each fan is drawn from one point, the middle of its loop;
- the round is pushed out until its tops have room, which is option (ii).

The rounds are over-full only for the drawing. The flatness model calls them flat.

**What was prototyped:** I tried the options on rosette-8, rosette-6, rosette-4, star-16 and the Priscilla Irish doily 16 (round 8 is "11 dc in ch-10"). The prototype code was removed afterwards.

- **(i-a) Seat each stitch along its loop.** This applies to every loop of 5 or more chains that holds more stitches than it has chains. Each stitch is anchored at its own place along the loop, as the code already does for long loops with fewer stitches.
  - Gains: rosette-8/6/4, petal-5, trefoil-3 and the Irish doily become readable as solid rounds over scalloped loops. The pinwheels disappear.
  - Costs: 43 charts change, and fans that are part of the design turn into plain spokes, for example the `doily:shell-fan` preset and the petals of `gap_flower`.
  - Also tried: lengthening the loops to fit the stitches (a bulge). It made rosette-8 a wavy tangle, so I dropped it.
- **(i-b) The same, but only in "covering rounds".** A covering round has no chains or picots of its own and is worked over the loops below. 22 charts change, all of them vintage loop-covering pieces plus two fixtures. No presets change.
  - Gains: the Beeton rosettes, petal-rosette-6, trefoil-3 and wheel-10 improve.
  - Costs: `gap_flower` still loses its petal shape, and the Irish doily is not reached, because its round has a dc between the loops.
- **(iii) Keep the fans, draw the stems at their natural length, and open each fan over its sector.** I made this as a mock-up that redraws the finished layout. It is not a layout change.
  - Results: the sc fans collapse into knots of crosses. The dc fans (Irish) make nice half-disc shells, but the round above would have to be pulled inward to meet them, which is a much larger change.

**Recommendation:** none of the options is a clear win under a one-sentence rule:
- (i-a) breaks shells that are meant to be fans;
- (i-b) still loses the flower;
- (iii) does not work for sc.

So the code is left as it is.

If one is chosen, (i-b) is the safest: no presets change, and the vintage pieces it changes all read better. The flower case would need a second criterion. A real covered loop makes a scallop, with the bases spread along the loop and the tops fanned, which is neither the current drawing nor (i).
