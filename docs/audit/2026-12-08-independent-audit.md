# Independent Audit: Crochet Tools

> **Audit basis:** `crochet-audit-package.zip` (`00_AUDIT_BRIEF.md`, `01_physics.md`, `02_amigurumi.md`, `03_ui.md`, `04_flatness.md`, `05_project_state.md`, phone screenshots, and contact sheets).
> **Citation convention:** Repository paths (`app/src/...`, `spec/...`, `docs/...`) are paired with bundle line numbers (`01_physics.md:L2249`, etc.) from the audit package.
> **Epistemic labels:** Each major claim distinguishes **Directly verified** (read verbatim in the package files/screenshots), **Subagent-audited** (located by a read-only code-audit pass on the full bundle — strong leads to confirm before patching), **Inference** (physical/engineering/UX reasoning beyond the code), and **Not audited** (files excluded from the package).

---

## Executive Diagnosis

Across all subsystems, the engineering craft is unusually high for an agent-built project: clean TypeScript, honest prose caveats, real cross-language spring-network checks, and thoughtful crochet domain work. **That polish masks a systemic failure mode:** an agent-driven iteration loop has repeatedly patched symptoms with motif-specific special cases instead of fixing underlying physical and geometric models, and then locked every intermediate patch behind a growing version matrix.

1. **Physics (`01_physics.md`):** Distance-based 2-hop "bend" springs have identically zero linearized bending stiffness ($O(\theta^4)$), causing free 3D lace to crumple (75 % false cup/ruffle rate on flat corpus pieces). Rather than adding real angular bending, the project accumulated ~7,400 lines of hand-coded 2D embedding rules (§7) whose verdict largely reflects whether a custom layout exists — while leaving open lace rounds invisible to strain/crossing checks and containing concrete solver bugs (`lbfgs.ts`, `network.ts`, `blockflat.ts`).
2. **Amigurumi (`02_amigurumi.md`):** The conical frustum core is clean, but contains active bugs that turn stale nominal `sc` presets into green `"measured"` badges on `dc` patterns, miscalculate `loopHeight` round counts, crash on `repeat` + small `startCount`, silently leave 12-dc holes unclosed, and emit a backwards spiral finish on hats.
3. **UI (`03_ui.md` & screenshots):** The app reads as an engineer's lab notebook with 16 flat destinations, broken active nav states for Snowflakes/Mandalas, 3 stacked tab bars on phones, leaked repository file paths, and visual badges that look far more authoritative than the unmeasured numbers behind them.
4. **Flatness & Versioning (`04_flatness.md`, `05_project_state.md`):** The analytic flatness rule has zero blind test evidence left, contains an algebraic bug that makes pure-stitch chain-ring ruffles impossible under v0.4.3, and suffers from a pre-1.0 seed-identity policy that is freezing known bugs and legacy physics into an unmaintainable version matrix.

---

## 1. The Physics Engine (`01_physics.md`)

### 1.1 Three Most Serious Problems

#### Problem 1: The §7 "Blocked" solver is largely tautological and systematically masks real blocking failures
- **Evidence (Directly verified):**
  - **Open lace rounds are invisible to compression, stretch, and fold checks:** In `roundStrains` (`app/src/core/sim/blockflat.ts`, `01_physics.md:L2249-L2254`) and `courseCrossings` (`01_physics.md:L2281-L2286`), only non-slack `COURSE` springs connecting two stitch-counting nodes enter `slot 0` (fabric course) or the crossing test. Any round where stitches are separated by even one chain (`(dc, ch 1)`) has zero non-slack `COURSE` springs (`course = null`, `0` segments checked). `worst()` (`01_physics.md:L2402-L2410`) checks **only** `v.course` — never `wale` or `loops`. Consequently, `vintage-white-cosy-rosette-8` (**+353 %** nominal excess, frilled ruffle) reports **`blocks flat, 0 %`** (`docs/sim_corpus_report.md`, `01_physics.md:L1882`).
  - **Exemptions and hardcoded verdict caps prevent failure:** `ringRounds` and `loopRounds` are exempted from compression (`skipC`, `01_physics.md:L2461-L2464`); `fold_tol = 0.20` lets up to 20 % of a round's segments self-cross while still passing; `waveRounds` (`01_physics.md:L2379-L2384`) is **circularly gated on the analytic count rule** (`r.class === 'ruffle'`) and `verdictOf` (`01_physics.md:L2706-L2708`) hardcodes `'firm pinning'` for in-plane waves — so even `vintage-priscilla-gap-shell-rosette-6` at **55 %** wave excess cannot fail (`01_physics.md:L1870`).
  - **The verdict tests whether a hand-coded embedding exists, not whether the pattern blocks:** In `sheets/2026-12-11-blocked-round10.jpg`, `clover-rings` jumps from `will not block flat 150.8 %` to `blocks flat 2.7 %` solely by adding a bespoke embedding rule. In `sheets/2026-12-12-designers-round3.jpg`, `Beaded oval` and `Long oval` report `blockFlat: blocks flat` while rendered as visibly mangled, self-tearing discs.
  - **Stretch metric bug (`blockflat.ts`):** Line `01_physics.md:L2642-L2643` computes `const edge = shown.s - 1;` (scale relative to the *chart reference* $1.0$), **not** relative to natural size $s_n$, even though the failure message (`01_physics.md:L2720`) tells the user `"beyond its natural size"`. A lace piece taut at $s_n = 0.80$ that must be stretched +25 % to $s^* = 1.00$ reports `edge = 0 %`; a piece whose chart reference understates its natural size so $s_n = s^* = 1.21$ fails at zero strain with `"pinned out 21 % beyond its natural size"`.
- **Why it matters:** Blocked mode is now the default view for flat pieces and the primary physics verdict shown to users, yet it is neither independent of the analytic count rule nor capable of reliably catching ruffling lace.

#### Problem 2: Distance-based "bend" springs have identically zero linearized bending stiffness ($O(\theta^4)$), driving both 3D collapse and 7,400+ lines of layout sprawl
- **Evidence (Directly verified + Subagent-audited line counts):**
  - `BEND_COURSE` (`i-2, i`) and `BEND_WALE` (`i, grandparent`) in `buildNetwork` (`app/src/core/sim/network.ts`, `01_physics.md:L6459-L6477`) use standard Hookean distance energy $\frac{1}{2}(k/L)(r - L)^2$ (`springEnergy`, `lbfgs.ts`, `01_physics.md:L5349-L5373`). For two segments of length $a$ hinged by angle $\theta$ from straight ($L = 2a$):
    $$r = 2a\cos(\theta/2) = 2a\left(1 - \frac{\theta^2}{8} + O(\theta^4)\right) \implies E_{\text{bend}}(\theta) = \frac{k_b a}{64}\theta^4 + O(\theta^6)$$
    Thus $\left.\frac{\partial^2 E_{\text{bend}}}{\partial \theta^2}\right|_{\theta=0} = 0$: **identically zero linear bending modulus**. On curved circular rounds ($L = \text{circleChord}$), out-of-plane rotation about the chord is an exact **zero-energy hinge mode**.
  - Because of this degeneracy, the free 3D sim agrees with the count rule on only **20 of 71** corpus patterns (**14 of 56** flat patterns; `01_physics.md:L1802`), and flat equilibria have singular Hessians that destroy L-BFGS superlinear convergence (up to **185 s** on `star-mesh-doily-5`, `01_physics.md:L1875`).
  - To work around free-3D crumpling without adding real bending, the codebase accumulated **7,411 lines and 1,062 `if`/`else if` branches** of case-by-case layout/rest-length heuristics (vs. 935 lines total for `lbfgs.ts` + `solve.ts`):

| Module (`app/src/core/sim/`) | Lines (`01_physics.md`) | `if`/`else if` branches | Major Special-Case Systems (Subagent-audited) |
|---|---:|---:|---|
| `outline.ts` | 1,914 (`L6946-8860`) | 262 | Rows (N8/N8a), `spaceRow`, `standingGaps`, `edgeFans`, `roundFanRow`, `midRings`, `closedRowLoops`, `halfLayout`, `polygonRuns`, `onSquaring`, `mitreRows`/`evenMitre`, `findWedges`/`turnWedges` |
| `embedding.ts` | 1,626 (`L3563-5189`) | 237 | 6-way top-level dispatch, `roundLayers` (E2L), E3a/E3b `fitBump`, `midRingLayout`, `findLeaves`/`leafRound` (E4b), `spineTip`, `projectPieceLayouts` (E6b), `harmonicFill`, 7-branch `selectPins` |
| `network.ts` | 1,154 (`L5791-6945`) | 199 | 9 `version: 1` gates, 11 sequential rest-length override passes (`applyOutline`, `stadium`, `spines`, `leaves`, `pointedLoops`, `fanArc`, `c2c`, `fillOf`, `packF`, `travel`, `rejoin`) |
| `blockflat.ts` | 938 (`L1902-2840`) | 111 | `orderEnergy`, `ringEnergy`, `ringRounds`, `loopRounds`, `waveRounds`, `sideRuns`, `armReachFloor`, `absorbs`, 8-branch `verdictOf` |
| `project.ts` | 915 (`L8861-9776`) | 132 | N11–N15, `pieceCorners`, `outerLayout` (E6c), `assemblyReference`, `borderOutline` |
| `spine.ts` | 521 (`L11741-12262`) | 64 | `findSpines`, `spineTrees`, `leanTip` (1 corpus piece), `findPointedLoops`, duplicated `findLeaves` |
| `c2c.ts` | 180 (`L3229-3409`) | 28 | `c2cPlan`, `c2cPositions` (N23/E5c) |
| `stadium.ts` | 163 (`L12263-12426`) | 29 | `isOval`, `stadiumReference` (E2o) |
| **Total (8 heuristic modules)** | **7,411** | **1,062** | **vs. 324 lines (`lbfgs.ts`) + 611 lines (`solve.ts`) for the solver** |

- **Why it matters:** Every new motif family demands another bespoke geometric rule mirrored across TS and Python. The physics engine can only validate shapes it already knows how to lay out analytically.

#### Problem 3: Concrete numerical, singularity, and energy bugs in `lbfgs.ts`, `network.ts`, and `blockflat.ts`
- **Evidence (Directly verified, except `orderEnergy` subagent-audited):**
  - **False `'converged'` on zero-step line search (`lbfgs.ts`):** `lineSearch` explicitly accepts `stp === stpmin` (`0`) when `f > ftest || gp >= gtest` (`01_physics.md:L5539`). `iterate()` then tests `f0 - f1 <= this.ftol * Math.max(|f0|, |f1|, 1)` (`01_physics.md:L5488`), which is trivially true when `f0 - f1 === 0`, returning `status = 'converged'` regardless of gradient norm. Compounding this, callers accept `opt.gnorm <= 10 * gtol` as converged (`blockflat.ts`, `01_physics.md:L2565`), silently loosening tolerance 10× on `'maxiter'`/`'stalled'`.
  - **Unscaled steepest-descent step after memory reset (`lbfgs.ts`):** Line `01_physics.md:L5470` sets `step0 = this.iter === 0 && !this.refreshed ? Math.min(1 / dn, 1e10) : 1`. After `resetMemory()` clears `S` (`k === 0`, `d = -g`), `step0` is `1` instead of `min(1 / dn, 1e10)` (unlike Fortran L-BFGS-B), causing massive overshoots and immediate `'stalled'` termination. In addition, the non-finite shrink branch (`01_physics.md:L5527-L5532`) sets `brackt = true` without updating `st.sty`/`st.fy`/`st.gy`, feeding stale `sty = 0` into `dcstep`; and `dcstep` Cases 1, 2, 4 (`01_physics.md:L5582, L5592, L5621`) lack `Math.max(0, ...)` and `sc === 0` guards.
  - **Division by zero ($L = 0 \implies k/L = \infty \implies \text{NaN}$) on `drop` stitches (`network.ts`):** Line `01_physics.md:L6235` sets `h[i] = 0; w[i] = 0; wEff[i] = 0` for `nd.tag === 'drop'`. `push()` (`01_physics.md:L6409`) has no `L > 0` guard, so `setupFlatBlock` (`01_physics.md:L2490`) computes `net.k[q] / net.L[q] = Infinity`.
  - **Branch-cut discontinuity in `orderEnergy` (`blockflat.ts`, subagent-audited):** `atan2` (`01_physics.md:L2075-L2099`) drops discontinuously from $\frac{1}{2}k(s\rho)^2\pi^2$ to `0` across $\theta = \pm\pi$, trapping inverted stitches at zero contact penalty and breaking L-BFGS line search.
  - **Project `NO_LAYOUT` pin-count bypass (`blockflat.ts`):** Line `01_physics.md:L2452` checks `if (!net.project && (... || nodes.length < 2))`, allowing a project with 0 or 1 pins to solve unconstrained and report `'blocks flat'`.
  - **Wrong `shown` solve when `nat.s >= sHi` (`blockflat.ts`):** Lines `01_physics.md:L2614, L2624` pick `solves[solves.length - 1]`, which is the last bisection midpoint (`< sHi`), not `sHi`.
- **Why it matters:** These bugs silently mask failed or unconverged solves as `'converged'` or `'blocks flat'`.

---

### 1.2 Direct Answers to Audit Questions (Physics 1–7)

1. **Tension-only pinned spring net for blocked lace:** Defensible conceptually as a form-finding model (note: `network.ts` is actually **bilateral** on solid stitches and tension-only only on chains/travel/rejoins). Systematic blind spots:
   - *Solid fabric:* In 2D without bending stiffness, excess circumference hides in in-plane waves with near-zero spring compression.
   - *Open mesh (`(dc, ch 1)`):* Zero non-slack `COURSE` springs → invisible to `roundStrains` and `courseCrossings`.
   - *Long chain loops:* `resolveAnchorParticles` fixes each stitch to one chain index, preventing physical sliding along the loop (forcing `ringRounds`/`loopRounds` exemptions).
   - *Clusters & textured stitches:* Clusters collapse to one wale spring (`network.ts`, subagent-audited); FLO/BLO and post stitches (FPdc/BPdc) are completely ignored.
2. **Hiding the free solve behind §7 vs. adding bending:** It hides a core modelling gap. A **3-node angular bending energy** — e.g. $E_\theta = \frac{1}{2}k_\theta(1 - \hat{u}_1 \cdot \hat{u}_2) \approx \frac{1}{4}k_\theta \theta^2$ on course triples `(i-1, i, i+1)` and wale triples `(grandparent, anchor, i)` — requires **no triangulation**, directly invalidating Decision 18's objection that lace has holes. It restores $O(\theta^2)$ stiffness, cures flat-state Hessian degeneracy, and works uniformly on lace and solid fabric.
3. **Honesty of `t2 = 0.20`, `fold_tol = 0.20`, `deep_relief = 0.35`:** Not honest as validation — all three were chosen *after* inspecting the corpus (`docs/issues.md` P5), and only 6 corpus pieces fail (4 of which are closed 3D cups/balls). Proper validation needs: (a) **physical blocking tests** of 6–10 purposely graded solid and lace swatches/doilies (+0 %, +10 %, +20 %, +30 %, +40 %) pinned on a gridded board and photographed pinned and unpinned; (b) **sensitivity sweeps** over $h/w$ (±15 %), `k_course/k_wale`, `taut_strain`, and `s_min` to quantify verdict stability under realistic gauge uncertainty.
4. **Computed vs. case-by-case reference embedding:** Decision 39's rejection of *global* Tutte/conformal flattening is partially valid (lace isn't 3-connected and lacks a mesh for conformal maps), **but** 7,400 lines of motif-specific rules is the wrong alternative. The root cause of the embedding sprawl is forcing a strict 2D (`z = 0`) solve from a fold-free start. A **geodesic stress-majorization start seeded by round order**, relaxed in **3D with 3-node angular bending + soft pinning to the blocking plane ($z = 0$)**, eliminates most bespoke fan, leaf, wedge, and strip layout rules.
5. **Numerics & determinism:** L-BFGS is poorly conditioned due to wide `k/L` ratios (`slst` / sewn seams vs. long chains), $C^1$-only tension springs, and $O(\theta^4)$ flat degeneracy. `detmath.ts` (`01_physics.md:L3410-L3558`) is careful double-double arithmetic, **but incomplete**: engine-dependent `Math.sin`/`cos`/`atan2`/`hypot` remain pervasive across `embedding.ts`, `blockflat.ts` (verified at `L2295, L2353, L2552, L2672`), `outline.ts`, and `stadium.ts`. Wall-clock assertions in tests (`T1`) should be removed in favor of iteration/eval counts.
6. **Where unmeasured nominal rest lengths matter most — smallest measurement set:** Most sensitive are stitch aspect ratio $h/w$ (sets circumference vs. radius and dominates flat/cup/ruffle) and chain length $w_{\text{ch}}/w_{\text{sc}}$ (sets lace loop slack). Smallest high-leverage measurement campaign (one worsted yarn + one size-10 thread):
   1. Measure $w$ and $h$ of `sc`, `hdc`, `dc`, `tr`, and `ch` on 10×10 cm swatches unblocked, wet-blocked, and pulled to firm-pinning load (also measuring real elastic strain limit to ground `t1`/`t2`).
   2. Crochet one 8-round flat `sc` circle and one `dc` circle to check $2\pi h/w$ in the round.
   3. Measure `sc` vs. `sc blo` on a stuffed tube (also calibrates amigurumi).
7. **Versioning the spring network (`version: 1`) for snowflakes:** **Wrong answer.** Coupling a pattern generator's output hashes to a physics simulator's internal spring rules is an architectural inversion. Decouple snowflake chain sizing from the simulator (explicit geometric formula) or store the resolved chain counts inside saved snowflake specs rather than freezing legacy physics engines.

### 1.3 What I Would Change First
1. Fix the four concrete solver/verdict bugs immediately: `lbfgs.ts` (`stp === 0` false convergence + `step0` after memory reset), `network.ts` (`L > 0` guard for `drop`), `blockflat.ts` (`edge = shown.s / natural.s - 1`, remove `!net.project` bypass, fix `shown` when `nat.s >= sHi`).
2. Prototype **3-node angular bending** $\frac{1}{2}k_\theta(1 - \hat{u}_1 \cdot \hat{u}_2)$ on course and wale triples in `lab/` (replacing 2-hop distance bend springs) and re-run the 71-pattern corpus report.

### 1.4 Wrong or Contradicted Statements in Physics Specs/Notes
- **`spec/physics.md` §7.4 (`01_physics.md:L414`):** States "On a table" is *"Never used by `simulate()` or any verdict."* **False:** `projectReport.ts` and `sim.ts` use `restOnTable` (`table.ts`) to judge every piece's shape class and the project `overall` verdict (contradicted by `docs/decisions.md` #36).
- **`spec/physics.md` §2 (`01_physics.md:L46-L47`):** States a `countsAs: X` turning chain uses chain width for course springs. **False:** `network.ts:L6228` uses `effectiveType` (`X`'s width).
- **`spec/physics.md` §7.2–7.3 (`01_physics.md:L309-L408`):** Omits active verdict rules implemented in `blockflat.ts` (`ringEnergy`, `sideRuns`, `waveRounds`) and pin rules in `embedding.ts` (mid-ring pins, twin pins, edging tips).
- **`docs/sim_corpus_report.md` (`01_physics.md:L1806`):** Claims `needed` measures pin-out stretch beyond natural size; code (`blockflat.ts:L2642`) computes `shown.s - 1` (beyond chart reference).
- **`docs/decisions.md` #7 & #18 (`05_project_state.md:L17, L28`):** Claims 2-hop distance springs provide bending stiffness and that real bending requires a triangulation. **Wrong on both counts:** 2-hop springs have zero linear bending modulus, and 3-node discrete rod bending needs no triangulation.
- **3D viewer strain colouring (`features/sim/topology.ts`, subagent-audited):** `segmentColor0` (`01_physics.md:L14491-L14496`) does not ignore slack chains in compression, painting zero-force loose chain loops bright blue ("compression").

---

## 2. The Amigurumi Designer (`02_amigurumi.md`)

### 2.1 Three Most Serious Problems

#### Problem 1: Silent calibration & `loopHeight` bugs that mislabel nominal defaults as `"measured"` and miscount rounds
- **Evidence (Directly verified):**
  - **Stale prefilled gauge turns into a green `"measured"` badge:** In `CalibrationCard.tsx` (`02_amigurumi.md:L2090-L2098, L2149-L2153`), switching to `Stuffed sample` prefills nominal `sc` values (`sts5`, `rnds5`). If the user switches Stitch to `dc` (or changes Yarn), `mode` stays `'sample'` with the old `sc` numbers, the `"Prefilled with nominal values"` note disappears (because `nominal` changed), and the UI shows a green **`measured`** badge while generating `dc` patterns from `sc` defaults. Additionally, `amigurumiGauge` (`gauge.ts`, `02_amigurumi.md:L595`) passes `base.hook_mm` unchanged (writing the nominal hook to `.cro`) and leaves `params.status = 'nominal'`.
  - **`loopHeight` over-subtracts round counts (`revolve.ts`):** Lines `02_amigurumi.md:L1202-L1208` count marked rounds up to the *unadjusted* `G0`, then set `G = Math.round(L / h - nTall * (loopH - 1))`. Marking Rnds 2–20 of a 20-round piece at `loopH = 1.3` subtracts `5.7` rounds → `G = 14`, whose actual arc length is only `17.9 h` (**2.1 rounds shorter than drawn**; true solution is `16`). Extra closing rounds also ignore `heightFactor`, `rateCap` ignores `loopH`, and `sections.ts` computes cone angles against unadjusted `rate`.
  - **Non-fold marks silently suppress automatic corner folds (`revolve.ts`):** Lines `02_amigurumi.md:L1339-L1342` add a nearby sharp corner to `usedCorners` for *any* `mark` (`texture`, `ridge`, or `flo`), disabling the automatic BLO fold without folding the round.
- **Why it matters:** Violates the app's headline honesty invariant on measured vs. nominal numbers and breaks the newly shipped FLO/BLO feature whenever `loopHeight ≠ 1` or texture bands sit near corners.

#### Problem 2: Real crash, silent unclosed hole, and wrong generated crochet instructions
- **Evidence (Directly verified, except UI state items subagent-audited):**
  - **Uncaught crash on `repeat` + small `startCount` (`revolve.ts`):** Lines `02_amigurumi.md:L1256, L1285-L1286` allow `n1 = 3` (or `5`) with `R = 8` or `12`. On Round 2, `n > 2 * prev` clamps `n` to `Math.floor((2*prev)/R)*R = 0`, then `2 * n < prev` clamps `n` up to `R > 2 * prev`, causing `spreadEvenly` (`rounds.ts`) to throw an uncaught `Error` (`more than doubling`).
  - **Late infinite-loop fix silently leaves a ~2.5 cm hole (`revolve.ts`):** Lines `02_amigurumi.md:L1295-L1305` break when `n >= prev` (`dc` + Symmetric Repeats `R = 12 > endMax = 8`), stopping at **12 dc** with **zero warning** while telling the user to cinch it closed with a yarn tail.
  - **Backwards spiral finish in `hat()` (`gauge.ts`):** Line `02_amigurumi.md:L475` instructs `'Finish with sc, hdc, then sl st over the last 3 sts'` — stepping *down* to `sc`, *back up* to `hdc`, then down to `sl st` (should be `hdc, sc, sl st` for `hdc`/`dc`, and just `sl st` for `sc`).
  - **Additional verified/subagent-audited fragility:**
    - `stepping === 'height'` (`02_amigurumi.md:L1220-L1233`) does not interpolate polyline segments, snapping every round of a polyline cone to the base.
    - `GaugeTab.tsx` allows `0` into `convertGauge` (`Infinity%`, `12 mm`) and negative `diameterCm` into `circle()`.
    - `ShapeTab.tsx` `Reset` forgets to clear `loops`; `SphereNote` stays visible and claims `"same 30"` after resizing to 20 cm `dc`; `LoopsCard.tsx` deletes an entire texture band when adding a single ridge inside it; `PatternOutput.tsx` never clears `"Saved"` when `text` changes.
- **Why it matters:** These bugs trigger on ordinary user actions (changing stitch to `dc`, toggling Symmetric Repeats, clicking Reset, generating a hat).

#### Problem 3: `realiseCounts` (`FLAT_SLACK` + neighbour averaging) introduces an 8.1° dead zone and masks larger physical deviations
- **Evidence (Directly verified):**
  - `realiseCounts` (`revolve.ts`, `02_amigurumi.md:L1584-L1611`) adds `FLAT_SLACK * hk` (`0.01 * hk`) inside $\sqrt{h_k^2 - d^2}$. Because $\arccos(0.99) = 8.1^\circ$, **every band angle in $[81.9^\circ, 90^\circ]$ collapses to $\Delta z = 0$**, and a $75^\circ$ band loses **16 %** of its vertical rise.
  - Neighbour averaging mixes raw radial steps `dr` (mm) across rounds of different heights when `loopHeight ≠ 1`.
  - The `closedEnd` gather (`02_amigurumi.md:L1606-L1609`) adds $\sqrt{\max(0, h^2 - r^2)}$ (~$0.7 h$ phantom height at 4 sts), whereas cinching front loops draws existing stitch tops shut rather than crocheting a new round.
- **Why it matters:** The crisp `"what the counts make"` overlay on `screens/13-amigurumi-full.jpg` implies geometric precision while distorting steep flares and hiding real stuffing deformation.

---

### 2.2 Direct Answers to Audit Questions (Amigurumi 1–6)

1. **Rigid conical band model vs. stuffed spiral fabric (Inference):** Reasonable as a *first-order* stitch-count generator if calibrated on a stuffed tube, but expect real-world deviations:
   - *Diameter & height:* Stuffed tight `sc` stretches anisotropically (~10–25 % depending on stuffing firmness), shifting both $w$ and $h/w$.
   - *Flat bases & straight cones:* Fibrefill pressure domes flat bases (~10–20 % of radius) and bows cone sides outward into acorns.
   - *Narrow necks & sharp tips:* Real wall thickness (3–5 mm) leaves zero stuffable cavity when $r \lesssim 4\text{ mm}$, and concave waists pop outward by 15–30 % unless reinforced.
2. **One-stitch smoothing + 1 % flat slack:** A **patch**, not principled. Replace with a small elastic meridian fit (minimizing squared radius error to $\rho_k = N_k w / 2\pi$ along a curve of total arclength $\sum h_k$), which eliminates rounding zig-zag and the 0.6 % flat-rate bias without an 8.1° dead zone.
3. **Integer rounding & increase spreading (`rounds.ts`):** Bresenham `spreadEvenly` with 2-round circular-distance staggering is **solid** and prevents hexagonal seams on constant-$\Delta n$ domes. Two weaknesses: (a) ignores continuous spiral slant (~1 stitch drift every 3–6 rounds in standard `sc`), which slowly re-aligns staggered increases; (b) always emits `dec` (`sc2tog`) instead of **invisible decrease (`invdec`)**, leaving visible holes/ridges on closing domes.
4. **How to model FLO/BLO folds in 3D:** Working BLO leaves the front loop unworked, shifting the attachment hinge by ~half the fabric thickness and breaking wale continuity so the fabric folds cleanly toward the unworked loop. Once the physics engine has **3-node angular wale bending** (Section 1), a FLO/BLO round is modelled cleanly as a **reduced bending stiffness + signed preferred fold angle $\theta_0$** (`+` for BLO, `−` for FLO) on the wale triples crossing that round.
5. **What experienced amigurumi makers will miss:**
   - **Invisible decreases (`invdec`)** and yarn-under vs. yarn-over notes;
   - **Colour changes** (jogless stripes, per-round colours);
   - **Safety-eye placement** (round index + stitch spacing before closing);
   - **Oval cross-sections** (heads, snouts, feet) and **short-row bends** (curved limbs, tails);
   - **Multi-part assembly / attachment guidance** beyond text comments.
6. **Code structure & fragility:** The 6-file split is clean, with no recursion and safe finite-input loop termination. Fragile spots beyond §2.1: three inconsistent `onAxis` thresholds (`1e-6` in `profile.ts`, `0.5 mm` in `ShapeTab.tsx`, `nOf(r) < 2.5` ≈ `2.4 mm` in `revolve.ts`); `sections.ts` swallowing loop marks on multi-round pointed starts (`heldStart > 1`); `LathePreview.tsx` lacking depth sorting on overhangs (`mushroom`); and `ProfileEditor.tsx` forcing `r < 2 → 0` even when Snap is off.

### 2.3 What I Would Change First
1. Fix `CalibrationCard` so changing stitch or yarn resets `'sample'`/`'checks'` back to `'nominal'` (or clears stale prefilled numbers), add a hook-size input, fix `amigurumiGauge`'s `status`, fix `hat()`'s backwards `sc, hdc, sl st`, fix the `repeat`+`startCount` crash, and warn when `R > endMax` leaves an unclosed hole.
2. Fix `revolve.ts`'s `loopHeight` stepping by accumulating actual round heights (`h` or `h * loopH`) until reaching `L`, and only let `use === 'fold'` marks suppress automatic corner folds.

### 2.4 Wrong or Contradicted Statements in `docs/amigurumi_notes.md`
- **`02_amigurumi.md:L18-L19`:** Claims `1.2 × flatRate` is *"never binding under arc-length stepping, because |dr/ds| ≤ 1."* **False** when `repeat = R > 1` (e.g. `R = 6` sets `cap = 6`), when `loopHeight > 1`, or after a `double` clamp catches up.
- **`02_amigurumi.md:L40`:** Claims sphere counts are *"symmetric."* **False in general:** `closedStart` snaps `n1` to `D` within `±1` (`L1255`), while `closedEnd` clamps `n < D` unconditionally and never snaps `D + 1` down (`L1280`).
- **`02_amigurumi.md:L73-L74`:** Claims *"No round can have fewer than 4 stitches."* **Contradicts code:** `revolve.ts:L1256, L1261` clamp starts to `3`.
- **`02_amigurumi.md:L104-L105` vs. `L123-L124`:** Self-contradictory: §4 mixes an *unstuffed* flat circle (`h/w`) with a *stuffed* tube (`w`), while §5 states stuffing stretches `w` and `h` unequally and changes `h/w`.
- **`02_amigurumi.md:L125-L126`:** Claims a sphere *"keeps its shape"* under uniform pressure. **Physically wrong for anisotropic fabric ($k_w \neq k_h$):** uniform spherical membrane tension $T_\theta = T_\phi = PR/2$ deforms a sphere into an oblate or prolate ellipsoid.
- **`02_amigurumi.md:L141-L145`:** Proposed stuffing energy $-P \cdot V(\mathbf{x})$ with quadratic Hookean springs is **globally unbounded below** ($-R^3$ overwhelms $+R^2$ past a critical pressure and explodes to $R \to \infty$). Use target-volume penalty $\frac{1}{2}k_V(V - V_0)^2$, ideal-gas $-P_0 V_0 \ln V$, or nonlinear stiffening springs.

---

## 3. General UI Philosophy (`03_ui.md` & Screenshots)

### 3.1 Three Most Serious Problems

#### Problem 1: Navigation sprawl, broken active states, and buried headline tools
- **Evidence (Directly verified):**
  - `app/src/app/nav.ts` (`03_ui.md:L1386-L1403`) defines **16 flat destinations**, forcing 12 of them — including `Chart`, `3D view`, `Designer`, and `About & settings` — into a scrolling `"More"` bottom sheet on phones, with heavy icon collisions (`sparkle` 4×, `grid` 4× including the `More` button itself).
  - **Broken active state (`Layout.tsx`):** `activeKey(pathname)` (`03_ui.md:L785-L788`) inspects only the first path segment and ignores `location.search`. Because `Designer`, `Snowflakes`, and `Mandalas` all map to `/designer?kind=...`, `Snowflakes` and `Mandalas` **can never show active state** and display `"Designer"` in the phone top bar (confirmed in `ui-all-tabs-phone.jpg`, panels 07–08).
  - **Missing tool & routing bugs:** `Edgings` is omitted from Home's `TOOL_TEXT` (`gallery/index.tsx`, `03_ui.md:L3082-L3099`); `useCurrentPattern` (`hooks.ts`, `03_ui.md:L1269`) double-calls `decodeURIComponent` on React Router's already-decoded `params.id` (crashes on `%` in ids); `RouteErrorBoundary` (`App.tsx`, subagent-audited) resets only on top-level segment, staying crashed across pattern `:id` or `?kind=` switches.
- **Why it matters:** Phone users cannot find the headline Chart/3D views without opening `"More"`, see three duplicate entries for the same designer, and hit dead-end or wrong navigation chrome.

#### Problem 2: Phone-hostile chrome density pushes interactive tools below the fold
- **Evidence (Directly verified in screenshots):**
  - On `screens/07-mandala-full.jpg` and `ui-all-tabs-phone.jpg` (panels 06–08), Mandala stacks: top header → title → `Save / Open in` → **Tab Row 1** (`Doily | Snowflake | Mandala`) → **Tab Row 2** (`Rounds & colours | Preview & pattern`) → a 7-line explanatory prose block (which also contains a **false stale claim**: *"Not yet: overlay / spike stitches and layered petals — they work into earlier rounds, which the notation cannot express"*) → **Tab Row 3** (`Build | Surprise me | Presets`) → floating sticky summary bar → bottom nav bar. Almost zero interactive controls appear on the first screen.
  - On `screens/13-amigurumi-full.jpg`, two stacked tab rows + preset controls push the drawing canvas completely off the first phone screen.
  - On `screens/10-edging-full.jpg`, Presets is 31 text-only cards with zero visual thumbnails.
  - On `screens/01-home-full.jpg` and `ui-all-tabs-phone.jpg` (panel 01), the `"Ready to work offline"` toast overlaps the `"Tools"` heading.
- **Why it matters:** ~65 % of a 390×844 viewport is consumed by nested navigation chrome before the user reaches a single control. (By contrast, `screens/09-motifs-full.jpg` and `screens/11-blanket-full.jpg` prove this codebase can deliver clean, phone-native UI using compact top controls, thumbnails, and numbered accordions.)

#### Problem 3: Engineer's lab notebook tone and leaked internal artifacts
- **Evidence (Directly verified):**
  - **Jargon in primary headings & pickers:** `"Shape of revolution"` (`screens/13-amigurumi-full.jpg`), `"From the corpus"` (`gallery/index.tsx`, `03_ui.md:L3152`), `"Corpus (public domain)"` (`PatternPicker.tsx`, mislabelling 16 original CC0 patterns), `"GENERATIVE DESIGNER"`, `"Techniques mined from the vintage patterns"`.
  - **Leaked repo/dev strings:** `screens/03-editor-full.jpg` footer shows `Notation guide: spec/notation.md ... Ctrl/⌘+S saves now` on a phone; `about/index.tsx` (`03_ui.md:L3239-L3248, L3279, L3335, L3350`) prints 8 unlinked repo file paths, `"IndexedDB"`, `"local storage"`, `"Automatic — the pattern's params"`, and `"Notation checker: ready · version 0.1"`; `gallery/index.tsx` (`03_ui.md:L3145`) says `"transcribed from scans supplied by the owner (the scans are not included)"`; `screens/05-3d-view-full.jpg` says `"starts from the chart layout, not from a crumpled piece"` (narrating a past bug fix to end users).
- **Why it matters:** A beginner who reads *"Check every stitch before you pick up the hook"* and taps `"Try the editor"` lands on raw `.cro` source with `params: thread-10_1.5mm`, `license: CC0-1.0`, `notation: 2`, and `spec/notation.md`. Most crocheters will assume the app is for programmers and leave within a minute.

---

### 3.2 Direct Answers to Audit Questions (UI 1–6)

1. **Information architecture (what to merge, cut, promote):** Consolidate 16 destinations into **5 bottom tabs**:
   - **Home / Library** (with Vintage Collection as a Library tab/filter, and Techniques tucked inside Vintage or cut from top-level nav);
   - **Design** (single hub leading to Round Lace [Doily / Mandala / Snowflake], Motifs & Blankets, Edgings, Amigurumi — cutting the duplicate `Snowflakes`/`Mandalas` nav entries and unifying `Motifs` + `Blankets`);
   - **Pattern** (one unified `:id` workspace with top tabs `Editor | Chart | 3D` instead of three separate destinations);
   - **Counter**;
   - **Settings** (including My Yarns and gauge defaults, rather than burying it at #12 in `More`).
2. **Who is this for / beginner's first minute:** Reads as an **engineer's toolbox**. A beginner tapping `"Try the editor"` hits a read-only code file with metadata headers, no inline syntax help, and no obvious route to visually build something.
3. **Language audit:**
   - *Keep (genuine crochet terms):* `"blocks flat"`, `"firm pinning"`.
   - *Remove or translate:* `"nominal"` → `"estimated (not measured)"`; `"Shape of revolution"` → `"Amigurumi shaper"`; `"corpus"` → `"Example patterns"`; `"engine"`, `"generator version"`, `"params:"`, `"notation: 2"`, `"IndexedDB"`, `"local storage"`, `"solved in a background worker"`, `"mined"`, `"spec/notation.md"`, `"version 0.1"`.
4. **Density:** Three stacked tab levels (`Doily/Snowflake/Mandala` → `Layers/Chart` → `Build/Surprise/Presets`) is **unworkable on a phone**. Adopt the Motif designer pattern (`screens/09-motifs-full.jpg`): mode picker in header, compact `Presets` / `Surprise me` buttons, thumbnails on presets.
5. **Trust & uncertainty:** Prose caveats are unusually honest, **but visual badges over-claim** (`• flat`, `• blocks flat`, `• Lies flat`, `6.2 cm`, `96 %`) while caveats sit below the fold, and `ShapeBadge` collapses `flat after blocking` / `flat (loose loops)` into plain `flat`. Also, `templates.ts`'s worsted `flat-circle` omits `params:`, silently evaluating a 5.0 mm worsted circle as thread-10 (`hooks.ts`, `03_ui.md:L1317-L1335`).
6. **Accessibility & one-handed use (screenshots + subagent CSS audit):**
   - *Good:* Clean warm palette, strong readable typography, Okabe–Ito shape palette with text labels, sticky bottom action pill within thumb reach.
   - *Defects:* `.ui-seg__opt` is `36px`/`40px` and `.ui-toast button` is `32px` (violating the stated `44px` `--tap` minimum); dark-mode `.ui-toast--error` puts `#fff` on `#f2948a` (**~2.2:1 contrast**, fails WCAG AA); `Menu`, `SegmentedControl`, and `Dialog` lack full ARIA/keyboard patterns; `ui/history.ts` monkey-patches global `window.history.pushState`/`replaceState` underneath `HashRouter`; top-row `Save`/`Open in...` buttons sit in the hardest-to-reach corner for one-handed phone use.

### 3.3 What I Would Change First
1. Unify `Editor / Chart / 3D` under one Pattern workspace, consolidate the 16 nav items into 5 bottom tabs, fix `Layout.tsx`'s `activeKey`, add `Edgings` to Home, and fix the double `decodeURIComponent` in `hooks.ts`.
2. Run a crocheter-language copy pass removing all repo paths, `"corpus"`, `"nominal"`, `"Shape of revolution"`, `"IndexedDB"`, and the stale Mandala/About text; unify Doily/Mandala/Snowflake/Edging onto Motif designer's cleaner phone layout with thumbnails.

### 3.4 Wrong or Contradicted Statements in UI Docs/Specs
- **`app/src/features/README.md` (`03_ui.md:L543-L544`):** Claims `≥ 44 px` touch targets and no hard-coded colours — violated in `components.css`.
- **`README.md` & `docs/architecture.md` (`03_ui.md:L96-L246`):** Contradict each other and the app (vintage corpus listed as *"not yet gathered"*, *"13"*, and *"20"*, while live UI has **57**; flatness called circle-only; shipped notation v0.2 features listed as future work).
- **`Mandala designer` UI (`screens/07-mandala-full.jpg`):** Claims notation *"cannot express"* working into earlier rounds (false since §3.13).
- **`about/index.tsx` (`03_ui.md:L3270`):** Calls 3D view a verdict (*"showing whether the piece will lie flat, cup or ruffle"*), contradicting `features/README.md`'s R1 rule to present it as a tendency.

---

## 4. Second Opinion on the Four Builder-Flagged Risks

### 4.1 The Flatness Rule (`04_flatness.md`) — Over-fitted, Zero Blind Evidence, and Active Bugs
- **Parameter/rule bloat vs. sample size:** Across `v0.3 → v0.4 → v0.4.1 → v0.4.2 → v0.4.3`, the rule accumulated **11 configured constants, 16+ hard-coded structural thresholds, and ~18–20 exception branches** calibrated on ~20–35 correlated vintage pieces (17 of 18 `afterBlocking` rounds in the calibration set come from one piece, `lambert-star-bottom-7`; `starPolygon` and polygon side packing rest on **1 piece** each; ovals on **0 corpus pieces**).
- **Adaptive overfitting (no blind hold-out remains):** Every time genuinely unseen vintage pieces were added, error rates spiked: v0.4 missed **24.3 %** (9/37) on Batch 4; after v0.4.1 trained on Hold-out + Batch 4, it missed **18.2 %** (4/22) of unseen circle rounds and **58.3 %** (14/24) of unseen polygon rounds on Batches 5–6 (subagent-audited in `docs/flatness_recalibration.md`).
- **Degenerate negative class:** Specificity is tested on only **5 toy solid/simple pieces** (23 cup rounds, **6 ruffle rounds**, **0** ruffling lace/chain/ring/scallop/oval pieces).
- **Invalid ground truth:** *"Published in an 1847–1915 book"* ≠ *"intrinsically lies flat."* Victorian/Edwardian thread doilies were heavily starched and pinned under tension, zero were physically crocheted to rule out book errata or intentional frills (`white-cosy`, `dillmont-hexagon`), and unmeasured nominal $h/w$ uncertainty (±15–25 %) exceeds `tol = 10 %`.
- **Concrete bugs found in `app/src/core/flatness/`:**
  1. **Algebraic bug — v0.4.3 makes pure-stitch chain-ring ruffles impossible (Directly verified):** In `index.ts:circleFit` (`04_flatness.md:L2243, L2291, L2330-L2331`), `needOpen = pack * sumW + 2πh` while `cMin = pack * sumW`, so $e_{\min} = \frac{\text{pack}\cdot\Sigma w}{\text{pack}\cdot\Sigma w + 2\pi h} - 1 < 0$ **identically for all $\Sigma w$**. Even 1,000 `sc` into a `ch-4` ring classifies as `flat (packed)`.
  2. **R5 radial-point blanket exemption (Directly verified):** `if (radial.size) kind = 'points'` (`04_flatness.md:L2328`) sets `eMin = eMax = e = 0` for the *entire* round even if only 1 of 100 stitches is radial.
  3. **Wrap-around span bug (Subagent-audited, `index.ts:L2305` directly verified):** Seven span loops across `corners.ts` and `index.ts` iterate `for (let id = lo; id <= hi; id++)`, breaking whenever a corner or shell splits across a round's start/join seam.
  4. **Other verified/subagent-audited discrepancies:** `verdictLabel()` can never return `'flat (packed)'` for packed polygon rounds (`r.fit` is `undefined`); `shapeVerdict()` contradicts `analyzeFlatness().rule` on undeclared stars; `grow()` can shrink deep-petal outlines by 19 % when growing outward; and all generative designers still optimize against **v0.3** while the UI judges with **v0.4.3**.

### 4.2 Backward-Compatibility Discipline — Heading for an Unmaintainable Tar Pit
- **Verified evidence (`docs/decisions.md` #48–55, `network.ts`):** The codebase already maintains `notation: 1` vs `2`, flatness `v0.3`–`v0.4.3`, `CornerShare` `'third'` vs `'half'`, `engine` 1–5, `doily random v1–v6`, `mandala random v1–v4`, `snowflake random v1–v2`, `motif gen 1–3`, frozen `priors-v*.json`, and `buildNetwork({ version: 1 })` (9 conditional branches inside physics). As a direct result, known bugs are kept alive on purpose (`N15` spoke miscount in ~30 % of old doily seeds; `M12` lenient corner threshold; `G10` fixed mirror recipes sitting unused in `recipes4.ts`).
- **Recommendation:** Keep **notation versioning** (`notation: 1` / `2`) so saved `.cro` files always compile to the same stitches. **Stop freezing random seeds and physics versions pre-1.0:** when a user saves or shares a generated design, persist the **resolved spec or generated `.cro` text**, not the ephemeral random seed. Delete `network: version: 1` and collapse legacy generator versions once saved specs are self-contained.

### 4.3 Test Quality (~4,400 Agent-Written Tests)
- **Not directly audited** (test files were omitted from the zip), but `docs/issues.md` already reveals three warning signs: `S1` lowered a snowflake pass-rate threshold from 95 % to 80 %; `P4` dropped a failing CI assertion; and seed hashes were re-baselined on a dev branch three times.
- **How to audit whether the 4,400 tests check behaviour rather than restate the code:**
  1. **Manual mutation audit (15–20 mutations):** Deliberately inject bugs into `lbfgs.ts` (flip a gradient sign), `network.ts` (zero `k_bend`), `flatness/index.ts` (perturb `pack_min`), `rounds.ts` (break stitch conservation), and `oval.ts` (break `ovalParts`). Any module where obvious mathematical breakage is only caught by hash/snapshot tests lacks real behavioural coverage.
  2. **Independent property & oracle tests:** Add finite-difference gradient checks ($\|\nabla E_{\text{analytic}} - \nabla E_{\text{FD}}\| < 10^{-6}$) across random graphs including `drop`, `knot`, `orderEnergy`, and `ringEnergy` (this alone catches the `drop` $L=0$ and `orderEnergy` branch-cut bugs); add stitch-conservation invariants; and add **monotone failure tests** (e.g., adding +100 % stitches to a ring, lace, or oval round *must* classify as ruffle).
  3. **Measure snapshot/hash share:** Count how many of the 4,400 tests are golden hashes or snapshot assertions vs. invariant checks.

### 4.4 The Notation (`spec/notation.md`) — Not Audited
`spec/notation.md` and `app/src/core/notation/` were excluded from the package, so I cannot audit grammar ambiguities directly. Based on `docs/decisions.md` #48, `docs/issues.md` (`N13`, `N21`), and `docs/review.md` (`R3`, `R6`, `R16`), `notation: 2` resolved the biggest crocheter-vs-compiler hazard (`next st` after a join), while `R6` (silently skipping unworked chain spaces) and `N13` (mid-round rings masquerading as ordinary `ch-N sp`) remain the highest-priority notation ambiguities to inspect next.

---

## 5. Audit Scope & Epistemic Boundary

- **Directly verified in files/screenshots:** `00_AUDIT_BRIEF.md`, `05_project_state.md` (full), `spec/physics.md`, `docs/sim_corpus_report.md`, `lbfgs.ts`, `detmath.ts`, key functions of `blockflat.ts` and `network.ts`, `docs/amigurumi_notes.md`, key functions of `revolve.ts`, `gauge.ts`, `CalibrationCard.tsx`, `spec/flatness.md`, `flatness/index.ts` (`circleFit`), `README.md`, `docs/architecture.md`, `docs/roadmap.md`, `app/src/features/README.md`, `nav.ts`, `Layout.tsx`, `hooks.ts`, `gallery/index.tsx`, `about/index.tsx`, `ui-all-tabs-phone.jpg`, 10 full-page phone screenshots, and 4 contact sheets.
- **Subagent-audited (read-only passes over the full bundle; confirm exact lines before patching):** `docs/blocking_research.md`, `outline.ts`, `embedding.ts`, `project.ts`, `spine.ts`, `c2c.ts`, `stadium.ts`, `SimView.tsx`/`topology.ts`, `profile.ts`, `rounds.ts`, `sections.ts`, `loops.ts`, `LoopsCard.tsx`, `ShapeTab.tsx`, `ProfileEditor.tsx`, `LathePreview.tsx`, `GaugeTab.tsx`, `docs/flatness_recalibration.md`, `corners.ts`, `joinfit.ts`, `oval.ts`, `polygon.ts`, `App.tsx`, `coreApi.ts`, `templates.ts`, `components.tsx`, `components.css`, `theme.css`, `history.ts`.
- **Not in package / not audited:** `spec/notation.md`, parser/compiler source, all `*.test.ts` files, Python `lab/` source, generative designer engines (`core/generate/`, `core/motif/`, `core/edging/`, `core/blanket/`), live PWA behaviour on physical phone hardware.
