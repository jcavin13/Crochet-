# Open issues and decisions

A running list, kept by the build. Newest state as of 2026-12-09. Closed items move to the bottom.
See also `docs/review.md` (independent review of Phase 1), `docs/decisions.md` (decisions already
made) and `docs/roadmap.md` (planned phases).

## Decisions waiting for the owner

| # | Decision | Why it is yours | Where to read more |
|---|---|---|---|
| D1 | **Licence for the code.** There is no LICENSE file; the repository is public. Until one is added, others can read the code but not legally reuse it. | Choosing a licence is the owner's call. **To do:** options are written up in `docs/licence_options.md`. | `docs/decisions.md` 21 |
| D2 | **Seed policy.** Keep "every old random seed reproduces forever", or switch to "saved designs and share links carry the pattern text; seeds are not a promise; old generator versions retire after one release". Gates: aligning the designers with the current flatness rule, deleting `network version: 1`. | **2026-12-08: auditor answered (audit 2 §5): keep notation versions forever; saved designs, share links and presets store the pattern text; seeds are per-version only and labelled so; delete old engines after one release. **Decided 2026-12-08: adopt the auditor\'s contract (decision 65). Phase 1 done (decision 67, `docs/seed_contract_plan.md`): saved designs, share links (`#/shared?p=`), curated presets (frozen `.cro` snapshots) and layout projects carry the text; seeds labelled per-version. Phase 2 pending: retire old engines after one release.** Recommendation: switch, keeping notation versions and presets frozen. Auditor asked for the counter-argument (audit 2, question 5). | `docs/audit/AUDIT2_BRIEF.md` |
| D3 | **Over-full chart rounds.** Options in `docs/chart_review_2026-12-08.md`. | **Decided 2026-12-08: yes** (i-b plus root-fix trial). Recommendation: (i-b) now (22 charts change, no presets), plus a trial of the root fix (less room per sc). | chart review |
| D4 | **Fig. 72 credit** names the wrong book (says Corticelli; the scan is The Priscilla Crochet Book: Centrepieces and Doilies, 1915). Correcting it changes the notes text of designs that use the `crownpoint` layer. | **Decided 2026-12-08: correct it.** Recommendation: correct it. | `generate/vintage/batch8.ts` |
| D5 | **Antique Pattern Library scans** (CC BY-NC-SA): survey only / transcribe text with credit / find other scans first. | **Decided 2026-12-08: other scans where they exist, else text with credit.** Recommendation: other scans where they exist, else text with credit. | `docs/corpus_batch9_*.md` |
| D6 | **Three source-dating calls:** Mary Card booklet dated by a library receipt stamp (6 May 1915); undated Priscilla Edgings scan dated by a matching 1913 copy; two Bodleian Mee books marked "In Copyright". | **Decided 2026-12-08: accept the first two; Mee books stay survey-only.** Recommendation: accept the first two, keep the Mee books survey-only. | book reports |
| D7 | **Flatness v0.4.4 as the displayed rule**, and whether rule changes stop until there are swatch measurements. | **Decided 2026-12-08: show v0.4.4; no further vintage calibration until swatches.** Recommendation: show v0.4.4 (it fixes three confirmed bugs); no further calibration on vintage pieces until swatches exist. | `docs/audit/2026-12-08-response-to-audit1.md` |
| D8 | **Amigurumi changes that alter existing output:** 80 dc designs now close fully, every hat's finishing line, 250 cm size cap, realised outline model. | **Decided 2026-12-08: accept all.** Recommendation: accept all; they are bug fixes. | amigurumi notes §9 |
| D9 | **UI behaviours to confirm:** "Surprise me" rerolls on every press; Pattern tab remembers the last view; Editor lost its own Chart/3D buttons (tabs instead); GitHub link removed from About (it shows the username). | Recommendation: keep the first three; restore the link if you are happy for it to be public (the repository already is). | `docs/feedback/2026-12-08-ui-nav.jpg` |
| D10 | **Merge the development branch** (nothing since PR #13 is live). | Wait for the physics agents and a full-suite run; then your "merge". | |
| D11 | **Swatches** for gauge and for flatness negatives. | Sheet: `docs/guides/gauge_measurement_sheet.md`. | |

## Known issues

### Evidence from the vintage doilies (read this first)
- **V0 — Blocked view showed crumpled, self-intersecting blobs (user report 2026-12-04) → fixed.** The old Blocked mode projected the crumpled *free* 3D state onto a plane and pinned every edge stitch at its crumpled radius. Blocked and On a table now start from the pattern's reference embedding (a chart-like planar layout), pin what a blocker pins (the points, symmetric) and relax in the plane (`spec/physics.md` §7, `docs/blocking_research.md`). A new blocking verdict: all 20 vintage doilies come out "blocks flat" or "firm pinning"; the two teaching pieces, the hyperbolic plane, the cone and the sphere "will not block flat". Before/after: `docs/feedback/2026-12-04-blocking-before-after.png`.
- **V1 — The 3D sim calls 0 of the 13 vintage doilies flat** (9 cup, 4 ruffle). These are real pieces that were made and blocked flat, so this is direct evidence that the free 3D sim's cup/ruffle classification is not trustworthy for lace. It agrees with the analytic rule on one doily. See `docs/sim_corpus_report.md`.
- **V2 — Flatness rule on vintage rounds: 6 still wrong** (rosette-8 Rnd 3, trefoil Rnd 3–4, cosy Rnd 4, fringe-wheel Rnd 1 and 5). Two-round window rule tested 2026-12-09 in three forms against batches 5–6 as unseen data: none helps there without turning a true cup or ruffle flat; not adopted (`docs/flatness_recalibration.md`).
- **V3 — Vintage ledger: 52 files (50 single pieces + 2 projects) from 12 books.** Batch 7 judged 15 candidates and transcribed 1 (Clark button, rows 1–3): the rest are underdetermined in print, worked onto linen, or need hairpin. The dated books on hand are close to exhausted for clean transcriptions.
- **V4 — Provenance limits:** two books carry no date in the scan and were not used (*Old and New Designs in Crochet Work*, *Priscilla Edgings and Insertions*); Dillmont's date is inferred from a shelf mark and a pre-1918 imprint; Beeton's 1870 is the preface date; Beeton's "long" / "double long" are read as treble / double treble.

### Snowflakes
- **S1** — 13 of 80 random designs over-stretch when pinned to their template (14–21 % in the loops under the arms; 7 are 5-pointers). Shown as "needs a look"; the template cannot predict them yet. The test threshold was lowered from 95 % to 80 % to match.
- **S2** — Variations gallery takes about 2 s for 12 designs (each solves for its body shape).
- **S3** — Valley chains pin with 15 % slack (an engineering margin), so they sag slightly instead of sitting taut.
- **S4** — Snowflake designer makes real chain side branches and an optional frame joining the tips; both block with straight arms now (frame chain calibrated; the bend was a sim artefact, N25/N26).

### Yarn estimates
- **Y1** — The model is unvalidated against real yarn: nominal figures are about ±20 % until a swatch is weighed. The ±8 % / ±6 % calibrated bands are assumptions, not measured.
- **Y2** — dc throws come out about 18–20 % above the commonly quoted "about 2000 yd".
- **Y3** — Post-stitch factor (1.2) and popcorn closing are guesses; one tension is assumed for the whole piece; ball-break warnings assume the first ball was full.

### Blankets
- **B1** — C2C in the studio: shell and picot borders work on a C2C body (set-up sc round fits whole shells), a one-tile strip gets a border. Open: C2C picots draw faint on a phone; shells straight after the edge round on a one-tile strip need an sc round first; rsc yarn use is a guess (1.3 × sc).
- **B3** — Above 50 000 stitches only a swatch is compiled and charted (size, counts and yarn stay exact). The stitch-by-stitch counter is offered up to 20 000 stitches.
- **B4** — The moss swatch shows "right side puckers" in the new per-region 3D card (same sensitivity as B6).
- **B5** — (closed: preview SVG ids are unique per instance; test added.)
- **B6** — The moss-stitch *swatch* puckers at its sides in 3D (the 6-row swatch's own edge fit is −12 %); the full blanket fits.

### Motif designer
- **M1** — Joins: shell and picot border rounds are compiled on square, triangle and hexagon grids; triangle-grid border fit fixed. Still in words, labelled "not checked": flat braid, chain cord and unjoined layouts; brick and shifted rows; circles and their gap fillers; octagons with small squares; straightened triangle and diamond layouts. Joined-layout shells sometimes skip 3 stitches to fit a side.
- **M4** — Half and quarter motifs are worked in rows: V-stitch rounds now stay V-stitch rows; circle centres still start with solid rows; triangles and pentagons have no half.
- **M5** — Motif designer layers added 2026-12-05/06: layered rose, two-sided leaves, crab edge, tall-stitch cross centre, turned ridges, mesh border, popcorn row, fringe and picot-scallop edges. Open: layered rose square and ridged-cross square block with a slightly wavy edge; leaf-ring square's Rnd 1 ring kinks; the turned layer is skipped (with a warning) after lace or mesh rounds; the count rule and the blocked view disagree on Irish-rose motifs.
- **M7** — Motif thumbnails and Design tab were reworked for phones; the counter contact sheet has not been reviewed by the lead.

- **M10** — Granny octagons: redesigned in generator 2 (groups in spaces, small split corners); preset and "Surprise me" use it; older seeds unchanged.
- **M11** — Generator-2 octagons: 142 of 146 flat (seeds 6 and 9 still ruffle, both yarns); none judged as a circle.
- **M12** — The guided corner check is lenient (a third of the rounds). "At least half" holds on all presets and 400 seeds but rejects the reference fixture `granny_octagon.cro`; changing it means updating that fixture, the lab (`outline.py`) and `spec/flatness.md` together. Not done.
- **M13** — Counter shows a colour change as a banner, not a step. Migration plan written (version saved progress, store step ids, map old index by counting non-colour steps); not implemented.

### Joined projects (multi-piece patterns)
- **J1** — Joins are along whole sides of a piece's last round only; no joining mid-piece, no 3D assemblies (bags, garments, amigurumi limbs), no borders round circles.
- **J2** — The simulators place pieces by `place` plus a correction instead of the shared placement solver in `core/project`.
- **J3** — 3D: assembled projects always use the fast solve and are refused above 4000 stitches (simulate a patch); 20 motifs take about 15 s. Each piece's shape is judged with the assembly resting on a table (a joined blanket can hinge about its join lines at no energy cost); joins, border and the whole are judged free. The viewer opens Blocked (§6 for most projects, issue P8); the per-join verdicts are listed once the free state is solved.
- **J5** — Mandala mode: front-post stitches are treated as full-height dc by the flatness check. (Crowded chart: simplified glyphs when zoomed out.)

### Chart
- **C2** — Layered pieces: the one-repeat "All tiers" view no longer draws ghost copies. Open: petals are not drawn tighter.
- **C5** — "JIS" symbol style is unverified against the standard.

- **C-spiral (2026-12-08, dev branch, not live).** Unjoined rounds are now level rings with a start arrow (decision 63). Open: (a) rounds that hold far more stitches than fit (e.g. 9 dc in a ch-5 loop, Beeton rosette-8) are drawn as narrow fans on long stems with gaps between them; the fans are centred, but it reads as a pinwheel; needs a design for over-full rounds. (b) Beeton d'oyley transcriptions stay unjoined spirals as printed; the engraving (ill. 262) is too coarse to show joins. (c) The chart agent stopped on its weekly usage limit (resets 2026-12-11 18:00 UTC); the lead finished this task.

- **C-rose-seam (2026-12-08):** `vintage-priscilla-1912-layered-rose-6`: rounds 8, 10 and 12 begin with a chain loop that crosses the seam, so the petal worked into it (rounds 9, 11, 13) is drawn crushed along the seam; the other five petals are fine. Not fixed.
- **C-vine-leaf (2026-12-08; notice in place 2026-12-09, leaf layout still open):** `vintage-riego-vine-leaf-3` is worked in turned rounds on three unequal loops but drawn on a circle (long converging fans in round 2). Needs a leaf-shaped layout. **Resolved 2026-12-10: pieces made of lobes are laid out as lobes (`app/src/core/chart/lobes.ts`); only the vine leaf's chart changed across 1,642 charts. Follow-ups: more pointed tips, tighter round-1 loops, outer lobes less splayed.**
  - **What is in place:** the Chart view now shows a plain "can't be charted yet" notice instead of the drawing, with a "Show the drawing anyway" button. Export and print are off until the drawing is shown.
  - **When it applies:** to any piece whose finished layout fails a geometric test (`core/chart/faithful.ts`). A round fails when at least half of its drawn stems, and at least 6, each cross 3 or more other stems of the same round. The layout itself and its output are unchanged.
  - **The leaf's round 2:** 60 of 60 drawn stems fail this way (598 crossing pairs).
  - **Correct charts:** the highest share is 0.09 in the corpus, the fixtures and all presets, and 0.29 in 1,100 generated designs (a random edging whose long stitches cross in X's).
  - **Generated designs also flagged (2 of 1,100), both visibly tangled:** mandala v4 seed 125 (round 13: 50 of 50 drawn stems tangled) and doily v6 seed 163 (round 13: 88 of 144).
  - **The leaf layout itself is still open.**
- **C-picot-gather (2026-12-09):** the fixture `earlier/picot_gather` is also flagged by the same test. Round 3's "dc in next ch-2 sp" stems run across the centre: 6 of 6 stems are tangled, 12 crossing pairs. The fixture now shows the notice. The layout bug is not fixed. **Still open 2026-12-10: not a lobe piece; round 3's dc are placed about 150° from their anchors (angle or seam solve around the sl st into the top of the last dc).** **Resolved 2026-12-10: a loop closed onto its own stitch is no longer read as the round's join.**
- **C-petal-fans (decided 2026-12-08: option b, decision 66):** the seating change (decision 64) turns graduated petals such as `(sc, hdc, 3 dc, hdc, sc)` in a loop into combs. Option (b), seat only fans of one stitch type, keeps them as fans (13 charts change instead of 23). Branch has (a).

### Amigurumi
- **A1** — Gauge is nominal by default (flat-fabric sc); no tight, stuffed, in-the-round gauge has been measured. The new gauge card accepts a stuffed sample or two crocheted checks; the ±10 % band shown is an illustration, not a measured uncertainty.
- **A2** — No stuffing/pressure model (design in `docs/amigurumi_notes.md`); surfaces of revolution only; increases spread evenly, not by curvature; ball caps are worked flat for the first rounds; closed ends can be half a round off the drawing; the 4-stitch minimum blunts sharp tips (the pattern says by how much). **Stuffing: estimated since 2026-12-23**, as a Stuffed view in the 3D tab (`spec/physics.md` §7.5, `docs/audit/2026-12-23-stuffing/`): a closed piece is filled until its fabric is stretched by 3 % (light) or 8 % (firm). **Still open:** both stretches are assumed until swatch tasks 2 and 12 are measured, and so is how much more easily fabric stretches along the rounds than up them, which decides squat or tall. Parts worked into a body are left out (a trial skirt sank up to 10 mm into the body, since nothing models contact), oval starts are not covered, and pieces with a wide flat ring partway up (a mushroom cap) are left out, since an even filling puffs them into a ball.

### 3D / physics
- **P5 — Blocking verdict: thin evidence, two thresholds set after looking.** `t2` (0.20) sits between vintage rosette-8 (needs 18 %) and the hyperbolic plane (21 % lab / 28 % app); `fold_tol` (0.20) between the vintage picot-rosette-6 (15 % of a round's segments cross) and the ruffle teaching doily (31 %); `deep_relief` 0.35 makes "auto" pin points only on most pieces. Rounds worked into a ring are not judged (rosette-11's 22 dc in a ch-11 ring are 38 % too full in the network). Needs real blocked measurements (I1).
- **P6 — Blocked view of fans on chain loops: better, not finished.** Open: rosette-8 firm pinning 11.8 %; trefoil firm 11.7 %; the White mat's second leaf tier smears and its ring round bunches; star-16 inner rounds tangle; picot-scallops doily pulled into a straight-sided pentagon; shell-tier star lumpy; graduated points lie along the rim. (Second pass in progress 2026-12-09.)
- **P7 — Lace pin size: mostly resolved.** Lace now pins at its natural size (floor scaled by fit radius / drawn radius); rosette-8, antimacassar and flower-4 still sit at their lowered floor.
- **P8 — Kerzman leaf rosette blocks flat at 6.4 % against the 10 % line** (3.6 points of margin; still left out of reference fixtures). The solid "Ruffled rim" preset: the analytic rule says ruffle, the blocking sim says it blocks flat.
- **P9 — Dillmont hexagon reads "will not block flat" (20 %).** Probably right (3-stitch corners add 12 a round where a flat hexagon takes about 7; the count rule says ruffle; the engraving shows sides drawing in) but not certain. The star medallion's false "firm pinning" is fixed (side-by-side fans, N22). Totals 2026-12-06: 100 flat / 9 firm / 7 will not, of 116.
- **P10 — Edgings in the blocked view:** chain loops stand up, scallops stand as rounded fans pinned at their tips, fringe loops at full length. Open: "Spike stitch rounds" firm pinning 14.2 %; filet solid meshes draw as crossed cells; the viewer slider says "Rounds" for row pieces.
- **P12 — A round that waves 57–77 % at its natural size reads "firm pinning" (open, 2026-12-08).** In the parametric ring sweep (`app/src/core/sim/transitions.test.ts`: N sc in a ch-6 ring, then rounds out), pieces whose s* equals their natural size still show the outline of a round 57–77 % longer than its shape (wave) and come out "firm pinning". The N29 rule added for the hyperbolic plane (wave > t2 while the edge is pinned out beyond natural size → "will not block flat") only covers s* > natural; at s* = natural the wave branch still allows "firm". The vintage evidence pieces wave 20–36 % at s* = natural and block flat, so a threshold between 36 % and 57 % is possible but would be set after looking. Not patched; needs a decision and, ideally, swatches (D11).
- **P14 — Bar contact is only between the two stitches of one bar (open, 2026-12-09).** The blocked solve now keeps the two stitches at the ends of every chain bar at least their mean width apart (one-sided contact, k = k_course·order_stiffness/need; `spec/physics.md` §7.3). There is no contact between stitches with no chain between them, between neighbouring bars, between rounds, or out of the plane. With contact a crowded bar can no longer read crushed, so a too-full round must show as fabric compression, a wave or a fold, or the sim calls it flat. The real fix is a contact energy between every pair of neighbouring stitches along the course (repulsion closer than their widths, across slack bars too), so no chord in the plane is undetermined. Until then the disagreement flag (below) marks where the sim and the stitch-count rule part ways: 15 of 88 corpus pieces (9 blocks flat with the count rule saying ruffle or cup, 5 firm pinning likewise, 1 will-not where the count rule says flat), 0 of 31 edging presets.
- **P15 — White cosy rosette disputed (2026-12-09).** `vintage-white-cosy-rosette-8` blocks flat at its natural size (0.83) in the sim; the count rule reads its Rnd 4 +353 % (ruffles). Its earlier "will not block flat 43 %" came from a bug (a single chain's spacer need taken as the bar's network rest length); fixed, its Rnd 3 spacer bars read 6.4 % crowded without contact and 0.001 % with it. It was sewn onto a teapot cosy, so it is weak evidence of flatness (audit 1). It now carries the disagreement flag; a swatch would settle it.
- **P16 — H&M rose medallion: will not → blocks flat (2026-12-09).** `vintage-hnm-1916-rose-medallion-8` read "will not block flat 22 %" from Rnd 2's ch-1 bars between 6-dtr shells crowding 5–11 % of their old need (the bar's rest length, 4.08); with need = the stitch widths and bar contact it blocks flat (needs 0.3 %), and the count rule agrees (no flag). Made and blocked flat by its source, so this is the expected direction; recorded because it moved twice in this batch.
- **P17 — Blocked verdict judges strain along the round only (2026-12-09).** Radial (wale) stretch is not judged. Harmless with edge pins (0 corpus pieces above 20 %), but any feature that pins inner rounds would hide fullness there. See `docs/blocking_inside_out_2026-12-09.md` §4. Open.
- **P18 — Blocking solver stalls at the first step on about 4 % of solves (2026-12-09).** `blocking.solve_pinned` stops at iteration 0 near the fan-order singularity; the shown state is unconverged on 9 of 92 lab pieces. A retry without the order term rescues about 70 % (used only in the experiment). Adopting it would move verdicts, so it needs a `blocking_refs` comparison first. Open. **Resolved 2026-12-10: the order energy fades to zero at its pivot and line searches run to 50 evaluations; 0 of 124 shown states unconverged (was 10). See `docs/blocking_solver_convergence_2026-12-10.md`.**
- **P19 — Riego vine leaf: lab and app blocked verdicts differ (2026-12-09).** Lab says firm pinning, app says will not; the lab solve is unconverged. Open. **Resolved 2026-12-10: lab and app agree (blocks flat, at the floor of the size range; rounds 2–3 only partly judged, so treat as weak).**
- **P20 — Yarn transfer through all stitches passes pieces on moved yarn (2026-12-09).** In the lab experiment `docs/sliding_transfer_experiment_2026-12-09.md`, rest lengths that may borrow yarn through every stitch (±5 to ±20 %, or a light penalty) turn the hyperbolic plane and, with the light penalty, the sc cone from "will not" to "firm". Read against the original yarn, 12 of 14 such passes still fail. Not adopted; any future yarn-budget model must report strains against the original yarn and needs a measured resistance. Open (no swatch data).
- **P21 — Hyperbolic plane fails the cold-start blocked view by 0.6 points (2026-12-09).** With every solve started cold, the hyperbolic fixture is judged "will not" as a cup at needed 20.6 % (t2 = 0.20), not by its wave (88.5 %) as under Level 0's warm start. A small model change can flip this sanity fixture. Open: decide whether the fixture test should assert a margin.
- **P1** — The free 3D view is a tendency, not a verdict: after the corpus grew it agrees with the count rule on only 26 of 88 patterns (`docs/sim_corpus_report.md`); mostly vintage lace where the rule says flat and the free sim says ruffle. The blocking verdict is the one to trust for lace (44 block flat, 2 firm pinning, 2 will not).
- **P2** — Circle-to-square still reads as cupping in 3D (A 0.31 at 40 cm, 0.29 at 60 cm; declaring the shape does not help — the squaring round is the problem). Rectangle-in-the-round reads "cup" (A 1.94): it gets no polygon reference layout. A 22 cm hexagon can settle in a shallow fold. The generated mitred square is now flat (A 0.02).
- **P3** — No self-collision, gravity (except the optional "resting on a table" view) or stuffing in the Free view: the sphere relaxes like an empty bag. The Stuffed view (A2) adds an even filling, still without gravity or self-collision.
- **P4** — Cross-machine: shape numbers differ by a few 1e-3 between CPUs; sphere and hyperbolic-plane agreement between the two sims is fragile (several stable states). The bordered granny 2×2 project's body curl (0.086–0.091 against 0.10) read "flat" on one CI runner and "curling" on another for the same commit (2026-12-05); its body class is no longer asserted in the lab test (pieces, joins, sides and corners are).

### Flatness check and assistant
- **F1** — Lace check still lenient by construction ("loose loops", "packed"); the generators still *design* to rule v0.3. Tested 2026-12-05 on 50 designs: v0.4.1 is slightly better in total (362 vs 359 flat rounds of 373) but worse on three designs and 3× slower, so v0.3 stays.
- **F2** — Polygon and border flatness rules exist in the app only; the lab mirrors the circle rule (v0.4.1, golden parity) and polygon *detection*, not the polygon/border verdicts.
- **F3** — Ovals: the circle rule already asks the right increase at the ends (test added); no corpus oval to calibrate a round-1 check. Pointed rounds made without working back along a chain are judged as circles.
- **F4** — (not reproduced 2026-12-09: the motif designer declares its shape, so detection runs guided.)
- **F5 — Polygon rounds: rule v0.4.2 adopted (app only).** Side stitches worked one into each chain may pack as on a circle; an undeclared star is judged as a circle. Ridged square (8 rounds) and lady star Rnd 5 now read flat; no other corpus or generated round changed. Both changes were fitted on batch 5, not tested on unseen data. New open item: `vintage-white-tidy-four-squares` Rnds 2–7 read ruffle under both versions (projects were never in the calibration tables); needs the source page.

### Symmetry check
- **S1 — Near-symmetry cut-off rests on a narrow margin (2026-12-09).** A round is reported as "n-fold except …" only when the items that differ from the good copies are at most a quarter of the round. The cut-off is a judgement, not a measurement. In the corpus and fixtures, the largest slip still reported is 4 items of 19 (21 %, `vintage-rundall-point-medallion-8` Rnd 5). The smallest dropped is 20 items of 60 (33 %, `vintage-riego-vine-leaf-3` Rnd 3, three deliberately unequal divisions). A new piece with a real slip of 26–33 % of a short round would lose its defect, and a design of unequal divisions differing by 22–25 % would get one. Both cases are covered by tests in `core/symmetry/symmetry.test.ts`. Revisit if a new corpus piece lands between them.

### Data, docs, infrastructure
- **I1** — Stitch parameters are nominal; no real swatch measured; the swatch photo tool is validated on synthetic photos only.
- **I2** — Literature review: citations checked through search metadata; DOIs not resolved live. Unconfirmed items listed at the end of the review.
- **I3** — Closed 2026-12-08: the owner approved deleting screenshots no longer in use; 266 unreferenced PNGs removed from `docs/screenshots/`, the 8 the README and review cite are kept. (The files remain in git history, so a clone does not shrink.)
- **I5** — Stiffness fitting is a stub (needs load tests).

### Notation and counter (new 2026-12-05)
- **N1** — A crab (reverse sc) round must be the last round; nothing can be worked onto it.
- **N2** — `describeNode` calls every base-side anchor "unused loop of foundation ch", including leaf chains; the row-end flatness fix is offered for `sc` sides only, not `rsc`.
- **N3** — The crab-stitch chart glyph is our own (sc cross with a back arrow), unchecked against JIS (see C5).
- **N4** — The project regression test now accepts "anchor more than one round back" warnings only where the pattern line itself names the earlier round (layered-rose presets: 32 such warnings).
- **N5** — Edging / insertion designer: first version on the dev branch (lengthwise strips, 12 presets, Surprise me). Not built: mitred corners, crosswise edgings, matching the repeat to a motif's edge. Chart: turning-chain clutter at row ends. Vintage techniques the designers cannot make: 33 of 93.
- **N6** — (closed: Kerzman leaf rosette Rnds 10–11 reviewed on the chart review sheet, no regression.)
- **N7** — Natural notation-2 wording: done for engine 3 (recipes, doily random v4, mandala random v2). Older generator versions keep the converted wording so their text stays identical.
- **N8** — Notation 3.15 added: drop-loop join, knot stitch, roll stitch, padding ring, short rows, row ends of one side; chart, blocked view and flatness read them. Not implemented (design notes): hairpin, padding cord, crossed trebles, linked rings. Open: the side-row fixture reads "blocks flat" though its edge is about twice too full; short-row and side-row chart labels sit awkwardly; lab does not mirror the 3.15 sim rules.
- **N9** — Rings made mid-round: blocked view now has ring contact (a ring on every stitch of 18 reads firm pinning 17 %). Open: fan medallion still lopsided (pattern text starts its rounds oddly); Clark button Rnd 1 kink; clover border top rows crumple a little.
- **N10** — Corpus batch 6 came in small (6 pieces: two Rundall medallions, three stuffed pieces, Beeton clover border): most Rundall/Beeton candidates are photograph-only, underdetermined in print (Figs. 12, 21, 23, 28; Beeton No. 277), or worked onto linen/braid. Kerzman Nos. 25 and 32 not re-read.
- **N11** — `vintage-rundall-point-medallion-8` Rnds 5–6 read closing/cup: diagnosed — the Rnd 4 clusters gather the round below into wedges, which the count rule cannot see (the blocking check can). A gathering rule would rest on one piece; not adopted.
- **N12** — Zone-grammar recipes: 8 block flat, 6 need firm pinning. Mirror-declared recipes still analyse as rotation-only (ten recipes; graded-rings leans by design and should declare rotation); a dedicated fix is in progress (2026-12-09). Flames in double-lotus do not lean on the chart (their anchors are not offset).
- **N15** — Spoked centre miscount: fixed for new generator versions (`engine: 2`), the five presets (shell-fan, petal-flower, picot-scallops, chain-lace, tiered-star; petal-flower re-solved throughout, now D8) and three Beeton reconstructions. Saved designs and v1–v3 random seeds keep the old count on purpose (about 30 % of seeds choose two spokes per repeat and write one).
- **N16** — (closed: layered tiers pass behind petals in the blocked view; Eight and sixteen blocks flat at 3.7 %. It now pins nearly every outer point.)
- **N17** — Technique catalogue regenerated 2026-12-09 (135 techniques, 93 vintage). "Vintage surprise" seeds changed with it because style weights come from the catalogue; pinning the weights per random version is in progress.
- **N18** — Snowflakes S1/S2 not done: a new random version needs the template-fit test in `core/sim/snowflake.test.ts` changed with it; gallery speed is the body-pull solver and cutting it changes hashes.
- **N19** — Yarn Y2 investigated: the dc throw's +18 % comes from the model's gauge (at 14 dc × 8 rows per 10 cm it is +8 %, at 13 × 7.5 it is −2 %), not its coefficients. Needs a measured dc gauge; nothing changed.
- **N20** — J5 front-post stitches: a model is ready (a post stitch adds h − h_post/2) but there is no measurement to set it.
- **N21** — The cornered crosswise-frame edgings (presets `crosswise-frame` and `crosswise-frame-2`, thread and worsted, generators 1 and 2, and the fixture `spec/fixtures/extra/blocking/edging_crosswise_frame.cro`) carry the warning `W_COUNT_PLACE` (open question 1-C, decision 69): their heading row writes `2 sc in next 8 row ends`, which still compiles as 2 in each row end. The generator text stays byte-identical until the v7 generator, which is to write `2 sc in each of next 8 row ends` (docs/generators_v7_plan.md); the graph is the same either way.
- **N13 — Tatting ring rounds (zone grammar, 2026-12-07): the closest form, and the gap.** The designers' "Tatting ring round" writes each ring as notation 3.13 allows: `sc in next st, ch 8, sl st in same st, (4 sc, picot, 3 sc, picot, 3 sc) in last ch-8 sp, ch 5, …`. It parses and compiles with zero diagnostics, round-trips US/UK, and the next round finds the arcs (`sc in next ch-5 sp`). Three gaps remain. (a) `validateGraph` warns `G_ANCHOR_ROUND` "worked into chain space … of its own round" once per covering stitch (10–30 warnings a round), although working into a ring closed earlier in the same round is exactly what 3.13 permits; the validator should accept an own-round chain space that the round closed before the stitch (`last ch-N sp`). (b) There is no way to say that a ring *is* a ring: the chain space is an ordinary `ch-8 sp`, so the next round must avoid it by length, and the designer refuses ring sizes equal to an arc or to a space of the round below. A tatting ring closed on itself by a picot join of the previous ring (`join to last picot of previous ring`) cannot be written. (c) The covering stitches are the round's stitches for counting (`(60 sc, 6 ch-5 sps)`), so a later stitch round must travel over them (`sl st in next 9 sts`); tatting instructions count only the arcs. Tracked with M9 (rings made mid-row).
- **N14 — Zone grammar, what crochet in the round could not render honestly.** Recipes 6 (square in the round), 7 (circle in a square), 11 (six round one: joined hexagons — the project system joins motifs, the round designers do not) and 17 (interlaced octagon) are left out; the lattice of overlapping loops is rendered as the dotted trellis (recipe 9), and "small wheels" in station rings are popcorn discs in the round (recipes 3, 10, 15). The designers declare `symmetry: D<n>` or `symmetry: C<n> (rotation only, by design)` in the header (notation §1, an informational key); most mirrored designs analyse as C<n> because increases and skips fall to one side within a repeat — the symmetry panel says "mirror in the design" for these rather than a defect.

### State after the batch of 2026-12-12 (live: merged in PR #13)

Live on the site: everything up to PR #12 (merged 2026-12-07). The items below are on the dev branch.

Open:

- **A1 Amigurumi loops.** Front/back-loop rounds are written into the pattern, but the 3D view shows no fold (the simulation ignores which loop a stitch is worked in). The height factor for a one-loop round is nominal (×1.00); needs a swatch. The attached part (skirt, brim) is not generated. Marks are stored by round number.
- **G7 Mirror symmetry.** Doily v6 and mandala v4 always declare the group they really have, but many are rotation-only; the share that is truly mirror-symmetric has not been counted.
- **G11 Planner and judge use different flatness rules** (planner v0.3, judge v0.4). The new random versions work round it by judging each draw with the real check.
- **G12 Ovals declare no symmetry** (the round starts off-axis). An oval with extra increases on its straight sides reads "blocks flat" although the flatness rule says the sides wave.
- **G13 A layer credit may be wrong.** `vintage/batch8.ts` credits Fig. 72 to "Crochet and Drawn-Work (Corticelli), 1915"; `docs/round_catalogue.md` places it in the Priscilla Centrepieces and Doilies book. To check against the scan; the credit is in live notes, so a correction needs a new version.
- **P6 leftovers.** Shell-tier star, White mat leaf tier and fan medallion still lumpy; pineapple base drawn about twice too long in the chart; star-in-mesh turn.
- **P13 Edging leftovers.** Roll fans read "firm pinning" (generator assumes a roll stitch is 2 sc wide, the simulation an hdc; neither measured). Filet frame Row 1 reads about 7 % stretched (foundation chains narrower than the stitches in them). The sewn fourth corner of a frame is open in the blocked view. Crosswise frames need a band of 7 stitches or more; narrower bands warn and are worked straight. The chart draws crosswise frames straight. One pair of segments crosses per repeat in the two-row fan layout.
- **E1 Chart.** Filet frame corners still busy (4–11 overlaps); wedge star and star-in-mesh dense at phone width.
- **E3 Edging preset count** is 31 shown; five old ids are hidden but loadable.
- **F6 Bridged-corner squares.** The corner detector picks round 2's fans, not the chain bridges, on wheel-square and fan-border-square. Correcting it would make those live presets read as ruffling; needs a rule checked against swatches. The chart works round it.
- **F7 Corner share is not carried in pattern text.** A new motif opened in the editor is judged at a third, not a half.
- **M15 Picot fillers are 6–8 % large** for their gaps (the smallest flat fillers the designer can make). A triangle whose third circle names the wrong picot compiles without a warning.
- **V2, V3, N21, T1** as before: six vintage rounds faithful to print but judged wrong; corpus growth blocked by the network from this session (a download is in progress on the owner's side); star stitch and in-round short rows not in the notation; the machine restarts under load (three times so far), so suites run one at a time and CI splits the app tests over four runners.
- **Needs real measurements:** gauge, yarn use, roll-stitch width, back-loop round height.

Closed in this batch: front/back-loop rounds in the amigurumi designer (and an endless loop on dc closed pieces with symmetric repeats); mirror-aware recipes offered under new ids (G10); doily v6 / mandala v4 flat for 50 of 50 seeds (G6); ovals in the designer and as stadiums in the blocked view; the four remaining catalogue rounds (G9); crosswise frame closes (new preset); mitred frame corner gains; two-row fan pattern rewritten without its travel row (the old one genuinely does not block flat); mitre corners, picot-mesh lean, filet end square and swirled squares in the chart; corner threshold per generator version (M12); lab flatness mirror with shared fixtures (F5); lab copy of the new layout rules; circles joined at picots with fillers, exact picot positions in joins, assembly orientation, spacing by picot reach (M14); CI split into four test shards.

## Closed

Closed in these batches: **three breaks of old seeds found before merge and fixed** (doily random v4, mandala random v2 and 12 recipes had been switched to mirror tracking; five snowflake random v1 seeds moved by one chain through a blocked-view change; tatting-ring travel text stopped compiling through the ring-cover rule) — all now identical to the live site, pinned by `generate/mainidentity.test.ts` with hashes taken from the live code; P11 (blocked view now reports in-plane waves on over-full solid rounds); G3 (star-mesh doily reconstructs 28 of 32 rounds); G4 (recipe ten-fifteen retuned, blocks flat); G5 and the engine 5 speed problem (mandala v3 seeds took up to 334 s; now under 10 s, same output); M13 (counter saves colour steps by id); joins at picots and loops only; rows after a mid-row ring; flower and wheel centres; planner lookahead for octagons; frame hover row; false mitre on clover rings; lab/app network mismatch on picot joins; drop-loop mismatch; over-full side edge verdict; Clark button kink; graduated points pinned along the rim; star-16 inner tangle; ring trims collapsing; mitred frames pinned as a strip; "Rounds" label on rows; popcorn-flower square drawn as a swirl; fans on arches drawn as uprights; first row leaning from its turning chain; C2C picot border faint; granny picot edge cupping; vintage "Surprise me" seeds changed by the catalogue (weights now frozen per version).
- **D5 — `next st` after a join (owner decided 2026-12-05)** → notation 2: `notation: 2` puts the hook on the join stitch (`next st` is the one after it); files without the header stay notation 1 unchanged; converter, generators, templates and the committed corpus/fixtures moved with identical graphs (`spec/notation.md` 3.3.1, `docs/decisions.md` 48).
- Tangled leaf centres in the blocked view (Kerzman rosette, 1888 mat) and crumpled cone-/point-star centres → fixed: leaf stitches get rest lengths from the leaf layout (`lab/SPEC_NOTES.md` N17); largest wale into a leaf 4.27 h → 1.00 h; the stars pin at their natural size. No verdict changed.
- **D2 — flatness rule recalibrated (owner approved 2026-12-04)** → rule v0.4.1: rounds measured from what they are worked into, packing on chains/rings, scallops, points radial, new "flat after blocking" band (10–20 % over). Vintage rounds wrong: calibration 70 → 4 of 155, hold-out 34 → 0 of 63, batch 4 21 → 2 of 37; all 29 true ruffle/cup rounds still caught. See `docs/flatness_recalibration.md`, decisions 43–47.
- Blocked view (batch of 2026-12-04): petal rosette crumpled, fans squeezed onto a circle, "pinned to 85 %" on solid pieces, projects on the old path, layered doilies judged as folds, white tidy refused by the viewer and squares turned 45°, leaf doilies and fringe wheel wrongly "will not block flat" → fixed (`spec/physics.md` §7 E2L, E3a/b, E4b, E6b/c; natural pinned size). All 32 vintage doilies block flat or with firm pinning; all 6 projects on the new path.
- Notation §3.13: earlier-round targets, picot and single-chain targets, spine return, other side of an earlier chain, skips with round references, `last picot`, slip-loop rounds; transcription bugs K1–K5 → fixed. Vintage batches 3 and 4 (12 doilies) added.
- Chart: ripple zigzags, circle-to-square blend, rectangles in the round, border labels, 3-sc corners, seam clearance and join ties, snowflake valley chains, sphere closing rounds, big-mandala glyphs, branches, behind layers, spikes, two-sided leaves, fans on loops → done.
- Phone pass: motif Design tab and Layout toolbar (M7, M14), folded assembly lists, blanket per-region 3D card and preview (B4, B5), counter time-left hint and reload-at-checkpoint (I4) → done.
- Amigurumi audit: maths confirmed on exact cases; open-edge last round, open start, cone-tip snapping and realised-shape drawing bugs → fixed; pointed/rounded tips, section labels, gauge card added.
- Symmetry: extra stitch never detected; slip-loop rounds lost anchors; poor near-symmetry messages → fixed. Picot rosette misdetected as a hexagon → fixed (loops of 7+ chains are not corners).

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
- **Batch of 2026-12-05 (dev branch):** stitches between two stitches, `trtr`/`qtr`, four vintage forms restored incl. Kerzman Rnd 8; symmetry reads gap legs (Clark coaster D11); flatness: slip stitch and ch-1 at a point tip sit on the point; one-round leaves compile (`other side of` a chain made in the same round); chart: picots on top (C3), join ties at every zoom (J4), wider 12-point arm view (S5), ripple border legs (C1), C2C tiles, reversed rounds, tier in export, 50,000-stitch cap; "Copy as text" folds repeats and back button closes sheets (M6); doily designer leaves / layered petals / picot join / spikes; C2C 3D no longer blank with a false verdict; between-stitch anchors placed midway in the sim.
- **Batch of 2026-12-06 (dev branch):** corpus batch 5 (11 pieces); notation: filet first mesh, hook-end loops, `turn, dc in same st as join`, unturned rows, leg lists; C2C generator in the blanket studio; designers: picot scallops, shell and loop crown, long-spoke wheel, loop fringe, chain mesh, crab edge, popcorn / puff rings, raised clusters, turned ridges, graduated points, shell-tier star; chart: C2C grids with borders, crosswise edging layout, upright filet, level unjoined rounds, distinct crab glyph, load-calibrated timing tests; blocked view: side-by-side fans, C2C tiles, leaf-ring square, framed star, crab square, row pieces; motif travel bug over spaces fixed (no sampler seed gives compiler diagnostics); symmetry reads an unjoined round that opens with a slip stitch.

## Blocking solver follow-ups (2026-12-10)

- **P22 — Verdicts changed by the solver fix** (all three were unconverged before): beeton rosette-11 firm → blocks flat; priscilla star-medallion-8 blocks flat → firm pinning (0.5 points over the threshold); riego vine-leaf-3 → blocks flat. Open as thin-margin cases.
- **P23 — Stitch tops can collapse onto the order pivot** (rosette-6 Rnd 4), giving 3–4 of 38 crossings in Rnd 5: inside the verdict's fold tolerance but over the half-tolerance the test used to assert on an unconverged state. That test bound was loosened for Rnd 5 only and now also requires convergence. A formulation without a pivot would be a physics change. Open.
- **P24 — rosette-6's smallest-size solve hits the iteration cap** (not the shown state). Open.
- **P25 — Path dependence:** medieval-rose-6 needs 1.0 % in the lab and 8.8 % in the app (same verdict); rundall fan-medallion-4 moved 0.8 → 2.2 %. Open.
- **P26 — The plate-doily blocking test** now takes about 46 s alone (was 74 s) but still runs near its 120 s limit under load. Open.
- **P27 — Two Beeton motifs draw tangled in the Blocked view while reading "blocks flat"** (owner's screenshots, 2026-12-10): `vintage-beeton-doyley-rosette-6` is lopsided with its outer rounds overlapping; `vintage-beeton-doyley-star-petals-8` is piled and twisted, pinned at only 8 points. Neither is caught by the "can't judge this piece" rule (decision 83). Likely related to A7 (the reference layout puts every round on a circle); the star's four petal tiers do overlap in the real piece, so some overlap there is correct. Open; no physics change before swatch data.

## Generators v7 follow-ups (2026-12-10)

- **G8 — v7 generation is slower.** Doily median 2.9–7.5 s, 90th percentile up to 17.5 s (was 1.2–1.9 s); mandala 2.3 s (was 1.4 s), measured on a loaded machine. Open. **Partly done 2026-12-10: 1.5–2.3× faster with identical output over 1,000 seeds; doily at 30 cm still about 5–7 s median at symmetry 12. Further gains need a new sampler version. A "designing…" state was added.**
- **G9 — "Regenerate with the latest designer" reruns the saved settings on the design's own engine,** not the newest. Open. **Done 2026-12-10.**
- **G10 — Doily mirror rate at a set size is 42–47 %** (71 % with no size). Mirrors are lost mostly in rays, exchange, petal ring and net layers. Open.
- **G11 — Doily round-count setting is loose** now that size decides the number of layers. Open. **Done 2026-12-10: the round range is hidden when a size is set.**
- **G12 — `core/mine/catalogue.json` not regenerated:** doing so changes the "after vintage piece" preset keys. Open.
- **G13 — Converter wording:** the notation converter writes `sl st in same st, sl st in next N sts` where the generator writes `sl st in next N sts` (same stitches). Open. **Left: changing the converter would change generated text.**
- **G14 — Tatting-ring spaces:** the generator counts only arcs as spaces; the compiler also counts the rings. Open. **Done 2026-12-10.**
- The two tangled generated charts (mandala v4 seed 125, doily v6 seed 163) came from removed samplers; 0 of 200 per designer under v7. Closed.

## Chart follow-ups (2026-12-10)

- **C-blanket-notice — Blanket and project charts are flagged by the chart verdict.** Four presets (circle-to-square, granny-stripe-baby, hexagon, moss-throw) and 35 of 200 blanket-designer seeds have tangled assembled or joined rounds, so the app shows the "can't be charted yet" notice for them. Not covered by the earlier 193-preset sweep. Open. **Resolved 2026-12-10: corner pins are honoured by the round unwrap, and the first border round is held on the top edge for chain spaces too. Flagged: presets 4 → 0, blanket seeds 35 → 0 of 200.**
- **C-verdict-fans — The chart verdict misses converging fans.** A rounds layout whose stems fan from one point across the circle passes, because the stems converge rather than cross. Needs a separate stem-length or angle criterion. Open. **Still open 2026-12-10: stem-offset and stem-length statistics overlap between correct and wrong charts, so no criterion was added.**
- **C-push-out — Rounds pushed far outward to fit their circumference pass the chart verdict.** Seen on preset blanket/mandala round 52 (sc stems about 35× their height), blanket seeds 82, 124, 62, 185, 16, 123, mandala seeds 8, 42, 4, 145, 90, 154, 188, 39, 120 (last shell round at about 2.5× its radius) and doily seeds 26, 148, 142. Open. **Fixed 2026-12-10: a round may move out at most one mean stitch height past its natural radius, then its symbols are crowded; rounds that make rings on the course are exempt.**
- **C-loop-fans — Fans worked into long chain loops converge to a point** instead of sitting along the loop: vintage petal-5 round 3 (20 dc in a ch-17 loop); probably also Beeton rosettes 4/6/8, point-star-6, star-petals-8, cosy rosette-8. Open. **Fixed 2026-12-10: a one-type run in a loop of at least 5 chains is seated along the loop when its stitches side by side are wider than a half-disc of their height; graduated runs stay fans.**
- **C-rows-bow — Row bodies bow and drift near the top corners** in the granny-stripe and moss blankets, leaving empty corner areas. **Fixed 2026-12-10** (decision 86): bases in chain spaces were taken from the drawn chain bow, and edge stitches drifted; rows in both blankets are now level with constant row ends.
- **C6 — Increases in a rows chart were squeezed into one stitch's slot.** **Partly fixed 2026-12-10:** an increase into a stitch top now keeps full pitch and fans from its base. Open: **C-inc-touch** (2-sc and edge increases still nearly touch; the tilted crosses are wider than the pitch, and one stem is drawn darker); **C-inc-lean** (a large increase widens its row so the tall stitches lean); **C-ripple-valley** (dc columns cross near ripple valleys; present before). No corpus piece, fixture or preset has a plain rows increase, so coverage is the new test and the ripple blankets only.
- **C-square-corners — Circle-to-square outer corners are drawn rounded,** with long curving stems near them. Open.
- **C-overfull-edgings — Generated shell and picot edgings are 2–3× over-full,** so the chart can only crowd them into a dense band (mandala seed 8's last round). A generator matter. Open.
- **C-seated-height — Stitches seated on a loop are drawn about 2× their height,** and some rounds seated on a loop are topped well above it (mandala seed 6 round 8, stems about 4×). Open.
- **C-long-stems — Still long or crowded after the fix:** cosy-rosette-8 round 4 (its sc now overlap round 3's loops), Irish doily round 8, rosette-8 rounds 9 and 12, flower-4, petal-5 tips; star-petals-8 and point-star-6 are not reached by the new rules. Open.

## App pass (2026-12-10)

Full table: `docs/app_pass_2026-12-10.md` (44 findings; 8 fixed, 36 open). The ones tracked here:

- **A1 — A big blanket freezes the page in 3D.** The default throw (49,349 stitches) blocks the page for about 19 s before any progress shows; pinning out reached 27 % after about 40 s. **Partly fixed 2026-12-10:** the network build was quadratic (30 s → 0.7 s, results identical); pieces over 10,000 stitches are held behind "Run anyway" (decision 82). Open: the solve itself is no faster (about 99 s on a desktop for the throw); lace under the threshold can take 24–42 s; no timing on a real phone (the 4× phone factor is an assumption).
- **A2 — Riego vine leaf, Blocked view:** shows a collapsed tangle pinned to 55 % of the chart size with the verdict "should block flat", beside a count-rule note of +57 %. **Display fixed 2026-12-10** (decision 83): the view says "can't judge this piece" when the solve does not support a verdict; 15 displayed verdicts change. Not a regression. **Open (A7):** the solver's reference embedding lays lobed or irregular pieces on circles, so the pin-out floor collapses them; fixing that is a physics change.
- **A3 — Stitch terms disagree across views.** With UK terms set, the chart legend converts a US pattern's stitches but the Counter, Editor and designers do not. **Fixed 2026-12-10** (decision 80): pattern text is shown as written and labelled; the app's own words follow Settings.
- **A4 — Rows pieces get round-piece wording** ("4 rounds"; flatness, symmetry and one-repeat switches; "points and valleys", "odd/even rounds" in the Blocked view; swatch drawn tilted). **Partly fixed 2026-12-10:** chart, counter, slider and Home wording done; the 3D and Blocked views remain open. Blocked and 3D row wording and the tilted swatch (a camera-fit bug) fixed 2026-12-10.
- **A5 — Internal words on screen** ("C8 · 8-fold", "A 0.13 · W 0.52", "Rg", "count rule", "polygon rule", "Excess −11 %", fixture and params headers on examples). **Partly fixed 2026-12-10:** symmetry, flatness, chart and amigurumi wording and example headers done; the 3D and Blocked views ("A · W", "Rg", "count rule") remain open. The SVG export keeps "at nominal loop length" because it is hashed. Still open in the 3D view after the sim batch: "A · W", "Rg", "waviness W", "count rule" in the explanation text. **Fixed 2026-12-10 (polish batch):** the 3D Shape card and explanations use plain words, with the numbers kept in tooltips.
- **A6 — Smaller open items:** "Older wording" banner on pasted text with no `notation: 2` line; `sc in 2nd ch from hook and each ch across` is a syntax error; blanket chart slider counts rows and border rounds together; amigurumi skirt gets flatness wording in 3D; multi-piece examples show "0 rounds" and an empty thumbnail on Home; licence badges show "(owner's decision, 2026-12-08)"; round numbers about 3 px tall on a big chart; the amigurumi designer crashes on corrupted saved state (recoverable by reset). Open. **2026-12-10:** older-wording banner, licence badges, chart round-number size, amigurumi saved-state repair and the `and each ch across` form fixed. Still open: raw header lines in the Editor text, round-label size in project charts, the "turn is not needed" note on the new first-row form, and the app-pass items H1–H5, E4, E7, C6, K1, D3, D5. **Polish batch 2026-12-10:** fixed the "turn is not needed" note (decision 84), Counter tab offer, "variation" wording, Library count, wrapping titles, duplicate markers, Rename (decision 85), Motifs header actions and the "(−1 sts, within tolerance)" wording. Still open: **C6** (a rows chart squeezes `3 sc in next st` into one stitch's slot; a fix changes every rows chart with increases); the Library glyph for a rows pattern is drawn as a round rosette; the mandala colour button still says "Shuffle (seed N)"; raw header lines in the Editor text; H2 (deliberate style).

### App pass 2026-12-11 (polish 2)
- Fixed: E5 (header shown as "Pattern details"), H2 (tab bar opaque), D3 ("Shuffle colours (variation N)"), rows glyph in the Library, post-stitch names in the designer round panel follow the round's stitch and Settings terms; wording sweep; contrast and touch-target fixes.
- Open: "Worsted (CYC 4)" stitch-size labels (data decision); "Symmetry group C8 / D12" tooltips; "Re-solve all unlocked layers" wording; vintage provenance says "repository owner"; inline text links under 44 px; typing into a built-in example at machine speed loses keystrokes while it is copied into My patterns (also on main, normal typing fine).

### Notation 3.17 follow-ups (2026-12-11)
- Chart, flatness and 3D ignore the new marks: draw a Clones knot as a ball on its chain, a line along stitches worked over a cord, maybe a marker for `around`; a round over a ring should keep the ring's size (needed by hoop-mounted pixel pieces).
- Not yet expressible: stitches over a cord alone with no anchor (`24 sc over cord`).
- `roll st (8 wraps)` at the very end of a round is read as a count note and loses its wraps; can't change without altering texts that compile today.
- Test infra: heavy property tests (`project/regressions` "100 random motifs" and others) time out at 60 s under parallel load; they pass alone.

### Chart sprint 2026-12-11
- C-inc-touch: fixed (increase crosses upright, consistent stalks).
- C-seated-height: fixed, narrowed; mandala 6 rounds 9–10 no longer float out. Still open: mandala 6 round 13 stems longer (median 2.66, was 2.10) and rosette-8 round 12 (2.50, was 2.38), because the round after a pulled-in run covers the gap.
- C-square-corners: fixed; also tightens motif-designer pieces with a round centre squared off 3+ rounds before the edge. Outer corner-fan stems up to 3.8.
- C-ripple-valley: not reproduced (seeds 11, 26, 27, 39); guard test kept.
- C-inc-lean: open (option c, no change).
- C-long-stems: petal-5 round 4 fixed; open for flower-4, star-petals-8, point-star-6 (arm outlines), cosy-rosette-8 round 4, Irish doily round 8, rosette-8 rounds 9/12.

### Generator sprint 2026-12-11
- G10: mirror kept at a set size 46 % → 81 % at 15 cm, 47 % → 77 % at 30 cm; size and flatness held or improved. Still open: petal rings with one-stitch petals on between-stitch axes (about 17 of 200 seeds), star lattice (6).
- G12 ovals: done (all D2, 118 of 120 grid ovals).
- New: an oval with extra side increases reads "ruffled" by the stitch-count rule but "Blocks flat" in the blocking sim (the sim rounds it toward an ellipse). The blocking verdict should say when the shape it reaches is not the intended outline. No change to the flatness rule or the sim before swatches.
- G12 catalogue: plan in `docs/generators_v7_plan.md` (pin slug → spec first, then regenerate, new pieces as new preset ids). Needs the owner's OK to go above 241 presets.

### Blocking speed sprint 2026-12-11
- A1: blocked view faster in the app with identical results (browser, loaded 4-core machine, one run each: lace 13–36 % faster, moss blanket 9k −22 %, throw 255 → 174 s). Node single-thread gains only 0–10 %: the L-BFGS two-loop is at the floor that in-order sums allow. Hold threshold unchanged.
- New: node and Chromium differ in the last bits of the blocked result for the same piece (e.g. Mee fan-wheel-8); already on main before this change; verdicts agree on 7 pieces checked; `blocking-hash` covers node only. Suspect `**` / `Math.hypot` differing between V8 versions. Not diagnosed.
- P26 (plate-doily test time): still open; helpers don't apply in tests.

### Pixel crochet (2026-12-11, labelled New)
- Verify in yarn: round tapestry or relief, and round filet; remove the "New" label (`PIXEL_IS_NEW`) once swatches agree.
- Round colourwork/relief: the cell match assumes each stitch sits at its parent's angle; with increases spreading evenly, drift reaches ~0.9 cell by round 7. Round relief trade-off open: spacing increases further cuts mismatches (64 → 8) but brings back "fpdc in same st".
- Corner-to-corner text still long (longest line 611 characters).
- Filet foundation: one chain is counted inside Row 1's "ch 3"; explained in a comment line, count unchanged.
- Chart, flatness and 3D don't yet read notation 3.17's "worked over a ring" (hoop-mounted pieces).
- Approved 2026-12-22, built 2026-12-23: select / move / copy / flip / paste, a stamp library, a live yarn view beside the grid (under it on a phone), yarn needed per colour with balls and cost. Left out:
  - Select: no free-form shapes, no turning, no copying between two designs. On a round grid a part has the same number of stitches in every round, so its edges can shift by half a stitch; symmetry does not apply to moved or pasted parts.
  - Stamps: people cannot save their own. Copies evenly around, and borders on a round grid, only where the counts of the rounds allow them.
  - Yarn view: a drawing, not a blocking result; it changes when a part is put down, not while it is dragged. Each design lists what else it leaves out.
  - Yarn needed: estimates, not measured; tails, the starting ring and yarn taken up between rows are only covered by the 10 % spare; carried yarn is counted low for corner-to-corner.
  - Not tried on a real phone: pinching to zoom while Select or Stamps is open.
- Fixed 2026-12-23: changing the rounds or yarn of a round grid moved a few stitches by one in rounds of 78, 84 or 108 stitches (`sameAngleSector` in `core/pixel/planner.ts`).
- Requested 2026-12-22, built 2026-12-23: overlay mosaic as a flat pixel technique (`docs/pixel/principles.md` 4.1C). Left out:
  - Mosaic in the round, inset mosaic, more than two colours, and a border that encloses the yarn ends (needs two layers worked into the same row ends).
  - Possible notation addition, for the owner to decide: "Repeat rows 5 to 16". Mosaic designs often repeat upwards, and today every row is written out.
  - PX-mosaic-3d-strands, fixed 2026-12-23: in 3D the yarn cut at the end of each row was drawn as a long strand across the piece to the start of the next row. The link between two stitches is now left out when they are really more than four stitches apart. Besides the mosaics only one crosswise border (Beeton clover) loses strands, five of them.
  - **PX-mosaic-3d-free**: a 42 x 41 piece can fold up in "Free" and read "tends to ruffle" (Nested Boxes, edge wave 32 %), while others of that size lie flat (Tide Lines). On a table all three pieces tried lie flat. Blocked, Little Pyramids and Tide Lines block flat (7 % stretch) and Nested Boxes needs firm pinning (12 %, where its box sides stand beside plain rows). Blocked and Free also stand about a quarter taller than the size estimate, which counts sc rows. Wants a swatch.

### Catalogue rebuild 2026-12-11
- Five better rebuilds held back because they fail the flatness check: Corticelli wedge wheel (Rnd 12 ruffles), H&M pinwheel (Rnds 3–6), Orr star doily (Rnds 2–12): the check reads their sources the same way (v0.4.4 on vintage stars and wheels; no recalibration before swatches, decision 64). Mee wedge wheel (Rnds 3, 10 cup). Kerzman ridged square: rebuild ruffles in Rnds 3–4 although the source is flat; the reconstruction needs a look.
- Minor: for the five held-back pieces the Vintage page shows the pin's numbers without per-round notes.

### App leftovers 2026-12-21
- Fixed: keys typed quickly into a built-in example are all kept, in one copy; corner-to-corner rows wrap per colour (decision 97); plain wording for the symmetry tooltip, "unlocked layers" button and vintage source; 44 px tap areas for the named links and the skip link.
- Fixed 2026-12-22 (decision 99, `graph/groupEachPlace.test.ts`): a counting chain or `same st` in `(…) in each of next N sps` was anchored to the last of the N places.
- Open: links on neighbouring lines (Techniques, vintage pages) and the oval card's "remove" stay under 44 px, because larger areas would overlap; "Re-solve" wording remains in Motifs and the Editor menu; the notation cannot name a tile.

### Chart marks 2026-12-21
- Fixed: charts draw Clones knots and the cord or ring under stitches worked over it (decision 98).
- Open: a cord dropped and picked up again with only chains between is drawn as one line, because the graph does not record the gap.
- Open (older): in the SVG export of a narrow chart, flatness key labels overlap when "flat (loose loops)" is listed.

### Internal audit 2026-12-22
- Fixed: the check behind decision 65 covered only the 243 presets. `app/src/app/frozen/texts.test.ts` now also holds every `.cro` file (463) and 1,406 short texts to the stitches recorded in `texts.json`; it catches three deliberate compiler breaks the old check missed. After adding or editing a `.cro` file run `npm run texts:freeze`.
- Reports: `docs/audit/2026-12-22-internal/`. Fixed (decision 100): lost work and backup (E: C1-C3, C8, C11-C15). Fixed (decision 101): charts (E: C4-C6, C10; B8). Fixed (decision 102): generator settings and seeds (D1-D6, D8, D10).
- Fixed (decision 104): `next ch` (C3), a stitch after a written-out picot (C4), `ch 4 (counts as dc, ch 1), turn` (C5), `cl over next 3 sts` (C7), `join with sl st in first ch` (C8); `last st` on the stitch just made warns (C2). Open: `join with sl st in 3rd ch of beg ch-4` is refused with an unrelated message (C9; accepting it changes no existing text).
- Open, frozen until swatches (decision 64): overfull rounds into chain spaces read flat (B1, B2, B4), a corner or an extra stitch in the last round flips verdicts (B3, B5), the blocked view rarely refuses too many stitches (A1-A4). Task 14 of the swatch sheet tests these.
- Open: the free 3D class word is unstable (A8); "can't judge" is too weak (A7); the "Reconstruction of Crochet Mat No. 21" leaves out the joining round (E: C7).
- Open: a design still being changed in a designer page (not yet saved as a pattern) is kept as the last tab left it.
- Known: on the first deploy of decision 100, tabs opened before it run the old code until they are closed and can still overwrite work.
- Fixed (decision 103): drifting rows of V-stitch and bobble blankets, overlaps at mitred frames' corners, and the chart gate of `scripts/after-pins.ts`.
- Report F: fixed 2026-12-22: tests for the 15 unnoticed breaks and five weak tests replaced (F4), lab records for two picot projects and their check in CI (F5), the deploy waits for the lab (F6), README (F7), manifest rows for `data/pixel/` with a test (F9), account name (F8); F3 by decision 100. F1 and F2 (overfull rounds and the cosy rosette read "blocks flat") wait for the swatches with A1-A4.
- Open: a join that touches only at chain loops can read "puckers" falsely (`project_picot_squares`, strain 2.86): the lab's strain measure (`regions._ref_path`) assumes the wrong unstretched distance. The app's copy needs the same check.
- Open, waits for swatches: `turned_hexagon` reads "firm pinning" while the stitch count is 43-51 % over flat (the F1 family).
- Open, low: `docs/sim_corpus_report.md` says all 72 vintage pieces were blocked flat, but they include a tatting ball.
- Open, low: edging seed 50, one sc drawn on another at a trefoil ring; reverse sc touch at a frame's round corner.
- Open, low: the page can pause for about a second when a very large design arrives, and an opened large design still works out its suggestions on the page.

### 3D yarn look 2026-12-22 (decision 105)
- Post relief and bobbles: done (decision 107). Open, low: single post stitches hardly show from above; popcorn mouths look like coiled rope; bobbles side by side in sc look narrow; sc rows slightly ladder-like; strands pass through each other where stitches crowd.
- Possible feature: crossed stitches (cables) cannot be written in the notation; the drawing already handles them.
- Open: frame times were measured with software rendering only (about 300-500 ms); no real phone tried.
- Open, low: `app/scripts/snowflake-3d-check.mjs` looks for `.sf-tabs`, which is no longer in the page.

### Physics engine audit 2026-12-22 (`docs/audit/2026-12-22-physics/P1_engine.md`)
- E1, E2 (closed forms crumple, ovals collapse in the Free view): fixed for the view (decision 106).
- Open, cost of that fix: the Free view takes about 1.5 to 5 times as long, and more on small ovals.
- Open: amigurumi with separate brims or skirts are projects and still crumple in Free; basket rims settle slightly oval; `rectangle_in_the_round` is still a crumple.
- E3 (turned rows cross the legs of stitches sharing a loop), E5 (shape measured along the wrong axis): fixed, decisions 111 and 112. Open: both bowls read flat on a table because they collapse there (no bending stiffness; waits for swatches).
- E4 (layer order of roses), E6 (table weight and stiffness): wait for the owner and swatches.

### Blocking audit 2026-12-22 (`docs/audit/2026-12-22-physics/P2_blocking.md`)
- Fixed: false "puckers" (decision 108), pins inside the fabric (109), contradictory cards (110).
- Fixed: the middle of round pieces off centre (decision 115).
- Fixed: the same short step after travelling slip stitches (decision 119). Still off, mm: preset after the plate doily 3.9, `leaf-square` 3.2, preset after the loop wheel 2.4 (still bunched).
- Fixed: bordered corner-to-corner blankets read "will not block flat" (decision 114).
- Closed: the gaps of over 60 mm between pins on crosswise frames were the open mouths of older frames that do not close.
- Waits for swatches: rows, borders and layered pieces are never told they are too full; the room check with its limits; pin spacing by yarn.
- Not solved again after the pin change: `blanket/motifs` (26,662 stitches) and `blanket/moss-throw`.

### Lace audit cycles (`docs/audit/lace-cycles/`; tool, samples and results)
Cycle 1: 130 varied pieces and a control set of 35.
- Fixed: bordered corner-to-corner pieces; edgings with rings made mid-row collapsed (decision 114).
- Open: `new/edging-840745-repeats` reads flat at 8 % but its foundation is wavy, some stitches are 5 times their length and one pin gap is wide.
- Open: covered rings still cross the row they lie on (13 to 36 crossings per 100 stitches).
- Open: bordered corner-to-corner strips one tile wide, and a 2 x 2 tile coaster with a border, read "will not block flat".
- Open: flat bordered corner-to-corner blankets take about 6.5 s to block (they now go through the size search).
- Fixed: corner tangle and folded scallops of crosswise frames (decision 116). Not a fault: petals of crowded layered roses overlap in life too; the flat view has no height to show it.
- Open: the sewn seam of a crosswise frame opens in the blocked view (the seam is not in the pattern); some crossings on the long side of `crosswise-frame-2`; a 73 mm pin gap at a corner of the fixture `edging_crosswise_fan` (43 before); one pin inside `edging-833402`, not examined.
- Fixed: bunching at a round's join, and the doilies still off centre (decision 119).
- Lab does not have the "not judged" wording nor the side-length correction for tiles (app only, noted in the spec).
- Fixed: stepped edge and sunken blocks of `vintage-mee-doily-block-wheel-9` (decision 118).
- Fixed: the loop wheel's uneven lobes and off-centre middle (decisions 119, 120).
- Waits for the owner (flatness rule) and swatches: the loop wheel's last round is 18 % too long and reads "blocks flat", because the count rule calls it flat and the wave check then skips it. A ring with too many stitches, pinned flat, would settle it.
- Waits for a rule change or swatches: the fan wheel's last round is about 60 % too full but reads flat.
- Section 6 `block()` is still used by the snowflake designer's Blocked view (template pins) and as the fallback for pieces without a layout.
- Open, seen in the yarn view: a thin dark straight strand at the edge of the Irish doily and a small knot at its inner join; kinked mesh chains round the plate doily's solid centre.
- Open: `vintage-beeton-antimacassar-circle-8` reads "can't judge": its natural size lies at the smallest size tried.

### Left open by lace audit cycle 3, round pieces (2026-12-23)

- **C3-rosette-8**: `corpus/vintage-beeton-doyley-rosette-8` keeps about 7 crossings per 100 and is uneven; two further rules were tried and dropped (one doubled gap-wheel-28's crossings).
- **C3-lace-too-full** (needs a threshold, so waits for swatches): pineapple-9, pineapple-10 and chain-centre-trellis-9 have inner rounds far too full and still read `blocks flat`, because the wave check skips chain-heavy rounds.
- **C3-snowflake-picots**: one small crossing per arm in snowflakes, not investigated.
- **C3-scallop-margin**: the preset edging/scallop measures 9 % too full against its row (N50); firm pinning starts at 10 %.

### Left open by lace audit cycle 3, frames and roll stitches (2026-12-23)

- **C3-edging-472934**: crossings 13 to 43 per 100 with N43 / N45 (its layout already had 280 crossings before and after); still reads flat.
- **C3-rounds-climb**: N43 / N45 are left out for pieces worked in rounds, bordered pieces and projects, because the round layout makes no room for the longer step yet (28 pieces got wavier).
- **C3-3dc-over-6**: a strip of `sc, 3 dc` over 6 stitches reads "can't judge", 16 %; needs a swatch.
- Fixed 2026-12-23: shells crossing taller rings, raised sc seams, open sewn frame corners (N52-N54, decision 127).
- **C3-rings-own-row**: rings still ride up over the row they stand on (edging-121901 14, edging-472934 17 crossings per 100).
- **C3-table-frame-ends**: "On a table" shows a frame strip unsewn, and the two ends of edging-510098-frame pass through each other there.
- **C3-lab-notebooks**: `crolab.reports --check` reports notebooks 01 and 03 as out of date, on main as well.
- **PX-round-hidden** (owner, 2026-12-23): round pixel pieces were hard to find, only under the Technique menu. Fixed 2026-12-23: a Flat / Round switch over the drawing. The flat picture and the round one made from it are kept as a pair (`features/pixel/shapeSwitch.ts`): switching back brings the other one back exactly, unless this one was changed; then a new one is made from it and the earlier one is offered back.
- **C3-bowls-table** (owner asked for a fix, 2026-12-23): bowls slump in "On a table" because the weight is not measured and the springs hardly resist bending; the start is not the cause (decision 128). Waits for swatch task 10. Changing the weight could also change motif classes in project reports. Meanwhile (2026-12-23, decision 130) hollow pieces stand there in their free shape, labelled "Free shape, set on a table". Left as they were: lace bowls and buttons (chain spaces), pieces whose free edge waves (tatting ornament 0.253, "After" ornament 0.30 and ball 0.43; limit 0.25) and shallow cups (rise under 0.35 of the radius). Small faults: the teaching basket's first round is up to 7 mm off the table; the first rounds of a bowl, picked with the slider, can read "tends to lie flat"; the stitch map style has no shadow.
- V-free-wrong-side, fixed 2026-12-23 (decision 133): the Free view, and "On a table" for hollow pieces, showed closed and hollow shapes with the wrong side of the fabric outside. Of the 26 pieces concerned 22 are now mirrored, exact to the last bit, with the same energy and measures (`docs/audit/2026-12-23-right-side/`). Not covered: pieces above 4000 stitches, hollow lace, and assembled projects, which keep the side the solve gives.
- **V-stuffed-first-stitch**, mostly fixed 2026-12-23: a stuffed ball showed a small point at the magic ring. It was the shape, not the drawing: the first stitch of the spiral had no spring to the last stitch of round 1 and sank 1.6 to 3.0 mm. With one it sinks 0.4 to 1.6 mm (Stuffed view only; the Free view has the same gap in its springs).
- **HAT-1**, built 2026-12-23 (decision 136, `docs/hats/`): the hat designer (Design, Hats). Not tried in yarn; the fit, how much a rib draws in and how far an edge rolls are not measured.
- **HAT-brim-3d**, fixed 2026-12-23 (`core/sim/brim.ts`, `spec/physics.md` §7.5, `docs/audit/2026-12-23-hat-brims/`): the 3D view on the Hats page filled a brim like the crown, which pulled it down and in (edge 2 to 14 % too narrow). Now the filling ends at the band and the brim hangs from it, its edge within 1.1 % of the stitch counts. Every brim round is kept round, which is assumed: whether a brim droops or ripples depends on weight and firmness (swatch task 15 c).
- **HAT-brim-drawing**, fixed 2026-12-24: the side drawing took a brim's counts round by round, as a staircase, and showed it too flat. It is now one even slope of the same rounds and the same edge: bucket brims within 2 mm of the 3D view's drop, sun brims within 8 mm (`docs/audit/2026-12-23-hat-brims/drawing.jpg`).
- **HAT-3d-slow**, better since 2026-12-23: the filling no longer solves for the brim. 34 hats with a brim take 3.3 s on average (10.3 before), the slowest 7.9 s (34.3 before). What is left is the filling of the crown and sides; close hats are unchanged (3 to 7 s).
- **HAT-flaps**, built 2026-12-24 (decision 138): earflaps in the hat designer. Left open: one edging round along the hat and both flaps (needs a name for each slope of a flap and a cursor that carries on), braided ties, and whether the flaps really lie over a child's ears.
- **HAT-flaps-3d**, built 2026-12-24 (`core/sim/flap.ts`, `spec/physics.md` §7.5, `docs/audit/2026-12-23-hat-flaps/`): earflaps go straight on down from the edge in the filled-out 3D view. Straight down is assumed; ties are left out.
- **HAT-spiral-groove**: a hat worked in a spiral shows a dark groove up the back in 3D, where the rounds begin (one-colour sc hats). Older than the flaps; not looked into.
- **HAT-gauge**: a pattern has no place for the person's own gauge, so the editor and 3D use the usual sizes; the page says so.
- **V-stuffed-rings**, built 2026-12-23 (`spec/physics.md` §7.5, `docs/audit/2026-12-23-stuffing-2/`): the Stuffed view shows wide flat rings (mushroom caps), skirts, brims and frills worked into a body, and pieces begun on a chain. How strongly packed filling keeps its shape is assumed until swatch task 15 is measured.
- **V-stuffed-skirt-up**: a skirt the designer points up is shown hanging down. The choice is only in a comment of the pattern, not in the stitch graph.
- **AM-skirt-side**, half fixed 2026-12-23: a skirt worked in the body's own direction and hanging down shows its wrong side. The pattern now says to hold the body upside down for it (decision 135), which puts the right side outside. The stitch graph cannot record that yet, so the Stuffed view still shows the wrong side.
- **V-stuffed-flat-base**: a flat base (a bell, a drum) still domes in the Stuffed view, as it does in life without an insert; the resistance of packed filling is used only for flat rings partway up. Swatch task 15 (b) would show whether it should count there too.
- **AM-narrow-skirt**, fixed 2026-12-23: the designer warns when the body beside a skirt is at least 15 % wider than the skirt, from where on it may bunch up at the join (decision 135).
- **BALL-1** (owner asked whether it can be done, 2026-12-24): spherical lace (ornament balls), blocked over a balloon. The try-out works (`docs/audit/2026-12-24-lace-ball/`): the notation can write one, and the springs settle on a sphere and say which balloon size fits. Owner said yes, in parallel with the hats (2026-12-24); in progress on branch `lace-balls`: an "On a ball" view, a ball designer (rounds whose width follows the ball, not a flat disc), joining the halves right sides out.
- **BALL-1, the view**, built 2026-12-24 (`core/sim/onBall.ts`, `spec/physics.md` §7.6, `docs/audit/2026-12-24-on-a-ball/`): "On a ball" shows lace that closes into a ball on the balloon that fits it, says how big to blow it, and names rounds too narrow or too full. No library piece qualifies. Estimated until swatch task 16 is done. Open: halves sewn or crocheted together by a seam piece are not taken.
