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

## Cycle 3, round pieces

`results/3-round.jsonl` and `results/{1,2,control}-cycle3-round.jsonl` against `3-before`, `1-final2`, `2-final`, `control-final2` (SPEC_NOTES N50
and N51; `img/rosette-6-yarn.jpg`). Four verdicts changed, all from "blocks flat" to "will not block flat" on rows with two or three stitches in each:
`new/full-rows-x2-last-row-only`, `new/full-rows-x3-from-Row-7`, `new/full-short-rows-1-wedge-x3-last-row`, `made/rows-doubled`.
A row's rest lengths are read off the layout, so a row laid twice as wide was at rest there; its fullness is now measured (N50).
A spiral's last chain loop was drawn up to 45 % further out than its sisters (N51): `beeton-doyley-rosette-6` lost the clump at its seam, crossings 29.1 -> 21.6.
The new `uneven` flag on `beeton-doyley-rosette-8` is a first reading, not a loss: its repeats could not be told apart before.

Read as the pattern's own and left:

- `after-vintage-clark-popcorn-belt`: 91 dc in every round from the second to the tenth, a tube; the source is a belt in rows.
- `new/pineapple-pineapple-10` and `-9`: Rnds 5 and 6 are 1.7 to 2.8 and 1.3 to 1.9 times their circle by the count rule. They read flat because the wave reading
  (N29) leaves out rounds with many chains. `new/chain-centre-trellis-9`: 18 tr with ch 3 between on a tight ring.
- `new/mandala-9-66554`: Rnds 8 to 10 are 37 to 66 % too full.
- `after-vintage-white-mat-leaves-8`: Rnd 7 is a solid band worked up one side of each leaf, which pulls the leaves over; the book hangs loops from their points.
- `after-vintage-beeton-doyley-star-16`: Rnds 6 to 9 are 1.2 to 1.3 times their circle at the size it is drawn.

Open: `beeton-doyley-rosette-8` (crossings 7.1 -> 7.0; its loops are 30 % too long and fall to one side), and one small crossing at the picot tip of each arm of
`snowflake/tiny` and `new/snowflake-6-488934`, not looked into.

## N43 and N45: narrow rows and the climb between stitches, in rows only

Adopted 2026-12-23 for patterns worked in rows: see "Rows only" below. The next two parts are the experiments that led there.

### N43 alone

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

### N43 with N45, everywhere

N45 makes the experiment a rule: at an edge, a course spring between two stitches of different height rests at the distance between their tops
Needed stretch:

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

### Rows only (the version adopted)

Both rules act where the graph has no round and the pattern is no project (`inRows`; `spec/physics.md` section 3). It ships with the frame and edging rules
N46 to N48 (next part). Runs `results/{1,2,3,control}-rolls-frames.jsonl` against `*-frames`; picture `img/roll-fans-clover-yarn.jpg`.
The networks and layouts of all 582 round pieces, 33 projects and 30 pieces with rows and rounds (the samples, `polygons`, `data/`, `spec/fixtures`)
are bit for bit as before N43 to N48; 43 of 147 pieces in rows move with N43 and N45. The two mandalas and the vine leaf keep their old verdicts.

| preset | before N43 to N48 | N46 to N48 | all |
|---|---|---|---|
| `roll-fans` | firm 12 %, longest stitch 6.4 heights, 67 crossings per 100 | flat 6 %, 16.9, 0 | flat 7 %, 1.2, 0 |
| `clover-rings` | flat 2 %, 3.0, 0 | flat 1 %, 1.1, 2.6 | the same |
| `fan-arches` | no (folds), 2.8, 16.1 | flat 1 %, 1.3, 4.4 | flat 2 %, 1.3, 9.6 |
| `v-shell` | flat 5 %, 5.5, 0 | flat 6 %, 1.1, 0 | flat 3 %, 1.1, 0 |

Changed verdicts, against `*-frames`: `new/edging-419798-repeats` firm 14 to flat 7 %. In `data/`, against the state before all these rules: `roll-fans` and `fan-arches`.
None got a worse word. Better: `new/edging-840745-repeats` crossings 29.6 -> 4.6, `new/edging-687318-repeats` 26.5 -> 15.8, longest stitch of `new/edging-854513-repeats` 25.3 -> 1.1.
Worse, crossings per 100: `new/edging-472934-repeats` 13 -> 43 and `new/edging-121901-repeats` 27 -> 37 (rings along the edge), `edging/frame-fan-arches` 6.7 -> 9.2 with `wave`
0.14 -> 0.19, `new/edging-510098-frame` 3.3 -> 5.6, `new/edging-31497-frame` 5.4 -> 7.7, `new/edging-950298-frame` 11.9 -> 13.6.

Free view, `data/` before all these rules and now: `vintage-beeton-clover-border` flat to ruffle, `clover-rings` ruffle to flat, `crosswise-frame-2` cup to flat. "On a table": no class
changes. Without N48 the narrow V rows made four insertions and arches cup, and `blocked10.test.ts` needed a wider allowance; with it neither is so,
and the test is unchanged at 5 %.

## Cycle 3, frames and edgings

`results/{3,1,2,control}-frames.jsonl` against `3-round` and `{1,2,control}-cycle3-round` (SPEC_NOTES N46 to N49; `img/frames-yarn.jpg`).

| piece | cause | crossings per 100 | verdict |
|---|---|---|---|
| `new/edging-510098-frame` | N46: chains spread between two corner groups | 151.6 -> 3.3 | can't judge -> flat 3 % |
| `new/edging-770660-frame` | N46 | 42.7 -> 1.7 | flat 2 -> 3 % |
| `new/edging-534954-frame` | N46: `5 sc in next ch-5 sp` taken for scallops | 55.4 -> 0 | no 29 % -> flat 4 % |
| `new/edging-963908-repeats` | N46, N47: 21 pins inside the rings | 2.4 -> 2.8 | flat 7 -> 3 % |
| `new/edging-640154-repeats-graduated` | N48: a V's chain had no width in one row and a stitch's in the next | 3.1, longest stitch 3.9 -> 2.6 | flat 1 % |

Library presets whose verdict changes: `fan-arches` no to flat 1 % (longest stitch 2.8 -> 1.3 times its height), `roll-fans` firm 12 to flat 6 %, with a worse
picture (6.4 -> 16.9): its third row is a third narrower than the row under it, which is now as wide as it should be. That is N43's subject, and with N43 it is mended (above).

Left: `new/edging-121901-repeats` works its shells straight over rings taller than the shell row, so they cross in any flat picture;
`projects/project_hex_halves` is an sc seam, a ridge the flat view cannot stand up (N49, tried and not adopted).

## Cycle 3, seams

`results/{3,1,2,control}-seams.jsonl` against `*-rolls-frames` (SPEC_NOTES N52 to N54; `img/seams-yarn.jpg`, left before, right after; the frame's right-hand view is turned to match). No verdict changed,
in the samples or in the 120 files of data/ with a border, frame, seam or join.

- **Rings under a row (N52).** Drawn one layer below the shells worked past them; a ring's own links against those rows are no longer counted
  as crossings. Per 100: `edging-121901` 36.5 -> 14.3, `-472934` 43.5 -> 16.8, `-848781` 36.4 -> 4.0, `-731649` 28.4 -> 9.7, `-687318` 15.8 -> 2.6,
  `-840745` 4.6 -> 0. No stitch moves. What is left is counted on purpose: the rings ride up over the row they stand on.
- **Standing sc seam (N53).** `project_hex_halves` 9.1 -> 5.4, `project_granny_2x2_sc_seam` 11.2 -> 3.4, both flat as before; the rest is the two touching edges.
- **Frames sewn at the open corner (N54).** All 16 mitred frames and `crosswise-frame-2` (3.2 -> 0.5); generator 1's crosswise frames turn 292 degrees and stay open.
  Worse: `edging-950298-frame` 13.6 -> 16.2, `edging-510098-frame` 5.6 -> 6.1, `crosswise-frame-2` needs 3.5 % for 3.0.

Open: "On a table" shows the strip as it is, unsewn, and the two ends of `edging-510098-frame` come to lie in each other there (before this change too).

## All three cycles

Pieces without a visible fault, each sample from its first measurement to `*-seams` (2026-12-23):

| sample | pieces | start | end |
|---|---|---|---|
| 1 | 130 | 65 | 76 |
| 2 | 129 | 74 | 78 |
| 3 | 128 | 69 | 72 |
| control | 35 | 20 | 25 |
| all | 422 | 228 | 251 |

Samples 2 and 3 were first measured after the fixes of the cycles before them, so their start already holds those. From N52 on a ring lying behind a row is no
longer counted as crossing it.
