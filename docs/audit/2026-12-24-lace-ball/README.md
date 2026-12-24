# Lace on a ball (2026-12-24)

Ornament balls in fine cotton, stiffened over a balloon: a ball is a blocking form, the lace is blocked on a sphere instead of a
board. The designer's core is `app/src/core/ball/` (no page yet). Every design is original; no published ball pattern was used.

![Eleven designs, each from the side and from the pole](designs.jpg)

## How a round is made to fit

A round at distance s from the pole has 2πR·sin(s/R) to go round, not the 2πs of a flat doily. `core/ball/model.ts` lays each
round on the ball with a pencil: stitches keep their width, chains take the room that is left, and a chain longer than its room
hangs down, which is where the next round starts. The rounds are chosen a little wider than the ball there, and so that they reach
just to the equator or to the other pole. Then `planBall` puts the lace on the balloon (`core/sim/onBall.ts`, the same code as the
app's "On a ball" view), takes the size from there, and tries another draft if the size is off or a round lies badly.

| made in | how the end is met |
|---|---|
| two halves | the second is joined to the first in its last round, `sl st in corresponding ch-5 sp of Rnd 15 of First half` |
| one piece, joined rounds | the second half gets narrower; the last stitches are drawn together |
| one unbroken spiral | no joins; loops change by one chain at a time and never at the marker; stitches get lower at the end |

## On the balloon

From `app/`: `npx tsx ../docs/audit/2026-12-24-lace-ball/measure.ts [ids | seeds 1 40 | all | latitude]`.

| design | made as | asked, cm | comes out at, cm | lies on a balloon of, cm | stitches | thread, m | most stretched link |
|---|---|---|---|---|---|---|---|
| First frost | two halves | 9 | 9.1 (+1.5 %) | 8.9 to 9.4 | 3264 | 53 | 9.5 % |
| Fir cone | two halves | 8 | 8.0 (-0.3 %) | 7.7 to 8.4 | 2400 | 70 | 22.2 % |
| Mistletoe | two halves | 6.5 | 6.5 (+0.7 %) | 6.4 to 6.9 | 1802 | 27 | 6.3 % |
| Merry-go-round | two halves | 7.2 | 7.3 (+0.9 %) | 7.0 to 7.7 | 1704 | 39 | 23.4 % |
| Pineapple glass | two halves | 10 | 9.9 (-1.1 %) | 9.6 to 10.5 | 3584 | 51 | 10.0 % |
| Feather crown | two halves | 8 | 7.9 (-1.6 %) | 7.6 to 8.4 | 2342 | 36 | 10.2 % |
| Paper lantern | end to end | 8 | 7.9 (-1.7 %) | 7.5 to 8.6 | 2501 | 42 | 15.2 % |
| Slow eddy | end to end | 8.5 | 8.5 (-0.2 %) | 8.3 to 9.1 | 2455 | 39 | 10.1 % |
| Open fans | end to end | 9 | 9.0 (-0.1 %) | 8.6 to 10.3 | 3289 | 72 | 29.6 % |
| One thread | one spiral | 8 | 8.0 (+0.5 %) | 7.9 to 8.5 | 2181 | 21 | 5.1 % |
| Winding ribbon | one spiral | 8.5 | 8.6 (+1.3 %) | 8.4 to 9.1 | 2397 | 31 | 12.3 % |

- No round of the eleven is named as too narrow or too full.
- "Surprise me", seeds 1 to 40 in a row: -2.6 to +3.4 % against the size asked (39 of 40 within 3 %), no round named.
- Every idea, way, variant, number of repeats and size from 5 to 12 cm in steps of half a centimetre, 2745 balls, by the pencil alone: all can be made
  but pineapples under 8 cm, a star end to end at 12 cm with 9 or more repeats (it now comes out at about 11.5 cm, and says so) and three puff balls
  from 11.5 cm. The page offers pineapples from 8 cm and puffs up to 10 cm. Not all of these were put on a balloon. Of 234 that were, before the last
  changes to the swirl and the ribbon, 60 had a round that lies too tight or too full, most with 12 repeats: the page says so and offers the nearest
  that lies well.
- With the thicker thread (fingering, 2.75 mm hook) a ball needs 1.5 times the size, as its stitches are 1.5 times as wide.
- The bands of Slow eddy slant by 41 to 53 degrees on the settled ball, from 43 to 152 degrees from its beginning (before 2026-12-24 evening: 39 at most, about 20
  in the lower half). A round without a step shows at once.
- The size written in a pattern is the view's own, so the two always agree. That says nothing about real thread.
- A round lies within 0.7 mm (median) of where the pencil put it; 95 % within 2.4 mm, the most 3.2 mm (measured before Slow eddy and Winding ribbon
  were changed).
- Single links are stretched up to 30 %: starting chains, and stitches at the very poles.

How the rounds lie by latitude, all eleven designs together (the last round of a whole ball, drawn together by hand, left out):

| from the nearer pole | rounds | planned width, share of the room there | stretched on average | least to most |
|---|---|---|---|---|
| 0 to 20° | 36 | 88 to 142 %, mean 109 | 2.5 % | 0.0 to 13.7 % |
| 20 to 40° | 49 | 98 to 137 %, mean 114 | 2.0 % | 0.1 to 12.7 % |
| 40 to 60° | 44 | 101 to 158 %, mean 120 | 1.7 % | -0.9 to 3.9 % |
| 60 to 80° | 43 | 101 to 137 %, mean 117 | 2.0 % | -0.6 to 4.2 % |
| 80 to 90° | 23 | 105 to 160 %, mean 122 | 2.5 % | 0.5 to 4.6 % |

The two rounds over 12 % are rounds 2 and 3 of Fir cone: few stitches at the pole carry the pull of the close shells below them. The view
does not name them, because they hold less than 2 % of the yarn.

**Not measured:** no real ball was made. Stitch sizes are nominal, and how far thread stretches is a guess. The springs know no
friction, no stiffness of starched thread and no thickness of the thread. Thread length is the app's estimate (±20 % or more).

## Balloons and small children

The pattern carries one line: balloons that are not blown up, and pieces of burst ones, can choke a child under 8; keep them away
from children and throw the pieces away at once. This follows the warning that US law requires on latex balloons (16 CFR
1500.19(b)(2), Consumer Product Safety Commission; Public Law 103-267), read on 2026-12-24 **as quoted by a web search**: the pages of
cpsc.gov and law.cornell.edu could not be opened from here. Check the wording at the source before quoting it.

## Open

- A ball made end to end or in a spiral is drawn together at the end by hand; the notation cannot say that, so it is a comment.
- Working out one of the designs took 0.5 to 4 s, a "Surprise me" 1 to 11 s (on a busy machine), because each is tried on. The page does it in the
  background, two surprises ahead.
- The rules behind the designs: `docs/lace-balls/principles.md`.
