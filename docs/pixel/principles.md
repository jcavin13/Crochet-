# Pixel Crochet Design Principles

This document specifies the geometry, crochet mechanics, physical constraints, grid schemes and
design rules for **pixel crochet** in Crochet Tools. Every numeric table below is derived directly
from [`spec/stitch_params.json`](../../spec/stitch_params.json) (`status: "nominal"` — unfitted
defaults, **not** measured on real swatches), [`spec/stitches.json`](../../spec/stitches.json),
[`spec/sim_config.json`](../../spec/sim_config.json), and
[`spec/flatness.md`](../../spec/flatness.md) (rule **v0.4.4**).

> **Verification stance.** Any claim in this document about how real yarn behaves in hand (stitch
> lean, yarn carry bulk, float snagging, tension draw-in, blocking stretch, bobble orientation) is
> explicitly marked **(unverified — no swatch measurement in this repository)** unless it refers to
> a formula or threshold defined in `spec/`.

---

## 1. The Pixel Crochet Matrix

A pixel crochet design maps a 2D grid of cells (rectangular in rows, or concentric rings in the
round) to a valid `.cro` stitch graph. There are two grid topologies and three kinds of cell value:

| Grid shape | **Colour** (which yarn) | **Stitch vs space** (filled or open) | **Stitch kind** ("cross-section") |
|---|---|---|---|
| **Rectangular** (rows) | Tapestry crochet (`sc`, `hdc`, `dc`); Corner-to-corner (C2C) tiles | Filet crochet: open mesh with filled meshes (`dc` 3-col or 2-col) | Relief / texture per cell: `fpdc`, `bpdc`, `flo`, `blo`, `bobble`, `popcorn`, `puff`, height contrast |
| **In the round** (rounds) | Tapestry in the round (`sc`/`hdc`/`dc`); colour by ring | Radial filet: solid filled sectors on an open radial mesh | Relief / texture per cell on a flat concentric round grid |

### Reading of "cross-section"

"Different 'cross-section' of stitches" admits three useful readings:

1. **Relief / stitch kind per cell (primary implementation).** Each cell chooses a stitch whose
   cross-sectional profile through the fabric differs — flat (`sc`/`dc`), recessed (`blo`/`flo`
   ridge), raised post (`fpdc`/`bpdc`), or bulbous 3D relief (`bobble`, `popcorn`, `puff`), or a
   taller/shorter stitch. The image appears in surface relief rather than yarn colour.
2. **Tile / stitch footprint cross-section (supported via stitch choice & aspect compensation).**
   Choosing `sc` vs `hdc` vs `dc` vs a C2C tile vs a 2-col or 3-col filet mesh changes the
   physical footprint (width × height) of a pixel.
3. **Layered / overlay cross-section (overlay mosaic built 2026-12-23, flat only; §4.1C).** Two yarns
   lie at different depths. Overlay mosaic is a colour grid with `mosaic: true`: each square's colour
   and its row decide the stitch, so it needs no `CellValue` of its own. Inset mosaic, mosaic in the
   round and interlocking filet are not built.

Because `CellValue` is a discriminated union (`color` | `filet` | `stitch`), adding another reading
(e.g., `mosaic` or a combined `color + stitch` cell) requires only a new union arm and writer.

---

## 2. Nominal Stitch Geometry and Cell Aspect Ratios

In all four parameter sets of `spec/stitch_params.json`, stitch dimensions share the exact same
ratios relative to one single-crochet width $u = w_{\text{sc}}$:

- `worsted-4_5.0mm`: $u = 6.50\text{ mm}$
- `dk-3_4.0mm`: $u = 5.00\text{ mm}$
- `fingering-1_2.75mm`: $u = 3.60\text{ mm}$
- `thread-10_1.5mm`: $u = 2.40\text{ mm}$

### Base stitch table (nominal, from `spec/stitch_params.json`)

| Stitch | Width / $u$ | Height / $u$ | Aspect $w/h$ | $h/w$ | $2\pi h / w$ (flat $\Delta N$/rnd) | Worsted (mm) | Thread-10 (mm) |
|---|---:|---:|---:|---:|---:|---:|---:|
| `ch` | 0.70 | 0.35 | 2.000 | 0.500 | 3.142 | 4.55 × 2.28 | 1.68 × 0.84 |
| `slst` | 0.50 | 0.20 | 2.500 | 0.400 | 2.513 | 3.25 × 1.30 | 1.20 × 0.48 |
| `sc` | 1.00 | 0.95 | 1.053 | 0.950 | 5.969 | 6.50 × 6.18 | 2.40 × 2.28 |
| `hdc` | 1.00 | 1.30 | 0.769 | 1.300 | 8.168 | 6.50 × 8.45 | 2.40 × 3.12 |
| `dc` | 1.00 | 1.90 | 0.526 | 1.900 | 11.938 | 6.50 × 12.35 | 2.40 × 4.56 |
| `tr` | 1.00 | 2.80 | 0.357 | 2.800 | 17.593 | 6.50 × 18.20 | 2.40 × 6.72 |
| `puff` | 1.20 | 1.40 | 0.857 | 1.400 | 8.796 | 7.80 × 9.10 | 2.88 × 3.36 |
| `popcorn` | 1.40 | 1.90 | 0.737 | 1.900 | 11.938 | 9.10 × 12.35 | 3.36 × 4.56 |

Note: `bobble` compiles to `5-dc cl` (a `dc` node with `tag: "cluster"`), so the flatness rule
uses `dc` nominal width $1.00 u$ and height $1.90 u$. In real yarn a 5-dc bobble bulges outward
and adds bulk **(unverified)**.

### Physical cell dimensions by technique (nominal)

| Technique | Cell definition | Cell width | Cell height | Aspect $w/h$ | Uncompensated distortion of a 1:1 square |
|---|---|---:|---:|---:|---|
| Rect tapestry (`sc`) | 1 `sc` × 1 row | $1.00 u$ | $0.95 u$ | 1.053 | +5.3% wider than tall |
| Rect tapestry (`hdc`) | 1 `hdc` × 1 row | $1.00 u$ | $1.30 u$ | 0.769 | +30.0% taller than wide |
| Rect tapestry (`dc`) | 1 `dc` × 1 row | $1.00 u$ | $1.90 u$ | 0.526 | +90.0% taller than wide |
| C2C tiles (`dc`) | 1 tile (`ch 3` + 3 `dc`), alternating axes | $2.45 u$ | $2.45 u$ | 1.000 | Square (`(3w_dc + h_dc)/2`, `c2c.ts`) |
| Rect filet (3-col `dc`) | 1 shared post + 2 interior (`2 dc` or `ch 2`) | $1.90 u$ shared pitch* (unblocked nom: $3.00 u$ solid / $2.19 u$ open) | $1.90 u$ | 1.000* | Unverified blocked pitch assumption (1.00× height) |
| Rect filet (2-col `dc`) | 1 shared post + 1 interior (`1 dc` or `ch 1`) | $1.615 u$ shared pitch* (unblocked nom: $2.00 u$ solid / $1.595 u$ open) | $1.90 u$ | 0.850* | Unverified blocked pitch assumption (0.85× height) |
| Rect relief (1-row `dc`) | 1 stitch (`dc`/`fpdc`/`bpdc`/etc.) × 1 row | $1.00 u$ (1.20 puff, 1.40 pc) | $1.90 u$ | 0.526 | +90.0% taller than wide |
| Rect relief (2-row `sc` bobble) | 1 stitch × 2 rows (RS texture + WS plain `sc`) | $1.00 u$ | $1.90 u$ | 0.526 | +90.0% taller than wide |
| Round tapestry (`sc`) | 1 `sc` on ring $k$ | $1.00 u$ | $0.95 u$ | 1.053 | Nearly square at every ring |
| Round filet (`dc`, held-spoke + doubling) | 1 spoke + $f_k$ `dc` or $c_k$ `ch` | $2.0 u \dots 5.5 u$ (varies by ring) | $1.90 u$ | $1.05 \dots 2.89$ | Varies per ring; polar resampling compensates |

*\*Filet shared-pitch assumption (unverified): raw unblocked nominal widths from `stitch_params.json` give $3.00 u$ (filled) vs $2.19 u$ (open) for 3-column `dc` filet, and $2.00 u$ (filled) vs $1.595 u$ (open, midpoint $1.7975 u = 0.946 h_{\text{dc}}$) for 2-column `dc` filet. In real rectangular filet fabric, open and filled meshes within the same row share one horizontal pitch determined by tension and blocking; both widths are narrower when blocked vertically than three unblocked `dc` posts laid flat. Because this repository contains no swatch measurements, we adopt two explicit **unverified blocking assumptions** for grid aspect and image resampling: $1.00\,h_{\text{dc}} = 1.90 u$ (aspect `1.00`) for classic 3-column filet and $0.85\,h_{\text{dc}} = 1.615 u$ (aspect `0.85`, narrower than the raw unblocked midpoint of `0.946`) for compact 2-column filet.*

Because cells are rarely 1:1 squares, image-to-grid conversion **must** sample source images using
the target cell aspect ratio (and for round grids, in polar coordinates using each ring's true
inner/outer radii and sector angles).

---

## 3. Flatness Rule Reference (v0.4.4)

From `spec/sim_config.json → flatness` and `spec/flatness.md`:

- `tol = 0.10` (±10% relative course error $e = C / (2\pi\rho) - 1$)
- `block_tol = 0.20` (on the full side only: $0.10 < e_{\min} \le 0.20$ reads `flat after blocking`, still `class: 'flat'`)
- `chain_slack_min = 0.30`, `chain_nominal = 0.85`
- `pack_min = 0.60` (stitches worked into a chain space or ring may pack to 60% width for $e_{\min}$)
- Cup if $e_{\max} < -0.10$; ruffle if $e_{\min} > +0.20$ (with `afterBlocking` for $0.10 < e_{\min} \le 0.20$).
- **Important compiler interaction:** in an undeclared round piece, placing 3–8 identical increases
  at fixed spokes every round can trigger `detectPolygon` (`spec/flatness.md` "Polygons"), switching
  judgement to the polygon rule. Round pixel designs therefore always declare `shape: circle` in the
  header so every round is judged consistently by the circle rule.

---

## 4. Technique Specifications (All 6 Cells of the Matrix)

### 4.1 Rectangular × Colour: Tapestry Crochet & C2C

#### A. Tapestry crochet in rows (`sc`, optional `hdc`/`dc`)

- **How it is worked.** Worked back and forth in turned rows (`Row 1`, `Row 2`, …). In the grid
  coordinate system, row `0` is the **bottom** and row `height-1` is the **top**; column `0` is the
  **left** edge as the grid is drawn, which is the fabric seen from its **right side (RS)**.
  Row 1 is the RS. Right-handed crochet works every row right to left as the maker sees it, so odd
  (RS) rows (1, 3, 5, …) read the grid **right to left** (`col = W-1 .. 0`), starting at the grid's
  right edge, and even (WS) rows (2, 4, 6, …) read it **left to right** as seen from the RS
  (`col = 0 .. W-1`). The finished fabric, RS up, then matches the grid as drawn (an asymmetric
  picture or an imported image is not mirrored). The chart puts odd (RS) row numbers on the right
  edge (where those rows start) and even (WS) row numbers on the left, and the row-by-row guide
  marks RS rows `←` and WS rows `→` (arrows as seen on the chart). This applies to every flat
  technique (tapestry, filet, relief).
- **Notation.** `Foundation (K0): ch (W+1).` (for `sc`, where `K0` is the colour of the first
  stitch of Row 1, the bottom-right cell),
  then `Row 1: sc in 2nd ch from hook, …` with `change to X` before each colour run, and `Row r:`
  starting with `ch 1, …` (with `(K)` on the label when the row begins in a new colour). For `dc`,
  Row 2+ opens with `ch 3 (counts as dc)` on the row's first cell (consuming the first stitch of the row below)
  followed by the remaining $W - 1$ stitches.
- **Where a colour change is made (tapestry & C2C):** Always switch yarn **on the final yarn-over
  and pull-through of the stitch immediately before** the new colour (so the top loops of the new
  colour sit cleanly over the new stitch's post). Every tapestry and C2C pattern notes this.
- **Colour-work limits & yarn-handling modes (unverified empirical conventions — no yarn
  measurements in repo):**
  The craft checker depends on how unused colours are managed (`yarnHandling`: `'carried'`,
  `'bobbins'`, or `'floated'`):
  - *Carried tapestry (`'carried'`):* unused yarn is crocheted over inside the stitches. Carrying
    **2 colours** per row works cleanly; **3 or more colours** in one row become noticeably stiff
    and prone to show-through. Default checker warning threshold: **`> 2` distinct colours** (warns
    at 3+). Because unused yarn is encased inside stitches, loose floats are `0` (no float warning
    fires). Loose ends are counted as `2` per vertical row band of each colour, starting a new band
    when a colour is absent for **`> 2` consecutive rows** (`CARRIED_BAND_GAP_ROWS = 2`, unverified
    craft assumption — carrying a resting colour up 1–2 edge rows is practical, longer gaps are cut).
    Each cell a colour is carried inside another colour's stitches adds **`1.00 × w_stitch`** of
    straight horizontal travel yarn (`CARRIED_STRAND_WIDTH_FACTOR = 1.0`, unverified).
  - *Separate bobbins / intarsia (`'bobbins'`, default for C2C; **flat rows only**):* each connected
    colour region uses its own bobbin (`2` ends per region). No carried-strand bulk, extra travel
    yarn, or loose-float warning applies; `MANY_ENDS` warns when estimated ends exceed `30`. Bobbins
    are **not offered for joined rounds** (working separate bobbins around a closed spiral/joined
    circle is impractical because each round crosses the same join) and explicitly trigger
    `ROUND_BOBBINS_IMPRACTICAL` if passed programmatically.
  - *Floated / stranded (`'floated'`):* unused yarn is stranded loosely across the wrong side.
    Floats longer than **7 stitches** warn (`LONG_FLOAT`), and `> 2` colours in one row warn of
    tangling (`CARRIED_COLORS`). Because carrying a floating strand vertically across rows snags
    more easily than an encased carry, a new band starts when a colour is absent for **`> 1`
    consecutive row** (`FLOATED_BAND_GAP_ROWS = 1`, unverified craft assumption), and each floated
    span adds **`1.08 × w_stitch`** per bridged cell (`FLOATED_STRAND_WIDTH_FACTOR = 1.08`,
    unverified slack allowance so floats do not pucker).
  - *Per-colour yardage:* stitch yarn is estimated via `core/yarn` (`estimateYarn` on the compiled
    graph, or `estimateYarnFromCounts` using the solver's effective radial filet plan when present),
    plus the carried or floated travel allowance above, subject to the app's ±20% uncalibrated model
    band.
- **Good vs bad design:**
  - Minimum feature/line width: **1 stitch** is legible for high-contrast vertical/horizontal lines;
    **2 stitches** is safer for diagonals and curves so stepped corners do not break apart visually.
  - Avoid isolated 1-cell speckles ("confetti"): each adds 2 colour changes and weakens clarity.
  - Edge treatment: keep a 1–2 stitch border of the background colour where practical so side-edge
    turning chains do not carry colour jogs into the motif.

#### B. Corner-to-corner (C2C) tiles ("graphgan")

- **How it is worked.** Each grid cell $(i, j)$ (with $i \in [0, W-1]$ across, $j \in [0, H-1]$ up
  from bottom-left) is one C2C tile (`ch 3 (counts as dc, sp)` + `3 dc`), worked along diagonals
  $d = i + j$ in Row $r = d + 1$, alternating direction every diagonal (`c2cRows` in
  `app/src/core/blanket/c2c.ts`, used unchanged).
- **Start corner and right side.** The right side is the side facing you on Row 1 (odd rows).
  Row 1's tile is worked right to left along its 6 chains, so its ch-3 sp (the 3 chains skipped at
  the hook end) is its right edge, and Row 2's second tile, worked into that sp, lies to its right:
  this is `c2c.ts`'s tile $(1, 0)$. So `c2c.ts`'s frame is the fabric seen from the RS with $i$ to
  the right, and grid column $i$ / row $j$ map to tile $(i, j)$ directly: **Row 1 starts in the
  bottom-left corner** (seen from the RS), the piece grows up and to the right, odd rows are worked
  up and to the left (`↖`) and even rows down and to the right (`↘`). The pattern notes, the guide
  (Row 1) and the chart (`start` mark at the bottom-left cell, caption) all say so.
- **Reuse of `c2c.ts`.** `c2cBodyLines(W, H, tileColors, cell, true)` already accepts an arbitrary
  $W \times H$ colour matrix and emits compiling `.cro` lines with per-tile `change to K` without
  modifying `c2c.ts` at all.
- **Cell size:** $2.45 u \times 2.45 u$ (15.9 mm square in worsted 5.0 mm — large pixels! A 20×20
  C2C picture is 31.9 cm × 31.9 cm).
- **Colour limits:** C2C tiles are usually worked with bobbins (carrying yarn across multiple tiles
  is bulky and visible in the ch-3 gaps — **unverified**). Each diagonally-connected colour region
  needs at least one bobbin (2 ends); the checker reports bobbin count and warns on isolated tiles.

---

#### C. Overlay mosaic

Two colours, one per row (Row 1 in the first colour, an odd number of rows). Every row starts at the
right edge with the right side facing, so every row after Row 1 says `do not turn` and the yarn is cut
at both sides. Code: `app/src/core/pixel/mosaic.ts`.

- **Plain square**: `sc in blo of next st`. **Square in the other row's colour**: the row above works
  `dc in flo of next st 2 rows below` in front of it.
- **What can be drawn**: Row 1, the last row and both edge columns show their own row's colour, and two
  squares in the other colour never stand one above the other. The editor leaves a refused square as it
  is and says why; everything else (fill, parts, stamps, images, sizes, another technique) ends in the
  nearest picture that can be crocheted (`nearestMosaic`, fewest squares changed, column by column) and
  says how many squares changed.
- **Edge stitches** go through both loops, so no loose loop is left at the sides.
- **Numbers**: rows and stitches are counted from the right edge, in the chart and in the row guide.
- **Ends**: two for every row, 15 cm each, counted in the yarn needed. They can be left as a fringe. A
  border that encloses them is not offered: it needs two layers worked into the same row ends and closed
  together, and a border round (`notation.md` §3.9) works each row end in one layer.
- **Generated designs** (`mosaicDesigns.ts`, own `MOSAIC_GENERATOR_VERSION`): waves, zigzag, diamonds,
  pyramids, labyrinth, boxes, chevrons, weave, bands. Repeats end evenly at both sides; `mosaicFault`
  turns down drafts with unbalanced colours, single stray squares, large plain areas or many equal rows.

### 4.2 Rectangular × Stitch vs Space: Filet Crochet

- **How it is worked.** A rectangular mesh of `dc` posts separated by chains (`open`) or filled
  with interior `dc` stitches (`filled`). Two mesh widths are supported:
  - **Classic 3-column filet (`meshWidth = 3`):** each cell shares its boundary posts; open cell =
    `ch 2, sk 2` (+ closing post `dc`), filled cell = `2 dc` (+ closing post `dc`). Matches
    `app/src/core/edging/layers.ts` (`filet`).
  - **Compact 2-column filet (`meshWidth = 2`):** open cell = `ch 1, sk 1` (+ closing post `dc`),
    filled cell = `1 dc` (+ closing post `dc`). Narrower than square: the grid uses the unverified
    shared-pitch assumption of Section 2 ($0.85\,h_{\text{dc}} = 1.615 u$ wide $\times$ $1.90 u$
    tall, aspect `0.85`, `FILET_2COL_PITCH_RATIO`), not the raw unblocked filled width $2.00 u$.
- **Exact shared-post arithmetic (critical):**
  Let $M$ be the number of mesh cells in a row and $s \in \{2, 3\}$ be `meshWidth` ($s - 1$ interior
  units per cell).
  - Total columns: $W = s M + 1$ (there are $M + 1$ posts, numbered $0 \dots M$).
  - Total stitches in a row with $F$ filled cells and $O = M - F$ open cells:
    $$N_{\text{sts}} = (M + 1) + F(s - 1)$$
  - A single isolated filled cell ($F = 1$) forms a block of **$s + 1$ consecutive dc** (4 dc for
    $s=3$; 3 dc for $s=2$). A contiguous run of $k$ filled cells forms **$sk + 1$ consecutive dc**
    (not $sk$).
  - **Foundation & Row 1:** `Foundation: ch W.` (exact $W$ chains). Row 1 opens with
    `ch 3 (counts as dc)` standing on the 1st chain from hook (post 0), then for each cell
    $j = 0 \dots M-1$:
    - filled: `dc in next s ch`
    - open: `ch (s-1), sk next (s-1) ch, dc in next ch`
    Total chains consumed $= 1 + sM = W$ (zero unworked chains).
  - **Row $r \ge 2$ (turned):** Row $r$ walks cells in working order (`M-1..0` on odd (RS) rows,
    right to left; `0..M-1` on even (WS) rows). It opens with `ch 3 (counts as dc)` on the closing post of Row $r-1$,
    then for each cell comparing `cur` against `below` (the cell directly beneath it):
    1. `open` over `open`: `ch (s-1), dc in next st` (silently passes over the `ch-(s-1) sp` below)
    2. `open` over `filled`: `ch (s-1), sk next (s-1) sts, dc in next st`
    3. `filled` over `open`: `(s-1) dc in next ch-(s-1) sp, dc in next st`
    4. `filled` over `filled`: `dc in next s sts`
    Consecutive `dc in next st` / `dc in next s sts` segments merge into single runs (`dc in next
    7 sts`), and periodic stretches collapse into `*…* xN` repeats.
- **Good vs bad design:**
  - An isolated filled cell (`4 dc` bar in 3-col filet) is structurally sturdy and legible; an
    isolated open cell inside a solid field creates a crisp pinhole window.
  - Single-cell diagonal lines meet only at a shared post corner — visually delicate but valid in
    traditional filet lace.
  - Edge treatment: framing a picture with 1 row/column of open mesh (or a solid 1-cell border)
    keeps the outer edge straight and prevents motifs from bleeding into turning-chain gaps.

---

### 4.3 Rectangular × Stitch Kind ("Cross-Section" / Relief)

- **How it is worked.** Two constructions:
  1. **1-row `dc` relief grid (`baseStitch = 'dc'`):** Every cell in every row is 1 stitch with 1
     anchor, selected from `dc` (background), `fpdc` (front-post ridge), `bpdc` (back-post ridge),
     `dc blo` (back-loop rib), `dc flo` (front-loop rib), `bobble` (`5-dc cl`), `popcorn` (`pc`),
     `puff`, or shorter accent `sc`/`hdc`. Because every cell consumes 1 target and emits 1 stitch
     target, arbitrary patterns keep exact stitch count $W$ on every row!
     - **Non-counting turning chains on `dc` relief:** To prevent a counting `ch 3` from silently
       replacing cell `0`'s relief stitch, `dc` relief rows and rounds use a non-counting `ch 2`
       turning chain (`Foundation: ch (W+2)` and `<st0> in 3rd ch from hook` on Row 1; `ch 2, <st0>
       in next st` on Row 2+; `mr, ch 2, <st0> in ring` and `ch 2, <st0> in same st` in rounds),
       so every single cell preserves its exact stitch kind.
     - **Turned-row right-side flip:** On even (WS) rows, front and back reverse: to keep raised
       posts and horizontal loop ridges on the right side (RS) of the fabric, `fp` ↔ `bp` **and**
       `blo` ↔ `flo` both swap automatically on WS rows when `rightSideAware` is enabled (default
       `true`).
     - **Round 1 magic-ring limitation:** Round 1 works into an empty magic ring, which has no
       stitch posts or top loops yet; post (`fp`/`bp`) and loop-only (`blo`/`flo`) stitches painted
       on Round 1 fall back to plain base stitches and trigger an explicit `RING1_RELIEF_FALLBACK`
       warning.
  2. **2-row `sc` bobble relief grid (`baseStitch = 'sc'`):** Row 1 is a plain foundation `sc` row.
     Thereafter each visual grid row $y$ compiles to **two crochet rows**: a right-side (or
     designated) texture row where marked cells are worked as `bobble` (`5-dc cl`), `popcorn`,
     `puff`, `sc blo`, or `sc flo`, followed by a plain `sc` return row that pushes every bobble to
     the front face **(unverified real-yarn convention)** and returns the hook to the same side.
- **Width and height constraints (from `spec/stitch_params.json`):**
  - `popcorn` width is $1.40 u$ (+40%) and `puff` width is $1.20 u$ (+20%). Two adjacent popcorns
    in the same row add $+0.80 u$ of excess width locally. The checker flags adjacent wide texture
    stitches (`popcorn`/`puff`) and warns if a row's nominal width exceeds the plain row width by
    $> 10\%$.
  - Mixing `sc` ($0.95 u$) and `dc` ($1.90 u$) in the same row creates height steps of $0.95 u$;
    the checker notes mixed-height rows when they are not balanced.

---

### 4.4 In the Round × Colour: Tapestry in the Round & Colour by Ring

- **Chosen Round-Grid Scheme (Solid Rounds): Uniform-Increment Concentric Grid.**
  - Starting from a magic ring (`mr`), Round 1 has $N_1 = m$ stitches, where $m = \text{round}(2\pi
    h_s / w_s)$ ($m = 6$ for `sc`, $m = 8$ for `hdc`, $m = 12$ for `dc`).
  - Each subsequent ring $k \ge 2$ sits at $\rho_k = \rho_1 + (k - 1) h_s$ and takes
    $N_k = \text{round}(2\pi \rho_k / w_s)$ stitches (or, when a fixed sector count $S$ is requested
    and feasible, $N_k = k \cdot S$ for $S = m$, or nearest flat multiple of $S$).
  - **Flatness proof (from `spec/stitch_params.json` and `spec/flatness.md`):**
    - For `sc`: $N_k = 6k \implies C_k / (2\pi \rho_k) - 1$ starts at $0\%$ ($k=1$) and approaches
      $6 / (2\pi \cdot 0.95) - 1 = +0.52\%$ as $k \to \infty$ (well inside $\pm 10\%$ for all $k$).
    - For `hdc`: $N_k = 8k \implies$ approaches $8 / (2\pi \cdot 1.30) - 1 = -2.06\%$ (flat for all $k$).
    - For `dc`: $N_k = 12k \implies$ approaches $12 / (2\pi \cdot 1.90) - 1 = +0.52\%$ (flat for all $k$).
  - **Minimum starting stitches (validated):** To prevent Round 1 cupping under v0.4.4 R2, solid
    round plans require $N_1 \ge \lceil (1 - \text{tol}) \cdot 2\pi h_s / w_s \rceil$ (`6` for `sc`,
    `8` for `hdc`, `11` for `dc`). Smaller starting counts are rejected with a plain-language
    explanation rather than silently emitting cupping rounds.
  - **Increase placement & registration:** Increases on ring $k \ge 3$ sit at centred sector
    positions (`phase = 0.5`), never doubling target `0` (the seam join stitch) so the seam stays
    anchored with zero angular drift. Both unturned and turned rounds assign cells by tracking each
    emitted stitch's physical CCW angle around the circle, preventing off-by-one stitch errors when
    an increase straddles the join.
  - **What the cell match does and does not prove:** the cell-by-cell check (`verifyPixelGraph`)
    places each stitch at the angle of the stitch it is worked into. In yarn, the stitches of a
    round spread out evenly instead, so the stitches beside each increase drift sideways; in the
    core review's measurement that drift reaches about 0.9 of a cell by Round 7. "0 wrong cells" means
    every stitch is worked into the right parent, not that a colour edge lands to the exact cell in
    the finished piece (unverified in real yarn).
- **Working direction in the round:** right-handed rounds are worked **counter-clockwise seen
  from the right side** (Round 1 faces the RS). Sector angles on the grid and chart increase
  counter-clockwise from the seam, and every unturned round emits its cells in that order, so the
  fabric seen from the RS matches the grid. A turned round (`leanRemedy: 'turn'`, even rounds) is
  worked with the WS facing, which is **clockwise seen from the RS**; the writer tracks each
  stitch's angle (above), so turned rounds land on the same cells. The guide marks RS rounds `↺`
  and turned rounds `↻ (WS, turned)`; the chart caption and the pattern notes say the same.
- **Tapestry Lean in the Round & Remedies (Section 3, point 3):**
  - In unturned continuous rounds, each stitch's top sits slightly offset horizontally from its post
    base, causing vertical colour columns to slant diagonally **(unverified magnitude in real yarn;
    no swatch measurement in repo)**.
  - Remedies provided by the writer (`leanRemedy` option):
    1. **`'turn'` (default for tapestry in the round):** Joined **turned** rounds (`ch 1, turn, …`,
       `notation: 2` §3.3.1 & §3.5). Alternating direction every round cancels net slant and keeps
       vertical columns straight. **Trade-off:** turned rounds show **alternate right-side and
       wrong-side faces** of the stitch on alternating rounds.
    2. **`'blo'`:** Joined unturned rounds worked in the back loop only (`sc blo`). Keeps one
       consistent right side facing while reducing lean compared to standard both-loops `sc`
       **(unverified real-yarn claim)**.
    3. **`'preshift'`:** Joined unturned rounds whose painted grid is **pre-shifted clockwise against
       the lean** by `round(r * leanPerRoundStitches)` stitches on ring `r` (default assumption:
       **`0.35` stitches per round**, unverified against real yarn, configurable per grid). Keeps
       one consistent right side facing and requires zero notation change.
    4. **`'none'`:** Standard joined unturned rounds (ideal for colour-by-ring concentric stripes
       where there are no vertical colour boundaries to lean).
    - *Not yet expressible:* split / centre single crochet (waistcoat stitch) — proposed in
      `docs/pixel/proposals.md`.
- **Seam placement:** Every joined round has a join seam along a shared spoke from Round 1 to the
  outer rim. Valid seam positions are exact multiples of `outerSectors / gcd(S_1, …, S_R)` so every
  ring rotates by the exact same physical angle with zero inter-ring shear. The checker warns if the
  seam cuts through foreground motif cells and suggests the cleanest aligned spoke.
- **Colour by ring:** When every cell in ring $k$ shares one colour $K$, the writer emits a single
  label colour `Rnd k (K):` with zero mid-round colour changes, zero carried yarn, and zero floats.

---

### 4.5 In the Round × Stitch vs Space: Radial Filet

#### Chosen Round-Grid Scheme: Held-Spoke + Power-of-Two Doubling Grid

Inspired by how radial mesh crochet keeps spokes continuous outward while keeping cell proportions
usable (and echoing the vintage doily growth rule in `docs/design_principles.md`: hold the repeat
count, lengthen the chains, re-cut once), our radial filet planner constructs a concentric ring plan
from `spec/stitch_params.json`:

1. **Centre ring & initial spokes.** Start with a magic ring (`mr`) and $S_1$ spokes
   ($S_1 \in \{6, 8, 12, 16\}$ for `dc`; $S_1 \in \{6, 8, 12, 14\}$ for `hdc`, default $S_1 = 6$,
   which doubles cleanly $6 \to 12 \to 24 \to 48$).
   - **Maximum `hdc` start spokes (`FILET_HDC_MAX_START_SECTORS = 14`):** On shorter `hdc`
     rounds ($h = 1.30 u$), starting with `startSectors > 14` (e.g. `16`) makes each single chain
     step on Round 2 jump by $16 \times 0.85 \times 0.70 u = 9.52 u$ (`23.5%` of Round 2's ideal
     circumference $40.48 u$), leaping completely over the `[-10%, +10%]` flat band on alternating
     filled/open grids (`c = 2` is taut at `e = -0.128`, `c = 3` is loose at `e = +0.109`). The
     planner therefore refuses `hdc` radial filet with `startSectors > 14` with an explicit reason
     rather than emitting a non-flat round.
   - Each ring $k$ ($1 \dots R$) has $S_k$ cells separated by $S_k$ radial spokes (`dc` or `hdc`
     posts).
   - Cell $j \in \{0, \dots, S_k - 1\}$ spans from spoke $j$ to spoke $(j+1) \bmod S_k$.
2. **Independent filled count $f_k$ and open chain count $c_k$ per ring.**
   At ring $k$, the ideal stitch-top radius is $\rho_k = \rho_1 + (k - 1) h_{\text{dc}}$ and the
   target arc width per cell is:
   $$W_k = \frac{2\pi \rho_k}{S_k}$$
   - **Filled cell:** 1 spoke `dc` + $f_k$ interior `dc` stitches $\implies$ physical width
     $(1 + f_k) w_{\text{dc}}$. We choose $f_k \ge 1$ so $(1 + f_k) w_{\text{dc}}$ matches $W_k$
     within the v0.4.4 flatness band (preferring $e \in [-0.10, +0.10]$, never cupping
     $e < -0.10$, and strictly $\le +0.20$).
   - **Open cell:** 1 spoke `dc` + $c_k$ interior chains $\implies$ nominal width
     $w_{\text{dc}} + 0.85 c_k w_{\text{ch}}$ and taut max width $w_{\text{dc}} + c_k w_{\text{ch}}$.
     We choose $c_k \ge 1$ so the open cell width matches $W_k$ with $e_{\max} \ge -0.10$ (never
     cups) and $e_{\min} \le +0.10$ (never ruffles) and minimal arc rise ($c_k w_{\text{ch}}$ close
     to $W_k - w_{\text{dc}}$).
   - **Why decoupling $f_k$ and $c_k$ is essential:** In `spec/stitch_params.json`,
     $w_{\text{ch}} = 0.70 w_{\text{dc}}$ ($0.595 w_{\text{dc}}$ nominal). If $c_k$ were forced
     equal to $f_k$, an all-open ring would be 25–30% shorter than an all-filled ring! Because the
     v0.4.4 cup threshold is $-10\%$ and ruffle threshold is $+20\%$, no single target $W_k$ could
     keep both all-open and all-filled rings flat if $c_k = f_k$. Decoupling them ensures that
     **every** ring is flat for all-open, all-filled, and every arbitrary filled/open picture in
     between!
3. **Clean power-of-two sector doubling ($S_k \to 2 S_k$).**
   As $k$ increases, $W_k$ grows linearly with $\rho_k$. `planRoundFilet` (`app/src/core/pixel/planner.ts`)
   doubles the spoke count $S_k = 2 S_{k-1}$ when either rule below holds. With $S' = 2S_{k-1}$,
   $f' = \max(1, \text{round}(2\pi\rho_k / (S' w) - 1))$ and $e' = S'(1 + f')w / (2\pi\rho_k) - 1$
   (and $e'_{\text{next}}$ the same on ring $k+1$):
   - **Late split:** $f_{k-1} \ge 3$, the filled count the ring would need *without* splitting is
     at least the hold threshold (`FILET_HOLD_BEFORE_SPLIT = 5`; a caller's `maxFilledBeforeSplit`
     may change it but never below 3), $|e'| \le 0.08$ (`FILET_SPLIT_NOW_TOL`) and
     $|e'_{\text{next}}| \le 0.14$ (`FILET_SPLIT_NEXT_TOL`).
   - **Early split:** on ring 2 only, when $S_1 \le 6$, $|e'| \le 0.08$ and
     $|e'_{\text{next}}| \le 0.08$ (`FILET_SPLIT_NEXT_TOL_EARLY`). This is how a 6-spoke start
     becomes 12 spokes on Round 2; the daughter cells then hold $f' = 1$ interior stitch.
   - There is no separate "$f' \ge 2$" condition: $f'$ is clamped to at least 1, and a ring too
     small for two cells per parent shows up as a large positive $e'$, which the tolerances reject.
   When a split happens:
   - Every existing spoke $j$ continues straight outward as spoke $2j$.
   - Every cell $j$ splits into two daughter cells $2j$ and $2j+1$, separated by a **new mid-spoke**
     $2j+1$:
     - If parent cell $j$ was **open** (`ch-c_{k-1} sp`), sub-cell $2j$, the new mid-spoke, and
       sub-cell $2j+1$ anchor cleanly inside that chain space!
     - If parent cell $j$ was **filled** ($f_{k-1} \ge 3$ interior `dc` stitches), the middle
       interior stitch anchors the new mid-spoke, leaving $L = \lfloor f_{k-1}/2 \rfloor \ge 1$
       stitches under sub-cell $2j$ and $R = f_{k-1} - 1 - L \ge 1$ stitches under sub-cell $2j+1$!
       On the early split the parent has only $f_1 = 1$ interior stitch, so the new spokes and
       interior stitches are worked as increases into the stitches below (`dc in same st`).
   - **1-ring lookahead & per-grid v0.4.4 refinement:** `planRoundFilet` verifies that doubling $S$
     leaves a clean flat integer $f$ on **both** ring $k$ and ring $k+1$ (so shorter `hdc` posts
     hold $S = 6$ through rings 2–3 and double cleanly at ring 4 instead of cupping on ring 3).
     Because alternating open and filled rounds accumulate real circular-arc loop rises and R4
     scallop growth under v0.4.4, `writeRoundFilet` refines per-ring $(f_k, c_k)$ directly against
     `analyzeFlatness(..., { rule: 'v0.4.4' })` (up to `rings + 8` passes, adjusting `openChains`
     whenever `r.slackOnly`, `nFilled === 0`, or $|\Delta| < 0.7 \cdot n_{\text{filled}} w$,
     `FILET_SOLVER_OPEN_SWITCH = 0.7`) without changing sector counts or painted cells,
     eliminating both cupping/ruffling AND `slackOnly` (taut-chain / loose-loop) rounds. If the
     solver cannot converge, `writeRoundFilet` sets `flatnessConverged: false` and `checkPixelGrid`
     raises a `SOLVER_NOT_CONVERGED` warning (`ok = false`).
   - **Measured sweep (`app/scripts/pixel-sweep.ts`, run via `npm run pixel:sweep`):** across
     **2,400** radial filet grids covering **every ring count `1..20`** (all 20 counts, including
     ring 13) on `worsted-4_5.0mm` (`dc` `startSectors ∈ {6, 8, 12, 16}`, `hdc`
     `startSectors ∈ {6, 8, 12, 14}`, 8 fill patterns without rim + 4 core patterns with finishing
     rim = 1,920 grids) plus cross-parameter-set parity across `dk-3_4.0mm`, `fingering-1_2.75mm`,
     and `thread-10_1.5mm` (rings `{1, 5, 10, 13, 20}` × 4 core patterns = 480 grids), and
     verifying `hdc` `startSectors = 16` is refused on all **4 / 4** parameter sets:
     **2,400 / 2,400 (100.00%)** compile cleanly, converge (`flatnessConverged === true`), and pass
     v0.4.4 flatness (**25,504 / 25,504** rounds), with **0** taut-chain rounds, **0** loose-loop
     rounds, **335** grids using `afterBlocking`, and **0** wrong cells out of **562,680**
     reconstructed cells. Solid rounds across rings `1..20` pass **180 / 180** (`3 / 3` cupping
     starts refused), and rect relief across **every width `1..9` × every height `1..9`** (81 sizes
     × 3 base stitches × 6 kinds) passes **1,458 / 1,458** with **0 / 36,450** wrong cells. (We do
     not claim "flat by construction" without proof; these are measured sweeps reproduced by
     `npm run pixel:sweep`.)

4. **Same-ring vs ring-to-ring spoke alignment and join arithmetic:**
   - Spoke 0 is `ch 3 (counts as dc)` standing on the join stitch J (`notation: 2` §3.3.1).
   - Spokes $1 \dots S_k - 1$ are `dc in next st` (or into the chain space on a split).
   - Cell $S_k - 1$ closes directly into `first st` via `join` (no extra closing post). If cell
     $S_k - 1$ is open over a filled cell below, an explicit `sk next f_{k-1} sts` precedes `join`
     so zero stitches are left unworked.
5. **Colour by ring in radial filet:** Optional per-ring colour key (`ringColors[k]`) emits
   `Rnd k (K):`, allowing ring-gradient radial filet pieces (inspired by the colour-by-ring
   technique, with original geometry).

#### Rejected Round-Grid Schemes (and why)

| Rejected scheme | Reason for rejection |
|---|---|
| **Rectangular grid cropped to a circle** | Requires short rows and shaping rather than rounds; cannot be worked continuously from a centre ring; loses radial spoke structure. |
| **Fixed spoke count $S$ forever (no doubling)** | By Ring 12 in `dc` ($2\pi\rho_{12} \approx 143 u$), 12 sectors each span $12 u$ (11 interior dc or ~18 chains per cell): cells become > 6:1 horizontally stretched and open loops sag severely. |
| **Add +1 or +2 arbitrary sectors per ring** | Breaks spoke continuity between rings, destroys $n$-fold rotational symmetry, and forces non-aligned posts into mid-spaces every round. |
| **Coupled $c_k = f_k$ (same chains as filled dc)** | Because $w_{\text{ch}} = 0.70 w_{\text{dc}}$, all-open rings are 25–30% shorter than all-filled rings — impossible to keep both flat under v0.4.4's $[-10\%, +20\%]$ window. |

#### Hoop Mounting

Mounting a radial filet piece inside a metal ring ends the pattern with a round of `sc` worked
**around/over a rigid hoop**. Today `.cro` supports a padding ring only at the start of a piece
(`pr`, `notation.md` §3.15). We do not modify the parser; see `docs/pixel/proposals.md` for the
proposed notation extension. In the meantime, a plain solid `sc` finishing round around the outer
mesh provides a tidy rim, and a comment notes optional hoop attachment.

---

### 4.6 In the Round × Stitch Kind ("Cross-Section" / Relief)

- **How it is worked.** Uses the same uniform-increment concentric round grid as Round Tapestry
  (`sc` or `dc` base, `shape: circle`), with each cell specifying a stitch kind (`dc`, `fpdc`,
  `bpdc`, `dc blo`, `dc flo`, `bobble`, `popcorn`, `puff`, or `sc` variants).
- **Flatness interaction with wide relief stitches:**
  - `popcorn` has nominal width $1.40 u$ and `puff` $1.20 u$. If a fraction $\alpha$ of a round's
    stitches are `popcorn`, the round's course length grows by $+40\% \cdot \alpha$.
  - Staying inside $\pm 10\%$ (`flat`) requires $\alpha \le 0.25$ (at most 1 popcorn per 4
    stitches), and staying inside $+20\%$ (`flat after blocking`) requires $\alpha \le 0.50$ (at most
    every other stitch). Exceeding 50% popcorns on an unadjusted round causes a true `ruffle` under
    v0.4.4.
  - Because `bobble` (`5-dc cl`), `fpdc`, `bpdc`, `flo`, and `blo` all have nominal width $1.00 u$
    in `spec/stitch_params.json`, any density of them passes v0.4.4 flatness, though in real yarn
    dense bobbles add thickness **(unverified)**.
  - The checker computes the exact fraction of wide stitches per round and warns when a round
    exceeds safe density or fails compiled v0.4.4 flatness.
- **Where increases go (`reliefIncreaseTargets`):** each increase may move up to
  $\max(2, \lceil \text{spacing} \rceil - 1)$ stitches from its evenly spread place to land on
  plain stitches, so post stitches mostly stay single and increases are worked as plain stitches. Pair
  costs: plain + plain 0, post then plain (`fpdc in next st, dc in same st`) 1, plain then post 2,
  two posts 10, plus 1 per stitch moved. Neighbouring increases are kept at least half the even
  spacing apart unless that would add a doubled or reused post stitch: bunching them into one plain
  gap makes a local bulge and drifts the picture. Over generated round relief seeds 1–30 this
  writes 23 doubled post stitches (140 with evenly spread increases).

---

## 5. Image-to-Grid Conversion Principles

Converting a raster RGBA image into a crochetable grid is **not** nearest-neighbour downsampling:

1. **Aspect-ratio compensation.** For rectangular grids with cell aspect $a = w_{\text{cell}} /
   h_{\text{cell}}$, the grid's physical width-to-height ratio is $(W \cdot a) / H$. When sampling
   an image of pixel dimensions $I_w \times I_h$ onto $W \times H$ cells, the sampler computes
   area-averaged boxes aligned to physical proportions (letterboxing or cover-cropping) so circles
   remain circular.
2. **Polar resampling for round grids.** Each cell $(k, j)$ on ring $k$ occupies an annular sector
   $[r_{\text{in}}(k), r_{\text{out}}(k)] \times [\theta_0(k, j), \theta_1(k, j)]$, where
   $r_{\text{in}}(k) = (k / R) R_{\max}$ and $r_{\text{out}}(k) = ((k+1)/R) R_{\max}$. Area
   supersampling (a sub-grid of sample points inside each annular sector) averages the source image
   over the cell's true physical footprint, preventing aliasing even as cells widen with radius.
3. **Palette reduction.** Colour distance uses perceptual redmean-weighted RGB distance (a fast,
   zero-dependency approximation to CIE perceptual spacing). Either map directly to a chosen yarn
   palette (recommended for crochet — yarn comes in discrete dye lots) or extract up to $K$ colours
   (default 4) with deterministic k-means++ (12 Lloyd iterations) on up to 16,384 of the image's own
   pixels (`extractImagePalette`). Extracted colours that cover under 2% of the image, or under 12%
   while lying within 12% of the colour distance between two larger colours (the pink between a red
   heart and white, the grey round a black letter), are anti-aliasing blends and are dropped
   (`pruneEdgeBlendColours`; at least 2 colours stay).
   Each cell then takes the majority palette colour of its 16 sub-samples (ties go to the colour
   nearest the cell's average), so an edge cell becomes one of the two colours either side of it,
   never the blend between them. With dithering on, cells match their average colour instead.
4. **Dithering off by default.** Error-diffusion dithering (Floyd–Steinberg) is supported as an
   explicit opt-in flag (`dither: false` by default). In crochet tapestry and filet, dithering
   creates 1-cell alternating speckles that dramatically increase colour changes, float stress, and
   visual muddiness **(unverified real-yarn observation, directly reflected in colour-change
   counts)**.
5. **Noise clean-up (despeckling).** Optional majority clean-up replaces isolated 1-cell islands
   (cells with 0 matching 4-neighbours) with their dominant neighbour value, enforcing a practical
   minimum feature size before writing notation.

---

## 5A. Generated Designs ("Surprise me")

`generatePixelDesign` (`app/src/core/pixel/generate.ts`, seed contract `PIXEL_GENERATOR_VERSION = 3`)
draws a layout family for each seed from a seeded shuffle (not seed mod the number of families) and
all of the family's proportions from a seeded hash, then keeps the first draw (up to
`MAX_GENERATOR_ATTEMPTS = 12`, the assigned family first) that passes `passesGeneratorQuality`:

- `checkPixelGrid` reports `ok`, with no lone single cells (except relief), no corner-only filet
  blocks and no Round 1 post/loop fallback;
- the share of non-background cells lies in `[0.08, 0.92]` (`GENERATOR_MIN_CONTRAST`,
  `GENERATOR_MAX_CONTRAST`);
- round: not a plain bullseye (more than `GENERATOR_MAX_UNIFORM_RING_SHARE = 0.65` of rounds one
  colour all round), and fewer than `GENERATOR_MAX_UNIFORM_RING_SHARE_SURPRISE = 0.5` of rounds
  plain; no round more than half bobbles, popcorns or puffs;
- rectangle: not "filler" (`isSeparableFiller`: 3 or fewer distinct row patterns and 3 or fewer
  distinct column patterns, i.e. plaids, checkerboards, stripes and bare frames).

Titles come from `generatedDesignTitle` ("Chevron filet panel", "Star tapestry doily"), never an
internal id. `pixel.test.ts` pins variety on seeds 1–40 per technique: at most 20% of seeds have a
near-duplicate (`gridPictureSimilarity` ≥ 0.95, after colour relabelling, flips and, for rounds,
rotations) and at most 20% are filler.

---

## 5B. Editing Parts and Stamps

The editor's Select and Stamps tools (`app/src/features/pixel/parts.ts`, `stamps.ts`) work on parts:
small rectangles of cells.

- **On a round grid a part has the same number of stitches in every round**, centred on one line out
  from the centre. Solid rounds are made of stitches of one size, so the part keeps its shape wherever
  it is put; a wedge of a fixed angle would gain or lose stitches when moved in or out. Neighbouring
  rounds have different counts, so a row can shift by up to half a stitch at another angle. In radial
  filet the spaces get narrower where the spokes double, so a part moved across that round changes width.
- **Copies evenly around** are offered only for counts that divide every round they cover, with at
  least one stitch between them.
- **Borders** are counted from the corners to the middle of each side, so the corners always match; when
  the repeat does not come out even the editor says so and names the nearest sizes where it does. On
  round grids a border may have a repeat in one round only.
- Symmetry repeats stamps as it does paint; it does not apply to moved or pasted parts.
- Stamps are original drawings kept in code. On stitches much taller than wide (cell aspect under 0.7)
  each square of a stamp takes two stitches across.

---

## 6. Written Pattern Readability Principles

A large pixel grid (e.g. 60 × 60 = 3,600 stitches) becomes unreadable if emitted stitch by stitch.
Our writers produce idiomatic, human-followable `.cro` notation that still compiles cleanly:

- **Run-length collapsing:** `sc in next 12 sts` instead of twelve `sc in next st` items.
- **Colour-run clarity:** `change to B, sc in next 6 sts, change to A, sc in next 4 sts` (and label
  colour `Row 5 (B):` when a row opens in a new colour, `notation.md` §3.10).
- **Intra-row/round repeat compression:** Repeating motifs within a row or round (especially
  symmetric round designs!) collapse into `*…* xN` star repeats (reusing `writeSegs` conventions
  from `core/blanket/write.ts`).
- **Row-range collapsing:** Consecutive identical rows collapse to `Rows 1-4:` and alternating
  2-row stripes collapse to `Rows 2-8 (even):` / `Rows 3-9 (odd):` (reusing `rowRanges` from
  `core/blanket/write.ts`).
- **Notation 2 & exact counts:** Every generated pattern carries `notation: 2`, full headers
  (`title`, `terms`, `params`, `colors` when applicable, `shape: circle` for round grids, `source`,
  `license`), and verified count annotations `(N)` on every row and round.

---

## 7. Craft Check Severity Rules by Technique

`checkPixelGrid` classifies every finding as either **`warning`** (a real structural, geometry,
or craft problem that sets `ok = false`) or **`info`** (a style note or unavoidable observation
that informs the maker without marking a valid pattern broken). Severity depends on technique:

| Check code | Colourwork (Tapestry / C2C / Round colour) | Filet (Flat & Round) | Relief (Flat & Round) | Rationale |
|---|---|---|---|---|
| `ROUND_NOT_FLAT` | `warning` | `warning` | `warning` | Compiled round cups or ruffles under v0.4.4. |
| `ROUND_TAUT_CHAINS` | — | `warning` | — | Open chains rely on taut slack (`slackOnly`, $e < 0$). |
| `ROUND_LOOSE_LOOPS` | — | `warning` | — | Open chains rely on loose slack (`slackOnly`, $e > 0$). |
| `SOLVER_NOT_CONVERGED` | — | `warning` | — | Radial filet flatness solver failed to converge. |
| `SEAM_OFF_SPOKE` | `warning` | `warning` | `warning` | Seam spoke does not divide every ring evenly (causes inter-ring shear). |
| `SEAM_CUTS_MOTIF` | `warning` if a cleaner aligned spoke exists; `info` otherwise | `warning` if a cleaner aligned spoke exists; `info` otherwise | `warning` if a cleaner aligned spoke exists; `info` otherwise | Surfaces every motif-crossing seam while distinguishing movable seams from all-ring/concentric motifs where no aligned spoke avoids it. |
| `CARRIED_COLORS` | `warning` (`> 2` colours in one row/round under carried/floated) | — | — | Too many carried/stranded yarns add bulk or tangle. |
| `LONG_FLOAT` | `warning` (`> 7` stitches under floated) | — | — | Long back strands snag easily. |
| `MANY_ENDS` | `warning` (`> 30` estimated ends); **`info`** for mosaic | — | — | Excessive yarn tails to weave in. In mosaic two ends per row belong to the technique. |
| `ROUND_BOBBINS_IMPRACTICAL` | `warning` (round colourwork with `bobbins`) | — | — | Separate bobbins are impractical around joined rounds. |
| `WIDE_RELIEF` | — | — | `warning` (excess width `> 10%` or adjacent `popcorn`/`puff`) | Wide textured stitches distort flat row/round width. |
| `RING1_RELIEF_FALLBACK` | — | — | `warning` | Magic ring has no posts or top loops; Ring 1 `fp`/`bp`/`blo`/`flo` fall back to plain stitches. |
| `FILET_CORNER_ONLY` | — | `warning` | — | Diagonal filet blocks touching only at a shared post are structurally delicate. |
| `ISOLATED_CELLS` | `warning` | `warning` | **`info`** | Single-cell colour dots add colour changes and confetti, and stray filet dots muddy mesh pictures, whereas scattered single bobbles/puffs/popcorns are a standard relief texture. |
| `NARROW_FEATURE` | **`info`** | **`info`** | *(omitted)* | Section 4.1 explicitly notes 1-stitch lines are legible in high contrast; 1-stitch relief ribs/lines are intentional. |
