# Audit brief 3: Crochet Tools

You are being asked for an independent, critical second opinion on a software project. You have not
seen it before; everything you need is in this package. The owner wants to know what is wrong or
weak. "This is fine" is useful only where you actually checked.

## The project

A static web app (React and TypeScript, runs entirely in the browser) for crochet: it reads written
patterns, compiles them to a graph of stitches, draws symbol charts, predicts whether a piece lies
flat, simulates it in 3D and pinned out ("blocked"), and generates new designs. A small Python lab
mirrors the flatness and physics code. It was built almost entirely by an AI coding agent directing
sub-agents, for one owner with a scientific-computing background.

**The most important fact: no prediction in it has been compared with a real crocheted piece.** The
stitch sizes are estimates. The owner is about to crochet calibration swatches.

## What is in the package

| Path | Contents |
|---|---|
| `00_AUDIT3_BRIEF.md` | This file. |
| `project/` | A runnable copy of the source: `app/`, `lab/`, `spec/`, `data/`, `docs/`. Left out: screenshots, internal hand-off notes, git history. |
| `prior_audits/` | Two earlier independent audits, the responses to them, and a physics addendum that never got an answer. |
| `SNAPSHOT.txt` | The source commit and the checks run on this copy before it was sent. |

Start with `project/spec/` (what the code should do), then `project/docs/decisions.md` (why) and
`project/docs/issues.md` (what is already known to be wrong). Make your own first pass over the code
before opening `prior_audits/`, so that you are not anchored by it.

## Running it

Node 22 and Python with `uv`. From `project/app`:

    npm ci
    npm run typecheck
    npx vitest run src/core/flatness        # one area; the whole suite is about 5,600 tests
    npm run presets:freeze -- --check       # 243 stored designs still compile to the same stitches
    npm run sim:corpus                      # slow; rewrites docs/sim_corpus_report.md
    npx tsx scripts/check.ts <file.cro>     # check one pattern

From `project/lab`: `uv run pytest -q`. A few heavy tests exceed their time limit on a loaded machine
and pass alone, so rerun a timeout by itself before reporting it.

## Rules for your report

1. **Say how you know.** Mark each finding **ran** (give the command and paste the raw output),
   **read** (file and line, from this copy) or **inferred**. Never state a number you did not
   produce or read; if you could not run something, say so. We will re-run what you report.
2. **Give a reproduction**: the smallest pattern text, seed or test that shows the problem.
3. Check `docs/issues.md` first. A known issue is worth reporting only if you add something: a cause,
   a fix, or evidence that it is worse than we think.
4. Rank by harm to a crocheter who trusts the app: a confident wrong answer is worse than a crash.
5. Findings only. Please do not send rewritten modules; a few lines to show a fix are welcome.

## Questions, in priority order

### 1. The blocked view: can it say no? (`app/src/core/sim/`, `spec/physics.md` §7)
1. Of 88 corpus patterns, 80 come out "blocks flat" or "flat with firm pinning", and only 8 "will
   not". Most are published doilies that presumably did block flat, so a model that nearly always
   says yes would score well too. Build cases that should fail (for example, a known-flat piece with
   10, 20, 40 and 80 % more stitches in one round; do it for solid, mesh, chain-loop and shell
   rounds) and report where the verdict turns, for each kind of round.
2. When a verdict is not supported, the app now says "can't judge this piece" (decision 83). Is that
   rule principled, or does it hide failures? What does it still miss? Two pieces draw visibly
   tangled while reading "blocks flat" (P27).
3. The two stitches at the ends of a chain now repel when closer than the mean of their widths. The
   stiffness was borrowed, not measured. Is that a defensible minimum, or does it move the blind spot?
4. A fade was added to the fan-order energy to make the solver converge (decision 75), and one test
   bound was loosened with it (P23). Did that fix the solver or hide a problem?

### 2. The two models disagree (`docs/sim_corpus_report.md`, `docs/bending_experiment_2026-12-08.md`)
The free 3D simulation agrees with the stitch-count rule on only 26 of 88 patterns, and on 18 of the
70 that the rule calls flat. We tested a true bending term and concluded that stitch rest lengths,
not bending, drive the gap.
1. Is that conclusion sound, or an artefact of the set-up?
2. Should the app show the free 3D class to users at all?
3. Rank the measurements in `docs/guides/gauge_measurement_sheet.md` by how much each would settle.
   If the owner makes only three swatches, which three, and which result would falsify which model?

### 3. The flatness rule, v0.4.4 (`app/src/core/flatness/`, `spec/flatness.md`)
It was tuned on vintage patterns and has no blind test set. It now also decides which generated
designs are offered, so generator and judge share the same blind spots.
1. Find patterns it calls flat that plainly are not, and the reverse. Start with the generators' own
   output, and with rounds that mix stitch types or long chain loops.
2. Which of its rules would you delete, and what would break?

### 4. Silent wrong stitches (`app/src/core/notation/`, `app/src/core/graph/`, `spec/notation.md`)
A pattern that compiles to the wrong stitches without an error is the failure we fear most.
1. Find a pattern text a crocheter would plausibly write that compiles cleanly to the wrong graph.
2. Attack the newest syntax, §3.17: the Clones knot, `working over` another piece's chain space, and
   rounds worked over a cord or ring. Charts, flatness and simulation did not read these marks when
   this copy was made.
3. We promise that any text that compiles keeps its stitches forever (decision 65). Is the check
   behind that promise (`docs/seed_contract_plan.md`, the preset freeze) strong enough to catch a
   break?

### 5. Generators (`app/src/core/generate/`, `app/src/core/motif/`)
1. The doily generator keeps drawing until a design is flat, near the requested size and, when
   asked, mirror-symmetric. Do the three goals squeeze out variety? Measure it across seeds by
   comparing the designs, not their labels.
2. Would a crocheter want to make these? Read ten generated patterns as written, and name
   instructions that are awkward, ambiguous or unworkable.

### 6. Charts (`app/src/core/chart/`, about 10,000 lines)
Grown rule by rule from particular patterns. Which rules conflict or are dead, and does the chart's
own correctness check ever fail a chart that is wrong?

### 7. Pixel designer (`app/src/core/pixel/`, `app/src/features/pixel/`)
**Conflict of interest:** a Gemini agent wrote most of this over three rounds, and we then fixed it.
If you are a Gemini model, say so in the report and be at least as hard on it as on the rest.
1. In round pieces the picture check assumes each stitch sits directly above the one it is worked
   into. If added stitches spread out evenly instead, cells drift by up to about 0.9 of a cell by
   round 7. Which assumption is closer to real fabric, and how badly do the round examples suffer?
2. Work one flat and one round example from the written pattern alone. Do text and chart agree?

### 8. Tests
About 5,600 tests, nearly all written by the agents that wrote the code. Break the code on purpose in
15 to 20 places across flatness, simulation, graph and generators, and list the breaks no test
notices.

### 9. Earlier findings (after your own pass)
In `prior_audits/`, name any row marked fixed or refuted that you think is not, and answer whatever is
still open in the unanswered physics addendum. Its corpus numbers are older than this copy; use
`project/docs/sim_corpus_report.md`.

## What to send back

One Markdown file:
1. The five findings that matter most, one paragraph each.
2. All findings in a table: id, severity, area, claim, how you know (ran, read or inferred), and
   where the reproduction is.
3. Answers to the questions above, by number. "Not examined" is an acceptable answer.
4. Appendix: commands and raw output, and the list of deliberate breaks from question 8.
5. What you did not look at.

If time is short, do questions 1 to 4 properly rather than all nine thinly.
