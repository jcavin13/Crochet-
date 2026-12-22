# P1: the spring model and its solver (commit ea8513e, 2026-12-22)

**Labels.** *ran*: a script in `P1/` produced it. *read*: from the code or spec. *inferred*: reasoning only.
Run a script with `cd app && npx tsx ../docs/audit/2026-12-22-physics/P1/<script>.ts`; its output is in the `.txt` of the same name.
No prediction has been compared with yarn. "Implausible" is my judgement; "bug" means the maths or the model's own energy shows it.
Nothing in the engine, specs, presets or fixtures is changed. One trial edit (E3) was made, measured and restored.

## Bottom line

**The energy maths is right. Where the solver starts is not.** Gradients, force balance, scaling and shapes with a known answer check out.
But the Free view often stops in a crumpled state that the *same springs* rate as much worse than the correct shape.
Started from the piece's own form, all 13 baskets, cones and amigurumi tried end at lower energy and close to the drawn shape, usually faster. No stiffness, rest length or threshold changes. For realistic 3D models this is the first thing to fix.

![Top: Free view as shipped. Bottom: the same springs started from the piece's own form](P1/picture.png)

## Findings

| id | severity | finding | how known | reproduction |
|---|---|---|---|---|
| E1 | high | **Closed and tube-shaped pieces crumple in the Free view**, the view such pieces open in. 7 of 13 forms are 83-162 % out of round, yet reported "converged". The head + body comes out bent, 51 % off its drawn radius. | ran; opening view read | `shapes.ts` |
| E2 | high | **Ovals and rectangles in the round collapse to a plane in the Free view**: both halves lie in each other, exactly zero thickness, "converged". The nudge that should break the symmetry acts only along z, so y stays exactly 0. | ran | `plane.ts` |
| E3 | high; **fixed, see the end** | **In turned rows, stitches sharing a chain loop have crossed legs**: 247 of 379 neighbour pairs. Without a row layout this can also flip the row's direction: one fixture gives 2.3 mm sc a rest length of up to 75 mm. It changes blocked results too. | ran + read | `crossed.ts`, `foundation.ts` |
| E4 | high | **Layered roses have no front or back.** Petals that should be behind fall on either side about equally (124 / 146 in Beeton's layered rose) and pass through each other. On a table every tier is at the same height. | ran | `layers.ts` |
| E5 | medium; **fixed, see the end** | **The shape measure's axis can lie in the fabric.** In 27 of 139 pieces it is over 45° from the fabric's normal; 14 of these change class when measured from the normal. The Free view stands the piece up along that axis, so these are drawn tipped over. | ran; view read | `refstart.ts` |
| E6 | medium | **"On a table" flattens real cups and ruffles.** An sc cup 30 mm tall (5 per round, 10 rounds) shows as 11 mm, "flat"; a 48 mm cone as 18 mm. The same resting step sets each motif's class in a project report. | ran | `table.ts`, `cuptable.ts` |
| E7 | medium | **The shape depends on the start.** From the flat layout instead of growth, 35 of 139 pieces change class; the energy is lower for 34, higher for 52. Thread instead of worsted, an exact rescaling, changes 5 of 58 classes. | ran | `refstart.ts`, `survey.ts` |
| E8 | low | "Converged" means "the forces balance", not "this is the best shape", or even a minimum (E2 is a saddle). Nothing warns the user. | ran | `plane.ts` |
| E9 | low | Stitches never lean: a tube's columns stay exactly vertical (sideways step 0.00). | ran | `layers.ts` |

## 1. Is the maths right? Yes

- **Gradients** (`grads.ts`, 7 real networks, 85-2064 stitches). The 3D, 2D and table energies match finite differences to 2e-8 of the largest force. Net force and torque are zero to rounding. Rotation, mirror and shift leave the energy unchanged; scaling every length scales it exactly.
- **Cones** (`exact.ts`), half-angle from the missing stitches, sin a = N·w / 2πh:

| sc per round | 2 | 3 | 4 | 5 | 5.5 | 6 |
|---|---|---|---|---|---|---|
| expected | 19.6° | 30.2° | 42.1° | 56.9° | 67.1° | 90° |
| measured | 19.0° | 29.8° | 41.8° | 56.8° | 63.0° | 89.9° |

- **Excess.** 6 and 6.5 per round read flat; 7, 8, 10 and 12 ruffle.
- **Tubes.** Radius is right to 2 % at 18 and 30 stitches. At 12 and 6 it is 5 % and 14 % high, partly because a 6-stitch ring is a hexagon. At 42 the tube crumples (25.6 mm instead of 43.4 mm): that is E1.

## 2. The high findings

### E1. Crumpled 3D forms

| form | energy grown | energy, own form | out of round | time |
|---|---|---|---|---|
| `sc_sphere` fixture | 1.18 | 0.26 | 145 % → 8 % | 1.1 s → 0.06 s |
| basket, 42 sts | 0.97 | 0.15 | 159 % → 70 % (soft rim) | 2.0 → 0.7 s |
| egg | 0.31 | 0.02 | 106 % → 3 % | 0.9 → 0.05 s |
| cylinder | 0.38 | 0.08 | 99 % → 7 % | 3.1 → 0.25 s |
| head + body | 1.04 | 0.07 | 162 % → 8 % | 2.0 → 0.25 s |

"Own form" (`lift.ts`): each round on a circle of its own course length, raised by the stitch height less the change in radius. The preset sphere, pear and mushroom already come out round.

Likely cause (*inferred*): a new round continues the last one's direction, so the first round of a wall is laid flat and outward, then buckles.
physics.md §4 says growth avoids crumpled minima; here it finds them. The canonical `sc_sphere` lab reference holds one of these states, so app and lab agreeing on it proves nothing about the shape.
Limits: my start only rises, so it would not suit a turned-down brim or ruffles. Projects (skirts, brims) and lace forms were not tried.

### E2. Ovals
The chain is laid along x and the nudge (P6) acts along z only. Oval mat: energy 17.1 as shipped, 0.04 when P6 also nudges in y. The vintage Corticelli oval: 36.4 → 0.07. With that nudge both read as shallow cups, not flat; from the flat layout the oval mat reads flat. Blocked and On a table use another start and do not have this fault.
`rectangle_in_the_round` stays bad (32) either way: its rest lengths are a disc's (known, issue P2).

### E3. Crossed legs in turned rows
physics.md §3 hangs the j-th stitch in a loop on its chains in the order the chains were *made*. A turned row meets the loop from the other end. Corner-to-corner tiles and covered loops already have an exception for this; ordinary turned rows do not. The lab has the same rule (*read*).
The row direction (N1's σ) is a vote over neighbouring stitches, and crossed pairs vote the wrong way. In `foundation_loops` the vote is 10 to 9 for the wrong direction.

Trial: reverse the order when the number of turns since the loop was made is odd (`turned_trial.txt`, before/after):

| piece | energy | blocked result |
|---|---|---|
| `foundation_loops` | 33.3 → 0.32 | firm pinning 16.6 % → blocks flat 2.1 % |
| Kerzman scallop edging | 2.88 → 1.32 | flat 3.7 % → 0.2 %; free class flat → cup |
| Riego vine leaf | 9.81 → 2.32 | blocks flat either way |

Crossed pairs fell from 247 to 36; I did not chase the rest. Of ten pieces tried, one blocked verdict word changed. It moves network fixtures, app and lab together. Rows with a layout still have wales up to 5 times the stitch height after the fix (`restlen.txt` lists 50 of 194 pieces with odd lengths before it; spikes are meant to be long). Not explained.

### E4. Layers
Nothing in the energy knows which side is the back, and there is no contact. The engine already knows each round's tier (`layers.ts`), but only for drawing the flat layout.

## 3. On a table, in real units

- **Weight.** 0.002 per particle, the same for a chain and a treble, and for thread and worsted. Assuming 5 cm of 200 m/100 g yarn per sc, that weight is right only if a 10 cm wide sc strip stretches 10 % under about 20 g. That seems too soft to me, so the weight is probably too heavy; a hanging-strip test would settle it.
- **It is not only the weight.** At a tenth of it the hyperbolic plane still drops from 50 to 26 mm (20 mm at full weight). The missing part is probably bending stiffness (*inferred*).
- **`table.ts` says** real cups and ruffles "still rise" because flattening costs "far more than the weight can pay". They rise, but to a third or so of their height.
- **Project reports.** A dc motif at 10 per round (5 rounds), which the count rule calls a cup and which stands 28 mm free, is judged "flat" on the table.
- **False "ruffle".** sc at 8 per round (10 rounds) gives W 1.00 there because the axis is 80° off vertical (E5); along the table's normal it is flat, W 0.06.
- **Contact** is fine: nothing sinks more than 0.03 mm. There is no friction, no thickness and no contact between layers, so a flattened sphere's two sides share one height.

## 4. The solver

- All 139 single pieces of up to 700 stitches (30 with rows, 18 with an outline, 1 oval, 90 round) stopped below tolerance in both views. No NaN.
- Pieces of 1-8 stitches solve. A 6210-stitch disc takes 9.5 s and reads flat.
- Six solid pieces nudged by 0.05 mm returned to the same state, so those are true minima. The ovals are not.
- Sizes from x0.001 to x1000 give the same shape, except `sc_sphere` at x3, which falls into another crumple (energy 0.51 instead of 1.18).
- The exact flat disc misses the final 1e-8 tolerance (stops at 3e-7) and takes 6-9 s. Harmless to the shape, slow for the user.

## 5. What is missing, by visible effect for the effort

| rank | change | what the user would see | effort | needs swatches? |
|---|---|---|---|---|
| 1 | Better starting shape (E1, E2) | Baskets, hats and amigurumi look like themselves | small | no |
| 2 | Right axis (E5) | Pieces not tipped over | small | no |
| 3 | Uncrossed legs in turned rows (E3) | Clean fans and meshes in edgings | small, but moves fixtures | no |
| 4 | Order of layers (E4) | Roses with petals really behind | medium; a small offset per tier may do | no for order, yes for spacing |
| 5 | Stuffing | Round, firm toys | medium | amount: yes |
| 6 | Bending stiffness | Cups and rims hold up, smoother ruffles | medium | yes |
| 7 | Yarn thickness and self-contact | No fabric through fabric | large, slow | thickness only |
| 8 | Stitch lean in spirals | Slanted columns on toys | small | yes |

- **Stuffing trial** (`stuffed.ts`): a term holding the enclosed volume. At 1.1 times the form's own volume, the crumpled and own-form starts end in the same shape, and the squat `sc_sphere` grows from 38 to 46 mm tall. The strength is invented, and it makes the preset sphere less round (3 → 22 %). It does not replace a good start.
- **Bending:** an earlier experiment (`docs/bending_experiment_2026-12-08.md`) found it does not repair the flat/ruffle classes. I agree it is not first.
- **Post thickness** is a drawing matter; springs do not need it.

## 6. Proposed fixes

**(a) Plain bugs: no yarn data needed**
1. E2: nudge in y as well as z.
2. E3: reverse the chain order in turned rows. The spec sentence, app and lab are all wrong together, so all three change, with their fixtures.
3. E5 on a table: use the table's normal as the axis.
4. E1: start 3D forms from their own shape. This is a solver fault, not a spec violation: §4 accepts any local minimum. Safest as a viewer option first, because `simulate()` is pinned to the lab references.
5. The comment in `table.ts`.

E5 in the Free view changes the spec's axis rule (§5). It needs no swatch, but it is the owner's decision. Fix E3 and `simulate()` only with decision 64 in mind: they move numbers that are frozen.

**(b) Modelling changes: wait for swatches**
The table's weight and its use in project verdicts, bending stiffness, stuffing amount, thickness and contact, stitch lean.
Two cheap measurements help most: the stretch of a hanging sc strip under a known weight, and the height of an sc cup (5 per round, 10 rounds) standing on a table.

## 7. Not looked at

- Projects and joins in the free solve, amigurumi with parts, snowflakes, edging presets from the generator, pieces over 700 stitches in the survey.
- Only one oval was in the survey; a second was checked separately. Leaves and mid-round rings were run in the survey but not studied one by one.
- Lab solver not rerun; statements about it are from reading.
- The survey used the fast tolerances, not the finer ones the app uses up to 600 stitches. `shapes.ts` and `plane.ts` use the app's own.
- No test suites were run, because no code changed.

## Built: E1 and E2, in the Free 3D view only

`createSim(…, { start: 'form' })` (`app/src/core/sim/formStart.ts`), passed by the 3D view for every piece and used only
by its Free state. Same springs, rest lengths and tolerances; only where a round is put before it relaxes differs.
Today's growth is solved too, and each round and the finished piece keep the other start's state only if its energy is
at least 2 % lower, so nothing can end higher. E3, E5 and E6 are not touched.

| Piece | Other start |
|---|---|
| Rounds only, no layers, borders, rows, polygons or projects, and the form its own rest lengths make rises at least 0.35 of its radius | each round on its own circle, risen as in "own form" above |
| Ovals round a foundation chain | the flat reference layout. A y nudge alone ended as a dish (cup, A 0.61, energy 0.056 on the oval mat; the layout gives flat, 0.044) |
| Other rounds on a foundation chain (one fixture) | today's placement with the y nudge |
| Everything else, and any piece over 4000 stitches | none: today's growth alone |

**Measured (ran: `P1/built.ts` → `built.jsonl`, `P1/parts.ts`, `P1/large.ts`, `P1/cost.ts`; pictures `P1/built_picture.png`).**
233 pieces were looked at (corpus, fixtures, presets, generated amigurumi, count lists); 52 got another start and 42 changed.
None ended higher, in any round; all 52 converged.

- Class changes, all cup → flat: `oval_mat` (17.09 → 0.044), `oval-mat-sc` (6.64 → 0.016), `oval-beaded` (4.83 → 0.023).
  The 1919 oval cover (2041 stitches, `cost.ts`) goes 36.4 → 0.19. `oval-runner` 10.45 → 0.23 keeps "flat".
  All of these open Blocked, so it shows only when Free is chosen.
- Solid pieces, energy: squat sphere 1.18 → 0.26, 42-stitch basket 0.97 → 0.15, teaching cup basket 0.44 → 0.17, egg 0.31 → 0.018,
  head and body 1.04 → 0.074, cylinder 0.38 → 0.078, cone 0.31 → 0.18, bowl 0.093 → 0.010, bead 0.34 → 0.027,
  mushroom 0.144 → 0.123, sphere 0.042 → 0.030, pear 0.046 → 0.031, hat with a brim 0.71 → 0.29.
- Open pieces that changed picture but not class: `doily/bowl` 0.085 → 0.047, tatting butterfly body 0.67 → 0.62,
  tatting ball 0.64 → 0.58, the ornament doily 0.44 → 0.40, `clark-button-5` 0.0222 → 0.0205.
- No change by construction: rows, edgings, leaves, layers, snowflakes, squares, flat rounds, projects (18 checked, 4 with
  skirts or brims; those 4 also solved both ways and identical).
- Time: 1.5 to 5 times today's (the machine was shared, so these are rough). Ovals are the slow ones: about 0.4 s → 8 s for
  450 stitches. A 3150-stitch tube took 13 → 24 s. Steps stay short, so the view keeps answering.

Without the option the positions are bit-identical to commit 3d16082 (hashes in `formStart.test.ts`: free, oval, lace,
project, blocked, table, legacy blocked). Blocked and On a table are also identical with the option on.

**Still implausible after this.** Amigurumi with a skirt or brim worked as a separate part are projects and keep today's
crumpled bodies (cylinder + skirt 0.99, head and body + skirt 1.50). `rectangle_in_the_round` trades a flat line for a
crumple (39.5 → 32.4): its rest lengths are a disc's. `foundation_loops` is E3. Baskets stand up, but their open rim
settles oval (last round 0.7 to 1.1 out of round, against 1.2 to 1.6 before; the base is round to 0.03), and the hat's
brim still waves. Nothing here has been compared with yarn.

## Fixed: E3 and E5, in the engine

Ran, on every preset, corpus piece, fixture and project the solver takes (pieces, scripts and picture in `P1/`).
"Implausible" and "more believable" are judgements; nothing here has been compared with yarn.

![Before and after](P1/fix_picture.png)

### E3: a round worked the other way meets a loop at its last chain

Spec §3 (one sentence), `resolveAnchorParticles` and `globalLegs` in the app, the same two in the lab. The
direction is counted from `turned` (lasting) and `reversed` (crab stitch, that round only), within one piece.

- Neighbours with crossed legs: 247 of 379 before, 36 after. The 36 are seven dc in a ch-5, where the outer posts
  bend round the loop; their order is right. No row's direction is flipped any more, and `foundation_loops` has no
  75 mm rest length.
- 35 of 443 networks change: 17 edgings, 2 bordered C2C blankets, 3 corpus pieces, `trtr-wheel`,
  `ridged-cross-square`, 9 fixtures, and one project (`project_hex_halves`, whose half motifs are worked in turned rows).
- **Blocked verdicts that change: one.** `foundation_loops`: firm pinning (16.6 %) -> blocks flat (2.1 %). More
  believable: the 16.6 % came from the 75 mm springs.
- Shape words that change:

| Piece | View | Before | After | More believable? |
|---|---|---|---|---|
| Kerzman scallop edging | Free; regions | flat; flat | cup; not flat | Unclear. Energy 2.88 -> 1.32, fans uncrossed; the strip now curls |
| Riego vine leaf | table | ruffle | flat | Yes. Energy 9.81 -> 2.32 |
| c2c-stripes | Free; regions | ruffle; flat | cup; not flat | Neither: a bordered C2C has no tile layout, so both are crumpled. "Will not block flat" stays |
| crosswise-frame-2 | Free | flat | cup | Unclear: A 0.22 -> 0.35, either side of 0.25 |
| crosswise-frame | regions | not flat | flat | Yes |
| fan-arches | Free | cup | flat | Yes |
| frame-fan-arches | regions | flat | not flat | Unclear |
| fixture `edging_crosswise_fan` | Free; regions | flat; flat | cup; not flat | Unclear |

- References moved: `project_hex_halves` (network and lab record), four `edging_crosswise_*` blocking records (needed
  stretch by 0.1 to 3.5 points; pins, layout and verdicts the same), two rows of the corpus report.

### E5: measured, and stood up, along the fabric's own normal

Spec §5 step 2, `shapeMetric` in the app and `shape_metric` in the lab. The axis is the direction most of the area
enclosed by the rounds faces (principal axis of the rounds' area vectors). Rows, projects and rounds that enclose
nothing keep the least-variance direction; a piece on a table uses the table's normal. For a closed form it is the
form's own axis, since every round encloses it, so one rule covers both and nothing depends on working direction.
Positions do not change, only what is measured along (and the legacy blocking plane).

- Free view, 411 pieces: 44 axes turn by more than 45°, 22 shape words change. **No closed form changes word** (21 pieces).
  No blocked verdict changes.
- Projects (14, Free and table): one change, `project_picot_flowers` Free, first flower ruffle -> flat, so the whole
  reads flat, as the lab's record already did.
- On a table, 350 pieces up to 1200 stitches: 21 words change, 10 of them closed forms, all read "ruffle" before along
  a sideways axis. Sphere, bead, cylinder, head and body, basket: ruffle -> cup. `group_treble` goes cup -> ruffle.
- Free words that change (A, W before -> after):

| Piece | Before | After | Axis turned |
|---|---|---|---|
| rep-from-star-rosette-8 | cup (0.727, 0.456) | ruffle (0.563, 0.626) | 42° |
| vintage-beeton-doyley-fan-rosette-6 | ruffle (0.315, 0.773) | flat (0.19, 0.201) | 53° |
| vintage-beeton-doyley-picot-rosette-6 | ruffle (0.264, 0.535) | flat (0.182, 0.244) | 46° |
| vintage-beeton-doyley-point-star-6 | cup (0.322, 0.314) | ruffle (0.301, 0.322) | 20° |
| vintage-beeton-doyley-rosette-4 | cup (0.869, 0.439) | ruffle (0.245, 0.81) | 74° |
| vintage-beeton-doyley-trefoil-3 | cup (0.771, 0.461) | ruffle (0.527, 0.673) | 47° |
| vintage-priscilla-1912-layered-rose-6 | ruffle (0.603, 0.731) | cup (0.55, 0.499) | 29° |
| after-vintage-beeton-clover-border | ruffle (0.354, 0.359) | cup (0.337, 0.282) | 18° |
| after-vintage-beeton-doyley-cone-star-7 | cup (0.66, 0.573) | ruffle (0.545, 0.579) | 34° |
| after-vintage-beeton-doyley-point-star-6 | cup (0.608, 0.579) | ruffle (0.235, 0.499) | 74° |
| after-vintage-corticelli-1919-wedge-wheel-8 | ruffle (0.263, 0.824) | flat (0.142, 0.105) | 57° |
| after-vintage-kerzman-ridged-square-4 | cup (0.775, 0.426) | ruffle (0.313, 0.89) | 66° |
| after-vintage-lady-star-5 | ruffle (0.295, 0.37) | cup (0.27, 0.188) | 23° |
| after-vintage-mee-doily-wedge-wheel-6 | ruffle (0.348, 0.392) | cup (0.333, 0.326) | 17° |
| leaf-rosette | ruffle (0.517, 0.543) | cup (0.52, 0.513) | 16° |
| leaning-wings | ruffle (0.255, 0.503) | flat (0.249, 0.215) | 33° |
| medallion-ring | ruffle (0.263, 0.404) | flat (0.241, 0.184) | 21° |
| trtr-wheel | cup (0.513, 0.502) | ruffle (0.432, 0.501) | 33° |
| rose-square | ruffle (0.638, 0.825) | cup (0.47, 0.399) | 52° |
| gap_flower | cup (0.479, 0.474) | ruffle (0.463, 0.468) | 15° |
| one_round_leaves | cup (0.851, 0.479) | ruffle (0.141, 1.006) | 80° |
| points_crowded | cup (0.536, 0.427) | ruffle (0.117, 0.855) | 77° |

  Most believable: the fan rosette, wedge wheel and picot rosette, which lie nearly flat and were called ruffles because
  they were measured edge-on. The others are crumpled either way, so cup against ruffle means little for them.
- In the plain growth used by the corpus report, one word gets less believable: `vintage-rundall-point-medallion-8`,
  cup by the count rule, goes from cup to ruffle; `vintage-beeton-doyley-fan-rosette-6` goes the other way, to agreeing.
  The bent tube of `vintage-priscilla-tatting-butterfly-body` still reads cup, but shallower (A 2.13 -> 0.80).
- The table's own faults (E4 and the lack of bending stiffness) remain: a bowl still lies down flat there.
- References moved: eight `*.lab.json` (`sc_sphere`, `sc_cone`, `hyperbolic_plane`, two flat circles, `simple_doily`,
  `chain_space_motif`, `granny_octagon`): shape numbers only, every word the same except round 6 of the sphere's growth
  (ruffle -> cup). The six other records the script rewrites are solver noise within tolerance and were put back.
  The corpus report's shape columns.
- Tests corrected because they asserted the old rule: `sim.test.ts` "PCA axis" (a flat disc now takes the rounds' rule;
  the case still checks PCA too) and the legacy blocking hash in `formStart.test.ts` (it flattens along this axis).

## Fixed: the step up into a round (off-centre middles)

Spec §3 "The step up into a round", SPEC_NOTES N31, `stepUp` in the app and `step_up` in the lab. Ran; the fault was
found and first measured by the coordinator.

![Before and after, blocked](P1/join_picture.png)

**The fault.** The spring from a joining slip stitch, or from a round's last chain, to the next round's first stitch was
one stitch's width long and tied to that stitch's top: 1.8 mm to a dc 4.6 mm tall, at the same place in every round.

**The rule.** The yarn runs to the foot of the next stitch and up its height, laid flat: √(height² + way²). The way is
the distance to the foot, but no more than to the next stitch or chain, plus the way along the loop worked into.

| Case | Covered? |
|---|---|
| Same stitch | Yes: way 0, so the height |
| Next stitch | Yes |
| Skipped stitches | Yes, by the limit: they are drawn together, as inside a round |
| Chain loop | Yes: to the loop's near end and along it to the foot |
| Spiral ending on a chain or picot | Yes |
| Spiral ending on a stitch | Its own rule already did this; unchanged |
| Starting chain, counted or not | Exception: it climbs chain by chain, which is already the yarn's way |
| Next round worked behind, or into an older round | Exception: old length kept; the two rounds share no angle in the network |
| Rows, foundations, spines and arms | Unchanged |

Without the limit, `one_round_leaves` (its next loop is on a leaf's tip) got a 44 mm step, and `star-16` needed 10 %
stretch instead of 4 %. With "height only", the column wheel stayed 3.7 mm off.

**Centres**, blocked view, 351 pieces worked in rounds (all in `P1/centre.txt`): 116 move nearer the middle, 28 move away,
207 stay within 0.05 mm.

| Target | Before | After | |
|---|---|---|---|
| column wheel | 10.7 mm | 1.6 mm | "can't judge" -> blocks flat |
| chain-lace | 3.1 | 1.5 | |
| pineapple-ring | 1.2 | 0.5 | |
| mesh-wheel-8 | 1.6 | 0.8 | |

- Worst move away: 1.0 mm (`eight-sixteen-checked`, radius 219 mm). `rosette-11` goes 0.9 -> 1.7 mm of 28.
- **Verdicts that change: three, all from "can't judge" to blocks flat**: column wheel, `clark-button-5` (1.6 -> 0.7 mm),
  `antimacassar-circle-8` (1.4 -> 1.9 mm, so its centre is no better; it now comes taut inside the sizes tried).
- Needed stretch moves by over 1.5 points on four: `irish-rosette-6` 18 -> 26 %, `spiderweb` 3 -> 5 %, the gap-shell
  preset 44 -> 46 %, fixture `turned_hexagon` 25 -> 14 %. Verdicts the same.
- Rows and projects (81 pieces): no blocked verdict or shape word changes.
- Free and table (350 pieces up to 1200 stitches): no closed form changes word (19). In Free, 18 other words change, all
  between crumpled shapes or beside the 0.25 line (`granny-mandala` W 0.24 -> 0.31 and `wheel-square` 0.24 -> 0.33 become
  "ruffle", at the same energy as before; `fan-border-square` becomes flat). On the table three: `clark-button-5` flat ->
  cup, its preset cup -> flat, fixture `roll_wheel` ruffle -> cup.

**Solver limit raised.** With the new step, `rosette-6` needs 23,574 steps to settle in the blocked view and was cut
off at 20,000 (3,073 before), which its own test caught. The limit is now 40,000, app and lab. Of 224 moved pieces solved
before and after, it was the only one cut off. The seven whose search had an unsettled solve give the same verdict,
stretch and centre with either limit. Crossed links fall from 617 to 584.

**Left then, fixed next.** The irish, plate and loop-wheel doilies kept 4 to 9 mm: see the next section.

**Seen outside the simulator.** The snowflake designer sizes its bridges from this network, so new random snowflakes
change: 55 of the 87 seeds compared. Of the first 20, 15 change: 14 by a millimetre or so in the printed blocking
size, one (seed 4) by a chain in its arms. Saved snowflakes, version 1 seeds, presets, doilies and mandalas do not.

**References moved**, all pieces with joined rounds: networks and lab records of the grannies, hexagons, `simple_doily`,
`chain_space_motif`, `picot_flowers`, the two snowflakes and `motif_leaf_square`; eleven blocking records (verdicts the
same); the corpus report. `mitred_square.lab.json` was solver noise and was put back. Tests corrected: three position hashes in
`formStart.test.ts` and one snowflake hash in `mainidentity.test.ts`; they recorded the old engine's output.

## Fixed: loops hang free of the join (the doilies still off centre)

Spec §3 "The step up into a round", SPEC_NOTES N34. The causes and this table were run on b3f3ebb with N34 alone. The branch
now also holds N32 and N33 (merge of dcee202); the picture, `P1/centre.txt` and the survey figures below are for all three together.

**One piece is worse with N33: `vintage-mee-doily-loop-wheel-10`.** With N34 alone it is 0.1 mm off and needs 0.9 % stretch; with N33 alone 3.2 mm
and 1.2 %; with both 1.7 mm and 5.0 %, and its last round (200 dc, too many for the circle) buckles between the pins, so the picture
shows a star. Its centre test in `joinStep.test.ts` (within 1 mm) FAILS on this branch and is left failing: the piece is being worked on under N33.

![Before and after, blocked](P1/loop_picture.png)

(The picture measures the first round's middle against the last round's; the table is the survey's measure, so a few numbers differ.)

**How the cause was found.** `P1/step_cut.ts` weakens chosen yarn steps to nothing and blocks again from the same start. With
the steps from round to round gone, the middle comes back in the three printed doilies, the mat and the coaster (plate 8.7 -> 0.9 mm,
Irish 9.0 -> 1.5, loop wheel 4.3 -> 0.6). So the solver was not stuck in a poor state, and no starting chain was at fault.
The strains were small (4 to 27 %): everywhere else loops hang slack, so a slightly taut join line has no opponent.

| Piece | Spring at fault, rest -> blocked | mm off, before -> after |
|---|---|---|
| plate-doily-15 | join -> sc in next ch-12 sp, Rnds 16-20: 6.2 -> 6.9, 6.9 -> 7.6, and the bends across | 8.7 -> 1.0 |
| its preset | the same; slip stitch and sc 5 chains apart in one loop, ch 1 between: 1.44 -> 1.76 | 10.0 -> 3.9 |
| its second preset | the same: 1.44 -> 1.61 | 5.3 -> 2.0 |
| irish-doily-16 | join -> sc in ch-7 sp, Rnd 7: 4.5 -> 5.4 (alone 6 mm); Rnd 13: 4.1 -> 5.1; slip stitches of Rnds 9-11: 1.8 -> 2.4 | 9.0 -> 1.5 |
| loop-wheel-10 | join -> tr in ch-9 sp, Rnd 9: 5.5 -> 5.9; the same into Rnds 2, 10, 11; bends 3.8 -> 4.6 | 4.3 -> 0.1 |
| its preset | slip stitch and sc apart in one loop; two slip stitches of Rnd 10 | 8.1 -> 2.4 |
| mat-leaves-8 | one spring: leaf's foot -> leaf's tip, Rnd 7: 1.2 -> 1.4 | 7.1 -> 1.3 |
| coaster-11 | join worked behind -> sc in ch-5 sp, Rnd 7: 1.8 -> 1.9; Rnd 8 | 3.9 -> 0.9 |
| leaf-square | join -> slip stitch in ch-15 sp, Rnd 6: 11.7 -> 12.7; ch 3.9 -> 4.8 | 5.9 -> 3.2 (radius 142) |

**The rule.** (1) A loop hangs free, so the yarn into it is as long as the way over the fabric to the stitch's foot, and up; it
only pulls. (2) The bend across a step is as long as the two steps it spans. (3) Slip stitches that travel to the first stitch
step from stitch to stitch. (4) A slip stitch that starts a round in a loop sits where the round's first stitch is worked:
N7's rule for snowflake arms, now for every loop. No stiffness, threshold or table weight changes.

**All 351 round pieces** (`P1/centre.txt`): mean offset of the 230 that move 3.3 -> 2.7 % of the radius; 92 come closer and 52 move away by over 0.05 mm.
(N34 alone: the same mean.) The largest moves away, the grannies (2.9 -> 4.2, triangle 1.6 -> 4.1), are the table's measure, which counts chains: by their
stitches alone they go 7.4 -> 0.5 and 7.0 -> 0.7 mm.

**Verdicts that change: five.** Three from N34, all to blocks flat: `raised-rose-6` and the preset `after-...-flower-4` from
"can't judge", the preset `rose-hexagon` from "will not block flat". Two from N33, the same with N33 alone:
`point-star-6` blocks flat -> firm pinning (13.7 %), `antimacassar-circle-8` blocks flat -> "can't judge".

**What is still off, and why.**

* The plate preset (3.9 mm): not the join. Cutting every step leaves 4.9. Its solid middle is over-full (Rnds 13-15), and
  the surplus dents in at the starting chains, the only column without shear springs. By a circle fitted to each round, the
  middle is under 1 mm off.
* Irish doily: Rnd 6 begins "sc between 4th and 5th dc" straight from the join, with no slip stitches across the four dc.
  As written that is a short cut, on one side only, and it stays taut (3.3 -> 4.2 mm). Rnd 2 also has one ch-2 among ch-3s.
* The loop wheel's preset is centred, but its first rounds are still bunched beside the join, and it still will not block flat.
* Mat of leaves: Rnds 8 and 9 have one ch-1 space among ch-2s, as printed.
* The printed plate doily never says how to reach the middle of a ch-12 loop. A stitch slides along a loop, so in yarn the
  first may sit nearer the join, and that repeat be drawn in a little. Only a swatch can say.

**A test that changed its answer.** `sim.test.ts`, the §6 block of `chain_space_motif`: 'easy' -> 'firm', on the coordinator's
ruling. §6 calls a piece firm if any one link is over-compressed. The last joining slip stitch now leans 0.3 mm out of the plane
in the free shape, at no energy; it and its neighbour are both pinned, so flattening shortens their link by 0.08 mm. The
test now also checks that this is the only such link, and that the mean strain is under the easy limit. `block()` is unchanged.

**§6 does reach users**, which its spec note denied (corrected): the snowflake designer's Blocked view (template pins), and any
piece the layout cannot draw. None of the 445 presets, corpus pieces and fixtures is such a piece, before or after. In the designer
no preset's message changes; 2 of 40 random seeds do, one each way at the 15 % limit (15.5 -> 14.7 %, 14.9 -> 15.7 %). Without
pins, 3 of 142 single pieces change §6 verdict: `chain_space_motif` easy -> firm, `snowflake_lacy` firm -> easy (the same kind
of link), `arc_corner_medallion` impossible -> firm (fewer compressed links, 26 -> 15).

**Random snowflakes.** The live sampler sizes its bridges from this network, so a seed's text can change: 51 of the 62 seeds
that `designer-hashes.ts --live` lists. In 31 seeds read in full, 9 change a round, by a chain or two in a loop or arm; the rest change only
the printed sizes. Version 1 (saved) snowflakes, presets, doilies and mandalas do not change.

**Other tests.** `blocking.test.ts` listed one crossing in the starting layout of two pieces (`granny-square-motif`,
`hexagon-motif-6`) as known faults; both are gone, so the list is too, and the test is stricter. Position hashes taken again:
three in `formStart.test.ts`, three snowflake seeds in `mainidentity.test.ts`.

**Projects, and the other views.** (Free and On a table: N34 alone; not run again after the merge.) 11 of the rows pieces and projects have a changed network; no blocked verdict moves, merged code included. Free and
On a table, over the 155 changed pieces up to 800 stitches: the shape word changes on 17 Free and 2 On a table, all lace whose free
shape lies near the border between two words. The longer pieces' Free and table views were not compared.

The lab's gradient check (`test_sim.py`) failed on the new `chain_space_motif` network by rounding: at an energy of 4200 a step of 1e-6
leaves an error of 7e-7, over the test's 1e-7. The error falls as 1/step (7e-8 at 1e-5, 8e-9 at 1e-4), so the gradient is right; the test now
uses 1e-5, with its tolerances as they were.
