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
| Paper lantern | pole to pole | 8 | 7.9 (-1.7 %) | 7.5 to 8.6 | 2501 | 42 | 15.2 % |
| Slow eddy | pole to pole | 8 | 7.8 (-2.4 %) | 7.6 to 8.3 | 2177 | 46 | 11.9 % |
| Open fans | pole to pole | 9 | 9.0 (-0.1 %) | 8.6 to 10.3 | 3289 | 72 | 29.6 % |
| One thread | one spiral | 8 | 8.0 (+0.5 %) | 7.9 to 8.5 | 2181 | 21 | 5.1 % |
| Winding ribbon | one spiral | 8.5 | 8.6 (+1.1 %) | 8.3 to 9.0 | 2476 | 35 | 14.9 % |

- No round of the eleven is named as too narrow or too full.
- "Surprise me", seeds 1 to 40 in a row: -2.6 to +3.4 % against the size asked (39 of 40 within 3 %), no round named.
- Every idea, way and form in three sizes and two or three numbers of repeats, 234 balls that nobody picked: 5 cannot be made and say so, 12 miss
  the size by more than 3 % (-7.8 to +6.7 %), 60 have a round that lies too tight or too full, and the pattern warns of it. Most are 12 repeats, or close
  fans over a small ball.
- The size written in a pattern is the view's own, so the two always agree. That says nothing about real thread.
- A round lies within 0.7 mm (median) of where the pencil put it; 95 % within 2.4 mm, the most 3.2 mm.
- Single links are stretched up to 30 %: starting chains, and stitches at the very poles.

How the rounds lie by latitude, all eleven designs together (the last round of a whole ball, drawn together by hand, left out):

| from the nearer pole | rounds | planned width, share of the room there | stretched on average | least to most |
|---|---|---|---|---|
| 0 to 20° | 36 | 92 to 142 %, mean 111 | 2.5 % | -0.1 to 13.7 % |
| 20 to 40° | 50 | 98 to 133 %, mean 114 | 1.8 % | 0.1 to 12.7 % |
| 40 to 60° | 44 | 101 to 158 %, mean 118 | 1.7 % | -0.9 to 3.9 % |
| 60 to 80° | 45 | 101 to 137 %, mean 116 | 2.0 % | -0.6 to 5.2 % |
| 80 to 90° | 22 | 105 to 160 %, mean 122 | 2.5 % | 0.5 to 4.6 % |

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

- A one-piece ball is drawn together at the end by hand; the notation cannot say that, so it is a comment.
- "Surprise me" is not frozen: the same seed may give another ball in the next version.
- Working out one of the designs took 0.5 to 3 s, a "Surprise me" 1 to 11 s (on a busy machine), because each is tried on. A page must do that
  in a worker.
- The first turns of Winding ribbon are crowded at the pole.
