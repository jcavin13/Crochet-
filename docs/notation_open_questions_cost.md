# Cost of the owner's answers to docs/notation_open_questions.md (report only, 2026-12-08)

Nothing here is implemented in the repo. Each answer was built on its own, behind a switch, in a
scratch copy of `app/src`. Every text was then compiled with no switch (the baseline) and with each
switch on its own. A text counts as changed when its compile diagnostics, its graph, or the
validator's issues on its graph differ from the baseline.

**Text set: 1,285 texts.**

| Source | Texts | What |
|---|---:|---|
| corpus | 94 | every `.cro` under `data/` (`data/corpus`) |
| fixtures | 107 | every `.cro` under `spec/fixtures` |
| presets | 157 | doily 40, mandala 10, edging 31, motif 38, snowflake 7, blanket 4, amigurumi 27 |
| generated | 927 | doily seeds 180, mandala-as-doily seeds 180, mandala seeds 80, motif seeds 120, zones 100 + 100, edging seeds 80, snowflake seeds 20, blanket seeds 20 + swatches 20, amigurumi parts 27 |

## Summary

| # | Answer | Diagnostics change (corpus / fixtures / presets / generated) | Graph changes | Verdict |
|---|---|---|---|---|
| 1 | C: `2 sc in next 2 sts` is `E_SYNTAX` | 0 / 1 / 1 / 0 (new errors) | none | cheap; generator fix (edging crosswise frame) |
| 2 | B: reject `sc x3 in …` | 0 / 0 / 0 / 0 | none | free |
| 3 | A: better message | 0 / 0 / 0 / 0 | none | free |
| 4 | B: warn on `(6 dc)` in mid-round | 0 / 0 / 0 / 0 | none | free |
| 5 | B: typed `next` passing stitches is `W_UNWORKED` | **9** / 0 / 0 / 0 | none | **too costly as stated**; variant below costs 1 |
| 6 | B: typed parts must add up | 0 / 0 / 0 / 0 | none | free |
| 7 | A: keep | — | — | nothing to do |
| 8 | B: `dc` leaves out v-st / shell members | **2** / 0 / 0 / 0 (new errors) | none | **conflicts with the corpus's convention**; variant below costs 0 |
| 9 | C: beginning cluster is tagged | 0 / 0 / 0 / 0 | none (no text has the form) | free |
| 10a | warn on unworked foundation chains | 0 / 0 / 0 / 0 | none | free |
| 10b | closing arc covers at most its chain count | 2 / 1 / 0 / 6 | none | costly; variant below costs 1 fixture |
| 10c | earlier-round work no longer exempts the round below | **10 / 6 / 7 / 18** | none | **too costly, conflicts with 3.13**; variant below costs 0 |
| 10d | short row: `G_ANCHOR_ROUND` again for later rows | 0 / 0 / 0 / 0 (validator) | none | free |
| 11 | B: placeless stitch takes the next chain while the from-hook chain is open | 0 / 0 / 0 / 0 | none | free |
| 12 | A: spec wording only | — | none | free (see note) |
| 13 | A: `RS` / `WS` colour keys warn | 0 / 0 / 0 / 0 | none | free |
| 14 | wait | — | — | — |

No answer changes a graph in any text that compiles today. Where a count changes, it is a new
diagnostic (or a new error, which drops the graph). No goldens would change except as noted under 1.

## Per question

### 1-C: `2 sc in next 2 sts` is `E_SYNTAX`

(The scratch check below tested an error. As implemented, under decision 65, it is a warning that keeps the old reading; see "Implemented" at the end.)

Scratch rule: a stitch with a count (prefix or suffix) above 1 and a place `next N <unit>` with
N > 1 is `E_SYNTAX`.

- **Hits:** 2, both the same generator.
  - fixture `spec/fixtures/extra/blocking/edging_crosswise_frame.cro` Row 48;
  - preset `edging-preset:crosswise-frame` (last row).
- **Old:** no diagnostic (8 × 2 sc, 2 in each row end).
- **New:** `E_SYNTAX: "2 sc" in a counted place (next 8)` on each run, so the text no longer
  compiles.
- **Generator:** `app/src/core/edging/crosswise.ts` (the heading row of a cornered frame, line ~314:
  `${scw} in next ${k} row ends` when `perRowEnd > 1`). This is a generator fix, not a notation
  cost.
- **Catch:** the message's suggested rewrite, `2 sc in each of next 8 row ends`, does **not**
  parse today (`each of next N` does not take `row ends`: "expected how many … but found row").
  `(2 sc in next row end) x8` does parse, and gives the same stitches (checked: identical nodes).
  So either:
  - the generator emits the group form; or
  - the implementation also lets `each of next N` take `row ends`, which is the smaller change
    for writers.

  After the generator fix, the fixture is regenerated (the same graph).

### 2-B: reject `stname x INT <place>`

(The scratch check below tested an error. As implemented, under decision 65, it is a warning that keeps the old reading; see "Implemented" at the end.)

0 texts. Nothing writes `sc x3 in …` (`x\d+ in` occurs nowhere). Free.

### 3-A: better message for a trailing count that names stitches the round never makes

0 texts. Only texts that already fail would see the new wording, and none fails today. Free.

### 4-B: warn on a group of `N stname` parts with no place

The scratch rule had these limits:

- no place, no `xN`, not inside another group;
- every item a counted stitch with no place;
- no chains or slip stitches.

0 texts. Free.

There is one interaction with 3-A: the round's **last** bracket is still a count by the existing
rule, so the warning only ever sees mid-round groups. There is no conflict.

### 5-B: stitches passed over by a typed `next <stname>` are `W_UNWORKED`

**9 corpus texts.** No fixture, preset or generated text is hit. The 9 corpus texts:

- petal-doily-12
- rep-from-star-rosette-8
- solid-centre-lace-border-24
- sunburst-dtr-doily-20
- vintage-caulfeild-wool-aster-12
- vintage-kerzman-leaf-rosette-8
- vintage-mee-doily-block-wheel-9
- vintage-mee-doily-column-wheel-10
- vintage-mee-doily-fan-wheel-8

Examples (old: nothing; new):

- petal-doily-12 Rnd 8: `… ch 2, sc in next sc …` passes the last dc of each petal.
  New warning: `11 stitches of Rnd 7 are passed over without being worked`.
- rep-from-star-rosette-8 Rnd 4: `*sc in next dc, ch 6; rep …`. Passes hdc, sc, sc, hdc between
  dc: `28 stitches of Rnd 3 …`.
- vintage-caulfeild-wool-aster-12 Rnd 9: `*dtr in next dc, ch 2, dc in next picot, ch 2* x12`:
  `11 stitches of Rnd 8 …`.
- vintage-mee-doily-fan-wheel-8 Rnd 8: `2 tr in next dc`: `14 stitches of Rnd 7 …`.
- vintage-kerzman-leaf-rosette-8 Rnd 8: `sc in next sl st of Rnd 5, ch 6, sc in next sl st of Rnd 7`:
  `157 stitches of Rnd 7 …`.

**Against the sources.** Every one is the printed idiom "1 sc in next sc" / "1 t over next t",
which goes to the next stitch of that kind, and every reading is right (the notes of the Mee,
Caulfeild and Kerzman files say so). Silencing them means adding `sk next …` that the original
does not print, 1 to 4 per repeat. The idiom is the norm in the corpus, not an error.

Sizes of the passes: one typed `next` passes 1 stitch in 6 texts, 2 in one, 4 in one, and 10 or 21
in Kerzman (which works only into slip stitches). The case the question was about
(`6 sc in next dc` over 11 sc) passes 11.

**Proposed variant (smallest that keeps the intent):** report a pass only when **one** typed
`next` passes over 5 or more stitches. Passes of 1 to 4, the "next sc" idiom, stay silent.

- **Cost:** 1 corpus text, Kerzman Rnd 8 (deliberate). It would take
  `sk next 10 sts` / `sk next 21 sts` written out, or keep the warning.
- The motivating case is still caught.
- Option C as written ("more than one stitch") would cost 3 corpus texts.

**Implementation note:** a pass made on an earlier round's cursor (`next sl st of Rnd 5`) is put on
the swapped-in `passedOver` list and lost when the cursor is swapped back. It also needs carrying
over.

### 6-B: typed parts must add up to the stitch count

(The scratch check below tested an error. As implemented, under decision 65, it is a warning that keeps the old reading; see "Implemented" at the end.)

0 texts. Free. The rule only applies when every part names a stitch type: a group part (`v-sts`,
`shells`), `sts` or a bare number turns it off. So it never meets 8.

### 7-A: keep

No change.

### 8-B: a plain stitch name leaves out the members of group kinds named in the same count

**2 corpus texts, both new `E_COUNT_MISMATCH` errors.**

- sunburst-dtr-doily-20 Rnd 3, `(40 dc, 20 v-sts, 40 ch-1 sps)`.
  - Old: passes.
  - New: `pattern says 40 dc but the round makes 0 dc`.
- teaching-ruffle-shell-doily Rnd 5, `(120 dc, 24 shells)`.
  - Old: passes.
  - New: `pattern says 120 dc but the round makes 0 dc`.

Both are original designs that count **every** dc, including the members of the groups. No text in
the set uses the other convention (`(4 dc, 2 v-sts)` with the standalone dc only), which is the one
that fails today. So B as stated trades a convention the corpus uses for one it does not use.

**Proposed variant:** a plain stitch name in a count that also names a group kind passes if it
matches **either** reading: every node of the type, or the ones outside the named groups.

- Cost: 0 by construction, since everything that passes today still passes.
- The audit's `(4 dc, 2 v-sts)` passes too.
- The mismatch message gives both numbers.

### 9-C: a decrease begun by a counting leg, all legs in one place, is tagged `cluster`

0 texts.

- Only two texts write `(counts as leg)`: `vintage-rundall-fan-medallion-4` (`ch 4 (counts as leg),
  tr5tog`) and the fixture `earlier/cluster_fans.cro` (`ch 3 (counts as leg), dc4tog`).
- Both work their legs over the next stitches, not into one place, so neither is tagged. No
  generator emits the form.
- Checked on a probe:
  - `ch 4 (counts as leg), tr5tog in same st, … (12 cl)` passes with the switch;
  - without the switch it reports 11 cl.

There is one point to settle in the implementation: the counting chain is itself a leg standing
on the base stitch, not on the shared place. Check that `G_CLUSTER` ("all legs in one place")
accepts the chain leg. The probe raised no validator issue.

### 10: the `W_UNWORKED` family

**a. Unworked foundation chains:** 0 texts.

- Scratch rule: a row that walked a foundation chain (from-hook, the counting-chain base or
  `next ch`) and ends with chains of it left gets
  `W_UNWORKED: N foundation chains are left unworked`.
- Probe: `Foundation: ch 20.` then `Row 1: sc in 2nd ch from hook, sc in next 4 ch.` reports 14.

**b. A closing arc covers at most its own chain count:** 9 texts.

- corpus 2:
  - vintage-beeton-doyley-mesh-wheel-8 Rnd 2: `ch 1` over 2 dc;
  - vintage-priscilla-pair-wheel-6 Rnd 3: `ch 1, join` over dc, ch-2 sp, dc.
- fixtures 1: `earlier/ring_round.cro` Rnd 3: `ch 9, join` over 13 sc of the last ring.
- generated 6: doily-seed and mandala-seed-doily, style v2, seeds 12, 14 and 15. Their
  `ch 2, join` closes over 2 to 3 stitches.

The new message in each case is "`N stitches of Rnd M are left unworked at the end of the round —
more than the closing chain arc can span`".

In every hit the closing arc spans exactly what the round's own arcs of the same length span
mid-round. Priscilla Rnd 3's `ch 1` between fans also passes dc, ch-2 sp, dc; the source notes say
"passes the ch-2 spaces, as printed". The readings are right. These are not generator bugs.

Variants tried:

- **Median step** instead of the widest step: 8 different texts. No better.
- **At most its chain count + 2** (proposed): 1 fixture, `ring_round.cro`, a deliberate design whose
  ch-9 arcs all span a ring's covering. That fixture would keep the warning, or get an explicit
  skip.

**c. Earlier-round work exempts the round below only for the targets actually worked:** **41 texts.**

| Source | Texts |
|---|---|
| corpus 10 | the layered roses and leaves: beeton layered-rose, loop-rose and star-petals; caulfeild raised-rose 6 and 8, wool-aster; clark coaster; kerzman leaf rosette; priscilla 1912 layered rose; white mat leaves |
| fixtures 6 | `earlier/layered_flower`, `earlier/slip_loops`, blocking `motif_leaf_square`, `vintage_loop_rose_5`, `vintage_mat_leaves_8`, `vintage_star_petals_8` |
| presets 7 | doily irish-rose ×2, leaf-rosette ×2; motif rose-square, rose-hexagon, leaf-square |
| generated 18 | doily-seed and mandala-seed-doily styles v4, v5, v6 (the layered-petal styles) |

- Example, `layered_flower` Rnd 3. The new warning is `24 stitches of Rnd 2 are left unworked at
  the end of the round`. The round works behind the petals into Rnd 1, exactly the idiom spec 3.13
  documents ("A round that works only into earlier rounds is not warned …").
- Every hit is that idiom, and every reading is right. Taken literally, the answer cancels a
  documented rule and warns on every layered flower. In the generators that is the doily layered
  styles and the irish-rose / leaf-rosette / rose motifs: correct output, not generator bugs.

**Proposed variant:** keep the exemption only when the round goes all the way round an earlier
round: that round's cursor, or its other-side cursor, ends with at most 2 stitch/space targets
left. Otherwise warn that the round below is left.

- Cost: 0 texts.
- The case behind the question still warns. With `Rnd 2: 2 sc in each st around` and
  `Rnd 3: ch 1, sc in next st of Rnd 1, ch 3, join.`, Rnd 3 reports that Rnd 2 is left unworked.
- The first try, which counted only the earlier-round cursors, hit 4 texts (leaf-rosette and
  leaf-square work along the *other side* of earlier rounds' chains). Counting the other-side
  cursors brought it to 0.

**d. A short row no longer turns `G_ANCHOR_ROUND` off for every later row:** 0 texts.

- Scratch rule: held stitches are exempt only in the row that picks them up, which is the short
  row + 2 (the row two later, as 3.15 describes).
- The 3.15 wedge example is unchanged.

### 11-B: a stitch with no place takes the next chain while this round's from-hook chain is open

0 texts. Every mid-round from-hook chain in the set is written with explicit places
(`… in next 7 ch`). Probe: `ch 5, sc in 2nd ch from hook, 3 sc, …`.

- Old: `3 sc` went back onto the round below (here `E_NO_TARGET`).
- New: it goes along the chain.

### 12-A: `N − m`; fix the 3.4 wording

No compile change. Of 756 `ch N (counts as S, ch m)` chains in the set:

- 754 have N − m = tchHeight(S);
- the two that differ are both corpus files that mean N − m in their notes:
  - vintage-priscilla-1914-fan-medallion-16: `ch 7 (counts as tr, ch 2)`, "5 chains stand for
    the d t";
  - vintage-priscilla-star-medallion-8: `ch 10 (counts as tr, ch 5)`, "the first 5 chains stand
    for the first dt".

  So A matches the sources.

The wording to change is the bullet at spec/notation.md 3.4, "`ch 5 (counts as dc, ch 2)`: the
first h chains (h = `tch` height …)", which becomes N − m.

The filet first-mesh paragraph (`dc in 9th ch from hook (skipped ch count as dc, ch 2)`) really
does use tchHeight in the code. It keeps its wording, but should drop "as for `ch 5 (counts as dc,
ch 2)`".

### 13-A: `RS` / `WS` palette keys warn

0 texts (no `colors:` line has such a key). Free.

## Conflicts between answers

- **5-B and 10c** both widen `W_UNWORKED`. Two corpus texts are hit by both (wool-aster, Kerzman).
  With the two proposed variants, only Kerzman Rnd 8 remains.
- **8-B and 6-B:** no conflict. 6 is off whenever a group kind is named.
- **9-C and plain counts:** a plain `6 tr` leaves out cluster-tagged nodes. A pattern that counts
  its beginning cluster as a `tr` would start to fail. No text does.
- **1-C:** its message points to a form (`each of next N row ends`) that does not parse yet. Add
  the form, or change the message.
- **10c as stated and spec 3.13:** these contradict each other. The 3.13 sentence has to change
  with it, or the variant is used.

## Recommendation

Implement these as answered:

- 1-C, with the edging generator fix, and either `each of next N row ends` or the group form in the
  message;
- 2-B, 3-A, 4-B, 6-B, 9-C;
- 10a, 10d;
- 11-B, 12-A, 13-A.

Ask the owner about the four variants:

- **5:** report only when one typed `next` passes 5 or more stitches. Cost: 1 corpus text.
- **8:** accept either reading of a plain name beside a group kind. Cost: 0.
- **10b:** a closing arc covers at most its chain count + 2. Cost: 1 fixture.
- **10c:** keep the 3.13 exemption only when the round goes all the way round an earlier round.
  Cost: 0.

The scratch implementation and the scripts are in the session scratchpad
(`notation/q/app`, `eval.mts`, `analyze.py`); they are not in the repo.

## Implemented (2026-12-09): the corpus check of the real implementation

The answers as decided (with the variants above for 5, 8, 10b and 10c, and 2-B as the owner's table
states it: only `stname x INT <place>`) were implemented in `app/src` without switches. After the
owner's ruling under decision 65 (pattern text compiles to the same stitches forever), no answer
turns text that compiled before into an error:

- **1-C** and **2-B** are warnings, not `E_SYNTAX`: `2 sc in next 2 sts` still compiles as 2 in each
  place, with `W_COUNT_PLACE` ("ambiguous … write `2 sc in each of next 2 sts` to say so, or
  `sc in next 2 sts` for 1 in each"); `sc x3 in next st` still compiles as 3 in one stitch, with
  `W_SUFFIX_COUNT` ("write `3 sc in next st`"). The rewrite `M st in each of next N <unit>` parses,
  row ends included, and gives the same graph.
- **6-B** is a warning, `W_COUNT_INCOMPLETE`, not `E_COUNT_MISMATCH`.
- **9-C**: a count may name a beginning cluster either way, as a `cl` or as the stitch it was written
  as (`(1 tr, 11 cl)`, `(1 dec, 11 cl)` pass as before).
- **11-B**: when this round's chain runs out, a stitch with no place goes on into the round below,
  as before, instead of failing.
- 3-A changes messages only; 4-B, 5, 10a–c and 13-A are warnings; 8 accepts more; 10d (validator)
  flags nothing in the text set.

Every text was compiled again by the tree before (`dc1358b`) and the tree after: the same 1,285 texts
as above plus 360 the first set left out (every loadable edging preset including round 5's `-2`
presets, with thread and worsted, also as generator 2; edging generator-2 seeds; oval, catalogue-3
and snowflake-branch presets; snowflake v2 seeds; the doily and mandala recipe presets of engines 2
and 4; mandala seeds by version), 1,645 in all, each regenerated by each tree's own generators. The
old texts were also compiled by the new tree.

- **Graphs:** 0 of 1,645 changed. With source spans left out, nodes, spaces and rounds are identical;
  the only span changes are the two texts reworded below. 9-C and 11-B change no graph here.
- **Errors:** 0 new errors (and no validator finding added or removed).
- **Generator text:** byte-identical. The edging generator still writes `2 sc in next 8 row ends`
  for the heading of a cornered crosswise frame (the pinned hashes `74baa8d6` in `edging.test.ts` and
  `round5.test.ts` are untouched); the v7 generator is to write `2 sc in each of next 8 row ends`
  (docs/generators_v7_plan.md). Until then those texts carry `W_COUNT_PLACE`.
- **New warnings, exactly where predicted (10 texts):**
  - 1-C, `W_COUNT_PLACE`: fixture `blocking/edging_crosswise_frame.cro`; preset `crosswise-frame`
    (once in the first set; with thread and with worsted among the 360); and, among the 360,
    `crosswise-frame-2` with thread and with worsted, as preset and as generator 2 — 8 texts, 4 or 8
    warnings each, graphs unchanged;
  - 5, `W_UNWORKED`: `vintage-kerzman-leaf-rosette-8` Rnd 8 in its old wording (passes of 10 and 21
    stitches of Rnds 5 and 7);
  - 10b, `W_UNWORKED`: fixture `earlier/ring_round.cro` Rnd 3 in its old wording (13 stitches under
    the closing ch-9 arc).
- **Texts reworded** (same graph, now clean): Kerzman Rnd 8 writes the passes as skips
  (`sk next 10 sts of Rnd 5, sk next 10 sts of Rnd 7, *sc in next sl st of Rnd 5, …, sk next 21 sts
  of Rnd 7* x7, …`), as the source's "1 s.c. in the cl.ch.st. … of the next leaf" means;
  `ring_round.cro` Rnd 3 writes the last arc's 13 stitches as `sk next 13 sts`.
- **Tests:** an inline text of `earlier.test.ts` (`*sk next ring of Rnd 2, sc in next ring of Rnd 2,
  ch 4* x3, join.`) gets the 10b warning: a true positive (the 6 sc around the last ring and the join
  are not worked, and a ch-4 spans at most 6), so the sample writes `sk next 7 sts` and the test also
  checks that the bare form gives the same graph with the warning. `flatness/recalibration.test.ts`
  now asserts Kerzman's Rnd 8 as one sc in the slip stitch at each leaf tip with only skips between.
