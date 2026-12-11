# Generators v7: plan, and what was done (2026-12-10)

Written 2026-12-08 in answer to audit 2 §4 (docs/audit/2026-12-08-independent-audit-2.md) as a report.
**Status 2026-12-10: part A implemented, part B mostly** under the seed contract (decision 65):
doily "surprise me" version 7, mandala version 5 (both on engine 7), edging generator 3, the oval line
reading; the older samplers and the mandala page's four style tabs removed. Frozen presets are checked
as text (`presets:freeze --check` no longer re-runs generators), so none of this touched
`data/presets/`. Measured with `app/scripts/generator-stats.ts` (UI defaults: doily thread,
fixed order, 7–10 layers; mandala worsted, 30 cm).

| measure | before (doily v6 / mandala v4) | after (doily v7 / mandala v5) |
|---|---|---|
| doily, no size, seeds 1–200: D*n* of those asking a mirror | 28/152 (18 %) | 106/149 (71 %) |
| doily, 15 cm, seeds 1–100: D*n* of asked | 13/80 (16 %) | 31/74 (42 %) |
| mandala 30 cm, seeds 1–200: D*n* of asked | 73/151 (48 %) | 125/155 (81 %) |
| mandala 30 cm: \|size error\| p50 / p90; within 10 % | 9.9 % / 22.8 %; 51 % | 4.4 % / 8.6 %; 97 % |
| doily 15 cm: \|size error\| p50 / p90; within 10 % | 16.2 % / 31.2 %; 27 % | 5.3 % / 9.9 %; 92 % |
| doily 30 cm, seeds 1–100: D*n* of asked; within 10 % | 11/84 (13 %); 0 % (median 13.4 cm) | 35/74 (47 %); 99 % (median 29.9 cm, \|err\| p90 8 %) |
| flat by rule v0.4.4 (doily no size; mandala) | 98 %; 100 % | 100 %; 100 % |
| chart tangled (`chartVerdict`), UI defaults | 0/200; 0/200 | 0/200; 0/200 |
| time per sample p50 / p90 (shared, loaded machine) | 1.2 / 2.9 s; 1.4 / 3.9 s | 2.9 / 9.3 s; 2.3 / 9.5 s |
| time, doily 15 cm / 30 cm, p50 / p90 | 1.9 / 3.9 s; – | 5.8 / 17.5 s; 7.5 / 16.9 s |
| snowflake (not changed), seeds 1–200, 8 cm: body flat v0.4.4; within 10 %; tangled | 100 %; 97 %; 0/200 | (same) |

Done: (i) items 1, 2 (rays; covered and net), 3 (judge prefers the mirror; the mirror is chosen once
per seed), 4 (no fallback); (ii) as sketched, with block-end cuts measured by prefix plans (`size.ts`);
(iii) partly: the plan search and the finished pattern are judged by rule v0.4.4 on the compiled
rounds (`realMissesOf`), the rotation-only fallback is gone; `predict.ts` (v0.3 closed form) still
ranks each round's candidates — porting v0.4.4 to a closed form is not done; the ruffle retry loop
stays; notation wording (edging generator 3); oval header (line reading).
Part B done: doily samplers 1–6, mandala 1–4 and edging 1–5 removed (the latest draws are
byte-identical to before); the mandala page has one designer (no Zones / Zones II / Zones I / Bands
tabs); saved pages open on the latest sampler; the first doily grammar and the mandala band grammar
survive only as test inputs (`core/generate/testing/fuzz.ts`). See `app/src/core/generate/README.md`.

Not done:
- **Engine levels 0–6** stay in the planner: presets, recipes, reconstructions and saved designs carry
  them in their generator input, and `mine.test.ts`'s floors rest on them. Collapsing them would change
  what "Regenerate with the latest designer" makes for those inputs (allowed by decision 65) but needs
  its own measurement; not attempted.
- **The snowflake designer** still plans with `predict.ts` and judges with the default rule. Measured
  (seeds 1–200 at the page's 8 cm): body rounds 100 % flat by v0.4.4, 97 % within 10 % of the size, no
  tangled chart, so no new snowflake version was made. The symmetry check reads 89 % of snowflakes as
  C*n* (the arm is worked out and back along one side); they are pinned to a D*n* template.
- `predict.ts` still ranks candidates (the closed-form v0.4.4 port of (iii)); `core/mine/catalogue.json`
  (regenerating it changes the "after vintage pieces" presets' generator inputs, so it waits for a
  decision on those presets); offering the reconstruction-only layers to the samplers; the speed levers
  below (v7 is slower: it spends plans on keeping the mirror and fitting the size); the motif and
  blanket samplers (not in this plan).

Found while doing it: for rounds that open with a slip-stitch travel, the notation-2 converter writes
`sl st in same st, sl st in next 2 sts` where the generator writes `sl st in next 2 sts` (the same
graph) — in designs on engines 4–7, so `notation2.generators.test.ts` covers only the engine-0 grammar
seeds. A tatting ring round's rings are chain spaces to the compiler, the generator counts only the arcs
(issues N13 b).

The rest of this document is the original plan (2026-12-08).

Terms used below:

- **D*n*, C*n*:** a design's symmetry group. D*n* = *n*-fold, with mirror lines. C*n* = *n*-fold rotation only.
- **Plan:** one pass of the planner (`planOnce`), which chooses a candidate stitch layout for every round.
- **Draw:** one random composition of layers. The sampler (`randomSpecV6`, `randomMandalaV4`) makes up to 8 or 10 draws and keeps the best.
- **Flat:** the real flatness check (`analyzeFlatness`) classes every round as lying flat.

## How the numbers were measured

- **Isolated copy.** Measurements ran on an instrumented copy of `app/src/core`, kept outside the repository. The product code was not changed for this.
  - The copy counts draws and plans, and times the planner (`planOnce`), the planner's own nested `generateDoily` (`realMisses`), the "flatness first" fallback search, and the write + compile + analyse step of each judged draw.
  - Three variants can be switched on: no candidate cap, a mirror cost of 6, and a judge that prefers D.
- **Samples:**
  - doily v6: seeds 1–100 at the default size, at 12–18 cm and at 30–40 cm (300 designs);
  - mandala v4: seeds 1–100 at the default size;
  - doily v6, default size: slow seeds 556, 447 and 443.
  - Parameter set: the app default for doilies, worsted for mandalas.
- **Machine load.** The machine was shared, with a load average of about 10 on 4 cores. Absolute times are therefore inflated. The shares of time are what to read.

## (i) Mirror symmetry: why only 15–34 % of designs come out D*n*

**Baseline.** The sampler asks for a mirror in about 75 % of draws (`rnd() < 0.75`). The finished designs are D*n* in:

- 20–26 % of doily v6 designs (seeds 1–200, three sizes);
- 15–34 % of mandala v4 designs.

**Method.** For every design that asked for a mirror but came out C*n*, I found the first planned round whose mirror status (the planner's own model, `mirror.ts`) is no longer `kept`.

**Where the mirror is lost** (one row per design that asked for a mirror and came out C*n*):

| first round that loses it | doily v6, 300 designs | mandala v4, 100 designs |
|---|---|---|
| `covered` / `net` (vintage layers that never read the axes) | 53 | 10 |
| `petalring` / `rays` / `hub` and other axis-aware zone layers | 52 | 29 |
| "flatness first" fallback: the whole design re-planned rotation only (`planSearch`, `realMisses`) | 31 | 7 |
| model unknown (`V: null`), all at `gradpoints` | 8 | 2 |
| other layers (`filler`, `exchange`, `fans`) | 7 | 5 |
| the planner kept the mirror but the real check found C*n* | 0 | 0 |
| **total C*n* although a mirror was asked** | 151 | 53 |

**Where in the doily it is lost.** 64 of the 151 doily losses happen at round 4: the first feature layer after the hub and the solid band. The losses are not spread through the doily.

**What I tried.** I switched on each change in the auditor's list one at a time (doily v6, default size, seeds 1–100):

| variant | D*n* | mirror asked | plans | total time |
|---|---|---|---|---|
| as now | 28 | 76 | 2,025 | 116 s |
| no `CANDIDATE_CAP` and no `MIRROR_CHECK_MAX_5` (cause 3) | 28 | 76 | 2,020 | 104 s |
| `MIRROR_COST` 2 → 6, so one loose round no longer gives the mirror up (cause 4, planner half) | 27 | 76 | 2,023 | 97 s |
| the judge ranks a C*n* result below a flat D*n* draw (cause 4, judge half) | 36 | 69 | 2,581 | 117 s |
| all three | 38 | 68 | 2,606 | 145 s |

How much of the loss each of the auditor's four causes explains:

1. **`sectorAxes` regrouping and `V: null`.**
   - Regrouping: not reproduced. No losing round in the 400 designs is a regroup or doubling round. At every losing round I compared `sectorAxes` with a version that also maps the axes `v + k·L/g` (every rotation of each centre), and it never dropped an axis.
   - `V: null`: reproduced, but small. It accounts for 8 of 151 doily losses (5 %) and 2 of 53 mandala losses, all at the `gradpoints` edging, whose chain points the model does not follow.
   - Share: about 5 %.
2. **Motifs that never read `ctx.prev.axes`.**
   - Reproduced. `covered` alone is the first losing round in 44 doily and 10 mandala designs, and `net` in 9 doily designs.
   - None of the ten vintage layers in `vintage/layers.ts` reads the axes; the auditor said 8 of 10.
   - Share: about 35 % of doily losses and 19 % of mandala losses.
   - Larger still: the axis-aware zone layers read the axes but are still the first losing round in 34 % of doily losses and 55 % of mandala losses (`petalring` 32 + 15, `rays` 9 + 9, `hub` 6 + 2). The likely cause, not yet confirmed: they offer symmetric placements only when the repeat parity suits them (the planner's own comment about "a broad and narrow petal ring needs an even repeat").
3. **`CANDIDATE_CAP` before the mirror check.**
   - Not reproduced. Removing both caps gave the same 28 D*n* in 100.
   - At the losing round, no candidate of that layer keeps the axes at all.
   - Share: about 0 %.
4. **Giving up for good after one loose round, and a judge that never penalises D → C.**
   - Planner half: not reproduced. Raising `MIRROR_COST` from 2 to 6 changed nothing (28 → 27).
   - Judge half: reproduced. A judge that prefers D*n* among equally flat draws raises the D*n* count from 28 to 36 per 100. It costs about 28 % more plans (2,025 → 2,581) and asks for a mirror in fewer finished designs (76 → 69): when no draw keeps its mirror, it settles more often on a draw that asked for rotation only.
   - Related loss, not on the auditor's list: the "flatness first" fallback. When tracking the mirror leaves a round that the real check (not the predictor) finds unflat, `planSearch` re-plans the whole design without the mirror. That happens in 31 of 300 doilies (10 %) and 7 of 100 mandalas. It exists only because the predictor and the real check disagree; see (iii).
   - Share: about 20 % for the fallback (31 of 151 doily losses, 7 of 53 mandala losses). The judge half recovers 8 D*n* designs per 100.

**For v7, in order of expected gain:**

1. Teach `covered` and `net` to place by the axes (`stAxes` / `spAxes`, as the zone layers do).
2. Find why `petalring` and `rays` have no axis-keeping candidate at round 4. Check the repeat parity the hub leaves, and let the hub choose an increase that leaves both axis types.
3. Have the judge prefer D*n*.
4. Remove the fallback through (iii).

Ceiling with all three variants switched on: 38 %. The rest needs items 1 and 2.

## (ii) Size as a running radius budget

**What happens now** (doily v6; `sampleV5` never reads `diameterCm`):

| size asked | draws taken: 1 / 2 / 3–8 | final diameter in range | judged draws ≤ 18 cm | final diameter p10 / p50 / p90 |
|---|---|---|---|---|
| none | 53 / 27 / 20 | (any) | 2 of 120 | 24.1 / 30.7 / 41.7 cm |
| 12–18 cm | 3 / 25 / 72 | **2 of 100** | 3 of 246 | 20.5 / 28.1 / 35.7 cm |
| 30–40 cm | 25 / 30 / 45 | 64 of 100 | 2 of 181 | 27.1 / 32.6 / 40.0 cm |

**Correction to the audit.**

- Claim: "v6 frequently exits on draw #1". That is true only at the default size (53 %). With a size asked, v6 rarely stops after one draw: 3 % at 12–18 cm, 25 % at 30–40 cm.
- The real defect is that the draws themselves ignore size. The median judged draw is 31–32 cm whatever is asked; only 3 of 246 judged draws were 18 cm or less.
- More draws cannot fix this. Of the 100 samples asked for 12–18 cm, 97 never judged a draw in range, and 95 of those stopped by the rule "a flat draw in hand and 30 plans spent".

**Mandala v4.** It already cuts the body where the planned diameter reaches the target less an edging allowance (`sampleOnce` / `sampleV3`, `edgeMm`). The change below is mostly for the doily.

**Sketch of the change** (doily v7; mandala v5 the same, with the `e >= 3` floor dropped):

1. **Target and edging allowance.**
   - The target radius is `targetR = 5 · diameterCm` (mm). With no size asked, use the midpoint of the current distribution, about 15 cm, so seeds without a size keep today's character.
   - Reserve `edgeR` for the edging and the tail drawn: their round count × `params` stitch height, as `edgeMm` does in the mandala sampler.
2. **Compose and plan together.** Draw blocks in grammar order. After each block, plan only the new rounds on top of the plan so far: `planDoily(spec, params, { prefix: { plan, layers } })`, the same prefix mechanism the mandala suggestions use. This gives the radius `r` and the next round's interface.
3. **Stop at the budget.**
   - Stop adding body blocks when `r + Δr(next block) > targetR − edgeR`.
   - Estimate `Δr` from the block's round count × the mean `params` height of its stitches. The lookahead plan replaces the estimate once the block is placed.
   - Then choose the tail and edging from the drawn edgings, the one whose planned radius lands closest to `targetR`.
4. **Small sizes.** When less than about 4 dc heights of radius remain:
   - prefer 1–2-round layers to 3–4-round ones (`lily`, `starlattice`, `insertion`);
   - allow a 1-round hub.
5. **Keep only size-feasible draws.** The judge ranks only draws within ±10 % of `targetR`; flatness first, then symmetry (see (i)).

**Cost.** One prefix plan per block, instead of one full plan per draw. That should cost no more than today's first plan of a draw, because each round is planned once.

## (iii) Unifying `predict.ts` with flatness v0.4.4

**What it would remove** (code that exists only because `predict.ts`, v0.3, and `analyzeFlatness` can disagree):

1. In `planSearch`, `realMisses`: the full `generateDoily(spec, params, { plan })` (write, two to three compiles, symmetry check, flatness, yarn) run inside planning for every mirror-tracking plan.
2. In `planSearch`, the "flatness first" fallback: a rotation-only re-plan (`planPlain`, up to 10 more plans) whenever (1) finds a missed round the predictor did not.
3. In `randomSpecV6` and `randomMandalaV4`, `judge`: a full `generateDoily` per judged draw. With one model, the plan's own predictions (`pred.cls`, `pred.r`) are the verdict, and only the chosen draw is written.
4. In `generateDoily`, the ruffle retry loop (`missedAim` → generate again with more fullness). It exists because v0.3 does not model fans scalloping the edge.

**Measured cost of those parts** (share of the whole sample time; the fallback's plans are also counted inside the planner's share):

| sample | planner (`planOnce`) | nested `generateDoily` (1) | fallback search (2) | judge write + compile (3) |
|---|---|---|---|---|
| doily v6, default size, seeds 1–100 | 93.2 % | 2.3 % | 4.7 % (245 plans) | 2.3 % |
| doily v6, 12–18 cm | 94.8 % | 2.1 % | 3.5 % (424 plans) | 2.3 % |
| doily v6, 30–40 cm | 94.3 % | 2.1 % | 4.4 % (322 plans) | 2.2 % |
| seed 556 (17.7 s, 68 plans) | 97.6 % | 1.1 % | 28 % (11 plans, 5.0 s) | 1.1 % |
| seed 447 (12.2 s, 48 plans) | 98.4 % | 0.4 % | 2.9 % (11 plans) | 0.6 % |
| seed 443 (10.3 s, 23 plans) | 97.3 % | 0.8 % | 0 % | 0.9 % |

**Expected speed-up from unifying alone:** about 8–9 % on a typical sample, and about 30 % on seed 556, the one whose time is mostly the fallback. Almost nothing (2–4 %) on seeds 447 and 443.

**Correction to the audit.** Audit 2 says the mismatch "wastes 50–70 % of sampling time" and "directly explains" the 10–11 s stalls. The measurements do not support that:

- 93–98 % of the time is the planner itself.
- The slow seeds are slow because they make many plans (23–68) at 0.25–0.43 s each. Each plan predicts up to 400 candidates per round, a lookahead over the next round for 10 of them, and up to 40 mirror models.

**The real speed levers for v7:**

- **Fewer plans per sample.** The size budget in (ii) plans each round once instead of re-planning whole draws. The judge can stop at the first flat draw that keeps its mirror and fits the size.
- **Cheaper plans.** Drop `JSON.stringify` keys in the lookahead and the model memo (`generate.ts` lookahead `seen` key, `mirror.ts` `buildModel` key). Predict once per distinct entries list (already done where `byEntries` applies), and extend that to motifs with their own `predict`.

Unify the predictor for correctness: one flatness model, the fallback (and its 10 % mirror loss) removed. Do not do it expecting speed alone.

## Notation wording to change with v7

- **Crosswise frame heading: `each of next N row ends`.** The edging generator (`app/src/core/edging/crosswise.ts`, the `fin` line of a cornered frame) writes `2 sc in next 8 row ends`. Since open question 1-C (decision 69) that form is warned `W_COUNT_PLACE` as ambiguous; it still compiles as 2 in each row end. The v7 generator should write `2 sc in each of next 8 row ends` when more than one sc goes in each row end (same graph; checked in `notation/answers.test.ts`). The text stays as it is until then, because generator output is pinned (`74baa8d6` in `edging.test.ts` and `round5.test.ts`); docs/issues.md N21.

## Waiting for v7: oval headers and the corpus layers (2026-12-09)

- **Oval symmetry header.** The symmetry check now reads an oval's foundation chain as a line, so the half turn of an oval can be recognised. The oval generator still declares its `symmetry:` header from the older ring reading (`analyzeSymmetry(…, { foundation: 'ring' })`), so the three oval presets keep their text. With the line reading, `oval-beaded` would gain the header `symmetry: C2` (its analysis goes from C1 with 1 defect to C2 with 0 defects). `oval-mat-sc` and `oval-runner` would stay C1, with no header; their defects fall from 7 to 0 and from 2 to 1. Switching to the line reading is one argument in `oval.ts` and belongs with the v7 seed decision.
- **Corticelli No. 449's layers, and three more for batch 9.** Two new layers, stacked spokes and widening wedges (`generate/vintage/wedgewheel.ts`), and three in `generate/vintage/batch9.ts` (the pinwheel, Mee's fans widening into the gaps, Orr's star eaten by net) are used by the reconstruction only. No sampler draws them, no layer list offers them, and the corpus coverage does not count them. Offering them in the layer list, or giving them grammar weights, would change what the samplers can draw, so it waits for v7. `core/mine/catalogue.json` was not regenerated: running `npm run mine:corpus` would bring in the new and improved reconstructions: Corticelli No. 449, the plate doily, the pinwheel, Mee's fan wheel, Orr's star doily, and the two pieces whose ring start is now a granny centre (Kerzman's ridged square and Mee's wedge wheel). The vintage sampler reads that catalogue.

## Done now, without changing any output (for reference)

These fixes are in `app/src/core/generate`, each with a test that failed first (`audit2.test.ts`). Before and after the fixes, 1,928 generated designs are byte-identical: presets, all recipe lists, doily random v1–v6, mandala random v1–v4, and the 1,200 v6/v4 seed runs. `mainidentity.test.ts` passes untouched.

- **emit.** Rounds whose opener is not a stitch now write as the vintage pieces do; before, they threw "a round cannot start with …" or "the first item of a round must be a stitch". A chain opener is written `ch n (loop)`.
- **emit.** A joined hook-ring whose joining picot is first or last no longer writes `()`.
- **emit.** A single-repeat round that travels to its first space no longer writes the travelled skips a second time.
- **predict.** A round with nothing in it at the centre gives e = 0, not 0/0.
- **suggest.** A round skipped earlier in the doily no longer marks every suggestion as not flat.
- **Mandala edit actions.** "Make it bigger / smaller" know the edgings of versions 2–4: `EDGES` includes every edge-texture motif, and a last round of scallops counts as an edging.
- **Insertion columns** over 4 rounds: all four rounds are worked. The diamond holds its width in the two middle rounds; before, the layer stopped after 3.

Not fixed, because the text was already valid:

- `noJoin` is ignored outside the chain-loop and special-op paths. Its only producer (`gradpoints`) takes the special-op path, so no output is affected.
- Post stitches in a group are written `(fpdc, ch 1, fpdc) in next st` rather than `around`. That text compiles to the same stitch graph, and none of the 1,928 designs contains it.

## Follow-up G10 / G12 (2026-12-11)

Doily "surprise me" **version 8** and mandala **version 6**, both on **engine 8** (`LATEST_ENGINE`). Version 8 keeps version 7's draws and judge; engine 8 only adds layer candidates. Engines 2–7 are unchanged: seeds 1–25 at 15 cm on engine 7 give the same hashes as before.

### How the numbers were measured

- `npx tsx app/scripts/generator-stats.ts --designer doily --size 15 --seeds 1-200` (and `--size 30 --seeds 1-50`, `51-100`; `--designer mandala --seeds 1-100`), page defaults.
- **Before:** a copy of `origin/main` (7ff47ad) outside the repository. **After:** this branch. Before and after chunks were run one after the other, alternating, on the same shared machine (load average 10–22 on 4 cores), so times are inflated. Compare them with each other only; plans per design is the load-free measure.
- "Mirror kept" = D*n* among the designs whose seed asked for a mirror. "Flat" = rule v0.4.4 on every round.

### Doily at a set size

| | 15 cm, seeds 1–200, before → after | 30 cm, seeds 1–100, before → after |
|---|---|---|
| Mirror kept (D*n* of asked) | 68/149 (46 %) → **121/149 (81 %)** | 35/74 (47 %) → **57/74 (77 %)** |
| Size within 10 % | 183/200 (92 %) → 193/200 (97 %) | 99/100 → 100/100 |
| Size within 5 % | 48 % → 51 % | 68 % → 75 % |
| Flat (v0.4.4) | 196/200 (98 %) → 200/200 (100 %) | 100/100 → 99/100 |
| Time per design, median / p90 (node, loaded) | 1.80 / 4.63 s → 1.49 / 5.46 s (total 444 → about 452 s) | 11.5 / 24.2 s → 7.3 / 20.2 s (total 1,376 → 1,033 s) |
| Plans per design, median / p90 | 39 / 94 → 31 / 80 | 36 / 60 → 28 / 49 |
| Aggregate hash | `bd12d403849dce8e` → `cded2c3296d35c1e` | — |

**Where the mirror was lost (first round that loses it, 15 cm).** Before: rays 28, petal ring 12, wedges 10, covered 9, filler 8, star lattice 5, spike gather 3, exchange 3, net 2, fans 1. After: petal ring 17, star lattice 6, spike gather 2, exchange 2, fans 1.

**Cause.** After a round of `2 dc in each st` (or any round with an even count per sector whose axes fall between stitches) every mirror axis runs *between* two stitches. A one-stitch ray, a single anchor stitch, a wedge or a petal with an odd base cannot sit on such an axis, so the layer had no symmetric candidate and the plan fell back to a rotation-only one. Without a size the judge kept drawing until a mirror came up (71 %); with a size every draw also pays the size cut's plans, so the judge stopped at the first flat, fitting draw.

**Change (engine 8).** Only where the round below keeps an axis:

- `mandala/zones.ts` rays: rays side by side with no skip when that is the only symmetric spacing, and only symmetric spacings when the round is tight;
- `vintage/layers.ts` covered and net: loops anchored by `sc in next 2 sts` (a pair straddling the axis) when no single-stitch anchoring is symmetric (`pairAnchors`);
- `vintage/layers.ts` star-point wedges and `vintage/batch8.ts` counterchange (exchange): wedges centred on every axis with a leading skip (`symWedges`);
- `mandala/zones.ts` petal ring, parallel form: petals placed by `symBlocks` with a leading sc.

**Size rescue (version 8's judge).** Engine 8 can move a draw's best cut across the 10 % line (worsted, 18 cm, seed 9: 16.3 → 19.8 cm, which failed `generate.test.ts`). While the best judged draw is flat but outside ±10 % of the size, the judge now keeps drawing up to `FIT_PLANS` = 150 plans (else 90, `RESCUE_PLANS`). A seed whose result fits, or is not flat, is unaffected by construction: at 15 cm 4 of 200 seeds changed (34, 69, 142, 158: three now within 10 %, one closer; two of them traded the mirror for the size), at 30 cm none. The table's 15 cm "after" column includes this. Time and plans: for the 196 unchanged seeds the work is identical (the second run's times were 1.26× the first throughout, from machine load), so the time row uses the first run's times with the four changed seeds scaled by 1.26; plans p50 / p90 31 / 80 likewise. The four seeds took 106–146 plans (before 93–100).

**Determinism after a hand-off (bug found by `generate.test.ts`).** The sampler hands the result it judged to the page's next `generateDoily` of the same spec (issues G8), and that call made no plans; a second "surprise me" of the same seed in the same session then saw a smaller plan count when a later draw was judged, and could stop at a different draw (thread, seed 31: 6-fold, then 12-fold). Taking a handed-off result now counts the plans it cost, as a cached plan already did (`handOffResult(…, plans)` in `generate.ts`). Version 7 had the same flaw; it showed only when a seed's first draws did not settle the judge. The `plans` figure of `generator-stats.ts` now includes that credit (about +5 a design), so it was not used for the comparison above.

**Left.** Petal rings whose petal is one stitch wide, on gap axes, cannot keep the mirror at layer level (16 of the 26 remaining losses). A fix would let the ring double its anchor (two-stitch petal base) or move the ring one round; that changes the petal's look and is left for a later engine.

**Contact sheets.** `docs/feedback/2026-12-11-gen-doily-v7-before.jpg` and `…-v8-after.jpg` (seeds 1–20, 15 cm). Rotation-only seeds are identical; mirror-asked seeds go from 8 of 14 D12 to 13 of 14.

### Mandala (default size 30 cm, worsted, seeds 1–100)

D*n* of asked 59/78 → 60/78; within 10 % 97 → 97; flat 100 → 100; median time 1.19 → 1.28 s (loaded); plans median 27 → 27. The mandala's losses were never in the layers engine 8 changes (none in rays, covered, net or wedges); 11 of its 18 are petal rings, as above. Version 6 exists so that one engine serves both designers.

### Ovals (G12)

**Symmetry.** Cause in the generator: the even spread put an end's increase pair one place off the end's middle; picot edges were counted from the round start; side beads were paired from the side's start; and a skip always came after its dc. So rounds were symmetric only under the half turn (C2) or not at all. Now increases are spread symmetrically about each end's middle, picots are placed symmetrically within each side and end, beads land alike from either end of a side, a skip past an end's middle is written `sk next st, dc in next st, ch 1`, and the header is read with the foundation chain as a line. Grid of 120 ovals (sc/hdc/dc × foundation 7, 10, 13, 16, 22 × 4 round lists × thread/worsted): D2 0 → 118, C2 44 → 0, other 76 → 2; not flat 0 → 0. All three oval presets now read and declare D2; their frozen text is unchanged (`data/presets`).

**"Blocks flat" for an oval with extra side increases (report only; rules and sim unchanged).** Reproduced with a 3-round sc oval (foundation ch 19) whose Rnd 3 adds 3 extra sc on each straight side (50 → 56 sts): the count rule reads Rnd 3 as ruffled (e = 0.12, "the straight sides will wave … +19 %"), while `blockFlat` says "Blocks flat" with a needed stretch of 0.029 and then appends "The two disagree — a swatch would settle it". The plain oval (50 sts) gives flat / blocks flat. Likely cause: the count rule holds the oval's outline (straight sides, round ends) and compares each side with the side below; the spring network keeps only stitch lengths, so the extra side length can bow the sides outward and round the piece toward an ellipse, which costs about 3 % stretch. Both are right about different things: the piece can be pinned flat, but not as the same oval. A fix would have the blocked verdict say when the outline it finds is not the intended one (e.g. compare the blocked sides with a straight line), not change either rule.

### Catalogue (`core/mine/catalogue.json`): plan (done 2026-12-11, see "Done" below)

Regenerating the catalogue (`npm run mine:corpus`) changes the reconstruction specs of several vintage pieces. The "After vintage pieces" presets are keyed by `presetKey(afterPick(slug, recon))` (`app/src/app/frozen/catalog.ts`), so a changed `recon` gives a new key: the old frozen text would be orphaned and `presets:freeze -- --check` would report new, unfrozen presets. It is not clearly safe to do in this sprint, because:

1. "More like this" and the guided rebuild on the vintage page read the live catalogue, so the same seed would give a different design (needs a vintage sampler version bump and pinned catalogue reads for older versions);
2. new pieces (Corticelli No. 449, the plate doily, the pinwheel, Mee's fan wheel, Orr's star doily) would be new presets, so the count would rise above 241, which needs the owner's agreement;
3. `mine.test.ts` and `priors.test.ts` hold floors over the corpus that would have to be re-checked, not just updated.

Proposed steps:

1. **Pin the after-preset specs.** Write today's `{slug → recon}` for every vintage piece with a frozen after-preset to `app/src/app/frozen/after-pins.json` (generated once from the current catalogue, then never rewritten for an existing slug). `catalog.ts` and `vintage.tsx` build `afterPick(slug, pins[slug] ?? live.recon)`. Keys of the 72 frozen after-presets then stay identical by construction; add a tripwire test that every pinned key is in the manifest.
2. **Regenerate the catalogue.** Run `npm run mine:corpus`; check `presets:freeze -- --check` still says 241 match (it would, by step 1), and diff `mine.test` / `priors.test` floors, explaining every change.
3. **Live reconstructions.** Pieces whose recon improved show the improved version as a new preset id (`after:<slug>@2` or similar), frozen as a new preset once the owner agrees to a count above 241; the old id keeps its frozen text. Key aliases in `frozen.ts` are not needed with pins and would hide a real key change, so they are not proposed.
4. **Samplers.** `vintagePriors(version)` is already pinned. Bump the vintage "more like this" version, keeping the old version reading the pinned specs, so a saved seed still gives the same design.

**Done (2026-12-11, owner approved a count above 241).**

1. `app/src/app/frozen/after-pins.json` (append-only; `after.ts`, `npm run after:pins`) holds the 72 after-presets' reconstructions as they were frozen; `catalog.ts`, the designer's list, `?after=`, "more like this" and the Vintage page read the pins, never the live `recon`. `after-pins.test.ts` records a hash of the pins at each append and checks every pin is frozen under the key the page asks for. `presets:freeze -- --check` reported 241 matching after the regeneration.
2. `npm run mine:corpus`: 94 patterns, 72 reconstructions as before; 299 → 365 of 627 rounds exact, 429 → 494 same technique. Seven pieces rebuild differently. `mine.test` floors are computed from the live reconstruction (unchanged by the catalogue file) and pass; the sampler floors (≥ 13 vintage patterns, ≥ 10 prior pieces, ≥ 10 reconstructions) read 74 / 72 / 72 before and after; `priors.test`'s "moved" check is 6 of 6 seeds before and after. No floor moved.
3. Two of the seven pass the new-preset checks (0 errors, flat by v0.4.4 on every round, chart faithful) and are new presets: `after:vintage-mee-doily-fan-wheel-8@2` (exact 1 → 5 of 10) and `after:vintage-priscilla-plate-doily-15@2` (8 → 9 of 20). The other five are not offered: Corticelli wedge wheel (Rnd 12 ruffle), H&M pinwheel (Rnds 3–6 ruffle), Orr star doily (Rnds 2–12 ruffle) and Mee wedge wheel (Rnds 3, 10 cup) — the first three exactly as the check reads their sources; Kerzman ridged square (Rnds 3–4 ruffle, its source is flat). 243 presets.
4. Vintage sampler version 4 (`priors-v4.json`, 72 pieces, 10 books; "more like this" varies the newest pin as of version 4). Versions 1–3 keep their weights and the first pins.

