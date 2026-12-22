# Crochet Tools

Software tools for crochet — lace and doilies first, amigurumi next — all built on one shared
representation, the **stitch graph**: nodes are stitches, edges say what each stitch is worked
into (a stitch, a chain space, a ring) and what comes next along the yarn. Every tool is a view of
that graph.

| | |
|---|---|
| ![Chart](docs/screenshots/chart-doily-desktop.png) | ![Designer](docs/screenshots/designer-desktop.png) |
| Symbol chart with the flatness band | Generative doily designer |
| ![Editor](docs/screenshots/editor-error-desktop.png) | ![3D](docs/screenshots/sim-sc_sphere-desktop.png) |
| Notation editor with positioned diagnostics | Physics view (sphere fixture) |

<img src="docs/screenshots/counter-midround-phone.png" width="260" alt="Row counter on a phone"> <img src="docs/screenshots/amigurumi-phone.png" width="260" alt="Amigurumi shape tool on a phone"> <img src="docs/screenshots/chart-doily-phone.png" width="260" alt="Chart on a phone">

These are the screenshots kept in the repository; `npm run screenshots` regenerates a full set for every feature locally.

## Run it

```bash
npm install && npm run dev     # the app, at the localhost URL Vite prints
make lab                       # Python env (uv), lab tests, notebooks → lab/reports/*.html
```

Requirements: Node 22+, and [uv](https://docs.astral.sh/uv/) for the lab. Other entry points:
`make test` (everything), `cd app && npm test`, `cd lab && uv run pytest -q`,
`cd app && npm run check -- path/to/pattern.cro` (command-line validator),
`cd app && npm run build && npm run screenshots` (regenerate `docs/screenshots/`),
`make lab-check` (the lab's recorded results are current; its reports are compared byte for byte, so run it on the kind of machine they were made on), `cd app && npm run sim:corpus` (sim vs count rule on the corpus).

**Without running anything:** the lab results are pre-rendered in
[`lab/reports/`](lab/reports) (open `index.html`). The app deploys to **GitHub Pages** from `main`
via `.github/workflows/pages.yml`: every push to `main` publishes the app once the app's and the
lab's tests have passed. You can open it on a phone and "Add to Home Screen" (it is an
offline-capable PWA). In a copy of this repository, enable Pages once under *Settings → Pages →
Source: GitHub Actions*.

## What exists (Phase 1)

**Nothing the app predicts has been compared with real crochet yet**: not the sizes, not the
flatness, not the blocked shape, not the yarn amounts. "Works" below means that the feature does its
job on screen. See [what is approximate](#honest-status-what-is-approximate-stubbed-or-missing).

### app/ — TypeScript, React, Vite, PWA; no backend, data stays on the device

| Feature | Route | Status |
|---|---|---|
| **Home**: carry on with the last pattern, one link per designer, my patterns, example and vintage patterns | `#/` (Home tab) | works |
| **Design hub**: one card per designer (round lace, motifs, blankets, edgings, amigurumi, pixel grids) | `#/design` (Design tab) | works |
| **Vintage patterns** with their original text, and the techniques found in them | `#/vintage`, `#/techniques` | works |
| **Notation guide**: how to write a pattern, inside the app | `#/help/notation` | works |
| **Editor**: notation → live validation with line/column diagnostics, stitch-count table, US ⇄ UK conversion | `#/editor` (Pattern tab: Editor) | works |
| **Chart**: radial symbol chart (CYC-style symbols generated from stitch structure), pan/zoom, SVG/PNG export | `#/chart` (Pattern tab: Chart) | works; weak on cornered motifs and closing rounds of spheres |
| **Flatness checker**: per-round flat / cup / ruffle with "about N stitches over flat", as a colour band on the chart | in Chart, Designer | works; analytic approximation (see below) |
| **3D view**: spring simulation of the graph, round slider; Blocked (pinned at its points from the chart layout, with a blocking prediction and stretch per round), On a table, Free | `#/sim` (Pattern tab: 3D) | works; approximate physics, typical (not measured) stitch sizes |
| **Doily designer**: layer-by-layer builder with thumbnails, undo/redo and locking; ranked "add a round" suggestions; every round auto-solved for flatness with the alternatives shown; "surprise me" variations (a variation number repeats only in the same app version — save the pattern or copy its share link to keep it); curated presets open from frozen pattern text (`data/presets/`); output is ordinary notation | `#/designer?kind=doily` | works |
| **Snowflake designer**: point count, centre / body / arm layers, arm editor (tips, branches, minor points), variations gallery (per app version), printable pin-out blocking template; judged by how it blocks, not by the circle rule | `#/designer?kind=snowflake` | works; the Chart page still draws arm rounds on a circle (use the Preview tab) |
| **Motif designer**: design one motif round by round (triangle, square, pentagon, hexagon, octagon, circle; corner groups solved to lie flat; size / stitches-per-side targets; matching fillers; half motifs), then lay copies out into a project (15 tilings, colourways, counts, yarn per colour, project sheet) written as a real multi-piece pattern with checked joins | `#/motifs` | works; brick layouts, braid joins and seams between circles stay in words |
| **Joined projects**: a pattern can be several pieces in one stitch graph — join-as-you-go, sc / slip-stitch / whip-stitch / mattress seams, a border round the joined piece, colourways per copy; mismatched sides are errors. Assembled chart, 3D with a verdict per seam, counter across pieces | Editor, Chart, 3D, Counter | works; whole sides of a last round only ([`spec/project.md`](spec/project.md)) |
| **Mandala mode**: textured rounds (ridges, crunch, moss, front-post ribs, popcorns, petals), a colour per round, palettes, presets | `#/designer?kind=mandala` | works; overlay and spike stitches and layered petals can be written in the Editor but the designer does not make them yet |
| **Symmetry analysis**: rotation order and mirror symmetry per round and for the whole piece (e.g. "D12"), near-miss detection, sector overlay on the chart | in Chart, Editor, Designer | works |
| **Flatness assistant**: ranked one-tap fixes for a non-flat round (chain length, stitches per group, increase spacing), "fix all", per-round stitch-budget calculator | in Editor | works; inherits the lenient lace rule |
| **Row counter**: phone-first, steps through the graph by stitch / item / round, wake lock, persists locally | `#/counter` (Counter tab) | works |
| **Amigurumi**: profile curve → surface-of-revolution pattern with evenly spread, staggered increases | `#/amigurumi` | works (stretch goal) |
| **Gauge calculator**: rectangle, circle, tube, hat, gauge conversion | `#/amigurumi?tab=gauge` | works (stretch goal) |
| **Library**: local patterns (IndexedDB), import/export `.cro` and graph JSON | `#/library` | works |
| **Settings**: theme, US/UK terms, yarn and stitch size for the shape checks, units, My yarns, privacy, about | `#/settings` (Settings tab; `#/about` redirects here) | works |
| **Edging designer** and **Blanket studio** | `#/edging`, `#/blanket` | works |
| **Pixel grid designer**: pictures in tapestry crochet, corner-to-corner, filet lace or relief stitches, on rectangular or round grids | `#/pixel` | new (labelled "New" in the app); round pieces have not been tried in yarn, so how flat they lie is only a prediction |

The core is pure TypeScript in `app/src/core/` (no DOM): `notation` (lexer, recursive-descent
parser, printer), `graph` (compiler, validator, queries), `flatness`, `chart`, `sim`, `generate`,
`counter`, `amigurumi`.

### lab/ — Python research side

* `crolab.sim` — reference simulator: spring network over the stitch graph, grown round by round,
  minimised with L-BFGS. Reproduces all seven fixtures.
* `crolab.curvature` — Gauss–Bonnet per round from rest lengths; angle deficit on the simulated
  surface (sphere ≈ 4π, flat ≈ 0, hyperbolic strongly negative).
* `crolab.flatness` — mirror of the app's analytic check.
* `crolab.fitting` — fit `stitch_params.json` from swatch measurements (width/height; stiffness is a stub).
* `crolab.swatch` — photo of a swatch on a printed ArUco sheet → rectified image → gauge; printable
  sheets in [`lab/swatch/`](lab/swatch); the by-hand protocol is
  [`lab/swatch/PROTOCOL.md`](lab/swatch/PROTOCOL.md).
* Reports: [`lab/reports/index.html`](lab/reports/index.html).

### spec/ — the contracts between the two sides

Notation grammar, stitch vocabulary, graph JSON Schema, the physics model, the flatness rule,
`stitch_params.json`, and seven canonical fixtures with expected stitch counts and shape class.
CI checks that the compiler hits the counts, that both simulators classify every fixture as
expected, that the app sim builds the identical spring network and matches the lab's metrics, and
that compiled fixture graphs are not stale. Start at [`spec/README.md`](spec/README.md).

### data/ and docs/

* [`data/corpus/`](data/corpus): original **CC0** lace patterns written for this project
  (flat designs, plus one that ruffles and one that cups on purpose); 74 **public-domain
  vintage** patterns (printed 1846–1920: Beeton, Lambert, Kerzman, Dillmont, Priscilla and others),
  each with its verbatim source text and provenance
  ([`VINTAGE_NOTES.md`](data/corpus/VINTAGE_NOTES.md)); and a few multi-piece project patterns.
  Everything is listed in [`data/MANIFEST.csv`](data/MANIFEST.csv). The scanned books themselves
  are not in the repository.
* [`docs/architecture.md`](docs/architecture.md), [`docs/decisions.md`](docs/decisions.md),
  [`docs/literature_review.md`](docs/literature_review.md), [`docs/roadmap.md`](docs/roadmap.md)
  (Phases 2–5), [`docs/review.md`](docs/review.md) (independent review of this build: 0 blockers,
  6 majors, 18 minors — the fixable ones were fixed afterwards, the rest are listed below).

## The notation, in one example

```
title: Simple doily
terms: US
notation: 2
Rnd 1: ch 6, join to form ring, ch 3 (counts as dc), 15 dc in ring, join. (16)
Rnd 2: ch 4 (counts as dc, ch 1), *dc in next st, ch 1* x15, join. (16 dc, 16 ch-1 sps)
Rnd 3: sl st in next ch-1 sp, ch 3 (counts as dc), dc in same sp, ch 1, *2 dc in next ch-1 sp, ch 1* x15, join. (32 dc, 16 ch-1 sps)
```

Errors come back in crocheter's terms with exact positions, e.g.
`Rnd 3, line 5 col 9: count mismatch — pattern says (18) but the round makes 15 stitches.`
Full grammar: [`spec/notation.md`](spec/notation.md). `notation: 2` reads `next st` after a
join as crocheters do (the hook sits on the join stitch; notation.md 3.3); a file without the
header is notation 1 and compiles exactly as before. The editor offers "Update to notation 2".

> **Open issues and decisions waiting for the owner are tracked in [`docs/issues.md`](docs/issues.md).**

## Honest status: what is approximate, stubbed or missing

**Not done**

* **The 3D simulation does not work as a flatness check on real lace.** The corpus has 72 single
  vintage pieces, nearly all of them made to lie flat. Left free, the simulation calls 12 flat, 38
  ruffled and 22 cupped; the stitch-count rule calls 56 flat and 10 not, and does not judge the 6
  worked in rows
  ([`docs/sim_corpus_report.md`](docs/sim_corpus_report.md)). Treat every lace verdict as
  provisional until the models are calibrated against real swatches. The 3D view opens such pieces
  **Blocked**: pinned at their points from a chart-like starting layout, with a separate *blocking
  verdict*. It says "blocks flat" or "firm pinning" for 66 of the 72 vintage pieces, and "will not
  block flat" for the teaching ruffle and cup. That is weaker evidence than it sounds: it can
  also say "blocks flat" for rounds with far more stitches than fit
  ([audit of 2026-12-22, F1 and F2](docs/audit/2026-12-22-internal/F_tests_history.md)), and two of
  its thresholds were set after looking at the corpus ([`spec/physics.md`](spec/physics.md) §7,
  [`docs/blocking_research.md`](docs/blocking_research.md)).
* **Most vintage candidates still cannot be transcribed.** 74 public-domain pieces are in the
  corpus after nine batches, but most of what the surveyed books print needs things the notation
  cannot say yet (a start on linen, braid or cord; motifs joined as they are made; turned short
  rows inside a round; a stitch into the base of the round's own beginning chain) or gives no
  counts ("increase to keep it flat"). The skipped pieces and their reasons are in
  [`data/corpus/VINTAGE_NOTES.md`](data/corpus/VINTAGE_NOTES.md) and `docs/corpus_batch9_*.md`.
* **No real swatch has been measured.** `spec/stitch_params.json` holds *nominal* values chosen so
  that the textbook flat circles (6 / 8 / 12 increases per round for sc / hdc / dc) are flat. Every
  size in mm or cm, and every flatness verdict near the threshold, inherits that. The swatch photo
  tool is validated on **synthetic photos only**.
* Literature review: 53 sources checked through search metadata; DOIs were not resolved live
  (publisher sites were blocked). Items that could not be confirmed are listed at the end of the
  review, including whether JIS L 0201 covers crochet — so the chart's "JIS" symbol set is marked
  unverified.

**Where the two shape checks disagree** (found by the independent review, `docs/review.md` R1–R4)

* The **3D view is a tendency, not a verdict.** On the 88 corpus patterns it agrees with the
  count rule on 26 ([`docs/sim_corpus_report.md`](docs/sim_corpus_report.md)): of the 70 the count
  rule calls flat it calls 18 flat and the rest "cup" or "ruffle", and it calls the deliberately
  ruffling teaching doily a cup. The spring network resists stretching far more than bending, so it reacts
  to mismatches of a few percent, while the count rule tolerates 10%. The flat/non-flat threshold
  (`tau_flat` = 0.25) was tuned on the seven fixtures. The UI now says all of this next to the result.
* The **lace flatness check is lenient by construction**: chain loops can take up slack, so a
  round can be "flat" only if its loops sag. Such rounds are now hatched on the chart and labelled
  "flat (loose loops)" — and most lace rounds in the corpus carry that label. Treat a hatched
  round as "probably fine after blocking", not as a guarantee.
* What ties the two simulators together is that they build the identical spring network (checked
  spring by spring in CI); agreement of the final shape numbers on the sphere and the hyperbolic
  plane is fragile, because those shapes have several stable states.

**Approximate**

* *Flatness check*: uses a mean stitch height per round. Round pieces are compared with a circle
  (scalloped edges included); squares, hexagons and other polygons, ovals, and borders round a piece
  worked in rows have rules of their own ([`spec/flatness.md`](spec/flatness.md)). Pieces worked in
  rows are not judged, and tall leaning stitches are outside its assumptions. Chain loops are treated
  as compliant, so the model will accept very long loops as "flat".
* *Physics*: stitch-level springs, no self-collision (strong ruffles pass through themselves), no
  gravity, no stuffing — the sphere fixture relaxes like an empty bag, not a ball. The network resists stretching far more than bending, so the flat/non-flat
  threshold (`tau_flat`) was tuned on the fixtures — see `docs/decisions.md` 13–14 and
  `lab/SPEC_NOTES.md`. Read the 3D view as "which way will this go", not as a rendering.
* *Blocking* is a boundary condition (pins at the points, the rest relaxed in the plane), not a change in the yarn.
* *Chart*: a diagram, not a scale drawing; rounds are pushed apart for legibility.
* *Amigurumi*: surfaces of revolution only; poles come out slightly flat; yarn estimates are rules of thumb.
* *Designer*: 74 kinds of round (not every designer offers all of them); at very high symmetry orders a scalloped edge may not fit a repeat.

**Notation**: since v0.1 the notation has gained borders, colour changes, a declared shape,
multi-piece patterns with joins, working into earlier rounds, picots and single chains as targets,
and more ([`spec/notation.md`](spec/notation.md) 3.9–3.17). Still open: see
`data/corpus/NOTATION_FEEDBACK.md`. New patterns carry `notation: 2`, where `next st` after a join
starts after the join stitch, as most crocheters read it (decision 15); older files without the
line compile exactly as before.

**App navigation**: five bottom tabs (Home, Design, Pattern, Counter, Settings). Pattern is one
workspace with three views, Editor | Chart | 3D, sharing the pattern. Every older address still
works; `app/src/app/routes.test.ts` lists where each lands.

**Undecided**: the code has **no licence** yet (the corpus is CC0) — that is the owner's call
(decision 21). Until one is added, others cannot legally reuse the code.

**Stubbed**: stiffness fitting (needs load tests); stitch-level geometry from photos (experimental
lattice overlay only).

## Repository layout

```
spec/   notation, vocabulary, graph schema, physics + flatness rules, stitch_params.json, fixtures
app/    TypeScript web app (core/ is framework-free; features/ are the pages)
lab/    Python: sim, curvature, fitting, swatch analysis, notebooks, reports
data/   pattern corpus + MANIFEST.csv (provenance and licence for every file)
docs/   architecture, decisions, literature review, roadmap, review, screenshots
```
