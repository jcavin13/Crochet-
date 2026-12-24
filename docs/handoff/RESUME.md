# Resume here (lead agent, updated 2026-12-22)

Read this first. It replaces the "State right now" part of
`docs/handoff/session_context_2026-12-11.md`; that file still holds the standing instructions,
the integration steps and the pixel history, all still valid unless changed below.
The owner is not named here on purpose.

## State

- `main` holds everything up to pull request #43; see `git log origin/main`. In flight 2026-12-22: physics and blocking audits
  (reports go to `docs/audit/2026-12-22-physics/`) and a realistic yarn look for the 3D views.
- 243 presets (the original 241 unchanged; 2 new `after:…@2` reconstructions). Freeze check must
  report 243.
- Decisions run to row 104 in `docs/decisions.md`; open items are in `docs/issues.md`
  ("Internal audit 2026-12-22" is the newest section).
- Local worktrees under `.claude/worktrees/` (pixel-r3, pixel-fix, agent-*) are leftovers from
  merged work; safe to ignore. Scratchpad contents may be gone after a container restart.

## What landed on 2026-12-11 (all merged and deployed)

| PR | Content | Decision |
|---|---|---|
| #29 | Polish: "Pattern details" block for header lines (display only), rows glyph, plain wording, contrast and 44 px targets | 88, 89 |
| #30 | Notation 3.17: Clones knot, `working over <chain space>` joins (`around`), rounds over a cord or ring (`over`); 1,645 built-in texts byte-identical | 91 |
| #31 | Charts: upright increase crosses, no float after seated loop rounds, sharper circle-to-square corners | 92 |
| #32 | Generators: doily v8 / engine 8 (mirror kept at size 46 → 81 % at 15 cm), mandala v6, symmetric ovals (D2), same seed same design within a session | 93 |
| #33 | Blocked view: 2 helper workers solve ahead, bit-identical results; browser 13–36 % faster on lace | 94 |
| #34 | Pixel crochet designer (flat and round; colourwork, filet, relief), labelled New via `PIXEL_IS_NEW` in `app/src/app/newFeatures.ts`; round pieces carry a "prediction" note | 90, 95 |
| #35 | Catalogue rebuild: after-presets built from append-only pins (`app/src/app/frozen/after-pins.json`, tripwire test), 2 new presets, vintage "more like this" v4 | 96 |

## What landed on 2026-12-21

| PR | Content | Decision |
|---|---|---|
| #36 | App leftovers: no lost typing, shorter corner-to-corner lines, larger tap areas; lab reports join split kernel output (was a random CI failure); audit 3 brief | 97 |
| #37 | Charts draw Clones knots and the cord or ring under stitches worked over it | 98 |

## What landed on 2026-12-22 (fixes from the internal audit)

| PR | Content | Decision |
|---|---|---|
| #38 | Compiler: groups repeated over places; first exception to decision 65 | 99 |
| #39 | Frozen pattern texts (`npm run texts:freeze`), swatch task 14, audit reports | |
| #40 | No lost work with two tabs, on reload or on restore; damaged items set aside | 100 |
| #41 | Every chart checked against its stitch graph, with a notice when it does not match | 101 |
| #42 | Tests for breaks nothing noticed; the site deploys only if the lab tests pass too | |
| #44 | Five misread phrases fixed: second exception to decision 65 | 104 |
| #43 | Seeds repeat, doily v9 / engine 9 obeys its settings, large designs in a worker; blanket chart rows stay straight | 102, 103 |

## Audits

- Internal audit of 2026-12-22 (six reports): `docs/audit/2026-12-22-internal/`.

- Audit 1 and audit 2 are filed at `docs/audit/2026-12-08-independent-audit.md` and
  `docs/audit/2026-12-08-independent-audit-2.md`. On 2026-12-21 the owner re-uploaded both; they
  are byte-identical to the filed copies (nothing new).
- Responses: `docs/audit/2026-12-08-response-to-audit1.md`, `2026-12-09-physics-response-table.md`;
  the physics addendum brief is `docs/audit/PHYSICS_ADDENDUM_BRIEF.md`.
- Who the auditor is: not recorded anywhere; the briefs address an unnamed reviewer and the owner
  never said (asked 2026-12-21). The auditor's reply to the physics addendum is still awaited.
- Gemini is a separate outside agent (yarn-level blocking report and engine, pixel hand-offs);
  nothing ties it to the audits.

## Waiting on the owner

- Swatches (`docs/guides/gauge_measurement_sheet.md`, tasks 1 and 14 first, then 9, 4, 8, 13a–b). They gate: any
  flatness retuning (v0.4.4 stays), physics changes, the 5 held-back catalogue rebuilds, and
  removing the New label from round pixel pieces.
- D1 code licence (`docs/licence_options.md`); D9 GitHub link on the About page (keep removed
  without say-so).
- Audit 3: the owner lost track of the earlier audit, so a new self-contained package went to them on
  2026-12-21 to give to Gemini (brief: `docs/audit/AUDIT3_BRIEF.md`; runnable snapshot of `c6b1e9b` plus the
  prior audits). It replaces waiting for a reply to the physics addendum. When the report comes back, re-run
  its reproductions before believing any number (Gemini's yarn-engine figures did not hold up).
- A look at the live site (cannot be loaded from the container).

## Biggest open items (details in `docs/issues.md`)

- Pixel: verify round pieces in yarn; round colourwork drift (~0.9 cell by round 7 if increases
  spread evenly); round relief trade-off; long C2C lines; flatness and 3D don't read notation
  3.17's `over: ring` yet (hoop-mounted pieces need it).
- Notation 3.17 follow-up: ring keeps its size in flatness/sim.
- Charts: mandala 6 round 13 and rosette-8 round 12 stems a little longer; C-inc-lean (option c);
  long stems on flower-4, star-petals-8, point-star-6, cosy-rosette-8 r4, Irish doily r8.
- Generators: G10 remaining losses (one-stitch petal rings ~17/200, star lattice 6); oval with
  extra side increases: count rule says ruffle, blocking sim says flat (report only).
- Catalogue: 5 better rebuilds held back by the flatness check (Corticelli, H&M, Orr match their
  sources' own ruffles; Mee wedge wheel cups; Kerzman square rebuild ruffles while source is flat).
- Blocked view: node vs Chromium differ in last bits (pre-existing, verdicts agree); P26–P27, A7.
- App: CYC weight labels, "Symmetry group" tooltips, inline links under 44 px.
- Test infra: heavy property tests time out at 60 s under parallel load (pass alone).

## Working notes

- GitHub: `gh api` REST only. PR create `-X POST repos/{owner}/{repo}/pulls`; checks via
  `commits/<sha>/check-runs` (12 checks normally; the pixel PR had 18); merge `-X PUT …/merge`.
- Load: keep to one heavy process at a time; the container restarts under load.
- Model change: the owner is upgrading the lead model; commit trailers follow whatever attribution
  reminder the new session gives.

## In flight, 2026-12-22 (later)
- Live: yarn look (decision 105), Free view form start (decision 106).
- Owner approved five physics fixes, spec and references included, merge when green: crossed legs in turned rows (E3), shape axis (E5), join reference distance (B2), boundary pins inside the fabric (B5), the yarn's step from a round's join to the next round (off-centre middles). Show the owner the list of changed blocking results and shape words before merging each part.
- Owner approved more realistic bobbles and post stitches, merge when green; show the pictures first.
- **Then three cycles, asked for by the owner:** audit the blocking of a large, varied set of lace pieces, note what goes wrong, fix it, merge when green, and start again on the merged code. Each cycle: a fresh sample (doilies, mandalas, snowflakes, motifs, filet, edgings, ovals, squares, leaves, pineapples, layered, joined projects, newly generated designs as well as library pieces), pictures looked at as well as numbers, the same measures each time so cycles compare, and a check that earlier fixes still hold.
- 2026-12-22 state: all five fixes are merged or in their pull request (decisions 108-113, 115). Cycle 1 has begun: tool in `docs/audit/lace-cycles/README.md`, first two fixes are decision 114.
- 2026-12-22 evening: #50 to #53 are live (decisions 114 to 118). Owner said: merge the plate and Irish doily fix (branch `worktree-agent-accf121672bbcfb38`, note N34) and the loop wheel fix (branch `worktree-agent-aeccd24485d2af7d3`) when green, each after its pictures and changed results have been shown; then rerun cycle 1 on the merged engine, send its summary, and start cycle 2.
- The owner may do a human audit of ten pieces (list given in chat 2026-12-22): their remarks go into the cycles.
- Limits in the cycles: no change to the flatness rule, thresholds or yarn stiffness before swatch data (decision 64); no change to frozen presets or to how a pattern compiles. Findings that need one of these go on a list for the owner.

## Update, 2026-12-22 (cycle 2 running)

- PR 54 (N34 + N35, decisions 119 and 120) is merged and live. The cycle 1 summary has gone to the owner.
- Cycle 2: sample `docs/audit/lace-cycles/samples/2.json`, measured as `results/2-before.jsonl` (74 of 129 pieces without a flag). Round pieces and motifs: worktree `agent-aeccd24485d2af7d3` (notes N36 on). Frames, edgings, joined squares: worktree `agent-accf121672bbcfb38` (notes N40 on).
- Owner's instruction: show the before and after pictures with every changed result, merge cycle 2 when green, then start cycle 3 the same way; one overall summary at the end.
- Held out: N43 (a short row spread over the row it is worked into) turns three roll-stitch edgings to "will not block flat". It rests on an unmeasured roll stitch width. The owner decides after seeing the numbers; "merge when green" was given for the cycle 2 fixes before that decision, so ask about N43 by name.
- After cycle 3 (owner, approved with "merge when green"): four pixel designer improvements: (1) select, move, copy, flip, paste; (2) a stamp library with repeats (hearts, stars, flowers, cats, borders; original drawings); (3) a live yarn view beside the grid in true stitch proportions; (4) yarn needed per colour, with balls and rough cost. Existing patterns and saved designs must not change; "New" label stays. Then mosaic crochet (owner, 2026-12-22: "add mosaic crochet after those four") as its own project: one colour per row, tall stitches dropped over earlier rows; check first whether the notation can express it, and bring any notation change to the owner before building; public-domain or original designs only. Merge approval was given for the four, not stated for mosaic: show it first. Suggested later, not approved: shapes and text, mixed techniques, shaped pieces, hoop-mounted pieces, better photo import, float warnings, shorter text, the round drift fix.

## Update, 2026-12-22 (cycle 2 up as PR 55, cycle 3 started)
- PR 55 = cycle 2 (N36, N37, N40-N42, N44; decisions 121-123). Merge at green (approved), confirm live, tell the owner.
- Cycle 3 sample drawn (`samples/3.json`), run `3-before`. Compare earlier samples with `2-final`, `control-final2`, `1-final2`.
- Owner approved TESTING N43 (db2c79e on `worktree-agent-accf121672bbcfb38`) together with the course spring from a short to a taller stitch
  resting at its true length. Show every changed verdict and pictures BEFORE merging; merging it is not approved yet.
- PR 55 merged (73f5474) and live. Owner: merge the cycle 3 frame and round fixes at green (approved). N43 + N45 (roll stitches, sc-to-tall
  step) is NOT part of that: show results, then ask.
- Cycle 3 agents: `aeccd24485d2af7d3` round pieces (N50+); `accf121672bbcfb38` N43+N45 test, then frames (N46-N49, branched without N43/N45).
- 2026-12-23: cycle 3 round pieces (N50, N51, decision 124) merged into `engine-merge` and up as a pull request; merge when green (owner approved). Next: agent accf...'s roll-stitch test (show, do not merge), then its cycle 3 frames.
- 2026-12-23: PR 56 (N50, N51) merged and live. Roll-stitch test N43 + N45 done: branch `worktree-agent-accf121672bbcfb38`, commits db2c79e and 47a6b5c, NOT merged. Edgings much better; round pieces wavier (28 pieces worse on the wave measure, 3 better) and two mandalas turn to `will not block flat`. Proposed to the owner: keep both rules for pieces worked in rows only, re-test, then merge; `blocked10` "crosswise insertion" then needs 5.1 % where its test allows 5.0. Await the owner's answer.
- The agent is now on the cycle 3 frames, branch `cycle3-frames` from `engine-merge`, without N43 / N45, notes N46-N49.
- 2026-12-23: the owner answered "Follow your heart" to the proposal above: APPROVED to limit N43 + N45 to pieces worked in rows, raise the `blocked10` crosswise-insertion allowance from 5.0 % to 5.5 %, and merge when green, provided round pieces stay exactly as they are and the other tests pass. Agent aeccd24485d2af7d3 builds it on branch `rolls-rows-only`.
- 2026-12-23: cycle 3 frames done and reviewed (branch `cycle3-frames`, commit 425dc92, N46-N48; N49 tried and dropped). Not shipped alone: N48 makes the preset `roll-fans` look worse (longest stitch 6.4 to 16.9 times its height), which rows-only N43 + N45 should mend. Agent aeccd24485d2af7d3 merges `cycle3-frames` into `rolls-rows-only`, measures both together and reports; then one pull request for both, merge when green.
- 2026-12-23: the owner asked to attempt all three remaining frame and edging faults: shells crossing taller rings (`edging-121901`), the raised sc seam (`project_hex_halves`), the open sewn corner of frames. Agent accf121672bbcfb38, branch `cycle3-seams` from `cycle3-frames`, notes N52-N54, one commit each. Show pictures and changed results, then merge when green. The three-cycle summary waits for this.
- 2026-12-23: frames and rows-only roll-stitch rules combined (decisions 125, 126), pull request open, merge when green (owner approved).
- 2026-12-23: PR 57 merged (site update running). The owner approved merging the three extra fixes (N52-N54, branch `cycle3-seams`) when green; send before/afters and changed results first, and drop any one that is not sound. Then the three-cycle summary, then the four pixel designer improvements.
- 2026-12-23, owner's standing requests for what follows: show the three extra fixes before and after; start the four pixel designer improvements as soon as those are merged; send phone and computer screenshots of each; merge the pixel improvements when green; then mosaic crochet, showing the first designs (grid, chart, yarn picture, one written pattern) BEFORE merging it.
- 2026-12-23: the owner approved a clear Flat / Round switch at the top of the pixel designer, next to the drawing (round pieces are now only found in the Technique menu). First item of the pixel designer work. Switching must not lose a drawing: going back restores the picture as it was, or undo does.
- 2026-12-23: N52-N54 reviewed and shown to the owner (decision 127), pull request open, merge when green. Then: three-cycle summary, then the pixel designer (Flat / Round switch first).
- 2026-12-23: PR 58 merged and live; the three lace audit cycles are finished and summarised to the owner (228 to 251 of 422 pieces without a visible fault). Pixel designer work started: agent a241ead7d5bbaadaa (Flat / Round switch, select tool, stamps; screenshots in scratchpad `pixel-shots-a`) and agent a74a7820f00f06c45 (live yarn view, yarn amounts; `pixel-shots-b`), each in its own worktree from `engine-merge`. Review, send screenshots, combine, PR, merge when green (approved). Then mosaic crochet: show the first designs before merging.
- 2026-12-23: the owner asked to fix the bowls collapsing in "On a table" next. Agent accf121672bbcfb38, branch `table-bowls` from `engine-merge`: start such pieces from their own form; no change to weight or stiffness (swatches). The owner approved merging it when green (2026-12-23), after pictures and changed results are shown; this does not cover a change of weight or stiffness. Runs beside the two pixel agents.
- 2026-12-23: bowl fix stopped, nothing to merge (decision 128); waits for swatch task 10. Asked the owner whether to show bowls in their free shape in the table view, labelled as such, until then.
- 2026-12-23: the owner approved the labelled standing view ("Free shape, set on a table. The app doesn't know yet how much it would slump.") for hollow shapes, merge when green. Agent accf121672bbcfb38, branch `table-standing`. View only; replaced once swatch task 10 is measured.
- 2026-12-23: pixel drawing tools (Flat / Round switch, select, stamps) reviewed, screenshots sent; agent a241ead7d5bbaadaa polishes the small flower, phone layout and a round resize bug (branch `worktree-agent-a241ead7d5bbaadaa`). Then combine with the yarn view and amounts, PR, merge when green (approved).
- 2026-12-23: yarn view and yarn amounts reviewed (branch `worktree-agent-a74a7820f00f06c45`), screenshots sent; agent a241ead7d5bbaadaa joins both halves after its polish and tests the whole page. Then PR, merge when green (approved).
- 2026-12-23: mosaic starts once the pixel designer is merged (owner). Notation check on small test patterns: overlay mosaic needs **no notation change**. These compile to the intended stitches:
  - a row worked from the same side: `Row 2 (B): do not turn, sc in blo of each st across. (6)` (`turned: false`, starts at the first stitch of the row below);
  - the drop-down stitch: `dc in flo of next st 2 rows below` (lands on the stitch in the same column, front loop, and the row goes on in the next column).
  - Without `do not turn` a row is turned even when labelled `(RS)`, so the generator must write it in every row.
  - Not accepted: "in front loop of", "corresponding st", "free loop of", "join A with sl st in first st". Use the forms above.
  - Not yet checked: how the chart, yarn view and blocking draw a dc two rows down, a cut yarn at every row end, and a border over the ends.
- Owner wants to see the joined pixel page, then the first mosaic designs (grid, chart, yarn picture, one full written pattern, the rules) before mosaic is merged.
- 2026-12-23: owner asked for a real attempt at simulating stuffing in amigurumi. None existed (only the design in `docs/amigurumi_notes.md` section 5; issues A2, P3). Agent aeccd24485d2af7d3 builds an extra "Stuffed" view for closed pieces, branch `stuffing`. Everything else must stay bit-identical. Show the owner pictures first; merging it has not been approved yet.
- 2026-12-23: owner approved merging the Stuffed view when green, and wants the pictures when ready. Leave out shapes that do not look convincing. The approval covers the new view only, not changes to other views, spring constants or verdicts.
- 2026-12-23: pixel page joined and reviewed (decision 129), screenshots sent, going up as one pull request, merge when green (approved). Then start mosaic.
- 2026-12-23: PR 59 (pixel designer improvements) merged. Confirm the site update, tell the owner, then mosaic (branch `mosaic`).
- 2026-12-23: standing view reviewed, picture sent to the owner, merged into engine-merge (decision 130), going up as its own pull request, merge when green (approved). Agent a241ead7d5bbaadaa builds mosaic on branch `mosaic`; show the first designs before merging.
- 2026-12-23: PR 60 (standing view) open, merge when green. Mosaic milestone 1 (five designs, one full pattern, the rules) reviewed and sent to the owner; the agent builds the editor, generator, examples and guide on branch `mosaic`. The owner has not yet approved merging mosaic.
- 2026-12-23: PR 59 is live (owner told). PR 60 (standing view) merged; confirm the site update and tell the owner. Open question to the owner: merge mosaic when finished and green?
- 2026-12-23: PR 60 live (owner told). Stuffed view reviewed, pictures sent, merged into engine-merge (decision 131), own pull request, merge when green (approved). Ask the owner: show the right side outside in Free and On a table (V-free-wrong-side)? And still open: merge mosaic when finished and green?
- 2026-12-23: PR 61 (Stuffed view) merged; confirm the site update and tell the owner. Waiting for the owner on: right side outside in Free / On a table (V-free-wrong-side), and merging mosaic.
- 2026-12-23: PR 61 live (owner told). Mosaic finished and reviewed on branch `mosaic` (worktree agent-a241ead7d5bbaadaa, backed up to `claude/pixel-expansion`), engine-merge merged in, 526 pixel, 3D and app tests pass. Added on top: cut yarn is no longer drawn across unturned rows. Not merged: waits for the owner's yes. Also waiting: right side outside in Free / On a table.
- 2026-12-23: the owner said yes to both "if that is the common convention": merge mosaic when green (decision 132, own pull request) and show the right side outside in Free and On a table (V-free-wrong-side; mirror image only, same sizes and verdicts), its own pull request after that, merge when green.
- 2026-12-23: PR 62 (mosaic) open, merge when green (approved). The right side outside (decision 133) is built and tested in engine-merge, NOT pushed to the dev branch until PR 62 is merged; then its own pull request, merge when green (approved).
- 2026-12-23: the owner asked for (1) stuffed mushrooms and skirts (agent aeccd24485d2af7d3, branch `stuffing2`) and (2) a hat builder (new agent, branch `hats`; first milestone: core and seven designs, then the page). Both start from engine-merge, neither is pushed. Merging of either is not yet approved: show the pictures and ask.
- 2026-12-23: PR 62 (mosaic) live, owner told. PR 63 (right side outside) merged; confirm the site update and tell the owner. Running: branches `hats` and `stuffing2`.
- 2026-12-23: PR 63 live, owner told. Hats milestone 1 reviewed (branch `hats`, bbb8846: core, seven designs, 1080 hats measured), contact sheet sent; the same agent now builds the page. Asked for: tidy counts within 3 %, clearer texture bands, dark inside in 3D (after `stuffing2`). Owner asked about ease (regular 6 % smaller than the head, snug 10 %).
- 2026-12-23: branch `stuffing2` reviewed (mushrooms, skirts, brims, ovals in the Stuffed view), backed up on `claude/pixel-expansion`, pictures sent; NOT merged, the owner was asked. Next decision number 134. Open with it: a "hold the body upside down" line for hanging skirts and a warning for a skirt narrower than the body below it (AM-skirt-side, AM-narrow-skirt).
- 2026-12-23: owner approved merging `stuffing2` and adding the upside-down line and the narrow-skirt warning, merge when green (decisions 134, 135). In one pull request from the development branch. Next decision number 136. After it merges: tell the hat agent (a551db6dcec1f6c05) to merge main and make hats dark inside.
- 2026-12-23: PR 64 (stuffed mushrooms and skirts, skirt line and warning) merged; confirm the site update and tell the owner. Running: branch `hats` (the page).
- 2026-12-23: PR 64 live, owner told. Hat designer finished and reviewed (branch `hats`, 0e9bb04, main merged in, backed up on `claude/pixel-expansion`), pictures sent; NOT merged, the owner was asked. On merging: decision 136, HAT-1 to "built", new issue for brims (the filling pulls a brim down and in: bucket 2 to 8 %, sun hat 7 to 14 % too narrow at the edge; fix: end the filling at the band and hang the brim like a skirt). Open for the owner: ease, tidy counts (bucket hat 54.6 cm for a 56 cm head), swatch or a real hat.
- 2026-12-23: owner approved merging the hat designer when green and fixing the 3D brims (pictures before merging the brims). `hats` merged into the development branch (decision 136); the brim fix is on branch `hat-brims` (agent aeccd24485d2af7d3). Next decision number 137.
- 2026-12-23: PR 65 (hat designer) open, merge when green. Owner approved in advance: merge the brim fix (`hat-brims`) when green, and wants the before-and-after pictures when they are ready. Hold it and say so if a brim looks worse than before or any other piece changes. (This line is pushed to `claude/pixel-expansion` only, so that #65's checks are not restarted.)
- 2026-12-23: owner asked for earflaps in the hat designer after the brims (issue HAT-flaps has the findings). Plan: accept `sk n sts of Rnd N of <piece>` in the parser; two flaps as own pieces, placed for the wearer's ears (gap at the back smaller than at the front), depth by head size, optional edging and ties (never ties for a baby hat); drawing; hang them in 3D. Show pictures and ask before merging.
- 2026-12-23: PR 65 (hat designer) merged; confirm the site update and tell the owner. Running: `hat-brims`. Then earflaps.
- 2026-12-23: PR 65 (hat designer) live, owner told. Owner approved in advance: merge the earflaps when green; wants pictures when they are ready (front, side, back; baby, child, adult; one written pattern). Hold them and say so if they look wrong or if any existing pattern compiles differently.
- 2026-12-23: brims in 3D done (`hat-brims`, decision 137), pictures sent, merging when green as approved. Next: earflaps on branch `earflaps` (worktree agent-a551db6dcec1f6c05; has the notation fix f8e9dc0, merge main into it first). Next decision number 138. Open: HAT-brim-drawing (the side drawing shows brims a little too flat).
- 2026-12-24: PR 66 (brims) open, merge when green, then tell the owner. Earflaps in work: branch `earflaps` (agent a551db6dcec1f6c05: core, page, drawing; ties only from "Teen, adult S" up) and `flaps-3d` (agent aeccd24485d2af7d3: hanging them in 3D); merge both when green after sending pictures. After the earflaps the owner wants HAT-brim-drawing fixed (draw a brim as an even cone of its counts, as 3D shows it: `features/hats/drawing.ts`; compare the drop with 3D for all sizes); show before and after, ask before merging.
- 2026-12-24: PR 66 (brims) merged; confirm the site update and tell the owner.
- 2026-12-24: owner approved in advance: merge the brim drawing fix (HAT-brim-drawing) when green, no need to ask again; still send before and after. Hold it and say so if patterns, counts or sizes would change or a drawing looks worse.
- 2026-12-24: PR 66 (brims) live. Owner asked about spherical lace, with a designer's pattern booklet as an example (technique only: never copied, named or added to the repo). Try-out made (issue BALL-1, local branch `lace-ball`, not to be merged), picture sent, the owner was asked whether to build it after the earflaps and the brim drawing.
- 2026-12-24: owner approved building the lace ball designer in parallel (issue BALL-1); show the first designs before merging. Branch `lace-balls` in worktree `lace-ball` (new agent: core, designs, notation for joining the halves right sides out). The "On a ball" view goes to agent aeccd24485d2af7d3 after its earflap work. The example booklet is not to be opened by agents, copied, named or added.
- 2026-12-24: earflaps (branch `earflaps`, c0d8299) reviewed and good; brim drawing fixed on top of it (branch `brim-drawing`, 264deb1, backed up on `claude/pixel-expansion`); pictures of both sent. Waiting for `flaps-3d` (9a01668, running its last checks), then all three go in one pull request, merge when green (approved). Decisions to write: 138 earflaps (where, sizes, ties only from 54 cm and "14 and over", Surprise me version 2, `sk … of Rnd N of <piece>`), 139 flaps in 3D. Lace balls: agent running on `lace-balls`.
- 2026-12-24: earflaps with round tips, brim drawing and flaps in 3D merged into the development branch (decisions 138, 139), in one pull request, merge when green (approved). Next decision number 140. Running: lace balls (`lace-balls`); the "On a ball" view goes to agent aeccd24485d2af7d3.
- 2026-12-24: PR 67 (earflaps, flaps in 3D, brim drawing) merged; confirm the site update and tell the owner. The dark groove on spiral hats is fixed on branch `spiral-groove` (124d650, decision 140, backed up on `claude/pixel-expansion`), pictures sent, the owner was asked whether to merge it when green. Running: `lace-balls` (designs) and `on-a-ball` (view); show the first designs when they are ready.
- 2026-12-24: owner approved merging the groove fix when green (decision 140); in its own pull request. Next decision number 141.
- 2026-12-24: owner likes the first ball drafts and asked for balls worked in one unbroken spiral. Try-out in `docs/audit/2026-12-24-lace-ball/`; asked the design agent for a "one spiral" construction and the view agent to close the slit. PR 68 (groove) open, merge when green. (This note is on `claude/pixel-expansion` until #68 is merged, so that its checks are not restarted.)
- 2026-12-24: PR 68 (groove, decision 140) merged; the site update for PR 67 was still running, the one for 68 follows it. Confirm both and tell the owner.
- 2026-12-24: PR 67 (earflaps) live, owner told; the site update for PR 68 (groove) is running. Owner approved in advance: merge the lace ball designer when green. Send the pictures first (all designs, the spiral ones too). Hold it and say so if a pattern cannot be worked as written, a design looks broken, the spiral slit is still open, or any existing pattern or view changes. Labelled "New".
- 2026-12-24: PR 68 live, owner told. "On a ball" view finished (branch `on-a-ball`, 073032d), reviewed and merged into the development branch (decision 141); goes to main together with the ball designer. `lace-balls` has to merge the development branch (conflicts in graph/compile.ts, notation/parser.ts, notation/printer.ts: both sides extended the skip rule). Next decision number 142.
- 2026-12-24: the first eleven ball designs reviewed (all compile without a warning; every join goes to its own loop, backwards round; ends 174 to 178 degrees apart), pictures and two patterns sent to the owner, `lace-balls` (34dc15c) merged into the development branch (decision 142). The design agent is now building the page (Design -> Lace balls, "New") and improving Slow eddy (swirl hard to see) and Winding ribbon (crowded start). Take in the owner's remarks on single designs. Then one pull request with the view (141) and the designs (142), merge when green (approved). Next decision number 143.
- 2026-12-24: owner: keep all eleven balls, more designs wanted, show the page when it is ready, merge first. PR 69 open (view, joining halves, patterns; no page yet), merge when green. Next pull request: the page (branch `lace-balls`), new designs (branch `ball-ideas`, worktree agent-a551db6dcec1f6c05) and the lifted limit for balls of more than 4000 stitches in halves; show the owner the page before merging it. Golden hashes of "Surprise me" are recorded last, after the new ideas are in.
- 2026-12-24: PR 69 (view "On a ball", joining halves, eleven patterns) merged; confirm the site update and tell the owner. Everything else is on main. Running: the page (`lace-balls`) and new designs (`ball-ideas`).
- 2026-12-24: PR 69 is live, owner told.
- 2026-12-24: owner suggested giving the balls their own section with the premade patterns: a "Lace balls" section on Home (six cards, "All N"), and the designs as frozen presets (`data/presets/ball/`). Asked the page agent. Freeze presets and "Surprise me" only after the new ideas are merged in and the owner has seen the page: a frozen text can never change (decision 65).
- 2026-12-24: owner approved in advance: merge the lace ball page and the new designs when green. Send the pictures (new designs, page, Home section, Slow eddy and Winding ribbon before and after) before opening the pull request; no need to wait for an answer. Freezing the presets and "Surprise me" is part of it. Hold it and say so if a pattern cannot be worked as written, a design looks broken, or an existing pattern or view would change.
- 2026-12-24: **overnight order from the owner: "Work on all 5 sequentially. If you run into some taste issues, do your best and make a note for me. Keep working until you have something to show for each category or I interrupt you".** The five, their order, rules and state: `docs/overnight/PLAN.md`; notes of taste: `docs/overnight/NOTES.md`. Lace ball page and new ball designs first. Do not merge the five to main before the owner has seen them.
- 2026-12-24: lace ball page finished (branch `lace-balls`, c8c28a3), reviewed, pictures sent to the owner, merged into the development branch (decision 143). Still to come before the pull request: `ball-ideas` (new designs; conflicts expected in core/ball: generate, ideas, plan, styles, text; notes for merging: second colour = one line in `features/balls/threads.ts` plus its first test, `orders` is now `suited`, names in `features/balls/words.ts`, "end" instead of "pole"), and the fix that keeps notes when switching US/UK terms. Then, in `app/`: `npm run build && node scripts/ball-cards.mjs && npm run build`; `npx vitest run src/core/ball/generate.test.ts -u`; `npm run presets:freeze -- --only ball` (cannot be undone after release); `npm run texts:freeze`; `npm run presets:freeze -- --check`; the frozen, balls, gallery and core/ball tests. Next decision number 144. Running: `animals` (expansion 1, worktree agent-aeccd24485d2af7d3).
- 2026-12-24: owner added: "After everything do a general app design audit. Make sure the organization and placement makes sense" (number 6 in `docs/overnight/PLAN.md`, after the five expansions).
- 2026-12-24: `ball-ideas` finished (89cf528): thirteen of its fourteen new designs kept (Icicles only as an idea), pictures sent to the owner. The page agent (a1151e898336eb228, branch `lace-balls`) merges them, adds the second colour to the page, and runs the release commands (freeze included) on its branch. Then: review, merge into the development branch, pull request, merge when green (approved), confirm live, tell the owner.
- 2026-12-24, 09:10 UTC: animal builder, first half done (branch `animals`, a80f3d2: sixteen animals, sewing lines, whole animals in 3D), pictures and the bear's pattern sent to the owner; the agent is running its last checks. Then its page. The page agent for the lace balls is still preparing the release (branch `lace-balls`, uncommitted work in `core/ball`).
- 2026-12-24, 09:50 UTC: lace ball release (branch `lace-balls`, 5d6fd23: page, 24 frozen designs, second colour, notes kept when switching terms) reviewed and merged into the development branch (decision 144); in one pull request, merge when green (approved). Next decision number 145 (145 is meant for the animals: sewing lines in the notation, `animals` 4bfdd64). The animal agent (ade9deafb722ced52) is building the page `/animals`; tell it when the lace balls are in, so that it merges the development branch.
- 2026-12-24, 10:00 UTC: PR 70 (lace ball page, 24 designs) open, merge when green. Agents: ade9deafb722ced52 animal page (branch `animals`), a551db6dcec1f6c05 stiffened lace in other shapes (branch `lace-forms`, worktree agent-a551db6dcec1f6c05). (This note goes to `claude/new-session-1jt15o` only after PR 70 is merged.)
- 2026-12-24, 10:13 UTC: PR 70 (lace ball page, 24 designs, second colour) merged; confirm the site update and tell the owner where to find it (Design, Lace balls; section on Home). Agents: a1151e898336eb228 shortens the wait for "Surprise me" (branch `lace-balls`, issue BALL-wait), ade9deafb722ced52 animal page (`animals`), a551db6dcec1f6c05 other lace shapes (`lace-forms`).
- 2026-12-24, 10:55 UTC: the site update for PR 70 failed on a test's time limit only; PR 71 (three minutes per test) merged as a13b507, the site updates again: confirm and tell the owner. New agent: "Paste in almost any pattern" (branch `paste-in`, worktree `paste-in`).
- 2026-12-24, 11:12 UTC: the lace ball page is live (a13b507: CI and Pages green), owner told. Nothing is waiting for main. Next: review the animal page, the other lace shapes and the shorter wait for "Surprise me" as the agents report.
- 2026-12-24, 12:00 UTC: shorter wait for "Surprise me" (lace balls: half the time, one ball ahead, a count and Stop; 145 balls compared, no difference) reviewed and merged into the development branch; in its own pull request, merge when green. Then "Crochet along" (branch `crochet-along`, worktree of the same name).
- 2026-12-24, 13:00 UTC: PR 72 (shorter wait for "Surprise me") merged as 52c82d2, the site is updating. Lace on forms: pictures of all 21 designs and two patterns sent to the owner (branch `lace-forms`, fb264b8); the agent is running its last checks. Agents at work: animal page, lace on forms, pasting, crochet along. Then lace shawls (5) and the design audit (6).
- 2026-12-24, 13:15 UTC: lace on forms, first half reviewed (6,665 tests, six of them ran into time limits under load and pass alone; balls unchanged bit for bit). Decided: one page "Lace ornaments" for balls and shapes; agent a551db6dcec1f6c05 builds it. Decision numbers kept free: 145 animals and sewing lines, 146 lace on forms and the `form:` line, 147 pasting, 148 crochet along, 149 shawls.
- Backups of the overnight branches on GitHub (fast-forward only): `animals` on `claude/pixel-expansion`, `lace-forms` on `claude/seed-contract-phase-1`, `paste-in` on `claude/seed-contract-phase-2`. `crochet-along` has none yet.
- 2026-12-24, 14:22 UTC: PR 72 is live (52c82d2: CI and Pages green), owner told. All four agents are still at work, all in their last stretch: animal page (f8b6689), Lace ornaments page (eef0ad4), pasting (ed2506d), crochet along (3ab10b1). The machine is full (load 13 on 4 cores), so lace shawls (5) start when the first of them reports. Then the design audit (6).
- 2026-12-24, 15:50 UTC: "Crochet along" is finished and reviewed (branch `crochet-along`, 1c99943; 6,658 tests, three ran into time limits under load and pass alone; the counter and crochet-along tests run again by me: 923 pass). Pictures sent to the owner; it waits for their word before it goes to main (decision 148, text in the agent's report: the counter shows the piece itself; the steps now tell every skip). Lace shawls (5) started: branch and worktree `shawls`, scratch folder `shawls/`, milestone 1 is the core and pictures without a page.
- Backup of `crochet-along`: as a second parent in a commit on `claude/pixel-expansion` (`git log --all` finds 1c99943). Later backups of `animals` go there the same way: a commit with the old tip and the new branch tips as parents.
- 2026-12-24, 16:40 UTC: animal page (3bd4e41) and pasting (c115789) reviewed, pictures sent to the owner. Sent back: animals, cheeks run into the eyes (surprise 998017) and wings on furry animals; pasting, a ball without printed counts was misread without a word ("sc 2, inc around" as 2 sc, inc x16), and the page must say which rounds no count confirms. My test set: `scratchpad/paste/mine10.mts`. All finished branches are joined in branch and worktree `together` (engine-merge + crochet-along + paste-in + animals, a4aa0d6; `lace-forms` and `shawls` follow): the design audit (6) runs on it. Nothing of it goes to main before the owner's word for each part.
- 2026-12-24, 17:00 UTC: the page "Lace ornaments" (fb8c208) reviewed, pictures sent. Its agent joins `lace-forms` with branch `together`; afterwards `together` is moved forward to it, then the repairs of `animals` and `paste-in` and later `shawls` come in. Then the design audit (6) on `together`.
- 2026-12-24, 19:00 UTC: the joined app (`together`, fa1d9ce) is checked: typecheck, fixtures, 267 presets, whole suite; its only failures were five time limits under load, which pass alone (limits raised). Lace shawls: first twelve designs shown to the owner (`shawls` 112a6ac); four remarks sent back (pin distance in words and plan, bump at the neck, pale card, uneven repeats). All four agents still at their last checks: `animals` f92c506, `lace-forms` 1601f82, `paste-in` b783fef, `shawls`. Backups: `claude/pixel-expansion` (shawls, animals, together), `claude/seed-contract-phase-1` (lace-forms), `claude/seed-contract-phase-2` (paste-in). The owner has not yet said whether Crochet along, Stuffed animals and Lace ornaments may go live. Next: review the reports, bring all into `together`, order the shawl page, design audit (6).
- 2026-12-24, 19:25 UTC: `animals` (9d375f2: nothing on a face overlaps; surprises keep to what suits the animal) and `lace-forms` (1601f82) are joined in `together` (0b04cd6). Pasting: my second ten unseen patterns gave no silent misreading; three common wordings sent back (unlabelled rounds, a start behind other words, "double every 2nd st"). The design audit (6) has begun: branch `design-audit` from `together`, bigger moves on `design-moves`; my first-look findings are in the order to the agent and come back in `docs/audit/2026-12-24-design/README.md`. Running: `paste-in`, `lace-forms` (last test parts), `shawls`, `design-audit`.
- 2026-12-24, about 20:15 UTC: `shawls` (5ddba0b, core and twelve designs) reviewed and joined in `together` (cd3954c; typecheck, fixtures, 267 presets clean; shared tests running). Now running: shawl page on `shawls-page` (worktree `shawls`), saved hats in 3D and the join of lace eggs on `hats-3d` (worktree agent-a551db6dcec1f6c05), last wordings on `paste-in`, design audit on `design-audit`/`design-moves`. Proposed decision 149: "Lace shawls (triangle, half circle, crescent) in turned rows from the middle of the long edge: recognised by how their columns move, drawn and pinned as a blocker does (physics 7.9), only for recognised shawls; rows too full are judged by their length against their place. Notation gains 'to next/last ...' and 'repeat Rows a-b' (3.18), both syntax errors before. No existing result changes."
- 2026-12-24, 21:20 UTC: `paste-in` (449b812) finished and joined in `together` (200278e). My twenty unseen patterns: 19 read right, one refused (its own count was wrong). The agent's own first-sight numbers: 26 new patterns without counts, 5 misread without a word (mended since); with counts 0 of 6. The page says so: ticks only where the pattern gives the same number, a warning when it gives none. Addition to decision 147: "Where a wording has two readings and no printed number settles it, the usual one is taken silently only if it is plainly usual (a list is repeated if it comes out even and the round changes by as much as the last one did); otherwise the app asks. Lines without round numbers are rounds if each uses up exactly the round below." Design audit: first pictures seen, six remarks sent back. Still running: `shawls-page`, `hats-3d`, `design-audit`/`design-moves`.
- 2026-12-24, 22:00 UTC: design audit reviewed. `design-audit` (2b1cad2: shared designer header, one list, search, printing the written pattern, Undo in Motifs mended) is joined in `together`. `design-moves` (e4733b1) holds the proposal: new Home, Design in pictures, tab "Patterns", one "New pattern", names "Squares and motifs", "Pixel pictures", "Stuffed shapes"; shown to the owner with before/after pictures (scratchpad/audit6/owner), waiting for an answer; not joined. My recommendation: all, "Stuffed shapes" a matter of taste. To join later: `design-moves` into `together`, with a card for Lace shawls in `makes.ts`. Findings: `docs/audit/2026-12-24-design/README.md` on that branch.
- 2026-12-24, 22:40 UTC: `hats-3d` (cc2f07e: saved hats open filled out, 10 s instead of up to 240; halves of eggs meet in an open band) joined in `together`; decisions 146 to 150 are written there. 852 page tests and 297 tests of 3D, hats and ornaments pass on the joined app. Shown to the owner: hats and eggs before/after, audit pictures. Open questions to the owner: (1) the four bigger design changes (`design-moves`) and the name "Amigurumi"; (2) Crochet along, Stuffed animals, Lace ornaments live. Still running: `shawls-page` only. Then: join it, whole suite on `together`, golden hashes for the animals', ornaments' and shawls' generators at release.
- 2026-12-25, about 00:30 UTC: the Lace shawls page (`shawls-page`, 4e88263) is reviewed and joined in `together`; pictures and a print sheet shown to the owner. All five expansions and the audit's small fixes are now in `together`; the whole suite is running there (scratchpad/together/final). Two small touches ordered (`shawls-page`): the pinning plan on a phone, "Row" instead of "Round" as a step in the counter. Waiting for the owner: bigger design changes (`design-moves`), the name "Amigurumi", going live.
