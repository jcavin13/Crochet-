# Analytic flatness check, v0.4.3 — v0.4.4 opt-in (v0.3 + the circle rule recalibrated on vintage doilies; v0.4.1: points finished later, single chains, picots, followed scallops; v0.4.2: polygon sides pack, stars are circles; v0.4.3: crowded chain rings, the side check on ovals)

A fast, closed-form prediction per round — no simulation — of whether a piece worked in the
round lies flat, cups (too few stitches: positive curvature) or ruffles (too many: negative
curvature), and by how many stitches. Implemented in `app/src/core/flatness` and mirrored in
`lab/` for the reports. Constants are in `sim_config.json → flatness`.

Three rules, chosen per round from the graph alone (`RoundFlatness.shape`):

| shape | rounds | rule |
|---|---|---|
| `circle` | rounds worked round a centre (the default) | the circle rule below |
| `polygon` | squares, hexagons, octagons… worked from the centre, from their first cornered round on | the polygon rule ("Polygons") |
| `border` | rounds worked round a piece made in rows (notation.md 3.9) | edge fit per side + corner rule per corner ("Borders") |
| `rows` | rows, foundation chains | none (`n/a`: no centre) |

**Lab mirror** (`lab/src/crolab/flatness.py`, issues F2/F5). The lab mirrors the circle rule
(v0.4.3 with the crowded chain ring; `rule="v0.3"`, `"v0.4.1"`, `"v0.4.2"` as in the app, and the opt-in `"v0.4.4"`) and,
since 2026-12-12, the **polygon rule** below (detection through `outline.polygon_info` — guided and
unguided, the per-version corner threshold `corners=`, `detect_stadium_rectangle`, `star_polygon`;
squaring, base and plain rounds; v0.4.2 side packing). Not mirrored: the **border** rules (rows),
mid-round ring crowding, the oval side check, and the corner edit in polygon messages (the lab says
"corners are about 2 stitches over", without "use … in each corner"). Pinned two ways: the 7
fixtures' `<name>.flatness.json` (circle rounds only), and the parity references
`spec/fixtures/extra/flatness/*.cro` (crowded rings, squares, hexagons, octagons, a star, a
rectangle in the round, generated motifs; `.half.flatness.json` at `corners: 'half'`; `.v044.flatness.json` under rule v0.4.4 for every file), written by
`app/src/core/flatness/labparity.test.ts` and asserted by `lab/tests/test_flatness.py`
(`test_lab_parity_with_typescript`): class, shape, e_min, e_max, e, rho, r and the rule.

**v0.4 in one paragraph.** v0.3 compared every round with a circle of radius "the radius handed on
plus the round's height". On real blocked doilies that was wrong on 70 of 155 calibration rounds,
almost all false ruffles. v0.4 keeps the comparison (course against the circumference it has to
fill) but measures that circumference from what each stitch is actually worked into, lets
stitches on a chain or ring pack, lets fans scallop, leaves radial points alone, and gives a
round that is only a little too full a third outcome, **flat after blocking**. Section "The circle
rule, v0.4" below; the v0.3 definitions that follow stay the reference for `rho` and `r`.

## Idea

A flat disc has circumference 2πr at geodesic radius r. Round k sits at radius
ρ_k (sum of the heights of the rounds so far) and offers a course length C_k (sum of the widths
of its stitches). By Gauss–Bonnet, C_k < 2πρ_k means positive total curvature inside round k
(cup); C_k > 2πρ_k means negative (ruffle).

## Definitions

For round k (index from 1; only rounds worked around a centre — for rows the result is `n/a`):

* **Course elements**: stitch-counting nodes (notation.md 3.8) contribute their width w (a turning
  chain that counts as X contributes the width of X); chain
  nodes that belong to a chain space of this round contribute between `chain_slack_min`·w_ch
  (a sagging loop) and w_ch (taut). Turning chains, slip stitches and picots contribute nothing.
  This gives C_k^min, C_k^max, and a nominal C_k using `chain_nominal`·w_ch.
* **h̄_k**: mean height of the stitch-counting nodes of the round (if the round has none — a round
  of chains and slip stitches only — h̄_k = 0).
* **Start radius r_0**: magic ring: 0. Chain ring of n chains: n·w_ch/(2π). (No ring: 0.)
* **Stitch-top radius** ρ_k = r_{k−1} + h̄_k. Exception, round 1 into a magic ring:
  ρ_1 = max(h̄_1, C_1/(2π)) (same rule as physics.md), so round 1 is flat by construction.
* **Arc rise**: if the round has chain spaces, the chord available to each is
  d = max(0, 2πρ_k − Σ stitch widths) / (number of spaces); the mean space has chain length
  L = (mean chains per space)·w_ch. If L > d the loops stand outward by
  rise_k = ½·sqrt(L² − d²); otherwise rise_k = 0.
* **Radius handed to the next round** r_k = ρ_k + rise_k.

## Classification

```
e_max = C_k^max / (2πρ_k) − 1        e_min = C_k^min / (2πρ_k) − 1
cup     if e_max < −tol     → short by  (2πρ_k − C_k^max) / w̄   stitches
ruffle  if e_min > +tol     → over by   (C_k^min − 2πρ_k) / w̄   stitches
flat    otherwise
```

w̄ = mean width of the round's stitch-counting nodes (or of its chains if it has none). For solid
fabric C^min = C^max = Σw and this reduces to "N_k versus 2πρ_k / w" — about +6 per round for sc,
+8 for hdc, +12 for dc. Also reported: the incremental ratio
g_k = (C_k − C_{k−1}) / (2π·(ρ_k − ρ_{k−1})) − 1, which says whether *this round's increases* are
right for flat regardless of earlier rounds (g = −1: a tube; g = −0.5: a 60° cone).

## The circle rule, v0.4 (decision D2)

Polygon and border rounds are judged exactly as before. Every other round worked round a centre
is judged by the rules R1–R6 below (`analyzeFlatness(graph, params)`; `{ rule: 'v0.3' }` gives the
previous rule, which the designer's predictor still mirrors). Constants in `sim_config.json →
flatness`: `tol` 0.10, `chain_slack_min` 0.3, `chain_nominal` 0.85 (unchanged), **`pack_min` 0.6**
and **`block_tol` 0.20** (new).

**What does not change.** `rho`, `r`, `cMin`, `cMax`, `c` and `g` keep their v0.3 definitions
(above): the sim network, the embedding and the blocking reference read them as radii and course
bands, and they are not verdicts. What v0.4 changes is `class`, `eMin`, `eMax`, `e`,
`stitchesOff`, `stitchesNominal`, `slackOnly` and `message` of circle rounds; it adds
`afterBlocking` and `fit` (`CircleFit`: base, rho, need, needMax, top, kind, packed).

* **R1 — the base is what the stitches are worked into.** Each stitch sits on its anchor: the
  stitch-top outline of the round it is worked into (any earlier round, not only the one below);
  a chain loop at the loop's radius (also a stitch worked into one chain of the loop, "dc in 3rd ch
  of next sp"); a chain node at its round's loop radius; a ring, or one chain of a chain ring
  ("tr in 2nd ch of ring"), at the ring's radius. *v0.4.1:* a **picot** at its round's stitch-top
  radius (ρ of that round): a picot is a small loop closed at the top of the stitches, and a
  stitch worked through it sits there, not out on the round's chain loops (`loop4`). A stitch
  joining a **point** sits out on the point (R5). A stitch worked **between two stitches**
  (`{node: a, between: b}`, notation.md 3.13) sits midway between them: on the outline of their round,
  as a stitch into a would; on a point only when a and b are both on it, at the mean of their places;
  following a scallop (R4) when either of them is a top inside it. Heights and widths of all stitch
  types (trtr and qtr included) come from the shared table (`spec/stitch_params.json`).
  The round's base is the mean over its stitches; ρ = base + h̄, need = 2πρ.
  A loop of chain length L over a gap d holds one stitch at the apex of a V (½√(L² − d²), the
  v0.3 rise); m ≥ 2 stitches spread along it hold it as a circular arc and sit at their mean
  height on that arc (`loopRise(L, d, m)` — docs/flatness_radius_note.md: 5 stitches on a ch-7
  loop sit about a third lower).
* **R2 — rounds worked into a ring** (and the first round of a piece) — into the ring or into its
  single chains (*v0.4.1*; "(tr, ch 1, tr, ch 1) in each ch of a ch-4 ring" is a ring round, not
  stitches worked back along a chain, R5). The stitches sit on the ring and fan out: ρ₁ = Σ(widths + chain spokes at nominal)/2π, clamped to what the ring allows —
  a magic ring opens to any size (≥ h̄); a chain ring of radius r₀ closes to `chain_slack_min`·r₀
  but does not open past r₀ (ρ₁ ∈ [slack·r₀ + h̄, r₀ + h̄]).
  *v0.4.3 — a crowded ring:* when the round would ruffle on the ring at its own size (e_min > tol)
  and its stitches, pushed together to `pack_min` (R3), are longer than the ring, the ruffle test
  takes the ring as large as those packed feet: e_min = C_min / (2π(pack_min·Σw/2π + h̄)) − 1.
  Only e_min moves; ρ₁, e, e_max and what the round hands on stay at the ring's own size, so no
  later round moves. "ch 8, join, 24 sc in ring" (White's fringe wheel) and Beeton's "ch 22, 44 dc
  [UK; US sc] in ring" (point rosette) lie flat with their stitches pushed together; no other committed round changes, not
  even numerically (a round that fits its ring is not touched). It is the analytic form of the
  blocked view's rule that a ring round is crowded round its centre, not folded (physics.md §7.3).
  It means a round of stitches into a chain ring practically never ruffles: no committed piece or
  test has a ring round that truly ruffles, so that side is unverified. `rule: 'v0.4.2'` reads rings
  as before. Mirrored in the lab (F5; parity references `fringe_wheel`, `point_rosette`,
  `crowded_ring`).
* **R3 — packing and loops.** Stitches worked into a chain space or a ring — or, *v0.4.1*, into one
  of its chains ("dc in each ch of next ch-7 sp") — sit on the chain and can
  be pushed together to `pack_min` of their width (C_min); so can stitches worked one into each
  stitch of a round that is itself packed (`packedTops`). A chain loop contributes between
  min(`chain_slack_min`·L, d) — a loop longer than its gap stands out as an arc and need give
  the course no more than the gap — and L (taut). A round flat only by packing is **flat** (packing
  stitches on a chain is ordinary crochet; message "lies flat with its stitches pushed together on
  the chain"); a round flat only by loop slack is still `slackOnly` ("flat (loose loops)").
* **R4 — scallops.** A round with at least two fans (3 or more stitches into one place) holding
  ≥ 2/3 of its stitches may bulge each fan into an arc over its share of the circle — at most a
  half circle and at most the fan's height (`arcLength(chord, min(chord/2, h))`) — or, for a fan
  worked over a chain loop that stands out, round that loop's arc (L + h·`loopTurn(L, d)`). That
  gives needMax ≥ need; the round is flat for any course in [need, needMax] (e = 0 there). The
  scalloped outline is handed on: a round worked (≥ 80 %) on the tops of a scalloped round needs
  that outline grown by its height (the circle part scales; a scallop keeps the length it has
  beyond a half circle — petal sides — and its tip flattens to an arc of radius R + h).
  *v0.4.1:* only for the scallops it **follows** — works into a top inside the scallop (not only its
  first or last stitch, the valleys): a round that works into the valleys and passes over whole
  scallops with chains ("tr in next st, ch 9, miss next 8 sts") spans their chords, so its need
  takes the scallops' extra length in proportion (followed scallops / scallops). A grown outline's
  scallops are the round's stitches on the fans' inside tops.
* **R5 — points.** Stitches worked back along a chain of their own round (not a chain space, not
  a chain of a ring, not a turning chain) stand radially, off the course: the round is flat by
  construction (e = 0) — "makes points that stand off the edge — they are shaped when the piece is
  blocked". *v0.4.1 — points finished later:* the point is the chain run worked back along (its
  chains from the base, where the run starts, to the tip) with the stitches standing on it; its
  chain i (from the base) is at ρ + (i − ½)·w_ch of the round that made it, a stitch on it at the
  place of what it stands on. A later round's stitches worked along the **other side** of a
  point's chain (`{node, part: "base"}`, notation.md 3.13) or on the **tops of a point's
  stitches** are part of the point when the round puts two or more on it — the second half of a
  leaf made in two rounds (Kerzman's leaf rosette Rnd 5/7, White's mat Rnd 4/6) or a round worked
  up one side of a point and down the other (Beeton's point star and cone star Rnd 4): radial, flat
  by construction. **One** stitch on a point (a sc in each leaf's tip, Kerzman Rnd 8) joins it:
  it is on the course, with its base out where it is worked into the point. A **slip stitch** worked
  onto a point (into one of its chains, either side, or on one of its stitches — the slip stitch at a
  leaf's tip) takes the place of what it is worked into, so a later stitch worked into that slip
  stitch ("1 s.c. in the cl.ch.st. which has been worked in the point", `sc in next sl st of Rnd 5`)
  is out on the point too. So is a **chain space made on a point**: its chains made between two
  nodes of the same round that are both on one point (the `ch 1` round a leaf's tip, between the
  last stitch up one side and the slip stitch down the other) — a later stitch worked into that
  space, or into one of its chains, sits at the mean place of those two nodes, not on the round's
  chain loops at the course. (The space still counts among its own round's chain loops.)
* **R6 — three outcomes.** `cup` if e_max < −tol (unchanged; no blocking band on the cup side —
  the teaching basket's Rnd 7 at −14 % and the sphere's Rnd 6 at −16 % must stay cups). On the
  full side: e_min ≤ tol **flat**; tol < e_min ≤ `block_tol` **flat after blocking**
  (`class: 'flat'`, `afterBlocking: true`: "lies flat after blocking: about N stitches over flat
  (+X %) — pin it out a little larger to take up the fullness"); e_min > `block_tol` **ruffle**.
  `block_tol` is the blocking verdict's firm-pinning range (`blocking.t2`).

`verdictLabel(r)` gives the words the UI shows: `flat`, `flat after blocking`, `flat (packed)`,
`flat (loose loops)`, `ruffle`, `cup`, `n/a`. `roundTypeOf(graph, r)` (`roundtype.ts`) names the
round's structure for the calibration table and is not used by the verdict.

**Rationale and evidence** (docs/flatness_recalibration.md). Calibration set: 20 vintage pieces
(155 circle rounds), every round "works after blocking"; true non-flat: the teaching ruffle and
cup and the fixtures hyperbolic plane, sc cone and sc sphere (29 rounds). v0.3: 70 / 155 vintage
rounds wrong. v0.4: 4 / 155, every true non-flat round still caught, the 126 CC0 rounds flat.
Hold-out (7 pieces, 63 rounds, evaluated without re-tuning): 34 → 4 wrong. Margins: the passing
vintage round closest to ruffling is +15 % against +20 %; closest to cupping −9 % against −10 %;
the true ruffle closest to passing +28 %; the true cup closest to passing −14 %.

**Set after looking at the data** (so the hold-out, not the calibration set, is the evidence for
them): `pack_min` 0.6 (from the ring rounds); the asymmetric band (no cup-side band); `block_tol`
0.20 = `blocking.t2`, itself set after looking (blocking P5). The structure of R1–R5 is physical
(anchors, rings, arcs, half circles); its constants are those of v0.3.

**v0.4.1** (same constants, no threshold moved) closes three classes v0.4 left open — leaves made
in two rounds, stitches into picots or single chains of an earlier round, "dc in each ch of sp"
rounds — with the R1, R2, R3, R4 and R5 additions marked *v0.4.1* above. Calibration 4 → 4 wrong
(of 159 rounds: the picot rosette's 4 rounds are now circle rounds, all flat), hold-out 4 → 0,
batch 4 9 → 2, every true non-flat round still caught, margins unchanged. The hold-out and batch-4
files have now been looked at and are no longer blind evidence (docs/flatness_recalibration.md).

**Known gaps of v0.4.1** (v0.4.3 closes the first: the crowded rings of white-fringe-wheel Rnd 1
and point-rosette-11 Rnd 1, R2 above). Still read as not flat, each judged against the blocked view
(issue V2, 2026-12-07): rosette-8 Rnd 3 (ruffle +20.4 %) and trefoil-3 Rnd 3 (+39 %) are over-full —
the blocked view agrees (firm pinning, 11–12 % for the piece); the rule is right about them and
only the class differs (the round's e_min is past `block_tol` = 20 %, the blocked piece is inside
the firm-pinning range), so nothing moved. Gap-wheel-28 Rnd 2 (+83 %, blocked view "13 % too full") is the same case with a
larger gap: the rule keeps its round 1 (28 tr in a ch-10 ring) at the ring's size, where the piece
opens it; handing the opened ring on (tried) turns 11 flat vintage rounds into cups, so it is not
done. Trefoil-3 Rnd 4 (cup) and white-fringe-wheel Rnd 5 (+33 %) are lag pairs — the round below
over-full or short — which only a two-round window would read, and every window tried breaks a true
cup (docs/flatness_recalibration.md "V2"). White-cosy Rnd 4 (+82 %, 48 sc on 24) is a ground-truth
confound (a frilled teapot-cosy rosette). Also open: a round of slip stitches and chains only (no
counting stitch) takes its base from the round before, not from what its slip stitches join
(white-mat Rnd 7 joins the leaf tips).

### Flags and messages

The classification and the numeric fields above (`class`, `eMin`, `eMax`, `e`, `rho`, `r`,
`stitchesOff`, `g`, …) are what the lab mirror and `expected.json` compare. Two extra per-round
flags, and one extra number, only change how a round is *described*:

* `stitchesNominal` = (C_k − 2πρ_k) / w̄ at the nominal course length, signed, for every
  classified round (`stitchesOff` stays 0 for flat rounds).
* `slackOnly` — the round is classified **flat only thanks to chain compliance**: its nominal
  excess e is outside ±tol, but the chain-slack band [e_min, e_max] reaches back inside it. Such a
  round lies flat only if its loops sag (e > tol) or are pulled taut (e < −tol). The chart band
  draws it hatched over the flat tint, labelled **flat (loose loops)**, and the designer's solver
  ranks such candidates after every truly flat one.
* `closing` — a cupping round that is far beyond "add a few stitches": its stitch count is lower
  than the previous round's (the shape is closing, as in a ball) or e_max < −50 % (`CLOSING_E`;
  a tube, cone or deep bowl). The absolute deficit is meaningless to a crocheter there.

Messages the UI uses (one per round, the first that applies):

| case | message |
|---|---|
| flat, \|e\| ≤ tol | `Rnd 7 lies flat.` or, when round(stitchesNominal) ≠ 0, `Rnd 7 lies flat (+3 sts, within tolerance).` |
| flat, points (v0.4 R5) | `Rnd 5 makes points that stand off the edge — they are shaped when the piece is blocked, not by this count.` |
| flat, afterBlocking (v0.4 R6) | `Rnd 9 lies flat after blocking: about 5 stitches over flat (+13%) — pin it out a little larger to take up the fullness.` |
| flat, packed (v0.4 R3) | `Rnd 1 lies flat with its stitches pushed together on the chain (+18% at full stitch width).` |
| flat, scallop (v0.4 R4), c > need·(1 + tol) | `Rnd 7 lies flat: its fans scallop the edge (+44% over a smooth circle).` |
| flat, slackOnly, e > 50 % | `Rnd 4 lies flat only if its chain loops take up the slack (+123% at nominal loop length) — expect long, floppy loops.` |
| flat, slackOnly, tol < e ≤ 50 % | `Rnd 4 lies flat only if its chain loops sag a little (+14% at nominal loop length).` |
| flat, slackOnly, e < −tol | `Rnd 6 lies flat only if its chain loops are pulled taut (−22% at nominal loop length) — expect tight, strained loops.` |
| cup, closing, decreasing | `Rnd 14 closes the shape (far under flat) — this is a 3D form, not a flat piece.` |
| cup, closing, e_max < −50 % | `Rnd 20 is far under flat (−60%) — this is a 3D form (tube, cone or deep bowl), not a flat piece.` |
| cup | `Rnd 7 will cup: about 4 stitches under flat (−11%).` |
| ruffle | `Rnd 7 will ruffle: about 4 stitches over flat (+11%).` |

`tol` is 10 %, so an sc circle that is +3 at round 7 is flat — the message shows the +3 so the
crocheter can still see it.

### Golden file

`npm run fixtures` (app) writes `spec/fixtures/<name>.flatness.json` — every round's `class`,
`e_min`, `e_max`, `e` (v0.4), `rho`, `r` (v0.3 radii, unchanged) (6 decimals) from this implementation; the lab's
`test_flatness_matches_typescript_golden` pins the Python mirror to it.

## Polygons (app and lab)

A flat n-gon of apothem a (inradius) has perimeter **2·n·a·tan(π/n)** — a square 8a against the
circle's 2πa (+27 %), a hexagon 6.93a (+10 %), an octagon 6.63a (+5.5 %). The circle rule would
call every flat square a ruffle; squares, hexagons and octagons worked from the centre are judged
by this rule instead: each round adds **2·n·Δa·tan(π/n)** of perimeter, all of it at the corners
(Gauss–Bonnet: a flat polygon's corners carry all its turning; the sides only move outward).

**Detection.** A piece that declares its outline (`shape:`, notation.md 3.11) is detected in
guided mode (below, "Declared shape"); a piece without a declaration by the conservative rules of
this paragraph, exactly as in v0.2. **Unguided detection** (`detectPolygon`, `app/src/core/flatness/corners.ts` — the one detector, also used by
the chart to draw polygons): the corner groups of a round are the stitches worked into one place
around a chain space ("(3 dc, ch 2, 3 dc) in next ch-2 sp", "(cl, ch 3, cl)") or, when a round has
none, its largest groups of three or more stitches in one place ("3 sc in next st") when every
other group is smaller; two stitches in one place (an increase) never make a corner; groups worked
into the ring do not count. A piece is a polygon when n corner groups (3 ≤ n ≤ 8), evenly spaced
round the round (gap within max(1.5, 30 %) stitches of 1/n of the round) with side stitches between
them, appear in the last round, in at least two rounds and in most rounds (≥ 60 %, never two
missing in a row) from the first cornered one on; earlier rounds made of corner groups only start
the polygon (a granny square's round 2). Pieces worked in rows and stadiums are never polygons.
Circles (increases spread, two per place), doilies (no sides between the groups) and snowflakes
(the last round is arms) are not detected; nor are **rosettes of loops**: a round one of whose
corner groups has a chain space of `LOOP_CHAINS` = 7 or more chains inside it, or is worked into
one ("(dc, ch 11, dc) in next sp", then a petal in each ch-11 loop), has no corners — a long loop
is a petal, not a corner (`vintage-beeton-doyley-picot-rosette-6`, read as a hexagon before this
rule, is a circle and lies flat by the circle rule). None of the 7 fixtures and no corpus pattern
except `granny-square-motif` and `hexagon-motif-6` is a polygon (asserted in `polygon.test.ts`).
The loop rule is unguided only: a declared shape (below) is found by its own rules, so a
generated motif with `(sc, ch 7, sc)` arch corners (which declares its shape) is unaffected. A rectangle
worked round both sides of a foundation chain with four corner groups in its rounds
(`detectStadiumRectangle`, sides of unequal length) is judged by the same rule with n = 4.

**v0.4.2** (issue F5; mirrored in the lab since 2026-12-12):

* *Stars are circles.* An **undeclared** piece that the detector calls an n-gon, but one of whose
  rounds from the first cornered one on joins its n corner groups only by chains dipping to a single
  slip stitch into the round below (a pointed round: `ch 5, (3 tr, ch 3, 3 tr) in next sp, ch 5,
  ss in next sp`, at least two chains in each gap), is a star: the flatness check judges it by the
  circle rule, whose R4 lets its points scallop (`starPolygon` in `corners.ts`). `detectPolygon`
  itself is unchanged — the chart and the sim still draw the polygon — and a declared shape is never
  read as a star.
* *Side stitches pack.* On a polygon round, a side stitch worked one into a chain of a chain space or
  ring (`sc in each ch of next ch-9 sp`) may be pushed together along the chain to `pack_min` (R3),
  and a stitch worked alone into such a pressed stitch may be as narrow as the column it stands on
  (the squeeze factor of the round below). Only e_min (the ruffle test) moves; e, e_max, the cup test
  and P are unchanged. Not for corner groups (the corners are what the rule measures: one dc more per
  corner still ruffles) and not for stitches worked into a space as a whole (they fan over it).
  A round flat only by this is `packed` ("lies flat with its stitches pushed together on the chain").

Kerzman's ridged square (Rnd 2–4, 7–11) and Beeton's lady star (Rnd 5) are flat under v0.4.2;
`rule: 'v0.4.1'` reads polygons as before (docs/flatness_recalibration.md "v0.4.2").

### Declared shape (guided detection, v0.3)

`shape: square` (notation.md 3.11) tells the detector n; it then only has to find the n corners of
each round (`guidedPolygon` in `corners.ts`, mirrored by `guided_polygon` in
`lab/src/crolab/outline.py` for the sim's reference layout, and by `guidedMirror` in
`app/src/core/motif/predict.ts` for the motif solver):

* **Places.** Per round, the stitch-counting nodes worked into one place (a stitch or a chain
  space of the round below; not the ring), a counting turning chain included in the place it
  stands on — so a counting turning chain belongs to the corner group it starts. A place's
  **increase mass** = (stitches − 1) + the chains of the round's chain spaces inside it: `2 sc in
  next st` 1, `3 sc` 2, a V-stitch `(dc, ch 1, dc)` 2, a granny corner `(3 dc, ch 2, 3 dc)` 7.
* **Continuity.** A place of mass ≥ 1 worked into the corner of the round below (into a stitch of
  its corner group or the chain space inside it; after a round without corners, into what that
  round worked into the corners below it) continues the corner and ranks above every other place.
* **The corners** of a round are its n highest-ranked places when they stand out: the n-th ranks
  strictly above the (n+1)-th (a tie means the increases repeat more often than n times — then the
  round has no corners), and they are evenly spaced (the gap rule above; not for a rectangle).
  So plain `2 sc` corners, chain-space corners, 2-round polygons, 3-round granny squares and
  V-stitch rounds (whose V's along a side are lighter than the corners) are all recognised.
* **Arc corners.** A round with no corners by increase mass may turn its corners with **bare
  chain arcs** — vintage squares do: "dc in next 3 sts, ch 5" (1888 tidy, 8th row), "ch 8, miss
  one mesh" (Priscilla Fig. 93). The round's *free arcs* are its chain spaces that stand alone,
  not inside a place (not between a place's first and last stitch); an arc's position is between
  the counting stitches either side of it (k − ½ after the k-th), its weight is its chains. The
  free arcs are the round's corners when the n longest are **strictly longer than every other free
  arc and than every place's increase mass** (ch-5 arcs among ch-3 arcs; ch-8 arcs among 5-dc
  groups of mass 4) and evenly spaced (the gap rule; not for a rectangle). The corner group is the
  arc's chains; the **corner target is the arc** (its chain space; spec/project.md 2), and the
  stitches either side of it are side targets of the two sides that meet there. The next round
  continues such a corner by working into the arc or one of its chains (continuity, above), so a
  `(dtr, ch 3, dtr)` worked into each arc is the corner even where the side fans are heavier.
  Arc corners exist in guided mode only: the unguided rules are unchanged (mirrored by the lab's
  `guided_arcs`; the motif solver's `guidedMirror` does not model them: a designed motif is
  re-checked with the real detector).
* **Start.** `shape-from:` names the polygon's first round; else it is the first round whose n
  corners stand out on their own (without continuity); else round 1.
* **Acceptance** (*v0.4.3, per version — issue M12*). The declaration fits when the n corners are
  found in at least a **share** of the rounds from the start on: found · d ≥ rounds, with d = 3 (a
  **third**) or d = 2 (a **half**). The share is a parameter of the check, not of the text
  (`FlatnessOptions.corners` / `detectPolygon(g, { corners })` / `shapeVerdict(g, { corners })` in
  `corners.ts` and `index.ts`; `corners=` of `analyse`, `polygon_info`, `detect_polygon` and
  `guided_polygon` in the lab, `outline.CORNER_SHARES`), carried by whoever made the pattern:
  * **a third** — the default: hand-written and corpus patterns, every reader that has only the text
    (editor, chart, sim, projects), and motif generators 1 and 2 (random versions 1–5 and the
    generator-1/2 presets). An alternate-round octagon finds its corners in about half its rounds,
    and the old motif seeds below half (random versions 1–2 seed 145; octagon-only v3 seeds 60 and
    95; v4–v5 seeds 6, 45 and 60: 1–3 of 3–7 rounds) stay polygons;
  * **a half** — motif generator 3 and later (`MotifSpec.gen` ≥ 3: random version 6 and the
    generator-3 presets). The designer judges its own text with `corners: 'half'`; generator 3
    plans for it (`plannerAccepts`) and the version-6 sampler draws again when a plan falls short,
    so no generator-3 motif changes verdict (2026-12-12: presets in both yarns, seeds 0–99 of
    random version 6 and octagon-only version 6, identical text and verdicts under either share).

  The share cannot be read from a pattern's text yet: a generator-3 motif pasted into the editor is
  judged at a third (more lenient, so never a different verdict for a motif that meets a half).
  Carrying it in the text would need a notation change (a `shape:` qualifier or header), not made.
  A round without corners
  keeps the corner positions of the round below (chart, sim). A declaration that does not fit is
  warning `W_SHAPE` with what the rounds do instead ("declared square but the rounds repeat 6
  times"), and the piece is judged as if undeclared — unless the unguided rules find the declared
  shape itself: then the declaration is borne out (no warning, `source: declared`; with a
  `shape-from:` naming a round where its corners do not stand out, `W_SHAPE` says so and
  `shapeVerdict(g).fromMismatch` is the round the corners start at). Pieces of a project get the
  same `W_SHAPE` (notation.md 3.11), always at a third (the compiler has only the text).
* `shape: circle`: no polygon; every round by the circle rule. `shape: rectangle`: four corners,
  not evenly spaced (a rectangle in the round, `detectStadiumRectangle`).
* `FlatnessReport.rule = {shape, name, source}` says which rule judged the piece and why:
  `source` is `declared`, `detected` (the unguided detector) or `default` (the circle rule).
* An undeclared piece that the unguided detector rejects but that has 3–8 corner groups in some
  round and passes guided detection with that n (its last round included) gets `shapeVerdict(g)
  .suggest` — the editor's "This looks like a square — mark it as one" hint.

### Plain rounds ("Windows": alternate-round corners, v0.3; declared polygons only)

An octagon needs only 2·tan(π/8) ≈ 0.83 × the round height of new edge per corner per round — less
than one granny, moss, V-stitch, crunch or arch corner adds — so such octagons increase their
corners **every other round** and work the rounds between as **plain rounds** (the corner worked
like the side). P is accumulated, so the running total is what is judged; a plain round lags by
its own share until the next corner round catches up. For a **declared** polygon, a round whose
corners do not stand out (no guided corners, or corners no heavier than its side places) and
whose course grew by less than half of its own requirement (C_k − C_{k−1} < ½(P_k − P_{k−1})) gets
its cup bound widened by that requirement: cup only if e_max < −(tol_k + (P_k − P_{k−1}) / P_k).
Such a round is flat with `polygon.plain = true` ("Rnd 3 lies flat (octagon; a plain round — the
corners catch up next round)"). Two plain rounds in a row lag by two shares and cup; the ruffle
bound is unchanged, and every other round (and every undeclared piece) reads exactly as in v0.2.

**Need.** From the polygon's first round `from` on (the circle rule before it):

* *apothem* a_k = a_{k−1} + h_side, h_side = mean height of the round's stitches outside its corner
  groups (the apothem runs through the middle of a side); a_{from−1} = ρ_{from−1}, the stitch tops
  of the round below (its loops are where the corners are made, not a rise of the edge);
* *perimeter needed* P_k = P_{k−1} + 2·n·(a_k − a_{k−1})·tan(π/n), accumulated, starting from what
  the round below actually made, P_{from−1} = C_{from−1} (nominal);
* **squaring round** (circle-to-square: the first polygon round after two or more circle rounds):
  judged against the polygon it makes, P = 2·n·a·tan(π/n) with a = r_{k−1} + the *shortest* side
  stitch (the side's middle, where a graded squaring round has its sc); the rounds after it grow
  from what it actually made (as the blanket studio does); r_{k−1} is the v0.3 radius even when
  the round below is a scalloped edge (R4) — the polygon rule does not read the scalloped
  outline (issue F5: a rule from R4's grown length was tried and not adopted, no evidence
  separates it from this one; docs/flatness_recalibration.md "F5");
* **base round**: round 1 worked into a chain ring with exactly n chain spaces (a granny square's
  "(3 dc, ch 2) ×4 in ring") is judged against the n-gon from the centre, P = 2·n·ρ_1·tan(π/n);
* loops: the chain spaces along the sides stand out like the circle rule's arc rise (chord
  d = max(0, P − Σ stitch widths − corner chains) / side spaces); the chain spaces inside the
  corner groups, and arc corners, are the corners themselves and add no rise.

**Classification**: e_min, e_max, e = C^min / P − 1, C^max / P − 1, C / P − 1 (the circle rule's chain
compliance band), against **tol_k = max(tol, n·w̄ / P)** — ±10 %, or ±1 stitch per corner,
whichever is larger (the blanket studio's corner tolerance). cup if e_max < −tol_k, ruffle if
e_min > tol_k, else flat (`slackOnly` as below, with tol_k). The numeric fields (`e`, `eMin`, `eMax`,
`stitchesOff`, `stitchesNominal`, `g`) are relative to P; `rho` and `r` stay the circle rule's
(the chart's radii and the sim read them); the polygon's own numbers are in `polygon`
(`n`, `apothem`, `need`, `perCorner` (signed stitches per corner, nominal), `sideIncrease` (side
stitches minus the stitches of the round below they use, per side), `transition`, `corner`).

Messages (corner terms; the corner edit is the round's own share, the stitches-per-corner count
the accumulated one):

| case | message |
|---|---|
| flat | `Rnd 6 lies flat (square).` / `Rnd 6 lies flat (square; +3 sts, within tolerance).` / `… (squaring round, judged against the square).` |
| cup | `Rnd 6: corners are about 2 stitches short — the corners will cup (−14%); use (2 dc, ch 2, 2 dc) in each corner (now (2 dc, ch 2, dc)).` |
| ruffle, extra stitches in the corners | `Rnd 6: corners are about 3 stitches over — the corners will ruffle (+18%); use (2 dc, ch 2, 2 dc) in each corner (now (3 dc, ch 2, 2 dc)).` |
| ruffle, sideIncrease ≥ 1 | `Rnd 8: the sides will wave — about 4 stitches per side over flat (+31%); work one stitch in each stitch along the sides and keep the increases in the corners.` |

The corner edit (`cornerEdit`): the typical corner group as written ("(3 dc, ch 2, 3 dc)", "3 sc",
"(2 sc, picot, 2 sc)") with Δ stitches per group, split round its chain; a cluster corner changes
its chain instead; mixed groups get no rewrite ("use a bigger / smaller corner group").

## Borders (TypeScript only)

A round that follows rows is worked round the piece (notation.md 3.9); so is every later round
worked into a list with corners (`borderLists`). Such rounds are `border`; the rows stay `n/a`.
Not judged (2026-12-22): a border round corner-to-corner tiles (rows that are diagonals of tiles,
lab/SPEC_NOTES N23). It is worked over the tiles' free sides, not along a first row, a last row and two
columns of row ends, and its corners are not the compiler's, so none of the measures below holds (they
read `c2c-square`'s Rnd 1 as 15 times too full). Its rounds are `n/a` ("the stitch-count check does not
apply"), `rule.name` is `tiles`; the blocked simulation judges it, and the blanket studio its own edge fit.

The rules are the blanket studio's, now in one place (`app/src/core/flatness/polygon.ts`:
`edgeFit`, `polygonCheck`, `polygonCornerGrowth`, the row-end rules; `core/blanket` re-exports and
calls them):

* **Course** (mm): stitch widths plus each chain space's width = max(chains · w_ch, the width it
  bridges): the entries of the round below passed over between the stitches either side of it,
  less how far those stitches' groups fan out beyond their base ((group width − target width)/2 per
  side) — the studio engine's measure.
* **Edge fit** (the first border round, per side): stitches placed along the side (corner
  columns once) × their widths against the side's length — top: the last row's entries (a chain
  of a chain space = one column of the row's mean stitch width); bottom: one column of the first
  row per foundation chain; row-end sides: the sum of the row heights (mean stitch height of the
  row, bobbles / clusters / puffs / popcorns left out). Over by more than tol → the side **waves**
  (class ruffle), under → it **puckers** (cup); the message gives the rule used ("3 sc per row
  end") and, for sc on row ends, the one that fits (`fitRowEnds`: "use 2 sc per row end").
* **Corner rule** (every border round, accumulated over the border rounds): per corner, the corner
  group's growth = its course (stitches + the chains inside it) − the width of what it was worked
  into, against 2·h·tan(π/n) (n = corners, h = the round's mean height): `polygonCheck`, i.e.
  cumulative per corner in stitches, tolerance ±1 stitch per corner or ±tol of the growth so far.
  Short → the corners **cup**; over → they **ruffle**. A later round's sides are judged by their own
  growth (course − course below − corner growth): more than tol of their length and ≥ 1 stitch per
  side → the sides **wave / pull in**.
* The round's class is the worse of its sides and its corners. `border` holds `edge`, `sides`
  (per side: side, class, placed, lengthMm, coverMm, off, rule, fix, message), `corners` (per
  corner: nodes, growth, need, off this round), `perCorner`, `perSide`, `cornerClass`,
  `cornerMessage` and the corner edit. For border rounds `rho = r = 0` and `cMin = cMax = c` (no
  circle band); `e` is the worse component's relative deviation.

Messages: `Rnd 1 lies flat: every side fits its edge and the corners lie flat.`;
`Rnd 1 — First side (row ends): 3 sc per row end gives 24 sts over 9.9 cm — about 9 too many, the
edge will wave; use 2 sc per row end.`; `Rnd 2: corners will cup — about 1.8 stitches per corner
short of flat; use 3 sc in each corner (now sc).`

The flatness assistant (`core/assist`) fixes polygon and border rounds only in their corner
groups (stitches-per-place edits that keep the corner groups and leave the side stitches as they
are — never a circle-style rewrite), and says what the rule implies (`cornerAdvice`:
"Cornered round: adjust the corner group — use (2 dc, ch 2, 2 dc) in each corner instead of
(2 dc, ch 2, dc)."). The "what should this round be" calculator is for circle rounds only.

## Ovals (worked round both sides of a chain; v0.4.3, TypeScript only)

An oval (round_catalogue #10: `ch L+3, 7 dc in 4th ch from hook, dc in next L ch, 8 dc in last ch,
dc in other side of next L ch, join`, then plain stitches along the sides and every increase at the
two ends) is a **stadium**: two straight sides of length L and two half-circle ends of radius ρ,
perimeter 2L + 2πρ. What the rule needs to judge one:

* **Recognition** — `detectStadium` (a foundation chain, round 1 worked into it and along its other
  side; what the chart's stadium layout uses), without four corner groups (those are rectangles in
  the round, `detectStadiumRectangle`, judged by the polygon rule with n = 4). No declaration is
  needed: an oval is found from its stitches. (`shape:` has no oval value; none is needed.)
* **The total** — each round of height h adds 2πh, all at the ends; the straight sides move outward
  without growing. This is exactly what the circle rule asks once round 1's course is the stadium's
  perimeter (2π·ρ₁ = C₁, each round 2π·h more), so the circle rule **is** the stadium rule for the
  total (docs/flatness_recalibration.md "F3"; test "ovals" in `flatness.test.ts`): +6 sc a round
  (3 at each end) is flat, plain rounds cup, `2 sc in each st` ruffles. Round 1 is flat by
  construction, as a round into a magic ring is.
* **Where the growth goes** (v0.4.3) — the total cannot see increases put on the straight sides
  (they wave, and the ends, short of their share, cup) or decreases there (the sides pull in).
  Every stitch is labelled by the part it stands over (`ovalParts` in `oval.ts`): in round 1 a
  stitch is on an **end** when its foundation chain takes three or more stitches of round 1 (the
  turn round the chain's end), else on a **side**; a later stitch takes the label of the stitch it
  is worked into (first anchor; stitches into a chain space or a chain get none). A round the circle
  rule calls flat (a plain or scalloped round, no chains) whose side stitches differ from the side
  stitches of the round below by more than max(tol, one stitch per side) is a **ruffle** ("Rnd 2:
  the straight sides will wave — about 3 stitches per side over the round below (+38 %) while the
  ends fall short; work one stitch in each stitch along the sides and put the increases at the two
  ends (oval).") or a **cup** ("… the straight sides will pull in …"). One stitch per side is within
  tolerance. `rule: 'v0.4.2'` leaves it out.
* **Not modelled** — the ends' own share (each end should take πh/w̄ stitches a round, about 3 sc or
  6 dc; with the sides right, the total check already holds the ends to it), lace ovals (rounds with
  chains: no side check), and a round-1 check of the ends (half circles of radius h: about
  2 + 2πh/w̄ stitches at the two ends together; the standard 3 + 3 sc reads −8 %, so it was not
  added). No committed piece and no generator makes an oval, so the side check rests on the
  geometry alone.

**Wedge stars** (docs/round_catalogue.md #3, #5, #7, #32; docs/design_principles.md P12): a solid
wedge that narrows by two a round while bars or a new block grow in its gore is judged as one circle
round — the wedge's tightening and the gore's growth are summed, which is right when they balance
(the catalogue's "the pair is balanced" rounds) and blind to a wedge that tightens faster than its
gore opens (it would pucker locally while the total reads flat). A per-sector check, like the oval's
side check, would label each stitch wedge or gore from the first wedge round; not done: no corpus
round fails that way and the catalogue's examples balance by construction.

## v0.4.4 (opt-in): the outside audit's findings (2026-12-08)

An outside audit (docs/audit/2026-12-08-independent-audit.md §4.1) named four concrete bugs. Each
was checked against the code with a test that failed under v0.4.3
(`app/src/core/flatness/audit044.test.ts`); the confirmed ones are fixed as rule **v0.4.4**,
selected with `rule: 'v0.4.4'` (lab: `rule="v0.4.4"`). The library default stays v0.4.3, so every
generated design, preset and golden file reads exactly as before; the app's displays use v0.4.4
(below, "Where v0.4.4 is used"). v0.4.4 changes no verdict on the 107 corpus and fixture files or the 80 designer presets
except the labels below (docs/flatness_recalibration.md "Evidence").

1. **A crowded chain ring opens only so far** (audit a, confirmed). v0.4.3 let the stitches open a
   chain ring until their feet fit pushed together (R2 above, `needOpen`): the opened ring always
   fits, so *no* count of stitches in a chain ring could ever read as a ruffle (200 sc in a ch-6
   ring was flat). v0.4.4 lets the ring open to at most `RING_OPEN_MAX` = 2.6 times its own length
   L of packed stitch width (`pack_min · Σw`): the course the round needs is never less than
   `need_lo = max(need_max, clamp(pack_min · Σw, L, RING_OPEN_MAX · L) + 2π·h)`, and e_min is
   judged against it (`CircleFit.needLo`). This form (second audit, 2026-12-08, §7 problem 1) is
   continuous and never falls as stitches are added; the first v0.4.4 switched to the opened ring
   only once the round was already past +tol, which made e_min drop by more than 30 points between
   21 and 22 sc in a ch-8 ring (`audit044b.test.ts`, "monotone sweep" over ch-4/6/8/12 rings and
   sc/dc/tr). "Stitches over flat" in the message is counted against the same `need_lo`.

   **Where the cap puts the thresholds.** The 2π·h term matters: the tops sit a stitch height
   outside the ring, so a round reads as too full only when its packed width exceeds the capped
   ring *plus* 2π·h by more than the tolerance. The first count that reads `flat after blocking`
   and `ruffle` (pack_min 0.6, the same for worsted and thread #10), with the packed width in ring
   lengths in brackets:

   | ring | stitch | flat after blocking from | ruffle from |
   |---|---|---|---|
   | ch 6 | sc | 31 (4.43) | 34 (4.86) |
   | ch 6 | dc | 42 (6.00) | 46 (6.57) |
   | ch 6 | tr | 53 (7.57) | 58 (8.29) |
   | ch 8 | sc | 38 (4.07) | 42 (4.50) |
   | ch 8 | dc | 49 (5.25) | 53 (5.68) |
   | ch 8 | tr | 59 (6.32) | 65 (6.96) |

   So a ring round reads as a ruffle at 4.5–8.3 ring lengths of packed width, depending on stitch
   height and ring size — not at "about 3.1 ring lengths", as this section first said (that figure
   left out the 2π·h term).

   **Corpus evidence (corrected).** The cap was set just above 2.57, the crowding
   (`pack_min · Σw / L`) of Beeton's doyley wheel-24 (24 dtr, ch-1 between, ch-8 ring), the white
   fringe wheel (24 **sc** in a ch-8 ring — not 24 tr, as first written), the Priscilla gap-shell
   rosette and the CC0 wheel-mesh centrepiece. That was not the most crowded flat printed ring:
   of the 79 chain-ring rounds now in the corpus, two printed flat rounds sit above the cap —
   Orr 1915 star doily Rnd 1 (30 sc in a ch-6 ring, 4.29) and Corticelli 1919 wedge wheel Rnd 1
   (24 sc in a ch-5 ring, 4.11). Both still read flat under v0.4.4, because the ruffle threshold
   lies well above the cap (table). They are evidence that a chain ring carries more than 2.6 ring
   lengths and lies flat, and against reading the cap as a physical limit.

   **`RING_OPEN_MAX` is a corpus-fitted placeholder** (owner decision 2026-12-08: not retuned
   until swatches exist). It has no physical meaning; a chain ring does not stretch to 2.6 times
   its length. The model that should replace it: the ring's chains do not open far; the stitch
   **feet crowd on the ring radius r0** = L/2π (packing, overlapping, tilting outward), and the
   **tops sit at r0 + h**, so the course the round has to fill is about 2π(r0 + h) — the crowding
   limit is then how much packed foot width fits on 2π·r0 (a `pack_min` question) and how much top
   width the 2π(r0 + h) circle takes before it waves. The experiment that decides it is the second
   audit's §6.2 swatch #2: into identical ch-6 rings work 12, 18, 24, 32 and 40 sc and 12, 24 and
   36 tr, in two yarns (worsted #4 and cotton thread #10), and record for each whether it lies flat
   unblocked, flat after blocking, or ruffles for good (with `ch 30` relaxed vs taut for
   `chain_slack_min` and the chain width). The table above is the rule's blind prediction for that
   sweep (both yarns alike): 12, 18 and 24 sc flat, 32 sc flat after blocking, 40 sc ruffle;
   12 tr cup, 24 and 36 tr flat. (v0.4.3 calls every sc swatch flat.)
2. **A round of points is judged, one-sided** (audit b, confirmed). v0.4.3 set e_min = e_max = 0 for
   any round with a point (R5), so a round of points was flat by construction whatever its count.
   The radial stitches are already off the course; what is not known is how much of the course
   each point's base takes. v0.4.4 judges the stitches that stay on the course as a **lower bound**
   of the round's length: they alone ruffle → the round ruffles; it is never called a cup (e_max and
   e are clamped at 0), because the bases may fill any shortfall. A base model (one stitch height
   per point) was tried and rejected: it read 14 printed, flat leaf and star rounds as cups.
3. **A corner split at the start / join seam is one corner** (audit c, confirmed). Corner groups,
   fans and border corners were spans `[first id, last id]`; a group begun at the start of the round
   ("ch 3, 2 dc in same sp") and finished at its end ("3 dc in first ch-2 sp, ch 2, join") spanned
   the whole round, moved the corner's position to the middle of the round and swallowed every
   chain space. The same granny square split or not was found as a square from Rnd 1 or only from
   Rnd 3, and its Rnd 3 read −12 % or −27 %. v0.4.4 reads such a group as two stretches round the
   join (`groupSpans` in corners.ts, `group_spans` in outline.py): its position is round the seam,
   its chains are those next to the join. Applied in detection (unguided and guided), stars, fans
   (R4), the polygon side rise, the corner edit and border corners.
4. **Labels and the shape say what the rule does** (audit d, partly). (i) A polygon round flat only
   because its side stitches pack (v0.4.2) said "pushed together on the chain" but its label read
   `flat`; under v0.4.4 it carries `polygon.packed` and reads `flat (packed)`. (ii) `shapeVerdict`
   (the editor's "judged as" line) called an undeclared star a polygon while the rule (v0.4.2 on)
   judges it as a circle; `shapeVerdict(g, { stars: true })` says circle (and suggests no shape).
   (iii) "grow() shrinks deep-petal outlines": **refuted as a bug**. The outline a round works over
   a row of deep petals is the outward envelope of the petals, and that envelope *is* shorter than
   the petals' own edge — the valleys between petals fill in. Computed exactly (offset curve of
   tiling U-shaped petals), the envelope is shorter than `grow()`'s estimate by 7–60 % for deep
   petals and longer by 13 % for half-circle scallops: grow() is a rough approximation, not a sign
   error. Left unchanged; a better envelope needs swatch evidence of what such rounds need.

### Second audit (2026-12-08): fixes inside v0.4.4

A second outside audit (docs/audit/2026-12-08-independent-audit-2.md §7 problems 1–2, §7.1) found
bugs in v0.4.4. Each was first shown by a test (`app/src/core/flatness/audit044b.test.ts`, which
also pins the as-found v0.4.3 behaviour); all fixes are inside the v0.4.4 path, so v0.4.3 (the
library default and every generator, preset and seed) reads exactly as before.

- **Ring cliff** (confirmed, fixed): `need_lo` is continuous and never falls (item 1 above).
- **Stitches over flat** (confirmed, fixed): the ruffle / after-blocking count was taken against
  `need_max` (the ring pulled closed), not the `need_lo` e_min is judged against, so the count
  overstated the +% printed beside it (60 sc in a ch-8 ring). It now uses `need_lo`.
- **Fans at the seam** (confirmed, fixed): R4 takes a fan's middle stitches as its tops; a fan
  split at the join had its "middle" taken in id order (the ends of the round), so the round above
  worked into the wrong stitches as fan tops and a split shell round needed less than the same
  round unsplit. v0.4.4 orders a fan's stitches in working order round the join (`groupSpans`).
- **Corner edit at the seam** (confirmed, fixed): a seam-split corner counted the round's turning
  chain as a corner chain, so the suggested corner differed from the same square unsplit; turning
  chains are no longer counted on a split corner (the sc square's corner reads "4 sc" either way).
- **Border corner targets** (`cornerTargets`, core/graph/targets.ts; confirmed in code, fixed):
  still used the `[first, last]` span of a corner group; now reads a split group round the join.
  Not reachable from notation today (the compiler rejects a seam-split border corner), so no
  compiled graph changes (checked on 274 files).
- **`spansHold` bounds** (refuted as a behaviour bug): the mixed inclusive / strict bounds give the
  same set of held spaces as the intended reading (strict at the group's stitches, inclusive at the
  seam); rewritten in that explicit form, with a test.
- **Judged-as line** (confirmed, fixed): `shapeVerdict`'s fallback for a declared shape that is
  not found ignored `stars`, so a declared hexagon star read as hexagon while the rule judges a
  circle; `shapeWarning(g, opts)` now takes the same options (its callers in core/notation and
  core/project still pass none: their owner decides). No declared corpus file changes.
- **Points messages** (confirmed, fixed): a points round labelled `flat after blocking` or
  `flat (packed)` printed the points message instead; under v0.4.4 the label's own message wins.

### Where v0.4.4 is used (2026-12-08, owner decision)

The app **shows** v0.4.4: the display callers pass `rule: 'v0.4.4'` — the flatness card and the
pieces panel (`features/editor`), the 3D view (`features/sim` SimView and index), the chart
(`features/chart`), the fix suggestions (`core/assist`) and the edging check (`core/edging/check.ts`);
the flatness card's "judged as" line uses `shapeVerdict(g, { stars: true, seam: true })`, so an
undeclared star reads "circle", as the rule judges it. The **library default stays v0.4.3**, and the
designers keep designing to v0.3 and checking with the default (issue F1): no generator output, preset
or seed changes (`mainidentity.test.ts`). Whether generated designs move to v0.4.4 waits for the seed
policy. On screen, against v0.4.3: no round of the corpus, the fixtures or the 80 designer presets
changes flat / cup / ruffle; 17 rounds change label (the ridged square's 8 packed side rounds, twice —
corpus and fixture — to `flat (packed)`; Beeton's point-star-6 Rnd 3 to `flat (packed)`), and the
lady star's "judged as" line changes from pentagon to circle.

**No further calibration on vintage pieces** (owner decision, 2026-12-08): the rule's constants are
not to be tuned again against printed patterns until swatch measurements exist
(docs/guides/gauge_measurement_sheet.md task 4 and docs/flatness_recalibration.md "Evidence").

### Monotone checks (v0.4.4)

For each family of round, doubling its count should read as a ruffle and halving it as a cup
(`audit044.test.ts`, "monotone checks"). Solid rounds, shells (fans), polygon sides and oval sides
do both. The exemptions, and why:

- **Chain ring** (R2): halving stays flat — a chain ring can be pulled closed to `chain_slack_min`
  of its length and opened to `RING_OPEN_MAX`, so the flat range of a ring round spans more than a
  factor of two (18 sc in a ch-6 ring and 9 sc both read flat). Doubling from the middle of that range ruffles
  (v0.4.4); far too few stitches for the closed ring cup. Adding stitches never lowers e_min or
  the class (sweep over ch-4/6/8/12 rings, sc/dc/tr, 2 to 20 stitches per chain; `audit044b.test.ts`).
- **Points** (R5): never a cup (one-sided, above). Doubling the course stitches ruffles.
- **Chain loops — mesh and long loops** (R3): doubling the number of loops reads
  `flat (loose loops)`, not ruffle. A loop longer than the gap it spans stands out as an arc and
  gives the course only that gap, so extra chain never forces a ruffle; the round ruffles only when
  the stitches between the loops alone are too many. The message warns ("expect long, floppy
  loops" beyond +50 %). This is a **finding**, not fixed: how much spare chain a lace round can
  carry before it waves is not measured, and a threshold would be a guess.

## Known approximations

Polygon and border rounds are judged by the rules above (borders in TypeScript only); ovals worked round a
chain by the circle rule plus the side check ("Ovals"); pointed rounds are treated as circles; scallops are modelled by
R4 (circle arcs, at most half circles); tall stitches are assumed upright; blocking is modelled only
as the `block_tol` band of R6 (the blocking verdict, spec/blocking, is the real model). Chain slack
down to `chain_slack_min` plus the arc rise make lace rounds hard to fail; `slackOnly` says so
instead of hiding it. The physics sim is a second model with a different sensitivity (it reacts to
mismatches of a few percent and has no stuffing, gravity or collision) — a tendency, not a verdict;
`docs/sim_corpus_report.md` lists where the two disagree.

## Joins and borders of a project (spec/project.md 5)

A multi-piece pattern is judged piece by piece and then at its joins (`core/flatness/joinfit.ts`;
`analyzeFlatness` returns `pieces`, `joinFit` and `border` for a graph with `pieces`; its `rounds`
are every piece's rounds with global indices, labelled "Motif 3, Rnd 5").

* **Each piece** by its own rule (circle, polygon, border, rows), on the piece cut out of the
  project (`pieceGraph`: join slip stitches that replaced a chain read as that chain again).
* **Join fit**, per joined side pair: the blocked length of each side — for two polygons
  2·a·tan(π/n) from each piece's last-round apothem a (the polygon rule's apothem); otherwise
  both sides from the widths along them (stitch widths, chain widths, row-end heights, corners
  half) — and their relative difference d = |A − B| / max(A, B):
  d ≤ 4 % **fit**; 4 % < d ≤ 10 % **ease** (ease the longer side in while joining); d > 10 %
  **pucker** ("the seam will pucker — re-solve one motif so its side matches"). The same
  thresholds as the layout planner's compatibility check (`JOIN_FIT_OK`, `JOIN_FIT_EASE`;
  `core/motif/layout/compat.ts` imports them).
* **Border**, first round, on the assembly's perimeter: each straight run between corners by the
  edge fit (stitches placed × stitch width against the run's length, ±tolerance: fits / wavy /
  puckered); each outward corner turning by θ (θ = 180° − the pieces' interior angles there) needs
  its corner group to grow 2·h·tan(θ/2) per round of height h, i.e. 1 + 2·h·tan(θ/2)/w stitches
  (a 90° corner of sc: about 3); an inward corner (θ = the angles − 180°) is that much **shorter**
  each round and needs a decrease (sc2tog / sc3tog over the inner corner and its join), else it
  ruffles. Later border rounds: by the §3.9 border rules.
