# Lace on a ball (2026-12-24)

Ornament balls in fine cotton, stiffened over a balloon: a ball is a blocking form, the lace is blocked on a sphere instead of a
board. The designer's core is `app/src/core/ball/` (no page yet). Every design is original; no published ball pattern was used.

![Eleven designs, each from the side and from the pole](designs.jpg)

## How a round is made to fit

A round at distance s from the pole has 2πR·sin(s/R) to go round, not the 2πs of a flat doily. `core/ball/model.ts` lays each
round on the ball with a pencil: stitches keep their width, chains take the room that is left, and a chain longer than its room
hangs down, which is where the next round starts. The rounds are chosen so that they are as wide as the ball there or a little
wider (0 to 35 %, more towards the middle, where the loops hang), and reach just to the equator or to the other pole.

| made in | how the end is met |
|---|---|
| two halves | the second is joined to the first in its last round, `sl st in corresponding ch-5 sp of Rnd 15 of First half` |
| one piece, joined rounds | the second half gets narrower; the last stitches are drawn together |
| one unbroken spiral | no joins; loops change by one chain at a time and never at the marker; stitches get lower at the end |

## Settled on a balloon

`solve.ts` keeps every stitch on a sphere, lets the app's springs settle, and finds the ball on which the thread is stretched
2 % on average ("taut"). *Steps*: starting chains, and the last round of a whole ball. *Crooked*: how far the two poles are turned against
each other. From `app/`: `npx tsx ../docs/audit/2026-12-24-lace-ball/solve.ts [design | seeds 1 20 | tryout]`.

TABLE

- The size said is within 3 % of the taut ball for all eleven. The step from "just covers" to "taut" is 4 % (9 % for close fans, 6 % for
  spirals), taken from these same balls, so this is a check of evenness, not of truth.
- Each round settles within about 1 to 2 mm of where the pencil puts it.
- The poles of the scale and band designs are 4 to 9 % stretched and their middles 1 to 2 %; the star and net designs are the other way
  round. A few single links are stretched 20 to 37 %, nearly all of them the starting chain of a round that begins in a narrow space.

**Not measured:** no real ball was made. Stitch sizes are nominal. The springs know no friction, no stiffness of starched thread and no
thickness of the thread. Thread length is the app's estimate (±20 % or more).

`next` in place of `corresponding` turns one half inside out: the try-out (`ball.ts`) is then taut at 7.4 cm with a link stretched 17 %, against
7.8 cm and 8 % with the halves the right way round.

## Balloons and small children

The pattern carries one line: balloons that are not blown up, and pieces of burst ones, can choke a child under 8; keep them away
from children and throw the pieces away at once. This follows the warning that US law requires on latex balloons (16 CFR
1500.19(b)(2), Consumer Product Safety Commission; Public Law 103-267), read on 2026-12-24 **as quoted by a web search**: the pages of
ecfr.gov, cpsc.gov and law.cornell.edu could not be opened from here. Check the wording at the source before quoting it.

## Open

- The app's own 3D view does not know a ball yet, nor the step from one turn of a spiral to the next (`solve.ts` adds that spring itself).
- A one-piece ball is drawn together at the end by hand; the notation cannot say that, so it is a comment.
- "Surprise me" is not frozen: the same seed may give another ball in the next version.
