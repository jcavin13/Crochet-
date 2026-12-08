# Chart review, 2026-12-08

Pictures: `docs/feedback/2026-12-08-chart-review.jpg` (defects),
`docs/feedback/2026-12-08-chart-overfull.jpg` (over-full options) and
`docs/feedback/2026-12-08-chart-sc-room-trial.jpg` (sc room trial).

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
| J1 | Over-full fans ("9 dc in next ch-5 sp", UK dc = US sc) are drawn as pinwheels: every stitch starts at one point and the round is pushed far outward. | high (about 20 vintage pieces) | Beeton rosettes 4/6/8, petal-5, trefoil-3, wheel-10, Riego rose, Rundall fan | **(i-b) done** (owner's decision); the radius part stays, see below |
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

So the code was left as it was at first.

If one is chosen, (i-b) is the safest: no presets change, and the vintage pieces it changes all read better. The flower case would need a second criterion. A real covered loop makes a scallop, with the bases spread along the loop and the tops fanned, which is neither the current drawing nor (i).

## Decision: (i-b) is implemented

The owner chose (i-b). In `layout.ts` (the `fanJ` precompute), a fan in a loop of 5 or more chains is no longer drawn from the loop's middle when its round is a **covering round**. A covering round is a radial round that has no chains and no picots of its own (a counting chain does not count as one of its own). Each stitch of such a fan is seated at its own place along the loop. The fans of every other round are unchanged.

**What changes:** only the start points of the legs. The radii and the stitch tops do not move. (i-b) therefore removes the pinwheel of converging legs, but it does not pull an over-full round back in. Only the room rule does that (see the trial below).

**Charts changed:** 23 of 353, measured by comparing the SVGs with the same tree with (i-b) switched off. No presets or generated pieces change.
- corpus (16): Beeton antimacassar-circle-8, cone-star-7, layered-rose-6, mesh-wheel-8, petal-rosette-6, point-star-6, rosette-4, rosette-6, rosette-8, star-16, trefoil-3, wheel-10; Caulfeild raised-rose-6 and raised-rose-8; Priscilla star-medallion-8; Riego medieval-rose-6
- fixtures (7): blocking/vintage_cone_star_7, vintage_petal_rosette_6, vintage_rosette_8, vintage_star_16; earlier/gap_flower, earlier/layered_flower; n10/first_slst_close

The count was 22 when the options were prototyped. Two Caulfeild roses and an n10 fixture have been added to the corpus since then, and they change. The two HNM pieces in the prototype's list do not change with the final rule.

**Tests** (`review8.test.ts`): rosette-8 rounds 6, 9 and 12 have 8·m distinct leg starts, and rosette-6 round 2 has 66. Both tests failed before the change. A third test checks that the shell-fan preset keeps its fans.

### gap_flower under (i-b)

Round 3 of gap_flower is `*(sc, hdc, 3 dc, hdc, sc) in next ch-5 sp* x8`.
- **Unchanged:** the stitch tops (for example, sc at r 4.72, dc at r 6.91), the round radius (5.91) and the next round.
- **Changed:** before, all 7 legs of a petal started at one point (r 2.40, the loop's middle). Now they start spread along the loop, over 94.5° to 130.5° for the first petal. The leg lengths go from 2.58 / 3.28 / 4.54 to 2.33 / 3.18 / 4.52.
- **Result:** the petal keeps its graduated outline at the tops, but it is no longer a fan. It reads as 7 nearly parallel spokes, and these stand next to the spokes of the neighbouring petal. The eight petals merge into one comb.

**Cheap fix tried and not kept: seat only fans of a single stitch type.** It restores gap_flower (one leg start per petal), and it was tested. But it also reverts 10 of the 23 charts:
- the reverted charts are antimacassar-circle-8, layered-rose-6, petal-rosette-6 (corpus and fixture), point-star-6, wheel-10, Riego medieval-rose-6, both Caulfeild roses and gap_flower; only 13 changes would remain;
- all of these have graduated petals such as "(dc, 4 tr, dc)";
- wheel-10's round 4, "(dc, tr, 3 dtr, tr, dc) in ch-7", is built exactly like gap_flower's round 3, and the review had counted wheel-10 as a gain of (i-b).

No one-line rule separates gap_flower from wheel-10, so the owner has to choose:
- **(a)** keep (i-b) as it is: 23 charts, and gap_flower becomes combs;
- **(b)** keep graduated petals as fans: 13 charts change, and gap_flower, wheel-10 and the petal rosettes stay fans.

The code for (b) is a one-line extra condition: `cluster.every((id) => graph.nodes[id].type === graph.nodes[cluster[0]].type)`.

## Root-fix trial: less room per sc (report only, no code kept)

**Question:** the radius of a round is at least the room its items need, totalLin / (2π · 0.96). An sc is given a half-width of 0.32, but its drawn cross is only about 0.3 wide. The trial asks what happens if an sc's room is made narrower.

**How it was run:** in a copy of the source tree outside the repo, the room half-width of a plain single-leg sc was changed. Cluster, popcorn and puff stitches, and other stitch types, were left alone. Two values were tried: 0.26 (the cross plus a small gap) and 0.22. All 353 charts were then compared with the current code, with (i-b) in place.

| sc half-width | charts whose SVG changes | of these, presets / generated | pieces more than 5% smaller | more than 10% smaller | slightly larger (≤ 0.8%) |
|---|---|---|---|---|---|
| 0.26 | 285 | 133 | 20 | 10 | 36 |
| 0.22 | 285 | 133 | 24 | 15 | 37 |

- **Most charts change only in spacing.** Their sc stand closer together along the round, and the other items get the freed arc. The radii do not move, because most rounds already sit at their natural height. Examples: flat_sc_circle, sc_sphere, simple_doily, classic-12, classic-granny, uk-terms-wheel-16 and simple-coaster keep every round radius to 2 decimals.
- **Where the room rule set the radius, the round comes in:**
  - gap-wheel-28, round 2: r 5.94 → 4.86. This is its natural height, at both widths, and the long V legs of J2 disappear.
  - rosette-8, outer round: r 7.64 → 6.21 (6.15 at 0.22). The piece goes from 37.4 to 31.9 wide.
  - rosette-6: rounds r 6.97 / 16.51 / 20.66 → 5.66 / 13.39 / 16.76. The piece goes from 43.2 to 35.6 wide (31.7 at 0.22).
  - Also smaller: hyperbolic_plane (−18% at 0.26), ring_overcrowded (−17%), petal-5 (−16%), flower-4 (−15%), Dillmont hexagon-6 (−14%).
- **On the sheet:** the over-full rosettes become more compact, and their legs are shorter but still long. The trial halves J1 but does not remove it. Flower-4's scallops get crowded at 0.26.

**Cost:** 285 charts change, 133 of them presets, so every saved design's chart would look different. Pattern text is unaffected, since this is drawing only. If wanted, 0.26 is the gentler value. Because 0.22 gains little over 0.26, the effect has nearly saturated: the remaining length comes from the fan geometry, not the room rule.

## Merge blockers fixed, and the four pieces added on 2026-12-08

**vintage-riego-vine-leaf-3, round 3: two chains 0.03 apart (fixed in the layout).**
- **The round:** round 3 runs "ss in next 2 sts, sk next 4 sts, ss in next 2 sts" down into the notch between two lobes.
- **The cause:** slip stitches that travel over the round below are placed on their stitches but take no room in the angle solver. The leaf tip next to the notch is crowded, and it pushed the following sc (node 211) 20° back, behind the last slip stitch.
- **The effect:** the loop "ch 4" that leads to the sc ran backwards past it and met the next loop at the same point.
- **The fix (`layout.ts`, before `solveOrdered`):** in a closed radial round, the two items either side of such a run keep at least the stretch of course the run covers (from its first to its last stitch below) open between them.
- **Charts changed:** vintage-riego-vine-leaf-3 only, out of 357 compared.
- The leaf as a whole is still a poor drawing. It is worked in turned rounds on three unequal loops and drawn on a circle, so round 2's petals are long converging fans. A leaf frame would be a separate task.

**vintage-corticelli-1919-oval-cover: "Foundation span 94 > 2π" (the test's scope, not the layout).**
- A stadium's foundation chain is laid out on purpose as a straight line, with its course in chart units: 95 chains span 94.
- The check "a closed round fits in one turn" was applied to this open chain. No corpus piece before had a stadium foundation longer than 7 chains, so the check never fired.
- In `layout.test.ts`, the span check now applies only to closed rounds. For a stadium's foundation it is replaced by the check that the foundation actually satisfies: every chain lies on the line.

**Review of the four new pieces** (all now pass the chart tests):
- **corticelli-1919-oval-cover:** reads correctly.
  - The long sides are clean, and the 6-dc corner fans step out round by round.
  - The right cap's fans sit about 30° above the axis, while the left cap's sit on it. This follows the round starts in the text, not a fault.
  - The stitches between the cap fans lean as long slanted legs over two or three round bands. Low severity.
- **corticelli-1919-wedge-wheel-8:** reads correctly.
  - The spokes of rounds 2-6 and the 8 wedges are clear.
  - In rounds 7-9, each wedge's dc converge on one or two points (from "4 dc in next st" growing to 32 per wedge), so the wedge roots are broom-like. Low severity, the same family as J1.
- **priscilla-1914-fan-medallion-16:** reads correctly. Round 4's shells, "(dc, 5 tr, dc) in ch-3", stay fans, since their loop is under 5 chains.
- **priscilla-1912-layered-rose-6:** **defect, medium.**
  - Rounds 8, 10 and 12 start with "ch N (loop)" before their first sc, so the first loop of each round spans the seam.
  - Rounds 9, 11 and 13 put a petal into that seam loop, and it is drawn crushed into a narrow strip along the seam (top left on the chart). The round numbers 7-13 float in the empty sector beside it.
  - The other five petals of each round are fine. Not fixed here.
