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
