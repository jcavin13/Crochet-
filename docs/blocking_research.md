# Blocking a stitch network: where to start, what to pin, how to solve

_Research note for the 3D view's Blocked and On-a-table modes (user report 2026-12-04, two Beeton
doilies shown "Blocked" as crumpled, self-intersecting blobs). It ends with the design that was
implemented (`spec/physics.md` §7). Citations were checked through search-engine metadata (title,
authors, venue, year, DOI where shown); publisher pages could not be opened from this environment,
so page ranges and DOIs are as the indexes give them. Items marked **unverified** could not be
confirmed at all._

## 0. What went wrong (root cause)

The old Blocked view (`physics.md` §6) did not block the pattern; it blocked the **free 3D
relaxation** of the pattern:

1. The free solve grows the piece round by round in 3D with a small out-of-plane perturbation. The
   spring network resists stretching but has almost no resistance to bending (decision 18), so a
   lace piece — long, light chain loops, fans worked into them — settles in a crumpled local minimum
   (`docs/sim_corpus_report.md`: 0 of 13 vintage doilies came out "flat").
2. §6 then projected that crumpled state onto its least-variance plane and pinned **every node of
   the last round** at 1.05 × its (crumpled) distance from the axis, angles preserved. Projection
   keeps the crumple's order of stitches around the centre, so rounds that were folded over each
   other in 3D stay folded over each other in the plane, and pinning every edge stitch at a crumpled
   radius froze the irregular outline. The in-plane relaxation could not undo the crossings (it is a
   local minimiser).

So the blocked picture inherited the crumple. Nothing in the network was wrong for this purpose:
the same springs, started from a sensible planar drawing and pinned the way a crocheter pins, give
the pictures in `docs/feedback/2026-12-04-blocking-before-after.png`.

## 1. Planar embeddings as a start

**Tutte (1963), "How to draw a graph", Proc. London Math. Soc. (3) 13, 743–767** (DOI
10.1112/plms/s3-13.1.743; the page range varies by index). Fix the outer face of a 3-connected planar
graph on a convex polygon, place every other vertex at the average of its neighbours (one sparse
linear system): the drawing is planar with convex faces. The equilibrium of unit springs.
**Floater (1997), "Parameterization and smooth approximation of surface triangulations", CAGD 14(3),
231–250** and **Floater (2003), "Mean value coordinates", CAGD 20(1), 19–27** generalise the weights
(any positive barycentric weights keep the guarantee for triangulations; mean-value weights preserve
shape better).

*What it means here.* A stitch graph is planar for a flat piece, but it is not a triangulation and
often not 3-connected: chains are degree-2 paths, picots are pendant loops, clusters and joins
create degree-2 vertices, and a magic ring is a single hub. Tutte's guarantee does not apply as such
(degenerate parts collapse onto segments). So the project does **not** use Tutte for the whole piece.
It uses the pattern's own geometry for every node it can place (round radius and course coordinate,
section 4) and keeps a Tutte/force-density solve only as a **fill** for the few nodes that geometry
does not place (polygon centres, the inner rounds of granny squares, nodes of rounds that are not
closed): weights k/L, i.e. stiffness over rest length — exactly the force density of section 2.
On every fixture and corpus pattern the result is checked for folds (no two course segments of one
round cross; every stitch lies at least as far out as what it is worked into); the two exceptions are
the turning chain of Rnd 1 of the granny square and the hexagon motif, where the fill puts a turning
chain across the first segment.

## 2. Form-finding of tension nets

**Linkwitz & Schek (1971), "Einige Bemerkungen zur Berechnung von vorgespannten
Seilnetzkonstruktionen", Ingenieur-Archiv 40, 145–158** and **Schek (1974), "The force density
method for form finding and computation of general networks", Comput. Methods Appl. Mech. Eng. 3,
115–134**: prescribe for each cable its force/length ratio q (the force density); equilibrium of a
pinned net is then linear, x = (CᵀQC)⁻¹(p − CᵀQC_f x_f). **Day (1965), "An introduction to dynamic
relaxation", The Engineer 219, 218–221** and **Barnes (1999), "Form finding and analysis of tension
structures by dynamic relaxation", Int. J. Space Structures 14(2), 89–104**: the nonlinear
counterpart — integrate fictitious damped dynamics (kinetic damping) of the pinned net to its static
equilibrium; tension-only members simply carry no force when slack.

*What it means here.* Blocking lace **is** form-finding of a tension net with a pinned boundary:
chain loops are cables (tension-only, N4), the solid fabric is a stiffer membrane. "Taut" has a clean
numerical meaning: at the chosen pin-out size no member of the solid fabric is in compression beyond
a tolerance (cables may be slack — then they lie where they are). Prestress is chosen by the blocker,
not by the pattern: it is the pin-out size. We therefore search the smallest pin-out scale s at which
nothing is compressed (a 1-D bisection, each step one in-plane relaxation warm-started from the last),
and report how much the fabric has to stretch there. The linear force-density solve is used for the
fill; the nonlinear solve is the existing L-BFGS on the existing energy (dynamic relaxation would
find the same minima; L-BFGS is already ported identically to both sims, decision 17).

## 3. Graph drawing with known target distances

**Kamada & Kawai (1989), "An algorithm for drawing general undirected graphs", Information
Processing Letters 31, 7–15** (stress with graph-distance targets, local Newton–Raphson);
**Gansner, Koren & North (2004), "Graph drawing by stress majorization", GD 2004, LNCS 3383,
239–250** (DOI 10.1007/978-3-540-31843-9_25; SMACOF majorization, more robust and faster than
Kamada–Kawai).

*What it means here.* Our springs already are a stress function with known target lengths (the rest
lengths), so stress majorization would be a third solver for the same energy. Its real value — a good
initial layout when nothing else is known — is covered better by the pattern's own reference geometry
(section 4), which also knows the *order* of stitches round each round, something distance targets
alone do not. Not used; noted as the fallback if a pattern class ever has no reference geometry.

## 4. Prescribed metric, non-Euclidean plates, flattening

**Efrati, Sharon & Kupferman (2009), "Elastic theory of unconstrained non-Euclidean plates", JMPS
57(4), 762–775**: a sheet with a target ("prescribed") metric that has no flat embedding is
residually stressed; thin sheets relieve it by bending (ruffles, cups). (A critique, Jayawardana 2020,
arXiv:2012.13345, disputes the plate-theory framing; the metric picture is what we use.) Conformal
and as-rigid-as-possible flattening: **Lévy, Petitjean, Ray & Maillot (2002), "Least squares
conformal maps for automatic texture atlas generation", ACM TOG 21(3), 362–371**; **Liu, Zhang, Xu,
Gotsman & Gortler (2008), "A local/global approach to mesh parameterization", Computer Graphics
Forum 27(5), 1495–1504** (ARAP); **Sawhney & Crane (2017), "Boundary First Flattening", ACM TOG
37(1)** (prescribe boundary lengths or angles, get the conformal flattening and the boundary scale
factors); **Sharp & Crane (2018), "Variational surface cutting", ACM TOG 37(4)** (where to cut so
that the flattening distorts least).

*What it means here.* The network's rest lengths already are a prescribed metric (lab/SPEC_NOTES N1:
each round has a reference radius ρ and each node a course coordinate u). Its natural flat drawing is
"node at radius ρ_round, angle 2πu", which is what the reference embedding does (with loop rise,
picots and spines laid out as the network's own N5/N6 layouts say). BFF's insight — the boundary
stretch is the quantity a flattening has to pay — is exactly "how hard do I have to pull the edge to
block it": we measure it per round as the length-weighted strain of the round's fabric course in the
pinned plane state (compressed = too full, would ruffle; stretched = too short, would cup). We did not
port BFF/LSCM/ARAP: they need a triangulation, which lace does not have (decision 18), and the
spring network's in-plane minimum is the discrete analogue for our energy.

## 5. Cloth initialisation and pinning; what crocheters pin

Cloth simulators initialise garments flat (from 2D patterns) and use *attachment constraints* for
pins: **Müller, Heidelberger, Hennix & Ratcliff (2007), "Position based dynamics", J. Vis. Commun.
Image Represent. 18(2), 109–118** (DOI 10.1016/j.jvcir.2007.01.005). A pin is a fixed particle; nothing
else changes. That is how pins are treated here (fixed nodes, the rest relaxes).

Blocking practice (craft sources, found through search; these are tutorials, not peer-reviewed):
pin every picot and point first, then fill in halfway between pins round the edge until the piece
reaches its size (Annie's, "How to block a finished piece", anniesattic.com; Stitch & Hustle, "Picot
edge blocking tips", stitch-and-hustle.squarespace.com); use a template of concentric circles and
radial lines under the piece and match the points to it, or match the spokes to the starting stitch
count if there are no points (craftcove.blogspot.com, "Crochet blocking 101"); blocking wires for
straight edges; points curl at the very edges unless pinned there (same sources); starch for
stiffness (dummies.com, "How to block crochet or knitting with spray starch"). The 1870 Beeton text
itself gives no blocking instructions (**unverified**: we only have the transcribed pattern pages).

*What it means here.* Pin the **points** of the outer edge — one per structural repeat of the last
round — at exact symmetric angles (the template's radial lines), optionally the valleys between them;
round a smooth edge pin evenly; along straight sides add pins every 25 mm (wires); never every stitch.

## 6. The design implemented (spec/physics.md §7)

* **Start — the reference embedding** (`crolab.embedding.reference_embedding`,
  `core/sim/embedding.ts referenceEmbedding`, identical within 1e-9 on 16 references): circular
  pieces round by round at the flatness rule's radius ρ and angle 2πu, aligned to the anchors of the
  round below; chain loops on their rise arc; picots outward; turning chains as columns; spines and
  pointed loops by their own layouts; outline pieces and projects at their reference layout Q; the
  rest by the force-density fill. Fold-free on every fixture and corpus pattern but two (Rnd 1
  turning chains of the granny square and the hexagon motif).
* **Pins** (`select_pins` / `selectPins`): the points of the last round's structural repeats
  (exactly symmetric targets), the valleys too on a very deep edge, evenly spaced pins round a smooth
  edge, corners plus 25-mm blocking wires on outline pieces. User-selectable in the viewer: points
  only, points + valleys, every loop and picot.
* **Solve**: pins at s × target, everything else from s × the reference, relaxed in the plane (the
  same energy; tension-only chains stay tension-only); s* = the smallest s in [0.85, 1.35] with no
  round's fabric more than 10 % compressed (bisection). No growth, no free 3D state is needed.
  Typical times: 0.02–6 s per piece in the browser's solver (`docs/sim_corpus_report.md`).
* **Verdict** (new, alongside the old ones): *will not block flat* when compression remains at
  s = 1.35, when a round's fabric folds over itself (> 20 % of its course segments cross), or when it
  needs more than 20 % stretch; *firm pinning* above 10 %; else *blocks flat*. Rounds worked into a
  ring are reported but not judged. On a table: the reference embedding released under the table's
  light weight (viewer only, TypeScript only).

What this does **not** fix: the free 3D sim (still the classifier, unchanged) and the analytic
count rule (still calls several real doilies "ruffle"); the blocking verdict's evidence is thin
(section 6 of `docs/sim_corpus_report.md`), and the hyperbolic plane (28 % needed) sits close to
the 20 % line that the vintage rosette-8 (18 %) sits below.

## 7. Second pass (2026-12-04): crossing fans, "pinned to 85 %", projects

User feedback P6–P8 on the §7 blocked view. Measured with the TypeScript solver on the whole corpus
(numbers from one machine; relaxed states differ slightly between CPUs).

### P6 Fans overlapping, rosette-8 as a straight-edged star — root causes

1. **Fans drawn on the flatness circle.** E2 drew every round at the flatness rule's radius ρ_r.
   A full fan (rosette-8 Rnd 6, 9, 12: `(dc, ch 1) × n` into one loop) carries 47–64 % more stitch
   length than that circle, so the reference start squeezed it 33–41 % and the stitches crossed
   when it was pinned. Now **E3b** stands such a run up as a scallop whose arc length equals its
   rest length (one bisection per fan).
2. **Chain loops drawn by rise, not by length.** A loop hung as the flatness rule's rise arc,
   unrelated to its chain count, so long loops started slack or overstretched. Now **E3a**: a taut
   bump between its two feet, fitted to its rest length.
3. **The star shape is a pull-out, not a start problem.** Rosette-8's Rnd 3 is marginally too full
   (count rule +16 %; ~10–11 % compression in the plane against `compression_tol` 0.10), so the
   search must pull past the size where the pins are taut; every outer ch-17 loop then goes straight
   between pins. With the new start it is pinned to 103 % (was 118 %): needed 12 % (was 18 %), still
   *firm pinning*. The remaining straightness is real for this pattern at this tolerance; a softer
   look would need a different compression tolerance for interior rounds (decision D2 keeps the
   analytic rule as it is; not changed).
4. **Picot rosette = hexagon.** `detectPolygon` (core/graph) takes the Beeton picot rosette's
   6-fold repeat for a hexagon, so it gets the N10 polygon metric and an outline (E1) layout; its
   standing `(dc, ch 11, dc)` loops then lie flat along the "edges" and cross 18.8 % of Rnd 4 (fold
   line 20 %). A trial rule that stood those loops up (E1b) made it fold (22.9 %) because it fights
   the polygon metric the rest lengths come from, so it was dropped. Fixing the detection (graph
   layer) is the real cure; the piece is kept out of the reference fixtures because one more
   crossing pair flips its verdict.

Max course crossing per round after pinning (fold line 20 %):

| piece | before | after |
|---|---|---|
| Beeton rosette-8 | 5.4 % Rnd 10 (s 1.18) | 6.3 % Rnd 10 (s 1.03) |
| Beeton petal-rosette-6 | 5.6 % Rnd 6 | 1.5 % Rnd 4 |
| Beeton picot-rosette-6 | 14.6 % Rnd 4 (s 0.85) | 18.8 % Rnd 4 (s 0.94) — open, see 4 |
| Beeton star-16 | 3.4 % Rnd 3 | 3.4 % Rnd 3 |
| Beeton rosette-6 | 8.4 % | 3.9 % |
| Beeton trefoil-3 | 8.5 % | 4.2 % |
| Beeton petal-5 | 6.7 % | 5.6 % |
| Priscilla star-medallion-8 | 9.5 % | 9.5 % |

### P7 "Pinned to 85 %" — root cause and change

The old search took the smallest s in [0.85, 1.35] with no round compressed by more than 10 %. In
the plane a course that bulges or zigzags hides its compression, so nearly every piece — even the
solid sc circle — came out at s_min = 0.85, i.e. pinned 15 % *inside* its drawing, and lace
crumpled. The flatness verdict rule (D2) is unchanged; what changed is which size is shown:

* **Natural size** (§7.3): the smallest s at which the pins are taut — they pull outward with at
  least the force that stretches a chain by `taut_strain` = 0.02 (computed from dE/ds through the pin
  targets). s* = the natural size unless a round is still compressed there, then the smallest
  larger s that is not.
* Solid pieces now pin at their drawn size: flat sc circle 1.005, flat dc circle 0.998, granny
  square 1.016, hexagon 1.011. Lace: simple doily 0.955, sunburst 0.974, spiderweb 0.869.
* Lace whose natural size is below 0.85 still stops at s_min (star-16, flower-4, rosette-6, Irish
  doily, star-medallion: with s_min 0.6 their natural sizes are 0.76–0.81, so the reference still
  overstates them by up to ~25 %: spines and bridging chains drawn stretched). Lowering s_min was
  tried and loosened the cone / cup verdicts (cone 47 % → 15 %), so s_min stays 0.85; the readout
  now says so honestly: "pinned out to 85 % of the chart size, the smallest tried; it comes taut
  smaller still", or "… ; taut at 92 %" when s* lies above the natural size.

### P8 Projects

Projects used §7 only when ≥ 90 % of nodes had an assembled reference position (N15), so projects
of circles or undetected motifs fell back to §6. Now **E6b** draws such a piece by its own reference
embedding and places it rigidly on its joins, and usability counts nodes covered by E6b, slip
stitches/chains and travel nodes too.

| project | before | after |
|---|---|---|
| circle-trio-coasters | §6 (0 % ref) | §7 blocks flat 1 %, s 1.005 |
| Priscilla square-medallion strip | §6 (0 % ref) | §7 blocks flat 3 %, s 1.033 |
| granny-blanket 3×3 | §7 92 % | §7 blocks flat 1 % |
| hexagon-honeycomb cushion | §7 93 % | §7 firm 14 % |
| solid-squares whipstitched | §7 will not (25 % cross) | §7 blocks flat 2 % |
| white tidy four squares | §6 (55 %) | §6 — open: its assembled reference turns the squares 45° and its seams span gaps (project assembly, not blocking) |

### Verdicts (after; before in brackets where changed)

The 13 original vintage doilies: rosette-11 blocks 8 %, rosette-4 5 %, rosette-6 1 %, rosette-8
firm 12 % (18 %), star-16 5 % (4 %), trefoil-3 2 %, wheel-10 blocks 1 % (firm 10 %), Dillmont star
2 %, Kerzman rosette 0 %, Lambert star firm 11 % (13 %), Irish doily 7 %, plate doily 1 %,
star-medallion 2 %. The other single-piece vintage doilies of the earlier corpus all block flat
(fan-rosette 1 %, flower-4 0 %, petal-5 2 %, petal-rosette 0 %, picot-rosette 1 %, wheel-24 0 %,
cosy 0 %). Unchanged: cup basket will not (61 %), ruffle shell doily will not (folds, 42 %),
hyperbolic plane will not (28 %, s 1.28), cone will not (47 %), sphere will not. No threshold moved;
one new constant, `blocking.taut_strain` 0.02.

## 8. Third pass (2026-12-04): layered pieces, the White tidy, rosette-8's straight edges

Measured with the TypeScript solver (one machine; relaxed numbers differ slightly between CPUs).

### P9 Layered pieces (Irish-rose tiers worked behind, notation.md §3.13) — root causes

1. **Behind rounds drawn outside the tier in front of them.** E2 put every round at the flatness
   rule's ρ_r, which stacks rounds outward in working order. A round worked *behind* ("1 dc into the
   dc of the 1st round") stands on Rnd 1, but was drawn outside Rnd 2's petals (Beeton star-petals-8
   Rnd 3: drawn at 14.3 mm, its anchors at ~5 mm: wales 13–34 % stretched in the pinned state), and
   every later tier with it — the whole rose drawn ~2× too large, so the pins at s_min = 0.85 of
   that size stretched the outer tier (star-petals Rnd 10 35 %, "would cup"; loop-rose Rnd 10 19 %).
   Now **E2L** (physics.md §7.1): a behind round starts a tier and stands on what it is worked into
   (mean anchor radius + wale rest), its tier moved in with it; tiers overlap in the plane.
2. **The first petal of a spiral round was collapsed.** A spine that opens a round (`ch 8, dc in 2nd
   ch from hook …` right after the previous round's last loop) has its base in the round before; E4
   drew it with that round and the round's own circle then overwrote its chains, all at one point
   (the 49 % crossing reported for star-petals came from that petal's fan of stitches). Spines are
   now drawn with the round of their first stem chain.
3. **Pins on the outer tier, not under the inner ones.** In a layered piece the pinned round is the
   one reaching furthest (not necessarily the last made: layered-rose-6 ends with a loop round behind
   its last petals), and `auto` valleys are not pinned when they lie inside the reach of a tier in
   front (star-petals: the outer petals' bases lie under the third tier's petals; pinning them there
   pulled the bases out and stretched the outer petals).
4. **Fold metric.** Crossings are counted per round (a round's own fabric course), so always within
   one tier; overlap between tiers is never counted. Unchanged — the fold reports came from 1 and 2.

The seven new vintage pieces (verdict, needed, s, worst round crossing; fold line 20 %, t1 10 %):

| piece | before | after |
|---|---|---|
| Beeton star-petals-8 (4 tiers, petals from the hook) | will not — Rnd 10 stretch 35 % (cup), s 0.85, cross 10 % Rnd 6 (brief: 49 % with an earlier file) | blocks flat 4.7 %, s 0.85 (taut smaller), 8 pins, cross 7.1 % Rnd 8 |
| Beeton loop-rose-5 (4 tiers of loops) | firm 19 % (Rnd 10), s 0.85, smooth-edge pins | blocks flat 2.7 %, s 1.03 (natural), 5 pins, cross 0 |
| Beeton layered-rose-6 (6 tiers) | blocks flat 0.2 %, s 0.85, 11 smooth-edge pins | blocks flat 0.4 %, s 0.90 (natural), 6 pins, cross 8.6 % Rnd 2 |
| Clark coaster-doily-11 (Rnd 4 behind) | blocks flat 0.0 %, cross 4.8 % | blocks flat 0.0 %, s 0.87, cross 9.5 % Rnd 1 |
| Beeton mesh-wheel-8 | blocks flat 0.8 % | unchanged (no behind round) |
| Beeton antimacassar circle-8 | blocks flat 0.3 %, cross 8.8 % | unchanged |
| White wheel-12 | blocks flat 0.0 % | unchanged |

All seven were made and blocked; all now block flat with ≥ 5 points of margin on every threshold,
so all seven are in the explicit vintage list of `blocking.test.ts`. Star-petals-8 and loop-rose-5
are blocking references (`spec/fixtures/extra/blocking/vintage_star_petals_8`, `vintage_loop_rose_5`;
TS = lab within 1e-13). Every other corpus verdict is unchanged (20 older vintage doilies flat or
firm; teaching cup 61 %, ruffle folds 42 %, hyperbolic 28 %, cone 47 %, sphere: will not). No
threshold or constant moved.

### P10 White tidy (four squares, sl st seams) — root cause

The square's polygon outline (N10) stops at Rnd 7: Rnd 8 chains over each corner (`ch 5`) instead of
working into it, so the corner rule finds no corner group there and Rnd 8–9 have no layout. Hence
(a) `pieceCorners` (the last round's corners) was null, and `placeRigid` without corners only
translates: the square kept the outline's own turn, a vertex on +x — 45° off its `place`; (b) Rnd
8–9 and the seams had no reference position (54.9 % of nodes; 80.1 % covered < 90 %), the pieces
were drawn at Rnd 7's size at the grid pitch of Rnd 9 (2 × 51 mm), and the seams spanned ~20 mm
gaps. The fix is in the sim's assembly (`core/sim/project.ts`, `crolab/project.py`; core/project's
places are unchanged): a piece is oriented at its place by the corners of the last polygon round its
outline follows (`PieceNet.orient`), and **E6c** draws the rounds past the outline outward from it
in the piece's frame (`outerLayout`), so the join points fit the pieces (squares 0.5–1° off the
place, seams closed: anchor pairs within ~1 mm) and the seams lie midway. Reference positions
99.2 %, covered 100 % → §7: **blocks flat 0.8 %**, s 0.85. Hash of the assembled reference, network
and reference embedding of every other project (`data/corpus/projects`, `spec/fixtures/extra/projects`):
identical before/after. The viewer now shows a project above PROJECT_MAX_NODES (4000; the tidy has
5304 nodes) blocked from its reference (no growth); the free state still asks for a patch.

| project | after |
|---|---|
| circle-trio-coasters | blocks flat 0.5 %, s 1.005 |
| Priscilla square-medallion strip | blocks flat 3.3 %, s 1.033 |
| granny-blanket 3×3 | blocks flat 1.3 %, s 1.011 |
| solid-squares whipstitched | blocks flat 2.2 %, s 1.022 |
| hexagon-honeycomb cushion | firm 14 %, s 1.14 |
| White tidy four squares | blocks flat 0.8 %, s 0.85 (was §6) |

### P11 Rosette-8's straight edges: loop midpoint pins tried, not adopted

Rosette-8's scallops are already pinned at their midpoints: the point of each repeat is the middle of
the Rnd 12 fan over the ch-17 loop. The straight edges come from the pull-out past the natural size
(s 1.03 against natural ≤ 0.85, forced by Rnd 3's ~10 % compression), not from a missing pin.
Pinning the outermost chain loops (Rnd 11's ch-17, under the fans) at their middle chains too, as a
trial: rosette-8 then needs s 1.11 (from 1.03), and the pinned loop middle makes a notch with the fan
tip spiking out (Rnd 12 tip 54 mm vs 50) — more star-like, not less; star-16 needed 4.5 → 6.7 %,
wheel-10 1.0 → 4.8 %, Irish 6.8 → 7.5 %, plate unchanged (its outer loops are already the points).
No verdict changed, but it does not generalise (it worsens every piece it touches and pins a loop a
blocker cannot reach under its fan), so it was left out. A softer rosette-8 needs the flatness
recalibration (Rnd 3's radius) now in progress elsewhere, not a pin rule.

## 9. Fourth pass (2026-12-04): leaves — chain spines worked on both sides (E4b)

### Why the five failed

- **cone-star-7 Rnd 4, point-star-6 Rnd 4, kerzman-leaf-rosette-8 Rnds 5/7/8, white-mat-leaves-8
  Rnds 4/6** ("stitches inside what they are worked into"). Each of these rounds makes a *leaf*: a
  chain spine is made outward, stitches go down one side of it, round its tip and back up the other
  side ("working in other side of ch"). E4 laid the spine out in its frame, but the second-side
  stitches went at their round's circle angle (E1 `u`), so they landed on the wrong side of — often
  inside — the spine they are worked into; later rounds worked into the leaf (a tip, the base) were
  inherited a circle radius and crossed back over it. The checker was right: those embeddings fold.
- **white-fringe-wheel-20, "Rnd 1 folds over itself"**: Rnd 1 is 24 sc in a ch-8 ring. Those stitches
  are a ring round (crowded round a centre, reported but not judged), yet the §7.3 fold count
  (course crossings > fold_tol) still counted them: 30 % of its course segments cross once squeezed
  to the ring. The embedding is unchanged and fold-free; the fold rule now skips ring rounds, as
  everything else in the verdict already did.

### The rule (spec/physics.md §7 E4b)

A spine is a *leaf* when a later stitch is worked into its stem or tip (other side or a later round).
A leaf is laid out as a leaf: spine straight outward from its base (E4 frame), first-side stitches on
one side at stitch height, the other-side stitches mirrored onto the other side (same height along
the chain, normal pointing away), the stitches round the tip fanned (Δ = min(w/h, π/m)), and later
rounds worked into the leaf placed outside it (along the anchor's outward normal). Chain loops of a
leaf round whose foot moved are drawn straight, then bowed outward (halved until they stop crossing
the round's course). Stitches of the same round not on a leaf are turned to the angle of their
anchors, keeping their radius, so the circle stays consistent with the leaves. Deviations from a
leaf propagate outward (E3) from the leaf's real radius. Pins: the repeat signature tells a leaf
stitch (`B` into a leaf base, feet either side in leaf pieces), so repeats are the leaves and points
are the leaf tips. Spine return stitches are left out of the E2L "behind" test. TS and lab agree
(max |Δ| 1.4e-13 mm on all six leaf patterns).

### Verdicts (same blocked solve, thresholds unchanged)

| piece | before | after |
|---|---|---|
| cone-star-7 | blocks flat 0.4 %, s 0.88, embedding folds Rnd 4 | **blocks flat 1.1 %**, s 0.85, rep 7, 14 pins (7 at leaf tips), fold-free |
| point-star-6 | blocks flat 1.2 %, s 0.955, rep 36 / 36 pins, folds Rnd 4 | **blocks flat 1.5 %**, s 0.85, rep 6, 12 pins, fold-free |
| kerzman-leaf-rosette-8 | will not block flat (Rnd 5 folds 14.8 %, s 1.15) | **blocks flat 9.2 %**, s 0.87, fold-free — knife-edge (t1 10 %), not a fixture |
| white-mat-leaves-8 | blocks flat 1.7 %, s 0.90, folds Rnds 4/6 | **blocks flat 1.2 %**, s 0.85, rep 24, fold-free |
| white-fringe-wheel-20 | will not block flat (Rnd 1 folds 30 %) | **blocks flat 0.0 %**, s 0.90 (embedding unchanged) |

Perturbing the flatness tolerance, chain_nominal and the solver gtol changed none of these. New
fixtures: `vintage_cone_star_7`, `vintage_mat_leaves_8` (spec/fixtures/extra/blocking). The only
other pattern whose embedding changed is `spec/fixtures/extra/earlier/pointed_leaves` (it has
two-sided spines): firm 15.9 % → blocks flat 5.7 %. Hash of reference embedding + pins of every
other pattern in data/corpus and spec/fixtures: identical; every other verdict unchanged.

### What remains

- **Wale rest lengths into leaves.** The network takes wale rest lengths from the reference cell
  (course circles), so a wale into the other side of a spine or onto a return stitch gets 1–4× the
  stitch height (L/h up to 4.27 point-star, 4.15 Kerzman). Blocked, the mat and Kerzman centres look
  tangled because those wales are slack. Trial with those wales set to the stitch height: Kerzman
  blocks flat, crossing 11.3 % (was 12.1 %), leaves clearly radiate. The fix is in the network
  (`core/sim/network.ts`, `crolab/network.py`), not done here.
- Lace pinned at s_min 0.85 leaves slack chains that crumple the centres (cone, point star).
- pointed_leaves: its trailing sl st makes the round length not a multiple of the repeat, so pins fall
  back to 8 evenly spaced (pre-existing).

Sheet: `docs/feedback/2026-12-04-blocked-leaves-before-after.jpg`.
