# On a ball: ball lace on its balloon (2026-12-24)

The view is `app/src/core/sim/onBall.ts`; what it assumes is in `spec/physics.md` §7.6. All scripts run from `app/` with
`npx tsx ../docs/audit/2026-12-24-on-a-ball/<script>`.

| file | what it is |
|---|---|
| `balls.ts` | test balls written for this audit: a mesh ball from pole to pole, two halves in solid dc, and each of them spoilt on purpose |
| `sizes.ts` → `sizes.txt` | the balloon, its range, the pull round by round, faults named, right side, crossing links, time |
| `pull.ts` → `pull.txt` | how the pull grows with the balloon round the suggested size |
| `starts.ts` → `starts.txt` | the same ball from up to seven starts, every stitch compared |
| `spirals.ts` → `spirals.txt` | patterns whose turns run on without a join, and how long the network makes that link; nothing is switched on for them |
| `library.ts` → `library.txt` | which patterns of the library would be taken (none), and how near the others come |
| `same.ts` | exact positions of the existing views, before and after |
| `page.cjs`, `patterns.ts` | the app's own 3D page, photographed |
| `on-a-ball.jpg` | side, pole, join, the join close up, from below, without the balloon |

In `sizes.txt` a round reads `angle from the first pole:mean stretch(stretch along the round)`, in percent.

## What it shows

* Good balls: rounds stretched 0 to 4 %, no crossing links between the halves, 0.4 to 1.1 s with the search for the size.
* Named as faults: a round too narrow (27 %), a solid half too full or too narrow at its edge, two flat discs joined.
* Not a fault it can see: a mesh too wide in the middle. Its loops open the other way and the ball is bigger, still even.
* The joining loops between two solid halves are named as narrow (7.6 %) even where the halves are right: they are the only part that gives.
* About 40 links cross within a part: slip stitches that travel over a loop at the start of a round, and legs of shells. The spiral, which has none, has 0.
* Not compared with a real ball. Swatch task 16 in `docs/guides/gauge_measurement_sheet.md` would do that.
