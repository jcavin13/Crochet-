# Audit brief 2: Crochet Tools — the parts the first audit did not see

Thank you for the first audit (2026-12-08). It was acted on; `01_response_to_audit1.md`
says what was confirmed, what was fixed, what is still in progress and where we
disagree. This second package covers what your §4.3, §4.4 and §5 said you could
not judge: the notation and its compiler, the tests, the chart layout, the
generative designers, and the Python lab.

As before: built almost entirely by an AI coding agent directing sub-agents, for
one owner with a scientific-computing background. Please be critical. "This is
fine" is a useful answer only where you actually checked.

## What is in this package

| File | Contents |
|---|---|
| `00_AUDIT2_BRIEF.md` | This file. |
| `01_response_to_audit1.md` | Item-by-item response to audit 1, with the open decisions. |
| `02_notation_compiler.md` | `spec/notation.md`, `spec/project.md`, then lexer, parser, printer, AST, graph compiler, validator, project compiler (tests left out). |
| `03_tests.md` | Counts of tests by area, the CI definition, then eleven test files in full, chosen to span the kinds of test in use. |
| `04_chart.md` | The chart review note (over-full rounds), chart types, the layout engine and SVG writer. |
| `05_generators.md` | Generator core: types, planner, emitter, predictor, random designers, mirror, one vintage layer catalogue, the mandala grammar. |
| `06_lab.md` | `lab/SPEC_NOTES.md`, then network, sim, blocking and flatness in Python, and four of its test files. |
| `07_changes_since_audit1.md` | New/changed code answering audit 1: flatness v0.4.4 rules and its test, amigurumi realised-shape fit and audit tests, UI routes. |
| `sheets/` | Contact sheets made since audit 1 (new navigation, chart changes, amigurumi parts, realised outline). |

Each numbered file is a concatenation; every source file starts with a
`FILE: <path>` banner. Files are complete unless the banner says `(excerpt)`.

## Questions, in priority order

### 1. Notation and compiler (`02_notation_compiler.md`)
The notation is the one input format for everything else; an ambiguity here is a
wrong graph everywhere.
1. Is the grammar in `spec/notation.md` actually unambiguous as specified? Find a
   text with two defensible readings, or one where the parser's reading differs
   from the spec's.
2. The compiler resolves "what is this stitch worked into" with a cursor over the
   previous round (`graph/compile.ts`, `graph/targets.ts`). Where can the cursor
   silently land on the wrong stitch rather than raise an error? We found one
   such bug this week ourselves (a `flo`/`blo` on a group was dropped; fixed) —
   that class of silent error is what we fear most.
3. Stitch-count checking: can a pattern pass the count check and still be
   unworkable, or fail it while being correct?
4. `compile.ts` is ~3,000 lines in one file. Is there a decomposition you would
   insist on before more features are added, or is that cosmetic?
5. Cross-piece work (`Piece.worksInto`, added this week): is the model (a later
   piece's first round names a round of an earlier piece) sound, or will it not
   survive seams, appliqué and joining-as-you-go?

### 2. Tests (`03_tests.md`)
About 4,500 tests, nearly all written by the same agents that wrote the code.
1. From the sample: what fraction would you call real specifications of
   behaviour, and what fraction pin whatever the code happened to do?
2. Golden/hash tests ("output for seeds 1–200 hashes to X") are used to enforce
   the owner's rule that old seeds reproduce. Are they doing harm (see the seed
   question below)?
3. We plan a mutation audit (mutate the source in a worktree, see which tests
   notice). Which modules would you start with, and what kill rate would worry you?
4. Name the three most valuable tests that are *missing*, given what you now
   know of the physics and the flatness rule.

### 3. Chart layout (`04_chart.md`)
1. The engine is a 3,600-line rule system grown case by case from vintage
   patterns. Is there a principled formulation (constraint layout, energy
   minimisation, a proper polar grid) that would replace most of the special
   cases, or is a rule system the right tool for symbol charts?
2. Over-full rounds (`docs/chart_review_2026-12-08.md`): three options are
   described. Which would you choose, and is the "room rule" itself (each sc given
   0.64 units against a glyph ~0.3 wide) the real defect?
3. Unjoined (spiral) rounds are now drawn as level rings with a start mark rather
   than as a true spiral. Defensible, or does it misrepresent the work?

### 4. Generative designers (`05_generators.md`)
1. The planner searches for patterns a *predictor* (flatness v0.3) accepts, while
   the screen judges the result with a later rule (v0.4.3, soon v0.4.4). The two
   disagree on a few percent of outputs. Would you unify them at the cost of
   changing every existing seed's output?
2. Declared symmetry is honest (0 of 1,194 headers disagree with analysis) but
   only 15–34 % of random designs are mirror-symmetric; the rest are rotation
   only. Is that a defect for doilies, or fine?
3. Size requests are weakly honoured (asked 12–18 cm, got 16.6–50 cm). Where in
   the planner would you put size so that it is a constraint, not a tie-break?
4. Anything in the search that looks like it could loop or blow up on unlucky
   seeds (we saw 10–11 s worst cases and, until this week, a crash on 6 of 1,200).

### 5. Seed and version policy (decision pending — your §4.2)
The owner's current rule: every preset, saved design and old random seed must
reproduce byte-identical pattern text forever, so every behaviour change ships
as a new generator version and old code paths are kept. You called this a tar
pit. The alternative on the table: saved designs and share links carry the
pattern *text*; a seed is only a way to get a design, not a promise; old
generator versions may be retired after one release. Please argue the strongest
case *against* the alternative — what breaks for a user — and say what the
minimum guarantee should be.

### 6. Python lab (`06_lab.md`)
1. The lab is meant to be the reference the TypeScript sim is checked against
   (`export_network --check`, shared fixtures). Is it an independent check, or the
   same model written twice by the same author so that both are wrong together?
2. What measurement on real swatches would most cheaply falsify the model? The
   owner is about to crochet calibration swatches (flat sc/hdc/dc squares, a
   stuffed tube, flat-circle tests, chain lengths).

### 7. Changes made in response to audit 1 (`07_changes_since_audit1.md`)
1. Flatness v0.4.4: do the ring cap (`RING_OPEN_MAX = 2.6`), the one-sided points
   rule and seam-span grouping answer your §4.1, or are they more patches on an
   over-fitted rule? Chain-mesh rounds still cannot be judged "ruffles"; we left
   that pending measurement rather than guess.
2. Amigurumi realised outline: the ad hoc slack was replaced by a least-squares
   fit with rigid bands. It moved the sphere's outline *further* from the drawing
   (0.8 → 3.0 mm) and the steep flare closer (5.4 → 3.2 mm). Is the new model
   more right, or just differently wrong?

## Not in this package, to follow as an addendum
The physics response (your §1): bending stiffness experiment, the blocked
verdict's blindness to open-lace rounds, the L-BFGS false-convergence fix, and
finite-difference / monotonicity tests. That work is running now. It will be
sent as a short addendum with before/after numbers rather than half-finished here.

## How to answer
Same form as before is ideal: per section, the three most serious problems with
file and function names, direct answers to the numbered questions, what you
would change first, and any statement in our docs that the code contradicts.
