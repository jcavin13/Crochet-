# Audit 4, area B: the flatness rule v0.4.4 (brief question 3)

Commit 1ba87e9. All numbers are model output at `params: worsted-4_5.0mm` unless stated. No verdict in the app has
been compared with real crochet, so "plainly not flat" below means either (a) far beyond the textbook rate
(about 6 sc / 8 hdc / 12 dc / 16-18 tr a round), or (b) the rule contradicts itself on the same or a fuller fabric,
which needs no swatch. Scripts and raw output: `B/` beside this file. "+N %" = course over the smooth circle
(c / need - 1), not the milder e_min that the verdict uses.

## Findings

| id | sev | claim | known | reproduction |
|---|---|---|---|---|
| B1 | **high** | **Overfull rounds worked into spaces read flat, and the fuller the round below, the more is allowed.** 8 dc in each of 24 ch-1 sps (192 dc, +295 %) reads `flat (packed)`, and so do the next two plain rounds. 4 dc per space ends in `ruffle`; doubling to 8 makes it `flat`. Sweep: spaces at +7 / +24 / +42 % below allow up to 11 / 17 / 21 dc per space (+443 / +876 / +1280 %). | ran | `t2.ts`, `t7.ts`, `t11.ts` |
| B2 | **high** | **The designers ship such rounds as "flat".** Mandala seed 4 (30 cm, random), last round: 480 sts, 3.7x the smooth circle, printed "Rnd 14 lies flat: its fans scallop the edge (+270 % ...)", label plain `flat`. Seed 9 the same (+244 %). Doily seed 11 Rnd 34: plain sc, 672 sts, +68 %, `flat (packed)`. | ran | `gen1.ts 4 38`, `gen.ts` |
| B3 | **high** | **One stitch changed in the last round turns a ruffling square flat, in every earlier round too.** Solid dc square, corners (3 dc, ch 2, 3 dc), 6 rounds, then sc with `3 sc in next ch-2 sp` at the corners: 6 of 7 rounds ruffle (+18...+44 %). With `2 sc in ...`: no round ruffles ("flat", "after blocking", "packed"). Same for hexagon (2 dc, ch 2, 2 dc) and triangle (4 dc...). | ran | `t6.ts` |
| B4 | **high** | **Packing spreads to the whole round and never ends.** If any stitch of an overfull round sits in a space, the whole round is marked packed (`packedTops`), so every plain one-to-one round above may shrink to 60 % too, indefinitely. It is why B3's plain dc rounds read "pushed together on the chain" although they are not on a chain, and why doily seed 11 Rnd 34 passes. | ran + read index.ts (`packedTops.add(ri)`, `spaceLeg`) | `t7.ts` |
| B5 | **high** | **2/3 cliff in the scallop rule: adding stitches flips ruffle to flat.** 12 dc, then 30 dc (six 3s, six 2s): `ruffle +25 %`. 31 dc: `flat`. 36 dc (`3 dc in each st around`, textbook 24): "lies flat: its fans scallop the edge (+50 %)". On 48 dc: `3 dc in 1 st, dc in next 2` ruffles (+34 %), the fuller `3 dc in 1 st, dc in next st` (+61 %) is "flat after blocking". | ran | `t2.ts` T2a, `t9.ts` D |
| B6 | medium | **The assistant exploits B5: for a ruffling round it offers more stitches.** For the 30-dc round the third fix is "work 4 dc instead of 3 dc in each stitch" -> 42 dc, "flat after blocking". | ran | `t10.ts` part 3 |
| B7 | medium | **Headlines are surer than the rows.** Editor: "Every round lies flat" (green tick) counts loose-loop and packed rounds; only after-blocking is mentioned (FlatnessCard.tsx:86, `needsFix(r)`). Chart page: solid "Flat / Every round lies flat" for packed and after-blocking rounds (chart/index.tsx:381). Doily `OverallBadge` ignores packed: "Lies flat". A round needing +2035 % of loop slack gets the editor's tick. | read; loop case ran `t8.ts` | |
| B8 | medium | **The chart contradicts the list beside it.** The band is judged by v0.4.3 (chart/layout.ts:239 passes no rule), the list by v0.4.4, though the spec says the chart shows v0.4.4. 36 sc in a ch-6 ring: band `flat (packed)`, list `ruffle`. 60 sc and the crowded-points round likewise. | ran | `t10.ts` part 2 |
| B9 | medium | **The circle rule never asks where the increases are.** All six increases in one stitch every round (7 sc in one st, rest plain, 8 rounds): all "lies flat". All on one half: the same. sc oval with all six at one end: the same. Only oval *sides* are checked; the spec's "the total check already holds the ends to it" holds the sum of the two ends, not each. That these buckle is geometry, not measured. | ran | `t8.ts`, `t9.ts` E |
| B10 | medium | **Undeclared polygons depend on the last round.** The detector needs corners in the last round, so a final plain, mesh or shell round turns a flat square into a circle. A truly flat dc square then reads "loose loops" / "packed" (+11...+23 %) round by round; the sc square "about 8 stitches over flat". The "Mark it as a square" hint appears after a 2-sc-corner round, but not after a mesh round. | ran | `t4.ts`, `t6.ts`, `t10.ts` part 1 |
| B11 | medium | **A chain-loop round cannot ruffle through its chains, and this now compounds.** `(sc, ch 5, sc, ch 5) in each loop`, doubling every round: +104 %, +210 % `loose loops`, +409 % `packed`; `ruffle` only at +772 %. The single-round case is recorded (issues F1, spec "finding"); new here is that three doublings pass. | ran | `t8.ts` |
| B12 | low | **Any count in a magic ring "lies flat"**: 100 and 300 sc in `mr` included. By design in the spec, but the message is unqualified. | ran | `t1.ts` |
| B13 | low | **Alternate-round increases are called cups**: dc 12, 24, 24, 48, 48 gives -33 % and -20 %. Declared polygons get a "plain round" allowance, circles do not. Whether such a circle blocks flat is for a swatch. | ran | `t8.ts` |
| B14 | low | **TS and lab differ beyond the documented gaps.** `spec/fixtures/extra/earlier/ring_round.cro` Rnd 3: app `cup` (e -27 %), lab `flat` (e +72 %): the lab does not place stitches worked into a mid-round ring's cover. Three other patterns differ in e_min only, no verdict change, cause not found. | ran | `parity.py` |

### Causes

**B1.** Three allowances multiply: scallop (needMax up to 1.57x), packing (/0.6) and blocking (x1.2), about 3x before
anything is wrong; the sweep shows +193...+218 % passing at spaces that are not overfull. Then the loop-arc cap
`capG = L + hF * loopTurn(L, d)` removes the limit: `d = max(0, need - sumW)/n` falls to 0 when the round below is
full, a ch-1 space is then taken as a closed circle, and every fan on it may be a full circle of stitches. The
neighbouring fan is ignored. needMax/need is **6.11** at mandala seed 4 Rnd 14.

**B3** is B10 (detector) plus B4 (packing): as a circle, a square whose only space stitches are its four corners has
all its plain dc packed.

**Why the corpus never showed this.** The non-flat truth is five pieces: two sc solids that cup, the basket, the
hyperbolic plane and the ruffle shell doily. None is an overfull round into chain spaces or an overfull polygon.
Vintage rounds are all "flat", so each allowance added only ever improved the score.

`docs/issues.md` C-overfull-edgings already records shell edgings 2-3x over-full as a generator matter. New: the
rule passes them as flat, the cause, and that the excess reaches 3.7x.

## Question 3.2: which rules to delete, and what breaks

Toggles put temporarily into `index.ts` (`ablate.py`), then run on 443 single patterns and projects (corpus, fixtures,
presets; 3,759 judged rounds, 342 non-flat). Fixture copies of corpus pieces are counted separately. "Tests" =
failures among the 152 in `src/core/flatness`; most are number goldens.

| change | class changes | of which vintage | tests failing | advice |
|---|---|---|---|---|
| **fan loop-arc cap** (`L + hF*loopTurn`) deleted | 18 | 6 flat->ruffle in 3 Beeton pieces; 2 the other way | 4 | **delete** |
| **packing inherited one round only** | 12 | 7 (hnm pinwheel Rnd 13-17, star-16 Rnd 3, rosette-11 Rnd 3) | **0** | **do** |
| packing inherited only by stitches on packed stitches | 2 | 1 (star-16 Rnd 3) | not run | weaker: B3 then reads "after blocking", still not ruffle |
| inherited packing deleted | 37 | 18 | 1 (golden) | too much |
| **side-by-side groups are not fans** | 2 | 1, ruffle->flat | 1 (golden) | **do** (fixes B5's 12-dc case and most of B6) |
| **no packing on top of scalloping** | 10 | 1 (rosette-6 Rnd 4) | 4 (3+ goldens) | **do** |
| those four together | 42 | 13 flat->ruffle, 2 to flat | not run | 21 preset rounds become ruffles |
| star = circle | 2 | 1 (lady star) | 4 | one-pattern rule |
| polygon side packing | 16 | 8, all the ridged square | 3 | one-pattern rule |
| followed-scallop share | 1 | 1 | 3 | delete candidate |
| picot base radius | **0** | 0 | **0** | delete: nothing sees it |
| chain space on a point | **0** | 0 | 1 | delete candidate |
| mid-ring crowding | 0 | 0 | 1 | no corpus evidence |
| oval side check | 0 | 0 | 1 | keep (geometry; extend to each end) |
| plain-round lag | 2 | 0 | 2 | keep |
| scallops deleted | 45 | 8 flat->ruffle, 3 to flat | not run | keep, bounded |
| packing deleted | 113 | 51 | not run | keep for stitches actually on a chain |
| points deleted | 62 | 16 | not run | keep |
| block_tol = tol | 72 | 24 | 3 | keep |
| ring opening deleted | 8 | 4 | not run | keep until swatches (issue D7 / spec) |

With the four bold changes together: 6 dc per space upward ruffles, the 3.7x-type rounds go, 31-36 dc on 12
ruffles, and B3's square and hexagon ruffle from Rnd 5 on (not yet Rnd 2-4: the detector problem B10 remains).
None of the changes altered a verdict on the five known non-flat pieces. The vintage rounds lost are "works after
blocking" evidence, so this is a trade for the owner, and the rule is frozen until swatches (decision 64). B1, B4 and
B5 are contradictions inside the rule, not tuning, and need no swatch.

Generators under the shipped rule: 40 mandala seeds (535 rounds): 23 flat-labelled rounds over +50 %, 17 packed rounds
in 9 designs. 12 doily seeds (417 rounds): 20 over +50 %, 44 packed rounds in **11 of 12** designs, and 9 rounds in 7
designs pass only through inherited packing (0 lost with the one-round version).

## Question 3.1: checked and found sound

- Solid circles: flat ranges per round at steady state are sc 6 (7 after blocking), hdc 8-9, dc 11-13 (14), tr 16-19
  (20-21), dtr 21-26. These contain the textbook rates; the sizes were chosen for that, so it is not evidence.
- Granny squares, 1 to 9 rounds, declared or not, with 1, 2 or 3 sc or (sc, ch 2, sc) edging: flat throughout.
- Declared or detected dc square, hexagon, triangle, pentagon at textbook corners: flat. Undersized (dc, ch 2, dc)
  square cups, oversized corners ruffle, as long as the polygon is detected.
- 6 dc on every 6 sts, 5 dc on every 4: flat; sc x2 on every stitch ruffles; (sc, ch 3, sc) in every st ruffles.
- Tubes and 6-dc cones cup. Shell and V rounds with the start moved to mid-shell: same classes.
- Lab parity: 456 patterns, both rules, 9,320 rounds: 2 unexplained class differences (one round, both rules, B14) and
  54 border rounds the lab documents as not mirrored.

## Main commands and raw output

```
npx tsx B/t7.ts
  4 dc in each ch-1 sp x24, then 2 plain dc rounds  flat(+97%), flat after blocking(+17%), ruffle(+27%)
  8 dc in each ch-1 sp x24, then 2 plain dc rounds  flat (packed)(+295%), flat (packed)(+48%), flat (packed)(+74%)
  24+6 dc on 12   ruffle(+25%)
  24+7 dc on 12   flat(+30%)
  24+12 dc on 12  flat(+50%)
npx tsx B/t11.ts
  22 ch-1 sps (round below -2%): up to 7 dc per space still not a ruffle (+218% ..., scallop limit 1.7x)
  24 ch-1 sps (round below +7%): up to 11 dc per space still not a ruffle (+443% ..., scallop limit 3.0x)
  32 ch-1 sps (round below +42%): up to 21 dc per space still not a ruffle (+1280% ..., scallop limit 7.1x)
npx tsx B/t6.ts     (percent = e_min for after blocking / ruffle / packed's nominal)
  square (3dc,ch2,3dc) 6r +1 rnd sc, 3sc cor  square/detected flat, ruffle+18%, ruffle+31%, ruffle+37%, ruffle+41%, ruffle+44%, ruffle+43%
  square (3dc,ch2,3dc) 6r +1 rnd sc, 2sc cor  circle/default  flat, flat, flat after blocking+15%, flat (packed)+61%, flat (packed)+67%, flat (packed)+72%, flat (packed)+62%
npx tsx B/gen1.ts 4
  Rnd 14 480 flat eMin -0.64 course/need 3.70 needMax/need 6.11 Rnd 14 lies flat: its fans scallop the edge (+270% over a smooth circle).
npx tsx B/t10.ts
  36 sc in ch-6 ring | band: flat (packed) | list: ruffle
  work 4 dc instead of 3 dc in each stitch -> flat +12% Rnd 2 lies flat after blocking: about 4 stitches over flat
```

Smallest text for B1: `Rnd 1: mr, 12 dc in ring.` / `Rnd 2: 2 dc in each st around.` / `Rnd 3: *dc in next st, ch 1* x24.` /
`Rnd 4: *8 dc in next ch-1 sp* x24.` / `Rnd 5: dc in each st around.` / `Rnd 6: dc in each st around.` (notation 2)

To rerun: scripts hold absolute paths to the auditor's worktree (change `h.ts` and the imports). `t7.ts`, `gen.ts` and
`ablate.ts` import `OFF`, so first run `python3 B/ablate.py on app/src/core/flatness/index.ts`, and `off` after. The
toggle was removed and `git status` is clean. `t3.ts` and part of `t4.ts` contain my own syntax errors; `t5.ts` / `t6.ts`
replace them.

## Not looked at

The blocked or 3D view of any of these cases (so whether the simulation catches B1-B3 is unknown); border and project
join rules; edging row check; motif designer; snowflakes; yarns other than each design's own; front/back post
height (issue J5) beyond one example; whether fixing B1/B4 changes generator seeds. Doily seeds 13-40 (time
limit). `docs/audit/*audit*.md` were only searched for overlaps after my own pass; none found for B1, B3-B5.
