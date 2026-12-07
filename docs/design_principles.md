# Design principles measured from the vintage corpus

_Research note, 2026-12-07. Companion to `docs/round_catalogue.md` (the round types to add). Read-only
research: no generator code was changed._

## Method

* **Sample.** Every `data/corpus/*.cro` was parsed with the app's own miner and compiler
  (`core/mine/minePattern`, `core/notation` `compilePattern`) and checked with
  `core/flatness/analyzeFlatness` on `thread-10_1.5mm`. The flat in-the-round pieces were kept:
  **55 pieces, 41 of them vintage, with 306 vintage rounds**. Excluded: pieces in rows, the
  multi-part projects, and stuffed or deliberately non-flat pieces (tatting ball, butterfly body,
  ornament, the cup and ruffle teaching pieces). Numbers below are for the 41 vintage pieces unless
  stated.
* **Definitions.** A round is *open* when chains / (chains + stitches) ≥ 0.3, otherwise *dense*.
  The *repeat count* of a round is the number of repeats of its main group (the miner's repeat
  count). Positions are given as round index / number of rounds (0 = centre, 1 = edge). `e` is the
  analytic flatness value of `spec/flatness.md`.
* **Scripts.** Scratch scripts only (not in the repository): a dump of every round (labels, keys,
  stitches, chains, heights, e) and seven small metric scripts. Numbers counted by script are marked
  *(script)*; numbers read by hand from round texts are marked *(read)*.
* **Strength.** **Solid** = seen in many pieces (roughly 10 or more, or the large majority of
  rounds); **thin** = 1–3 pieces, or a rule inferred from a handful. Between the two the count is
  given and the reader can judge.
* **Bias to keep in mind.** The vintage corpus is mostly small thread rosettes and doilies from
  Beeton 1870, White 1888, Kerzman 1883, Rundall 1915 and the Priscilla books. 25 of the 41 pieces
  have 7 rounds or fewer. Rules about large doilies rest on 11 pieces.

Each principle ends with **Rule** (what a generator should do), **Spread**, **Strength**, and
**Today** (what the generators do now).

---

## P1. Hold the repeat count; grow by lengthening chains and adding stitches per repeat

* Of 186 transitions between successive open or feature rounds, **149 (80 %) keep the repeat
  count** *(script)*. Clean ×2 steps: 5. Halving steps (a point round on every other loop): 9.
  ×1.5 steps: **0**.
* Within a held count, loops lengthen with the radius: the layered loop rose ch 4, 6, 8 … 14
  (+2 per tier), the Beeton rosette-8 ch 5 → 11 → 17, star-16 ch 11 → 15, petal-rosette
  ch 5 → 7 → 11 *(read)*.
* **Rule:** after the centre, keep the order n; for each new open round, lengthen the loop
  chain so that loop length / arc per loop stays near 1.1 (P6), or add stitches per repeat.
  Change n only at the planned re-cut (P2) or by halving for a point round.
* **Spread:** 80 % hold; the remainder are mostly the P2 jumps and the halvings.
* **Strength:** solid (41 pieces).
* **Today:** `mandala/grammar.ts` `nextOrder` changes the count by ×2 (or ×1.5 for n = 8, 10)
  as the main growth device; doily layers also re-count often. This is the largest structural
  mismatch with the vintage pieces.

## P2. Re-cut once, late, by a large factor, onto a solid or covered round

* **19 large jumps** in the repeat count *(script)*: 7→42, 8→44, 6→48, 4→34, 6→12, 12→39, 6→16,
  3→24, 11→22, 8→16, 8→21, 11→20, 16→64, 15→48, 8→16, 8→24, 12→40, 8→48, 12→24.
  Multiplier ×2 to ×8.5, **median ≈ ×3**.
* **15 of 19** happen on a stitch-only round (covering 9, solid 4, points 2) — the solid round
  resets the count so any divisor can be chosen.
* Position of the jump: **median 0.83** of the piece. Ratio of last to first repeat count per
  piece: 1.0 in 23 of 38 pieces; the others 1.25 – 8.
* **Rule:** plan at most one re-cut; put it in the outer fifth, after a covering or solid round
  whose stitch count is divisible by the new count; choose a factor of 3–6, then a fine net of short
  loops (catalogue #31) to the edge.
* **Spread:** ×2 – ×8.5; position 0.5 – 1.0 (most 0.7 – 0.9).
* **Strength:** solid (19 jumps in 17 pieces).
* **Today:** no generator re-cuts by more than ×2.

## P3. Alternate dense and open, with open rounds becoming commoner outward

* Alternation rate (an open round next to a dense one) **42 %** of adjacent pairs *(script)*.
* Run lengths. Open runs: 1 round ×37, 2 ×14, 3 ×7, 4 ×7, 5, 6 and 9 once each. Dense runs:
  1 ×45, 2 ×12, 3 ×4, 4 ×2, and one each of 5, 6, 11, 20 (the solid discs).
* Share of open rounds by third (centre → edge): **41 %, 49 %, 62 %**. Last round open in 24
  of 41 pieces.
* **Rule:** single-round alternation is the default (most runs are 1); allow open runs of 2–4 in
  the outer half; make the outer third mostly open.
* **Spread:** runs 1–4 cover 90 % of runs.
* **Strength:** solid.
* **Today:** the mandala grammar grades zones 3 → 2 → 1 rounds — in the right range; the doily
  composer has no outward gradient for openness.

## P4. Close an open round with a filling round straight away (often)

* An open round followed at once by a round that fills its loops: **about 31 cases** *(script)*
  — chain loops → covered 9, chain loops → fans 10, spokes → covered 12.
* Coverage ratio of a covered loop: **median 1.38 sc per chain** (quartiles 1.23 – 1.6, range
  0.71 – 3.0, n = 29). Fans: **median 1.27 stitches per chain** (1.0 – 2.0, n = 14). In the
  layered rose, fan dc = chain length + 2 sc.
* **Rule:** when covering a ch-c loop with sc, use round(1.4·c) sc (1.25 – 1.6 is safe); with a
  fan of dc, round(1.3·c) dc. Use loops longer than the arc (P6 > 1.5) before a covering round.
* **Spread:** as above.
* **Strength:** solid.
* **Today:** `covered` exists; the ratio used should be checked against 1.38.

## P5. Most rounds are short stitches; tall stitches are rare and specific

* **184 of 306 rounds (60 %) use sc only** *(script)*. One stitch height in 256 rounds, two in 38,
  three or more in 12.
* Tallest stitch per piece: dc 22, tr 8, sc 9, dtr 2.
* Where tall stitches appear: spokes (P11), fans, clusters and the graded points of P8.
* **Rule:** default to sc (thread) for covering, nets and bands; spend tall stitches on spokes,
  fans and clusters; use one height per round unless the round is a point, fan or crown.
* **Spread:** sc-only share by third is roughly even (not computed separately; impression).
* **Strength:** solid.
* **Today:** the mandala and doily layers favour dc and tr rounds; the vintage look is sc-heavy.

## P6. Loop length about one arc

* Chain length of a loop divided by the arc per loop at that radius: **median 1.11** (quartiles
  0.75 – 1.53, range 0.35 – 3.84, n = 71) *(script)*. Loops that a covering round fills next are
  the long ones, mostly above 1.5.
* **Rule:** size a net loop at 0.8 – 1.5 × arc; a loop that will be covered at 1.5 – 2.5 × arc.
* **Strength:** solid.
* **Today:** loop lengths are chosen per layer; not tied to the arc.

## P7. Solid core is small

* First rounds *(script)*: solid sc 18, sc loop centres 9, dc spokes 5, solid dc 5, tr spokes 3,
  dtr 1. Solid sc into a chain ring: **median 2.0 sc per ring chain** (range 1 – 3, n = 17).
  First rounds hold 3 – 44 stitches; loop centres 3 – 9 repeats.
* Solid rounds before the first open round: 1 round in 13 pieces, 2 in 4, 3 in 1, 4 in 2.
* The core's radius is a **median 21 %** of the final radius (range 5 – 60 %).
* **Rule:** make the solid centre 1–2 rounds and about a fifth of the radius; ring of c chains
  takes 2c sc.
* **Strength:** solid.
* **Today:** compatible; the doily `centre` and mandala hubs are in range.

## P8. Points are worked back along a chain, graded from short to tall

* 13 point rounds in 7 pieces *(script + read)*: chain 5 – 11, stitches back = chain − 1; graded
  short → tall (sc → dc → tr, up to dtr) in 8 of 13. The base on the solid round is 5 – 8
  stitches per point; point length / base ≈ 1.2 – 1.4 (7/5, 10/8, 6/6).
* The pieces with points lean one way (rotation only: cone-star, point-star, star-16, star-petals,
  point-rosette, Kerzman leaf, White mat leaves).
* **Rule:** chain 1.2 – 1.4 × base, work back with heights rising toward the base; allow a chiral
  (rotation-only) variant; also offer the straight even spike (catalogue #17).
* **Strength:** moderate (7 pieces).
* **Today:** `points`, `gradpoints` cover the graded form; the straight form and the chiral
  reading are missing.

## P9. Picots: edge first, inside as bands or anchors

* 16 of 41 pieces have picots, in 21 rounds: **12 on the last round, 9 inside** *(script)*.
* Inside picots sit at positions 0.33 – 0.83 and are either picot bands (sc 5 – 15 then a ch-4/5
  picot) or picots that the next round anchors into (White wheel Rnd 4 `sc in next picot`,
  antimacassar Rnd 7 `dc in next picot`).
* Size ch-4 / ch-5; ch-7 only as the middle of a graded triple. Spacing on bands 4 – 15 stitches.
  Trefoils: 3 picots per dc.
* **Rule:** picots at the edge by default (40 % of pieces); inside picots only as a band with 4 – 15
  sts between, or as anchors for the next round; graded 5-7-5 triple for crowns.
* **Strength:** solid for the edge, moderate for the inside forms.
* **Today:** `picot`, `picotloops`, `picotjoin`, `picotarch`, `trefoil` exist; graded triples and
  anchored picots do not.

## P10. Edge finishes: loops and picot-loops in small pieces, points and fans in large ones

* Last-round family *(script)*.
  * Small rosettes (≤ 7 rounds, 25 pieces): loops 7, picot-loops 5, fans 4, trefoil 3, other 2,
    and one each of picot-arches, mesh variant, covered, points.
  * Doilies and medallions (≥ 8 rounds, 11 pieces): other 2, loops 2, points 2, picot-loops 2,
    covered 1, wedges 1, trefoil 1.
  * Solid discs: fans, colour work, solid. Polygons: solid, other.
* **Rule:** for small pieces weight loops and picot loops ≈ 50 %, fans ≈ 15 %, trefoils ≈ 10 %; for
  large pieces spread evenly over loops, picot-loops, points and fans.
* **Strength:** solid for small pieces, thin for large (11 pieces, no family above 2).

## P11. Spokes come early

* Spoke rounds by round number *(script)*: round 1 – 9, round 2 – 6, round 3 – 5, round 4 – 4,
  round 5 – 2, round 6 – 2.
* Vintage spoke starts reach tr and dtr with ch 1 – 5 and up to 24 spokes (catalogue #33).
* **Rule:** put spoke rounds in rounds 1 – 4; allow tall spokes with long chains in round 1.
* **Strength:** solid.

## P12. A feature tier takes a third to a half of the radius, after a ground of a fifth to a half

* *(script, radii from the flatness r)*:

  | piece | tier | tier start → end (mm) | tier share of radius | ground before |
  |---|---|---|---|---|
  | star medallion | wedges Rnds 6–10 | 31.4 → 70 | 55 % | 45 % |
  | plate doily | wedges Rnds 6–14 | 24.8 → 80 | 39 % of 141.6 | 18 % (then a 6-round net, 43 %) |
  | Irish doily-16 | wedges Rnds 9–12 | 44.9 → 69.5 | 33 % of 74 | 61 % |
  | Kerzman leaf | leaves Rnds 4–7 | — | 29 % | 23 % |
  | White mat leaves | leaves Rnds 3–6 | — | 44 % | 21 % |

* **Rule:** one feature tier per piece, 30 – 55 % of the radius, starting at 20 – 60 % of it.
* **Strength:** thin (5 pieces).

## P13. Solid → lace → solid in big doilies

* *(read)* Plate doily 135 dc → 105 → 90 (`5 dc, ch 4, dc, ch 4`) → counterchange Rnds 12 – 13
  → Rnd 14 closes with 240 dc (`5 dc in each ch-5`). Irish doily 192 → 112 → 96 → 80 → 80,
  ending open. Star medallion 128 sc → 96 dc wedges 12, 12, 12, 8, 4, ending open. White tidy
  160 dc → 112 tr blocks with ch-3 bars → 6-dtr groups.
* Stitch counts **fall** through the lace tier and are made up by chains; a solid round after it
  resets the count (and allows the P2 re-cut).
* **Rule:** in a feature tier let stitches per repeat fall by about 2 per round while the bars
  lengthen by 1 chain; close with a solid round sized by P4.
* **Strength:** thin (4 pieces), but consistent.

## P14. Corners: +8 for sc squares, +12 for hexagons, and circle-to-square in one round

* *(read)* Dillmont hexagon +12 per sc round (3 sc in each of 6 corner sts). Kerzman square +8 per
  sc round (3 sc in the corner st, turned BLO ridges); its open rounds use `(dc, ch 5, dc)` corners,
  then `(dc, ch 7, dc)` in the middle ch of the corner loop. White tidy +24 per dc round
  (`(3 dc, ch 3, 3 dc)` corners; the flatness rule calls it ruffle). Priscilla square medallion
  squares a 16-spoke circle in one round (catalogue #25). Granny originals +12 per round.
* **Rule:** sc square +8, sc hexagon +12; for an open square put the corner V in the corner
  chain of the round below and lengthen it by 2; a round circle may be squared in one round by
  filling 3 of 4 loops per side and bridging the fourth.
* **Strength:** thin (4 vintage pieces).

## P15. Colour is rare in vintage pieces and, when used, structural

* *(read)* 4 – 5 pieces: Dillmont tapestry star; Lambert colour border on the last 3 of 21
  rounds; White cosy rosette with a colour per round (A, B, C, A); Lady's linked ring with a colour
  per round; C&D "edge of blue" on mats (PDF p. 37).
* **Rule:** colour either per round (cycling, 3 colours with a return) or as a figure inside the
  round (catalogue #23); a contrast edge of 1 – 3 rounds.
* **Strength:** thin.

## P16. Odd orders are normal

* Dominant repeat count per piece *(script)*: 4 ×4, 5 ×4, 6 ×7, 7 ×1, 8 ×10, 10 ×1, 11 ×3,
  12 ×3, 15 ×1, 16 ×1, 24 ×2, 25 ×1. Odd primes (5, 7, 11) in 8 pieces; 15 and 25 once each.
* Many vintage pieces read as rotation-only (group C) in the analyser; dihedral in about 12.
* **Rule:** allow orders 5, 7, 11 and 15 as freely as 6 and 8; allow chiral (C_n) designs.
* **Strength:** solid for odd orders; the C vs D split depends on the analyser reading and is
  approximate.
* **Today:** doily symmetry range [5, 16] already includes them; mandala defaults are 6, 8, 8, 12.

---

## What to build next

Ordered by how much each item widens the range; catalogue numbers in brackets.

**Doily / mandala**

1. **Count-holding growth with one late re-cut** (P1, P2, P6; catalogue #31). Change
   `mandala/grammar.ts` and the doily composer so that n is held and chains lengthen, with a single
   ×3 – ×6 re-cut onto a covered or solid round at 0.7 – 0.9 of the radius.
2. **Pineapple panel with multiplying shell columns** [#1, #2]. A two-tier pineapple edge tier.
3. **Counterchange / lily exchange tier** [#3, #4, #32]. One "exchange" tier with three
   variants: dc counterchange, sc wedge / dc fan, solid block / lily fan.
4. **Oval start and oval rounds** [#10]. A new piece shape (needs a declared shape, §3.11).
5. **Radial insertion columns with diamonds** [#6] and **wedge points crowned by a tall fan** [#7].
6. **sc-heavy defaults and covering ratios** (P4, P5): covering at 1.4 sc per chain, fans at 1.3.

**Snowflake**

7. **Spike forms from a solid body**: widening block gathered into a spike [#9], straight spike
   between blocks [#17], and the Clark star lattice [#5] as a body.
8. **Picot crowns**: picot cluster on a loop's middle chain [#21] and the 5-7-5 crown [#20].

**Motif**

9. **Squares from circles**: circle-to-square in one round with corner bars [#25], dtr-group
   start with corner V into the corner chain [#26], deep dtr fan border [#28]; then fan split and
   gather [#8] and the notched Irish band [#19].

**Edging**

10. **Clover rings mid-row and knot-stitch scallops** [#29, #30]; then the roll-stitch cluster
    [#11] (all expressible today, §3.13 and §3.15).

Further items, lower priority: loop-cluster rose petals [#13], cluster ring growing by legs [#22],
tapestry colour star for the mandala [#23], open hub on a long chain ring [#24], White leaf tiers
[#16], studded cover [#18], filet points [#12], rows-centre squares [#27], tall spoke starts [#33].

## Uncertainty

* The 41-piece sample is dominated by small Beeton/White/Kerzman rosettes; P10 (large pieces),
  P12, P13, P14 and P15 rest on 1 – 11 pieces.
* "Open" uses a single threshold (0.3); its sensitivity was not tested, so P3's percentages should
  be read as approximate.
* Repeat counts come from the miner's repeat detection; a few pieces with nested repeats may be
  miscounted, which would affect P1/P2 by a handful of transitions.
* `e` values depend on the `thread-10_1.5mm` stitch table.
