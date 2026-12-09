# Physics response table (audits 1 and 2)

For the independent auditor. This covers every finding on the physics, the simulation, the
network, the solver or the blocked view in `docs/audit/2026-12-08-independent-audit.md` (audit 1)
and `docs/audit/2026-12-08-independent-audit-2.md` (audit 2). It was written by the agent that did the
simulation work on 2026-12-08/09, from that work only.

How to read the status column:
- **confirmed and fixed**: the finding was checked and the code changed, and a test fails without
  the change. For a correction to prose (a spec or a note), no test can pin it; such rows say
  "text change" in the test column.
- **confirmed, not fixed**: the finding is right and still stands.
- **partly fixed**: part of it is fixed, or it is fixed but no test fails without the fix (the row
  says which).
- **refuted**: checked and found not to hold as stated (the row gives the evidence).
- **not examined**: not checked in this work. That does not mean it is wrong.

Test files are under `app/src/core/sim/` unless a path is given; lab tests are under `lab/tests/`.

## Audit 1

| Audit, section | Finding | Status | What was done | Test that pins it |
|---|---|---|---|---|
| A1 §1.1 P1 | Open lace rounds (stitches separated by chains) are invisible to the compression, stretch and fold checks; white-cosy +353 % read "blocks flat, 0 %" | confirmed and fixed | Chain bars (stitch to stitch across chains) are measured and combined length-weighted with the fabric course; crossing checks fall back to bar segments; a round with nothing measurable is named "not judged", never 0 % | `audit.test.ts` "a (dc, ch 1) round has no fabric course but has chain bars, and its strain is judged"; "audit: monotone — +100 % stitches never read 'blocks flat'" (open lace round) |
| A1 §1.1 P1 | Ring and loop rounds are exempted from compression | partly fixed | Still exempt (a ring round's stitches slide on the ring, which the network cannot model), but now named "not judged: worked into a ring" / "fans on chain loops" in the message instead of silently passing | `audit.test.ts` "a single round worked into a ring is not judged (never 'blocks flat, 0 %')" |
| A1 §1.1 P1 | `fold_tol = 0.20` lets a fifth of a round's segments cross and still pass | confirmed, not fixed | Unchanged; set after looking at the corpus (issues P5) | none |
| A1 §1.1 P1 | `waveRounds` is gated on the count rule (`class === 'ruffle'`): circular | confirmed, not fixed | Unchanged; the gate is documented in spec/physics.md §7.3 | none |
| A1 §1.1 P1 | The wave verdict is capped at "firm pinning", so a 55 %+ wave cannot fail | partly fixed | A round still waving by more than t2 once the edge is pinned out beyond its natural size now reads "will not block flat" (hyperbolic plane 89 %, Dillmont hexagon 21 %). At s* = natural size the cap stands: the ring sweep shows waves of 57–77 % reading "firm pinning" (issues P12) | `blocking.test.ts` evidence suite (hyperbolic_plane "will not block flat") |
| A1 §1.1 P1 | The verdict tests whether a hand-coded embedding exists (clover rings 150.8 % → 2.7 % by a layout rule; mangled ovals "blocks flat") | not examined | — | none |
| A1 §1.1 P1 | Edge stretch measured as `shown.s − 1` (from the chart reference), not from the natural size the message names | confirmed and fixed | edge = s*/s_n − 1; the "stays too full" message and the needed round also count from the natural size (audit 2 §6 (d)) | `audit.test.ts` "the edge stretch is measured from the natural size; the shown state of a piece no size works for is s_max"; "(d) 'stays too full even when pinned out N %' counts N from the natural size" |
| A1 §1.1 P2 | Distance-based 2-hop bend springs have zero linear bending stiffness, which drives the 3D crumpling and the layout sprawl | partly confirmed, not fixed | Examined separately (`03_bending_experiment.md`): the zero linear stiffness is confirmed (θ⁴ against θ², 9 free modes on a flat ring); that it drives the disagreement with the count rule or the layout rules is not supported | `lab/tests/test_bendproto.py` (prototype only) |
| A1 §1.1 P2 | 7,411 lines / 1,062 branches of layout heuristics | not examined | — | none |
| A1 §1.1 P3 | L-BFGS reports "converged" after a zero-length line-search step | confirmed and fixed | A zero step is not convergence (strict mode) | `audit.test.ts` "a line search that ends on a step of 0 is not convergence (strict)" |
| A1 §1.1 P3 | Callers accept `gnorm ≤ 10·gtol` as converged | partly fixed | Blocked solves run strict; the shown result carries a separate `convergedLoose` flag. The 10× acceptance remains for the loose flag | none |
| A1 §1.1 P3 | Unscaled first step after a memory reset | confirmed and fixed | The first step after a refresh is scaled like the first one | `audit.test.ts` "the first step after a memory refresh is scaled as the first one (strict)" |
| A1 §1.1 P3 | Non-finite shrink branch leaves stale bracket values; `dcstep` lacks guards | confirmed and fixed | Guards added; a non-finite energy caps later steps | `audit.test.ts` "dcstep never returns NaN (strict): a negative radicand in the bracketed cubic"; "a step outside the domain (non-finite energy) caps later steps (strict) and the solve converges" |
| A1 §1.1 P3 | Rest length 0 on drop stitches gives k/L = ∞ | confirmed and fixed | No spring of zero rest length; drop-loop joins get a positive rest | `audit.test.ts` "every rest length > 0 and every stiffness k/L finite; the spring energy is finite"; FD test "springEnergy on the drop-loop and knot networks" |
| A1 §1.1 P3 | `orderEnergy` drops discontinuously across atan2's branch cut | confirmed and fixed | Past a forward cap the energy rises to meet the turned-back value at ±π | `audit.test.ts` "orderEnergy is continuous across atan2's branch cut (θ = ±π)"; FD test "orderEnergy (fan contact) on random pairs…" |
| A1 §1.1 P3 | A project with 0 or 1 pins skips the NO_LAYOUT guard and reads "blocks flat" | confirmed and fixed | The guard applies to projects | `audit.test.ts` "0 pins: NO_LAYOUT, never a verdict; 3 pins: a verdict" |
| A1 §1.1 P3 | Wrong shown solve when the natural size is at or above s_max | confirmed and fixed | The shown state is the s_max solve | `audit.test.ts` "the edge stretch is measured from the natural size; the shown state of a piece no size works for is s_max" |
| A1 §1.2 Q1 | Solid fabric: excess hides in in-plane waves | partly fixed | Same as the wave rows above | see wave rows |
| A1 §1.2 Q1 | Long chain loops cannot slide (one chain index per stitch) | not examined | — | none |
| A1 §1.2 Q1 | Clusters collapse to one wale spring; FLO/BLO and post stitches ignored | not examined | — | none |
| A1 §1.2 Q2 | Add 3-node angular bending | confirmed, not fixed | Prototyped in the lab only (`03_bending_experiment.md`); not adopted in the app; possible use in the 3D view at moderate stiffness | `lab/tests/test_bendproto.py` (prototype only) |
| A1 §1.2 Q3 | t2, fold_tol and deep_relief chosen after looking | confirmed, not fixed | Unchanged; issues P5. No threshold was tuned in this work | none |
| A1 §1.2 Q4 | Geodesic stress-majorisation start instead of case rules | not examined | — | none |
| A1 §1.2 Q5 | detmath incomplete (engine-dependent sin/cos/atan2/hypot) | not examined | — | none |
| A1 §1.2 Q5 | Wall-clock assertions in tests | partly fixed | `expect(r.ms).toBeLessThan(15000)` deleted from `sim.test.ts`. Nothing can pin an absence | none |
| A1 §1.2 Q6 | Smallest measurement set | not examined | Another agent added the swatch experiments to the gauge sheet | none |
| A1 §1.2 Q7 | Snowflake sizing coupled to `network version: 1` | not examined | Seed policy decided separately (decision 65) | none |
| A1 §1.4 | spec/physics.md §7.4 says "On a table" is never used by a verdict | confirmed and fixed | Section corrected | text change |
| A1 §1.4 | spec/physics.md §2: a `countsAs: X` turning chain uses chain width | confirmed and fixed | Corrected: it uses X's width (`effectiveType`) | text change |
| A1 §1.4 | §7.2–7.3 omit active verdict rules and pin rules | partly fixed | Ring contact, side fullness, in-plane waves, chain bars, bar contact and the disagreement flag are now described; the embedding's pin rules (mid-ring pins, twin pins, edging tips) were not re-checked | text change |
| A1 §1.4 | docs/sim_corpus_report.md claims "needed" is beyond the natural size while code used s − 1 | confirmed and fixed | Code measures from the natural size; the report sentence (app/scripts/sim-corpus.ts) reworded; report regenerated | `audit.test.ts` edge-stretch test (above) |
| A1 §1.4 | decisions #7 and #18: 2-hop springs give bending stiffness; real bending needs a triangulation | confirmed and fixed | Corrected wording supplied; the lead edited docs/decisions.md | text change |
| A1 §1.4 | 3D strain colouring paints slack chains as compressed | not examined | Code in `features/sim/topology.ts` carries a fix marked "audit 2026-12-08", not verified in this work | none |
| A1 §4.3 #2 | Finite-difference gradient checks for every energy term | confirmed and fixed | FD tests for the spring, order, ring and bar-contact energies (app and lab) | `audit.test.ts` "audit: finite-difference gradients of every energy term"; `lab/tests/test_blocking.py::test_bar_energy_gradient_and_values` |
| A1 §4.3 #2 | Monotone failure tests (+100 % stitches must not read flat) | confirmed and fixed | Solid, open-lace, ring and oval rounds | `audit.test.ts` "audit: monotone — +100 % stitches never read 'blocks flat'" |

## Audit 2

| Audit, section | Finding | Status | What was done | Test that pins it |
|---|---|---|---|---|
| A2 summary 3, §6.1 | The lab is not an independent check: the same model written twice | confirmed, not fixed | Stated in spec/physics.md §7.3. The lab is a port-parity check only. Where the simulation and the analytic count rule disagree, the result now carries a disagreement flag | `audit.test.ts` "no disagreement flag where the sim and the count rule agree…"; white-cosy test |
| A2 response #2, §6 P2 (a) | `bar_strain` returns 0 if any link is taut, even with the end stitches collapsed; a bar can never report stretch | confirmed and fixed | Every bar reports crowding and stretch. A taut bar is named "not judged: taut chains" (nominal chain lengths) | `audit.test.ts` "(a) a taut chain does not hide end stitches pushed onto each other"; "(a) a taut chain pulled past its nominal length reports its stretch"; `lab/tests/test_blocking.py::test_bar_strain_reads_crowding_even_when_taut` |
| A2 §6 P2 (b) | Bars of 2 or more chains need one stitch width whatever their length | partly fixed | need = the room the two end stitches take is right for crowding; excess chain cannot be judged in the plane. Loops longer than a half circle over their span are excluded and named "not judged: loop length". A related bug was also fixed: a single chain's need had been the bar's network rest length, which a layout pass can lengthen (fan2 Row 5: 15.87 against 6.01) | `audit.test.ts` "(b) a bar the design draws as a loop…"; "(b) a round of doubled chain loops is named 'not judged: loop length'…"; `transitions.test.ts` (loops ch 1/12/24) |
| A2 §6 P2 (c) | `course if course else bars` discards the bars whenever any adjacent stitch pair exists | confirmed and fixed | The two are combined as one series, length-weighted. Taking the more compressed of the two (the audit's `max`) was tried first: it made three vintage pieces that were made and blocked flat read as ruffling | `audit.test.ts` "(c) a round with both fabric course and chain bars is judged by the two together, length-weighted" |
| A2 §6 P2 (d) | `need_round` and the printed stretch are referenced to s = 1, not to the natural size | confirmed and fixed | Both count from the natural size; with no s*, "needed" is a lower bound (the largest stretch tried), not 0 | `audit.test.ts` "(d) …counts N from the natural size"; `blocked11.test.ts` "the generator-1 two-row fan (frozen) does not block flat…" |
| A2 §6 P3 | Lab `wave_rounds` calls the count rule with v0.4.3, diverging from TS | refuted | App and lab both use the default rule; v0.4.4 is opt-in in both | none |
| A2 §6 P3 | Lab wave verdicts capped at "firm pinning" | partly fixed | Same as A1 wave rows (app and lab mirror) | `blocking.test.ts` evidence suite |
| A2 §6 P3 | The lab's count rule lacks borders, mid-ring crowding and ovals | confirmed, not fixed | It reads circles only (issues F2); as a result the lab raises fewer disagreement flags than the app | none |
| A2 §6 P3 | `np.max(np.abs(r.jac))` crashes with 0 free degrees of freedom | confirmed and fixed | Empty Jacobian guarded in `blocking.py` and `sim.py` | `lab/tests/test_blocking.py::test_solve_pinned_with_nothing_free_does_not_crash`; `::test_small_grad_of_an_empty_gradient` |
| A2 §6 P3 | `_place_loops` divides by S before checking S ≤ 0 | refuted | Unreachable with positive stitch widths; guarded anyway | none |
| A2 §6 P3 | Legacy `block()` propagates NaN on partial solves | not examined | — | none |
| A2 §6 P3 | N22 fan scan crosses round boundaries | partly fixed | Confirmed by reading and fixed in app and lab (the scan stops at the fan's own round). The test passes on old and new code, so nothing pins it; recorded in lab/SPEC_NOTES.md (N22 addendum) | `audit.test.ts` "six alike fans of Rnd 4…" (does not discriminate) |
| A2 §6 change-first 3 | Run the swatch experiments before tuning further | not examined | No constant was tuned in this work | none |
| A2 §6 doc | SPEC_NOTES reuses N16 and N9 | not examined | — | none |
| A2 §6 doc, §2 P2 | CI omits `blocking_refs --check` | confirmed and fixed | `.github/workflows/ci.yml` runs it (lead's change) | CI config |
| A2 §2 P1 | 29 blocking assertions are `.not.toBe('will not block flat')`, which passes 'not judged' | confirmed and fixed | Replaced with the allowed set {blocks flat, firm pinning}, so 'not judged' fails; no piece needed listing as legitimately not judged | `blocking.test.ts` corpus and preset suites |
| A2 §2 P2 | `blocking.test.ts` silently returns when a corpus pattern fails to compile | confirmed and fixed | The compile helper throws | `blocking.test.ts` (any compile error now fails) |
| A2 §2 P2 | `layout.test.ts` L2058 silent return | confirmed, not fixed | Outside the simulation files; reported to the lead | none |
| A2 §2 P2 | `new URL(...).pathname` breaks on Windows | not examined | — | none |
| A2 §2 P2 | `sim.test.ts` wall-clock assertion | partly fixed | Deleted; nothing can pin an absence | none |
| A2 §2 P2 | `pages.yml` deploys without typecheck, fixtures check or sharding | not examined | — | none |
| A2 §2.3 | Mutation audit of `blockflat.ts`, `embedding.ts`, `network.ts` | not examined | — | none |
| A2 §2.4 #1 | Parametric verdict-transition suite | confirmed and fixed | Solid (24–54 stitches), ring (8–36 sc), tight bars (ch 0/1/2) and loops (ch 1/12/24): each sweep monotone, with transitions and named "not judged" cases | `transitions.test.ts` (4 tests) |
| A2 §2.4 #3 | Cross-model consistency suite (count rule, blockFlat, free 3D) | partly fixed | Between the count rule and blockFlat: a disagreement flag on every result, and a test that agreeing cases carry none. The free 3D model is not included | `audit.test.ts` "no disagreement flag where the sim and the count rule agree: a flat disc, a clearly ruffled disc" |

## Count per status

Audit 1: 35 rows. Audit 2: 24 rows. 59 rows in all.

| Status | Audit 1 | Audit 2 | Total |
|---|---:|---:|---:|
| confirmed and fixed | 15 | 8 | 23 |
| partly fixed | 6 | 5 | 11 |
| confirmed, not fixed | 3 | 3 | 6 |
| refuted | 0 | 2 | 2 |
| not examined | 11 | 6 | 17 |

## Still open and known wrong

- **P12: waves at the natural size.** In the ring sweep, rounds whose outline is 57–77 % longer than their shape, at s* = natural size, read "firm pinning". The new wave rule covers only pieces pinned out beyond their natural size.
- **P14: contact only within one bar.** The blocked solve keeps the two stitches at the ends of each chain bar at least their mean width apart. There is no contact between stitches with no chain between them, between neighbouring bars, between rounds, or out of the plane. With contact a crowded bar can no longer read as crushed, so a too-full round must show up as fabric compression, a wave or a fold; otherwise the simulation calls it flat.
- **P15: White cosy rosette disputed.** The simulation reads it "blocks flat" at its natural size. The count rule reads Rnd 4 as +353 % (ruffles). Its earlier "will not block flat" came from the spacer-need bug. It was sewn onto a teapot cosy, so its flatness is weak evidence. It carries the disagreement flag.
- **P16: H&M rose medallion.** It moved from "will not block flat" (22 %) to "blocks flat" once the spacer-need bug was fixed and contact added. It was made and blocked flat by its source, and the count rule agrees.
- **Disagreements, 15 of 88 corpus pieces** (0 of 31 edging presets): 9 "blocks flat" where the count rule says ruffle or cup, 5 "firm pinning" likewise, and 1 "will not block flat" where the count rule says flat. Most are the count rule calling a cup where the simulation finds the piece flat.
- **Priscilla gap-shell rosette.** It reads "will not block flat" at 42 %: its pinned outer round (Rnd 4) is 16 % compressed at the natural size. On main it read "blocks flat". The pin-out size s* moves between 0.97 and 1.21 depending on how the fan-contact energy is shaped (several stable states), so the evidence is ambiguous.
- **Plate doily solve time.** The Priscilla plate doily's blocking solve takes 75 s (70.6 s before bar contact). Its test passes alone but timed out at 120 s once in the full parallel run. The timeout was not raised.
- **Lab count rule.** It reads circles only, so for rows and polygons the lab gives no count-rule reading and flags fewer disagreements than the app.
- **Fixed thresholds.** t1, t2, fold_tol, deep_relief and compression_tol were all set after looking at the corpus. None has been checked against a blocked swatch.
- **Bar contact constant.** k = k_course·order_stiffness/need is one constant for all yarns and stitch types, and stitch widths are nominal.

## What the measure cannot judge

- **A round worked into a ring.** Its stitches slide round the ring, which the spring network cannot do, so its fullness is not judged.
- **Chain loops longer than a half circle over their span.** In the plane, a designed arch cannot be told apart from excess chain. Neither their length nor how close they draw their stitches is judged.
- **A taut chain.** Its stretch is not read as fabric stretch, because chain rest lengths are nominal and not measured. How far it draws its two stitches together is not read as fullness either.
- **Fullness the plane can absorb.** Since bar contact, a round with too many stitches between chains reads too full only if the extra shows as compression of fabric, an in-plane wave, or segments crossing. If the solver finds room for it in the plane, the round reads flat. The analytic count rule may still say otherwise, and the result then says so.
- **Real yarn.** Every width, height, stiffness and threshold is nominal. No verdict has been compared with a pinned swatch. The verdict says what this spring model does, not what the yarn will do.


Note: the two bending rows (A1 §1.1 P2 and §1.2 Q2) were filled in from the separate bending experiment, not from the simulation work the rest of this table reports; the closing counts above were made before that and still list them as "not examined".
