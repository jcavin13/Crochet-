# Bending experiment: does a real angular bending energy fix the free 3D solve? (2026-12-08)

_Experiment only. New code in `lab/src/crolab/bendproto*.py` and `lab/tests/test_bendproto.py`; nothing
in the existing simulator, the app or the spec was changed. Every number below comes from the runs
listed in "How to reproduce" at the end._

## The answer in short

* **The audit is right about the mathematics.** A 2-hop "bend" spring has zero bending stiffness at
  first order: on a straight 3-node chain its energy grows as the 4th power of the bend angle
  (measured log-log slope 4.00), and a flat 12-node ring held only by course springs and 2-hop
  springs has all 12 out-of-plane displacements at zero stiffness (15 zero Hessian eigenvalues, of
  which only 6 are rigid motions). An angular energy with a *straight* rest shape removes all of
  them (slope 2.00; only the 6 rigid motions are left). An angular energy with a *curved* rest
  angle, as the brief suggested for curved rounds, does not: it keeps exactly the same zero modes.
* **But it is not why the free 3D solve disagrees with the stitch-count rule.** On the 66 corpus
  pieces with up to 2000 stitches, replacing the 2-hop springs with the angular term at a
  physically plausible stiffness (beta = 0.01 or 0.1, defined below) changes the agreement from
  16/66 to 14–18/66 (flat pieces: 10/51 to 8–10/51). Only a very stiff term (beta = 1, more than
  100 times a single yarn's bending stiffness) raises it, to 24/66 (flat pieces 17/51), and it
  breaks 5 pieces that agreed before, including a solid sc disc and a pattern the count rule
  calls a cup. The other angular form tried (rest angle taken from the reference geometry) does
  no better (22–23/66 at its stiffest). The 7 largest pieces (2000–8000 stitches, run with fewer
  configurations) agree 3 of 7 whatever the bending model.
* **The main cause is the rest lengths, not the bending.** For every one of the 45 flat pieces on
  which today's sim disagrees (all 73 corpus pieces counted), the best flat layout we can find
  (the app's reference embedding relaxed in the plane) has *more* spring energy than the
  crumpled 3D result: the network's rest lengths do not fit in a plane without about 4 % strain
  (median rms-strain equivalent 4.1 %, against 0.9 % for the 13 flat pieces that agree). A sheet with any realistic bending stiffness buckles
  under such a mismatch; the count rule tolerates ±10 %. Bending stiffness can only hide this by
  being so large that it also flattens real cups.
* **Blocking without the hand-written layout rules works on simple solid shapes and fails on
  lace.** A start made only from round order and graph distances (stress majorisation), relaxed
  in 3D with angular bending and a soft pin to the plane, reproduces the app's reference layout of
  a solid sc disc, an oval and a granny square to within 0.1–0.8 stitch widths (at most one
  crossing segment), but rounds off the corners of a hexagon and a square. On open mesh, long
  chain loops, leaves and star points it folds over itself badly (73–998 crossing pairs of yarn
  segments, against 2–196 in the reference). Going through 3D did not help untangle anything; on
  most lace pieces the same start relaxed in the plane only folded less.
* **Recommendation: do not adopt it as a replacement for the 2-hop springs or for the embedding
  rules.** It is a cheap, correct, well-behaved term and could be used in the 3D *view* at a
  modest stiffness (it makes solves a little steadier: the class changes under a small perturbation
  of the start on 4 of 66 pieces with beta = 0.1 against 13 of 66 today), but it would not let the
  project delete the reference-embedding rules, and it does not make the free 3D shape a better
  predictor of flatness. Confidence: high that bending is not the main cause (the energy
  comparison is clear-cut); moderate that no other bending form would help (two forms and three
  stiffnesses tried; others exist).

## Terms

* **Node**: one stitch (its top), a point in space. **Course**: the yarn direction along a round;
  **wale**: from a stitch down to the stitch it is worked into.
* **Spring network**: every pair of neighbouring nodes is joined by a spring with a rest length
  and a stiffness k (energy ½ (k/L)(r − L)², L the rest length, r the actual distance).
  **2-hop bend spring**: a spring between node i and node i−2 along a round (course) or between a
  node and its "grandparent" (wale), with rest length equal to the distance the two would have if
  the middle node sat on the reference curve.
* **Free 3D solve**: the piece grown round by round and relaxed to an energy minimum in 3D with
  no table, no gravity and no pins (spec/physics.md §4), as in `docs/sim_corpus_report.md`.
* **Shape class**: flat / cup / ruffle from the 3D shape (physics.md §5: A is how far the rounds'
  mean heights spread, W how wavy the worst round is, both relative to the radius of gyration;
  flat when both are below 0.25).
* **Count rule**: the analytic flatness rule (spec/flatness.md), which compares each round's
  stitch count with what a flat disc needs, with ±10 % tolerance. It is the "truth" here only in
  the sense the report uses it; it has not itself been tested against physical pieces.
* **Reference embedding**: the app's hand-built flat layout of a piece (physics.md §7.1), about
  7 400 lines of rules in the app, mirrored in the lab.

## 1. Is the audit's claim true? (`crolab.bendproto_checks`)

![energy against bend angle](feedback/2026-12-08-bending-energy-vs-angle.jpg)

(a) A straight 3-node chain (segments of length 1) bent by an angle θ. The 2-hop spring
(k_bend = 0.05, rest length 2) stores energy ∝ θ⁴ (fitted log-log slope 4.00); the angular term
k(1 − cos θ) stores ∝ θ² (slope 2.00).

(b) A flat 12-node ring (a regular 12-gon of unit sides; course springs k = 1 plus one of three
bending models), pushed out of plane by the first "ruffle" mode z_i = δ cos 2φ_i. Energy against δ:

| bending model | log-log slope |
|---|---:|
| 2-hop springs at the 2-step chord (today) | 4.00 |
| angular, rest angle θ0 = 2π/12 from the reference ("rest" form) | 4.00 |
| angular, straight rest shape ("straight" form) | 2.00 |

(c) Eigenvalues of the ring's Hessian (second-derivative matrix) at the flat equilibrium:

| bending model | zero eigenvalues (\|λ\| < 1e-8) | smallest non-zero eigenvalue |
|---|---:|---:|
| 2-hop | 15 | 0.000776 |
| rest | 15 | 0.0446 |
| straight | 6 | 0.0389 |

Six zero eigenvalues are the rigid motions of the ring. The other nine (2-hop and rest) are the
out-of-plane displacements, which cost nothing at first order: a flat curved round has no
first-order resistance to going out of plane. With 48 nodes the same holds (51 zero eigenvalues
against 6).

Two things follow, one of which the audit did not say:

1. The audit is right: the 2-hop springs give zero linear bending stiffness on straight triples
   and on out-of-plane bending of a curved round.
2. **An angular energy with a rest angle taken from the curved reference has the same defect.**
   The angle between two segments does not care in which direction they bend; for a triple that
   is bent by θ0 at rest, bending it out of its plane by φ changes the angle only by φ²/(2θ0), so
   the energy goes as φ⁴ again. (For a triple with fixed segment lengths, the 2-hop distance and
   the angle are the same information, which is why the curves in (b) coincide.) Only the
   "straight" form, whose rest shape is a straight yarn, gives first-order out-of-plane stiffness
   to a curved round: the flat circle is then the shape of least total bending (Fenchel's theorem),
   and leaving the plane costs energy at second order.

## 2. The angular bending term (`crolab.bendproto`)

**Where.** One triple of nodes for each 2-hop bend spring, one for one: course triples
(i−1, i, i+1) and wale triples (grandparent, parent, i), where "parent" is the first thing node i is
worked into (the same rule the network uses for the wale bend spring). The 2-hop springs are
removed.

**Angle.** u1, u2 are the directions of the two segments, made smooth with a tiny regularisation
(u = e / √(|e|² + ε²), ε = 1e-4 × the mean rest length), so the energy stays finite and smooth when
two nodes coincide. θ is the turning angle (0 = straight).

**Two forms were tried, because the choice matters (section 1):**

| form | energy | rest shape | out-of-plane stiffness of a curved round |
|---|---|---|---|
| straight (the audit's proposal) | k (1 − u1·u2) ≈ ½ k θ² | straight yarn | first order (quadratic) |
| rest | ½ k q (θ − θ0)², q = \|u1\|²\|u2\|² | θ0 from the reference geometry (law of cosines on the two segment rest lengths and the replaced 2-hop rest length) | none at first order (quartic), as today |

The "straight" form is smooth everywhere. Its cost: every round that is curved at rest carries a
small bending moment that tries to open it, and every stitch in a fan (several stitches worked
into one) is pushed to continue its parent's direction, so fans are pre-stressed. The "rest" form
has zero energy in the reference shape but keeps the out-of-plane zero modes of today's springs
for curved courses (wale columns are straight at rest, so they do get first-order stiffness);
its gradient does not exist at an exactly straight triple that wants to be bent (a cone point),
where it is set to 0, and the factor q (1 up to (ε/l)², zero when a segment has shrunk to a
point) keeps it continuous and once differentiable where a segment has zero length. I chose to
test both rather than pick one, because neither is the physically complete answer: a curved
round with first-order stiffness in every direction needs a *signed* rest curvature, that is a
local normal to the fabric (a rod-on-a-surface model with a material frame), which is more than
a 3-node term.

**Stiffness scaling.** k = β · k̄ · w_sc² / ℓ̄ per triple: a bending modulus B = β k̄ w_sc² divided
by the segment length ℓ̄ (mean of the two segment rest lengths), as for a discrete elastic rod
(E = (B/ℓ) θ²/2 per vertex). k̄ is the stretching stiffness of the two segments (already scaled by
each stitch's stiffness), w_sc the parameter set's sc width, so β is a dimensionless ratio of
bending to stretching and is the same for every yarn. For a round yarn of diameter d,
B / (stretching stiffness) = d²/16; with d ≈ w_sc/3 that is β ≈ 0.007. A stitch column of several
yarn passes held by friction is stiffer, so the plausible range is perhaps β = 0.01 to 0.1.
β = 0.01, 0.1 and 1 were run; all three are reported.

**Chain loops.** Today the 2-hop springs across chain-space chains are tension-only, so loops
have no bending resistance at all. An angular term on a loop whose chain springs are also
tension-only is minimised by the loop *shortening* (the links bunching onto the straight line
between its ends), not by bowing: unphysical, and it stalled L-BFGS on
vintage-beeton-doyley-wheel-10 (20 000 iterations without converging). Those triples were
therefore left out; loops stay as floppy as they are today. A loop that bows like a real rod would
need chain springs that resist compression too.

**Gradient check** (`tests/test_bendproto.py`, 12 tests, all pass). Analytic gradient against
central finite differences, both forms, θ0 = 0 and 0.7: 25 random configurations, a nearly
straight triple, a nearly folded one (θ ≈ π) and a nearly coincident pair, all within 1e-6
(relative to max(1, |g|)); measured errors 1e-15 to 2e-9. Exactly coincident nodes: both forms
give finite energy and gradient; the straight form agrees with finite differences to 6e-11, the
rest form is C¹ there (gradient 0) and agrees to O(h/ε²) (checked with h = 1e-12, ε = 1e-2).
The tests also pin the slopes and eigenvalue counts of section 1, that the triples replace the
non-slack bend springs one for one, and that a flat sc circle stays flat with both forms.

## 3. The corpus: free 3D solve, today against angular bending (`crolab.bendproto_corpus`)

**Set-up.** Every `data/corpus/*.cro` (73 patterns; the report of 2026-12 had 71, two have been
added since) was compiled by the app's own compiler (`crolab.bendproto_export` runs a small
throw-away TypeScript script with the app's `tsx`; nothing in `app/` is touched) and solved with
the lab's mirror of the free 3D solve (`crolab.sim`: same placement P0–P9, round-by-round
relaxation, then a final relaxation; the report's "fast" tolerances, 1e-4 per round and 1e-5
final; at most 20 000 L-BFGS iterations per run). Seven configurations: today; the straight form
at β = 0.01, 0.1, 1; the rest form at the same three β. Two starts: the report's start, and the
same with Gaussian z noise of 0.05 stitch widths added to each round as it is placed (seed
crc32(pattern name)). Shape class with the report's thresholds (nothing retuned). "Agree" uses the
report's convention: the count rule's class of the final round equals the sim's class (a piece
the count rule cannot classify, "n/a", never agrees; 6 of the 66 are n/a).

**Fidelity of the mirror.** With today's network and the report's start, the Python solve gives
the same class as the app's `docs/sim_corpus_report.md` on 60 of 66 pieces (the other six:
gap-wheel-28, loop-rose-5, rosette-11, rosette-8, kerzman-ridged-square-4, white-mat-leaves-8).
The agreement count is 16/66 in the lab mirror; the app report says 20 of 71 on the full corpus.

**What was run.** All 7 configurations × 2 starts on the 66 pieces with at most 2000 stitches
(924 solves). The 7 pieces with more than 2000 (up to 8078 stitches) were run with fewer
configurations and the report start only, because the full matrix on them would take several
hours on a shared 4-core machine; they are listed separately below.

### Results, 66 pieces ≤ 2000 stitches

| config | start | agree (all) | agree (count rule flat) | agree (count rule cup/ruffle) | sim flat / cup / ruffle | converged | median iterations | total wall s |
|---|---|---:|---:|---:|---|---:|---:|---:|
| today | report | 16/66 | 10/51 | 6/9 | 15 / 20 / 31 | 66/66 | 5879 | 240 |
| today | perturbed | 16/66 | 10/51 | 6/9 | 15 / 26 / 25 | 66/66 | 6079 | 250 |
| straight-0.01 | report | 15/66 | 8/51 | 7/9 | 14 / 13 / 39 | 66/66 | 5707 | 305 |
| straight-0.01 | perturbed | 14/66 | 8/51 | 6/9 | 13 / 19 / 34 | 66/66 | 5932 | 268 |
| straight-0.1 | report | 16/66 | 10/51 | 6/9 | 15 / 13 / 38 | 66/66 | 3345 | 182 |
| straight-0.1 | perturbed | 18/66 | 10/51 | 8/9 | 15 / 11 / 40 | 66/66 | 3545 | 197 |
| straight-1 | report | 24/66 | 17/51 | 7/9 | 23 / 12 / 31 | 61/66 | 7370 | 638 |
| straight-1 | perturbed | 24/66 | 17/51 | 7/9 | 22 / 13 / 31 | 62/66 | 7296 | 631 |
| rest-0.01 | report | 15/66 | 8/51 | 7/9 | 13 / 20 / 33 | 66/66 | 5929 | 400 |
| rest-0.01 | perturbed | 14/66 | 8/51 | 6/9 | 14 / 20 / 32 | 66/66 | 5411 | 359 |
| rest-0.1 | report | 16/66 | 10/51 | 6/9 | 16 / 20 / 30 | 66/66 | 3889 | 280 |
| rest-0.1 | perturbed | 16/66 | 10/51 | 6/9 | 16 / 18 / 32 | 66/66 | 4133 | 295 |
| rest-1 | report | 22/66 | 15/51 | 7/9 | 21 / 9 / 36 | 65/66 | 7458 | 570 |
| rest-1 | perturbed | 23/66 | 15/51 | 8/9 | 21 / 7 / 38 | 63/66 | 7574 | 576 |

Stability (the class changes between the report start and the perturbed start):

| config | pieces whose class changes (of 66) |
|---|---:|
| today | 13 |
| straight-0.01 | 9 |
| straight-0.1 | 4 |
| straight-1 | 2 |
| rest-0.01 | 5 |
| rest-0.1 | 8 |
| rest-1 | 4 |

Gains and losses against today (report start):

| config | newly agree | no longer agree |
|---|---|---|
| straight-0.01 | 3: teaching-ruffle-shell-doily, dillmont-coloured-star-6, priscilla-gap-shell-rosette-6 | 4: bobble-flower-coaster-6, hexagon-motif-6, lady-linked-ring-25, rundall-point-medallion-8 |
| straight-0.1 | 4: popcorn-ridge-mat-8, rep-from-star-rosette-8, teaching-ruffle-shell-doily, kerzman-rosette-8 | 4: bobble-flower-coaster-6, hexagon-motif-6, sunburst-dtr-doily-20, rundall-point-medallion-8 |
| straight-1 | 13: popcorn-ridge-mat-8, puff-star-coaster-5, rep-from-star-rosette-8, teaching-ruffle-shell-doily, beeton rosette-11, rosette-4, wheel-10, clark-button-5, clark-coaster-doily-11, lambert-star-bottom-7, priscilla-gap-shell-rosette-6, rundall-fan-medallion-4, white-fringe-wheel-20 | 5: bobble-flower-coaster-6, spiral-sc-mat-fan-edge, sunburst-dtr-doily-20, priscilla-pair-wheel-6, rundall-point-medallion-8 |
| rest-0.01 | 1: priscilla-gap-shell-rosette-6 | 2: uk-terms-wheel-16, lady-linked-ring-25 |
| rest-0.1 | 1: dillmont-coloured-star-6 | 1: lady-linked-ring-25 |
| rest-1 | 7: popcorn-ridge-mat-8, teaching-ruffle-shell-doily, beeton loop-rose-5, rosette-11, clark-coaster-doily-11, dillmont-coloured-star-6, priscilla-gap-shell-rosette-6 | 1: rundall-point-medallion-8 |

The full per-piece table (class per configuration, both starts) is printed by the `--table`
command below.

**What the numbers say.**

* At β = 0.01 and 0.1 (the plausible range) the agreement does not change beyond the noise of
  the start: 14–18 of 66 against 16. The straight form at small β *creates* false ruffles on solid
  pieces with fans and clusters (bobble-flower-coaster-6, hexagon-motif-6): its straight rest shape
  pre-stresses every fan, and the sheet relieves that stress by buckling.
* At β = 1 the straight form reaches 24/66 (17/51 flat). That is the largest improvement seen, and
  it is modest: 34 of the 51 flat pieces still come out cup or ruffle. It also turns a piece the
  count rule calls a cup (rundall-point-medallion-8, −26 %) flat, and a solid sc disc
  (spiral-sc-mat-fan-edge) and the dtr sunburst into cups. Nine of its 132 solves did not reach the
  tolerance within the iteration cap.
* 26 pieces disagree under all 14 configuration-start pairs, all of them vintage doilies the
  count rule calls flat: beeton antimacassar-circle-8, cone-star-7, fan-rosette-6, flower-4, gap-wheel-28, layered-rose-6,
  mesh-wheel-8, petal-5, petal-rosette-6, picot-rosette-6, point-star-6, rosette-6, rosette-8,
  star-16, star-petals-8, trefoil-3, wheel-24, point-rosette-11; hnm-1916-rose-medallion-8,
  irish-rosette-6, kerzman-leaf-rosette-8, lady-star-5, priscilla-star-medallion-8,
  riego-medieval-rose-6, white-mat-leaves-8, white-wheel-12. Most are open lace with chain loops,
  petals, leaves or star points.
* True ruffles: the two the count rule calls ruffle and today's sim calls cup
  (teaching-ruffle-shell-doily, priscilla-gap-shell-rosette-6) come out ruffle with most angular
  configurations. white-cosy-rosette-8 (+353 %) stays "cup" in all of them: its ruffle is so deep
  that the round heights spread more than the waviness (A ≥ W), the classifier problem the report
  already notes (review R1), which bending does not touch.
* The perturbed start changes the class less often with angular bending (4 of 66 at
  straight-0.1, against 13 today): the solve is somewhat steadier, as expected from removing the
  zero modes.

### Why the free solve disagrees: the flat state costs more energy

For every piece, the app's reference embedding was relaxed in the plane (z held at 0) with the
same energy, giving a flat state; its energy E_planar is compared with the energy of the free 3D
result. Energies are shown as an rms-strain equivalent √(2E / Σ kL), the strain every spring
would carry if the energy were spread evenly (all 73 pieces with the configurations they were run
with, report start; the 6 n/a pieces left out):

| config | group | patterns | median rms-strain equivalent, flat (in-plane relaxed reference) | median, free 3D result | flat state has more energy than the free result |
|---|---|---:|---:|---:|---:|
| today | count rule flat, sim flat | 13 | 0.9 % | 0.8 % | 13 of 13 |
| today | count rule flat, sim not flat | 45 | 4.1 % | 1.9 % | 45 of 45 |
| today | count rule cup or ruffle | 9 | 12.7 % | 3.5 % | 9 of 9 |
| straight-0.1 | count rule flat, sim flat | 13 | 4.7 % | 4.6 % | 12 of 13 |
| straight-0.1 | count rule flat, sim not flat | 45 | 7.2 % | 6.5 % | 44 of 45 |
| straight-0.1 | count rule cup or ruffle | 9 | 16.7 % | 12.7 % | 9 of 9 |
| straight-1 | count rule flat, sim flat | 20 | 13.1 % | 13.1 % | 17 of 20 |
| straight-1 | count rule flat, sim not flat | 37 | 14.0 % | 12.7 % | 34 of 37 |
| straight-1 | count rule cup or ruffle | 9 | 30.2 % | 26.9 % | 8 of 9 |
| rest-1 | count rule flat, sim flat | 18 | 3.9 % | 3.0 % | 18 of 18 |
| rest-1 | count rule flat, sim not flat | 39 | 9.7 % | 6.6 % | 39 of 39 |
| rest-1 | count rule cup or ruffle | 9 | 27.3 % | 11.8 % | 9 of 9 |

Read the first group of lines: for all 45 flat pieces on which today's sim is not flat, the flat
state carries about 4 % strain where the crumpled 3D result carries about 2 %. (With the angular
term the numbers include its bending energy, which for the straight form is never zero on a
curved round, so they are higher across the board.) The free solve is
not stuck in a crumpled local minimum next to a cheaper flat one; it has found something cheaper
than flat. The network's rest lengths (its "metric") are not those of a flat sheet for these
pieces, by a few percent, while the count rule tolerates ±10 %. A thin sheet with realistic
bending stiffness buckles under a few percent of excess length; that is what the free solve does,
with or without the angular term. A bending term large enough to resist this buckling is large
enough to flatten real cups too (rundall-point-medallion-8 above).

Caveat: E_planar is the energy of *a* flat state, found from the reference embedding; a lower
flat state may exist. In section 4, relaxing a quite different start (stress majorisation) in the
plane reached the same energy to within 5 % in 25 of 30 cases. It went lower in 3: the hexagon
with the rest form (0.23 of it, with 4 crossing segments), the cosy rosette with the rest form
(0.94, 110 crossings) and the oval with today's network (0.91, no crossings); and higher in 2. So a
much cheaper fold-free flat state is unlikely to have been missed for most pieces, but this is not
a proof.

### Large pieces (> 2000 stitches), report start only

| pattern | nodes | count rule | today (class, converged, wall s) | straight-0.1 (class, converged, wall s) | straight-1 (class, converged, wall s) | rest-1 (class, converged, wall s) |
|---|---:|---|---|---|---|---|
| petal-doily-12 | 2064 | flat | flat, yes, 3 | flat, yes, 2 | flat, yes, 3 | flat, yes, 7 |
| spiderweb-doily-10 | 2136 | flat | flat, yes, 7 | flat, yes, 5 | flat, yes, 15 | flat, yes, 15 |
| wheel-mesh-centrepiece-8 | 2612 | flat | flat, yes, 6 | flat, yes, 2 | flat, yes, 5 | flat, yes, 12 |
| vintage-priscilla-irish-doily-16 | 2666 | flat | ruffle*, yes, 41 | ruffle*, no, 51 | ruffle*, no, 139 | ruffle*, no, 205 |
| vintage-priscilla-plate-doily-15 | 5768 | flat | ruffle*, no, 85 | ruffle*, yes, 59 | ruffle*, yes, 148 | ruffle*, yes, 163 |
| vintage-priscilla-star-mesh-doily-5 | 7512 | flat | ruffle*, no, 162 | ruffle*, yes, 392 | ruffle*, no, 795 | ruffle*, no, 993 |
| vintage-hnm-1915-pinwheel-centrepiece-8 | 8078 | flat | ruffle*, yes, 185 | ruffle*, yes, 310 | — | — |

(`*` = disagrees with the count rule; "converged" refers to the final relaxation; wall times in
seconds.) On these seven the class does not change with the bending model: the three the sim
already calls flat stay flat, the four it calls ruffle stay ruffle. The straight form at β = 1 and
the rest form were not run on vintage-hnm-1915-pinwheel-centrepiece-8: its straight-1 solve was
stopped after about 30 minutes without finishing. The Python mirror gives the same class as the
app's report on the six of these that the report contains.

## 4. Blocking without the hand-written layout rules (`crolab.bendproto_block`)

**Recipe** (the audit's proposal, with nothing specific to any piece):
1. Start: concentric rings by round index (round r at a radius equal to the summed stitch heights
   of rounds 0..r, its nodes evenly spaced in order), then stress majorisation (SMACOF, 300
   iterations) on the graph distance, the shortest path through course/wale/shear springs with
   their rest lengths.
2. Small z noise (0.05 sc widths, fixed seed).
3. Relax in 3D with the network (straight form β = 0.1, rest form β = 0.1, or today's network as a
   control) plus a soft pin to the plane, E = ½ κ Σ z², κ ramped over five steps from 1e-3 to 10
   times the mean course stiffness k/L.
4. Relax in the plane: the blocked layout.

Control: the same start relaxed in the plane only (no 3D phase). Comparison with the app's
reference embedding (the layout the hand-written rules make): RMS distance between corresponding
stitches after Procrustes alignment (rotation/reflection and translation; and with one scale
factor; the "scale" column is the factor that maps the blocked layout onto the reference, so
above 1 means the blocked layout is smaller), in sc widths; the number of crossing pairs of course segments (folds; note that the
reference itself has crossings where rounds legitimately overlap, e.g. layered petals); energy of
the blocked layout divided by the energy of the reference relaxed in the plane.

Pieces: spiral-sc-mat-fan-edge (solid disc), hexagon-motif-6 (solid hexagon),
vintage-beeton-doyley-mesh-wheel-8 (open mesh), vintage-beeton-doyley-loop-rose-5 (long chain
loops), vintage-white-mat-leaves-8 (pointed leaves), vintage-beeton-doyley-star-16 (star points),
granny-square-motif (square with corners), oval_mat (the corpus has no oval: this is
`spec/fixtures/extra/blocking/oval_mat.cro`), vintage-kerzman-scallop-edging (an edging worked in
rows) and vintage-white-cosy-rosette-8 (the one that truly ruffles, +353 %).

| piece | kind | stitches | config | crossings: start / blocked / reference / reference relaxed | RMS vs reference (w) | scale | E blocked / E ref. relaxed | in-plane-only control: crossings / RMS (w) |
|---|---|---:|---|---|---:|---:|---:|---|
| spiral-sc-mat-fan-edge | solid disc (sc spiral) | 415 | straight-0.1 | 0 / 0 / 1 / 0 | 0.36 | 1.01 | 1.00 | 0 / 0.37 |
| spiral-sc-mat-fan-edge | solid disc (sc spiral) | 415 | rest-0.1 | 0 / 0 / 1 / 0 | 0.30 | 1.01 | 0.65 | 0 / 0.29 |
| spiral-sc-mat-fan-edge | solid disc (sc spiral) | 415 | today | 0 / 2 / 1 / 0 | 0.30 | 1.01 | 1.00 | 2 / 0.30 |
| hexagon-motif-6 | solid hexagon | 312 | straight-0.1 | 0 / 0 / 0 / 0 | 0.49 | 0.95 | 1.00 | 0 / 0.48 |
| hexagon-motif-6 | solid hexagon | 312 | rest-0.1 | 0 / 6 / 0 / 5 | 0.83 | 1.08 | 0.21 | 4 / 0.38 |
| hexagon-motif-6 | solid hexagon | 312 | today | 0 / 5 / 0 / 5 | 0.57 | 1.00 | 1.05 | 3 / 0.57 |
| vintage-beeton-doyley-mesh-wheel-8 | open mesh | 1103 | straight-0.1 | 0 / 452 / 4 / 20 | 8.36 | 1.29 | 0.64 | 16 / 1.26 |
| vintage-beeton-doyley-mesh-wheel-8 | open mesh | 1103 | rest-0.1 | 0 / 455 / 4 / 18 | 8.37 | 1.37 | 0.36 | 31 / 1.54 |
| vintage-beeton-doyley-mesh-wheel-8 | open mesh | 1103 | today | 0 / 446 / 4 / 390 | 8.24 | 1.35 | 1.00 | 428 / 9.14 |
| vintage-beeton-doyley-loop-rose-5 | long chain loops | 687 | straight-0.1 | 194 / 406 / 196 / 307 | 1.25 | 1.17 | 1.00 | 460 / 1.30 |
| vintage-beeton-doyley-loop-rose-5 | long chain loops | 687 | rest-0.1 | 194 / 423 / 196 / 288 | 1.32 | 1.18 | 1.00 | 433 / 1.25 |
| vintage-beeton-doyley-loop-rose-5 | long chain loops | 687 | today | 194 / 319 / 196 / 378 | 1.09 | 1.12 | 1.09 | 350 / 1.17 |
| vintage-white-mat-leaves-8 | pointed leaves | 1331 | straight-0.1 | 99 / 844 / 183 / 512 | 7.69 | 1.71 | 1.14 | 549 / 5.74 |
| vintage-white-mat-leaves-8 | pointed leaves | 1331 | rest-0.1 | 99 / 998 / 183 / 269 | 8.08 | 1.62 | 0.92 | 220 / 3.65 |
| vintage-white-mat-leaves-8 | pointed leaves | 1331 | today | 99 / 465 / 183 / 459 | 5.03 | 1.44 | 0.95 | 467 / 4.88 |
| vintage-beeton-doyley-star-16 | star points | 748 | straight-0.1 | 0 / 73 / 2 / 8 | 3.50 | 1.22 | 0.98 | 8 / 2.06 |
| vintage-beeton-doyley-star-16 | star points | 748 | rest-0.1 | 0 / 178 / 2 / 8 | 5.64 | 1.34 | 0.83 | 12 / 2.11 |
| vintage-beeton-doyley-star-16 | star points | 748 | today | 0 / 248 / 2 / 83 | 5.98 | 1.42 | 0.92 | 89 / 2.96 |
| granny-square-motif | square with corners | 292 | straight-0.1 | 0 / 1 / 8 / 0 | 0.75 | 1.07 | 1.00 | 1 / 0.73 |
| granny-square-motif | square with corners | 292 | rest-0.1 | 0 / 8 / 8 / 7 | 0.92 | 1.10 | 1.00 | 7 / 0.73 |
| granny-square-motif | square with corners | 292 | today | 0 / 10 / 8 / 9 | 1.04 | 1.11 | 1.00 | 13 / 1.17 |
| oval_mat | oval | 447 | straight-0.1 | 0 / 0 / 0 / 0 | 0.14 | 0.99 | 1.00 | 0 / 0.14 |
| oval_mat | oval | 447 | rest-0.1 | 0 / 0 / 0 / 0 | 0.12 | 0.99 | 0.99 | 0 / 0.12 |
| oval_mat | oval | 447 | today | 0 / 0 / 0 / 0 | 0.13 | 1.00 | 0.91 | 0 / 0.13 |
| vintage-kerzman-scallop-edging | edging (rows) | 130 | straight-0.1 | 0 / 8 / 8 / 17 | 4.87 | 0.72 | 1.02 | 8 / 4.87 |
| vintage-kerzman-scallop-edging | edging (rows) | 130 | rest-0.1 | 0 / 5 / 8 / 12 | 4.73 | 0.73 | 1.03 | 5 / 4.73 |
| vintage-kerzman-scallop-edging | edging (rows) | 130 | today | 0 / 9 / 8 / 15 | 4.58 | 0.76 | 1.02 | 9 / 4.58 |
| vintage-white-cosy-rosette-8 | truly ruffles (+353 %) | 330 | straight-0.1 | 16 / 112 / 16 / 71 | 1.86 | 1.40 | 1.00 | 98 / 1.82 |
| vintage-white-cosy-rosette-8 | truly ruffles (+353 %) | 330 | rest-0.1 | 16 / 343 / 16 / 117 | 3.94 | 2.24 | 0.59 | 110 / 2.11 |
| vintage-white-cosy-rosette-8 | truly ruffles (+353 %) | 330 | today | 16 / 251 / 16 / 97 | 3.54 | 1.82 | 1.38 | 135 / 2.24 |

![blocking sheet 1](feedback/2026-12-08-bending-blocking-1.jpg)
![blocking sheet 2](feedback/2026-12-08-bending-blocking-2.jpg)

Columns of the pictures: the start (rings + stress majorisation); blocked with the straight
angular form; blocked with today's network; the in-plane-only control; the app's reference
embedding. Blue: course springs (the yarn along a round); grey: wale springs.

**What worked.**
* Solid shapes with smooth outlines: the sc disc (RMS 0.30–0.36 w, no folds with the angular
  term), the oval (0.12–0.14 w, no folds, with every configuration) and the granny square
  (0.75 w, 1 crossing with the straight form) come out as sensible flat layouts close to the
  reference (the oval keeps a small zigzag at its join, which the reference does not have). The
  stress-majorisation start alone already gets most of the way there.
* The edging: the free layout puts the scallops side by side along a line, as an edging is worn;
  the reference stacks them one above the other. Both have long straight yarn segments between
  the scallops. The large RMS (4.6–4.9 w; scale factor 0.72–0.76, the free layout being the
  longer) measures a different arrangement more than a failure; neither layout is obviously the
  right one.
* The truly ruffled piece cannot be blocked flat and the recipe says so: forcing it into the
  plane gives 112–343 crossing segments (folds), against 16 in the reference.

**What failed, and why.**
* Corners: the hexagon comes out round (0.49 w from the reference's sharp hexagon, 0 folds with
  the straight form) and the granny square has rounded corners. Nothing in the network energy
  says where the corners are; the reference's hand-written rules put them there. (A round
  hexagon is a legitimate flat state of the same network, so this is a question of which flat
  shape the yarn takes, which needs a corner model, not a better solver.)
* Open mesh, chain loops, leaves, star points: the centre of mesh-wheel-8 collapses into a tangle
  (452 crossings with the straight form against 4 in the reference), the leaves of
  white-mat-leaves-8 overlap (844 against 183), star-16's rounds fold (73 against 2), and the
  pieces shrink: the best-fitting scale factor onto the reference is 1.2–1.7, i.e. the blocked
  layout is that much smaller than the reference, because parts of it lie on top of each other.
  The blocked layouts often have *lower* energy than the relaxed reference (mesh-wheel 0.64, cosy-rosette with the rest form 0.59): the
  energy rewards folding, because folding is how excess length is stored in a plane. A spring
  network has no term that forbids two parts of the fabric from occupying the same place in the
  plane; the app's blocked solve adds one (`orderEnergy`, `ringEnergy`) and starts from a
  fold-free layout. Bending does not supply that.
* The 3D phase mostly made it worse. Of the 12 lace comparisons (mesh-wheel, loop-rose, leaves,
  star-16, each with three networks), the in-plane-only control from the same start folded less in
  8 (e.g. mesh-wheel 16 against 452 and star-16 8 against 73 with the straight form; leaves, rest
  form, 220 against 998), about the same in 1, and more in 3 (loop-rose, by 3–15 %). Letting the piece go into 3D lets every region with excess length
  buckle; squeezing it back into the plane then turns the buckles into folds. The audit's hope that
  the third dimension would let folds escape was not borne out with this pinning schedule (only one
  schedule was tried).
* Long chain loops (loop-rose-5): the start itself already overlaps (194 crossings, as the
  reference's 196 do: its loops lie on top of each other), and nothing in the energy sorts the
  loops out.
* Note that the rest lengths themselves are not rule-free: the network builder still applies its
  own layout-derived rest-length passes (rows, polygons, spines, leaves, stadium ovals: the 11
  override passes the audit lists in `network.ts`). The oval's success, in particular, partly
  comes from the stadium rule's rest lengths. This experiment removed only the layout rules of the
  start (`embedding.ts` / `outline.ts`), not those.

## 5. Cost in solve time

The 66 pieces ≤ 2000 stitches, both starts (132 solves per configuration; one process on a shared
4-core machine, so wall times vary with load):

| config | total wall s | median wall-time ratio to today | 90th percentile | median iteration ratio | not converged |
|---|---:|---:|---:|---:|---:|
| today | 489 | 1.00 | 1.00 | 1.00 | 0 of 132 |
| straight-0.01 | 573 | 1.25 | 2.42 | 0.94 | 0 of 132 |
| straight-0.1 | 379 | 0.75 | 1.99 | 0.57 | 0 of 132 |
| straight-1 | 1269 | 1.54 | 15.65 | 1.14 | 9 of 132 |
| rest-0.01 | 759 | 1.73 | 3.42 | 0.91 | 0 of 132 |
| rest-0.1 | 575 | 1.26 | 2.65 | 0.73 | 0 of 132 |
| rest-1 | 1147 | 2.35 | 5.99 | 1.31 | 4 of 132 |

At β = 0.1 the angular term is *cheaper* than today on the median piece (fewer L-BFGS iterations:
the zero modes are gone); at β = 1 it is dearer and worse conditioned, with a long tail (the 90th
percentile straight-1 solve takes 16 times as long as today's) and 9 (straight) or 4 (rest) of 132
solves not reaching the tolerance within 20 000 iterations. The blocking recipe of section 4 took
0.5–52 s per piece and configuration, of which the stress-majorisation start was up to 16 s.

## 6. Recommendation

**Do not adopt the angular term as a fix for the free 3D solve's disagreement with the count
rule, and do not expect it to replace the reference-embedding rules.** Uncertainty and reasons:

* The disagreement is a mismatch between the network's rest lengths and a flat sheet (section 3,
  energy table), which any physically sized bending term leaves alone. This conclusion is solid for
  the model as it stands (45 of 45 disagreeing flat pieces show it).
* Only an implausibly stiff bending term (β = 1) improves the agreement, from 16/66 to 24/66, and it
  costs correct answers elsewhere. I would not adopt a parameter set chosen because it moves a score
  on a "truth" (the count rule) that itself has no blind test evidence.
* Blocking: the rule-free recipe gives good layouts for solid round and oval shapes and a plausible
  one for an edging, rounds off corners, and fails on everything lacy. The failures are about folds and corners, which bending
  does not address.

**Possible limited adoption: the 3D view only**, with the straight form at β ≈ 0.1. It is correct
physics (yarn resists bending at first order), it is smooth and cheap (fewer iterations on the
median piece), and it makes the 3D shape steadier against small changes of the start (class
changes 4/66 instead of 13/66). It should not be presented as making the 3D class a verdict. If
adopted, the fan pre-stress of the straight form (false ruffles on bobble-flower-coaster-6 and
hexagon-motif-6) needs handling, e.g. rest directions for wale triples in a fan.

**What it would let the project delete:** at most the generation of the 2-hop bend springs in the
network builders and the wale-bend rest-length rule (`Reference.wale_bend` in the lab, its mirror
in `network.ts`) if the straight form were used, and the reasoning in decisions #7 and #18 that
bending needs a triangulation. **What it would not let the project delete:** the reference
embedding (`embedding.ts`, `outline.ts`, `spine.ts`, `stadium.ts`, `c2c.ts`), the blocked solve's
non-crossing terms (`orderEnergy`, `ringEnergy`), or the rest-length override passes in `network.ts`.

**What I would test next, if the free 3D shape is to become a predictor** (not done here):
(1) fabric that is soft in compression: real crochet absorbs a few percent of excess length in
the plane because loops can slide, whereas the model's course and wale springs resist compression
as strongly as tension; (2) gravity on a table (the app has a table mode); (3) whether the rest
lengths that disagree by ~4 % with a flat sheet are right, which needs measured pieces; (4) a
signed rest curvature (a rod on a surface with a normal) if first-order bending of curved rounds is
wanted without the straight form's pre-stress.

## Limitations

* The lab mirror, not the app, ran the solves (same class as the app report on 60 of 66).
* "Agreement" is agreement with the count rule, which is not ground truth.
* Chain loops get no angular term (section 2); a loop that bows like a rod was not modelled.
* One pinning schedule and one start recipe were tried for blocking; another schedule could
  behave differently.
* β values were fixed in advance (0.01, 0.1, 1); no threshold was changed.

## How to reproduce

All from `lab/`, with `S` a scratch directory outside the repository. Seeds are fixed (the
perturbed start uses crc32 of the pattern name; the blocking noise seed is 20261208).

```
uv run python -m crolab.bendproto_export --out $S/corpus                       # compile the corpus (app compiler), ~10 s
uv run python -m crolab.bendproto_export --out $S/extra ../spec/fixtures/extra/blocking/oval_mat.cro
uv run python -m crolab.bendproto_checks --fig ../docs/feedback/2026-12-08-bending-energy-vs-angle.jpg   # section 1
uv run python -m crolab.bendproto_checks --N 48                                 # the 48-node ring
uv run pytest -q tests/test_bendproto.py                                        # section 2 checks
uv run python -m crolab.bendproto_corpus --cache $S/corpus --max-nodes 2000     # section 3, ~2 h
uv run python -m crolab.bendproto_corpus --cache $S/corpus --min-nodes 2000 \
    --configs today,straight-0.1,straight-1,rest-1 --starts report             # large pieces
    # (stopped by hand during vintage-hnm-1915-pinwheel-centrepiece-8 straight-1, after ~30 min)
uv run python -m crolab.bendproto_corpus --cache $S/corpus --table             # section 3 tables
uv run python -m crolab.bendproto_corpus --cache $S/corpus --energy-table      # energy table
uv run python -m crolab.bendproto_corpus --cache $S/corpus --cost-table        # section 5
uv run python -m crolab.bendproto_block --cache $S/corpus --extra $S/extra --fig-dir ../docs/feedback --out $S/block.json   # section 4, ~4 min
```

Every solve is one JSON line in `$S/corpus/runs.jsonl` (class, A, W, converged, iterations,
seconds, energies); the section 4 table is built from `$S/block.json` (the command also prints
the same numbers).
