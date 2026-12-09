# Blocking from the interior out: an experiment (2026-12-09)

**Question (from the owner).** "Have you considered blocking from the interior out? Round by round, so
the tension distributes more evenly?" A careful blocker pins the centre first, then each round working
outwards, and leaves the pins in.

**Short answer.**

1. **Order alone does not change what the blocked view says.**
   - *Staged solve, same pins (A).* Relaxing round by round from the centre and then finishing with the
     usual edge pins changes no verdict against the same cold start when the later rounds are held
     ("frozen", 0 of 85). It changes 3 of 85 when the later rounds are left out ("absent"). All three
     sit next to an unconverged or borderline solve.
   - *Local minima.* The final states are different local minima more often than not: energy differs by
     more than 1 % on 30 to 39 of 85 pieces. Neither order is systematically lower.
   - *Removing the inner pins.* Pinning every round and then taking the inner pins out lands in a
     *higher* minimum on 32 of 79 pieces, against a lower one on 11.
   - So the elastic model confirms what the physics predicts. Pinning order is not a blocking
     technique in this model; it is only a different starting point.
2. **Leaving the inner pins in (B) is a different boundary condition, and it does change verdicts, mostly
   towards *less* flat.**
   - With pins in every round, each round pinned at its own natural size (rule "taut", k = 1), 14 of 78
     judged corpus pieces change verdict: 3 become flatter and 11 less flat.
   - The neutral-course rule changes 24 (4 flatter, 20 less flat).
   - Pins in every round do not spread the tension evenly. Each round is pinned at its own natural
     size, so every round outside it inherits a fixed, possibly wrong, start. The edge then needs *more*
     stretch on lace, not less.
3. **The verdict does not see what interior pins hide.**
   - With every round pinned, 9 pieces (rule taut) to 18 (rule neutral) are judged "blocks flat" or
     "firm pinning" while some round's **wales** (the radial springs) are stretched by more than 20 %.
     Edge-only pinning gives 0.
   - That is fullness pinned out radially, and the existing verdict judges course strain only.
   - The **hyperbolic plane still fails to block** in every configuration tried. But pins in every round
     bring its needed stretch from 89 % down to 20 %, exactly at t2, with 22 % wale stretch. Rule neutral
     with fixed rings reads it as "firm pinning".
4. **Greedy ring radii are not the joint optimum** on lace. Median largest |Δλ| between greedy and
   jointly solved ring scales is 0.073, the 90th percentile 0.19, and it is ≤ 0.02 on only 8 of 64.
   They also depend on the solver's starting state: verdicts differ on 7 pieces between warm and cold
   trial starts.
5. **Radius profile (F).** On solid pieces the greedy rings land within a few % of the radii the
   existing edge-only blocked state already gives, so they add nothing. On lace (mesh-wheel) they sit up
   to a third inside that state and inside the B blocked state itself, so they cannot serve as a template.

**Recommendation: adopt nothing.**
- Keep the all-at-once solve as the default.
- Do not add "pin every round" as a second verdict.
- Do not take template rings from the greedy profile. If the blocking template wants concentric guide
  rings, take each round's mean radius from the existing edge-only blocked state.
- One thing *is* worth an issue: the verdict ignores wale (radial) strain. That does not matter with
  edge-only pins (0 pieces above 20 %), but it would matter for any future interior-pin feature.

**Nothing here has been compared with a real blocked piece.** "Agreement" with the stitch-count rule
(flatness v0.4.4) is reported because the brief asks for it. It is not validation, and both sides are
models.

Figures:
- `docs/feedback/2026-12-09-insideout-needed.jpg`: needed stretch, edge-only against pins in every round.
- `docs/feedback/2026-12-09-insideout-states.jpg`: blocked states of three pieces, springs coloured by strain.
- `docs/feedback/2026-12-09-insideout-profiles.jpg`: radius profiles.

---

## 1. Terms

- **Edge-only**: `block_flat` as it is (physics.md §7). The pinned round is the outermost round, at its
  points, and at its valleys when they are deep. It is pinned out to scale s about the centre c.
- **Needed**: the stretch beyond the natural size that the verdict judges (§7.3). t1 = 0.10 and
  t2 = 0.20 separate "blocks flat", "firm pinning" and "will not block flat".
- **Course / wale strain**: the length-weighted strain Σ|d|/ΣL − 1 over one round's course springs
  (along the round) or wale springs (between rounds). The verdict judges course strain only.
- **Inner compression**: the largest judged course compression of any round inside the edge, under B.
  It measures fabric squeezed between two pinned rings.
- **w**: one sc stitch width, the unit of displacement.

## 2. Method

Everything runs on the lab's mirror of the blocked solve, `crolab.blocking.block_flat`. Nothing in
`blocking.py`, `network.py`, `sim.py` or `embedding.py` was changed.

The new module `crolab.insideout` replaces `blocking.solve_pinned` (the in-plane L-BFGS solve) for the
length of one `block_flat` call, using a context manager that restores it afterwards. These are
therefore the existing ones, line for line:
- the pins;
- the energy terms (tension-only springs, fan order, bar contact, ring contact);
- the natural-size and s* search;
- the per-round strains and the verdict.

Only how each solve starts, and which extra particles are held, differs.

**Energy.** E(x) = Σ ½ (k/L)(|x_i − x_j| − L)² over the springs, with chain springs tension-only. On top
of that come the fan-order, bar-contact and ring-contact terms of §7.3. Every threshold comes from
`spec/sim_config.json` `blocking`, and none was changed or fitted:

| key | value |
|---|---|
| compression_tol | 0.10 |
| t1 | 0.10 |
| t2 | 0.20 |
| fold_tol | 0.20 |
| s_min | 0.85 |
| s_max | 1.35 |
| search_steps | 6 |
| gtol | 1e-5 |
| taut_strain | 0.02 |

**Solver retry.** The existing L-BFGS sometimes stops at iteration 0 with scipy's "ABNORMAL" line-search
status, near the singular point of the fan-order term. My wrapper `_solve` re-runs such a solve twice:
first without the order term, then with it from that result. It keeps the lower energy. This applies
to every configuration here, including the "cold" control, so all comparisons are like with like. The
unmodified `block_flat` ("base") does not have it.

| part | solves | failed first time | rescued by the retry |
|---|---:|---:|---:|
| A | 15 860 | 692 | 512 |
| B taut | 10 993 | 433 | 315 |
| B neutral | 10 069 | 365 | 261 |

### A. Staged solve, same pins (order only)

Every solve that `block_flat` asks for, with pins at c + s(T − c), starts cold from the scaled
reference embedding c + s(E − c). It is then relaxed in stages, in one of two variants:

- **absent**: for r = 0, 1, …, relax the sub-network of rounds ≤ r alone. Rounds beyond r do not exist
  yet, and nothing is pinned until the edge round is reached.
- **frozen**: for r = 0, 1, …, relax rounds ≤ r while every particle of a later round is held at the
  scaled embedding.

Both variants end with the final solve with edge pins only, exactly as now. The control is **cold**:
the same cold start, relaxed all at once. `block_flat` itself warm-starts each step of its bisection
from the nearest size it has already solved, so "cold" separates the effect of the start from the
effect of the order.

At the base run's own shown size s, the final states are also compared directly. The states compared
are cold, absent, frozen and **unpinned B**. Unpinned B is the state with every inner pin in (B below,
rule taut, k = 1), relaxed again with the edge pins only after the inner pins are removed. It is
literally "pin from the centre out, then take the inner pins out".

### B. Pins left in

**Which stitches get pins.** For an inner round r, the pins come from the existing rule (`select_pins`,
mode auto) applied to the piece as made up to round r: the reference embedding with every later
particle removed.
- A round of loops is pinned at its points, and at its valleys when they are deep.
- A smooth round is pinned at evenly spaced points.
- A round that would not be the pinned round of that partial piece gets no pins. An example is a tier
  that sits behind another.

**Where the pins go.** The targets of round r are scaled about c:

  T_r(λ) = c + λ (T_r − c),   ring radius R_r ≈ λ_r ρ_r, with ρ_r the drawn radius.

Working outwards, λ_r is chosen with the rounds inside held by their own pins and every later round
absent. There are two rules.

- **taut** (main rule): the existing natural-size rule of §7.3, applied to round r.
  - λ_r is the smallest λ in [s_min · min(1, ρ_fit/ρ_drawn), s_max] at which the round's pins are taut:
    pull(λ) = (∂E/∂λ) / Σ_p |T_p − c| ≥ f_taut.
  - f_taut = k_course · stiffness(ch) · taut_strain, the force that stretches a chain by 2 %.
  - λ_r is found by bisection (search_steps = 6) starting from λ = 1, with no "already taut at s_min"
    shortcut (check 2 in section 6 explains why).
- **neutral**: the λ at which round r's own course strain crosses 0, found by bisection on the same
  bracket. A round with no fabric course (chain loops only) falls back to taut.

**Every k-th round.** Pins go in every k-th round (k = 1, 2, 3), counted inwards from the edge round, so
the edge round is always pinned. `block_flat` then runs unchanged, with these inner pins held in
addition to its edge pins. The edge keeps its own natural-size and s* search. While `block_flat` moves
the edge to s, the inner pins are handled in one of two ways:
- **template** (default): every inner pin scales with s/λ_edge. The rings behave as one template pinned
  out to a size, and at s = λ_edge they sit exactly where the greedy search put them.
- **fixed** (k = 1, taut only, as a sensitivity check): the inner pins stay at their greedy radii.

**Cold trials (sensitivity).** By default each trial λ warm-starts from the previous trial. "Cold
trials" restarts every trial from the scaled embedding.

### C. Joint radii

All particles and every ring scale are minimised together:

  Φ(x, λ) = E(x; ring r pinned at c + λ_r (T_r − c)) − f_taut Σ_r W_r λ_r,   W_r = Σ_{p∈r} |T_p − c|.

∂Φ/∂λ_r = 0 is exactly pull_r = f_taut on every ring at once, so this is the joint form of the taut
rule. The settings:
- All rounds up to the edge are present.
- λ is bounded to the same bracket as the greedy search.
- The solver is L-BFGS-B started from the greedy end state, in two phases: first without the order
  term, then with it.
- Convergence means scipy success, or max |∂Φ| ≤ 10 gtol.

The gradient of Φ is checked against finite differences in `test_insideout.py`. Φ is the only new energy
term.

### Coverage (D)

The corpus is compiled to graph JSON by the app's own compiler, through `crolab.bendproto_export`, the
same route the bending experiment used. No notation parser was written.

| run | pieces | parts |
|---|---|---|
| full | 85 of the 88 corpus pieces, plus the 7 canonical fixtures | A, B taut k = 1, 2, 3, fixed, cold trials, joint; B neutral k = 1, 2, 3 |
| reduced | the 3 largest pieces: hnm-1915-pinwheel-centrepiece-8 (8078 nodes), priscilla-star-mesh-doily-5 (7512), priscilla-plate-doily-15 (5768) | base, plus B taut k = 1 on two of them (section 7) |

- **Why the largest pieces are reduced.** One `block_flat` call on them takes 1.5 to 2 minutes, and B
  needs about 40 solves per ring.
- **Pieces without B.** Seven pieces are not circles, so B has no rings for them: oval-cover,
  clover-border, popcorn-belt, filet-insertion, shell-stitch, cluster-stitch and scallop-edging. This is
  why B tables count 78 corpus pieces.
- **Parity.** The lab base verdict equals the app's `blockFlat` verdict on 84 of 85. The exception is
  vintage-riego-vine-leaf-3: the app says will not, the lab says firm (section 6, check 5).

## 3. Results: A (order only)

**Verdicts against `block_flat` as it is**, corpus, 85 pieces:

| configuration | same | flatter | less flat | pieces that change |
|---|---:|---:|---:|---|
| cold all-at-once | 82 | 2 | 1 | beeton-doyley-rosette-11 (firm → flat); priscilla-star-medallion-8 (flat → firm); riego-vine-leaf-3 (firm → flat) |
| staged absent | 81 | 3 | 1 | rep-from-star-rosette-8 (flat → firm); beeton-doyley-rosette-11 (firm → flat); dillmont-hexagon-6 (will not → firm); riego-vine-leaf-3 (firm → flat) |
| staged frozen | 82 | 2 | 1 | the same three as cold |

**Staged against cold.** This isolates the order:
- *frozen*: 0 of 85 verdicts differ.
- *absent*: 3 of 85 differ:
  - rep-from-star-rosette-8 (flat → firm);
  - dillmont-hexagon-6 (will not → firm);
  - priscilla-star-medallion-8 (firm → flat).

  The cold state of priscilla-star-medallion-8 is not converged. The absent variant converges worst of
  all: its shown state is unconverged on 14 of 92 pieces, against 8 for cold and frozen and 9 for base.

**Final energy at the same s, both states converged.** The ratio is E(variant) / E(cold).

| variant | n | abs(ratio − 1) > 1 % | of those lower / higher | median ratio | range | max move > 1 w | course strain moved > 1 % |
|---|---:|---:|---|---:|---|---:|---:|
| absent | 84 | 39 | 10 / 29 | 1.000 | 0.82 to 2.84 | 55 | 32 |
| frozen | 85 | 30 | 16 / 14 | 1.000 | 0.81 to 1.12 | 54 | 21 |
| unpinned B | 79 | 43 | 11 / 32 | 1.000 | 0.46 to 12.8 | 57 | 31 |

- **What this means.** The energy is non-convex (tension-only chains, order and contact terms), so the
  start decides which local minimum the solve reaches. On more than half of the corpus, a staged start
  ends more than one stitch width away somewhere in the piece.
- **Which start is lower.** Neither is systematically lower. Frozen is lower about as often as higher.
  Absent and unpinned B are mostly higher: pinning or building the inside first tends to lock in
  arrangements that a single all-at-once relaxation would avoid.
- **The extremes.** hexagon-motif-6 reaches 12.8× under unpinned B, and petal-doily-12 10.2×. Both have
  a small absolute E (0.26 and 0.38).
- **Effect on verdicts.** Small, because the verdict reads round strains, and those move less than
  energy does.
- **The flat disc.** On a flat sc disc the staged and all-at-once solves agree to an energy ratio
  within 1e-4 and a largest move under 0.01 w (a test).

## 4. Results: B (pins left in)

**Verdicts against `block_flat` as it is**, 78 judged corpus pieces (the 7 non-circles have no rings):

| configuration | same | flatter | less flat |
|---|---:|---:|---:|
| taut, k = 1 | 64 | 3 | 11 |
| taut, k = 2 | 68 | 3 | 7 |
| taut, k = 3 | 68 | 4 | 6 |
| taut, k = 1, fixed rings | 67 | 2 | 9 |
| taut, k = 1, cold trials | 65 | 3 | 10 |
| neutral, k = 1 | 54 | 4 | 20 |
| neutral, k = 2 | 59 | 4 | 15 |
| neutral, k = 3 | 64 | 4 | 10 |

**Taut, k = 1, piece by piece.**

| direction | pieces |
|---|---|
| flatter | beeton-doyley-rosette-11 (firm → flat); lambert-star-bottom-7 (firm → flat); riego-vine-leaf-3 (firm → flat) |
| flat → firm | petal-doily-12; solid-centre-lace-border-24; beeton-doyley-star-16; kerzman-leaf-rosette-8; priscilla-1914-fan-medallion-16; priscilla-star-medallion-8 |
| flat → will not | beeton-doyley-cone-star-7; beeton-doyley-point-star-6; beeton-doyley-wheel-10; mee-doily-loop-wheel-10; white-mat-leaves-8 |

- **The flatter cases.** Two of the three are already flatter under the plain cold start (A table), so
  they reflect the start more than the pins: rosette-11 and vine-leaf-3.
- **The direction is consistent.** The less-flat direction holds under every k and both rules.
- **Sensitivity.** The changed set itself moves with k, rule, fixed/template and warm/cold trials. Only
  beeton-doyley-star-16, kerzman-leaf-rosette-8, priscilla-star-medallion-8, white-mat-leaves-8 and the
  three flatter pieces change under most taut settings.

**What the pins hold**, corpus plus fixtures, 85 pieces. The last three columns count pieces judged
"blocks flat" or "firm pinning".

| configuration | flat / firm / will not | … with an inner round compressed > 10 % | … with wale stretch > 20 % | … with wale compression > 10 % |
|---|---|---:|---:|---:|
| edge only (base) | 66 / 8 / 11 | 5 | 0 | 1 |
| taut, k = 1 | 58 / 11 / 16 | 5 | 9 | 2 |
| taut, k = 2 | 63 / 9 / 13 | 3 | 3 | 0 |
| taut, k = 3 | 63 / 9 / 13 | 6 | 1 | 0 |
| taut, k = 1, fixed | 60 / 9 / 16 | 3 | 7 | 3 |
| taut, k = 1, cold trials | 59 / 10 / 16 | 5 | 8 | 2 |
| neutral, k = 1 | 48 / 17 / 20 | 1 | 18 | 17 |
| neutral, k = 2 | 55 / 9 / 21 | 1 | 11 | 6 |
| neutral, k = 3 | 62 / 8 / 15 | 0 | 11 | 2 |

**Compression between pinned rings.** The judged course compression stays under the existing
compression_tol on most pieces. The B solve enforces it the same way the edge search does: s* is where
compression ≤ 0.10.

**Radial strain is where the hidden fullness goes.** Interior pins let a round's course sit near zero
while its wales take the excess:
- mee-doily-block-wheel-9 is "blocks flat" with 44 % wale stretch;
- caulfeild-wool-aster-12 is "blocks flat" with 34 %;
- riego-vine-leaf-3 is "blocks flat" with 27 %.

A piece in this state lies flat only while pinned. The existing verdict cannot see it, because wale
strain is not judged. A rule for that is not proposed here; it would need its own threshold, and none
exists in `sim_config.json`.

**Energy.** The total energy at the shown state rises with interior pins (taut, k = 1) on 83 of 85
pieces. The median ratio against edge-only is 3.4. Pins in every round do not "distribute the tension
more evenly". Each ring is pulled out until its pins are taut, so every round carries tension that the
edge-only state does not have, and a constrained minimum cannot be lower than the free one at the same
edge pins.
- **The two exceptions** are teaching-ruffle-shell-doily (0.93) and priscilla-1914-fan-medallion-16
  (0.65). In both, the shown s differs between the two runs, and the fan medallion's edge-only state is
  not converged.
- **The largest ratios** fall on pieces whose edge-only energy is nearly zero, for example
  flat_sc_circle: 0.013 → 13.9.
- **lambert-star-bottom-7** turns "blocks flat" at 7.8× the energy, with an inner compression of
  9.99 %: just under the 10 % tolerance, so a borderline pass.

**Greedy ring scales (taut, k = 1).**
- Over 630 rings the median λ is 0.915, with 5th and 95th percentiles of 0.73 and 1.04.
- 106 rings stop at the bottom of the bracket. That means even the smallest allowed ring already
  pulls taut; usually the round is drawn too full for its neighbours.
- Under rule neutral, 259 of 630 rings stop at the bracket minimum and 20 at its maximum, so that rule
  often finds no neutral radius in range.

### Focus pieces (E)

The columns:
- **edge only**: verdict, needed and s as now.
- **A**: staged absent / frozen.
- **B k1**: taut, k = 1, verdict and needed.
- **course**: the worst course stretch / inner compression under B k1.
- **wale**: the worst wale stretch / wale compression under B k1.
- **E ratio**: energy against edge-only.

| piece | why | edge only | A | B k1 | course | wale | E ratio | B k2 / k3 | neutral k1 / k2 / k3 | fixed |
|---|---|---|---|---|---|---|---:|---|---|---|
| beeton-doyley-gap-wheel-28 | disagreement | firm, 30 %, 0.90 | firm / firm | firm, 61 % | 0 / 10 % | 4 / 2 % | 1.57 | firm / firm | firm / firm / will not | firm |
| beeton-doyley-rosette-8 | disagreement | firm, 11 %, 1.00 | firm / firm | firm, 12 % | 11 / 12 % | 5 / 3 % | 1.04 | firm / firm | firm / firm / will not | firm |
| beeton-doyley-trefoil-3 | disagreement | firm, 37 %, 0.97 | firm / firm | firm, 48 % | 1 / 14 % | 3 / 0 % | 1.87 | firm / firm | firm / firm / will not | firm |
| caulfeild-wool-aster-12 | disagreement | flat, 5 %, 0.85 | flat / flat | flat, 2 % | 2 / 0 % | **34** / 3 % | 1.06 | flat / flat | flat / flat / flat | flat |
| clark-button-5 | disagreement | flat, 0 %, 0.85 | flat / flat | flat, 0 % | 0 / 0 % | 0 / 8 % | 1.82 | flat / flat | flat / flat / flat | flat |
| corticelli-1919-wedge-wheel-8 | disagreement | flat, 3 %, 0.73 | flat / flat | flat, 3 % | 3 / 4 % | 3 / 2 % | 2.36 | flat / flat | will not / will not / firm | flat |
| hnm-1915-pinwheel-centrepiece-8 | disagreement | flat, 9 % (reduced run) | not run | see section 7 | | | | not run | not run | not run |
| irish-rosette-6 | disagreement | firm, 18 %, 1.00 | firm / firm | firm, 13 % | 0 / 13 % | 2 / 0 % | 1.66 | firm / firm | firm / firm / firm | firm |
| mee-doily-block-wheel-9 | disagreement | flat, 3 %, 0.76 | flat / flat | flat, 7 % | 7 / 1 % | **44** / 1 % | 5.78 | flat / flat | firm / firm / flat | flat |
| mee-doily-wedge-wheel-6 | disagreement | flat, 2 %, 0.85 | flat / flat | flat, 3 % | 3 / 4 % | 11 / 1 % | 2.47 | flat / flat | flat / flat / flat | flat |
| riego-medieval-rose-6 | disagreement | flat, 1 %, 0.81 | flat / flat | flat, 9 % | 9 / 0 % | 4 / 5 % | 2.49 | flat / flat | flat / flat / flat | flat |
| riego-vine-leaf-3 | disagreement | firm, 11 %, 0.57 | flat / flat | flat, 6 % | 6 / 0 % | **27** / 3 % | 5.62 | will not / flat | flat / will not / flat | will not |
| rundall-point-medallion-8 | disagreement | flat, 0 %, 0.82 | flat / flat | flat, 2 % | 2 / 5 % | 5 / 2 % | 4.67 | flat / flat | flat / flat / flat | flat |
| white-cosy-rosette-8 | disagreement, asked | flat, 0 %, 0.83 | flat / flat | flat, 0 % | 0 / 0 % | 0 / 3 % | 1.30 | flat / flat | flat / flat / flat | flat |
| white-fringe-wheel-20 | disagreement | firm, 20 %, 0.95 | firm / firm | firm, 16 % | 0 / 16 % | 6 / 4 % | 1.94 | firm / firm | firm / will not / firm | firm |
| teaching-cup-basket | will not | will not, 61 %, 0.85 | will not / will not | will not, 70 % | 70 / 5 % | 6 / 15 % | 1.76 | will not / will not | will not ×3 | will not |
| teaching-ruffle-shell-doily | will not | will not, 4 %, 1.03 | will not / will not | will not, 2 % | 2 / 4 % | 2 / 6 % | 0.93 | will not / firm | will not / firm / firm | will not |
| beeton-doyley-rosette-11 | firm | firm, 11 %, 0.96 | flat / flat | flat, 2 % | 2 / 7 % | 2 / 1 % | 1.41 | flat / flat | flat ×3 | flat |
| dillmont-hexagon-6 | will not | will not, 21 %, 1.20 | firm / will not | will not, 20 % | 9 / 10 % | 11 / 1 % | 1.05 | will not / will not | firm / firm / will not | will not |
| lambert-star-bottom-7 | firm | firm, 11 %, 1.03 | firm / firm | flat, 9 % | 9 / 10 % | 5 / 6 % | 7.84 | flat / flat | firm / will not / will not | flat |
| orr-1915-star-doily-10 | will not | will not, 1 %, 0.55 | will not / will not | will not, 0 % | 0 / 7 % | 5 / 0 % | 1.31 | flat / will not | flat ×3 | will not |
| priscilla-gap-shell-rosette-6 | will not, asked | will not, 40 %, 1.13 | will not / will not | will not, 25 % | 16 / 0 % | 11 / 0 % | 1.13 | will not / will not | will not ×3 | will not |
| priscilla-tatting-ball | will not | will not, 643 %, 0.85 | will not / will not | will not, 643 % | 643 / 14 % | 26 / 18 % | 1.24 | will not ×2 | will not ×3 | will not |
| priscilla-tatting-butterfly-body | will not | will not, 284 %, 0.84 | will not / will not | will not, 281 % | 281 / 11 % | 60 / 53 % | 1.54 | will not ×2 | will not ×3 | will not |
| priscilla-tatting-ornament | will not | will not, 842 %, 0.85 | will not / will not | will not, 842 % | 842 / 9 % | 46 / 27 % | 1.33 | will not ×2 | will not ×3 | will not |
| **hyperbolic_plane** (fixture) | asked | will not, 89 %, 1.28 | will not / will not | will not, 20 % | 19 / 10 % | **22** / 0 % | 1.37 | will not ×2 | will not ×3 | will not |

**The 15 disagreement pieces.** Pins in every round (taut, k = 1) change the verdict of 1 of the 14 that
were run: riego-vine-leaf-3, firm → flat, with 27 % wale stretch. The other 13 keep their edge-only
verdict. So interior pinning does not reconcile the blocked view with the count rule. Rule neutral
changes more of them, in both directions (corticelli-wedge-wheel-8, mee-block-wheel-9,
white-fringe-wheel-20, and others in the table).

**white-cosy-rosette-8** blocks flat under everything except neutral k = 1, which still reads flat. It
needs 0 to 1 % stretch, and its greedy rings sit 1 to 8 % (0.2 to 0.4 mm) outside its edge-only
blocked radii.

**priscilla-gap-shell-rosette-6** will not block flat under every configuration. Pins in every round
lower its needed stretch from 40 % to 25 %, and its third round is then 16 % stretched along the course.

**hyperbolic_plane** never blocks flat, under every configuration in both tables and under the joint
solve. But interior pins take its needed stretch down to 20 % (t2 exactly), with 22 % wale stretch. The
test file records that rule neutral with fixed rings gives "firm pinning" with wale stretch above
20 %.
- **That is the finding:** with interior pins the course-only verdict is close to calling a hyperbolic
  plane pinnable, because the pins move its excess into the wales.
- If interior pins are ever offered, the verdict must judge wale strain (or the energy) as well.

## 5. Results: C (greedy against joint) and F (radius profile)

**C.** Joint solves converged on 64 of 85 pieces. On those:
- the median largest |λ_joint − λ_greedy| is 0.073 and the 90th percentile 0.19;
- 8 are within 0.02 and 23 within 0.05.

| piece | rings | max abs(Δλ) | median | edge λ greedy / joint | Φ greedy → joint | worst ring pull at greedy end / f_taut | converged |
|---|---:|---:|---:|---|---|---:|---|
| spiral-sc-mat-fan-edge | 10 | 0.041 | 0.021 | 0.973 / 0.947 | −20.5 → −22.1 | 18 | yes |
| sunburst-dtr-doily-20 | 8 | 0.069 | 0.033 | 0.936 / 0.960 | −45.4 → −46.0 | 6 | no |
| beeton-doyley-mesh-wheel-8 | 7 | 0.292 | 0.102 | 0.877 / 0.957 | 10.0 → 5.4 | 114 | yes |
| beeton-doyley-rosette-8 | 12 | 0.069 | 0.013 | 0.802 / 0.809 | −5.0 → −5.7 | 17 | yes |
| beeton-doyley-star-16 | 10 | 0.319 | 0.041 | 0.776 / 0.767 | 14.6 → 11.3 | 81 | yes |
| lambert-star-bottom-7 | 21 | 0.313 | 0.075 | 0.894 / 0.949 | 59.0 → 37.3 | 19 | yes |
| priscilla-gap-shell-rosette-6 | 4 | 0.079 | 0.024 | 0.901 / 0.822 | 22.0 → 19.7 | 37 | yes |
| white-cosy-rosette-8 | 4 | 0.013 | 0.005 | 0.833 / 0.827 | −5.02 → −5.02 | 3 | yes |
| white-fringe-wheel-20 | 7 | 0.315 | 0.106 | 0.905 / 0.969 | −2.7 → −5.9 | 33 | yes |
| wheel-mesh-centrepiece-8 | 15 | 0.206 | 0.068 | 0.869 / 0.946 | −75.3 → −83.2 | 11 | no |
| flat_sc_circle | 8 | 0.028 | 0.013 | 0.986 / 0.988 | −0.68 → −0.91 | 18 | yes |
| flat_dc_circle | 5 | 0.055 | 0.011 | 0.993 / 0.996 | −9.5 → −9.8 | 11 | yes |
| simple_doily | 6 | 0.009 | 0.004 | 0.968 / 0.965 | −11.1 → −11.1 | 1 | yes |
| hyperbolic_plane | 6 | 0.090 | 0.045 | 1.055 / 1.071 | 41.0 → 39.4 | 28 | yes |

**Greedy is close on solid pieces and not on lace.**
- The last column is the reason. Once the outer rounds are added, the greedy rings are pulled on far
  harder than taut: the median worst ring pulls at 13.7 f_taut.
- A round pinned "just taut" with nothing outside it is not taut-but-relaxed once the rest of the piece
  hangs on it. Greedy order cannot know what is coming.
- Greedy is also path dependent. With every trial λ starting cold instead of warm, the largest |Δλ| per
  piece has median 0.009, 90th percentile 0.093 and maximum 0.19 (beeton-doyley-cone-star-7). It
  exceeds 0.05 on 20 pieces, and 7 verdicts change.

**F. Radius profiles.** Mean stitch-top radius per round, in mm (figure `-profiles.jpg`). The columns:
- **ρ drawn**: the reference embedding's radius (flatness E2).
- **ρ fit**: the v0.4.1 fit radius (docs/flatness_radius_note.md).
- **r hand-on**: the flatness hand-on radius.
- **greedy ring**: λ_r ρ_r.
- **B blocked**: the shown state with pins in every round.
- **edge-only blocked**: today's blocked state.

sunburst-dtr-doily-20 (solid):

| round | ρ drawn | ρ fit | r hand-on | greedy λ | greedy ring | B blocked | joint | edge-only blocked |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| 1 | 7.6 | 7.6 | 7.6 | 0.951 | 7.6 | 7.6 | 7.9 | 7.7 |
| 2 | 14.4 | 14.4 | 15.7 | 0.995 | 14.3 | 14.4 | 15.0 | 14.5 |
| 3 | 20.2 | 19.0 | 21.0 | 0.943 | 19.0 | 19.0 | 19.6 | 19.1 |
| 4 | 29.9 | 28.2 | 33.0 | 0.960 | 29.0 | 29.1 | 29.9 | 29.5 |
| 5 | 37.5 | 34.4 | 41.3 | 0.914 | 34.9 | 35.0 | 36.2 | 35.8 |
| 6 | 43.6 | 40.7 | 48.2 | 0.935 | 40.9 | 41.1 | 42.7 | 42.5 |
| 7 | 52.0 | 47.6 | 54.0 | 0.945 | 48.2 | 48.9 | 50.5 | 50.3 |
| 8 | 58.2 | 52.8 | 59.8 | 0.936 | 54.6 | 54.6 | 56.1 | 56.1 |

beeton-doyley-mesh-wheel-8 (lace):

| round | ρ drawn | ρ fit | r hand-on | greedy λ | greedy ring | B blocked | joint | edge-only blocked |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| 1 | 4.4 | 4.4 | 12.0 | 0.852 | 3.8 | 3.7 | 3.8 | 4.7 |
| 2 | 16.5 | 11.6 | 17.2 | 0.799 | 12.3 | 12.3 | 12.9 | 13.2 |
| 3 | 21.8 | 17.0 | 23.5 | 0.696 | 13.9 | 16.5 | 18.4 | 19.0 |
| 4 | 25.8 | 22.1 | 25.8 | 0.732 | 15.7 | 19.1 | 23.4 | 23.7 |
| 5 | 28.1 | 24.4 | 32.2 | 0.783 | 19.8 | 19.8 | 24.4 | 25.8 |
| 6 | 34.5 | 30.8 | 38.5 | 0.838 | 26.1 | 25.8 | 30.1 | 32.4 |
| 7 | 40.8 | 37.2 | 44.6 | 0.877 | 33.6 | 33.2 | 37.4 | 39.5 |

white-cosy-rosette-8 (solid centre, loop edge):

| round | ρ drawn | ρ fit | r hand-on | greedy λ | greedy ring | B blocked | joint | edge-only blocked |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| 1 | 5.4 | 4.6 | 5.4 | 0.745 | 4.0 | 4.0 | 4.0 | 3.7 |
| 2 | 8.8 | 8.0 | 12.6 | 0.877 | 7.8 | 7.8 | 7.8 | 7.5 |
| 3 | 16.0 | 11.7 | 19.0 | 1.005 | 13.8 | 13.9 | 13.9 | 13.4 |
| 4 | 22.4 | 15.1 | 28.7 | 0.833 | 17.2 | 17.2 | 17.2 | 17.0 |

**Reading the profiles.**
- **Solid pieces.** The greedy rings, the joint rings and today's edge-only blocked radii agree within
  about 4 %. The one exception is cosy round 1, which differs by 8 % (0.3 mm). The rings mostly sit
  between the v0.4.1 fit ρ and the drawn ρ, and the hand-on r is the largest. A template built from B would therefore add nothing over the edge-only blocked state that
  the blocked view already computes.
- **Lace.** The greedy ring radii on mesh-wheel-8 sit up to a third inside the edge-only blocked state
  (round 4: 15.7 mm against 23.7 mm) and inside the joint solution.
  - Rounds 3 and 4 are pinned at only 8 points each, and their stitches bow out between the pins. Their
    mean radius in the B blocked state is 2.6 to 3.4 mm outside the ring.
  - Round 4 stops at the bracket minimum.
  - Rings like these would pin a lace piece small and squeezed. They also change with the solver's
    start (C).
  - **No usable B profile for lace.**

## 6. Checks done (results that surprised me)

1. **The solver stalls, and the first run was discarded.**
   - The first corpus run showed, for example, petal-rosette-6 "blocks flat" at an energy of 319.
   - That traced to L-BFGS stopping at iteration 0 ("ABNORMAL") near the order term's singular point.
     This also happens in the existing solver: base is unconverged on 9 of 92 shown states.
   - I added the retry described in section 2, discarded every v1 result and reran everything. The
     retry rescues 72 to 74 % of the failed solves (table in section 2).
2. **A greedy artifact (fixed).**
   - The first greedy search copied `block_flat`'s shortcut: if the pins are already taut at s_min, take
     s_min. A round drawn inside the ring pinned before it is folded, and its pins read "taut" at any
     size, so the flat sc circle came out "firm pinning".
   - The search now always bisects from λ = 1. With template mode, the edge search is no longer fooled
     by folds the inner pins themselves made.
   - After the fix, the flat discs and simple_doily block flat under every taut setting (fixtures line
     of the report).
3. **Path dependence.** The wheel-mesh greedy λ differed by up to 0.18 between runs with different
   trial order. That is why the cold-trial variant exists. It is reported as a sensitivity (C), not
   hidden.
4. **Energy rising under unpinned B by 12.8×** (hexagon-motif-6).
   - Both states are converged and the move is 1.8 w. The absolute energies are small (0.26 → 3.4).
   - I report it as a different local minimum. I did not inspect which part of the piece holds the
     extra energy, and I did not try to prove it is not a stall in disguise beyond the converged flag.
5. **Parity with the app.**
   - The app's `blockFlat`, run on the same compiled graphs, reproduces the report's 72 / 7 / 9 verdicts
     and its 15 disagreements.
   - The lab base matches the app on 84 of 85. vintage-riego-vine-leaf-3 differs: the app says will not,
     the lab says firm, with s = 0.57, the cold state unconverged, and A and B moving it both ways.
   - This piece's verdict is fragile in both implementations, and none of its B results should be
     trusted.

## 7. Limits

- **The model has no friction, no setting and no fibre memory.** "Leave the pins in" is modelled as a
  boundary condition. What happens after unpinning is modelled as an elastic relaxation (unpinned B),
  not as a set fabric. A real blocked piece keeps some of its pinned shape; this model cannot say how
  much.
- **No real piece has been measured.** Agreement or disagreement with the count rule says nothing about
  which is right.
- **The ring rules are this experiment's definitions.** taut, neutral, the bracket, k, template or fixed:
  none comes from a blocker. The verdict changes with each choice; see the B table.
- **Pins are on a circle about the centre.** B only applies to the 78 circular corpus pieces.
- **The largest pieces are only partly run.** They got the base verdict and B taut k = 1:
  - priscilla-plate-doily-15: flat, 1 % → flat, 4 %, with 11 % wale stretch and 4 % inner compression.
  - priscilla-star-mesh-doily-5: flat, 5 % → **firm**, 15 %, with 12 % wale stretch and 8 % inner
    compression. That is one more change in the less-flat direction.
  - hnm-1915-pinwheel-centrepiece-8: base flat, 9 %. Its B run (43 rounds) ended without writing a
    result, and it was not retried, so its B verdict is unknown.

  A, B k = 2 and 3, neutral, cold trials and joint were not run on these three pieces, and they are
  not in the tables above.
- **The joint solve did not converge on 21 of 85.** C uses the 64 that did.

## 8. Recommendation

**Adopt nothing.**

- **Staged solve as the default solver: no.**
  - It does not change verdicts once the start is controlled for (frozen: 0 of 85).
  - Its "absent" form converges worse (14 unconverged against 8).
  - It is slower: one solve per round before the final one.
- **"Pin every round" as a second verdict: no.**
  - It mostly makes verdicts less flat, so it would not answer the hope behind the question.
  - It is sensitive to every arbitrary choice in it (rule, k, template or fixed, trial start).
  - Above all, it hides fullness as radial stretch that the verdict does not judge. Offering it would
    let a hyperbolic plane come within a threshold of "firm pinning".
- **Radius profile in the blocking template: not from B.**
  - On solid pieces B's rings equal today's edge-only blocked radii within a few %.
  - On lace B's rings are wrong (too small, path dependent).
  - If the template wants concentric guide rings, the edge-only blocked state's per-round mean radius
    is the better source, and it is already computed.

**What to tell the owner.** In this model the order of pinning makes no difference, and pinning every
round pins in extra tension rather than spreading it out. If a piece has a full round, inner pins
just push the fullness into the radial direction. That is a model result, not a measured one.

**Entries I would add (not made; `docs/issues.md` and `docs/decisions.md` left untouched).**
- *issues.md*: "Blocked verdict judges course strain only. Wale (radial) stretch is unjudged.
  Harmless with edge pins (0 corpus pieces above 20 %), but any interior-pin feature would hide fullness
  there. See blocking_inside_out_2026-12-09 §4."
- *issues.md*: "L-BFGS in `blocking.solve_pinned` stops at iteration 0 (ABNORMAL line search) on about
  4 % of solves, near the fan-order singularity. Base shown state is unconverged on 9 of 92. A
  retry-without-order-term rescues about 70 %. Consider adopting it in `solve_pinned` (would move
  verdicts: check blocking_refs)."
- *issues.md*: "riego-vine-leaf-3: lab and app blocked verdicts differ (firm against will not). The
  solve is unconverged at s = 0.57."
- *decisions.md*: "2026-12-09: interior-out pinning examined (staged order; pins in every k-th round;
  joint ring radii). Not adopted: order has no effect in an elastic model; interior pins make verdicts
  less flat and hide fullness radially. The blocking template's guide rings, if any, come from the
  edge-only blocked state."

## 9. Reproduce

```
cd lab
uv run python -m crolab.bendproto_export --out <cache>             # compiles data/corpus/*.cro via the app
uv run python -m crolab.insideout_corpus --cache <cache> --procs 4 --max-nodes 2700 --parts A,Bt,Bn,Btc
uv run python -m crolab.insideout_corpus --cache <cache> --procs 3 --min-nodes 2701 --parts A0,Bt1
uv run python -m crolab.insideout_report --cache <cache> --app <appblock.json> --fig-dir ../docs/feedback
uv run pytest -q tests/test_insideout.py tests/test_blocking.py
```

The full run took several hours at 4 processes. `<appblock.json>` holds the app's `blockFlat` verdicts.
It is optional; without it the parity line is skipped.
