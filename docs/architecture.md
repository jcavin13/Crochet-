# Architecture

## One representation, many views

Everything is a view of the **stitch graph** (`spec/pattern.schema.json`):

```
            text notation (.cro)                generative programs
                   │ parse                              │ emit
                   ▼                                    ▼
                  AST ──compile──►  STITCH GRAPH  ◄─────┘
                                        │
     ┌──────────┬───────────┬───────────┼────────────┬─────────────┐
     ▼          ▼           ▼           ▼            ▼             ▼
  validator   chart      flatness    counter     physics sim    (later) 3D→pattern
 (counts,    (radial    (analytic   (pointer    (springs →       inverse
  targets)    SVG)       per round)  into nodes)  3D shape)
```

* **Nodes** are stitches, stored in working (yarn) order: node *i* is made right after node *i−1*.
  The array order *is* the work order, so the counter is an index, notation export is a walk, and a
  graph is crochetable by construction.
* **Anchors** (`node.into`) say what each leg of a stitch is worked into: another node or a
  **space**. Several stitches may share an anchor (increase, shell) and one stitch may have several
  (decrease, cluster): a directed multigraph.
* **Spaces** (chain spaces, rings) are first-class entities with ids, not derived geometry. Lace is
  mostly stitches worked into spaces; retrofitting them would touch every tool.
* **Rounds** index contiguous node ranges and carry the counts.

## Components

| Path | Language | Role |
|---|---|---|
| `spec/` | JSON / Markdown | The contracts: notation, vocabulary, graph schema, physics model, flatness rule, fixtures |
| `app/src/core/` | TypeScript, no DOM | notation → AST → graph, validation, flatness, chart layout, real-time sim, doily generator, counter steps, amigurumi (surfaces of revolution, gauge) |
| `app/src/features/`, `app/src/app/` | React | Home, design hub and designers (lace, motifs, blankets, edgings, amigurumi), pattern workspace (editor, chart, 3D view), counter, library, settings; PWA shell |
| `lab/src/crolab/` | Python | reference sim, discrete curvature, parameter fitting, swatch photo analysis, reports |
| `data/` | text | pattern corpus in the notation (original CC0 patterns, 70 public-domain vintage patterns with their source text, project patterns), with `MANIFEST.csv` |

## Contracts between lab/ and app/

1. **Pattern format** — both read and write graph JSON valid against `spec/pattern.schema.json`.
   The TypeScript compiler is the only notation parser; the lab consumes compiled graphs
   (`spec/fixtures/*.graph.json`, corpus graphs) and its own programmatic builders.
2. **`spec/stitch_params.json`** — lab writes (nominal now, fitted from swatches later), app reads.
3. **Fixtures** — `spec/fixtures/<name>.expected.json` holds per-round stitch counts and the
   expected shape class. The app compiler must hit the counts; both sims must hit the class; the
   app sim must match the lab sim's reference metrics (`<name>.lab.json`) within the tolerances in
   `spec/sim_config.json`. CI runs all three, so the two sims cannot drift apart silently.

## Data flow in the app

`text → parse() → {ast, diagnostics} → compile() → {graph, diagnostics}`; every feature takes a
graph (plus `stitch_params`) and is a pure function of it: `flatness(graph, params)`,
`layoutChart(graph)`, `simulate(graph, params, {uptoRound, blocked})`. The designer produces
notation text (so its output is editable and goes through the same validator). Persistence is
local only: IndexedDB for the pattern library and counter progress, local storage for settings
and the designers' last state; import/export as files.

## App shell and navigation

`app/src/app/routes.ts` is the one list of addresses (`ROUTE_TABLE`, used by `App.tsx` to build
a `HashRouter`); addresses that moved are redirect entries in the same table, so old links and
bookmarks keep working (`routes.test.ts` checks every one). `app/src/app/nav.ts` groups the pages
under five bottom tabs: Home (`/`, library, vintage patterns, techniques, notation guide), Design
(`/design` hub, `/designer?kind=doily|snowflake|mandala`, motifs, blanket, edging, amigurumi),
Pattern (one workspace, three views: `/editor`, `/chart`, `/sim`, sharing the pattern id),
Counter, and Settings (`/settings`, which also holds My yarns and the about text). The active
tab and page are worked out from the path and, for the lace designers, the `kind` query.
`Layout.tsx` draws the phone top bar (or the Editor | Chart | 3D views on pattern pages), the
bottom tabs and, on wide screens, a side rail. Overlays (dialogs, sheets) close on the phone's
back gesture through `ui/history.ts`, which wraps `history.pushState` only while an overlay is
open (see the comment there for why the router's own blocking is not used).

## Why these choices

See `docs/decisions.md` for the log. In short: a hand-written recursive-descent parser because
error messages with exact positions are a headline feature; stitch-level (not yarn-level) physics
because the question is shape, not drape; the same spring network specified once in
`spec/physics.md` and solved twice (L-BFGS reference in Python, real-time in TypeScript) so the
interactive view is checkable; static site + PWA because Phase 1 has no backend and must run on a
phone at the sofa.

## Multi-piece patterns (projects)

A pattern may consist of several pieces in one graph (`spec/project.md`): `graph.pieces`, global
node ids, join stitches whose anchor is in another piece, seam and border pieces.

* `core/graph/compile` hands any file with `piece` / `make` / `assembly` lines to
  `core/project`'s `compileProject`, which runs one compiler across all pieces; high-level joins
  compile through the same explicit join items a hand-written pattern uses.
* `core/project`: sides and corners of a piece (`sides.ts`), join rules (`joins.ts`), assembly
  expansion and perimeter, placement solver (`layout.ts`), blocked geometry (`geometry.ts`), and
  `pieceGraph` / `pieceView` — how every single-piece tool runs on one piece of a project.
  Consumers use `yarnPrev` / `yarnNext`, never `id − 1`: there is no yarn between pieces.
* Per-piece logic: flatness (`core/flatness/joinfit.ts`: join fit per joined side), yarn
  (`byPiece`, `byDef`, `seams`, `border`), counter (steps across pieces, join steps).
* Chart: `core/chart/assembly.ts` (place pieces from the joins, draw joins / seams / border,
  whole / piece / join views; glyphs culled outside the viewport). Symmetry: per definition and
  for the arrangement (`core/symmetry/assembly.ts`).
* Sims: `core/sim/project*.ts` and `lab/src/crolab/project.py` (identical, pinned by reference
  networks in `spec/fixtures/extra/projects/`): per-piece networks, join and seam springs, border
  round the outline, per-join verdicts; `core/sim/rest.ts` rests the assembly on a table.
* Planners: `core/motif/layout/emit.ts` writes a layout as project notation; `compiled.ts` and
  `edgecount.ts` build the planner's results and fit verdicts on the compiled project; large
  projects are checked on a representative patch with totals scaled exactly.
