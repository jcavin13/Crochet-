# Lab notes on the shared spec (physics.md v0.1, flatness.md, sim_config.json)

The lab simulator is the reference. Where `spec/physics.md` was ambiguous or, taken literally,
did not classify the canonical fixtures correctly, the lab made the decisions below. The
TypeScript sim must copy them so both sims build the same network. `crolab.network` has two
variants: `variant="spec"` is physics.md v0.1 to the letter (kept for comparison and tests), and
`variant="metric"` (the default, used for every result and `*.lab.json`) adds N1–N4.

## Clarifications (C), no change in substance

* **C1 — counts-as tops.** A turning-chain top with `countsAs: X` uses `h_X`, and `s_X`, for its
  wale, shear and wale-bend springs. Its course width is covered by N2.
* **C2 — magic-ring rest length.** `L = max(h_j, m*wbar/(2*pi))`. `wbar` is the mean width of the
  stitches the m ring nodes *count as* (`w_X` for a counts-as top). This is exactly flatness.md's
  `rho_1 = max(hbar_1, C_1/(2*pi))`.
* **C3 — "node anchor particle"** (shear) means an anchor particle that is a real node. That
  includes the chain a chain-space anchor resolves to. Virtual ring particles get no shear springs.
* **C4 — duplicates.** For a duplicate pair the largest k wins. On a tie, the first spring
  generated wins. Generation order: course (i ascending), wale, shear, bend_course, bend_wale
  (each by node ascending, then leg order, then a−1 before a+1).
* **C5 — particle order.** Node particles come first (index = node id), then one virtual
  particle per magic ring in increasing space id.
* **C6 — growth placement** (physics.md §4.1 made exact; `crolab/sim.py` docstring):
  * P0. A new ring particle goes at the centroid of the particles placed so far.
  * P1. Chain-ring chains go on a circle of circumference `N*w_ch` in the xy-plane.
  * P2. A node whose only anchor is a magic ring goes on the circle of radius `L_wale`, at angle
    `2*pi*(j-1)/m`.
  * P3. Any other anchored node goes at the mean of its anchors plus `L_wale*u`. `u` is the summed
    wale continuation `x_a - x_firstanchor(a)`. Fallbacks, in order: the radial direction from the
    centroid with its component along the anchor's course tangent removed; then `z x tangent`;
    then +x.
  * P4. An unanchored node continues from `x_{i-1}` along `x_{i-1} - x_{i-2}`.
  * **P4′ (new).** The chains of a chain space are re-placed on the circular arc of their rest
    length between the nodes either side of the loop. The arc lies in the plane of the chord and
    the outward direction. Outward is radial from the centroid of the piece before this round,
    with its component along the chord removed. If the chord is degenerate, `z x chord` is used.
  * P5. Runs of m ≥ 2 consecutive P3 nodes with identical anchors are spread along the anchor's
    course tangent by `(k-(m+1)/2)*wbar/2`.
  * **P7 (new).** Spines (N5) are placed after P5, before P4′: every node of a spine of this round
    goes to `x_base + s*u + t*v` from its reference layout (s, t), with
    `u = unit(x_base − centroid of the piece before this round)` (fallback +x) and
    `v = unit(z × u)` (fallback `unit(u × x)`). So a snowflake arm starts straight and radial, its
    return stitches on its chains and its picots as side stubs, instead of continuing the yarn's
    last direction (P4) or wherever P3 put the return stitches. Implemented in `crolab.sim` and
    `app/src/core/sim/solve.ts`; `spec/fixtures/extra/snowflake_fern.network.json` stores one
    placement (`placement`) that the app test reproduces within 1e-6.
  * P6. Perturbation `delta_i = perturb_eps * wbar_r * sin(2.399963*(i+1))` along +z, where
    `wbar_r` is the mean course width of round r.
  * Each round is relaxed with L-BFGS (gtol 1e-6) over all particles placed so far. A final
    L-BFGS run with gtol 1e-8 follows. The per-round metrics in `lab.json` are the round
    snapshots.

## Changes to the network (N), with reasons

The springs in physics.md §3 assume every stitch stands straight above its anchor in a
rectangular cell. That cannot hold in a disc, where an increase puts two stitches on one anchor
and every round is longer than the one below. Taken literally, the spec's shear and bend rest
lengths conflict with the flat state. Because the network has almost no stiffness against
isometric bending, that in-plane residual stress buckles the disc:

| fixture | spec variant | lab (metric) variant |
|---|---|---|
| flat_sc_circle | **cup**, A 0.55, W 0.49 | flat, A 0.003, W 0.07 |
| flat_dc_circle | **cup**, A 0.75, W 0.27 | flat, A 0.18, W 0.14 |
| simple_doily / chain_space_motif | **ruffle** (W 0.39 / 0.55) | flat |

**N1 — rest lengths of wale, shear, course and bend springs from the fabric's intrinsic
reference geometry ("prescribed metric").**

* *Courses.* Each node lies on one course. The chains of a chain ring form their own closed
  course. Every other node lies on its round's course, which is closed iff the round has
  `kind = "round"`. Node j contributes `c_j` to the course:
  * `w_X` for stitch-counting nodes;
  * `f_r*w_ch` for the chains of a chain space of its own round, where
    `f_r = clamp((2*pi*rho_r - sum of stitch widths)/(sum of chain widths), chain_slack_min, 1)`
    and `rho_r` comes from flatness.md (chains take up the length the round needs, within their
    compliance band);
  * `w_ch` for ring chains;
  * 0 for everything else (turning chains, slip stitches, picots).

  Each node also gets a course coordinate `u_j` in [0, 1): the centre of its contribution
  divided by the course length `C = sum of c`.
  `Cnode_j = C`, except for the chains of a round with arc rise (flatness.md):
  `Cnode_j = C + 2*pi*rise_r`.
* *Alignment.* Take each pair of courses (course of node i, course of its anchor). Set
  `sigma = -1` if the sum of `sign(a' - a)` over consecutive first anchors is negative, else +1.
  Then `v_i = u_i`, or `1 - u_i` when `sigma = -1`. Set `D = wrap(v_i - u_a)` (no wrap for open
  courses, in mm) and `Dbar = mean D over the pair's wale pairs`. The offset of i relative to any
  particle p of the lower course is `x = wrap(v_i - u_p - Dbar)`. Only *stitch-counting* nodes i
  get reference cells. Slip stitches and turning-chain chains keep the spec rules.
* *Cell.* With `Ct = Cnode_i`, `Cb = Cnode_p`, `dC = |Ct - Cb|` and height h:
  * if `dC ≈ 0`: `d = sqrt(h^2 + (x*C)^2)`;
  * otherwise: `rho_b = h*Cb/dC`, `rho_t = h*Ct/dC`, `alpha = dC/h`, and
    `d^2 = h^2 + 4*rho_t*rho_b*sin^2(alpha*x/2)`. This is the flat annular sector whose two arcs
    have the two course lengths, h apart.
  * Open courses use `d = sqrt(h^2 + x^2)` with x in mm.
* *Which springs use it.* The wale rest length is `cell(i, a, h_i)`. The shear rest length to
  `nb = a±1` is `cell(i, nb, h_i)`, provided nb is on a's course. Otherwise the spec formula
  applies. The magic-ring wale keeps C2. Every lean the stitches have (increase pairs, decreases,
  the spiral's steady drift) follows from u, so no special cases are needed.
* *Wale bend* (i → a → b): `sqrt((h_i + h_a)^2 + ((x_ia + x_ab)*sqrt(Cnode_i*Cnode_b))^2)`.
  Meridians are straight in the developed fabric. Open courses use mm.
* *Course and course bend.* When all nodes are on one closed solid (non-lace) course, the rest
  length is the chord of the arc (`Lc`, or `Lc1 + Lc2` for a bend) on a circle of radius
  `rho_g = C_r/(dC/drho)`. Here `dC/drho = (C_{r+1} - C_{r-1})/(hbar_{r+1} + hbar_r)` (central
  difference over rounds worked in the round, one-sided at the ends). For a round worked into a
  magic ring, and for a chain ring, `rho_g = C/(2*pi)`. If `|dC/drho| < 1e-9`, the spring is
  straight. This is what gives the bend springs real bending stiffness against cupping. A cone's
  rounds are 3D circles of radius `C/2*pi`, which is shorter than their geodesic radius, so the
  cone compresses the bend springs. The spec's straight rest length instead made every small
  round push outward.
* *Spiral jog.* A course spring or course bend from the last stitch of one round to a stitch of
  the next round has rest length `cell(next, last, h_next)`, applied when both nodes are
  stitch-counting and the second round is worked into the first.
* With N1 the flat sc circle's course+wale network is exactly realisable in the plane: its 2D
  energy is 1e-15.

**N2 — counts-as tops occupy the course like X.** The course width of a `countsAs: X` top is
`w_X`, not `w_ch`. This matches flatness.md as updated. With `w_ch`, every joined dc round was
1.3 mm short (−1.7 % in round 1) and the dc circle cupped.

**N3 — turning chains and slip stitches are not fabric columns.** Turning-chain chains other
than a counts-as top take part in no course-bend spring and are never a shear neighbour. Nodes
that are not stitch-counting (slip stitches) get no shear springs. The spec's rectangle rest
lengths for these columns were frustrated by up to ±30 %.

**N4 — chain-space chains are slack yarn.**
* Course and course-bend springs that touch a chain of a `chsp` are **tension-only**: the
  energy uses `max(0, |d| - L)`. `Network.slack` flags them.
* No shear springs go to a chain-space chain. A node anchored into a chain space has no shear
  springs on that anchor.
* Without N4, compressed loops buckled the whole motif.

**N5 — spines: chains with stitches worked back along them are doubled cords.** (Only constructs
that no canonical fixture contains are affected: every fixture network is unchanged, checked by
`export_network --check` and the app's parity test, which also asserts that no fixture has a spine.)
A snowflake arm, `ch 16, sl st in 4th ch from hook, sl st in next 3 ch, picot, picot, …`, was
modelled as a run of chains (course springs 1.68 mm, k 0.35) with a row of slip stitches lying on
it whose own course springs had the slip-stitch rest length (1.2 mm, k 1.0): the stiffer return row
was 29 % shorter than the chains it is worked into, tied to them by 0.48 mm wales, so the only way
to satisfy both was to curl — a radius of about 1.2 mm. Simple-star spines came out folded to 4 %
of their length; that, plus P4 sending the chains off along the course, was the "tangled blob" of
the user report (2026-11-27).

* *Definitions* (`crolab/spine.py`, `app/src/core/sim/spine.ts`, identical): a *free chain* is a
  `ch` that is not a turning chain, not a counts-as top and not a chain of any space. A *return
  stitch* of chain c is a later node of the same round with a `{node: c}` leg. A *spine* is a
  maximal run of consecutive free chains of one round with at least one return stitch; its *stem*
  runs to the last chain with a return stitch, the chains after it (skipped at the hook end) are
  the *tip loop*, its *picots* are the picots among / straight after the return stitches, its
  *base* is the node before the first chain.
* *Reference layout* (s outward along the stem from the base, t sideways): stem chains on the s
  axis at the cumulative course rest lengths; the tip loop and its closing return stitch on a circle
  of the loop's circumference through the last stem chain, on the outer side; return stitches at
  (s of their chain, h_i) — on their chain, at the wale height, which is 0.48 mm for a slip stitch
  (the return row lies on the chains; an sc row is a real 2.3 mm strip); the k-th picot of a run at
  ±50° (alternating, + first) from +s, ±60° straight after the tip (trefoil), reach n_p·w_ch/2 —
  the angles `blockedShape()` assumes.
* *Springs*: every spring between two nodes of one spine takes its rest length from the layout
  (course, wale, shear, bends: so the cord is unstrained when straight), and course-bend springs
  whose three nodes are all stem chains or all return stitches get stiffness `k_course·min(s)`
  instead of `k_bend` (a doubled cord resists bending). No spring is added or removed; slack flags
  are unchanged (spine chains are not chain-space chains).
* Result (fast tolerances, free relaxation): stem end-to-end distance / rest length, worst spine
  per preset, before → after: simple star 0.04 → 1.00, fern 0.92 → 1.00, trefoil 0.93 → 0.92,
  double-pointed 0.46 → 0.99, tiny 0.87 → 1.00, bold star 0.76 → 0.92.

**N6 — pointed loops are starched open loops.** (Like N5, only constructs no canonical fixture or
corpus pattern contains: the app's parity test asserts no fixture has one, the corpus test that no
corpus pattern has one; `spec/fixtures/extra/snowflake_lacy` pins the rule, lab vs app.)
The "Lacy hexagon" arm, `(sc, ch 10, ch-4 picot, ch 10, sc) in next sp`, is not a spine (nothing is
worked back along it): its chains are two chain spaces, tension-only (N4), so before blocking the
loop lay anywhere and folded sideways.
* *Definition* (`find_pointed_loops` / `findPointedLoops`, identical; the chart's "pointed loop"):
  a chain space of ≥ 4 chains (`POINTED_LOOP_MIN`), straight away one or more picots, straight away
  a second chain space of ≥ 4 chains of the same round; nothing is worked into either space or any
  of their chains (no member, no `{node}` leg, no turning chain); `base` = the node before the first
  run, `close` = the node after the second, both in the round and not chains.
* *Layout* (s outward from `base`, t towards `close`): feet `base` (0, 0) and `close` (0, d),
  d = (w_base + w_close)/2; the path base → chains → picots → chains → close (course rest lengths,
  total S) folded into the isosceles triangle with legs S/2: a node at path length l ≤ S/2 lies at
  (l/(S/2))·(H, d/2), beyond it at ((S−l)/(S/2))·(H, −d/2) + (0, d), H = √((S/2)² − (d/2)²).
* *Springs*: every spring between two nodes of one loop's set {base, chains, picots, close} takes
  its rest length from the layout and is two-sided (not tension-only); course bends among them get
  k_course·min(s). No spring is added or removed.

**N7 — the seam slip stitch of an arm's space.** A chain space that carries an arm (a member is the
base of a spine, N5, or of a pointed loop, N6 — `arm_bases`) and whose first member is a slip stitch
with only slip stitches before it in its round (`sl st in next ch-2 sp, ch 1, (sc, <arm>, sc) in same
sp`): the slip stitch takes no share of the chains — the other members are distributed by the usual
rule as if it were not there — and it attaches to the chain of the first of them. Before, the first
arm of every snowflake sat off-centre in its loop (its sc on chains 5 and 7 of a ch-8 loop, the
others' on 3 and 6) and blocked differently from the other arms. In real crochet the stitches worked
into a space slide along it, so the arm sits where it sits in every repeat; the yarn from the slip
stitch to the first sc (the `ch 1`) is then stretched in the model — the blocking report leaves a
round's travel stitches (leading slip stitches, turning chains: not fabric, N3) out of its stretch
figures. Restricted to arm spaces here; N34 (2026-12-22) extends it to every loop a round starts
in.

* **P8 (new, after P7, before P4′).** Every pointed loop of the round whose `base` and `close` are
  placed is laid out like a spine: x = x_base + s·u + σ·t·v with u, v as in P7 and σ = −1 when
  (x_close − x_base)·v < 0, else +1. P4′ skips the loop's two chain spaces.
  `spec/fixtures/extra/snowflake_lacy.network.json` stores one placement the app test reproduces.

**N8–N10 — rows, borders and polygons have a planar reference layout.** (Only constructs that no
canonical fixture, snowflake reference or corpus doily contains: rows, rounds worked round rows,
anchors with `part`, and runs of polygon rounds. `crolab/outline.py`, `app/src/core/sim/outline.ts`,
identical; `spec/fixtures/extra/blanket_border` pins them, network + placement + metrics + regions,
lab vs app; both test suites assert that no other reference has an outline layout.)
N1's cells assume rounds round a centre. A blanket has none: before N8 the foundation chain had
course length 0, so Row 1's wales fanned out to 28.8 mm (a 9-dc row: 12.35 mm in the middle), the
rows grew in the xz-plane, and the round-centroid axis lay in the fabric, so every rectangle
classified as "cup" (A 2.4); a border round took a `part: "side"` anchor for the stitch's top and
was grown as a ring round the centroid, so it crumpled and read "tends to cup".
For these pieces every node gets a reference position Q (a flat layout, like the spine layouts of
N5) and the network takes its rest lengths from it:

* *Course contributions c*: stitch-counting nodes `w_X`; chains of a chain space of their own round
  `chain_nominal·w_ch` — except in rows, where a chain space sits over the stitches it skips and each
  of its chains takes the row's mean stitch width (the blanket library's convention for moss / mesh).
* *N8 rows* (round 0 a foundation, round 1.. rows): the *foundation span* (the chains under Row 1, as
  in `perimeterTargets`) is one straight course stretched to Row 1's length (`c = C_1/n_span`; its
  course springs `(c_a+c_b)/2`, bends `c_a/2 + c_b + c_c/2`), y = 0. Each row is a straight course:
  `x = x0_r + f_r·s` (s = own course coordinate, f_r = f_{r−1}·σ, σ as in N1 from the first anchors,
  x0_r = mean over the row's wale pairs of x_p − f_r·s_i), `y = base_r + h_i` (base_r = Σ mean
  heights of the rows below; chain-space chains at the row's mean height). A *turning-chain column*
  (a run of turning chains between two laid-out nodes, the second in the same or the next round) is
  straight: its chains lie evenly between them and its course springs are scaled by
  |Q_b − Q_a| / (summed width rest lengths) — a dc row's `ch 3` no longer bulges.
* *N9 border rounds* (rounds with a corner list, `crolab/borders.py` = `borderLists`): the reference
  curve of round k is the **mitred** outward offset of round k−1's (round 1: the body rectangle) by
  the round's mean height — a flat n-gon grows 2·n·h·tan(π/n) per round (8h for a rectangle), which
  is what flat granny squares do and what the blanket studio's polygon check assumes (a rounded
  offset, 2πh, would call every flat granny square 27 % over at its corners). The corner entries
  (shares on the previous curve) are matched to its vertices (same cyclic order, either direction).
  Each *corner group* (the stitches worked into a corner entry; for a group with a chain space inside
  it — the next round's corner — its core centred on that space, no longer than its section: a
  granny corner's 3-dc halves lie along the sides) is mapped by its own course coordinate onto its
  *corner section* = the corner entry's share projected outward + the vertex's fan 2·h·tan(θ/2); the
  stitches between two corners onto the straight section between the corner sections. Q = that
  point of the curve + (h_i − mean h) along the edge normal. So a side with the right number of
  stitches and corners with the right increases lie exactly in the reference; too many stitches are
  squeezed (the edge waves), too few stretched (it puckers), missing corner increases stretch the
  corner (it cups). *Cumulative compliance*: stitches give a little along the course — per side and
  per corner, the natural excess A = Σ (own − section) accumulates over the rounds, up to
  B = tol·Σ own (tol = `flatness.tol`, the edge-fit band) is absorbed, and a round's course springs
  take its section plus the growth of the residual R = sign(A)·max(0, |A| − B) (factor clamped to
  [0.5, 2]). A *joining slip stitch* lies on the stitch it joins, its height towards the stitch
  before it (no cells: not stitch-counting).
* *N10 polygons from the centre* (`polygonRuns` / `polygon_runs`): the piece must be what the shared
  corner detector (`app/src/core/flatness/corners.ts` `detectPolygon`, spec/flatness.md v0.2; ported
  to `crolab/outline.py` `detect_polygon`) calls a polygon. From its first cornered round (moved past
  any round whose stitches differ in height by more than 1.5×: a circle-to-square's squaring round
  makes corners from height, not increases), every following round with the n corner groups is a
  polygon round — a round the detector finds no corner groups in (2-stitch corners: an octagon's
  alternate rounds) carries the corners of the round below by the notation's rule (its corner
  group's inner chain space, else its middle stitch); at least 2 such rounds. They get N9's mapping;
  the round below the run is a regular n-gon of its own course length, its corner entries' centres
  at the vertices (its course springs follow the n-gon's chords, its magic-ring spokes the n-gon's
  centre). Detected in the corpus: the granny square and the hexagon motif. The generated mitred
  square ends with a 2-sc-corner round, which the unguided detector does not call a polygon: it
  keeps N1 unless it declares its shape (below).
  *Declared shape* (notation.md 3.11, spec/flatness.md v0.3 "Declared shape"): when the graph has
  `graph.shape` (n ≥ 3), `detect_polygon` runs the guided detector (`guided_polygon`, a line-for-line
  port of corners.ts `guidedPolygon`; `problem` texts are not ported). In a declared piece a round
  without its n guided corners does not fall back to the unguided `corner_groups`: it carries the
  corners of the round below, so the plain rounds of an alternate-round octagon keep the corner
  positions. Undeclared graphs (every canonical fixture, the corpus) are laid out exactly as
  before. References: `spec/fixtures/extra/granny_square_3` (3-round granny square),
  `mitred_square` (2-sc corners in Rnd 6), `granny_octagon` (plain rounds 3–4); their
  network.json pins the layout lab vs app and `tests/test_outline.py` / `guided.test.ts` assert
  the same corner table. `mitred_square`'s region report shows a slight body curl (~0.155 against
  0.15; `fixtures.REGIONS_KNOWN`), as every 6–8-round sc mitred square does here with or without
  the declaration; its overall class is flat.
* *N1 chain fraction*: rows and border rounds are left out of N1's circle-rule chain fraction in
  both sims (core/flatness now reports rho = 0 for border rounds; the lab's flatness mirror has no
  border rule).
* *Rest lengths*: every wale, shear and wale-bend spring from a stitch-counting node with Q to a
  particle with Q: |Q_i − Q_p|; a course or course-bend spring within an outline round (not slack):
  |Q_b − Q_a| × (own length × compliance) / (reference path length) — the reference chord, corner
  bend and height steps included; between two counting nodes of different courses (a jog): the
  layout distance. Every other spring keeps N1–N7.
* *P9 placement* (after P2–P4 would have run, replacing them for these nodes; P5 and P4′ skip them):
  a node of the foundation, a row or an outline round with Q goes to c + e1·(Q_x − q_x) + e2·(Q_y −
  q_y), (e1, e2) the orthonormal frame of the least-squares affine fit reference → positions over
  every placed node with Q (c, q their centroids) when those references span a plane, else relative
  to its base (first anchor particle with Q, else the nearest earlier placed node with Q); collinear
  references (the foundation alone): e1 along the fitted line, e2 = unit(z × e1). Rows therefore
  grow flat in the xy-plane, border rounds along the perimeter, outward, with their corners fanned.
* Results: plain sc / dc / moss / granny-stripe / ripple swatches: exactly realisable flat
  references, relaxed flat ("flat", PCA axis), corner distances within 5 % of the reference. Border
  sweep (dc and sc rows, 9 rules from −47 % to +58 %): the sim's per-side verdict equals the edge-fit
  check on every rule (outline.test.ts). Polygons on N1 vs on the polygon reference (fast
  tolerances, 22 cm blanket-studio motifs; A/W): solid square cup 0.78/0.50 → flat 0.08/0.04,
  octagon cup 0.56/0.28 → flat 0.15/0.13, granny
  square flat → flat (0.01/0.03), every side and corner of them flat. The hexagon (ruffle on N1)
  has a frustration-free reference but settles in a shallow fold at 22 cm (cup 0.37 at energy ≈ 0:
  a near-isometric mode of this bending-free network, not a count error; flat at 30 cm). A
  circle-to-square still cups (0.37; 0.69 on N1): its squaring round sits between the N1 circle
  below and the n-gon above, which this layout does not reconcile.

**N17 — leaves: a spine worked on both sides is a strip of fabric on both sides of its midrib.**
(Only patterns with *leaves*: every network without one is byte-identical, checked by hashing the
network of every pattern in `data/corpus/**` and `spec/fixtures/**`; `spec/fixtures/extra/blocking/
vintage_cone_star_7` and `vintage_mat_leaves_8` pin the rule, full spring lists, lab vs app.)
A leaf (`ch 11, sc in 2nd ch from hook, hdc, dc × 8` then, in the next round, `dc in other side of
next 8 ch, …, sl st in other side of next ch, sc in next 10 sts`) was measured by N1 as if all its
nodes lay on round circles: its stem chains and return stitches took their widths of the round's
circumference, and a stitch on the other side of a chain or on a return stitch got the cell between
two circles — wale rest lengths of 1–4.3× the stitch height (Kerzman leaf rosette up to 4.15, point
star 4.27), shears to match. Blocked, those wales were slack and the leaves tangled.

* *Definitions* (`find_leaves` / `findLeaves`, identical; the network side of physics.md §7 E4b). A
  *leaf* is a spine (N5) some node of a later round works into on the other side of a stem or tip
  chain (`{node, part: "base"}`, notation.md §3.13). A *leaf stitch* of it is a node of a later round
  whose legs (at least one, none into a space) all go into that leaf: the other side of a stem or tip
  chain, a return stitch (any loop), or its base (a plain leg). A *leaf leg* is any such leg of a
  later-round node, and also a plain leg into a stitch of the leaf's round worked into its base (a
  spiral round closing on it).
* *Layout* (the N5 frame, base at the origin): a leaf stitch stands its height h out from its anchors
  along their outward normals — the other side of a stem chain (0, −1), a tip chain away from the
  last stem chain ((s − s_q, t)/|·|, (1, 0) when that is 0), a return stitch (0, sgn t), the base
  (0, −1) — at the mean over its legs; a run of consecutive nodes of one round on the same anchors is
  fanned, the j-th of m turned by (j − (m − 1)/2)·Δ, Δ = min(w/h, π/m). So the second side mirrors the
  first (return stitches stand at (s, h_i), N5), stitches worked back down the first side stand on
  top of it (s, t_ret + h), and the leaf is a strip on both sides of the midrib. These are exactly
  E4b's positions in the leaf frame (base excepted, E4b uses where the base is drawn), so the
  reference embedding leaves the springs inside a leaf unstrained (shears to a neighbour off the
  layout, e.g. the stitch closing a leaf, are not).
* *Springs*: every spring between two nodes of one leaf (spine, base, leaf stitches) takes its rest
  length from the layout — wale h (one leg), shear √(h² + pitch²) to the next chain or stitch along
  the leaf, course between leaf stitches the chain pitch (a second side worked "in each ch" is
  as long as the chain, like the return row, not its stitches' widths), course bends straight; course
  bends whose three nodes are leaf stitches of the leaf get k_course·min(s) (like the return row, N5).
  A wale along any other leaf leg is h_i; a shear of such a leg to a neighbour off the layout is the
  rectangle √(h_i² + L_course(a, a±1)²) (physics.md §3). No spring is added or removed; slack flags
  are unchanged.
* *Course coordinate*: a leaf's own nodes (stem, tip, return stitches, picots: its N5 layout) take no
  length of their round's course (c_j = 0 in N1): they stand out radially from their base, so the
  round's circle is its other stitches only, as E4b (a) draws it. Without this the stitches the round
  makes between its leaves, and every wale onto them, got cells as if a whole leaf's length of circle
  lay between neighbours (point star Rnd 4 onto Rnd 3: 2.5 h; Kerzman Rnd 4 onto Rnd 3's spaces
  1.6 h).
* Result (TypeScript blocking, one machine; verdicts unchanged, no threshold moved): Kerzman leaf
  rosette needed 9.2 % → 6.4 %, s 0.87 → 0.98, worst judged crossing 12.1 % (Rnd 7) → 2.5 % (Rnd 5);
  cone star 1.1 % at s 0.85 (the minimum) → 0.7 % at its natural 0.88, no crossings; point star 1.5 %
  at 0.85 → 0.8 % at its natural 0.97, 13.5 % → 8.4 % (Rnd 5); white mat 1.2 % at 0.85 (unchanged
  numbers, leaves now radiate); pointed_leaves 5.7 % → 1.4 %, 14.7 % → 2.9 %. Largest wale L/h into
  a leaf: 4.27 → 1.00.
* *The point* (tip rule, 2026-12-05; `_lean_tip` / `leanTip` in the spine finder, identical). A leaf
  whose tip loop closes on its first return stitch r (worked into the last stem chain q), with no
  picots and nothing worked into its tip chains: r and the leaf stitches on q's other side lean in
  round the point by φ, cos φ = min(1, W/2h_r), W the tip chains' total width — r at
  (s_q + h_r sin φ, h_r cos φ) in the spine layout (so the N5 springs round the point take it too),
  normals (sin φ, ∓cos φ) for legs into q's other side and into r (the layout above; E4b uses the
  same), the tip chains on the segment q → r spaced by their rest lengths. `Spine.lean` = (r, sin φ,
  cos φ). Before, both sides stood square at (s_q, ±h) and the chain joining their tops across the
  point (Rnds 4 and 6 of the 1888 mat: `ch 1`, 1.7 mm) was pulled to 2h ≈ 9 mm: the leaves came out
  blunt and held the mat out (φ = 79° on thread 10). Only the mat's 16 leaves lean in the corpus (the
  cone star's, point star's and Kerzman's tips are worked into or carry picots); every other
  network is unchanged (hashes, `docs/blocking_research.md` §11).

**N18 — a fan on a chain loop stands on its chain.** (2026-12-05.) A counting stitch with a leg
into a chain of a chain space (`dc in 3rd ch of next ch-5`, or `in next sp`, which the network
anchors on a chain of it) takes wale rest length h along that leg, not N1's cell between the course
circles, when at least `FAN_ON_LOOP` = 3 counting stitches are worked into that space (a fan or
shell on a loop). N1 gave a fan's stitches the cell to wherever their chain lies on the loop's
circle: wale L/h 1.0–2.3 on the point star's Rnd 5 shells (7 dc on a ch-5), 1.1–3.4 on the picot
rosette's Rnd 4 (12 dc on a ch-11), 1.0–1.45 on rosette-8's fans. The threshold is from data: with
every stitch in a space (threshold 1 or 2: the `(sc, ch 3, sc) in next sp` pairs of the generated
snowflakes included) the snowflake suite's template fit fell from ≥ 64/80 to 58/80 (arms shorter
than the template); with 3 it is unchanged. The loop's chains stay tension-only (N4); no spring is
added or removed. Networks changed: every pattern with such a fan (list in
`docs/blocking_research.md` §11; of the reference fixtures only `vintage_cone_star_7`); the shears
onto those chains are unchanged (a fan-shear rule was tried and dropped, §11).

**N19 — a leg into the gap between two stitches hangs on both.** (2026-12-05.) An anchor
`{node: a, between: b}` (notation.md 3.13 "between two stitches") resolves to the two particles a and
b (before: a alone, half a stitch off): the stitch stands midway between their tops, with a wale and
reference cell to each, like the two legs of a decrease. Networks changed: the Clark coaster doily,
the Irish doily, gap_flower (the corpus' only `between` legs).

**N20 — a scallop on a chain loop is a strip of fabric (an annular sector).** (2026-12-05, round 5.)
For a chain space (not in a row: rows keep their N8 outline) with M ≥ `FAN_SECTOR_MIN` = 5 counting
stitches worked into the space itself (a granny's `3 dc in next ch-1 sp` is a block of its mesh: with
3 the bordered granny 2x2 relaxed curling in the lab record) (`in next sp`; `dc in each ch` is not a fan), more stitches than the
space has chains (a loop filled stitch for chain, `15 dc in next ch-15 sp`, lies along its chain as
a foundation does: N18 only) and no chain between them (a shell with a chain at its middle,
`(3 dc, ch 3, 3 dc) in next sp`, opens round a corner, its halves apart): the fan is drawn as an
annular sector, its chains on the inner arc (Cb = Σ w of the chains) and its tops on the outer arc
(Ct = Σ w_eff of the stitches), each spread by its width in working order (fractions
x_top(i), x_bot(c)); opening angle α = min((Ct − Cb)/h, π), inner radius r_b = Cb/α, outer
r_t = r_b + h. (a) Every fan stitch shears onto the chains either side of its own leg chain a
(a ± 1, same loop) with rest length √(h² + 4·r_t·r_b·sin²(α·(x_top − x_bot)/2)) (h·x·Ct when
Ct ≈ Cb) and stiffness k_shear·s_wale, instead of N4's slack-loop skip — the fan's order along its
loop is held, so it cannot swing over its neighbour. (b) Packing f = min(1, r_t·α/Ct) (the outer arc
over the stitches' widths, < 1 when α hits π): course and course-bend springs whose ends lie in one
fan take f × their rest length (the arc Σ Lc·f, or for a bend the chord 2·r_t·sin(min(arc/2r_t, π/2))).
(c) A counting stitch worked into a packed fan stitch (f < 1) takes wale h on that leg and shears
against its neighbours with √(h² + (Lc·max f)²). The loop chains stay tension-only. Networks changed:
every pattern with such a fan (28 corpus/fixture patterns: rosette-8, picot rosette, petal rosette,
trefoil, the star medallion, antimacassar circle, …; of the reference fixtures `vintage_rosette_8`
and `vintage_petal_rosette_6`); granny squares and projects, shells with a middle chain, every row
piece and every 1:1 filled loop are unchanged (`docs/blocking_research.md` §13).

**N21 — an arm and its branches are one tree.** (2026-12-05, round 5.) `spineTrees` /
`spine_trees`: a spine whose base lies on an earlier spine, and whose root's return row goes on after
the branch, is a branch of that root's tree; every spine of a tree is laid out in the root's frame, a
branch leaving its base at ±`BRANCH_ANGLE` (50°), the j-th branch of a root +50° for even j, −50° for
odd, off the spine the work comes back to. Network: (a) every spring between two nodes of one tree
takes its rest length from the tree layout (N5 per tree, not per spine: a branch's springs to its
arm used to come from two unrelated frames); (b) the return row of a spine with branches runs on
past them — a course spring between consecutive return stitches the branches separate, length from
the tree layout, k = k_course·min s_course; (c) the spines of a branched tree in a closed round are
*standing* (course coordinate 0 in `courseGroups`, as N17's leaves): the closing sc of
`(sc, <arm>, sc) in same sp` is the opening sc's neighbour on the round, not a whole arm's length
round it (it was given 51° of the round, which turned every arm into a pinwheel). Unbranched arms
keep their old course coordinate: making them standing moved the generated snowflakes' template fit
from ≥ 64/80 to 61/80. Embedding E4 draws a branch in its root's frame. Networks changed: the
branched snowflakes (generated "Branched arms", "Framed star", `branched_snowflake.cro`).

**N5 addendum — a counting turning chain among return stitches.** (2026-12-05.) `ch 6, dc in 4th ch
from hook (skipped ch count as dc, sp)` (corner-to-corner) makes the counting top a return stitch on
the same chain as the first dc; the spine layout put both on one spot (four zero-length course
springs in `c2c_square_5`, and the lab's divide-by-zero warnings). It now stands one course step
(Lc) further out along the stem, towards the hook end — the column beside the first stitch.

**N22 — side-by-side fans share their round.** (2026-12-05, round 6.) A fan (N20) is *side by side*
when the counting stitch just before its first or just after its last (walking past non-counting,
non-chain nodes) belongs to another fan. Such a fan cannot open by (Ct − Cb)/h alone: its neighbours
take the room. (a) Its opening angle is capped at its share of the round plus the turn its end
stitch can make against its neighbour's: α ≤ min(π, 2π·Ct/W + 2·asin(min(1, w_j/(2h)))), W the
summed widths of the round's counting stitches, w_j the width of the stitch at the joint (the
loop's first chain's neighbour); the cap enters the packing f, the fan cells and N20's course
block. (b) A counting stitch worked alone (one per place) into a packed fan stitch (f < 1) inherits
the packing: course and course-bend springs between two such stitches (and every node between
them) take × max(f_lo, f_hi). Rejected first (`docs/blocking_research.md` §14): no packing for
side-by-side fans (A: the medallion pinned at s 1.01 against a natural 0.73; rosette-8 18 %), an
arbitrary allowance of 0.5 or 1 rad (B: rosette-8 16 % or "will not" at 31 %), and (b) alone
(C: the medallion "Rnd 10 stretches 12 %"). Networks changed: the 16 fan patterns of the corpus with
side-by-side fans (rosette-8, trefoil, the medallion, antimacassar, point star, …) and the fixtures
`vintage_rosette_8`, `vintage_petal_rosette_6`, `gap_flower`, `layered_flower`, `slip_loops`.

**N22 addendum — the neighbour scan stays in the fan's round.** (2026-12-08, audit 2 §2.4 item 1.)
The walk past non-counting nodes to the counting stitch just before a fan's first stitch or after
its last stopped only at the ends of the node list, so at the first or last fan of a round it could
step into the round below or above and call a fan of that round a side-by-side neighbour. It now
stops at the fan's own round (`network.ts` / `network.py`: a stitch of another round ends the scan,
no neighbour on that side). No fixture or reference network changed (blocking_refs and
export_network checks unchanged); a test that builds a fan next to a round boundary passes on old
and new code, so the case is fixed by reading, not shown by a failing test.

**N23 — corner-to-corner tiles.** (2026-12-05, round 6.) `c2cTilesSim` / `c2c_tiles` read the tiles
of a piece worked in rows of `ch 6, dc in 4th ch from hook (skipped ch count as dc, sp), dc in next
2 ch` (a tile on its own chains) and `sl st in next ch-3 sp, ch 3 (counts as dc, sp), 3 dc in same
sp` (a tile worked onto a tile of the row below), as the chart does; `c2cPlan` / `c2c_plan` put them
on a grid: the first tile at (0, 0), row-of-tiles k standing its posts along a = (0, 1) (even k) or
(1, 0) (odd k), each worked tile one cell along a from the tile it is worked onto, a tile on its own
chains at the free diagonal neighbour of its row's nearest worked tile; cell c = (3·w_dc + h_dc)/2
— increase, straight-side (`sl st in next 3 sts` or `sk next ch-3 sp`) and decrease rows, squares
and rectangles. Network: (a) a space made only of turning chains, in a C2C piece, is entered from its
top (the counting chain, where the next row arrives): its members spread from the last chain down,
not from the first up — they had stood the posts upside down; (b) every post of a tile (its counting
turning chain and its 3 dc) has wale h on its base and shears onto the base chains either side of
its own with the trapezoid's rest lengths √(h² + (x_top − x_bot)²) (tops spread by their widths, the
base by the chains'); (c) the turning chain of a tile is a post: its course and bend springs are not
tension-only, its bends take k_course·min s_course. Embedding E5c (physics.md §7.1): the tiles' nodes
at their cells (posts across the cell, turning chains up the first post, a tile's own chains under
the posts worked into them), the rest by the harmonic fill. `c2c_square_5` went from a crossing
tangle (17 % in a row) to a grid of tiles; the rectangles block flat. Only C2C pieces change.
(d) *Borders* (2026-12-22, lace audit cycle 1). One round after the rows and there had been no tiles: the
piece was laid out as straight rows (N8a) and read "will not block flat" (`c2c-square` 138 %). The tiles
are now read in the leading rows, if only rounds follow. `c2cBorder` / `_c2c_border` lays those rounds
round the grid's rectangle with N9's `outlineRound`; the compiler's corner entries are the ends of the
last and the first tile, one tile apart, so the corners are the places nearest the four vertices: one
taking two or more stitches within 1.5 cells, else the nearest of all. A corner tile worked into its row
end or ch-3 sp is shared by both its sides (± c), a corner stitch is a point. A border stitch's wale,
shear and wale bend into a tile take the layout's distance to the tile's node: the row end's node may
be a cell away from the side it stands for. All three are needed (138 → 54 → 66 → 3 %).
(e) *Two tiles wide* (2026-12-22). A tile on its own chains has two free diagonal neighbours when its row
has one worked tile: it is the one beside the last tile of the row below, where the hook is. It had been
the first tried, which put the third row of a rectangle two tiles wide on the wrong side.

**N24 — a spike is drawn up to the working height.** (2026-12-05, round 6.) `spikeHeights` /
`spike_heights`: a counting stitch with one leg on a node d ≥ 2 rounds down (no `part`, no
`between`; rounds of one kind), reached through a counting stitch of every round between (each worked
into the one below by its first leg: `sc in next st 2 rnds below`, and the `of Rnd N` tiers worked
behind a stitch that stands on the same place), is as tall as its own height plus those stitches'
(the path ending at the round-just-finished stitch nearest before it). That height replaces h in its
wale, its shears and its wale bends; course, embedding and the count rule are unchanged. A leg into
the other side of a chain, a ring, or a place nothing stands on (the rose square's `sc in next st of
Rnd 4` behind petals worked into spaces) is no spike; a cluster (several legs) is not one either.
Networks changed: the designer's spike doily (its zigzag edge is smooth), `spike_stripes`,
`layered_flower`, `slip_loops`, `vintage-beeton-doyley-star-petals-8` / `vintage_star_petals_8`.

**N25 — a pin on an arm's tip is not drawn inside the arm's reach.** (2026-12-05, round 6;
blocking, physics.md §7.3.) `armReachFloor` / `arm_reach_floor`: over the pins whose node, a stitch
of a later round (not on the arm itself: a point pinned at its own stitches is not meant), is worked
into a node of an arm (`onArm` / `on_arm`: a node of a spine layout, a picot of one, or the chain and
picot left at its point after `ch 10, picot, sl st in 2nd ch from hook`; not a leaf — a spine whose chain a later round works on its other side — nor a pointed loop), the
median of |tip − c| / |target − c| in the reference, at most 1; the natural-size search starts there (s_lo =
max(s_min·floor, that)). Below it the arms fit only by buckling or by the centre (a web of chain
loops) twisting round, which the pull reads as taut: the framed snowflake was pinned at s 0.767 with
arms 23–54° off radial for any frame length.

**N26 — an unwritten travel up an arm.** (2026-12-05, round 6.) A round whose first counting stitch
is worked into an arm (`onArm`) that the round before did not end on (`Rnd 4: *sc in next picot, ch
15*` after the join at the arm's base) leaves the travel unwritten (slip stitches up the arm, or cut
and rejoin). The course and course-bend springs across that step get the arm's stem length (Σ w of
its stem) added and are tension-only; they had been a 1.8 mm course pulling the base of the first arm
onto its tip (the arm folded, the centre slid 8 mm). Networks changed: the framed snowflake only.

**N10 addenda (round 6).** (a) A polygon of one cornered round is an outline when the round under it
is the squaring round the pattern declares the polygon's first (`shape-from:`, graded heights;
undeclared, a graded round of petals is no squaring round — `vintage-lady-star-5` was sent to "folds"):
`polygonRuns` accepted only runs of ≥ 2 even-height rounds, so the leaf-ring square (squaring Rnd 7,
sc edge Rnd 8) was drawn as a circle with 4 pins. (b) The base n-gon's corner centres are taken in
the base round's own order (a turned first polygon round lists its corners backwards; the vertex
check then failed: `vintage-dillmont-hexagon-6` had no outline). (c) A square or octagon base stands
on a side (vertex angles offset by π/n when n ≡ 0 mod 4) — drawn as photographed, not as a diamond;
rest lengths are rotation-invariant.

**N8a — a first row begun on its own chains is laid out as rows.** (2026-12-05, round 6, batch 5's
notation forms M3a/M3b/M4.) N8 took a row piece only when round 0 was a `Foundation:` round. Most row
patterns start `Row 1: ch 21, dc in 9th ch from hook, …`: round 0 is a row holding its own chains.
When round 0 is a row (not corner-to-corner tiles, N23; not a project) whose counting nodes have
legs into its plain chains (no role, not counting), the chains up to the last one so worked are the
foundation and the rest of round 0 is Row 1; the layout is N8's from there (`rowIds`, `r1 = 0`; the
foundation span `out.span`, roundKind[0] = 'row'). The base chains under a counting turning chain
(M3b: `skipped ch count as dc, ch 2` — the chain's top anchored on the last base chain) are in the
span; hook-end chains past the last base chain (a `ch-4 sp` with no tch role, M4) are Row 1's own
chains. A border round after the rows (N9) follows as before (`unturned_rows`: K 4). Before, such a
piece was drawn by E5 (MDS on its rest lengths: a filet band's rows wavy; the shell stitch's Row 7
stretched 10 % "firm"; the scallop edging's reference crossed in Rows 2–10), or, with a border
round, as a circle with no pins ("no verdict"). Networks changed: the five batch-5 row pieces
(`vintage-kirchmaier-filet-insertion`, `-kerzman-scallop-edging`, `-kerzman-shell-stitch`,
`-dillmont-cluster-stitch`; the popcorn belt has a foundation round and is unchanged) and the new
`extra/earlier` fixtures filet_band, hook_loop_edging, unturned_rows; also any rows-on-own-chains
piece too large for E5 (`blocking.test`'s 40 × 40 sc rows: no verdict before).
**N8b — a row worked only into chain spaces.** A row none of whose stitches has a leg on a node of
the row below (an edging's `11 sc in next ch-5 sp, ch 2, dc in next ch-4 sp`) has no wale pairs to
align: each run of its stitches in one space is centred over that space's chains; a run of ≥ 3 at
least 1.5 × as long (Σ c) as its space is a circular arc over it (radius max(L/π, half the space),
centre at the space's middle, tops on the arc, in the row's direction f); the other nodes of the row
are linear in s between the placed ones; the next row starts at max(base + h̄, the arcs' top). σ for
such a row is taken from the spaces' mean chain ids.
**N27 — an unturned row is begun again.** A row worked without turning after another row (notation
3.14, `do not turn`, M7: fastened off and begun again at the first stitch of the row below; its
direction follows the row below, which N8's σ from the anchors already gives) — the course and
course-bend springs across the step from the row below's end to its start are tension-only: they
had been a ~1 mm course pulling a row's end onto the next row's start across the strip. Not for
projects (seam rows). Networks changed: `unturned_rows` only.
The lab's `borders.py` `perimeter_targets` now decides each row's direction as `targets.ts` does
since M7 (count the turned rows above, not the row parity): `unturned_rows`' border corners were in
the wrong order in the lab (no N9 border; TS had it).

**N30 — a row's rings: their room, and their cover.** (2026-12-22, lace audit cycle 1.) Two faults of
the edging designer's ring bands (`sc in next ch-3 sp, ch 7, sl st in 6th ch from hook to form ring,
10 sc in ring, ch 1, sc in next st`), which read "will not block flat", the ring row in a heap.
(a) N8's room for a ring between two stitches of its row was measured only when both are worked into
stitches; beside one worked into a chain space there was none, and the ring's chains widened the row
by a third. It is now the room between the nearest stitches either side that are worked into stitches,
less the widths of the row's other nodes there, shared equally among the rings between them
(`ringRoom`). (b) The ring's cover kept the springs of a straight row (bends 2·w) and was drawn half a
stitch height out, on a circle 0.7 times as long as the cover: pinned, the ring coiled up. A cover of
three or more stitches and nothing else is drawn its full height h out (radius R = r_ring + h: for 10
sc on 6 chains 2πR is 0.97 of its widths); its course springs are its widths × f, f = min(1,
max(`pack_min`, 2πR / Σw)), its bends the chords of those arcs on R; the bends between the ring and the
row beside it are layout distances. A cover too wide for that even packed keeps the excess and folds as
before. Covers with chains or picots among them (clovers) are unchanged. Networks changed:
`edging_ring_band`, `edging_ring_trim`; new reference `edging_ring_arches`.

**N31 — the step up into a round.** (2026-12-22, `stepUp` / `step_up`; physics.md §3.) A spiral's
step from stitch to stitch had its rule (the seam's `cell`); a joined round's did not, since the
slip stitch does not count as a stitch, and nor did a round ending on a chain loop. Both were tied
to the TOP of the next stitch at one mean width (1.8 mm to a dc 4.6 mm tall), always at the same
place, and drew the middle of a doily off centre (Mee column-wheel-10: 10.7 mm). Now: to the foot,
and up the height; past skipped stitches the way along is one neighbour's step, the yarn not being there.
Exceptions: a stitch worked into *a stitch* of another course keeps the old length; starting chains climb chain by
chain and are unchanged; rows unchanged; a round of slip stitches only is not travelling. The app's `version: 1`
network (decision 55, saved snowflakes) does not have it, nor N34.

**N34 — loops hang free of the join.** (2026-12-22; follows N31, physics.md §3.) Four faults, each
found by cutting the join line's springs one round at a time and seeing the middle come back
(`docs/audit/2026-12-22-physics/P1_engine.md`):
(1) *into a chain loop* the step was a square corner of fixed length (sc to the middle of a ch-12: 6 mm), but
everywhere else in the round the loop hangs out from its stitches, so the join was the one short way out
(Priscilla plate-doily-15, 8.7 mm off). It is now the way over the fabric (`wayOver` / `way_over`) and up,
tension-only (`loose`); this also gives a length where the loop is in an older or a hidden round (a leaf's tip in
mat-leaves-8, one 1.2 mm spring that alone held the mat 7 mm off).
(2) *the bend* across the step still used the old mean widths, shorter than the two course steps it spans.
(3) *travelling slip stitches* (`leadsRound` / `_leads_round`) had their own width, 1.2 mm, between stitches 2.3 mm apart.
(4) *the slip stitch that starts a round in a loop* took a stitch's share of it, so the loop's two feet stood 5 chains
apart and the ch 1 between them drew the loop shut: N7's rule, which said it could be extended to every loop, now
is (`startSlipStitches` / `start_slip_stitches`).

**N32 — a crosswise frame is laid closed, and its scallops are pinned.** (2026-12-22, lace audit cycle 1.)
`crosswise-frame-2` was tangled at one corner. Its wedges turn 4 x 90.7 degrees and its first side is three
rows longer than the third (the heading row, the first row of the designer's sequence and the last), so E1r (b)
laid the strip's last rows, 17 mm of them, over its first. The ends are sewn together, so the layout closes: the
smallest relative change of the wedge angles that meets three conditions (the last row's middle on the
foundation, x and y; the turn 360 degrees), by Newton. It is 2 to 6 % of a wedge for the preset, up to 25 % for a
frame of two scallops a side. The frame comes out a slight trapezium, as the pattern makes it. Generator 1's
frames turn 292 degrees: they do not close and stay as they were. The two ends are not tied: the seam is not in
the pattern, and in the solve it opens by about a row.
Pins: `sideScallops` and `scallopTips` (physics.md section 7.2). The pins found inside the fabric after a
turned row met a loop at its last chain were in chains under a scallop, about which it had turned.

**N33 — stitches worked into a loop's chains one by one stand side by side.** (2026-12-22, `borne` in both
networks; physics.md sections 3 and 7.3.) `tr in each ch of next ch-5 sp` makes the same solid fabric as `tr in
next 5 sts`, but N4 gave its stitches no shear, since their bases are a loop's chains. In the Mee block wheel's
last round (153 tr, 5 % more than its circle) 90 of the 306 shears existed, those over the blocks: the arcs
between were free to slide down past the blocks' ends by 1.5 to 2 mm, and the blocks without a pin sank
instead. Now a chain that a counting stitch is worked into itself is a base like a stitch's top. Stitches worked
into the space are unchanged (they do slide), and so is N4's tension-only course.
With the shears alone a round far too full for its circle folded into tight pleats, its cells turned inside out
(fan wheel Rnd 10, 60 % over: 72 to 166 crossings), so the order contact covers these stitches too: 2 crossings.
Verdicts: Beeton point star `blocks flat` to `firm pinning` (its Rnd 2 is 14 % too full, which the sliding hid).
Not in the app's `version: 1` network.

**N35 — a smooth edge over chain loops is pinned at like places.** (2026-12-22, `loop_edge_pins`; physics.md section 7.2.
N34 is the join's.) The Mee loop wheel's last round, 200 dc over 40 loops, is 478 mm long: 18 % more than its circle
as drawn, about 60 % more at the size it is pinned at. Held together by N33 it bends in lobes, and 16 pins,
meeting its repeat at a new place each time, made about ten unlike ones and pulled the middle off. Pinned at every second
loop, 20 pins, it makes 20 like ones. The excess is the pattern's; a different start does not remove it (solves from the
layout, from the size above and from the 10-fold average all end in lobes, within 6 % in energy). A count that puts
pins at two unlike places of the repeat (18 on the block wheel's 9) is no better than the even spacing, so a count is taken only
when every pin is on the like stitch.

**N36 — a polygon goes on through rounds of unlike heights.** (2026-12-22, `polygonRuns` / `polygon_runs`; physics.md
section 7.1.) A round whose stitches differ in height by more than 1.5x ended N10's run, a rule meant for the squaring round the
run starts after. A motif with a bobble, puff or shell round past its first rounds was laid out no further: a generated
triangle had its last three rounds spread over the edge of the fourth (E5 has nothing outside to pull them out) and was
blocked in that tangle, 180 crossings per 100 stitches, reading `blocks flat`; a square and an octagon, one even round
before the uneven one, had no outline and were drawn as discs, the square then pinned beside its corners.
Now only the corner groups decide. An undeclared star keeps the old rule: its rounds of long and short stitches are its points
(`vintage-lady-star-5`, drawn as a pentagon, was pinned in its valleys).

**N37 — a polygon and an oval are pinned about their own centre, evenly.** (2026-12-22, `roundOutline` / `_round_outline`;
section 7.2.) The centre was the mean of all nodes, which the seam's chains and slip stitches pull aside (0.6 mm on a small octagon, 4.5 mm
on the leaf square). Corners are the boundary's points within a third of its relief of the furthest one from there, and an
octagon's relief is 7 %: those on the seam's side fell short, so 7 of the 30 polygons of the audit's samples had one to three corners uncounted,
five of them with a corner without a pin. The wires were laid every 25 mm from one corner on, the rest left at the next: a side of 38 mm got its pin at
25, so an oval was pulled askew. Now they stand evenly. Their number is
what that walk set on average, from the path's length alone, so that sides alike get the same; rounding to the nearest spacing instead put
12 pins for 6 on a small lacy triangle, which then came taut 4 % smaller and sagged between them.
With the centre exact, the two stitches of an even corner tie exactly, and taking the first of every pair held every corner on the same
side, so that hexagon-motif-6 and the octagon of seed 485736 twisted and bulged beside the pins; such a corner is now held in its middle,
by the picot between the two or by both.

**N40 — a frame's stitches stand straight out from their side.** (2026-12-22, lace audit cycle 2.) `_even_mitre` placed
a node by its distance u along the side from the mitre *at its own height* d. The mitre runs at 45 degrees, so a node
above or below its row's tops slid along the side by the difference: rings, fans and arches all leaned one way, by 45
degrees, and the springs took the leaning lengths. The distance is now from the mitre at the row's tops. Nodes on a
mitre (u = 0) and the foundation are unchanged, and so is any row all of whose nodes are as high as its tops.

**N41 — a frame is pinned at its scallops and corners.** (2026-12-22.) "Edging tips" read a row's relief from y, which
on a frame is the height of one side only; the pins fell to the smooth-edge rule, the node furthest from the middle,
which on a rectangle is each scallop's flank nearer the corner. The relief is now each node's distance out from its
side (`Outline.rise`). A ring's own centre is not seen from outside and takes no pin. The corners (`Outline.mitre`)
and the two sewn ends are always pinned.

**N42 — chains lie over the stitches they skip.** (2026-12-22.) N8 gives each chain of a row's chain space the row's
mean stitch width. Where the row's stitches are wider than those below (`puff, ch 2, sk next 2 sts` over dc) the
chains took more than they skip, the row came out a fifth longer than the one under it and the end stitches were
drawn up to 7.6 times their height. The chains now take at most the room between the stitches either side of them.

**N43 — a row narrower than what it is worked into is spread over it.** (2026-12-22; adopted 2026-12-23 with N45, for patterns worked in rows; the numbers here are of N43 alone.)
N8 lays a row at its own width, centred. A row of roll-stitch fans over more stitches than it has (`2 roll sts, sc` over 4,
`3 roll sts, sc` over 6) was up to a third narrower than the row under it, its end stitches were drawn 5 to 25 times
their height, and the springs took those lengths as natural. The row is now spread, and its tightness shows: the three
roll-fan edgings of samples 1 and 2 go from 14, 8 and 6 % (firm, flat, flat) to 42, 32 and 36 % (will not block flat).
Two unmeasured things carry that number. (a) A roll stitch is as wide as an hdc in every parameter set; at 1.75 times
that width they read 17, 9 and 7 %. (b) The course spring from a sc to a taller stitch beside it rests at the mean of
their widths although the yarn climbs between them (compare N31, N34); at rest at the distance between the two tops
they read 4, 0 and 3 % at today's width. Neither is changed here. Shell edgings with as many stitches as they skip, and the
library's, still read flat; `sc, 3 dc` over 6 stitches goes from flat to 28 %, and the preset `roll-fans` from 12 to 41 %.

**N45 — the yarn climbs from a short stitch to a tall one.** (2026-12-22, `climb`; physics.md section 3.) The course spring
between two neighbours was the mean of their widths whatever their heights: 6.5 mm between a sc 6.5 mm tall and the roll stitch
beside it, whose top stands well above. Sideways they were then held closer than their tops can be. The length is now the way from
top to top. It is geometry: two lengths the parameter set already has, no number of its own and no stiffness; between
stitches of equal height nothing changes. A shell's outer stitches lean, so its edge meets a short neighbour almost level
and hardly gains; leaving that out lengthened `corded-shell` and `frame-scallop` by yarn that is not there. The rule and N31 / N34 never meet: those are for a step between
rounds or out of a slip stitch, chain or picot, this for two stitches in one round. The way over the fabric to a loop (N34)
still counts widths and heights along the stitches, as it follows the yarn's shortest way, not the tops. The free 3D view and "on a table"
use the same springs.
Only at an edge: applied to every round (tried first), the petal rounds inside a doily became up to 16 % longer while the round
worked on them, laid level over their mean height, did not, and the petals folded: the presets `mandala/fives` and `fives-checked` read "will not
block flat". `version: 1` networks are unchanged.
With N43 the roll-fan edgings read flat (7, 3, 5 % and the preset `roll-fans` 8 %); without N43 7, 1, 3 and 1 %. The numbers in
N43's note marked (b) are from the first experiment. `sc, 3 dc` over 6 stitches: 16 %, "can't judge". No swatch stands behind either.
Rows only (2026-12-23, approved by the owner; `inRows` / `in_rows`): both rules act only where the graph has no round and the pattern is not a project.
The geometry of N45 holds in rounds too: the yarn climbs there as well. It is left out because the round layout does not yet make room
for it: a round is drawn on a circle from the mean widths, so the longer springs had nowhere to go and lay in waves. In samples 1, 2, 3 and the control 28
pieces, nearly all round, got wavier, and `mandala-7-743070`, `mandala-6-928018` and `vintage-riego-vine-leaf-3` read "will not block flat". To take it into rounds,
the layout has to widen first. Frames worked in rows have both rules; a border worked in rounds round a flat piece, and rows inside a round
piece, have neither, since the test is of the whole pattern. A project's pieces have neither: they are built alone and do not know which edge is sewn.

**N44 — a crosswise edging's end shell stands beside the band.** (2026-12-22.) `ch 3, 7 dc
in next st, dc in next 2 sts`, then `ch 3, dc in next 2 sts, leave rem sts unworked`: the shell was laid as seven more
stitches of the row, flat along it, and since one of its stitches is worked into, the next rows were centred on the
widened row: each repeat stepped sideways. It is laid as a free fan on its foot (`end_shell`), and the band goes straight up.
New references: `edging_frame_rings` (N40, N41), `edging_puff_mesh` (N42), `edging_crosswise_end_shell` (N44).

**N50 — a row is judged against the row it is worked into.** (2026-12-22, `rowFullness` / `row_fullness`; section 7.) Rows take their
wale rest lengths from their straight layout (N8), so stitches crowded into a row lean as far as it takes at no cost, and the count rule
does not look at rows: 2 sc in each sc of the row below read "blocks flat, 1 %". A row can be longer than the one it stands on by at most what a
strip of its height gains in a whole turn, 2π·h; what it has beyond that, over the length below, is judged as side fullness is, by the
same limits. Of the 1,160 rows of this kind in the library, the references and the audit's samples those made too full read 0.75 to 1.77, and
the fullest of the others 0.09 (a scallop edging, which turns at every scallop).

**N51 — a spiral's last loop hangs as its sisters do.** (2026-12-22; section 7.1 E3a.) A loop's height was fitted to its chains' length only when both
its feet are in the round; a spiral's last loop ends at the next round, and was drawn at the count rule's rise instead. In
`beeton-doyley-rosette-6` it stood 13.5 mm out in Rnd 1 for the others' 10.2, and each round worked into it carried that on: 28 for 19.5 in Rnd 3,
39 for 30 in Rnd 5, a spike with two pins that solved into a clump. It now comes back to the round's first stitch.
Not mended by this: `beeton-doyley-rosette-8`, whose outer loops are 30 % too long for their room and fall to one side; which side they take, and how
far they lie over the round inside, changed with N31. Letting out the yarn that its Rnds 8 and 11 draw past 8 and 14 stitches was tried: crossings 7.0 to 6.1
per 100, and another rose worse; not adopted.
Nor was drawing the slip stitch that closes a round on its first stitch (it is drawn on the round's circle, up to 14 mm away): the roses gained, but
`gap-wheel-28` went from 110 crossings to 223.

**N46 — only a scallop beside the band is worked round.** (2026-12-22; section 7, round 11 (c).) A row worked a stitch in each stitch of a fan in a chain
loop goes round the fan. That was meant for a crosswise edging's scallop, but the corner groups of a mitred frame (`(3 tr, ch 1, 3 tr) in next
ch-1 sp`) and the filling of arches (`5 sc in next ch-5 sp`) passed for such fans too, and every chain of the row between two of them was put
midway to the next one: rings and points bunched at the far end of two sides (`edging-770660-frame`, `-510098-frame`), a
frame folded over itself (`-534954-frame`, 29 %, "will not block flat"; now 4 %). The fan must now hold an end of its row. Of the library and the four samples
(759 patterns) only these three and `edging-963908-repeats` change. Reference `edging_frame_corner_fans`.

**N47 — no pin on a ring's own chain.** (2026-12-22; section 7, the tips of a last row.) The chain ring inside `10 sc in ring` is as high as a tip, and was
pinned under its own stitches. A tip must be seen from outside, on a straight edging as on a frame (N41).

**N48 — a V's chain opens over the stitches skipped beside it.** (2026-12-22, `vRoom` / `v_rooms`.) `sk next st, (dc, ch 1, dc) in next st, sk
next st, dc in next st`: the chain stands between two legs in one stitch, so it was given no width and the row came out a quarter narrower than
the one below; the same V worked into the ch-1 space a row later had its full width, and the rows stepped (`edging-640154`, Row 2 to 3).
It now takes the room the neighbours leave. End stitches of the V rows in the library are drawn 1.1 to 1.5 times their height, for 1.4 to 5.5;
the preset `fan-arches` goes from "will not block flat" to flat, `roll-fans` from firm to flat with a worse picture: its third
row, 65 stitches over 97, is N43's subject and stands on a row that is now as wide as it should be. With N43 its longest stitch is 1.2 times its height (6.4 before both). Reference `edging_v_shell`.

**N49 — tried, not adopted: an sc seam laid over to one side.** (2026-12-22.) A seam of sc is 6 mm tall and holds two edges that touch: it is a ridge, and in the plane its
stitches fall to either side of the join and drag the edges into a zigzag (`project_hex_halves`, `project_granny_2x2_sc_seam`, 9.1 and
11.2 crossings per 100). Starting it on one side gave 6.3 and 9.8. N53 stands it up instead.

**N52 — a free ring lies under the row worked past it.** (2026-12-23, `ringsUnder` / `rings_under`; section 7.1 E2L.) `sc in next st, [ring], sc in next
st`, then a shell worked in the stitch between two rings: the ring (six chains, 10 sc) is as tall as the shell and hangs by its foot, so
the shell can only pass in front of it or behind it. The picture had both in one plane, as a tangle. Which of the two is in front is the maker's
choice; the row is drawn there. A chain arch over a ring is no proof (it may go round it), nor is a ring anything is worked into. In the
library and the samples: `edging-121901`, `-840745`, `-848781`, `-472934`, `-687318`, `-731649` and the preset `ring-band`, always all of a piece's
rings or none. Positions, pins and verdicts do not change. The audit's crossing count leaves out only a ring's own links against the rows over it; a
ring that crosses itself, its neighbour or the row it stands on is still counted (`edging-121901` 27.4 -> 6.8 per 100; with N43 and N45, 36.5 -> 14.3).

**N53 — an sc seam stands over its join.** (2026-12-23, `standingSeams` / `standing_seams`; section 7.3.) P10 starts a seam stitch as a ridge in the free
state; the blocked solve had only the plane, where a 6 mm stitch between two touching edges can only fall to one side. Its legs
out of the plane neither push nor pull in it, so they are left out, and the stitch follows the two edge stitches it holds, sharing its
seam yarn's pull between them. No constant is added. `project_hex_halves` 9.1 -> 5.4 crossings per 100, `project_granny_2x2_sc_seam` 11.2 -> 3.4, no
verdict changed; what is left is the two edges themselves, which touch and swap sides by less than the base tie (1.3 mm). A slip stitch has no
post: tried as a ridge too, its yarn pulled the loops of `vintage-white-tidy-four-squares` apart (58 %), so its seam stays on the join.

**N54 — a frame's open corner is drawn sewn.** (2026-12-23, `Outline.sewn`; section 7.3.) A frame worked in rows is a strip; N32 and round 11 lay it closed, but
nothing held its ends, and the solve opened them by 2 to 4 stitches (mitred) or about a row (crosswise). When the graph and the
layout say that the ends come to one corner, they are now tied there and the view says that this seam is not the pattern's. It is found from the run lengths, never from a
title or a note: of the library and samples all 16 mitred frames (8 presets, 8 generated) and `crosswise-frame-2`;
generator 1's crosswise frames (292 degrees) stay open. First tried as a thread that only pulls: the two ends slid over each other. A tie to Row 1's tops, for its
foundation, pulled the crosswise frame's end over its first row. No verdict changes; the stretch needed changes by at most 1.2 points.

## Multi-piece patterns ("projects", spec/project.md §5): N11–N16, P10–P12

Only graphs with `graph.pieces` are affected (`crolab/project.py`, `app/src/core/sim/project.ts`,
`projectGrow.ts`, `projectReport.ts`, line by line); every single-piece pattern builds exactly the
network it did (`export_network --check` and the app's parity tests; the new code paths start with
`if graph.pieces`). Pinned by `spec/fixtures/extra/projects/<name>.network.json` (full spring
list + a placement record) and `<name>.lab.json` (the project report), lab vs app. The lab ports
the core's piece queries (`crolab.graph`: `pieces`, `piece_of_node`, `yarn_prev`, `yarn_next`,
`is_join`, `piece_view` / `piece_graph` — `core/project/pieces.ts`, checked equal on every fixture).

* **N11 — no yarn across pieces.** Every course, course-bend and "previous/next along the yarn"
  link uses `yarnPrev` / `yarnNext`: P4's previous node, the border's springs, turning-chain columns
  (`tchColumns` with yarn links), the viewer's yarn segments and picot bases. Nothing links the last
  node of a piece to the first of the next. (Inside a piece every `i ± 1` is unchanged: pieces are
  built on their standalone graphs, N12.)
* **N12 — per-piece networks.** Each piece (role `piece`) gets the network of `pieceGraph(piece)`
  (the definition as written: a join slip stitch that took the place of a chain is that chain
  again, one added after a stitch is dropped — the compiler records which in `node.joinAt`;
  graphs without it are read by the old guess) — circle, polygon, rows, half-motif, spine rules all apply to the piece alone — mapped to
  global ids (magic-ring particles by their space). A motif inside a project has exactly the springs
  of the same motif alone (tested on every project fixture and corpus project).
* **N13 — join-as-you-go.** A join slip stitch keeps the springs of the chain it replaced (slack
  chain yarn); its anchor in the neighbour is a wale spring of the slip stitch's own
  height h_slst (1.3 mm worsted), attached by physics.md's chain-space rule counting that space's
  own occupants (every node of any piece anchored in it, so a corner shared by several joins — and
  the border round worked into it — spreads them along its chains). Two-sided: a tension-only
  join let the joined hexagons of the filler fixture slide over each other at no cost (the
  out-of-plane buckling two-sided joins first caused came from unlevelled pieces, fixed by P11).
  A join worked
  after a stitch of a solid side (not in the piece view) gets tension-only course springs to its
  yarn neighbours. **No shear or bend spring crosses a piece boundary**: a seam is a free hinge
  (the network has no bending stiffness across it), as a joined motif blanket is.
* **N14 — seams** (role `seam`). Each seam stitch: two wale springs, one per piece, of the stitch's
  height (sc 6.175 mm / sl st 1.3 mm; sewn seams `tag: sewn`: SEWN_FRACTION·w_sc = 0.2·w_sc,
  1.3 mm worsted — the thread pulls the edges together); a **tension-only base tie** between its two
  anchors of h_slst (its base loop goes through both edges; without it an sc seam let the edges
  drift 2h = 12 mm apart at zero cost); the seam's yarn: tension-only course springs whose rest
  length is the spacing of the edge points they join (mean of the two pieces' reference distances),
  i.e. a straight line along the shared side. No bends. P10 puts a seam stitch at the mean of its
  anchors plus its wale rest length along +z: the sc seam stands as a ridge.
* **N15 — the border** (role `border`): N9 round the assembly. The pieces' reference layouts are put
  into one frame (`assemblyReference`: each piece by the rigid fit of its joined sides corner to
  corner onto the pieces placed before it, else its join points, else its `place`). The outline's
  vertices are the pieces' corners (their last outline round's polygon vertices, clustered within
  2·w_ch where pieces meet) whose interior angles add up to < 179° (outward: fanned, h·tan(θ/2)
  extension) or > 181° (inward: a negative extension, the corner gathers); 180° is a straight
  junction, 360° interior. The border's first-round corner at a vertex is the place there it works
  most stitches into (a piece's corner target or a join stitch); later border rounds carry their
  corners by `cornerTargets`. Springs: physics.md §3 with yarnPrev on the border's nodes, rest
  lengths from the layout as in N9 (`applyBorderOutline`). Signed extensions leave every convex
  (single-piece) polygon unchanged. Inward corners are implemented but no reference has one.
* **N16 — half motifs** (rows from a magic ring, `shape: half hexagon`; the piece graph carries no
  shape, so detection is structural: every round a row, the first row's stitches in a magic ring,
  m − 1 ≥ 1 chain spaces in it): the first row is half a regular 2m-gon whose side is the row's own
  length between two corners, the ring at the centre; every later row the mitred offset of the
  row below by its mean height, the ends sliding along the cut; corner groups on N10's corner
  sections (corner entry + fan 2h·tan(θ/2)), sides and ends linear between. Wale / shear / wale-bend
  / jog / ring-spoke rest lengths from the layout; course springs keep the widths. Before N16 the
  half-hexagon filler cupped alone (A 0.58) and gaped 9 mm at its seams. Its seams used to pair the
  wrong ends (core/project numbered a piece in rows as if it ran counter-clockwise; a half whose last
  row is a right-side row numbers its sides clockwise, so its sides meet the hexagons' i ↔ i, not
  i ↔ m − 1 − i) and pulled the hexagons ~20 mm into each other, puckering: with the orientation
  fixed (spec/project.md 2) every piece, join and seam of the fixture is flat in both sims.
* **P11 — placement.** Pieces in working order. A piece is grown alone in its own frame (its
  standalone network, P0–P9, the perturbation P6 with its local ids — so every copy of a motif grows
  identically and identical copies are grown once), rounds only, then **levelled** (rotation of its
  least-variance direction, n_z ≥ 0, to +z: a standalone granny grows tilted by up to 47 mm and
  placing it as grown folded the assembly), then placed rigidly: at `place` when given (page mm,
  y down → sim y up; side k = corner k → k + 1, corner 1 the first corner target in the round, faces
  90° − (k − 1)·360°/n + rot on the page; a piece whose corners run clockwise is turned over; its
  position then corrected by the mean offset of its join points onto their partners already
  placed — a safety net: the `assembly:` sugar now writes its places from the definition's blocked
  geometry (core/project geometry.ts, the flatness module's apothem: centres 2a apart), so the
  correction is what remains between the blocked size and the relaxed, grown size (fast solve:
  granny hexagons 10.8 mm, was 37.7 mm with the stitch-width spacing; granny squares 6.6–10.1 mm,
  was 5.0 mm — relaxed motifs come out a few per cent smaller than blocked ones; the grower records
  it per piece, `ProjectGrower.placeCorrection`), else by
  the least-squares rigid fit of its join points onto their partners already placed (turning over
  when that fits better by a factor 2), else as grown / to the right of what is placed. Then
  everything placed is relaxed (gtol_round); seam and border rounds are placed round by round on the
  project network (P10, P9 round the assembly) and relaxed; a final pass follows.
* **Blocking** (viewer): a project with a border pins the border's outer round to its reference
  (outlinePins); without one, the assembly's outline points — every outer corner and the middle
  of every free side of the boundary pieces (`assemblyPerimeter`) — at their positions in the
  assembly frame (`projectPins`, TS only: the lab has no perimeter walk).

* **P12 — resting on a table (per-piece verdicts).** A joined assembly has no bending stiffness
  across its joins (N13: free hinges), so at the reference tolerances the bordered 2 × 2 settled
  with Motif 4 rippled (ruffle, A 0.28) at the energy of the flat state (0.447 both ways): a
  zero-energy mode about the join lines, which no blanket lying on anything shows. Each piece's
  class in the project report is therefore judged on the relaxed assembly laid on a table
  (`rest_on_table` / `restOnTable`): levelled (the nodes' least-variance direction to +z, n_z ≥ 0),
  the table plane at its lowest particle, a weight f = 0.002 per particle (energy f·z) and the
  one-sided penalty ½·2·min(0, z)² added to the springs, relaxed again (L-BFGS, gtol of the final
  pass). Floppy modes lie down; a genuine cup or ruffle still rises (flattening it stretches the
  fabric, which the weight cannot pay for). The joins, the border's regions and the whole assembly
  keep the free state's verdicts: on the table a seam's ridge is pressed flat, and the 6–12 % that
  the N16 half layout and the N10 polygon layout differ on a half-hexagon filler's sides showed as
  a 0.21 strain "pucker" where the free state lets the seam take it as a shallow wave (0.05–0.07).
  The 3D viewer takes each piece's verdict the same way (sim.ts: `projectReport(net, X, cfg,
  restOnTable(net, X))`) but still opens relaxed free: its "On a table" display (grown flat, then
  released) presses the filler's seams flat too and shows that layout difference as a pucker
  (12 % / 7 %), which the free state and the analytic join fit do not.

**Project report** (`regions.project_report`, `projectReport`): each piece's class by physics.md §5
on its own nodes in the assembled relaxed state rested on a table (P12; rows, seams and the border by the PCA axis); the
whole assembly by the PCA axis (`usesPcaAxis` is true for projects); per join (each pair of joined
pieces): gap = mean stretch of the join slip stitches beyond h_slst (seams: anchor distance beyond
the base tie) / w̄; wave = RMS out-of-plane offset of the two edges about a parabola along each
edge, in the plane of the two pieces, / w̄ (a long bow of the free hinge is not a pucker);
strain = |strain of side a − strain of side b|, each side's corner-to-corner length (else its
edge path: consecutive join points, which joined at loops lie a side apart, by their distance in the
piece's own flat reference layout, a slip stitch made into the neighbour standing at the stitch before
it; half the two stitch widths for stitches made one after the other, since a tube or ball has no true
flat layout, and where that layout does not draw them)
against its own layout — a join forces its two sides to one length, so a mismatch shows
as the longer side gathered and the shorter stretched. Verdict: gapes when gap > 0.25, else puckers
when wave > 0.4 or strain > 0.08, else flat (calibrated: matched joins ≤ 0.051 strain, ≤ 0.32 wave;
a 12.8 % mismatch 0.12–0.16 strain). The border by the region report round the assembly; overall
flat when every piece, join and border region is flat.

## Per-region shape (rows, borders, polygons)

physics.md §5 assumes rounds round an axis. For a piece with an outline both sims add
`region_shape` / `regionShape` (body flat / curling, each side flat / waves / puckers, each corner
flat / cup / ruffle; definitions in `app/src/core/sim/regions.ts`): the body is fitted rigidly to its
reference layout (its plane); per side the *measured excess* of the edge (3D path along stitch-to-
stitch steps vs reference, the worst border round), the out-of-plane *wave* (RMS about a line, / w̄)
and the in-plane *pull*; per corner the cumulative measured growth in stitches (the polygon rule,
tolerance max(1, tol·growth/w̄)) with the corner's *lift* and *wave*. Thresholds `REGION_TAU`
(body 0.1, wave 0.3, pull 0.04, lift 0.3, excess 0.02). `simulate()`'s `{class, A, W, …}` is
unchanged for every piece without rows; **a piece with rows uses the PCA axis** (its first and last
rows lie side by side), so a flat rectangle is "flat". `crolab.fixtures` writes
`spec/fixtures/extra/<name>.lab.json` (metric + regions) for outline extras; the app checks its own
result against it.

## Viewer-only options (app; not part of the shared model)

* **Resting on a table** (`createSim({table: true})`, `app/src/core/sim/table.ts`): grow the piece
  strictly in the xy-plane (z = 0, P3's radial fallback from the centroid before the round), then
  let it go on a table under a weak weight (0.002 per particle) with a one-sided penalty. The free
  3D solve of a snowflake still crumples its *body* (fern Rnd 1–3: "ruffle" A 0.31 / W 0.47, while
  the count rule and the same body grown flat say flat — review R1); on the table every preset lies
  flat with its arms radial. Cups and ruffles still lift off the table but less than in the free
  solve (hyperbolic fixture: z range 13 mm vs 53 mm), so this is a view for pieces meant to lie flat
  and is never used by `simulate()` defaults, the shape metric or the lab agreement.
  (2026-12-23, `docs/audit/2026-12-23-table/`, nothing changed.) Cups fall over because of these numbers, not because of the flat
  start. Put on the table in its own form or its free shape, opening up or down, no cup stays up: amigurumi bowl 52 mm free, 10 to 19
  at rest; doily bowl 11, 5 to 6; basket 52, 13 to 22; ball 64, 19 to 27; cone 98, 14 to 19. A start from the piece's own form
  has the lower energy on the amigurumi bowl and is flatter still (10 mm for 19). Loaded slowly, most keep three quarters of their height only at
  1/20 to 1/3 of the weight, the 5-per-round cup at 1/30. The bend springs hold nothing: they tie every other stitch by its distance, which a
  small fold hardly changes. In a trial with a true bending term at the present weight, basket and ball stand from a bending length of 2 to
  4 cm, the amigurumi bowl reaches 33 to 38 mm. Two measurements decide: the load that stretches a 10 cm wide sc strip by 10 %
  (the present numbers mean about 19 g, 1/10 of the weight 190 g, assuming 0.025 g of yarn per sc), and how far a strip
  overhangs a table edge before its tip has dropped 41.5 degrees (twice the bending length). Waits for swatches (decision 64).
* **Blocking an outline piece**: without explicit pins, `createSim` blocks a piece with an outline
  layout by pinning its outermost outline round (a border's outer round; a rows-only piece's
  perimeter) to its reference positions (`outlinePins`), through the explicit-pins path below.
* **Blocking with explicit pins** (`createSim({pins})`, `block(..., pins)`, `crolab.blocking.block(res,
  pins=...)`): pins `{node, x, y}` in any rigid frame are aligned to the piece (handedness from the
  winding of the pins in node order, then best rotation + translation — never scaled); the plane is
  the PCA plane; pinned nodes fixed, everything else relaxes in-plane; reported in addition: the
  largest stretch of course and wale springs per part (spines and pointed loops / slack chain loops
  / body). Springs touching a round's travel stitches (its leading slip stitches and turning chains)
  are left out, and a spring shorter than a chain counts its stretch relative to a chain width
  (a slip stitch's 0.48 mm wale pulled 0.08 mm is not "17 %" of visible thread). The app solves it
  with pin continuation (the pins move from where their nodes lie to the template in 4 stages,
  warm-started; snapping them in one go let branch picots flip through the spine); the solve method
  is free (physics.md §4), the lab uses one L-BFGS run.

## Blocking from the reference embedding (physics.md §7)

Normative text in `spec/physics.md` §7 (rules E1–E6, pins, solve, verdict); `crolab/embedding.py`,
`crolab/blocking.py block_flat`, `crolab/blocking_refs.py` (writes
`spec/fixtures/extra/blocking/<name>.blocking.json` for every fixture, every single-piece extra and
three vintage doilies copied into that folder; `--check`). No spring changes; `Network.course`
(the N1 course groups, with their contributions `c`) is now kept on the network so the embedding can
use it. One fix in the shared outline code found by the new vintage corpus: N10's corner keys take
the first node of a corner group *with a leg* (a group may start with a chain), in both sims.

## Shape metric and config

* **`sim_config.tau_flat`: 0.10 → 0.25.** The network has no bending stiffness against isometric
  modes, so its out-of-plane response to a metric error e grows like sqrt(|e|). Sweeping the sc
  width of the flat sc circle by e gave:

  | e | −10 % | −5 % | −2 % | 0 | +2 % | +5 % | +10 % |
  |---|---|---|---|---|---|---|---|
  | A | 0.54 | 0.36 | 0.20 | 0.00 | 0.03 | 0.05 | 0.06 |
  | W | 0.01 | 0.01 | 0.00 | 0.07 | 0.17 | 0.24 | 0.33 |

  The canonical flat fixtures carry analytic excesses of +0.3–0.5 %. They come out at
  max(A, W) up to 0.18. The nearest non-flat fixture is at 0.60 (hyperbolic W), and the cone and
  sphere are at A ≥ 1.5. With 0.25 the sim's flat band corresponds to |e| of about 2–4 %, still
  tighter than the analytic `tol` of 10 %. Nothing else in `sim_config.json` changed.
* The classifier itself (physics.md §5) uses all real particles, chains included. Its axis is the
  fabric's own normal (2026-12-22, `rounds_normal` / `roundsNormal`): the principal axis of the area
  vectors of the rounds; rows, projects and rounds that enclose nothing use the PCA axis. Before, it
  was the line from the first round's centroid to the last's when longer than `axis_min*Rg`, which
  could lie in the fabric of an off-centre or crumpled piece.
* Axis sign: the way the rounds march when that is clear (`axis_min*Rg` along the axis), else flip the
  vector so that its largest-magnitude component is positive. No reported number depends on it.

## Flatness (analytic)

`crolab/flatness.py` mirrors `app/src/core/flatness/index.ts` exactly:
* Counts-as tops contribute `w_X` and `h_X`.
* Only `chsp` chains are course chains.
* `r_0` comes from the first ring space.
* Rounds with neither stitch-counting nodes nor space chains are n/a.
* `g` is NaN for round 1.
* `stitches_off` is 0 for flat rounds. Note that the `expected.json` files list small nonzero
  values for flat rounds; the tests compare `stitches_off` only for cup and ruffle rounds.

Analytic per-round bands for the lace fixtures (all flat):

* `simple_doily`, e_min/e_max: −0.01/−0.01, −0.31/−0.03, −0.12/+0.08, −0.38/+0.28, −0.36/−0.00,
  −0.37/+0.07.
* `chain_space_motif`, e_min/e_max: 0/0, −0.07/+0.78, −0.37/+0.38, −0.27/+0.50.

## Notation / compiled-graph observation

In `simple_doily` Rnd 4, `sl st in next dc` right after the Rnd 3 join is compiled to node 64.
That is the counts-as-dc top, the same stitch the join went into, so two slip stitches sit in one
stitch. A crocheter would read "next dc" as the dc after it (node 65).

The lab builder follows the compiler, so builder and compiled graphs are identical. The two slip
stitches into one stitch, with a 1.2 mm course spring between them, are a small local frustration
in the sim: about half the doily's residual energy. The doily still classifies flat.
