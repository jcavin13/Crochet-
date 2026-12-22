# Audit A: blocked view and free 3D simulation (commit 1ba87e9, 2026-12-22)

Everything marked **ran** was produced in my worktree. Scripts and raw outputs are in `A/` beside this file. Run any of them with
`cd app && npx tsx <report folder>/A/<script>`; the worktree path is hard-coded in `A/lib.ts` and the scripts.
No prediction here has been compared with real crochet. "Should fail" means the count or the geometry makes flatness implausible, not that anyone made it.
The verdict words are the solver's. The app shows "should block flat", "should block flat with firm pinning" and "may not block flat".

## Bottom line

**The blocked view cannot say no to too many stitches in lace, and says no in solid fabric only when the round folds over itself.**
Too few stitches in solid fabric is caught well. The worst case has a specific cause that is not in `issues.md`: for shells, the stitch widths are shrunk *before* the solver runs, with no lower limit.

## Findings

| id | sev | area | claim | known | reproduction |
|---|---|---|---|---|---|
| A1 | high | shells, network | Rule N20 shrinks the rest width of stitches in a fan until the fan fits a half circle, with no floor. 35 dc in one ch-5 loop get 1.08 mm each (nominal 6.5) and read "blocks flat", 0.7 % stretch. A plain dc round on top inherits the shrink (N22b): 315 dc, +332 % by the count rule, reads "firm pinning: Rnd 6 **stretches** 13 %", which has the wrong sign. Free 3D uses the same lengths. | ran + read `network.ts:620-621, 850, 923` | `packed.ts`, `rest.ts` |
| A2 | high | mesh | A dc, ch-3 round with 3 times the meshes reads "blocks flat" although its 72 dc alone need 1.19 times the circumference with no room for any chain. It turns to "no" only at 6 times (last round) or 5 times (inner round). Up to 3 times (last) or 2 times (inner), the count rule also says flat, so **no warning appears anywhere**. | ran | `room.txt`, `t2.ts` |
| A3 | high | solid ruffles | "2 sc in each st" round a flat sc disc, the standard way to make a ruffle, reads "should block flat with firm pinning" in all four yarn sets (62 %). A longer version on a 9-round disc also does (70-75 %). In-plane waves are capped at "firm" at natural size. P12 has this for ring starts; this is worse, because it is ordinary fabric and the cap holds up to a 150 % wave. | ran + read `blockflat.ts` wave branch (`edge > 1e-9 && wv > bc.t2`) | `yarn.ts` |
| A4 | high | solid discs | An sc disc increasing **8 per round** (6 is flat) reads "blocks flat, 1.6 %". The count rule says +29 %, ruffles, so the disagreement flag shows. This depends on stitch height: at 0.85 times nominal height it reads "firm". | ran | `swatches.ts`, `robust.ts` |
| A5 | medium | verdict | The verdict is **not monotone and not stable** for over-full solid rounds. For sc, +20/40/80/150/200 % from Rnd 7 on gives firm / **no** / firm / firm / no. The hyperbolic-plane fixture reads "will not" in worsted, dk and thread but **"firm pinning" in fingering**. The +40 % case flips from "no" to "firm" with 7 or more bisection steps (the app uses 6). | ran | `sweep_up.txt`, `yarn.txt`, `sens1.txt`, `pert1.txt` |
| A6 | medium | pins | The verdict depends on absolute size through `pin_spacing`, 25 mm whatever the yarn. The same worsted hyperbolic plane at 0.1 size reads "firm" with 8 pins; scaling the spacing too restores "will not" with 9. This does **not** explain the yarn difference in A5: dk, fingering and thread all have 8 pins there and still disagree. That looks like the start dependence below (inferred). | ran | `yarn.ts` (last lines) |
| A7 | medium | display rule (decision 83) | "Can't judge" fires only when **no** round is fully judged. In A1 and A2 the over-full round is itself "not judged" (small print) while plain centre rounds are judged, so the headline is "should block flat". In the corpus, 25 of 68 positive verdicts shown have a **final** round not fully judged; 51 of 68 have at least one such round apart from ring starts. | ran | `corpus.ts`, `an.py` |
| A8 | medium | free 3D class | The class is close to noise off solid flat pieces. Of 24 solid pieces with at least 40 % too many stitches it calls 22 "cup", 1 "ruffle", 1 "flat". Changing only the start perturbation or solver tolerance changes the class on 9 of 20 pieces tried. An 80 % over-full sc edge reads "flat" in 3 of 7 runs. | ran | `sweep_up.txt`, `free3d_eps.txt` |
| A9 | medium | bending report | "Rest lengths, not bending" is only partly supported. See 2.1. | ran | `slack.txt`, `slack2.txt` |
| A10 | low | bar contact | Contact skips two stitches in the *same* loop when the chain between them is long. 64 sc (8 per loop) need 1.22 times the circumference, yet lie on a polygon 1.01 times it, i.e. overlapping, and read "blocks flat". | ran + read `chainBars` | `room.txt` (loops x8) |

**Fix hints (not applied).**
- A1: have the verdict read the packing factor f directly. The smallest f over 88 corpus pieces is 0.48 (priscilla-1912-layered-rose, Rnd 13); 18 dc per loop is 0.32. A limit near 0.45 changes no corpus piece. I tried only flooring f at 0.45 in the network: it is **not enough**, because 18 dc per loop still reads "blocks flat" (`packed_floor.txt`).
- A3: "wave > 0.5 at natural size = will not" would change no corpus verdict (largest wave on a positive verdict: trefoil, 0.37) and would catch "2 sc in each st". It would not catch +40 % (0.26-0.36), which overlaps vintage pieces that were made. This limit is chosen after looking and needs swatch S1. Presets were not checked against it.
- A7: say "can't judge" when the *final* round, or any round the count rule calls full, is not fully judged. This changes many corpus displays, so it is the owner's choice.

## Question 1

### 1.1 Where the verdict turns

Each base piece reads "blocks flat" and count-rule flat at x1. One round is then changed. "Carry" keeps the excess in all later rounds. F = blocks flat, P = firm pinning, **N** = will not, ? = shown as "can't judge".

| too many stitches | +10 | +20 | +40 | +80 | +150 | +200 % | first "no" |
|---|---|---|---|---|---|---|---|
| solid dc, last round | F | F | P | **N** | N | N | +80 % |
| solid dc, inner round | F | P | P | P | N | N | +150 % |
| solid dc, carry | F | F | P | P | N | N | +150 % |
| solid sc, last round | F | P | P | P | N | N | +150 % |
| solid sc, inner round | F | P | P | P | P | N | +200 % |
| solid sc, carry | F | P | **N** | P | P | N | not monotone |
| mesh, last round | F | F | F | F | F | F | x6 |
| mesh, inner round | F | F | F | F | F | F | x5 |
| chain loops, more loops, last | F? | F? | F? | F | F | F | never (tried to x8) |
| chain loops, more loops, inner | F | F | F | F | F | F | never (tried to x8) |
| chain loops, longer chain | F | F | F/F? | F/F? | F? | F/F? | never (tried to x3) |
| shells (adjacent), last or inner | F | F | F | F | F | F | never (tried to x5) |
| sc + shell, last round | F? | F? | F | F | P | P | never (tried to x5) |

Shells have 7 dc, so +10 and +20 % are the same piece (8 dc). Extra *chain* in loops may really lie flat as tall arches, so I do not claim those rows are wrong; the point is that the model has no "no" there. Mesh x3 and shells of 18 or more do not have that excuse.

| too few stitches | -10 | -20 | -30 | -40 | -60 % |
|---|---|---|---|---|---|
| solid, last round (dc, sc) | F | **N** | N | N | N |
| solid, inner round (dc, sc) | F | P | **N** | N | N |
| solid dc carry / sc carry | F / F | P / P | **N** / P? | N / N | N / N |
| mesh, last / inner | F / F | F / F | F / F | F? / F | F? / F? |
| chain loops (all four) | F | F or F? | F or F? | F or F? | F or F? |
| shells last / inner | F / F | F / F | P? / F | **N** / F? | N / **N** |
| sc + shell | F | F | F | F | **N** |

Solid cups turn where the count rule does, which is sensible. Cups in lace almost never turn: an inner mesh round with half its meshes reads "blocks flat, 0.0 %".

**Why.** (a) Fan widths are shrunk first (A1). (b) Loop rounds and long bars are excluded from judgement. (c) Waves are judged only in rounds with at most 10 % chains *that the count rule already calls ruffles* (`waveRounds`). With that gate removed, the same measure reads 25 % (x3), 77 % (x4) and 143 % (x5) on the last mesh round, where the app reports 0 (`hidden.txt`). The gate is a known item in the physics response table; the new part is that it silences the mesh case completely.

My corpus run reproduces the report: 73 flat, 7 firm, 8 no. **All 70 pieces the count rule calls flat get a positive blocked verdict** (before the "can't judge" display rule), so on them the simulation adds no independent "no".

### 1.2 "Can't judge" (decision 83)
The floor and ceiling triggers are principled. The "unjudged" trigger is too weak (A7). It also misses solves whose fan ordering has collapsed (1.4).

### 1.3 Bar contact
It moves the blind spot. Its **stiffness hardly matters**: 0.1 and 10 times gave the same verdict and nearly the same number on all 12 pieces tried (`sens1.txt`). What matters is what it does not cover: stitches in one loop (A10), neighbouring bars, and out-of-plane motion. In the mesh the contact pushes stitches apart into zigzags, and the wave gate then hides them.

### 1.4 The fade at the pivot
It did fix the solver: every shown corpus state converged (88 of 88), and only one intermediate solve in the corpus did not (rosette-6, known P24). It also removes the force exactly where fans collapse. I checked the 51 corpus pieces of up to 600 nodes; a run on larger ones hit my time limit after printing five. Every turned-back pair I found lies inside the faded zone: fan-medallion-16 has 5 (31 of 209 pairs faded) and rosette-6 has 13 of 224; both read "blocks flat". rosette-6 is one of the two tangled pieces in P27. The vine leaf has 42 of 60 pairs faded. **The share of faded or turned-back pairs is a ready-made "can't judge" signal** the app does not use.

## Question 2

### 2.1 Is "rest lengths, not bending" sound?
Right direction, overstated.
- The quoted proof, "flat costs more energy in 45 of 45", does not discriminate: the same table shows 13 of 13 for pieces that agree and 9 of 9 for cups. A free solve can nearly always go below a planar one. Only the size (4.1 % against 0.9 %) carries information.
- My test A: let every rest length move up to 3, 5, 10 % toward the flat state, bending unchanged. Flat classes among 46 count-flat pieces (up to 900 stitches) go 8, 11, 12, **16**. So a general few-percent misfit is not the whole story. Either the misfit is concentrated above 10 % in places, or something else acts.
- My test B: give *every* spring its flat-state length, so flat costs almost nothing. Of 35 count-flat pieces (up to 600 stitches), flat goes from 7 to 25. **Ten are still not flat.** For these the rest lengths cannot be the reason; floppy modes and the growth path are, which is where bending would matter. The bending experiment gave chain loops no bending at all, so it could not see this.
- Dropping chain nodes from the shape measure barely changes the count (8 against 7), so floppy chains in the metric are not the cause.

### 2.2 Should users see the free 3D class?
Keep the picture, drop the class word ("tends to cup / ruffle / lie flat"), at least for lace and whenever the count rule disagrees. It has no stable meaning there (A8). It calls 12 sc in a ch-6 ring, a common doily start, "ruffle". Its flat band is also lopsided on solid dc: 3 % too few in one round reads "cup", 15 % too many reads "flat" (`free3d_ladder.txt`).

### 2.3 Three swatches
I ran all three models on every piece in tasks 4, 8, 9 and 11 (`swatches.txt`). A swatch is informative where the models disagree, or all agree on something doubtful, and where the prediction survives a 15 % error in stitch height (`robust.txt`). The blocked verdicts of S1-S3 do survive it. For S3 the count rule does not: at 0.85 times height it says ruffle, so measure the gauge first. The free 3D class changes for S1 and S2.

| rank | swatch | count rule | blocked | free 3D | what it falsifies |
|---|---|---|---|---|---|
| S1 | sc disc 6 per round x 6 rounds (record it, measure 10 sts and 6 rounds), then **2 sc in each st** (72) | ruffle +72 % | firm pinning | flat (unstable) | Ruffles again after damp pinning: the wave cap is wrong. Stays flat: the count rule's limit is far too strict for one round |
| S2 | dc disc 12/24/36; `*sc, ch 5, sk 3*` x9; then **18 dc in each loop**. Measure the width of 10 dc inside one shell | ruffle +141 % | blocks flat 0.2 % | flat (unstable) | Ruffles: rule N20 is wrong in both simulations. Lies flat: `pack_min` 0.6 is wrong. The measured width settles the packing limit directly |
| S3 | dc 12/24; mesh `dc, ch 1` and `dc, ch 2` x24 (record it), then `(dc, ch 3) x3 in each dc` (72) | flat +189 % | blocks flat | flat | Ruffles after pinning: **all three models are wrong together**, and the chain-slack allowance is the shared cause |

Each has its own control (the piece before the last round) and its own gauge. S1 to S3 are not on the sheet as written. From the existing sheet I would rank: task 1 (gauge; everything scales from it), 9 (sc 8 and 9 per round), 4, 11b/11c, 13e (how much blocking holds), 10, 8. Task 8 cannot test the blocked view: it reads "not judged" on all eight pieces. Task 11a, Rnd 3 is "can't judge".

## Solver, units, parity

- **Tolerance:** gtol 1e-4 and 1e-7 gave the same verdicts and numbers as 1e-5 on 12 of 12 pieces.
- **Step count:** 3 or 10 bisection steps against 6 changed 1 verdict of 12 (A5).
- **Initial state:** noise of 0.1-0.3 stitch width on every start (3 seeds each) flipped 4 of 14 pieces: solid dc +80 %, sc carry +40 %, mesh x5, hyperbolic plane (3 of 3 seeds at 0.3 give "firm"). Cups and flat pieces did not move. The instability is confined to over-full rounds, which are the cases that matter.
- **Lower size limit:** `s_min` 0.70 instead of 0.85 turns the 5-dc-shell cup from firm to flat, so that verdict is set by the limit (the app does show "can't judge" there).
- **Units:** energies and forces are consistent (force = k x strain). The only scale dependence I found is the 25 mm pin spacing (A6).
- **App against lab:** 120 of 120 verdicts equal on my cases; one number differs by more than 1 point (42.6 against 41.5 %). The port is faithful, so the lab repeats every error above and confirms nothing.

## Limits and what I did not look at

- Synthetic cases use worsted nominal sizes unless stated, one base size per family, and evenly spread extra stitches.
- Free 3D: app only; its lab parity was not rerun. The 9-of-20 figure is from a hand-picked mix, not a random sample.
- Not examined: projects and joins, row pieces and edgings, ovals and polygons, leaves, layered pieces, rings made mid-round, snowflake pin templates (section 6 blocking), "on a table", viewer rendering, generated presets and designs.
- I did not rerun the test suites. The "+100 % never reads blocks flat" test has one lace case and accepts "firm pinning"; The mesh with exactly double its meshes reads "blocks flat" (`room.txt` x2, `swatches.txt` P3), a direct counterexample to what the test's title claims.
- I read the known issues, the bending report and the physics response table; I did not read the two independent audits themselves.

## Appendix: raw output (all in `A/`)

`sweep_up.txt`, `sweep_down.txt` (t1.ts), `room.txt` (t2.ts), `hidden.txt`, `rest.txt`, `packed.txt`, `packed_floor.txt` (temporary edit, restored), `minf.txt`, `yarn.txt`, `sens1.txt`, `pert1.txt`, `parity_lab.txt`, `parity_cmp.txt`, `corpus.jsonl`, `corpus_summary.txt`, `free3d_ladder.txt`, `free3d_eps.txt`, `slack.txt`, `slack2.txt`, `swatches.txt`, `robust.txt`, `fade.txt`, `fade2.txt`.

Smallest A1 pattern (`params: worsted-4_5.0mm`):

    Rnd 1: mr, 12 dc in ring. (12)
    Rnd 2: 2 dc in each st around. (24)
    Rnd 3: *dc in next st, 2 dc in next st* x12. (36)
    Rnd 4: *sc in next st, ch 5, sk 3* x9.
    Rnd 5: *35 dc in next ch-5 sp* x9. (315)
    Rnd 6: dc in each st around. (315)

Key lines:

```
sc+shells last (R5) x1.8: 117 dc; Σ course rest lengths 508 mm, Σ stitch widths 819 mm, ratio 0.62; rest lengths {6.46×17, 3.68×108}
sc+shells last (R5) x3: 189 dc; Σ course rest lengths 520 mm, Σ stitch widths 1287 mm, ratio 0.40; rest lengths {6.45×17, 2.28×180}
sc+shells last (R5) x5: 315 dc; Σ course rest lengths 528 mm, Σ stitch widths 2106 mm, ratio 0.25; rest lengths {6.44×17, 1.37×306}
35 dc per ch-5 loop + 0 rounds of dc in each st: last round 315 dc, median rest width 1.08 mm (nominal 6.5)
                                   | blocks flat [] need 0.7 s_n 0.99/null s 0.99 C 0.2 S 0.7 wave 0.0 conv true 8/8 dis 1 | count ruffle 1:f0.0 2:f0.3 3:f0.3 4:f-14.5 5:r368.2 | 3D flat A0.21 W0.17
    Blocks flat. Not judged: Rnd 1 (worked into a ring, its stitches slide on it); Rnd 5 (fans on chain loops with no chain between them, judged for stretch only). The stitch-count rule reads Rnd 5 as 368 % over flat (ruffles); the simulation finds room for it in the plane. The two disagree — a swatch would settle it.
35 dc per ch-5 loop + 1 rounds of dc in each st: last round 315 dc, median rest width 1.08 mm (nominal 6.5)
                                   | firm pinning [stretch] need 12.9 s_n 0.91/null s 0.91 C 0.8 S 12.9 wave 0.0 conv true 8/8 dis 2 | count ruffle 1:f0.0 2:f0.3 3:f0.3 4:f-14.5 5:r368.2 6:r332.3 | 3D cup A0.44 W0.11
    Blocks flat with firm pinning: Rnd 6 stretches 13 %. Not judged: Rnd 1 (worked into a ring, its stitches slide on it); Rnd 5 (fans on chain loops with no chain between them, judged for stretch only). The stitch-count rule reads Rnd 5 as 368 % over flat (ruffles), Rnd 6 as 332 % over flat (ruffles); the simulation finds room 
mesh last (R5) x3: 72 sts, widths alone 468 mm, mean radius 62.5 -> circumference 393, widths/circ 1.19, stitch polygon/circ 1.26, crossings 4,71
                                   | blocks flat [] need 0.6 s_n 0.93/null s 0.93 C 0.0 S 0.6 wave 0.0 conv true 8/8 dis 0 | count flat 1:f0.0 2:f0.3 3:f6.7 4:f9.9 5:f188.9 | 3D -
    Blocks flat. Not judged: Rnd 1 (worked into a ring, its stitches slide on it); Rnd 5 (chain loops longer than a half circle over their span: neither their length nor how close they draw its stitches is judged — the plane cannot tell a designed arch from excess chain).
hyperbolic_plane
   worsted-4_5.0mm: will not block flat 89% [ruffle] pins 9 dis 0
   dk-3_4.0mm: will not block flat 81% [ruffle] pins 8 dis 0
   fingering-1_2.75mm: firm pinning 83% [full] pins 8 dis 4
   thread-10_1.5mm: will not block flat 79% [ruffle] pins 8 dis 0
2 sc in each st edge on R9 disc
   worsted-4_5.0mm: firm pinning 70% [full] pins 16 dis 1
   dk-3_4.0mm: firm pinning 75% [full] pins 12 dis 1
   fingering-1_2.75mm: firm pinning 72% [full] pins 9 dis 1
   thread-10_1.5mm: firm pinning 72% [full] pins 8 dis 1
2 sc in every st, R7
   worsted-4_5.0mm: firm pinning 62% [full] pins 11 dis 1
   dk-3_4.0mm: firm pinning 62% [full] pins 8 dis 1
   fingering-1_2.75mm: firm pinning 62% [full] pins 8 dis 1
   thread-10_1.5mm: firm pinning 62% [full] pins 8 dis 1
3 dc in every st edge
   worsted-4_5.0mm: will not block flat 2% [folds] pins 12 dis 0
   dk-3_4.0mm: will not block flat 1% [folds] pins 10 dis 0
   fingering-1_2.75mm: will not block flat 1% [folds] pins 8 dis 0
   thread-10_1.5mm: will not block flat 5% [folds] pins 8 dis 0
2 dc in every st edge
   worsted-4_5.0mm: firm pinning 47% [full] pins 12 dis 1
   dk-3_4.0mm: will not block flat 2% [folds] pins 10 dis 0
   fingering-1_2.75mm: firm pinning 44% [full] pins 8 dis 1
   thread-10_1.5mm: firm pinning 44% [full] pins 8 dis 1
sc carry x1.4
   worsted-4_5.0mm: will not block flat 20% [cup] pins 16 dis 0
   dk-3_4.0mm: will not block flat 36% [stretch] pins 12 dis 0
   fingering-1_2.75mm: firm pinning 37% [full] pins 9 dis 4
   thread-10_1.5mm: will not block flat 29% [ruffle] pins 8 dis 0
hyperbolic x0.1 size, pin spacing 25 firm pinning 0.7328431614045321 8
hyperbolic x0.1 size, pin spacing 2.5 will not block flat 0.8909099044829494 9
steps 4: hyperbolic will not block flat 20.0 | sc carry x1.4 will not block flat 21.1
steps 5: hyperbolic will not block flat 20.0 | sc carry x1.4 will not block flat 20.4
steps 6: hyperbolic will not block flat 88.5 | sc carry x1.4 will not block flat 20.4
steps 7: hyperbolic will not block flat 88.6 | sc carry x1.4 firm pinning 28.1
steps 8: hyperbolic will not block flat 88.6 | sc carry x1.4 firm pinning 28.1
steps 9: hyperbolic will not block flat 88.6 | sc carry x1.4 firm pinning 28.1
steps 10: hyperbolic will not block flat 88.6 | sc carry x1.4 firm pinning 28.1
steps 12: hyperbolic will not block flat 88.6 | sc carry x1.4 firm pinning 28.1
piece | count rule (final; e of last round) | free 3D | blocked verdict shown
T4/9 sc disc 4/rnd x8                  | cup -33.0% | cup A1.21 W0.02 | will not block flat 25.3% [cup]
T4/9 sc disc 5/rnd x8                  | cup -16.2% | cup A0.74 W0.02 | blocks flat 5.8% []
T4/9 sc disc 6/rnd x8                  | flat 0.5% | flat A0.01 W0.05 | blocks flat 0.1% []
T4/9 sc disc 7/rnd x8                  | flat 14.8% | ruffle A0.03 W0.42 | blocks flat 1.0% []
T4/9 sc disc 8/rnd x8                  | ruffle 28.6% | ruffle A0.03 W0.58 | blocks flat 1.6% []
T4/9 sc disc 9/rnd x8                  | ruffle 41.8% | ruffle A0.07 W0.59 | firm pinning 28.2% [full]
T4/9 dc disc 9/rnd x5                  | cup -24.6% | cup A0.87 W0.01 | firm pinning => cant judge (floor) 10.5% [full]
T4/9 dc disc 11/rnd x5                 | flat -7.9% | cup A0.34 W0.14 | blocks flat 6.0% []
T4/9 dc disc 12/rnd x5                 | flat 0.4% | flat A0.01 W0.03 | blocks flat 0.0% []
T4/9 dc disc 13/rnd x5                 | flat 7.0% | flat A0.12 W0.20 | blocks flat 0.0% []
T4/9 dc disc 15/rnd x5                 | flat 19.5% | ruffle A0.08 W0.47 | blocks flat 0.0% []
T4/9 dc disc 18/rnd x5                 | ruffle 36.9% | ruffle A0.10 W0.32 | firm pinning 28.4% [full]
T8 12 sc in ch-6 ring                  | flat 18.0% | ruffle A0.00 W0.38 | not judged 0.0% []
T8 18 sc in ch-6 ring                  | flat 77.0% | ruffle A0.00 W0.53 | not judged 0.0% []
T8 24 sc in ch-6 ring                  | flat 136.0% | ruffle A0.00 W0.54 | not judged 0.0% []
T8 32 sc in ch-6 ring                  | flat 214.7% | ruffle A0.00 W0.50 | not judged 0.0% []
T8 40 sc in ch-6 ring                  | flat 293.4% | ruffle A0.00 W0.46 | not judged 0.0% []
T8 12 tr in ch-6 ring                  | cup -36.3% | ruffle A0.00 W0.36 | not judged 0.0% []
T8 24 tr in ch-6 ring                  | flat 10.1% | ruffle A0.00 W0.26 | not judged 0.0% []
T8 36 tr in ch-6 ring                  | flat 65.2% | ruffle A0.00 W0.44 | not judged 0.0% []
T11a tight Rnd 3                       | cup -57.2% | cup A1.16 W0.30 | blocks flat => cant judge (floor) 0.8% []
T11a tight Rnd 4                       | cup -67.3% | cup A1.42 W0.30 | will not block flat 151.3% [cup]
T11b middling Rnd 3                    | cup -22.3% | cup A0.69 W0.24 | blocks flat 0.5% []
T11b middling Rnd 4                    | flat -1.8% | cup A0.66 W0.20 | blocks flat 1.3% []
T11c overlong Rnd 3                    | flat 81.2% | cup A0.51 W0.32 | blocks flat 4.6% []
T11c overlong Rnd 4                    | flat 36.2% | ruffle A0.39 W0.41 | blocks flat 3.9% []
P1 sc disc R6 + 2 sc in each st        | ruffle 72.2% | flat A0.23 W0.22 | firm pinning 61.6% [full]
P1b sc disc R6 + 72, 72, 72            | ruffle 33.9% | cup A0.59 W0.23 | will not block flat 30.7% [ruffle]
P2 fans: 7 dc in each of 9 ch-5 loops  | flat 0.0% | cup A0.26 W0.14 | blocks flat 1.2% []
P2 fans: 10 dc in each of 9 ch-5 loops | flat 33.8% | flat A0.21 W0.20 | blocks flat 0.1% []
P2 fans: 13 dc in each of 9 ch-5 loops | flat 73.9% | cup A0.27 W0.22 | blocks flat 0.0% []
P2 fans: 18 dc in each of 9 ch-5 loops | ruffle 140.8% | flat A0.24 W0.18 | blocks flat 0.2% []
P2 fans 18 + 1 rnd dc in each st       | ruffle 122.3% | cup A0.75 W0.22 | firm pinning 13.2% [stretch]
P3 mesh dc,ch3 round even              | flat 11.9% | cup A0.25 W0.11 | blocks flat 0.5% []
P3 mesh dc,ch3 round doubled           | flat 123.7% | flat A0.19 W0.08 | blocks flat 1.1% []
P3 mesh dc,ch3 round tripled           | flat 188.9% | flat A0.19 W0.08 | blocks flat 0.6% []
sim says flat at t = [ 0, 0.03, 0.05, 0.1 ] (last number: pieces) {"flat":[8,11,12,16,46],"cup":[0,0,0,0,6],"ruffle":[0,0,0,0,4],"n/a":[5,6,6,6,6],"SYN":[1,2,4,5,9]}
flat of n (all nodes / stitches only): {"today":{"n":35,"all":7,"st":8},"inf":{"n":35,"all":23,"st":24},"inf+chains":{"n":35,"all":25,"st":25}}
120 of 120 verdicts equal
```
