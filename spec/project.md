# Multi-piece patterns ("projects") and real joins — design, v0.1

Status: implemented (v0.1, core: graph, notation, compiler, joins, counts, yarn, counter, flatness).
Chart, simulators and planner support follow. Previously: design contract for the implementation. Where this document and `notation.md` disagree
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
          firstRound, lastRound, firstNode, lastNode,   // inclusive; contiguous (firstNode = lastNode = -1: no nodes)
          place?: { x, y, rot },        // layout hint: mm, x right, y DOWN the page; rot degrees clockwise on the page
          colors?: Record<string,string>,  // colour-key remap of this copy (def key → palette key)
          shape?: { n, rect?, from?, part? },  // the definition's declared outline (from: global round index; part: half / quarter)
          joins?: PieceJoin[],          // the side pairs this piece joins (below)
          worksInto?: { piece, round }[] }  // rounds of earlier pieces its stitches are worked into (round: global index; notation.md 3.13)
  // graph.sewing? (absent unless the text has a sew / hold / eyes on … line): 3.y below
  PieceJoin { piece, side, to, toSide, method, point?, toPoint?, pointAt?, toPointAt?, blo?, easing?, at?, index?, toIndex? }
            // side `side` of piece `piece` is joined to side `toSide` of piece `to`; method:
            // "as you go" | "sc seam" | "sl st seam" | "whip stitch" | "mattress"
  ```
  `joins` was added during implementation (decision): the planner, chart and counter need the
  joined side pairs, and deriving them from anchors needs the side analysis. A join-as-you-go
  piece lists the sides of its own last round it joined to earlier pieces; a seam piece lists the
  two sides it sews; hand-written explicit joins are recognised after compiling (the sides the
  join stitches sit on).
* `round.piece?: number` (index into `graph.pieces`).
* **Order.** Pieces appear in the order they are worked; within a piece nodes are in yarn order
  as today. Node *i* follows node *i−1* along the yarn **only if both are in the same piece**:
  every piece starts a new yarn (or a rejoined one), in the default colour unless it changes.
  Consumers must not create a yarn link across a piece boundary (`yarnPrev`).
* **Join.** A node is a *join* when at least one of its anchors is in another piece (derived;
  `isJoin(graph, id)`). A join-as-you-go slip stitch has one anchor, in the neighbour. A seam
  stitch has two anchors, one in each of the two pieces it joins (like a decrease across pieces).
* `node.joinAt?: "chain" | "stitch"` (additive; only on join-as-you-go slip stitches): what the
  slip stitch did to its own round, recorded by the compiler — `chain`: it took the place of a
  chain (the join plan replaced that chain; `pieceGraph` turns it back into that chain); `stitch`:
  it was added right after a stitch (a solid side, a stitch corner — even when it works into the
  neighbour's corner SPACE; `pieceGraph` drops it). Hand-written joins (`… of it`, no plan) are
  marked by the usual granny practice: into a space or next to a chain of its round → `chain`, else
  `stitch`. Graphs without the field are read by that same guess.
* Sewn seams (whip stitch, mattress) are not crochet stitches: they are `slst` nodes with
  `tag: "sewn"` (new tag value) so counts, yarn and charts can tell them apart.
* Anchors still point backwards (to an earlier node / space, now possibly in an earlier piece).
* The validator checks: piece ranges contiguous and in order, `round.piece` agrees (`G_PIECE`); a
  seam stitch has anchors in exactly two other pieces, joins work into earlier motifs (`G_JOIN`,
  `G_ANCHOR_FORWARD`); no round rule for join anchors.
* Limits: the compiler's node cap (50 000) applies to the whole project; past it the message
  suggests a representative patch.

## 2. Sides and corners of a piece

Joins and borders speak about **sides**. A piece with a polygon shape (declared `shape:` or
detected, `flatness.md`) has sides 1..n on its **last round**: side *k* runs from corner *k* to
corner *k+1* in working order, where corner 1 is the first corner at or after the start of the
last round. A side's targets are, in order: the first corner, the stitches and spaces between,
the second corner — so a corner belongs to the two sides that meet there. A corner target is the
chain space inside the corner group (the middle one if several), else its middle stitch (the
later of two) — the rule of border corners (notation.md 3.9). A corner that is a bare chain arc
between two sides (an *arc corner*, guided detection, flatness.md "Declared shape": "dc in next 3
sts, ch 5", "ch 8, miss one mesh") has the arc itself as its corner target; the stitches either
side of it are the last / first targets of the two sides that meet there. A last round without
corner groups (a plain sc edge round) carries the corners up from the round below: its corner is
what it worked into the corner below. A piece's declared `shape:` is what its sides are read
from — in a project exactly as in a single-piece file; if the stitches do not bear it out, the
definition gets `W_SHAPE` (notation.md 3.11) rather than silently becoming a circle.

A circle has one side (the whole round) and **12 touch points**, every 30°: point *k* is the
target at index round((k−1)·m/12) of its last round (*m* targets), point 1 at its start; joins
between circles name points (`joining point 7 to point 1 of Circle 1`).

A piece worked in rows has the perimeter of notation.md §3.9 — last row (turned), row ends,
foundation, row ends — with corners at the two ends of the top and of the bottom: a rectangle has
four sides, last row (1), row ends (2), foundation (3), row ends (4). Half and quarter motifs
(`shape: half hexagon`, `half square`, `half octagon`, `quarter square`, worked in rows from a
ring) also have the vertices between their full sides as corners — a half n-gon n/2 − 1 of them, a
quarter square none: the last row's corner groups away from its two cut ends (more than wanted:
those nearest the even split), else carried up from the nearest row below that has them (a plain
sc edge row: what it worked into the corner target below) — and their cut edge (the row ends,
meeting at the ring) is a side like any other: a half n-gon has n/2 full sides + 1 cut side, a
quarter square 1 full side + 2 cut sides (the cut edge turns at the ring).

**Orientation.** Which way round a piece numbers its sides, seen from its right side
(`PieceSides.orientation`, `Side.orientation`): a piece worked in rounds numbers them in its last
round's working order — counter-clockwise (+1), unless that round is turned (a wrong-side round:
−1). A piece worked in rows numbers them along its perimeter, which runs across the top AGAINST the
last row (as the next row would): clockwise (−1) when the last row is a right-side row, +1 when it
is a wrong-side row. Rows and rounds are right-side from the first one on; each turned round / row
flips it (`roundDirection`). A side that runs against its round's working order (the top of a
piece in rows) is flagged `against`: its chain spaces' chains are listed along the side reversed. Interior angles (for borders): regular n-gon 180(n−2)/n; rectangle 90°; a half
n-gon's vertices along the top as the n-gon's, its cut ends half of that; a quarter square 45°,
45°, 90° at the ring.

When side *a* of piece X is joined to side *b* of piece Y the two sides face each other, both
pieces right side up: when X and Y number their sides the same way round, target *i* of one meets
target *m−1−i* of the other (`facing(b, X's orientation)` lists side *b* reversed); when they
number them opposite ways round (a half motif whose last row is a right-side row against a motif
in rounds) the two sides run the same way along the shared edge and target *i* meets target *i*
(`facing` lists side *b* as it is). `jaygMatch`, `seamPairs`, the explicit `along side b of P`
facing list and the join plan all use it. The sides must offer the same number of join
points for the chosen method (§4): otherwise `E_JOIN_MISMATCH` ("side 2 of Motif 4 (Square) has
15 stitches, side 4 of Motif 3 has 17 — …; re-solve Square to 17 stitches per side, or add
", easing" …").

## 3. Notation (as implemented)

```
title: Motif blanket
colors: A Cream #f2ead8; B Sage #a3b18a; C Clay #c97b5a
join: as you go            # default method (as you go | sc seam | sl st seam | whip stitch | mattress); seams default to sc seam

piece Square:              # a definition; its headers and rounds follow, until the next project line
shape: square              # piece headers: shape (also half hexagon / half square / half octagon / quarter square),
Rnd 1 (A): …               #   shape-from, colors (palette additions), notes
Rnd 5: …

make Motif 1: Square.                                   # an instance, worked exactly as defined
make Motif 2: Square, joining side 4 to side 2 of Motif 1.
make Motif 3: Square, colours A=C B=A, joining side 4 to side 2 of Motif 2 and side 1 to side 3 of Motif 9.
make 2 Corner: Triangle.                                 # "make N name: Def" → name 1 … name N, no joins
make Motif 4: Square, joining side 4 to side 2 of Motif 3, easing.   # ≤ 10 % difference eased in
make Circle 2: Circle, joining point 7 to point 1 of Circle 1.

seam: side 2 of Motif 1 to side 4 of Motif 2.            # a separate-yarn seam, method: `join:` header (unless as you go) else sc seam
seam (B): side 3 of Motif 1 to side 1 of Motif 5, with whip stitch.
seam: side 1 of A to side 3 of B, with sl st seam, blo, easing.

assembly: grid 3 x 4 of Square, joined as you go.        # sugar: expands to make lines (below)
assembly: grid 3 x 4 of Square as Block; seams sc (B).   # make all ("Block 1" …), then horizontal, then vertical seams
assembly: honeycomb 5 x 4 of Hexagon, joined as you go.
assembly: strip 6 of Square, joined as you go.
assembly: place Motif 1 at 0,0; Motif 2 at 76.5,0; Motif 3 at 0,76.5,90.   # layout hints, mm (y down), degrees

border (C):                # rounds worked round the assembled piece
Rnd 1: *3 sc in corner, sc in each st and sp across to corner* x4, join. (112)
Rnd 2: ch 1, sc in same st, *3 sc in corner, sc in each st across to corner* x4, join. (120)
```

* A file with no `piece` / `make` / `seam` / `assembly` / `border` line is a single-piece
  pattern, exactly as today (byte-identical graphs). Project lines are recognised at the start of
  a line, before headers: `piece Name:` (nothing after the colon), `make …:`, `seam[ (K)]:`,
  `assembly:`, `border[ (K)]:` (nothing after the colon). Make / seam / assembly lines may wrap
  onto continuation lines. In those lines articles are kept (a piece may be called `A`).
* A `piece` definition is not itself made; only `make` (or `assembly`) creates pieces. A file
  with **no** make / assembly line makes every definition once, in order, named after it (the
  hand-written form: `piece Motif 1:` … `piece Motif 2:` …). Rounds before the first `piece` /
  `border` line of a project are `E_SYNTAX`.
* `colours A=C B=A` (also `colors`) remaps the definition's colour keys for that copy.
* `joining side a to side b of P` applies join-as-you-go to the LAST round of the piece being
  made, along its side *a* into side *b* of P (rule in 4). Several joins are combined with `and`;
  `, easing` applies to all of them. Pieces worked in rows join as they go along every side that
  lies on their last row (a rectangle's side 1, a half n-gon's full sides 1 … n/2, a quarter's
  side 1); their row-end, foundation and cut sides take a seam (`E_SYNTAX` naming the sides that can
  join as you go and the `seam:` line to write).
* **Explicit joins** for hand-written patterns: inside a round, `along side 2 of Motif 1` (or
  `along point 3 of Circle 1`) sets the join cursor on that side, in facing order (the facing
  list: the neighbour's side reversed, so its first entry meets the new piece's side's first
  corner). Places may then end in `of it` / `of Motif 1`:
  `next <unit>` (walks the list), `each <unit>`, `first <unit>`, `last <unit>`, `Nth <unit>`
  (`3rd sp of it`: the 3rd space along the side), `same <unit>`; units `st`, `sp` (`ch-sp`),
  `row end`, `corner` (the side's two ends). `ch 1, sl st in first corner of it, …`. The
  high-level `joining …` compiles **through the same code path**: the compiler replaces the
  definition's chains / adds after its stitches exactly the items `along side b of P, sl st in
  <Nth unit | first corner | last corner> of it` (ordinals rather than `next`, because a joined
  side may wrap round the start of the round), so a hand-written round and the `joining …` form
  give identical stitches (tested). Without pieces, `along` is `E_NO_ASSEMBLY`.
* `border:` rounds work the assembly's **perimeter** (§5 of core/project/README, perimeter.ts):
  the free (unjoined) sides of the pieces in order, starting from the first free side of the
  first piece. At each vertex the pieces' interior angles are added: under 180° an outward
  `corner`, 180° a straight junction, over 180° an `inner corner` (honeycomb edges). Where the
  walk crosses from one piece to the next, both pieces' corner targets are ordinary targets and
  the stitch joining them is a `join` target between them (`sc in next join`); at an outward /
  inward corner made by two pieces that join target is the corner. `across to corner` stops at
  the next corner of either kind (§3.9); `st and sp` (`sc in each st and sp across to corner`)
  is any target. Later border rounds keep their corners as in §3.9 (inner corners stay inner).
  A border needs straight-sided pieces (`E_NO_ASSEMBLY` for circles, or with no pieces). The walk
  starts with the first free side that follows another free side of the same piece (so the round
  starts and ends at an outward corner, never at a join), else the first free side.
* **Decreases over an inner corner**: `sc2tog over inner corner` / `sc3tog over inner corner`
  (any `Ntog`) take their legs on either side of it: 3tog the last target of the side before, the
  inner corner itself (the join), the first target after; 2tog the last before and the first after
  (the join skipped); more legs: more targets after it. The `… across to corner` worked right
  before the decrease stops one target short, leaving that last target for it. A corner nothing is
  worked into (2tog) is carried to the next round by the decrease (`cornerTargets`).
* Counts, colours, `change to`, repeats and ranges work inside any piece. A copy's last round
  changed by join-as-you-go is not re-checked against chain-space counts (`(4 ch-2 sps)`), only
  stitches: the definition was checked on its own.
* Round labels restart in each piece. Diagnostics name the piece ("Motif 3, Rnd 5: …", and
  `diagnostic.piece`); an error inside a definition is reported once, for the definition
  ("Square, Rnd 3: …"), not once per copy.
* Diagnostics: `E_JOIN_MISMATCH` (both counts + a fix), `E_UNKNOWN_PIECE` (no such piece or
  definition, with the list), `E_UNKNOWN_SIDE` (side number out of range; a circle joined by
  sides; `of it` before `along`), `E_SIDE_JOINED_TWICE`, `E_JOIN_ORDER` (joining a piece made
  later), `W_PIECE_UNJOINED` (warning; info when nothing in the file is joined, or when pieces only grow out of one another and no line joins, seams or sews any), `W_JOIN_LOOP`
  (warning, when some piece has no `place`: the pieces placed from their joins by core/project's
  placement solver — regular polygons at their blocked size, circles at their last round's radius;
  pieces in rows are left out — and a join that did not place a piece does not hold: "the joins of
  Circle 2, Circle 1 and Circle 3 form a loop that cannot close …", naming the pieces of the loop),
  `E_NO_ASSEMBLY`
  (border without pieces / round circles / an outline that does not close; `along` in a
  single-piece file), `E_SYNTAX` for malformed project lines and the node cap.

**Assembly sugar.** Side directions: with rot = 0, side 1 faces down the page and sides follow
counter-clockwise on the page (side k of an n-gon faces 90° − (k−1)·360°/n, y down). `grid C x R`:
columns left to right, rows bottom to top, made in serpentine order (row 0 left→right, row 1
right→left…); join as you go: each motif joins its left / right neighbour already made (side 4 to
side 2 / side 2 to side 4) and the one below (side 1 to side 3); seams: all motifs, then the
horizontal seams (bottom up, side 3 of the lower to side 1 of the upper), then the vertical ones
(side 2 of the left to side 4 of the right). `honeycomb C x R` (flat-topped hexagons, odd columns
half a hexagon higher): row by row, left to right, each joining every neighbour already made
(below 1↔4, lower left 6↔3, upper left 5↔2, lower right 2↔5). `strip N`: each joins side 2 + n/2
to the previous one's side 2. Names `Motif 1…` (or `as Block`). Places from the definition's
**blocked geometry** (core/project `blockedGeometry`: the flatness module's apothem *a* of its
last round, side 2·a·tan(π/n), circumradius R = a / cos(π/n)), so joined sides coincide: grid
x = c·2a, y = (R−1−r)·2a; honeycomb x = 1.5·c·R, y = (R−1−r)·2a − (c odd ? a : 0); strip: 2a
along side 2's normal. (Fallback without a polygon apothem: the side length from the stitch
widths.)

**The general form the layout planner emits** (any tiling): one `piece` definition per motif
design (half / quarter motifs as row pieces), one `make` line per slot — name, definition,
colourway (`colours …`), and, for join-as-you-go, the sides joined to slots made earlier — or
`seam:` lines for sewn / crocheted seams, plus one `assembly: place …` line with every slot's
`x,y,rot`. The sugar above expands to exactly that.

### 3.x Working into a round of another piece (2026-12-08)

A piece can be worked straight into a round of a piece made before it, with its own yarn:

```
piece Body:
Rnd 3: sc in each st around. (12)
Rnd 4: sc in blo of each st around. (12)      # leaves the front loops of Rnd 3 free
…
piece Skirt:
Rnd 1: sc in flo of each st of Rnd 3 of Body. (12)
Rnd 2: 2 sc in each st around. (24)
make Body: Body.
make Skirt: Skirt.
```

`of Rnd N of <piece>` names round N of the piece made as `<piece>` (notation.md 3.13: own cursor,
the round's working order, any place and loop). It is not a side join: no `joining …` clause, no
join plan; the definition is compiled for each piece made from it. In the graph each stitch of the
new piece worked this way has the other piece's node as its anchor (the attachment, stitch by
stitch), and the piece lists `worksInto: [{ piece, round }]`. A reader that places or simulates
pieces can take the anchors as seams of zero width: the chart can draw the new piece's first round
on the named round's loops; the simulation can tie each anchored stitch to the stitch it names, as
it does for any stitch worked into an earlier round. A piece attached this way is not
`W_PIECE_UNJOINED`. The placement solver (layout.ts) ignores it (pieces worked into each other are
one object, not tiles side by side).

Two pieces held **back to back** — the halves of a ball, the second joined to the first in its last
round — meet each other's rounds backwards. There the second piece says `corresponding` for `next`:

```
piece Second half:
…
Rnd 4: …, sc in same sp, ch 3, sl st in corresponding ch-7 sp of Rnd 4 of First half, ch 3, *sc in next
  ch-1 sp, ch 3, sl st in corresponding ch-7 sp of Rnd 4 of First half, ch 3* x7, join, fasten off.
```

The first one goes into the first ch-7 sp of that round, each further one into the ch-7 sp before it
(notation.md 3.13). Everything else in this section holds for it as for `next`.

These stitches are not joins (audit 2, 2026-12-08): they get no `node.joinAt` (that field is only
on join-as-you-go slip stitches, 1), no side join (`as you go`) is derived from them even when the
named round is the other piece's last, and the piece view (`pieceGraph`) keeps them as the piece's
own first-round stitches: their anchors lie outside the view, so there `into` is empty and the node
says what it hangs on, `external: { piece, round }` (global indices, as in `worksInto`).
`validateGraph` accepts an unanchored stitch exactly when it carries `external`, and only in a
graph without `pieces` (a view); `external` on an anchored node, a chain or a picot is
`G_ANCHOR_COUNT`. A whole-project graph never has it. Such a definition is still compiled
per piece, but it does not count as one that "writes its own joins": made with `joining …` it is
`E_SYNTAX` saying it is worked into another piece and has no finished shape to join as you go (write
its joins out with `along side … of …`). `validateGraph` checks that each `worksInto` entry names a
piece made before it and a round of that piece (`G_PIECE`).

### 3.y Sewing pieces on: stuffed animals (2026-12-24)

Finished pieces worked in rounds are sewn together into one object. Every piece that is sewn on has one line; the piece the
others are sewn to is held:

```
hold Body: Rnd 1 at the bottom, st 28 of Rnd 11 at the front.
sew Head to Body: edge to edge, st 34 of Rnd 14 at the front.
sew Muzzle to Head: over Rnds 14-21, centred on st 32 of Rnd 17, st 8 of Rnd 3 at the top.
sew Left ear to Head: flat, from st 15 of Rnd 3 to st 41 of Rnd 9, cupped, pointing up.
sew Left arm to Body: edge shut, from st 14 of Rnd 22 to st 9 of Rnd 20, pointing down and forwards.
sew Belly to Body: laid flat, centred between sts 28 and 29 of Rnd 12.
eyes on Head: 10 mm, between Rnds 13 and 14, either side of sts 28-36.
nose on Muzzle: in K, filled, from st 5 of Rnd 2 to st 9 of Rnd 2 to st 1 of Rnd 1.
mouth on Muzzle: in K, from st 1 of Rnd 1 to st 1 of Rnd 3 and from st 5 of Rnd 4 to st 1 of Rnd 3 to st 17 of Rnd 4.
```

* **They make no stitch.** Counts, chart, 2D layout and the free, blocked and table states are those of the pieces alone.
  `graph.sewing` carries the lines, resolved: `{ hold?, parts, details }` (`types.ts`, `pattern.schema.json`).
* **A place** is a stitch top: `st 12 of Rnd 7` counts the stitches of that round from its start. `between sts 12 and 13` is the
  gap (12.5 in the graph); `between sts 36 and 1` the one where a round of 36 begins.
* **How the edge is sewn.** `over Rnds a-b, centred on …`: the open last round is spread on the other piece as a ring. `flat`:
  the piece is pressed flat, both layers, and its last round sewn shut along the line between two places. `edge shut`: the same
  edge on a piece that is stuffed. `edge to edge`: last round to last round (a neck). `all round Rnd n`: round a whole round.
  `laid flat`: a flat piece lies on the other one and is sewn round its edge. `cupped`: the two ends lie nearer together
  than the edge is wide, so it curves open to the front.
* **Which way it points.** Without `pointing`, straight out. `up`, `down`, `forwards`, `backwards` are those of the object as it is
  held; `out` is level, away from the piece it is sewn to. Two words are halfway between.
* **Held.** `hold` says where Rnd 1 of the piece lies and which stitch faces the front (or the top); without it, Rnd 1 is at the bottom
  and the start of the rounds at the back. `st 34 of Rnd 14 at the front` on a `sew` line turns the piece that is sewn on.
  Left and right in a name are only names.
* **Eyes and embroidery.** `eyes`: safety eyes of that size, or dots `stitched in K`. A line between two or three places runs straight, one through four or more is a curve;
  `filled` is satin stitch from the first edge to the rest of the outline. Counts and yarn leave them out.
* **Order.** Lines may stand in any order after the pieces they name are defined; they are read once all pieces are made. Which piece hangs on
  which decides the order in space, not the order of the lines.
* **Every such line was an error before** (2026-12-24): the words before the colon have a space between them, so no line is a header
  (`sew:` alone still is one, an unknown one), and a colon is nothing a round, a make line or a seam line can go on with.
  23 080 texts with such a line put into them were all errors for the compiler before, and the compiled form of 1345 built-in texts is unchanged
  (`docs/audit/2026-12-24-animals/`).
* **US and UK terms**: the lines name no stitch, so they read the same in both.
* **Chart**: the pieces are set out in rows, each as wide as its whole drawing; the closing half of a part that gets narrower is drawn next to it. They have no place on the page, so there
  is no arrangement to judge, and near-repeats in a part (an ear is worked in two halves) are not reported.
* **Yarn**: whip stitch, 3 × the length of every edge that is sewn (`estimateYarn` → `seams`). **Counter**: a piece says what it is sewn to, and
  after the last stitch the sewing lines are listed.
* **Diagnostics.** `E_SEW_PLACE`: a round or stitch the piece does not have, the middle outside the rounds named, a piece sewn twice, to itself or
  in a ring, `hold` for a piece that is itself sewn on. `W_SEW_FIT`: the edge and the place it is sewn to differ (a ring by more
  than about half of its width, a shut edge by more than a fifth and more than a stitch, `edge to edge` by more than a quarter of the
  stitches); the message gives both sizes. `W_SEW_OVERLAP`: two parts sewn to the same place. The sizes are those of a rough form (`core/project/sewing.ts`): every round a
  circle as wide as its count, turned to lie over the stitches it is worked into.
* **Limits**: only pieces worked in rounds are placed in 3D; one edge per piece; nothing is sewn between two other parts. The app's own animals:
  `core/animal`.

## 4. Join methods (rules that expand to graph nodes)

| Method | What is made | Rule |
|---|---|---|
| `as you go` (slip-stitch JAYG) | in the new piece's last round, `slst` join stitches anchored in the neighbour | join points: both corners always; then, if the side has chain spaces between its corners, each of those spaces (j-th ↔ j-th in facing order), else each stitch between the corners (j-th ↔ j-th). A **chain space** of *k* chains with *j* joins (j = 2 only at a corner between two joined sides; the side that ends there joins first): the *j* slip stitches take the place of min(j, k) chains; of the c = k − min(j, k) chains left, ⌈c/2⌉ are worked before them and ⌊c/2⌋ after. ch-1 → `sl st`; ch-2 → `ch 1, sl st`; ch-3 → `ch 1, sl st, ch 1`; ch-5 → `ch 2, sl st, ch 2`; a ch-2 corner between two joined sides → `sl st, sl st`. A **stitch** join point (solid side, stitch corner): a slip stitch right after it. Each slip stitch works into the neighbour's matching target — its space (or, if an earlier join split it, the part before that join's slip stitch; a space made only of a join slip stitch: that slip stitch, "into the existing join"), or its stitch top. Per joined side: 2 + (interior spaces or interior stitches) join stitches (`jaygCount`); the last round's stitch count is unchanged and its chains drop by Σ min(j, k) over its joined spaces. |
| `sc seam` / `sl st seam` | a `seam` piece: one row ("Seam") of one `sc` / `slst` per matched pair, two anchors (one per piece), through both loops (`blo` optional) | **each corner is ONE join point**, whatever it is made of — one seam stitch into the corner space (or what a join left of it), or into the corner stitch — then every stitch and every chain between the corners; point i of side a ↔ point i of side b's facing list. So a stitch corner meets a ch-2 corner one for one (crocheters work one seam stitch into each corner) and a seam never pairs a corner's chains against the next side's stitches. Count: `seamCount` = 2 + interior stitches + interior chains (`seamCountOf`) |
| `whip stitch` / `mattress` | a `seam` piece ("Seam (sewn)") of `slst` nodes tagged `sewn`, two anchors each | as above |
| points (circles) | one join-as-you-go slip stitch, after the new circle's point target, into the neighbour's point target | `joining point a to point b of P` |

**Joining at picots / loops only** (`joining side a to side b of P at picots` / `at loops`;
`joining picot a to picot b of P`; `joining loop a to loop b of P`). Lace motifs (Irish and
Maltese flowers, picot-edged squares, filling wheels) touch their neighbours only at picots or at
chain loops; the stitches between stay free. The join points are then only those:

* `at loops`: every chain space of side *a* — the corner spaces included; a corner that is a
  stitch is not joined — j-th ↔ j-th in facing order against the chain spaces of side *b*. What is
  made in each loop is the chain-space rule above (ch-3 → `ch 1, sl st, ch 1`; ch-5 → `ch 2, sl st,
  ch 2`; two joins in one corner loop as above).
* `at picots`: the picots of side *a* (a picot belongs to the side of the target it follows, the
  `Side.picots` list), j-th ↔ j-th in facing order against the picots of side *b*. A joined picot
  of *k* chains is worked "ch ⌈(k−1)/2⌉, sl st in the neighbour's picot, ch ⌊(k−1)/2⌋, close": the
  join slip stitch takes the place of the picot's middle chain. In the graph the picot node keeps
  `chains: k − 1` and the join slip stitch follows it (`joinAt: "chain"`, one anchor: the
  neighbour's picot node); its round's stitch and picot counts are unchanged. `pieceGraph` gives the
  piece back with the picot whole. A ch-1 picot has no middle chain to give: `E_SYNTAX`.
* `picot a to picot b of P` (and `loop a to loop b`): one join, at the a-th picot (chain loop) of
  the new piece's last round, counted in its working order from the start of the round, into the
  b-th of P's last round. This is the form for circles (flowers), which have no sides; several are
  combined with `and` (`joining picot 1 to picot 3 of Flower 1 and picot 2 to picot 2 of Flower
  2`). A picot takes one join (`E_SIDE_JOINED_TWICE`); a loop may take two (a corner loop meeting
  two neighbours). For circles the join also records a touch point on each circle (`point` /
  `toPoint`): of the two points either side of each picot (loop), the pair that brings the two
  picots together (a picot δ past its point on one circle and δ' on the other meet when δ + δ' = 0;
  when the offsets are not opposite the two candidate pairs tie and the first is kept). It also
  records where the picot itself lies, in point steps (`pointAt` / `toPointAt`, optional, 1-based
  and fractional: 3.25 is a quarter of the way from point 3 to point 4). The placement solver
  (core/project/layout.ts, `joinPoint`) touches the circles at those exact positions, so every
  joined pair of picots meets; a piece joined at picots to two or more placed pieces, from which no
  other piece is placed (a filler in a gap), is then set where its picots best meet all its
  partners' (least squares). Whole points alone could turn a circle 30° from one join to the next
  (fixed 2026-12-08). The check of a join loop (`W_JOIN_LOOP`) compares where a circle's centre
  lies, not its rotation. Two picots of one circle joined to two of the next still give
  `W_JOIN_LOOP` (two circles touch at one point, so both pairs cannot meet); the stitches are right
  either way.
* The explicit form is the same text an `at picots` join compiles through: `ch-2 picot, along side
  2 of Motif 1, sl st in 1st picot of it` (picots are on the facing list `along` walks, in place
  after the target each follows; `next / Nth / last picot of it`). It gives the same stitches.
* Diagnostics: `E_JOIN_MISMATCH` when the counts differ (ease with `, easing` as above) or a side
  has no picots / loops ("has no picots to join at"); `E_UNKNOWN_SIDE` for a picot or loop number
  past the round's count (the message gives the count); `E_SYNTAX` for `at …` on a touch-point join
  or a picot joined to a side. `PieceJoin.at` records the kind; `index` / `toIndex` the numbers of
  a `picot a to picot b` join.

Mismatched counts are `E_JOIN_MISMATCH`, unless the join says `easing` and the counts differ by at
most 10 % of the larger: then point i of the side with more points meets point
round(i·(n_short − 1)/(n_long − 1)) of the other (some points of the shorter side take two).

The layout planner's compatibility verdict (core/motif/layout compat.ts) counts join points with
these same functions on the designs' compiled sides (`seamCount`, `jaygMatch` via edgecount.ts):
a pair the compiler would refuse is never "they match", and its "re-solve to N stitches per side"
target is the stitches per side that makes the compiler's counts equal.

Assemblies choose an order (serpentine rows for grids, row strips for honeycombs) and, for seams,
long continuous seams (all horizontal, then all vertical).

## 5. What each tool does with a project

* **Validator / diagnostics**: per piece as today, plus join mismatches, unknown pieces or sides,
  a side joined twice, pieces never joined (warning / info), border counts. *(implemented)*
* **Counts & yarn**: per piece, per definition ("12 × Square"), per colour (through colourways),
  seams and border separately (`estimateYarn` → `byPiece`, `byDef`, `seams`, `border`). Sewn
  seams by length: seam length (one sc width per sewn stitch) × 3 (whip stitch) / × 2.5
  (mattress), the layout planner's factors. *(implemented)*
* **Counter**: steps through pieces in order ("Motif 5 (5 of 12) — Square, joined on sides 1 and
  4 (to …)"), join stitches are steps ("sl st in corner space of Motif 4", `step.join`), a later
  identical copy says "Same as Motif 1, but joined as you go on its last round: side 4 to side 2
  of Motif 1", progress remembers the piece (`anchor.piece`, `pieceTimes`). *(implemented)*
* **Flatness**: each piece by its own rule (on `pieceGraph`); a **join fit** check per joined side
  pair (blocked side lengths — two polygons of the same kind from their last round's apothem,
  anything else (rows, or a triangle against a hexagon) both from the stitch widths, like with like — within 4 % fit, 4–10 % ease, beyond "the seam will
  pucker"; the thresholds the layout planner uses, `core/flatness/joinfit.ts`); the border's first
  round by the edge fit per straight run and the corner rule per outward corner; inward corners
  need a decrease of 2·h·tan(θ/2) per round. *(implemented)*
* **Chart**: each piece laid out by its own layout and placed by `place` (or by solving the
  joins with core/project's placement solver `solvePlacements`, the one the symmetry of the
  arrangement and the `W_JOIN_LOOP` check use); joins drawn as slip-stitch dots / seam ticks between
  the pieces; border round the outline; a "one piece" view and the whole assembly; zoomed in, only
  the pieces near the viewport are drawn at full detail.
* **Simulation**: no yarn spring across a piece boundary; join and seam anchors are ordinary wale
  springs (short rest length for a join slip stitch, seam stitch height for seams); pieces are
  placed by `place` before relaxing; reference layouts are per piece. Identical in the app and
  lab sims, pinned by an extra reference network. Each piece's class is judged on the relaxed
  assembly resting on a table (lab/SPEC_NOTES.md P12: a joined blanket has free hinges about its
  join lines; on a table they lie down); joins, border and the whole assembly on the free state —
  in the lab reference and in the 3D viewer alike (which still opens relaxed free).
* **Scale**: above the node cap, tools compile a representative patch (e.g. the 3 × 3 corner of
  the assembly with its border) and compute totals in closed form, as the blanket studio does.

## 6. Out of scope for v0.1

Joining in the middle of a piece (only last rounds and whole sides), three-dimensional
assemblies other than parts sewn on (3.y: no bags, no garments), partial-side joins, joining while working rows
other than the last, and continuous-yarn JAYG that travels between motifs without fastening off.
