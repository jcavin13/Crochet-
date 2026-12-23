# Lace audit cycles

Repeated audits of blocking: draw a varied sample, block every piece as the app does, list and look at what goes wrong,
fix, and measure the same pieces again. Nothing here changes the engine. The limits are this audit's own alarm limits,
never the app's thresholds.

## Running a cycle

From `app/`:

```
npx tsx ../docs/audit/lace-cycles/sample.ts 2                    # draw cycle 2 (about 1.5 min); commit samples/2.json
npx tsx ../docs/audit/lace-cycles/measure.ts control control-2a  # the control set, 1 to 1.5 min
npx tsx ../docs/audit/lace-cycles/measure.ts 2 2-before          # the cycle, 8 min on two processes
npx tsx ../docs/audit/lace-cycles/report.ts 2-before             # verdicts, flags by family, pieces to open first
npx tsx ../docs/audit/lace-cycles/sheet.ts 2-before              # a sheet per measure, worst first; look at all of them
npx tsx ../docs/audit/lace-cycles/sheet.ts 2-before everything   # every piece: numbers miss things
#   … fix the engine …
npx tsx ../docs/audit/lace-cycles/measure.ts 2 2-after
npx tsx ../docs/audit/lace-cycles/compare.ts 2-before 2-after
npx tsx ../docs/audit/lace-cycles/compare.ts control-before <control run after the fix>
```

- Samples are committed with their pattern text, so a later generator change cannot change them. Rerun earlier cycles'
  samples too: 1-before and control-before (engine at 9e96327) are in `results/`; `report` and `compare` find them.
- Runs go to `out/` (ignored by git). Copy a run worth keeping to `results/<name>.jsonl`; without its positions
  (`out/runs/<run>/pos/`) no pictures can be drawn from it.
- `measure.ts` resumes: the same command skips pieces already stored. `--limit` is seconds per piece (240), `--jobs` 1 or
  2, `--only text` picks ids. A piece that fails or runs out of time is stored as an error and counts as flagged.
- Use a new run name after every engine change; a run name never mixes engines.
- `sheet.ts <run> list:id,id` draws chosen pieces (up to four: twice as large), `--mark crossings` puts red dots on the
  stitches a measure counted, `--layout` draws the flat layout the solve started from. That last one tells a wrong layout
  from a wrong solve.
- Same engine, same numbers: 35 pieces measured twice gave identical lines apart from the time.

## What is measured

Everything is read off the drawn positions, against the flat layout and the stitch table, not against the solver's springs:
those can be fitted to a wrong layout and then report no strain (`made/rows-doubled` does exactly this).

| flag | measure | limit | highest on the ordinary good pieces |
|---|---|---|---|
| offset | centre of each closed round against the edge's, less what the layout has, share of the edge's radius | 0.1 | 0.08 (classic granny) |
| uneven | distance of a stitch from the mean place of its copies in the other repeats, 90 % value, stitch widths | 0.9 | 0.78 (classic granny) |
| crossings | yarn links that cross now and not in the layout, same layer, well inside both links, laps of crowded petals left out, per 100 nodes | 2 | 0.8 (2 x 2 granny project) |
| overlaps | stitch tops under 0.35 of a width apart that were not in the layout, per 100 nodes | 2.5 | 0; a good snowflake reaches 2.4 where its arms fold |
| long | drawn length over the stitch table's height, worst stitch (named) | 2.6 | 1.68; shell and petal edges reach 2.55 |
| squashed | the same, inverted | 2.5 | 1.05 |
| chains | a chain run's drawn length over its chains' width | 1.35 | 1.29 (mesh) |
| inside | pins with less than 30 degrees of open space beside them | 1 pin | 0 |
| gap | widest pin gap over the usual one or 25 mm, whichever is more (the mouth of an open frame left out) | 2.5 | 1.9 (sc rows) |
| bare | corners or points of the edge (under 120 degrees) with no pin within 2.5 widths | 1 | 0 |
| wave | the edge's extra length of path over the layout's | 0.15 | 0.01 |

Also flagged: words that contradict the piece, an unsettled solve, no layout, a join that is not flat, a join gap over
0.25. Stored without a flag: the app's exact words, stretch, size shown, time, the stitch-count rule's worst round.

**Limits.** "Ordinary good pieces" are the control set's plain discs, sc and dc rows, mesh, filet, grannies, solid hexagon,
octagon, ovals and the bordered 2 x 2 project, all looked at. Each limit is above the highest of them, by a quarter or more
except `offset`, `uneven` and `chains`, where the granny square and the mesh come close. A limit was then kept only if the
control pieces just above it looked wrong. `long` is set by fans instead: the outer stitches of a good shell are drawn 2 to
2.5 times their height.

**Crowded petals** (`petalLaps`, added after cycle 1). In a layered rose a round of petals with nothing worked into it, the
next round behind it, may be wider than the circle it reaches; its petals then lie over their neighbours, as in life. Their
crossings and overlaps with each other and with each other's loops are stored apart (`petals`) and raise no flag. A petal
crossing itself or its own loop still counts.

**What a piece should do** (`expect`): `flat` lies flat by construction, `made` is published or designed to lie flat (a hint,
not proof), `full` was given far too many stitches, `tight` far too few, `unknown`. `verdicts-contradict.png` lists `flat` and
`made` pieces that read NO and `full` pieces that read FLAT or FIRM. For a mildly frilled edge FIRM can be fair.

## Known weak spots

- `bare` also marks the round loops between a snowflake's arms, and picots beside a pinned one. Judge by eye.
- `long` marks graduated fans and corner shells, whose layout draws short stitches as long as tall ones. That is a drawing
  fault more than a blocking one.
- `uneven` needs repeats the engine finds, so many round pieces have none. `offset` skips rows, edgings and one-round pieces.
- Joins are read in the free state, as the app shows them; pieces over the app's limit or over 90 s have no join words.
- Cycle samples share a few library pieces: families with few presets repeat (9 of 130 between cycles 1 and 2).
- Times depend on what else the machine runs. Compare them only when they differ several times over.

## The control set at 9e96327

35 pieces, 20 without a flag, among them every plain disc, row, mesh, filet, motif and oval that is not deliberately too
full. Pictures: `img/control-1.jpg`,
`img/control-2.jpg`. Both known faults are flagged: the column wheel (middle 9.7 mm, 18 % of the radius, off centre; also
uneven, tangled, two points without a pin) and `c2c-square` (see `C2C.md`). Others looked at: `rows-doubled` reads flat with
stitches drawn 10.6 times their height; `pineapple-ring` and `rundall-fan-medallion-4` are tangled where marked;
`c2c_square_5` has its last tile folded over its pins.

Cycle 1: 130 pieces, 65 flagged, 10 with contradictory words. It has not been worked through.

Second pair of fixes (`results/*-after2.jsonl`). Layered roses: about two thirds of the marked crossings were petals lying
over their neighbours, a fault of the measure (`img/roses-before.jpg`, `img/roses-after.jpg`: the pieces are the same, the
marks are not). What is left is real: in the two roses whose petals need three to four times their circle, the petals press
the loops under them into folds, because the flat solve has no way up. Crosswise frames: laid closed, and pinned at every
scallop (`img/crosswise-before.jpg`, `img/crosswise-after.jpg`). The `gap` measure changed at the same time: small pins
close together no longer make an ordinary gap look wide.

Third fix (`results/*-after3.jsonl`, SPEC_NOTES N33), from looking at the Mee block wheel in the app. Its last round, worked
into the chains of the loops one by one, had no shears between the blocks, so its stitches slid along one another: the edge
stepped by 1.5 to 2 mm at the blocks' ends, and the three blocks without a pin sank by 1.5 mm
(`img/block-wheel-yarn-before-after.jpg`; `img/loop-chains-before-after.jpg` for two others). `after3` also holds the step up into a round
(N31), merged between the two runs; of the pieces both sets share, N33 changes only the column wheel, the
antimacassar circle, chain-lace, the two corner-to-corner squares and `new/c2c-border`. Pinning every repeat alike (9, 18 or 27 pins
for the 17 of the even spacing) was tried on the block wheel: 18 were no better and 9 worse, so the pins are as they were.

Loop wheel (SPEC_NOTES N35, `img/loop-wheel-pins.jpg`: 16 even pins, 20 pins at every second loop, and the same with the
join's N34, not yet on this branch): the edge is too full by the pattern, 18 % at the chart size and about 60 % at the size the app
pins it at. Alike pins make the lobes alike; they do not take the fullness out. It still reads "blocks flat", because the count
rule calls the round flat (it stands on loops) and the wave measure (N29) looks only at rounds that rule calls too full;
this audit's `wave` reads 0.43 to 0.49. `vintage-beeton-antimacassar-circle-8` reads "can't judge" since N33 with its shape
hardly changed: its natural size was 75.1 % of the chart, the smallest size tried is 73.9 %, and the shears in its last
round now make the pins pull there already (0.0105, limit 0.007; 0.0056 before).

Cycle 2, round pieces and motifs (`results/*cycle2-round.jsonl`, `2-round.jsonl`; SPEC_NOTES N36 and N37; `img/triangle-square-yarn.jpg`).
A polygon's layout stopped at the first round of unlike stitch heights, so the later rounds of `motif-triangle-926483` were heaped
on the fourth, and `motif-square-985977` and `motif-octagon-598218` were drawn as discs. Polygons and ovals are now pinned
about their own centre, evenly, each corner at its middle. `samples/polygons.json` is every other polygon and oval of the library and 48 new
motifs (75 pieces, half a minute): over the crossings limit 17 -> 12, overlaps 9 -> 4, waves 9 -> 4. Worse there: `motif/fan-border-square`
(three pins inside, though crossings fell from 27.6 to 6.6) and `motif/wheel-square` (crossings 89 -> 105; it was tangled and is).

Read as the pattern's own and left: `mandala-7-434849` (its Rnds 11 to 13 are 1.6 to 2.3 times their circle), `wedge-wheel-8` (last
round 47 % too long; it reads flat because the wave reading takes only rounds of at most a tenth chain), the last rounds of `oval-17-sc`
(15 % too long) and `kerzman-shell-stitch` (80 stitches in every round from the second on: a tube). `beeton-doyley-rosette-8` got its crossings
with N31 in cycle 1; taking N31 back for rounds that end on a chain mends it (7.1 -> 2.7) and spoils `mesh-wheel-8` and `gap-wheel-28`.

## Cycle 2: frames, edgings and joined squares

`results/{1,2,control}-after-edgings.jsonl` (SPEC_NOTES N40, N41, N42, N44; no verdict changed in the three sets),
`img/edgings-before-after.jpg`. On mitred frames every ring, fan and arch leaned over by 45 degrees in the layout, and the pins sat
on the scallops' flanks. Rows of puffs and chains were a fifth longer than the row below. A shell in a crosswise band's
end stitch pushed the band sideways, a step a repeat. Worse than before: `edging/frame-fan-arches` has 12 pins with fabric round
them (3 before) and `wave` 0.23 (0.07); its last row holds 6 stitches over every 4, so its arches do crumple.

Looked at and left, because the picture shows what the text says:

- `new/project-square-brick-3x2-…`: the text seams each row of squares and never one row to the other. The layout planner says so
  to the user ("a side meets two neighbours, half a side each …: these seams stay in words"); this audit's sample drops that
  message. The pieces are drawn apart because they are apart.
- "4 of 4 joins" there, and "2 of 7" on the 3x2 grid, are the words "puckers along the join", not open joins: the gaps are 0. The joint's
  ripple in the free state is 0.41 to 0.44 stitch widths, just over the limit of 0.4.
- `new/edging-687318-repeats`, `new/edging-731649-repeats`: rings of 10 sc every few stitches, with the next row worked past them.
  A ring is wider than its room and lies over the row, in yarn too. The crossings are counted because a ring is not yet a layer.

Open: the crosswise end shells are not all pinned at their tips (the rule for side scallops asks for a chain loop).
Rows with fewer stitches than the row below, as under roll-stitch fans, are laid at their own width and their end stitches are drawn many times too long.

### N43, for the owner to decide (its own commit)

A row narrower than the row below is spread over it. Needed stretch (firm from 10 %, not flat from 20 %):

| edging | without N43 | with N43 | roll 1.25x | 1.5x | 1.75x | 2x | step at its true length, roll 1x |
|---|---|---|---|---|---|---|---|
| `new/edging-419798-repeats` | firm 14 | no 42 | no 28 | firm 19 | firm 17 | firm 12 | flat 4 |
| `new/edging-840745-repeats` | flat 8 | no 32 | no 20 | can't judge 13 | flat 9 | flat 7 | flat 0 |
| `new/edging-854513-repeats` | flat 6 | no 36 | can't judge 17 | flat 6 | flat 7 | flat 6 | flat 3 |
| preset `roll-fans` | firm 12 | no 41 | no 23 | flat 9 | firm 11 | flat 8 | flat 7 |

The same rows with dc in place of the rolls, without and with N43: 2 dc over 4 stitches 6 to 25 (no) and 4 to 17 (can't judge); 3 and 4 dc over 4 unchanged,
flat; over 6, 3 dc 3 to 28 (no), 4 dc 4 to 10 (firm), 5 dc 7 and 7 (flat). Library shell edgings (scallop, corded-shell, v-shell,
cluster-scallop, shell-v-insertion, graduated-fans, knot-shell-v, frame-scallop, crosswise-fan): all flat with and without; `fan-arches` goes from no to flat.
"Step at its true length" is an experiment: a course spring between two stitches of different height rests at the distance between their tops.
Two existing tests fail with this commit and are left as they are, because what they assert is the decision: `blocked12.test.ts` "rolls blocks
flat" (32 %) and `blocked10.test.ts` "crosswise insertion … block flat" (needs 5.1 %, the test allows 5.0).

### N43 with N45, for the owner to decide

N45 makes the experiment a rule: at an edge, a course spring between two stitches of different height rests at the distance between their tops
(`img/roll-fans-n43-n45-yarn.jpg`: now, and with both). Needed stretch:

| edging | neither | N45 only | N43 only | both |
|---|---|---|---|---|
| `new/edging-419798-repeats` | firm 14 | flat 7 | no 42 | flat 7 |
| `new/edging-840745-repeats` | flat 8 | flat 1 | no 32 | flat 3 |
| `new/edging-854513-repeats` | flat 6 | flat 3 | no 36 | flat 5 |
| preset `roll-fans` | firm 12 | flat 1 | no 41 | flat 8 |
| preset `fan-arches` | no (folds) | flat 1 | flat | flat 7 |
| 2 dc over 4 stitches (two samples) | flat 6, 4 | flat 7, 2 | no 25, can't judge 17 | flat 9, 8 |
| 3 dc over 6 | flat 4 | flat 2 | no 28 | can't judge 16 |
| 4 dc over 6 | flat 4 | flat 3 | firm 10 | firm 10 |

The first form of N45 covered every round and turned the presets `mandala/fives` and `fives-checked` into "will not block flat" and about
a dozen flat round pieces into firm: petal rounds inside a doily grew while the round laid level on them did not. It now covers only
stitches nothing later is worked into. Verdicts it still changes in the samples: `mandala/petal-wheel` firm 12 to flat 7;
`new/mandala-7-743070` flat to no (its last round has 336 stitches in 112 one-chain spaces and had 65 crossings, now 290);
`new/mandala-6-928018` flat to no (the petals of round 4 already crossed in the layout, 39 crossings, now 55: close to the line either way).
In the library (the 99 presets and corpus pieces either rule moves), both rules or N45 alone: `petal-wheel` and `triple-whorl` firm to flat,
`roll-fans` firm to flat, `fan-arches` no to flat; `vintage-riego-vine-leaf-3` from "can't judge" to no, a small leaf tangled before and after (156 and 104
crossings). With N43 the narrow rows of `v-shell`, `arch-insertion`, `clover-rings`, `picot-arch-lace`, `shell-v-insertion` and
the generated `744953-repeats-fan`, `640154-` and `6931-repeats-graduated` need 4 to 8 points more stretch and stay flat.
Runs kept: `results/{1,2,3,control}-n45.jsonl` and `-n43-n45.jsonl`.
`blocked12.test.ts` passes again with both; `blocked10.test.ts` "crosswise insertion … block flat" still needs 5.1 % where it allows 5.0, from N43.
Two tests about `vintage-riego-vine-leaf-3` ("can't judge": `simview.test.tsx` A2, `blockwords.test.tsx` B4) fail with N45. All three are left as they are.
The other views, same 99 pieces: "On a table" keeps its class on every piece. The free view changes class on 14, both ways, most of them near a
limit; the four insertions and arches with a narrow middle row (`arch-insertion`, `picot-arch-lace`, `shell-v-insertion`,
`fan-arches`) go from flat to a gentle cup, since the tight row now draws the strip in.
