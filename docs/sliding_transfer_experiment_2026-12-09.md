# Sliding feet and yarn transfer in the blocked view: an experiment (2026-12-09)

**Question (from the owner).** When a piece is blocked, real yarn rearranges: stitches shift along the
loop or ring they are worked into, and yarn moves between neighbouring stitches. Does adding either
effect to our blocked model (physics.md §7, "Level 0") change its answers in a sensible way? The two
ideas come from the review of an outside engine (`docs/audit/2026-12-09-yarn-level-engine-review.md`).
Its code has no licence and was not used; everything here is written from scratch.

**Short answer.**

1. **Sliding feet change no verdict.**
   - 0 of 70 pieces change verdict against the same cold start (the pieces where both runs
     converged: 63 corpus pieces and the 7 lab fixtures).
   - Feet do move: a median of 2.1 mm for a piece's furthest foot, at most 9.1 mm, up to three quarters
     of a space.
   - The judged rounds hardly notice. The needed stretch moves by 3 points or more on only 2 of 70
     pieces: beeton-doyley-gap-wheel-28 up 11.7, irish-rosette-6 down 4.8. Neither crosses a threshold.
     The largest effect is on ring rounds, which are reported but not judged: up to 9 points of course
     strain.
   - It costs a median 9 times Level 0's run time.
2. **Yarn transfer through chains only changes no verdict either.**
   - 0 of 70 at ±10 %, 0 of 19 at ±5 % and ±20 %, 0 with either penalty.
   - Probably because the judged rounds are not short of length at their chains (not tested
     directly). The needed stretch moves by 3 points or more on only 2 pieces.
3. **Yarn transfer through every stitch changes verdicts, always towards flatter, and not sensibly.**
   - ±10 % changes 4 of 70; the other all-stitch variants change 1 to 3 of about 20.
   - It turns the **hyperbolic plane from "will not block flat" into "firm pinning"** under ±5 %,
     ±10 % and ±20 % bounds and under the light penalty. Only the stiff penalty (f = 1) keeps it
     failing.
   - The light penalty also passes the **sc cone** (will not → firm), a shape that cannot lie flat.
   - The model passes these pieces by moving yarn: inner rounds take yarn from outer ones, up to the
     bound, across hundreds of stitches (up to 1.9 m of yarn across a single boundary).
   - **Read against the original yarn, the shown state of 12 of the 14 verdict changes fails the same
     thresholds.** Their courses are compressed 10 to 34 %, above the 10 % tolerance, or stretched
     past t2. The other two are the hyperbolic plane at ±10 % (xb10a and both10a, the same state). It
     still reads only "firm" (course stretch 18.4 %, wale stretch 17.8 %), not flat.
   - So all-stitch transfer passes pieces by hiding fullness in moved yarn. It is the same pattern as
     P17, but along the round rather than in the wales.
4. **Recommendation: do not adopt either idea** in the blocked view. Sliding feet are a
   possible later *diagnostic* for ring rounds, not a verdict input. Section 13 has the swatch that
   would test both ideas.

The resistance of yarn to moving is a modelling choice here with **no measured input**. The bounds
(±5, 10, 20 %) and the penalty scale (f = 1, 0.1) were swept, not chosen. Nothing was fitted to the
corpus or to the count rule.

## 1. Terms

* **Level 0 (`base`)**: `blocking.block_flat` as it is, warm-starting each step of its s search
  from the previous one.
* **cold**: the same call, with every solve started from the scaled reference embedding. This is the
  matched control; every variant below also starts cold.
* **slide**: idea 1. **xbNNa / xbNNc**: idea 2 with hard bounds ±NN % (a = through all stitches,
  c = through chains only). **xq1 / xq01**: idea 2 with a quadratic penalty, f = 1 or 0.1.
  **both10a / both10c**: slide plus xb10a / xb10c.
* **needed**: the stretch the verdict rests on (physics.md §7). **flat / firm / will not**: the three
  verdicts (t1 = 0.10, t2 = 0.20, compression tolerance 0.10).
* **against the original yarn** ("geometric"): the variant's shown state, with its strains read against
  the rest lengths before any yarn moved.
* **f_taut** = k_course · stiffness(ch) · taut_strain = 0.007: the pin pull that defines the natural
  size, used as the force scale for convergence.
* **A run** is one `block_flat` call (piece, variant). It holds 2 to 9 solves.

## 2. Method

Code: `lab/src/crolab/slide_transfer.py` (model), `slide_transfer_corpus.py` (runner),
`slide_transfer_report.py` (tables and figures), tests in `lab/tests/test_slide_transfer.py`.
Nothing in `blocking.py`, `network.py`, `sim.py` or `embedding.py` changed. As in the inside-out
experiment, `blocking.block_flat` runs line for line; only its in-plane solver (`solve_pinned`) is
replaced for the length of one call and, for idea 1, the network and its reference embedding are
extended by foot points. Pins, the natural size, the s search, the per-round strains, the wave rule and
the thresholds (t1 = 0.10, t2 = 0.20, compression tol 0.10, from `spec/sim_config.json`) are the
existing ones. Nothing was fitted to the corpus or to the count rule.

### Idea 1: sliding feet

A stitch worked into a chain space or a chain ring (`in next sp`, `in ring`; not a magic ring, not
`in 3rd ch`) is attached in Level 0 to one chain particle chosen by its place among the space's
members. Here every spring from that stitch into the space (its wale, its fan shears, the wale bend of
a stitch worked on it) ends on a **foot point** φ(u), a point on the space's centre line at a free
coordinate u:

* the centre line is the uniform Catmull-Rom curve through the space's control particles (C¹, and it
  passes through every control particle at integer u). Chain space: the stitch the chains leave from,
  the chains, the stitch they end on; u ∈ [first chain − ½, last chain + ½] (a foot cannot sit on a
  post). Ring: its chains, closed, u periodic. One unit of u is `seg` mm (the mean rest length of the
  control segments).
* φ(u) = Σ_j w_j(u) x_j, so dE/du = Σ_j w_j'(u) x_j · ∂E/∂φ and ∂E/∂x_j = w_j(u) ∂E/∂φ (analytic,
  checked against finite differences).
* At u = u₀ (the chain Level 0 attaches it to) φ is exactly that chain particle, so the extended model
  with u frozen **is** Level 0 (tested on five pieces: identical verdict and pins, needed equal to
  1e-6).
* **Order and spacing.** Feet on one space keep their reference order and stay at least d_min apart:
  E_order = ½ k Σ (seg · max(0, d_min − (u_{b} − u_{a})))², k = k_course · order_stiffness / w_ch (the
  bar-contact constant of physics.md §7.3). d_min = w_ch / seg: a foot is a loop pulled up round the
  chain, about one chain width along it (w_ch is the chain's width parameter, `params.width("ch")`, the
same one Level 0 uses for bar contact; not fitted), capped at
  room/(m−1) (chain space) or room/m (ring) when m feet do not fit (a crowded fan).
* Stitches worked into a stitch stay fixed.

### Idea 2: yarn transfer

Each node i in a transfer group carries yarn ℓ_i = ℓ_i⁰ + s_in − s_out, s the yarn moved across a
boundary between consecutive nodes in yarn order, ℓ_i⁰ from the yarn model
(`crolab.yarn.node_length_mm`). A group is a maximal run of nodes joined by active boundaries, and

  Σ_{i∈g} ℓ_i = Σ_{i∈g} ℓ_i⁰ exactly (checked to 1e-9 mm in every run).

The variables are y_i = ℓ_i − ℓ_i⁰ (the s on each boundary is then a running sum, reported as the
"flux"). Active boundaries:

* **all**: every boundary between consecutive included nodes of one colour;
* **chains**: only boundaries with a chain (a non-counting `ch`) on at least one side. A solid stitch
  between two solid stitches locks by friction (the review's argument); yarn can be drawn out of or into
  a chain.

A node's yarn scales the rest lengths of its springs: λ_i = ℓ_i/ℓ_i⁰ and L′ = L⁰ (1 + Σ_v m_v (λ_v − 1)),
course springs and course bends split by node width (end nodes half), wale, shear and wale-bend springs
by the node on the outer end. Stiffness k (EA) is kept. **Resistance** — a modelling choice with no
measured input, so it is swept:

* **bounds** |y_i| ≤ β ℓ_i⁰, β = 0.05, 0.10, 0.20 (variants xb05, xb10, xb20; suffix a = all,
  c = chains). Zero cost inside the box.
* **penalty** E_t = ½ Σ κ_i y_i² / ℓ_i⁰, κ_i = f · k_course · stiffness_i, f = 1 (moving yarn costs
  as much as stretching the stitch's own yarn by the same length) or 0.1 (variants xq1, xq01), with a
  safety bound β = 0.5.

Conservation is held by an augmented Lagrangian (multiplier μ_g per group, ρ = k_course/mean ℓ⁰,
at most 40 multiplier updates, stopping when ρ|c_g| ≤ gtol); the remaining error (≤ 1e-6 mm) is removed
by an exact shift inside the box before the state is read.

The verdict reads strains against the **new** rest lengths (the model's own claim: yarn has moved, the
fabric is at rest). Every run also reports the shown state against the **original** rest lengths
("geometric" strain), to show how much of a verdict rests on moved yarn.

### Convergence

Each solve is L-BFGS-B on (free positions, u, y) with block_flat's gtol 1e-5. A solve counts as
converged when its physical projected gradient — forces on free particles; dE/du / seg along the
chain, projected at u's bounds; the KKT residual (∂E/∂y_i + μ_g) projected at y's bounds (a variable
within 1e-4 mm of its bound counts as at it) — is at most 10 · gtol, the loose test Level 0 already
accepts. It is reported relative to the physical force scale f_taut = k_course · stiffness(ch) ·
taut_strain = 0.007 (the pin pull that defines the natural size). A failed solve is retried as in
`insideout._solve` (without the fan-order term, then with it), then restarted from its best state up to
twice. A run counts as converged only if **every** solve of its block_flat call converged; headline
tables use only pairs where both runs converged.

### Controls

block_flat warm-starts each s of its search from the previous solution. Every solve here starts
**cold** (reference embedding scaled to s, u = u₀, y = 0). The control `cold` is the same code with both
ideas off, so every difference reported below is variant against cold, the same start. Level 0's own
(warm) verdict is reported beside it; where the two differ that is start noise, not either idea.

### Runs

Variants: `slide` (idea 1); xb05a/xb10a/xb20a, xb05c/xb10c/xb20c, xq1a/xq01a/xq1c/xq01c (idea 2);
`both10a`, `both10c` (both). Pieces: the seven lab fixtures and the 88-piece corpus (compiled
from the chart sources as in the inside-out experiment), smallest Level 0 cost first, four processes,
a wall-clock deadline per stage. The stages ran in this order (`--stage`):

1. **focus**: tier A (base, cold, slide, xb10a, xb10c, xq01c, both10c) on the fixtures and focus pieces.
2. **focusB**: tier B (xb05a/c, xb20a/c, xq1a/c, xq01a, both10a) on the same pieces.
3. **rest**: tier A on the rest of the corpus, smallest Level 0 cost first.
4. **sens**: the cold start perturbed by N(0, 0.05²) mm per particle, seeds 1 to 3, for cold, slide
   and xb10c, on the fixtures and focus pieces whose Level 0 call takes at most 15 s.

"both" variants were left out on pieces whose Level 0 call takes more than 15 s. The container
restarted three times during the run. The cache is append-only and was checked for truncated lines
after each restart; the run resumed from it with 2 processes instead of 4. Times in §9 therefore mix
4-process and 2-process loads.

**Focus pieces.** Level 0's `disagrees` flag is set on 14 corpus pieces (the inside-out run's
Level 0 records; the same 14 in this run's `base` records). The inside-out write-up lists 15
"disagreement" pieces. The 15th is **riego-vine-leaf-3**: its Level 0 record says firm while the count
rule says flat, but the flag is empty because that solve is unconverged (P18, P19). It is a focus piece
here anyway. The others named in the task are white-cosy-rosette-8 (also flagged),
priscilla-gap-shell-rosette-6 and the hyperbolic plane.

## 3. Convergence

Every run reports, for each solve, whether it converged, its largest physical residual relative to
f_taut, its iterations and its retries. A run counts as converged only if every one of its solves did.

| variant | runs | runs with every solve converged | solves | converged | retried | median / max residual (x f_taut) of converged runs | median s per run |
|---|---:|---:|---:|---:|---:|---|---:|
| cold | 81 | 72 | 561 | 522 | 10 | 0.0014 / 0.0014 | 4.0 |
| slide | 81 | 72 | 573 | 546 | 14 | 0.0014 / 0.0121 | 31.5 |
| xb05a | 23 | 21 | 143 | 140 | 5 | 0.0014 / 0.0129 | 5.5 |
| xb10a | 80 | 71 | 569 | 539 | 15 | 0.0014 / 0.0129 | 20.0 |
| xb20a | 23 | 22 | 148 | 147 | 3 | 0.0014 / 0.0130 | 9.1 |
| xb05c | 22 | 20 | 136 | 134 | 3 | 0.0014 / 0.0026 | 6.1 |
| xb10c | 80 | 71 | 577 | 540 | 12 | 0.0015 / 0.0058 | 13.9 |
| xb20c | 22 | 20 | 148 | 144 | 3 | 0.0014 / 0.0022 | 8.2 |
| xq1a | 22 | 20 | 142 | 138 | 3 | 0.0014 / 0.0026 | 4.3 |
| xq01a | 22 | 20 | 134 | 131 | 2 | 0.0014 / 0.0020 | 4.7 |
| xq1c | 22 | 20 | 142 | 133 | 3 | 0.0019 / 0.0030 | 4.5 |
| xq01c | 80 | 71 | 583 | 552 | 11 | 0.0015 / 0.0034 | 8.5 |
| both10a | 21 | 19 | 126 | 124 | 5 | 0.0014 / 0.0139 | 27.9 |
| both10c | 78 | 70 | 567 | 538 | 19 | 0.0015 / 0.0105 | 91.7 |

Unconverged runs (variant (solves converged / solves, largest residual x f_taut)):

* vintage-beeton-antimacassar-circle-8: slide (1/2, 0.42); xb10c (7/8, 0.04); xq01c (7/8, 1.5e+04); both10c (3/8, 2e+06)
* vintage-beeton-doyley-flower-4: cold (5/8, 6.2); slide (1/8, 15); xb10a (5/8, 4); xb10c (4/8, 69); xq01c (7/8, 69); both10c (1/8, 4.3e+06)
* vintage-beeton-doyley-petal-5: cold (1/2, 0.42); slide (6/8, 39); xb10a (7/8, 27); xb10c (2/8, 2.8e+06); xq01c (2/8, 4.1e+09); both10c (7/8, 5)
* vintage-beeton-doyley-rosette-11: cold (2/8, 76); xb10a (3/8, 32); slide (5/8, 11); xb10c (2/8, 2.8e+02); xq01c (7/8, 1.7e+02); both10c (4/8, 2.2e+02)
* vintage-beeton-doyley-rosette-6: cold (1/8, 1.1e+02); xb10c (0/8, 1.8e+09); xb10a (0/8, 1.4e+05); xq01c (0/8, 2.7e+06); slide (2/8, 2.8e+02); both10c (0/8, 7.1e+06)
* vintage-beeton-doyley-rosette-8: cold (1/8, 90); xb10c (7/8, 50); xq01c (6/8, 2.3e+09); xb10a (7/8, 6.7); slide (4/8, 23); both10c (7/8, 7); xb05c (1/2, 85); xb20c (6/8, 37); xq01a (7/8, 5.5e+06); xq1a (6/8, 80); xb05a (7/8, 36); xq1c (1/8, 1.7e+09); both10a (7/8, 1.6)
* vintage-beeton-doyley-star-petals-8: slide (1/2, 0.042)
* vintage-clark-coaster-doily-11: xb10a (6/8, 2.5)
* vintage-priscilla-1914-fan-medallion-16: cold (1/8, 3.5e+02); xb10c (1/8, 36); xb10a (1/8, 1.2e+11); xq01c (2/8, 4.7e+07)
* vintage-priscilla-gap-shell-rosette-6: cold (8/9, 1.8); slide (8/9, 50); both10c (8/9, 21)
* vintage-priscilla-star-medallion-8: cold (2/8, 96); xb10a (7/8, 9.8); xq01c (4/8, 1.7e+05); xb10c (5/8, 2.9e+05)
* vintage-riego-vine-leaf-3: cold (1/2, 40); slide (0/2, 33); xb10a (0/2, 1.8e+10); xq01c (0/2, 2.3e+02); xb10c (1/2, 4.2e+02); both10c (0/2, 4.3e+02); xb05a (0/2, 4.1e+02); xb05c (1/2, 66); xq1a (0/2, 6.6e+02); xb20c (0/2, 2.2e+03); xq01a (0/2, 6.7e+02); xq1c (0/2, 2.1e+04); xb20a (1/2, 27); both10a (1/2, 15)

* **Converged runs are well converged.** The median residual is 0.0014 f_taut. The largest is
  0.014 f_taut, still below the 10 · gtol acceptance limit.
* **Failures belong to pieces, not to ideas.** The unconverged runs sit on 12 pieces, and
  on most of them the **cold control itself** does not converge. beeton-doyley-rosette-6,
  beeton-doyley-rosette-8, beeton-doyley-rosette-11, beeton-doyley-flower-4, beeton-doyley-petal-5,
  priscilla-1914-fan-medallion-16, priscilla-star-medallion-8 and riego-vine-leaf-3 fail with ideas off, and every variant fails on
  them too. This is the fan-order stall of P18. On those pieces the residuals reach 1e9 f_taut or
  more when the order term is near its singularity.
* **Exceptions.**
  - beeton-antimacassar-circle-8, beeton-doyley-star-petals-8 and clark-coaster-doily-11 converge cold
    but fail in some variants (residuals 0.04 to 2e6 f_taut).
  - priscilla-gap-shell-rosette-6 fails in one of its 9 solves in cold, slide and both10c (residuals
    1.8 to 50 f_taut).
* **The retry helps.** Retrying a solve without the order term, then with it, rescues most first
  failures, as in `insideout._solve`. No other optimiser was needed.

All unconverged runs (listed above) are excluded from every headline count below.

## 4. Controls and sanity fixtures

**Matched control.**
- With the feet frozen at u₀, the sliding model reproduces the cold control: same verdict and pins,
  needed equal to 1e-6, on chain_space_motif, simple_doily, lady-linked-ring-25, beeton-rosette-8 and
  white-cosy-rosette-8 (tests).
- Zero transfer reproduces it too (tests).
- On pieces without feet or without chains in a transfer group, slide and the chains variants are
  *identical* to cold (hyperbolic plane: same needed to every digit).

**Start noise (Level 0 warm against cold).**
- 3 of 81 pieces change verdict between Level 0 and the cold control, all with an unconverged cold
  run: beeton-doyley-rosette-11 (firm 11 against flat 7), riego-vine-leaf-3 (firm 11 against flat 0)
  and priscilla-star-medallion-8 (flat 6 against firm 11).
- The hyperbolic plane gives the same verdict in both, for different reasons. Level 0 fails on its
  wave rule (needed 88.5 %). The cold control fails as a **cup** at needed **20.6 %**, 0.6 points over
  t2, with round 3 compressed 9.9 % against the 10 % tolerance.

All comparisons below are variant against cold.

**Fixtures** (verdict and needed %):

| piece | base | cold | slide | xb05a | xb10a | xb20a | xb05c | xb10c | xb20c | xq1a | xq01a | xq1c | xq01c | both10a | both10c |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| flat_sc_circle | flat 0 | flat 0 | flat 0 | flat 0 | flat 1 | flat 0 | flat 0 | flat 0 | flat 0 | flat 0 | flat 0 | flat 0 | flat 0 | flat 1 | flat 0 |
| flat_dc_circle | flat 0 | flat 0 | flat 0 | flat 3 | flat 3 | flat 2 | flat 0 | flat 0 | flat 0 | flat 0 | flat 1 | flat 0 | flat 0 | flat 3 | flat 0 |
| sc_cone | will not 47 | will not 46 | will not 46 | will not 41 | will not 36 | will not 27 | will not 46 | will not 46 | will not 46 | will not 38 | firm 18 | will not 46 | will not 46 | will not 36 | will not 46 |
| sc_sphere | will not 1085 | will not 1085 | will not 1085 | will not 1028 | will not 977 | will not 887 | will not 1085 | will not 1085 | will not 1085 | will not 690 | will not 690 | will not 1085 | will not 1085 | will not 977 | will not 1085 |
| hyperbolic_plane | will not 89 | will not 21 | will not 21 | firm 97 | firm 93 | firm 84 | will not 21 | will not 21 | will not 21 | will not 89 | firm 86 | will not 21 | will not 21 | firm 93 | will not 21 |
| chain_space_motif | flat 0 | flat 0 | flat 0 | flat 0 | flat 0 | flat 0 | flat 0 | flat 0 | flat 0 | flat 0 | flat 0 | flat 0 | flat 0 | flat 0 | flat 0 |
| simple_doily | flat 0 | flat 0 | flat 0 | flat 0 | flat 0 | flat 0 | flat 0 | flat 0 | flat 0 | flat 0 | flat 0 | flat 0 | flat 0 | flat 0 | flat 0 |

* Flat sc and dc circles block flat under every variant (at most 3 % needed, all-stitch transfer).
* chain_space_motif and simple_doily block flat under every variant.
* sc_sphere fails under every variant. All-stitch transfer lowers its needed stretch from 1085 % to
  between 690 % and 977 %.
* sc_cone fails under every variant **except xq01a**: the light penalty through all stitches makes it
  firm 18 %. Read against the original yarn, that state is compressed 34 % and stretched 48 %.
* **Hyperbolic plane** (count rule: ruffle):

  | variant | verdict | needed % | against the original yarn: stretch / compression / wale % | reading against the original yarn |
  |---|---|---:|---|---|
  | cold, slide, every chains variant | will not (cup) | 20.6 | (no yarn moved) | will not |
  | xb05a | firm (wave rule) | 97.1 | 13.9 / 10.3 / 13.8 | will not (compressed) |
  | xb10a, both10a | firm (wave rule) | 92.8 | 18.4 / 7.9 / 17.8 | firm |
  | xb20a | firm (wave rule) | 83.8 | 27.4 / 10.2 / 27.3 | will not (compressed) |
  | xq01a | firm (wave rule) | 86.5 | 29.4 / 9.0 / 28.8 | will not (stretched) |
  | **xq1a** | **will not (ruffle)** | 89.5 | 21.7 / 10.5 / 26.5 | will not (compressed) |

  - Of the all-stitch variants, **only the stiff penalty (xq1a, f = 1) keeps the hyperbolic plane
    failing**. It moves only 95 mm of yarn; the bounded variants move 238 to 713 mm.
  - With the ideas off it comes within 0.6 points of t2 (needed 20.6 %) and within 0.1 point of the
    compression tolerance (9.9 %).
  - Under all-stitch transfer the inner rounds take yarn from the outer ones until the per-round
    strains at the natural size are within tolerance. The verdict then falls to the wave rule ("at the
    natural size, wave → firm pinning only"), so the plane is called *firm* although its wave is still
    84 to 97 %.
  - Figure 3 shows the per-round profile.

![Hyperbolic plane per round](feedback/2026-12-09-sliding-hyperbolic-rounds.jpg)

*Figure 3. Hyperbolic plane, shown state, course and wale strain per round. Blue: cold control.
Orange: ±10 % transfer through all stitches, read against its own moved yarn. The transfer flattens the
radial (wale) profile, which is where fullness sat.*

## 5. Results: verdict changes against the cold control

Both runs converged; one row per variant.

| variant | pieces compared | changed | flatter | less flat | not judged changes | median needed change (pts) | excluded (unconverged) |
|---|---:|---:|---:|---:|---:|---:|---:|
| slide (sliding feet) | 70 | 0 | 0 | 0 | 0 | +0.0 | 11 |
| xb05a (transfer ±5 %, all) | 20 | 1 | 1 | 0 | 0 | -0.8 | 3 |
| xb10a (transfer ±10 %, all) | 70 | 4 | 4 | 0 | 0 | -0.3 | 10 |
| xb20a (transfer ±20 %, all) | 20 | 3 | 3 | 0 | 0 | -0.9 | 3 |
| xb05c (transfer ±5 %, chains) | 19 | 0 | 0 | 0 | 0 | +0.0 | 3 |
| xb10c (transfer ±10 %, chains) | 70 | 0 | 0 | 0 | 0 | +0.0 | 10 |
| xb20c (transfer ±20 %, chains) | 19 | 0 | 0 | 0 | 0 | +0.0 | 3 |
| xq1a (penalty f=1, all) | 19 | 0 | 0 | 0 | 0 | -0.0 | 3 |
| xq01a (penalty f=0.1, all) | 19 | 3 | 3 | 0 | 0 | -0.3 | 3 |
| xq1c (penalty f=1, chains) | 19 | 0 | 0 | 0 | 0 | +0.0 | 3 |
| xq01c (penalty f=0.1, chains) | 70 | 0 | 0 | 0 | 0 | +0.0 | 10 |
| both10a (slide + ±10 % all) | 18 | 3 | 3 | 0 | 0 | -1.2 | 3 |
| both10c (slide + ±10 % chains) | 68 | 0 | 0 | 0 | 0 | +0.0 | 10 |

* xb05a: hyperbolic_plane (will not 21 → firm 97)
* xb10a: hyperbolic_plane (will not 21 → firm 93), vintage-dillmont-hexagon-6 (will not 23 → firm 18), vintage-irish-rosette-6 (firm 18 → flat 7), vintage-white-fringe-wheel-20 (firm 23 → flat 7)
* xb20a: hyperbolic_plane (will not 21 → firm 84), vintage-irish-rosette-6 (firm 18 → flat 0), vintage-white-fringe-wheel-20 (firm 23 → flat 3)
* xq01a: sc_cone (will not 46 → firm 18), hyperbolic_plane (will not 21 → firm 86), vintage-irish-rosette-6 (firm 18 → flat 7)
* both10a: hyperbolic_plane (will not 21 → firm 93), vintage-irish-rosette-6 (firm 18 → flat 7), vintage-white-fringe-wheel-20 (firm 23 → flat 7)

* **Sliding feet: 0 changes.** Median change in needed 0.0 points. See §1 of the short answer for the
  two pieces that move by 3 points or more.
* **Transfer through chains: 0 changes** at every bound and both penalties. The chains variants also
  barely move the needed stretch: beeton-doyley-gap-wheel-28 by −5.0 points (xb10c) and −11.9 (xq01c),
  irish-rosette-6 by −4.8 (xq01c); no other piece by 3 points or more.
* **Transfer through all stitches: every change is towards flatter.**
  - The ±10 % bound also lowers the needed stretch of most failing pieces without changing their
    verdict: sc_sphere by 108 points, the three priscilla tatting pieces by 36 to 86 points.
  - The count rule agrees with 2 of the changes (irish-rosette-6 and white-fringe-wheel-20 move to flat,
    as the count rule says). It disagrees with the rest: hyperbolic plane (ruffle → firm),
    dillmont-hexagon-6 (ruffle → firm), sc_cone (cup → firm).

![Needed stretch, idea on against off](feedback/2026-12-09-sliding-needed.jpg)

*Figure 1. Needed stretch per piece, with the idea on against off, from the same cold start
(converged pairs; capped at 60 %; grid at t1 and t2). Black diamonds: the verdict changed. Sliding
feet and chains-only transfer sit on the diagonal. All-stitch transfer pulls pieces down.*

### Every verdict change, read against the original yarn

"Reading" applies the Level 0 thresholds to the variant's shown state with its strains read against the
original rest lengths. It is not a new s search, only what the same state looks like if no yarn had
moved.

| piece | variant | cold | variant verdict | course stretch / compression vs moved yarn % | vs original yarn % | wale stretch vs original % | reading vs original yarn |
|---|---|---|---|---|---|---|---|
| hyperbolic_plane | xb05a | will not 21 | firm 97 | 8.7 / 9.6 | 13.9 / 10.3 | 13.8 | will not (compressed) |
| hyperbolic_plane | xb10a | will not 21 | firm 93 | 8.0 / 7.4 | 18.4 / 7.9 | 17.8 | firm |
| vintage-dillmont-hexagon-6 | xb10a | will not 23 | firm 18 | 4.0 / 6.9 | 14.4 / 10.1 | 17.6 | will not (compressed) |
| vintage-irish-rosette-6 | xb10a | firm 18 | flat 7 | 0.1 / 8.1 | 0.0 / 14.2 | 10.5 | will not (compressed) |
| vintage-white-fringe-wheel-20 | xb10a | firm 23 | flat 7 | 6.8 / 6.1 | 17.1 / 13.3 | 13.4 | will not (compressed) |
| hyperbolic_plane | xb20a | will not 21 | firm 84 | 6.6 / 6.3 | 27.4 / 10.2 | 27.3 | will not (compressed) |
| vintage-irish-rosette-6 | xb20a | firm 18 | flat 0 | 0.5 / 3.1 | 0.0 / 14.5 | 20.4 | will not (compressed) |
| vintage-white-fringe-wheel-20 | xb20a | firm 23 | flat 3 | 3.4 / 3.0 | 16.5 / 15.9 | 21.2 | will not (compressed) |
| sc_cone | xq01a | will not 46 | firm 18 | 18.3 / 5.1 | 47.7 / 33.6 | 31.4 | will not (compressed) |
| hyperbolic_plane | xq01a | will not 21 | firm 86 | 6.1 / 5.9 | 29.4 / 9.0 | 28.8 | will not (stretched) |
| vintage-irish-rosette-6 | xq01a | firm 18 | flat 7 | 0.6 / 7.7 | 0.3 / 11.3 | 11.0 | will not (compressed) |
| hyperbolic_plane | both10a | will not 21 | firm 93 | 8.0 / 7.4 | 18.4 / 7.9 | 17.8 | firm |
| vintage-irish-rosette-6 | both10a | firm 18 | flat 7 | 0.1 / 8.0 | 0.0 / 14.2 | 10.4 | will not (compressed) |
| vintage-white-fringe-wheel-20 | both10a | firm 23 | flat 7 | 5.8 / 5.2 | 14.7 / 12.6 | 15.1 | will not (compressed) |

12 of the 14 changes read **will not** against the original yarn. They pass only because yarn moved
(through all stitches, a median 2 to 8 % of the yarn depending on the bound, §7). The 2 that do not are the same state (hyperbolic plane
at ±10 %), which reads firm, not flat. **No all-stitch pass survives as "blocks flat" against the
original yarn.**

![Transfer sweep](feedback/2026-12-09-sliding-transfer-sweep.jpg)

*Figure 2. Bounded transfer on the same 19 pieces at every bound (fixtures and focus pieces where the cold
control and all six bounded runs converged). Left: share of pieces whose verdict changes against the cold control,
through all stitches (orange) and chains only (aqua). Every "less flat" line is at 0, under the chains line.
Right: median yarn moved, % of the yarn free to move (nearly the whole piece for "all", only the nodes next
to chains for "chains").*

### Does a pass hide fullness? (P17)

- **Wale strain.** No variant judges a piece flat or firm while a wale is stretched more than 20 %
  against its own (moved) rest lengths. All-stitch transfer *lowers* wale strain: hyperbolic plane
  26.5 % → 7.1 %. Read against the original yarn, the same wales are stretched 17.8 to 28.8 %.
- **Course compression.** The fullness is hidden here instead. Courses that would be compressed 10 to
  34 % against the original yarn are judged within tolerance because their rest lengths shrank.
- So both ideas pass the P17 check as written, but all-stitch transfer hides fullness the same way
  the inside-out pins did, only in a quantity the verdict reads as "rest length".

## 6. Focus pieces

Verdict and needed %. * = a solve of that run did not converge. Level 0's own solves are not checked
here (`base` is `block_flat` as it is); the count rule is the lab's v0.4.4 rule.

| piece | count rule | Level 0 | cold | slide | xb10a | xb10c | xq01c | both10c |
|---|---|---|---|---|---|---|---|---|
| hyperbolic_plane | ruffle | will not 89 | will not 21 | will not 21 | firm 93 | will not 21 | will not 21 | will not 21 |
| vintage-beeton-doyley-gap-wheel-28 | flat | firm 30 | firm 42 | firm 54 | firm 22 | firm 37 | firm 30 | firm 49 |
| vintage-beeton-doyley-rosette-8 | flat | firm 11 | firm 11* | firm 11* | flat 3* | firm 11* | firm 11* | firm 11* |
| vintage-beeton-doyley-trefoil-3 | flat | firm 37 | firm 38 | firm 37 | firm 36 | firm 36 | firm 36 | firm 36 |
| vintage-caulfeild-wool-aster-12 | cup | flat 5 | flat 5 | flat 6 | flat 1 | flat 5 | flat 5 | flat 5 |
| vintage-clark-button-5 | flat | flat 0 | flat 0 | flat 0 | flat 0 | flat 0 | flat 0 | flat 0 |
| vintage-corticelli-1919-wedge-wheel-8 | ruffle | flat 3 | flat 2 | flat 2 | flat 0 | flat 2 | flat 2 | flat 2 |
| vintage-hnm-1915-pinwheel-centrepiece-8 | flat | flat 9 | flat 9 | flat 9 | flat 5 | flat 8 | flat 8 | – |
| vintage-irish-rosette-6 | flat | firm 18 | firm 18 | firm 13 | flat 7 | firm 20 | firm 13 | firm 20 |
| vintage-mee-doily-block-wheel-9 | flat | flat 3 | flat 3 | flat 4 | flat 1 | flat 3 | flat 3 | flat 3 |
| vintage-mee-doily-wedge-wheel-6 | flat | flat 2 | flat 2 | flat 2 | flat 1 | flat 2 | flat 2 | – |
| vintage-priscilla-gap-shell-rosette-6 | ruffle | will not 40 | will not 43* | will not 43* | will not 74 | will not 38 | will not 40 | will not 43* |
| vintage-riego-medieval-rose-6 | flat | flat 1 | flat 1 | flat 0 | flat 1 | flat 1 | flat 1 | flat 0 |
| vintage-riego-vine-leaf-3 | flat | firm 11 | flat 0* | flat 0* | flat 0* | flat 0* | flat 0* | flat 0* |
| vintage-rundall-point-medallion-8 | cup | flat 0 | flat 0 | flat 0 | flat 0 | flat 0 | flat 1 | flat 0 |
| vintage-white-cosy-rosette-8 | ruffle | flat 0 | flat 0 | flat 0 | flat 0 | flat 0 | flat 0 | flat 0 |
| vintage-white-fringe-wheel-20 | flat | firm 20 | firm 23 | firm 22 | flat 7 | firm 21 | firm 20 | firm 22 |

* **white-cosy-rosette-8** (P15; count rule ruffle) blocks flat under every variant, needed 0 %.
  - Feet on its ring slide 1.5 mm, half the ring; ring-round course strain goes from 3.1 % to 6.3 %
    (not judged).
  - ±10 % transfer moves 196 mm (all) or 170 mm (chains) of yarn without changing the verdict.
  - Neither idea brings Level 0 closer to the count rule on P15.
* **priscilla-gap-shell-rosette-6** (count rule ruffle) fails under every variant.
  - Its cold, slide and both10c runs each have one unconverged solve.
  - All-stitch transfer raises its needed stretch from 43 % to 74 %: moving yarn makes it *worse*.
    Its cold run has one unconverged solve, so this pair is outside the headline counts.
* **riego-vine-leaf-3**: every run, cold included, is unconverged (0 or 1 of 2 solves). The verdicts in
  the table (flat 0) are not to be trusted; P18/P19 must be fixed first.
* **The 15 disagreement pieces.**
  - Only the all-stitch variants change any of them: irish-rosette-6 (xb10a, xb20a, xq01a, both10a) and
    white-fringe-wheel-20 (xb10a, xb20a, both10a), firm → flat. Both then agree with the count rule,
    but only by passing on moved yarn (§5).
  - Every other variant leaves all 15 where the cold control has them.
  - Neither idea resolves the Level-0-against-count-rule disagreements. Those are mostly pieces Level 0
    calls flat or firm and the count rule calls cup or ruffle; transfer only ever moves verdicts
    towards flat.

## 7. How far feet slide and yarn moves

| variant | runs | median / max slide mm | median / max slide fraction | median / max yarn % of a node | median moved mm | median moved % of the yarn free to move | max flux mm |
|---|---:|---|---|---|---:|---:|---:|
| slide | 72 | 2.14 / 9.09 | 0.35 / 0.75 | – | 0.0 | 0.00 | 0.0 |
| xb05a | 21 | – | – | 5.0 / 5.0 | 186.3 | 2.29 | 1065.6 |
| xb10a | 71 | – | – | 10.0 / 10.0 | 311.7 | 4.06 | 1910.5 |
| xb20a | 22 | – | – | 20.0 / 20.0 | 621.6 | 7.84 | 3018.6 |
| xb05c | 20 | – | – | 5.0 / 5.0 | 85.7 | 2.03 | 32.1 |
| xb10c | 71 | – | – | 10.0 / 10.0 | 99.1 | 3.68 | 182.1 |
| xb20c | 20 | – | – | 20.0 / 20.0 | 246.8 | 6.06 | 120.2 |
| xq1a | 20 | – | – | 8.3 / 50.0 | 28.2 | 0.29 | 635.3 |
| xq01a | 20 | – | – | 40.5 / 50.0 | 167.1 | 1.86 | 1444.9 |
| xq1c | 20 | – | – | 6.3 / 41.5 | 5.4 | 0.14 | 19.1 |
| xq01c | 71 | – | – | 19.0 / 50.0 | 23.2 | 0.86 | 49.4 |
| both10a | 19 | 2.04 / 6.20 | 0.46 / 0.59 | 10.0 / 10.0 | 325.9 | 4.35 | 681.5 |
| both10c | 70 | 2.12 / 9.79 | 0.37 / 0.75 | 10.0 / 10.0 | 97.1 | 3.73 | 175.1 |

* **Feet.**
  - Median of a piece's furthest foot: 2.1 mm. Largest: 9.1 mm.
  - A fraction of 0.5 on a chain space of one chain means the foot went to its end. On rings,
    fractions up to 0.75 come from the whole set of feet turning round the ring together, which costs
    almost nothing.
  - Feet never swap order. The spacing is at most 9.7 % short of d_min (the penalty is soft).
* **Yarn, bounded variants.** **The box always saturates**: every run has nodes at ±β. Inside the box
  moving yarn costs nothing, so the optimiser uses all of it. The bound *is* the model, which is why
  the result scales with β.
* **Yarn, penalty variants.** With f = 0.1 a piece's largest change has a median of 41 % (all stitches)
  or 19 % (chains), and some runs reach the ±50 % safety bound, so it behaves like a loose bound.
  f = 1 moves a median 0.3 % (all stitches) or 0.1 % (chains) of the yarn free to move.
* **Distance yarn travels.** Through all stitches, the yarn crossing one boundary (the flux) reaches
  1.9 m on hnm-1915-pinwheel-centrepiece-8 (xb10a). Yarn would have to slide through hundreds of
  stitches to do that. Through chains only, the flux stays below 0.19 m.

**Ring rounds** (reported, not judged; course strain, cold → slide): 66 rounds. Median |course strain| cold 1.5 %, slide 1.2 %. Largest changes:

* vintage-clark-coaster-doily-11 ring Rnd 0: -8.1 % → -17.5 %
* vintage-rundall-fan-medallion-4 ring Rnd 0: -5.5 % → -13.7 %
* vintage-caulfeild-wool-aster-12 ring Rnd 0: -5.9 % → -10.0 %
* vintage-beeton-doyley-gap-wheel-28 ring Rnd 0: 3.3 % → -0.0 %
* vintage-white-cosy-rosette-8 ring Rnd 0: 3.1 % → 6.3 %
* vintage-priscilla-tatting-ball ring Rnd 0: -4.2 % → -1.4 %
* vintage-caulfeild-raised-rose-6 loop Rnd 6: 0.7 % → -1.8 %

## 8. Sensitivity to the start

The cold start was perturbed by independent N(0, 0.05²) mm noise on every free particle, seeds 1 to 3, for cold, slide and xb10c. The sample is the fixtures and focus pieces whose Level 0
call takes at most 15 s. "Runs unconverged" counts the three perturbed runs and the unperturbed one.

| variant | pieces | pieces whose verdict differs between seeds or from the unperturbed run | runs unconverged |
|---|---:|---:|---:|
| cold | 21 | 0 | 11 |
| slide | 21 | 0 | 10 |
| xb10c | 21 | 1 | 9 |

* xb10c: vintage-riego-vine-leaf-3 (flat 0*, will not 0*, will not 0*, flat 0*)

* No converged piece flips verdict under a perturbed start, with or without sliding feet or chains-only transfer.
* The one flip (xb10c, riego-vine-leaf-3) is between unconverged runs: the P18 stall, not the idea.
* The unconverged runs are beeton-doyley-rosette-8, riego-vine-leaf-3 and priscilla-gap-shell-rosette-6 (as in §3),
  plus one perturbed cold run of riego-medieval-rose-6.
* The all-stitch variants were not in the sensitivity sample. Their changes are judged against the matched
  cold control only.

## 9. Cost

Seconds of one `block_flat` call, same machine (4 processes, later 2), ratio to Level 0 on the same
piece:

| variant | pieces | total s | median ratio to Level 0 | max ratio |
|---|---:|---:|---:|---:|
| base | 81 | 435 | 1.0 | 1 |
| cold | 81 | 722 | 1.3 | 40 |
| slide | 81 | 5215 | 9.2 | 653 |
| xb05a | 23 | 1381 | 3.6 | 146 |
| xb10a | 80 | 4134 | 7.7 | 479 |
| xb20a | 23 | 2376 | 8.2 | 271 |
| xb05c | 22 | 426 | 2.5 | 31 |
| xb10c | 80 | 3319 | 5.2 | 328 |
| xb20c | 22 | 608 | 4.2 | 49 |
| xq1a | 22 | 479 | 2.5 | 93 |
| xq01a | 22 | 442 | 3.1 | 44 |
| xq1c | 22 | 380 | 2.3 | 51 |
| xq01c | 80 | 2571 | 3.4 | 391 |
| both10a | 21 | 1771 | 14.4 | 452 |
| both10c | 78 | 11202 | 27.8 | 2216 |

* Sliding feet cost a median 9 times Level 0, up to several hundred times on large pieces with many
  feet. The extra feet, the order terms and the retries are the cost.
* Bounded transfer costs a median 2.5 to 8 times. both10c costs a median 28 times; its worst piece
  took 2216 times Level 0.
* The cold control alone costs 1.3 times. The warm start of Level 0 is worth keeping.

## 10. What surprised me

1. **Sliding feet move a lot and change nothing.** Feet travel millimetres and often to the end of their
   space, yet no verdict changes and the needed stretch moves by 3 points or more on only 2 of 70
   pieces. My reading, not tested directly: the verdict is set by the judged rounds' course springs
   (round strains and bars), and a foot moving along a chain changes where a stitch stands, not how long
   the round is.
2. **Chains-only transfer is a no-op for the verdict.** My reading, not tested directly: the springs that set the
   needed stretch are mostly solid stitches' courses and bars, so letting chains lend or borrow yarn
   hardly matters. This is the variant the review's
   friction argument favours.
3. **A free box is always used to the full.** With hard bounds and no cost the solve pushes yarn to the
   bound on every piece. Any "yarn transfer" model is therefore only as good as its resistance, which
   nothing in the repository measures.
4. **The hyperbolic plane is only just failing in the cold control** (0.6 points over t2), much
   closer than Level 0's 88.5 % (wave) suggests. A small change to the model can flip it. All-stitch
   transfer does so by draining the outer rounds into the inner ones.
5. **The light all-stitch penalty passes a cone.** That alone rules it out as a physical model.
6. **Moving yarn can make a piece worse.** priscilla-gap-shell-rosette-6 needs 74 % instead of 43 % with
   ±10 % all-stitch transfer (its cold run has one unconverged solve). Pulling yarn into the inner rounds shortens the outer ones, which then
   need more stretch at the edge pins.

## 11. Limits

* **The resistance to yarn transfer is invented.** Bounds of ±5, 10, 20 % and penalties f = 1, 0.1
  were swept. None is measured and nothing was fitted.
* **Order and arm-floor terms use the original anchors.** The fan-order pairs and the arm floor of
  Level 0 (physics.md §7.3) still read the anchor particles, not the sliding foot points. The feet's
  own order and spacing are kept by the separate penalty above.
* **Fixed reference quantities.** Bar need and ring diameter are not rescaled when yarn moves. Yarn
  groups break only at colour changes and excluded nodes. Picots are treated as solid stitches, and
  magic rings do not slide.
* **Ring and loop rounds are still not judged** by the verdict rule, so the largest effect of sliding
  feet is reported, not used.
* **Cold starts only for the variants.** Every comparison is against the matched cold control.
  Level 0's warm start differs from cold on 3 pieces, all with an unconverged cold run.
* **Coverage.** 73 of the 88 corpus pieces ran with every tier-A variant; 15 did not (§12). The second set of variants ran only on the fixtures and focus pieces.
  The container restarted three times. Run times mix 4 and 2 worker processes.
* **"Reading against the original yarn" is not a new s search.** It applies the thresholds to the
  variant's own shown state.

## 12. Not run

* **Tier A not run or incomplete** (15 corpus pieces, the largest by Level 0 cost; the deadline stopped the run): petal-doily-12, spiderweb-doily-10, vintage-beeton-doyley-layered-rose-6, vintage-beeton-doyley-point-star-6, vintage-caulfeild-raised-rose-8, vintage-coats-1920-medallion-9, vintage-lady-star-5, vintage-mee-doily-loop-wheel-10, vintage-orr-1915-star-doily-10, vintage-priscilla-1912-layered-rose-6, vintage-priscilla-irish-doily-16, vintage-priscilla-plate-doily-15, vintage-priscilla-star-mesh-doily-5, vintage-white-mat-leaves-8, wheel-mesh-centrepiece-8.
* **both10c not run** (Level 0 call over 15 s): vintage-hnm-1915-pinwheel-centrepiece-8, vintage-mee-doily-wedge-wheel-6.
* **Tier B** (xb05a/c, xb20a/c, xq1a/c, xq01a, both10a) ran only on 21 pieces (the fixtures and focus pieces): chain_space_motif, flat_dc_circle, flat_sc_circle, hyperbolic_plane, sc_cone, sc_sphere, simple_doily, vintage-beeton-doyley-gap-wheel-28, vintage-beeton-doyley-rosette-8, vintage-beeton-doyley-trefoil-3, vintage-caulfeild-wool-aster-12, vintage-clark-button-5, vintage-corticelli-1919-wedge-wheel-8, vintage-irish-rosette-6, vintage-mee-doily-block-wheel-9, vintage-priscilla-gap-shell-rosette-6, vintage-riego-medieval-rose-6, vintage-riego-vine-leaf-3, vintage-rundall-point-medallion-8, vintage-white-cosy-rosette-8, vintage-white-fringe-wheel-20. Partly run: vintage-hnm-1915-pinwheel-centrepiece-8 (xb05a, xb20a only), vintage-mee-doily-wedge-wheel-6 (xb05a, xb20a, xb05c, xb20c, xq1a, xq01a, xq1c only). Every other piece has no tier-B run.
* **Sensitivity** ran only on the fixtures and focus pieces with a Level 0 call of at most 15 s (21 pieces), for cold, slide and xb10c.
* **Not run at all:** the second set of transfer variants on the rest of the corpus, `bothq01c`, and any sensitivity sample for the all-stitch variants.

## 13. Recommendation

**Do not adopt either idea** as part of the blocked verdict.

* **Sliding feet** add a median 9 times the run time and change no verdict. Keep the code in the lab.
  If ring rounds are ever judged, the slide could be revisited as a correction to ring-round strain
  (up to 9 points here); until then it changes nothing a user sees.
* **Yarn transfer through chains only** changes no verdict at any setting. There is nothing to adopt.
* **Yarn transfer through all stitches** changes verdicts only towards flatter. It passes the
  hyperbolic plane under 4 of 5 settings and the sc cone under one. Its passes rest on moving 2 to 8 %
  of the piece's yarn (a median, by the bound) across hundreds of stitches. Read against the original yarn, 12 of its 14 passes
  still fail. Not adopted.

**The swatch measurement that would test it** (both ideas, about an evening's work):

1. **Yarn transfer.**
   - Before crocheting, mark the yarn with a fine fabric pen every 10 mm.
   - Work two pieces in the same yarn and hook: a flat dc circle of 6 rounds and a hyperbolic disc
     (sc, increase every other stitch, 5 rounds).
   - Count the marks per round as you work.
   - Wet-block each pinned flat, or as flat as it goes, and let it dry. Unpin, unravel one round at a
     time from the outside, and count the marks per round again.
   - The model's all-stitch variants predict that 2 to 7 % of the yarn changes round on the hyperbolic
     disc (inner rounds gain). Friction-locked stitches predict no change.
   - A count difference of more than about 1 mark per round of 40 marks would support transfer, and
     would give the first measured bound.
2. **Sliding feet.**
   - Work a ch-8 ring with 16 dc and a ch-5 space holding a 5-dc fan.
   - Photograph them with a ruler before and after blocking, and measure each foot's position along
     the ring or space.
   - The model predicts 1 to 3 mm of slide, some feet going to the end of a one-chain space, and the
     whole set turning on the ring.

## 14. Entries I would add (not added)

**docs/issues.md**

- **P20 — Yarn transfer through all stitches passes pieces on moved yarn (2026-12-09).** In the lab
  experiment `docs/sliding_transfer_experiment_2026-12-09.md`, rest lengths that may borrow yarn
  through every stitch (±5 to ±20 %, or a light penalty) turn the hyperbolic plane and, with the
  light penalty, the sc cone from "will not" to "firm". Read against the original yarn, 12 of 14 such
  passes still fail. Not adopted; any future yarn-budget model must report strains against the original
  yarn and needs a measured resistance. Open (no swatch data).
- **P21 — Hyperbolic plane fails the cold-start blocked view by 0.6 points (2026-12-09).** With every
  solve started cold, the hyperbolic fixture is judged "will not" as a cup at needed 20.6 % (t2 = 0.20),
  not by its wave (88.5 %) as under Level 0's warm start. A small model change can flip this sanity
  fixture. Open: decide whether the fixture test should assert a margin.

**docs/decisions.md**

| 73 | Sliding feet and yarn transfer examined in the blocked view (2026-12-09; `docs/sliding_transfer_experiment_2026-12-09.md`): not adopted. Sliding feet along chain spaces and rings change 0 of 70 verdicts against a matched cold start at a median 9 times the cost. Yarn transfer through chains only changes none at any bound or penalty. Transfer through all stitches changes verdicts only towards flatter, passes the hyperbolic plane (and, with a light penalty, the sc cone), and 12 of 14 of its passes fail when read against the original yarn | No measured resistance to yarn moving; the free variants use their whole allowance; the only verdict changes rest on hidden fullness | Adopt sliding feet as a ring-round correction (deferred until ring rounds are judged); adopt chains-only transfer (no effect) |

## Appendix A. Every piece run: verdicts

Verdict and needed %; * = a solve of that run did not converge (Level 0's `base` is not checked). Count rule: the lab's v0.4.4 rule.

| piece | nodes | count rule | base | cold | slide | xb10a | xb10c | xq01c | both10c |
|---|---:|---|---|---|---|---|---|---|---|
| sc_cone | 132 | cup | will not 47 | will not 46 | will not 46 | will not 36 | will not 46 | will not 46 | will not 46 |
| flat_sc_circle | 216 | flat | flat 0 | flat 0 | flat 0 | flat 1 | flat 0 | flat 0 | flat 0 |
| flat_dc_circle | 195 | flat | flat 0 | flat 0 | flat 0 | flat 3 | flat 0 | flat 0 | flat 0 |
| sc_sphere | 300 | cup | will not 1085 | will not 1085 | will not 1085 | will not 977 | will not 1085 | will not 1085 | will not 1085 |
| chain_space_motif | 178 | flat | flat 0 | flat 0 | flat 0 | flat 0 | flat 0 | flat 0 | flat 0 |
| hyperbolic_plane | 213 | ruffle | will not 89 | will not 21 | will not 21 | firm 93 | will not 21 | will not 21 | will not 21 |
| simple_doily | 396 | flat | flat 0 | flat 0 | flat 0 | flat 0 | flat 0 | flat 0 | flat 0 |
| vintage-priscilla-tatting-butterfly-body | 129 | cup | will not 284 | will not 284 | will not 284 | will not 249 | will not 284 | will not 284 | will not 284 |
| vintage-priscilla-tatting-ball | 110 | cup | will not 643 | will not 643 | will not 643 | will not 575 | will not 643 | will not 643 | will not 643 |
| vintage-clark-button-5 | 85 | flat | flat 0 | flat 0 | flat 0 | flat 0 | flat 0 | flat 0 | flat 0 |
| vintage-priscilla-tatting-ornament | 150 | cup | will not 842 | will not 842 | will not 842 | will not 756 | will not 842 | will not 842 | will not 842 |
| vintage-dillmont-cluster-stitch | 131 | n/a | flat 1 | flat 1 | flat 1 | flat 1 | flat 2 | flat 1 | flat 2 |
| picot-coaster-24 | 116 | flat | flat 1 | flat 1 | flat 1 | flat 1 | flat 1 | flat 1 | flat 1 |
| vintage-kerzman-scallop-edging | 130 | n/a | flat 4 | flat 4 | flat 1 | flat 3 | flat 2 | flat 1 | flat 1 |
| vintage-kerzman-shell-stitch | 167 | n/a | flat 6 | flat 6 | flat 6 | flat 3 | flat 6 | flat 6 | flat 6 |
| vintage-lady-linked-ring-25 | 151 | flat | flat 0 | flat 0 | flat 0 | flat 0 | flat 0 | flat 0 | flat 0 |
| vintage-clark-popcorn-belt | 449 | n/a | flat 1 | flat 1 | flat 1 | flat 1 | flat 1 | flat 1 | flat 1 |
| vintage-kirchmaier-filet-insertion | 238 | n/a | flat 1 | flat 1 | flat 1 | flat 1 | flat 1 | flat 1 | flat 1 |
| teaching-cup-basket | 416 | cup | will not 61 | will not 61 | will not 61 | will not 49 | will not 61 | will not 61 | will not 61 |
| popcorn-ridge-mat-8 | 292 | flat | flat 3 | flat 3 | flat 3 | flat 1 | flat 3 | flat 3 | flat 3 |
| vintage-caulfeild-wool-aster-12 | 558 | cup | flat 5 | flat 5 | flat 6 | flat 1 | flat 5 | flat 5 | flat 5 |
| vintage-beeton-doyley-rosette-11 | 508 | flat | firm 11 | flat 7* | flat 8* | flat 2* | flat 8* | flat 8* | flat 8* |
| vintage-kerzman-rosette-8 | 171 | flat | flat 0 | flat 0 | flat 0 | flat 0 | flat 0 | flat 0 | flat 0 |
| vintage-beeton-point-rosette-11 | 270 | flat | flat 0 | flat 0 | flat 0 | flat 1 | flat 0 | flat 0 | flat 0 |
| puff-star-coaster-5 | 167 | flat | flat 1 | flat 1 | flat 1 | flat 1 | flat 1 | flat 1 | flat 1 |
| vintage-beeton-doyley-rosette-6 | 907 | flat | flat 0 | flat 1* | flat 1* | flat 1* | flat 1* | flat 1* | flat 1* |
| vintage-riego-vine-leaf-3 | 254 | flat | firm 11 | flat 0* | flat 0* | flat 0* | flat 0* | flat 0* | flat 0* |
| vintage-dillmont-coloured-star-6 | 472 | flat | flat 2 | flat 2 | flat 2 | flat 2 | flat 2 | flat 2 | flat 2 |
| vintage-riego-medieval-rose-6 | 504 | flat | flat 1 | flat 1 | flat 0 | flat 1 | flat 1 | flat 1 | flat 0 |
| vintage-priscilla-1914-fan-medallion-16 | 341 | flat | flat 5 | flat 3* | flat 2 | flat 8* | flat 3* | flat 3* | flat 2 |
| vintage-beeton-doyley-rosette-8 | 934 | flat | firm 11 | firm 11* | firm 11* | flat 3* | firm 11* | firm 11* | firm 11* |
| teaching-ruffle-shell-doily | 474 | ruffle | will not 4 | will not 3 | will not 3 | will not 2 | will not 3 | will not 3 | will not 3 |
| vintage-beeton-doyley-flower-4 | 118 | flat | flat 2 | flat 1* | flat 0* | flat 1* | flat 2* | flat 1* | flat 3* |
| vintage-beeton-doyley-mesh-wheel-8 | 1103 | flat | flat 1 | flat 1 | flat 2 | flat 1 | flat 1 | flat 1 | flat 1 |
| vintage-beeton-doyley-rosette-4 | 432 | flat | flat 6 | flat 6 | flat 7 | flat 2 | flat 6 | flat 6 | flat 7 |
| vintage-beeton-doyley-wheel-10 | 282 | flat | flat 2 | flat 2 | flat 1 | flat 1 | flat 2 | flat 2 | flat 2 |
| vintage-hnm-1916-rose-medallion-8 | 209 | flat | flat 0 | flat 0 | flat 0 | flat 0 | flat 0 | flat 0 | flat 0 |
| vintage-beeton-doyley-fan-rosette-6 | 296 | flat | flat 0 | flat 0 | flat 0 | flat 0 | flat 0 | flat 0 | flat 0 |
| vintage-dillmont-hexagon-6 | 350 | ruffle | will not 21 | will not 23 | will not 23 | firm 18 | will not 23 | will not 22 | will not 23 |
| hexagon-motif-6 | 312 | flat | flat 2 | flat 2 | flat 2 | flat 1 | flat 2 | flat 2 | flat 2 |
| granny-square-motif | 292 | flat | flat 1 | flat 1 | flat 1 | flat 1 | flat 1 | flat 1 | flat 1 |
| vintage-beeton-doyley-petal-rosette-6 | 350 | flat | flat 1 | flat 1 | flat 1 | flat 1 | flat 1 | flat 1 | flat 1 |
| spiral-sc-mat-fan-edge | 415 | flat | flat 0 | flat 0 | flat 0 | flat 1 | flat 0 | flat 0 | flat 0 |
| vintage-lambert-star-bottom-7 | 1709 | flat | firm 11 | firm 11 | firm 11 | firm 11 | firm 11 | firm 11 | firm 11 |
| vintage-irish-rosette-6 | 269 | flat | firm 18 | firm 18 | firm 13 | flat 7 | firm 20 | firm 13 | firm 20 |
| vintage-white-cosy-rosette-8 | 330 | ruffle | flat 0 | flat 0 | flat 0 | flat 0 | flat 0 | flat 0 | flat 0 |
| vintage-caulfeild-raised-rose-6 | 338 | flat | flat 2 | flat 2 | flat 0 | flat 1 | flat 2 | flat 2 | flat 0 |
| vintage-beeton-doyley-wheel-24 | 322 | flat | flat 0 | flat 0 | flat 0 | flat 0 | flat 0 | flat 0 | flat 0 |
| vintage-priscilla-pair-wheel-6 | 326 | flat | flat 0 | flat 0 | flat 0 | flat 0 | flat 0 | flat 0 | flat 0 |
| rep-from-star-rosette-8 | 512 | flat | flat 4 | flat 4 | flat 4 | flat 2 | flat 3 | flat 3 | flat 3 |
| bobble-flower-coaster-6 | 234 | flat | flat 2 | flat 2 | flat 2 | flat 1 | flat 2 | flat 2 | flat 2 |
| vintage-beeton-doyley-picot-rosette-6 | 302 | flat | flat 1 | flat 1 | flat 1 | flat 1 | flat 1 | flat 1 | flat 1 |
| vintage-rundall-point-medallion-8 | 537 | cup | flat 0 | flat 0 | flat 0 | flat 0 | flat 0 | flat 1 | flat 0 |
| vintage-beeton-doyley-star-16 | 748 | flat | flat 4 | flat 4 | flat 4 | flat 1 | flat 4 | flat 4 | flat 4 |
| uk-terms-wheel-16 | 758 | flat | flat 2 | flat 2 | flat 2 | flat 1 | flat 2 | flat 2 | flat 1 |
| vintage-beeton-clover-border | 464 | n/a | flat 1 | flat 1 | flat 1 | flat 1 | flat 1 | flat 1 | flat 1 |
| vintage-mee-doily-column-wheel-10 | 1682 | flat | flat 2 | flat 2 | flat 2 | flat 0 | flat 2 | flat 2 | flat 2 |
| vintage-beeton-antimacassar-circle-8 | 862 | flat | flat 2 | flat 2 | flat 1* | flat 1 | flat 2* | flat 2* | flat 1* |
| vintage-white-wheel-12 | 781 | flat | flat 0 | flat 0 | flat 0 | flat 0 | flat 0 | flat 0 | flat 0 |
| vintage-beeton-doyley-loop-rose-5 | 687 | flat | flat 0 | flat 0 | flat 0 | flat 0 | flat 0 | flat 0 | flat 0 |
| vintage-rundall-fan-medallion-4 | 285 | flat | flat 1 | flat 1 | flat 1 | flat 1 | flat 1 | flat 2 | flat 1 |
| vintage-beeton-doyley-petal-5 | 395 | flat | flat 5 | flat 6* | flat 6* | flat 4* | flat 6* | flat 6* | flat 6* |
| vintage-clark-coaster-doily-11 | 671 | flat | flat 0 | flat 0 | flat 0 | flat 0* | flat 0 | flat 0 | flat 0 |
| vintage-beeton-doyley-cone-star-7 | 428 | flat | flat 1 | flat 1 | flat 1 | flat 1 | flat 1 | flat 1 | flat 1 |
| vintage-mee-doily-fan-wheel-8 | 1266 | flat | flat 1 | flat 1 | flat 1 | flat 0 | flat 1 | flat 1 | flat 1 |
| vintage-corticelli-1919-oval-cover | 2041 | flat | flat 3 | flat 3 | flat 3 | flat 1 | flat 3 | flat 3 | flat 3 |
| vintage-beeton-doyley-trefoil-3 | 429 | flat | firm 37 | firm 38 | firm 37 | firm 36 | firm 36 | firm 36 | firm 36 |
| vintage-beeton-doyley-star-petals-8 | 842 | flat | flat 3 | flat 3 | flat 3* | flat 1 | flat 3 | flat 3 | flat 3 |
| vintage-kerzman-ridged-square-4 | 1595 | flat | flat 0 | flat 0 | flat 0 | flat 0 | flat 0 | flat 0 | flat 0 |
| vintage-priscilla-star-medallion-8 | 1526 | flat | flat 6 | firm 11* | firm 12 | flat 7* | flat 10* | firm 12* | firm 13 |
| vintage-kerzman-leaf-rosette-8 | 1592 | flat | flat 6 | flat 7 | flat 8 | flat 6 | flat 9 | flat 8 | flat 8 |
| solid-centre-lace-border-24 | 977 | flat | flat 1 | flat 1 | flat 1 | flat 0 | flat 1 | flat 1 | flat 1 |
| vintage-beeton-doyley-gap-wheel-28 | 460 | flat | firm 30 | firm 42 | firm 54 | firm 22 | firm 37 | firm 30 | firm 49 |
| vintage-corticelli-1919-wedge-wheel-8 | 1430 | ruffle | flat 3 | flat 2 | flat 2 | flat 0 | flat 2 | flat 2 | flat 2 |
| sunburst-dtr-doily-20 | 1333 | flat | flat 0 | flat 0 | flat 0 | flat 0 | flat 0 | flat 0 | flat 0 |
| vintage-white-fringe-wheel-20 | 556 | flat | firm 20 | firm 23 | firm 22 | flat 7 | firm 21 | firm 20 | firm 22 |
| petal-doily-12 | 2064 | flat | flat 0 | flat 0 | flat 0 | – | – | – | – |
| vintage-priscilla-gap-shell-rosette-6 | 155 | ruffle | will not 40 | will not 43* | will not 43* | will not 74 | will not 38 | will not 40 | will not 43* |
| vintage-mee-doily-block-wheel-9 | 1380 | flat | flat 3 | flat 3 | flat 4 | flat 1 | flat 3 | flat 3 | flat 3 |
| vintage-mee-doily-wedge-wheel-6 | 2221 | flat | flat 2 | flat 2 | flat 2 | flat 1 | flat 2 | flat 2 | – |
| vintage-hnm-1915-pinwheel-centrepiece-8 | 8078 | flat | flat 9 | flat 9 | flat 9 | flat 5 | flat 8 | flat 8 | – |

## Appendix B. Every piece run: what moved

Worst (needed) round of the cold control; slide: furthest foot mm (fraction of its space); xb10a / xb10c: yarn moved mm (% of the yarn free to move: the nodes of its transfer groups); worst wale stretch % cold / slide / xb10a (each against its own rest lengths) and xb10a against the original yarn. – = not run or no feet / no transfer group; * = that run did not converge.

| piece | needed round | slide mm (frac) | xb10a moved mm (%) | xb10c moved mm (%) | wale % cold / slide / xb10a / xb10a orig |
|---|---:|---|---|---|---|
| sc_cone | 7 | – | 287 (4.4) | – | 14 / 14 / 9 / 16 |
| flat_sc_circle | 1 | – | 106 (1.0) | – | 1 / 1 / 1 / 2 |
| flat_dc_circle | 1 | – | 346 (2.2) | 7 (2.0) | 0 / 0 / 0 / 1 |
| sc_sphere | 13 | – | 707 (4.6) | – | 325 / 325 / 283 / 322 |
| chain_space_motif | -1 | 2.7 (0.49) | 71 (4.6) | 55 (3.8) | 0 / 0 / 1 / 8 |
| hyperbolic_plane | 1 | – | 439 (4.2) | – | 27 / 27 / 7 / 18 |
| simple_doily | 2 | 2.3 (0.50) | 277 (4.9) | 122 (2.6) | 0 / 0 / 1 / 11 |
| vintage-priscilla-tatting-butterfly-body | 8 | 0.7 (0.12) | 106 (4.8) | 1 (4.5) | 115 / 115 / 92 / 112 |
| vintage-priscilla-tatting-ball | 6 | 0.8 (0.13) | 82 (4.4) | 1 (4.5) | 132 / 133 / 111 / 132 |
| vintage-clark-button-5 | 2 | 0.9 (0.13) | 87 (4.4) | 14 (4.9) | 0 / 0 / 0 / 3 |
| vintage-priscilla-tatting-ornament | 8 | 0.7 (0.12) | 115 (4.5) | 1 (4.5) | 200 / 201 / 169 / 196 |
| vintage-dillmont-cluster-stitch | 3 | 0.0 (0.01) | 53 (2.3) | 18 (1.7) | 0 / 0 / 0 / 2 |
| picot-coaster-24 | 1 | – | 82 (3.5) | 50 (3.9) | 1 / 1 / 1 / 8 |
| vintage-kerzman-scallop-edging | 1 | 3.6 (0.75) | 72 (4.2) | 38 (4.4) | 5 / 3 / 4 / 1 |
| vintage-kerzman-shell-stitch | 6 | – | 154 (2.2) | 27 (3.0) | 0 / 0 / 0 / 4 |
| vintage-lady-linked-ring-25 | 0 | 1.0 (0.19) | 115 (2.3) | 83 (2.3) | 1 / 1 / 1 / 0 |
| vintage-clark-popcorn-belt | 10 | – | 324 (0.9) | 18 (0.9) | 0 / 0 / 0 / 2 |
| vintage-kirchmaier-filet-insertion | 0 | 0.5 (0.11) | 123 (2.9) | 70 (2.9) | 0 / 0 / 0 / 4 |
| teaching-cup-basket | 12 | – | 921 (4.6) | 36 (3.1) | 16 / 16 / 9 / 20 |
| popcorn-ridge-mat-8 | 3 | – | 472 (2.0) | 15 (2.0) | 1 / 1 / 0 / 4 |
| vintage-caulfeild-wool-aster-12 | 5 | 3.3 (0.31) | 763 (2.7) | 402 (2.1) | 12 / 12 / 7 / 17 |
| vintage-beeton-doyley-rosette-11 | 1 | 4.6 (0.62)* | 299 (4.5)* | 117 (4.1)* | 4* / 3* / 3* / 11* |
| vintage-kerzman-rosette-8 | 1 | 0.5 (0.08) | 117 (4.5) | 60 (3.9) | 2 / 2 / 0 / 11 |
| vintage-beeton-point-rosette-11 | 2 | 1.0 (0.03) | 147 (3.9) | 64 (4.5) | 5 / 3 / 3 / 6 |
| puff-star-coaster-5 | 2 | 1.1 (0.50) | 112 (2.9) | 30 (1.9) | 0 / 1 / 0 / 3 |
| vintage-beeton-doyley-rosette-6 | 5 | 4.5 (0.36)* | 505 (4.7)* | 132 (3.6)* | 5* / 7* / 5* / 16* |
| vintage-riego-vine-leaf-3 | 1 | 2.5 (0.34)* | 117 (3.6)* | 55 (3.3)* | 6* / 2* / 3* / 13* |
| vintage-dillmont-coloured-star-6 | 1 | 0.6 (0.16) | 30 (0.5) | 1 (4.2) | 0 / 0 / 0 / 0 |
| vintage-riego-medieval-rose-6 | 4 | 1.0 (0.13) | 312 (4.3) | 105 (4.4) | 2 / 1 / 1 / 0 |
| vintage-priscilla-1914-fan-medallion-16 | 3 | 1.7 (0.25) | 65 (0.7)* | 57 (2.1)* | 2* / 2 / 7* / 8* |
| vintage-beeton-doyley-rosette-8 | 2 | 1.3 (0.10)* | 560 (4.1)* | 95 (4.5)* | 4* / 4* / 2* / 12* |
| teaching-ruffle-shell-doily | 3 | – | 1813 (4.7) | 20 (3.7) | 2 / 2 / 2 / 12 |
| vintage-beeton-doyley-flower-4 | 1 | 1.1 (0.06)* | 75 (4.4)* | 19 (4.7)* | 0* / 2* / 0* / 5* |
| vintage-beeton-doyley-mesh-wheel-8 | 1 | 3.7 (0.50) | 438 (4.2) | 343 (4.2) | 4 / 4 / 3 / 13 |
| vintage-beeton-doyley-rosette-4 | 1 | 2.3 (0.50) | 217 (3.9) | 127 (3.7) | 2 / 1 / 1 / 10 |
| vintage-beeton-doyley-wheel-10 | 3 | 2.8 (0.17) | 181 (4.1) | 57 (4.0) | 0 / 1 / 0 / 2 |
| vintage-hnm-1916-rose-medallion-8 | 2 | 1.2 (0.17) | 173 (3.0) | 65 (3.0) | 1 / 1 / 1 / 11 |
| vintage-beeton-doyley-fan-rosette-6 | 3 | 3.6 (0.23) | 137 (4.3) | 126 (4.2) | 2 / 1 / 1 / 10 |
| vintage-dillmont-hexagon-6 | 6 | – | 237 (4.0) | 2 (4.0) | 8 / 8 / 7 / 18 |
| hexagon-motif-6 | 4 | 4.7 (0.50) | 696 (4.3) | 192 (1.7) | 0 / 0 / 0 / 9 |
| granny-square-motif | 4 | 2.8 (0.50) | 669 (3.8) | 328 (2.7) | 0 / 0 / 0 / 5 |
| vintage-beeton-doyley-petal-rosette-6 | 5 | 1.2 (0.07) | 252 (4.1) | 53 (4.3) | 2 / 3 / 1 / 11 |
| spiral-sc-mat-fan-edge | 7 | 2.6 (0.13) | 428 (2.2) | 110 (3.7) | 1 / 1 / 1 / 5 |
| vintage-lambert-star-bottom-7 | 20 | 0.2 (0.00) | 915 (2.2) | 4 (2.8) | 6 / 6 / 3 / 13 |
| vintage-irish-rosette-6 | 1 | 2.9 (0.75) | 171 (4.4) | 43 (2.8) | 2 / 2 / 1 / 10 |
| vintage-white-cosy-rosette-8 | 3 | 1.4 (0.50) | 196 (4.3) | 170 (3.9) | 0 / 0 / 1 / 7 |
| vintage-caulfeild-raised-rose-6 | 2 | 0.9 (0.17) | 233 (4.2) | 75 (4.4) | 2 / 3 / 1 / 2 |
| vintage-beeton-doyley-wheel-24 | 1 | 3.0 (0.75) | 193 (4.5) | 149 (4.2) | 1 / 1 / 1 / 6 |
| vintage-priscilla-pair-wheel-6 | 4 | 1.1 (0.50) | 208 (3.1) | 122 (2.4) | 1 / 1 / 1 / 10 |
| rep-from-star-rosette-8 | 5 | 1.2 (0.18) | 373 (3.5) | 71 (2.3) | 1 / 1 / 1 / 8 |
| bobble-flower-coaster-6 | 3 | 2.5 (0.50) | 661 (3.4) | 309 (2.7) | 0 / 0 / 0 / 5 |
| vintage-beeton-doyley-picot-rosette-6 | 3 | 3.0 (0.39) | 186 (4.4) | 81 (4.0) | 0 / 1 / 0 / 1 |
| vintage-rundall-point-medallion-8 | 4 | 3.4 (0.27) | 379 (3.6) | 163 (2.7) | 3 / 5 / 0 / 10 |
| vintage-beeton-doyley-star-16 | 3 | 1.5 (0.08) | 450 (3.8) | 98 (4.0) | 5 / 4 / 3 / 10 |
| uk-terms-wheel-16 | 4 | 2.0 (0.50) | 450 (4.0) | 239 (3.2) | 1 / 1 / 0 / 10 |
| vintage-beeton-clover-border | 0 | 9.1 (0.50) | 281 (4.5) | 167 (3.9) | 1 / 1 / 1 / 9 |
| vintage-mee-doily-column-wheel-10 | 10 | 4.3 (0.58) | 904 (3.7) | 489 (3.9) | 1 / 1 / 1 / 5 |
| vintage-beeton-antimacassar-circle-8 | 3 | 2.0 (0.53)* | 395 (3.6) | 202 (2.7)* | 1 / 1* / 1 / 10 |
| vintage-white-wheel-12 | 4 | 2.8 (0.74) | 637 (4.6) | 296 (3.8) | 3 / 3 / 2 / 11 |
| vintage-beeton-doyley-loop-rose-5 | 9 | 2.7 (0.21) | 189 (3.2) | 160 (2.7) | 0 / 0 / 0 / 8 |
| vintage-rundall-fan-medallion-4 | 3 | 2.1 (0.24) | 271 (4.3) | 92 (2.9) | 4 / 3 / 2 / 6 |
| vintage-beeton-doyley-petal-5 | 3 | 2.7 (0.50)* | 245 (4.3)* | 62 (3.8)* | 2* / 2* / 1* / 9* |
| vintage-clark-coaster-doily-11 | 2 | 3.7 (0.39) | 295 (4.5)* | 201 (4.5) | 4 / 3 / 3* / 8* |
| vintage-beeton-doyley-cone-star-7 | 1 | 2.0 (0.16) | 205 (4.2) | 99 (3.5) | 1 / 1 / 0 / 4 |
| vintage-mee-doily-fan-wheel-8 | 5 | 2.8 (0.50) | 922 (4.1) | 342 (2.9) | 7 / 7 / 7 / 16 |
| vintage-corticelli-1919-oval-cover | 2 | 1.0 (0.25) | 932 (1.5) | 40 (1.5) | 0 / 0 / 0 / 3 |
| vintage-beeton-doyley-trefoil-3 | 2 | 1.2 (0.50) | 323 (4.3) | 145 (3.5) | 1 / 1 / 1 / 9 |
| vintage-beeton-doyley-star-petals-8 | 9 | 6.1 (0.57)* | 489 (4.1) | 169 (3.3) | 1 / 1* / 1 / 8 |
| vintage-kerzman-ridged-square-4 | 1 | 1.5 (0.10) | 907 (3.5) | 260 (3.7) | 3 / 3 / 1 / 9 |
| vintage-priscilla-star-medallion-8 | 2 | 2.5 (0.29) | 1117 (4.3)* | 401 (3.7)* | 5* / 7 / 2* / 13* |
| vintage-kerzman-leaf-rosette-8 | 1 | 1.0 (0.50) | 1077 (3.9) | 472 (3.9) | 2 / 1 / 1 / 8 |
| solid-centre-lace-border-24 | 9 | 2.1 (0.50) | 1195 (3.0) | 609 (3.4) | 1 / 0 / 0 / 10 |
| vintage-beeton-doyley-gap-wheel-28 | 1 | 3.0 (0.50) | 368 (4.7) | 195 (4.2) | 2 / 3 / 4 / 11 |
| vintage-corticelli-1919-wedge-wheel-8 | 6 | 1.2 (0.16) | 980 (3.7) | 349 (3.9) | 7 / 7 / 5 / 15 |
| sunburst-dtr-doily-20 | 7 | 2.6 (0.50) | 983 (4.6) | 578 (3.5) | 1 / 1 / 1 / 11 |
| vintage-white-fringe-wheel-20 | 4 | 1.9 (0.50) | 555 (4.8) | 145 (3.3) | 5 / 5 / 3 / 13 |
| petal-doily-12 | 1 | 3.8 (0.75) | – | – | 1 / 1 / – / – |
| vintage-priscilla-gap-shell-rosette-6 | 3 | 1.6 (0.27)* | 179 (4.5) | 12 (4.4) | 12* / 15* / 2 / 3 |
| vintage-mee-doily-block-wheel-9 | 10 | 4.8 (0.62) | 911 (3.8) | 288 (2.7) | 1 / 0 / 1 / 11 |
| vintage-mee-doily-wedge-wheel-6 | 3 | 4.1 (0.75) | 1473 (4.4) | 874 (3.8) | 2 / 2 / 2 / 10 |
| vintage-hnm-1915-pinwheel-centrepiece-8 | 6 | 4.4 (0.60) | 3898 (3.1) | 655 (3.6) | 13 / 11 / 8 / 19 |

## 15. Reproduce

```
cd lab
uv run python -m crolab.bendproto_export --out DIR          # the corpus cache (as in the inside-out run)
uv run python -m crolab.insideout_corpus --cache DIR ...    # Level 0 times and flags (insideout.jsonl)
for s in focus focusB rest sens; do
  uv run python -m crolab.slide_transfer_corpus --cache DIR --level0 DIR/insideout.jsonl --stage $s --deadline 60
done
uv run python -m crolab.slide_transfer_report --cache DIR --fig-dir ../docs/feedback > tables.md
uv run pytest -q tests/test_slide_transfer.py
```
