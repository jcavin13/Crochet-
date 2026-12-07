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

## 10. Fifth pass (2026-12-04): leaf rest lengths in the network (SPEC_NOTES N17)

Measured with the TypeScript solver (one machine; relaxed numbers differ slightly between CPUs).

### Root cause

E4b (§9) draws a leaf as a strip on both sides of its spine, but the spring network still measured
the leaf with N1's round circles: (a) a stitch on the other side of a leaf chain, or worked back down
the return stitches, got the cell between two circles as its wale — 1–4.3× its height (Kerzman 4.15,
point star 4.27, white mat 2.41, cone star 2.52), with matching shears; (b) the leaf's own nodes
(stem chains, return stitches) took their widths of the round's circumference, so the stitches the
round makes *between* its leaves, and every wale onto them, were measured as if a leaf's length of
circle lay between neighbours (point star Rnd 4 onto Rnd 3: 2.5 h; Kerzman Rnd 4 onto Rnd 3's spaces
1.6 h; Kerzman's closing sc of Rnd 5/7: 2.6/4.1 h). Blocked, those springs were slack and the
leaves tangled; at the same time the leaves pulled the pins in, so cone and point star stopped at
s_min = 0.85 and their slack chains crumpled the centres.

### The rule (N17)

A leaf (a spine a later round works into on the other side of its chains) is laid out once, in the
N5 frame, exactly as E4b draws it: the second side at (s, −h), stitches worked back down the first
side on top of it at (s, t + h), stitches into a tip chain or the base along their normals, fans
spread by E4b's Δ. Every spring between two nodes of one leaf takes its rest length from that
layout (wale = stitch height, shear √(h² + pitch²), the second side's course = the chain pitch, as
the return row); any other leg onto a leaf gets wale h and rectangle shears; course bends along a
run of leaf stitches get course stiffness. The leaf's own nodes take no length of their round's
course (N1 c = 0), as E4b (a) already drew it. TS and lab agree (springs: same pairs, max |ΔL|
4.5e-14 mm on the five leaf patterns; reference embedding 1.4e-13 mm).

### Networks changed (hash of nodes, springs, rest lengths, stiffness, slack over every pattern in
`data/corpus/**` and `spec/fixtures/**`, 126 files): exactly the patterns with leaves —
`vintage-beeton-doyley-cone-star-7`, `vintage-beeton-doyley-point-star-6`,
`vintage-kerzman-leaf-rosette-8`, `vintage-white-mat-leaves-8` (and their copies
`spec/fixtures/extra/blocking/vintage_cone_star_7`, `vintage_mat_leaves_8`), and
`spec/fixtures/extra/earlier/pointed_leaves`. Every other network, the snowflake references
(`snowflake_fern`, `snowflake_lacy`, `branched_snowflake`: spines, no leaves) included, is
byte-identical; all committed `*.network.json` files are unchanged. New references:
`spec/fixtures/extra/blocking/vintage_cone_star_7.network.json`, `vintage_mat_leaves_8.network.json`
(full spring lists, written by `export_network`, checked by `--check` and network.test.ts). The
reference embedding changed only for Kerzman (up to 3.8 mm: E4b's course coordinate reads the
course rest lengths) and point star (0.02 mm); cone star and white mat embeddings and pins are
unchanged (the two blocking records only changed their tolerant numbers).

### Numbers (verdict, needed stretch, pin-out size s, worst judged course crossing; t1 10 %, fold 20 %)

| piece | before | after |
|---|---|---|
| Kerzman leaf rosette 8 | blocks flat 9.2 %, s 0.87, 12.1 % (Rnd 7) | **blocks flat 6.4 %**, s 0.98 (natural), 2.5 % (Rnd 5) |
| White mat leaves 8 | blocks flat 1.2 %, s 0.85 (min), 0 % | blocks flat 1.2 %, s 0.85 (min), 0 % |
| Beeton cone star 7 | blocks flat 1.1 %, s 0.85 (min), 2.9 % | **blocks flat 0.7 %, s 0.88 (natural)**, 0 % |
| Beeton point star 6 | blocks flat 1.5 %, s 0.85 (min), 13.5 % (Rnd 5) | **blocks flat 0.8 %, s 0.97 (natural)**, 8.4 % (Rnd 5) |
| pointed_leaves (notation example) | blocks flat 5.7 %, s 0.85, 14.7 % | blocks flat 1.4 %, s 0.85, 2.9 % |

Kerzman's needed stretch is Rnd 2's course (+6.4 %; the 16-sc round between the bunched ring round
and the leaf tiers), not a leaf; margin to the 10 % line is now 3.6 points (was 0.8) — still under the
5 points the reference fixtures ask for, so it stays out of them. The white mat's Rnd 1 (16 sc in a
ch-6 ring, a ring round: reported, not judged) now shows 2 of 15 segments crossing (was 0).
In the free 3D sim (P1, a tendency, not a verdict) the four corpus leaf pieces stay in disagreement
with the count rule; Kerzman's free shape reads cup (A 0.69) instead of ruffle (A 0.50); agreement
stays 12 of 48 (`docs/sim_corpus_report.md`, regenerated). Every other corpus and fixture verdict,
needed stretch and s is unchanged (all 32 vintage single
pieces flat or firm; teaching cup / ruffle / hyperbolic / cone / sphere: will not; projects as
before). No threshold or constant moved.

### "Slack chains at s 0.85" (cone star, point star)

The same cause: with the leaves measured as strips, both now pin at their natural size (cone 0.88,
point star 0.97) and their centres open (sheet). The white mat still stops at s_min: with s_min 0.6
its natural size is 0.78 (0.775 before). What holds it out is the `ch 1` round each leaf point (Rnds
4 and 6), stretched +22 % even at 0.78 (+53 % before N17): the leaf layout stands the last stitch on
each side perpendicular to the midrib, ~2 h_dc ≈ 9 mm apart across the tip, where the chain joining
them is ~4 mm; in the work those stitches lean in round the point. A tip rule (stitches next to the
tip fanned like a run on one anchor) would cure it but moves the E4b embedding too; not done.

### Picot rosette 6 (now a circle, not a hexagon)

Network unchanged (no leaves). Blocked it is not a tangle: blocks flat 2.7 %, s 0.85 (min), no
course crossings. It reads as six triangular fans round a hexagonal centre: Rnd 4's 12 dc + 3 picots
over each `ch 11` loop of Rnd 3 lie as a sheared triangle (the loop pulled into a narrow V), all six
turned the same way (a slight pinwheel), and Rnd 4's ch-2 spaces between the fans are 15 % slack
(pinned at the minimum: the general P7 case, natural size below 0.85).

### What still looks wrong (sheet `docs/feedback/2026-12-04-blocked-leaf-network-before-after.jpg`)

- Kerzman: the two tiers of leaves overlap (correct: the back tier stands behind the front one) and
  read as a dense disc; the 120-dc Rnd 9 is a stiff band with a visible gap inside it at a few leaf
  tips; the centre ring round is bunched (not judged).
- White mat: the leaves radiate but lean into a pinwheel and overlap their neighbours; the centre ring
  round is bunched; pinned at 85 % (above).
- Cone star: Rnd 2's five-dc groups zigzag between the leaf bases.
- Point star: the Rnd 5 shells (7 stitches on a ch-5 loop) are still crowded in the valleys between
  points — those wales are 1–2.3 h from N1's fan-on-loop cells (pre-existing, not a leaf rule).

## 11. Sixth pass (2026-12-05): absorbed fullness, the v0.4.1 floor, fans on loops (N18), leaf points

Baseline: commit 12d704c's sim (`app/src/core/sim`, `features/sim`, the lab mirror) against the
working tree, both on the current notation/graph (other streams change those concurrently), every
pattern of `data/corpus/**` and `spec/fixtures/**` (93). **No verdict changed** (82 blocks flat, 7
firm pinning, 6 will not: teaching cup, ruffle doily, hyperbolic plane, cone, sphere, picot_wheel);
no threshold moved. Sheet: `docs/feedback/2026-12-05-blocked-round3-before-after.jpg`.

### Rosette-8: the straight-edged star (absorbed fullness)

Cause: Rnd 3 is +20.4 % over-full by the count rule (v0.4.1 "flat after blocking"), and its course
compression in the plane hardly depends on s (11.1 % at 0.70, 10.1 % at 1.03, 9.6 % at 1.10). The
search took the smallest s with C ≤ 0.10, 1.03, pulling the whole piece out 18 % beyond its natural
size to shave one point off Rnd 3: the scalloped loops of the edge were drawn into straight spokes.
The hyperbolic plane has the same flat response (C 10–12 %), but its edge is analytically ruffle
(+126 %); rosette-8's edge (Rnd 12) is flat. Rule (physics.md §7.3): s* = s_n also when C(s_n) ≤ t2,
the compressed round is not the pinned round, and the pinned round is not ruffle or flat-after-
blocking; that fullness counts in needed (firm pinning, reason `full`). Rosette-8: firm 11.9 % at s
1.03 → firm 10.9 % at 0.736. Its edge is no longer a straight star, but it is not yet a clean
scalloped doily: at its natural size the fans and loops crowd and overlap (worst judged crossing
6.3 → 8.5 %; the test bound is 0.6·fold_tol). It is pinned at its floor (bound "min").

### P7: lace pinned at the 0.85 minimum (v0.4.1 floor)

Swapping the E2 radii for `CircleFit.rho` (v0.4.1) was tried and rejected: it overshoots — mesh-wheel
and wheel-mesh "will not" (s 1.31/1.30), rosette-6 and rosette-8 "will not" (27 %, 33 %), layered
rose folds. Lowering s_min was rejected: lace natural sizes (0.61–0.85) overlap the cups' (0.57–0.65);
s_min 0.6 lets the cone through at 15 % and picot_wheel goes firm; 0.4 makes the cup firm 18 %.
Adopted: the bisection floor is s_min·min(1, ρ_fit/ρ_drawn) of the pinned round — the cups, cone,
sphere and hyperbolic plane have ρ_fit = ρ_drawn (floor 0.85 as before), lace 0.62–0.82. Pieces that
were clamped at 0.85 and now pin at their natural size: star-16 0.756, Irish 0.775, rosette-6 0.737,
picot rosette 0.792, star medallion 0.821, cosy rosette 0.82, plate 0.844, petal-5 0.837, puff star
0.842, white wheel 0.845, tall_star 0.749; still at their (lower) floor: antimacassar 0.739, flower-4
0.574, mat-leaves fixture 0.737, joined_petals 0.67, gap_flower 0.764, pointed_leaves 0.764.

### Fans on loops (SPEC_NOTES N18)

N1 gave a stitch worked into a chain loop the cell to its chain on the loop's circle: wale L/h
1.0–2.3 on the point star's Rnd 5 shells, 1.1–3.4 on the picot rosette's Rnd 4, 1.0–1.45 on
rosette-8. Rule: a fan (≥ 3 counting stitches in one chain space) stands on its chain, wale h. With
every stitch in a space (threshold 1 or 2) the random-snowflake template fit fell to 58/80 (the
suite asks ≥ 64): their `(sc, ch 3, sc) in next sp` pairs reached shorter than the template; with 3
it is unchanged. Results: point star natural 0.972 → 0.932 (8.4 % worst crossing unchanged), picot
rosette 2.7 % at 0.85 (min) → 0.4 % at its natural 0.792, loop-rose 2.7 % at 1.027 → 0.3 % at
0.984, layered rose worst crossing 8.6 → 5.1 %. Networks changed: 49 of 93 patterns (every one with
such a fan); of the reference fixtures only `vintage_cone_star_7` (s 0.876 → 0.875).

Tried and dropped (diff kept in the research notes, not in the tree): shear springs from a fan's
stitches onto their loop's chains, as rectangles (√(h² + pitch²)) and as annular sectors. Visually
the fans became proper strips and scallops (rosette-8 at 0.85 a scalloped flower, rosette-6's
petals real), but the fold metric failed at the fan junctions and at small s — rosette-6 folds
21.5–33.8 %, point star 25.5–27.7 %, flower-4 22.9 %, petal-5 and rosette-4 firm ~10.4 % — because
fans that curl more than a half circle have nothing (no contact) to stop them overlapping.

### Leaf points (tip rule, SPEC_NOTES N17, physics.md E4b)

The leaf layout stood the last stitch of each side square at (s_q, ±h), ~9 mm apart, joined round
the point by a 1.7 mm `ch 1`: blunt leaves, and the chain held the mat out. Now they lean in by φ,
cos φ = W_tip/2h (79° on thread 10), in the network layout and E4b alike. Only the 1888 mat's 16
leaves qualify in the corpus (the others' points are worked into or carry picots). Mat: 1.1 % at
0.85 (min) → 1.7 % at its natural 0.746; leaves visibly pointed. Its worst judged crossing rose 6.7 →
13.3 % (Rnd 1, the ring round, which is reported, not judged as a fold; the judged rounds' figures in
the corpus report). Embedding and pins changed only for the mat (and its fixture) and the White tidy
(its outline embedding reads the changed wale rest lengths).

### Layers in the viewer

Display only (`features/sim/topology.ts`): in the blocked state each E2L tier behind the front one
is drawn half a mean stitch width further from the camera per tier, and the rounds a tier in front
covers (mean radius inside the front tiers' extent) are faded 30 % per tier towards the background.
The mat's second tier of leaves is faded, the border worked round both tiers is not; the layered
rose's covered petal bases are faded, its outer petals are not.

### What still looks wrong

- Rosette-8: crowded and overlapping at its natural size (fans and loops pile up between the
  pins); the edge reads as a rounded flower, not yet a crisp scalloped doily — needs fan shears
  with a contact model.
- Picot rosette: the six fans are narrower wedges (less sheared than before) but still lean the
  same way (a slight pinwheel); without fan shears a 12-dc fan has nothing to spread it into a
  half circle.
- Point star: Rnd 5 shells still crowd the valleys (crossing 8.5 %, unchanged): N18 removed the
  slack wales but the shells' spread is the same missing fan shear.
- Mat: the centre ring round is bunched (not judged); the second-tier leaves lie partly over the
  first (correct order, now faded).
- Star-petals and loop-rose: the behind tiers are faded now, but the front tier is still dense.

## 12. Seventh pass (2026-12-05, round 4): rows without an outline, `between`, crab stitch

Compared with the round-3 sim (e4ebcbe) on all 95 patterns: **no verdict changed**. Sheet:
`docs/feedback/2026-12-05-blocked-round4-before-after.jpg`.

- **Corner-to-corner was drawn as nothing** (`c2c_square_5`: kind "circle", every position NaN, yet
  "blocks flat" with 0 pins). A piece with no `round`-kind round that the outline cannot lay out is
  now drawn by E5 (physics.md §7.1: classical MDS of its geodesic distances), and blocking from the
  reference refuses to give a verdict from an unplaced piece (`NO_LAYOUT`, both sims; the viewer
  falls back to the grown piece). C2C: 0.0 % at s 1 from NaN → 5.8 % at 0.85 from real positions.
  Honest read: it is **not** a square of tiles — the start is a rough diamond, and blocked the tiles
  tangle (worst crossing 17 %, under fold_tol 20 %, so still "blocks flat"). The network joins a
  tile to its neighbour only at one chain of the ch-3 space and one slip stitch, so it is a chain of
  hinges; a tile model (grid coordinates per tile from the space each tile is worked into) is the
  next step.
- **C2C zero-length springs** (four course springs, the lab's divide-by-zero warnings): the counting
  turning chain stood on the same spot as the first dc in the spine layout; now one course step
  further out (SPEC_NOTES N5 addendum).
- **`between` anchors** (SPEC_NOTES N19): the leg hangs on both stitches, midway. Networks changed:
  Clark coaster doily (s 0.869 → 0.866), Irish doily (0.775 → 0.771, embedding too), gap_flower.
- **Crab stitch**: the reference sims derive a round's direction from its anchors, so a `reversed`
  round already runs backwards (crab-edged square: blocks flat 0.5 % at 1.005, unchanged); the
  project border corner lists (`project.ts`, `project.py`) now reverse for `reversed` as for
  `turned`, and the project structure key includes it.
- **Mat fixture resynced** with the corpus (`vintage_mat_leaves_8.cro`: Row 8's counting `ch 4`):
  blocks flat 1.0 % at 0.738 (was 1.2 % at 0.737). Kerzman's copy already matched.

Not done this round (designs only): fan shears with an ordering/contact term (rosette-8,
picot rosette, point star look as in round 3); snowflake branch presets (the arm grouping lives in
`core/generate/snowflake`, another stream's code); the designer motif/doily presets; the mat's
ring round.

## 13. Eighth pass (2026-12-05, round 5): fans on loops as strips, contact, branch trees, frames

Compared with the round-4 sim (00902cf) on all 96 patterns of `data/corpus/**` and `spec/fixtures/**`
(blocked from the reference embedding, `blockFlat`): 81 blocks flat / 9 firm pinning / 6 will not
(was 82 / 8 / 6). Networks changed on 30 patterns, embeddings and pins only where the network did.
The guard-rails are unchanged: teaching cup (61 %), ruffle doily (fold 42 %), hyperbolic plane, sc
cone and sc sphere "will not block flat". Sheet: `docs/feedback/2026-12-05-blocked-round5-before-after.jpg`.

What changed and why:
- **Fans on chain loops (SPEC_NOTES N20).** A scallop of ≥ 5 stitches worked into a loop, more
  stitches than chains, no chain in its middle, is drawn as an annular sector: its stitches shear
  onto the loop chains either side of their own (rest lengths from the sector), the fan's own course
  is packed onto the outer arc when it would open past a half circle, and the round worked into a
  packed fan stands on it. Contact/order energy in both block solvers (physics.md §7.3): consecutive
  tops round a fan keep their working order about the midpoint of their bases (k = 10·k_course/w̄,
  `blocking.order_stiffness`). Loop rounds (every stitch a fan stitch, N18 count) are not judged
  for compression: pinned, their scallops crowd side by side, which the course springs read as
  compression (rosette-6's Rnd 4: 12 % before the exemption).
  - *Rejected:* fans as any ≥ 3 stitches in a space ("dc in each ch" included: point star Rnd 2
    15 % too full); a 1:1 filled loop as a fan (`15 dc in next ch-15 sp`: star-16 needed a 33 %
    stretch — that loop lies along its chain); granny clusters (`3 dc in ch-1 sp`) as fans (the
    bordered granny 2x2 relaxed curling in the lab record); shells with a middle chain as fans (the
    random snowflakes' template fit fell to 61/80, arm bases 9 % out); ordering about each base
    separately (point star Rnd 2 folded, 23 %); fans in a contiguous run (`*8 sc in next ch-5 sp*`)
    left to N18 — that kept the trefoil and medallion flat but sent the antimacassar to firm 16 %
    and drew rosette-8's edge as a straight-sided star.
- **Arm trees (N21) and frames (E4, pins).** A branch is laid out in its arm's frame at ±50°, the
  arm's return row runs on past its branches, and branched arms stand off the round (the closing sc
  was 51° round the circle from the opening sc: every arm leaned into a pinwheel). The framed star's
  tip chain and picot are drawn beyond the stem (they were on the round's circle, the frame sc
  inherited that radius), its bare frame chains are fitted like loops, and an outer round worked only
  into spine tips is pinned at those stitches (it was pinned at 8 even angles between 6 tips).
  `armGroups` (designer) steps back from a frame round to the arm round it joins. Unbranched arms
  keep their course coordinate (standing them cost the template fit 5/80).

Verdict changes (3):
- `vintage-beeton-doyley-trefoil-3`: blocks flat 1.5 % → firm pinning 10.7 % (Rnd 3, `2 tr in each
  st` over the three 12-tr lobes, is pressed: the lobes are now strips packed on their arcs, and the
  doubling round worked into them is 11 % too full at the natural size 0.966). Plausible — a trefoil
  centre doubled in one round is full — but within 1 % of t1.
- `vintage-priscilla-star-medallion-8`: blocks flat 2.0 % → firm pinning 12.7 % (Rnd 3, 64 dc over
  the eight `8 sc in next ch-5 sp` petals, 13 % too full at 0.963). **Probably wrong**: the petals
  around a ring make an ordinary round of 64 sc, which in the hand lies flat; the sector packs each
  petal's tops as though it were alone on its loop. Contiguous fans need a model where the round,
  not the loop, sets the arc (tried and rejected above for its side effects).
- `branched_snowflake` (fixture): firm pinning 13.1 % → blocks flat 3.4 % at 0.85 (its branches no
  longer pull the arms into a pinwheel; N21).

Target pieces (TypeScript, the lab matches within the reference tolerances):
- rosette-8: firm 10.9 % (Rnd 3, s 0.736) → firm 11.8 % (Rnd 7 pressed, s 0.983, crossings 1 %);
  a lobed flower with the scallop tips at the pins — the lobes are smooth, not crisp scallops.
  Still 1.8 % from t1: it stays out of numeric fixtures (the verdict is compared).
- picot rosette: 0.4 % at 0.792 → 0.6 % at 0.708, six symmetric round lobes, no pinwheel.
- point star: 0.6 % at 0.932 → 0 % at 0.972; the shells stand on their arms (pins at the points
  and valleys), but Rnd 2 crosses 17 % of its segments (fold line 20 %: a knife edge).
- rosette-6: 1.2 % at 0.737 → 0 % at 0.908 (Rnd 4 a loop round).
- White mat: unchanged (1.7 % at 0.746) — the second leaf tier is still smeared and the centre ring
  still bunches (items not reached this round).
- Snowflakes (generated "Branched arms" / "Framed star"): straight radial arms with branches both
  sides, blocks flat (0.972 / 0.767). The framed star's arms bend near their bases: its 17-ch frame
  sides are shorter than the arms allow, so the pins (taut frame) compress them.

## 14. Ninth pass (2026-12-05, round 6): side-by-side fans, C2C tiles, spikes, snowflake arms, squares

Compared with the round-5 sim (the start of this round) on the 96 patterns of `data/corpus/**` and
`spec/fixtures/**` that existed then (blocked from the reference embedding, `blockFlat`): 82 blocks
flat / 8 firm pinning / 6 will not (was 81 / 9 / 6) — one verdict changed (below). Networks changed on 39
of them, embeddings and pins on 33 (16 of the network changes are the squares and octagons turned
upright, N10c: rest lengths are the same up to rounding). Guard-rails unchanged: teaching cup (61 %),
ruffle doily (fold 42 %), hyperbolic plane, sc cone and sc sphere "will not block flat". Vintage
corpus batch 5 (11 pieces) was blocked too (listed below; no "before"). Sheet (app Blocked view,
390 px): `docs/feedback/2026-12-06-blocked-round6-before-after.jpg`.

What changed and why:
- **Side-by-side fans (SPEC_NOTES N22).** The star medallion's "firm pinning 12.7 %" came from
  Rnd 5's sixteen fans, each opening as though alone on its loop: packed, they stretched Rnd 4's
  chains 49 %. A fan whose end stitch touches another fan is capped at its share of the round
  (2π·Ct/W) plus the turn its end stitch can make against its neighbour (2·asin(w/2h)); a stitch
  worked alone into a packed fan stitch inherits the packing.
  - *Rejected:* (A) no packing at all for side-by-side fans — the medallion was pinned at s 1.011
    against a natural 0.731, rosette-8 went to 18 %; (B) an arbitrary allowance of 0.5 or 1 rad on
    the share — unstable (rosette-8 16 %, or "will not" at 31 % with 1 rad); (C) the inherited
    packing alone — the medallion "Rnd 10 stretches 12 %". The derived cap with (C) is what is kept.
- **Corner-to-corner (N23, E5c).** The C2C tangle had three causes: a tile's posts were anchored
  upside down (the space's members spread from the turning chain's first chain, the base, not its
  top), the turning chain was a slack loop, and nothing held a tile square on its base. Tiles now
  sit on a grid planned from the rows (increase, straight-side and decrease rows), drawn there, with
  wale h and trapezoid shears; `c2c_square_5` blocks flat at 0.953 with no crossings (was 5.75 % at
  0.85 with a 17 % crossing tangle), 6×3 and 3×6 rectangles block flat (1.1 % / 0.9 %). The
  reversal applies only in a piece the chart reads as C2C (an edging whose skipped chains count as a
  stitch and a space is untouched).
- **Spikes (N24).** A stitch worked 2 or 3 rounds down was given the wale of an ordinary stitch,
  which pulled its top down a round or two: the spike doily's rounds zigzagged. Its wale is now as
  long as its own height plus the stitches it passes; the rounds are smooth. The verdict stays firm
  (14.2 %, Rnd 4: the spike rounds have no increases — `hdc in next st, hdc in next st 2 rnds below`
  over 32 — and a flat disc needs them; physical).
- **Framed snowflake (N25, N26).** Not physical: the arms bent the same for any frame length (ch
  13–19), because the frame chains are tension-only and never set the size. Two artefacts: (1) the
  natural-size search went down to the frame round's count-rule floor (s 0.767), below the arms'
  straight reach, where the arms fit only by twisting the centre round (a web of chain loops) — the
  pull reads that as taut; (2) Rnd 4 starts `sc in next picot` at the tip of the first arm right
  after the join at its base, an unwritten travel the network made a 1.8 mm course spring: the first
  arm folded and the centre slid 8 mm. Now pins on arm tips are never drawn inside the tips' reach
  (s_lo = median tip/pin radius, at most 1; only for pins on a later round worked into bare arms —
  leaves, pointed loops and points pinned at their own stitches are excluded: counting the Beeton
  point rosette's points sent it to "will not" 30 %), and the travel is a
  slack spring as long as the arm. Arms straight (chord/path ≥ 0.99, ≤ 6° off radial), blocks flat
  at 0.929; in the designer's flow (template pins) off-axis 3° (was 23–26°). The designer's frame
  length is not the cause; no change to the generator is needed for the bend.
- **Polygons (N10 addenda).** The leaf-ring square (squaring Rnd 7, sc edge Rnd 8) had no outline —
  a polygon of one even round was taken for lace — and was drawn as a circle pinned at 4 points (the
  lopsided result). A single round on a squaring round the pattern declares (`shape-from:`) is now an outline:
  square, 31 pins along its edge (undeclared, the rule sent Lady's star-5 to "folds" and was narrowed). `vintage-dillmont-hexagon-6` (turned rounds) failed the vertex check because
  its first polygon round lists its corners backwards; fixed. Squares and octagons stand on a side.

Verdict changes on the patterns that existed at the start (1):
- `vintage-priscilla-star-medallion-8`: firm pinning 12.7 % → blocks flat 5.2 % at 0.868 (the lab
  4.5 %). The fix this round was for (N22).
- none other. (`pointed_leaves` went to firm 11 % with a first arm-reach floor that counted leaves
  and pointed loops as arms; it is blocks flat 1.0 % at 0.764 as before now that the floor applies
  to bare arms only.)

Target pieces (TypeScript; the lab agrees on verdicts and, for the reference fixtures, to 1e-6):
- Trefoil-3: firm 10.7 % → firm 11.7 % (Rnd 3). **Not fixed.** Rnd 3 doubles a round of tall tr
  (`2 tr in each st` over three 12-tr lobes): as an annulus it is about 26 % over-full, and the count
  rule calls it too full as well (V2). It may be right; it is within 2 % of t1 and stays out of
  numeric fixtures.
- Rosette-8: firm 11.8 % (Rnd 7) → firm 11.8 % (Rnd 3, s 0.992): lobed with smoother rounds, not a
  straight-sided star. The scallops are not crisper.
- Antimacassar: 0.7 % → 1.8 %, flat (the guard against sending it firm holds).
- Point star: worst crossing 17 % → 6.4 % (Rnd 2), flat.
- Star petals-8: 4.7 % at 0.85 with 7.1 % crossings → 3.1 % at 0.793 with 5.4 % (N24: its odd rounds
  go behind the petals into the round two down).
- White mat: unchanged (1.7 % at 0.746) — the second leaf tier still leans to one side, the ring
  round still bunches (13 % crossings, a ring round: reported, not judged). Not reached.
- Star-16: unchanged (4.3 %, 3.4 % crossings in Rnd 2). Not reached.
- White fringe wheel: ring-round crossings 21.7 % → 30.4 % (a ring round, not judged); Clark coaster
  Rnd 1 crossings 0 → 9.5 % (a ring round). Both are side effects of N22 on their first rounds.
- Layered rose square (designer): blocks flat 1.8 %; upright now, but its edge is still wavy: the 16
  petal junctions of Rnd 7 telegraph through the squaring round, and pinned at s 0.85 (the lower
  bound: its pins come taut below it) the edge is compressed between corner pins. Stiffer in-plane
  bending of the polygon rounds smoothed the waves but raised the need to 3.7 % and was not kept.
- Spike doily: smooth rounds; firm 14.2 % (see above).
- Picot scallops (designer, new): **not fixed** — the reference draws the junction `sc in next st`
  between scallops outward (a stretched wale), the pins land on those junctions, and the scallops are
  pulled straight into a pentagon.
- Crab square (designer, new): blocks flat 0.7 %, upright square; the reverse-sc corners are a little
  irregular.
- `vintage-dillmont-hexagon-6` (batch 5): hexagon outline now; "will not block flat — the edge
  would have to be pinned out 20 % beyond its natural size (Rnd 6 is too full)" (as a circle at the
  start of the round: "will not", 28 %). Probably right: the piece is in UK terms (plain stitch = UK
  dc = US sc), and 3-sc corners add 12 stitches a round where a flat hexagon's edge grows by
  6·2h·tan 30° ≈ 6.9 h ≈ 7 sc — 1.7 × too many (the flatness rule says "ruffle", +63 %). The
  engraving shows sides drawn in between the corners; the notched sides between the 6 corner pins
  are the excess. The 4-round `turned_hexagon` (same rule, 3.3 %) blocks flat with the same notches.

Batch 5 (no before in the survey; checked against the round-5 sim for the point rosette, Lady's star,
the Irish rosette, the ridged square, the shell stitch and the hexagon: same verdicts): flat — Beeton point rosette-11
(14 % crossings in its ring round), Clark popcorn belt (rows, N8), Dillmont cluster stitch, Irish
rosette-6 (14 % crossings in Rnd 2), Kerzman ridged square, Kerzman scallop edging (10 % crossings
in Row 5; its reference embedding crosses in Rows 2–10, the fold-free test fails), Kirchmaier filet
insertion, Lady's linked ring-25, Lady's star-5; firm — Kerzman shell stitch (Row 7 stretches 10 %;
its 3-dc clusters 2 rows down are not N24 spikes — several legs); will not — Dillmont hexagon
(above). Two intermediate rules of this round sent the point rosette ("Rnd 3 stretches 30 %": its
points, pinned at their own stitches, counted as arms) and Lady's star-5 ("folds": a petal round
taken for a squaring round) to "will not"; both rules were narrowed.

### 14.1 Batch 5's notation forms (M3–M7)

The notation round added `spec/fixtures/extra/earlier/{filet_band, hook_loop_edging, turned_hexagon,
split_legs, unturned_rows}` and restored four corpus files (popcorn belt, filet insertion, scallop
edging, Dillmont hexagon). Survey at the start of this part (round-6 code): filet band, hook-loop
edging, split legs flat (E5 / circle); turned hexagon flat 3.3 %; unturned rows **no verdict**
(rows then a border round: a circle layout with no pins); popcorn belt, filet insertion flat;
scallop edging flat, but its reference crossed in Rows 2–10 (the fold-free test failed); Dillmont
hexagon "will not" (above).

* N8a (SPEC_NOTES): a first row begun on its own chains (M3a/M3b/M4) is laid out as N8 rows on those
  chains. Filet band, filet insertion and the Dillmont cluster stitch are now straight rows (were
  wavy E5 layouts); unturned rows has its rectangle and border (K 4), blocks flat 0.6 %.
* N8b: a row worked only into chain spaces (the edgings' scallop rows) centres each run over its
  space and draws a fan as an arc. The scallop edging's reference is now fold-free (the corpus
  fold-free test passes), blocks flat 2.5 % (10 % crossings in Row 2 of the blocked solve, below
  fold_tol); the hook-loop edging blocks flat 0.2 %.
* N27: an unturned row's step back to its start is tension-only.
* `vintage-kerzman-shell-stitch`: "firm pinning, Row 7 stretches 10 %" was the E5 layout, not the
  clusters: as rows it blocks flat, 6.2 %.
* Turned rounds (M5) and split legs (M6) needed nothing new: `turned_hexagon` is a hexagon outline
  (the N10(b) base-order fix), `split_legs` blocks flat from a fold-free circle reference (its
  tr2tog legs either side of the skipped sc are two space anchors).

Still wrong or unfinished: the edgings' row ends — chain spaces in rows take the row's mean stitch
width per chain (N8's filet convention), so the ch-4 / ch-5 loops of the scallop and hook-loop
edgings are drawn as long straight runs past the strip and the blocked edging is ragged at that
side; the arcs stand on the row's top, not out to the side as the scallops lie in the engraving.

## 15. Tenth pass (2026-12-07, round 7): rings made mid-round / mid-row, loops closed on their row

The notation now has rings closed in the middle of a round or row (`Space.mid`, notation.md 3.4 /
3.13, SPEC_NOTES 70–75): `ch 12, sl st in 8th ch from hook to form ring, (3 sc, picot, …) in ring
just made, ch 4` (`spec/fixtures/extra/earlier/ring_round`), and Beeton's clover border, whose Row 4
makes a ring on a 4-chain stem after each pair of dc and whose Row 5 works a clover of 13 tr into each.
The sim read every ring as the piece's centre: a ring is its own closed course group, so the circle
layout drew each mid ring as a circle round the origin; the rows layout (N8) found no anchors on the
course for Row 5 (worked only into rings) and gave up, so the clover border fell back to the E5
geodesic layout, which folded (Rows 1–5 and 7 and "ring 29" crossed: the fold-free test failed);
the count rule took a mid ring's radius as the base of the stitches worked into it (the round's base
dragged towards the centre: ring_round Rnd 2 "ruffles") and the first ring of a row piece as its
start; the network stood those stitches on an annulus round the ring (N1 reference cells between two
closed courses).

How a mid ring is embedded now (`flatness/midring.ts` names the parts; one rule for all four):

* **Parts.** The *cover* of a mid ring is the run of its round from the slip stitch that closes it
  to the last node of that round worked into it (picots and joining slip stitches between included).
  Its *stalk* is the plain chains made just before its first chain (the stem) and just after its
  cover (back down), less each run's *foot* (its chain farthest from the ring).
* **Rounds (E4c, `embedding.ts` `midRingLayout`).** The cover and the stalk take no room on the
  round's circle (network.ts `midRingStanding`, the N17 `standing` set: course coordinate c = 0); the
  feet do. After the round is drawn, the stem runs straight out along the radius through the node
  before it, each chain its course rest length; the ring is a circle of its own course length
  standing on the stem's end, its first chain there, the others round it in the round's sense; the
  cover stands round it in working order, from beside the stem round the far side and back — a
  stitch over the ring chain its leg resolves to (stitches on one chain spread along it) at its
  height out, a picot half its chains beyond, nothing within π/12 of the stem — and the back chains
  run straight to the next node. Later rounds stand out from these nodes as from a leaf (E4b).
* **Rows (N8, `outline.ts` `midRings`).** The ring's chains take its diameter of the row (C/π) and
  the stalk none; after the row is laid out the stem stands straight up from the ring's place, the
  ring on top of it, its chains round it against the row's direction so that a fan worked into it in
  order (N8b, now one run over the ring with only chains or slip stitches between: the clover's
  `(4 tr, ch 3, 5 tr, ch 3, 4 tr) in next ring`) is over the chains it is in; the back chains run
  from the stem's top to the next node.
* **Network.** A stitch worked into a mid ring stands on its chain (wale h, shears to the
  neighbouring chains; no N1 annulus cell). Rest lengths otherwise unchanged.
* **Count rule.** A mid ring is never the start (`firstRing`); stitches worked into it, and the
  stalk, are off the course like a point's (R5) — the round is judged on its stitches, other loops
  and the stalk's feet; the cover's place (base radius + stem + ring) is where a later round worked
  into it sits (`sc in 2nd picot of next ring`). Rows are not judged, as before.

Loops closed on their own row (`ch 7, sl st in 4th last sc`, then `(2 sc, picot, …) in last ch-7
sp`; `spec/fixtures/extra/earlier/covered_loops`) were laid out as a straight row: each loop's 7
chains a stitch width each along the row, its cover after them, so the slip stitches back and the
`ch 9, sl st in 2nd picot of last ch-7 sp` bars folded Row 2 (30 crossings). Now (`closedLoops`,
rows only) such a loop and its cover take no room on the row; the loop is an arc of its own length
from the node before it back to the node it is closed on, bulging away from the rows below, its
cover round it from that node back (the network resolves a covered loop's members from its last
chain back, as a C2C tile's, so the cover is over the chains it is in).

Verdicts (every corpus file, fixture and doily / mandala / snowflake preset was scanned; only pieces
with a mid ring or a closed row loop changed, three):

| piece | before | after |
|---|---|---|
| `vintage-beeton-clover-border` | blocks flat 1.1 % (from the folded E5 layout) | **will not block flat**, Row 3 would stretch 28.9 % |
| `earlier/ring_round` | will not block flat (Rnd 2 folds, 2.7 %) | blocks flat 0.0 % at s 0.85 |
| `earlier/covered_loops` | will not block flat (Row 2 folds, 112 %) | blocks flat 0.5 % at s 0.98 |

The fan medallion (`vintage-rundall-fan-medallion-4`, blocks flat 0.0 %) and `cluster_fans` (blocks
flat 0.3 %) have no mid ring and are unchanged. Count rule: ring_round Rnd 2 ruffle → flat (+19 % at
nominal loops), Rnd 3 flat → cup ("closes the shape": its ch-9 bars between the rings, now out on
their stems, are short of the circle through them by about 16 %).

Sheet: `docs/feedback/2026-12-07-blocked-round7.jpg` (reference left, blocked right). What still
looks wrong:

* **Clover border.** Its reference is fold-free, but the verdict is wrong for a border Beeton
  printed: N8's filet convention gives every chain of a row's chain space the row's mean stitch width,
  so Row 4's `ch 7` between two adjacent dc (a loop standing up, spanning nothing) is laid 45 mm long,
  and Rows 6–7 (all chains and picots) are wider still; pinned, Rows 1–3 must stretch. With Row 4's
  ch-7 given no room (an experiment, not kept) it was "firm pinning, 20 %". The fix is a rows rule for
  chain spaces that span nothing (stand up as an arc, as closed loops now do), which changes the
  N8 convention every rows pattern and the lab share — not done here.
* **ring_round.** It wants to be smaller than drawn (natural s at the 0.85 floor: Rnd 3's bars are
  short), so the stalks, tension-only chains, go slack and the six rings settle at different radii:
  the blocked picture is not 6-fold symmetric. The pins are spread evenly round Rnd 3 (no points found)
  rather than at the six joins a blocker would pin.
* The lab (`crolab.embedding`, `crolab.outline`) does not implement E4c, the row mid rings or the
  closed row loops; no lab-parity fixture has either, so parity is unaffected.

## 16. Round 7b (2026-12-07): standing chain spaces in rows (N8c), ring joins pinned, lace "closing"

Three follow-ups to §15.

**N8c, chain spaces that stand up (`outline.ts` `standingGaps`, `loopFrame`; lab `outline.py`
`standing_gaps`, `loop_frame`).** N8 laid every chain of a row's own chain space a mean stitch width
along the row (the filet convention: `ch 2, sk 2` is a column). That is right where the chains bridge
what they skip, wrong where they span nothing: Beeton's Row 4 `dc in next st, ch 7, dc in next st`
(adjacent dc), the V-stitches of Row 1 `(tr, ch 3, tr) in next ch`, Row 7's `ch 2, ch-5 picot, ch 2`
between dc in adjacent chains. Now, between two consecutive stitches of a row, the non-counting nodes
holding chains of the row's own chain spaces get the *room* between the two stitches' legs in the row
below (the distance between their anchors, less half of each stitch). When that is shorter than the
chains' own length they stand: they take only that room of the row (none for a loop on one stitch),
and after the row is laid out they are drawn as a loop of their course length from the one stitch to
the other — a circular arc while that is at most a half circle, else a hairpin whose legs draw in to a
half circle half as wide as the gap (two loops off one stitch part at their feet, and a loop keeps
between its stitches instead of swelling over its neighbours). The next row starts above the loops.
In the first row, whose length sets the foundation's, only chains between stitches in the same or
adjacent chains stand (nothing to measure the room against yet); when they do, the foundation is
kept no shorter than its own chains, the shortfall going to where the row skips chains (`sk next 3
ch`), by the chains skipped. Not in a row worked only into spaces (N8b).

Rows with mid rings (§15) needed three more things to stay fold-free once Row 4 shrank: a mid ring
between two stitches keeps the room between their legs (up to its stem and back chains lying along
the row), centred between them, a ring after the last stitch as far out as the others; a fan round a
mid ring (the clover) closes round it but for the stem's sixth (radius L/(5π/3), capped at 0.45 of the
distance to the next ring: the leaves meet, crowded rather than overlapping); a slip stitch between two
such fans sits midway between them, one before the first fan a step before it; the slip stitch closing
a ring sits just inside it.

**ring_round.** (a) Pins: an outer round worked only into the covers of mid rings (`sc in 2nd picot of
next ring`) is pinned at those joins, symmetric, as a frame round at its spine tips (§13), and each
ring's other picots are pinned with it (the k-th picot of every ring as one symmetric group) — where a
blocker puts them, not 18 pins spread round the chain bars. (b) Stems: the bend springs along a mid
ring's stem and back chains push as well as pull (their course springs stay tension-only), so the
ring is held out on both instead of swinging on whichever is slack. (c) Travel (N26 extended): a round
that starts on a mid ring of the round before (`ch 1, sc in 2nd picot of next ring`) has an unwritten
travel up the stem; the course step into it is slack. Before (c), that step was a short taut course
spring pulling Rnd 1 towards the first join, which made the piece lopsided. The blocked view is now
nearly 6-fold (sheet). The fan medallion has no mid ring, so none of this applies to it; its
lopsidedness comes from Rnd 3's printed start (its counting chain rises from Rnd 2's last sc, not in a
loop, the defect the symmetry analysis reports) and from the pins: one picot per repeat is pinned
(repeat structure: the outermost point), the other floats, and Rnd 3 crumples beside the start.
Pinning both picots per repeat would be a general change to circle pin selection — not done.

**Count rule, lace "closing".** A round with fewer stitches than the round before said "closes the
shape (… 3D form)". A lace round whose count drops because it is mostly chain bars (its chains at
nominal length at least as long as its stitches: ring_round Rnd 3, 84 → 6 sc joined by ch 9;
cluster_fans Rnd 4, clusters and ch 4) is no longer called closing; it is judged by its length like
any other round. Classes are unchanged; messages changed on six lace rounds and no solid one
(corpus + fixtures scanned): Beeton doyley trefoil Rnd 4, lady star Rnd 5, Rundall point medallion
Rnd 5, cluster_fans Rnd 4, gap_flower Rnd 4, ring_round Rnd 3 — each now "will cup: about N stitches
under flat (−x %)" (lady star: its corner advice). The sphere's closing rounds still close.

Verdicts (194 pieces scanned: every corpus file, fixture, doily / mandala / snowflake preset, blanket
swatch and 30 cm blanket; motif presets still error in the scanner): one verdict changed, three
numbers moved, six closing flags dropped.

| piece | before | after | |
|---|---|---|---|
| `vintage-beeton-clover-border` | will not block flat, Row 3 stretches 28.9 % | **blocks flat 4.1 %** (s 0.85, 17 pins) | improvement: Beeton printed it as a border |
| `earlier/ring_round` | blocks flat 0.0 % (18 pins round Rnd 3) | blocks flat 0.2 % (6 joins + 12 ring picots) | improvement (pins, nearly 6-fold); Rnd 3 cup no longer "closes" |
| blanket swatch / 30 cm blanket, V-stitch | blocks flat 0.6 % / 1.1 % | blocks flat 1.3 % / 2.0 % | neutral: Row 1's V loops now stand, the foundation keeps its chains |
| doyley trefoil, lady star, point medallion, cluster_fans, gap_flower | count rule "cup!" (closing) | "cup" (judged by length) | improvement: lace rounds, not closing; blocking verdicts unchanged |

covered_loops and the fan medallion are unchanged (sheet). Lab: `outline.py` mirrors N8c (no mid
rings, which the lab still does not model); no lab fixture has a standing chain space, so no reference
was regenerated and `blocking_refs --check` / `export_network --check` pass unchanged.

Sheet: `docs/feedback/2026-12-07-blocked-round7b.jpg` (left: blocked before; middle: reference now;
right: blocked now). What still looks wrong:

* **Clover border, blocked view.** The reference is now a fair picture of the border (V loops in Row 1,
  hairpin ch-7 loops in Row 4, clovers round their rings, picot loops in Row 7), and the verdict is
  right, but the blocked picture is still a tangle: 17 pins on the outline's boundary, natural size at
  the s 0.85 floor, the clover rows (tension-only chains, rings on slack stems) crumple between the
  pins and Row 5 crosses itself. A row piece's pins are not yet placed where a blocker would put them
  (the clover tips and the picots of Row 7); the ring-join rule above is for rounds only.
* **ring_round.** Rings sit at nearly equal radii, but each is turned a little against its join (the
  middle picot is not radial: the stem's foot and the join are at different angles), and stems still
  bow slightly at s 0.85.
* **Fan medallion** — see above; unchanged.

## 17. Round 7c (2026-12-07): stemless rings, crowded rings

**Chains after a stemless ring are the round's arc.** `midRingStalks` read the chains after any mid
ring's cover as the stalk back down. For a ring with no stem (hook-form tatting:
`sc in next st, ch 5, sl st in 5th ch from hook to form ring, (…) in ring just made, ch 2, sk 3 sts`)
there is nothing to come back down: the ring stands on its sc and the chains run along the round to
the next sc. They are now a stalk only when the ring has a stem. Clover border, ring_round and
covered_loops read as before (their rings have stems; covered loops are not mid rings).

Designer zone cases after the change:

| case | before | after |
|---|---|---|
| tatting rings mid-round (10 rings, ch 2 sk 3 over 40 tr) | Rnd 3 cup −61 % | Rnd 3 cup −45 % |
| … joined picot to picot (12 rings, ch 2 sk 1) | Rnd 4 cup −32 % | Rnd 4 flat, loops taut −12 % |

The first still cups, and that reading is kept: its course is 10 sc + 20 ch (≈ 53–58 mm) against a
≈ 105 mm circle. A ring attached at one point does not fill the edge (its covered width is ≈ 53 mm
over all 10 rings even if it lay along the edge, and it leans outward instead); the zone needs longer arcs
per repeat (designer's side). blockFlat calls it flat because nothing in the sim stops rings from swinging
outward and the arcs from riding up — see below.

**Crowded rings (flatness).** n ≥ 2 rings made in one round, each of R chains, are about
D = (R+2)/π cover-stitch widths across; their centres stand at the round's top radius + stem + D/2.
They fit side by side when the n-gon through their centres has sides ≥ D. More than tol over, the
round reads as a ruffle with "its n rings are crowded …" (field `rings` on the round). Tests on fixed
text: 6 rings on 18 sc (flat, not crowded) and a ring on every stitch of 18 sc (crowded, +30 %).

**Not done: ring contact in the sim.** blockFlat has no contact between neighbouring rings' covers
(the only contact term is fan order, §7.3), so it still says "blocks flat" for the crowded 18-ring
round and for the 10-ring tatting round. Adding it means a new pairwise energy and gradient in
blockflat.ts (cover-to-cover distance ≥ D at pin-out size s), its lab mirror and new network refs; it
was left for a later round.

Scan of 208 pieces (corpus, fixtures, doily/mandala/snowflake presets, blanket swatches and the 14
recipes; motif presets failed to load in the scan script, before and after alike): no verdict,
class or message changed.

## 18. Round 8 (2026-12-09): ring contact, rejoins, back tiers, edgings, notation 3.15

Sheet: `docs/feedback/2026-12-09-blocked-round8.jpg` (before = the round-8 start, after = now).

**Ring contact (N9).** Each ring made mid-round is a disc of diameter D = (R+2)/π × the mean width of
its counting cover stitches (sc width if none), centred on the mean of its chains and cover. Neighbouring
rings of a round (consecutive by first chain; a closed round with ≥ 3 rings wraps) carry a one-sided
penalty ½k·gap² for overlap, k = k_course · `ring_stiffness` (50) / mean D, its gradient shared over each
ring's particles (`ringPairs`, `ringEnergy`, `ringOverlaps`; lab `ring_pairs` …). Verdict reason
`rings`: rings still overlapping beyond fold_tol → will not block flat; otherwise, when most pairs of a
round touch and needed > t1 → firm pinning (> t2: will not block flat), "Rnd n's rings are crowded".
A ring on every stitch of 18 sc: blocks flat → firm pinning 17 %; six rings on 18 sc stay flat and apart.
Pins on one ring share an anchor (`ringPinAnchors`): the ring is carried out whole, not squeezed.

**ring_round.** Pinned at the picots the joins are worked into; a stitch worked into a picot has no shear
against the picot's neighbours; picots of a ring cover stand as triangles in the reference. 0.2 % → 0.0 %.

**Clover border.** The N27 rejoin springs (an unturned row starting back at the far end) stay slack but are
as long as the row below; the short slack springs had pulled the row ends together (the tangle).

**Fan medallion.** Twin pins: in the repeat branch, other local maxima of the mean radius within
`pin_twin` (2 %) of the largest are pinned too — not chain-loop tips (tension-only; that regressed the star
medallion) and not stitches on mid rings (pinned by their own rule). Both picots of each fan are now held.
The reference stays lopsided: Rnd 2 opens from the join without joining and Rnd 3's counting chain rises
from the last sc (pattern text, not the sim).

**Back tiers (N16).** In a layered piece (`roundLayers`), a step between consecutive stitches of a round
worked into two different chain spaces, passing ≥ FAN_ON_LOOP stitches of the round below that it does not
work, is tension-only and as long as that run (the yarn goes behind the petal). "Eight and sixteen":
will not block flat 22 % → blocks flat 3.7 %. Not layered pieces are untouched (granny octagon).

**Edgings (N8d, pins).** The last row of a row piece with nothing after it: a run of ≥ EDGE_FAN (5)
stitches in one stitch stands as a fan on an arc about it (radius max(h, L/π)), the next row above the fans.
Pins: one per run of that row standing in the upper half of its relief (≥ half a stitch high), at its
highest node — every scallop tip and every fringe loop. Filet "X cells" are the shear springs of solid
blocks drawn in the viewer; fringe loops stand at full length now that each is pinned.

**Notation 3.15.** `tag:"drop"` slst: zero height and width. `tag:"knot"` ch: course width `length`
(default `KNOT_LENGTH` 9 mm), its course springs tension-only; no anchor. `tag:"roll"` hdc: height
hdc at ≤ 2 wraps, tr at 8, linear between (`rollHeight`). Padding ring: the magic ring's centre wale also
carries half the bundle's thickness (sc width / 3 · √wraps, 10 wraps when unstated). Short rows: the
stitches a short row leaves stay on top (`held`) until a later row works them; from then each row stands on
its own anchors, so the rows step and the piece is taller in its middle. Rows worked into row ends only
(`part:"side"`) run down that side of the block, outside it. Flatness (minimal): knots add their length
to the round's course; rolls use `rollHeight`; a loop closed with a drop-loop join and covered in its
round is a petal off the course (`flatness/stitch315.ts`). The lab flatness mirror got the mid-ring rule
(non-mid first ring, mid-ring stitches and stalks off the course): ring_round Rnd 2 now flat in both.

**Still wrong.** side_edge (2 sc in each sc row end, about twice the edge) reads "blocks flat": the network
lets the full edge wave in the plane. Clover border top rows still crumple a little. White mat second tier,
picot-scallops pentagon, shell-tier star and graduated points (P6) not addressed. Spike stitch rounds
firm 14.2 % not addressed. The 3.15 network rules are not mirrored in the lab.

## 19. Round 8b (2026-12-10): side fullness, twin pins, padding rings, 3.15 in the lab

Sheet: `docs/feedback/2026-12-09-blocked-round8b.jpg` (before = round 8, a9eb8f2).

**Too full along a side.** A run of 3 or more stitches of one round all worked into row ends
(`part: "side"`, a 3.15 side row or a 3.9 border's side; `sideRuns`) is measured in the blocked state:
f = its course length / (the path through its row ends + a row height) − 1. In the plane an over-long
edge can only wave, which the springs allow without compression, so f is judged directly: above t1
firm pinning (`full`), above t2 will not block flat (`ruffle`), "Row n is x % too full along the side it is
worked on". side_edge (2 sc in each sc row end): blocks flat 2.8 % → will not block flat (+113 %); one sc a
row end blocks flat (1.1 %).

**Twin pins as a blocker places them.** A repeat's other local maximum is pinned when (a) it is as far
out — within `pin_twin` of the point or within `pin_point_band` of the repeat's relief, (b) the edge dips a
third of the way to the valley between them, (c) it is at least 2 sc widths from the point, and (d) the
edge has at most `TWIN_MAX_REPEATS` (24) repeats (with more, every repeat's point is already a pin).
"Eight and sixteen": 96 pins → 48 (one picot a repeat, as at the round-8 start). Picot-scallops doily: 5
pins → 15 (each picot of each scallop; no longer pulled into a pentagon at the edge, though the bare
ch-10 arches inside stay straight chords — tension-only chain). Fan medallion keeps both picots (8).

**Beeton rosette-11, 4.3 → 7.6 % in round 8.** Caused by round 8's twin pins: the picot of each repeat
(offset 4, 32.30 mm mean radius) sits within 1 % of the chain-loop tip (32.65 mm) and is now pinned with
it (22 pins). Rule (a)–(d) keeps that pair (a picot and a loop tip are both points a blocker pins); the
needed stretch stays 7.6 %, blocks flat.

**Padding ring.** The bundle's half-thickness is now added to each stitch's standing height (its feet on
the bundle), not to the ring's circumference: Rnd 1 of the Clark button is round again; the remaining
kink is the join, as before round 8.

**Short-row wedge.** The blocked band bends because the middle four columns have six rows and the sides
four: rows 4 and 5 step down two rows within one stitch at the short rows' ends, and course springs
cannot take that step, so the band curves (the top convex). The reference is stepped by the stitches'
own anchors; the bend is what the stitches say, not an embedding artefact.

**Spike stitch rounds, firm 14.2 %.** Kept (physical): Rnd 4 (`hdc, hdc 2 rnds below` × 16 over 32) and
Rnd 7 (48 over 48) have no increases. The blocked radii show Rnd 3 pressed (rest/2π 12.7 mm at r 11.0) and
Rnd 4 stretched (12.7 at 13.8); the count rule calls both within tolerance (+2 / −2 stitches), the
network's largest course strain is Rnd 4's 15 %.

**Lab.** The 3.15 network rules (drop, knot, roll, padding ring) and the outline's short rows and side
rows are mirrored (`crolab.network.knot_length / roll_height / padding_bulk`, `crolab.outline`); the
knot_lattice, roll_wheel, short_row_wedge and side_edge networks match TypeScript spring for spring.
drop_petals does not (225 pairs): the petal stitches in a loop closed on its own round resolve their
anchors differently in the two builders (pre-existing for closed loops in rounds, not a 3.15 rule).

**Not done.** P6: White mat second leaf tier smear and ring bunch, shell-tier star lumpy, graduated points
lying along the rim, star-16 inner rounds tangle, rosette-8 (11.8 %) and trefoil (11.7 %) firm pinning —
looked at, not changed.

## 20. Round 9 (2026-12-10): lab parity on drop-loop petals, repeats, loops filled along their chain, edging frames

Sheet: `docs/feedback/2026-12-10-blocked-round9.jpg` (each piece before = round 8b, 6f0549f | after).

**drop_petals: lab = app, spring for spring (fixed).** Round 8b left 115 lab-only, 110 app-only and 60
rest-length/slack differences. Two older gaps, both fixed at the root in the lab: (a) the lab's
`resolve_anchor_particles` lacked the round-7 TypeScript rule that a closed loop covered from its closing
slip stitch spreads its members from the last chain back (`crolab.network.closed_loops`, a port of
`closedLoops`); (b) the lab flatness (`crolab.flatness`, which sets course rest lengths through
`course_groups`) lacked the 3.15 rules: knot length in the course, roll / drop heights, and the drop-loop
petal (its cover off the course, its chains a stalk). Now 0 / 0 / 0; pinned by a fingerprint (count,
total rest length, slack count, index-weighted sum) in `blocked9.test.ts` and `lab/tests/test_n315.py`.

**Repeats of a round that opens with its repeat's own slip stitch (graduated points: fixed).**
`*sl st in 2nd ch of next ch-3 sp, ch 5, sc in 2nd ch from hook, dc, dc, tr* x11, fasten off`: the first
slip stitch is travel, so the outer round had 109 nodes, not a multiple of 11, and `repeatStructure` found
one repeat; pins fell to the smooth branch (44 pins round the rim, the points lying along it). The finder
now counts the round again with its leading slip stitches when the first count finds no repeat: 11
repeats, 11 pins at the point tips (5.4 → 3.0 %). Lab mirrored (`repeat_structure`, `_repeats_of`).

**N28: a loop filled along its chain packs onto it (star-16 tangle: fixed; shell-tier star: unchanged, 5.6 %).**
`15 sc in next ch-15 sp` lies along its chain (N18: no fan opens when stitches ≤ chains), but 15 sc are
36 mm on a 25 mm chain: the network kept full-width course springs, the round could not fit and waved in
the plane, crossing its neighbours (star-16 Rnd 6 and 9: blocked radius of Rnd 9 25.7 mm against a rest
circumference of 2π·36.3). The flatness rule already reads such a round as "stitches pushed together on
the chain". Now course springs and bends between consecutive stitches of a loop filled along its chain
(FAN_ON_LOOP ≤ stitches ≤ chains) take the room the loop gives their tops: the feet lie on the chain (Cb),
the tops stand a stitch height h out on the loop round's circle (rest perimeter C), so the course along the
tops has room Cb·(1 + 2πh/C); a fill wider than that (Ct > room) packs by room/Ct. Rounds the outline lays
out (polygon sides, borders) keep their layout (motif_leaf_square stays 3 %, was sent to firm 10.3 % before
that exclusion). Star-16: 4.3 → 4.2 %, no tangle (sheet). Lab mirrored; parity 0 differences on star-16,
wheel-10, quincunx and eight-sixteen.

A first version packed to the chain itself (× Cb/Ct). The full scan showed it over-packs tall fills, whose
tops stand well off the chain: wheel-10's last-round fans `(dc, tr, 3 dtr, tr, dc) in ch-7` went from blocks
flat 1.1 % to firm 10.3 % ("Rnd 4 stretches 10 %"), recipe quincunx (`6 dc in ch-6`) from 6 % to firm 17.4 %
("Rnd 4 stretches 17 %"). Leaving tall fills out altogether broke the other side: recipe eight-sixteen
(`4 dc in ch-5`, then dc in each) went to firm 18.7 % ("Rnd 14 is 19 % too full"). The room rule gives
wheel-10 1.6 %, quincunx 5.5 %, eight-sixteen 2.5 %.

**Fan medallion (improved, not fixed).** Two causes. (1) The text: Rnd 2's first loop rises from the join's
slip stitch (a stitch lower, on a 4-stitch base where the others have 5) and Rnd 3's counting chain stands
on the last sc. (2) The sim: at its natural size (s = 0.83) Rnd 3's fans are 5 % compressed between Rnd 2's
taut loops and Rnd 4's taut chains, and a compressed round buckles in the plane: a symmetric
re-transcription (sc first, loop last, joined; Rnd 3 started in the loop) still gives fan radii 11.3–13.2 mm
at natural size, and evens out only pinned 20 % larger (14.5–15.2). Not a slack or convergence artefact
(two-sided chains, gtol 1e-9 and no fan contact give the same spread). After N28 (Rnd 5's `3 sc in next
ch-3 sp` packs) the printed piece's fan radii spread 12.05–13.61 → 12.47–13.41 mm, Rnd 2's loops
7.48–9.20 → 7.92–9.00. In-plane buckling of slightly full rounds is the open item (the White mat's second
tier smear and centre bunch, s = 0.75, and the shell-tier star's lumpiness are the same).

**Rosette-8 and trefoil, firm 11.8 / 11.7 % (kept, physical).** Rosette-8 Rnd 1–3 are 8, 16, 24 UK dc
(US sc): 8 a round where a flat sc circle takes 6; trefoil Rnd 3 is `2 tr in each st` (36 → 72). The
flatness rule calls both Rnd 3 too full (+20 %, +39 %); the sim's firm pinning agrees.

**Picot scallops: bare arches straight (not fixed, physical).** The ch-6 and ch-10 arches carry the pins'
pull to the centre (strain 1–2 %, a pure tension structure, as a pinned web): a taut chain with no bending
stiffness is a straight chord. Curved arches would need either slack (pinned smaller than natural) or
chain bending stiffness, which the model does not have.

**White tidy squares read "ruffle" (the flatness rule, correct for the transcription; the sim misses it).**
The "ruffle" labels are the polygon rule's (Rnd 2 +12 % … Rnd 7 +43 %, "use (2 dc, ch 3, 2 dc)"). The
transcription matches the printed text ((3 dc, ch 3, 3 dc) corners, each side +6 a round), and with the
thread-10 dc (height/width 1.9, from the 12-a-round flat dc circle) a flat square grows 8·h = 15.2 widths a
round against 24 worked: the rule is right. The sim says "blocks flat 3.3 %" (one square) because the
excess goes into in-plane waves and pinwheel corners whose springs stay near rest (Rnd 7 course strain
−1.2 % while its blocked mean radius 40.8 mm holds a rest length of 2π·59.8, about 32 % more than a square
of that size): the per-spring course measure does not see in-plane waves. Not changed this round.

**Edging designer round 2.** (a) SimView's progress slider is labelled Rows for a piece worked in rows
(Rows and rounds for a mix). (b) Ring trim / clover rings: the cover of a row's mid ring (`10 sc in ring`)
was laid along the row (Row 3 2.5 times the band's length, the rings a line); the outline now gives covers
no room on the row and lays them round their ring, half a stitch out. The lab outline does not model row
mid rings at all (as before). (c) Mitred frames: the outline traces the corner groups of the top row down
the column they stack in (each into the ch-1 space below, the lowest into a stitch of row 1: the apex) and
lays the strip as the rectangle it makes — clockwise 90° at each corner, foundation inside, each corner
group on the mitre; the sewn ends stay as they fall. All four frames now pin as rectangles (scallop 4.1 %,
fan arches 2.6, filet 3.7, crab 2.2, all blocks flat). Lab mirrored (`_mitre_rows`). The crosswise presets
block flat (1.8, 2.7 %) but their fans are laid as straight teeth out of the band's edge, not as scallops:
the N8d edge-fan rule only applies to a piece's last row. Not changed.

**Scan (all 218 items: corpus, fixtures, presets, recipes, blanket swatches), 8b → round 9.** Verdicts
that moved by 2 points or more, or changed class:

| piece | 8b | round 9 |
|---|---|---|
| projects/vintage-priscilla-square-medallion-strip | blocks flat 2.8 % | blocks flat 6.5 % |
| preset doily point-rosette | blocks flat 5.4 % | blocks flat 3.0 % (graduated points: tip pins) |
| preset doily spiderweb | blocks flat 0.6 % | blocks flat 3.3 % |
| preset doily victorian-fans | blocks flat 0.2 % | blocks flat 3.2 % |
| recipe doily graded-rings | firm pinning 19.5 % | blocks flat 3.2 % |
| recipe mandala three-six-twelve | firm pinning 11.7 % | blocks flat 5.6 % |
| recipe doily ten-fifteen | firm pinning 11.3 % ("Rnd 5 too full") | will not block flat ("Rnd 7 folds over itself") |

Ten-fifteen is borderline: Rnd 7 is 15 closed ch-8 rings each filled with `(5 sc, picot, 5 sc)` on 4
stitches. Its rings already crossed in 8b (14 of 120 segment pairs at the pinned size; 24 with the first
N28); with Rnd 5 packed less (the room rule) the blocked size is a little smaller (s 0.860 → 0.833) and
42 of 120 cross, over the fold threshold. The flatness rule calls Rnd 7 flat "with its stitches pushed
together on the chain" (+133 % at full width). Left as the sim gives it.

Corpus batch 7: vintage-beeton-doyley-gap-wheel-28 firm pinning 13.3 % ("Rnd 2 is 13 % too full", the
same in 8b), vintage-priscilla-gap-shell-rosette-6 blocks flat 0 %, vintage-priscilla-pair-wheel-6 blocks
flat 0.2 %, vintage-priscilla-star-mesh-doily-5 blocks flat 4.9 % (8b 5.2).

**Corpus test time budget (star-mesh-doily-5, 7512 nodes).** Not a real overrun. Run alone,
its fast-tolerance sim takes 148 s wall and 145 s CPU (75 928 iterations, converged) against a
budget of 247.8 s. The 8b sim took 219 s CPU (96 338 iterations), so round 9 is faster here. The ~260 s
failures were wall time on a machine at load 10–13 on 4 cores. The corpus test now checks the solve's
CPU time (`SurveyRow.cpuMs`, from `process.cpuUsage`; the wall time where the runtime has no CPU
clock). The budget rule (60 s + 25 ms a node) is unchanged. Plate-doily-15: the sim takes 88 s wall alone
(budget 204 s). Its blockFlat in blocking.test takes 62–65 s CPU (8b 53 s) against that test's 120 s
wall timeout, which it exceeds only under heavy load.

## 21. Round 10 (2026-12-11): in-plane waves (N29), side fans, knots, mid-row rings, crosswise edgings

Sheet: `docs/feedback/2026-12-11-blocked-round10.jpg` (each piece before = round 9 | after).

**Round-9 regression disclosed: clover-rings.** Round 9 reported clover-rings at 2.3 %; that figure was
measured before the round-9 mitre edit. With it, `mitreRows` read Row 2's `(dc, ch 1, dc)` V stitches
as ten corners and the piece read "will not block flat 151 %". Three guards now apply to a mitre: at most
4 corners, each column 3 or more rows high, and the rows must grow by at least K stitches a row. With
them clover-rings is at 2.7 % (2.3 % before the ring-gap fix below). The same false mitre turned
crosswise-insertion into a sheared wad (25.7 %, will not block flat). It is now 1.6 %, blocks flat.

**N29: in-plane waves (item 1).** A round with more stitches than the room its pins give it does not
compress spring by spring. It waves in the plane with every spring at rest, so the per-spring
compression cannot see it. White's tidy square gains 6 dc a side each round, where a flat dc square needs
about 4, and it read "blocks flat 3.3 %".

The measure is the windowed sinuosity of the polygon through a round's stitches: over every window of a
sixteenth of the round (at least 3 stitches), the summed path over the summed chord. It is taken against
the same quantity in the reference embedding, so it is scale-free and the designed corners and
stitch-scale detail divide out. It is then divided by (1 + the round's course stretch), because a round
pinned taut into points winds more but is stretched by as much. It is reported for every solve
(`FlatBlockResult.wave` / `waveRound`, `naturalWave`). Lab mirrored (`wave_rounds`, `sinuosity` in
`crolab.blocking`).

Judged rounds: closed rounds (not rows, ring or loop rounds) of solid fabric (at most 10 % plain
chains), with 24 or more stitches, **and called too full (class ruffle) by the count rule**. The gate
is needed because no shape measure alone separates waves from the reshaping that pins give lace and
pointed rounds. Each candidate was scanned over the whole corpus:

- Raw isoperimetric ratio of the stitch polygon: true-flat pieces reached 40–60 % (centre rounds of
  wheels, star arms, lace rounds).
- Coarse isoperimetric ratio over groups of 4 stitches: the ridged sc square (flat) read 15 %, the
  tidy square 17 %.
- Windowed sinuosity, ungated, at tol 5 %: 35 verdicts moved, including true-flat wheel-24, star-16,
  point-star, leaf-rosette, three-six-twelve, ten-fifteen and star-mesh.

The measure therefore confirms and sizes what the count rule predicts; it never overrules a round the
count rule calls flat. Known gap: the lab's count rule has the circle rule only (issues F2), so for
polygon rounds the lab never gates in. No blocking ref has one; the tidy square is a TS-only test
(`spec/fixtures/extra/waves/tidy_square.cro`, `blocked10.test.ts`).

Verdict: a wave above `wave_tol` (0.05, a code default in both `blockingConfig` and `blocking_config`)
that exceeds the other needs, while those are within t2, is fullness to press out:

- above t1, **firm pinning**, reason `full`: "Blocks flat with firm pinning: Rnd 7 waves in the plane —
  its outline 27 % longer than its shape: it has more stitches than its room, pressed out by the pins";
- below t1, "Blocks flat. (Rnd N waves a little …)".

Waves alone never make "will not block flat". The "blocking verdict on the evidence" tests hold
White's tidy, trefoil-3, fringe-wheel-20 and the turned hexagon to blocking. A first version that
pinned the piece out until it stopped waving sent all four to "will not block flat" (tidy 23 %,
fringe wheel 30 %, turned hexagon 34 %, trefoil ruffling at s_max), against that evidence. A piece that
must stretch or cup beyond t2 keeps that verdict (the hyperbolic plane).

Every verdict that moves (228-piece scan, before = round 10 without N29):

| piece | before | after |
|---|---|---|
| projects/vintage-white-tidy-four-squares | blocks flat 0.8 % | firm pinning 27.4 % (Rnd 7 waves) |
| (one tidy square, new waves fixture) | (blocks flat 3.3 % in round 9) | firm pinning 13.7 % |
| vintage-priscilla-gap-shell-rosette-6 | blocks flat 0 % | firm pinning 55 % (Rnd 4) |
| vintage-irish-rosette-6 | blocks flat 1.3 % | firm pinning 32.3 % (Rnd 2) |
| vintage-white-fringe-wheel-20 | blocks flat 7.6 % | firm pinning 20.4 % (Rnd 5) |
| earlier/turned_hexagon | blocks flat 3.3 % | firm pinning 25.4 % (Rnd 4) |
| preset doily ruffle-rim | blocks flat 7.0 % | firm pinning 19.8 % (Rnd 8) |
| vintage-beeton-doyley-trefoil-3 | firm pinning 11.7 % | firm pinning 36.4 % (now named: Rnd 3 waves) |
| vintage-beeton-doyley-gap-wheel-28 | firm pinning 13.3 % | firm pinning 30.6 % (Rnd 2 waves) |

All have rounds the count rule calls ruffle. No piece whose count rule is flat moves, and no
"will not block flat" moves. (The edging fixes below also move clover-rings 2.3 → 2.7 % and ring-band
"will not block flat 1.8 %" → blocks flat 1.9 %.)

**Item 2: choosing the pinned size so no round is left compressed or waving.** Investigated; not
adopted. Removing `absorbs` changes nothing for the three pieces: their springs are within
`compression_tol` at the natural size, and the buckling is the wave the springs cannot see. Driving the
pin-out size by the ungated wave measure at tol 5 % (strain-corrected) helps all three:

| piece | natural size: s, wave | pinned out until it stops waving: s, wave, verdict |
|---|---|---|
| shell-tier star (preset tiered-star) | 0.815, 23 % | 0.974, 4.2 %, blocks flat 9.6 % (was 5.6 %) |
| White mat leaves | 0.746, 9.3 % | 0.935, 5.0 %, blocks flat 3.4 % (was 1.7 %) |
| Rundall fan medallion | 0.830, 5.2 % | 0.838, 4.0 %, blocks flat 1.1 % (was 0.7 %) |

But the same rule moves 35 pieces, most of them truly flat, and gated it pins out the evidence pieces
above into "will not block flat". With the count-rule gate none of the three is judged, because their
rounds are flat by count, and they keep round 9's natural-size view. Two earlier variants failed:

- Raw isoperimetric ratio at tol 10 %: the star went to "will not block flat 16.6 %", because pins pull
  its outer round into points, which a shape measure reads as waves (hence the strain correction).
- Unnormalised sinuosity: the star was still 14 % "wavy" at s_max.

**Crosswise edgings: fans on a side edge (item 3, N8e).** `edgeFans` now also finds fans on a chain
space and fans in a row that is not the last. A fan of 5 or more stitches into one stitch or space,
with nothing later worked into it except side joins, is drawn as a rounded scallop. It is shifted
whole so its end stitch sits a stitch from the neighbouring row stitch, and the nodes between fan
stitches (picots, chains) are interpolated. Two related fixes:

- The row offset x0 is averaged per anchor, not per pair. A fan's many stitches into one anchor had
  biased it, so crosswise-shell drifted sideways.
- crosswise-fan 1.8 → 1.6 %; crosswise-picot-mesh 2.7 % (13.6 % before the shift).

New refs: `edging_crosswise_fan`, `edging_crosswise_picot_mesh`.

**Rings made mid-row (item 5) in the lab.** The lab's `_build_layout` now has the TS mid-row ring
machinery: `mid_rings` (stem, circle, cover round the ring, back chains), the ring room in
`standing_gaps`, and the rewritten `space_row` (mid fans merged, `ring_at`, the arc count). New refs
`edging_ring_trim` and `edging_clover_rings` agree with TypeScript. Closed row loops (`onLoop`) are
still TS only.

**Ring band (edging round 4, §3.4): sheared and squashed (fixed).** In Row 2 (`ch 7, sl st in 6th ch
from hook to form ring, 10 sc in ring, ch 1, sk next 2 sts`) the ring gap was not found, because the
ring's covering sc count as stitches and the gap rule ran from stitch to stitch. Every ring then took
its stem, its 6 chains (w/π each) and its back chain along the row. The row was 286 mm against Row 1's
234 mm; Row 3 above it was pulled to one side and the rings squashed between the rows.

The gap now runs from row stitch to row stitch, skipping a ring's covers. What lies between is scaled to
the room of the skipped stitches when it is longer: the ring stands over that room and takes none of
the row beyond it. Ring band: will not block flat 1.8 % → blocks flat 1.9 %, rectangular, rings round.
ring-trim stays at 2.2 % with its end overhang gone. n9/ring_row_edging stays at 1.3 → 1.2 %. New ref
`edging_ring_band`; refreshed `edging_ring_trim` and `edging_clover_rings`.

**Knot stitches (edging round 3b).** A knot stitch is a non-counting `ch` with tag `knot` and length
13 mm. The row layout laid each knot along the row at its drawn-out length, giving long straight lines
lying back over the row below. Knots now join the standing-chain rule (N8c): between two stitches whose
legs in the row below are closer than the knots are long, the knots stand as a loop (`loopFrame`) from
one stitch to the other, and the next row starts above them. The pins then open the loops. Knots start
at their drawn-out length in the row coordinate (they had none, so some were left unplaced and filled in
later), and a stitch worked into a chain space measures its room from the middle of the space's chains
(knot gaps only). knot-shell-v: blocks flat 2.2 → 5.5 %. Lab mirrored.

**Crosswise frame (short-row wedge corners): not fixed.** Each corner is a short-row wedge (`dc in next
3 sts, leave rem sts unworked`, then a 3-stitch row). The row layout stacks rows straight and has no
turning: a wedge would need each row laid along a direction turned by the wedge angle, from the
difference in height across the band. Without that the piece is one long strip folded on itself:
will not block flat (sheet).

**Chain bending for bare arches (item 4): a note, not adopted.** The experiment made the BEND_COURSE
springs of bare chain-space chains (three chains of a space) two-sided, with k × KB, for KB 0.25–1.
Picot-scallops keeps its verdict (blocks flat 0.0 %), and the arches are slightly rounder at KB 0.5. A
bending spring pulls a chain toward straight, though, so it cannot curve a taut arch. The arch's curve
comes from slack, which the tension-only chain already has. Adopting it would change every network with
bare arches (refs, parity, scan) for a cosmetic gain.
