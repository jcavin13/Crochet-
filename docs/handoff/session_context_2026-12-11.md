# Session context for the lead agent (written 2026-12-11)

Superseded for current state by `docs/handoff/RESUME.md` (2026-12-21); standing instructions below still apply.

Read this first when picking the session up. It records the state of the work, the owner's
standing instructions, and how batches are integrated. The owner is not named here on purpose.

## State right now

- `main` is at `7ff47ad` (pull request #28) and is deployed. Nothing is running; no agents, no open
  pull requests.
- The development branch `claude/new-session-1jt15o` is `main` plus documents only: the pixel
  hand-off brief, the round-2 prompt, this file, and tracker rows (issue P27, decision 87). No app
  change is unmerged.
- The live site cannot be loaded from the cloud container (the proxy blocks it), so the deployed
  site has never been checked in a browser from here. Local checks use a build served under
  `/Crochet-/`.

## The current thread: pixel crochet expansion

- The owner wants grid ("pixel") designs: rectangular and in the round; cells that are a colour,
  filled/open (filet), or a stitch kind. "Cross-section of stitches" is read as stitch kind per
  cell; that reading is the lead agent's assumption and the owner has not confirmed it.
- An outside agent (Gemini) did a first pass from `docs/handoff/pixel_expansion_brief_2026-12-10.md`.
  Its hand-off is unpacked, **not incorporated**, at
  `<scratchpad>/pixel_in` (may be gone after a container restart; the owner has the zip).
- Two Opus reviewers checked it on scratch worktrees. Verdict: worth a second round, not mergeable.
  The findings and the instructions for round 2 are in
  `docs/handoff/pixel_expansion_round2_prompt_2026-12-11.md`, which the owner has to give Gemini.
- Headlines of the review: four of seven writers rebuild their picture exactly from the compiled
  graph (rect tapestry, C2C, rect filet, round filet with seam 0); "flat by construction" is false
  (84% of a wide sweep, 95% of the editor's range; default fails at 13–14 rings); dc relief loses a
  cell per row; some relief grids emit text that does not compile; a non-zero seam scrambles round
  pictures; turned-round tapestry is one stitch off from Rnd 2; the checks miscount ends for carried
  tapestry under an "OK" badge; about half the examples are weak designs; several tests cannot fail.
- The owner said: "Don't incorporate it yet." Do not merge any pixel code until the owner asks.
- When round 2 comes back: unpack into a new empty scratch directory, scan the code, have Opus
  reviewers apply it to a scratch worktree and verify item by item (A1 … E10 in the prompt), the key
  check being to rebuild each picture from the compiled graph cell by cell.
- The owner's reference photos are a living designer's work: technique reference only, never
  copied into the repo, never reproduced, the designer never named in repo files.

- 2026-12-11: round 2 arrived (about 10,900 lines, 68 files), unpacked at `<scratchpad>/pixel_in2`, not incorporated. Two Opus reviewers are verifying it item by item against the round-2 prompt (core/tests/claims; editor/design). Note: it puts node scripts with file side effects (`build-examples.ts`, `export-contact-data.ts`, `sweep.ts`) inside `app/src/core/pixel/`, which breaks the core-is-pure rule unless moved to `app/scripts/`.
- 2026-12-11: round 2 reviewed: core mergeable after small fixes (A1–A7 confirmed fixed), product partly. Round-3 prompt at `docs/handoff/pixel_expansion_round3_prompt_2026-12-11.md`; it tells Gemini to start from an updated snapshot. The owner asked (via another session) for three fixes in-house, no merge without their okay: RS rows right to left (pictures not mirrored), guide and legend follow the pattern's terms, chart follows dark mode. An Opus agent is doing these in a local worktree (round 2 committed as received, then one commit per fix). When it reports: review, then build the updated snapshot zip for Gemini (round-2 files + fixes) to send with the round-3 prompt. Do not push pixel code to the dev branch or merge without the owner's okay.
- 2026-12-11: the three in-house fixes are done and checked (full suite 5,575 passing, 241 presets, build). They live ONLY in the local worktree `.claude/worktrees/agent-aa282c9734433aa1d`, branch `worktree-agent-aa282c9734433aa1d` (commits 02bf6f3 round 2 as received, 8ebd9d6 direction, 424d965 terms, 173df04 + eceaf7d dark mode); not pushed. Round-3 package for Gemini: `<scratchpad>/pixel_round3.zip` (snapshot + CHANGES.md + inhouse_fixes.diff + prompt). Asked the owner whether to back the worktree up to a new branch `claude/pixel-expansion` (needs their okay).
- 2026-12-11 sprint (owner asked for an ambitious multi-agent push while Gemini runs): five Opus agents in local worktrees, none touching `pixel/`: (1) chart rough spots C-inc-touch, C-ripple-valley, C-inc-lean, C-square-corners, C-seated-height, C-long-stems; (2) generators G10 mirror rate at size, oval symmetry, catalogue regeneration; (3) blocked-solve speed with bit-identical results; (4) app leftovers: E5 header block, rows glyph, mandala shuffle wording, stitch names, tab-bar opacity, wording and accessibility sweeps; (5) notation: Clones knot, `around` anchors, round worked over a ring. Each limited to one heavy process. Plan: review each, integrate one batch at a time, merge when CI is green under the standing authorization, report.
- 2026-12-11: round 3 received; applied in worktree `.claude/worktrees/pixel-r3` (branch `pixel-round3-review`, commit 0433098) and pushed to backup branch `claude/pixel-expansion`. Owner: put it on a separate branch, then verify and merge; label it New until everything is verified (including yarn tests of round pieces). Two Opus reviewers (core, product) running.
- 2026-12-11: pixel fixes (variety, titles, ribbed increases, text, New label flag `PIXEL_IS_NEW` in `app/src/app/newFeatures.ts`, core review items) done in worktree `.claude/worktrees/pixel-fix` (branch `pixel-round3-fixes`), pushed to `claude/pixel-expansion`, merged with current app; full suite running before PR. Sprint merged: #29 polish, #30 notation, #31 charts; #32 generators in CI; blocking speed still running.
- 2026-12-11 evening: sprint fully merged (#29 polish, #30 notation 3.17, #31 charts, #32 generators, #33 blocked view speed); pixel designer merged and live with New label (#34, decision 95); catalogue rebuild merged (#35, decision 96, 243 presets). Nothing in flight.

## Waiting on the owner

- Swatches (`docs/guides/gauge_measurement_sheet.md`; tasks 8, 9, 13a–b first). All remaining
  blocking-physics questions wait on these.
- D1 code licence (`docs/licence_options.md`); D9 GitHub link on the About page (removed because it
  shows the username; do not restore without the owner's say).
- The auditor's reply to the physics addendum.
- A look at the live site.

## Open technical items (all logged in `docs/issues.md`)

- Blocked view: P27 (two Beeton motifs tangled while reading "blocks flat"), A7 (reference layout
  puts lobed pieces on circles), 15 pieces reading "can't judge", P22–P26. No physics change before
  swatch data.
- Charts: C-inc-touch, C-inc-lean, C-ripple-valley, C-square-corners, C-seated-height,
  C-long-stems, C-verdict-fans.
- Generators: G10 (doily mirror rate at size 42–47%), G12 (catalogue not regenerated).
- App: raw header lines in the Editor text; Library icon for a rows pattern is a rosette; mandala
  colour button says "Shuffle (seed N)".

## Standing instructions from the owner

- Use Opus subagents for heavy work to save the lead model's budget; the lead reviews and
  integrates.
- "Complete everything we have discussed and move on to the next thing. I trust your judgement":
  merge each discussed batch when CI is green and the results look sound, then report. Hold a
  merge if something looks wrong. This does not cover the pixel hand-off (see above).
- Avoid anything needing a permission the owner must grant at their PC: no environment or network
  changes, no credential requests, no computer attachment.
- Keep `docs/issues.md` and `docs/decisions.md` current (decisions are at row 87).
- No pull request unless asked; a merge instruction implies opening one for that batch. Push only
  to `claude/new-session-1jt15o` (also allowed: `claude/seed-contract-phase-1`,
  `claude/seed-contract-phase-2`).
- Never skip, weaken or delete a test to get green.
- Seed contract (decision 65): pattern text compiles to the same stitches forever; nothing that
  compiles may become an error; saved designs, share links and presets store text; a seed is stable
  within one app version only; never edit or re-freeze `data/presets/` (241 presets).
- Flatness v0.4.4 displayed; no retuning or threshold changes until swatch data exists.
- Sources: public domain or explicitly licensed only; no scraping; never reconstruct published
  patterns; every `data/` file has a `data/MANIFEST.csv` row; no scans or OCR committed.
- Mandalas: geometry only, no sacred imagery, no direction-linked palettes; orders 7, 9, 11 offered
  as unusual.
- Private information: never put the owner's name, email or username in any artefact or send them
  to an external service.
- A subagent that was denied a permission must not have the action done for it by the lead.
- Commit trailers and pull-request footers follow the session's attribution reminder; no model
  identifiers elsewhere in the repo.
- A stop hook requires every change to be committed and pushed before a turn ends.

## How a batch is integrated

1. Agent works in an isolated worktree from `origin/main`, never pushes, commits after each step,
   at most two heavy processes (the container has restarted under load three times).
2. Lead: `git fetch origin main && git checkout -B claude/new-session-1jt15o origin/main && git merge --no-edit <worktree branch>`.
3. Look at the agent's images; add tracker rows; run `npm run typecheck`,
   `npm run presets:freeze -- --check`, and the relevant vitest folders in `app/`.
4. Push; open the pull request with `gh api -X POST repos/<owner>/<repo>/pulls` (porcelain `gh pr`
   does not work here); `subscribe_pr_activity`.
5. When `commits/<sha>/check-runs` shows 12 successes and the pull request is clean, merge with
   `-X PUT …/pulls/N/merge -f merge_method=merge -f sha=<sha>`, then poll
   `actions/runs?branch=main&head_sha=<merge sha>` until CI and the Pages deploy finish.
6. Reset the dev branch to `origin/main`, push, and report what changed, what was checked by whom,
   and what is still rough.

Other checks: `npm run fixtures -- --check`, `npx vitest run --shard=k/4`, `npm run build`,
`app/scripts/chart-sweep.ts` (chart hashes), `app/scripts/blocking-hash.ts`; in `lab/`:
`uv run pytest -q`.

## Recent history (2026-12-10)

Pull requests #19–#28 merged and deployed: generators v7; blocking solver convergence; leaf chart
layout; blanket chart fixes; over-full rounds and loop fans; phone-width pass; stitch terms rule
and plain wording; 3D hold for big pieces and "can't judge this piece"; polish (Counter offer,
Library rename, row notes); rows charts (level rows, fanned increases). Decisions 74–87 cover them.
Four physics experiments (bending, inside-out pinning, the outside yarn-level engine, sliding feet
and yarn transfer) were all not adopted; the remaining disagreement is in stitch rest lengths.
