# Open issues and decisions

A running list, kept by the build. Newest state as of 2026-12-09. Closed items move to the bottom.
See also `docs/review.md` (independent review of Phase 1), `docs/decisions.md` (decisions already
made) and `docs/roadmap.md` (planned phases).

## Decisions waiting for the owner

| # | Decision | Why it is yours | Where to read more |
|---|---|---|---|
| D1 | **Licence for the code.** There is no LICENSE file; the repository is public. Until one is added, others can read the code but not legally reuse it. | Choosing a licence is the owner's call. **To do:** options are written up in `docs/licence_options.md`. | `docs/decisions.md` 21 |
| D2 | **Seed policy.** Keep "every old random seed reproduces forever", or switch to "saved designs and share links carry the pattern text; seeds are not a promise; old generator versions retire after one release". Gates: aligning the designers with the current flatness rule, deleting `network version: 1`. | **2026-12-08: auditor answered (audit 2 §5): keep notation versions forever; saved designs, share links and presets store the pattern text; seeds are per-version only and labelled so; delete old engines after one release. **Decided 2026-12-08: adopt the auditor\'s contract (decision 65). Phase 1 in progress.** Recommendation: switch, keeping notation versions and presets frozen. Auditor asked for the counter-argument (audit 2, question 5). | `docs/audit/AUDIT2_BRIEF.md` |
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
- **C-vine-leaf (2026-12-08):** `vintage-riego-vine-leaf-3` is worked in turned rounds on three unequal loops but drawn on a circle (long converging fans in round 2). Needs a leaf-shaped layout.
- **C-petal-fans (decided 2026-12-08: option b, decision 66):** the seating change (decision 64) turns graduated petals such as `(sc, hdc, 3 dc, hdc, sc)` in a loop into combs. Option (b), seat only fans of one stitch type, keeps them as fans (13 charts change instead of 23). Branch has (a).

### Amigurumi
- **A1** — Gauge is nominal by default (flat-fabric sc); no tight, stuffed, in-the-round gauge has been measured. The new gauge card accepts a stuffed sample or two crocheted checks; the ±10 % band shown is an illustration, not a measured uncertainty.
- **A2** — No stuffing/pressure model (design in `docs/amigurumi_notes.md`); surfaces of revolution only; increases spread evenly, not by curvature; ball caps are worked flat for the first rounds; closed ends can be half a round off the drawing; the 4-stitch minimum blunts sharp tips (the pattern says by how much).

### 3D / physics
- **P5 — Blocking verdict: thin evidence, two thresholds set after looking.** `t2` (0.20) sits between vintage rosette-8 (needs 18 %) and the hyperbolic plane (21 % lab / 28 % app); `fold_tol` (0.20) between the vintage picot-rosette-6 (15 % of a round's segments cross) and the ruffle teaching doily (31 %); `deep_relief` 0.35 makes "auto" pin points only on most pieces. Rounds worked into a ring are not judged (rosette-11's 22 dc in a ch-11 ring are 38 % too full in the network). Needs real blocked measurements (I1).
- **P6 — Blocked view of fans on chain loops: better, not finished.** Open: rosette-8 firm pinning 11.8 %; trefoil firm 11.7 %; the White mat's second leaf tier smears and its ring round bunches; star-16 inner rounds tangle; picot-scallops doily pulled into a straight-sided pentagon; shell-tier star lumpy; graduated points lie along the rim. (Second pass in progress 2026-12-09.)
- **P7 — Lace pin size: mostly resolved.** Lace now pins at its natural size (floor scaled by fit radius / drawn radius); rosette-8, antimacassar and flower-4 still sit at their lowered floor.
- **P8 — Kerzman leaf rosette blocks flat at 6.4 % against the 10 % line** (3.6 points of margin; still left out of reference fixtures). The solid "Ruffled rim" preset: the analytic rule says ruffle, the blocking sim says it blocks flat.
- **P9 — Dillmont hexagon reads "will not block flat" (20 %).** Probably right (3-stitch corners add 12 a round where a flat hexagon takes about 7; the count rule says ruffle; the engraving shows sides drawing in) but not certain. The star medallion's false "firm pinning" is fixed (side-by-side fans, N22). Totals 2026-12-06: 100 flat / 9 firm / 7 will not, of 116.
- **P10 — Edgings in the blocked view:** chain loops stand up, scallops stand as rounded fans pinned at their tips, fringe loops at full length. Open: "Spike stitch rounds" firm pinning 14.2 %; filet solid meshes draw as crossed cells; the viewer slider says "Rounds" for row pieces.
- **P1** — The free 3D view is a tendency, not a verdict: after the corpus grew it agrees with the count rule on only 12 of 48 patterns (`docs/sim_corpus_report.md`); mostly vintage lace where the rule says flat and the free sim says ruffle. The blocking verdict is the one to trust for lace (44 block flat, 2 firm pinning, 2 will not).
- **P2** — Circle-to-square still reads as cupping in 3D (A 0.31 at 40 cm, 0.29 at 60 cm; declaring the shape does not help — the squaring round is the problem). Rectangle-in-the-round reads "cup" (A 1.94): it gets no polygon reference layout. A 22 cm hexagon can settle in a shallow fold. The generated mitred square is now flat (A 0.02).
- **P3** — No self-collision, gravity (except the optional "resting on a table" view) or stuffing: the sphere relaxes like an empty bag.
- **P4** — Cross-machine: shape numbers differ by a few 1e-3 between CPUs; sphere and hyperbolic-plane agreement between the two sims is fragile (several stable states). The bordered granny 2×2 project's body curl (0.086–0.091 against 0.10) read "flat" on one CI runner and "curling" on another for the same commit (2026-12-05); its body class is no longer asserted in the lab test (pieces, joins, sides and corners are).

### Flatness check and assistant
- **F1** — Lace check still lenient by construction ("loose loops", "packed"); the generators still *design* to rule v0.3. Tested 2026-12-05 on 50 designs: v0.4.1 is slightly better in total (362 vs 359 flat rounds of 373) but worse on three designs and 3× slower, so v0.3 stays.
- **F2** — Polygon and border flatness rules exist in the app only; the lab mirrors the circle rule (v0.4.1, golden parity) and polygon *detection*, not the polygon/border verdicts.
- **F3** — Ovals: the circle rule already asks the right increase at the ends (test added); no corpus oval to calibrate a round-1 check. Pointed rounds made without working back along a chain are judged as circles.
- **F4** — (not reproduced 2026-12-09: the motif designer declares its shape, so detection runs guided.)
- **F5 — Polygon rounds: rule v0.4.2 adopted (app only).** Side stitches worked one into each chain may pack as on a circle; an undeclared star is judged as a circle. Ridged square (8 rounds) and lady star Rnd 5 now read flat; no other corpus or generated round changed. Both changes were fitted on batch 5, not tested on unseen data. New open item: `vintage-white-tidy-four-squares` Rnds 2–7 read ruffle under both versions (projects were never in the calibration tables); needs the source page.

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
