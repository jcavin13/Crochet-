# On a ball: ball lace on its balloon (2026-12-24)

The view is `app/src/core/sim/onBall.ts`; what it assumes is in `spec/physics.md` §7.6. All scripts run from `app/` with
`npx tsx ../docs/audit/2026-12-24-on-a-ball/<script>`.

| file | what it is |
|---|---|
| `balls.ts` | test balls written for this audit: a mesh ball from pole to pole, two halves in solid dc, and each of them spoilt on purpose |
| `sizes.ts` → `sizes.txt` | the balloon, its range, the pull round by round, faults named, right side, crossing links, time |
| `starts.ts` → `starts.txt` | the same ball from seven starts |
| `library.ts` → `library.txt` | which patterns of the library would be taken (none), and how near the others come |
| `same.ts` | exact positions of the existing views, before and after |
| `page.cjs`, `patterns.ts` | the app's own 3D page, photographed |
| `on-a-ball.jpg` | side, pole, join, the join close up, from below, without the balloon |

In `sizes.txt` a round reads `angle from the first pole:mean stretch(stretch along the round)`, in percent.
