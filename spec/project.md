# Multi-piece patterns ("projects") and real joins — design, v0.1

Status: design contract for the implementation. Where this document and `notation.md` disagree
once implemented, fix one and record it in `docs/decisions.md`.

## Why

A pattern has so far been one piece worked with one yarn from start to finish. Motif blankets,
join-as-you-go, sewn seams and a border round a joined piece could only be described in words.
This design makes them part of the stitch graph, so they are compiled, counted, charted,
simulated and stepped through like everything else.

## 1. Graph (additive; a pattern without pieces is unchanged)

One graph, **global ids**. Anchors are unchanged: `{node}` / `{space}` may simply point at a node
or space of an earlier piece.

* `graph.pieces?: Piece[]` — absent means "one piece" (today's patterns, byte-identical).
  ```
  Piece { id, name, role: "piece" | "seam" | "border",
          def?: string,                 // name of the definition this is a copy of
          firstRound, lastRound, firstNode, lastNode,   // inclusive; contiguous
          place?: { x, y, rot },        // optional layout hint, mm and degrees, from the assembly
          colors?: Record<string,string> }   // colour-key remap of this copy (def key → palette key)
  ```
* `round.piece?: number` (index into `graph.pieces`).
* **Order.** Pieces appear in the order they are worked; within a piece nodes are in yarn order
  as today. Node *i* follows node *i−1* along the yarn **only if both are in the same piece**:
  every piece starts a new yarn (or a rejoined one). Consumers must not create a yarn link
  across a piece boundary.
* **Join.** A node is a *join* when at least one of its anchors is in another piece (derived;
  `isJoin(graph, id)`). A join-as-you-go slip stitch has one anchor, in the neighbour. A seam
  stitch has two anchors, one in each of the two pieces it joins (like a decrease across pieces).
* Sewn seams (whip stitch, mattress) are not crochet stitches: they are `slst` nodes with
  `tag: "sewn"` (new tag value) so counts, yarn and charts can tell them apart.
* Anchors still point backwards (to an earlier node / space, now possibly in an earlier piece).
* Limits: the compiler's node cap applies to the whole project.

## 2. Sides and corners of a piece

Joins and borders speak about **sides**. A piece with a polygon shape (declared `shape:` or
detected, `flatness.md`) has sides 1..n on its **last round**: side *k* runs from corner *k* to
corner *k+1* in working order, where corner 1 is the first corner at or after the start of the
last round. A side's targets are, in order: the first corner (its space or middle stitch), the
stitches and spaces between, the second corner. A circle has one side (the whole round). A piece
worked in rows has four sides: last row (1), row ends (2), foundation (3), row ends (4) — the
perimeter order of notation.md §3.9. Half and quarter motifs name their sides the same way; a
cut edge is a side like any other.

When side *a* of piece X is joined to side *b* of piece Y the two sides face each other, so
target *i* of one meets target *m−1−i* of the other. The sides must offer the same number of
join points for the chosen method: otherwise `E_JOIN_MISMATCH` ("side 2 of Motif 4 has 15
stitches, side 4 of Motif 3 has 17").

## 3. Notation

```
join: as you go            # default join method for `joining …` (see 4); also: sc seam, sl st seam, whip stitch, mattress

piece Square:              # a definition; its rounds follow, until the next piece / make / seam / border / assembly line
shape: square              # headers may appear inside a definition (shape, colors additions)
Rnd 1: …
Rnd 5: …

make Motif 1: Square.                                   # an instance, worked exactly as defined
make Motif 2: Square, joining side 4 to side 2 of Motif 1.
make Motif 3: Square, colours A=C B=A, joining side 4 to side 2 of Motif 2 and side 1 to side 3 of Motif 9.
make 2 Corner: Triangle.                                 # "make N name: Def" → name 1 … name N, no joins

seam: side 2 of Motif 1 to side 4 of Motif 2.            # a separate-yarn seam, using the `join:` method or `, with sc seam`
seam (B): side 3 of Motif 1 to side 1 of Motif 5, with whip stitch.

assembly: grid 3 x 4 of Square, joined as you go.        # sugar: expands to make-lines in serpentine order
assembly: grid 3 x 4 of Square; seams sc (B).            # make all, then horizontal and vertical seams
assembly: honeycomb 5 x 4 of Hexagon, joined as you go.

border (C):                # rounds worked round the assembled piece
Rnd 1: *sc in each st and sp across to corner, 3 sc in corner* x4, join. (…)
Rnd 2: …
```

* A file with no `piece` / `make` / `assembly` line is a single-piece pattern, exactly as today.
* A `piece` definition is not itself made; only `make` (or `assembly`) creates pieces. A file may
  also just list pieces as consecutive anonymous sections separated by `fasten off` + a new
  `piece Name:` — each then is made once, in order, with no `make` line needed.
* `colours A=C B=A` remaps the definition's colour keys for that copy (colourways).
* `joining side a to side b of P` applies the pattern's join-as-you-go method to the LAST round of
  the piece being made, along side *a* (rule in 4). Several joins are combined with `and`.
* **Explicit joins** for hand-written patterns: inside a round, `along side 2 of Motif 1` sets a
  cursor on that side (walking it in the facing direction), after which places may end in
  `of it` / `of Motif 1`: `ch 1, sl st in next sp of it, ch 1`. The high-level forms compile to
  exactly these.
* `border:` rounds work the assembly's **perimeter**: the free (unjoined) sides of the boundary
  pieces in order, starting from the first free side of the first piece. `corner` is an outward
  corner of the assembly's outline; `inner corner` an inward one (honeycomb edges); where two
  pieces meet along a straight edge, both pieces' corner spaces and the join are ordinary targets
  (unit `join` for the join itself: `sc in next join`). `across to corner` works as in §3.9.
* Counts, colours, `change to`, repeats and ranges work inside any piece.
* Round labels restart in each piece. Diagnostics name the piece ("Motif 3, Rnd 5, …").

## 4. Join methods (rules that expand to graph nodes)

| Method | What is made | Rule |
|---|---|---|
| `as you go` (slip-stitch JAYG) | in the new piece's last round, one `slst` per join point, anchored in the neighbour | every chain space on the joined side, corners included: of its *k* chains work ⌊k/2⌋, slip stitch into the matching space of the neighbour, then the remaining ⌈k/2⌉−1 (a ch-1 space becomes the slip stitch alone; a ch-2 corner becomes `ch 1, sl st in corner of neighbour, ch 1` minus one chain … exact arithmetic documented in the implementation). A side with no chain spaces joins after every stitch into the matching stitch top. A corner between two joined sides joins once into each neighbour. |
| `sc seam` / `sl st seam` | a `seam` piece: one `sc` / `slst` per matched pair, two anchors (one per piece), through both loops (`blo` optional) | every stitch and every chain of the side, corners included |
| `whip stitch` / `mattress` | a `seam` piece of `slst` nodes tagged `sewn`, two anchors each | as above |

Assemblies choose an order (serpentine rows for grids, strips for honeycombs) and, for seams,
long continuous seams (all horizontal, then all vertical).

## 5. What each tool does with a project

* **Validator / diagnostics**: per piece as today, plus join mismatches, unknown pieces or sides,
  a side joined twice, pieces never joined (info), border counts.
* **Counts & yarn**: per piece, per definition ("12 × Square"), per colour (through colourways),
  seams and border separately.
* **Counter**: steps through pieces in order ("Motif 5 of 12 — Square, joined on sides 1 and 4"),
  join stitches are steps ("sl st in corner space of Motif 4").
* **Flatness**: each piece by its own rule; a **join fit** check per joined side (blocked side
  lengths within tolerance, else "the seam will pucker"); the border by the border rules.
* **Chart**: each piece laid out by its own layout and placed by `place` (or by solving the
  joins); joins drawn as slip-stitch dots / seam ticks between the pieces; border round the
  outline; a "one piece" view and the whole assembly.
* **Simulation**: no yarn spring across a piece boundary; join and seam anchors are ordinary wale
  springs (short rest length for a join slip stitch, seam stitch height for seams); pieces are
  placed by `place` before relaxing; reference layouts are per piece. Identical in the app and
  lab sims, pinned by an extra reference network.
* **Scale**: above the node cap, tools compile a representative patch (e.g. the 3 × 3 corner of
  the assembly with its border) and compute totals in closed form, as the blanket studio does.

## 6. Out of scope for v0.1

Joining in the middle of a piece (only last rounds and whole sides), three-dimensional
assemblies (bags, garments, amigurumi limbs), partial-side joins, joining while working rows
other than the last, and continuous-yarn JAYG that travels between motifs without fastening off.
