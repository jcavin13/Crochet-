# Notation v0.1: feedback from writing real lace

Gathered on 2026-11-27 while writing the 16 original patterns in `data/corpus/`. Each item has a
concrete example. Items are **ranked by how much they would matter when transcribing pre-1929
doilies**, the next planned use of the notation (see `data/README.md`, section B). Items marked
*(seeded)* had already been identified before this pass.

Every example was checked against the checker at `app/scripts/check.ts` on 2026-11-27.

## 1. Working into a stitch or space of an earlier round *(seeded)*

Vintage doilies anchor stitches in earlier rounds all the time: "1 dc into the picot of the
previous petal", "1 sc over the loop of the 3rd round, enclosing both", "work in the free back
loops of round 7". v0.1 can only address the target list of the round just finished
(notation.md 3.3, 5).

* `popcorn-ridge-mat-8.cro` Rnd 7 is worked `sc flo`, which leaves the back loops free. A
  surface round in those back loops is normal practice and cannot be written down, so it was
  left out.
* Overlay or "spike" picots and petals tacked to the round two rounds below have no form at all.

Suggested shape: a round qualifier such as `sc in blo of next st of Rnd 6`, or `in next ch-5 sp
of Rnd 3`, giving the cursor its own target list for that round.

## 2. A picot cannot be a target

Picots are not stitch targets (3.3), so "sc in next picot", which is everywhere in vintage edges
and in "join to the corresponding picot", cannot be expressed. The diagnostic also says the wrong
thing: `picot` *is* a stitch name in `stitches.json`.

```
Rnd 2: ch 1, *sc in next st, picot* x8, join. (8 sc, 8 picot)
Rnd 3: ch 1, *sc in next picot, ch 3* x8, join. (8 sc)
→ error E_SYNTAX expected "st", "sp" or a stitch name but found "picot".
```

`uk-terms-wheel-16.cro` Rnd 6 works into the petal stitches next to the picots for this reason.
Suggestion: make a picot expose a space-like target (`next picot`, `next ch-5 picot`), but keep it
out of the stitch count.

## 3. No record of how an ambiguous "repeat from * N times" was resolved *(seeded)*

Rule 3.7 fixes `rep from * N times` to mean N in total, and the transcriber checks it against the
stitch count. But the file never records whether the source meant N or N+1 and which one was
chosen. `rep-from-star-rosette-8.cro` Rnd 7 uses `rep from * 8 times` (8 in total, which the count
of 64 confirms). A vintage source saying "repeat from * 7 times" for the same round would have
to be silently rewritten as `8 times` or `7 more times`. Suggestion: an inline annotation such as
`rep from * 7 times {source: 7, read as 7 more}`, or a per-round `#!resolved:` comment the
compiler keeps in `meta`.

## 4. After a join, "next st" means the joined stitch itself

At the start of a joined round, the cursor stands *before* the stitch the join went into, so
`next st` and `same st` both mean that stitch. That suits "ch 1, sc in same st". But "sl st in next
2 dc" to travel to a corner, as written in almost every vintage and modern pattern, means the two
stitches *after* the one you are on. In `granny-square-motif.cro`
(`Rnd 2: sl st in next 2 sts, sl st in next ch-2 sp, …`) the slip stitches therefore land on dc 1
and dc 2 instead of dc 2 and dc 3. The structure and counts are unaffected, but the chart and sim
anchor them one stitch early. The same happens with `sl st in next dc` in the canonical fixture
`spec/fixtures/simple_doily.cro` Rnd 4. Transcriptions will meet this in nearly every round that
starts with slip-stitch travel, so the rule needs to be settled (and documented) before vintage
work starts.

## 5. No stitch above dtr *(seeded)*

There is no triple treble (US trtr, UK quadruple treble) or longer. Vintage wheels and star
medallions often use "long treble", "triple treble" or "treble of 4/5 overs" for their spokes.
`sunburst-dtr-doily-20.cro` stops at dtr. With `terms: UK`, `trtr` translates to US dtr, so no
UK pattern can use its own triple treble either. Suggestion: a general `trN`/"N-over treble" form,
with height from a formula (≈ 0.9 × N + 1.0 sc heights) rather than a table row.

## 6. Count units cannot tell picot sizes apart *(seeded)*

`(10 picot)` counts ch-3 and ch-5 picots alike. `puff-star-coaster-5.cro` Rnd 4 has five plain
and five ch-5 picots, and `spiderweb-doily-10.cro` Rnd 12 mixes 90 plain picots with ch-5 picots at the points. The count
`(5 ch-5 picot)` is not available, by analogy with `ch-5 sps`. Vintage patterns specify picot
length precisely ("picot of 5", "long picot of 7") because it decides whether a border lies flat.

## 7. Beginning stitches have no proper form (beginning cluster, beginning dec, beginning V)

A crocheter writes "ch 2, dc in next st (counts as beg dc2tog)", "ch 3, 2-dc cl in same sp (beg
cluster)" or "ch 4 (counts as dc, ch 1), dc in same st (beg V)". In v0.1:

* `spiderweb-doily-10.cro` Rnd 5 and `wheel-mesh-centrepiece-8.cro` Rnds 7-9 had to be
  written `ch 2, *dc2tog, …`, with a non-counting ch 2 followed by a full dc2tog, so the beginning
  chain is not part of the decrease.
* `hexagon-motif-6.cro` (`ch 2, 2-dc cl in same sp`) gets a 2-leg cluster node plus a separate,
  non-counting ch 2, so the graph never learns that the chain is the cluster's first leg.
  `bobble-flower-coaster-6.cro` (`ch 3, bobble in same st`) is written as a full 5-leg bobble
  after the ch 3. There is no "ch counts as one leg of the cluster" form.
* `solid-centre-lace-border-24.cro` Rnd 8 begins `ch 4 (counts as dc, ch 1), dc in same st`, so
  only 23 of the 24 Vs are `v-st` groups and the count has to say `(23 v-sts)`.
  `teaching-ruffle-shell-doily.cro` and `sunburst-dtr-doily-20.cro` avoid this with
  `ch 3 (does not count as st), shell in same st`, which is less usual wording.

Suggestion: `(counts as beg cl)` / `(counts as first leg)` / `(counts as v-st)` notes.

## 8. No smoothing slip stitch at the end of a spiral

The common "sl st in next st" that ends a spiral before a joined edging works into the *first
stitch of the current round*, which is not in the previous round's target list:

```
Rnd 5: *sc in next 3 sts, 2 sc in next st* x6, sl st in next st. (30)
→ error E_NO_TARGET Rnd 5: needs a stitch to work into but Rnd 4 has none left.
```

`spiral-sc-mat-fan-edge.cro` Rnd 8 uses `join` instead, which turns that spiral round into a
joined round.

## 9. Count units for tog stitches

`(20 tr3tog)` gives info `I_COUNT_UNVERIFIED` ("the compiler does not count that unit"), even though
3.8 says a stitch name counts nodes of that type. `sunburst-dtr-doily-20.cro` Rnd 5 writes
`(20 tr, 20 sc)` instead, which passes because a tog node has its base type. Then a cluster
(`3-tr cl` = tr3tog with `tag: cluster`) and an ordinary tr2tog over stitches cannot be told
apart in a count, except by the `cl` unit. Suggestion: accept `dec`, `tog`, and `<st>Ntog` as count
units.

## 10. Strict space lengths need explicit skips

`next ch-1 sp` is an error if the next space is a ch-2 (3.3), so a round that alternates space
lengths has to name every skipped space (`petal-doily-12.cro` Rnd 8: `ch 2, sk next ch-2 sp,
3-tr cl in next ch-1 sp, …`). This is good as a check, but vintage text says "into the next loop
of 1 ch" and leaves the reader to pass over the other loops. A transcriber will either add skips
(an editorial change) or fall back to plain `next sp`, losing the check. A
`next ch-1 sp, passing others` style form, or an info rather than an error when spaces are passed,
would help.

## 11. Smaller points

* **Count annotations with a repeated unit** are each checked against the whole round, not
  added together. `(64 sts, 16 tr, 8 ch-3 sps, 8 ch-3 sps)` fails twice. That is reasonable, but
  vintage counts are often phrased per kind ("8 loops of 3 ch between the petals and 8 at the
  points"). A way to qualify a unit by position would help.
* **Range labels need an identical count**: `Rnds 10-11:` in `wheel-mesh-centrepiece-8.cro`
  works because the mesh does not grow. "Repeat the last round 3 times, adding 1 ch to each loop
  each time" (common in vintage mesh) needs one line per round.
* **Joining motifs** (granny and hexagon join-as-you-go) are out of scope (5) and keep
  `granny-square-motif.cro` and `hexagon-motif-6.cro` single motifs. Vintage "wheel" tablecloths are
  mostly joined motifs.
* **Flatness of cornered motifs**: as flatness.md says, rounds are circles. For the granny square
  and hexagon here, the chain-space corners keep the analytic numbers inside tolerance anyway. A
  solid-dc square (no corner spaces) would read as "over".

---

# Vintage transcription (2026-12-04)

Gathered while transcribing the 13 `vintage-*.cro` files from owner-supplied scans of 1847-1915
books (see `VINTAGE_NOTES.md`). **51 candidate pieces worked in the round** were read closely
enough to judge, in 9 of the 15 books (the filet, wool and edging books have none): 13 were
transcribed, 38 were not. The full list, with the reason for each, is in `VINTAGE_NOTES.md`
("Candidates not transcribed"). Counts below are "candidates affected" (a candidate can
be counted under several items) and, for substitutions, "transcribed files affected". Each item
quotes the original. Items are ranked by how many real patterns they block or distort.

## V1. Joining pieces (blocked 12 of 51; 9 of the 13 transcriptions are motifs cut out of assemblies)

Most vintage doilies and centrepieces are assemblies: Beeton's ten "D'Oyleys in imitation of point
lace" are 10-20 small round motifs sewn on a paper template ("When all these pieces are done sew
them together, as shown in the engraving"); Priscilla Figs. 48, 85, 87, 88, 93 join medallions
while working the last round ("after the fourth t on the sixth ray of star, join to first
medallion as follows: Ch 2, 1 d in 5 ch after 4 t on a ray of first medallion"); the 1888 yoke
and tidy wheels "3 loops of 5 chain on last row joins to 3 loops of last wheel you made"; Kerzman
Nos. XI-XII joins rosettes and leaves by picots. Nine of the 13 transcriptions are single motifs
cut out of such assemblies (`vintage-beeton-*`, `vintage-priscilla-star-medallion-8`,
`vintage-kerzman-rosette-8`). (Being added by another agent at the time of writing.)

## V2. Working into a round other than the last one (blocked 6 of 51)

* Beeton, D'Oyley No. 5, No. 2: "Round 3: 1 double crochet into the 1 double crochet in 1st
  round, 5 chain"; No. 6: "Round 3: 1 double crochet into the 1 in 1st round, 7 chain".
* Kerzman, Rosette No. VI: "Sixth and seventh rounds.—Work like the 4th and 5th rounds yet make the
  s.c. around the back loops of the 3d round, so that the leaves might meet."
* The Lady's Crochet-Book, Rose Antimacassar: "3d round—4 chain 1 double into the inlet" (the
  "inlet" is a stitch of round 1; the petals of rounds 2, 4 and 6 lie in front).
* Instructions for Crochet Work, No. 21 mat: "5th and 6th Rows: ... set needle in back of first
  row and the s.c. is made into holes skipped by the first row of leaves".
* Clark No. 221 Coaster Doily: "3d under each 2ch, join ... 2nd Row. (Ch4, 1tr over tr) 10
  times" (the trebles of the mesh are under the round of doubles that covered it).

This confirms item 1 above as the main gap for layered (petal-behind-petal) Victorian work.

## V3. Stitches into single chains of a chain loop or ring (substituted in 10 of 13 files; blocked 2)

The notation can work into a chain *space*, or into the chains of a foundation/hook chain, but not
into one chain of a loop made in the previous round, nor into the chains of a closed ring. Vintage
text does this constantly:

* "Make a chain of 7 stitches, and unite it. Round 1: 2 double crochet into each loop" (every
  Beeton motif; Lambert "Make a chain of fourteen stitches, join both ends together, and crochet one
  plain row all round"; Kerzman "2 s.c. in every ch.st."; Dillmont "2 plain on each of the 3
  chain"): written `N dc in ring`, same count, different anchors.
* Priscilla Fig. 42: "1 t in third st of 5 ch", "1 t in last ch, 1 t over t, 1 t in first st of
  ch", "Ch 3, t over each st all around; there should be 240 sts" (over chains as well as t).
* Beeton D'Oyley 6, No. 1: "Round 6: 1 double crochet into every loop" (into every dc *and every
  chain* of the 11-chain loops); D'Oyley 5, No. 9: "Double crochet into the centre of the 9 chain".
* Blocked: Clark No. 210 Star Centerpiece ("Ch306 sts, join. (31 tr in 31sts, ...) 9 times") and
  Priscilla Fig. 56 ("Sl to 10th st of first long loop, ch 3 (as 1 t), 3 t over same loop").

Suggestion: let `ch` address the chains of a ring and of a chain space of the previous round
(`dc in 3rd ch of next ch-5 sp`, `2 dc in each ch of ring`), anchoring on the chain node.

## V4. A chain at the start of a round is always a turning chain (rotated 13 rounds in 5 files)

Very many vintage rounds open their repeat with chains: "6th round—* Ch 2, picot of 5, ch 2, p,
ch 7, p, ch 2, p, ch 2, d between 5th and 6th t of 5th round *" (Fig. 3); "15th round—* Ch 12, miss
4 t, d over next t; repeat from *" (Fig. 42); "Round 1: *, 7 chain, 1 double crochet into the
circle, repeat from * twice more" (Beeton); "Fourth round.—* 3 ch.st.; 1 d.c. in the middle one
of the next 5 ch. st." (Kerzman). The chains are a chain space that the last stitch of the round
closes, not a turning chain. Every such round had to be rotated (stitch first, chains after):
Fig. 3 Rnds 6, 7, 13; Fig. 42 Rnds 5, 15-20; Kerzman Rnd 4; Beeton trefoil Rnd 1; Beeton star
Rnd 10 (a point made on "7 chain" at the start). Suggestion: a leading chain followed by a repeat
whose body begins with that same chain run, or an explicit `(not a turning chain)`, should form a
space that the round's closing join completes.

## V5. Slip-stitch travel lands on the join stitch (8 rounds in 3 files)

Item 4 above, met in practice: "Sl to second t" (Fig. 42 Rnds 10-13), "Sl over 2 d" / "Sl over 2
t" (Fig. 88 Rnds 6, 9, 10), "Sl over 3 sts" (Fig. 3). Written `sk next st, sl st in next 2 sts` so
the slip stitches land where a crocheter puts them; this is an editorial rewording that every
vintage transcriber will need until D5 is settled.

## V6. Descriptions instead of instructions (blocked or weakened 5)

"Round 3: Increase to 30 double crochet" (Beeton); "increase about every 4 or 5 stitches to keep
the mat flat" (The Lady's Crochet-Book); "Continue picot ch and t in this manner through the last
five rounds" (Fig. 44); "in order to have 108 sts it is necessary to crochet 2 t over each of 4 t,
1 t over 1 t" (Fig. 67, which does not add up against round 6); Dillmont's coloured star is a
method ("make one dark stitch more ... until you have 6 or 8 dark stitches"). The notation has no
way to mark which stitches are the transcriber's choice; suggestion: a per-round
`# editorial:` comment the compiler keeps in `meta`, like the `{source: ...}` idea in item 3.

## V7. Pieces started on something that is not crochet (blocked 10 of 51)

A linen centre ("Double crochet closely around a 6-inch circular linen centre", Figs. 4, 45, 72, 84
and most Priscilla borders), feather-edge or medallion braid (Fig. 12, Kerzman No. VII, Clark No.
239), a mould or padding thread (Dillmont fig. 469 "mount it on a mould, wind a soft thread ...
seven or eight times round it, and make 30 plain stitches upon it"; Lady's mat "Work over this end
of cord"). A `Foundation: linen edge of N sts` (an abstract base of N targets) would admit the
borders, which are the majority of the Priscilla book.

## V8. Into a picot / "picot chain" (blocked 3, substituted 1)

"11th round ... d in picot, ch 4, d in next loop" (Fig. 13); "fasten thread in p at point of
spoke, ch 9, join to next p with d" (Fig. 98); "4th Row: Ch. 7 s.c. into top of each leaf" where the
leaf top is the middle of three picots (1888 No. 111). Fig. 3's "d over middle of next picot ch"
was expressible only because "picot ch" there is a chain loop with picots on it. Item 2 above.

## V9. Smaller gaps met once or twice

* **Between two stitches**: "d between 5th and 6th t of 5th round" (Fig. 3), "12 t between 3d and 4th
  of 6 t" (Fig. 67): anchored on a stitch instead.
* **Spiral round starting at an offset**: "Round 7: 9 double crochet into successive loops,
  beginning on the 5th of the 9 in last round" (Beeton, twice in one motif): rotated; same
  stitches.
* **Back along the other side of a chain made in the previous round**: Beeton D'Oyley 6, No. 1,
  Round 11 edges both sides of sixteen chain-based points; 3.9's `working along the other side of
  the chain` only applies to a chain made in the current round. Round dropped.
* **Beginning cluster** (item 7): "Ch 5, 2 dt (leaving last loop of each on needle and working off
  3 together)" (Fig. 88).
* **Two-leg stitch across distant places**: "dt (2 loops over needle) joined in middle of next 10 d,
  crochet off two and two, thread over, join in middle of next 10 d" (Fig. 56); a `tr2tog` whose
  legs go into two named places with a gap would express it.
* **Roll, knot and star stitches, plaits**: Fig. 52 (roll), Fig. 95 (knot), Priscilla 1908 (star
  stitch circles), 1888 No. 21 XX ("the fullness is laid in plaits by 3 chain, caught into the
  stitch between the points, on the wrong side").
* **Carried colours**: Dillmont's coloured star and Lambert's vandyke border are tapestry crochet;
  3.10 records each stitch's colour, which is enough to chart them, but not the carried strand.
* **One "Row" holding two rounds**: Clark "1st Row. Ch6, miss 1st, 1tr in next st (ch2, miss 1,
  1tr in next st) ten times, ch2, join, 3d under each 2ch, join, ch3." Needs two `Rnd` lines.

## V10. Compiler/checker behaviour met (minimal repros, checked 2026-12-04)

1. A range label as the last round, followed by `Fasten off.` on its own line, is rejected:
   ```
   Rnd 1: ch 4, join to form ring, 8 sc in ring, join. (8)
   Rnds 2-3: sc in each st around, join. (8)
   Fasten off.
   → error E_AFTER_FASTEN_OFF Rnd 3: the pattern was fastened off earlier ...
   ```
   The fasten-off is applied to the first round of the range. Worked round in
   `vintage-priscilla-plate-doily-15.cro` by splitting `Rnds 16-20` into `Rnds 16-19` + `Rnd 20`.
2. A ring made in a `Foundation:` line cannot be the base of the next round's counting turning
   chain (spec 3.4 says the base is the ring only when the ring is made in the same round):
   ```
   Foundation: ch 8, join to form ring.
   Rnd 1: ch 3 (counts as dc), 15 dc in ring, join. (16)
   → error E_NO_TARGET Rnd 1: needs a stitch to work into but Foundation has none.
   ```
   Vintage text always says "Chain 8, join. 1st round—Ch 3, ..."; written with the ring inside
   `Rnd 1`. Consistent with the spec, but surprising; the ring of the Foundation could count as
   "made in this round" for the round that follows it.
3. `trtr` (UK triple treble) still compiles to US dtr, so nothing taller is available (item 5);
   no transcribed pattern needed it, but Priscilla's "lt" (thread over three times) and "qt" and
   Dillmont's quadruple to septuple trebles would.
