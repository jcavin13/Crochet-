# Pixel Crochet: Proposed Extensions (Not Implemented)

Per section 7 of the pixel-crochet brief and hard rule 2, **none** of the changes below were made
to the parser, compiler, graph schema, flatness rule, simulation, existing chart layout, or existing
generators. Each item records the problem encountered during pixel-crochet design, the smallest
change that solves it, its cost under the seed contract (decision 65), and the workaround used in
`app/src/core/pixel/`.

---

## Proposal 1: Final Round Worked Over a Rigid Hoop (`over hoop`)

- **Problem.** Radial filet pieces mounted in metal hoops (like the technique references) finish
  with a round of single crochet worked directly over a rigid ring/hoop: every stitch encloses the
  hoop along the outer rim. Currently `.cro` has `pr` / `padding ring` (`spec/notation.md` §3.15),
  which creates a starting ring at the centre of a piece (`space.padding = true`), and a design
  note (§3.16) for a padding cord carried along a round, but no way to express working a final
  round around an outer hoop of diameter $D$.
- **Smallest change.**
  1. Notation (§3.16): accept an optional round modifier `over hoop` / `over hoop (N cm)` (or
     `over ring (N mm)`) on a `Rnd` label or before its first stitch, e.g.
     `Rnd 13 (over hoop 30 cm): ch 1, *sc in next st, 3 sc in next ch-3 sp* x24, join. (96)`.
  2. Graph schema: optional `hoop?: { diameterMm?: number }` on `GraphRound` (no new node types;
     a reader that ignores `hoop` sees an ordinary finishing `sc` round).
  3. Flatness / Blocked view: optionally compare the round's course length against $\pi D$ (hoop
     circumference) to report whether the piece fits the hoop with positive tension.
- **Cost under the seed contract (decision 65).** Zero breaking cost: purely additive syntax that
  is currently `E_SYNTAX`, so every existing pattern compiles to the byte-identical graph.
- **Workaround used now.** Round filet patterns finish with an ordinary `sc` edging round (or end
  on the final mesh round) and include a plain `# Hoop mounting: work final sc round over a … cm
  hoop` comment in the pattern text.

---

## Proposal 2: Compact Colour-Run Shorthand (`N sc in B` / `B: 5 sc`)

- **Problem.** Multi-colour tapestry rows with frequent changes become verbose when every run
  requires a separate `change to K,` item:
  `change to B, sc in next 2 sts, change to A, sc in next 3 sts, change to B, sc in next 1 st, …`
  A 40-stitch, 40-row picture with 8 runs per row produces ~320 `change to` clauses and long lines.
- **Smallest change.**
  Accept an inline colour suffix on a stitch item or group: `sc in next 2 sts (B)` or `2 sc (B)`
  (or `in B`), desugaring in the parser to `[change to B, <stitch>]`. No graph schema change
  whatsoever (`node.color` is still recorded only when the colour changes, §3.10).
- **Cost under the seed contract (decision 65).** Needs care to avoid ambiguity with count
  annotations `(12)` at the end of a round (§2) and `(RS)` / `(WS)` markers (§3.10). Requiring a
  palette key declared in `colors:` and forbidding it at the end-of-round count position avoids
  clashes, or using prefix syntax `B: 5 sc` (distinct from round labels because it appears inside a
  round after `:`). Additive only — no compiling text today uses `KEY:` mid-round.
- **Workaround used now.** Emit standard §3.10 `change to K, sc in next N sts` (and label colour
  `Row r (K):` on the first colour of each row), collapsing identical runs and periodic `*…* xN`
  repeats. This compiles with zero errors and zero warnings on the current compiler.

---

## Proposal 3: Split / Centre Single Crochet (`csc` / Waistcoat Stitch) for Zero-Lean Round Tapestry

- **Problem.** Unturned tapestry crochet in the round leans diagonally when worked under standard
  both-loops `sc` (section 3, point 3). One standard real-yarn remedy that keeps the right side
  facing on every round is **split / centre single crochet** (waistcoat stitch: inserting the hook
  between the two vertical legs of the `sc` post below rather than under the top loops). The
  current notation has `flo`, `blo`, `fp`, and `bp` (`loop` modifier), but no `center` / `split`
  loop/insertion modifier.
- **Smallest change.**
  1. Notation (§3.1): accept `csc` / `split sc` / `waistcoat st` (or loop modifier `post-center` /
     `split` on `sc`).
  2. Graph schema: add `"split"` to `Node.loop` (or `tag: "split"` on `sc`). A consumer that ignores
     it sees an ordinary `sc`.
  3. `stitch_params.json`: nominal width/height equal to `sc` until measured on a swatch.
- **Cost under the seed contract (decision 65).** Zero breaking cost: `csc` / `split sc` is
  currently `E_UNKNOWN_STITCH`.
- **Workaround used now.** The round-tapestry writer offers two compiler-valid remedies today:
  1. `leanRemedy: 'turn'` (default): joined **turned** rounds (`ch 1, turn, …`), which cancel lean
     geometrically without needing a new stitch type;
  2. `leanRemedy: 'blo'`: joined unturned rounds worked in `sc blo` (back loop only).

---

## Proposal 4: Optional Grid Metadata Block in `.cro` Header (for Round-Trip Editing)

- **Problem.** Saved designs and share links store `.cro` pattern text (decision 65). A pixel
  pattern compiles cleanly to a stitch graph and can be edited, charted, and counted anywhere in
  the app, **but** reopening a saved `.cro` file back into the Pixel Grid Editor cannot recover the
  exact authoring grid metadata (e.g., radial split schedule, symmetry mode, or palette swatches
  for unused colours) without re-inferring it from the stitch graph.
- **Smallest change.**
  Because `spec/notation.md` §1 stores unknown header lines in `meta.extra` without warning
  (only malformed `symmetry:` or `RS`/`WS` keys in `colors:` warn), a single-line compact header
  such as `pixel-grid: v1;rect;color;16x12;...` is already accepted by the parser. Formalising a
  documented `pixel:` (or `grid:`) key in `KNOWN_HEADERS` would guarantee round-trip pixel editing
  from any saved `.cro` or share link.
- **Cost under the seed contract (decision 65).** Zero breaking cost if informational (changes
  nothing in the stitch graph).
- **Workaround used now.** Keep the authoring grid JSON alongside `.cro` in `data/pixel/*.grid.json`
  for examples, persist editor state in IndexedDB (`pixel:state`) as other designers do, and export
  clean `.cro` text with standard headers only (no custom unknown header noise).

---

## Proposal 5: C2C Per-Tile Colour in Blanket Studio UI (`c2c.ts` Already Supports It)

- **Observation (no core change needed!).** Reading `app/src/core/blanket/c2c.ts` showed that
  `c2cBodyLines(W, H, tileColors, cell, perTile)` **already** accepts an arbitrary $W \times H$
  array of per-tile colour keys and emits valid per-tile `change to K` notation! Thus the pixel
  library reuses `c2cRows`, `c2cCell`, and `c2cBodyLines` directly with zero edits to `c2c.ts` and
  zero risk to existing blanket output.
- **Potential future enhancement.** When a C2C picture row changes colour on its very first tile on
  a decrease row (`!row.startNew`), `c2cBodyLines` keeps the previous row's yarn on the hook for
  the leading `sl st in next 3 sts` before switching to `colors[0]`. This is standard crochet
  practice (slip stitching across the last tile in its own colour before joining the new colour), so
  no change to `c2c.ts` is needed.

---

## Proposal 6: Symbol Chart Colour-Fill Mode & Radial Filet Charting

- **Problem.** The existing symbol chart (`app/src/core/chart/`) draws individual stitch symbols
  (`+`, `T`, ovals), which is ideal for reading stitch mechanics but makes large pixel pictures
  (especially 24×24 tapestry or 12-ring radial filet) hard to read as a picture at a glance.
  Additionally, in `core/flatness/index.ts`, round filet patterns with `dc` and `ch` spaces pass
  flatness cleanly under v0.4.4, and `core/chart/` draws them as symbol charts, though dense
  filled/open transitions on large radial meshes can crowd symbols when zoomed out.
- **Smallest change.** Keep the symbol chart untouched (hard rule 2) and provide a dedicated
  **pixel grid chart** (`app/src/core/pixel/chart.ts`) that renders crisp coloured/filled cells,
  row/round numbers, seam markers, and repeat-sector dividers for both rectangular and polar grids.
  In the future, the main Chart page (`features/chart/`) could optionally offer a "Grid view" tab
  when viewing a pixel pattern.
- **Cost under the seed contract (decision 65).** Zero breaking cost; existing chart hashes are
  untouched.
