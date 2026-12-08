# Audit brief: Crochet Tools

You are being asked for an independent second opinion on a software project.
It was built almost entirely by an AI coding agent directing sub-agents, for
one owner who has a scientific-computing background and reviews mostly from a
phone. Nobody else has reviewed the physics or the design choices. Please be
critical: the owner wants to know what is wrong or weak, not what is nice.

## What the project is

A static web app (React + TypeScript, runs entirely in the browser, hosted on
GitHub Pages) with a small Python "lab" that mirrors the numerics. Live:
https://jcavin13.github.io/Crochet-/

Everything is built on one representation, the **stitch graph**: a crochet
pattern written in a plain-text notation is compiled into a graph of stitches
(nodes) and what each is worked into (edges). On that graph sit:

- an editor with stitch-count checks, and a symbol chart;
- a **flatness rule** (will this round lie flat, cup or ruffle?), calibrated
  on public-domain vintage doilies;
- a **spring-network simulation** ("3D view") with a **blocked view** that
  predicts whether a lace piece can be pinned out flat;
- generative designers (doilies, mandalas, snowflakes, motifs, edgings,
  blankets) that search for patterns the flatness rule accepts;
- an **amigurumi designer** that turns a drawn profile into round-by-round
  stitch counts for a shape of revolution.

## What is in this package

| File | Contents |
|---|---|
| `00_AUDIT_BRIEF.md` | This file. |
| `01_physics.md` | `spec/physics.md`, the blocking research notes, and the full simulation source (TypeScript, tests left out). |
| `02_amigurumi.md` | Design notes and the full amigurumi source (core and screens). |
| `03_ui.md` | README, architecture, roadmap, the app shell and navigation source. |
| `04_flatness.md` | `spec/flatness.md`, the recalibration report, and the flatness source. |
| `05_project_state.md` | The decisions log, the open-issues list and an earlier internal review. |
| `ui-all-tabs-phone.jpg` | Every tab's first screen at phone width. |
| `screens/` | Full-page phone screenshots of each tab. |
| `sheets/` | Recent before/after contact sheets (blocked view, charts, designers, amigurumi). |

If you can only read part of it, read this brief, then the spec at the top of
each numbered file; the source follows the spec in each.

## What to audit, in priority order

### 1. The physics engine (`01_physics.md`)

The model: each stitch is a node; springs join it to its neighbours along the
row (course) and to what it is worked into (wale); rest lengths come from
nominal stitch dimensions for the yarn and hook. There is **no bending
stiffness**. The free 3D solve minimises spring energy with L-BFGS. The
blocked view does not relax the 3D state: it builds a planar reference
embedding from the pattern's own geometry, pins the outer points, finds the
smallest pin-out size at which nothing is in compression, and reports a
verdict (blocks flat / needs firm pinning / will not block flat) from the
remaining strain.

Questions:

1. Is a tension-only pinned spring net a defensible model for blocked lace?
   What does it systematically get wrong, and for which kinds of fabric
   (solid fabric, open mesh, long chain loops, clusters)?
2. With no bending or shear stiffness, the free solve crumples lace. The
   project's answer was to stop showing the free state for flat pieces and
   start from a constructed embedding instead. Is that sound, or does it hide
   a modelling gap that a small bending term (or a membrane/shell model)
   would fix properly?
3. The verdict thresholds (`t2` 0.20, `fold_tol` 0.20, `deep_relief` 0.35)
   were chosen after looking at the calibration corpus. Is the validation
   honest? What would a proper hold-out or sensitivity test look like here?
4. The reference embedding has accumulated special cases (mitred frames,
   short-row wedges, fans as scallops, ovals in progress). Is this a sign the
   embedding should be computed (e.g. conformal or stress-based flattening
   of the graph) and not constructed case by case? The decisions log records
   why Tutte/stress majorisation and conformal flattening were rejected; are
   those reasons good?
5. Numerics: is L-BFGS on this energy well conditioned? Any concerns about
   determinism across machines, the convergence tests, or the wall-clock
   limits in tests?
6. Rest lengths are **nominal**: there are no measured stitch dimensions.
   Where does that matter most, and what is the smallest set of physical
   measurements that would most improve the model?
7. The same network is used by a generator (snowflakes) to size chains. A
   simulation change then moved old outputs, and was fixed by freezing a
   "version 1" network. Is versioning the network the right answer?

### 2. The amigurumi designer (`02_amigurumi.md`)

The model: a drawn profile is revolved; each round is a band of height h
(the stitch height) whose stitch count is the circumference divided by the
stitch width w. Shape depends only on h/w. Gauge is nominal unless the user
enters a stuffed sample. Tips can be pointed or rounded. A new feature marks
rounds worked in the front or back loop only (edge folds, attachment ridges,
texture), with a height factor that defaults to 1.00 and is labelled nominal.

Questions:

1. Is the band model (rigid conical bands) right for stuffed spiral fabric,
   which stretches and is under internal pressure? What error should be
   expected in height and in diameter, and where (tips, sharp corners,
   narrow necks)?
2. The realised profile is smoothed only within one stitch, plus 1 % flat
   slack. Is that principled or a patch?
3. Rounding stitch counts to integers and spreading increases: is the
   spreading scheme good (visible seams, hexagon effect, staggering)?
4. Front/back-loop folds are written into the pattern but the 3D view shows
   no fold, because the simulation ignores which loop a stitch is worked in.
   How should a fold be modelled?
5. What is missing that an experienced amigurumi maker would expect
   (non-circular cross-sections, bent limbs, joining parts, decreases that
   show, colour changes, safety-eye placement)?
6. Is the code structure sound (`revolve.ts`, `rounds.ts`, `sections.ts`,
   `loops.ts`, `profile.ts`, `gauge.ts`)? A bug was found late in which one
   option combination looped forever; what else in this code looks fragile?

### 3. General UI philosophy (`03_ui.md`, the screenshots)

Stated principles: phone first; everything works offline; patterns never
leave the device; one pattern can be opened in any tool (editor, chart, 3D,
counter); every number that is assumed and not measured is labelled; nothing
that changes an old saved pattern or an old random seed.

Questions:

1. There are sixteen destinations, five on the bottom bar and the rest under
   "More". Is the information architecture right? Three of the entries are
   the same designer with a different mode. What would you merge, cut or
   promote?
2. Who is this for? The home screen says "Check every stitch before you pick
   up the hook." Does the app read as a tool for crocheters, or as an
   engineer's toolbox? What would a beginner do in the first minute, and
   where would they get lost?
3. Language: the app uses words such as "blocks flat", "firm pinning",
   "nominal", "engine", "generator version". Which of these should never
   reach a user?
4. Density: the designer screens stack several levels of tabs (Doily /
   Snowflake / Mandala, then Layers / Chart & pattern, then Build / Surprise
   me / Presets). Is that workable on a phone?
5. Trust: the app makes physical predictions from unmeasured numbers. Does
   the interface communicate uncertainty well, or does it over- or
   under-claim?
6. Accessibility and one-handed use, judged from the screenshots.

### 4. Things the builder thinks most need a second opinion

These were not on the owner's list but are where an independent check is
most valuable:

- **The flatness rule** (`04_flatness.md`). It is the scientific core: every
  designer's output is only as good as this rule. It was recalibrated on 20
  vintage doilies, then checked on a small hold-out that has since been used
  for further tuning, so there is little blind evidence left. Is the rule
  over-fitted? Is "published in a 1900s book" valid ground truth for "lies
  flat"?
- **Backward compatibility discipline.** The rule is that old saved patterns
  and old random seeds must keep producing identical output. It was broken
  three times on a development branch (caught before release) because the
  hashes guarding it had been regenerated from the changed code. A test now
  pins hashes taken from the released code. Is the versioning approach
  (generator versions, random versions, engine levels, network version)
  sustainable, or is it heading for an unmaintainable pile of frozen code
  paths?
- **Test quality.** There are about 4,400 tests, mostly written by the same
  agents that wrote the code. How would you check that they test behaviour
  and not just restate the implementation?
- **The notation** (specified in the repository as `spec/notation.md`, not
  included for size; ask if wanted). It is a formal language for a domain
  with loose conventions. The risk is ambiguity between what a crocheter
  reads and what the compiler does.

## Known weaknesses (so you need not rediscover them)

- No measured stitch dimensions anywhere; gauge, yarn use and roll-stitch
  width are nominal.
- The Python lab mirrors the simulation and the flatness rule, but not yet
  the newest layout rules (in progress).
- Ovals are drawn as discs in the blocked view (in progress).
- Fillers between picot-joined circles are drawn 30° off (compiler rounding;
  in progress).
- Several lace pieces still look lumpy in the blocked view (shell-tier star,
  a leaf-tier mat, a fan medallion).
- The corner detector picks the wrong stitches on one family of squares; the
  chart works around it.
- The designer's planner predicts flatness with an older rule than the one
  that judges the result.
- No user testing with crocheters has been done.

The full list is in `05_project_state.md`.

## How to answer

Please give, for each of the three main areas:

1. the three most serious problems, each with the evidence (file and
   function, or screenshot) and why it matters;
2. what you would change first;
3. anything stated in the specs or notes that you believe is wrong.

Separate what you verified from the files from what you are inferring. Say
plainly where you did not read enough to judge.
