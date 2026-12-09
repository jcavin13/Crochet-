# Physics addendum: Crochet Tools — simulation and blocked view after audits 1 and 2

Thank you for both audits. This addendum covers only the physics: the spring
network, the solver, the blocked view and its verdict, in the app (TypeScript)
and the lab (Python). It answers your physics findings item by item, reports one
experiment you asked for (a real bending term), and describes a new contact term
that we would like you to attack.

As before: built by an AI coding agent directing sub-agents, for one owner with
a scientific-computing background. Nothing here has been checked against a real
swatch. Please be critical.

## What is in this package

| File | Contents |
|---|---|
| `00_PHYSICS_ADDENDUM_BRIEF.md` | This file. |
| `01_response_table.md` | Every physics finding from audits 1 and 2: confirmed and fixed, confirmed and not fixed, refuted, partly fixed or not examined, with the test that pins it. Ends with what is still known wrong and what the measure cannot judge. |
| `02_corpus_verdicts.md` | The regenerated corpus report: all 88 corpus pieces, free 3D class, count-rule class, blocked verdict and stretch. Preceded by the verdict changes since the last package and since the live site. |
| `03_bending_experiment.md` | The bending write-up, then the prototype code and its tests. Figures in `figures/`. |
| `04_spec_and_source.md` | `spec/physics.md` in full, `spec/sim_config.json`, then the blocked view, network and solver in the app, and blocking and network in the lab. |
| `05_tests.md` | The simulation and blocking test files in the app and the lab. |
| `figures/` | Three bending figures. |

Each numbered file is a concatenation; every source file starts with a
`FILE: <path>` banner and is complete.

## What changed since you last saw the physics

1. **Your blocking findings** (the taut early return, `course if course else
   bars`, stretch measured from the wrong size, the missing guards) are answered
   row by row in `01_response_table.md`.
2. **The hyperbolic plane** reads "will not block flat" again, by a general rule:
   a round that still waves in the plane after the edge is pinned past its
   natural size will not block. It is not special-cased.
3. **Chain bars got a contact energy.** Two attempts to decide which slack chains
   to ignore both failed and were reverted (the first left doubled lace reading
   "blocks flat"; the second fell back to the count rule, which calls doubled
   V-fans flat). The cause was that a slack chain carries no force, so the solve
   had no opinion on how far apart its ends sit. Now the two stitches at the ends
   of a chain bar repel when closer than the mean of their widths:
   E = ½·k·(need − chord)² for chord < need, k = k_course·order_stiffness/need.
   The constant is the existing fan-order stiffness (10); it was not fitted.
4. **A real bug in the measure:** a bar's required spacing had been read from
   its network rest length, which a layout pass can lengthen (15.87 against 6.01
   for its neighbours in one edging). It is now the stitches' physical widths.
5. **A disagreement flag.** When the blocked verdict and the stitch-count rule
   (flatness v0.4.4) disagree on a judged round, the result lists the rounds and
   says so. It changes no verdict. 15 of 88 corpus pieces carry it.

## The bending experiment, in short

You argued that the layout rules and exclusions were symptoms of a missing
bending term. We tested that (`03_bending_experiment.md`):

- Your premise is right: the "bend" springs are 2-hop distance springs with
  energy ∝ θ⁴ at small angles; a true angular term is ∝ θ². A flat ring has 9
  free out-of-plane modes with the former and none with the latter.
- It does not close the gap. Free 3D solve against the count rule on 66 pieces:
  16 agree today, 14 to 18 with physically plausible stiffness. Only a very
  stiff setting reaches 24, and breaks 5 that agreed.
- For all 45 flat-by-count pieces where the solve disagrees, the flat state has
  the higher energy. Stitch rest lengths misfit a plane by about 4 % there,
  against about 1 % where the two agree. The count rule tolerates 10 %.
- It cannot replace the layout rules: from round order alone, mesh, chain loops,
  leaves and star points fold over, and nothing in the energy places corners.
- It does make solves steadier (verdict flips under a perturbed start on 4 of 66
  pieces, against 13).

Limits: "agreement" is with the count rule, itself unvalidated; the 7 largest
pieces had only a partial run.

## Questions, in priority order

1. **The contact term.** Is one-sided contact between the two ends of a single
   bar a defensible minimum, or does it just move the blind spot? Our own list of
   holes: no contact between neighbouring stitches that are not joined by a bar;
   none between bars; none out of plane; stiffness borrowed, not measured. What
   input would make it give a confidently wrong verdict?
2. **White cosy rosette (vintage-white-cosy-rosette-8).** The blocked view now
   says "blocks flat, 0 %"; the count rule says Rnd 4 is 353 % over flat. Its
   earlier "will not, 43 %" came from the rest-length bug in item 4. You
   suspected a deliberate frill. Which model is wrong, and can it be told from
   the code alone?
3. **The 15 disagreements.** Six are "blocks flat" where the count rule says cup
   (deficits of 12 to 48 %); three "blocks flat" where it says ruffle. Is the
   blocked view too lenient because pinning plus slack chains can absorb almost
   anything, or is the count rule's 10 % tolerance simply wrong for lace?
4. **Rest lengths.** If rest lengths, not bending, drive the disagreement with
   the count rule, is the bending experiment's conclusion sound, or an artefact
   of how it was set up (the β range, the start states, comparing against the
   count rule)?
5. **Bending in the 3D view only**, at a moderate stiffness, for steadier
   solves: worth doing before any swatch data, or premature?
6. **Swatches.** The owner will crochet your five experiments (now tasks 8 to 12
   of the gauge sheet). Given the rest-length result, what single measurement
   most directly tests the rest lengths: blocked size against predicted, chord
   between marked stitches, something else?
7. **The response table.** Any row marked fixed that you think is not, or
   refuted that you think stands.

## Known limits, stated plainly

- No verdict in this package has been compared with a real piece.
- The lab is the same model written twice; its agreement with the app is a
  port check, not validation. The lab's count rule reads circles only, so it
  flags fewer disagreements than the app.
- Rounds worked into a ring, rounds whose chains are pulled taut, and chain
  loops longer than a half circle over their span are reported as "not judged".
- One corpus solve (Priscilla plate doily, 2,000+ stitches) takes about 75 s and
  times out a 120 s test when the machine is loaded; it passes alone.
- Against the live site, four corpus verdicts changed; they are listed at the top
  of `02_corpus_verdicts.md`.
