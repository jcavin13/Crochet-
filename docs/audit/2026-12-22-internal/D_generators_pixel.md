# Audit D: generators and pixel designer (commit 1ba87e9)

Scripts and raw output: the folder `D/` beside this file. Run scripts from `app/` with
`npx tsx --tsconfig tsconfig.json $D/<script>.ts`; `$D/src` is a link to the worktree's `app/src`.
Machine load was 7-17 on 4 cores, so wall times are inflated. CPU times are given where they matter.
**No size, flatness or drift figure here has been compared with real crochet.** They are the app's
model, or my own geometry.

## Findings

| id | severity | area | claim | known by | reproduction |
|---|---|---|---|---|---|
| D1 | high | doily designer | "Stitch heights" is only partly obeyed, silently. With sc only, 19 of 20 surprise designs still contain dc, 11 tr, 5 dtr; no warning mentions heights. It also breaks some centres: 3 of 20 begin with a magic ring of 32-35 sc | ran | `gen.ts doily 1-20 out.jsonl any=true 'heights=["sc"]'`, then `cmp.py`; seeds 1, 8, 14 |
| D2 | high | snowflake designer | The same seed can give a different pattern depending on which snowflakes were made earlier in the session. Cause found and proved: incomplete cache key | ran | `snoworder.ts 66` against `snoworder.ts 66 $(seq 1 65)` |
| D3 | medium | doily designer | "Fewest / Most rounds" counts layers before the engine adds rounds. 3-4 gives 7-10 rounds; 16-16 gives 23-29 (20 seeds each, none in range) | ran | `gen.ts doily 1-20 out.jsonl any=true roundsMin=3 roundsMax=4` |
| D4 | medium | doily designer | "Texture" does nothing visible to a surprise design: fully solid and fully lacy gave identical instructions for 19 of 20 seeds | ran | same with `lacy=0` and `lacy=1`; `cmp.py` |
| D5 | medium | doily designer | Large surprise doilies block the page: 40 cm, seed 3 needs 114.5 s of CPU and seed 6 95.2 s, computed during render | ran + read | `slowd.ts 40 3 6` |
| D6 | medium | pixel relief | Bobbles are made on whichever side faces the maker and the text never says to push them through. All 14 bobble designs in 60 flat relief seeds mix both sides, so the dots come out on both faces | ran; craft consequence inferred | `bob.ts` |
| D7 | low | round pixel | "0 wrong cells" proves stitch order round the ring, not position. If stitches stack strictly, pictures shear by about 2 cells by Rnd 8. Decision 95 states the assumption; the count is still easy to misread | ran | `drift.ts` |
| D8 | medium | mandala designer | The size slider starts at 10 cm, which the sampler cannot reach: 15 of 15 seeds are over by more than 10 %, up to 18.1 cm. At 15 cm, 5 of 15. No warning says so (the header does show "of 10 cm") | ran | `gen.ts mandala 1-15 out.jsonl any=true targetCm=10` |
| D9 | low | doily, mandala | Order 24 yields designs that are not flat: 2 of 10 doilies at 15 cm, 5 of 10 mandalas at 30 cm, always Rnd 2. The designs carry a "Rnd 2 will cup / ruffle" warning, so it is disclosed | ran | `symmetry=24` |
| D10 | low | pixel editor | "Surprise me" on round tapestry with an hdc or dc base silently returns sc | ran | `editor.ts` |
| D11 | low | variety | Near-twins: mandala seeds 63, 111, 127 share 12 of 13 rounds; 22 of 100 round-filet seeds have an identical twin; 600 edging seeds give 577 distinct instruction texts | ran | `variety.py`, `same.py`, `pixdup.ts 100` |
| D12 | low | round relief | Moving increases off textured stitches bunches them. With even spacing, 6 of 40 seeds have a ring that lands nearest the neighbouring cell; worst drift 0.76 cell | ran | `relrot.ts`, `reldrift.ts` |
| D13 | low | wording | Patterns are correct but tiring to follow in places (see Q5.2) | ran + read | `lint.py`, `show.py` |

### D1. Stitch heights
The buttons sit in the settings card shown in every mode (`DoilyDesigner.tsx`, "Stitch heights the
designer may use"). `allowedHeights` (`motifkit.ts:427`) applies them to some layers; hub, petal,
fan and border layers use their own stitches. I found no mention in `issues.md` or `decisions.md`.

    d_sconly heights ["sc"]: designs using dc 19, hdc 13, sc 20, tr 11, dtr 5 (of 20)
    sc-only: any warning mentions heights 0
    seed 1, default:  Rnd 1: ch 22, join to form ring, ch 4 (counts as tr), 32 tr in ring, join. (33)
    seed 1, sc only:  Rnd 1: mr, ch 1, 33 sc in ring, join. (33)

33 sc cannot be drawn up flat round a magic ring. None of the three was marked unflat or warned. In
300 default doilies and 160 mandalas no magic ring held more than 1.5 times my rule-of-thumb count
(sc 8, hdc 12, dc 16, tr 22), so the restricted setting causes it.

### D2. Snowflake seeds depend on history
`snowflake/build.ts:409`: the key of `tautCache` holds points, yarn, body, anchor kinds and network.
The cached value also uses `spec.arm.length`, `spec.minor.length` (in `reach`) and `spec.valley` (in
`probeCh`). The first snowflake with a given body fixes the value for all later ones.

    seeds 1-200 forward against backward, original:  stitch differences 52, 66, 141 (6 more: only measurements)
    the same with arm.length, minor.length, valley added to the key:  none
    original forward against extended key:  13 of 200 differ (45 66 114 115 138 145 155 160 164 171 187 189 193)
    seed 66 alone: ch 10 arms; after seeds 1-65: ch 11 arms

This breaks decision 65 ("a random seed is deterministic within one app version"). Saved designs keep
their text, so they are safe; a seed typed in again is not. The edit was temporary and is restored.
The longer key means fewer cache hits and a clearly slower sweep, so a fix should budget for that.

### D3. Round range
Known issue G11 closed this by hiding the sliders when a size is set. With no size they remain and
still miss: the drawn layer count is respected but straightening and multi-round layers are added.

    d_r3  (3-4):   rounds 9 9 9 8 9 10 9 10 10 9 7 10 8 8 10 8 10 9 8 8
    d_r16 (16-16): rounds 23 23 26 27 23 28 29 25 28 28 28 25 27 27 25 25 27 26 26 23

### D4. Texture
The hint says it "breaks ties between flat choices: longer chains when lacy". Mean loop length was 4.13
(solid) and 4.17 (lacy); rounds with chain spaces 44 % both ways. The label "solid ... lacy" promises more.

### D5. Slow seeds
G8 records 5-7 s medians at 30 cm; this is far worse. The slider goes to 60 cm (not tried).
`DoilyDesigner.tsx` runs the generator in `useMemo` ("the generator runs during render").

    40 cm seed 3: wall 129.4 s, cpu 114.5 s (all in the draw), 35.6 cm
    40 cm seed 6: wall 103.6 s, cpu 95.2 s, 36.9 cm
    40 cm, 12 seeds: wall p50 30 s, max 214 s

Others (wall): doily 15 cm p50 4.0 s / 1.4 s in two batches, max 30.3 s; mandala 30 cm first batch
p50 1.7 s, max 12.1 s; motif seed 56 14.7 s CPU including start-up; edging, pixel and blanket under 1.2 s.

### D6. Bobbles
A 5-dc bobble stands away from the maker. The sc example puts all 32 on wrong-side rows, which is right.
The round "bobble rosette" makes all 36 on right-side rounds, so they stand at the back unless pushed
through. On dc ground (one row per square) seeds 3-7 and 9 others alternate. `specialStitchNote`
(`writers.ts:277-296`) explains the stitch, not the side. No yarn test was made.

## Q5.1 Do the three goals squeeze out variety?
Somewhat, more for mandalas. I reduced each design to its stitches round by round (rotation and mirror
removed) and compared 160 judged designs with 160 unjudged first draws.

| | doily 15 cm raw | judged | mandala 30 cm raw | judged |
|---|---|---|---|---|
| designs with an unflat round | 38 | 0 | 37 | 0 |
| more than 10 % off size | 36 | 0 | 73 | 3 |
| mirror-symmetric | 69 | 93 | 76 | 106 |
| seeds with a neighbour sharing half its rounds | 29 | 45 | 100 | 124 |
| pairs sharing half their rounds | 20 | 47 | 104 | 183 |
| distinct first two rounds | 63 | 52 | 46 | 28 |
| distinct rounds overall | 603 | 589 | 373 | 294 |

What goes is ornament. Petal rings fall from 75 to 51 (doily) and 78 to 45 (mandala), mandala roses 20 to
8, doily stations 18 to 5. Meshes and rays rise (mandala rays 66 to 105). No two whole designs were
identical. Caveat: the two sets do not always use the same draw per seed.

Mirror was asked for and lost in 24 of 117 doilies at 15 cm (the known G10 rate). The order was right in
every doily and mandala.

## Q5.2 Read with a hook in hand
Read: doilies 2, 3, 7, 11; mandalas 1, 4; snowflakes 1, 2 (4 cm), 7; motifs 1, 5; edgings 1, 4, 9;
hexagon and circle-to-square blankets; moss throw 25; one oval. All can be worked; most a crocheter would enjoy.

- Doily 2, Rnds 9-11: 49 ch-2 loops, 49 again, then 98 ch-2 loops. The app calls it flat at +79 % and says
  "expect long, floppy loops", but a ch-2 loop has nothing to give. The author would use fewer or longer
  loops. 25 of 160 doilies at 15 cm carry a loop warning of 35 % or more, up to +157 %.
- Doily 2, Rnds 13, 16, 17: ten or more unequal skips written out twice; hard to keep one's place. 69 of 160
  doilies at 15 cm have a line over 500 characters, the longest 2,186.
- A plain round is written `sc in next 14 sts, *sc in next 15 sts* x9` where "sc in each st around" would do;
  a star repeat of one plain run occurs in 94 of 160.
- Skips come in pairs: `sk 1 st, sk next ch-4 sp` (20 of 160 doilies, 64 of 600 edgings).
- Motif 1 and 5: `sc in next 12 sts` passes over ch-1 spaces without saying so. Edging 1 likewise passes
  over picot rings.
- Doily 7: `(sc, 2 sc, sc) in same sp` is 4 sc.
- Snowflake 1: ch 5 on one side of each small point and ch 8 on the other. 41 of the 69 snowflakes with small
  points have unequal bridges in the text; the docs already say most read as rotation-only.
- Oval, 5 rounds: Rnds 3-5 have no repeats at all; Rnd 4 is 76 stitches spelled out one by one.
- Moss throw: even and odd rows on separate lines (`Rows 2-8 (even)`, `Rows 3-7 (odd)`), so the maker jumps
  between lines at each turn, and the colour letter is on only one of the pair.
- Motif notes read "A octagon motif" (`motif/design.ts:862`).

## Q7.1 Drift in round pixel pieces
Largest distance between a stitch and its drawn cell, after the best single turn of the whole piece.

| piece | strictly above parent | evenly spread |
|---|---|---|
| 12-ring plan, Rnd 7 / 8 / 12 | 1.91 / 2.25 / 3.63 cells | 0.23 or less (0.36 if fixed at the join) |
| star mat | 2.17; 29.4 % of the area shows the other colour | 0.19; 1.6 % |
| back-loop pinwheel | 1.50; 24.7 % | 0.16; 2.0 % |
| ribbed wheel (relief) | 1.75; 13.9 % | 0.01; 0 % |
| bobble rosette (relief) | 1.38; 6.6 % | 0; 0 % |
| bullseye | 1.83; 0 % | 0.19; 0 % |
| 20 tapestry seeds, 8 rings | 2.17; median 13.7 %, max 36.0 % | 0.19; median 2.3 % |

The brief's 0.9 cell by round 7 is low for strict stacking: I get 1.9. Even spacing is the likelier fabric
(inferred: equal stitches must fill the circumference and posts lean to allow it) and it favours the drawn
chart. The larger unknown is the lean of unturned rounds: the app's own assumed 0.35 stitch a round would be
about 2.5-2.8 cells by Rnd 8. One worked star mat, photographed, would settle both.

## Q7.2 Text against chart
Flat (diamond coaster) and round (star mat): I expanded the words with a script using no project code
(`byhand.py`). Coaster 18 rows, 0 wrong. Star mat 8 rounds, 0 wrong, the join stitch always on the same
cell. One ambiguity: Rnd 7 ends in C and Rnd 8 is labelled (A), but nothing says which colour makes the join.

## Rebuilt pictures
From what each stitch is worked into, not the project's checker (`pixrecon.ts 25`):

    19 examples, US and UK: 4,623 cells each, 0 wrong
    25 seeds each: tapestry 7,200, c2c 3,600, filet 5,600, relief 7,200, round tapestry 4,200, round filet 3,150: 0 wrong
    75 random grids each: four flat kinds 3,734; round tapestry 20,046 in each of four modes; round filet 5,555: 0 wrong
    round relief (relrot.ts): 40 seeds, 13,440 cells: 0 wrong in stitch order; 168 cells in 6 seeds sit one place round (D12)
    control: two unequal neighbours swapped in 18 examples: caught 18 of 18

`pixrecon.ts` also prints "wrong" cells for round relief. That is my script choosing the wrong turn per ring;
use `relrot.ts`. The project's `verifyPixelGraph` reports 489 false wrong cells on 60 random round-relief grids.
Only tests call it, so users never see that.

## Checked, found nothing
- No sweep threw, and no doily, mandala, snowflake, motif or edging gave a compiler diagnostic.
- Determinism: doily (6 seeds), mandala (6), motif (5), edging (21) and seven pixel techniques (3 each) repeat exactly.
- Sizes: doily 15 cm within 10 % in 160 of 160; mandala 30 cm 157 of 160; snowflake 8 and 12 cm all within 1 cm
  (at 4 cm, 5 of 40 are 1-1.8 cm over and one has an unflat round).
- Bowl target: every design cups at the edge as asked. Mandalas use all their colours. Motif shape and rounds honoured.
- Ovals: 168 settings, no diagnostics, all flat by the rule and all D2.
- Blankets: 80 seeds, finished size within 2.7 %. Pieces over 50,000 stitches (29 of 99 size and stitch
  combinations, one surprise throw) do not compile, but the studio says so plainly; not a finding.

## Not looked at
Vintage "after" and "more like this" draws, amigurumi, layer-by-layer building, the 3D view, the running app in
a browser, image import, doilies above 40 cm, UK terms outside pixel. Earlier audits were only searched for
overlap, not read.
