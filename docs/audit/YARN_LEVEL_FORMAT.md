# Reading a stitch graph

Every file in `06_graphs/` is one pattern: `{format, version, meta, notation, graph}`.
`notation` is the written pattern (for a human; you do not need to parse it).
`graph` is what you compute on. The authoritative definition is
`spec/pattern.schema.json` in `02_spec.md`; this page is the short version.

## graph.nodes — one per stitch or chain, in yarn order

Node `i` is made immediately after node `i-1` with the same yarn (within one
piece). **The node list is therefore the path of the yarn.** Fields:

| Field | Meaning |
|---|---|
| `id` | Equals its index. |
| `type` | `ch` (chain), `slst` (slip stitch), `sc`, `hdc`, `dc`, `tr`, `dtr`, decreases such as `sc2tog`, `picot`, and others listed in `spec/stitches.json`. US terms. |
| `round` | Index into `graph.rounds`. |
| `into` | What the stitch is worked into: a list with one entry per leg. `{node: j}` = into the top of stitch `j` (optionally `part`: front or back loop, a row end, the unused loops of a chain). `{space: k}` = around chain space or ring `k`, where the stitch can slide. Empty for a plain chain. Two or more entries for a decrease or cluster. |
| `role: "tch"` | A turning chain: rises to the height of the round; not part of the round's course. |
| `countsAs` | On the top chain of a turning chain that stands in for a stitch. |
| `tag` | `cluster`, `drop`, `knot`, `roll`, `sewn`: see the schema. |

## graph.spaces — things stitches are worked *around*

`{id, kind, round, chains}`. `kind: "ring"` with no chains is a magic ring
(an adjustable loop of yarn the first round is worked into, then pulled
tight). `kind: "ring"` with chains is a ring of chains closed with a slip
stitch. `kind: "chsp"` is a chain space: the listed chain nodes form an arch,
and a later stitch worked `{space: k}` wraps the whole arch, not one chain.

## graph.rounds

`{index, label, kind, joined, turned, first, last, stitchCount}`. `kind` is
`round` (worked around) or `row` (worked back and forth). `joined`: closed
with a slip stitch into its first stitch; otherwise a spiral. `turned`: the
work was turned before this round, so it runs the other way. `first`/`last`
are node ids.

## Optional: graph.pieces, graph.shape

Multi-piece patterns (not in this package's graphs) and a declared outline.

## Worked example 1: `flat_sc_circle`

```
Rnd 1: mr, 6 sc in ring. (6)
Rnd 2: inc x6. (12)
Rnd 3: *sc, inc* x6. (18)
```

Round 1 is six `sc` nodes, each `into: [{space: 0}]` (the magic ring). Round 2
is twelve `sc`; nodes come in pairs with the same `into: [{node: j}]`, since
`inc` is two stitches in one. It is a spiral: no slip stitches, no turning
chains. This is the textbook flat disc in single crochet: six more stitches
every round.

## Worked example 2: `chain_space_motif`

```
Rnd 1: mr, ch 1, 8 sc in ring, join. (8)
Rnd 2: ch 1, sc in same st, ch 3, *sc in next st, ch 3* x7, join.
Rnd 3: sl st in next ch-3 sp, ch 1, sc in same sp, ch 5, *sc in next ch-3 sp, ch 5* x7, join.
```

Round 1: node 0 is a turning chain (`role: tch`); nodes 1 to 8 are `sc` into
space 0; node 9 is the joining `slst` into node 1. Round 2: a turning chain,
then `sc` into node 1, then three `ch` nodes with empty `into` which together
are space 1 (`chains: [12, 13, 14]`), and so on. Round 3's `sc` are
`into: [{space: k}]`: each wraps a whole ch-3 arch of round 2 and can slide
along it. That sliding, and where the yarn of the arch goes when the piece is
pinned out, is exactly what the current model cannot represent.

## What the yarn actually does (not in the graph)

The graph records topology, not geometry. For a yarn-level model you will need
the loop structure of each stitch type, which you must supply from the
standard construction (US terms): a chain is one loop pulled through the
previous loop; a slip stitch pulls a loop through the anchor and the loop on
the hook together; `sc` pulls up a loop through the anchor, then one
yarn-over through both loops; `hdc`, `dc`, `tr` add one, one and two initial
yarn-overs worked off in stages. `spec/stitches.json` gives relative sizes we
assumed; it does not give loop geometry. Please state the construction you
model for each stitch so it can be checked against a real one.

## Files beside each canonical fixture

`<name>.network.json`: the particle and spring network the current engine
builds (springs, rest lengths, kinds). `<name>.blocking.json`, where present:
the current blocked-view result. Use them to see what the present model does,
not as ground truth.
