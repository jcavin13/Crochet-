# F. Tests and history (questions 8 and 9), audit 2026-12-22, commit 1ba87e9

Scripts: `F/` beside this file (`mut.py`, `mut2.py` = the breaks and their runner; `probe/` = behaviour probes; `mut_<ID>.log`,
`group2.log`, `labgroup.log` = raw output). "ran" = I ran it; "read" = file:line; "inferred" = not demonstrated.
**No prediction in the app has been compared with real crochet.** Where I call the model wrong, it is wrong against its own nominal stitch sizes.
Branch `claude/new-session-1jt15o` (the new text freeze and the compiler fix) was looked at only where stated.
To run a probe, copy it into `F/clean/app/scripts/` (an unmodified copy of the commit) and run it from `F/clean/app`.

## Findings

| id | severity | area | claim | how known | reproduction |
|---|---|---|---|---|---|
| F1 | high | blocked view | Rounds of `(dc, ch 1, dc, ch 1) in next st` on a flat sc disc read "blocks flat" with 1.3 to 1.6 times the stitch width that fits (4 to 8 rounds): 468 mm of dc on a 310 mm circle at 6 rounds, 46 of 72 dc lying closer than half a width to another. `(sc, ch 5, sc)` in each of 24 sts, +300 % by the count rule, also reads "Blocks flat". The message then says "the simulation finds room for it in the plane", which is false. It does carry the disagreement note. Same family as report A (A1-A4, A10); new here: the cause for chains below | ran | `npx tsx F/probe/vmesh.ts` |
| F2 | high | blocked view, P15 | The white cosy rosette dispute can be settled by arithmetic, against the simulation. Its Rnd 4 is 48 sc x 3.6 mm = 172.8 mm on a circle of 106.7 mm; 81 % of its stitches overlap in the solved layout. Cause: `blockflat.ts:531-532` drops every chain bar whose two ends share one stitch, so such loops get no contact and are not named as "not judged" | ran + read | `npx tsx F/probe/cosy.ts` |
| F3 | medium | saved data | My yarns and My motifs can be wiped. If one storage read fails, `loadPersistent` marks the empty list as loaded and the next "add" writes a list with only the new item. The same happens if an add comes before loading ends. Not in `issues.md`; not covered by report E | ran on the store functions; how often a browser fails a read is unknown | `F/probe/persistent.test.ts`: before `old1, old2`; after `[{"id":"new"}]`, both cases |
| F4 | medium | tests | 15 of 44 deliberate breaks change what the crocheter sees and no test notices (table below). Worst: a 33-stitch float reported as 2 with no warning; a short row that holds 5 stitches the pattern does not have; a second piece silently taking the first piece's colour | ran | table below |
| F5 | medium | CI | `make lab-check`, which the README offers as proof that the reports are reproducible, fails on a clean checkout: `project_picot_flowers` and `project_picot_squares` have no `lab.json`. No workflow runs it. Behind it, the lab says one join of `project_picot_squares` **puckers** (strain 2.86, overall "not flat"), recorded nowhere. Still so on the new branch | ran | `cd lab && uv run python -m crolab.fixtures --check` -> rc 1, `STALE missing` twice |
| F6 | medium | deploy | A push to `main` publishes even when the lab job is red: `pages.yml` does not wait for `ci.yml`. Nothing opens the built site before it goes live | read | `.github/workflows/pages.yml` |
| F7 | medium | README | Out-of-date claims, some of them about how far the verdicts can be trusted (list below) | read | `README.md:34,129,135,186` |
| F8 | low | privacy | The owner's account name is still in two tracked files, although the hand-off says the link was removed because it shows the name: `docs/audit/AUDIT_BRIEF.md:13`, `docs/handoff/RESUME.md:86` (:85 on the new branch) | ran | search the tree for the account name |
| F9 | low | provenance | `data/MANIFEST.csv` calls itself an inventory of every file in `data/`; the 39 files in `data/pixel/` have no row. The proposed rows (`MANIFEST_PROPOSED.csv`) were never merged and nothing checks it | ran | compare the file list with the first column |
| F10 | low | spec | `spec/flatness.md:654` says display callers pass rule v0.4.4; `chart/layout.ts:239` passes none, so the chart's band uses v0.4.3 (report B, B8) | read | - |

## Question 8: the tests

44 breaks, one at a time. Each ran the folders that should notice and, for compiler and generator breaks, `presets:freeze --check` and
`fixtures --check`. Survivors were then applied together and run through the whole of project, yarn, edging, motif, features, chart, app, generate and
sim (2,000+ tests); that run failed once, for the roll-stitch break, which I moved to "caught". After it was taken out `blocked8.test.ts` passed.

**Caught (18):** T2 edited import keeps the old graph; T3 grid count ignores rows; N1 printer drops `, ch N`; N2 drops "Fasten off"; G1 unworked-stitch warning silenced;
G2 `between` reversed; P3 row numbers on the wrong edge; L2 "ruffles" read as cup; F1 polygon tolerance; F2 corner advice inverted; F3 oval side tolerance;
F4 roll-stitch height (only `sim/blocked8`, not flatness); S1 shear across the seam; S3 side fullness; S7 pin template mirrored; S8 small rounds not named; C3 closing loops; E4 picot count.

**Not noticed, and behaviour really changes (15):**

| break | file | shown change (original -> broken) |
|---|---|---|
| P1 float across the round's seam undercounted | `pixel/checks.ts` | longest float 33 with a warning -> 2, no warning |
| G3 short row: held stitches picked up when the row between was not turned | `graph/compile.ts` | Row 4 has 5 -> 10 stitches |
| G4 a new piece inherits the last piece's colour | `graph/queries.ts` | piece Q: default yarn -> colour A |
| T5 a write made while storage is loading is lost | `store/persistentState.ts` | the guarantee is a comment in the code; no test |
| P5 resizing rounds by index | `pixel/planner.ts` | half-and-half picture 12:6 24:12 -> 12:9 24:18 |
| P2 floated yarn also counts the stitch's own yarn | `pixel/checks.ts` | 19.23 m -> 21.25 m |
| Y1 one turning chain too many | `yarn/calibrate.ts` | tr swatch, 10 x 6: 20 -> 24 turning chains |
| S5 disagreement note dropped when the count rule says "cups" | `sim/blockflat.ts` | `vintage-clark-button-5` loses "the two disagree - a swatch would settle it" |
| F5 crowded rings only ruffle past the blocking tolerance | `flatness/index.ts` | 14 rings of ch 14 on 7 rounds: class ruffle -> cup, while the message still says "will ruffle" |
| S2 padding ring twice as thick | `sim/network.ts` | total rest length 953.6 -> 1001.1 mm. The test calls `paddingBulk` itself |
| E1 one cut measured instead of three | `generate/size.ts` | 4 of 40 seeds give another design |
| N3 ordinals 11st, 12nd, 13rd | `notation/printer.ts` | "11st ch" in the printed text |
| L1 swatch fit through the origin | `crolab/fitting.py` | 5.00 -> 5.13 mm per stitch. The edge effect goes into the stitch size: this is the code your swatches will use |
| L6 every stitch gets sc's stiffness | `crolab/fitting.py` | dc 0.8 -> 1.0, ch 0.35 -> 1.0 |
| L3 ring area taken at the outer edge | `crolab/curvature.py` | Rnd 1 area 121 -> 242 mm2 |

**Not noticed, but I could not show a change that matters (11):** T1, T4 (practically unreachable); S4, S6 (identical on 69 pieces); L5 (the same break as S6 in the lab);
E2, E3 (identical on 40 seeds); C1 (identical on 14 side rows); C4 (last 12 tiers printed identical); L4 (one number moves by 0.0001).
C2: the chart check's 50 % limit can go to 95 % unnoticed. Its only failing example is 100 % tangled and the right ones are under 10 %, so the limit is untested in between.

L1, L3, L4, L5 and L6 together pass the whole lab suite: `418 passed in 798.81s` (`F/labgroup.log`).

**Would the new text freeze have caught them?** I ran `texts.test.ts` from the new branch against the four compiler and graph breaks. It catches G2 (already caught).
It misses **G3 and G4**, the two unnoticed ones, and G1 (a warning; `core/notation` catches that). G3 needs a short row followed by `do not turn`, which
no frozen text has: adding that text closes it. G4 is outside the compiler (`queries.ts`), so a stitch fingerprint cannot see it.

    BASE  Tests 3 passed (3)
    G1    Tests 3 passed (3)      G2  Tests 1 failed | 2 passed (3)
    G3    Tests 3 passed (3)      G4  Tests 3 passed (3)

**Tests that cannot fail or are too wide (read):**
- `sim/blocked10.test.ts:22`, `chart/layout.test.ts:90`: `return` without a check if the file is missing or does not compile. `lab/tests/test_fixtures.py:55` skips when `lab.json` is missing; that is how F5 stayed hidden.
- `sim/blocked6.test.ts:257`: `.not.toBe('will not block flat')` still accepts "not judged".
- `spec/sim_config.json:11`: cross-simulation tolerance 0.12 against values such as 0.0032 and 0.0184. The class check beside it still bites; the number check does not.
- `sim/blocked8.test.ts`: the padding test uses the function under test as its reference (break S2).
- `sim/audit.test.ts` pins "blocks flat" for the cosy rosette, which F2 says is wrong. The lab parity tests compare two copies of the same method, so they catch slips, not wrong physics.

**Workflows (read).** The app is checked before publishing (types, fixtures, whole test suite, build). Not checked: the lab; the built site in a browser (`offline:check` exists but is unused, and
report E found it fails on a good build); `crolab.fixtures --check`, `crolab.reports --check` and `sim:corpus --check`. The deploy job has no timeout. Actions are pinned by tag, not commit. There is no
dependency-update configuration. Good: `npm ci` and `uv sync --locked`; all 503 locked packages have an integrity hash and come from npmjs.

## Question 9: earlier audits

**Rows marked fixed that are only partly fixed**

| row | state now |
|---|---|
| Audit 1, 4.3: "+100 % never reads blocks flat: confirmed and fixed" | True for the cases in `audit.test.ts`, not in general: F1 |
| Audit 1, 1.1 P1 and audit 2 (a)/(b): "a round with nothing measurable is named not judged" | Loops with both ends in one stitch are dropped without being named: F2 |
| "`.not.toBe` assertions replaced" | Done in `blocking.test.ts`; one remains, `blocked6.test.ts:257` |

**Rechecked and fixed (ran):** about 20 of audit 2's notation cases (`probe/audit2_notation.ts`, `zz_n2.ts`): typed partial counts, unworked foundation, skip scan, roll-stitch count, post stitches, trailing groups, `sk 0`,
picot row cursor, ch-3 turn, same-stitch unit, `between`, leg loops. **Read:** generator border list, clamp order, piece-name trim, monotone lower limit, loop placement guard. The refuted "wave rounds" row stands.
**Still open, low:** `(99 ch)` on a foundation of 10 gives only an information note; a beginning `ch 3, dc2tog` counted as a cluster gives a count error (the spec discusses this).

**The addendum's questions**
1. *Does the new contact rule remove the blind spot?* No, it moves it. Confidently wrong inputs: F1. Bars with both ends in one stitch still have no contact (F2).
2. *Cosy rosette: who is right?* The simulation is wrong by its own widths (F2). Even packed as tightly as the count rule allows, the round is 82 % over. A swatch is still needed for whether the nominal width is right.
3. *One cause for the disagreements?* At least two. Where the count rule says "ruffles", solved stitches overlap (cosy 81 %, gap wheel 39 %, irish rosette 31 %, fringe wheel 20 %, trefoil 4 %). Where it says "cups", overlap is 0-15 % and is not the cause; probably slack loops let the ring sit further in than the count rule assumes (inferred). Overlap alone is not a clean test: some undisputed pieces overlap 20-33 %.
4. *"45 of 45 flat states have more energy": evidence?* No. A flat state is one of the states the 3D solver may choose, so its energy cannot be lower than the true 3D minimum; the pieces that agree show it too (13 of 13). Only the strain, 4.1 % against 0.9 %, is evidence, and it rests on nominal rest lengths.
5. *Add bending now?* Too early: stiffness is unmeasured, and the docs say the simple form ruffles solid flat pieces (inferred).
6. *The one measurement most worth making?* The width-to-height ratio of one stitch from one relaxed flat piece, to about 1 %; the misfits to separate are about 4 % against 1 %.
7. *Rows not really fixed?* The three above.

**README (F7).** "16 corpus patterns ... agrees on 12" (the linked report has 88 and 26, with 18 of 70 flat); "Thirteen vintage doilies"; "all 20 vintage doilies block flat or firm" (the report has 66 of 72); "nothing is published until it is merged" (it has been);
"treats every round as a circle" (polygon rules exist); notation "3.9-3.15" (3.17 exists); the pixel designer is missing. `docs/issues.md` P1 says "12 of 48".

**Licences and personal details.** Every manifest row points to an existing file. Every vintage corpus file has a licence header, a web source and a matching year. 73 `after-vintage-*` presets have an empty source address. There is no LICENSE file (known, D1).
No e-mail addresses, home paths or GPS data in tracked files (281 images checked). Two phone screenshots name an Android build. Commit metadata holds the owner's personal e-mail (38 commits).

## Not looked at
Whole lab and app suites on unbroken code; the 2,000 lines of `texts.json`; whether each manuscript licence claim is true at its source (no network); GitHub settings such as branch protection; older-branch history; rows of the earlier audits marked "not examined"; a real browser failing a storage read.
