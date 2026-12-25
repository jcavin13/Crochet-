# app/src/core — pure TypeScript, no React, no DOM

Runs in node (vitest) and in the browser. One directory per concern:

| Dir | Owner concern |
|---|---|
| `notation/` | lexer, parser (text → AST), printer (US/UK), diagnostics |
| `graph/` | graph types (mirror of spec/pattern.schema.json), compiler (AST → graph), validation, queries |
| `flatness/` | analytic flatness check (spec/flatness.md) |
| `sim/` | real-time spring sim + shape metric (spec/physics.md) |
| `generate/` | generative doily designer |
| `amigurumi/` | surfaces of revolution, gauge calculators |
| `village/` | houses over card forms, trees, a snowman, the snow they stand on: patterns, card cut-outs, places in space, whole villages |
| `anything/` | from an outline or a 3D model to parts, rounds, sewing up; comparison with the wish |
| `animal/` | stuffed animals: parts, sizes, where to sew each one |

Public API of each directory is its `index.ts`. UI code lives in `src/features/*` and imports only from these indexes.
