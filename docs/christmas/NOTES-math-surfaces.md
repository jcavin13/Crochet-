# Notes: maths in yarn (branch `math-surfaces`, 2026-12-25)

Matters of taste, decided on the way. Each is easy to change.

- **Name.** "Maths in yarn" in the menu ("Mathematical pieces" did not fit beside "New"). Seven groups, corals first, then what the owner asked for on Christmas morning: a set of topologically interesting items.
- **Closing a tube is crocheted, not sewn**: one stitch through both edges. So the join is in the stitch graph, and the app can count that a ring has one hole. Sewing works as well.
- **Möbius from the middle**, with stitches on both sides of a chain, not a strip sewn together: no seam, and the one round that runs twice round is the point of it.
- **Klein bottle in two pieces.** Body with neck, then a funnel from the bottom edge; the last join is at the narrow neck, not all round the bottom. The only difference to a torus is the word "corresponding".
- **The Klein hat** is two hats, one in the other, about 23 cm tall outside and 16 cm deep inside. It can be worn. It is also silly.
- **Cut bands are finished pieces**; nobody has to cut. The gold line marks the cut on all three.
- **Reef fingers** stand like organ pipes, each longer than the one before. Three in a clump with a tall middle one looked like something else.
- **Boy's surface, cross-cap**: left out. Neither can be worked so that a person would enjoy it, and the honest form needs triple points. The punctured torus is there in effect: the surface on a trefoil is one.
- **The unknot is held in its disguise** in the picture. The solver undoes it, as a hand would.
- **"Surprise me"** draws reefs and corals only. Its generator is version 0 until release.

Proposed row for `docs/decisions.md`:

| 155 | Maths in yarn (owner: "mathematical surfaces", then "Do a set of topologically interesting items", 2026-12-25; `spec/physics.md` 7.10): 25 pieces in seven groups (coral and curved planes, twisted bands, Klein bottles, holes, knots, links, edges that are knots). Tubes and bands are closed by a crocheted join, so sides, edges, Euler characteristic and genus are counted from the stitch graph; linking numbers and knot invariants from the solved shape. One new use of an existing phrase: "other side of … ch" for a chain that was joined into a ring (`E_NO_CHAIN` before). Shapes are solved with the old springs plus a push that keeps fabric out of fabric, on a path of its own. | The mathematics is the point, so the app has to be able to check it, not only to draw it. | Sewing up by comments (nothing could be counted); a drawn picture of the ideal surface (would not show the stitches); Boy's surface (cannot be worked with pleasure). |
