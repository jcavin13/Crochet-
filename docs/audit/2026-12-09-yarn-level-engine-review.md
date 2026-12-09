# Review of the outside yarn-level engine ("yarnblock") and its report

Date: 2026-12-09. Subject: the standalone Python engine delivered with
`docs/audit/2026-12-09-yarn-level-report.md` (package `crochet-yarn-sim`: `src/yarnblock`, about
3,700 lines; tests; experiments; outputs; docs 01 to 04), written by another AI agent against
`YARN_LEVEL_BRIEF.md` and `YARN_LEVEL_FORMAT.md`. The engine was not copied into this repository.
File and line references below are to that package (`src/yarnblock/...`).

Every statement is tagged. **[ran]** means I checked it by running code (the engine unmodified,
driven from my own scripts in a separate directory, with numpy 2.5.5 / scipy 1.18.1 / Python 3.13,
single-threaded). **[read]** means it comes from reading the code or documents only.

## 1. Headline

**Believe the report's architecture description; do not believe its numbers.**

* The engine is a real piece of work: an energy on the stitch graph with a per-stitch yarn budget,
  yarn transfer variables that conserve total length by construction, sliding feet on chain spaces
  and chain rings as quadratic B-splines, 3D three-node bending, a board, gravity, pins, a lagged
  capstan friction potential and a "set" step that rewrites rest lengths. Gradients are correct where
  the energy is smooth, and the test suite passes (10/10). **[ran]**
* **None of its blocking runs is a converged equilibrium.** Every stage is two L-BFGS-B calls capped
  at 220 iterations with `gtol = 1e-3` N, and the result is used whether or not the optimiser
  converged. On the 20 supplied graphs 332 of 366 optimiser calls stop at the iteration cap; on the
  88 corpus pieces 587 of 612 do. The median final residual force on the corpus is 0.57 N, about
  6,500 times the weight of the heaviest node. The report does not mention this. **[ran]**
* Solving the same problems harder changes the answers: on the corpus, 28 of 85 verdicts change
  (25 of them towards "less flat"); on the 20 graphs, 4 verdicts change and dried
  heights move by up to 38 mm (`teaching-cup-basket` 13.9 → 52.3 mm; hyperbolic plane 22 → 38 mm); the headline "30.3 mm of yarn moved into chains" on
  `vintage-lady-star-5` becomes 3.2 mm, and `vintage-riego-vine-leaf-3`'s 12.1 mm becomes 2.6 mm.
  A 0.01 mm random nudge of the start flips one disputed verdict (riego vine leaf) in 2 of 3 seeds.
  Even the harder solves do not converge; one cause, traced on one piece, is that the bending term is
  singular when two nodes of a triple meet (section 5.3). **[ran]**
* The verdict is decided by a small number of hand-set thresholds, two of which carry most of the
  weight: "will not block flat" because the pinned course is stretched more than 22 % (21 of the 23
  corpus "will not" verdicts, 18 of them for that reason alone), and "firm pinning" because the piece still rippled more than two yarn
  diameters at the first pin-out size, so the pins were moved out 12 % and the 12 % then counts as
  firm pinning by construction (33 of 35 corpus "firm pinning" verdicts). The pin targets are the
  engine's own simple initial layout. **[ran]** for the counts, **[read]** for the mechanism.
* The two defects the report admits are real, and there are several more of the same kind
  (multi-piece graphs, mid rings, side-worked rows, layered pieces). **[ran]**
* Level 2: the "ring opening saturates at 2.1 to 2.2×" figure does not come from the rod model. It
  comes from a separate one-variable energy whose cap is the assumed formula
  C_taut / C_nom = 1 + πd / (2 w_ch) (1.97 for the worsted table). The rod model's yarn lengths are the
  lengths of hand-drawn centre lines and are never fed to Level 1. **[ran]** and **[read]**
* No sign of copied third-party code. **[read]**
* **None of the three models compared here (Level 0, the count rule, this engine) has been validated
  against a real piece.** Agreement among them is agreement among unvalidated models.

Recommendation in one line: port nothing yet. Two ideas are worth testing in the lab on their own
(sliding feet on rings and chain spaces; length-conserving yarn transfer variables), and the cheapest
swatch that confirms or sinks the engine's most distinctive prediction is the crowded `ch 6` ring
(swatch task 8) with the ring's circumference measured (section 12).

## 2. What I did

1. Unpacked the package graphs into a fresh directory and checked they equal the ones in
   `crochet-yarn-level-package.zip` and, for the 12 corpus graphs, the app compiler's current output
   (graph sections identical, `src` fields aside). The engine's `data/` JSON equals `spec/` here. **[ran]**
2. Ran the engine's tests (the only change: the hard-coded graph path in a copy of the test file). **[ran]**
3. Read `energy.py`, `solver.py`, `pinning.py`, `materials.py`, `layout.py`, `graph_io.py`,
   `unit_cell.py`, the tests, the experiment scripts and docs 01 to 04. **[read]**
4. Wrapped `scipy.optimize.minimize` inside the solver's namespace (no edit to the engine) to record,
   for every call: stop message, iterations, and the projected-gradient infinity norm recomputed at
   the returned point; optional overrides of `gtol`, `maxiter`, `ftol` and a start perturbation. **[ran]**
5. Re-ran all 20 supplied graphs, both procedures, default settings; then edge-only with
   `gtol = 1e-6`, `maxiter = 20000`, `ftol = 1e-15` ("tight"); determinism and 3 perturbed starts for
   12 pieces. **[ran]**
6. Ran all 88 corpus pieces (edge-only, default settings) from the corpus compile made this morning
   with the app's compiler (`crolab.bendproto_export` cache, which also records the count rule's class).
   Level 0 verdicts came from the same morning's lab `block_flat` "base" runs; I re-ran the lab's
   `block_flat` on three pieces and got the same verdicts. Then a tighter solve (`gtol = 1e-6`,
   `maxiter = 5000`) on the 85 pieces of at most 3,000 nodes. **[ran]**
7. Compiled two multi-piece projects with the app compiler and ran them. **[ran]**

## 3. What the engine computes

### 3.1 Degrees of freedom **[read]**

q = (X ∈ R^{3(N+N_mr)}, r_mr ≥ 0, s ∈ R^{N_b}, u). X: node positions (mm), plus one virtual centre
per magic ring; r_mr: magic-ring radius; s_b: yarn moved across the boundary between consecutive
nodes b = (i−1, i) in yarn order (cut at piece boundaries and colour changes); u: position of a
stitch's foot along the chain space or chain ring it is worked into.

Yarn budget per node: ℓ_i = ℓ_i⁰ + s_in(i) − s_out(i), with ℓ_i⁰ = a_i w_i + b_i h_i + π e_i d
(spec/yarn.md form; a, b, e per stitch type in `materials.py:395-409`). Σℓ is conserved identically
because every s_b is added to one node and subtracted from its neighbour (`energy.py:99-105`). The
report's "< 2e-12 mm" conservation is therefore true but says nothing about the physics: it is a
property of the parametrisation.

### 3.2 Energy **[read]** (`energy.py:343-763`)

With λ_i = (ℓ_i − π e_i d) / (ℓ_i⁰ − π e_i d), the preferred width and height scale with the yarn
budget: w̃_i = w_i λ_i, h̃_i = h_i λ_i.

* Course springs: ½ k_c (|x_j − x_i| − ½(w̃_i + w̃_j))². Chain-space edges use 0.05 k_c in
  compression (nearly tension-only). k from `_base_loop_stiffness` (`graph_io.py:153-172`):
  k = 18 B / w³ for stitches (the docstring says 16), 1.5 B / w³ for chains, floored at 0.015 EA / w.
* Wale springs to the anchor (midpoint for `between`), to a magic-ring centre (rest h̃ + r_mr), or to a
  foot on a B-spline through the space's chains: ½ k_w (|x_i − p(u)| − h̃_i)².
* Shear springs: 0.15 k_w to the anchor's course neighbours.
* Yarn-budget term: L_i^geom = a_i w_i(X) + b_i h_i(X) + π e_i d from the current edge lengths;
  E = Σ (EA / 2ℓ_i⁰) [max(0, L_i^geom − ℓ_i)² + 2 max(0, ℓ_i^min − ℓ_i)²]. This is what makes yarn
  flow: a stitch whose geometry demands more yarn than it holds pulls yarn across s.
* Bending: Σ (B m_b / ℓ̄_b)(1 − t̂₁·t̂₂) over three-node triples of *stitch nodes* (course triples
  weighted 0.25 on circular pieces, chain triples 0.35). This is O(θ²) for small angles, as claimed. It
  is the Bergou et al. centre-line bending form without twist, applied to the stitch network, not to
  yarn.
* Contact: bonded solid course edges may not shorten below min(0.7 L₀, 1.6 d); KD-tree pairs among
  counting stitches and ring chains (not chain-space chains) repel below the same distance; feet on one
  space keep 1.15 d apart; magic rings with more than 12 stitches are held open.
* Board ½ k (min(0, z))², gravity Σ m_i g z_i, pins ½ k_pin |x − target|².
* Friction: Σ F_b (√(Δs_b² + ε²) − ε), Δs measured from the start of the stage, with
  F_b = T̄_b · 2 tanh(μΘ_b/2) + μ (c B/d²)(Θ_b/π). The first part is the capstan law rewritten for the
  tension difference ((T₂−T₁)/T̄ = 2 tanh(μΘ/2) when T₂/T₁ = e^{μΘ}); that is correct. T̄ comes from the
  elastic energy's sensitivity to ℓ and is frozen ("lagged") for each optimiser call. The wrap angles
  Θ (π for a chain, 2.5π for sc, 4π for dc, 5π for tr) are assumed constants (`materials.py:396-409`),
  not derived. Foot sliding gets a similar threshold times the space length.

### 3.3 What "sliding", "friction", "wet/dry" and "setting" are in code **[read]**

| Word in the report | What the code does |
|---|---|
| yarn sliding | the s variables above, between consecutive nodes in yarn order only |
| sliding on rings and chain spaces | u along a quadratic B-spline through the chain nodes (open for `chsp`, periodic for chain rings), bounded to [0.02, 0.98] on open spaces |
| capstan friction | a rate-independent, Huber-smoothed threshold on Δs and Δu per stage, thresholds recomputed twice per stage |
| wet | B × 0.40 (0.45 for thread), μ = μ_wet, and **every** loop, wale and shear spring × 0.40, including the part of the stiffness that comes from the EA floor; EA in the yarn-budget term is not softened |
| dry | full stiffness, μ_dry |
| hygral setting | after the wet stage, each rest length becomes (1 − α) L_budget + α · clip(current length, floor, 1.12 L_budget), α = 0.6 to 0.7 (`solver.py:260-314`) |
| unpinned dry relaxation | pins removed, a small upward z seed added, relaxed on the board |

These match the report's description in outline. Two points the report does not make: the wet stage
softens the whole network, not only bending; and setting is a plastic rewrite of rest lengths with a
hard 12 % cap, not a model of anything measured.

### 3.4 Procedure and verdict **[read]** (`solver.py:406-583`)

1. Initial layout (`layout.py`): circular pieces are laid round by round, each round on a circle of
   radius (mean anchor radius + stitch height), stitches spaced in angle by nominal width; rows
   strip by strip. **Pin targets are these layout positions** (z set to 0, rotated onto the free
   state), `solver.py:441-476`, `pinning.py:96-98`.
2. Free dry relaxation on the board.
3. Wet pinning at edge scale 1.00. If the pinned piece's height range exceeds 2 d and the worst
   course stretch is at most 15 %, it is repeated at edge scale 1.12 (`solver.py:411, 483-528`).
4. Setting, unpinning, dry relaxation.
5. Verdict (`solver.py:317-403`), with H_z the height range, R_g the radius of gyration,
   A_z = range of per-round mean z / R_g and W_z = largest per-round std z / R_g:
   * will not block flat if dried H_z > 2.5 d and (A_z > 0.20 or W_z > 0.20); or pinned
     H_z > 3 d and pinned W_z > 0.12; or max(worst pinned course stretch, edge scale − 1) > 0.22;
     or mean yarn strain > 0.08;
   * else firm pinning if that stretch > 0.10, or edge scale > 1.04, or pinned H_z > 1.5 d and
     W_z > 0.08, or the free piece had H_z > 3 d and A_z or W_z > 0.22;
   * else blocks flat.

Consequences:

* **Using the 12 % retry is itself a "firm pinning" verdict** (edge scale 1.12 > 1.04). In the corpus
  run, 33 of the 35 "firm pinning" verdicts are exactly this. **[ran]**
* A_z and W_z are divided by R_g, so the buckling test gets laxer as pieces get bigger: a piece of
  R_g = 50 mm needs a per-round z standard deviation of 10 mm to count as buckled. `flat_sc_circle`
  dries with a 10.2 mm height range (3.7 d; tight solve) and is reported "blocks flat"; the report
  gives `flat_dc_circle`'s 0.4 mm and leaves `flat_sc_circle`'s height out. **[ran]**
* The hyperbolic plane passes its sanity test narrowly: in my default re-run A_z = 0.202 and
  W_z = 0.209 against thresholds of 0.20. In the engine's own sensitivity sweep, B × 0.25 turns the
  hyperbolic plane into "firm pinning" with a 15.4 mm dried height (`outputs/sensitivity_sweeps.json`).
  The brief said a model that flattens a hyperbolic plane is wrong; the report lists this case only as
  one of "3 verdict flips" from B. **[ran]** / **[read]**
* In the corpus, 21 of 23 "will not block flat" verdicts include the "course stretch > 22 %" reason,
  and 18 have no other reason; only one includes dried buckling. Stretches of 300 % to 900 % occur
  (`sc_sphere` 925 %, `vintage-priscilla-tatting-ball` 396 %, `vintage-beeton-doyley-layered-rose-6`
  306 %): these are the pins pulling a round towards a target the layout chose, not a physical
  prediction. `teaching-ruffle-shell-doily`'s "will not block flat" is for a 72 % *stretch*, with
  0.0 % yarn strain; the report presents it as "20.3 mm solid-shell ruffles". **[ran]**
* The verdict docstring says the thresholds were "stated prior to running corpus; never fitted to
  corpus verdicts". I cannot check that. Design note item 6 says the ≤ 12-stitch closed magic ring and
  the angular placement were changed because `flat_dc_circle` came out 20 % too full, i.e. the layout
  was adjusted until a sanity fixture passed. **[read]**

### 3.5 Constants **[read]**

Hand-set numbers that change results, with the source the code gives (none is measured):

| Where | Constant | Stated source |
|---|---|---|
| `materials.py:323-388` | d, linear density, EA, B, B_wet/B_dry, μ_dry, μ_wet, α_set per yarn weight | "literature/assumed"; EA and B are not traceable to a cited value |
| `materials.py:335-337` | steric 1.6 d, foot 1.15 d, knot clamp c = 1 | "level2" (they are typed in; Level 2 does not produce them) |
| `materials.py:396-409` | wrap angles Θ, strand counts a, b, e, bending multipliers | spec/yarn.md for a, b, e; Θ and multipliers assumed |
| `graph_io.py:166-171` | k = 18 B/w³ (stitches), 1.5 B/w³ (chains), floor 0.015 EA/w | "C ~ 12-24 ... Poincloux 2018; verified by Level-2 probe" (no such verification in the code) |
| `graph_io.py:592, 678, 704` | turning-chain wale × 0.6, shear × 0.15, course bending × 0.25 on circles | none |
| `graph_io.py:300` | knot-jam floor 0.25 / 0.35 of free yarn | none |
| `energy.py:57-68` | k_board 20, k_pin 10 (12 when wet), k_contact 2 N/mm | none |
| `energy.py:411, 427, 507, 666` | slack 0.05, jam 0.70 L₀, magic ring shut ≤ 12 stitches with 0.45 d per extra foot, chain bending 0.35 | fixture-driven (12-stitch rule, design note item 6) or none |
| `energy.py:51-52` | Huber widths ε_s = 0.02 mm, ε_u = 0.01 | chosen for speed (design note item 5) |
| `solver.py:61-63, 411-413` | 2 outer passes, gtol 1e-3, maxiter 220, edge scales (1.00, 1.12) | none |
| `solver.py:137, 348-371, 527` | 2.5 d, 3 d, 1.5 d, 2 d; 0.20, 0.22, 0.12, 0.08; stretch 0.10, 0.15, 0.22; yarn strain 0.08; scale 1.04 | "physical thickness" / none |
| `solver.py:287-311` | set cap 1.12 L_budget; floors 0.3 L₀ (slack), 0.5 h₀ | none |
| `pinning.py:56-93, 122, 181` | scalloped-edge peak picking (relief > 12 %, top 35 %), one pin per 22 mm (rounds) or 25 mm (rows), 6 to 24 edge pins | none |
| `layout.py:211, 224, 288` | chain arc weight 0.85, picot offset 0.6 h, arch rise cap 0.65 L | none |

No constant is keyed on a piece name, pattern name or stitch pattern; I searched for it. **[read]**

## 4. Tests **[ran]** then **[read]**

All 10 pass in 13 s. What they do:

| Test | What it checks | Comment |
|---|---|---|
| Level 1 FD (2 graphs) | central differences on the total energy, at random positions (σ = 2 mm), on a random 50 of the position coordinates and 40 each of s and u, tolerance 1e-6 relative to max(1, \|g\|) | Sound, and it does cover every term at once. It cannot see the bending singularity (nodes never coincide at random points) or the kinks of the max(0, ·) terms. "Shear" is not in the list of terms asserted active. The report's "every Level-1 term < 2e-7" is one combined check, not per term. |
| Level 2 FD | rod energy at a perturbed sc centre line | fine |
| O(θ²) slope | energy of a three-node row at θ = 1e-3, 1e-2, 1e-1 with all other terms off | tautological: E = w(1 − cos θ) is quadratic by inspection |
| conservation + stick-slip | three chains, ends pinned with k = 500 N/mm, yarn flows slack → taut at μ = 0.10; hysteresis kept at μ = **1.2** | conservation holds by construction; the stick test uses a friction coefficient 3.4× the model's dry value |
| ring opening monotone | Level 2 one-variable ring model | fine, but the model is a formula (section 8) |
| four sanity checks | verdict strings for flat sc, flat dc, cone, hyperbolic plane | they pass; the hyperbolic plane meets its two buckling criteria narrowly (dried W_z 0.209 against 0.20, pinned W_z 0.135 against 0.12 in my re-run); no height or size is asserted |
| determinism | the same run twice in one process | trivial; results are not reproducible across machines (section 6) |

The tests and experiment scripts contain hard-coded absolute paths on the author's machine,
including a user name, contrary to the brief's "no personal names" rule.

## 5. Convergence

### 5.1 Default settings **[ran]**

`_relax_stage` (`solver.py:57-97`) runs two L-BFGS-B calls per stage (contact list and friction
thresholds rebuilt between them) with `gtol = 1e-3`, `ftol = 1e-10`, `maxiter = 220`, and discards
`res.success`. A full run is 6 calls (8 with the 12 % retry; 10 to 16 for centre-outwards).

| | calls | stopped at 220 iterations | converged on the gradient test |
|---|---:|---:|---:|
| 20 supplied graphs, both procedures | 366 | 332 | 4 (30 more stopped on the relative-decrease test) |
| 88 corpus pieces, edge-only | 612 | 587 | 2 (22 more stopped on the relative-decrease test, 1 on a failed line search) |

Final projected-gradient norms of the last stage range from 9e-4 N (`flat_dc_circle`) to 570 N
(`edging_crosswise_fan2_gen2`); corpus median 0.57 N. The `gtol` itself (1 mN) is already about 3.5
times the weight of one worsted sc and 15 to 30 times that of one thread stitch, so gravity, which the
report counts on to decide what "lies flat", is below the tolerance. The engine's own swatch script
says so (`experiments/run_swatch_predictions.py:392`: "nodal gravitational forces are ~2.7e-4 N
(needs gtol = 1e-7 to converge!)"), and uses tighter settings there, but not for the blocking runs.

### 5.2 Why the runtime "scales as N^0.58" **[ran]**

Because the iteration count is fixed. With 96 % of calls stopping at 220 iterations, a run is about
1,300 to 1,800 iterations whatever the piece, each O(N) (about 4 µs per node per iteration here)
plus fixed Python overhead (graph compile, contact-pair loops). Fitting t ∝ N^p to my 88 corpus runs
gives p = 0.82 overall and p = 1.30 above 1,000 nodes. The experiment report (02, section 6) half
says this ("L-BFGS-B hits the fixed 220-iteration cap on smaller meshes"); the cap is hit on all
sizes, and the summary report gives the exponent without the reason.

### 5.3 Tighter solves, and why they still do not converge **[ran]**

Edge-only, `gtol = 1e-6`, `maxiter = 20000`, `ftol = 1e-15` on the 20 graphs:

| piece | N | shipped verdict, H_z | my default re-run | tight solve | tight converged? |
|---|---:|---|---|---|---|
| chain_space_motif | 178 | flat, 1.30 | flat, 1.51 | flat, 1.84 | no |
| doily_spikes_8 | 256 | firm, 3.75 | firm, 3.91 | **will not, 16.05** | yes (last stage) |
| edging_crosswise_fan2_gen2 | 254 | will not, 20.31 | will not, 20.71 | will not, 16.94 | no |
| flat_dc_circle | 195 | flat, 0.41 | flat, 0.40 | flat, 0.00 | yes |
| flat_sc_circle | 216 | flat, 8.02 | flat, 7.98 | flat, 10.24 | yes |
| granny-square-motif | 292 | flat, 0.99 | flat, 1.11 | flat, 0.00 | yes (last stage) |
| hyperbolic_plane | 213 | will not, 22.62 | will not, 21.94 | will not, 37.98 | yes (last stage) |
| petal-doily-12 | 2064 | flat, 0.42 | flat, 0.50 | flat, 0.70 | no |
| picot-coaster-24 | 116 | flat, 1.85 | flat, 1.84 | flat, 0.33 | no |
| sc_cone | 132 | will not, 4.19 | will not, 13.59 | will not, 7.31 | no |
| sc_sphere | 300 | will not, 19.40 | will not, 16.69 | will not, 9.06 | no |
| teaching-cup-basket | 416 | will not, 16.84 | will not, 13.87 | will not, 52.26 | yes (last stage) |
| teaching-ruffle-shell-doily | 474 | will not, 20.30 | will not, 20.28 | will not, 36.73 | yes |
| vintage-beeton-doyley-rosette-6 | 907 | firm, 2.48 | firm, 2.44 | firm, 3.98 | no |
| vintage-hnm-1916-rose-medallion-8 | 209 | firm, 2.56 | firm, 2.68 | firm, 4.70 | no |
| vintage-irish-rosette-6 | 269 | firm, 4.94 | firm, 5.93 | **will not, 8.74** | no |
| vintage-lady-star-5 | 503 | firm, 4.04 | firm, 4.13 | firm, 4.96 | no |
| vintage-priscilla-gap-shell-rosette-6 | 155 | firm, 3.18 | firm, 3.58 | **will not, 4.72** | no |
| vintage-riego-vine-leaf-3 | 254 | flat, 1.51 | flat, 1.80 | **firm, 4.10** | no |
| vintage-white-cosy-rosette-8 | 330 | flat, 2.60 | flat, 2.51 | flat, 2.53 | no |

(H_z = dried height range in mm.) Four of 20 verdicts change, three of them disputed pieces, and every
change is towards "less flat". Of 136 optimiser calls in the tight runs only 38 meet the gradient
test; 46 end in a failed line search with a residual of 10² to 10⁶ N.

I traced one cause of the failed line searches, on one piece: the bending term. Its gradient is
(B m / ℓ̄)(t̂₂ − (t̂₁·t̂₂) t̂₁)/l₁, with l₁ clamped at 1e-12 (`energy.py:657-676`), so it blows up when two
nodes of a triple meet, and nothing stops them meeting (chains have no non-bonded contact; bonded
pairs are excluded from it). On `vintage-hnm-1916-rose-medallion-8` the stalled state has nodes 63 (a
chain) and 64 (a tr) at the same point; the residual on node 64 is 652,114 N with bending and
0.004 N without it. That is a real defect: harder solving drives some pieces into a singular state
rather than to an equilibrium.

### 5.4 Yarn rearrangement under a tighter solve **[ran]**

| piece | report: max single-node change; net into chains | my default re-run | tight |
|---|---|---|---|
| vintage-lady-star-5 | 13.4 mm; +30.3 mm | 13.7; +27.6 | 2.2; +3.2 |
| vintage-riego-vine-leaf-3 | 4.4 mm; +12.1 mm | 3.8; +27.2 | 1.2; +2.6 |
| vintage-priscilla-gap-shell-rosette-6 | 8.5 mm; +0.7 mm | 8.4; +1.9 | 11.6; +0.7 |
| vintage-irish-rosette-6 | 3.2 mm; +0.7 mm | 3.4; +2.4 | 3.0; −0.0 |
| chain_space_motif | 0.03 mm; −0.02 mm | 0.03; −0.04 | 0.02; −0.05 |

The rearrangement figures the report leads with are mostly transients of an unfinished minimisation.
Large single-stitch gains (the report's own caveat) persist on one piece: 11.6 mm into one dc of
`vintage-priscilla-gap-shell-rosette-6`, a third of its yarn.

## 6. Reproduction, determinism, sensitivity to the start **[ran]**

* Verdicts: my default re-run of all 40 (graph, procedure) pairs gives the same 40 verdicts as the
  shipped `outputs/*.json`. Pinning order changes one verdict (`doily_spikes_8`), as reported.
* Heights do not reproduce across machines: `sc_cone` dries at 4.19 mm in the shipped output and
  13.59 mm here; `sc_sphere` 19.40 against 16.69; `teaching-cup-basket` 16.84 against 13.87. Same
  code, same inputs; the difference is floating-point detail in an unconverged iteration.
* The same run twice on one machine is bit-identical.
* Start perturbed by 0.01 mm (Gaussian, all coordinates, 3 seeds), edge-only:

| piece | base | seed 1 | seed 2 | seed 3 |
|---|---|---|---|---|
| vintage-riego-vine-leaf-3 | flat 1.80 | **firm 2.39** | **firm 1.58** | flat 2.22 |
| sc_cone | will not 13.59 | will not 3.75 | will not 13.99 | will not 13.30 |
| vintage-lady-star-5 | firm 4.13 | firm 2.85 | firm 2.93 | firm 3.38 |
| vintage-irish-rosette-6 | firm 5.93 | firm 4.78 | firm 5.15 | firm 5.43 |
| teaching-ruffle-shell-doily | will not 20.28 | will not 15.77 | will not 20.96 | will not 19.64 |
| 7 others (flat circles, hyperbolic, white-cosy, priscilla, hnm, spikes) | | same verdicts; heights move by up to 2.3 mm (hyperbolic plane) | | |

The report's claim "riego vine leaf blocks flat (1.5 mm) ... matching the count rule and the
historical flat leaf" rests on a verdict that flips with a hundredth of a millimetre of noise and
with a tighter solve.

## 7. Corpus run (88 pieces) **[ran]**

Engine: edge-only, the engine's default settings, every corpus piece compiled by the app compiler
this morning. "Calls converged" counts L-BFGS-B calls that stopped on a convergence test rather than
the iteration cap. "Tight" is `gtol = 1e-6`, `maxiter = 5000` (85 pieces up to 3,000 nodes; the three
largest were not re-run). Level 0 is the lab's `block_flat`; count rule is the app's
`analyzeFlatness(...).final` (n/a: no round classifiable). Final residual is the projected-gradient norm at the end of the last stage. Abbreviations: flat = blocks flat,
firm = firm pinning, WILL NOT = will not block flat.

| piece | nodes | Level 0 | count rule | engine (default settings) | calls ending on a convergence test | final residual (N) | dried height (mm) | engine, tighter solve | height (mm) |
|---|---:|---|---|---|---|---:|---:|---|---:|
| vintage-clark-button-5 | 85 | flat | flat | WILL NOT | 0/8 | 0.066 | 3.0 | WILL NOT | 11.1 |
| vintage-priscilla-tatting-ball | 110 | WILL NOT | cup | WILL NOT | 3/6 | 9.5e+02 | 4.1 | WILL NOT | 3.8 |
| picot-coaster-24 | 116 | flat | flat | flat | 0/6 | 0.012 | 1.8 | flat | 0.3 |
| vintage-beeton-doyley-flower-4 | 118 | flat | flat | flat | 0/6 | 0.29 | 2.3 | firm | 4.9 |
| vintage-priscilla-tatting-butterfly-body | 129 | WILL NOT | cup | WILL NOT | 2/6 | 2.7e+02 | 4.1 | WILL NOT | 13.9 |
| vintage-kerzman-scallop-edging | 130 | flat | n/a | WILL NOT | 1/6 | 2.2e+05 | 2.6 | WILL NOT | 2.9 |
| vintage-dillmont-cluster-stitch | 131 | flat | n/a | WILL NOT | 1/6 | 3.4e+05 | 2.6 | WILL NOT | 1.8 |
| vintage-priscilla-tatting-ornament | 150 | WILL NOT | cup | WILL NOT | 3/6 | 1.3e+03 | 5.3 | WILL NOT | 7.9 |
| vintage-lady-linked-ring-25 | 151 | flat | flat | flat | 1/6 | 0.00098 | 0.0 | flat | 0.0 |
| vintage-priscilla-gap-shell-rosette-6 | 155 | WILL NOT | ruffle | firm | 0/8 | 0.4 | 3.6 | WILL NOT | 12.0 |
| puff-star-coaster-5 | 167 | flat | flat | firm | 0/8 | 0.024 | 3.1 | WILL NOT | 15.1 |
| vintage-kerzman-shell-stitch | 167 | flat | n/a | WILL NOT | 1/6 | 1.3e+02 | 5.0 | WILL NOT | 3.4 |
| vintage-kerzman-rosette-8 | 171 | flat | flat | firm | 0/8 | 0.013 | 3.1 | firm | 3.2 |
| vintage-hnm-1916-rose-medallion-8 | 209 | flat | flat | firm | 1/8 | 1e+02 | 2.7 | firm | 4.7 |
| bobble-flower-coaster-6 | 234 | flat | flat | flat | 0/6 | 0.15 | 2.1 | flat | 4.2 |
| vintage-kirchmaier-filet-insertion | 238 | flat | n/a | WILL NOT | 0/6 | 18 | 2.0 | firm | 4.9 |
| vintage-riego-vine-leaf-3 | 254 | firm | flat | flat | 0/6 | 1.6 | 1.8 | firm | 3.9 |
| vintage-irish-rosette-6 | 269 | firm | flat | firm | 1/8 | 0.036 | 5.9 | firm | 5.8 |
| vintage-beeton-point-rosette-11 | 270 | flat | flat | firm | 0/6 | 1.5 | 1.0 | firm | 2.7 |
| vintage-beeton-doyley-wheel-10 | 282 | flat | flat | flat | 0/6 | 0.28 | 0.1 | flat | 0.8 |
| vintage-rundall-fan-medallion-4 | 285 | flat | flat | firm | 0/8 | 0.72 | 3.4 | firm | 7.7 |
| granny-square-motif | 292 | flat | flat | flat | 0/6 | 0.31 | 1.1 | flat | 0.0 |
| popcorn-ridge-mat-8 | 292 | flat | flat | flat | 1/6 | 0.00089 | 2.7 | flat | 0.0 |
| vintage-beeton-doyley-fan-rosette-6 | 296 | flat | flat | flat | 0/6 | 0.17 | 2.1 | firm | 2.2 |
| vintage-beeton-doyley-picot-rosette-6 | 302 | flat | flat | flat | 0/6 | 0.51 | 2.1 | firm | 3.2 |
| hexagon-motif-6 | 312 | flat | flat | flat | 0/6 | 0.41 | 4.9 | flat | 4.2 |
| vintage-beeton-doyley-wheel-24 | 322 | flat | flat | flat | 0/6 | 0.21 | 2.2 | firm | 3.8 |
| vintage-priscilla-pair-wheel-6 | 326 | flat | flat | flat | 0/6 | 0.1 | 0.5 | firm | 1.7 |
| vintage-white-cosy-rosette-8 | 330 | flat | ruffle | flat | 2/6 | 0.25 | 2.5 | flat | 2.5 |
| vintage-caulfeild-raised-rose-6 | 338 | flat | flat | flat | 0/6 | 0.89 | 1.6 | WILL NOT | 6.9 |
| vintage-priscilla-1914-fan-medallion-16 | 341 | flat | flat | firm | 0/8 | 0.56 | 2.7 | firm | 3.3 |
| vintage-beeton-doyley-petal-rosette-6 | 350 | flat | flat | firm | 0/8 | 0.24 | 2.1 | firm | 9.3 |
| vintage-dillmont-hexagon-6 | 350 | WILL NOT | ruffle | WILL NOT | 0/8 | 0.077 | 7.4 | WILL NOT | 20.4 |
| vintage-beeton-doyley-petal-5 | 395 | flat | flat | firm | 0/8 | 1 | 2.5 | firm | 4.3 |
| spiral-sc-mat-fan-edge | 415 | flat | flat | flat | 0/6 | 1.8 | 1.2 | flat | 5.6 |
| teaching-cup-basket | 416 | WILL NOT | cup | WILL NOT | 0/6 | 1.3 | 13.9 | WILL NOT | 44.8 |
| vintage-beeton-doyley-cone-star-7 | 428 | flat | flat | firm | 0/8 | 1.9 | 3.9 | firm | 5.3 |
| vintage-beeton-doyley-trefoil-3 | 429 | firm | flat | firm | 0/8 | 0.28 | 2.4 | firm | 6.0 |
| vintage-beeton-doyley-rosette-4 | 432 | flat | flat | firm | 0/8 | 0.81 | 2.1 | firm | 3.9 |
| vintage-clark-popcorn-belt | 449 | flat | n/a | firm | 0/8 | 0.2 | 2.4 | firm | 0.0 |
| vintage-beeton-doyley-gap-wheel-28 | 460 | firm | flat | flat | 0/6 | 0.51 | 2.0 | firm | 3.9 |
| vintage-beeton-clover-border | 464 | flat | n/a | WILL NOT | 0/6 | 98 | 2.7 | WILL NOT | 3.3 |
| vintage-dillmont-coloured-star-6 | 472 | flat | flat | flat | 0/6 | 0.05 | 3.4 | firm | 7.8 |
| teaching-ruffle-shell-doily | 474 | WILL NOT | ruffle | WILL NOT | 0/8 | 0.11 | 20.3 | WILL NOT | 35.7 |
| vintage-lady-star-5 | 503 | flat | flat | firm | 0/8 | 0.35 | 4.1 | firm | 5.0 |
| vintage-riego-medieval-rose-6 | 504 | flat | flat | WILL NOT | 0/8 | 0.36 | 5.6 | WILL NOT | 5.9 |
| vintage-beeton-doyley-rosette-11 | 508 | firm | flat | flat | 0/6 | 0.86 | 2.2 | firm | 5.2 |
| rep-from-star-rosette-8 | 512 | flat | flat | firm | 0/8 | 0.35 | 3.0 | firm | 3.1 |
| vintage-rundall-point-medallion-8 | 537 | flat | cup | WILL NOT | 0/6 | 0.53 | 2.8 | firm | 6.4 |
| vintage-white-fringe-wheel-20 | 556 | firm | flat | firm | 0/8 | 0.82 | 2.8 | firm | 5.7 |
| vintage-caulfeild-wool-aster-12 | 558 | flat | cup | WILL NOT | 0/6 | 1.6 | 5.3 | WILL NOT | 14.2 |
| vintage-clark-coaster-doily-11 | 671 | flat | flat | flat | 0/6 | 0.26 | 2.1 | WILL NOT | 5.3 |
| vintage-beeton-doyley-loop-rose-5 | 687 | flat | flat | firm | 0/8 | 0.32 | 2.0 | firm | 4.0 |
| vintage-beeton-doyley-star-16 | 748 | flat | flat | flat | 0/6 | 1.1 | 2.4 | firm | 8.7 |
| uk-terms-wheel-16 | 758 | flat | flat | flat | 0/6 | 0.35 | 0.2 | flat | 1.2 |
| vintage-caulfeild-raised-rose-8 | 762 | flat | flat | flat | 0/6 | 9.3 | 1.3 | firm | 7.5 |
| vintage-beeton-doyley-point-star-6 | 780 | flat | flat | firm | 0/8 | 2 | 3.6 | WILL NOT | 8.3 |
| vintage-white-wheel-12 | 781 | flat | flat | firm | 0/8 | 0.53 | 2.4 | firm | 3.8 |
| vintage-priscilla-1912-layered-rose-6 | 837 | flat | flat | WILL NOT | 0/6 | 53 | 3.1 | WILL NOT | 6.0 |
| vintage-beeton-doyley-star-petals-8 | 842 | flat | flat | WILL NOT | 0/6 | 8.3e+02 | 1.4 | WILL NOT | 10.9 |
| vintage-beeton-doyley-layered-rose-6 | 854 | flat | flat | WILL NOT | 0/6 | 40 | 0.9 | WILL NOT | 5.4 |
| vintage-beeton-antimacassar-circle-8 | 862 | flat | flat | flat | 0/6 | 0.18 | 1.7 | firm | 4.3 |
| vintage-beeton-doyley-rosette-6 | 907 | flat | flat | firm | 0/8 | 1.9 | 2.4 | firm | 4.0 |
| vintage-beeton-doyley-rosette-8 | 934 | firm | flat | firm | 1/8 | 5.8 | 2.2 | firm | 2.2 |
| solid-centre-lace-border-24 | 977 | flat | flat | flat | 0/6 | 2.5 | 0.7 | flat | 0.6 |
| vintage-beeton-doyley-mesh-wheel-8 | 1103 | flat | flat | flat | 4/6 | 13 | 2.0 | firm | 2.3 |
| vintage-mee-doily-fan-wheel-8 | 1266 | flat | flat | firm | 0/8 | 0.057 | 5.4 | firm | 11.7 |
| vintage-white-mat-leaves-8 | 1331 | flat | flat | firm | 0/8 | 0.54 | 4.3 | firm | 9.1 |
| sunburst-dtr-doily-20 | 1333 | flat | flat | WILL NOT | 0/8 | 0.58 | 2.0 | firm | 2.4 |
| vintage-mee-doily-block-wheel-9 | 1380 | flat | flat | firm | 0/8 | 0.058 | 2.9 | firm | 2.5 |
| vintage-coats-1920-medallion-9 | 1409 | flat | flat | flat | 0/6 | 0.77 | 2.2 | firm | 3.8 |
| vintage-corticelli-1919-wedge-wheel-8 | 1430 | flat | ruffle | firm | 0/6 | 0.33 | 4.6 | WILL NOT | 5.4 |
| vintage-priscilla-star-medallion-8 | 1526 | flat | flat | firm | 0/8 | 0.49 | 3.3 | firm | 5.9 |
| vintage-kerzman-leaf-rosette-8 | 1592 | flat | flat | firm | 0/8 | 2.9 | 7.2 | firm | 9.2 |
| vintage-kerzman-ridged-square-4 | 1595 | flat | flat | firm | 0/8 | 1.8e+04 | 5.6 | WILL NOT | 6.7 |
| vintage-mee-doily-column-wheel-10 | 1682 | flat | flat | firm | 1/8 | 0.065 | 2.1 | firm | 4.3 |
| vintage-lambert-star-bottom-7 | 1709 | firm | flat | flat | 0/6 | 0.82 | 0.6 | WILL NOT | 6.3 |
| vintage-mee-doily-loop-wheel-10 | 1802 | flat | flat | firm | 0/8 | 0.37 | 3.0 | firm | 5.4 |
| vintage-corticelli-1919-oval-cover | 2041 | flat | flat | firm | 0/8 | 3.3 | 7.5 | WILL NOT | 16.2 |
| petal-doily-12 | 2064 | flat | flat | flat | 0/6 | 0.34 | 0.5 | flat | 0.7 |
| spiderweb-doily-10 | 2136 | flat | flat | flat | 0/6 | 0.93 | 1.7 | firm | 3.0 |
| vintage-orr-1915-star-doily-10 | 2179 | WILL NOT | ruffle | firm | 0/8 | 0.6 | 4.5 | WILL NOT | 8.9 |
| vintage-mee-doily-wedge-wheel-6 | 2221 | flat | flat | firm | 0/8 | 2.1 | 2.4 | firm | 3.9 |
| wheel-mesh-centrepiece-8 | 2612 | flat | flat | firm | 1/8 | 0.57 | 2.2 | firm | 3.8 |
| vintage-priscilla-irish-doily-16 | 2666 | flat | flat | WILL NOT | 0/8 | 1.6 | 2.5 | WILL NOT | 5.0 |
| vintage-priscilla-plate-doily-15 | 5768 | flat | flat | WILL NOT | 0/8 | 0.45 | 2.9 | - |  |
| vintage-priscilla-star-mesh-doily-5 | 7512 | flat | flat | WILL NOT | 0/8 | 8.9 | 2.4 | - |  |
| vintage-hnm-1915-pinwheel-centrepiece-8 | 8078 | flat | flat | WILL NOT | 0/8 | 4 | 3.2 | - |  |

### 7.1 Agreement

Default settings, 88 pieces ("flat-ish" = blocks flat or firm pinning):

| comparison | agree | of |
|---|---:|---:|
| engine vs Level 0, exact three-way verdict | 36 | 88 |
| engine vs Level 0, flat-ish vs will not | 69 | 88 |
| engine vs count rule, flat vs (cup or ruffle) | 68 | 82 (6 n/a excluded) |
| for reference: Level 0 vs count rule, same binary | 78 | 82 |

Cross-tabulation, default settings (columns: engine blocks flat / firm / will not):

| | flat | firm | will not |
|---|---:|---:|---:|
| Level 0 blocks flat (72) | 26 | 29 | 17 |
| Level 0 firm pinning (8) | 4 | 4 | 0 |
| Level 0 will not (8) | 0 | 2 | 6 |
| count rule flat (70) | 29 | 31 | 10 |
| count rule cup (6) | 0 | 0 | 6 |
| count rule ruffle (6) | 1 | 3 | 2 |
| count rule n/a (6) | 0 | 1 | 5 |

Convergence: no corpus run has every optimiser call ending on a convergence test; 15 of 88 have at
least one. With the tighter solve (85 pieces): **28 of 85 verdicts change** (25 towards "less flat": 15 flat → firm,
3 flat → will not, 7 firm → will not; 3 the other way, will not → firm; list below), the median change in
dried height is 2.0 mm and the largest 30.9 mm, and still only 23 of 626 optimiser calls meet the
gradient test (212 end in a failed line search). Agreement with the tighter verdicts: Level 0 exact
27/85, Level 0 binary 66/85, count rule binary 64/79.

Verdicts that change with the tighter solve: vintage-beeton-doyley-flower-4 (flat → firm),
vintage-priscilla-gap-shell-rosette-6 (firm → will not), puff-star-coaster-5 (firm → will not),
vintage-kirchmaier-filet-insertion (will not → firm), vintage-riego-vine-leaf-3 (flat → firm),
vintage-beeton-doyley-fan-rosette-6, -picot-rosette-6, -wheel-24, -gap-wheel-28, -rosette-11,
-star-16, -mesh-wheel-8, vintage-beeton-antimacassar-circle-8, vintage-priscilla-pair-wheel-6,
vintage-dillmont-coloured-star-6, vintage-caulfeild-raised-rose-8, vintage-coats-1920-medallion-9,
spiderweb-doily-10 (all flat → firm), vintage-caulfeild-raised-rose-6, vintage-clark-coaster-doily-11,
vintage-lambert-star-bottom-7 (flat → will not), vintage-rundall-point-medallion-8 and
sunburst-dtr-doily-20 (will not → firm), vintage-beeton-doyley-point-star-6,
vintage-corticelli-1919-wedge-wheel-8, vintage-kerzman-ridged-square-4,
vintage-corticelli-1919-oval-cover, vintage-orr-1915-star-doily-10 (firm → will not).

### 7.2 Reading the table

* The engine calls far fewer pieces "blocks flat" than Level 0 does, mostly because of the 12 %
  retry rule (firm pinning) and the 22 % stretch rule against its own layout (will not).
* It agrees with the count rule on all six "cup" pieces (as "will not") and on only two of six
  "ruffle" pieces: the stretch test catches cups (rounds too short for the layout's circle) but the
  R_g-normalised buckling test misses most ruffles.
* The engine's corpus verdicts are not a stable property of the model: a third of them change when
  the same energy is minimised harder, and the harder solves are not converged either.
* All three are unvalidated. Agreement with Level 0 or the count rule is not evidence for the engine,
  and disagreement is not evidence against it; only swatches can say.

## 8. Defects of the same kind as the two admitted **[ran]**

| Defect | Evidence |
|---|---|
| Chain-space chains have no non-bonded contact (admitted) | `energy.py:245` includes only counting stitches and ring chains. In my re-run of `vintage-white-cosy-rosette-8`, 12 pairs of chain nodes from different arches end closer than half a yarn diameter; `vintage-lady-star-5` 12, `vintage-beeton-doyley-rosette-6` 16; in `vintage-lady-star-5` and `vintage-riego-vine-leaf-3` arches cross each other in the plane (3 crossings each). The comment at `energy.py:280-281` describes a round-separation filter the code does not apply. |
| Side-worked border rows (admitted) | `edging_crosswise_fan2_gen2`: the 34 stitches of Row 18, worked into the row ends along a 200 mm side, are all laid at one x (22.2 mm) within 4 mm in y at a corner (`layout.py:363-364` puts every stitch at anchor + (0, h)). The resulting 99.5 % "stretch" is the verdict. Worse than "mis-placed". |
| Multi-piece graphs | `layout.py` ignores `graph.pieces` and `place`. Compiled `circle-trio-coasters` (three flat circles) and `solid-squares-whipstitched` (nine squares): every piece is laid on the same origin, they interpenetrate, and both are "will not block flat" with 21 to 22 mm heights. The report says multi-piece graphs were not run; they are not supported. |
| `mid` rings | All chain rings are pre-placed on a circle round the origin (`layout.py:97-110`). In `vintage-riego-medieval-rose-6` the rings of round index 7, made along the round, sit at radius 2.1 mm, against 9.1 mm for the rest of their round. `space.mid` and `space.padding` are not read anywhere. That piece is "will not block flat", pinned ripple. |
| Layered pieces | Rounds worked behind earlier ones (layered roses) are laid as ever-larger circles in one plane; `vintage-beeton-doyley-layered-rose-6` reads 306 % stretch, `vintage-priscilla-1912-layered-rose-6` 32 %, both "will not". **[ran]** for the verdicts; the cause is **[read]**. |
| Rows in general | Row pieces are laid strip by strip with the first row along x and later rows stacked in y; no turning geometry beyond flipping direction. Five of the six row pieces in the corpus are "will not block flat", all with the stretch reason (the sixth is "firm pinning"). |
| Loop modifiers ignored | `part` (front/back loop, side, unused loops) is never read; `fp`/`bp` only multiply a, b, e by 1.2. **[read]** |
| Bending singularity | section 5.3 |
| Stale contact list | Pairs are found twice per stage, each time from the state at the start of the call; nodes can pass through each other within a call. On the hnm medallion, a longer free-stage solve from the same start ends at a *higher* energy (4.9 mJ, 4.3 of it contact) than the default one (1.3 mJ): the objective changes between passes as overlapping pairs are found. **[ran]** |
| numpy 2 | none found in the engine (it uses `np.ptp`, not the removed method). |

## 9. Level 2 (`unit_cell.py`) **[ran]** and **[read]**

Two unrelated things share the name.

1. **Single-stitch rods** (`simulate_stitch_unit_cell`). A centre line is drawn from arcs with
   hand-chosen control offsets (0.22 w, 0.28 w, 0.6 d, ...); rest lengths are set equal to the drawn
   segment lengths (`unit_cell.py:341`), so relaxation cannot change the total length. The "rod
   length" compared with spec/yarn.md is the arc length of that drawing. It is 0.97 of ℓ⁰ for a chain
   and 0.64 to 0.67 for sc, hdc, dc, tr, because spec/yarn.md's turn allowance π e d is half of ℓ⁰ for
   these stitches (26.4 of 51.7 mm for a worsted sc) and the drawn arcs, with bulges of about 0.5 d,
   do not wrap a yarn diameter. The 33 % says nothing about mechanics. The stiffness probes are
   degenerate: the "5 %" and "20 %" course stiffnesses come out equal for every stitch in my run, and the
   shipped values differ from mine (sc course stiffness 0.0054 vs 0.0031 N/mm; Poisson −0.29 vs
   −0.58), so they are not reproducible either. The capstan ratios reported as Level 2 results are
   exp(μΘ) with the assumed Θ: no rod computes them. The rods have no twist and no friction; calling
   them "Bergou DER" overstates them.
2. **Crowded ring** (`simulate_crowded_ring`). A one-variable energy in the ring circumference C:
   soft "uncrimping" from C_nom = n w_ch towards C_taut = n (w_ch + πd/2), then axial EA beyond
   C_taut, pushed open by feet needing 1.15 d each, with a saturating penalty and a small rim term.
   The saturation is C_taut plus a little axial stretch: C_taut / C_nom = 1.97, 2.03, 2.06, 1.98 for
   the four yarn tables, and the model gives 2.10 to 2.27 at 24 to 40 stitches. Changing d from 2.0 to
   3.2 mm moves the 40-sc opening from 1.90× to 2.32×, tracking 1 + πd/(2 w_ch); changing EA from 10 to
   60 N moves it by 0.03. So "2.1 to 2.2×" is the assumed taut-cord formula evaluated with the
   assumed d and w_ch. "Falsifying RING_OPEN_MAX = 2.6" is a different assumption, not a derivation.

Nothing from Level 2 is used by Level 1: the solver and energy import nothing from `unit_cell.py`,
and the constants tagged "level2" in `materials.py` are typed in.

## 10. Licence and originality **[read]**

No licence headers, URLs, "adapted from" notes or foreign naming conventions; the style is uniform
across files; the B-spline bases, capstan relation and Kabsch alignment are textbook formulas written
out inline. I found nothing that looks copied, but I did not compare against any external code base.
The package has no licence file. Dependencies are numpy and scipy (BSD-3), matplotlib for figures
only.

## 11. What I did not check

* Centre-outwards pinning beyond re-running the 20 supplied graphs at default settings; no tight
  centre-outwards solves.
* The sensitivity sweeps (78 runs) and the task 8 to 12 swatch predictions were not re-run, except the
  task 8 ring model (section 9). Given section 5, I expect the droop, stretch and disc predictions to
  move with tighter solves; I did not measure how much.
* The three largest corpus pieces (5,768 to 8,078 nodes) were run at default settings only.
* The literature summaries in the design note were not checked against the papers.
* Whether a different optimiser (for example a projected Newton method, or simply removing the
  bending singularity and running to convergence) would give stable verdicts.
* The engine's per-round strain output was not compared with the lab's per-round strains.
* Nothing was compared with a real crocheted piece; nothing can be until swatches exist.

## 12. Recommendation

**Port nothing now.** The engine's verdicts are produced by an unconverged solver, a hand-built layout
used as the pin target, and a 12 % retry that counts as firm pinning; none of that should enter the
app.

Worth testing in the lab, each on its own and against swatches:

1. **Sliding feet on rings and chain spaces** (B-spline foot coordinate u with foot packing). This
   addresses the lab's "not judged" ring rounds and the fitted `RING_OPEN_MAX` directly. A small
   experiment: add it to the lab network for ring rounds only, keep everything else, run the
   ring-round pieces, and require converged solves.
2. **Length-conserving yarn transfer variables** (ℓ = ℓ⁰ + s_in − s_out). Elegant and cheap; worth
   trying only with a converged solver, since its headline effect shrank tenfold when solved harder.
3. If either is pursued: run to a stated gradient tolerance tied to the node weight (about 1e-6 N),
   report the optimiser's stop reason per stage, and fail loudly on non-convergence. Remove the
   bending singularity (for example skip or regularise triples whose edges shrink below a fraction of
   d) and give chains non-bonded contact before reading any verdict.

Do not pursue: the single-stitch rod model as a parameter source (it measures its own drawing), or
whole-piece yarn-level simulation (the report's reasons hold).

**Cheapest swatch measurement that would confirm or sink the engine's most distinctive claim**:
swatch task 8, the `ch 6` ring with 12, 24, 32 and 40 sc, and for each the ring's inner
circumference (thread a strand through the ring's chains and measure it straight), plus the yarn's
diameter (wraps per inch) and a chain's width from a 20-chain length. The engine predicts the opening
saturates at C_taut / C_nom ≈ 1 + πd / (2 w_ch) plus a few percent (about 2.1 to 2.2× for the worsted
table), the lab's fitted cap is 2.6×. With d and w_ch measured, the formula gives a number before the
ring is made; one evening's crochet decides it. For the blocking claims, the next cheapest is the
`flat_sc_circle` disc (6 sc per round, 8 to 10 rounds) blocked and dried: the engine says it lies
within 2.5 d of flat only because its buckling test is scaled by the piece's size; measure the dried
height range directly.
