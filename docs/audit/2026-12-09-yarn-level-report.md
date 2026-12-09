# Yarn-Level Model of Crocheted Fabric for Blocking — Investigation Report

> [!IMPORTANT]
> **Headline Recommendation:** **Adopt Level 1 only** *(gated on physical Swatch Plan measurements before porting to TypeScript)*. Do **not** pursue Level 3 (whole-piece rod simulation), and do **not** rely on Level 2 single-stitch rods to replace physical swatch measurements.

Standalone engine, tests, scripts, raw JSON outputs, and detailed markdown deliverables live in:
- Project root: [crochet-yarn-sim](crochet-yarn-sim/README.md)
- Detailed Design Note: [01_DESIGN_NOTE.md](crochet-yarn-sim/docs/01_DESIGN_NOTE.md)
- Detailed Experiment Report: [02_EXPERIMENT_REPORT.md](crochet-yarn-sim/docs/02_EXPERIMENT_REPORT.md)
- Pre-Data Swatch Predictions (Tasks 8–12): [03_PRE_DATA_PREDICTIONS.md](crochet-yarn-sim/docs/03_PRE_DATA_PREDICTIONS.md)
- Recommendation & Cost Table: [04_RECOMMENDATION.md](crochet-yarn-sim/docs/04_RECOMMENDATION.md)

---

## 1. Judgement on the Four-Level Ladder & Verified Literature

- **Level 0 (current particle–spring network):** Insufficient. No conserved yarn budget, stitches rigidly fixed to chain indices on rings/spaces (`not judged`), purely elastic/frictionless (no pinning order or setting), and 2D-only blocking hides out-of-plane buckling behind 7,411 lines of motif-specific embedding heuristics while free 3D solves have $O(\theta^4)$ zero-mode bending.
- **Level 1 (graph + conserved yarn budgets $\ell_i(\mathbf{s})$ + $C^1$ sliding contacts on rings/chain spaces + 3D $O(\theta^2)$ bending + steric contact + wet/dry setting) — BUILT & RECOMMENDED:** Captures real yarn rearrangement, continuous sliding along rings and chain arches, pinning-order path dependence, hygral setting, and honest 3D out-of-plane buckling on a mat ($z \ge 0$) in ~900 lines of vectorized NumPy/SciPy, running a 2,064-node doily in `19.3 s`.
- **Level 2 (unit-cell Discrete Elastic Rod) — BUILT OFFLINE:** Verified Bergou et al. (2008) DER probes on single stitches (`ch`, `sc`, `hdc`, `dc`, `tr`) confirm soft loop-bending stiffness ($k_{\text{loop}} \ll EA/L$) and huge dry capstan locking ($e^{\mu\Theta} \approx 2.4\text{--}3.0$ for `ch`, $9\text{--}16$ for `sc`, $34\text{--}81$ for `dc`, $81\text{--}244$ for `tr`), while our physical crowded-ring model derives ring opening saturation of **`2.1–2.2×`** nominal chain length (replacing corpus-fitted `RING_OPEN_MAX = 2.6`). However, Level 2 is **not** a substitute for swatch measurements (it requires its own unmeasured fibre inputs and under-predicted `sc`/`dc` yarn length vs `spec/yarn.md` by ~33%).
- **Level 3 (whole-piece yarn-level DER) — REJECT:** A 2,064-stitch doily requires ~50,000–70,000 rod nodes and ~200,000 tight knot contacts (hours/piece, severe local-minimum trapping), completely swamped by ±10–20% unmeasured gauge uncertainty.

**Key Literature Distinctions (verified):**
- **Cirio, Lopez-Moreno & Otaduy (2017, IEEE TVCG)** (*sliding persistent contacts* + Eulerian arc-length DOFs) carries over directly to crochet's stitch graph. Unlike stockinette knitting (**Kaldor et al. 2008**; **Poincloux, Adda-Bedia & Lechenault, PRX/PRL 2018**), crochet stitches are multi-wrap slip-knots where capstan friction restricts long-range yarn migration across solid stitches; real rearrangement occurs primarily in chains, intra-stitch width–height trade, and stitch feet sliding along rings and chain spaces.
- **Bergou et al. (2008, SIGGRAPH)** provides triangulation-free $O(\theta^2)$ 3-node angular bending. **Sperl et al. (2020, SIGGRAPH)** continuum homogenization does not apply directly to open non-periodic crochet lace. **Yuksel et al. (2012)** and **Guo et al. (2020, SCF)** are kinematic/geometric only.
- **Morton & Hearle (2008)** establishes that wet blocking works via hydrogen-bond plasticization ($B_{\text{wet}} \approx 0.40\text{--}0.45\,B_{\text{dry}}$) and **hygral cohesive setting** ($\alpha_{\text{set}}$) upon drying, while unlubricated wet cotton can actually exhibit *higher* capillary friction (swept explicitly up to $\mu_{\text{wet}} = 0.45$).

---

## 2. Standalone Engine & Verification

All code is original Python + NumPy + SciPy (BSD/PSF licences; matplotlib used only for offline plots).

- **Exact yarn conservation:** Boundary transfers $s_b$ give $\ell_i(\mathbf{s}) = \ell_i^{(0)} + s_{\text{in}(i)} - s_{\text{out}(i)}$, conserving $\sum_i \ell_i \equiv \sum_i \ell_i^{(0)}$ to `< 2e-12 mm` across every run.
- **Continuous $C^1$ space sliding:** Open clamped quadratic B-splines for `chsp` and periodic quadratic B-splines for chain rings transmit exact reaction forces back onto chain vertices.
- **Tests ([test_yarnblock.py](crochet-yarn-sim/tests/test_yarnblock.py)):** **10/10 passing** — central finite-difference gradient checks on every Level-1 (`< 2e-7`) and Level-2 (`< 2e-10`) energy term, $O(\theta^2)$ bending slope (`2.00`), capstan stick-slip hysteresis, yarn conservation, determinism, and all four sanity checks.

```bash
cd crochet-yarn-sim
PYTHONPATH=src python3 -m unittest discover -s tests -v
PYTHONPATH=src python3 -m yarnblock.cli run <piece.graph.json> --procedure edge_only --out out.json
PYTHONPATH=src python3 -m yarnblock.cli run-all <06_graphs_dir> --procedure edge_only --out-dir outputs/
```

---

## 3. Experiment Highlights (All 20 Graphs, Disputed Pieces, Order, Sensitivity, Cost)

### Sanity Fixtures
`flat_sc_circle` (`blocks flat`) and `flat_dc_circle` (`blocks flat`, `Hz = 0.4 mm`) lie flat; `sc_cone`, `sc_sphere`, and `hyperbolic_plane` (`Hz = 22.6 mm` edge-only, `20.8 mm` centre-outwards; `14.9 mm` even while pinned!) **never block flat**.

![Sanity fixtures dried and unpinned 3D profiles](figures/fig1_sanity_3d_profiles.png)

### Six Disputed Pieces & Honest Self-Critique
- **`teaching-ruffle-shell-doily`** $\to$ `will not block flat` (`20.3 mm` solid-shell ruffles).
- **`vintage-priscilla-gap-shell-rosette-6`** $\to$ `firm pinning` (`3.2 mm`, `+8.51 mm` yarn shift relieves Rnd 4 fan compression; Level 0 said `will not block flat 42%`).
- **`vintage-hnm-1916-rose-medallion-8`**, **`vintage-lady-star-5`**, **`vintage-irish-rosette-6`** $\to$ `firm pinning` (`2.6–4.9 mm`), aided by B-spline sliding and `1.0–13.4 mm` yarn redistribution.
- **`vintage-riego-vine-leaf-3`** $\to$ `blocks flat` (`1.5 mm`, `+12.1 mm` net yarn moved into chains; Level 0 said `will not block flat 64%`).
- **`vintage-white-cosy-rosette-8`** $\to$ `blocks flat` (`2.6 mm`) — **critical self-audit:** our Level-1 prototype excluded `chsp` chains from non-bonded KD-tree steric contact, allowing Rnd 4's 24 slack `ch-5` arches to overlap without collision (just as Level 0 `P14` did). Adding inter-arch `chsp` steric contact is Gate 2 item #1.
- **`edging_crosswise_fan2_gen2`** $\to$ false `will not block flat` due to our generic row initializer not yet placing `part: "side"` border rows along the side edge (Gate 2 item #2).

![Six disputed corpus pieces dried height fields](figures/fig2_disputed_pieces.png)

### Yarn Rearrangement & Pinning Order
- **Visible rearrangement:** Up to `30.3 mm` net yarn shifted from solid stitches into stretched chains on `vintage-lady-star-5` (`+13.4 mm` max single node), `12.1 mm` on `vintage-riego-vine-leaf-3`, and `+3.2 mm` (+48%) from slack to taut chains along Rnd 4's `ch-16` arches in `vintage-irish-rosette-6`. Balanced pieces (`chain_space_motif`) shift `< 0.04 mm`.
- **Pinning order (`centre_outwards` vs `edge_only`):** Median 3D RMSD = `1.44 mm` (`0.26–1.54 mm` on flat lace; up to `11.14 mm` on buckled `teaching-cup-basket`), with **only 1 of 20 verdicts changing** (`doily_spikes_8`: `firm pinning` $\to$ `will not block flat`).

![Yarn redistribution and pinning-order comparison](figures/fig3_yarn_rearrangement_and_order.png)

### Sensitivity & Computational Cost
- **Sensitivity (78 runs across 6 pieces):** **Bending rigidity $B$ moves verdicts most** (3/3 verdict flips across the entire sweep). Sweeping wet friction $\mu_{\text{wet}} \in [0.05, 0.45]$ changed yarn sliding by up to 125× (`7.48 mm` $\to$ `0.06 mm` on `hyperbolic_plane`) yet produced **0 verdict flips**, as did dry friction $\mu_{\text{dry}}$, diameter $d$ (at fixed $w, h$), and hygral setting $\alpha_{\text{set}} \in [0, 0.9]$.
- **Runtime scaling:** `2.89 s` ($N=178$) to `19.32 s` (`petal-doily-12`, $N=2064$) single-threaded in Python/NumPy ($t \propto N^{0.58}$ for `edge_only`; `5.1–32.9 s` for `centre_outwards`).

![Sensitivity heatmap and runtime scaling](figures/fig4_sensitivity_and_cost.png)

---

## 4. Falsifiable Pre-Data Predictions (Tasks 8–12) & Missing Measurements

Full numerical tables are in [03_PRE_DATA_PREDICTIONS.md](crochet-yarn-sim/docs/03_PRE_DATA_PREDICTIONS.md) and [swatch_predictions_tasks_8_12.json](crochet-yarn-sim/outputs/swatch_predictions_tasks_8_12.json):

- **Task 8 (Crowded `ch 6` ring):** Ring opening saturates at **`2.1–2.2×`** nominal chain length (falsifying `RING_OPEN_MAX = 2.6`), jamming near **34–36 stitches**. `12 sc` & `24 tr` lie flat; `12 tr` cups; `24–32 sc` ruffle and ruffle again after blocking; `40 sc` & `36 tr` cannot fit cleanly.
- **Task 9 (Wrong-on-purpose discs):** Clean V-shaped buckling curves centered at `sc k=6` (`~97 mm`) and `dc k=12` (`~123 mm`, joined); `sc k=4` cups (`13.9 mm`), `sc k=8, 9` and `dc k=18` buckle `11–20 mm` out of plane even after blocking.
- **Task 10 (Stretch & droop, worsted 5.0 mm):** 60 mm overhang droop: `sc` `22.9 mm` (wale) / `27.5 mm` (course); `dc` `30.3 mm` (wale) / `37.1 mm` (course). Uniaxial 500 g stretch: `sc` `+18.2%` course / `+21.6%` wale; `dc` strongly anisotropic at `+50.9%` course / `+6.4%` wale.
- **Task 11 (Chain loops):** `a` (tight `ch 2`) cups sharply and never blocks flat; `b` (middling `ch 5`) lies flat (`Hz = 0.3–1.7 mm`); `c` (overlong `ch 10` + `15 sc`) splays wide and will show loop overlap in the real swatch.
- **Task 12 (Stuffed ball & cone):** Firm stuffing bulges the ball equator `+6.0%` (`62.0` $\to$ `65.7 mm`) while flattening polar height `−7.9%` (`64.5` $\to$ `59.4 mm`). Stuffed 10-round cone (`6` $\to$ `46 sc`): base diameter `81.6 mm`, height `39.1 mm`, slant `57.0 mm`.

![Falsifiable pre-data predictions for Tasks 8, 9, and 10](figures/fig5_swatch_predictions.png)

### Five Measurements Needed Beyond `05_swatch_plan.md`
1. **Unraveled yarn length per stitch $L_0$** (frog 20 interior stitches of `ch`, `sc`, `dc`, `tr` and measure with a ruler — settles the 33% gap between `spec/yarn.md` and Level-2 DER).
2. **Yarn diameter $d$ unloaded and under 100 g tension** (20 turns wrapped side-by-side).
3. **Single-yarn tensile modulus $EA_{\text{eff}}$** (1 m strand loaded with 0 / 100 / 300 / 500 g).
4. **Wet and dry yarn-on-yarn capstan friction $\mu_{\text{wet}}, \mu_{\text{dry}}$** (1 turn around yarn-wrapped dowel, dry vs wool-wash bath vs plain water).
5. **Wet-blocking hygral set fraction $\alpha_{\text{set}}$** (pin swatch wet at +15% width, dry, unpin, rest 24 h, measure retained width fraction).

---

## 5. What Was Not Run

- Multi-piece projects (`graph.pieces`) and mid-round rings (`space.mid`) — none were present in `06_graphs/`.
- The remaining 76 corpus patterns outside the 12 provided in `06_graphs/corpus/`.
- A full whole-piece Level-3 DER simulation (rejected by design analysis and Level-2 timing benchmark).
