# core/symmetry — rotational and mirror symmetry of a stitch graph

`analyzeSymmetry(graph) → SymmetryReport` (pure; no DOM). Used by the chart overlay, the editor's
symmetry panel and problems list, and the flatness assistant (which must not lower the order).

## Method

1. **One cyclic sequence of elements per round** (`sequence.ts`), in working order: every stitch
   (type, legs, loop modifier, cluster / puff / popcorn size), every chain space as one element
   (`ch 5` → `sp5`), every picot. Each stitch carries its anchors as *(round, element index,
   offset in a space)* plus the structural label of what it is worked into (`dc`, `sp5`, `ring`).
   Left out as artefacts of where a round starts: turning chains that do not count (a counting
   one *is* its stitch, standing on its base), slip stitches before the first stitch (travel; a round of chain loops and slip stitches
   only keeps its slip stitches, the loops' anchors),
   slip stitches into the round's own stitches (the join), the chains of a chain ring.
   A beginning cluster (`ch 3, 2-dc cl in same sp`) is read as the full cluster when that is
   what the round's other clusters are. A leg into the gap between two stitches
   (`{node: a, between: b}`, notation 3.13) is marked as a gap leg (`gap` = elements from a to b,
   1 when adjacent) and sits half-way between them: its mirror centre is `pos(a) + pos(b') + gap`,
   not `2·pos(a)`. A leg into a slip stitch left out of the sequence (the join of a slip-loop round,
   where a counting chain of the next round stands, notation 3.4) is read as a leg into what that
   slip stitch is worked into.
2. **Own order of a round**: the largest n dividing its length L such that shifting the sequence
   by L/n preserves every label and moves every anchor in a round below by one constant amount.
3. **Cumulative order** (the piece up to this round): the largest n that is an order of the
   piece below *and* for which the shift by L/n moves anchors by exactly L_q/n in their round q.
   Valid orders are closed under divisors and lcm, so only divisors of
   gcd(L, cumulative order below) are tested, largest first: O(L·d(L)) per round.
   A round can repeat 36 times and still leave the piece 12-fold (petal doily Rnd 11).
4. **Mirror**: element c−i must be the mirror image of element i (legs reversed, chain offsets
   mirrored) with anchors reflected about some centre in the round below; for the whole piece
   that centre must be one of the round below's valid centres (kept modulo L/n, the reflection
   classes). Whole piece → `D_n`, else `C_n`.
5. **Defects** ("almost symmetric"): for each round, the intended order is the piece's order
   below it (or the next round's own order; when the stray item also breaks the next round's
   anchors, the own order of the first round above that repeats). The round's tokens (label + target labels + how far
   each leg advances) are covered greedily with copies of its most frequent length-p word
   (p = round(L/n)); one or a few stray stretches (a substitution, an extra or missing item, a
   displaced increase) are reported with their node ids, stitch numbers and a diff in words
   ("one repeat has ch 4 where the others have ch 5"; an item between n whole repeats: "there is
   1 extra item (sc) between two repeats", which the rounds above see taken out). The whole
   piece's order stays the strict one (an extra stitch makes it C1); the defect says how near it
   is. The word length is L/n rounded, or — when one repeat is cut short or runs long by up to a
   whole repeat less one item (a last repeat that stops where the round began) — the length whose
   n − 1 copies cover all but that one stretch, so such a round is reported at the order of the
   rounds round it. A stretch of another length is described by what lies between its common start
   and end with a good copy: "one repeat lacks 11 items (11 sc)", "one repeat has ch 1, dc where
   the others have ch 3", "1 extra item (sc)"; its stitch numbers run across the round's start
   when it does ("near stitches 149–157 and 1"). The repaired labels are what the next
   round sees, so a typo is reported once, not again in the round above it.
6. **Frame** for drawing: n sector boundaries on the outermost round's elements (through a
   mirror axis when dihedral, so sector 0 is one repeat bounded by mirrors) and 2n mirror
   half-axes; positions are element indices (x.5 = between two elements).

## Choices and limits

* **Spirals**: each spiral round is read as a closed ring of its own stitches; the helical jog
  (each round starting one stitch on) is ignored — the stack of rings is what the eye sees, and a
  spiral sc circle with evenly spread (also staggered) increases is 6-fold.
* Stacked increases (`*sc, inc*`) are chiral — the inc's second stitch is on one side — so solid
  circles come out `C_n`, not `D_n`. That is what the graph says, and true of the fabric's twist.
* Structure only: colour, stitch height variation through tension, and geometry are ignored.
* Rows → `applicable: false`.
* **Ovals.** A foundation chain worked on both sides (an oval) is a line, not a ring. A line has
  three symmetries besides doing nothing: the half turn, which takes chain j to chain K − j (K is
  the index of the last chain), and the two mirrors, one along the line (each chain stays put) and
  one across it (chain j goes to chain K − j). So the foundation counts as order 2, mirror
  symmetric (D2). The rounds worked on it are then tested with the half turn running the line
  backwards, and their legs into it are compared by distance along the line, not direction.
  Corticelli's oval cover comes out D2 with no defects. `{ foundation: 'ring' }` gives the older
  reading, as a ring of chains that can only be turned; the oval generator's symmetry header uses
  it, so its patterns keep their text.
* Defect search tries the orders suggested by neighbouring rounds only, and accepts at most
  max(1, n/6) stray stretches, so a heavily mangled round is reported as simply low-order.
* A near-symmetry is reported only when the items that differ from the good copies are at most a
  quarter of the round. Beyond that, the round is a different design, not a slip. Example: the
  three deliberately unequal divisions of Riego's vine leaf, where one "repeat" carries 41 of 64
  or 20 of 60 differing items. In the corpus and fixtures, the largest slip still reported is 4
  items of 19 (21 %).

## Multi-piece patterns (assembly.ts)

`analyzeSymmetry(projectGraph, { poses? })` adds `pieces` (per definition: its first copy cut out
with `pieceGraph` — join slip stitches are the chains they replace again, so joining does not
change a motif's own group; copies that differ are listed) and `assembly` (the arrangement: each
piece as its outline shape — n-gon D_n, half / quarter motif D1, circle any rotation — at its
place, labelled by its stitches and optionally its colourway; rotation order of 6/4/3/2 about the
centre, mirror axes every 7.5° and through the pieces' centres; `group` ignoring colour and
`colorGroup` with it; translation `periods` / `colorPeriods` in motifs across / down). Places:
`Piece.place`, else the chart's (`poses`, `assemblyPoses(layout)`), else solved from the joins with
core/project's side convention (`solvePlaces`). Defects: a piece touching a neighbour across a side
without being joined to it (only when most touching pairs are joined), a colourway that breaks an
otherwise periodic arrangement. The top-level `order` / `mirror` / `group` of a project are the
arrangement's; `rounds` are the first piece's (global round indices), `defects` the pieces' own
(once per definition, global node ids) plus the arrangement's.

## Declared symmetry (the zone grammar, 2026-12-07)

`analyzeSymmetry(graph, { intended: 'C8' })` compares a group the design declares (the pattern
header `symmetry: C8 (rotation only, by design)` / `symmetry: D8`, read by
`declaredSymmetry(meta)`) with what the stitches have and adds `intended` — `{ group, order,
mirror, status, message }` with status 'as declared', 'mirror in the design' (declared D_n, the
stitches read C_n because increases fall to one side of a repeat), 'mirror too' or 'lower order' —
and puts its message second in `summary`. A declared rotation-only group (leaning wings, one-way
flames, a whorl) is the design's intent, never reported as a missing mirror. Without `intended`
the report is exactly as before. The symmetry panel and the chart pass the pattern's declaration.
