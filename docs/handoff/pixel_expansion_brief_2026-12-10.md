# Pixel crochet expansion: brief for a fresh agent

Date: 2026-12-10. Written by the project's lead agent for an agent that has never seen this
project. Read this file first, then the reading list in section 9.

## 1. What you are being asked to do

Crochet Tools is a browser app (TypeScript, React, Vite) for writing, designing, charting and
counting crochet patterns. Everything in it rests on one representation, the **stitch graph**,
compiled from a text notation (`.cro`).

The owner wants a new family of designs: **pixel crochet**. A design is a grid of cells; each cell
has a value; the app turns the grid into a correct written pattern, a chart, and a preview.

Scope, in the owner's words: "a pixel art-style expansion. In the round and rectangular, color
and stitch vs space. Different 'cross-section' of stitches is also an excellent extension."

Your job is the heavy lifting: the design principles, the core library, the generators, original
example patterns, and a grid pattern editor. The lead agent integrates your work into the
repository afterwards, so what you hand back must be verifiable and easy to merge (section 8).

Nothing in this area exists yet beyond the pieces listed in section 4. You are not continuing a
half-built feature.

## 2. The feature in one table

Two grid shapes, three kinds of cell value.

| | **Colour** (which yarn) | **Stitch vs space** (filled or open) | **Stitch kind** ("cross-section") |
|---|---|---|---|
| **Rectangular** (rows) | Tapestry crochet in sc; corner-to-corner tiles ("graphgan") | Filet crochet: open mesh with some meshes filled | Texture or height per cell: bobble, popcorn, post stitch, front/back loop, taller or shorter stitch |
| **In the round** (rounds) | Tapestry in the round; colour by ring | Filet in the round: solid shapes on a radial mesh | The same textures on a round grid |

"Cross-section" is the owner's phrase. The lead agent reads it as the third column: the cell's
value is a stitch kind, so the picture is in relief rather than in colour. This reading is an
assumption. Say in your report if you see a better one, and design the cell-value type so that a
different reading is cheap to add.

The reference photos in `reference/` show the round column: a city skyline, a tree, a flower and
a sun, each a solid shape drawn on an open mesh and mounted in a metal hoop. They are one living
designer's finished pieces. They are there to show the technique and the standard of result.
**Do not reproduce, trace, digitise or approximate any of those designs, and do not write a
pattern "after" one.** Every design and example you produce must be your own.

## 3. Why this is hard (the parts that need real thought)

Read these before designing anything. Each is a place where an obvious approach fails.

1. **A round grid is not a rectangular grid bent into a circle.** A flat round piece must gain
   width every round (`spec/flatness.md` has the rule the app uses). So the number of cells per
   ring, or the width of each cell, has to grow with radius. Choices: keep the number of radial
   spokes fixed and lengthen the chains between them; split each sector into two at chosen rings;
   or both. Each choice changes what a "pixel" is. The skyline reference keeps spokes continuous
   and lets cells widen. The app's lace generators already use "hold the repeat count, lengthen
   the chains, re-cut once late on" (`app/src/core/generate/`), which is the same idea.
2. **Cells are not square.** A stitch's width and height differ, and differ by stitch and by
   gauge (`spec/stitch_params.json`). An image mapped cell-for-cell comes out stretched unless
   the mapping compensates. In the round the aspect ratio also changes from ring to ring.
3. **Tapestry in the round leans.** Stitches worked in a continuous direction sit slightly to
   one side of the stitch below, so vertical lines slant. Known remedies change the stitch (split
   or centre single crochet, back loop only) or the construction (turn every round). The
   principles document must cover this and the generator must offer at least one remedy.
4. **Colour work has physical limits.** The unused yarn is either carried inside the stitches or
   floated behind or cut. Each has a limit: number of colours carried per row, float length,
   number of ends to weave in. A good generator reports these and a good editor warns about them.
5. **A solid shape on a mesh needs a rule for its edge.** In filet, a filled mesh next to an
   open one shares a stitch; the count of stitches in a filled run is not simply "cells × n".
   Get the arithmetic right for runs, for the row ends, and for the round join.
6. **The round join shows.** Every joined round has a seam where the picture can jog. Decide
   where it goes (through background, not through the motif) and say how.
7. **The written pattern must be readable.** A 120-row picture is thousands of colour runs.
   Decide how rows are written so a person can follow them (run lengths, repeats where the
   picture repeats) while still compiling.
8. **Images are not designs.** Turning a photo into a grid needs colour reduction to a small
   palette, removal of single-cell noise, and a minimum feature size the technique can render.
   For a round grid it needs resampling in polar coordinates with the cell sizes from point 1.
9. **Hoop mounting.** The references end with a round worked over a metal ring. The notation has
   a padding ring only at the start of a piece (`pr`, spec 3.15). A final round worked over a
   hoop is probably not expressible today. Do not change the parser; write it up (section 7).

## 4. What already exists that you should build on

| Need | Where | Notes |
|---|---|---|
| Notation and compiler | `spec/notation.md`, `app/src/core/notation/`, `app/src/core/graph/` | Text → AST → stitch graph. The spec is the authority. |
| Colour changes | `spec/notation.md` §3.10; `colorOf`, `colorRuns`, `roundColors` in `app/src/core/graph/queries.ts` | `colors:` header, `change to B`, `Rnd 3 (B):`. Works inside repeats. |
| Corner-to-corner tiles | `app/src/core/blanket/c2c.ts`, spec §3.14 | Colour is by stripe only (diagonal, across, up). No per-tile picture yet. |
| Filet in rows | `app/src/core/edging/layers.ts` (`filetSolid`, `filetRows`), `app/src/core/blanket/stitches.ts` (`mesh`) | Three built-in motifs for edgings. No free grid. |
| Palettes | `app/src/core/blanket/colors.ts` | `PaletteColor {key, name, hex}` and six palettes. |
| Flatness rule | `spec/flatness.md`, `app/src/core/flatness/` | Version 0.4.4 is displayed. **Do not change it or its thresholds.** |
| Stitch sizes | `spec/stitch_params.json`, `app/src/core/params/` | Typical values, not measured; the owner is making swatches. |
| Symbol chart | `app/src/core/chart/` | Draws stitch symbols. A pixel design needs a grid chart as well. |
| Designers | `app/src/features/designer/`, `blanket/`, `edging/`, `motif/`, `amigurumi/` | Patterns for page structure, state, save and share. |
| Routes and page rules | `app/src/features/README.md` | How a page is registered and how it gets the current pattern. |
| Random generation | `app/src/core/generate/` and `docs/generators_v7_plan.md` | Seeded samplers and the versioning rule. |
| Saving and sharing | `app/src/app/frozen/`, `app/src/store/` | Saved designs store pattern text (section 6). |

Check each of these yourself before relying on this table; it was written from a quick survey.

## 5. Deliverables

Work in this order. Each phase must be finished and verified before the next starts. A complete,
correct phase 2 is worth more than a thin pass over all six.

### Phase 1: design principles (a document)

`docs/pixel/principles.md`. For each cell of the table in section 2: how the technique is worked,
what a cell is physically, the constraints from section 3 with numbers where you can derive them
from `spec/stitch_params.json` and `spec/flatness.md`, and what makes a design good or bad in it
(minimum line width, isolated cells, edge treatment, where the seam goes). State the round-grid
scheme you chose and the alternatives you rejected, with the reason.

Write from your own reasoning and from public-domain sources only. Mark every claim about how
real yarn behaves as unverified unless you can point to a measurement in this repository.

### Phase 2: core library

A new directory `app/src/core/pixel/`, pure TypeScript with no React and no DOM (the rule for all
of `app/src/core`). Public API through `index.ts`. At least:

- **Grid model.** Types for a rectangular grid and a round grid, and a cell value that can be a
  colour key, filled/open, or a stitch kind. Serialisable to plain JSON.
- **Writers** that turn a grid into `.cro` text that compiles with no errors on the current
  compiler:
  - rectangular colour (tapestry sc in rows);
  - rectangular filet;
  - round filet;
  - round colour;
  - corner-to-corner picture, reusing `blanket/c2c.ts`, if it fits without changing that file's
    existing output.
- **Round-grid planner.** Given rings, gauge and stitch, the cells per ring and their widths,
  such that the result passes the flatness rule by construction. Report the pass rate; do not
  tune the rule.
- **Checks** returning plain data the UI can show: colours carried per row, longest float,
  ends to weave, isolated cells, features below the minimum size, seam position.
- **Image to grid.** A pure function from an RGBA array to a grid: palette reduction, optional
  dithering (off by default), noise clean-up, aspect compensation, and polar resampling for
  round grids.
- **Grid chart.** An SVG renderer for both grid shapes (coloured or filled cells, row and round
  numbers, a marked seam, a repeat marker). This is separate from the symbol chart.
- **Stitch-kind cells** (the third column) last, and only if the first two columns are solid.

### Phase 3: generators

Seeded generators of original pixel designs for both grid shapes: geometric repeats, borders,
symmetric round designs with rotational and mirror symmetry, simple silhouettes built from
primitives. Follow the conventions in `app/src/core/generate/` (deterministic per seed within
one version; a version number that changes when output changes).

Geometry only. No religious or sacred imagery, no flags, no trademarks or characters.

### Phase 4: example patterns

At least twelve original examples spread over the table in section 2, as `.cro` files with a
full header (`title`, `terms`, `params`, `colors` where used, `source: original (written for this
app)`, `license: CC0-1.0`). Each must compile with no errors and no warnings you cannot justify,
and each must state its finished size from the stitch parameters. Include the grid JSON each was
written from.

### Phase 5: grid pattern editor

A page under `app/src/features/pixel/` following `app/src/features/README.md`:

- paint and erase cells, a palette, fill, undo and redo;
- mirror and rotational symmetry while painting, for the round grid in particular;
- resize the grid, choose technique, stitch and gauge;
- import an image (uses the phase 2 function);
- a live grid chart, the written pattern, the checks from phase 2 as plain-language warnings;
- save and "Open in…" the same way the other designers do.

It must work at a phone width of 412 px with touch, with no sideways scrolling of the page. Use
the existing UI components and CSS conventions. The app's wording rules apply: pattern text is
shown as written; the app's own words follow the US/UK setting (`app/src/core/notation/copyTerms.ts`);
no internal jargon on screen.

### Phase 6: report

`REPORT.md`, described in section 8.

## 6. Hard rules

These come from decisions already made in the project. Breaking one means the work cannot merge.

1. **The seed contract (decision 65).** Pattern text and notation compile to the same stitches
   forever. No text that compiles today may become an error or compile to a different graph.
   Saved designs, share links and curated presets store pattern text. A random seed is only
   stable within one app version.
2. **Do not change the parser, the compiler, the graph schema, the flatness rule, the
   simulation, the existing chart layout, or any existing generator's output.** If pixel work
   needs something from them, write a proposal (section 7).
3. **Never edit or regenerate anything under `data/presets/`.** `npm run presets:freeze -- --check`
   must still report 241 matching.
4. **Tests.** Never weaken, skip or delete an existing test. Add tests for everything you add.
   A test must be able to fail: say for each new test what bug it would catch.
5. **Sources and licensing.** Only your own work and public-domain material. No scraping of
   Ravelry, Pinterest, Etsy, Instagram or designers' sites. Never reconstruct a published pattern
   from memory or from a photo. The reference photos are for technique only (section 2).
6. **Your code must be yours to hand over.** No copied third-party code. No new runtime
   dependency without listing it, its licence and why it is needed; prefer none.
7. **No personal information.** No names, emails, usernames or local file paths in any file.
8. **No physics.** Do not build a simulation or change blocking behaviour.
9. **Do not edit `docs/issues.md` or `docs/decisions.md`.** Propose entries in your report.

## 7. Things to propose, not do

Put these in `docs/pixel/proposals.md`, each with the problem, the smallest change that solves
it, what it would cost under the seed contract, and what you did instead in the meantime:

- any notation extension (a compact way to write colour runs, a round worked over a hoop, a grid
  block in the header);
- any change to the graph schema;
- per-tile colour in corner-to-corner if it cannot be done without touching `c2c.ts` output;
- anything in the existing chart or flatness code that pixel designs expose as wrong.

## 8. How to hand the work back

A single zip containing:

- **new files only**, at their repository paths (`app/src/core/pixel/…`, `app/src/features/pixel/…`,
  `docs/pixel/…`, example patterns under `data/pixel/…` with a `MANIFEST.csv` row proposed for
  each);
- `CHANGES.md` listing every edit to an **existing** file as a unified diff with a one-line
  reason. Keep these to registration only (a route, a nav entry, a design-hub card);
- `REPORT.md`.

`REPORT.md` must say, per phase:

- what is done, what is partly done, what is not done and why;
- **what you ran and what you only read.** Give the commands and the counts;
- every number with how it was obtained. A number from a run that did not finish, or from a
  formula instead of the code, must be labelled as such;
- every constant you chose, its value, and whether it was derived, assumed or tuned. Nothing may
  be tuned to make a particular example pass;
- known defects, listed plainly;
- the open questions you want the owner to answer.

The last hand-off from an outside agent on this project was reviewed and mostly not adopted. The
reasons are the standard this one will be held to: its solver stopped early on almost every run,
so the reported numbers were not results; some outcomes depended on constants special-cased to the
examples; two headline figures came from a formula and a hand-drawn line, not from the model the
report described; and tests passed without testing what the report claimed. A smaller amount of
work that survives that review is the goal.

## 9. Working in the repository

`repo/` in this package is a snapshot of the source (no git history, no `node_modules`).

```
cd repo/app
npm install
npm run typecheck
npm run fixtures -- --check
npm run presets:freeze -- --check        # must print: 241 presets match
npx vitest run --shard=1/4               # the full suite is four shards; run two at a time
npm run build
npm run dev                              # the app, for the editor work
```

Record a baseline of all of these before you change anything, and run them all again at the end.

Reading list, in order:

1. `spec/notation.md` §1–3.4, §3.10 (colour), §3.14 (corner-to-corner), §3.15.
2. `app/src/core/README.md` and `app/src/features/README.md`.
3. `spec/flatness.md` (the rule for round pieces).
4. `app/src/core/blanket/c2c.ts`, `colors.ts`, `write.ts`; `app/src/core/edging/layers.ts`.
5. `app/src/core/generate/README.md` if present, and `docs/generators_v7_plan.md`.
6. `docs/decisions.md` rows 64, 65, 74, 80, 84, 85 and `docs/issues.md` (skim).
7. One existing designer end to end, core and page: the blanket designer is the closest relative.

To check that text you generate compiles, use the real compiler from `app/src/core` in a vitest
test or a `tsx` script; do not write a second parser.

## 10. Appendix: two pieces with blocking problems (optional, last)

`blocking/` holds two screenshots of the app's Blocked view and the two patterns
(`vintage-beeton-doyley-rosette-6.cro`, `vintage-beeton-doyley-star-petals-8.cro`). In both the
pinned-out drawing is tangled or lopsided while the verdict reads "blocks flat".

This is **not** part of the pixel work and you must not change the simulation. If, and only if,
phases 1 to 5 are finished, you may add a short section to your report saying what you think is
going wrong in each, from reading `app/src/core/sim/` and `spec/physics.md` §7. Known context: the
solver starts from a reference layout that puts every round on a circle, which is known to fail
for pieces with lobes or tiers; and the star's petals are worked in four overlapping tiers, so
some overlap in a flat drawing is true to the piece. Diagnosis only.
