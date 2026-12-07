# Corpus batch 7 (2026-12-06/07)

Batch 7 adds five vintage pieces to `data/corpus/`, all from dated public-domain books (date and
publisher printed in the book): one Clark button made in the first round of work (padding ring,
notation 3.15) and four more in the second round. Each file header has a "NEW FOR THE CORPUS"
note, the numbered editorial choices and the confidence. The verbatim source texts are in
`data/corpus/sources/`. The skips and their reasons are in `data/corpus/VINTAGE_NOTES.md`, in the
"Candidate ledger, batch 7". Every piece compiles with 0 errors and 0 warnings.

## New pieces

| File | Source, page (PDF) | Rnds | Symmetry | What is new |
|---|---|---|---|---|
| `vintage-clark-button-5.cro` | Clark's Crochet Book 1915, Buttons No. 4, p. 27 (29) | 3 of 4 | C1 (1 defect) | first padding ring (`pr`); bars worked between the stitches of the ring round |
| `vintage-priscilla-star-mesh-doily-5.cro` | Priscilla C&D 1915, Fig. 80, p. 41 (43); photo p. 39 (41) | 32 of 35 | C1 (2 defects) | a solid five-point star that turns into mesh in the round; two travel slip stitches open every round; then mesh-to-solid, fan, tr-pair mesh and V-point border rounds |
| `vintage-priscilla-pair-wheel-6.cro` | Priscilla C&D 1915, Fig. 76, p. 38 (40) | 5 of 13 | D6 | a wheel of stitch pairs: V pairs, fans in the V spaces only, dc-and-ch-1 spokes, 2-dc pairs that miss the space over each gap between fans |
| `vintage-beeton-doyley-gap-wheel-28.cro` | Beeton 1870, D'Oyley No. 1, No. 8, p. 234 (256) | 5 (complete) | C28 | a round worked wholly into the gaps between the stitches below (2 dc between each pair of trebles); 28-fold, the highest order among the vintage pieces |
| `vintage-priscilla-gap-shell-rosette-6.cro` | Priscilla C&D 1915, Fig. 67, p. 34 (36) | 4 of 27 | D6 | a 12-dc shell worked into the gap in the middle of its 6-dc group, with a sl st into the gap between groups |

The corpus now has 56 vintage files: 54 single pieces and 2 projects.

## Round types and design principles seen

Each item gives the stitch counts per repeat, how the round sits on the round below, and the growth
per round. Ratios are per repeat unless stated.

### 1. Wedge star: growing solid wedges separated by chain corners (Fig. 80, Rnds 2-11)

- 5 wedges of sc with a ch-3 corner loop between them.
- Each round:
  1. Slip-stitch over 2 stitches.
  2. Miss the first sc of the wedge.
  3. Work sc in each remaining sc.
  4. Work 3 sc in the ch-3 corner, then ch 3.
- Each wedge grows by +2 sc a round: it loses 1 at the start and gains 3 in the corner. The first
  ten rounds go 3, 5, 7 … 21 sc per wedge, a total of 15 + 10 a round.
- The wedge moves forward by one stitch each round, so the star points spiral slightly. This
  differs from a centred increase.
- Generator element: `wedge(n, grow=+2, corner=ch3, entry=sl×2)`. It is a flat polygon with
  k = 5 corners: the total grows by 2k a round, the same as a flat k-gon of sc.

### 2. Wedge-to-mesh taper (Fig. 80, Rnds 12-21)

- Each round, the wedge loses 2 sc (one missed at each end) and gains one 5-chain mesh loop beside
  it. It runs from 19 sc + 2 loops down to 1 sc + 11 loops.
- The corner loop itself becomes a mesh loop: sc into the ch-3, with ch 5 on each side.
- At the end, 5 × 11 = 55 loops form an even net. Two more net rounds with travel slip stitches
  (ch 5, then ch 7) hold the count at 55.
- Principle: in a mesh doily, solid and mesh trade places stitch for loop while the total width
  stays even.
- Generator element: `taper(solid -2, mesh +1)`. It is the reverse of a star, and gives a
  "solid star in a mesh disc" layout.

### 3. Mesh-to-solid closing round (Fig. 80, Rnd 24; Fig. 76, Rnd 3)

- Fig. 80 works 4 dc in each ch-7 loop (55 → 220 sts).
- Fig. 76 works 7 dc in each ch-3 V space and passes the ch-2 spaces over: 6 fans of 7.
- The stitches per loop roughly match the loop length (ch 7 → 4 dc, ch 3 → 7 dc, a fan), which
  sets whether the round lies flat or flutes.

### 4. Fan-on-stitch rounds (Fig. 80, Rnds 25-27)

- 5 dc in one stitch, then miss 3 → the count grows by 5/4.
- 5 dc in one stitch, then miss 4 → the count holds (5/5).
- 6 dc in one stitch, then miss 4 → the count grows by 6/5.
- Each fan goes into the first stitch of the block below, not its centre, so the fans shift each
  round.
- Principle: the fan width against the gap sets the growth. Holding rounds are used between
  growing ones.

### 5. Treble-pair mesh with chain windows (Fig. 80, Rnd 28; Fig. 76, Rnds 2 and 5)

- Fig. 80 Rnd 28: tr in 2 sts, ch 2, miss 1. Then Rnd 29 works dc in every stitch and in every
  chain (2 + 2 = 4 per window), so 330 → 220 tr → 440 dc.
- Fig. 76 Rnd 2: 6 V pairs (dc, ch 3, dc) with ch 2 between them, on 18 dc (pairs 3 stitches
  apart).
- Fig. 76 Rnd 5: 2-dc pairs in 6 of the 7 ch-1 spaces of each fan, with the 7th space missed. The
  missed space is the one over the gap between fans, so the fan structure stays visible through
  the mesh.
- Generator element: `pair-mesh(pair, gap, skip-over-boundary)`.

### 6. Spokes over a solid group (Fig. 76, Rnd 4)

- Work dc in each dc with ch 1 between: 42 dc and 42 ch-1. The round count stays the same but the
  round opens up, and each fan becomes 7 spokes.
- Principle: a cheap "open" round between two solid rounds. It changes the texture without
  changing the count.

### 7. Gap rounds: stitches between stitches (Beeton No. 1/8, Rnd 2; Fig. 67, Rnd 4; Clark No. 4, Rnd 2)

- Beeton works 2 dc in every gap between 28 double-long stitches. It doubles the count
  (28 → 56), and the new stitches sit between the posts, not on them. This is the classic way to
  cap a round of tall stitches.
- Fig. 67 works 12 dc into the gap between the 3rd and 4th dc of each 6-dc group, then a sl st
  into the gap between groups. The shell is centred on its group and doubles it (6 → 12) without
  using any of its stitches.
- Clark works bars between the stitches of the ring round, 3 stitches apart.
- Principle: a gap target places a shell or a stitch symmetrically, with no question of which
  stitch to centre on (even-sized groups have no centre stitch).
- Generator element: `shell@gap(k of n)`, with `sl@gap` between repeats.

### 8. Many-fold small wheels (Beeton No. 1/8)

- The wheel uses 28 tall stitches in a ch-10 ring. The counts per round go 28 → 56 (gap round)
  → 28 tr with ch 2 → 84 tr in fans of 3 with ch 1 → 28 loops of ch 5.
- The order stays 28 throughout. Every round is a 1:1, 1:2 or 3:1 map on the 28 sectors.
- Principle: a high-order wheel needs no shaping, only the per-sector ratio. Alternate mesh
  rounds (ratio 1) with fan rounds (ratio 3).

### 9. Border sections and V points (Fig. 80, Rnds 29-32)

- 440 dc = 20 sections × 22.
- Rnd 30, per section: 3 dc, ch 5, miss 5, 9 sc, ch 5, miss 5.
- Each later round:
  - widens the dc part into a V point. Rnd 31 works (2 dc, ch 3, 2 dc) over the 3 dc. Rnd 32
    works 2 dc, ch 3, then (dc, ch 2, dc) in the ch-3, then ch 3, 2 dc.
  - shrinks the sc block by 2 (9 → 7 → 5) by missing one sc at each end.
  - re-spans the ch-5 loops over the shrinking block.
- Principle: the points grow while the valleys shrink, and the loops bridge the difference.
  This is the same trade as section 2, used for an edge.
- The printed 3 rounds after Rnd 32 continue the shrink to 3, 1 and then −1, so the original
  overruns. A generator should stop the valley at 1 sc.

### 10. How rounds start and end in these books

- **Travel slip stitches.** In Fig. 80, every round from 2 to 24 begins with "sl to second of
  first 5 ch" or "sl over 2 sts". This moves the start of the round so that each round begins
  at the next corner, and the counting chain then stands in a space.
- **Unjoined rounds.** Beeton and Fig. 67 print no round endings; the rounds are an unjoined
  spiral, and only the last round is closed.
- **Openings.** Every opening is a short ring: ch 4 to ch 10, with 12 to 28 stitches worked into
  it. Taller stitches take a bigger ring (28 double longs in ch 10, 12 sc in ch 4).
- **Last rounds.** Each piece ends on a loop edge (ch 5 loops) or on points. None ends on a plain
  solid round.

## Notation in this round

No new notation was needed. Every piece above uses features that are already specified:
`ch N (loop)` for a chain that opens a round as a loop, `between 3rd and 4th sts`,
`between next 2 sts`, nested `[…] xN` repeats, `first ch-5 sp of Rnd N`, and
`dc in each ch of next ch-2 sp`.

The pieces left out are underdetermined or inconsistent originals (V6, V7, J1). Notation gaps did
not block them; the ledger in `VINTAGE_NOTES.md` gives each reason.

The expensive gaps are unchanged and have design notes in `data/corpus/NOTATION_FEEDBACK.md`
under "Not added, with designs":

- hairpin strip;
- padding cord;
- crossed trebles;
- linked rings.

## Issues V2 (six vintage rounds flagged as wrong)

The six rounds were re-read against their sources:

- `vintage-beeton-doyley-rosette-8` Rnd 3;
- `vintage-beeton-doyley-trefoil-3` Rnds 3-4;
- `vintage-white-cosy-rosette-8` Rnd 4;
- `vintage-white-fringe-wheel-20` Rnds 1 and 5.

All six match the printed text and the printed counts. Each one is what the book says, for
example the cosy's `(sc, ch 5, sc)` in every stitch and the fringe wheel's 24 sc in a ch-8 ring.
`docs/flatness_recalibration.md` (F-table) already reads them as a ground-truth confound or as lag
pairs. The finding is about the flatness rule, not about the transcriptions, so nothing was
changed and all six remain flagged until the flatness owner changes the rule.

## Notation round after batch 7 (2026-12-07)

### What was added

- **Joining at picots or loops only.** Two forms:
  - `joining side a to side b of P at picots` (or `at loops`) for polygons;
  - `joining picot a to picot b of P` (or `loop a to loop b`) for circles and flowers.

  A joined picot is worked as "ch 1, sl st in the neighbour's picot, ch 1, close". The rules are
  in `spec/project.md` §4. The fixtures are `spec/fixtures/extra/projects/project_picot_*.cro`.
  Instructions for the motif designer are in `docs/notation_for_motif_and_edging.md`.
- **Stitches covering a ring made mid-row.** They still count in their own row, but a later
  row's `each st across` passes over them. They can be worked into by name, as in
  `5th st of next ring`. The rules are in `spec/notation.md` §3.4. The fixture is
  `spec/fixtures/extra/n9/ring_row_edging.cro`.

### Design notes only

Two forms have design notes in `data/corpus/NOTATION_FEEDBACK.md` but are not implemented:

- the star stitch;
- short rows inside a round (separately finished pineapple tips).

### Effect on the skipped pieces

I re-read the pieces skipped in batch 7 and the ledger entries that involve picot joins or rings
made mid-row. None of them became faithful with these additions:

- **Rundall Fig. 33 (daisies).** The daisies join mid-petal, at the centre of a ch 9, not at a
  picot. Their base place and the petal count are also unstated.
- **Clark Buttons No. 5.** The rings are fastened to one another with no stated place.
- **White 1888 pineapple lace.** The scallops are joined mid-loop with no stated place.
- **Priscilla C&D Fig. 36 (seven wheels joined picot to picot).** The picot joins can now be
  written. However, the wheels are "made as in Fig. 97", and the instructions continue in a part
  of the page I did not finish reading in this round. It is the first candidate for the next
  batch.
- **Fig. 88 (medallions joined at the loops between two rays).** Loop joins can now be written,
  but the medallions are set round a linen centre, so the piece stays out (V7).

No row-based piece in the corpus works across a row of rings made mid-row, so the ring-cover
rule unlocks nothing yet. The edging designer needed it.

The corpus count is unchanged at 56 vintage files: 54 single pieces and 2 projects.
