# Corpus batch 9 — applying the owner's source decisions (agent trade-a)

On 2026-12-08 the owner made four decisions about sources that batch 9 had held back:

* **(a) Antique Pattern Library (APL, CC BY-NC-SA) scans.**
  * First look for another scan of the same book among the project's other scans.
  * If there is none, the pattern **text** may be transcribed from the APL scan. The scan is
    credited in the `.cro` header and in the sources file.
  * Images are never copied.
* **(b) Mary Card, *New Crochet for Australasian Fancy-Workers*.** The library receipt stamp "6 MAY
  1915" is accepted as its date.
* **(c) The undated Internet Archive copy of Taylor, *Priscilla Crochet Book: Edgings and
  Insertions*.** It is accepted as dated through the matching APL copy, which prints "Copyright, 1913".
* **(d) The two Bodleian Mee books marked "In Copyright".** These stay survey only.

This note records:
* what was added under these decisions, and from which scan;
* what was looked at and skipped, and why;
* what was not looked at.

## 1. Other scans checked first (decision a)

I searched every scan folder in the scratch area (`books`, `books2`, `books3`, `books4`, `books5`)
and `ALL_sources.csv` for a non-APL copy of each APL book named in the batch 9 reports. I found
none for:
* Corticelli Books 1, 2, 5, 6, 7, 8, 9 and 13
* Clark's No. 3
* Bucilla No. 3
* Cordet Books 2, 6 and 14
* the Coats and Orr APL booklets
* the Priscilla Bedspread Book
* Irish Crochet Books 1 and 2
* *Needlecraft* 1919
* the Royal Society booklets
* the Riego APL series

So every APL piece below was transcribed from the APL scan, with the credit.

One check on the Corticelli scans: the Library's Corticelli files are a **new layout**. The first
page reads "Scans donated by Judith Adele, new layout and edit by P.J. Bartl". The pattern text on
their pages is the Library's retyping of the 1919 text, set beside the original photographs. The
transcriptions take only that text. The sources files say so.

## 2. Added (4 pieces, 8 files)

All four compile with 0 errors and 0 warnings. Their printed counts are noted on every round.
They were checked with a throwaway vitest file, now deleted, which ran:
* compilePattern with no diagnostics;
* validateGraph with no errors;
* a UK print round trip that gives the identical graph.

| File | Source and scan | What it adds | Confidence |
|---|---|---|---|
| `vintage-corticelli-1919-oval-cover.cro` | Corticelli *Lessons in Crochet* Book No. 5 (Florence, Mass., © 1919), Oval Cover No. 448b, printed p. 25. APL scan, PDF p. 26 | **The corpus's first oval.** A 95-chain foundation is worked on both sides, then six increase points. Rows alternate between "6 dc in every hole" and "dc with a new hole over each group", so the oval grows +24 every two rows, all at the points. 194 → 266 dc + 6 holes (rows 1–8) | medium |
| `vintage-corticelli-1919-wedge-wheel-8.cro` | Same book, Ornamental Doily No. 449, printed pp. 27–28. APL, PDF pp. 28–29 | An 8-spoke wheel whose chain bars **shrink** (12 → 3) while dc wedges **grow** (4 → 22). Rows 1–12 | medium-high |
| `vintage-priscilla-1914-fan-medallion-16.cro` | *The Priscilla Bedspread Book* (Boston, © 1914), Fig. 46 Medallion, printed p. 37. APL item 6-JA029, PDF p. 40 | A 16-fold medallion. 16 tr spokes become 64 sc, then 16 tr groups, then 16 fans. All 4 rows | high |
| `vintage-priscilla-1912-layered-rose-6.cro` | *The Priscilla Irish Crochet Book No. 2* (Boston, © 1912), Fig. 26 Medallion, printed p. 11. APL item 6-JA025, PDF p. 14 | A **six-tier** Irish rose. Back loops are anchored two rounds down, and petals grow from 7 to 17 dc. Rows 1–12; the wings are not transcribed | high |

Each `.cro` has a matching verbatim `data/corpus/sources/<same name>.txt`. Its header names the
Antique Pattern Library as the scan source, gives the licence, and records the owner's decision. The
text was read from the page images rendered at 100–200 dpi.

Editorial choices are listed in each file's `notes:`. The ones that matter most:

* **No. 449, row 7.** The book prints a first group of 2 dc; the other seven groups have 4. Row 8
  needs 4 in every group, so the first group is written with 4. This is the only correction in the
  four files.
* **No. 449, row 3.** The opening "Ch. 8" gives a first bar of 5 chains against 6 in the others. It
  is kept as printed.
* **Oval, row 1.** Each end chain takes 3 dc on each side, so each end has 6 dc. Row 2 requires this.
* **Oval, row 2.** "Ch. 5, 1 d.c. in each first 3 st." is read so that every end group is 3
  stitches, as printed ("3 end st."), and both sides keep row 1's 91: the first 3 are the join stitch
  and the 2 after it, and the 2 extra chains of "Ch. 5" are written as the hole that closes the
  round. (Revised during integration: the first reading put the 3 after the starting chain, which
  left a group of 4 at one end and sides of 90 and 91, so the two ends did not match.)
* **Oval, rows 4, 6 and 8.** Each new hole is placed over the middle 2 dc of each 6-dc group; the
  book does not say where.
* **Irish rose, row numbering.** The book's 1st row (18 sc, then 6 loops into them) is split into
  Rnd 1 and Rnd 2. Book row n is therefore Rnd n+1, and the anchor rounds named in the book map
  accordingly.

Eight rows of `data/MANIFEST.csv` were appended for these files in one write, one row per new file. The licence column for each reads "Public domain text … scan … Antique Pattern Library CC
BY-NC-SA, text only transcribed with credit (owner's decision 2026-12-08)".

## 3. Looked at and skipped

### Decision (b): Mary Card (State Library Victoria scan, now dated 1915)

Nothing was added. Every piece I examined is blocked:

* **Swastika Doyley, Fig. 33 (PDF pp. 20–21): notation blocker.** The first square, rounds 1–10,
  was drafted completely.
  * The side counts work out exactly to the printed 49 and 55.
  * Two editorial inferences were needed: tr over the solid half of each side in rounds 7–8, and
    tr over the corner trebles.
  * The draft fails in round 2: "… 2 more 'spaces' of 2 ch and 1 tr (the last tr going into the
    stitch at the bottom of the first 3 ch), 3 ch, join round".
  * The cause: `ch 3 (counts as dc)` already uses the join stitch J as its base. The notation has
    no way to work a second stitch into **the base of the round's own beginning chain** at the end
    of the round. `dc in next st` gives `E_NO_TARGET`, and `same st` is allowed only before any
    target is used.
  * This is common in corner starts. It needs a place such as `dc in base of beg ch`.
  * The square is valuable for the corpus. Its spaces turn as a four-armed pinwheel, a square with
    rotational symmetry but no mirror symmetry, which the corpus does not have.
* **Medallions, Figs. 19–23 (PDF pp. 12–13).**
  * The wound centre ("wind the cotton 15 times round two matches") can be written as a padding
    ring.
  * The blocker: the petals are turned short rows inside a round ("turn; dc in 1st loop, 4 loops …;
    turn"). Fig. 19 also uses a drop-loop bar.
  * Fig. 21 says "increasing to keep centre flat, until there are 5 rows and 36 dc", which gives no
    places for the increases.
* **Fig. 26a Circle and Fig. 27 Ring Motif.**
  * Fig. 26a's last row is joined to the scroll.
  * Fig. 27's 8 × 4 + 3 × 10 stitches do not fit the circle's 60.
* **Doyley of the Six Crowns, Fig. 34, and Australian filet charts.** Not attempted. Fig. 34's
  crowns are turned rows joined at corners; the charts are filet.

### Decision (c): Priscilla *Edgings and Insertions* (IA scan, now dated 1913)

Nothing was added. Figs. 8 and 10 (printed p. 4, PDF p. 10) were read from the page image:

* **Fig. 8.** It is not clear whether "Chain 3" counts as a treble: rows 3–5 give block sizes of 7,
  8 and 6 that cannot all hold. Row 4 also says "One d in each of 15 d" over 15 t.
* **Fig. 10.** From the third scallop, each scallop is joined back to "2d loop of 5 ch on scallop
  below" in the middle of a row. The next scallop's ring is the previous one's last loop.
* **Lengthwise edgings** worked on a long foundation chain (e.g. Fig. 7) hit the foundation-chain
  loop-row blocker already recorded in `corpus_batch9_trade-a.md` (`E_NO_CHAIN`).

The rest of the book (about 100 figures) was not read page by page. It is now a usable source for a
later batch.

### Decision (a): APL pieces examined and skipped

| Piece | Why skipped |
|---|---|
| Corticelli 5, No. 449 rows 13–18 | Row 13 opens each repeat with "Ch. 3" and works 8 + 9 dc over 11-dc halves. Row 14 skips 2 on one side and 1 on the other. Where each half sits is not fixed |
| Corticelli 5, Oval 448b rows 9–34 | "At the points increase one hole in each round", plus a filet chart: counts left to the worker |
| Corticelli 5, Between Meal Centerpiece No. 452 (pp. 38–40) | Rows 7–11 narrow the wedges while the number of spaces per gap jumps 2, 2, 4, 5, 6, which does not fit a 2-a-row narrowing. Row 7 repeats "9 s.c." at both ends |
| Corticelli 5, Nos. 446, 453 and 477 | Filet on linen, or filet charts |
| Corticelli 7, Doily No. 574a (p. 8) | Printed totals do not follow from the stated increases: 14 → "19", → "26" (every 4th st gives 23), 38, 58, 86 (each 1 more than the rule gives) |
| Corticelli 7, Doily No. 574b | 77 stitches against "making 20 meshes" of every 4th st |
| Corticelli 7, Nos. 572 and 575 | No. 572: spokes worked in turned rows and joined (as Cordet No. 446). No. 575: border on linen |
| Corticelli 13, Cluny Centerpiece No. 843 | Picot double trebles made with drop-loop picots; scallops sewn on |
| Clark's No. 3 (Orr 1917), Glass Doily (p. 18) and Star Luncheon Set (p. 16) | The scan's OCR text is poor. Row 9 of the Glass Doily says "skip one st (or two if it will be too full otherwise)". In the Star set, the spaces "increase each time" with no place given |
| Priscilla Bedspread Book, Fig. 12 Medallion (p. 11) | Round 2 "Five ch, 5 t over ch below, 1 ch, 6 t over 2d ch below": how the 8 sections sit over 8 spaces is unclear |
| Royal Society *Lamp Shades and Medallions* No. 21 (trade-b's first choice) | The OCR text is mostly unreadable. Reading the medallions would mean reading 41 pages of images; not done this round |

### Not looked at

These were not opened, for lack of time. Each is still a candidate:
* Riego APL series (R5–R12)
* Bucilla No. 3
* Cordet Books 2, 6 and 14
* Corticelli Books 1, 2, 9 and 13 (beyond No. 843)
* the Coats and Orr APL booklets
* Royal Society Lessons Nos. 4 and 6
* Irish Crochet Book No. 1 (padding-cord fillings)
* *Needlecraft* 1919 and November 1916
* *Home Needlework Magazine* 1900, 1902 and 1915

### Still survey only

* **Undated books.** Decision (a) cleared the licence, not the date:
  * Weldon's *Practical Crochet* No. 194 (the two oval d'oyleys)
  * Weldon's *Practical Needlework* Vol. XI
  * Orr *Centerpieces and Luncheon Sets* Book No. 12
  * J. & P. Coats Book No. 2
  * Mee, *Shortway Edgings* (M7)
* **Decision (d):** Mee, *Crochet Collars* and *Crochet Doilies and Edgings* (Bodleian, "In
  Copyright"). Nothing was transcribed.

## 4. New files

* `data/corpus/vintage-corticelli-1919-oval-cover.cro`
* `data/corpus/sources/vintage-corticelli-1919-oval-cover.txt`
* `data/corpus/vintage-corticelli-1919-wedge-wheel-8.cro`
* `data/corpus/sources/vintage-corticelli-1919-wedge-wheel-8.txt`
* `data/corpus/vintage-priscilla-1914-fan-medallion-16.cro`
* `data/corpus/sources/vintage-priscilla-1914-fan-medallion-16.txt`
* `data/corpus/vintage-priscilla-1912-layered-rose-6.cro`
* `data/corpus/sources/vintage-priscilla-1912-layered-rose-6.txt`
* `docs/corpus_batch9_decisions.md` (this note)
* 8 rows appended to `data/MANIFEST.csv`
