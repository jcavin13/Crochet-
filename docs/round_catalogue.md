# Round catalogue: round types the designers do not make yet

_Research note, 2026-12-07. Specification input for the doily / mandala, snowflake, motif and edging
designers. Companion: `docs/design_principles.md` (the measured composition rules). Read-only
research: no code was changed._

## What this is

A catalogue of **round (and row) types found in dated, public-domain sources that the generators do
not produce, or produce in one variant only**. Each entry gives the stitch recipe of one repeat in
the repository's notation (`spec/notation.md`, US terms), what it needs from the round below, what
it leaves for the round above, how much it grows the circumference, where it sits in a piece, and
whether the notation can already write it.

Entries are ordered by how much they would widen what the designers can make (a new kind of figure
first, a variant of an existing layer last).

### Sources

* **Corpus** — `data/corpus/*.cro` (52 vintage transcriptions + projects). Cited as
  `file Rnd n`. Round-level numbers (stitch counts, the analytic flatness verdict `e`) were
  recomputed for this note with the app's own parser and miner (`core/mine/minePattern`,
  `core/flatness/analyzeFlatness`, parameter set `thread-10_1.5mm`).
* **Books** — only scans with a date and publisher on their own pages (provenance:
  `data/corpus/VINTAGE_NOTES.md`, "Books"):
  *The Priscilla Crochet Book: Centrepieces and Doilies* (Priscilla Publishing Co., Boston, 1915;
  "C&D 1915"), *Clark's Crochet Book* (Miller-Clark Designing Co., 1915; "Clark 1915"), *The Rundall
  Book* (1915), *Crochet Series* Nos. 1-5 (Kerzman, Bristow, 1883), *Instructions for Crochet Work*
  (White, 1888), *Beeton's Book of Needlework* (1870), *The Lady's Crochet-Book* (1879),
  *The Priscilla Crochet Book* (1908). Page references give the **PDF page** of the owner's scan and,
  where it could be read from the footer, the printed page. The undated books (DMC Teneriffe, Meyer,
  *Old and New Designs*, *Priscilla Edgings and Insertions*) were **not** used.
  Book text was read from OCR of the scans (two-column pages; the OCR interleaves columns in places),
  cross-checked against a second, unlaid-out extraction. Recipes from books are **re-expressed
  structure**, not quotations; no image was copied. Where the OCR leaves a number or a placement in
  doubt the entry says so.
* **What the generators already make** was read from `app/src/core/generate/**` (doily motif
  library `motifs.ts`, `vintage/layers.ts`, `vintage/elements*.ts`, `vintage/earlier.ts`, mandala
  `rounds.ts`, `zones.ts`, `grammar.ts`, `recipes.ts`, snowflake `types.ts`/`build.ts`),
  `app/src/core/edging/layers.ts` and `app/src/core/motif/layers.ts`, and from the computed coverage
  in `app/src/core/mine/catalogue.json` (`coverage.status` "no" or "partly" with no layer). A
  technique key such as `E[T*]@st ch G[T]@sp ch` is the miner's structure key
  (`docs/technique_mining.md`).

### Growth and flatness classes used below

`spec/flatness.md` classifies a round *flat / cup / ruffle* by e = C/(2πρ) − 1 with tolerance
±10 %, and "flat only with loose loops" when only chain slack brings it back. The brief asks for four
design classes; they are mapped onto the rule like this:

| class here | meaning for a designer | in spec/flatness.md terms |
|---|---|---|
| **flat** | adds the course a flat disc needs for the height it adds | \|e\| ≤ 0.10 on stitches, chains taut-ish |
| **filling** | turns the chains of the round below into stitches; adds height, almost no new radius demand (a covering round, a fan in a loop) | e ≈ 0 by construction (chains → stitches), usually after a loop round |
| **ruffling** | adds more course than flat needs: loops that stand out, a crown, a fan; lies flat only blocked or with sagging loops | e > +0.10 nominal; often `slackOnly` ("flat only with loose loops") |
| **tightening** | draws in: clusters gathering several stitches, taut bars, narrowing wedges | e < −0.10, or a stitch count that falls |

"Count before → after" is per repeat: stitches (st) and chain spaces (sp) consumed below → made.
"Notation" cites the section of `spec/notation.md` that already expresses the round; "not
expressible" means a stitch the notation lists under "Not in the notation yet" (§3.15, last
paragraph).

---

## A. New figures (multi-round features nothing in the designers makes)

### 1. Pineapple: a mesh panel that narrows between shell columns

* **Seen:** C&D 1915, the doily whose instructions begin "Figure 71. Doily" (PDF pp. 37–38,
  printed pp. 35–36; the OCR pairs these instructions with an illustration captioned Fig. 75, so the
  figure number is uncertain), rounds 5–15: two tiers of pineapples, the second tier half a step
  round from the first ("shell between 2 shells"). C&D 1915 Fig. 52, roll-stitch border (PDF
  pp. 28–29, printed pp. 26–27), rounds 5–11: the same panel ("1 d in mesh at top of pineapple")
  between roll-stitch clusters. C&D Fig. 53 (PDF p. 29) builds points the same way from filet
  meshes (entry 12).
* **Recipe (one repeat, round k of the panel, m = meshes this round):**
  `(2 dc, ch 1, 2 dc) in next ch-1 sp, ch 4, sc in next ch-3 sp, *ch 3, sc in next ch-3 sp* x(m−1), ch 4`
  — the panel starts on a loop of 7 meshes and loses one mesh per round (7 → 6 → … → 1); the shell
  column grows meanwhile (entry 2). The panel's tip is closed by a last round `sc in mesh at the top`
  or finished separately in short rows (the 1915 doily turns at each pineapple for its last rows).
* **Needs below:** a shell (or V) space for the column and m+1 ch-3 meshes; the first panel round
  stands on a long loop (ch 7 meshes count) or on a fan of 7–8 tall stitches with ch 1 between.
* **Leaves above:** the column's ch-1 sp, two ch-4 bridges, m ch-3 meshes (one fewer than below).
* **Growth:** the panel *tightens* (−1 mesh per round, ch-3 ≈ 1.3 sc wide in thread); the columns
  *ruffle* (shells multiply 1 → 2 → 3 → 5 per repeat over rounds 7–13). Net: flat if the shell
  additions match 2π × round height — the 1915 doily alternates a "shell over shell" round with a
  "shell between shells" round to keep it so. Estimate, not computed (no transcription).
* **Position:** body → edge (outer 40 %); the second tier at the edge with the tips free.
* **Notation:** expressible (§3.3 targets, §3.4 chain spaces, §3.6 groups); the separately finished
  tips need short rows inside a round (§3.15 short rows are rows only: `E_SYNTAX` in a round) — write
  the tips as the last rounds instead.
* **Gap:** `shellloop` (vintage/elements.ts) makes only "the start of a pineapple-like fan" (one
  crown round). No layer narrows a mesh panel round after round.
* **Designers:** doily (feature tier, edge tier); mandala (as a pointed petal tier in heavy yarn);
  edging (a pineapple edging is the same panel in rows).

### 2. Multiplying shell column ("shell over shell, shell between shells")

* **Seen:** same 1915 doily, rounds 5–13: shells per repeat 1, 1, 2, 2 (+1 between), 3, 5, 5 …;
  C&D Fig. 72 (PDF p. 38, printed p. 36), rounds 2–7, the same idea in solid pairs (entry 14).
* **Recipe:** alternate
  `(2 dc, ch 1, 2 dc) in ch-1 sp of next shell` (*over*) and
  `(2 dc, ch 1, 2 dc) in ch-1 sp of next shell, ch 1, (2 dc, ch 1, 2 dc) in sp between shells`
  (*between*); `ch c` between shells grows from 1 to 3 as the column widens.
* **Needs below:** shells (each with a ch-1 sp) and the gaps between them.
* **Leaves above:** one shell sp per shell, plus a new shell in every gap on a *between* round.
* **Growth:** *over* rounds hold (flat if the chains between shells lengthen); *between* rounds
  roughly double the shells of the column (ruffling unless the panel beside it tightens: entry 1).
* **Position:** body, beside a narrowing panel; alone it is a fan that opens outward.
* **Notation:** expressible (§3.6, §3.13 "between" for the gap).
* **Gap:** `shells`/`vstitch` hold their count; no layer inserts shells between shells.
* **Designers:** doily, mandala; edging (shell grows in rows the same way).

### 3. Counterchange wedges: a solid wedge narrows while a new block grows in its gore

* **Seen:** `vintage-priscilla-plate-doily-15` Rnds 11–13 (`E[T*]@st ch G[T]@sp ch` →
  `E[T*]@st ch G[T]@sp E[T]@st G[T]@sp ch` → `E[T*]@st G[T]@sp ch E[T]@st ch G[T]@sp`, all
  "no" in the coverage); C&D 1915 Fig. 58/57 (PDF p. 32, printed p. 30), rounds 8–11: an 8-sc wedge
  narrows 8 → 7 → 6 → 5 while a dc fan grows in the gore (2 → 4 → 6 → 7 dc); Clark 1915 No. 240
  (entry 4) is the same exchange with a fan.
* **Recipe (plate doily, one of 15 repeats):**
  Rnd 11 `sk 1, dc in next 5 sts, ch 4, dc in next ch-5 sp, ch 4` —
  Rnd 12 `sk 1, dc in next 3 sts, ch 5, dc in next ch-4 sp, dc in next st, dc in next ch-4 sp, ch 5` —
  Rnd 13 `dc in next 3 sts, dc in next ch-5 sp, ch 5, sk 1, dc in next st, ch 5, dc in next ch-5 sp`
  — the old wedge goes 5 → 3 → 1 dc, the gore block 1 → 3 → 5, so after three rounds the solid
  blocks have moved half a repeat round.
* **Needs below:** a solid wedge of w stitches and one chain bar beside it (a "wedge with bars"
  round such as plate doily Rnd 10, `dc in next 7 sts, ch 5, sk 2`).
* **Leaves above:** a wedge of w−2, a block of b+2, two ch bars of c+1.
* **Growth (computed):** 90 dc + 30 sp in all three rounds; e = +0.17, +0.18, +0.07 — flat (the
  first two only with loose loops). Stitches hold, chains lengthen by 1 per bar per round.
* **Position:** body, right after the solid wheel; closed by a filling round (Rnd 14,
  `dc in next 5 sts, 5 dc in next ch-5 sp, dc in next st, 5 dc in next ch-5 sp` = 16 per repeat,
  240).
* **Notation:** expressible (§3.3, §3.4).
* **Gap:** `wedges` (star-point wedges) and `widen` grow a net between wedges; `wings` narrows a
  wedge while bars grow; none puts a growing block into the gore, so nothing makes the zig-zag /
  diamond counterchange.
* **Designers:** doily (strongest single gain: a diamond band without colour), mandala (a
  counterchange band reads as interlace), motif (on squares as a diagonal lattice).

### 4. Lily fan between narrowing solid blocks

* **Seen:** Clark 1915 No. 240 Lily Doily (PDF p. 7, printed p. 5), rows 3–7 (the book calls the
  rounds "rows"; they are joined rounds round a 204-chain mesh foundation).
* **Recipe (one of 12 repeats):**
  R3 `tr in next 12 sts, ch 9, sk 2 sts, dtr in next st, ch 9, sk 2 sts` (the dtr is a long spoke) —
  R4 `sk 2, tr in next 8 sts, ch 8, sc in 8th ch of next ch-9 sp, ch 8, sc in 2nd ch of next ch-9 sp, ch 8` —
  R5 `sk 2, tr in next 4 sts, ch 5, (dtr, ch 1) x7, dtr in next ch-8 sp, ch 5` (the "lily": 8 dtr
  with ch 1 between in the loop over the spoke; the OCR says "in ring": read as the middle ch-8 loop,
  an inference) —
  R6 `sk 1, tr in next 2 sts, ch 5, (dtr3 cluster in next ch-1 sp, ch 5) x7, ch 5` —
  R7 `tr in next ch-5 sp, ch-4 picot ×3, ch 4, (3 picots in next ch-5 sp) x6, ch 5, tr over 2 tr, ch 5`.
* **Needs below:** a solid round (204 tr) divisible by the repeat; 17 st per repeat.
* **Leaves above:** blocks 12 → 8 → 4 → 2 → 1 tr while the gore grows spoke → 3 loops → fan of 8
  → 7 clusters → 6 triple-picot groups.
* **Growth:** stitches per repeat fall (13 → 8+ … ) while chain lengths and the fan's ch-1 gaps carry
  the course: a ruffling fan inside a tightening wedge. Not computed (no transcription); the book
  works it on No. 30 thread and blocks it.
* **Position:** body → edge (last 5 rounds of the piece).
* **Notation:** expressible (§3.13 single chains of a loop as targets, "8th ch of next ch-9 sp").
* **Gap:** no layer grows a fan from a spoke while the solid beside it narrows.
* **Designers:** doily, snowflake (as a 6- or 8-point flower-star), mandala (lotus band).

### 5. Star wedges with picot-lattice gores on a large chain ring

* **Seen:** Clark 1915 No. 210 Star Centerpiece (PDF p. 7, printed p. 5), rows 1–16.
* **Recipe (one of 9 repeats):**
  R1 (into a 306-chain ring, chain by chain): `tr in next 31 ch, ch 1, ch-? picot, ch 1, sk 1 ch, dtr in next ch, ch 1, picot, ch 1` —
  R2 `sk 1, tr in next 29 sts, ch 1, picot, ch 1, (dtr, ch 2, dtr) in next dtr, ch 1, picot, ch 1` —
  R3 `sk 1, tr in next 27 sts, ch 1, picot, ch 1, dtr in next dtr, ch 1, picot, ch 1, (dtr, ch 2, dtr) in next ch-2 sp, ch 1, picot, ch 1, dtr in next dtr, ch 1, picot, ch 1` —
  "continue in like manner" to R15 (3 tr at each point), R16 `tr in middle of 3 tr, ch 3, dtr on dtr, ch 1, triple picot, ch 1, dtr, ch 3 …` (the last round is partly illegible in the OCR).
  The picot size is not printed in the OCR.
* **Needs below:** a chain ring of 34 × repeats chains (worked into single chains).
* **Leaves above:** wedge w−2 tr; gore gains one dtr column (with picot bars) per round.
* **Growth:** wedge stitches −2/repeat/round (tightening), gore +1 dtr and +2 picot bars per round
  (ruffling); the book's 15 rounds keep the balance. Estimate.
* **Position:** whole piece (the star *is* the piece); the open centre is the 306-chain ring.
* **Notation:** expressible (§3.13 single chains of a ring; picots as bars, §3.13).
* **Gap:** `wedges` grows a net of sc loops in the gore; the lattice of tall stitches with picot
  bars, and a star started on a long foundation ring, are not made.
* **Designers:** doily, snowflake (a nine-/six-point solid star with lace gores is a snowflake body).

### 6. Radial insertion columns with growing diamonds between

* **Seen:** C&D 1915 Fig. 13 Doily (PDF p. 13, printed p. 11), rounds 4–8+ ("insertion … will
  commence each round"; "making 3 d in the 7th and 5 d in the 8th round to form the little
  diamonds").
* **Recipe (one of 6 repeats):** the *insertion* = `3 dc in next ch-3 sp, ch 3, (2 dc, ch 3, 2 dc) in next ch-3 sp, ch 3, 3 dc in next ch-3 sp`,
  then the ground `ch 5, sc in next ch-11 sp, ch 5` (round 6), `ch 5, 3 sc …, ch 5` (round 7),
  `ch 5, 5 sc …, ch 5` (round 8): the sc cluster in the ground grows 1 → 3 → 5 and shrinks again.
* **Needs below:** the insertion's three spaces and one ground loop per repeat.
* **Leaves above:** the same three spaces (the column is self-similar), ground loops either side of
  a growing sc block.
* **Growth:** the column adds nothing; the ground's chains (ch 5 + ch 5 per repeat) carry the
  circumference; flat only with loose loops (estimate, thread lace).
* **Position:** body (the column is the star ray), from round 4 to the edge.
* **Notation:** expressible.
* **Gap:** `rays` (zones.ts) carries one tall stitch round after round with growing bars; a
  multi-space column carried unchanged, with diamonds forming in the ground, is not made.
* **Designers:** doily, snowflake (a six-ray star with diamond net), mandala.

### 7. Wedge points crowned by a tall fan

* **Seen:** C&D 1915 Fig. 72 "Centrepiece with Coronation Cord" (PDF p. 38, printed p. 36),
  rounds 13–19 (the piece is on a linen centre; the rounds themselves are free-standing).
* **Recipe (per repeat):** R13 `dc in next 10 sts, ch 3, sk 3, sc in next st, ch 3, sk 3` —
  R14 `dc in next 8 sts, ch 4, sc in next sc, ch 4` — R15 `sk 1, dc in next 6 sts, ch 5, sc in next sc, ch 5` —
  R16 `sk 1, dc in next 4 sts, ch 6, sc in sc, ch 6` — R17 `sk 1, dc in 2nd st, ch 2, dc in 3rd st, ch 7, sc in sc, ch 7` —
  R18 `(dtr, ch 1) x12, dtr in next ch-2 sp, ch 5, sc in sc, ch 5` (13 dtr fan at each point) —
  R19 `sc in each ch-1 sp of the fan with ch 3 between …` (picot-free scallop).
* **Needs below:** a solid round with 18 st per repeat.
* **Leaves above:** wedge −2 per round (10 → 8 → 6 → 4 → 2), bars +1 chain per round, then 12 ch-1
  spaces of the crown.
* **Growth:** the wedge rounds tighten in stitches but lengthen the bars (flat with loose loops);
  the crown ruffles (13 dtr on a ch-2 space) — that is what turns the point into a scallop.
* **Position:** outer third and edge.
* **Notation:** expressible.
* **Gap:** `wings` narrows wedges with growing bars, but ends at the point; nothing crowns a point
  with a fan, and the sc anchor in the middle of each gore (`sc in sc`) is not made.
* **Designers:** doily (edge), snowflake (a rounded point), mandala (lotus petals).

### 8. Fan split and gathered: (6 dc, ch 3, 6 dc), then the half-fans gathered into one cluster

* **Seen:** `vintage-rundall-fan-medallion-4` Rnds 3–5 (Rundall 1915, Fig. 19). Rnd 4 key
  `E[tog*]@st ch G[T,c,T]@sp ch`, coverage "no".
* **Recipe:** Rnd 3 `(6 dc, ch 3, 6 dc) in next ch-7 sp` (one per loop, 4 repeats) — Rnd 4
  `tr6tog over the last 3 dc of one fan and the first 3 of the next, ch 5, (dc, ch 3, dc) in next ch-3 sp, ch 5` —
  Rnd 5 `(4 sc, picot, 4 sc) in each ch-5 sp, 3 sc in each ch-3 sp`.
* **Needs below:** a fan with a central chain space (12 dc + ch-3).
* **Leaves above:** a V in the fan's middle and two ch-5 loops; the gathered cluster becomes the
  valley between new lobes.
* **Growth (computed):** 48 dc → 16 st (8 tr6tog + 8 dc) + 12 sp; e = −0.15 (tightening): the
  gather pulls each fan's flanks together and the lobes turn inside-out (old valleys become points).
  Rnd 5 covers it flat (e = +0.15, within the loops' slack).
* **Position:** body of a small medallion (rounds 3–4 of 5).
* **Notation:** expressible (§3.6 clusters with legs in different stitches).
* **Gap:** `gathered` makes `tr3tog in next st, ch 6` on single stitches; nothing gathers across
  two fans.
* **Designers:** motif, snowflake (a lobed medallion whose points come from the gather), doily
  (centre).

### 9. Widening tall block gathered into a spike

* **Seen:** `vintage-rundall-point-medallion-8` Rnds 3–4 (Rundall 1915, Fig. 14; keys
  `E[T*]@st G[T*]@st ch G[T*]@st` and `G[S,c,tog]@st ch G[S]@sp`, both "no").
* **Recipe (one of 8):** Rnd 3 `2 tr in next st, tr in next 4 sts, 2 tr in next st, ch 5` (block
  6 → 8 tr) — Rnd 4 `sc in next st, ch 4, tr6tog over the remaining sts of the block, ch 7, sc in next ch-5 sp, ch 7`.
* **Needs below:** 6 st per repeat (a solid round of 48).
* **Leaves above:** one cluster tip and two ch-7 loops per repeat.
* **Growth (computed):** Rnd 3 64 tr + 8 sp, e = +0.45, flat only with loose loops (ruffling);
  Rnd 4 24 st + 16 sp, e = +0.08 (flat). The pair turns a solid wheel into eight spikes.
* **Position:** inner → body (rounds 3–4 of 6).
* **Notation:** expressible.
* **Gap:** no layer widens a tall block and then gathers it; `points` builds spikes on a chain.
* **Designers:** snowflake (the most direct crochet "star point" from a solid body), doily,
  mandala.

### 10. Oval start and oval rounds

* **Seen:** C&D 1915 Fig. 41, oval asbestos-mat cover (PDF p. 23, printed p. 21): a chain the
  difference of length and breadth, "7 t in fourth st", 1 t in each ch, 8 t in the last ch, then
  along the other side of the chain; C&D 1915 Fig. 70, oval mats (PDF p. 37, printed p. 35):
  "work entirely around the ch with d, making 3 d in the ends".
* **Recipe:** Rnd 1 `ch L+3, 7 dc in 4th ch from hook, dc in next L ch, 8 dc in last ch, dc in other side of next L ch, join`
  — later rounds: plain stitches along the two straight sides, all the increases at the two ends
  (the ends grow as half-discs: +6 per end per dc round, +3 for sc).
* **Needs below:** a foundation chain (rows of length L) — the "ends" are two half-circles.
* **Leaves above:** 2L + 16 dc (round 1); +12 per round for dc.
* **Growth:** flat at the ends by the circle rule, zero growth along the sides.
* **Position:** centre (defines the piece's outline).
* **Notation:** expressible (§3.9 "other side of the chain", §3.11 a declared shape is
  needed for the flatness check: the circle rule would call an oval a ruffle).
* **Gap:** no designer makes an oval; `motif` makes polygons, `edging` makes strips.
* **Designers:** doily (oval doilies and table mats: a whole new piece type), motif (ovals as
  tiles), mandala.

### 11. Roll-stitch clusters

* **Seen:** C&D 1915 Fig. 52, roll-stitch border (PDF pp. 28–29, printed pp. 26–27), rounds 4–11
  (with the pineapple of entry 1); stitch defined in the "Explanation of Stitches" (PDF p. 5).
* **Recipe:** `3 roll st (10 wraps) in next sp, ch 3, 8 roll st (15 wraps) in next sp between 2 dc, ch 3`;
  next rounds `3 roll st in middle of 3, …` (the small clusters carried as a column, the large one
  re-cut into meshes).
* **Needs below:** spaces (a V or a gap between stitch pairs).
* **Leaves above:** cluster tops (worked "between" roll stitches) and ch-3 spaces.
* **Growth:** a roll stitch is about an hdc tall and two to three sc wide at 10–15 wraps
  (inference from the description; not measured), so an 8-roll cluster is a ruffling lump unless the
  chains around it are short.
* **Position:** body (columns between pineapples).
* **Notation:** expressible (§3.15 roll st, `10-wrap roll st`; "between" §3.13).
* **Gap:** no generator writes roll stitches.
* **Designers:** doily, mandala (bullion textures read well in heavy yarn), edging.

### 12. Filet blocks and meshes in the round, narrowing to points

* **Seen:** C&D 1915 Fig. 53 "Doily with Octagon Centre" (PDF p. 29, printed p. 27), rounds 1–10:
  "block of 4 t … over the mesh", "each t standing alone is made over the ch, not over the t as in
  filet"; open meshes 6 → 5 → … per section as points form. C&D p. 40 (PDF p. 42): "increase as
  before, 2 each side of group of d until there are 15 d, then decrease until there are only 3 d".
* **Recipe (one of 6–8 sections):** `4 dc in next ch-2 sp, (ch 2, dc in next ch-2 sp) x(m), ch 2`
  with m decreasing by one per round, the blocks carried "block over block"; at the point
  `ch 5, dtr in mesh between blocks, ch 5`.
* **Needs below:** a mesh round (`dc, ch 2, sk 2`) whose meshes divide by the sections.
* **Leaves above:** blocks and one fewer mesh per section, plus the point's ch-5 pair.
* **Growth:** a mesh row is wider than its stitches (ch 2 bars); with a fixed number of meshes the
  piece cups unless bars lengthen — the book lengthens them at the point (ch 5). Estimate.
* **Position:** body → edge.
* **Notation:** expressible.
* **Gap:** `chequer` (zones.ts) makes blocks over bars / bars over blocks round after round; it does
  not narrow mesh panels into points.
* **Designers:** doily; motif (octagon / square sections).

### 13. Loop clusters: (sc, ch 3) × 4, sc in one loop

* **Seen:** `vintage-beeton-doyley-loop-rose-5` Rnds 2, 4, 6, 8, 10 (Beeton 1870; coverage "no",
  key `G[S,c,S,c,S,c,S,c,S]@sp`), each followed by a loop round worked behind into the round below
  (`sc in next st of Rnd 1, ch 7`).
* **Recipe:** `(sc, ch 3, sc, ch 3, sc, ch 3, sc, ch 3, sc) in next ch-5 sp`; outer tiers ch 4 and
  ch 5 inside the cluster, the loop below ch 7 → 8.
* **Needs below:** one chain loop per petal.
* **Leaves above:** 4 small loops per petal (nothing; the next tier is anchored behind).
* **Growth (computed):** 25 sc + 20 sp per round of 5 repeats; e = +0.38 … +1.07, "flat only with
  loose loops" — a ruffling, airy petal (it is meant to stand up like a rose petal).
* **Position:** the whole piece (a layered loop rose), or a tier.
* **Notation:** expressible (§3.13 earlier rounds for the behind loops).
* **Gap:** `rose` builds tiers of fan petals; a petal made of picot-size loops is not offered.
* **Designers:** doily (rose centre), motif (Irish-style rose), snowflake (a lacy hub).

### 14. Offset pairs between stitches (2 dc between 2 dc)

* **Seen:** C&D 1915 Fig. 72 (PDF p. 38, printed p. 36), rounds 1–7: `2 t over 1 st, miss 1`, then
  `2 t between 2 t of last round` (rounds 2–4), then with `ch 1` added (rounds 5–7).
* **Recipe:** `2 dc between next 2 groups` (solid offset pairs); the opened form
  `2 dc between next 2 groups, ch 1`.
* **Needs below:** pairs of stitches (the gaps between groups are the targets).
* **Leaves above:** the same number of groups, half a group round.
* **Growth:** holds the count; flat only if the round's height step is small — the book works it
  around a linen centre (large radius), then opens it with ch 1 when the radius has grown
  (estimate: on a small disc this needs increases).
* **Position:** body band (a "granny-like" solid texture).
* **Notation:** expressible (§3.13 between two stitches).
* **Gap:** `granny` (mandala) puts groups into chain spaces; groups worked *between* groups (no
  chain) are not made.
* **Designers:** mandala, doily, motif (body texture).

### 15. Star stitch rounds alternating with treble rounds

* **Seen:** C&D 1915 Figs. 40–41 (PDF p. 23, printed p. 21): "star st, with 5 loops", "3 t in the
  eye of every star", "alternate the star and treble rounds"; star stitch explained in *The
  Priscilla Crochet Book* 1908 (PDF p. 9).
* **Recipe:** a star round (each star picks up 5 loops: through the eye of the last star and 2 new
  stitches; 6 loops along straight sides) then `3 dc in each star eye`.
* **Needs below / leaves above:** a treble round / one eye per star.
* **Growth:** the book says to make the second round "quite tight", the fourth "rather loose"
  — the designer would have to tune it; no numbers available.
* **Position:** centre → body (a dense textured disc, a mat cover).
* **Notation:** **not expressible** (star stitch is listed under "Not in the notation yet", §3.15).
* **Designers:** mandala (texture band), motif.

---

## B. New round types inside existing figure families

### 16. Free-standing leaf finished with a slip-stitch return

* **Seen:** `vintage-white-mat-leaves-8` Rnds 3–6 (White 1888, No. 21 mat; Rnd 4/6 key
  `E[T*]@st ch E[sl*]@st`, "no").
* **Recipe:** Rnd 3 `sc in next ch-1 sp, ch 10, dc in 2nd ch from hook, dc in next 8 ch, sk next ch-1 sp`
  — Rnd 4 `dc in other side of next 9 ch, ch 1, sk other side of next ch, sl st in blo of next 9 sts`.
* **Needs below:** one ch-1 sp per leaf (a spoke round).
* **Leaves above:** one ch-1 sp at each leaf tip (the next tier is anchored there and behind).
* **Growth (computed):** 80 → 72 + 8 sp, e = 0.00 both rounds (flat; the leaf is off the course).
* **Position:** inner → body; repeated as a second tier "into the holes skipped by the first row of
  leaves" (Rnds 5–6), then a loop round tying the tips (Rnd 7, `sl st in next ch-1 sp of Rnd 4, ch 6, sl st in next ch-1 sp of Rnd 6, ch 6`).
* **Notation:** expressible (§3.9 other side of chain, §3.13 earlier rounds).
* **Gap:** `leaves` makes Kerzman's two-sided leaf (sc/hdc/dc back up the far side); the White
  form — dc up one side, sl st back down the solid side, so the leaf is flat-backed and lies free —
  and the two tiers staggered into the same round are not made.
* **Designers:** doily, snowflake (fern arms), motif.

### 17. Straight spike between solid blocks

* **Seen:** `vintage-beeton-doyley-point-star-6` Rnd 3 (Beeton 1870; key `E[S*]@st G[c,S*]@own`,
  "no"); in UK terms "dc" = US sc.
* **Recipe:** `ch 11, sc in 2nd ch from hook, sc in next 9 ch, sk next st, sc in next 7 sts` (6
  repeats on 48).
* **Needs below:** 8 stitches per spike (a solid sc round).
* **Leaves above:** 7 block stitches + 10 chain-backed spike stitches; Rnd 4 walks up the spike's
  other side with loops (`dc in other side of next ch, ch 5, miss other side of next 3 ch …`).
* **Growth (computed):** 48 → 102 st, e = 0.00 (flat: the spikes stand off the course).
* **Position:** inner (the star's points) → then netted over.
* **Notation:** expressible (§3.4 chain worked back from the hook, §3.9 other side).
* **Gap:** `points` makes graduated points (sc → dc → tr, tapering); a straight, even-height spike
  set between solid blocks is not offered.
* **Designers:** snowflake (crisp straight arms), doily.

### 18. Studded cover and fans into single chains

* **Seen:** `vintage-beeton-antimacassar-circle-8` Rnds 6–8 (Beeton 1870; Rnd 6 key
  `G[S*,c,S*,c,S*,c,S*,c,S*]@sp ch p ch`, Rnd 8 `G[S,T*,S]@ch ch (G[S]@ch)+ …`, both "no").
* **Recipe:** Rnd 6 `(2 sc, ch 4) x4, 2 sc in next ch-9 sp, ch 2, ch-3 picot, ch 1` —
  Rnd 7 `dc in next picot, ch 12` — Rnd 8 `sc in 1st ch of next ch-12 sp, sc in next ch, ch 4, sc in next 2 ch, ch 1, (sc, 5 dc, sc) in 6th ch of same sp, ch 1, sc in 8th ch, sc in next ch, ch 4, sc in next 2 ch, ch 5`.
* **Needs below:** a long loop per repeat (ch 9), then a picot to anchor the spoke.
* **Leaves above:** four small loops per cover; a fan centred in each long loop.
* **Growth (computed):** e = +1.40 (Rnd 6) and +1.17 (Rnd 8) — strongly ruffling, flat only with
  loose loops; the chart shows the round standing out in scallops (the piece is a sewn d'oyley
  motif, blocked).
* **Position:** outer → edge.
* **Notation:** expressible (§3.13 picots and single chains as targets).
* **Gap:** `covered` covers a loop solid; a cover with loops in it, and a fan worked into one chain
  of a loop with the other chains covered in pairs, are not made.
* **Designers:** doily (edge), edging.

### 19. Notched band and long loops (Irish base)

* **Seen:** `vintage-irish-rosette-6` Rnds 3–4 (*Designs and Instructions for Irish Crochet Lace*,
  1910, Fig. 26; Rnd 3 key `E[S*]@st E[T]@st ch E[T]@st E[S*]@st ch`, "no").
* **Recipe:** Rnd 3 `sc in next 3 sts, dc in next st, ch 2, dc in next st, sc in next 3 sts, ch 5`
  — Rnd 4 `sc in next ch-2 sp, ch 16`.
* **Needs below:** 8 stitches per lobe (a solid 48).
* **Leaves above:** a notch (ch-2) and a bridge (ch-5); then one ch-16 loop per lobe (the frame for
  the next Irish tier).
* **Growth (computed):** e = +0.68 (Rnd 3, flat only with loose loops), +0.17 (Rnd 4).
* **Position:** inner (turns a disc into six lobes) → the loop frame.
* **Notation:** expressible.
* **Gap:** nothing splits a solid band into lobes with a dc notch.
* **Designers:** motif (Irish rose and lobed medallions), doily.

### 20. Graded triple-picot crown in a loop (5-7-5)

* **Seen:** `vintage-beeton-doyley-picot-rosette-6` Rnd 4 (Beeton 1870; key
  `E[S]@st ch G[S*,p,S*,p,S*,p,S*]@sp ch`, "no").
* **Recipe:** `sk next st, (3 sc, ch-5 picot, 3 sc, ch-7 picot, 3 sc, ch-5 picot, 3 sc) in next ch-11 sp, ch 2, sk next 2 sts, sc in next st, ch 2, sk next st`.
* **Needs below:** a long loop (ch 11) between short sc runs.
* **Leaves above:** nothing (edge).
* **Growth (computed):** 78 st + 18 picots, e = 0.00 (filling: it covers the loop).
* **Position:** edge.
* **Notation:** expressible (§3.13 picots).
* **Gap:** `picotarch` puts equal picots in a covered loop (Beeton flower-4 Rnd 2); graded picot
  sizes (the middle one longest) are not offered.
* **Designers:** edging, snowflake (tips), doily edge.

### 21. Picot cluster on the middle chain of a loop

* **Seen:** `vintage-rundall-point-medallion-8` Rnd 6 (`sc in next st, ch 5, (dc, picot, picot, picot, dc) in middle ch of next ch-9 sp, ch 5`; key
  `E[S]@st ch G[T,p,p,p,T]@ch ch`, "no"); `vintage-kerzman-leaf-rosette-8` Rnd 11 (`dc in next ch of a ch-3 loop, ch-5 picot ×3`).
* **Recipe:** `sc in next st, ch 5, (dc, ch-4 picot, ch-4 picot, ch-4 picot, dc) in middle ch of next ch-9 sp, ch 5`.
* **Needs below:** a loop with an odd chain count (a middle chain).
* **Leaves above:** nothing (edge).
* **Growth (computed):** Rundall Rnd 6 e = −0.26 (tightening: the ch 5 bridges are short against
  the radius — the medallion is pinned out).
* **Position:** edge.
* **Notation:** expressible (§3.13 single chains as targets: "middle ch of next ch-9 sp").
* **Gap:** `trefoil` crowns a dc in a *space*; worked on the middle chain, with a dc each side
  (a closed picot fan), it is not made.
* **Designers:** snowflake (tips), edging, motif edge.

### 22. Cluster ring that grows by legs

* **Seen:** C&D 1915 Fig. 58 (PDF p. 32, printed p. 30): "18 groups of 3 Cluny sts, ch 3 between
  groups", then "18 groups of 4 Cluny sts, ch 4"; Fig. 79A tumbler doily (PDF p. 42, printed
  p. 40): Cluny groups of 4 → 5 legs alternating with covering rounds (`9 sc over each ch-8`), groups
  placed "over each group below, and one group half way between". A Cluny stitch is a dtr-type leg
  ("thread 3 times over … work off two and two", PDF p. 14).
* **Recipe:** round k `dtr3cl in next sp, ch 3` → round k+1 `dtr4cl in next sp, ch 4` (same count,
  one more leg and one more chain).
* **Needs below:** one space per cluster.
* **Leaves above:** one space per cluster (or a doubled count when a group is added between).
* **Growth:** holds the count; the extra leg widens the cluster and the extra chain lengthens the
  bridge — a flat way to grow without adding repeats.
* **Position:** centre → inner (rounds 3–4).
* **Notation:** expressible (§3.6 clusters `dtr4tog`).
* **Gap:** `clusters` fixes the legs per round (3, 4 or 5); growing legs round on round, and
  inserting groups half way between, are not made.
* **Designers:** doily, mandala.

### 23. Two-colour tapestry star in a solid disc

* **Seen:** `vintage-dillmont-coloured-star-6` Rnds 2–12 (Dillmont c. 1890; confidence low: the book
  describes the method, not the stitches); Lambert 1847 colour border (`vintage-lambert-star-bottom-7`
  Rnds 18–20).
* **Recipe (one of 6):** grow phase `change to B, sc in next st, change to A, sc in next k sts, 2 sc in next st, change to B, sc in next j sts`
  with the B run growing by one per round to 6, then shrinking (A takes the B stitches).
* **Needs below:** an sc disc with 6 increases per round.
* **Leaves above:** the same; the colour is the figure.
* **Growth (computed):** e −0.09 … 0.00 (flat).
* **Position:** centre → body (the star fills the disc).
* **Notation:** expressible (§3.10 colour changes).
* **Gap:** mandala colour plans put one colour per round or the accent on a band; no colour figure
  inside a round.
* **Designers:** mandala (the main gain for worsted pieces), motif.

### 24. Open hub on a long foundation ring

* **Seen:** Clark 1915 No. 210 (306-chain ring, entry 5) and No. 240 (row 1: `ch 204, join, ch 6, sk 2, tr in 3rd ch, (ch 2, sk 2, tr in 3rd ch) x67`, then `204 tr in the 204 sts`); C&D 1915 Fig. 72 starts round linen.
* **Recipe:** `ch N, join` then `(dc in next ch, ch 2, sk 2 ch)` or a solid round worked chain by
  chain; N set by the wanted hole (centre for linen, a cord or a frame).
* **Needs below:** nothing (a start).
* **Leaves above:** N stitches (or N/3 meshes).
* **Growth:** the ring is the radius: ρ0 = N·w_ch/2π, so the first round is nearly straight (e ≈ 0)
  and the piece grows like a border — few increases per round.
* **Position:** centre (a ring-shaped piece: centrepiece border, table-mat frame).
* **Notation:** expressible (§3.4 chain ring; §3.13 single chains of a ring).
* **Gap:** every hub in the designers is a small ring or magic ring.
* **Designers:** doily (borders for a linen centre as a first-class piece type), mandala.

### 25. Circle to square in one round with bridging corner bars

* **Seen:** `projects/vintage-priscilla-square-medallion-strip` Rnds 3–4 (C&D 1915 Fig. 94/97;
  Rnd 4 key `(G[T*]@sp)+ ch`, "no").
* **Recipe:** Rnd 3 `(dc, ch 5, dc) in next ch-1 sp, ch 5, sk next ch-1 sp` (8 V's on 16 spokes) —
  Rnd 4 `5 dc in next ch-5 sp, 4 dc in next ch-5 sp, 5 dc in next ch-5 sp, ch 8, sk next ch-5 sp` (×4).
* **Needs below:** 16 spaces (4 per side: 3 filled, 1 bridged).
* **Leaves above:** 14 dc per side and a ch-8 corner bar (the join point to the next medallion).
* **Growth (computed):** e = −0.07 (flat by the polygon reading).
* **Position:** the squaring round (round 4 of 4).
* **Notation:** expressible (§3.11 `shape: square`).
* **Gap:** `motif` squares with granny / graded / pin / cluster corners worked *into* a corner;
  a corner made by skipping a loop and bridging it with a long chain is not offered.
* **Designers:** motif (light joinable squares; joins "to middle of 8 ch").

### 26. Tall-stitch four-group start and turned corners into the corner chain

* **Seen:** `vintage-kerzman-ridged-square-4` Rnds 1–2, 5–6, 12 (Kerzman 1883, No. I Square; Rnd 5
  key `(E[T]@st ch)+ G[T,c,T]@st ch`, Rnd 6 `(E[T]@st ch)+ G[T,c,T]@ch ch`, "no").
* **Recipe:** Rnd 1 `6 dtr in ring, ch 9` (×4) — Rnd 2 `sc in next 6 sts, sc in next 4 ch, 3 sc in next ch, sc in next 4 ch` —
  Rnd 5 `(dc, ch 2, sk 2) along the side, (dc, ch 5, dc) in corner st` —
  Rnd 6 `(ch 2, dc in next dc) along, (dc, ch 7, dc) in middle ch of next ch-5 sp`.
* **Needs below:** a solid round with one corner stitch per side (Rnd 5); a corner ch-5 (Rnd 6).
* **Leaves above:** mesh spaces along the side; a growing corner loop (ch 5 → ch 7).
* **Growth (computed):** Rnd 1 24 dtr + 4 ch-9, e = +0.21; Rnd 5 e = −0.07; Rnd 6 e = +0.01
  (flat on the square reading).
* **Position:** start (the four dtr groups make a square at once) and open bands between ridge
  bands.
* **Notation:** expressible (§3.13 middle chain).
* **Gap:** `motif` starts squares with `(3 dc, ch 2)` granny groups or a solid ring; dtr groups with
  long corner chains, and mesh rounds whose corner V moves into the corner chain, are not made.
* **Designers:** motif.

### 27. Square centre made in rows, then worked round

* **Seen:** Clark 1915 Nos. 225 and 226 Coaster Doilies (PDF pp. 15–16, printed pp. 13–14): a
  filet square of 3–4 meshes in rows (`ch 2, miss 2, tr`), then "ch 8 instead of 5, d on 2nd tr, ch
  8, d under corner loop" round it (No. 225 row 5); No. 226 row 4 `cluster of 3 dtr` round the
  square.
* **Recipe:** Rows 1–4 filet mesh; Rnd 5 `ch 8, sc in next sp …, ch 8, sc in corner loop` (×4).
* **Needs below:** a filet square (rows).
* **Leaves above:** 8 loops (2 per side), then covered (`11 sc in ch-8`) and built into "crowns".
* **Growth:** loop round ruffling (long loops on a small square), then filling.
* **Position:** centre.
* **Notation:** expressible (§3.9 borders: rounds worked round rows).
* **Gap:** motif centres are rounds only; a rows centre with a round border exists only in the
  blanket / border code, not in the motif designer.
* **Designers:** motif, doily (square-centred doilies).

### 28. Deep dtr fan border on a square

* **Seen:** `projects/vintage-white-tidy-four-squares` Rnds 8–9 (White 1888; Rnd 9 key
  `(G[T*]@sp ch)+ G[T,c,T]@sp ch`, "no").
* **Recipe:** Rnd 8 `tr in next 4 sts, ch 3, sk 2` along sides, `ch 5` at corners — Rnd 9
  `6 dtr in next ch-3 sp, ch 5` along sides, `(dtr, ch 3, dtr) in corner ch-5 sp, ch 5`.
* **Needs below:** a solid square (160 dc, 40 per side).
* **Leaves above:** 7 fans per side + a V corner; edge.
* **Growth (computed):** Rnd 8 e = +0.22, Rnd 9 e = +0.39, flat only with loose loops (ruffling —
  a deep frilled border).
* **Position:** edge of a square.
* **Notation:** expressible.
* **Gap:** motif edges are plain / granny / picot / shell edges of one height; a two-round
  block-and-bar then tall-fan border is not made.
* **Designers:** motif (edge), edging (the same pair in rows).

### 29. Rings made mid-row (clover edging)

* **Seen:** `vintage-beeton-clover-border` Rows 4–5 (Beeton 1870; Row 4 key
  `(E[S]@st ch)+ R ch`, "no"; rings by notation 3.13 N1).
* **Recipe:** Row 4 `sc in next st, ch 7, sc in next st, ch 10, sl st in 6th ch from hook to form ring, ch 4`
  — Row 5 `sl st in middle ch of next ch-7 sp, (4 dc, ch 3, 5 dc, ch 3, 4 dc) in next ring` (a
  three-lobed clover in each ring).
* **Needs below:** a row of spaced stitches.
* **Leaves above:** one clover per repeat; Row 7 picot loops along it
  (`sc in 2nd ch of next ch-7 sp, ch 2, ch-5 picot, ch 2, …`).
* **Growth:** rows (n/a).
* **Position:** edging body.
* **Notation:** expressible (§3.13 rings made in a round/row).
* **Gap:** zones `tatring` v2 makes mid-round rings for doilies; the **edging** designer has no
  ring or clover layer.
* **Designers:** edging (first priority there), doily edge.

### 30. Knot-stitch (Solomon's knot) net

* **Seen:** C&D 1915 Fig. 95 (PDF p. 48, printed p. 46): scallops whose last five rows are pairs of
  knot stitches (`2 knot st, sc in next loop`); stitch described there and in *The Priscilla Crochet
  Book* 1908 ("Knot Stitch", PDF p. 8 contents).
* **Recipe:** `knot st (10 mm), knot st (10 mm), sc in next loop` (first row) — then
  `2 knot st, sc in centre of next knot pair` (each later row).
* **Needs below:** loops or a knot row.
* **Leaves above:** one knot pair per repeat.
* **Growth:** a knot is as long as it is drawn out (≈ 6 mm in the 1915 text: "about ¼ inch"
  read from the OCR "% inch"; inference); the net is very elastic.
* **Position:** edge band (scallops) or an open ground.
* **Notation:** expressible (§3.15 knot st with length).
* **Gap:** no designer writes knot stitches.
* **Designers:** edging (knot-stitch scallops), doily (an open ground ring).

### 31. Fine net re-cut from a solid band (×3 … ×8 repeats)

* **Seen:** `vintage-priscilla-plate-doily-15` Rnd 14 → 15 (240 dc → 48 ch-12 loops: ×3.2),
  `vintage-beeton-doyley-mesh-wheel-8` Rnd 4 → 5 (88 sc → 44 loops: ×5.5), `vintage-beeton-doyley-rosette-6`
  Rnd 4 → 5 (156 → 39: ×3.25), `vintage-beeton-doyley-cone-star-7` Rnd 3 → 4 (7 points → 42 loops: ×6),
  `vintage-priscilla-irish-doily-16` Rnd 12 → 13 (16 → 64: ×4). See principle P2 in
  `docs/design_principles.md` (19 jumps, median ×3).
* **Recipe:** `sc in next st, ch L, sk s` round the band, s + 1 dividing the band's count, then
  `sc in next ch-L sp, ch L` rounds.
* **Needs below:** a solid (or covered) round whose count is a multiple of s + 1.
* **Leaves above:** many small loops — the ground for a net edge.
* **Growth (computed):** loop rounds e = +0.18 … +1.38, flat only with loose loops (ruffling), the
  standard vintage net edge.
* **Position:** outer third → edge.
* **Notation:** expressible.
* **Gap:** the loop layers exist (`mesh`, `net`); what is missing is the **count rule**: the zone
  grammar allows one re-count of ×2 or ×1.5 (`nextOrder`, `grammar.ts`), so the large re-cut the
  vintage pieces use for the net edge is never generated.
* **Designers:** doily, snowflake (a frame net round the arms), mandala.

### 32. Split solid band with fans between (sc wedges narrowing, dc fans widening)

* **Seen:** C&D 1915 Figs. 57–58 (PDF p. 32, printed p. 30), rounds 7–11:
  `8 dc over ch of shell, ch 5, sc in dc of 5th round, ch 5` → `8 sc over 8 dc, ch 3, 2 dc over sc below, ch 3` →
  `7 sc over 7 sc, ch 4, 2 dc over 2 dc, ch 1, 2 dc over dc, ch 4` → `6 sc …, (2 dc, ch 1) fan of 3 pairs` →
  `5 sc …, fan of 4 pairs`; rounds 12–16 "(1 d, picot of 3, 1 d)" join the fans.
* **Recipe:** round k `sk 1, sc in next (w−1) sts, ch 4, (2 dc in next st or sp, ch 1) x f, 2 dc, ch 4`
  with w falling by 1 and f rising by 1 per round.
* **Needs below:** a solid sc wedge and a dc fan per repeat.
* **Leaves above:** w−1 sc, f+1 fan pairs.
* **Growth:** the sc wedge tightens (−1 st), the fan ruffles (+2 dc, +1 ch); the pair is balanced
  for flat (estimate).
* **Position:** body.
* **Notation:** expressible.
* **Gap:** as entry 3 (no counterchange layer); this is its sc/dc fan form, the most common of the
  three sources.
* **Designers:** doily, mandala.

### 33. Graded spoke heights in the first rounds (sc ring → tall spokes)

* **Seen:** spoke rounds sit at round 1 (9 pieces), 2 (6), 3 (5), 4 (4), 5–6 (4) in the vintage
  corpus (principle P11); vintage starting spokes go up to tr and dtr with chains 1–5
  (`G[T]@ring ch`, "partly": "numbers out of range") — `vintage-beeton-doyley-wheel-24` Rnd 1
  `tr in ring, ch 1` ×24; `vintage-priscilla-star-medallion-8` Rnd 1 `tr in ring, ch 5` ×8;
  `vintage-rundall-point-medallion-8` Rnd 1 `tr in ring, ch 4`.
* **Recipe:** `tr in ring, ch c` × n with n = 8–24 and c = 1–5 (flat for n·(w_tr + c·w_ch) ≈ 2π·h_tr).
* **Needs below / leaves above:** a chain ring of 4–10 ch / n spaces.
* **Growth (computed):** e = 0.00 … +0.77, the long-spoke forms flat only with loose loops.
* **Position:** centre.
* **Notation:** expressible.
* **Gap:** the `centre` motif's spoked style offers 1–3 chains and fewer repeats; the vintage range
  (tr/dtr spokes, ch 4–5, 24 spokes on an 8-chain ring) is outside it.
* **Designers:** doily, snowflake (`spoked` centre), motif.

---

## C. Seen, but not expressible or not worth a layer now

| round type | where | why left out |
|---|---|---|
| Crossed treble stitch | Kerzman 1883, *Crochet Series* No. 1, No. IX (PDF pp. 16–18) | not in the notation (§3.15 "crossed trebles"); a stitch sample in rows |
| Hairpin (Maltese) strip rosettes | *New Maltese Crochet Designs* 1915 | not in the notation (hairpin strip) |
| Work over a padding cord / Coronation cord | Irish Crochet Lace 1910; C&D 1915 Figs. 72, 52 | padding cord not in the notation; Coronation cord is a bought braid (V7) |
| Joined wheels / spokes made in rows ("pin wheels") | C&D 1915 Fig. 97 (PDF p. 48) | a project of motifs made in rows and joined; outside the round designers |
| Linen-centre borders | C&D 1915 Figs. 4, 45, 53, 72, 84 | the rounds are catalogued above (entries 7, 12, 14); the linen hem itself is not crochet |

---

## Summary table

| # | entry | source type | designers | already partly made by |
|---:|---|---|---|---|
| 1 | Pineapple mesh panel | book (C&D 1915 ×2) | doily, mandala, edging | `shellloop` (first round only) |
| 2 | Multiplying shell column | book | doily, mandala, edging | — |
| 3 | Counterchange wedges | corpus + book | doily, mandala, motif | — |
| 4 | Lily fan between narrowing blocks | book (Clark) | doily, snowflake, mandala | — |
| 5 | Star wedges with picot-lattice gores | book (Clark) | doily, snowflake | `wedges` (sc-loop gores) |
| 6 | Radial insertion columns + diamonds | book (C&D) | doily, snowflake, mandala | `rays` (single stitch) |
| 7 | Wedge points crowned by a fan | book (C&D) | doily, snowflake, mandala | `wings` (no crown) |
| 8 | Fan split and gathered | corpus (Rundall) | motif, snowflake, doily | — |
| 9 | Widening block gathered into a spike | corpus (Rundall) | snowflake, doily, mandala | — |
| 10 | Oval start and rounds | book (C&D ×2) | doily, motif, mandala | — |
| 11 | Roll-stitch clusters | book (C&D) | doily, mandala, edging | — |
| 12 | Filet points in the round | book (C&D ×2) | doily, motif | `chequer` |
| 13 | Loop clusters | corpus (Beeton) | doily, motif, snowflake | `rose` (fan petals) |
| 14 | Offset pairs between stitches | book (C&D) | mandala, doily, motif | `granny` (in spaces) |
| 15 | Star stitch / treble rounds | book (C&D, Priscilla 1908) | mandala, motif | not expressible |
| 16 | Leaf with sl-st return, two tiers | corpus (White) | doily, snowflake, motif | `leaves` (Kerzman form) |
| 17 | Straight spike between blocks | corpus (Beeton) | snowflake, doily | `points` (graduated) |
| 18 | Studded cover, fans into single chains | corpus (Beeton) | doily, edging | `covered` |
| 19 | Notched band + long loops | corpus (Irish 1910) | motif, doily | — |
| 20 | Graded 5-7-5 picot crown | corpus (Beeton) | edging, snowflake, doily | `picotarch` (equal) |
| 21 | Picot cluster on a loop's middle chain | corpus (Rundall, Kerzman) | snowflake, edging, motif | `trefoil` (in a space) |
| 22 | Cluster ring growing by legs | book (C&D ×2) | doily, mandala | `clusters` (fixed legs) |
| 23 | Tapestry colour star | corpus (Dillmont, Lambert) | mandala, motif | colour per band only |
| 24 | Open hub on a long chain ring | book (Clark ×2) | doily, mandala | — |
| 25 | Circle → square with corner bars | corpus (Priscilla) | motif | other squaring rounds |
| 26 | dtr-group square start, corner V into corner chain | corpus (Kerzman) | motif | granny start |
| 27 | Rows square centre, then rounds | book (Clark ×2) | motif, doily | border code only |
| 28 | Deep dtr fan border on a square | corpus (White) | motif, edging | shell edge |
| 29 | Rings made mid-row (clover edging) | corpus (Beeton) | edging, doily | `tatring` v2 (doily only) |
| 30 | Knot-stitch net | book (C&D, Priscilla 1908) | edging, doily | — |
| 31 | Fine net re-cut ×3–×8 | corpus (5 pieces) | doily, snowflake, mandala | loop layers; count rule missing |
| 32 | sc wedge / dc fan exchange | book (C&D) | doily, mandala | — |
| 33 | Tall long-chain spoke starts | corpus (8 pieces) | doily, snowflake, motif | `centre` (narrower range) |

33 entries (30 expressible today, 1 not expressible, 2 partly: entry 1's free tips and entry 15).

## Uncertainty

* Book-only entries (1, 2, 4–7, 10–12, 14, 15, 22, 24, 27, 30, 32) were read from OCR of two-column
  pages; their recipes are structural readings, with numbers taken from the text where legible. Their
  growth figures are estimates, not computed — none is transcribed into the corpus yet. Transcribing
  C&D's pineapple doily, Fig. 72 rounds 13–19, Clark Nos. 210 and 240, and Fig. 13 would turn them
  into computed evidence.
* Figure numbers in C&D 1915 are taken from the OCR; captions and instructions are sometimes on
  different pages, so a figure number may be off by the caption/instruction pairing (noted in entry 1).
* Corpus-sourced numbers (e, counts) are the analytic rule on `thread-10_1.5mm`; they depend on its
  stitch table. The Beeton UK-term files were read as their headers say (UK dc = US sc).
