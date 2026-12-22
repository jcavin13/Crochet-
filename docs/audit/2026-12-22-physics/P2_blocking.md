# Audit P2: blocking (commit ea8513e, 2026-12-22)

No prediction here has been compared with yarn. "Implausible" means the counts or the geometry make it unlikely, not that anyone tried it.
Labels: **ran** (I ran it), **read** (from code or text), **inferred**. Verdicts are written as the app shows them: FLAT, FIRM, NO, can't judge.
Scripts: from `app/`, `npx tsx ../docs/audit/2026-12-22-physics/P2/<script>.ts`. Raw output is in `P2/out/`. The audit (sections 1 to 5) changed nothing in the engine, spec, presets or fixtures. Fixes made later are in sections 6 and 8; section 7 is a prototype only.

## Bottom line

- **Too few stitches is caught almost everywhere; too many is missed in whole families.** Pieces in rows, project borders and layered pieces say "should block flat" at twice to three times the count.
- **Three plain bugs reach the user:** false "puckers" on loop joins, including all five joins of a library pattern; a card that says "can't judge" and then "Blocks flat"; and pins drawn in the middle of the fabric on long pieces.
- **A small check of the room each round has** turns the clearest impossible counts into "can't judge" or "no". It changes 3 of 301 positive verdicts, and none of the 3 becomes "no". It is a patch, not applied.

## Findings, by what a crocheter would notice

| id | severity | claim | known | reproduction |
|---|---|---|---|---|
| B1 | high | **Rows are never told they are too full.** Doubling or tripling every stitch from Row 7 of a flat rectangle reads FLAT, 1 % stretch, with no warning. So does halving. | ran | `families.ts rows` |
| B2 | high | **False "puckers" at loop joins.** The vintage square medallion strip in the library reports "puckers: Medallion 1's side is 80 % longer" on all 5 joins; the sides differ by 6 %. | ran | `joinctl.ts` |
| B3 | high | **A joined blanket's border at 2 sc in every stitch reads FLAT**, although the app's own count rule says "about 25 too many, the edge will wave" for each side. The blocked view never reads that rule for project borders. At four times it says NO, then adds that the count rule reads every round as flat. | ran | `families.ts border`, `restlengths.ts` |
| B4 | high | **The card contradicts itself.** "Can't judge this piece" is followed by "Blocks flat. ... Needs n % stretch to block". 39 of 374 pieces do this. | ran | `cache.ts`, `shots.cjs` |
| B5 | medium | **Pins in the middle of the fabric.** 39 of 79 presets whose pins come from the boundary rule have some; the 1919 oval cover has 20 of 55 inside. Removing them changed none of 39 test verdicts. | ran | `pins.ts`, `out/pins_inside.png` |
| B6 | medium | **The same pattern gets different verdicts by yarn or pin spacing.** An sc disc with 8 increases a round is FLAT in worsted and dk and NO in fingering and thread. With pins 12 / 25 / 40 mm apart it is FIRM / FLAT / NO. | ran | `sens.ts yarn`, `sens.ts spacing` |
| B7 | medium | **Layered petals and leaf frames are not judged by fullness.** 30 dc in a ch-5 petal loop is FLAT (the count rule disagrees beside it). A leaf frame of ch 5, far too short, is FLAT; the picture shows leaves lying outside the frame. | ran | `families.ts` |
| B8 | medium | **More can read as better.** 12 rings on a round is NO, 24 rings is FIRM. A square with 6+6 per corner waves 109 % and is still FIRM. | ran | `families.ts` |
| B9 | medium | **Repeats are not alike in the picture.** Of 88 pieces whose starting layout repeats exactly, 33 are visibly uneven once blocked: 10 % of stitches are over half a stitch out of place, in 5 pieces over a whole stitch. | ran | `symmetry.ts`, `out/app_views.png` |
| B10 | low | **A join at a single point always "lies flat".** Path and reference are both 0, so its length is never tested. The gap test still applies. | ran + read | `joins.ts` |
| B11 | low | **The snowflake template pins never say "slack".** With the template at 60 % size, two of three designs read "Pins out to the template without overstretching". Overstretch is reported well. | ran | `template.ts` |

## 1. Families

| family | flat by count | too full | too tight | picture agrees with words? |
|---|---|---|---|---|
| rows | FLAT | **FLAT** at x2, x3 | **FLAT** at x0.5 | no: stitches splay up to 21 heights long |
| short rows | FLAT | **FLAT** at x3 | NO | no when full |
| edging round a rectangle | FLAT | NO | FIRM at 1 per row, NO without corners | yes |
| project border | FLAT | **FLAT** at x2, NO at x4 | NO without corners | no at x2: the edge zigzags |
| project motifs | FLAT | **FLAT** at 6 dc a group (count rule +73 %, flagged), NO at 12 | NO | no at 6 dc |
| oval | FLAT | FIRM at x2 and x3 in the last round | NO | partly |
| square | FLAT | FIRM at 3+3, 4+4, 6+6 | NO | no at 6+6 |
| leaves in a frame | FLAT | can't judge | **FLAT** at ch 5, NO at 4 sc a loop | no at ch 5 |
| layered | FLAT | **FLAT** | **FLAT** at ch 2 behind | overlaps look intended |
| rings mid-round | FLAT | NO at 12, FIRM at 24 | can't judge | yes at 12, no at 24 |
| snowflake frame | can't judge | FLAT at ch 40 | can't judge | loop slack is visible |

**Why rows pass (ran + read).** Rest lengths for rows are taken from the drawing (notes N8, N9). When a row has twice the stitches the drawing makes it twice as wide, and the stitches that reach out to it are *given* a rest length to match: 5.4 times their height on average at x2, 10.6 times at x3. The solver therefore finds no strain. The count rule returns "n/a" for rows, so nothing disagrees.
A fan-shaped increase along a row can be real, so this is a modelling gap, not a coding slip.

## 2. The false "puckers"

**Cause, the same in app and lab** (`projectReport.ts` `refPath`, `regions.py` `_ref_path`). A piece without a drawn outline has no reference positions, so the code uses half the sum of the two join stitches' widths. That is right only if they are neighbours. In a join at loops they are a whole side apart.

**Proof (ran, `project_picot_squares`, Motif 2 to 3):**

| | Motif 2 | Motif 3 |
|---|---|---|
| reference used now (app and lab) | 1.68 mm | 1.20 mm |
| measured in the joined state (app) | 10.38 mm | 10.88 mm |
| distance in the piece's own flat layout | 15.58 mm | 15.59 mm |

The "40 % longer" is 1.68 / 1.20: a chain is wider than a slip stitch in the table. It says nothing about the sides.

**Right distance:** the distance between the join points in that piece's own flat reference layout, which the assembly already uses to place it. A slip stitch with no position of its own takes the stitch before it. Strain falls from 2.89 to 0.03 (limit 0.08).

**It still catches real mismatches (ran).** Sides of 3 dc joined to 3, 4, 5, 7, 9 dc: strain 0.03, 0.03, 0.12, 0.30, 0.46. The strip's joins go from 4.12 to 0.05. Joins judged by corners are unaffected, because they never use this path.

## 3. A rule for impossible counts

Measured on 374 blocked pieces (236 presets, 88 corpus, 14 projects, 36 fixtures; 301 read FLAT or FIRM) plus the ladders. Seven blankets over 9,000 stitches were skipped.

- **A, room (recommended).** For each round: stitch widths against the distance round it, and stitch areas against the ring it occupies. The smaller ratio counts. Scallops lengthen a round without crowding it; thin rounds have little area without being crowded. Over 1.7 is "can't judge", over 3 is "no".
- **B, length only.** Only the first ratio; limits 2.0 and 3.5.
- **C, no silence.** "Can't judge" when the last round is not fully judged; "no" when it waves over 50 %. These are the previous audit's hints for A3 and A7.

| | A room | B length | C no silence |
|---|---|---|---|
| positive verdicts changed, of 301 | **3** | 9 | 85 |
| A1: dc per ch-5 loop | FLAT to 12, can't judge 15-25, NO at 35 | can't judge 12-18, NO from 25 | can't judge from 7 |
| A1 with a plain round after | can't judge 12-18, NO at 35 | same | **misses all** |
| A2: mesh x3 | misses | misses | can't judge |
| A3: 2 sc in each | misses (FIRM) | misses (FIRM) | NO |
| A4: 8 per round | misses | misses | misses |
| border x2 | can't judge | misses | misses |
| square 6+6, oval x3 last round | can't judge | can't judge | NO |

- **What A changes:** the vintage Beeton rosette-6 (preset and corpus) and the preset of the White fringe wheel go from FLAT to can't judge. The vintage piece was presumably made, so count it as a false alarm, though its picture does show stitches on top of each other.
- **Monotone:** A's ratio rises at every step of A1, A1 with a plain round, A2 from x2 up, A3 and A4 from 6 per round up. With three plain rounds after the full one it dips at x2, then climbs. The present verdict still jumps inside the wave range (x2 NO, x3 FIRM on a disc with plain rounds after); A turns that x3 into can't judge.
- **Not covered by A:** rows, motifs inside projects, back layers, stitches on leaves. Mild fullness (A3, A4) needs a swatch, not a geometric limit.
- **The limits 1.7 and 3 were chosen after looking at these pieces.** The highest corpus value is 2.80.

`prototype.patch` adds `room.ts`, a line after the solve, and the display reason. It moves no stitch. It type-checks, and matches the offline measure on every ladder and family. With it applied, all 568 tests of `core/sim` and `features/sim` pass, unchanged (ran); the rest of the suite was not run.

## 4. Pins and method

- **Placement is mostly what a crocheter does (ran, looked at):** star points, picots, scallop tips, corners and ring tips are pinned. Two exceptions: the pins inside long pieces (B5), and a scalloped or picot edge where only some loops carry a pin.
- **Cause of B5 (read + ran).** The boundary is "the outermost stitch in each direction from the centre". On a strip or oval, a direction pointing at the long side can be narrower than a stitch, miss the edge, and pick an inner stitch. The spec describes this method, so spec and code need the same correction. Fixed later, section 8.
- **Spacing and yarn.** Flat pieces do not care. Over-full solid rounds do: spacing is 25 mm in every yarn and never under 8 pins, and extra stitches wave between pins, so few pins leave long waves. Of 39 pieces, 3 changed verdict with spacing. All were too full.
- **"Inside out" (read).** The conclusion "order makes no difference" is sound only for this model. The model has no friction and no memory, so pin order can matter only by landing in another equilibrium. The owner's idea depends on yarn staying where it was put, and the test cannot see that. Two more gaps: pieces were nearly all ones that lie flat, and the result after removing the inner pins is given as energy, not as a verdict. It should be read as "not tested", not "no".

## 5. Does it look blocked?

Looked at 10 pieces in the app's own Blocked view (`out/app_views.png` shows 8) and about 50 plain drawings.

- **Right:** points sit at pins, outer meshes are even, solid discs, ovals and squares look blocked.
- **Uneven repeats in the middle.** The Rundall medallion's round centre comes out as a lopsided square; Beeton's mesh wheel is off centre with a kink at the round's join. Only the edge is held, and the inner rounds settle unevenly. The layout they start from is even. Why they settle there I did not establish.
- **Chain arches are straight-sided.** I would expect a blocked arch between two held points to keep a curve (inferred); here a taut chain is a straight line and a slack one wrinkles, most visibly in frames of long chains.
- **Crowding is hidden.** On Beeton rosette-6 the outer clusters overlap completely, under a FLAT verdict (B7 and section 3).
- **Long pieces are drawn small and diagonal.** The medallion strip lies at 45 degrees in the view.
- **Star-petals-8 is a tangle of overlapping layers.** It says "can't judge", which fits.

## 6. Follow-up: the words (B3, B4, B10 built)

Display only; separate commit. Ran on 374 pieces before and after (`words.ts`, `words_diff.py`, list in `out/words.txt`). No verdict, size or stretch figure moved.

- **B4:** 39 cards changed, all of them "can't judge". They now say what could not be judged and no longer print a verdict sentence or a stretch figure. Ten lose the words "the stitch-count check disagrees" from the headline; the count rule's reading stays in the card.
- **B3:** no existing piece changes, because none has a wavy border. The 2 sc and 4 times cases of section 1 now name the border and never claim that every round reads flat (tests).
- **B10:** three projects changed (circle trio, picot flowers, picot squares): "held at one point, so its length is not tested". The stored class is still "flat".

## 7. Follow-up: why the middle is uneven (B9)

**The uneven state really is the model's lowest-energy state found. The solver does not stop early and the pins are even.** All ran, `out/uneven.txt`.

| Tested | Result |
|---|---|
| Pins turned by one repeat | match within 0.01 mm |
| Tolerance 1,000 times tighter | same state |
| Start from the averaged state, or an averaged layout | returns to the same uneven state in 5 of 6 pieces. Rundall also has a more even local minimum, at higher energy (0.562 against 0.520) |
| All contact forces off | the five uneven pieces stay uneven (90 % distance 0.4 to 1.3) |
| Chain-lace written without start chains | more uneven, not less |
| Springs across the yarn's step up to the next round removed (8 to 21 springs) | unevenness (90 % distance) falls: chain-lace 1.27 to 0.22, pineapple 0.81 to 0.23, mesh wheel 1.21 to 0.58, antimacassar 1.38 to 0.68. Rundall unchanged |

**Cause 1, most pieces:** the short springs from the last stitch of a round to the first of the next pull one place inwards or sideways. Slack chain rounds offer almost no resistance, so the whole middle shifts. **Cause 2, Rundall:** with every repeat given identical springs it is still uneven. Its centre is too full, and folding one way costs less than staying even.

A real join also pulls, but a person pinning out a doily evens the repeats by hand (inferred, not compared with yarn).

**Remedy, not applied (`evenrepeats.patch`):** after the verdict, solve once more with every repeat given the same springs, and draw that. Verdict, strains and pins still come from the ordinary solve. It is used only where the verdict is "blocks flat" or "firm pinning" and the even state reads no worse: at most 0.03 more fullness or stretch and at most one extra crossing, at the join. The one-crossing allowance was set after seeing that a limit of none rejected Rundall and pineapple-ring.

Measured on all 191 round pieces (`out/even.txt`). 158 have a repeat in their flat layout, 135 of them an exact one; this compares each piece at its own repeat, so it covers more than the 88 above.

| 135 pieces with an exact repeat | as solved | with the remedy |
|---|---|---|
| over half a stitch out of place | 58 | 20 |
| over a whole stitch | 11 | 7 |
| median 90 % distance | 0.44 | 0.00 |

118 pieces are drawn evenly, 40 fail the guard and stay as solved. Verdict, message, size and stretch are the same in all 191. The extra time is 15 % of the solve (median, on a loaded machine; 48 % at the 90 % mark). Chain-lace, mesh wheel, pineapple-ring and the Rundall preset pass the guard; the corpus antimacassar, star-petals preset and plate-doily do not.

By the drawn state's own springs, counting the join, its energy is higher in nearly every piece (median about 4 times): the join stitches are drawn stretched. So the picture would no longer be the solver's state, which the owner should know before choosing it. Without the guard the picture can mislead: plate-doily copies its fold into three places and a tangled star is combed smooth (`out/even_rejected.png`).

Pictures: `out/even_before_after.png`, `out/even_more.png`. `evenhook.patch` goes on top of the first patch and is needed only by the measuring scripts.

## 8. Follow-up: B2 and B5 fixed

The owner approved both. One commit each, app and lab together.

**B2, joins.** The reference distance between two join points is now the one in the piece's own flat layout. Verdicts that change (`out/changes.txt`):

- `project_picot_squares`, Motif 2 to 3: puckers to flat, and the whole project to flat. In the lab the strain falls from 2.86 to 0.03. The lab listed this project as a known exception; that list is now empty.
- Vintage Priscilla medallion strip: all five joins puckers to flat, and the whole project to flat.

Real mismatches are still caught: 3 dc a side joined to 3 or 4 is flat, to 5, 7 or 9 puckers; corner loops of ch 3 to ch 3 are flat, to ch 6 or 9 pucker (tests). The White tidy's four seams still pucker, because they wave. Its flat layout makes the sides differ by 2 to 3 %, so a longer side is named for such joins only when length is over the limit. Its words are unchanged.

**B5, pins.** The patch from the audit was not enough: it looked only at nearby stitches and left pins inside open mesh and at the centre of a motif. The rule is now whether a stitch can be seen from outside the piece: some angle of 30° or more at the stitch crosses no row, round or stitch of the layout. The limit is not delicate. Of about 12,500 candidates, 1,308 see under 10°, 18 see 10 to 40°, the rest more (`seen.ts`).

- **Pin sets:** 82 of 431 pieces and test cases change, none of them round (`out/pins_changed.txt`). 78 had pins inside the fabric; now only four edgings do, on their rings, as intended.
- **Long sides:** still pinned about every 25 to 50 mm. No library piece has a widest gap more than 11 mm wider than before, and many shrink (`blanket~c2c-square` 273 to 56 mm). Gaps over 60 mm remain on two crosswise frames, one corner-to-corner blanket and four deliberately misshapen test cases. All were there before; the pin rule was not changed for them.
- **Verdicts:** no headline changes in the 81 pieces solved again (`out/changes.txt`). Under "can't judge", `edging_crosswise_fan2` goes from firm pinning to blocks flat. Stretch figures move by over 3 points in seven pieces. The largest is `blanket~c2c-square`, "no" before at 70 % and after at 138 %.
- **Reference files:** 12 `*.blocking.json` move, in pins, stretch and size only. Layouts are identical.
- **Weak spot:** the Kerzman scallop edging's layout draws long yarn links between rows, and these hide some edge stitches (19 pins to 8). It reads "can't judge" before and after.

Tests: one set per fix, each failing on the old code. No test was loosened, and none had asserted the old behaviour.

Pictures: `out/pins_before_after.png` (oval, strip, oval doily, round doily), `out/pins_more.png`.

## Fixes

**(a) Plain bugs, code against spec or maths**
1. Join reference distance, app and lab (B2, **done**, section 8).
2. Disagreement flag ignores project borders, and claims every round reads flat when the border reads wavy (B3, **done**, section 6). The spec says the verdict is never silently at odds with the count rule.
3. Do not print the solver's "Blocks flat" sentence and stretch figure under "can't judge" (B4, **done**, section 6). Display only.
4. Boundary pins inside the fabric (B5, **done** with the owner's yes, section 8).
5. Single-point joins should say their length is not tested (B10, **done**, section 6).

**(b) Modelling, needs a swatch or the owner's choice**
1. The room rule (section 3) and its two limits.
2. Rows: judge the change in width from row to row, or show "can't judge" when stitches are drawn many times their height (B1). The highest value on a library piece so far is 2.8; doubled rows reach 5.4.
3. Pin spacing in stitch widths instead of millimetres (B6).
4. Layers, leaf frames and crowded rings (B7, B8).
5. Even repeats: solve one repeat, or average the repeats before drawing (B9): prototype in section 7.

**Most useful swatches:** a ch-5 mesh round with 9, 15 and 25 dc per loop; a rectangle with one row doubled; a granny 2 x 2 with 2 sc in each border stitch.

## Not looked at

- `blanket~motifs` (26,662 stitches) and `blanket~moss-throw` were not solved again after the pin fix; the first loses 6 of 146 pins, the second was not laid out here.
- Pieces over 9,000 stitches; free 3D; the bending model.
- The room rule in the lab, and lab verdicts for the families in section 1.
- "On a table" for blocked pieces, the phone layout, and pin modes other than Auto.
