# Response to the independent audit of 2026-12-08

Status words used below: **confirmed** (we reproduced it), **fixed** (code and a
test that failed before the fix), **in progress** (being worked on now, not yet
reviewed), **open** (not started or waiting on the owner), **disagree**.
Nothing in this response is live yet: all of it is on a development branch that
has not had a full-suite run as one integrated batch. Treat "fixed" as "fixed
on the branch, pending integration".

## §1 Physics

| Audit item | Status | Notes |
|---|---|---|
| 1.1 P1 blocked verdict blind to open-lace rounds (`roundStrains` / `courseCrossings` only see course springs between stitch tops) | confirmed, in progress | A measure over chain spans and loops is being added to the verdict in both sims; several blocking fixtures change as a result. Addendum will list each verdict that moved. |
| 1.1 P1 `edge = shown.s - 1` measured against the chart reference, not natural size | confirmed, in progress | Same work item. |
| 1.1 P1 "tests whether a hand-coded embedding exists" | confirmed as a description; no fix yet | We agree the blocked view is not independent of the layout rules. The bending experiment below is the attempt at an independent check. |
| 1.1 P2 two-hop "bend" springs have zero linear bending stiffness (O(θ⁴)) | confirmed | We re-derived it. `docs/decisions.md` rows 7 and 18 claimed bending resistance; they will be corrected. |
| 1.1 P2 add a true angular/dihedral bending term | in progress (experiment only) | Prototype in the Python lab over the corpus: does a real bending energy make the free 3D solve agree with the count rule on more than 20 of 71 pieces, and how many layout special cases become unnecessary? No app change until it reports. |
| 1.1 P3 L-BFGS reports `converged` on a zero-length step | confirmed, in progress | |
| 1.1 P3 step not rescaled after memory reset | confirmed, in progress | |
| 1.1 P3 `drop` stitch rest length 0 → k/L infinite | confirmed, in progress | |
| 1.1 P3 `orderEnergy` atan2 branch cut | in progress (not yet reproduced by us) | |
| 1.1 P3 project with 0–1 pins bypasses `NO_LAYOUT` | confirmed, in progress | |
| 1.1 P3 wrong `shown` solve when `nat.s >= sHi` | in progress | |
| 4.3 finite-difference gradient tests, monotone-failure tests | in progress | Being added alongside the fixes above. |

## §2 Amigurumi — all items confirmed; all fixed on the branch

Each fix has a test that failed on the old code (`core/amigurumi/audit.test.ts`,
~40 tests including a 300-design property test; `features/amigurumi/audit.test.tsx`).

| Audit item | Status | Notes |
|---|---|---|
| Calibration card shows "measured" for stale prefilled numbers | fixed | "Measured" only when both numbers were typed for the current stitch and yarn. Hook used is now an input. |
| `loopHeight` not accumulated into round heights | fixed | Rounds placed by cumulative height. The old test asserted the bug; replaced. |
| Corner fold cancelled by any mark | fixed | Only a fold mark cancels it. |
| Crash: symmetric repeat with a small start count | fixed | Steps kept within doubling/halving; a warning instead of a throw. |
| End left open at 12 dc | fixed | 80 of 864 pinned dc designs change (now close to 6). |
| Hat finish written backwards | fixed | |
| `FLAT_SLACK` dead zone and neighbour averaging in the realised outline | fixed, but see question 7.2 | Replaced by a banded least-squares fit with rigid bands (each band rises √(h² − Δr²)). Stitch counts unchanged; only the drawn "realised" outline moves. It moved some shapes further from the drawing — we report that rather than tune it away. |
| Statements in `docs/amigurumi_notes.md` contradicted by code | fixed | Corrected inline, §1, §4, §5, §7; §9 lists the fixes. |
| (found while fixing) a 10 m circle froze the gauge tab | fixed | Inputs above 250 cm refused. |

Also done since: loop rounds attach to profile anchors rather than round numbers;
folds allowed on increase/decrease rounds; skirts and brims are generated as their
own piece worked into the body's free loops (uses the new cross-piece notation).
Not done: the 3D view does not yet attach such pieces; yarn totals omit them.

## §3 UI — confirmed, redesigned on the branch

Navigation collapsed to five tabs (Home, Design, Pattern, Counter, Settings) with
one route table and redirects from every old path; in-app notation guide; 44 px
touch targets; ARIA pass; error colour token. Sheet: `sheets/2026-12-08-ui-nav.jpg`.
Wording changes for six feature folders are listed but not yet applied.

## §4.1 Flatness

| Audit item | Status | Notes |
|---|---|---|
| Chain-ring algebra: `eMin < 0` identically, so no number of stitches into a ring can ruffle | confirmed, fixed in v0.4.4 | `RING_OPEN_MAX = 2.6` caps how far a ring may open. Fixture `ring_overcrowded`. |
| R5: one radial stitch exempts the whole round | confirmed, fixed in v0.4.4 | Points rule is now one-sided. Fixture `points_crowded`. |
| Span loops break across the round's seam | confirmed, fixed in v0.4.4 | `groupSpans` (app) / `group_spans` (lab). Fixture `granny_split_seam`. |
| `verdictLabel()` can never say "flat (packed)" for polygons | confirmed, fixed | |
| `shapeVerdict()` contradicts the rule on undeclared stars | confirmed, fixed (option `stars`) | |
| Designers plan against v0.3 while the UI judges with v0.4.3 | confirmed, open | Blocked on the seed-policy decision (unifying changes every seed's output). |
| Over-fitted; no blind hold-out; degenerate negative class; "published" ≠ "lies flat" | agree; open | No code answers this. The owner is going to crochet calibration swatches; the proposal is that no further rule changes are calibrated on vintage pieces until there are worked negatives. v0.4.4 is opt-in and not yet the default for exactly this reason. |
| Chain-mesh / long-loop rounds cannot ruffle | confirmed, deliberately left | We do not know the right bound and declined to guess. |
| `grow()` shrinks deep-petal outlines by 19 % | open, not yet reproduced | |

## §4.2 Versioning — decision pending with the owner
We think you are right about random seeds and `network: version: 1`, and right to
keep notation versions. The owner has asked for the argument in detail and has
not decided. See question 5 of the brief. Evidence gathered since: a crash fix
in the newest generators was verified byte-identical on every non-crashing seed
checked so far (hash comparison against the pre-fix baseline) — i.e. the
discipline is still being paid for on every change.

## §4.3 Tests — partly answered
Finite-difference and monotone tests: in progress (physics). Mutation audit:
planned, not started. The package now includes tests so you can judge directly.
The three warning signs you listed are accurate history.

## §4.4 Notation — now in the package
Work this week: `between` targets in leg lists; the foundation chain reachable
after a row's own chains; `sl st in same st as first sl st`; cross-piece work.
One silent-wrong-graph bug found and fixed (a group's `flo`/`blo` was dropped by
the compiler; 12 corpus graphs changed, no pattern text changed). `R6` and `N13`
remain open as you listed them.

## Where we disagree, or would like a second look
1. **Bespoke layout rules are not only a symptom of missing bending.** Several
   (spines, leaves, corner mitres) encode how crocheters pin a piece, which no
   bending term supplies. We expect bending to remove some rules, not most. The
   experiment will say.
2. **"Tautological" is too strong for pieces with solid rounds.** There the
   blocked solve does reject crowded rounds without any layout rule knowing about
   them. For open lace we accept the criticism in full.
