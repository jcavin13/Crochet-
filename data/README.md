# Pattern corpus and test data

Crochet patterns worked in the round, written in the project notation (`spec/notation.md`), so the
compiler, chart, flatness analysis, simulators and designer have realistic lace to work on.

```
data/
  MANIFEST.csv                   one row per file in data/
  README.md                      this file
  corpus/<slug>.cro              patterns in notation v0.1 (bundled by the app as data/corpus/*.cro)
  corpus/NOTATION_FEEDBACK.md    gaps in notation v0.1 found while writing these patterns
  corpus/sources/vintage-*.txt   verbatim source text for each vintage transcription
  corpus/VINTAGE_NOTES.md        provenance of the vintage source books, terminology, candidates
  presets/<designer>/<id>.cro    frozen text of each curated designer preset (decision 67): the app
                                 opens presets from these; written by `npm run presets:freeze`
  presets/manifest.json          index of the frozen presets (generator, input key, sha256)
  pixel/<id>.cro, .grid.json     examples from the pixel designer: the pattern and the grid it was made from;
                                 written by `npm run pixel:examples`, which also writes their manifest
                                 rows to `pixel/MANIFEST_PROPOSED.csv` (copy changed rows to MANIFEST.csv)
  synthetic/swatches/            synthetic swatch photos + ground truth (see below)
```

The app bundles every `data/corpus/*.cro`, so **all patterns stay flat in `data/corpus/`**, with
no subfolders for `.cro` files. Original and vintage patterns are told apart by:

* the `source:` header: `original (written for this project, 2026)` vs the bibliographic source;
* the filename: vintage transcriptions have a **`vintage-` prefix**
  (`vintage-dillmont-star-medallion.cro`). Original patterns have no prefix.

---

## A. Original project patterns (CC0)

While the public-domain sources could not be reached (section B), the patterns below were
**designed new for this project** on 2026-11-27. They are not transcriptions or reconstructions of
any published pattern, vintage or modern. All are released under **CC0-1.0**. Every file:

* compiles with zero errors and zero warnings (`cd app && npx tsx scripts/check.ts ../data/corpus/*.cro`);
* has a count annotation on every round;
* carries `title`, `terms`, `yarn`, `hook`, `params`, `source`, `license` and `notes` (design
  intent and what it exercises);
* was designed to the rule in `spec/flatness.md` using the relative sizes in `spec/stitches.json`.
  Every round of the 14 flat designs falls inside the ±10 % tolerance (the chain-space min/max
  band). The two `teaching-` files are deliberately not flat.

| File | Title | Rnds | Symmetry | Techniques | Intended shape |
|---|---|---|---|---|---|
| `picot-coaster-24.cro` | Picot ring coaster | 3 | 24 | dc disc, picot + ch-1 edge | flat |
| `puff-star-coaster-5.cro` | Puff star coaster | 4 | 5 | 15-dc magic ring, puff, groups ×N, sk sp, ch-5 picot | flat (star) |
| `bobble-flower-coaster-6.cro` | Bobble flower coaster | 5 | 6 (12 inside) | bobble, 4-loop puff, 4-dc pc, hdc/dc/tr inc, `next pc` | flat (scalloped) |
| `granny-square-motif.cro` | Granny square motif | 5 | 4 | 3-dc groups, ch-2 corners, sl-st travel, chain ring | flat square (corner note) |
| `hexagon-motif-6.cro` | Hexagon cluster motif | 5 | 6 | beg cluster, 3-dc cl corners, side groups, sc + picot edge | flat hexagon (corner note) |
| `popcorn-ridge-mat-8.cro` | Popcorn ridge mat | 7 | 8 | hdc, BLO ridge, popcorn, fpdc rib, FLO sc + picot | flat, solid |
| `rep-from-star-rosette-8.cro` | Eight-petal rosette mat | 8 | 8 | every `rep from *` tail (N more / N times / around / to end), graduated petals, tr | flat |
| `uk-terms-wheel-16.cro` | Sixteen-spoke wheel mat | 8 | 16 | **`terms: UK`**, ss/miss, dtr spokes, picot petals, fans | flat |
| `sunburst-dtr-doily-20.cro` | Sunburst doily | 8 | 20 | `v-st` name, dtr, tr3tog over sts, ch-5/6 web, picot fans | flat |
| `spiral-sc-mat-fan-edge.cro` | Spiral sc mat with fan edge | 10 | 6 (12 edge) | **unjoined spiral** sc, `inc x6`, lace edge, 5-dc fans | flat |
| `solid-centre-lace-border-24.cro` | Solid centre doily with lace border | 10 | 24 border (12 centre) | **solid dc circle**, ch-5 loops, beg V + `v-st`, `3-dc shell`, picots | flat |
| `petal-doily-12.cro` | Twelve-petal doily | 12 | 12 | **petal doily**, 3-tr cl, `shell` / `3-dc shell`, ch-1 fans, mesh, picots | flat |
| `spiderweb-doily-10.cro` | Spiderweb doily | 12 | 10 | **spiderweb**, dc2tog/dc3tog wedges, growing loop web, 7-dc scallops, ch-5 picots | flat |
| `wheel-mesh-centrepiece-8.cro` | Wheel and mesh centrepiece | 15 | 8 (16 edge) | wedges + web, range label `Rnds 10-11`, 7-dc fans, ch-1 lattice, picot edge | flat |
| `teaching-ruffle-shell-doily.cro` | Teaching example: ruffled shell edge | 6 | 24 | over-increased shells | **ruffles** (Rnd 5 ≈ +100 %, Rnd 6 ≈ +200 %) |
| `teaching-cup-basket.cro` | Teaching example: little sc basket | 13 | 6 | sc base, BLO turn, `Rnds 8-12` with no increases | **cups** into a basket (Rnd 7 ≈ −14 % … Rnd 13 ≈ −54 %) |

Techniques covered at least once: ch / sl st / sc / hdc / dc / tr / dtr; chain-loop mesh; shells
written out as groups and with the `shell` name; V-stitches as groups and with `v-st`; plain
and `ch-N` picots; `cl`, `3-tr cl`, `bobble`, `dcNtog`/`trNtog` over stitches; puff and popcorn;
FLO, BLO and front-post rounds; fan and scallop edgings; UK terms; `rep from *` forms; spiral
rounds; chain and magic rings; range labels.

Notation problems met while writing these are listed in
[`corpus/NOTATION_FEEDBACK.md`](corpus/NOTATION_FEEDBACK.md), ranked by how much they matter for
vintage transcription.

To add another original pattern: same headers, `source: original (written for this project,
<year>)`, `license: CC0-1.0`, check it with the checker, add a row here and in `MANIFEST.csv`.
Do not base an "original" on a published pattern.

---

## B. Public-domain vintage corpus (gathered 2026-12-04)

Vintage crochet patterns worked in the round (doilies, mats, medallions, rosettes, wheels, stars)
and, since batch 5, a few in rows (an edging, a filet insertion, a belt, stitch samples),
transcribed into the project notation so the tools can be tested against real, historically
worked designs.

### Status

**74 files from 20 books and 1 magazine (1846-1920)** are transcribed (table below): 13 in batch 1, 9 in batch 2,
7 in batch 3 (2026-12-04, the pieces notation 3.13 unblocked), 5 in batch 4 (2026-12-04, leaves and points finished along the other side of their chain) and 11 in batch 5 (2026-12-05: the corpus's first rows — an edging, a filet insertion, a belt, two stitch samples — a square and a hexagon for joining, a five-point star, an Irish rosette, a ring of interlinked rings, an eleven-point rosette) and 5 in batch 6 (2026-12-05, two new 1915 books: two Rundall medallions of treble clusters and the three crochet pieces of the Priscilla Tatting Book No. 2, the corpus's first closed stuffed shapes) and 1 after batch 6 (2026-12-05, Beeton No. 252, unlocked by rings made mid-row, notation N1) and 5 in batch 7 (2026-12-06/07: a Clark button on a padding ring, notation 3.15; a Priscilla star-to-mesh doily; a Priscilla wheel of stitch pairs; a Beeton 28-fold wheel worked between stitches; a Priscilla rosette of shells set in the gaps of their groups) and 1 in batch 8 (2026-12-07, a new 1870 book read from the Internet Archive's OCR text: Riego's three-layer Medieval Rose) and 17 in batch 9 (2026-12-08: Mee's 1846 doilies, the earliest in the corpus; Caulfeild and Saward's roses and aster, 1882; a Riego vine leaf; two *Home Needlework Magazine* pieces, 1915-1916; trade booklets of Coats 1920, Orr 1915 and Corticelli 1919, with the corpus's first oval; two Priscilla pieces of 1912 and 1914; see `docs/corpus_batch9_*.md`), of which 2 are multi-piece **projects** (`corpus/projects/vintage-*.cro`, spec/project.md). Until batch 8 the environment
could not reach `archive.org` or `gutenberg.org`; on 2026-12-04 the repository owner supplied 15
Internet Archive scans (PDF with OCR text) directly, and five more for batch 6 (two of them
Teneriffe books, not crochet; one hairpin book, blocked). **The PDFs themselves are not in this
repository** (about 151 MB, and not needed): each transcription has its verbatim source text in
`corpus/sources/vintage-<slug>.txt`, which cites the Internet Archive identifier, the printed and
PDF page, and says that the scan was supplied by the owner. Every pattern was read from the page
image (rendered at 150-300 dpi), not only from the OCR layer. The one exception is batch 8: on 2026-12-07 the Internet Archive's main host answered (search,
item metadata and the OCR text at `archive.org/stream/<id>/<id>_djvu.txt`) but its file hosts did not
(proxy 403), so no scan could be fetched; `gutenberg.org` timed out (504) and `antiquepatternlibrary.org`
and `commons.wikimedia.org` were refused by the proxy. The batch 8 piece is therefore read from the OCR
text only, and its notes and source file say so. Batch 9 read every piece from page images of scans the owner supplied (Internet Archive copies, the University of Arizona's *Home Needlework Magazine* scans, and, under the owner's decision of 2026-12-08, Antique Pattern Library scans: their pattern text only, with the Library credited in the file header and source file); the Medieval Rose was then checked against its page image as well.

`corpus/VINTAGE_NOTES.md` holds the bibliographic data verified from each scan (title page, verso,
preface, imprint; Internet Archive identifier from the PDF metadata and the scan's digitization
page), the public-domain basis, each book's own stitch definitions and the UK/US mapping used, why
books or pieces were skipped (with reasons, batch by batch), and which two books' edition years could
not be confirmed (*Old and New Designs in Crochet Work*, *Priscilla Edgings and Insertions*: not
used; on 2026-12-08 the owner accepted the *Edgings* scan as 1913 through a matching dated copy,
`docs/corpus_batch9_decisions.md`, but nothing has been transcribed from it yet). What real vintage patterns needed that the notation lacks is ranked in
`corpus/NOTATION_FEEDBACK.md`, section "Vintage transcription".

### Licensing rules

These rules are strict; every file is audited against them.

1. **Allowed sources only**
   * Works first published **before 1929** (public domain in the US), taken from
     * Project Gutenberg (the e-text is itself public domain; record the ebook number and URL),
     * Internet Archive scans of public-domain works (record the item identifier and page),
       including scans supplied directly by the repository owner (record that, and the identifier),
     * Wikimedia Commons / Wikisource, only where the page states an explicit free licence,
     * the Antique Pattern Library **only after checking that item's stated licence**: many APL
       scans are CC BY-NC-SA even though the underlying work is PD. Prefer the same work from
       Gutenberg/IA; if APL is used, record its licence exactly and what was taken from it.
   * The edition year must be confirmed **from the scan itself**; a later reprint may only be
     used for what was demonstrably in the pre-1929 original.
2. **Not allowed**: Ravelry, Pinterest, Etsy, Instagram, designer blogs, any modern copyrighted
   pattern, modern "reworked" versions of vintage patterns, or any site whose terms or
   `robots.txt` forbid automated retrieval. **If in doubt, leave it out.**
3. **Verbatim or nothing.** Every vintage `.cro` must have a `sources/<slug>.txt` holding the
   original instructions verbatim (OCR corrected against the page image; `[illegible]` and
   `[sic: ...]` marked), with a header: book title, author, year, publisher, page/section, source
   (identifier and URL), date retrieved. Nothing may be reconstructed from memory.
4. The `.cro` header carries `license: Public domain (published <year>)` and `source:` (book,
   author, year, page).
5. `MANIFEST.csv` lists every file in `data/` with columns
   `path,title,source_title,author,year,source_url,license,date_retrieved,purpose,notes`.
6. The source PDFs are **not** committed (size, and they add nothing the verbatim text does not).

### How to add a pattern

1. Pick a slug with the **`vintage-` prefix** (`lowercase-with-hyphens`). The `.cro` goes directly
   in `data/corpus/`, next to the original patterns, because the app bundles `data/corpus/*.cro`.
2. Read the book's own stitch definitions and fix the terminology mapping (UK vs US; pre-1900
   authors vary; see `corpus/VINTAGE_NOTES.md`).
3. Write `corpus/sources/<slug>.txt` (header as in rule 3, then `---`, then the verbatim text of
   that pattern only).
4. Write `corpus/<slug>.cro` with header lines `title`, `terms` (`UK` keeping original names, or
   `US` with the translation stated in `notes:`), `yarn`, `hook`, `params`, `source`, `license`,
   `notes` (terminology mapping, every ambiguity and how it was resolved, what was omitted, whether
   the original is inconsistent, and `confidence: high|medium|low`).
   * Use `Rnd N:` lines and give explicit counts `( ... )` at the end of each round.
   * Vintage "loop of 5 chain" = `ch-5 sp`; use `*...* xN`; resolve "repeat from *" against the
     stitch arithmetic and say in `notes:` how each ambiguous repeat was read.
   * Rounds that open with chains ("* ch 5, d in next loop") must be written stitch-first
     (rotated), or the chains become a turning chain; "Sl over 2 t" is written
     `sk next st, sl st in next 2 sts` (NOTATION_FEEDBACK V4, V5).
   * If something cannot be expressed (joined motifs, working into earlier rounds or into picots,
     padding cords, bullion/roll stitches, stitches above dtr), prefer another pattern, or
     transcribe only the expressible rounds and say exactly what was omitted.
5. Run `cd app && npx tsx scripts/check.ts ../data/corpus/<slug>.cro`. Fix transcription errors to
   be faithful to the original; if the original is itself inconsistent, say so in `notes:`
   rather than "fixing" the pattern silently.
6. Add two rows to `MANIFEST.csv` (the `.cro` and the `.txt`) and a row to the table below.

### Vintage patterns

All 74 compile with 0 errors and 0 warnings (`npx tsx scripts/check.ts`); the 72 single pieces are
included in `src/core/notation/corpus.test.ts`, the 2 projects in the project tests (see
`corpus/NOTATION_FEEDBACK.md`, batch 2, J5). "Final" is the stitch count of the last round or row (chain spaces and
picots not counted). Sym. = order of rotational symmetry of the outer rounds (the symmetry
analysis's group in brackets for batches 5 and 6); pieces worked in rows have none ("rows").

| File | Original title | Book | Year | Rnds | Final | Sym. | Techniques | Terms | Confidence |
|---|---|---|---|---|---|---|---|---|---|
| `vintage-lambert-star-bottom-7.cro` | A Diagonal-striped Bag, with Star-shaped Bottom (bottom and vandyke border) | Miss Lambert, *My Crochet Sampler*, New York | 1847 | 21 | 126 | 7 (21 border) | solid spiral disc, "seam stitch" increases in 7 raised lines, two-colour vandyke (3.10) | UK | medium |
| `vintage-beeton-doyley-rosette-11.cro` | D'Oyley No. 4, No. 6 | *Beeton's Book of Needlework*, London | 1870 | 7 | 88 | 11 | spiral dc rounds, "long" bars with chain loops, picot shells | UK | medium |
| `vintage-beeton-doyley-rosette-6.cro` | D'Oyley No. 5, Pattern No. 1 | Beeton | 1870 | 6 | 195 | 6 then 39 | chain loops filled with dc; original inconsistent (round 1) | UK | medium |
| `vintage-beeton-doyley-rosette-4.cro` | D'Oyley No. 5, No. 3 | Beeton | 1870 | 6 | 51 | 4 then 17 | ch-5 picots, 13-chain scallops, long-and-chain mesh, (dc, ch 5, dc) loops | UK | medium |
| `vintage-beeton-doyley-rosette-8.cro` | D'Oyley No. 2, Pattern No. 1 | Beeton | 1870 | 12 | 168 | 8 | spiral dc, offset picot rounds, 11- and 17-chain scallops | UK | high |
| `vintage-beeton-doyley-trefoil-3.cro` | D'Oyley No. 2, No. 2 | Beeton | 1870 | 6 | 24 | 3 then 24 | long (treble) fans, bar mesh, ch-5 loop edge | UK | medium |
| `vintage-beeton-doyley-wheel-10.cro` | D'Oyley No. 5, No. 9 | Beeton | 1870 | 4 | 70 | 10 | 20-long ring, 9- and 7-chain loops, (dc, long, 3 double long, long, dc) petals | UK | medium |
| `vintage-beeton-doyley-star-16.cro` | D'Oyley No. 6, Pattern No. 1 (rounds 1-10) | Beeton | 1870 | 10 | 112 | 6 then 16 | picot rounds, 11- and 15-chain loops, points worked on chains "from the hook" inside a round; round 11 dropped | UK | medium |
| `vintage-kerzman-rosette-8.cro` | Square for Bedspread Nos. XI-XII: the rosette | M. L. Kerzman, *Crochet Series* No. 3, Brooklyn | 1883 | 4 | 16 | 8 | dc and chain loops, clusters of three picots | US | high |
| `vintage-dillmont-coloured-star-6.cro` | Coloured star worked into a light ground | Th. de Dillmont, *Encyclopedia of Needlework*, Dornach | c. 1890 | 12 | 72 | 6 | solid plain-stitch circle, tapestry colour changes every stitch (3.10) | UK | low |
| `vintage-priscilla-irish-doily-16.cro` | Figure 3. Irish Crochet Doily | *Priscilla Crochet Book: Centrepieces and Doilies*, Boston | 1915 | 13 | 64 | 10, 20, then 16 | dc spokes, picot-chain arches (ch-5 picots), dc fans, decreasing sc groups into a loop mesh, picot edge | US (translated) | medium |
| `vintage-priscilla-plate-doily-15.cro` | Figure 42. Plate Doily | Priscilla C&D | 1915 | 20 | 48 | 15 then 48 | dc wheel of 15 growing groups, narrowing points with ch-4/ch-5 bars, solid 240-dc round, ch-12 loop mesh | US (translated) | medium |
| `vintage-priscilla-star-medallion-8.cro` | Figure 88. Doily: the medallion (rounds 1-10) | Priscilla C&D | 1915 | 10 | 64 | 8 | tr spokes, solid rounds, tr3tog ("Cluny") groups, 12-dc rays narrowing to points with ch-5 loops | US (translated) | high |
| `vintage-beeton-doyley-wheel-24.cro` | D'Oyley No. 1, No. 10 | Beeton | 1870 | 4 | 24 | 24 | 24 double long with chains, dc pairs, long-and-chain mesh, ch-5 loop edge | UK | high |
| `vintage-beeton-doyley-petal-rosette-6.cro` | D'Oyley No. 2, No. 6 | Beeton | 1870 | 6 | 90 | 6 | three tiers of petals on loops anchored in each petal's first dc | UK | high |
| `vintage-beeton-doyley-flower-4.cro` | D'Oyley No. 6, No. 3 | Beeton | 1870 | 2 | 48 | 4 | four 11-chain petals filled with dc and three ch-5 picots each | UK | high |
| `vintage-beeton-doyley-picot-rosette-6.cro` | D'Oyley No. 6, No. 4 | Beeton | 1870 | 4 | 78 | 6 | long-and-chain V's, 11-chain loops, picot trefoils (ch-5, ch-7, ch-5) | UK | high |
| `vintage-beeton-doyley-fan-rosette-6.cro` | D'Oyley No. 8, No. 2 | Beeton | 1870 | 4 | 36 | 6 | three-long fans on 9-chain loops, (2 tr, ch 5, 2 tr) points, (dc, ch 3, dc) | UK | medium |
| `vintage-beeton-doyley-petal-5.cro` | D'Oyley No. 9, No. 3 | Beeton | 1870 | 4 | 105 | 5 | five long petals on 17-chain loops, three ch-5 picots each | UK | high |
| `vintage-white-cosy-rosette-8.cro` | Crochet Teapot-Cosy No. 17: the rosette | Mrs. L. White (ed.), *Instructions for Crochet Work*, Chicago | 1888 | 4 | 48 | 8 | (sc, ch 5, sc) loops in three shades of red, one colour per round (3.10) | US | medium |
| `vintage-beeton-doyley-star-petals-8.cro` | D'Oyley No. 5, No. 2 | Beeton | 1870 | 10 | 64 | 8 | four tiers of 8 petals worked on chains from the hook; loop rounds behind the petals into the dc of the odd round before (3.13 `of Rnd N`) | UK | medium |
| `vintage-beeton-doyley-loop-rose-5.cro` | D'Oyley No. 5, No. 6 | Beeton | 1870 | 10 | 25 | 5 | four tiers of open petals ((dc, ch 3-5) x4, dc in one loop); loops anchored in earlier rounds (3.13) | UK | medium |
| `vintage-beeton-doyley-layered-rose-6.cro` | D'Oyley No. 1, No. 2 | Beeton | 1870 | 13 | 6 (loops) | 6 | Victorian layered rose: six tiers of petals (36-96 sts) on 6- to 14-chain loops anchored in Rnds 1, 3, ... 11 (3.13) | UK | high |
| `vintage-beeton-doyley-mesh-wheel-8.cro` | D'Oyley No. 1, No. 1 | Beeton | 1870 | 7 | 44 | 8 | 9-chain loops, long fans, (dc, ch 5) loop mesh edge | UK | medium |
| `vintage-beeton-antimacassar-circle-8.cro` | Crochet Antimacassar No. 276: one circle | Beeton | 1870 | 8 | 120 | 8 | longs into each chain of a 4-chain ring, picot round, longs into the picots, petals into single chains of 12-chain loops (3.13) | UK | medium |
| `vintage-clark-coaster-doily-11.cro` | No. 221. Coaster Doily | Mrs. L. A. Clark, *Clark's Crochet Book*, St. Joseph, Mo. | 1915 | 8 | 22 | 11 | bar rounds covered by sc rounds, next bars "over" the bars below (3.13 `of Rnd N`), slip-stitch loop mesh | US (translated) | medium |
| `vintage-white-wheel-12.cro` | Wheel from the tidy No. 19 | *Instructions for Crochet Work* | 1888 | 7 | 48 | 12 then 24 | V rounds, leaves of three ch-4 picots, sc into the leaf tops (3.13 picots), dc into each chain of 7-chain loops (3.13 single chains) | US | medium |
| `vintage-kerzman-leaf-rosette-8.cro` | No. VI. Rosette | Kerzman, *Crochet Series* No. 3 | 1883 | 11 | 20 dc + 19 sc (60 picots) | 8 (16 leaves), 20 edge; graph C1 (printed: last leaf half-finished, ch 1 + dc closing loop) | two tiers of 8 leaves on 11-chains, finished up the other side of the chain (3.13 `other side of next N ch`), second tier in the back loops of Rnd 3 behind the first, point-to-point loops, 120-bar round, V's, trefoils of ch-5 picots | US | medium |
| `vintage-white-mat-leaves-8.cro` | No. 21. Crochet Mat: centre wheel (border not transcribed) | *Instructions for Crochet Work* | 1888 | 10 | 48 (24 leaves) | 8; graph C1 (printed ch-1 first spaces, Rows 8-9) | half leaves on 10-chains completed "up opposite side of chain" with sl sts down in back loops (3.13), second tier in the skipped holes of Rnd 2, slip-stitch-and-loop round point to point, V's, leaves of three ch-4 picots | US | medium |
| `vintage-beeton-doyley-cone-star-7.cro` | D'Oyley No. 5, No. 4 | Beeton | 1870 | 4 | 42 (+ 42 loops) | 7 | 7 points on 8-chains (dc, tr, dtr), edged with 4-chain loops up the other side of each chain and down its stitches (3.13) | UK | medium |
| `vintage-beeton-doyley-point-star-6.cro` | D'Oyley No. 9, No. 1 | Beeton | 1870 | 5 | 252 | 6 (12 inside) | 12-tr wheel, 6 points on 11-chains, 5-chain loops round each point (3.13 `other side`), (dc, 5 tr, dc) scallops | UK | medium |
| `vintage-white-fringe-wheel-20.cro` | 24 x. Fringe Tidy: one wheel | *Instructions for Crochet Work* | 1888 | 7 | 40 (20 leaves) | 20 (4 whole piece); graph C1 (printed ch-2 first spaces, Rows 2 and 6) | sc and dc rounds with increases, dc and ch-1 mesh, leaves of three ch-4 picots | US | medium |
| `vintage-lady-star-5.cro` | Antimacassar star of five points | *The Lady's Crochet-Book*, New York | 1879 | 6 | 100 | 5 (C5) | tr-and-chain ring, five points of (3 tr, ch 3, 3 tr) on loops slip-stitched between stitches (3.13), solid dc/tr edge round | UK | medium |
| `vintage-lady-linked-ring-25.cro` | Handsome Antimacassar, or Couvre-pied: one ring | *The Lady's Crochet-Book* | 1879 | 3 | 25 | 25 (D25) | 25-chain ring with a dc into each chain, dc between stitches with ch 1, second colour (3.10); linking the rings through each other not transcribed (M2) | UK | medium |
| `vintage-kerzman-ridged-square-4.cro` | No. I. Square, ridged with mesh borders | Kerzman, *Crochet Series* No. 3 | 1883 | 12 | 64 | 4 (D4) | dtr cross centre, sc rounds with 3-sc corners, turned back-loop ridge rounds, dc-and-chain mesh borders | US | medium |
| `vintage-dillmont-hexagon-6.cro` | Crochet hexagon, fig. 442 | Dillmont, *Encyclopedia of Needlework* | c. 1890 | 7 | 84 | 6 (D6) | plain-stitch hexagon in turned joined rounds, each begun in the join stitch (`same st as join`, notation 3.5) | UK | medium |
| `vintage-irish-rosette-6.cro` | Figure 26 rosette, rounds 1-4 | *Designs and Instructions for Irish Crochet Lace*, Chicago | 1910 | 4 | 6 (loops) | 6 (D6) | padding ring approximated by a magic ring (M1), 48 trebles, sc groups and 16-chain loops | US | low |
| `vintage-beeton-point-rosette-11.cro` | No. 280. Crochet Rosette | Beeton | 1870 | 3 | 44 | 11 (C11) | 44 dc on a 22-chain ring, 7-chain loops, eleven graduated points worked from the hook (dc to trtr); the needle wheel in the centre omitted | UK | high |
| `vintage-clark-popcorn-belt.cro` | No. 237. Belt, rows 1-10 | Clark | 1915 | 10 | 39 | rows | trebles on a foundation chain (counting chain on its last chain, notation 3.4), popcorns, front/back-loop ridges | US (translated) | medium |
| `vintage-kerzman-scallop-edging.cro` | No. 16. Lace Edging, five scallops | Kerzman, *Crochet Series* No. 4 | 1883 | 10 | 12 | rows | edging worked crosswise: 11-sc scallops round 5-chain loops on a heading of a non-counting hook-end loop (notation 3.4) | US | medium |
| `vintage-kirchmaier-filet-insertion.cro` | Filet insertion No. 16, Fig. 2, rows 1-7 | H. W. Kirchmaier, *The New Filet Crochet Book*, Toledo | 1912 | 7 | 14 | rows | filet open and solid meshes; first mesh from the skipped chains (`(skipped ch count as dc, ch 2)`, notation 3.4) | US (translated) | high |
| `vintage-kerzman-shell-stitch.cro` | No. XII. Shell Stitch sample | Kerzman, *Crochet Series* No. 1 | 1883 | 7 | 20 | rows | sc rows with 3-dc clusters worked two rows below (3.13); width and length editorial | US | medium |
| `vintage-dillmont-cluster-stitch.cro` | Cluster stitch, fig. 426 (insertion between plain rows) | Dillmont | c. 1890 | 5 | 21 | rows | plain-stitch rows with a row of puff clusters; width editorial | UK | medium |
| `vintage-rundall-point-medallion-8.cro` | Fig. 14: one medallion of the doily | M. V. Rundall, *The Rundall Book of Edgings, Medallions, Insertions and Tatting*, Marion, Iowa | 1915 | 6 | 24 (+ 24 picots) | 8 (C1: the printed counting chains and the sc travel of Round 5) | tr ring, dc and tr increase rounds, eight 6-leg tr clusters spread over 8 trebles (leg lists; skipped legs editorial), ch-9 loops, triple-picot tips in the middle chain (`sl st in 8th last sc`) | US | medium |
| `vintage-rundall-fan-medallion-4.cro` | Fig. 19: medallion of four fans | Rundall | 1915 | 5 | 76 (+ 8 picots) | 4 (C1: Round 3's counting chain) | ring of 20 sc, ch-7 loops (Round 2 not joined; Round 3's counting chain rises from its last sc, notation 3.4 N7), (6 dc, ch 3, 6 dc) fans gathered into tr6tog clusters (the first a beginning cluster `ch 4 (counts as leg), tr5tog`, N8), picot-studded sc edge | US | medium |
| `vintage-priscilla-tatting-ball.cro` | Balls (for the opera bag) | ed. J. E. Sanders, *The Priscilla Tatting Book No. 2*, Boston | 1915 | 7 | 5 | 5 (C5) | closed stuffed sphere: sc spiral, increase round, 3 plain rounds, skip-every-other decreases; stuffing and closing are notes | US (translated) | medium |
| `vintage-priscilla-tatting-ornament.cro` | Figure 29: crocheted ornament for the jabot | Priscilla Tatting No. 2 | 1915 | 9 | 5 | 5 (C5) | the ball with 5 plain rounds | US (translated) | medium |
| `vintage-priscilla-tatting-butterfly-body.cro` | Figure 115 Butterfly: body in crochet, rounds 1-9 | Priscilla Tatting No. 2 | 1915 | 9 | 12 | 4 (C4) | stuffed head and body divided by a skip decrease round; the "until closed" narrowing stops after its first round (no count printed) | US (translated) | medium |
| `vintage-beeton-clover-border.cro` | No. 252. Crochet Border, four clover-leaves | Beeton | 1870 | 7 | 19 (+ 12 picots) | rows | treble-pair heading, shells with purls, chain loops closed on themselves mid-row (`ss in 6th ch from hook to form ring`, notation 3.4 N1) worked into by the next row as 13-treble clover-leaves fastened to each other (`ss in 8th last tr`); unturned rows and length editorial | UK | medium |
| `vintage-clark-button-5.cro` | Buttons, No. 4, rows 1-3 | Clark | 1915 | 3 | 40 | C1 (5 bars; the first is the round's counting chain on the join stitch, as printed) | padding ring (`pr`, notation 3.15), 15 dc, bars worked between stitches (3.13 `between`), 7-dc scallops; the 4th row (opening ch 4 unclear) and the back not transcribed | US (translated) | medium |
| `vintage-priscilla-star-mesh-doily-5.cro` | Figure 80. Doily, rounds 1-32 | Priscilla C&D | 1915 | 32 | 220 sc + 20 V points | C1 (5 wedges; 2 defects: Rnd 2's and Rnd 24's counting chains stand in a space) | solid five-point star of sc wedges (+2 sc a round), wedges traded for 5-chain mesh (−2 sc, +1 loop a round), 55-loop net, mesh-to-solid 220 dc, dc fans, tr-pair mesh, 440 dc, V points over shrinking sc blocks; Rnds 33-35 not transcribed (printed groups go below zero) | US (translated) | medium |
| `vintage-priscilla-pair-wheel-6.cro` | Figure 76. Doily, rounds 1-5 | Priscilla C&D | 1915 | 5 | 72 | 6 (D6, 0 defects) | 18-dc ring, 6 V pairs (dc, ch 3, dc) with ch 2 between, 7-dc fans in the V spaces only, dc-and-ch-1 spokes, 2-dc pairs in 6 of each fan's 7 spaces; rounds 6-13 not transcribed (round 6 underdetermined) | US (translated) | medium |
| `vintage-beeton-doyley-gap-wheel-28.cro` | D'Oyley No. 1, No. 8 | Beeton | 1870 | 5 | 28 (+ 28 loops) | 28 (C28, 0 defects) | 28 double longs in a ring, 2 dc between each pair of them (3.13 `between next 2 sts`), (long, ch 2, miss 1) mesh, 3-long fans, 5-chain loop edge | UK | high |
| `vintage-priscilla-gap-shell-rosette-6.cro` | Figure 67. Doily, rounds 1-4 | Priscilla C&D | 1915 | 4 | 72 | 6 (D6, 0 defects) | 6 ch-3 loops, 6-dc groups, 12-dc shells worked between the 3rd and 4th dc of each group with sl st between groups (3.13 `between`); rounds 5-27 not transcribed | US (translated) | medium |
| `vintage-riego-medieval-rose-6.cro` | The Medieval Rose | Mlle. Riego de la Branchardière, *The Crochet Book* (prize medal antimacassars, seventeenth series), London | 1870 | 8 | 12 (+ 8 ch-8 loops, 12 chain dots) | 6 then 4 (C2, 0 defects) | raised rose: three layers of petals (6, 9, 12 sts) on chain loops worked between the end stitches of neighbouring petals (3.13 `between`), then a 4-fold loop round with stems of three chain rings made on the round's course (N1); read from the archive's OCR; checked against the page image in batch 9 (PDF p. 28: the text matches) | UK | medium |
| `vintage-caulfeild-raised-rose-6.cro` | Raised Rose in Crochet Cotton: one of the small roses | S. F. A. Caulfeild and B. C. Saward, *The Dictionary of Needlework*, London | 1882 | 8 | 24 (+ 24 ch-3 loops) | 6 (D6, 0 defects) | three tiers of petals (6, 7, 9 sts) on loops anchored behind two rounds down (3.13 `of Rnd N`), a lace round tied to each petal's middle and between petals (`between`) | UK | high |
| `vintage-caulfeild-raised-rose-8.cro` | Raised Rose in Crochet Cotton: the large centre rose | Caulfeild and Saward | 1882 | 12 | 16 (+ 16 ch-7 loops) | 8 (D8, 0 defects) | five tiers of petals up to (dc, 11 tr, dc) on loops anchored two rounds down, a lace round centred on each petal | UK | high |
| `vintage-caulfeild-wool-aster-12.cro` | Wool Aster in Crochet | Caulfeild and Saward | 1882 | 10 | 12 (+ 36 picots) | 12 (D12, 0 defects) | picot petals of tr and dtr worked into the front loop of single chains, back-loop tiers into earlier rounds, a three-picot edge | UK | medium |
| `vintage-coats-1920-medallion-9.cro` | Medallion No. 20 | J. & P. Coats *Edgings, Insertions, Medallions* Book No. 5 (Anne Orr), Pawtucket | 1920 | 9 | 36 (+ 36 picots) | 9; graph C1 (printed travel slip stitch, 2 defects) | 18-dc ring, 9 fans gathered into tr5tog clusters, loops into middle chains, a solid sc round, picot loops; rounds not joined, as printed | US | medium-high |
| `vintage-corticelli-1919-oval-cover.cro` | Oval Cover No. 448b, rows 1-8 | Corticelli *Lessons in Crochet* Book No. 5, Florence, Mass. (Antique Pattern Library scan, text only, credited) | 1919 | 8 | 266 (+ 6 ch-2 holes) | 2 ends of 3 points (D2 by design; the analysis reads D1: it cannot follow a foundation worked on both sides) | **the corpus's first oval**: both sides of a 95-chain foundation, six increase points, rows of holes and of 6 dc in each hole alternating | US | medium |
| `vintage-corticelli-1919-wedge-wheel-8.cro` | Ornamental Doily with Open Star Center No. 449, rows 1-12 | Corticelli Book No. 5 (APL scan) | 1919 | 12 | 176 (+ 16 ch sps) | 8; graph D1 (printed first bar ch 5 against ch 6, 1 defect) | 8 dc spokes stacked dc on dc with bars growing 3 to 12, then dc wedges growing 4 to 22 while the bars shrink 12 to 3 | US | medium-high |
| `vintage-hnm-1915-pinwheel-centrepiece-8.cro` | Pin-Wheel Centrepiece No. 151-36, rounds 1-43 | *Home Needlework Magazine*, Boston, January 1915 | 1915 | 43 | 312 (+ 8 ch-4 loops) | 8 (C8, 0 defects) | solid disc, then 8 wedges each gaining 2 dc in the loop on its leading side only: a pinwheel | UK | medium |
| `vintage-hnm-1916-rose-medallion-8.cro` | Rose Luncheon Set: rose medallion, rounds 1-3 | *Home Needlework Magazine*, October 1916 | 1916 | 3 | 64 (+ 8 ch-4) | 8; graph C1 (counting chain on the join treble, 1 defect) | tr ring, 8 fans of 6 dtr, fans widened to 8 dtr | UK | high |
| `vintage-mee-doily-wedge-wheel-6.cro` | First Doily | Cornelia Mee, *Crochet Explained and Illustrated*, Second Series, London | 1846 | 13 | 48 (+ 48 ch-8 loops) | 6 (D6, 0 defects) | padding ring, six tr wedges widened at both ends, opened into a 48-fold mesh, V-group and loop edge | UK | high |
| `vintage-mee-doily-fan-wheel-8.cro` | Fifth Doily | Mee 1846 | 1846 | 10 | 224 | 8 (C8, 0 defects) | fans widened "1 beyond on each side" into the chains, V-groups doubling 8 to 16, solid edge | UK | high |
| `vintage-mee-doily-block-wheel-9.cro` | Sixth Doily | Mee 1846 | 1846 | 12 | 153 | 9 (D9, 0 defects) | growing loops, 9 blocks of 6 long stitches between loop pairs, solid edge | UK | high |
| `vintage-mee-doily-loop-wheel-10.cro` | Fourteenth Doily, rounds 1-12 of 15 | Mee 1846 | 1846 | 12 | 200 | 10 (C10, 0 defects) | plain-stitch loops growing 4 to 9 chains, V-groups doubling to 40 loops, solid edge; round 13 does not fit its counts | UK | high |
| `vintage-mee-doily-column-wheel-10.cro` | Sixteenth Doily | Mee 1846 | 1846 | 12 | 160 | 10 (C10, 0 defects) | 20 loops turned into 10 columns of long stitches, narrowed, then widened into the loop chains | UK | medium-high |
| `vintage-orr-1915-star-doily-10.cro` | Star Lunch Set, Small Piece, rows 1-12 | Anne Orr, *Center Pieces and Lunch Sets in Crochet Work*, Nashville | 1915 | 12 | 120 (+ 120 ch-2) | 10 (C10, 0 defects) | 10 sc wedges growing by 2 a row, then traded stitch for mesh; scallop not transcribed | US | medium |
| `vintage-priscilla-1912-layered-rose-6.cro` | Figure 26. Medallion: the rose, rows 1-12 | *The Priscilla Irish Crochet Book No. 2*, Boston (APL scan, text only, credited) | 1912 | 13 | 114 | 6; graph D1 (printed ch-6 first loop, 1 defect) | six tiers of petals (7 to 17 dc) on loops anchored two rounds down at the back | US (translated) | high |
| `vintage-priscilla-1914-fan-medallion-16.cro` | Figure 46. Medallion | *The Priscilla Bedspread Book*, Boston (APL scan, text only, credited) | 1914 | 4 | 112 | 16 (C16, 0 defects) | 16 tr spokes, 64 sc, tr groups over 3 of every 4 sc, 16 fans | US (translated) | high |
| `vintage-riego-vine-leaf-3.cro` | Antimacassar Vine Pattern: the 1st Leaf | Riego, *The Crochet Book* | 1870 | 3 | 25 (+ 25 ch-4 loops) | one leaf, three divisions (C1) | three-lobed leaf in turned rounds on three 11-chain loops, a loop edge with slip-stitch notches between the lobes | UK | high |
| `projects/vintage-white-tidy-four-squares.cro` | No. 19x. Tidy (border not transcribed) | *Instructions for Crochet Work* | 1888 | 4 x 9 | 4 x 152 + 300 seam sts | assembly D4; each square D1 (the printed ch-5 corner) | **project**: 4 squares, `assembly: grid 2 x 2`, slip-stitch seams; dc square with growing sides, tr groups, dtr fans; `ch 5 (loop)`, arc corners | US | medium |
| `projects/vintage-priscilla-square-medallion-strip.cro` | Figure 93. Doily: one row of six square medallions | Priscilla C&D | 1915 | 6 x 4 | 6 x 56 + 20 join sl sts | medallion D4 (8 then 4); strip D1 (detected) | **project**: 6 medallions joined in working with explicit joins (`along side … of …`, two per side + both corner loops) | US (translated) | medium |

Projects (multi-piece patterns) live in `corpus/projects/`; "Rnds" is copies x rounds and "Final"
is the last round of each piece plus the join or seam stitches. Terms: `UK` files keep the book's own names (Beeton "long" = treble, "double long" = double treble,
an inference stated in each file); `US (translated)` files translate the Priscilla names (d = sc,
t = dc, dt = tr) and say so in `notes`. Rundall's own key already uses the modern US names.

---

## C. Synthetic test data

`data/synthetic/swatches/` holds **synthetic** swatch photos (`*.jpg`) and their ground truth
(`*.truth.json`: homography, camera tilt, stitch pitch). They are demo and test input for
`crolab.swatch.analyze`, generated by `python -m crolab.swatch.synth`, and are **not photographs
of real swatches**. CC0-1.0.
