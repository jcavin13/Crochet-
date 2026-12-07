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

**Resolved (notation 2, `spec/notation.md` 3.3.1; `docs/decisions.md` 48):** files with `notation: 2` read
`next st` after a join as the stitch after the join stitch. The corpus is in notation 2.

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

**Resolved (notation.md 3.1; `spec/stitches.json`).** Two table rows rather than a formula: `trtr`
(US triple treble, `ttr`; UK quadruple treble `qtr`/`quadtr`) and `qtr` (US quadruple treble,
`quadtr`; UK quintuple treble `quintr`), turning chains 6 and 7, with rows in `stitch_params.json`
(heights dtr + one / two tr→dtr steps), `yarn_defaults.json` and the chart's symbols. The heights
and yarn coefficients are nominal extrapolations, not measurements. UK `trtr`/`ttr` still means US
dtr. Taller ones (Dillmont's quintuple to septuple trebles) would be further rows.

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

**Resolved (notation 2, `spec/notation.md` 3.3.1).** With `notation: 2` the hook sits on the join
stitch: "Sl to second t" is `sl st in next st` and "Sl over 2 d" `sl st in next 2 sts`, as printed
(Fig. 42 Rnds 10-13 and Fig. 88 Rnds 6, 9, 10 now read so; same stitches). Fig. 3 Rnd 9 "Sl over 3
sts" was transcribed in notation 1 as three slip stitches starting on the joining stitch; kept so
(`sl st in same st, sl st in next 2 sts`), since the printed wording would move the stitches.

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

* **Between two stitches** *(resolved, see K6)*: "d between 5th and 6th t of 5th round" (Fig. 3, now
  `sc between 5th and 6th dc`), "12 t between 3d and 4th of 6 t" (Fig. 67, not transcribed).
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
3. *(Resolved, item 5: US `trtr` and `qtr` exist now; UK `trtr` is still US dtr, as it should be.)* `trtr` (UK triple treble) still compiles to US dtr, so nothing taller is available (item 5);
   no transcribed pattern needed it, but Priscilla's "lt" (thread over three times) and "qt" and
   Dillmont's quadruple to septuple trebles would.

---

# Vintage transcription, batch 2 (2026-12-04)

Gathered while adding 9 more `vintage-*` files (7 single pieces, 2 projects in
`data/corpus/projects/`) now that multi-piece patterns exist (spec/project.md). 97 pieces were
judged in 6 books; the ledger with every status is in `VINTAGE_NOTES.md` ("Candidate ledger, batch
2"). Every example was checked with `app/scripts/check.ts` on 2026-12-04.

## What still blocks vintage patterns, ranked (pieces blocked in batch 2)

| Rank | Gap | Pieces | Original sentence |
|---|---|---|---|
| 1 | J1 joins that are only drawn (free arrangements) | 11 | Beeton, all ten d'oyleys: "When all these pieces are done, join them as shown in the engraving, sewing them firmly together"; Stars in Crochet: "Join the stars by a few stitches, as seen in the illustration" |
| 2 | V7 non-crochet base (linen, braid, cord, a winding) | 8 | Kerzman fringe: "Wind the thread 20 times around a knitting needle ... Work 31 t. around the winding"; Priscilla Fig. 88: "linen centre about 3 1/2 inches" |
| 2 | V6 description instead of instructions | 8 | Fig. 81: "d over each st, widening enough to keep work perfectly flat"; Clark No. 200: "Sometimes putting 2 doubles in one st, so there will be 38d in 5th row" |
| 4 | V2 working into an earlier round | 7 | Beeton D'Oyley 1, No. 2: "Round 3: 1 double crochet over the double crochet in 1st round"; Daisy couvrette: "Work at the back of the last row, behind the petals"; Fig. 57: "d joined (over 9 ch) in t of 5th round" |
| 5 | V9 other side of chains made in an earlier round | 5 | Beeton D'Oyley 5, No. 4: points "8 chain, miss the 1st, and work into successive loops ...", then Round 4 "work the other side of the point to correspond" |
| 6 | V8 into a picot | 3 | Beeton No. 276: "1 long stitch into the loop formed with the 5 chain"; Fig. 36: "2 picots of one wheel to 2 picots on the next wheel" |
| 7 | J3 joins along part of a side, or several join points to one neighbour | 2 | Fig. 88: "join to first medallion ... repeat the 2 ch, joining alternately to the 5 ch loops until the last loops before the next rays are joined"; 1888 wheel tidy: "these wheels are joined together by the 3 leaves on last row", the filler "s. c. to leaf on the wheel" eight times round 4 wheels |
| 8 | J2 circles sewn at touch points; touch points every 30° only | 1 (+1 variant) | Beeton No. 276: "120 circles sewn together like the engraving"; "If a round couvrette is wished ... sew 8 circles round the centre one" (8 neighbours = 45°, not a multiple of 30°) |
| 9 | V3 single chains | 1 | Clark No. 240: "Chain 204. Ch6, miss 2, tr in 3rd st" |

Joins themselves are no longer the main blocker: of the batch-1 "V1" candidates, the ones that join
whole sides were transcribable (1888 No. 19x, four squares "slip stitch together"; Fig. 93 one row).
What stops the rest is J1 (no stated geometry), J3 (part of a side) and J2 (sewing at points).

## J4. The vintage join-as-you-go is not the notation's rule (Fig. 93)

Fig. 93 joins a new square medallion along a solid side of 14 trebles with **two** slip stitches,
and keeps all eight chains of each corner loop: "Ch 4, join with sl to middle of 8 ch on first
medallion, ch 4, miss one mesh, 5 t over next mesh, join to corresponding st on first medallion,
4 t over next mesh, join to corresponding st ..., 5 t over next mesh, ch 4, join with sl to middle
of 8 ch". The high-level `joining side a to side b of P` would join after every one of the 14
stitches and replace a corner chain by the slip stitch (spec/project.md 4). So every joined copy
had to be written out as its own `piece` with explicit joins (`along side 1 of Medallion 1, sl st
in 3rd sp of it, …, sl st in 33rd st of it, …`), six full definitions for six identical motifs.
Suggestions: (a) a join pattern on the `make` line, e.g. `joining side 3 to side 1 of Medallion 1
(at corners and after the 5th and 9th st)`, or a `join: every 5th st` style option; (b) corner
joins that keep the chains (`ch 4, sl st, ch 4` in an 8-chain loop) as an option of the rule.
Not expressible either, but not the notation's fault: the text never says what happens at a corner
where two joined sides meet, so only a strip (each medallion joined on one side) is faithful.

## J5. Compiler and checker behaviour met (minimal repros, checked 2026-12-04)

1. **A square whose corners are bare chain arcs is read as a circle, silently inside a project.**
   Fig. 93's corners are "ch 8, miss one mesh" (no stitch group in the corner):
   ```
   title: r
   piece Square:
   shape: square
   Rnd 1: ch 4, join to form ring, ch 3 (counts as dc), 11 dc in ring, join. (12)
   Rnd 2: ch 3 (counts as dc), dc in next 2 sts, ch 5, *dc in next 3 sts, ch 5* x3, join. (12 dc, 4 ch-5 sps)
   assembly: grid 2 x 1 of Square, joined as you go.
   → error E_SYNTAX assembly: a grid needs squares (or rectangles), but Square is a circle.
   ```
   As a single-piece file the same rounds give `W_SHAPE` ("no 4 corners stand out"), but inside a
   `piece` definition joined with explicit `along side … of …` joins there is no diagnostic at all:
   the declared shape is dropped and the piece has one side and 12 touch points. Fig. 93 is
   therefore written without `shape:` and its explicit joins count places along the neighbour's
   whole last round ("33rd st of it"). The chart then lays the medallions out as circles, and
   `src/core/chart/assembly.test.ts` ("join stitches lie on the shared edge") fails for
   `projects/vintage-priscilla-square-medallion-strip.cro` (a join stitch ends 22 mm from its
   target). Suggestion: a corner may be a chain arc that spans a missed space (the arc's middle as
   corner target), at least when `shape:` is declared.
2. **Corners are lost through a round whose corners are bare chains.** In 1888 No. 19x the 8th
   row goes "Around the corner chain 5" (no stitch in the corner space) and the 9th row puts
   (dtr, ch 3, dtr) in that chain. With `shape: square` alone the grid assembly says "Square is a
   circle"; with `shape-from: Rnd 9` the project compiles cleanly, but the definition compiled on
   its own then warns: `W_SHAPE declared square but the rounds repeat 24 times, so the flatness
   check, chart and 3D view judge it as a square (detected)`: a warning that contradicts itself.
   (A small square with the same structure, `ch 5` bare corners then `(2 dc, ch 3, 2 dc)` corner
   groups, is detected correctly, so the trigger is probably the 24 fans of the last round.)
3. **The printer drops the `(loop)` note**, so `ch 5 (loop)` round-trips to a turning chain:
   ```
   Rnd 1: mr, 12 sc in ring, join. (12)
   Rnd 2: ch 5 (loop), sk next st, *sc in next st, ch 5, sk next st* x5, sc in next st, join. (6 sc, 6 ch-5 sps)
   print(ast, {terms: 'UK'}) → "Rnd 2: ch 5, miss 1 st, *dc in next st, ch 5, miss 1 st* x5, …"
   → recompiled: E_COUNT_MISMATCH Rnd 2: pattern says 6 ch-5 sps but the round makes 5 ch-5 sps.
   ```
   `src/core/project/project.test.ts` (corpus projects round-trip) fails on
   `projects/vintage-white-tidy-four-squares.cro` for this reason (its 9th row opens with
   "Chain 5, double treble crochet into the next hole"). The single-piece corpus test would fail
   the same way for any `data/corpus/*.cro` that used `(loop)`.
4. `src/core/project/project.test.ts` asserts "has 4 project patterns"; with the two vintage
   projects there are 6.
5. `ch 5 (loop)` at the start of a round followed by `join` closes the round with a slip stitch
   into the round's first *stitch* (the first dtr, after the loop), not into the base of the
   loop: the opening loop then hangs from the previous round's join and the closing slip stitch
   spans one more group than the crocheter's. Same stitches and counts; the anchor differs.

## J6. Originals that are internally inconsistent (batch 2)

Not notation gaps; listed so nobody "fixes" them silently. Beeton D'Oyley 1, No. 11 (Round 3 "miss
2 loops" over 20 stitches); D'Oyley 4, No. 5 (Round 4 "miss 3 loops" over 51); D'Oyley 7, No. 1
(Round 5 "miss 2 loops" over 88); D'Oyley 9, No. 2 (Round 2 makes 32 on 30); Priscilla Fig. 79A
(Round 11 "miss 2, t over next" over 242, and Fig. 79B built on it); 1888 No. 19x border (its 1st
row makes groups of 3 trebles, its 2nd row needs runs of 5 stitches), and the same tidy's 2d row
prints "chain 5" at one corner where the other three have "chain 3" (kept as printed in the file).

## J7. Smaller points

* **A new rule worked as hoped**: `ch N (loop)` let 1888 No. 19x's 9th row open exactly as printed;
  colour changes per round (`Rnd 2 (B):`) carried the three-shade 1888 cosy rosette.
* Batch-1's 13 rotated rounds were **not** rewritten to `ch N (loop)` in this batch: given item J5.3
  (the printer drops the note) the rewrite would break the corpus round-trip test.
* Spiral rounds that should begin "into the 2 chain" of a round whose first space is a 4-chain
  (Beeton D'Oyley 6, No. 4, Round 3) or with "a stitch of double crochet into the 1 chain" before
  the petal (D'Oyley 9, No. 3, Round 4) were rotated (V4/V9 "spiral starting at an offset", still
  open).

---

# Notation 3.13: what was added for the items above (2026-12-04)

`spec/notation.md` 3.13 (additive; every corpus file and fixture compiles to the same graph as
before). Examples: `spec/fixtures/extra/earlier/*.cro` (original designs, CC0), pinned by
`app/src/core/notation/earlier.test.ts`.

| Item | Now written as | Status |
|---|---|---|
| 1, V2 earlier round | `sc in next st of Rnd 1`, `sc in blo of next st of Rnd 6`, `(sc, ch 3, sc) in next ch-5 sp of Rnd 3`, `*sc in next sc of Rnd 3, ch 5* x8` (own cursor per earlier round; the round just finished is left alone and not warned) | done |
| 1 spike / relief | `sc in next st 2 rows below`, `fpdc around next st 3 rnds below` (uses up the next stitch, then goes down what it was worked into) | done |
| 2, V8 picots | `sc in next picot`, `sc in next ch-5 picot`, `sc in each picot around`, `join to next picot`, `sk next picot`; count `(6 ch-5 picots)` (item 6) | done (picots of the round worked into, or of an earlier round with `of Rnd N`) |
| V3 single chains | `dc in 3rd ch of next ch-5 sp`, `sc in middle ch of next ch-7 sp`, `2 sc in each ch of ring` (chain ring), then `next ch` goes on along the same space or ring | done |
| snowflake branches (issue S4) | `ch 9, ch-3 picot, sl st in 2nd ch from hook, sl st in next 2 ch, ch 4, sc in 2nd ch from hook, sc in next 2 ch, sl st in next 3 ch` — after the branch the cursor goes on down the spine; a round after the arms can work into the tip picots | done |
| 5 taller stitches (trtr) | — | deferred: not automatic from a shared table. A new type needs `spec/stitches.json`, `stitch_params.json` (4 sets), `pattern.schema.json` stitchType, `yarn_defaults.json`, the chart symbols (`app/src/core/chart/symbols.ts`), the app yarn model (`app/src/core/yarn/model.ts`) and the lab's own tables (`lab/src/crolab/yarn.py` TCH/SIMPLE/TOGGABLE, `builders.py` STITCH_TCH) |

Still open from the lists above: picots and chain loops of the *current* round ("join to the picot
of the previous petal"), between two stitches (V9), the other side of a chain made in an earlier
round (V9, Beeton D'Oyley 5 No. 4 and 9 No. 1), beginning clusters (7), smoothing slip stitch (8).

Vintage ledger (`VINTAGE_NOTES.md`, both batches) — candidates whose recorded blocker 3.13 lifts:

* **V2 earlier round — 13 entries**: batch 1 Beeton D'Oyley 5 Nos. 2 and 6, Lady's Crochet-Book
  Rose Antimacassar (the rose; its joins stay V1), Kerzman No. VI Rosette, 1888 No. 21 Mat, Clark
  No. 221; batch 2 Beeton D'Oyley 1 No. 2, No. 250 Daisy couvrette, Kerzman No. IX (one square,
  "d.c. in relief" = `… rows below`), Priscilla Figs. 57-60 (4; still V6 "Continue with …").
  About 9 become transcribable.
* **V8 picot — 6 entries**: Priscilla Fig. 13, Fig. 98 (after its Fig. 97 wheel), 1888 No. 111
  wheel and the wheel tidy's wheel (single motifs; their joins stay V1/J3), Beeton No. 276 (one
  circle; sewing stays J2), Fig. 36 (one wheel; picot-to-picot joins between wheels stay open).
* **V3 single chains — 3 entries**: Clark No. 210 (`tr in 1st ch of ring, tr in next 30 ch, …`),
  Clark No. 240; Priscilla Fig. 56 stays blocked by its two-place dt (V9). The ten transcriptions
  that wrote "2 dc into each loop" of a chain ring as `N dc in ring` can now be made faithful.
* **Branches back to the spine**: Beeton No. 247 Stars in Crochet (one star; the arrangement stays
  J1).

# Vintage transcription, batch 3 (2026-12-04)

Seven pieces that notation 3.13 unblocked (`VINTAGE_NOTES.md`, batch 3 table and ledger). Four of
them depend on 3.13: `dc in next st of Rnd N` (Beeton D'Oyley 5 Nos. 2 and 6, D'Oyley 1 No. 2,
Clark No. 221), `tr in next picot` / `sc in next picot` / `sk next picot` (Beeton No. 276, 1888
No. 19 wheel), `in 1st ch of ring`, `dc in 6th ch of same sp`, `dc in each ch of next ch-7 sp`
(No. 276, No. 19 wheel). Repros below were checked with `npx tsx scripts/check.ts` on 2026-12-04.

## K1. `sk next st of Rnd N` is a syntax error (bug)

**Resolved (notation.md 3.13, "Skips").** `sk next st of Rnd 1` (any skip, `sk next 2 sts of Rnd 3`, `sk next ch-5 sp of Rnd 2`) skips on that round's own cursor; the repro compiles cleanly. A round that opens with such a skip stands a counting chain made next on the stitch skipped (3.4): `sk next st of Rnd 2, ch 3 (counts as dc), …`. Clark No. 221 Rounds 4 and 6 are now written as printed (`vintage-clark-coaster-doily-11.cro`).

3.13 says skips take a round reference, but the parser stops at `of`:

```
title: k1
terms: US
Rnd 1: ch 4, join to form ring, ch 3 (counts as dc), 11 dc in ring, join. (12)
Rnd 2: ch 1, sc in each st around, join. (12)
Rnd 3: ch 3 (counts as dc), sk next st of Rnd 1, *ch 2, dc in next st of Rnd 1* x10, ch 2, join. (11 dc)
```

→ `5:40 error E_SYNTAX expected "," before the next item but found "of"`. Worked round in Clark
No. 221 by rotating the round so it starts with the earlier-round stitch.

## K2. `same sp` after slip stitches into chains of that space means the last chain (bug or gap)

**Resolved (notation.md 3.13).** After stitches into single chains of a space, `same sp` / `same ch-9 sp` is that space; the 5 tr of the repro go round the loop. `vintage-beeton-doyley-mesh-wheel-8.cro` Round 2 now has its three travel slip stitches.

Beeton's "slip stitch into 3 loops of the 9 chain, 5 long into the same 9 chain" (D'Oyley 1 No. 1):

```
title: k2
terms: UK
Rnd 1: ch 8, ss in first ch to form ring, *dc in ring, ch 9* x8, ss in first st.
Rnd 2: ss in 1st ch of next ch-9 sp, ss in next 2 ch, 5 tr in same ch-9 sp, *5 tr in next ch-9 sp* x7, ss in first st.
```

The 5 tr go into chain #12 (the third chain), not round the loop; `same ch-9 sp` should mean the
space the chains belong to. Worked round by leaving the travel stitches out.

## K3. In a round of slip stitches and chains every chain run is a turning chain (gap)

**Resolved (notation.md 3.4, "A round of slip stitches and chains").** A round made only of slip stitches and chains with two or more chain runs is a round of chain loops (as if every run were `(loop)`), and a plain `join` closes it at the base of its first loop. The repro gives 4 ch-5 sps, joined; Clark No. 221 Round 6 no longer needs `(loop)` notes. A slip-stitch round with one chain run (`ch 1, sl st in each st around`) keeps its turning chain.

Clark No. 221 Round 6 ("sl-st ... ch 5 ... sl-st ...") has no tall stitch, so each `ch 5` is read
as a turning chain and the round makes no spaces; a plain `join` then has no first stitch:

```
title: k3
terms: US
Rnd 1: ch 4, join to form ring, ch 1, 12 sc in ring, join. (12)
Rnd 2: *sl st in next st, ch 5, sk next 2 sts* x4, join. (4 ch-5 sps)
```

→ `E_NO_TARGET "first stitch" — this round has no stitch yet`; with `sl st in first st of Rnd 1`
instead of `join` → `E_COUNT_MISMATCH ... makes 0 ch-5 sps`. Worked round with `ch 5 (loop)` on
every run and `join with sl st in first st of Rnd 4`. A chain run that is followed by more
stitches in the same round (here the next sl st) should not be a turning chain.

## K4. Only the first chain-from-hook run of a round gets its skipped chain marked `tch` (bug)

**Resolved (notation.md 4a).** A chain worked back from the hook in a round worked onto another one is plain to its tip in every repeat; only a foundation chain (made in the round before, or opening the piece's first round) keeps its skipped chains as a turning chain. Marking every tip instead would have changed four existing graphs with lab references (star-16, snowflake_fern); this way only `vintage-beeton-doyley-star-petals-8` changed (the first petal of each petal round), and its symmetry report reads C8.

```
title: k4
terms: US
Rnd 1: ch 8, join to form ring, ch 1, 8 sc in ring, join. (8)
Rnd 2: *ch 4, sc in 2nd ch from hook, sc in next 2 ch, sc in next st* x8, join. (32)
```

Node dump: in the first petal the skipped chain has `role: tch`, in petals 2-8 it has none, so the
eight petals are not alike and the symmetry panel reports "C1, no repeat" for
`vintage-beeton-doyley-star-petals-8.cro` (petals worked from the hook in Rounds 2, 4, 6, 8).

## K5. The other side of a chain made in an earlier round (blocked 5 in batch 3)

**Resolved (notation.md 3.13, "The other side of a chain made in an earlier round").** `sc in other side of next 10 ch of Rnd 4`, `sk other side of next ch of Rnd 4`, `sc in other side of each ch across` (the rest of that chain); without `of Rnd N`, the round just finished. Chains are walked base to tip, run by run; anchors `{node, part: "base"}`. The five blocked candidates are lifted (not yet transcribed; `VINTAGE_NOTES.md`, batch 3 ledger).

Leaves and points made on a chain in one round and finished down the other side in a later
round: Kerzman No. VI Rosette Round 5 ("1 s.c. in the first 10 of the next 11 ch.st. of the last
round"), 1888 No. 21 Mat ("d. c. up opposite side of chain"), Beeton D'Oyley 5 Nos. 4 and 5, No.
247 Stars. 3.13 reaches stitches of an earlier round and the chains of a space, but not the
unworked side (bottom loops) of a chain run. Wanted: `sc in other side of next 10 ch of Rnd 4` or
the same with a named chain.

## K6. Between two stitches (Clark No. 221)

**Resolved (notation.md 3.13, "Between two stitches"; SPEC_NOTES 48-49).** `sl st between next 2 sts`, `sl st between 3rd and 4th sc`, `dc between 1st and 2nd sts of Rnd 3`. The anchor is `{node: a, between: b}` (a new optional field, not a new `part`): a consumer that does not know it reads the anchor as the top of stitch a, half a stitch off, as before. Clark No. 221 Round 6 is now `sl st between 3rd and 4th sc`, Priscilla Fig. 3 Round 6 `sc between 5th and 6th dc`. The chart, the simulation and the symmetry analysis still place the leg on stitch a until they learn the field.

Before: "1 sl-st between 3rd and 4th d" (Round 6) had no form (V9); placed in the 4th sc.

## K7. Smaller points

**Done.** The ledger names the wheel No. 19.

* Ledger note: the 1888 wheel the 3.13 list calls "No. 111" is No. 19 (OCR misreading of the
  caption).

## K8. Charts of hook-worked petals and layered tiers (app, not notation)

**Open (chart, not notation).** Not changed here. Since K4 the hook-worked tips of `vintage-beeton-doyley-star-petals-8` are plain chains in every petal, as in `vintage-beeton-doyley-star-16`; the chart should be re-checked.

All seven render in the chart view. Two read badly against the engravings: in
`vintage-beeton-doyley-star-petals-8` the petals worked from the hook are drawn as long radial
spikes, and in `vintage-beeton-doyley-layered-rose-6` the six tiers of petals overlap in a spiral
instead of lying in rings behind one another (the loop rounds sit behind the petals). The other
five look like their engravings or photo. The simulation survey passes for all seven.

### Picots and loops made earlier in the same round (deferred in 3.13)

**Resolved (notation.md 3.13, "Picots and chain loops made earlier in this round").** `sl st in last
picot` ("join to the picot of the previous petal"), `2nd last picot`, `last ch-5 sp`; with `first
picot` / `first sp` of this round (3.3) a last petal can be joined to the first. Example:
`spec/fixtures/extra/earlier/joined_petals.cro`.

# Vintage transcription, batch 4 (2026-12-04)

Five pieces (`VINTAGE_NOTES.md`, batch 4 table and ledger), four of them on the forms 3.13 added for
K5: `in other side of next N ch` / `sk other side of next N ch` (Kerzman No. VI, 1888 No. 21 mat,
Beeton D'Oyley 5 No. 4, D'Oyley 9 No. 1), `of Rnd N` with `blo`, `first ch-1 sp of Rnd 3`, and a
round of slip stitches and chain loops (1888 No. 21 Row 7). All of those worked as specified. The
items below are what was still missing or met on the way. Repros checked with
`npx tsx scripts/check.ts` on 2026-12-04.

## L1. A slip stitch as a target (Kerzman No. VI, Round 8)

**Resolved (notation.md 3.13, "A slip stitch as a target").** `sc in next sl st of Rnd 3` (and `sk next sl st`): in a round that names the unit, the slip stitches of the rounds it works into that anchor outside their own round (not joins) are entries of the target lists, like picots. The repro compiles (one `W_UNWORKED` for the 6 sc of Rnd 3 after the last slip stitch, as it should). Kerzman No. VI Round 8 is now written as printed, `*sc in next sl st of Rnd 5, ch 6, sc in next sl st of Rnd 7, ch 7* x8, join`: the flatness analysis (spec/flatness.md R5) gives a slip stitch worked onto a point the place of what it is worked into, so Round 8 is read out at the leaf tips, as with the point-chain anchor it replaces (until then the file kept that anchor, because flatness read the printed form at the leaves' feet). Flatness, symmetry (C1, the same three defects) and blocking ("blocks flat") are unchanged by the switch.

"1 s.c. in the cl.ch.st. which has been worked in the point of the next leaf": slip stitches are
never targets (3.3), not even of an earlier round, and there is no unit for them.

```
title: l1
terms: US
Rnd 1: ch 6, join to form ring, ch 1, 8 sc in ring, join. (8)
Rnd 2: *sc in next st, ch 6, sc in 2nd ch from hook, sc in next 4 ch, sc in next st* x4, join. (28)
Rnd 3: *sc in other side of next 5 ch, sl st in other side of next ch, sk next st, sc in next 5 sts, sc in next st* x4. (44)
Rnd 4: *ch 5, sc in next sl st of Rnd 3* x4, join.
```

→ `6:18 error E_NO_TARGET Rnd 4: needs a sl st to work into but Rnd 3 has none.` Worked round by
anchoring the sc in the point chain the slip stitch was worked into (`sk other side of next 10 ch
of Rnd 4, sc in other side of next ch of Rnd 4`), the same place but a different node. A
`next sl st of Rnd N` unit (slip stitches of that round as entries of its list only when named,
like picots in 3.13) would say it as printed.

## L2. A stitch into a stitch made earlier in the same round (Kerzman No. VI, Round 11)

**Resolved (notation.md 3.13, "Stitches made earlier in this round").** `sc in last dc`, `sl st in top of last dc`, `sc in 2nd last st`; the repro compiles cleanly, and so does the picot idiom `ch 3, sl st in top of last dc` (a ch-3 sp closed on the dc). Kerzman No. VI Round 11 has its "1 s.c. in the d.c. last worked" back (39 sc).

"3 p., consisting of 5 ch.st. and 1 s.c. in the first of them. Make 1 s.c. in the d.c. last
worked": the sc gathers the three picots onto the dc just made. `last picot` / `last sp` exist
(3.13) but not `last dc` / `last st`; the parser reads `last` as a project side place.

```
title: l2
terms: US
Rnd 1: ch 6, join to form ring, ch 1, 8 sc in ring, join. (8)
Rnd 2: *dc in next st, ch-5 picot, ch-5 picot, ch-5 picot, sc in last dc, ch 3* x8, join.
```

→ `4:73 error E_SYNTAX expected "of it" (or "of Motif 1") — "last …" names a place along another
piece's side but found ","`. Worked round by leaving the sc out (noted in the file). Beeton No. 247
has the same "1 double in the 1 double coming just before the 3 purl".

## L3. A counting chain cannot open a round worked on a round of only slip stitches and loops (1888 No. 21, Row 8)

**Resolved (notation.md 3.4, "A counting chain on a round of slip stitches and chain loops").** The counting chain stands on the round below's join slip stitch (where the hook is). The repro compiles cleanly; 1888 No. 21 Row 8 opens with `ch 4 (counts as dc, ch 1)` as printed.

Row 7 is slip stitches and 6-chain loops (3.4); Row 8 opens "ch. 4 d. c. into second stitch" (the
counting chain rises at the join). The round below has no stitch target, so the turning chain has
no base:

```
title: l3
terms: US
Rnd 1: ch 6, join to form ring, ch 1, 12 sc in ring, join. (12)
Rnd 2: *sl st in next st, ch 6, sk next 2 sts* x4, join. (4 ch-6 sps)
Rnd 3: ch 4 (counts as dc, ch 1), dc in 3rd ch of next ch-6 sp, *ch 1, dc in 5th ch of same sp, ch 1, dc in 1st ch of next ch-6 sp, ch 1, dc in 3rd ch of same sp* x3, ch 1, dc in 5th ch of same sp, ch 1, join. (12 dc)
```

→ `5:8 error E_NO_TARGET Rnd 3: needs a stitch to work into but Rnd 2 has none.` 3.4's base rule
could fall back to the round's join slip stitch (where the hook is), or to the first chain of the
first loop. Worked round by writing a dc into the 1st chain instead of the counting chain.

## L4. Still not expressible (no change since batch 3)

* *(Between two stitches is now written, K6; the border stays out for its twisted stitches and the
  3-hole repeat over 64 holes, VINTAGE_NOTES.)* Between two stitches (K6): the 1888 No. 21 border, Row 5 "3 times s. c. between the 3 and 1
  double of preceding row", Row 6 "1 d. c. between the s. c. and d. c.", Row 7 "1 d. c. between
  every treble"; Row 7 also has a "twisted" dc ("setting the needle in at the left of double of
  preceding row, then back to the right of it"), a stitch with two insertion points.
* Joins (J1, J3): Beeton No. 247 stars ("Join the stars by a few stitches"), the 1888 Fringe Tidy
  (wheels joined by 3 leaves, a filler rosette joined to 8 leaves of 4 wheels).

## L5. App behaviour met (not notation)

* Chart (K8 still open): the hook-worked leaves of `vintage-kerzman-leaf-rosette-8` (Rounds 4-7) are
  drawn as long radial spikes, as in `vintage-beeton-doyley-star-petals-8`; in
  `vintage-beeton-doyley-point-star-6` the 36 fans of Round 5, which edge the six points, are laid out
  as one wide outer ring of spikes instead of following the points. `vintage-beeton-doyley-cone-star-7`,
  `vintage-white-mat-leaves-8` and `vintage-white-fringe-wheel-20` look like their engravings / photograph.
* Blocking (`blockFlat`): `vintage-kerzman-leaf-rosette-8` → "Rnd 5 folds over itself even when pinned
  out" and `vintage-white-fringe-wheel-20` → "Rnd 1 folds over itself" (24 sc in an 8-chain ring under
  12 dc / 60 sc / 60 dc / 80 dc rounds; 24 sc in the ring alone blocks flat). Both are flat pieces in
  print; the counts are the book's. The other three block flat.
* Mining (`src/core/mine`): `vintage-white-mat-leaves-8`'s reconstruction matches technique on 2 of 10
  rounds, below the test's floor of ceil(10 / 4) = 3 (`mine.test.ts`, "every vintage piece compiles as a
  reconstruction"): the designer has no two-tier leaf round.

# Vintage transcription, batch 5 (2026-12-05)

Eleven pieces chosen for variety (`VINTAGE_NOTES.md`, batch 5 table and ledger): the corpus's first
rows (an edging, a filet insertion, a belt, two stitch samples), a square and a hexagon for joining,
a five-point star, an Irish rosette and a ring of interlinked rings. The items below are what could
not be written as printed, each with the printed wording and a proposed form. Repros were checked
with `npx tsx scripts/check.ts` on 2026-12-05.

## M1. Padding ring and padding cord (Irish Crochet Lace 1910, Figures 19-27)

"Make a thick ring by crocheting 24 double over the same" (Figure 26); the sprays work "double over
the cord alone" and back over the stitches with the cord (Figure 19 and the sprays). A padding ring
is thread wound round a gauge and covered with stitches; its bulk sets the ring's size, which a
magic ring does not have, so the flatness analysis reads the 48-treble Round 2 of
`vintage-irish-rosette-6` as a ruffle. Stitches "over the cord alone" have no base stitch at all.
Proposed: `pr N` (padding ring of N wraps, a ring with a circumference taken from the wrap count) and
`over cord` as a place (`24 sc over cord`), giving nodes with no anchor and a `cord` tag; until then
the files use `mr` and say so (V7 stays the reason for the sprays).

## M2. A ring closed with a stitch; rings linked through each other (Lady's Crochet-Book 1879, p. 11)

"Make a chain of 25 ... and unite with a double stitch" (the closing stitch is a double, not a slip
stitch), and "Begin another with 25 chain in gray, but before uniting the two ends pass one through
the last ring, so as to join them together in a link". Then a stripe is worked "into a hole in the
1st ring ... Continue thus to work into 8 holes, then pass on to the next ring". The file writes
`ch 25, join to form ring` (a slip stitch). Proposed: `join with sc to form ring` (the closing stitch
kept as a node of the ring round, not counted), and for the project level a `link` method (spec
project.md): `make 12 ring: ring, linked through previous`, with a border that can run along "8
holes of each ring" (`*sc in next 8 sps of ring, ...* across rings`).

## M3. A counting chain on the last foundation chain; a filet first mesh (Clark No. 237; New Filet 1912)

Clark: "Ch39, turn. Ch3, for first tr; tr in each of the following sts" (39 stitches with the
ch 3). New Filet: "a chain of 28 and chain 5 more to turn ... work a t into the 9th from the needle,
thus making first mesh of the first row".

```
title: m3a
terms: US
Foundation: ch 39.
Row 1: ch 3 (counts as dc), dc in each ch across. (39)
```

→ `4:8 error E_NO_TARGET Row 1: needs a stitch to work into but Foundation has none.`

```
title: m3b
terms: US
Row 1: ch 33, dc in 9th ch from hook (skipped ch count as dc, ch 2), *ch 2, sk next 2 ch, dc in next ch* x8.
```

→ `3:61 error E_SYNTAX expected ")" to close the note "(skipped ch count as dc, sp)" but found ","`.
Worked round: Clark as `ch 42, dc in 5th ch from hook (skipped ch count as dc)` (same 39); filet as
`(skipped ch count as dc, sp)`, which makes all 8 skipped chains one 8-chain space (the first mesh's
2-chain space is lost and Row 1 reads 14 dc, 6 ch-2 sps, 1 ch-8 sp). Proposed: (a) a counting
chain at the start of a row whose base is the last chain of a `Foundation:` chain (the chain it
stands on is used up, as worked); (b) `(skipped ch count as dc, ch 2)` — the first 3 skipped chains
from the far end count as the stitch, the next 2 form a 2-chain space, the rest are the base
(3.14's `(…, sp)` generalised to a stated length).

## M4. Skipped hook-end chains that form a space but do not count (Kerzman No. 16 Lace Edging)

"Make a chain of 9 stitches. 1st row.—1 d.c. in the 5th of the 9 ch.st. ...", then Row 2 "1 d.c.
around the ch. st. coming after the next d.c." — the 4 chains before the dc are a loop worked into
later, and they are not a stitch.

```
title: m4
terms: US
Row 1: ch 9, dc in 5th ch from hook, ch 5, sk next 3 ch, sc in next ch.
Row 2: 11 sc in next ch-5 sp, ch 2, dc in next ch-4 sp.
```

→ `4:40 error E_NO_SPACE Row 2: needs a ch-4 sp to work into but Row 1 made none.` The file writes
`(skipped ch count as tr, sp)`, which makes the space but also counts a tr the book does not have
(Row 1 = 3 instead of 2). Proposed: `(skipped ch form a ch-4 sp)` / `(skipped ch as sp)`: the
skipped chains become a chain space of the row and count nothing.

## M5. A turned joined round starts at the round's last stitch (Kerzman No. I Square, Dillmont fig. 442)

Dillmont: "Finish the row with 1 single = turn the work = 2 plain, 3 plain on the second of the first
3 plain"; Kerzman: "Turn the work and crochet on the wrong side a row like the second row". In hand
work the first stitch of a turned round goes into the stitch the join went into (the round's first
stitch, now on the right of the hook). The compiler starts a `turn,` round at the round's last stitch
(and `same st` there is the last stitch too), so every count in the printed order is off by one: the
hexagon's Round 3 must be written `dc in next st, 3 dc in next st, …` instead of the printed "2 plain,
3 plain", and the square's ridged rounds were generated to land the corners (symmetry D4 / D6 with no
defects confirms the placement). Repro (`m5`): `Rnd 1: ch 6, join to form ring, 2 dc in each ch of
ring, join. (12)` then `Rnd 2: turn, dc in same st, 3 dc in next st, *dc in next st, 3 dc in next st*
x5, join. (24)` compiles, but `same st` is Rnd 1's 12th stitch, not its 1st. Proposed: after `join`
+ `turn`, start at the stitch the join went into (as 3.5 does for an unturned joined round), or a
form `turn, dc in join st` / `in st at base of join`.

## M6. Stitches whose legs go into two places (Kerzman No. 12 and No. V, Series No. 1 cross treble; Dillmont figs. 427, 429; Beeton Nos. 258, 261)

* Kerzman No. 12 Lace Edging: "1 s.c. ... draw together the last of the 3 s.c. first worked and the
  first of the 3 s.c. last worked" (a 2tog across a chain loop).
* Kerzman No. V Rosette, Round 3: a cluster with 2 legs in one stitch and 1 in the next.
* Kerzman No. IX Cross Treble Stitch: "pass the hook through the loop into which the first half of
  the crossed treble stitch has to be crocheted ... miss the two next stitches of the foundation, and
  draw the cotton through the third one ... Crochet two chain stitches ... Make one D. C., passing the
  hook through the two middle loops of the last finished treble".
* Dillmont fig. 427 Double stitch ("Take up a loop right and left of a stitch of the preceding row")
  and fig. 429 ("1 double treble joined to the upper part of the 1st stitch of the 1st row; keep the
  2 last loops ... pass the needle through the fourth stitch of the first row").
* Beeton No. 258: "2 long trebles into the 2nd and 1st of the 6 chain, cast off together with the
  loop".

`dc3tog` takes N legs in the next N stitches or all in one place; legs cannot be split 2 + 1, cannot
skip between them, and cannot take an earlier row or a chain of this row. Proposed: a leg list,
`tr2tog (in next st, sk next 2 sts, in next st)`, `cl (2 legs in next st, 1 leg in next st)`, with
`of Rnd N` allowed per leg; and `x-st` / `crossed tr` for Kerzman's crossed treble (two legs two
stitches apart, ch 2, a dc into the crossing).

## M7. Rows not turned (Lady's Crochet-Book, Antimacassar p. 25, Pin-cushion)

"Make a chain about 23 inches long. You must leave off at the end of every row." Every row is
worked from the right side and the yarn cut. Rows turn automatically and `do not turn` is accepted
only before reverse single crochet:

```
title: m7
terms: US
Row 1: ch 11, dc in 3rd ch from hook, dc in each ch across. (9)
Row 2: do not turn, dc in each st across. (9)
```

→ `4:8 error E_SYNTAX Row 2: "do not turn", but rows are turned automatically — only a row of
reverse sc (crab stitch) is worked without turning (notation.md 3.14).` Proposed: accept `do not
turn` (or a header `rows: not turned` / "fasten off at end of every row") for any row: the row starts
again at the first stitch of the row below, as worked.

## M8. Stitches the notation has no name for

Loop stitch over the finger (Lady's "Short Fringe for Mats": "put the fourfold wool round the
forefinger of the left hand, and then work a double stitch"); picots made by drawing out the loop
(Kerzman No. XIV "This loop is left as a Picot in drawing the needle from it"; Dillmont figs. 434-436;
Beeton No. 261 "purl"); star stitch and knot (Solomon's) stitch (Priscilla Wool 1912, Priscilla
1908; Priscilla C&D Fig. 95); roll / bullion stitch (Priscilla C&D Fig. 52; Dillmont "Bullion
stitch", printed p. 231); Dillmont's "tuft" (fig. 431, used by fig. 474); Tunisian / Afghan stitches
(Kerzman Nos. XVII-XXIII, Dillmont figs. 444-447). Proposed names, all one node: `loop st`
(`loops: N`), `drawn picot`, `star st (N loops)`, `knot st` / `solomon`, `bullion N` / `roll N`
(wraps), `tuft`. Tunisian needs a forward/return pass model and is out of scope.

## M9. Targets inside rows: row ends, rings made mid-row, two parts of one chain

* Row ends: borders round a piece made in rows are covered (3.9, `sc in next row end`), but not a
  strip worked crosswise whose edge is a run of "points" (Kerzman No. 31: "Alternate 1 s.c. in the
  next point of the work; 6 ch.st.", the points being the turning chains of a zigzag centre strip
  worked "partly horizontally, partly vertically"), and not a border worked along one long side only
  (an edging's heading). Proposed: `sc in next row end of first side` / `along top edge` to work one
  side of a row block without the full perimeter.
* A ring or loop made inside a row and worked into later (Beeton No. 252: "sl st in 5th of these 10
  ch" then 13 tr into it; No. 277 two circles per pattern; Kerzman No. 25: "11 ch. st. join them with
  1 cl.ch.st.; ... 12 d.c. around the 11 ch.st."; No. 32 "make a sl.st. in the 6th of the 25 ch.st.
  already worked") — `ch 11, sl st in 1st ch (ring)` cannot be named later in the same row as
  `in last ring`. Proposed: `ring` as a name for a chain closed on itself inside a row, and
  `last ring` / `2nd last ring` as in 3.13 for picots.
* Two parts of one chain (Beeton No. 281: "1 double in the upper part of the chain stitch before the
  last, 1 slip stitch in the lower part of the same stitch") — `in top of` / `in bottom of` a chain.

## M10. Analysis met (not notation)

* Flatness, polygon rule: `vintage-kerzman-ridged-square-4` declares `shape: square`; the polygon
  rule (square) calls the sc rounds 2-4 and 7-11 "ruffle" (each adds 8 stitches, 3 per corner), the
  mesh rounds flat, final "flat". Without `shape:` the circle rule calls every round flat ("flat
  (packed)" for the sc rounds). The square lies flat in its engraving, and blocking (`blockFlat`)
  says "blocks flat". `vintage-dillmont-hexagon-6` (`shape: hexagon`, +12 a round) is "ruffle" from
  Round 3 by the polygon rule, final "ruffle"; it blocks flat. Its engraving does show sides that
  draw in between the corners. The two rules disagree on +8 / +12 sc rounds with 3-stitch corners.
* Corner detection: `vintage-lady-star-5` (no `shape:` header) is detected as a pentagon
  (`polygon/pentagon/detected`), which `polygon.test.ts` ("no corpus pattern is a polygon except the
  granny square and the hexagon motif") does not expect. It is a five-point star, so the detection is
  reasonable; the test's list needs it (or the detector a star exception).
* Blocking: `vintage-kerzman-shell-stitch` → "Blocks flat with firm pinning: Row 7 stretches 10 %"
  (the spike clusters pull two rows together, as they do in wool). The other ten block flat.

---

# Notation for batch 5: what was added for M1-M10 (2026-12-05)

`spec/notation.md` 3.4, 3.5, 3.6, 3.14 (additive: every committed `.cro`, doily preset and motif
preset compiles to the same graph and diagnostics as before, checked by hash, except the four
corpus files restored to their printed form below). Examples: `spec/fixtures/extra/earlier/`
`filet_band`, `hook_loop_edging`, `turned_hexagon`, `split_legs`, `unturned_rows` (original designs,
CC0), pinned by `app/src/core/notation/earlier.test.ts` ("vintage batch 5").

| Item | Now written as | Status |
|---|---|---|
| M3a counting chain on a foundation chain | `Foundation: ch 39.` / `Row 1: ch 3 (counts as dc), dc in each ch across. (39)` — the chain stands on the last chain made (1st from hook) | done; `vintage-clark-popcorn-belt` restored |
| M3b filet first mesh | `dc in 9th ch from hook (skipped ch count as dc, ch 2)` — from the hook: a 2-chain space, the 3-chain counting turning chain, 3 plain base chains | done; `vintage-kirchmaier-filet-insertion` restored (Row 1 = 14 dc, 7 ch-2 sps; the chart's lean and the 8-chain hook-end run are gone: every row's dc sit column over column, asserted by test) |
| M4 non-counting hook-end space | `dc in 5th ch from hook (skipped ch form a ch-4 sp)` (also `(skipped ch as sp)`, `… loop`) | done; `vintage-kerzman-scallop-edging` restored (Row 1 = 2) |
| M5 turned joined round | `turn, dc in same st as join, …` starts in the stitch the join went into, then backwards from the last stitch. `turn, dc in same st` / `turn, dc in next st` keep the old start (the last stitch), so no other file moves | done; `vintage-dillmont-hexagon-6` restored ("2 plain, 3 plain on the second of the first 3 plain"); D6, no defects. `vintage-kerzman-ridged-square-4` left as is (the book prints no counts to restore) |
| M6 legs in two places | `dc3tog (2 legs in next st, 1 leg in next st)`, `tr2tog (in next st, sk next 2 sts, in next st)`, `cl (2 legs in next st, in next st)`, legs `of Rnd N` | done for decreases and clusters (a cluster with legs in two places is a decrease node: the `cluster` tag means one place). Kerzman's crossed treble and Dillmont's double stitch need stitch types of their own (below) |
| M7 rows not turned | `Row 2: do not turn, dc in each st across.` (or a trailing `do not turn` on the row before): the row starts again at the first stitch of the row below | done (rows only; rounds keep the reverse-sc rule). Border row ends follow each row's real direction |
| M1, M2, M8, M9 | — | design notes below; not implemented |
| M10 | — | analysis: `polygon.test.ts` now expects the batch-5 hexagon (6, declared), square (4, declared) and star (5, detected); the flatness rule disagreement on +8/+12 rounds stays open (documented) |

**Design notes (not implemented).**

* **M1 padding ring / cord.** A padding ring is a ring space with a size: `pr 12` (12 wraps) would
  be a `ring` space carrying `wraps: 12`, so the chart, flatness and simulation can give it a
  circumference (wraps × thread diameter / π, from the yarn table) instead of the magic ring's
  zero. `24 sc over cord` needs a place with no anchor (`into: []` plus `tag: 'cord'`); every
  consumer that assumes a counting stitch has an anchor (validator `G_ANCHOR`, chart, sim, yarn)
  must learn it, so it is a schema change, not a parser change. The files keep `mr`.
* **M2 ring closed with a stitch; linked rings.** `join with sc to form ring` can be a ring join
  whose closing node is an `sc` (not counted, like the slip stitch); small and local to
  `compileRingJoin` + printer, but the chart and sim draw the ring's closing node as a slip
  stitch today. Linked rings are a project-level relation (spec/project.md `link` method):
  pieces passed through each other, no shared stitch — a new join kind for the assembly graph,
  the sim and the chart. Deferred.
* **M8 named stitches.** Each needs a stitch type: `spec/stitches.json`, `stitch_params.json` (all
  parameter sets), `pattern.schema.json` stitchType, `yarn_defaults.json`, chart symbols, sim
  stitch geometry and the lab tables. Writing them as an existing stitch would be dishonest (a
  bullion is not a dc), so nothing was added; the files keep their notes. The cheapest honest
  first step is `drawn picot` (a picot of 0 chains with `tag: 'drawn'`, drawn as a picot) and
  `bullion N` / `roll N` as an `hdc`-height node with `wraps: N` (one node, one anchor).
  Tunisian stays out of scope (two passes per row).
* **M9 targets inside rows.** (a) `sc in next row end of first side` / `along top edge` needs a
  partial perimeter list (one side of a row block) in `targets.ts`; (b) a ring made mid-row
  (`ch 11, sl st in 1st ch to form ring` inside a row) can reuse 3.13's `last picot` machinery as
  `last ring` once a mid-row ring join keeps its ring space (today a ring join closes the open
  chain run as the round's ring); (c) `in top of` / `in bottom of` a chain is an anchor `part`
  (as `other side of`), local to targets and the chart's anchor drawing.

# Vintage transcription, batch 6 (2026-12-05)

Five pieces from two 1915 books (`VINTAGE_NOTES.md`, batch 6 table and ledger): Rundall Figs. 14 and
19 (medallions of tr clusters), and the three crochet pieces of *The Priscilla Tatting Book No. 2*
(two stuffed balls and a butterfly body). The items below are what could not be written as printed,
each with the printed wording, read from the page image, and a proposed form. Repros were checked with
`npx tsx scripts/check.ts` on 2026-12-05. Codes N1-N6 are those of `docs/round_lace_survey.md` §6.2.

## N7. A counting chain on a round that opened with a chain loop and was not joined (Rundall Fig. 19)

**Resolved 2026-12-05** (notation.md 3.4, 3.5; notation 2 only): see "Notation for batch 6" below.

Printed: "Chain 10, join. 1st row: 20 s. c. in ring, join. 2nd row: ch. 7, 1 s. c. in 5th st., ch.
7, 1 s. c. in 10th st., ch. 7, 1 s. c. in 15th st., ch. 7, 1 s. c. in 20th st. 3rd row: Ch. 3, 5 d.
c., ch. 3, 6 d. c. in each ch. 7, join." Round 2 opens with a loop and ends on its 4th sc (no join),
in the stitch where the first loop began; round 3's "Ch. 3" rises where the hook is, and its 5 dc go
into the first loop.

```
title: n7
terms: US
notation: 2
Rnd 1: ch 10, join to form ring, 20 sc in ring, join. (20)
Rnd 2: ch 7 (loop), sk next 3 sts, sc in next st, *ch 7, sk next 4 sts, sc in next st* x3. (4 sc, 4 ch-7 sps)
Rnd 3: ch 3 (counts as dc), 5 dc in next ch-7 sp, ch 3, 6 dc in same sp, *6 dc in next ch-7 sp, ch 3, 6 dc in same sp* x3, join. (48 dc, 4 ch-3 sps)
```

→ `6:80 error E_NO_SPACE Rnd 3: needs a ch-7 sp to work into but Rnd 2 has none left.` (Rnd 2 also
warns W_UNWORKED: the join stitch, from which the printed first loop rises, is not a target of it.) In a round
worked onto an unjoined round the counting chain stands on the first stitch target, which is the sc
after the first loop, so `next ch-7 sp` is the second loop and the last repeat runs out. Without the
counting chain (`6 dc in next ch-7 sp, …`) the round compiles (one W_UNWORKED). Proposed: when the
round below opened with a chain loop and has no join, a counting chain stands on the stitch where the
hook is (the last stitch of the round below, as 3.4 does for a round of slip stitches and loops, L3),
and the round's first `next` target is the round below's first item, the opening loop. The file is
written rotated (sc first, the loop last, closed by a join), which keeps the four sc in the 5th, 10th,
15th and 20th stitch but moves where the last loop runs (choice 1 in its notes).

## N8. Beginning cluster (item 7 again: Rundall Fig. 19, Round 4)

**Resolved 2026-12-05** (notation.md 3.4: `ch 4 (counts as leg), tr5tog`): see "Notation for batch 6" below.

"4th row: Ch. 4, 5 t. c., leave last loop of each st. on needle, draw thread through all loop [sic]":
the 4-chain is the first leg of a 6-leg cluster. There is still no form for a beginning cluster; the
file uses the earlier precedent `ch 4 (does not count as st), tr5tog` and passes the join stitch at
the end (`sk next st, join`). The symmetry analysis then counts the 5-leg cluster as a defect (C1 with
2 defects; the other is Round 3's counting chain). Proposed again: `beg tr6tog (ch 4 counts as 1 leg)`
so the cluster has 6 legs and the round is rotationally whole.

## N9. Clusters spread over more stitches than legs: the skipped stitches are not printed (Rundall Fig. 14)

"4th row: 1 s. c. in 1st t. c., ch. 4, 6 t. c. over 8 t. c. (leave last loop on needle, through these
draw another loop to make point), ch. 7, 1 s. c. in ch. 5 below, make 8 points." Writable with leg
lists (`tr6tog (in same st, in next st, sk next st, 2 legs in next 2 sts, sk next st, 2 legs in next 2
sts)`), but which two of the 8 trebles are passed is not printed; the file's choice (3rd and 6th) is
editorial and noted. Round 3 "Ch. 4, 7 t. c. over 6 t. c., ch. 5, 8 t. c., continue" (8 trebles over
6 stitches) is the same kind of choice (increases in the 1st and 6th stitch). Nothing to add to the
notation; a `spread` shorthand (`tr6tog over next 8 sts`) that leaves the placement to the reader
would state the printed wording exactly but compile to a guess, so it is not proposed.

## N10. Printed descriptions that do not fix the piece (V6)

* **Rundall Fig. 12** (8-fold star medallion, 11 rounds), not transcribed. "Chain 6, join. 1st row:
  Ch. 8, 8 d. c., ch. 3 between in ring, join. 2nd row: 5 s. c., in each ch. 3. 3rd row: 48 d. c.,
  join." Round 1 is 8 dc with the ch 8 counting as one (so 8 or 9 groups), Round 2 makes 40 sc, and
  Round 3 puts 48 dc on 40 sc with no word on where the 8 increases go; Round 6 then needs 8 groups of
  12 dc ("Ch. 3, 11 d. c., ch. 5, skip 2 s. c., 12 d. c."), which 48 dc over 16 points of round 4
  does not obviously give. The photograph (read at 600 dpi) shows about 10 holes round the centre,
  not 8, so it cannot settle Round 1 or Round 3. Skipped rather than guessed.
* **Priscilla Tatting No. 2, Figure 115 butterfly body**: "Narrow off by skipping each fourth st until
  closed, stuff body when nearly closed." Skipping every 4th stitch takes 16 → 12 → 9 → 7 → … and
  never closes by rule; the number of rounds is not printed. The file stops after the first narrowing
  round (Rnd 9, 12 sts) and says so (a faithful subset). Proposed: none in the notation; a pattern note
  `until closed` with a final `fasten off, gather` (the ball files end the same way) would need a
  gather/close-by-drawing-up step, which the notation does not have (also met in the two balls:
  "Stuff ... and close" is a note).
* **Picot length**: Rundall never defines "picot" (the abbreviations page lists ch., sl. st., s. c., d.
  c., t. c., st. only). Figs. 14 and 19 use ch-3 picots, an editorial size noted in each file.
* **Rundall Figs. 16, 17**: photographs only; no instructions printed.
* **Rundall edgings Figs. 2-10, 30, 31**: one repeat or less, ending "continue" (Figs. 3, 8), "increase
  2 d. c. in each row" with no end (Fig. 4), an undefined "shell", or "ch. 2 between d. c. below" with
  no count. Fig. 15 has an illegible "r d. c." in Row 1 ("3 d. c. in 6th st., ch. 7, r d. c., ch. 1, 3
  d. c. in last st."), and Fig. 18 prints mesh widths that disagree between rows and no decrease rows.

## N11. Still blocked in Rundall (printed wording)

* **N1, a ring or picot made earlier in the same row as a target** (resolved 2026-12-05; the pieces
  below were re-read and are still underdetermined in print, VINTAGE_NOTES batch 6 ledger). Fig. 21: "ch. 9, sl. st. back in
  s. c., 12 s. c., 5 picot in ch. 9, 3 s. c. in 2 spaces, ch. 9, sl. st. in 2nd picot, ch. 9, 1 sl.
  st. in 4th picot" (picots of a loop covered in the same row). Fig. 23: "ch. 16, sl. st. in 10th st.
  on chain, 3 s. c., picot, 3 s. c. in ring, ch. 9, sl. st. back in center of 1st ring, 12 s. c., 3
  picot in ch. 9, 3 s. c., picot, 3 s. c. in half filled ring" (a ring made mid-row, half filled, and
  finished later). Fig. 22 ("1 d. c., 13th, ch. 3, turn, 1 d. c., ch. 3, 2 s. c., ch. 1, 2 s. c. in ch.
  3 below") does not say which chain 3 "below" is.
* **N2, drop-loop join.** Figs. 27 and 33 ("hook out of ch., pull loop through top of last d. c."),
  Fig. 13 ("ch. 7, hook out of loop, draw loop through 5th s. c. in linen").
* **N6, rows over part of a ring.** Fig. 20: "Chain 15, join, 24 s. c. in ring. 1st row: Ch. 7, 1 t.
  c., ch. 2 in 18 s. c., turn, 3 s. c. in each ch. 2, turn, 3 more rows of s. c., make 2 s. c. extra in
  center to form point" (turned rows over 18 of the ring's 24 stitches, then a round of loops), and the
  medallions are joined ("Join medallions", V1).
* **V7.** Figs. 1, 11, 13, 61, 63 are worked into linen; Figs. 26, 40-44, 50-55 on braid.

## N12. Analysis and chart met (app, not notation)

* **Flatness reads Fig. 14 Round 5 as closing.** `vintage-rundall-point-medallion-8` Round 5 is 11 sc
  and eight 9-chain loops ("4 s. c. in ch. 7 to bring thread in center of ch. 7, ch. 9, 1 s. c. in
  center"); `analyzeFlatness` reports it `closing` (e = -0.381) and Round 6 `cup` (-0.261), so the final
  verdict is `cup`, while the photograph is flat and `blockFlat` says the piece blocks flat. Long chain
  loops between widely spaced sc seem to be read as short arcs. Not changed (outside the corpus).
* **Fig. 19 picots drawn detached.** In the chart of `vintage-rundall-fan-medallion-4` the eight ch-3
  picots of Round 5 float outside the sc edge instead of sitting on it, and Round 4's non-counting ch 4
  is drawn as a short radial chain ending in the air.
* **Closed balls.** The two Priscilla balls and the butterfly body chart their decrease rounds as
  ever-larger outer rings (a flat chart of a sphere; expected), and `blockFlat` correctly says they
  will not block flat (Rnd 7 of the ball would have to stretch 643 %).
* **Fig. 14 Round 5 chart overlap (fails `chart/layout.test.ts`).** Round 5 opens with 4 sc that
  travel along the first 7-chain loop ("4 s. c. in ch. 7 to bring thread in center of ch. 7") and
  closes its last 9-chain loop with `sl st in 8th last sc` (into the 4th sc, not the first). The layout
  lays the 4 sc on the course and then draws the last loop back over them: its 9th chain (node 407)
  falls 0.115 from the 3rd sc (node 327), below the test's 0.2 spacing floor. Only slip stitches get
  the `travel` role (layout.ts ~780), so sc that travel are spaced like any other stitch. Proposed (chart
  code, not changed here): when a round's closing join targets a stitch of the same round other than the
  first, treat the stitches before that target as leading travel (role `travel`, off the course), or end
  the closing loop's chain run short of them.

# Notation for batch 6: what was added for N1, N7, N8, and designs for N2-N6 (2026-12-05)

Added to `spec/notation.md` (3.4, 3.5, 3.13, grammar) with examples in
`spec/fixtures/extra/earlier/` (`ring_round`, `covered_loops`, `cluster_fans`, pinned graphs) and
tests in `app/src/core/notation/earlier.test.ts`. Compile hashes (graph + diagnostics) of every
pre-existing `.cro`, their notation-2 conversions and every generator preset plus 50 seeds per
designer are unchanged (SPEC_NOTES 75).

## N1 (added). Rings and picots made earlier in the same round or row

* `ch 12, sl st in 8th ch from hook to form ring` (also `join in 8th ch from hook to form ring`):
  the last 8 chains are a ring, the 4 before them a stem (a chain run classified as any other).
  `ch 8, join to form ring` after other work of the round closes a ring of all 8 chains there.
* A ring closed on the round's course has `space.mid = true` (schema); a starting ring has none.
* `in ring just made` (= `in ring`, the most recent ring), `last ring`, `2nd last ring`, `first
  ring`; in a later round, rings are target entries when the round names them: `sc in next ring of
  Rnd 2`, `sk next ring`.
* Picots of a ring or space: `sl st in 2nd picot of last ch-9 sp`, `4th picot of 2nd last ch-9 sp`,
  `last picot of ring just made`, `2nd picot of next ring of Rnd 2` (a picot belongs to the ring or
  space its stitch was worked into; counted in the order made).
* Unlocked: Beeton No. 252 (`vintage-beeton-clover-border.cro`, new). Re-read and still skipped as
  underdetermined in print: Rundall Figs. 21, 23, 28; Beeton No. 277 (9 vs 10 scallops; travel
  "under the work" to the next pattern). Kerzman Nos. 25, 32 not re-read in this pass.

## N7 (added). Counting chain after a loop-opened, unjoined round (notation 2)

When the round below opened with `ch N (loop)` and ended on a stitch without a join, its last stitch
is treated as the join stitch J of 3.3.1: moved to the end of the list, used by a counting chain as
its base; `next sp` first is the opening loop. A round whose opening loop rises from the join slip
stitch of the round below no longer reports that join stitch as `W_UNWORKED`. Notation 1 unchanged.
`vintage-rundall-fan-medallion-4` Round 2 is now written as printed.

## N8 (added). Beginning cluster

`ch 4 (counts as leg), tr5tog` (also `counts as 1 leg`, `first leg`, `one leg`): the chain stands on
a base (as a counting chain) and is the first leg of the cluster made right after it; the cluster
node's `into` starts with that base (6 anchors for `tr5tog`), counted once. Anything else after the
chain is `E_SYNTAX`. `vintage-rundall-fan-medallion-4` Round 4 is now `ch 4 (counts as leg), tr5tog`
(the trailing `sk next st` is gone: the base consumes the join stitch).

## N2 (design, not added). Drop-loop join

Printed: "ch. 9 (hook out of ch., pull loop through top of last d. c.)" (Rundall Figs. 27, 33), "ch. 7,
hook out of loop, draw loop through 5th s. c." (Fig. 13). The loop is joined to a stitch without a
slip stitch: no new loop is made, the working loop itself is pulled through. Why not added now: the
graph has no node for it, and every consumer reads a join as a slip stitch (`slst` symbol in the
chart, slip-stitch yarn and height in sim and flatness); a new node type or tag changes the schema,
the stitch tables and all of those consumers, which other agents own at the moment. Proposed form and
graph:

* Text: `drop loop, pull through top of last dc` / `join with drop loop in top of last dc` / `ch 9,
  drop loop and pull through 5th last sc` — a `join`-like item `drop` with any 3.13 target.
* Graph: a `slst` node with `tag: "drop"` (schema enum `tag` gains `drop`), `into` = the target;
  it is a join for counting and targets exactly like a slip stitch (not a stitch, not an entry).
  `describeNode`: "drop-loop join into dc".
* Consumers: chart draws a short connector (no slip-stitch dot); sim/flatness give it zero height and
  zero yarn (the loop is pulled through, no stitch is made); symmetry treats it as a join; designers
  never emit it. `stitches.json` / yarn tables would get a `drop` entry with height 0 and yarn 0.
* Unlocks: Rundall Fig. 33 daisy (one daisy, if the petal count is settled: "make 2 more petals" after
  2 printed gives 4, the photograph 5), Fig. 27 (still garbled "12th 4 s. c."), Fig. 13 on linen (V7).

## N4 (design, not added). Knot stitch (Solomon's knot) and half knot stitch

Printed (Maltese, 1915): rounds of "knot stitch" catching one hairpin loop each; "half kt. st.". The
stitch is a long loop (length set by the worker, about 3/8 in. in Maltese work) locked by a single
crochet worked into its back strand. Not added: a new stitch type needs `stitches.json` (height,
yarn), the chart symbol table and sim geometry (a long, slack loop is not a post), which belong to
other agents; and every printed use found so far is on a hairpin strip (N3), so the stitch alone
unlocks no piece. Proposed: stitch name `knot` (alias `solomon`, `ks`; `half knot` = `hknot`), a
length parameter `knot 10mm` / `(knot of 3/8 in)` stored on the node as `length` (mm), `into` like
any stitch (a full knot stitch = two half knots, the second worked into the target). Height nominal
= length; yarn = 2 × length + one sc. Chart: the standard knot symbol (an elongated loop with an
sc mark). Sim: a slack edge of rest length = length.

## N3 (design note only). Hairpin strip

Not added; needs a strip object (a two-sided row of loops around a centre spine of sc) as a base,
`take 24 loops on one needle` (gathered loops as one target), loop groups (`in next 3 loops tog`),
and joining the strip ends. Proposed: a `Strip:` label like `Foundation:` making `loops: N` per side
as target entries of kind `loop` on two sides (`along side A`), `next 3 loops tog` as one target
(a list of anchors, as leg lists), and `join strip ends`. All Maltese pieces also need N4.

## N5 (design, not added). Row ends of one side

Printed: Rundall Fig. 25 (a scallop worked into the insertion's row ends), Kerzman No. 31. 3.9 works
row ends only as part of a whole border round. Proposed: `sc in next row end of side 2` / `along
row ends of left side` — a row-end list for one side of a block of rows (the side where the rows'
first stitches lie, or the other), in row order, usable from any round or row after the block,
with `sk next row end`. Graph unchanged (`{node, part: "end"}` as in 3.9). Not added now because the
only printed piece needing it (Fig. 25) is also underdetermined ("make 5 rows", "make 6 points").

## N6 (design, not added). Rows over part of a round

Printed: Rundall Fig. 20 "24 s. c. in ring. 1st row: Ch. 7, 1 t. c., ch. 2 in 18 s. c., turn, 3 s. c.
in each ch. 2, turn, 3 more rows of s. c., make 2 s. c. extra in center to form point". Already
expressible in part: a `Row` after a `Rnd` works the round below as a row (its targets from the
cursor), and `sk next 6 sts` can leave the rest. Missing: (a) a row that starts at a given stitch of
the round and ends after N of them without `W_UNWORKED` for the rest (`Row 1: … across next 18
sts`), (b) the round after the rows going round both the rows' ends and the unworked stitches
(3.9-style perimeter of a partial block). Proposed: `across next N sts` as an extent, and `Rnd k:`
after rows over part of a round working a perimeter that joins the row ends of both sides with the
round's remaining stitches. Fig. 20's "2 s. c. extra in center" has no counts (V6), so nothing is
unlocked yet.

# Notation for batch 7: what was added for N2, N4, N5, N6 (short rows), M6 and M8 (2026-12-06)

Notation 3.15 adds six forms, all new wording (no earlier text changes meaning; proved by a hash of
the compiled graph and diagnostics of every tracked `.cro` file, every generator preset and 30 seeds
per designer, before and after). The graph gains only optional fields; a consumer that ignores them
sees a sl st, ch, hdc, ring or row. Examples with pinned graphs: `spec/fixtures/extra/n8/`.

## N2 (added). Drop-loop join

`ch 9, drop loop through top of last dc` / `drop loop and pull through 5th last sc` / `join with
drop loop [through first st]`. A `slst` node with `tag: "drop"`, compiled exactly as the slip stitch
it replaces (same anchor, same closing of a chain loop, same join). As proposed above, except the
spelling (`drop loop [and pull] through`) and the target preposition (`through`, also `in`, `into`,
`to`). Still to do in other areas: chart symbol, zero height and yarn in sim/flatness (see the
hand-over list in the batch report).

## N4 (added, full knot only). Knot stitch

`knot st`, `knot stitch`, `knot`, `solomon's knot`, `knot st (10 mm)`. Unlike the proposal above, a
knot takes **no target**: it is made in the air like a chain and fastened by the next stitch, which
is how the books use it (Priscilla C&D Fig. 95: "make a knot stitch, draw out st and make another k,
d over next loop"). Graph: a `ch` with `tag: "knot"` and optional `length` (mm). A round works into
knots only when it names them (`sc in next knot`, `sk next knot`, `each knot around`), as for
picots. The half knot (Maltese "half kt. st.") is not added: every use is on a hairpin strip (N3).

## M8 (part added). Roll (bullion) stitch

`roll st`, `bullion st`, `8-wrap roll st`, `roll st (8 wraps)`. An `hdc` with `tag: "roll"` and
optional `wraps`. Chosen over a new stitch type so that every stitch table (chart, sim, yarn,
flatness, generators) keeps working: a roll is one pull through a stack of loops, which an hdc
approximates; the tag and wraps let a consumer that knows better draw and size it.

## M6 (added). Padding ring

`pr`, `padding ring`, `pr (15 wraps)`: a `ring` space with no chains, `padding: true`, optional
`wraps`. Clark's "Form ring by twisting thread around the finger" and the Irish books' "thick ring"
read as written.

## N5 (added). Row ends of one side

A row after rows that names row ends works down the side where the yarn is, last row first:
`Row 5: ch 1, 2 sc in each row end across.` Anchors `{node, part: "side"}` as in 3.9. Not added: the
other side (`along row ends of left side`), and row ends used from a round (a round after rows is
still the 3.9 border).

## Short rows (added)

`leave rem sts unworked` / `leave 4 sts unworked` / `leaving … unworked` stops a row early; the row
two later (going the same way) works on into what it left. `Round.short = true`; anchors two rows
back are not a validator warning after a short row. Not added: N6 (rows over part of a round with a
perimeter round after them), which needs a 3.9-style perimeter of a partial block.

## Not added, with designs

* **Hairpin lace (N3).** Unchanged: needs a strip object with two sides of loops, gathered loop
  groups as one target, and joined strip ends. With knots in, it is the only thing blocking the
  Maltese book.
* **Padding cord** (stitches worked over a cord: Irish crochet "work over the padding cord"). Needs
  a cord that is not a stitch but bulks each stitch it passes through: proposed `over pc` as a
  modifier of a stretch of stitches (`*sc over pc in next st* x24`), graph `node.padded: true`
  (and a `cord` object per piece for its turns). Not added: no dated book in hand prints a piece
  whose stitches are otherwise determined.
* **Crossed trebles** (Kerzman Series No. 1 No. IX "Cross Treble"): two legs of one treble worked
  into two places, then a second treble worked into the middle of the first ("the two loops of the
  middle"). Needs an anchor into the middle of a stitch's post (`part: "mid"`), which the schema
  does not have; proposed `tr into middle of last tr` with `{node, part: "mid"}`. Not added: a new
  anchor part changes every consumer's geometry.
* **Linked rings** (Lady's Crochet-Book couvre-pied; M2): rings made one through another are a
  relation between pieces (project level, `core/project`), not a stitch; proposed `ring through
  Ring 3` as a project join kind `link`. Not added (project code is not in this area).
* **Star stitch, loop stitch, tuft, drawn picot (M8).** Each is one node with a count of loops;
  proposed as tags on existing types the same way as the roll (`tag: "star"`, `loops: N` on a
  cluster-like node; `tag: "loop"` on an sc with `length`). Not added: no dated piece found that
  they alone unlock.
* **N1 crab rounds worked onto.** The dated books in hand never work a round onto a reverse-sc
  round (searched for crab, reverse, "from left to right"), so the rule that a reverse-sc round is
  the last stays.

### Batch 7, second round (2026-12-07)

Four more pieces (Priscilla C&D Figs. 80, 76, 67; Beeton D'Oyley No. 1, No. 8) needed no new
notation. They use `ch N (loop)` for an opening chain that is a loop and not a counting chain
(Fig. 80 Rnds 1, 22-23, after travel slip stitches; Fig. 67 Rnd 2, an unjoined round), `between
next 2 sts` and `between 3rd and 4th sts` (3.13, the "between" rounds blocked as V9 in batch 1),
nested `[…] xN` repeats, and `first ch-5 sp of Rnd N` to close a round of loops on the loop the
round started in. The pieces left out in this round are blocked by the originals (V6 counts that
do not close, J1 joins with no place), not by the notation. The expensive gaps (hairpin strip,
padding cord, crossed trebles, linked rings) are unchanged; their designs are under "Not added,
with designs" above.

## Notation round after batch 7 (2026-12-07)

### Added: joining at picots / loops only (spec/project.md 4)

`make B: Square, joining side 4 to side 2 of A at picots` (or `at loops`), and for circles, which
have no sides, `make Flower 2: Flower, joining picot 1 to picot 4 of Flower 1` (`loop a to loop b`
likewise; several with `and`). At picots, a ch-k picot is worked "ch, sl st in the neighbour's
picot, ch, close": in the graph the picot keeps k − 1 chains and the join slip stitch follows it
(`joinAt: "chain"`, anchored on the neighbour's picot node); `pieceGraph` gives the piece back with
the picot whole. At loops, only the side's chain spaces (corner spaces included) are joined, with
the chain-space rule of §4. The explicit form is `ch-2 picot, along side 2 of Motif 1, sl st in 1st
picot of it` (picots are now on the facing list `along` walks); it compiles to the same stitches.
`PieceJoin.at`, `index`, `toIndex` record it (schema updated). Fixtures:
`spec/fixtures/extra/projects/project_picot_flowers.cro`, `project_picot_squares.cro`; tests in
`app/src/core/project/at.test.ts`.

### Added: stitches covering a ring made mid-row are passed over by `each st across` (notation.md 3.4)

The edging designer's finding (a row of 13 sc with two rings of 10 sc made on its course, then
`sc in each st across` gave 43 stitches) is decided the crocheter's way: stitches worked into a
`mid` ring of their own round still count for that round, but are not targets of a later round
(`next st`, `each st across`, `sk next st` pass over them). They are worked into by name:
`sl st in 5th st of next ring`, `3rd st of last ring`, `last st of next ring of Row 2`. Stitches
in a ring of an earlier round (Beeton No. 252's clover leaves) are their round's own line and are
unchanged. All 1108 frozen texts (corpus, fixtures, generator output) compile to the same graphs
as before the rule: no existing text worked across a ring row. Fixture
`spec/fixtures/extra/n9/ring_row_edging.cro`; tests in `app/src/core/notation/n9.test.ts`.
Not added: `each st of next ring` (ordinals, `first`, `last` only).

### Design (not added): star stitch (docs/round_catalogue.md #15)

The star stitch fits the stitch graph without a new node type: it is an sc cluster whose legs are
loops pulled up in several places, closed with one yarn-over, then a ch 1 "eye":

* a star of 5 loops = `sc5tog` with legs in (1) the eye of the last star (the ch 1 just made), (2)
  the last loop of the last star (the place its last leg went), (3)-(5) the next stitches of the
  round below (the first star: the 2nd and 3rd chains from the hook, then the stitches); then
  `ch 1`. The 1908 book's star of 6 loops on straight sides adds one more stitch.
* the next round's "3 t in the eye of every star" is `3 dc in next ch-1 sp` today: each eye is a
  ch-1 space of the star round.

What is missing is only the leg places: a leg `in last ch` (a chain of this round made just
before, 3.13 has chains as targets of later rounds only) and a leg `in same st as last leg` of the
previous cluster. Proposed sugar: `star st (5 loops)` = that cluster plus the eye, tagged `star`
so the chart can draw a star; the sim and stitch tables would treat it as `sc5tog` (no new
`StitchType`, so no change for the sim, chart or stitch-parameter owners beyond an optional
symbol). Not implemented in this round: the two leg places touch the cluster leg resolver, which
every cluster in the corpus goes through, and no dated piece outside C&D Figs. 40-41 (which also
needs "quite tight" / "rather loose" tension changes) would be unlocked.

### Design (not added): short rows inside a round (pineapple tips, docs/round_catalogue.md #1)

The 1915 pineapple doily finishes each pineapple tip in rows over that pineapple's meshes only,
fastens off, and rejoins at the next pineapple. `Round.short` (3.15) is a row that stops early and
whose held stitches the row two later picks up; a tip is different: rows over a slice of a round,
several slices per round, each slice its own little piece, nothing after them going round. It is
not a contained extension of `Round.short`. Proposed form (same as N6, "rows over part of a
round"):

```
Tips (x8, over each pineapple of Rnd 15):
Row 1: sl st in next 2 ch, sl st in next ch-3 sp, ch 3, sc in next ch-3 sp, *ch 3, sc in next ch-3 sp* x2, turn. (3 ch-3 sps)
Row 2: …, turn.
Row 3: sc in mesh at top, fasten off.
```

The graph would get one round per tip row (`round.part = k`, the slice index, and `round.slice` =
the targets of the base round it spans), the slices found from the base round's repeat (one per
repeat, starting where the text's first stitch lands), `W_UNWORKED` per slice, and a later round
(if any) working round the tips' row ends with 3.15's row-end lists. Cost: target lists for a
slice, repeat detection of the base round, row ends of several small pieces in one round — every
consumer that assumes one row per round index (chart layout, sim, counter) would see a round that
is one of eight in parallel. Left as a design until a designer needs pineapple tips; today the tips
can be written as the last rounds (closing each panel with `sc in mesh at top`).
