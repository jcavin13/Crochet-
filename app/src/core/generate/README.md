# core/generate — the round designers' generators

Pure TypeScript (no React, no DOM). The doily, mandala and oval designers write their patterns here;
the snowflake designer lives in `snowflake/`, the edging designer in `core/edging`.

## Seed contract (decision 65)

- **Pattern text is what is kept.** Saved designs, share links and the curated presets store pattern
  text; the presets are frozen in `data/presets/` (`npm run presets:freeze -- --check` verifies each
  snapshot against its recorded hash and the stitch graph it compiled to, recorded in
  `app/src/app/frozen/compiled.json`; it never re-runs a generator). A generator may therefore change.
- **A seed is deterministic within one app version only**, and the pages say so.
- A spec's `engine` level (types.ts `Engine`) selects generator fixes; the samplers' `version`
  selects how a seed becomes a spec.

## Generators v7 (seed contract phase 2, 2026-12-10)

What new designs use: doily "surprise me" **version 7**, mandala "surprise me" **version 5**, both on
**engine 7**; edging **generator 3** ("surprise me" version 6); the oval generator. See
`docs/generators_v7_plan.md` for the measurements.

| Piece | File | What v7 does |
|---|---|---|
| Engine 7 search | `generate.ts` `planSearch7`, `realMissesOf` | every plan is judged by the displayed flatness rule (v0.4.4) on its compiled rounds; backtracking mends those rounds and keeps the mirror; no rotation-only re-plan. The closed-form predictor (`predict.ts`) still ranks a round's candidates. |
| Mirror-aware layers | `vintage/layers.ts` (`covered`, `net`), `mandala/zones.ts` (`rays`) | anchors and rays placed at every arrangement symmetric about the axes the round below keeps |
| Size budget | `size.ts` `cutToSize` | the draft is planned once; the cut whose finished radius (tail and edge planned on top) lands closest to the size wins |
| Samplers | `random.ts` `randomSpecV7`, `judgeDraws`; `mandala/random.ts` `randomMandalaV5` | mirror chosen once per seed; draws ranked by rounds off flat, size within 10 %, mirror kept, distance to size |
| Edging heading | `core/edging/crosswise.ts` | `2 sc in each of next 8 row ends` (gen 3) |
| Oval header | `oval.ts` | symmetry read with the foundation chain as a line; rule v0.4.4 |

`npx tsx scripts/generator-stats.ts --designer doily|mandala --version N [--size cm] [--seeds a-b]`
measures mirror share, size error, flatness (v0.4.4), chart tangles and time per sample.

## Older versions (still in the code)

Doily random versions 1–6, mandala random versions 1–4, edging random versions 1–5 and engine
levels 0–6 are still present: saved working state that names them still draws with them. Removing
them (phase 2, part B) is listed as remaining work in `docs/generators_v7_plan.md`.
