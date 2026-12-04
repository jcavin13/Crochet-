# core/motif — the motif generator

One crochet motif worked in the round from the centre (granny square, solid square, hexagon,
triangle, pentagon, octagon, circle), every round solved to lie flat, its edge solved to join
other motifs stitch for stitch. Pure TypeScript, deterministic. The layout planner (other half of
the feature) lives in `layout/` and reads designs only through `types.ts` (the contract).

```ts
designMotif(spec, params)          → MotifDesign (+ extras: plan, flatness, symmetry, diagnostics, perSide)
planMotif(spec, params)            → the solved rounds without compiling
solveTarget / matchEdge            → re-solve the outer rounds for stitches per side / side / across
fillerFor(design)                  → small square between octagons, triangle between hexagons
partialMotif(design, 'half'|'quarter') → half-hexagon, half-square triangle, quarter square, in rows
explainLayer / fixesFor / roundWords / suggestNextLayer / suggestNextRounds
MOTIF_PRESETS, randomMotif(seed, constraints), LAYERS (the layer library)
```

## The model

A motif is **centre → shaping → polygon rounds → edge**, a stack of layers, one round each:

| stage | judged by | layers |
|---|---|---|
| centre | circle rule (spec/flatness.md) | ring of sc/hdc/dc/tr, solid round, spokes, wheel, clusters, bobbles, puffs, popcorns, petals (within one round), chain loops, starburst (2-dc then 3-dc clusters), flower petals |
| shape | polygon rule (squaring round after ≥ 2 circle rounds) | granny-start (`(3 dc, ch 2)` × n in the ring), solid-start, granny corners, graded corners (sc mid-side → tr at the corners), corner pins `(tr, ch 2, tr)`, cluster corners |
| body | polygon rule | granny clusters, solid, back-loop ridge, alternating texture (crunch), moss, filet mesh, V-stitches, shells, cluster / puff / bobble rows, lace arches |
| edge | polygon rule | plain sc/hdc/dc edge with ch-1 / ch-2 / stitch corners (joinable), granny edge, picot edge, shell edge (decorative — warned as awkward to join) |

Centre rounds are made by the doily designer's motif library (`core/generate/motifs.ts`) with
`m` repeats and written by its emitter (`*…* x11`). Cornered rounds are made by `engine.ts`
(`MotifRound`, modelled on the blanket studio's RoundSim): a corner group into every corner
entry of the round below and a *side program* along every side, written with the blanket studio's
run writer and a star repeat over identical corner+side chunks. `m` must be a multiple of the
sides (12 → 3/4/6, 16 → 4/8, 15 → 3/5, 18 → 3/6); otherwise the nearest valid `m` is used and the
warning says why.

## The solver

Every layer enumerates candidates over its free parameters (corner group `(a st, ch c, a st)` /
`k sts in corner`, chains between, group size, stitches per chain, ±1 per side, stitch height…).
`predict.ts` scores each with the closed forms of `core/flatness` — the same state handed round
to round, and a mirror of the corner detector — guided (`guidedMirror`, what judges every polygon
motif now that the text declares `shape:` / `shape-from:`, notation.md 3.11) and unguided
(`detectMirror`, the fallback when the guided detector would not accept the plan) — so a candidate
is judged by the rule that will judge the compiled motif. A circle motif declares `shape: circle`. Score: within tolerance flatness counts little (0.3 at
the edge of tolerance) so the usual stitches and classic corners win; moving a parameter off its
usual value costs its `dcost`; loose-loop and off-flat candidates rank after every flat one. The
generator then compiles the text and checks it with the real `analyzeFlatness`, `detectPolygon`
and `analyzeSymmetry`. Property test: the predictor agrees with the checker on every round.

## The edge contract

`edge.stitchesPerSide` is counted from the compiled graph (the last round's corner groups: its
chain space, or its middle stitch), and all sides are checked equal. `sideMm` is the last round's
nominal course / n (what is joined), `apothemMm` the polygon rule's stitch-top apothem,
`circumradiusMm` = apothem / cos(π/n). Added fields: `hasChainSpaces`, `spacesPerSide`,
`lastRoundText`, and for half / quarter motifs `parts` (full vs cut edges), `MotifDesign.part`,
`parentTitle`, `rounds` (per-round info), `savedAt`.

**Targets** (`solveTarget`): leave out outer body rounds or repeat the last one, and try edge
variants (corner group, ±1/±2 per side); exact stitches per side first, then flat, then side /
across. **Families**: `fillerFor` keeps the motif's edge stitch and corner chains so the sides
are the same length (tests: within 3 %).

**Half / quarter motifs** are worked in ROWS: Row 1 in a magic ring (the sides of the start
round plus a cut stitch at each end); then one row per polygon round of the whole motif with a
*cut group* at both ends — the corner's share of the side plus one stitch, worked into the
outermost stitch — so every full side gains what a side of the whole motif gains per round. The
last rows are solved so the full edges end with the parent's stitches per side.

**Colours** are part of the graph (notation.md 3.10): the `colors:` header (the blanket studio's
format) and a colour label where a colour starts (`Rnd 3 (B):`, `Row 2 (C):`); `bands[].colorKey`
is the colour each round starts in (= `colorOf` of its first node) and `yarnByColor` comes from
the graph (`estimateYarn` without `colorOfRound`). `bands[].kind` (the layer id of the round, or
of the row for half / quarter motifs, which carry `rounds` too) and `bands[].stitches`, and
`edge.parts[].angleDeg` (direction of each side's outward normal, layout convention), are set by
the generator.

## What cannot be expressed (notation v0.1)

* layered 3D petals (working into an earlier round), spike stitches;
* joining motifs (join-as-you-go, seams) — the layout planner describes joins in words;
* the centre of a half / quarter motif: rows cannot go round a ring, so a centre made of circle
  rounds is replaced by solid rows (the warnings say so); V-stitch rounds become solid rows.

## Limits (measured)

* Every polygon motif declares its shape, so the checker finds its corners in guided mode: 2-round
  polygons and 3-round granny starts are recognised (`randomMotif` offers granny starts at any
  size), a counting turning chain belongs to the corner it starts (rounds start with slip-stitch
  travel again), and V-stitch rounds may be last or repeated. Property test: 300 / 300 random
  motifs flat in every round, the predictor agreeing with the checker on every round; 2 of them (a
  plan the guided detector would not accept) fall back to the unguided detector and are judged
  as circles.
* Octagons: granny, moss, V-stitch, crunch, lace-arch and the plain / granny edges add more than
  an octagon's corner takes in one round (≈ 0.83 × the round height per corner), so on an octagon
  they offer **plain rounds** — the corner worked like the side, "corners increase every other
  round" — and the solver alternates them with corner rounds (`LayerInfo.alternate`,
  `params.corners: 'every' | 'plain'`; spec/flatness.md "Plain rounds"). Octagon property test:
  ≥ 95 % flat (158 / 162 at the time of writing).
* Rows are not judged by the flatness rule (no centre); half motifs inherit the parent's verdict.
* Performance: a motif plans and compiles in 20–150 ms; a target solve 0.1–1 s.
