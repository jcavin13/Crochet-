# Brief: a yarn-level model of crocheted fabric, for blocking

You are being asked to investigate, build and test a more physical model of
crocheted fabric than the one this project uses, and to say honestly whether
it is worth having. You have a free hand on method. You may build an engine
and run experiments. Please be critical of your own results as well as ours.

The project is a set of crochet tools (pattern notation, charts, designers, a
3D view, a "blocked view") built almost entirely by an AI coding agent
directing sub-agents, for one owner with a scientific-computing background.
Two independent audits of it have been done; both are in this package. You
have not seen the project before and do not need the rest of it: everything
you need is here.

## The question

The owner asked: *"Would it be crazy to model the yarn more realistically?
Like as yarn in stitches, so blocking could cause yarn to rearrange
realistically."*

Blocking is what a crocheter does to finished lace: wet it, pin it out flat to
shape, let it dry. Wet yarn slips through the loops and then sets. A piece
"blocks flat" if this works; some pieces ruffle or cup whatever you do.

## What exists now, and why it is not enough

One representation underlies everything: the **stitch graph**. Each node is a
stitch (or chain) with a type, a round, and what it is worked into
(`06_graphs/`, schema in `02_spec.md`).

The current physics (`02_spec.md`, `spec/physics.md`; source in
`03_current_engine.md`) is a **particle and spring network**: one particle per
stitch, course springs to neighbours in the round, wale springs to what the
stitch is worked into, tension-only chains, some contact terms. Rest lengths
come from a table of nominal stitch widths and heights per yarn and hook
(`spec/stitch_params.json`). None of those numbers has been measured.

The blocked view lays the piece flat, pins the outer round, relaxes in the
plane, and reads a verdict off per-round strain.

Known weaknesses, all documented in `04_what_is_known.md`:

1. **No yarn.** A stitch is a point. Yarn cannot move from a slack chain into a
   tight stitch, so nothing "rearranges". Every verdict is elastic and
   frictionless; pinning order cannot matter; nothing sets.
2. **Rest lengths are a table, not a consequence.** The bending experiment
   found that disagreement with the stitch-count rule tracks rest lengths
   misfitting a plane (about 4 % against 1 %), not missing bending stiffness.
3. **Chains are the hard case.** A slack chain carries no force. Two attempts
   to decide which slack chains to ignore failed; a one-sided contact between
   the two ends of a chain bar is the current patch. Contact exists only
   within one bar.
4. **Rings.** Stitches worked into a ring slide on it; the network has no such
   freedom, so those rounds are reported as "not judged". A fitted cap
   (`RING_OPEN_MAX = 2.6`) stands in for how far a ring opens.
5. **Two models disagree and neither is validated.** On 15 of 88 corpus pieces
   the blocked verdict and the stitch-count rule disagree. The sharpest case:
   `vintage-white-cosy-rosette-8`, "blocks flat, 0 %" against "round 4 is 353 %
   over flat".
6. **Nothing has been compared with a real swatch.** The owner will crochet
   the experiments in `05_swatch_plan.md` (tasks 8 to 12 came from the second
   audit). No results exist yet.

## What we would like from you

### 1. A judgement first
Is a yarn-level model the right tool for *this* problem (will this piece
block flat, at what size, and where is it strained), or is there a cheaper
model that captures the part that matters? Say so before building. Our own
guess, which you should attack, is a ladder:

- **Level 0** — today's network.
- **Level 1** — the same graph, but each stitch owns a **yarn budget** and
  yarn may **slide** between neighbouring segments through the loops that
  connect them, against friction (capstan or Coulomb), with total yarn length
  conserved; wet yarn slips, dry yarn is set. This is the smallest change that
  lets blocking rearrange anything, and makes pinning order matter.
- **Level 2** — a **unit-cell rod model** of single stitches (chain, sc, hdc,
  dc, tr, a chain space with n stitches in it, stitches on a ring): yarn as an
  elastic rod with radius, bending stiffness, contact and friction, in the
  actual loop topology. Use it to *derive* what level 1 needs: stitch width
  and height, their stiffness, slip compliance, how a ring opens as it fills.
- **Level 3** — the whole piece at yarn level. We suspect this is impractical
  for a 2,000-stitch doily and unnecessary; tell us if we are wrong.

Literature we believe is relevant, cited from memory and **to be verified by
you before relying on it**: Kaldor, James and Marschner (2008), yarn-level
simulation of knitted cloth; Bergou et al. (2008), discrete elastic rods;
Cirio, Lopez-Moreno and Otaduy on yarn-level cloth with sliding persistent
contacts; Sperl, Narain and Wojtan (2020), homogenised yarn-level cloth;
Yuksel et al. (2012), stitch meshes; Guo, Lin, Narayanan and McCann (2020),
representing crochet with stitch meshes. Almost all of it is knitting or
weaving. Crochet stitches are knots worked into arbitrary earlier stitches,
not a regular loop lattice; say what does and does not carry over.

### 2. An engine
Build what your judgement says is worth building. Requirements:

- **Input:** a stitch graph JSON exactly as in `06_graphs/` (schema in
  `02_spec.md`) and a stitch-parameter set. Do not write a notation parser.
- **Output:** JSON with, per node id, a position (x, y, z in mm); per stitch,
  the yarn length it holds at the start and at the end; total energy by term;
  per round, strain or whatever your model's equivalent is; and a verdict with
  the evidence for it. State the units and the frame.
- **Standalone and reproducible:** Python, NumPy and SciPy only unless you
  justify more; deterministic; a command that runs one graph and one that runs
  all of `06_graphs/`; tests, including a finite-difference check of every
  energy gradient and a conservation check on yarn length.
- **Pinning as a procedure:** pins are added and removed in a stated order.
  Support at least edge-only pinning and centre-outwards pinning with the pins
  left in, wet (slipping) and then dried (set), then unpinned.
- **Original code.** The code licence for this project is not yet decided:
  write your own, and name any dependency and its licence.

### 3. Experiments
- **Sanity:** `flat_sc_circle` and `flat_dc_circle` lie flat; `sc_cone` does
  not; `hyperbolic_plane` (increasing 3/2 per round) must **not** block flat
  however it is pinned. A model that flattens a hyperbolic plane is wrong.
- **The disputed pieces:** `vintage-white-cosy-rosette-8`,
  `vintage-priscilla-gap-shell-rosette-6`, `vintage-hnm-1916-rose-medallion-8`,
  `vintage-lady-star-5`, `vintage-irish-rosette-6`, `teaching-ruffle-shell-doily`.
  What does your model say, and what in it drives the answer?
- **Rearrangement:** find a case where yarn visibly redistributes under
  blocking (a slack chain feeding a tight neighbour, or the reverse), and show
  the before and after yarn budgets. If you cannot find one, say so: that
  would mean the effect is too small to matter.
- **Order:** does centre-outwards pinning give a different dried shape from
  edge-only pinning once friction and setting exist? By how much?
- **Sensitivity:** to friction, bending stiffness, yarn radius and the wet/dry
  change. Which unmeasured parameter moves verdicts most?
- **Cost:** time per piece against stitch count.

### 4. Predictions before data
Before any swatch exists, write down what your model predicts for swatch tasks
8 to 12 in `05_swatch_plan.md`: for each small piece, lies flat at rest or
not, blocks flat or not, hole and outside diameters, droop and stretch. Give
numbers with the parameters you assumed. These are the falsifiable part; the
owner will crochet them. Also say **which measurements you need** that the
plan does not ask for (wet and dry yarn friction, yarn diameter under load,
yarn bending stiffness, length of yarn per stitch by unravelling a swatch).

## Rules we hold ourselves to, and ask of you

- **No fitting to our verdicts.** Do not tune a constant until the corpus table
  looks right. Our own verdicts are unvalidated; agreeing with them proves
  nothing. Every parameter needs a stated source: measured, from a cited
  paper, or assumed (say assumed, and sweep it).
- **Agreement with our lab is not validation either.** The Python lab is the
  same model as the app written twice.
- **Report what failed.** We abandoned two approaches to chain bars in one day;
  the write-up of why was worth more than the patch.
- **Say what you did not run.**
- No personal names or contact details in any file you produce.

## Deliverables

1. A short design note: the model, its degrees of freedom, energies and
   constraints, with formulas; what from the literature you used; what you
   rejected and why.
2. The engine with tests, and how to run it.
3. An experiment report with tables and figures for section 3.
4. The predictions table of section 4, and the list of measurements you need.
5. A recommendation, one of: do not pursue; adopt level 1 only; use level 2
   offline to produce better parameters for the existing network; pursue
   further. With the cost of each.

## What is in this package

| File | Contents |
|---|---|
| `00_YARN_LEVEL_BRIEF.md` | This file. |
| `01_format_and_examples.md` | How to read a stitch graph: node fields, `into`, spaces, rounds, pieces; two small worked examples. |
| `02_spec.md` | `spec/physics.md`, `spec/pattern.schema.json`, `spec/stitch_params.json`, `spec/stitches.json`, `spec/sim_config.json`, `spec/yarn.md`, `spec/flatness.md`. |
| `03_current_engine.md` | The lab's network, solver and blocked view in Python, and their notes. |
| `04_what_is_known.md` | The physics response table to both audits (with what is still wrong), the bending experiment, the corpus verdict table. |
| `05_swatch_plan.md` | The gauge sheet (tasks 1 to 12) and the swatch protocol. |
| `06_graphs/` | Stitch graphs: canonical fixtures (with the current engine's network and blocked result beside each) and twelve corpus pieces. |
| `07_audits.md` | Both independent audits in full. |

Each numbered `.md` is a concatenation; every source file starts with a
`FILE: <path>` banner and is complete.

An experiment on centre-outwards pinning in the *current* elastic model is
running as this package is made; its result is not included. In that model,
order alone cannot matter; only leaving inner pins in can.
