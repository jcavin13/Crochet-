# Corpus batch 8 (2026-12-07)

Batch 8 adds one vintage piece to `data/corpus/`, from a book new to the corpus: Mlle. Riego de la
Branchardière's *The Crochet Book* of prize-medal antimacassars (London, Simpkin, Marshall, and Co.,
1870). Its date and publisher are printed on its own title page. The file header has the usual
"NEW FOR THE CORPUS" note, the numbered editorial choices and the confidence. The verbatim source,
including the book's own stitch definitions, is in
`data/corpus/sources/vintage-riego-medieval-rose-6.txt`. The skips and their reasons are in
`data/corpus/VINTAGE_NOTES.md`, in the "Candidate ledger, batch 8". The piece compiles with 0 errors
and 0 warnings.

## Sources and network (2026-12-07)

No permission, environment or network change was requested. These hosts were tried as the network
already stood:

| Host | Result | Used |
|---|---|---|
| `archive.org` (advanced search, `/metadata/<id>`, `/stream/<id>/<id>_djvu.txt`) | reachable | yes: search, item metadata and OCR text only |
| Internet Archive file hosts (`ia*.us.archive.org`, where `/download/` redirects) | proxy 403 | no: no scans and no page images |
| `gutenberg.org` | 504 gateway timeout | no |
| `antiquepatternlibrary.org` | proxy 403 ("no rule or network setting allows this host") | no |
| `commons.wikimedia.org` | proxy 403 (same) | no |

Licence terms: the archive items used state no licence. `jpcoats-5` carries the Public Domain Mark
1.0, and several items carry the Library of Congress note that it is "unaware of copyright
restrictions". The public-domain basis recorded in MANIFEST is the publication date printed in the
book. Nothing downloaded is in the repository; the OCR texts stayed in the scratchpad.

Without page images, every reading here rests on the archive's OCR. The batch therefore took only
single-column text that reads cleanly, and says "OCR only, not checked against the page image" in
the file's notes and source header.

## New piece

| File | Source, page | Rnds | Symmetry | What is new |
|---|---|---|---|---|
| `vintage-riego-medieval-rose-6.cro` | Riego 1870, "The Medieval Rose", p. 20 | 8 (complete) | C2 (0 defects) | a raised rose of three petal layers, each on chain loops worked between the end stitches of neighbouring petals of the layer before; then a 4-fold round whose loops carry stems of three chain rings ("dots") |

The corpus now has 57 vintage files: 55 single pieces and 2 projects.

**Priscilla C&D Fig. 36 was not made into a project.** The text leaves the pieces it joins open. The
wheels are "made as in Fig. 97", and the centre's rounds 1-3 are "the same as those of Fig. 98".
Round 4 widens "at every 13th st" with no total. The ring of wheels is joined to the centre "after
every 5th st ... with long trebles of 4, 5, or 6 loops between wheels". The picot-to-picot joins
(notation round after batch 7) could carry the joins, but the pieces cannot be fixed from the text.

## Round types seen

### 1. Petal layer on a between-loop round (Riego, Rnds 2-7)

- Loop round: (ch N, miss the petal, 1 dc between the last stitch of this petal and the first stitch
  of the next) × 6.
- The loop is kept behind the petals, so the next petal layer stands behind the one before.
- Petal round: (1 dc, k tr, 1 dc) in each loop.
  - The loops grow 4, 4, 6 and the trebles 4, 7, 10.
  - The petals are 6, 9 and 12 stitches wide.
- Notation: `dc between next 2 sts` (3.13) for the loop's anchor. The anchor of the last repeat wraps
  to the first petal's first stitch.
- "At the back" is not in the graph.

### 2. Loop round with chain-ring stems (Riego, Rnd 8)

- (ch 8, miss 5, dc) × 2, then the stem: ch 12, with a ring closed 8 chains from the hook.
- Two more 8-chain rings follow, each closed at its own first chain.
- Then ch 4, miss 5, dc.
- Rings made on the round's course use notation N1.
- 18 stitches per repeat, × 4 on the 72 stitches of the 6-fold rose. The last round therefore changes
  the order of symmetry, from 6 to 4. The whole piece keeps only C2.
- The dots are later joined to medallions, and the rose fills the gap between four square-set
  medallions.

### 3. Spiral rounds with travelling singles (Riego, Rnds 1-7)

- The rounds are not joined.
- "Miss 1" at the start of a petal round passes the plain stitch to reach the loop.
- A round that opens with chains is marked `ch N (loop)` (3.5), so the chains are a loop and not a
  turning chain.
- At the end of Rnd 7, "4 single on the 1st four stitches of the round" moves the hook into the last
  layer.
- Rnd 8's fourth repeat ends on the stitch the last single went into. A target list cannot reach that
  stitch twice, so the file makes that plain first and closes the round with a join into it. The
  stitches are the same; only the order of work differs (choice 7).

## Notation notes

- **No front/back for a chain loop.** Riego's "keeping the chain stitches at the back" (layered
  roses) is a placement the graph does not record.
- **A second use of a slip-stitched stitch.** A round's last repeat that falls on a stitch already
  holding a travel slip stitch has to be reordered. A target such as `same st as first sl st`, usable
  at the end of a round, would let the text keep the printed order.
