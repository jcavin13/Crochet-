# core/generate — the round designers' generators

Pure TypeScript (no React, no DOM). The doily, mandala and oval designers write their patterns here;
the snowflake designer lives in `snowflake/`, the edging designer in `core/edging`.

## Seed contract (decision 65)

- **Pattern text is what is kept.** Saved designs, share links and the curated presets store pattern
  text; the presets are frozen in `data/presets/` (`npm run presets:freeze -- --check` verifies each
  snapshot against its recorded hash and the stitch graph it compiled to, recorded in
  `app/src/app/frozen/compiled.json`; it never re-runs a generator). A generator may therefore change.
- **A seed is deterministic within one app version only**, and the pages say so.
- A spec's `engine` level (types.ts `Engine`) selects generator fixes. Each designer has one
  "surprise me" sampler, which turns a seed into a spec; its `version` is recorded but no longer
  selects anything.

## Generators v7 (seed contract phase 2, 2026-12-10)

What new designs use: doily "surprise me" **version 7**, mandala "surprise me" **version 5**, both on
**engine 7**; edging **generator 3** ("surprise me" version 6); the oval generator. See
`docs/generators_v7_plan.md` for the measurements.

| Piece | File | What v7 does |
|---|---|---|
| Engine 7 search | `generate.ts` `planSearch7`, `realMissesOf` | every plan is judged by the displayed flatness rule (v0.4.4) on its compiled rounds; backtracking mends those rounds and keeps the mirror; no rotation-only re-plan. The closed-form predictor (`predict.ts`) still ranks a round's candidates. |
| Mirror-aware layers | `vintage/layers.ts` (`covered`, `net`), `mandala/zones.ts` (`rays`) | anchors and rays placed at every arrangement symmetric about the axes the round below keeps |
| Size budget | `size.ts` `cutToSize` | the draft is planned once; the cut whose finished radius (tail and edge planned on top) lands closest to the size wins |
| Samplers | `random.ts` `randomSpec`, `judgeDraws`; `mandala/random.ts` `randomMandala` | mirror chosen once per seed; draws ranked by rounds off flat, size within 10 %, mirror kept, distance to size |
| Edging heading | `core/edging/crosswise.ts` | `2 sc in each of next 8 row ends` (gen 3) |
| Oval header | `oval.ts` | symmetry read with the foundation chain as a line; rule v0.4.4 |

`npx tsx scripts/generator-stats.ts --designer doily|mandala|snowflake [--size cm] [--seeds a-b]`
measures mirror share, size error, flatness (v0.4.4), chart tangles and time per sample.

## Older versions

Removed in generators v7: doily "surprise me" versions 1–6, mandala versions 1–4 (and the mandala
page's four style tabs), edging versions 1–5. A saved page opens on the one sampler left; a saved
pattern keeps its text.

Kept:

- **Engine levels 0–6** in the planner. The presets, recipes, "after this vintage piece"
  reconstructions and saved designs carry them in their generator input. A preset's text is frozen in
  `data/presets/` whatever the engine does.
- **"Regenerate with the latest designer"** (`app/frozen/latest.ts`, issues G9) never reruns a saved
  design's own engine: a "surprise me" design saved with its page settings (seed, size, symmetry…)
  is drawn again by today's sampler; a doily or mandala saved with its layers only ("Re-solve its
  layers with the latest designer") keeps the layers and is solved on `LATEST_ENGINE`; an edging is
  written by the latest edging generator. Always a new copy; the saved text is never replaced.
- **`testing/fuzz.ts`**: the first doily grammar (versions 1–3) and the mandala band grammar, as test
  inputs only — the planner tests' broadest source of engine-0 designs. Not exported, not on any page.
- **`GRAMMAR`** in `random.ts`: no sampler draws from it; the layer suggestions rank with it.
- **`skipsp.specs.json`**: six specs from the removed doily v6 / mandala v4, kept as a regression
  test (round3.test.ts).
- The snowflake sampler (versions 1 and 2) and the motif and blanket samplers were not changed.
