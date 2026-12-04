# core/project — multi-piece patterns ("projects")

Pure TypeScript (no DOM). Contract: `spec/project.md` (sides §2, notation §3, join rules §4).
Everything here also works on a single-piece graph, which is one implicit piece (id 0).

## The graph (what changed for consumers)

* `graph.pieces?: Piece[]` — absent for every single-piece pattern (byte-identical to before).
  `Piece { id, name, role: 'piece' | 'seam' | 'border', def?, firstRound, lastRound, firstNode,
  lastNode, place?, colors?, shape?, joins? }`; ranges inclusive and contiguous, in working order.
* `round.piece` — index into `graph.pieces`. Round labels restart per piece ("Rnd 1" in every
  motif): show `${piece.name}, ${round.label}`.
* Ids are global. A node's anchors may point into an EARLIER piece: that node is a **join**
  (`isJoin`). A join-as-you-go slip stitch has one anchor, in the neighbour; a seam stitch (in a
  `seam` piece) has two, one in each of the two pieces; a sewn seam stitch is `slst` +
  `tag: 'sewn'`.
* `piece.joins: PieceJoin[]` — `{ piece, side, to, toSide, method, point?, toPoint?, blo?, easing? }`:
  side `side` of `piece` is joined to side `toSide` of `to`. A join-as-you-go piece lists the
  sides of its own last round it joined to earlier pieces; a seam piece lists the two sides it sews.
* `node.joinAt: 'chain' | 'stitch'` — on a join-as-you-go slip stitch: it took the place of a
  chain of its round (`pieceGraph` turns it back into that chain), or it was added after a stitch
  (`pieceGraph` drops it). Recorded by the compiler; never guess from the anchor.
* `piece.place: { x, y, rot }` — layout hint in mm, x right, **y down the page**, rot degrees
  clockwise on the page. With rot = 0, side 1 of an n-gon faces down the page and sides follow
  counter-clockwise on the page: side k's outward normal is at 90° − (k − 1)·360°/n (angles as
  `atan2(dy, dx)` with y down). Square: 1 down, 2 right, 3 up, 4 left. Flat-topped hexagon:
  1 down, 2 down-right, 3 up-right, 4 up, 5 up-left, 6 down-left. Grid / honeycomb / strip
  sugar fills it (assembly.ts); `assembly: place Motif 2 at 80,0,90` sets it explicitly.
  Absent: solve the layout from the joins.

**What every consumer must change**

* Never use `id − 1` as "the previous node along the yarn": use `yarnPrev(graph, id)` (undefined
  at a piece start). Every piece starts a new yarn — no yarn spring / course link / colour run
  across a piece boundary.
* Never assume the round before round r is r − 1 of the same piece: check `round.piece`.
* Anchors may cross pieces (joins): wale springs, chart joins, describe text must not assume
  the anchor is in the previous round of the same piece.
* Colour runs restart at every piece (`colorRuns` does this): a piece without a colour change is
  in the default yarn, not in the previous piece's last colour.
* To run any single-piece tool on one piece: `pieceGraph(graph, id)` (a standalone graph with
  local ids) and `pieceView(graph, id)` for the id maps.

## API

| function | contract |
|---|---|
| `piecesOf(graph): Piece[]` | the pieces; a single-piece graph → one implicit piece "Piece" |
| `isProject(graph): boolean` | `graph.pieces` present |
| `pieceOfNode(graph, id)`, `pieceOfRound(graph, r)`, `pieceOfAnchor(graph, a)` | piece index (0 for single-piece) |
| `yarnPrev(graph, id)` / `yarnNext(graph, id)` | neighbour along the yarn, undefined across a piece boundary |
| `isJoin(graph, id)` | some anchor of node `id` lies in another piece |
| `joinTargets(graph, id)` | the other pieces a join node works into |
| `joinsOf(graph): JoinGroup[]` | `{ a, b, nodes, seam? }` per pair of joined pieces (a < b), join nodes in working order; cached |
| `pieceRounds(graph, id)` | the piece's rounds |
| `pieceView(graph, id): PieceView` | `{ graph, nodes (local→global), spaces (local→global anchor), rounds, local (global→local) }` |
| `pieceGraph(graph, id): Graph` | the piece as a standalone single-piece graph (see below) |
| `viewAnchorToGlobal(view, a)` | map a local anchor back |
| `sidesOf(graph, id): PieceSides` | `{ shape: 'polygon'|'circle'|'rows'|'none', n, sides: Side[], angles, round, points?, name, orientation }`; cached per graph |
| `roundDirection(graph, r)` | +1 when round r is worked counter-clockwise seen from the right side (first round / row +1, each turned one flips) |
| `facing(side, own = 1): Entry[]` | the side as a piece numbered `own` way round meets it: reversed when both number their sides the same way round, as it is otherwise; facing index i meets the other side's target i |
| `seamPoints(graph, side): Anchor[]` | what a seam works into, along the side: each corner once (its space or stitch), every stitch-like target and every chain between |
| `sideWords(side)` | "15 stitches and 4 chain spaces" |
| `polygonAngle(n)` | interior angle of a regular n-gon (degrees) |
| `jaygMatch(x, nb, { easing? })` | join points of a join-as-you-go side pair, or a `JoinMismatch` |
| `jaygCount(side)` | closed form: join slip stitches one joined side makes (2 + interior spaces or stitches) |
| `seamCount(graph, side)` / `seamPairs(graph, a, b, { easing? })` | seam stitches of a side (2 + interior stitches + interior chains; `seamCountOf`) / the matched anchor pairs |
| `easeMap(n, m)`, `easingAllowed(a, b)` | the `easing` rule (≤ 10 %) |
| `joinItems(...)`, `buildPlan(def, joins)` | the explicit join items / compiler join plan (used by compile.ts) |
| `seamStitch(method, blo?)` | node type / tag / loop of a seam stitch |
| `mismatchMessage(mm, x, nb, def?)` | the E_JOIN_MISMATCH text |
| `expandAssembly(ast, n, geometry)` | grid / honeycomb / strip → make + seam lines + places (from the blocked geometry) |
| `blockedGeometry(g, params, n)` (geometry.ts) | `{ n, side, apothem, circumradius }` of a single-piece graph's last round (the flatness module's apothem) |
| `solvePlacements(input)` (layout.ts) | THE placement solver (chart, symmetry, `W_JOIN_LOOP`): pieces placed from their joins / places, faces tried, loops and place disagreements reported; `regularPolygonGeo`, `circleGeo`, `placeOnSide`, `placeOnPoint`, `SEAM_GAP` |
| `assemblyPerimeter(graph): Perimeter` | `{ entries, vertices, sides, problems }`: the outline a border round works (corners, inner corners, joins) |
| `joinedSides(graph)` | "piece:side" → the side it is joined to |
| `compileProject(ast, opts)` | the project compiler (called by `graph.compile` when `ast.project` is set) |
| `describeJoin(graph, id, terms?)` | "sl st in corner space of Motif 4", "sc (sc seam): Motif 1 side 2 + Motif 2 side 4 (3 of 15)" |
| `pieceHeader(graph, id)` | "Motif 5 (5 of 12) — Square, joined on sides 1 and 4 (to …)" |
| `pieceSummary(graph)` | per piece: stitches, nodes, rounds, joins in words, join nodes, sameAs |
| `roundProgressLabel(graph, r)` | "Motif 3 of 9 · Rnd 2 of 5" (single piece: "Rnd 2 of 47") |
| `sameAsOf(graph, id)` | the first earlier copy of the same definition and colourway |

Also: `describeNode` (core/graph) describes join nodes; `analyzeFlatness` (core/flatness) returns
`pieces`, `joinFit`, `border` for a project; `estimateYarn` (core/yarn) returns `byPiece`, `byDef`,
`seams`, `border`; `buildSteps` (core/counter) returns `pieces` and marks join steps (`step.join`).

## Walking pieces and joins

```ts
for (const P of piecesOf(g)) {
  if (P.role !== 'piece') continue;              // seams and the border work into other pieces
  const local = pieceGraph(g, P.id);              // chart / sim / symmetry one piece
  const S = sidesOf(g, P.id);                     // its sides (global ids)
  for (const j of P.joins ?? []) { /* side j.side of P meets side j.toSide of piece j.to */ }
}
for (const J of joinsOf(g)) { /* J.nodes: the stitches that hold pieces J.a and J.b together */ }
```

## pieceGraph

A piece cut out of the project, ids local. Anchors into other pieces are dropped. A join node
(worked only into other pieces) that took the place of a chain (`joinAt: 'chain'`) becomes a plain
chain again; one added after a stitch (`joinAt: 'stitch'` — a solid side, or a stitch corner even
when it works into the neighbour's corner space) is dropped. (Graphs without `joinAt`: the old
guess — into a space or next to a chain of its round → chain.) The joined round's chain spaces are rebuilt as maximal chain runs, so a
joined granny square's last round reads exactly as its definition. Seam pieces become a row of
chains. `graph.shape` is the piece's declared shape (half / quarter motifs: none).

## Sides (sides.ts)

Orientation: rounds number their sides counter-clockwise seen from the right side (+1, unless
the last round is turned); rows along the perimeter, against the last row: clockwise (−1) when
the last row is a right-side row. Joined sides pair i ↔ m − 1 − i when the two pieces number
their sides the same way round, i ↔ i otherwise (`facing`).

Polygons: corners of the last round from the declared / detected polygon (guided detection);
a last round without corner groups (a plain sc edge) carries the corners up from the round
below. Corner target = the chain space inside the corner group (middle one), else its middle
stitch. Side k runs corner k → corner k+1, both included; corner 1 is the first at or after the
start of the last round. Circles: one side, 12 touch points (every 30°, point 1 at the start of
the last round). Rows: perimeter of notation.md 3.9 (top turned, row ends, foundation, row ends),
corners at the ends of top and bottom; half / quarter motifs (`shape: half hexagon`) add the
vertices between their full sides (n/2 − 1 for a half n-gon, none for a quarter square: the last
row's corner groups away from its cut ends, else carried up from the row below), their full sides
are `kind: 'full'`, their cut edge (row ends) `kind: 'cut'` — a quarter square: 1 full + 2 cut.
Join as you go works along any side on the last row (`top` / `full`); cut, row-end and
foundation sides take a seam.

## Limits (v0.1)

Joins only on whole sides of the last round; no partial-side joins (brick layouts), no joining
rows other than the last, no continuous-yarn JAYG, no 3D assemblies, borders round straight-sided
pieces only (not circles). Sides of a piece whose last round was already joined are read from its
`pieceGraph`; a dropped solid-side join leaves that side as the definition had it.
