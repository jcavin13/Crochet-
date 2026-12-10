# Blocked-view solver convergence (2026-12-10)

Issues P18, P19 and P21. Follows docs/blocking_inside_out_2026-12-09.md §6–7 and
docs/sliding_transfer_experiment_2026-12-09.md §3.

**In short.**

- The blocked solve stalled because of the fan-order energy. Its turn θ is measured about the
  midpoint m of a pair's two bases. Nothing stops a stitch top from reaching m: stitch springs pull
  only, and with two different bases m is just a point between them. As a top crosses m, θ flips by
  π, so the energy jumps by up to ½·k·(s·ρ)²·π². Near m its gradient grows as 1/|u|.
- The energy now fades out over the last half of the drawn reach before m. It is C¹ there, and
  unchanged wherever both tops are at least ½·s·ρ from m.
- A second, smaller stall came from the steep wall past the forward cap θc. A longer line search
  (50 evaluations instead of 20) clears it, and leaves every solve that never needed more than 20
  evaluations bit-for-bit as it was.
- Results over 124 pieces (lab and app):
  - Unconverged shown states: 10 → 0.
  - Unconverged solves: 79 → 1 of about 900 in the lab, 85 → 1 in the app. The one left is not a
    shown state.
  - Three verdicts change, the same three in lab and app. All three come from pieces whose solves
    did not converge before.
  - The lab and the app now agree on all 124 verdicts. Before, they differed on the vine leaf.
- The retry used in the experiments was implemented, measured and then removed: it never triggered.
- The slow app test went from 73.9 s to 45.7 s with bit-identical results.

## 1. Root cause (ran)

The old formulation, `crolab.blocking.order_energy` and `blockflat.ts orderEnergy` (pre-fix
references: lab/src/crolab/blocking.py:406–445 and app/src/core/sim/blockflat.ts:264–292 at
ddb2d85):

```
u = a − m, v = b − m, m = (p + q)/2
θ = atan2(σ (u × v), u · v)
E = ½ k (sρ)² θ²                              θ < 0      (turned back)
  = ½ k (sρ)² π² ((θ − θc)/(π − θc))²         θ > θc     (past the forward cap)
  = 0                                          otherwise
∂E/∂u = (dE/dθ) σ (u_y, −u_x)/|u|²            (blocking.py:437; blockflat.ts:284)
```

- The gradient carries 1/|u|. The only guard was `u2 >= 1e-24` (blocking.py:433, blockflat.ts:281):
  below it the gradient was dropped while the energy was still counted.
- θ is undefined at u = 0 and changes by about π across it. The energy is therefore discontinuous
  wherever a top passes through m.
- Figure 1 shows the energy along a path through m. The before curve has a sigmoid of width about
  the miss distance. It becomes a jump as the path goes through m.

![The order energy along a path through its pivot, before and after](feedback/2026-12-10-solver-fade.jpg)

*Figure 1. One pair, b's top fixed at (1, 0), both bases at m = (0, 0). a's top moves along a
horizontal line 0.05 ρ (left panel) and 0.001 ρ (right panel) from m.*

**Reproduced on the worst pieces** (scratch diagnostics, numbers from the runs):

- vintage-beeton-doyley-rosette-6, s = 0.589:
  - Stalled at iteration 60, |g| = 25 f_taut.
  - Along the descent direction the order energy follows its linear prediction to a step of 1e-9,
    then jumps by +86 at a step of 1e-5 (prediction −2e-6).
  - Pair 222 sat at θ = 2.912 against θc = 2.913, its b-arm 5.7e-6 ρ long.
- vintage-riego-vine-leaf-3: all 8 of its solves stalled ("ABNORMAL"). The pairs involved had arms of
  3e-7 to 8e-6 ρ and θ at or near θc = 3π/4.
- In every inspected stall the culprit pair had p ≠ q, so m lay between two different bases. Most
  sat at the forward cap with a tiny arm.

**The second, smaller cause.**

- vintage-riego-medieval-rose-6 still stalled with the fade. Its pair 91 has a drawn turn of 156°,
  so θc = 2.930 and π − θc = 0.21. Past θc the energy's curvature is π²/(π − θc)² ≈ 220 times the
  turned-back curvature.
- A restart from the stalled point failed again at iteration 0, with 20 line-search evaluations.
- With 50 evaluations it converged: in 5535 iterations from the start, or 5006 from the stalled point.
- With 200 evaluations it gave exactly the same result, so 50 was enough.
- This is a steep wall, not a singularity. I left the cap's formulation alone, as it carries physics
  on converged pieces (§6).

**Failing tests written first:**

- `lab/tests/test_blocking.py::test_order_energy_is_c1_at_its_pivot`
- `test_blocked_solve_of_a_fan_rosette_converges` (vintage_rosette_8, s = 1: before, a line-search
  stop at iteration 64, largest gradient 13 f_taut).

Both fail on the ddb2d85 energy (ran). The TypeScript twin is in `audit.test.ts`.

## 2. The fix (formulas)

```
E_pair = f(θ) · ψ(|u|/δ) · ψ(|v|/δ),   δ = ORDER_FADE · s · ρ,  ORDER_FADE = 0.5
ψ(t) = 3t² − 2t³  (t < 1),   ψ = 1  (t ≥ 1)
f(θ) = the 2026-12-08 energy above (turned back / past the cap / 0)
∂E/∂u = ψ_u ψ_v f'(θ) ∂θ/∂u + f(θ) ψ'_u ψ_v u/|u|,  ψ'(r) = 6t(1 − t)/δ
```

- **Where it is the same.** It equals the old energy wherever both arms are at least δ long, so the
  minimum is the same there.
- **At m.** As a top approaches m the energy goes to 0 with zero gradient. The force on the top stays
  below a few k·s·ρ.
- **Smoothness.** The energy is C¹ everywhere except the continuous ridge at θ = ±π, which is
  unchanged.
- **Why half.** δ = ½·s·ρ was picked as "half the drawn reach". It was not tuned to the corpus.
  - Before choosing it I also ran 0.1 and 0.25 on the 11 trouble pieces. Smaller δ left stalls and
    iteration-cap failures: rosette-6 still had 5 failed solves at 0.1 and 3 at 0.25, against 1 at
    0.5.
  - At 0.5 the 2026-12-08 energy is untouched on every converged shown state I checked (§6).
- **Line search.** The blocked solve allows 50 evaluations per line search: scipy `maxls`
  (`LINE_SEARCH_MAX`, blocking.py:624, 672) and `Lbfgs` `maxLs` (blockflat.ts:75, lbfgs.ts).
  - L-BFGS-B, and its TS port, only use evaluations 21 and up where 20 would have failed.
  - So every solve whose line searches end within 20 evaluations is unchanged, bit for bit.
- **No threshold changed.** spec/sim_config.json is untouched. spec/physics.md §7.3 now states the
  fade, the line-search cap and the convergence report.
- **The retry.** It was implemented as "without the order term, then with it; keep it if converged
  or lower", as in insideout. After the fade and the longer line search it triggered on 0 of 893
  solves, in the lab and in the app.
  - Per the brief ("only as a fallback if still needed") I removed it.
  - Results are identical by construction, because the retry ran only after a failed line search.

**Convergence report.**

- Lab: `block_flat(...)["convergence"]` (blocking.py:1295) and `["solve_reports"]`.
- App: `FlatBlockResult.convergence`, which is passed on to the viewer's `FlatBlockSummary`.
- It holds:
  - the shown solve's success flag (within 10 × gtol counts);
  - its final largest gradient component over the free coordinates, divided by
    f_taut = k_course × chain stiffness × taut_strain (0.007 here);
  - its iterations and its status (converged / line search / iteration cap);
  - the number of solves in the search, and how many of them converged.
- The blocked view shows "— the solve did not settle; treat this verdict as uncertain" beside the
  verdict when the shown solve did not converge (`features/sim/BlockVerdict.tsx`, used by the 3D
  page's Blocking card). The built-in readout of `SimView` shows the same note.

## 3. Convergence before / after (ran)

Pieces:

- 88 corpus pieces, compiled by the app via `crolab.bendproto_export`;
- 7 canonical fixtures;
- 29 further blocking-reference sources.

That is 124 in all. Lab: `python -m crolab.solver_convergence`. App: `npx tsx
scripts/blocking-convergence.ts`. Raw lines are in `lab/reports/solver_convergence/*.jsonl`.

| run | pieces | shown solve unconverged | pieces with any unconverged solve | solves | solves unconverged | stopped at iteration 0 | grad/f_taut of converged shown solves, median / max | `disagrees` flagged | total time (min, 2 processes) |
|---|---:|---:|---:|---:|---:|---:|---|---:|---:|
| lab before | 124 | 10 | 17 | 905 | 79 | 24 | 0.0013 / 0.0014 | 15 | 22.3 |
| lab, fade only (line search 20) | 124 | 1 | 2 | 893 | 2 | 0 | 0.0013 / 0.0014 | 15 | 25.7 |
| lab after | 124 | 0 | 1 | 893 | 1 | 0 | 0.0013 / 0.0014 | 15 | 24.6 |
| app before | 124 | 10 | 16 | 912 | 85 | 27 | 0.0013 / 0.0014 | 16 | 9.4 |
| app after | 124 | 0 | 1 | 893 | 1 | 0 | 0.0013 / 0.0014 | 15 | 6.7 |

- **Before.** The 10 unconverged shown states are 9 distinct pieces plus the vintage_rosette_8
  reference copy of rosette-8. They ended at 1.2 to 6.3e6 f_taut in the lab, and 0.5 to 2.1e3 f_taut
  in the app.
- **After.** The one remaining unconverged solve is rosette-6's s_min solve (s = 0.589): iteration
  cap, 1.1 f_taut.
  - It is not shown, but it decides whether the pins are taut at s_min.
  - Its energy was still falling by rearrangement events at iteration 20000 (trace: 190 → 6.79), in
    a piece squeezed to 59 % of its drawn size.
- **Figure 2** shows every solve's final gradient.
  - "Above the line" counts solves past 10·gtol.
  - Before, one lab solve stopped on scipy's relative-decrease test with a gradient above the line.
    That is why the figure counts 80 against 79 unconverged.

![Final gradient of every blocked solve, before and after](feedback/2026-12-10-solver-convergence.jpg)

*Figure 2. Complementary cumulative share of solves, lab (left) and app (right), log–log axes.*

## 4. Verdicts that changed

The same three pieces change in the lab and in the app. Each one was unconverged before in every
solve that decided it.

| piece | lab before → after | app before → after | needed % (lab) | reason |
|---|---|---|---|---|
| vintage-beeton-doyley-rosette-11 | firm → flat | firm → flat | 10.8 → 7.5 | Before, 8 of 8 solves stalled. The shown state was a stalled one at s = 0.961, read 10.8 % "too full". Converged, the natural size is s = 0.858 and the piece needs 7.5 %, below t1. |
| vintage-priscilla-star-medallion-8 | flat → firm | flat → firm | 5.6 → 10.5 | Before, 7 of 8 solves stalled, the shown one at 6.3e6 f_taut. Converged, the shown state needs a 10.5 % stretch (reason "stretch"), 0.5 points over t1. A thin margin. |
| vintage-riego-vine-leaf-3 | firm → flat | will not → flat | 10.8 → 0.0 (app 64.1 → 0.0) | Before, every solve stalled in both, and lab and app disagreed (P19). Converged, the pins are taut at s = 1 (pull 68 f_taut) and still at the floor of the range, s_min × fit/drawn = 0.552 (pull 4.8 f_taut). The natural size is therefore the floor; compression there is 2.8 %, so it blocks flat with nothing to stretch. Its rounds 2–3 are only partly judged (loop length, taut chains), as the message says. |

**No verdict changed on a piece whose shown solve converged before**: 0 of 114 in the lab and 0
of 114 in the app. Three such pieces moved their needed stretch by more than 0.2 points. I checked
each one (ran `why` diagnostics on the before and after states):

- **vintage-rundall-fan-medallion-4** (flat; needed 0.8 → 2.2 %, s 0.826 → 0.814).
  - Neither shown state holds an active order pair inside the fade. Its order energy is identical
    under the old and the new form (4.6e-4 and 2.5e-4).
  - The bisection went another way at s = 0.876. That solve converged both times, to different local
    minima (1183 and 659 iterations), because the descent took another path.
  - This is a multistable piece, not changed physics at the minimum.
- **vintage-beeton-doyley-point-star-6** (flat; 0.8 → 0.7 %).
  - Before, two of its non-shown solves were unconverged (s = 0.85 at the iteration cap, s = 0.925
    stalled), and they steered the bisection.
  - The shown states hold active pairs inside the fade, at θ ≈ 0 or θ = θc exactly, with energy
    about 1e-5. The new form changes that energy by 2 %.
- **vintage-priscilla-gap-shell-rosette-6** (will not; 39.6 → 41.0 %).
  - Before, its natural-size bisection included a stalled solve (s = 0.807, 22 iterations). Now all
    of its solves converge.
  - Inside-fade active pairs as above; the energy changes by 0.4 %.

**Lab ↔ app.**

- The verdicts agree on all 124 pieces after the fix; before, 123.
- Needed agrees within the parity tolerance of the app tests (0.05 + 10 %) on all but one piece.
  vintage-riego-medieval-rose-6 needs 1.0 % in the lab and 8.8 % in the app, both "blocks flat".
  - The app converged at s = 0.811 in 552 iterations. The lab converged there only after its longer
    line search, in 5535 iterations, to a different minimum.
  - It is not a blocking reference, so no test compares it.

**The `disagrees` flag** (blocked verdict against the v0.4.4 count rule):

- Lab: 15 → 15, the same pieces.
- App: 16 → 15. The vine leaf was flagged when the app said "will not" with every judged round flat
  by the count rule; it now blocks flat.

**Sanity fixtures (ran, lab and app, before = after).**

| fixture | verdict and needed stretch |
|---|---|
| flat_sc_circle | blocks flat, 0.13 % |
| flat_dc_circle | blocks flat, 0.16 % |
| simple_doily | blocks flat |
| sc_cone | will not, cup, 46.5 % |
| sc_sphere | will not, cup, 1085 % |
| hyperbolic_plane | will not, ruffle (its wave), needed 88.5 % |

- The hyperbolic plane's needed stretch is 68.5 points above t2.
- P21's 0.6-point margin concerns the cold-start variant of the inside-out experiment, which this
  change does not touch and which I did not rerun.

**Reference files.**

- `python -m crolab.blocking_refs` rewrote one record: vintage_rosette_8, firm pinning as before,
  needed 0.109 → 0.110, s 1.0 → 0.922, now from a converged solve. `--check` passes.
- `export_network --check` passes, unchanged.
- One pinned verdict in the app tests changed:
  - `app/src/core/sim/blocked6.test.ts` (N22) pinned star-medallion-8 at "blocks flat". That reading
    came from a shown solve stopped by a failed line search.
  - It is now pinned at "firm pinning", the converged verdict (Rnd 3, 10 %). The test also requires
    the solve to converge, and that Rnd 4 is not the round that stretches, which is N22's own claim.
- Other pins:
  - In `blocking.test.ts`, rosette-11 and star-medallion-8 are in the "flat or firm" list and still
    pass.
  - rosette-6 stays "blocks flat".
  - The vine leaf is pinned nowhere.
- One pinned assertion was loosened, with its verdict kept: rosette-6's crossings in
  `blocking.test.ts` (N20).
  - The test asked that no round's course cross in more than half of fold_tol.
  - Before, the shown solve stopped after 1 iteration (13.7 f_taut), next to the chart layout, and
    crossed nothing.
  - Converged at s = 0.846 (lab) or 0.840 (app), Rnd 5 has 3 (lab) or 4 (app) of its 38 course
    segments crossing. That is 0.079 or 0.105, against the test's 0.10 and the verdict's own fold_tol
    of 0.20.
  - The test now requires the solve to converge. It keeps half fold_tol for every other round, and
    holds Rnd 5 to fold_tol.
- I checked whether the fade causes those crossings (ran, scratch diagnostic):
  - In the converged state, 21 of 224 order pairs are violated:
    - 9 have one top within 0.0015·s·ρ of m, turned back by 0.45 to 1.75 rad, all at fan boundaries
      of Rnd 4;
    - 2 more there have a top within 0.02·s·ρ, turned back by 0.04 rad;
    - the other 10 are turned back by at most 0.013 rad.
  - The faded order energy there is 5.7e-4. The unfaded form gives 133 at the same positions.
  - Reflecting the 9 tops closest to m through it (moves of at most 0.003·s·ρ) brings the unfaded
    energy to 16. The rest comes from 2 pairs whose reflected top lands past θc; a turn of the same
    size clears those. So the unfaded energy also costs about nothing within 0.003·s·ρ of this state.
  - The crossings are unchanged by those moves.
  - Conclusion: tops that collapse onto their pair's pivot are allowed by the 2026-12-08 turn-about-m
    form itself, and the fade only removes the jump. The Rnd 5 crossings belong to the converged state
    of that energy. A fade of 0.25 gives 4 of 38 too.
  - The real limit is the formulation: a turn about the midpoint of two bases does not resist a top
    reaching that midpoint (§6).

## 5. The slow test (ran)

`blocking.test.ts` "vintage-priscilla-plate-doily-15 blocks flat":

- **The fix leaves it untouched.** Its solves never enter the fade: iterations and verdict are
  identical.
- **Where the time went** (V8 CPU profile of one run):
  - 79 % in `Lbfgs.iterate`, the two-loop recursion: about 80 passes over vectors of about 22 000
    coordinates per iteration, memory-bound;
  - 14 % in `springEnergy`;
  - 3 % in the line search;
  - the rest in the blocked energy closure.
  - Iterations: 3776, 12573, 6786, 6480, 6426, 5256, 3744 and 3235 over its 8 solves. The s_min
    solve is the longest.
- **Made cheaper without changing a bit:**
  1. The two-loop recursion is fused. Each pass forms the dot product the next step needs, summed
     in the same order, and s'y, y'y are kept from when a pair is stored. Dropped pairs' arrays are
     reused instead of allocating two vectors per iteration.
  2. The blocked energy works in the plane. `springEnergy2` does the same x and y arithmetic with
     z = 0, since dz² adds an exact 0 to r². The contact energies use stride 2, and the closure uses
     typed index loops.
- **Checks.**
  - `scripts/blocking-hash.ts` gives the same fingerprints before and after: the exact bits of the
    shown positions, every solve's iterations, and the free grower's positions for three fixtures.
  - A full rerun of the 124 pieces in the app gave identical verdicts, needed, s and iteration
    counts on every piece.
- **Time.**
  - That test alone: **73.9 s → 45.7 s**.
  - All 124 pieces in the app, 2 processes: 604 s → 403 s.
- **Under load.** A shard run in parallel roughly doubles the time. The test still sits under its
  120 s timeout, but without a large margin.
- **What remains.**
  - The two-loop recursion's memory passes. They are bound by its sequential dot products, so
    reordering them would change the arithmetic.
  - The iteration count itself.
  - Making it cheaper still would change the result: a smaller L-BFGS memory, a looser gtol, or
    fewer bisection steps. I did not do that.

## 6. Limits

- **Physics changed only near the pivot.** The fade changes the energy where a violated pair has an
  arm shorter than ½·s·ρ.
  - On the three converged-before pieces of §4, such pairs sat at θ ≈ 0 or at θc, at about 1e-5
    energy.
  - On rosette-6 they hold tops collapsed onto their pivots, which the unfaded form also allows to
    within 0.003·s·ρ (§4).
  - I did not audit every piece's shown state for inside-fade active pairs.
- **An escape route.** Inside the fade a violated pair can lower its energy by bringing a top
  toward m. Before, it could cross m for free.
  - Converged states show this. rosette-6's shown state (s = 0.846) has 9 tops parked within
    0.0015·s·ρ of their pivots, at fan boundaries of Rnd 4.
  - The pivot formulation, not the fade, allows it (§4).
  - A formulation without a pivot, such as segment contact between neighbouring stitches, would
    close it. That is a physics change for the owner to decide.
- **The forward cap is still steep.** π − θc can be as small as 0.01. The longer line search copes
  on this corpus. A less steep, symmetric form ("distance to the in-order arc") would change active
  forward pairs on converged pieces, so I did not adopt it.
- **"Converged" means the shown solve.** The report also counts every solve of the search. One
  non-shown solve (rosette-6, s_min) is still unconverged and decides that piece's natural size.
- **Path dependence.** Converged solves can reach different local minima, as on rundall-4 and
  medieval-rose-6. The fix changes paths, and so can move needed by a point or two on multistable
  pieces.
- **Margins.**
  - star-medallion-8's "firm pinning" sits 0.5 points over t1.
  - The vine leaf's "blocks flat" rests on a natural size at the floor of the searched range
    (naturalBound "min").
  - Neither was calibrated: no swatch data exists.

## 7. Not run, or only read

- **Not rerun:**
  - the inside-out and sliding/transfer experiments, with their own retry wrappers;
  - `docs/sim_corpus_report.md` (`npm run sim:corpus`, whose blocking columns would move for the
    three pieces above);
  - P21's cold-start variant.
- **Read only:** the insideout/slide_transfer modules call `blocking.solve_pinned` through their own
  stand-ins. Those keep working, because block_flat passes the new `report` argument only to the
  real `solve_pinned`. Their tests ran green in `pytest`.
- **Not done:** no calibration, and no change to spec/sim_config.json, docs/issues.md or
  docs/decisions.md.

## Appendix: every piece

`needed` is the needed stretch in %. Each "converged" column pair gives the shown solve and all
solves of the search. "changed" marks a verdict change. Times are from the 2-process runs. App
"after" times are from the final code, after the §5 speed-up.

#### Lab: every corpus piece, fixture and blocking reference

| piece | set | verdict before | after | needed % before | after | shown converged before | after | all solves converged before | after | s before | after | time s before | after |
|---|---|---|---|---:|---:|---|---|---|---|---:|---:|---:|---:|
| blanket_border | ref | flat | flat | 0.5 | 0.5 | yes | yes | yes | yes | 1.005 | 1.005 | 0.2 | 0.2 |
| bobble-flower-coaster-6 | corpus | flat | flat | 1.9 | 1.9 | yes | yes | yes | yes | 0.916 | 0.916 | 1.6 | 1.7 |
| c2c_rect_6x3 | ref | flat | flat | 1.1 | 1.1 | yes | yes | yes | yes | 0.942 | 0.942 | 0.4 | 0.6 |
| chain_space_motif | fixture+ref | flat | flat | 0.0 | 0.0 | yes | yes | yes | yes | 1.038 | 1.038 | 0.4 | 0.5 |
| doily_spikes_8 | ref | firm | firm | 14.2 | 14.2 | yes | yes | yes | yes | 0.962 | 0.962 | 0.4 | 0.4 |
| edging_clover_rings | ref | flat | flat | 2.5 | 2.5 | yes | yes | yes | yes | 1.011 | 1.011 | 1.1 | 1.0 |
| edging_crosswise_fan | ref | flat | flat | 1.3 | 1.3 | yes | yes | yes | yes | 1.016 | 1.016 | 0.8 | 0.7 |
| edging_crosswise_fan2 | ref | firm | firm | 18.2 | 18.2 | yes | yes | yes | yes | 0.850 | 0.850 | 0.2 | 0.2 |
| edging_crosswise_fan2_gen2 | ref | flat | flat | 4.5 | 4.5 | yes | yes | yes | yes | 1.005 | 1.005 | 0.3 | 0.4 |
| edging_crosswise_frame | ref | flat | flat | 3.0 | 3.0 | yes | yes | yes | yes | 1.022 | 1.022 | 3.7 | 4.3 |
| edging_crosswise_picot_mesh | ref | flat | flat | 0.6 | 0.6 | yes | yes | yes | yes | 1.027 | 1.027 | 0.7 | 0.8 |
| edging_frame_filet_2 | ref | flat | flat | 7.5 | 7.5 | yes | yes | yes | yes | 0.960 | 0.960 | 0.8 | 0.7 |
| edging_frame_scallop | ref | flat | flat | 5.4 | 5.4 | yes | yes | yes | yes | 0.960 | 0.960 | 0.4 | 0.4 |
| edging_ring_band | ref | flat | flat | 1.9 | 1.9 | yes | yes | yes | yes | 1.016 | 1.016 | 0.6 | 0.6 |
| edging_ring_trim | ref | flat | flat | 3.3 | 3.3 | yes | yes | yes | yes | 1.033 | 1.033 | 0.5 | 0.5 |
| flat_dc_circle | fixture+ref | flat | flat | 0.2 | 0.2 | yes | yes | yes | yes | 0.998 | 0.998 | 0.2 | 0.3 |
| flat_sc_circle | fixture+ref | flat | flat | 0.1 | 0.1 | yes | yes | yes | yes | 1.005 | 1.005 | 0.1 | 0.1 |
| granny-square-motif | corpus | flat | flat | 1.2 | 1.2 | yes | yes | yes | yes | 1.016 | 1.016 | 2.3 | 2.6 |
| granny_octagon | ref | flat | flat | 0.8 | 0.8 | yes | yes | yes | yes | 1.071 | 1.071 | 0.8 | 1.0 |
| granny_square_3 | ref | flat | flat | 0.8 | 0.8 | yes | yes | yes | yes | 1.011 | 1.011 | 0.8 | 0.8 |
| hexagon-motif-6 | corpus | flat | flat | 1.6 | 1.6 | yes | yes | yes | yes | 1.011 | 1.011 | 2.1 | 1.5 |
| hyperbolic_plane | fixture+ref | will not | will not | 88.5 | 88.5 | yes | yes | yes | yes | 1.279 | 1.279 | 0.4 | 0.4 |
| mitred_square | ref | flat | flat | 0.2 | 0.2 | yes | yes | yes | yes | 1.000 | 1.000 | 0.2 | 0.2 |
| motif_leaf_square | ref | flat | flat | 2.2 | 2.2 | yes | yes | yes | yes | 0.920 | 0.920 | 5.6 | 5.3 |
| oval_mat | ref | flat | flat | 0.4 | 0.4 | yes | yes | yes | yes | 1.005 | 1.005 | 0.5 | 0.4 |
| petal-doily-12 | corpus | flat | flat | 0.4 | 0.4 | yes | yes | yes | yes | 0.846 | 0.846 | 21.8 | 17.7 |
| picot-coaster-24 | corpus | flat | flat | 0.6 | 0.6 | yes | yes | yes | yes | 0.934 | 0.934 | 0.1 | 0.1 |
| popcorn-ridge-mat-8 | corpus | flat | flat | 3.3 | 3.3 | yes | yes | yes | yes | 0.939 | 0.939 | 0.3 | 0.3 |
| puff-star-coaster-5 | corpus | flat | flat | 0.8 | 0.8 | yes | yes | yes | yes | 0.818 | 0.818 | 0.4 | 0.6 |
| rep-from-star-rosette-8 | corpus | flat | flat | 3.8 | 3.8 | yes | yes | yes | yes | 0.888 | 0.888 | 2.8 | 2.5 |
| sc_cone | fixture+ref | will not | will not | 46.5 | 46.5 | yes | yes | yes | yes | 0.850 | 0.850 | 0.0 | 0.1 |
| sc_sphere | fixture+ref | will not | will not | 1084.9 | 1084.9 | yes | yes | yes | yes | 0.850 | 0.850 | 0.2 | 0.2 |
| simple_doily | fixture+ref | flat | flat | 0.2 | 0.2 | yes | yes | yes | yes | 0.955 | 0.955 | 1.9 | 1.9 |
| snowflake_fern | ref | flat | flat | 0.0 | 0.0 | yes | yes | yes | yes | 1.033 | 1.033 | 1.3 | 1.4 |
| snowflake_framed_6 | ref | flat | flat | 0.0 | 0.0 | yes | yes | yes | yes | 0.929 | 0.929 | 0.7 | 0.7 |
| snowflake_lacy | ref | flat | flat | 0.0 | 0.0 | yes | yes | yes | yes | 1.022 | 1.022 | 1.3 | 1.1 |
| solid-centre-lace-border-24 | corpus | flat | flat | 0.6 | 0.6 | yes | yes | yes | yes | 0.912 | 0.912 | 15.0 | 14.0 |
| spiderweb-doily-10 | corpus | flat | flat | 0.3 | 0.3 | yes | yes | yes | yes | 0.890 | 0.890 | 33.7 | 25.8 |
| spiral-sc-mat-fan-edge | corpus | flat | flat | 0.3 | 0.3 | yes | yes | yes | yes | 0.956 | 0.956 | 1.5 | 1.5 |
| sunburst-dtr-doily-20 | corpus | flat | flat | 0.1 | 0.1 | yes | yes | yes | yes | 0.964 | 0.964 | 18.8 | 14.9 |
| teaching-cup-basket | corpus | will not | will not | 61.4 | 61.4 | yes | yes | yes | yes | 0.850 | 0.850 | 0.3 | 0.3 |
| teaching-ruffle-shell-doily | corpus | will not | will not | 3.8 | 3.8 | yes | yes | yes | yes | 1.027 | 1.027 | 0.7 | 0.8 |
| uk-terms-wheel-16 | corpus | flat | flat | 2.2 | 2.2 | yes | yes | yes | yes | 0.874 | 0.874 | 6.1 | 6.7 |
| vintage-beeton-antimacassar-circle-8 | corpus | flat | flat | 1.7 | 1.7 | yes | yes | yes | yes | 0.739 | 0.739 | 3.7 | 2.2 |
| vintage-beeton-clover-border | corpus | flat | flat | 1.0 | 1.0 | yes | yes | yes | yes | 1.049 | 1.049 | 3.3 | 3.8 |
| vintage-beeton-doyley-cone-star-7 | corpus | flat | flat | 0.7 | 0.7 | yes | yes | yes | yes | 0.881 | 0.881 | 3.1 | 3.6 |
| vintage-beeton-doyley-fan-rosette-6 | corpus | flat | flat | 0.1 | 0.1 | yes | yes | yes | yes | 1.011 | 1.011 | 0.8 | 0.9 |
| vintage-beeton-doyley-flower-4 | corpus | flat | flat | 1.6 | 1.0 | **no** | yes | **no** | yes | 0.634 | 0.607 | 0.7 | 0.7 |
| vintage-beeton-doyley-gap-wheel-28 | corpus | firm | firm | 30.0 | 30.0 | yes | yes | yes | yes | 0.898 | 0.898 | 10.0 | 10.7 |
| vintage-beeton-doyley-layered-rose-6 | corpus | flat | flat | 1.2 | 1.2 | yes | yes | **no** | yes | 0.930 | 0.930 | 107.6 | 37.1 |
| vintage-beeton-doyley-loop-rose-5 | corpus | flat | flat | 0.3 | 0.3 | yes | yes | yes | yes | 0.984 | 0.984 | 4.0 | 4.7 |
| vintage-beeton-doyley-mesh-wheel-8 | corpus | flat | flat | 1.0 | 1.0 | **no** | yes | **no** | yes | 1.000 | 1.000 | 1.6 | 25.5 |
| vintage-beeton-doyley-petal-5 | corpus | flat | flat | 4.7 | 4.7 | yes | yes | **no** | yes | 0.808 | 0.808 | 10.0 | 6.4 |
| vintage-beeton-doyley-petal-rosette-6 | corpus | flat | flat | 0.9 | 0.9 | yes | yes | yes | yes | 0.941 | 0.941 | 2.2 | 2.4 |
| vintage-beeton-doyley-picot-rosette-6 | corpus | flat | flat | 0.7 | 0.7 | yes | yes | yes | yes | 0.747 | 0.747 | 2.5 | 2.8 |
| vintage-beeton-doyley-point-star-6 | corpus | flat | flat | 0.8 | 0.7 | yes | yes | **no** | yes | 0.974 | 0.977 | 51.6 | 34.4 |
| vintage-beeton-doyley-rosette-11 | corpus | firm | flat **changed** | 10.8 | 7.5 | **no** | yes | **no** | yes | 0.961 | 0.858 | 0.4 | 16.5 |
| vintage-beeton-doyley-rosette-4 | corpus | flat | flat | 5.8 | 5.8 | yes | yes | yes | yes | 1.011 | 1.011 | 1.4 | 1.4 |
| vintage-beeton-doyley-rosette-6 | corpus | flat | flat | 0.1 | 1.2 | **no** | yes | **no** | **no** | 0.981 | 0.846 | 0.6 | 64.1 |
| vintage-beeton-doyley-rosette-8 | corpus | firm | firm | 10.9 | 11.0 | **no** | yes | **no** | yes | 1.000 | 0.922 | 1.2 | 75.7 |
| vintage-beeton-doyley-star-16 | corpus | flat | flat | 4.2 | 4.2 | yes | yes | yes | yes | 0.828 | 0.828 | 3.4 | 3.7 |
| vintage-beeton-doyley-star-petals-8 | corpus | flat | flat | 3.0 | 3.0 | yes | yes | yes | yes | 0.793 | 0.793 | 12.0 | 10.2 |
| vintage-beeton-doyley-trefoil-3 | corpus | firm | firm | 37.0 | 37.0 | yes | yes | yes | yes | 0.966 | 0.966 | 6.7 | 6.6 |
| vintage-beeton-doyley-wheel-10 | corpus | flat | flat | 1.6 | 1.6 | yes | yes | yes | yes | 0.853 | 0.853 | 0.9 | 0.9 |
| vintage-beeton-doyley-wheel-24 | corpus | flat | flat | 0.0 | 0.0 | yes | yes | yes | yes | 0.965 | 0.965 | 2.8 | 2.2 |
| vintage-beeton-point-rosette-11 | corpus | flat | flat | 0.0 | 0.0 | yes | yes | yes | yes | 0.728 | 0.728 | 0.5 | 0.5 |
| vintage-caulfeild-raised-rose-6 | corpus | flat | flat | 2.0 | 2.0 | yes | yes | yes | yes | 0.850 | 0.850 | 2.0 | 1.6 |
| vintage-caulfeild-raised-rose-8 | corpus | flat | flat | 2.0 | 2.0 | yes | yes | **no** | yes | 0.941 | 0.941 | 81.3 | 49.5 |
| vintage-caulfeild-wool-aster-12 | corpus | flat | flat | 5.4 | 5.4 | yes | yes | yes | yes | 0.850 | 0.850 | 0.4 | 0.5 |
| vintage-clark-button-5 | corpus | flat | flat | 0.0 | 0.0 | yes | yes | yes | yes | 0.850 | 0.850 | 0.1 | 0.1 |
| vintage-clark-coaster-doily-11 | corpus | flat | flat | 0.0 | 0.0 | yes | yes | yes | yes | 0.885 | 0.885 | 4.4 | 4.9 |
| vintage-clark-popcorn-belt | corpus | flat | flat | 0.6 | 0.6 | yes | yes | yes | yes | 1.005 | 1.005 | 0.4 | 0.3 |
| vintage-coats-1920-medallion-9 | corpus | flat | flat | 0.0 | 0.0 | yes | yes | yes | yes | 0.981 | 0.981 | 17.1 | 18.0 |
| vintage-corticelli-1919-oval-cover | corpus | flat | flat | 3.1 | 3.1 | yes | yes | yes | yes | 1.016 | 1.016 | 4.3 | 3.9 |
| vintage-corticelli-1919-wedge-wheel-8 | corpus | flat | flat | 2.6 | 2.6 | yes | yes | yes | yes | 0.729 | 0.729 | 11.8 | 12.0 |
| vintage-dillmont-cluster-stitch | corpus | flat | flat | 1.1 | 1.1 | yes | yes | yes | yes | 1.011 | 1.011 | 0.1 | 0.1 |
| vintage-dillmont-coloured-star-6 | corpus | flat | flat | 2.3 | 2.3 | yes | yes | yes | yes | 0.979 | 0.979 | 0.5 | 0.5 |
| vintage-dillmont-hexagon-6 | corpus | will not | will not | 20.6 | 20.6 | yes | yes | yes | yes | 1.200 | 1.200 | 1.4 | 1.3 |
| vintage-hnm-1915-pinwheel-centrepiece-8 | corpus | flat | flat | 8.6 | 8.6 | yes | yes | yes | yes | 0.865 | 0.865 | 84.1 | 84.0 |
| vintage-hnm-1916-rose-medallion-8 | corpus | flat | flat | 0.3 | 0.3 | yes | yes | yes | yes | 0.855 | 0.855 | 1.0 | 1.5 |
| vintage-irish-rosette-6 | corpus | firm | firm | 17.8 | 17.8 | yes | yes | yes | yes | 1.000 | 1.000 | 1.9 | 2.1 |
| vintage-kerzman-leaf-rosette-8 | corpus | flat | flat | 6.5 | 6.5 | yes | yes | yes | yes | 1.027 | 1.027 | 12.1 | 12.4 |
| vintage-kerzman-ridged-square-4 | corpus | flat | flat | 0.0 | 0.0 | yes | yes | yes | yes | 1.033 | 1.033 | 4.9 | 4.8 |
| vintage-kerzman-rosette-8 | corpus | flat | flat | 0.0 | 0.0 | yes | yes | yes | yes | 0.891 | 0.891 | 0.4 | 0.6 |
| vintage-kerzman-scallop-edging | corpus | flat | flat | 3.7 | 3.7 | yes | yes | yes | yes | 0.850 | 0.850 | 0.2 | 0.3 |
| vintage-kerzman-shell-stitch | corpus | flat | flat | 5.7 | 5.7 | yes | yes | yes | yes | 0.977 | 0.977 | 0.2 | 0.2 |
| vintage-kirchmaier-filet-insertion | corpus | flat | flat | 0.7 | 0.7 | yes | yes | yes | yes | 1.011 | 1.011 | 0.3 | 0.3 |
| vintage-lady-linked-ring-25 | corpus | flat | flat | 0.0 | 0.0 | yes | yes | yes | yes | 1.022 | 1.022 | 0.2 | 0.3 |
| vintage-lady-star-5 | corpus | flat | flat | 0.1 | 0.1 | yes | yes | yes | yes | 0.896 | 0.896 | 24.4 | 28.9 |
| vintage-lambert-star-bottom-7 | corpus | firm | firm | 10.7 | 10.7 | yes | yes | yes | yes | 1.033 | 1.033 | 1.7 | 1.6 |
| vintage-mee-doily-block-wheel-9 | corpus | flat | flat | 3.3 | 3.3 | yes | yes | yes | yes | 0.761 | 0.761 | 14.3 | 12.5 |
| vintage-mee-doily-column-wheel-10 | corpus | flat | flat | 2.4 | 2.4 | yes | yes | yes | yes | 0.791 | 0.791 | 7.4 | 7.3 |
| vintage-mee-doily-fan-wheel-8 | corpus | flat | flat | 1.4 | 1.4 | yes | yes | yes | yes | 0.830 | 0.830 | 10.6 | 8.3 |
| vintage-mee-doily-loop-wheel-10 | corpus | flat | flat | 0.9 | 0.9 | yes | yes | yes | yes | 0.699 | 0.699 | 70.1 | 54.4 |
| vintage-mee-doily-wedge-wheel-6 | corpus | flat | flat | 2.0 | 2.0 | yes | yes | yes | yes | 0.848 | 0.848 | 42.8 | 36.4 |
| vintage-orr-1915-star-doily-10 | corpus | will not | will not | 0.5 | 0.5 | yes | yes | yes | yes | 0.549 | 0.549 | 25.1 | 20.8 |
| vintage-priscilla-1912-layered-rose-6 | corpus | flat | flat | 1.5 | 1.5 | yes | yes | **no** | yes | 0.925 | 0.925 | 78.4 | 44.0 |
| vintage-priscilla-1914-fan-medallion-16 | corpus | flat | flat | 5.3 | 4.0 | **no** | yes | **no** | yes | 0.906 | 0.811 | 0.7 | 17.4 |
| vintage-priscilla-gap-shell-rosette-6 | corpus | will not | will not | 39.5 | 41.0 | yes | yes | **no** | yes | 1.131 | 1.138 | 11.4 | 5.2 |
| vintage-priscilla-irish-doily-16 | corpus | flat | flat | 3.8 | 3.8 | yes | yes | yes | yes | 0.801 | 0.801 | 75.0 | 75.4 |
| vintage-priscilla-pair-wheel-6 | corpus | flat | flat | 0.0 | 0.0 | yes | yes | yes | yes | 0.991 | 0.991 | 3.5 | 3.7 |
| vintage-priscilla-plate-doily-15 | corpus | flat | flat | 0.7 | 0.7 | yes | yes | yes | yes | 0.847 | 0.847 | 122.7 | 127.5 |
| vintage-priscilla-star-medallion-8 | corpus | flat | firm **changed** | 5.6 | 10.5 | **no** | yes | **no** | yes | 0.873 | 0.889 | 8.6 | 78.2 |
| vintage-priscilla-star-mesh-doily-5 | corpus | flat | flat | 4.9 | 4.9 | yes | yes | yes | yes | 0.823 | 0.823 | 106.7 | 109.3 |
| vintage-priscilla-tatting-ball | corpus | will not | will not | 642.8 | 642.8 | yes | yes | yes | yes | 0.850 | 0.850 | 0.1 | 0.1 |
| vintage-priscilla-tatting-butterfly-body | corpus | will not | will not | 284.2 | 284.2 | yes | yes | yes | yes | 0.838 | 0.838 | 0.1 | 0.1 |
| vintage-priscilla-tatting-ornament | corpus | will not | will not | 841.8 | 841.8 | yes | yes | yes | yes | 0.850 | 0.850 | 0.1 | 0.1 |
| vintage-riego-medieval-rose-6 | corpus | flat | flat | 0.8 | 1.0 | **no** | yes | **no** | yes | 0.811 | 0.811 | 0.9 | 6.4 |
| vintage-riego-vine-leaf-3 | corpus | firm | flat **changed** | 10.8 | 0.0 | **no** | yes | **no** | yes | 0.566 | 0.552 | 0.6 | 4.9 |
| vintage-rundall-fan-medallion-4 | corpus | flat | flat | 0.8 | 2.2 | yes | yes | yes | yes | 0.826 | 0.814 | 3.0 | 3.5 |
| vintage-rundall-point-medallion-8 | corpus | flat | flat | 0.1 | 0.1 | yes | yes | yes | yes | 0.815 | 0.815 | 3.9 | 4.3 |
| vintage-white-cosy-rosette-8 | corpus | flat | flat | 0.0 | 0.0 | yes | yes | yes | yes | 0.827 | 0.827 | 1.7 | 1.6 |
| vintage-white-fringe-wheel-20 | corpus | firm | firm | 20.4 | 20.4 | yes | yes | **no** | yes | 0.947 | 0.947 | 10.5 | 13.1 |
| vintage-white-mat-leaves-8 | corpus | flat | flat | 0.9 | 0.9 | yes | yes | yes | yes | 0.746 | 0.746 | 27.3 | 22.6 |
| vintage-white-wheel-12 | corpus | flat | flat | 0.0 | 0.0 | yes | yes | yes | yes | 0.848 | 0.848 | 7.1 | 6.3 |
| vintage_cone_star_7 | ref | flat | flat | 0.7 | 0.7 | yes | yes | yes | yes | 0.881 | 0.881 | 3.6 | 3.5 |
| vintage_kerzman_8 | ref | flat | flat | 0.0 | 0.0 | yes | yes | yes | yes | 0.891 | 0.891 | 0.5 | 0.7 |
| vintage_loop_rose_5 | ref | flat | flat | 0.3 | 0.3 | yes | yes | yes | yes | 0.984 | 0.984 | 4.3 | 3.9 |
| vintage_mat_leaves_8 | ref | flat | flat | 0.9 | 0.9 | yes | yes | yes | yes | 0.746 | 0.746 | 28.5 | 22.4 |
| vintage_petal_rosette_6 | ref | flat | flat | 0.9 | 0.9 | yes | yes | yes | yes | 0.941 | 0.941 | 1.9 | 2.4 |
| vintage_rosette_8 | ref | firm | firm | 10.9 | 11.0 | **no** | yes | **no** | yes | 1.000 | 0.922 | 1.2 | 76.1 |
| vintage_star_16 | ref | flat | flat | 4.2 | 4.2 | yes | yes | yes | yes | 0.828 | 0.828 | 3.6 | 3.9 |
| vintage_star_petals_8 | ref | flat | flat | 3.0 | 3.0 | yes | yes | yes | yes | 0.793 | 0.793 | 14.1 | 9.6 |
| wheel-mesh-centrepiece-8 | corpus | flat | flat | 1.9 | 1.9 | yes | yes | yes | yes | 0.948 | 0.948 | 27.6 | 27.2 |

#### App: the same pieces through `blockFlat`

| piece | set | verdict before | after | needed % before | after | shown converged before | after | all solves converged before | after | s before | after | time s before | after |
|---|---|---|---|---:|---:|---|---|---|---|---:|---:|---:|---:|
| blanket_border | ref | flat | flat | 0.5 | 0.5 | yes | yes | yes | yes | 1.005 | 1.005 | 0.1 | 0.0 |
| bobble-flower-coaster-6 | corpus | flat | flat | 1.9 | 1.9 | yes | yes | yes | yes | 0.916 | 0.916 | 0.7 | 0.5 |
| c2c_rect_6x3 | ref | flat | flat | 1.1 | 1.1 | yes | yes | yes | yes | 0.942 | 0.942 | 0.2 | 0.1 |
| chain_space_motif | fixture | flat | flat | 0.0 | 0.0 | yes | yes | yes | yes | 1.038 | 1.038 | 0.1 | 0.1 |
| doily_spikes_8 | ref | firm | firm | 14.2 | 14.2 | yes | yes | yes | yes | 0.962 | 0.962 | 0.1 | 0.1 |
| edging_clover_rings | ref | flat | flat | 2.5 | 2.5 | yes | yes | yes | yes | 1.016 | 1.016 | 0.3 | 0.1 |
| edging_crosswise_fan | ref | flat | flat | 1.3 | 1.3 | yes | yes | yes | yes | 1.016 | 1.016 | 0.3 | 0.2 |
| edging_crosswise_fan2 | ref | firm | firm | 18.2 | 18.2 | yes | yes | yes | yes | 0.850 | 0.850 | 0.1 | 0.0 |
| edging_crosswise_fan2_gen2 | ref | flat | flat | 4.5 | 4.5 | yes | yes | yes | yes | 1.005 | 1.005 | 0.1 | 0.1 |
| edging_crosswise_frame | ref | flat | flat | 3.0 | 3.0 | yes | yes | yes | yes | 1.022 | 1.022 | 1.5 | 0.8 |
| edging_crosswise_picot_mesh | ref | flat | flat | 0.6 | 0.6 | yes | yes | yes | yes | 1.027 | 1.027 | 0.2 | 0.2 |
| edging_frame_filet_2 | ref | flat | flat | 7.5 | 7.5 | yes | yes | yes | yes | 0.960 | 0.960 | 0.3 | 0.2 |
| edging_frame_scallop | ref | flat | flat | 5.4 | 5.4 | yes | yes | yes | yes | 0.960 | 0.960 | 0.2 | 0.1 |
| edging_ring_band | ref | flat | flat | 1.9 | 1.9 | yes | yes | yes | yes | 1.016 | 1.016 | 0.1 | 0.1 |
| edging_ring_trim | ref | flat | flat | 2.2 | 2.2 | yes | yes | yes | yes | 1.022 | 1.022 | 0.2 | 0.2 |
| flat_dc_circle | fixture | flat | flat | 0.2 | 0.2 | yes | yes | yes | yes | 0.998 | 0.998 | 0.1 | 0.0 |
| flat_sc_circle | fixture | flat | flat | 0.1 | 0.1 | yes | yes | yes | yes | 1.005 | 1.005 | 0.0 | 0.0 |
| granny-square-motif | corpus | flat | flat | 1.2 | 1.2 | yes | yes | yes | yes | 1.016 | 1.016 | 0.9 | 0.9 |
| granny_octagon | ref | flat | flat | 0.8 | 0.8 | yes | yes | yes | yes | 1.071 | 1.071 | 0.3 | 0.2 |
| granny_square_3 | ref | flat | flat | 0.8 | 0.8 | yes | yes | yes | yes | 1.011 | 1.011 | 0.2 | 0.1 |
| hexagon-motif-6 | corpus | flat | flat | 1.6 | 1.6 | yes | yes | yes | yes | 1.011 | 1.011 | 0.6 | 0.4 |
| hyperbolic_plane | fixture | will not | will not | 88.5 | 88.5 | yes | yes | yes | yes | 1.279 | 1.279 | 0.1 | 0.1 |
| mitred_square | ref | flat | flat | 0.2 | 0.2 | yes | yes | yes | yes | 1.000 | 1.000 | 0.1 | 0.1 |
| motif_leaf_square | ref | flat | flat | 2.2 | 2.2 | yes | yes | yes | yes | 0.920 | 0.920 | 2.3 | 1.5 |
| oval_mat | ref | flat | flat | 0.4 | 0.4 | yes | yes | yes | yes | 1.005 | 1.005 | 0.2 | 0.2 |
| petal-doily-12 | corpus | flat | flat | 0.4 | 0.4 | yes | yes | yes | yes | 0.846 | 0.846 | 9.1 | 5.9 |
| picot-coaster-24 | corpus | flat | flat | 0.6 | 0.6 | yes | yes | yes | yes | 0.934 | 0.934 | 0.0 | 0.0 |
| popcorn-ridge-mat-8 | corpus | flat | flat | 3.3 | 3.3 | yes | yes | yes | yes | 0.939 | 0.939 | 0.1 | 0.1 |
| puff-star-coaster-5 | corpus | flat | flat | 0.8 | 0.8 | yes | yes | yes | yes | 0.818 | 0.818 | 0.1 | 0.1 |
| rep-from-star-rosette-8 | corpus | flat | flat | 3.8 | 3.8 | yes | yes | yes | yes | 0.888 | 0.888 | 0.8 | 0.5 |
| sc_cone | fixture | will not | will not | 46.5 | 46.5 | yes | yes | yes | yes | 0.850 | 0.850 | 0.0 | 0.0 |
| sc_sphere | fixture | will not | will not | 1084.9 | 1084.9 | yes | yes | yes | yes | 0.850 | 0.850 | 0.1 | 0.0 |
| simple_doily | fixture | flat | flat | 0.2 | 0.2 | yes | yes | yes | yes | 0.955 | 0.955 | 0.6 | 0.4 |
| snowflake_fern | ref | flat | flat | 0.0 | 0.0 | yes | yes | yes | yes | 1.033 | 1.033 | 0.6 | 0.3 |
| snowflake_framed_6 | ref | flat | flat | 0.0 | 0.0 | yes | yes | yes | yes | 0.929 | 0.929 | 0.3 | 0.2 |
| snowflake_lacy | ref | flat | flat | 0.0 | 0.0 | yes | yes | yes | yes | 1.022 | 1.022 | 0.4 | 0.3 |
| solid-centre-lace-border-24 | corpus | flat | flat | 0.6 | 0.6 | yes | yes | yes | yes | 0.912 | 0.912 | 5.9 | 3.7 |
| spiderweb-doily-10 | corpus | flat | flat | 0.3 | 0.3 | yes | yes | yes | yes | 0.890 | 0.890 | 15.1 | 10.4 |
| spiral-sc-mat-fan-edge | corpus | flat | flat | 0.3 | 0.3 | yes | yes | yes | yes | 0.956 | 0.956 | 0.5 | 0.3 |
| sunburst-dtr-doily-20 | corpus | flat | flat | 0.1 | 0.1 | yes | yes | yes | yes | 0.964 | 0.964 | 7.1 | 4.6 |
| teaching-cup-basket | corpus | will not | will not | 61.4 | 61.4 | yes | yes | yes | yes | 0.850 | 0.850 | 0.1 | 0.1 |
| teaching-ruffle-shell-doily | corpus | will not | will not | 3.8 | 3.8 | yes | yes | yes | yes | 1.027 | 1.027 | 0.3 | 0.3 |
| uk-terms-wheel-16 | corpus | flat | flat | 2.2 | 2.2 | yes | yes | yes | yes | 0.874 | 0.874 | 2.7 | 1.6 |
| vintage-beeton-antimacassar-circle-8 | corpus | flat | flat | 1.8 | 1.7 | **no** | yes | **no** | yes | 0.739 | 0.739 | 0.5 | 0.5 |
| vintage-beeton-clover-border | corpus | flat | flat | 1.0 | 1.0 | yes | yes | yes | yes | 1.049 | 1.049 | 0.9 | 0.6 |
| vintage-beeton-doyley-cone-star-7 | corpus | flat | flat | 0.7 | 0.7 | yes | yes | yes | yes | 0.881 | 0.881 | 1.2 | 0.7 |
| vintage-beeton-doyley-fan-rosette-6 | corpus | flat | flat | 0.1 | 0.1 | yes | yes | yes | yes | 1.011 | 1.011 | 0.4 | 0.2 |
| vintage-beeton-doyley-flower-4 | corpus | flat | flat | 1.4 | 1.0 | **no** | yes | **no** | yes | 0.634 | 0.607 | 0.1 | 0.0 |
| vintage-beeton-doyley-gap-wheel-28 | corpus | firm | firm | 30.0 | 30.0 | yes | yes | yes | yes | 0.898 | 0.898 | 2.5 | 1.4 |
| vintage-beeton-doyley-layered-rose-6 | corpus | flat | flat | 1.2 | 1.2 | yes | yes | **no** | yes | 0.930 | 0.930 | 33.2 | 7.7 |
| vintage-beeton-doyley-loop-rose-5 | corpus | flat | flat | 0.3 | 0.3 | yes | yes | yes | yes | 0.984 | 0.984 | 1.9 | 1.2 |
| vintage-beeton-doyley-mesh-wheel-8 | corpus | flat | flat | 1.0 | 1.0 | **no** | yes | **no** | yes | 1.000 | 1.000 | 0.5 | 6.5 |
| vintage-beeton-doyley-petal-5 | corpus | flat | flat | 4.7 | 4.7 | yes | yes | **no** | yes | 0.808 | 0.808 | 2.4 | 0.7 |
| vintage-beeton-doyley-petal-rosette-6 | corpus | flat | flat | 0.9 | 0.9 | yes | yes | yes | yes | 0.941 | 0.941 | 0.5 | 0.3 |
| vintage-beeton-doyley-picot-rosette-6 | corpus | flat | flat | 0.7 | 0.7 | yes | yes | yes | yes | 0.747 | 0.747 | 0.7 | 0.4 |
| vintage-beeton-doyley-point-star-6 | corpus | flat | flat | 0.8 | 0.7 | yes | yes | **no** | yes | 0.974 | 0.977 | 11.2 | 6.5 |
| vintage-beeton-doyley-rosette-11 | corpus | firm | flat **changed** | 10.9 | 7.5 | **no** | yes | **no** | yes | 0.961 | 0.858 | 0.1 | 1.9 |
| vintage-beeton-doyley-rosette-4 | corpus | flat | flat | 5.8 | 5.8 | yes | yes | yes | yes | 1.011 | 1.011 | 0.5 | 0.3 |
| vintage-beeton-doyley-rosette-6 | corpus | flat | flat | 0.4 | 1.2 | **no** | yes | **no** | **no** | 0.981 | 0.840 | 0.2 | 13.7 |
| vintage-beeton-doyley-rosette-8 | corpus | firm | firm | 11.3 | 11.0 | **no** | yes | **no** | yes | 0.996 | 0.922 | 0.2 | 14.0 |
| vintage-beeton-doyley-star-16 | corpus | flat | flat | 4.2 | 4.2 | yes | yes | yes | yes | 0.828 | 0.828 | 1.4 | 0.9 |
| vintage-beeton-doyley-star-petals-8 | corpus | flat | flat | 3.0 | 3.0 | yes | yes | yes | yes | 0.793 | 0.793 | 5.2 | 3.0 |
| vintage-beeton-doyley-trefoil-3 | corpus | firm | firm | 37.0 | 37.0 | yes | yes | yes | yes | 0.966 | 0.966 | 1.8 | 1.2 |
| vintage-beeton-doyley-wheel-10 | corpus | flat | flat | 1.6 | 1.6 | yes | yes | yes | yes | 0.853 | 0.853 | 0.4 | 0.2 |
| vintage-beeton-doyley-wheel-24 | corpus | flat | flat | 0.0 | 0.0 | yes | yes | yes | yes | 0.965 | 0.965 | 0.9 | 0.5 |
| vintage-beeton-point-rosette-11 | corpus | flat | flat | 0.0 | 0.0 | yes | yes | yes | yes | 0.728 | 0.728 | 0.2 | 0.1 |
| vintage-caulfeild-raised-rose-6 | corpus | flat | flat | 2.0 | 2.0 | yes | yes | yes | yes | 0.850 | 0.850 | 0.5 | 0.3 |
| vintage-caulfeild-raised-rose-8 | corpus | flat | flat | 2.0 | 2.0 | yes | yes | **no** | yes | 0.941 | 0.941 | 21.9 | 8.3 |
| vintage-caulfeild-wool-aster-12 | corpus | flat | flat | 5.4 | 5.4 | yes | yes | yes | yes | 0.850 | 0.850 | 0.1 | 0.1 |
| vintage-clark-button-5 | corpus | flat | flat | 0.0 | 0.0 | yes | yes | yes | yes | 0.850 | 0.850 | 0.0 | 0.0 |
| vintage-clark-coaster-doily-11 | corpus | flat | flat | 0.0 | 0.0 | yes | yes | yes | yes | 0.885 | 0.885 | 2.1 | 1.1 |
| vintage-clark-popcorn-belt | corpus | flat | flat | 0.6 | 0.6 | yes | yes | yes | yes | 1.005 | 1.005 | 0.1 | 0.1 |
| vintage-coats-1920-medallion-9 | corpus | flat | flat | 0.0 | 0.0 | yes | yes | yes | yes | 0.981 | 0.981 | 9.1 | 5.2 |
| vintage-corticelli-1919-oval-cover | corpus | flat | flat | 3.1 | 3.1 | yes | yes | yes | yes | 1.016 | 1.016 | 2.1 | 1.2 |
| vintage-corticelli-1919-wedge-wheel-8 | corpus | flat | flat | 2.6 | 2.6 | yes | yes | yes | yes | 0.729 | 0.729 | 5.3 | 3.9 |
| vintage-dillmont-cluster-stitch | corpus | flat | flat | 1.1 | 1.1 | yes | yes | yes | yes | 1.011 | 1.011 | 0.1 | 0.0 |
| vintage-dillmont-coloured-star-6 | corpus | flat | flat | 2.3 | 2.3 | yes | yes | yes | yes | 0.979 | 0.979 | 0.2 | 0.1 |
| vintage-dillmont-hexagon-6 | corpus | will not | will not | 20.6 | 20.6 | yes | yes | yes | yes | 1.200 | 1.200 | 0.5 | 0.3 |
| vintage-hnm-1915-pinwheel-centrepiece-8 | corpus | flat | flat | 8.6 | 8.6 | yes | yes | yes | yes | 0.865 | 0.865 | 47.2 | 29.7 |
| vintage-hnm-1916-rose-medallion-8 | corpus | flat | flat | 0.3 | 0.3 | yes | yes | yes | yes | 0.855 | 0.855 | 0.2 | 0.1 |
| vintage-irish-rosette-6 | corpus | firm | firm | 17.8 | 17.8 | yes | yes | yes | yes | 1.000 | 1.000 | 1.0 | 0.5 |
| vintage-kerzman-leaf-rosette-8 | corpus | flat | flat | 6.5 | 6.5 | yes | yes | yes | yes | 1.027 | 1.027 | 6.2 | 3.8 |
| vintage-kerzman-ridged-square-4 | corpus | flat | flat | 0.0 | 0.0 | yes | yes | yes | yes | 1.033 | 1.033 | 2.8 | 1.5 |
| vintage-kerzman-rosette-8 | corpus | flat | flat | 0.0 | 0.0 | yes | yes | yes | yes | 0.891 | 0.891 | 0.2 | 0.1 |
| vintage-kerzman-scallop-edging | corpus | flat | flat | 3.7 | 3.7 | yes | yes | yes | yes | 0.850 | 0.850 | 0.0 | 0.0 |
| vintage-kerzman-shell-stitch | corpus | flat | flat | 5.7 | 5.7 | yes | yes | yes | yes | 0.977 | 0.977 | 0.0 | 0.0 |
| vintage-kirchmaier-filet-insertion | corpus | flat | flat | 0.7 | 0.7 | yes | yes | yes | yes | 1.011 | 1.011 | 0.1 | 0.1 |
| vintage-lady-linked-ring-25 | corpus | flat | flat | 0.0 | 0.0 | yes | yes | yes | yes | 1.022 | 1.022 | 0.1 | 0.1 |
| vintage-lady-star-5 | corpus | flat | flat | 0.1 | 0.1 | yes | yes | yes | yes | 0.896 | 0.896 | 6.0 | 3.5 |
| vintage-lambert-star-bottom-7 | corpus | firm | firm | 10.7 | 10.7 | yes | yes | yes | yes | 1.033 | 1.033 | 0.7 | 0.5 |
| vintage-mee-doily-block-wheel-9 | corpus | flat | flat | 3.3 | 3.3 | yes | yes | yes | yes | 0.761 | 0.761 | 6.8 | 4.9 |
| vintage-mee-doily-column-wheel-10 | corpus | flat | flat | 2.4 | 2.4 | yes | yes | yes | yes | 0.791 | 0.791 | 4.1 | 2.5 |
| vintage-mee-doily-fan-wheel-8 | corpus | flat | flat | 1.4 | 1.4 | yes | yes | yes | yes | 0.830 | 0.830 | 4.6 | 3.5 |
| vintage-mee-doily-loop-wheel-10 | corpus | flat | flat | 0.9 | 0.9 | yes | yes | yes | yes | 0.699 | 0.699 | 34.8 | 22.6 |
| vintage-mee-doily-wedge-wheel-6 | corpus | flat | flat | 2.0 | 2.0 | yes | yes | yes | yes | 0.848 | 0.848 | 21.4 | 14.5 |
| vintage-orr-1915-star-doily-10 | corpus | will not | will not | 0.5 | 0.5 | yes | yes | yes | yes | 0.549 | 0.549 | 12.4 | 8.5 |
| vintage-priscilla-1912-layered-rose-6 | corpus | flat | flat | 1.5 | 1.5 | yes | yes | **no** | yes | 0.925 | 0.925 | 18.0 | 10.0 |
| vintage-priscilla-1914-fan-medallion-16 | corpus | flat | flat | 4.7 | 4.0 | **no** | yes | **no** | yes | 0.902 | 0.811 | 0.1 | 2.2 |
| vintage-priscilla-gap-shell-rosette-6 | corpus | will not | will not | 41.6 | 42.0 | yes | yes | **no** | yes | 1.148 | 1.146 | 2.4 | 0.7 |
| vintage-priscilla-irish-doily-16 | corpus | flat | flat | 3.8 | 3.8 | yes | yes | yes | yes | 0.801 | 0.801 | 34.4 | 23.2 |
| vintage-priscilla-pair-wheel-6 | corpus | flat | flat | 0.0 | 0.0 | yes | yes | yes | yes | 0.991 | 0.991 | 0.9 | 0.7 |
| vintage-priscilla-plate-doily-15 | corpus | flat | flat | 0.7 | 0.7 | yes | yes | yes | yes | 0.847 | 0.847 | 80.8 | 48.2 |
| vintage-priscilla-star-medallion-8 | corpus | flat | firm **changed** | 6.4 | 10.5 | **no** | yes | **no** | yes | 0.879 | 0.889 | 3.3 | 20.0 |
| vintage-priscilla-star-mesh-doily-5 | corpus | flat | flat | 4.8 | 4.8 | yes | yes | yes | yes | 0.823 | 0.823 | 61.8 | 36.6 |
| vintage-priscilla-tatting-ball | corpus | will not | will not | 642.8 | 642.8 | yes | yes | yes | yes | 0.850 | 0.850 | 0.0 | 0.0 |
| vintage-priscilla-tatting-butterfly-body | corpus | will not | will not | 284.2 | 284.2 | yes | yes | yes | yes | 0.838 | 0.838 | 0.0 | 0.0 |
| vintage-priscilla-tatting-ornament | corpus | will not | will not | 841.8 | 841.8 | yes | yes | yes | yes | 0.850 | 0.850 | 0.0 | 0.0 |
| vintage-riego-medieval-rose-6 | corpus | flat | flat | 8.8 | 8.8 | yes | yes | yes | yes | 0.811 | 0.811 | 0.2 | 0.1 |
| vintage-riego-vine-leaf-3 | corpus | will not | flat **changed** | 64.1 | 0.0 | **no** | yes | **no** | yes | 0.918 | 0.552 | 1.1 | 0.8 |
| vintage-rundall-fan-medallion-4 | corpus | flat | flat | 2.2 | 2.2 | yes | yes | yes | yes | 0.814 | 0.814 | 0.5 | 0.3 |
| vintage-rundall-point-medallion-8 | corpus | flat | flat | 0.1 | 0.1 | yes | yes | yes | yes | 0.815 | 0.815 | 1.1 | 0.6 |
| vintage-white-cosy-rosette-8 | corpus | flat | flat | 0.0 | 0.0 | yes | yes | yes | yes | 0.827 | 0.827 | 0.5 | 0.3 |
| vintage-white-fringe-wheel-20 | corpus | firm | firm | 20.4 | 20.4 | yes | yes | yes | yes | 0.947 | 0.947 | 3.7 | 2.0 |
| vintage-white-mat-leaves-8 | corpus | flat | flat | 0.9 | 0.9 | yes | yes | yes | yes | 0.746 | 0.746 | 10.6 | 6.3 |
| vintage-white-wheel-12 | corpus | flat | flat | 0.0 | 0.0 | yes | yes | yes | yes | 0.848 | 0.848 | 2.8 | 1.6 |
| vintage_cone_star_7 | ref | flat | flat | 0.7 | 0.7 | yes | yes | yes | yes | 0.881 | 0.881 | 1.2 | 0.7 |
| vintage_kerzman_8 | ref | flat | flat | 0.0 | 0.0 | yes | yes | yes | yes | 0.891 | 0.891 | 0.1 | 0.1 |
| vintage_loop_rose_5 | ref | flat | flat | 0.3 | 0.3 | yes | yes | yes | yes | 0.984 | 0.984 | 1.8 | 1.1 |
| vintage_mat_leaves_8 | ref | flat | flat | 0.9 | 0.9 | yes | yes | yes | yes | 0.746 | 0.746 | 9.6 | 6.1 |
| vintage_petal_rosette_6 | ref | flat | flat | 0.9 | 0.9 | yes | yes | yes | yes | 0.941 | 0.941 | 0.5 | 0.4 |
| vintage_rosette_8 | ref | firm | firm | 11.3 | 11.0 | **no** | yes | **no** | yes | 0.996 | 0.922 | 0.1 | 13.1 |
| vintage_star_16 | ref | flat | flat | 4.2 | 4.2 | yes | yes | yes | yes | 0.828 | 0.828 | 1.3 | 0.8 |
| vintage_star_petals_8 | ref | flat | flat | 3.0 | 3.0 | yes | yes | yes | yes | 0.793 | 0.793 | 4.6 | 2.8 |
| wheel-mesh-centrepiece-8 | corpus | flat | flat | 1.9 | 1.9 | yes | yes | yes | yes | 0.948 | 0.948 | 14.7 | 8.9 |
