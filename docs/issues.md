# Open issues and decisions

A running list, kept by the build. Newest state as of 2026-12-04. Closed items move to the bottom.
See also `docs/review.md` (independent review of Phase 1), `docs/decisions.md` (decisions already
made) and `docs/roadmap.md` (planned phases).

## Decisions waiting for the owner

| # | Decision | Why it is yours | Where to read more |
|---|---|---|---|
| D1 | **Licence for the code.** There is no LICENSE file; the repository is public. Until one is added, others can read the code but not legally reuse it. | Choosing a licence is the owner's call. | `docs/decisions.md` 21 |
| D2 | **Change the general flatness rule?** It overstates the radius by 6–17 % when several stitches share one chain loop. Fixed only in the snowflake sizing so far. Changing it changes what the doily designer and the flatness band call "flat". | Affects every doily, the lab mirror and the golden reference files. | `docs/flatness_radius_note.md` |
| D5 | **Where `next st` starts after a join.** Today it is the stitch the join went into; many crocheters read "sl st in next st" as the one after. | A notation-semantics change that would alter existing patterns' graphs. | `docs/decisions.md` 15 |

## Known issues

### Evidence from the vintage doilies (read this first)
- **V0 — Blocked view showed crumpled, self-intersecting blobs (user report 2026-12-04) → fixed.** The old Blocked mode projected the crumpled *free* 3D state onto a plane and pinned every edge stitch at its crumpled radius. Blocked and On a table now start from the pattern's reference embedding (a chart-like planar layout), pin what a blocker pins (the points, symmetric) and relax in the plane (`spec/physics.md` §7, `docs/blocking_research.md`). A new blocking verdict: all 20 vintage doilies come out "blocks flat" or "firm pinning"; the two teaching pieces, the hyperbolic plane, the cone and the sphere "will not block flat". Before/after: `docs/feedback/2026-12-04-blocking-before-after.png`.
- **V1 — The 3D sim calls 0 of the 13 vintage doilies flat** (9 cup, 4 ruffle). These are real pieces that were made and blocked flat, so this is direct evidence that the free 3D sim's cup/ruffle classification is not trustworthy for lace. It agrees with the analytic rule on one doily. See `docs/sim_corpus_report.md`.
- **V2 — The analytic flatness rule calls 9 of 13 flat** (4 of those only as "flat (loose loops)") **and 4 ruffle.** So the rule is wrong on about a third of real blocked doilies, in the direction of false alarms — the opposite of the "too lenient" worry in F1.
- **V3 — Only 13 of 51 vintage candidates were expressible.** Blockers, by count (a pattern can have several): joining motifs 12 (9 of the 13 transcribed are single motifs cut out of joined pieces — real joins should recover some), starting on a non-crochet centre (linen, braid, mould, cord) 10, working into an earlier round 6, working into a picot 3, descriptions rather than instructions 3, working into single chains of a loop or ring 2, plus roll / knot / star stitches and plaits. Full list: `data/corpus/VINTAGE_NOTES.md`, `data/corpus/NOTATION_FEEDBACK.md`.
- **V4 — Provenance limits:** two books carry no date in the scan and were not used (*Old and New Designs in Crochet Work*, *Priscilla Edgings and Insertions*); Dillmont's date is inferred from a shelf mark and a pre-1918 imprint; Beeton's 1870 is the preface date; Beeton's "long" / "double long" are read as treble / double treble.

### Snowflakes
- **S1** — 13 of 80 random designs over-stretch when pinned to their template (14–21 % in the loops under the arms; 7 are 5-pointers). Shown as "needs a look"; the template cannot predict them yet. The test threshold was lowered from 95 % to 80 % to match.
- **S2** — Variations gallery takes about 2 s for 12 designs (each solves for its body shape).
- **S3** — Valley chains pin with 15 % slack (an engineering margin), so they sag slightly instead of sitting taut.
- **S4** — Notation limits: arm branches are picots only, arms must be the last round (cannot return to a chain spine after a branch; a picot cannot be worked into).
- **S5** — Chart: on 5-point designs with valley anchors the valley chains read as two lobes; the one-arm view is tall and narrow for 12-point pieces.

### Yarn estimates
- **Y1** — The model is unvalidated against real yarn: nominal figures are about ±20 % until a swatch is weighed. The ±8 % / ±6 % calibrated bands are assumptions, not measured.
- **Y2** — dc throws come out about 18–20 % above the commonly quoted "about 2000 yd".
- **Y3** — Post-stitch factor (1.2) and popcorn closing are guesses; one tension is assumed for the whole piece; ball-break warnings assume the first ball was full.

### Blankets
- **B1** — Not expressible in the notation: corner-to-corner (C2C), crab stitch (reverse sc), motif joins (described in words only).
- **B3** — Above 50 000 stitches only a swatch is compiled and charted (size, counts and yarn stay exact). The stitch-by-stitch counter is offered up to 20 000 stitches.
- **B4** — The studio's results panel does not list the 3D per-region verdict (body / sides / corners); the embedded 3D view shows it as one line. API: `regionShape()` / `SimView` `onStatus → status.regions`.
- **B5** — Preview polish: borders look thin at blanket scale; shell and picot edges are drawn straight; granny-square preview is plain nested bands.
- **B6** — The moss-stitch *swatch* puckers at its sides in 3D (the 6-row swatch's own edge fit is −12 %); the full blanket fits.

### Motif designer
- **M1** — Joins are real for most layouts (see Closed). Still in words, labelled "not checked": flat braid, chain cord and unjoined layouts; brick and shifted rows (a side meeting two neighbours — partial-side joins are out of scope); seams between circles and the gap fillers of square-packed circles; shell and picot border rounds. Triangle-grid borders still pucker.
- **M4** — Half and quarter motifs (half hexagon, half-square triangle, half octagon, quarter square) are worked in rows: circle centres and V-stitch rounds fall back to solid rows; they carry the parent's flatness verdict; triangles and pentagons have no half. They are shown as text in the Design tab and as a clipped whole motif in the layout preview.
- **M5** — Layered (3D) petals are not expressible (need working into an earlier round).
- **M6** — Layout preview: texture hints are faint (granny squares read as nested bands); long assembly lists repeat per row.
- **M7** — Design tab on a phone: a long scroll to reach the rounds list; yarn-and-hook choice sits inside the Size & edge panel; circle edges are 12-fold so an sc edge after dc rounds is solved to hdc.

- **M10** — Generated granny octagons are flat by the numbers but crochet oddly ("3 dc in next st" mid-cluster, a lone dc wedged in, a corner worked into a cluster's middle stitch). Needs a designer's eye.
- **M11** — 4 of 162 octagon motifs with alternate-round corners are not flat; one random octagon design is judged as a circle because the guided check rejects its plan.
- **M12** — The guided corner check is lenient: it accepts a declared shape when corners are found in a third of the rounds.
- **M13** — Counter shows a colour change as a banner on the step where the yarn changes, not as a step of its own (a separate step would shift saved progress).
- **M14** — Motif drawing: lace arches are heavy at full size; mesh and granny are hard to tell apart at 40 px; the Layout tab's Select/Paint/Shape toolbar is below the fold on a phone.

### Joined projects (multi-piece patterns)
- **J1** — Joins are along whole sides of a piece's last round only; no joining mid-piece, no 3D assemblies (bags, garments, amigurumi limbs), no borders round circles.
- **J2** — Still open after the joins bug-fix pass: the simulators place pieces by `place` plus a correction instead of the shared placement solver in `core/project`; relaxed motifs come out smaller than blocked ones, so in the fast sim 9 of 18 border sides of a honeycomb wave although the analytic edge fit is within tolerance; the sim's half-motif and hexagon layouts disagree by 6–12 % on a filler's sides (visible only with "resting on a table"); a hand-written slip stitch added after a corner stitch into a space is read as replacing a chain; brick and shifted-row layouts (partial-side joins) and seams between circles are not compiled.
- **J3** — 3D: assembled projects always use the fast solve and are refused above 4000 stitches (simulate a patch); 20 motifs take about 15 s. Each piece's shape is judged with the assembly resting on a table (a joined blanket can hinge about its join lines at no energy cost); joins, border and the whole are judged free. The viewer opens Blocked (§6 for most projects, issue P8); the per-join verdicts are listed once the free state is solved.
- **J4** — Chart: join ties are faint at whole-view zoom; granny corner chains slightly overlap the neighbour across a join.
- **J5** — Mandala mode: the symbol chart is crowded on big mandalas (the ring preview is the better view); front-post stitches are treated as full-height dc by the flatness check; 2 of 224 random mandalas are not flat.

### Chart
- **C1** — Ripple rows are drawn flat rather than as zigzags.
- **C2** — Border-round labels bunch up at the start corner; a 3-sc corner reads as a short diagonal at small sizes.
- **C3** — Circle-to-square switches shape abruptly at the squaring round; rectangle-in-the-round is drawn as a stadium.
- **C4** — Closing rounds of spheres read poorly (long decrease legs).
- **C5** — "JIS" symbol style is unverified against the standard.

### 3D / physics
- **P5 — Blocking verdict: thin evidence, two thresholds set after looking.** `t2` (0.20) sits between vintage rosette-8 (needs 18 %) and the hyperbolic plane (21 % lab / 28 % app); `fold_tol` (0.20) between the vintage picot-rosette-6 (15 % of a round's segments cross) and the ruffle teaching doily (31 %); `deep_relief` 0.35 makes "auto" pin points only on most pieces. Rounds worked into a ring are not judged (rosette-11's 22 dc in a ch-11 ring are 38 % too full in the network). Needs real blocked measurements (I1).
- **P6 — Full fans still overlap a few stitches when pinned** (rosette-8 Rnd 6/9/10: 1–6 % of segments cross) and rosette-8 is pinned out 18 % (its Rnd 3 is 16 % over by the count rule), so its Rnd 11 loops pull straight: the blocked rosette reads as an 8-point star with straight edges rather than round scallops. Star-16's points lean slightly (its Rnd 10 stitches lean in the reference).
- **P7 — "Pinned to 85 %" is common**: the reference radii come from the flatness rule, which overstates lace by 6–17 % (D2); the search stops at s_min 0.85. Harmless for the verdict, but the "% of chart size" readout is not a measured size.
- **P8 — Projects still block and rest the old way** (§6: grown, then pinned to the assembly outline) unless ≥ 90 % of their nodes have an assembled reference position; the 2 × 2 join-as-you-go granny fixture has 86 % (its join slip stitches and turning chains have none), so it uses §6 — its blocked view was already flat. Projects of circles have no assembled reference at all.
- **P1** — The 3D view is a tendency, not a verdict: weak bending resistance makes it over-sensitive; it disagrees with the count rule on 4 of 16 corpus patterns (`docs/sim_corpus_report.md`). `tau_flat` was tuned on the fixtures.
- **P2** — Circle-to-square still reads as cupping in 3D (A 0.31 at 40 cm, 0.29 at 60 cm; declaring the shape does not help — the squaring round is the problem). Rectangle-in-the-round reads "cup" (A 1.94): it gets no polygon reference layout. A 22 cm hexagon can settle in a shallow fold. The generated mitred square is now flat (A 0.02).
- **P3** — No self-collision, gravity (except the optional "resting on a table" view) or stuffing: the sphere relaxes like an empty bag.
- **P4** — Cross-machine: shape numbers differ by a few 1e-3 between CPUs; sphere and hyperbolic-plane agreement between the two sims is fragile (several stable states).

### Flatness check and assistant
- **F1** — Lace check is lenient by construction: most lace rounds pass only as "flat (loose loops)".
- **F2** — Polygon and border rules exist in the app only; the Python lab's flatness mirror has not been updated.
- **F3** — Ovals and pointed rounds are still judged as circles.
- **F4** — The fix assistant inherits F1 and can suggest a shorter chain than a designer would choose.

### Data, docs, infrastructure
- **I1** — Stitch parameters are nominal; no real swatch measured; the swatch photo tool is validated on synthetic photos only.
- **I2** — Literature review: citations checked through search metadata; DOIs not resolved live. Unconfirmed items listed at the end of the review.
- **I3** — `docs/screenshots/` is about 46 MB; the per-preset snowflake matrix is git-ignored and regenerated on demand.
- **I4** — Counter: "< 1 min left" hint and reload-at-checkpoint prompt not done (review N7).
- **I5** — Stiffness fitting is a stub (needs load tests).

## Closed

- Joins core, 13 of 14 downstream bugs fixed: side orientation for pieces worked in rows (the half-hexagon filler now lies flat, seams uncrossed); join-as-you-go on any last-row side of a half motif; quarter-square and half-octagon sides; stitch corner joined to a chain-space corner (`node.joinAt`); a corner is one seam point and the planner uses the compiler's own counts (3.6.3.6 and 3.4.6.4 now compile with every method); decreases over inner corners; honeycomb placement from blocked geometry; one placement solver for chart and symmetry; `W_JOIN_LOOP` for joins that cannot close; own-line `Fasten off.` after a range; a ring on the `Foundation:` line as turning-chain base; `ch N (loop)` for an opening chain loop; counter text for split groups; the `sunburst-square` preset; piece-aware 3D progress label; chart culling (80-motif zoom 1420 → 554 ms).

- D4 (vintage corpus) → the owner uploaded 15 scanned books; 13 public-domain patterns (1847–1915) transcribed with verbatim sources and provenance (`data/corpus/vintage-*.cro`, `VINTAGE_NOTES.md`). The PDFs are not in the repository.
- D7 / B1 (real joins) → patterns can be multi-piece projects in one stitch graph: join-as-you-go, sc / slip-stitch / whip-stitch / mattress seams, borders round a joined piece, colourways per copy; mismatched sides are compile errors. Charted (assembled, one piece, join detail), simulated (per-join verdicts), counted, and emitted by the motif planner and the blanket studio. Design: `spec/project.md`.
- Mandala maker → a Mandala mode in the designer (same engine as doilies; textured rounds, colour per round).
- I6 (`app/scratch/`) → removed with the owner's approval.

- D3 / D6 (loosen the corner detector?) → resolved without loosening: an optional `shape:` header turns on guided corner detection; undeclared patterns behave exactly as before. Small motifs, 2-sc corners and V-stitch sides are recognised when declared; the Editor offers "mark it as a square". Motif flat rate 290/300 → 300/300.
- B2 / M1 (colours were annotations) → colour changes are part of the notation and the stitch graph (`change to B`, `Rnd 3 (B):`); chart, counter, yarn-per-colour and the editor use them; old colour comments can be upgraded in one tap.
- M3 (octagons could not take granny, moss, V-stitch…) → corners increase every other round; the polygon rule accepts plain rounds on declared polygons; 158/162 such octagons flat.
- M8 (V-stitch rounds restricted) → restriction removed with the declared shape.
- M9 (two compiler oddities) → not reproducible in the compiler; the spec wording was clarified and the generator's workaround removed.
- M4 / M6 / M7 → half and quarter motifs are drawn; ten distinct textures; phone Design tab shows the rounds list without scrolling; assembly lists compressed.
- `Row 2 (RS):` was read as a colour label → (RS)/(WS) are side markers again.

- Snowflake 3D view was a tangle (user screenshot, `docs/feedback/`): arms modelled as two cords of different lengths → now one stiff cord; pinned to template; top-down view.
- Blocking template too large on three presets (15–26 % stretch) → all presets ≤ 11 %.
- Picots drawn as bowties → loops. Tab row showing through the phone top bar → opaque.
- Chart drew snowflake arms on a circle → radial spines, one-arm view.
- Flat squares and hexagons read as "ruffles" → polygon rule.
- `turn` at the start of a border round applied to the following round → fixed.
- Blanket without a border wrote "Fasten off" on a row-range line → final row split out.
- Corpus slip in `sunburst-dtr-doily-20` Rnd 8 (found by symmetry analysis) → corrected.
- Lab CI failed on GitHub's runner (CPU-dependent metrics, BLAS threads) → tolerant comparison, single-thread.
- Review findings R3, R5, R6, R10, R11, R13–R16, R19, R21, R23 → fixed (see `docs/review.md` and the README).
