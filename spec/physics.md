# Physical model shared by both simulators, v0.1

> **Amended by `lab/SPEC_NOTES.md` (normative).** Section 3 below gives the spring *topology*.
> Taken literally, its rectangular-cell rest lengths are frustrated in a disc and buckle flat
> pieces, so the reference implementation (`lab/src/crolab/network.py`, `variant="metric"`)
> derives rest lengths from the fabric's intrinsic geometry (N1), treats counts-as tops as full
> stitches (N2), excludes turning chains and slip stitches from shear/bend (N3) and makes
> chain-space chains tension-only (N4), and lays out spines — chains with stitches worked back along
> them, e.g. snowflake arms — as straight doubled cords (N5, growth placement P7), lays out pointed
> chain loops (`ch ≥ 4, picot, ch ≥ 4`, nothing worked into them) as starched open loops (N6, P8)
> and lets the seam slip stitch of an arm's space take no share of its chains (N7). Placement rules
> P0–P8 are made exact there. Rows, the border rounds worked round them and polygons worked from
> the centre take their rest lengths from a planar reference layout (N8–N10, placement P9), and
> are reported per region (body / sides / corners) besides the §5 metric (pieces with rows use the
> PCA axis). A spine worked on both sides (a *leaf*, notation.md §3.13 "other side of next N ch") is
> a strip of fabric on both sides of its midrib: a stitch on the other side of its chain or back
> along it stands its stitch height on it, and the leaf takes no room on its round's circle (N17).
> Multi-piece patterns (`graph.pieces`, spec/project.md §5) follow N11–N16 and P10–P11 there: no
> yarn spring across a piece boundary, each piece's network built on the piece alone, join and seam
> anchors as wale springs (join slip stitches of the slip stitch's height, seam
> stitches of their own height with a base tie, sewn seams short), the border laid out round the
> assembly's outline, pieces grown alone, levelled and placed by `place` or their joins, and a
> per-piece / per-join shape report.
> Both sims implement the amended model; `tau_flat` is 0.25.

Two simulators exist: the research one in `lab/` (Python, reference) and the real-time one in
`app/src/core/sim` (TypeScript). They may use different solvers, but they **must build the same
spring network from the same graph and parameters, and classify shapes with the same metric**.
Everything numeric in this document is in `sim_config.json`; both sims read that file.

## 1. Particles

* One particle per graph node, located at the **top** of the stitch (the loops later stitches are
  worked into). For a chain: the chain itself.
* One *virtual* particle per magic ring (a `ring` space with no chains), at the ring centre.

## 2. Parameters

From `stitch_params.json`, set chosen by `meta.params` or `default_set`: for each stitch type
`width` w, `height` h, `stiffness` s. A turning-chain top with `countsAs: X` uses the height *and
the width* of X (its effective type: `effectiveType` in network.ts, the lab's default `metric`
variant, SPEC_NOTES N2) for its wale and course springs; only its course stiffness stays the chain's.
(Corrected 2026-12-08, audit §1.4: this section used to say the course springs keep the chain's
width — true only of the lab's `spec` variant, which the app never uses.)

## 3. Springs

Energy of a spring between particles a, b with rest length L and stiffness k:
`E = ½ · (k / L) · (|x_a − x_b| − L)²` (so k is an "EA"-type stiffness; long springs are softer).

| Kind | Between | Rest length L | k |
|---|---|---|---|
| **course** | consecutive nodes i−1, i (yarn order) | (w_{i−1} + w_i)/2 | `k_course` · min(s_{i−1}, s_i) |
| **wale** | node i and the particle of each anchor leg (see below) | h_i (magic ring: see below) | `k_wale` · s_i |
| **shear** | node i and the yarn-neighbours a−1, a+1 of each *node* anchor particle a, when that neighbour exists, is in the same round as a, and is not i | sqrt(h_i² + L_course(a, a±1)²) | `k_shear` · s_i |
| **bend (course)** | nodes i−2, i | L_course(i−2,i−1) + L_course(i−1,i) | `k_bend` |
| **bend (wale)** | node i and the first anchor particle of its first anchor particle (when both are node particles) | h_i + h_anchor | `k_bend` |

Duplicate pairs keep the stiffest spring. Repeated legs into the same anchor (clusters) give one spring.
No spring has a rest length of 0 (2026-12-08, audit §1.1 Problem 3): a drop-loop join (notation
3.15) has no height or width, so its wale spring came out at L = 0 and its stiffness k/L at
infinity (a NaN energy); a rest length that comes out ≤ 0 is set to `MIN_REST` = 0.1 chain widths
(about the yarn's thickness). Rest lengths above 0 are untouched.

**Anchor → particle.**

* `{node: a}` → particle a.
* `{space: s}`, chain space with chains c_1..c_n: let the distinct nodes anchored in s, in working
  order, be j = 1..m. Node j attaches to chain `c_q`, q = clamp(floor(j·(n+1)/(m+1) + 0.5), 1, n).
  When node j's round is worked in the opposite direction to the loop's own round (same piece; `turned`
  turns the work from that round on, `reversed` runs back for that round alone), it meets the loop at
  its last chain and node j attaches to c_{n+1−q}. (2026-12-22; before, the stitches of a turned row
  crossed over each other, and the crossed pairs could turn the row's direction σ round.)
* `{space: s}`, ring with n ≥ 1 chains: node j of m attaches to chain `c_q`, q = floor((j−1)·n/m) + 1.
* `{space: s}`, magic ring: the virtual particle, with rest length
  L = max(h_j, m·w̄/(2π)), w̄ = mean width of the m nodes worked into the ring (so their tops sit
  on a circle they fit around).

**The step up into a round.** (2026-12-22, SPEC_NOTES N31, N34.) The course spring from the end of a closed round
to the next round's first node i, when it leaves from a joining slip stitch, a chain or a picot, follows the
yarn: from the slip stitch's own anchor (or the chain or picot itself) to i's foot, then up i's height.

* *Into a stitch* of that round: L = max((w_{i−1} + w_i)/2, √(h_i² + d²)), the two legs laid flat and square.
  d is the chord to i's anchor on the circle of the round's course, and at most the step to a neighbouring
  stitch, the mean of the two widths (stitches passed over are drawn together, as inside a round).
* *Into a chain loop*, which hangs free: L = the shortest way to i's anchor over the fabric already made (along
  the yarn inside a round by course steps, its last node beside its first, up or down a stitch by its height) + h_i, and the spring only
  pulls. The loop may be of any earlier round of the piece (a round worked behind, a leaf's tip).
* A stitch of any other course keeps the mean width.

The slip stitches that carry the yarn to the round's first stitch (`sl st in next 2 sts, sc in next st`) step by the
same rule. The bend (course) spring across a step follows it too, and where its far node has no anchor it is
the sum of the two course steps, as in the table. A slip stitch that starts a round in a chain loop, its first
stitch worked right after it into the same loop (`sl st in next ch-5 sp, ch 1, sc in same sp`), takes no share of
the loop: it attaches where that stitch does. (A starting chain that counts as a stitch stands on its slip
stitch, which keeps its share.)

**Two stitches of unlike height side by side.** (2026-12-22, SPEC_NOTES N45.) The table's course length, the mean of the two
widths, is the way along the tops when both are equally high. Between stitches of unlike height the yarn also climbs, and
the spring is as long as the straight way from top to top: L = √(L₀² + c²), L₀ the length it had, c the climb.

* It acts in a pattern worked in rows only: no round (`kind: round`) in the graph, and the pattern not a project of several pieces.
  So strips and edgings have it, frames worked in rows too (mitred or crosswise). A pattern with any round keeps the table's length in all of it: round
  pieces, a flat piece with a border worked round it, corner-to-corner with a border, a part worked in rows inside a round piece. So do the pieces of a
  project, in rows or not: a piece is built without its joins or the project's border, so it cannot tell an edge from a seam.
  (The geometry is as true in rounds; the round layout does not yet make room for it, see N45.)
* It covers the course spring between two stitch-counting nodes next to each other in one round or row, and the course bend over three
  such in a row, by the climb between its two ends, where nothing but a joining slip stitch is worked into either end from another
  round: an edge. Under a further round the tops are level as far as the model goes: that round is laid on their mean height. Not chains, picots or slip stitches (loops hang free), not a step
  between rounds (N31, N34 above; no yarn is lengthened twice), not a stitch on a spine. Where a reference
  layout gives the course springs their length afterwards (border and polygon rounds, a ring's cover), that stands: it holds the height steps already.
* c = min(|h_i − h_j|, |t_i − t_j|), t how high the top stands: the stitch's height; for a stitch of a shell (two or more
  worked one after the other into one stitch) R·cos(s/R), s its place along the shell from the middle and R = max(h, W/π), W the
  shell's width, because a shell's outer stitches lean down to their neighbours; and, where both are worked into stitches of
  one round, plus the height of the stitch below (a short stitch over a tall one stands level with a tall one over a short one).

**Stitches worked into a loop's chains one by one.** (2026-12-22, SPEC_NOTES N33.) A stitch worked *into a
chain space* gets no shear spring on that leg, and a chain-space chain is no shear neighbour: the loop is
slack yarn its stitches slide on (N4). A chain that a counting stitch is worked into itself (`{node: c}`, as in
`tr in each ch of next ch-5 sp`) is held by it, and the table's shear row applies to it as to any stitch's
top: from the stitch in it to its neighbours, and from their stitches to it. (Before, such a round had shears
only over the solid stretches below it, and its stitches slid along one another.) Its course springs stay
tension-only.

No gravity, no self-collision, no friction in v0.1 (known limitation: strong ruffles interpenetrate).

## 4. Solving

Any method that finds a local minimum of the total energy is acceptable. Both sims use
**round-by-round growth**, which mirrors how the piece is made, gives the shape at every round
for free, and avoids the crumpled local minima a flat start falls into:

1. Add the particles of round r. Initial position of node i: mean of its anchor particles plus
   h_i along the local outward direction (continuation of the wale: anchor minus the anchor's
   anchor; fallback: radial from the centroid of the piece so far; first round: on a circle in
   the xy-plane). Nodes without anchors (chains, picots) continue from the previous node along
   the course direction.
2. Add the deterministic symmetry-breaking perturbation
   `δ_i = perturb_eps · w̄ · sin(2.399963 · (i + 1))` along +z (no random numbers, so both sims
   and every run agree).
3. Relax to tolerance. Repeat for the next round.

The lab sim finishes with a global L-BFGS minimisation and is the reference. The app sim uses a
port of the same L-BFGS (time-budgeted steps in a Web Worker); for pieces over 600 nodes the
interactive view uses looser tolerances and says so.

## 5. Shape metric and classification

Computed on the relaxed, un-blocked piece, real particles only.

1. c = centroid; R_g = RMS distance of particles from c.
2. Axis n, the fabric's own normal: the direction most of the area enclosed by the rounds faces. Let
   a_r = ½ Σ x_i × x_{i+1} be round r's area vector (its particles in working order, closed); n = the
   principal axis of Σ_r a_r a_rᵀ / |a_r|. A flat piece gets its plane's normal; a ball, tube, cup or
   cone gets its axis, since every round encloses it. Pieces with rows, projects, and rounds that enclose
   next to nothing (Σ|a_r| ≤ 10⁻³ · R_g² per round): the direction of least variance (PCA) of all
   particles. A piece resting on a table: the table's normal. Sign: with a = (centroid of last round) −
   (centroid of first round), n·a > 0 when |n·a| > `axis_min` · R_g (a cup opens upwards), else the
   largest component of n positive; the measure does not depend on it. (2026-12-22; before, n was a
   itself, which lies in the fabric of a piece whose centre is not at the middle of its last round.)
3. z_i = (x_i − c)·n. For each round r with at least 3 nodes: mean z̄_r and standard deviation σ_r.
4. **Depth** A = (max_r z̄_r − min_r z̄_r) / R_g. **Waviness** W = max_r σ_r / R_g.
5. Class: `flat` if A < `tau_flat` and W < `tau_flat`; otherwise `ruffle` if W > A; otherwise `cup`.

Both sims report `{class, A, W, Rg, outer_radius}` (`outer_radius` = mean distance of last-round
nodes from the axis through c). Cross-sim agreement (CI): identical class on every fixture, and
R_g within `agree_rg_rel`, A and W within `agree_abs` (absolute) of the lab reference stored in
`spec/fixtures/<name>.lab.json`.

## 6. Blocking (lace)

> The viewer's Blocked mode uses §7 (blocking from the reference embedding), except in two places that still
> run §6 (`block()` / `crolab.blocking.block`): the snowflake designer's Blocked view, which gives its
> template's pins, and a piece the chart layout cannot draw. Tests also reach it by
> `createSim({fromReference: false})`.

"Blocked" is a different set of boundary conditions on the same network, not different physics:
all particles are constrained to the plane through c normal to n, the nodes of the outermost
round are pinned at `block_stretch` × their relaxed distance from the axis (angles preserved),
and the rest relax in-plane. Reported: mean and maximum spring strain, and the fraction of course
springs compressed by more than `block_buckle_strain` — fabric that would have to be compressed
that much cannot be blocked flat.

Extension (both sims, SPEC_NOTES "Viewer-only options"): blocking may instead take explicit pins
`{node, x, y}` (e.g. a snowflake's blocking template), aligned to the piece by a rigid motion; the
pinned nodes are fixed and the rest relaxes in-plane. Without pins the rule above applies unchanged.

## 7. Blocking from the reference embedding (both sims; the viewer's Blocked mode)

§6 blocks the *free relaxed* state, so a lace piece inherits the crumple of its free solve (user
report 2026-12-04; `docs/blocking_research.md`). §7 is a second, separately named blocked solve on
the **same network**; §6 and its verdict are unchanged (`block()`), and nothing here touches
`simulate()`, the shape metric or the fixture agreement. Implemented in `crolab/embedding.py` +
`crolab/blocking.py block_flat` and `app/src/core/sim/embedding.ts` + `blockflat.ts`; pinned by
`spec/fixtures/extra/blocking/*.blocking.json` (embedding within 1e-6, the same pins, the same
verdict; relaxed numbers are not compared across machines).

### 7.1 Reference embedding (a planar start)

Rules E1–E6 (`crolab/embedding.py` docstring, normative):

* **E1** pieces with an outline layout (N8–N10, N16): every node at its reference position Q.
  **E1r** (2026-12-12, round 11; TypeScript `outline.ts` `OutlineOptions`, gated off for
  `buildNetwork`'s `version: 1`, decision 55; mirrored in the lab's `outline.py` `build_outline(...,
  opts)`, which `crolab.network` always passes on; pinned by the blocking references
  `edging_frame_scallop`, `edging_frame_filet_2` (the round-12 apex), `edging_crosswise_frame` and
  `edging_crosswise_fan2`): three row-layout
  rules for edging strips.
  (a) *Mitred frames* (`evenMitre`): the corner apex is Row 1's centre line (the edging designer
  sizes each row's corner increase from it) — or (round 12) the foundation's corner when Row 1
  carries the corner increase itself (each apex stitch one of three or more worked into one
  foundation node: generator 2's `2a+1 sts in` the corner chain, whose increases are sized from the
  foundation); each side of a row runs from mitre to mitre — its
  middle (height d_c above the apex line) spans the inner side plus 2·d_c, its stitches evenly, its
  tops standing h/2 and half the corner chain's width clear of the mitre, the corner chain on it;
  with three corners the two end runs reach the fourth corner's mitre likewise (the sewn ends); the
  foundation runs from inner mitre to inner mitre. (Round 9 laid each side at its straight spacing
  from the corner before, so every row ended 2d off the next mitre: the corner stitches piled up
  past it or were torn from it, and the sewn corner was left open.)
  (2026-12-22, SPEC_NOTES N40) Every node above the foundation stands straight out from its place along the side:
  that place is measured from the mitre at the height of its row's tops, not at the node's own height, which had
  leaned everything taller or shorter than its row (rings, fans, arches) over by 45 degrees. A node on the mitre stays on it.
  (b) *Short-row wedges* (`findWedges`, `turnWedges`): stitches of row q that no row works until a
  row p ≥ q + 2, the rows between all short (`leave rem sts unworked`, then `dc in next 5 sts` over
  them): rows q+1 … p−1 are a wedge. Its pivot is the boundary between the held and the worked
  stitches; it turns the strip by θ = H/ρ (H the wedge rows' band height, ρ the pivot's distance to
  the band's outer edge); each wedge row is turned by its share of θ, every later row by θ with the
  wedge's straight height taken out, the last wedge first. A row into row ends (the heading) is laid
  stitch by stitch beside its row end and turns with that row. (Before: the rows stacked straight and
  the crosswise frame folded on itself, "will not block flat 110 %".)
  *A closed frame* (lab/SPEC_NOTES N32, 2026-12-22; `closeFrame`): three wedges or more that all turn the
  same way and add up to 360° ± 15° (`FRAME_TURN`) make a frame whose two ends are sewn together. Each θ is
  eased by the smallest share of itself (least squares) that brings the last row's tops onto the foundation
  chain, half a chain's width off it, the whole turn exactly 360°; if one needs more than 30 %
  (`FRAME_EASE`) the strip stays open. Pinned by `edging_crosswise_frame_closed`.
  (c) *A fan the next row goes round* (`roundFans`): a fan of ≥ 5 stitches in a chain loop (N8e) at either end of its row
  (2026-12-22, SPEC_NOTES N46: not a corner group or the filling of an arch in the middle of a row) that
  only the next row works into, one stitch in each (`ch 1, (dc, ch 1) in each st across`): the fan is
  laid as a scallop as N8e lays a free one, and each of those stitches stands its height out from its
  fan stitch, away from the fan's base, the chains between them on that second arc; a node past the
  arc's last stitch (the `ch 1` after it) goes on round that arc by half its last step — never onto
  the stitch (a spring of rest length 0 has k/L = ∞ and turns the blocked solve's energy into NaN; a
  draft of this rule did that and read "blocks flat 6.3 %"). (Before: fan and row lay straight out of
  the band, "will not block flat 27.8 %"; with the rule the two-row fan swatch reads "firm pinning
  14.6 %", the full strip "will not block flat 21.5 %": the rows round the fan are still short.)
  (Round 12) the fan's loop may be one made further down and skipped since (generator 2: `ch 5`, then
  `ch 1, sk next ch-5 sp`, then `7 dc in next ch-5 sp of Row 2`): the fan radiates from that loop's
  chains where they were laid. Reference `edging_crosswise_fan2_gen2`: blocks flat 4.5 %.
  **E1p** (2026-12-22, SPEC_NOTES N36) a polygon from the centre is laid out to its last round with the n corner groups, whatever
  the heights of the stitches in it (a bobble or shell round among sc): each stands h_i − h̄ off its round's line. Only an undeclared star
  (`starPolygon`, spec/flatness.md) still ends at its first round of unlike heights. Pinned by the blocking reference
  `motif_octagon_clusters`.
* **E2** circular pieces: every closed course is a circle — round r at the flatness rule's radius
  ρ_r (spec/flatness.md), a chain ring at C/2π; node i at angle φ_g + σ_g·2π·u_i (u the N1 course
  coordinate); σ_g, φ_g fitted to the angles of the first already-placed anchor (in another course)
  of each node: σ = −1 when the wrapped angle steps between consecutive anchors sum negative, φ the
  circular mean of θ_a − σ·2π·u_i.
* **E2o** (2026-12-12, round 12; TypeScript `embedding.ts` `stadiumLayout`, `Network.oval`, not for
  `version: 1`; lab `embedding._stadium_layout`): an oval worked round both sides of a foundation
  chain (flatness `ovalParts`: notation 3.9 "working along the other side of the chain", not a
  rectangle in the round) is a stadium, not E2's disc (which pulled the chain across its middle):
  the foundation chain straight at its chain widths, its two end chains (three or more stitches of
  round 1) the centres of the half-circle ends; round k's nodes with a course contribution on the
  stadium at distance d_k = Σ_{j≤k} h̄_j from that segment (perimeter 2L + 2πd_k) by their course
  coordinate u, the start and direction fitted (circular mean) to their anchors projected onto it (a
  side keeps its x, an end its angle; round 1's two sides by the anchor's `part: base`); the rest
  (picots, joins) by the harmonic fill. Kind `outline`. Pinned by the blocking reference `oval_mat`.
* **E3** radial deviation dev: a node inherits the mean dev of its placed anchors in other courses;
  then per round **E3a** the chains of a chain loop of its own round hang between the loop's two end
  nodes as a *taut* bump R_a + (R_b − R_a)t + B·sin πt (t = (k − ½)/m), B fitted (bisection) so the
  polyline end–chains–end is as long as its course rest lengths, not the flatness rule's rise (a
  loop whose end is in another course keeps rise·(π/2·sin πt − 1), rise = r_r − ρ_r; a round's last loop, left
  open where a spiral goes on into the next round, ends at the round's own first stitch, a turn on, its last step as
  long as its first, and is fitted as the others are: 2026-12-22, SPEC_NOTES N51); **E3b** a fan — ≥ 3 consecutive stitches whose first legs go into one chain space —
  stands as a scallop dev += H·sin(π(k + ½)/m), H fitted the same way (0 when the run's arc is
  already as long as its rest length); a picot adds its reach (chains·w_ch/2) to the last non-picot
  node's dev; a turning-chain run stands as a column from ρ_{r−1} to the node after it. (Before E3a/b
  the rounds were drawn at the flatness rule's circumference, so a full fan — Beeton rosette-8 Rnd 6,
  9, 12: 47–64 % more stitch length than its circle — was squeezed 33–41 % in the start and its
  stitches crossed when pinned; `docs/blocking_research.md` §P6.)
* **E2L** layered pieces (rounds worked *behind*, notation.md §3.13: Irish-rose tiers, "1 dc into the
  dc of the 1st round"). Round r ≥ 2 is *behind* when it has counting stitches worked into something
  and every one of them is worked only into rounds before r − 1 (a node anchor that is not a `part`,
  or a chain space that is not a ring; a stitch worked back along a chain of round r itself — a
  spine's return stitch — is left out of the test, so a round of leaves standing on round r − 3 is
  behind: Kerzman's Rosette No. VI Rnd 6; the chart's `behind` rounds, from the graph alone:
  `core/sim/layers.ts`, `crolab.embedding.round_layers`). A behind round starts a new *tier*; tier(r)
  = the number of behind rounds ≤ r (a spike among ordinary stitches starts none). A behind round is
  drawn where it is worked: its circle at R0 = the mean over its stitches of (radius of the mean of
  their placed anchors + their mean wale rest length), not at ρ_r; every later round of the same tier
  at ρ_r − (ρ_b − R0_b) (b the tier's behind round: the whole tier moved in with it); its turning-chain
  columns rise from the mean anchor radius. E3a/E3b then hang its loops and fans as usual. Tiers are
  drawn **overlapping in the plane** (no z offset: the blocked solve is planar; the viewer draws each
  tier behind half a mean stitch width further back): a later tier's petals lie behind an earlier tier's, and segments of different
  tiers may cross. A piece with no behind round is one tier, drawn exactly as before.
  *Rings under a row* (2026-12-23, SPEC_NOTES N52; `ringsUnder`, `crolab.embedding.rings_under`). A covered ring made mid-row, into which
  nothing is ever worked, lies in a layer behind the next row when that row goes from a stitch on one side of the ring to a stitch on the
  other with no chain between and their mean height is less than the ring's reach, D = (R + 2)/π cover-stitch widths (the ring contact N9's).
  The plane solve needs nothing for it (there is no contact between rounds); the viewer draws such rings one layer back, blocked and on a table.
* **E4** spines (N5) and pointed loops (N6) by their own layouts from their base, u = radial; a spine
  is drawn with the round of its first stem chain (a petal opening a spiral round has its base, the
  stitch before its chain, in the round before — before 2026-12-04 it was drawn with that round and
  then overwritten, all its chains on one point). A branch (N21) is drawn in its tree's frame, at
  its angle off the arm, its base where the arm put it. A spine's tip nodes that no spine layout
  covers (the turning chain and picots between the last stem chain and the first return stitch) go
  on beyond the stem's end along it, spaced by their widths; the spine's nodes and these are *on a
  leaf* (E3: a later round worked into them stands its height out from where they are drawn — a frame
  `sc in next picot, ch 17` round the tips), and a run of ≥ 2 bare chains (no chain space) between
  two such stitches is fitted as an E3a loop (2026-12-05, round 5; before, the tip picot was drawn on
  its round's circle and the frame sc inherited that radius).
* **E4b** leaves (notation.md §3.13 "other side of next N ch of Rnd k"; the network lays out the same
  leaf, SPEC_NOTES N17, so the springs inside a leaf are unstrained here). A spine some node of a later
  round works into on the other side of its stem or tip chains (`{node, part: "base"}`) is a *leaf*:
  its stem is the midrib, its return stitches (+t in the N5 frame: the side the round runs to) the
  first side, the other side of its chains the second side (−t). (a) The round that makes leaves
  takes no room on its circle for them: its course coordinate is recomputed over its other nodes
  only (their course rest lengths, normalised to the circle), so the stitch closing a leaf follows its
  base. (b) In a later round, a node every leg of which goes into one leaf — the other side of a stem
  chain (outward normal (0, −1) in the leaf frame), of a tip chain (away from the last stem chain),
  a return stitch (away from the midrib), or the stitch the leaf stands on / a stitch of the leaf's
  round worked into that one (where it is drawn, normal (0, −1)) — stands its height out from its
  anchors along their normals, in the leaf frame: the second side mirrors the first. A run of
  consecutive nodes worked into the same place (`3 sc in other side of next ch` round the tip) is
  fanned, normals turned by (j − (m − 1)/2)·Δ, Δ = min(w/h, π/m). *The point* (tip rule, N17,
  2026-12-05): when the leaf's tip loop closes on its first return stitch r (into the last stem chain
  q), it has no picots and nothing is worked into its tip chains, the two sides meet round the point
  with only the tip chains (total width W) between their tops: r and the stitches on q's other side
  lean in by φ, cos φ = min(1, W/2h) — r's top at (s_q + h sin φ, h cos φ), their normals
  (sin φ, ∓cos φ) — and the tip chains lie on the segment from q to r's top, spaced by their rest
  lengths (the network's spine layout does the same, so a leaf is unstrained here; before, the two
  sides stood square at (s_q, ±h) and the chain round the point was pulled from w to 2h: the 1888
  mat's leaves came out blunt). The round's other non-chain nodes
  keep their radius and turn to the angle of the mean of their anchors. Its chain loops with such a
  foot are drawn straight between their feet (the course neighbours, cyclic), then loop by loop as an
  E3a taut bump to the outside of the course (right of the working direction for σ = +1), the bump
  halved (≤ 8 times, then straight) while it crosses another course segment of the round. (c) A node
  of a later round worked into a node drawn on a leaf (a leaf's own nodes, the nodes of (b) and their
  loops) inherits, for that anchor, dev = |x_a| + h_i − R0 (it stands its height outside where the
  anchor is drawn, not the anchor's dev on its own circle); a node with no anchor in another course
  whose anchors drawn before it in its own course carry such a deviation takes theirs (`dc in first
  st` closing a round). Pieces without a leaf are drawn exactly as before. (Before: the second side
  was drawn on the round's circle, inside the leaf, and every stitch worked into a leaf "inside what
  it is worked into"; `docs/blocking_research.md` §9.)
* **E5** magic-ring particles at the centre; every remaining particle by the harmonic (Tutte /
  force-density) solve over all springs with weights k/L, the placed ones fixed, plus a 1e-9 pull to
  the centroid of the placed ones (an exact sparse solve in the lab, conjugate gradients to 1e-14 in
  the app).
* **E6** projects: the assembled reference (N15) and the border's layout; **E6b** a piece with no
  reference position at all (a circle, a motif whose outline is not detected) by its own reference
  embedding, moved rigidly onto its joins (≥ 2 join pairs: least-squares fit; 1: turned to face away
  from the other piece; none: its `place`, else 20 mm right of the rest); the rest by E5. (The
  viewer uses §7 for a project when ≥ 90 % of its nodes are *covered*: a reference position, or in
  a piece placed by E6b, or not counting (slip stitches, chains) or travel; otherwise §6.)
  **E6c** a polygon piece whose outline (N10) stops below its last round — lace rounds past the
  polygon whose corner is chained over rather than worked into (the White tidy's Rnd 8–9) — has those
  rounds drawn outward in its own frame before it is placed (`outerLayout` / `outer_layout`): round by
  round, a stitch whose anchors are all drawn stands its mean wale rest length out from their mean,
  along the outward normal of the outline's last polygon at the nearest point (beyond a corner: away
  from the corner); the round's other nodes evenly between the drawn ones before and after them
  (cyclic). These positions join the assembled reference (so its join points fit the pieces together
  and its seam stitches lie midway); `place` orients such a piece by the corners of the last polygon
  round the outline follows (before: by none, so the piece kept the outline's own turn, 45° off).

Fold-free check (`embedding_issues`): no two course segments of one course cross (spines and pointed
loops left out; the second side of a leaf is in its round's course and counted); every stitch-counting
node of a circular piece lies at least as far from the centre as the mean of its anchors. Holds on every fixture and corpus pattern except Rnd 1 of the granny
square and the hexagon motif (a turning chain across the first segment, from E5).

* **E5** rows with no outline (2026-12-05): a piece with no round of kind `round`, or whose first
  round is a row, that the outline (N8, N8a) cannot lay out — rows from a ring, rows whose first row
  is worked into no chains of its own; corner-to-corner, bordered or not, has E5c; since N8a a row piece begun on its
  own chains (`Row 1: ch 21, dc in 9th ch from hook, …`) is laid out as rows on them — is not drawn on circles (it used to be classed as a
  circle and left wholly unplaced). It is drawn by classical multidimensional scaling of its geodesic
  distances: shortest paths along its course, wale and shear springs by rest length; B = −½ J D² J,
  its top two eigenvectors by 200 steps of subspace iteration from a fixed start (Gram–Schmidt each
  step), scaled by √λ; turned so the first node lies at 225° from the centroid and mirrored so the
  last lies at y ≥ 0. Kind `outline` (pins from the boundary, §7.2). Pieces over
  `GEODESIC_MAX_NODES` = 1500 nodes, or not connected, are left unplaced.
* **E5c** corner-to-corner tiles (2026-12-05, lab/SPEC_NOTES N23): a piece the chart reads as C2C
  is drawn tile by tile on a grid of square cells of side (3·w_dc + h_dc)/2 (`c2cPlan`): each tile's
  posts across its cell from base to 0.9 of the cell, its counting turning chain on the side the
  next row works into, its turning chains up that post, a tile's own chains under the posts worked
  into them; slip stitches by the harmonic fill. Kind `outline`. (It replaces E5's MDS for these
  pieces.) Rounds may follow the rows: a border (2026-12-22, N23 (d)), laid round the grid's rectangle
  as N9's border rounds are, its corners the places nearest the four vertices.
* **A row's rings** (lab/SPEC_NOTES N30, 2026-12-22): a ring made mid-row and covered (`ch 7, sl st in 6th
  ch from hook to form ring, 10 sc in ring`) stands on its stem over the row's line and takes of the row
  only the room the row below gives it, also beside a stitch worked into a chain space; a cover of
  stitches only is drawn a stitch height out from the ring, its course and bend rest lengths those of
  that circle (packed to `pack_min` at most).
* **The chain in the middle of a V** (SPEC_NOTES N48, 2026-12-22): in a row after the first, chains between stitches worked into
  one stitch have no room between their legs; they take what the row leaves free beside the V, to the feet of the next
  stitches either side (from foot to foot, less half of what stands on each foot; half of that where the neighbour is a V too), at most their own width, and stand up as a loop only when that is
  shorter than they are.
* **Chains over skipped stitches** (SPEC_NOTES N42, 2026-12-22): in a row after the first, chains between two
  stitches that are worked into stitches take at most the room of the stitches they skip, however wide the row's own stitches are.
* **A row narrower than the row it is worked into** (SPEC_NOTES N43, 2026-12-22; only in a pattern worked in rows, as N45 in section 3): when its stitches' own widths cover
  the stitches it is worked into, first to last, by less than 1 / (1 + tol), it is spread over them evenly; its course
  rest lengths stay its stitch widths, so the tightness is in the course and not in leaning stitches.
* **A crosswise edging's end shell** (SPEC_NOTES N44, 2026-12-22): a shell of at least `EDGE_FAN` stitches in the
  band's end stitch, of which nothing later works more than the stitch nearest the band, is laid as a free fan
  beside the band, and the row is aligned on its other stitches.
* **No verdict without a layout.** When the embedding leaves more than 10 % of a single piece's
  stitch-counting nodes unplaced, or fewer than two pins are chosen, blocking from the reference
  stops (`NO_LAYOUT`, both sims) instead of returning a verdict from NaN positions; the viewer then
  blocks the grown piece the §6 way.

### 7.2 Pins

From the reference embedding (`select_pins`): circular pieces — the *pinned round*'s nodes without
travel stitches (the last round made; in a layered piece (E2L) the round whose non-travel nodes reach
furthest from the centre on average, ties the later: a blocker pins the outermost tier, wherever in the
working order it was made, and the tiers inside it are held by it, not pinned); its structural repeat count n (the largest n for which the round's stitch signatures
repeat with period L/n, ≤ 5 % mismatches, reduced to ≤ 64; a leg is S into a space, B into the other
side of a chain, N into a node; in a piece with leaves (E4b) a stitch whose first leg goes into a chain
space also carries the legs of the space's two feet, so the loops up a leaf, over its tip and between
leaves differ and the points are the leaf tips); the *points* are the nodes at the offset
within the repeat with the largest mean radius, the *valleys* at the smallest; targets exactly
symmetric: angle θ0 + q·sgn·2π/n at the mean radius (θ0 the circular mean). Valleys are pinned in mode
`valleys`, or in `auto` when (r_points − r_valleys)/r_points > `deep_relief` and, in a layered piece,
r_valleys ≥ the *front reach* (the largest radius of any node of a lower tier than the pinned round's):
valleys inside it lie under a tier in front, where no pin can go (Beeton star-petals-8: the bases of
the outer petals lie under the third tier's petals). Outline pieces and
projects: the boundary (outermost node per angular sector, never one of the chains under
a side scallop, below, 2026-12-22; left out when it has fabric all round it: no
angle of 30° or more at the node is free of the layout's courses and wales all the way out, 2026-12-22;
a sector narrower than a stitch can miss the edge of a long piece), its local radial maxima in the top
`pin_point_band` of the relief (corners; symmetric when that moves none by > 5 % of r_max), valleys
as above, and blocking wires — extra boundary pins every `pin_spacing` mm. A smooth edge (relief <
`smooth_relief`): max(8, min(64, round(2πr/spacing))) evenly spaced pins — except a *frame*: when
every stitch of the outer round (chains and slip stitches aside) is worked into a spine or its tip
(N21), those stitches are the pins, one symmetric group (2026-12-05, round 5: the framed snowflake's
frame lies on a circle, relief 0, and was pinned at 8 even angles between its 6 tips). Mode `every`: every local
radial maximum (every loop and picot) where it is.

Further pin rules (2026-12-09…10; listed here 2026-12-08, audit §1.4, `selectPins`):

* *Mid-ring joins* (E4c): an outer round whose stitches (chains and slip stitches aside) are all worked
  into rings made mid-round is pinned at the ring nodes those stitches are worked into, one symmetric
  group; pins on one ring move together with the pin-out size (`ringPinAnchors`), so the ring is
  translated, not squeezed.
* *Twin points*: in a symmetric circular edge, the repeat's other local maxima are pinned too when they
  are as far out (within `pin_twin` = 2 % of the point's radius, or within the point band of the
  repeat's relief), the edge dips at least a third of the way to the valley between them and the point,
  they are at least two sc widths from it, they are not chains or on a mid-round ring's cover, and the
  edge has at most `TWIN_MAX_REPEATS` (24) repeats — the two picots of a fan, not every picot of a small repeat.
* *A smooth edge over chain loops* (2026-12-22, `loopEdgePins`, SPEC_NOTES N35): an edge of solid fabric some of
  whose stitches stand on a loop's chains (section 3, N33) and some on the stitches between is pinned at like places. Its
  repeat is read from its stitches and what they stand on; the pins are every whole number of repeats, as many as come
  nearest to the even spacing's count and within a third of it (8 to 64), each on a stitch that has a stitch under it and
  the same edge to either side. Where there are none, the pins are evenly spaced as above.
* *Polygons and ovals* (2026-12-22, SPEC_NOTES N37): a piece whose last round is a polygon's (N10) or that is an oval
  (E2o) is drawn about its own centre, so c is the origin and not the mean of the stitches (E1). Its blocking wires
  stand evenly: on a path of length T and k steps along the boundary between two chosen pins,
  floor((T − `pin_spacing`/2) / (`pin_spacing` + T/2k)) of them, as many as the rule above sets on average (a pin stands in a stitch,
  half a stitch past its spacing), each at the boundary node nearest its even share of the path.
  A polygon's corner whose two outermost stitches stand equally far out (within 1e-6 mm) is held at its middle: when
  they are neighbours, by both; when one stitch stands between them (a picot), by that one instead. (Held by the
  first of the two alone, every corner is held on the same side and the piece twists.) The boundary's own ties, of
  distance within 1e-6 mm, go to the first stitch made.
* *Edging tips*: the last row of a row piece with nothing after it (an edging), when its relief is at
  least half a stitch high: one pin per run of the row standing in the upper half of its relief, at the
  run's highest node (the middle one of a level top), seen from outside: not a ring's own chain, under the stitches worked
  into it (SPEC_NOTES N47). On a mitred frame (2026-12-22, SPEC_NOTES N41) the height is the
  distance out from the side the node belongs to, and the pins are the runs' tips that are seen from outside, the last
  row's nodes on the mitres and the strip's two sewn ends, with blocking wires between them; they replace the smooth-edge pins.
* *Side scallops* (2026-12-22, `sideScallops`): an edging worked crosswise has its scallops along its side: a
  row that starts with at least 3 stitches, as many as its chains or more, over the chain loop that ended the
  row below, nothing worked into them (not in corner-to-corner pieces). No pin goes through the loop's chains
  or the chains the row turns up beside the scallop. Two or more of them are pinned like an edging's tips, each at its stitch furthest from the loop's foot
  (the node the loop's first chain comes from). The loop is a hinge, so a scallop without a pin turned over
  its neighbour at no cost in the solve.

### 7.3 Solve and verdict

For a pin-out scale s: pins at c + s·(T − c), every other included particle starts at c + s·(E − c)
(c the centre, E the embedding), relaxed in the plane (2 dof, L-BFGS, gtol `blocking.gtol`;
tension-only springs as in §4). Per round: the length-weighted strain Σ|d|/ΣL − 1 of its fabric
course (non-slack course springs between two stitch-counting nodes of the round, travel stitches out)
and of its stitches' wales; rounds whose stitches are all worked into a ring are reported, not judged
(their stitches slide on the ring, a compliance the network lacks); nor, for compression, is the
fabric course of *loop rounds* — every counting stitch (travel stitches aside) a stitch of a fan on a
chain loop (N20: ≥ `FAN_ON_LOOP` worked into the space, more than its chains): their scallops crowd
one another side by side when pinned, a contact the course springs read as compression (rosette-6's
Rnd 4 read 12 % "too full" with the contact energy below).

*A crocheted seam is a ridge* (2026-12-23, SPEC_NOTES N53; `standingSeams`, `crolab.blocking.standing_seams`). A seam stitch worked
through two edges that touch (the base tie of N14), of a type taller than a slip stitch, has no room between them in the plane. It is
solved standing: its place in the plane is the mean of its two anchors, its pull along the seam shared equally by them, its two wale springs
left out; it is drawn above the plane at z = √(h² − d²) (d its distance in the plane from an anchor), so its legs have their own height h.
Everything else stays at z = 0. A slip-stitch or sewn seam lies on the join and a pinned seam stitch at its pin, both as before.

*A frame's open corner* (2026-12-23, SPEC_NOTES N54; `Outline.sewn`). A strip that the layout turns into a closed frame is solved with its two
ends sewn together, although no stitch of the pattern says so: (a) an even-mitred frame of three corners (section 7, round 11 (a)) whose
first run is as long as the side across from it, and its last run likewise, each to within the widths of the two end stitches: the
foundation's two end chains that hold a stitch, and each row's first and last stitch worked into the row below, pair up; their gap is half the
sum of their widths; (b) a crosswise frame laid closed (`closeFrame`) whose last row's band is as long as the foundation, likewise: each band stitch and
the nearest foundation chain that holds a stitch, gap half that chain's width. Nothing may be worked after or into the ends (a heading along
the side may). Each pair gets a spring of rest length gap and stiffness k_wale × that of sc; if both of a pair are pinned, their targets move to
gap apart about their middle. Only in the blocked solve of the whole piece: the network, graph, chart and text have no seam, the free and table views show the
strip open, and the result (`sewnEnds`) and the card say "Shown with the ends sewn together". Any other strip stays open.

*Chain bars* (2026-12-08, audit §1.1 Problem 1). A round whose stitches are all separated by chains
(`dc, ch 1`; `sc, ch 3, sc in next sp`) has no fabric course spring, and was judged 0 % whatever its
fullness (vintage-white-cosy-rosette-8, +353 % by the count rule, read "blocks flat, 0 %"). Its
*bars* are measured instead: in working order, each stretch of yarn from one stitch (a node worked
into something, or a counting stitch) to the next across one or more chains, rest length the sum of
the springs along it. Left out: a loop whose two ends are worked into one place with more yarn between
them than the two stitches' heights (an arch standing out from one stitch, `(sc, ch 5, sc) in next
st`; a V-stitch's chain, shorter, spans its two tops and is a bar); a loop an end of which closes on a
chain of it (a picot); a bar with an end worked into a chain *stitch* of a tension-only chain (the
planar network lets that chain crumple — no contact, no bending — so its stitches' spacing is not
modelled: the Kerzman leaf rosette's Rnd 9 mesh, worked into every chain of Rnd 8's loops); a stretch
through a travel stitch. A bar is judged for compression only.

What a bar is read for (reworked 2026-12-08 after audit 2 §6, which found three holes: a taut link
zeroed the bar even with its end stitches on top of each other; a chain of any length needed only one
stitch width; and a round with any fabric course ignored its bars). Every bar is read the same way,
slack or taut: *crowd* = min(0, chord − need), its two stitches pushed into each other — their tops
cannot overlap, need = (w_a + w_b)/2 for every bar (2026-12-09: the single-chain "spacer" need of
the bar's rest length is gone — a layout pass can lengthen a link, fan2 Row 5's 15.87 against 6.01,
and the measure read that as required spacing; the bar's own chains add nothing, chains sag) — and,
when a link is longer than its rest (*taut*), *stretch* = path / rest − 1. What
the verdict judges, and what it names instead:
* **judged** — a *slack* bar's crowding: yarn to spare between two stitches pressed together is a
  round too full. A round with both a fabric course and bars is judged by the two together — its
  whole course, springs and bars in series, length-weighted: (Σ(L − L0) + Σ crowd) / (Σ L0 + Σ need)
  (`judgedCompression`, `whole`) — so sc pairs cannot hide crushed bars, and one crowded bar between
  two long shells does not outweigh the shells (taking the more compressed of the two read three
  made-flat vintage pieces as ruffling); a round with only one, by that one; a loop round's by its
  bars only; its judged stretch is its fabric course's.

**Bar contact (2026-12-09).** Without contact a slack bar is under no force, and its chord is
wherever the solver left it: two exclusion rules built on that (a same-place "fan spread", then an
anchor trace with a count-rule fallback) each failed an expected verdict and were withdrawn. The
blocked solve now carries a one-sided contact energy on every chain bar (`barPairs`, `barEnergy`):
½·k·(need − chord)² when chord < need, need = (w_a + w_b)/2, k = k_course·`order_stiffness`/need —
the fan-contact constant of the order energy, not fitted; where a pair is both a fan order pair and
a bar, bar contact replaces the order energy for it (one contact per pair). Its gradient is
checked by finite differences (audit.test.ts).

**Limits, plainly.** (1) Contact is along the course only, between the two stitches of one bar —
not between stitches with no chain between them (their course spring holds them), not between
neighbouring bars, rounds or fans, and not out of the plane. (2) With contact a bar's crowding can
no longer exceed a small penetration (force over k), so a round too full no longer shows as crushed
bars: its fullness must come out as fabric compression, a wave or a fold (the doubled open-lace
round now "folds over itself"); where it does not, the sim calls the round flat. (3) That is what
happens to the White cosy rosette (vintage-white-cosy-rosette-8, count rule +353 %): its Rnd 3
spacer bars, 6.4 % crowded at the natural size with the corrected need and no contact (then already
"blocks flat" under tol 0.10), read 0.001 % with contact, and it blocks flat at its natural size
0.83 — the sim says its fullness is taken up in the plane; the count rule and audit 1's doubts
disagree, and with no blocked swatch neither is evidence. (4) k is one constant for all yarns and
stitch types; the stitch widths are nominal. (5) The real fix is wider contact: a repulsion between
every pair of neighbouring stitches along the course (closer than their widths), across slack bars
and between stitches with no chain between — and between neighbouring rounds — so that no chord in
the plane is left undetermined. Until then a round whose fullness the sim absorbs in the plane is
the sim's claim alone.

**Disagreement flag (2026-12-09).** The blocked verdict is never silently at odds with the analytic
stitch-count rule (flatness v0.4.4, `analyzeFlatness`). When the verdict is "blocks flat" or "firm
pinning" and the count rule classes any judged round ruffle or cup (beyond its own tolerance), the
result carries `disagrees: [{round, countClass, e}]` and the message adds "The stitch-count rule
reads Rnd 4 as 353 % over flat (ruffles); the simulation finds room for it in the plane. The two
disagree — a swatch would settle it."; likewise when the verdict is "will not block flat" and the
count rule calls every judged round flat. It changes no verdict. The two models are not independent
of each other's blind spots (audit 1): the flag marks exactly the pieces where one of them must be
wrong, and the view says so beside the verdict ("— the stitch-count check disagrees"). The lab's
count rule reads circles only (issues F2), so the lab flags rows and polygons less often than the app.
* **named "not judged: taut chains"** — a round with a taut bar pulled more than t1 past its nominal
  length, or drawing its two stitches into each other by more than compression_tol of their need. A
  taut chain is held by the pins or by a later round worked into it; its stretch cannot be read as
  fabric stretch (chain rest lengths are nominal: reading them so called flat designer pieces cups —
  roll wheel, split legs, the framed snowflake), and how close it draws its stitches cannot be read as
  fullness (the network has no contact to hold them apart: the White mat's leaf chains, running out
  and back, draw their stitches onto each other in a piece made and blocked flat). It counts as not
  compressed.
* **named "not judged: loop length"** — a bar the design draws as a *loop*: two or more chains longer
  than a half circle over the span the reference embedding gives it (`ChainBar.loop`). Neither its
  crowding nor its length is judged — with no contact and no bending the plane cannot tell a designed
  arch from excess chain (the Priscilla plate doily's Rnd 9 loops draw their stitches 54 % into each
  other at the natural size in a piece made flat). A round with nothing else to judge it by is not
  judged for that reason.

(Tried and rejected, 2026-12-08, on the blocking references: the chord against the whole rest length
for every bar, a half-circle arch allowance for longer chains, and a taut bar's stretch as fabric
stretch — they read designed loops, the cone star's arches and the loop rose's ch-7 loops, both made
and blocked flat, as ruffles, and nominal chain lengths as cups.) The limits, plainly: excess chain is
never judged (a round of over-long loops reads "not judged", see the transition suite,
`transitions.test.ts`); a tight bar is judged only through what it does to the fabric around it (12
dc with no chain between on 12 dc cups; with ch 1 between, its taut chains are named). The fold check
counts crossings among a round's bars (straight segments) when it has no fabric segments. A round
with two or more stitches and nothing judged — or worked into a ring — is *not judged*; the message
names rounds by reason ("Not judged: Rnd 1 (worked into a ring, its stitches slide on it); Rnd 3, Rnd
5 (its chains are pulled taut: …)"), and a piece none of whose rounds can be
judged has the verdict **not judged** (never "blocks flat, 0 %").

*Contact and order (circle embeddings, 2026-12-05 round 5).* The relaxed energy adds, per round,
for each pair of consecutive counting stitches (a, b) (travel stitches and arm stitches aside, the
pair in the round's working order) of which one is a fan stitch, a stitch worked into a loop's chain
itself (N33, 2026-12-22) or anchored in either: with m the
midpoint of their first anchors and σ the round's working direction about the centre, the turn
θ = angle from (a − m) to (b − m) taken in direction σ; when θ < 0 (b has swung past a) the
energy ½·k·(s·ρ)²·θ², ρ the drawn mean distance of a and b from m, k = k_course·`order_stiffness`
(10) / mean width. It holds a fan's stitches in working order round its loop — a fan cannot swing
over its neighbour (the picot rosette's pinwheel) nor curl past its own loop (the point star's shells
in the valleys) — and is zero for every piece drawn in order. Pairs are drawn from the reference
embedding (included where the turn is positive there). Past a forward cap θc = min(π − 0.01,
max(3π/4, (θ0 + π)/2)) (θ0 the pair's drawn turn) the pair pays ½·k·(s·ρ)²·π²·((θ − θc)/(π − θc))²,
which meets the turned-back value at θ = ±π: the energy is continuous across atan2's branch cut, and
a pair turned back past −π no longer drops to 0 (2026-12-08, audit §1.1 Problem 3). *Fade at the
pivot (2026-12-10, issues P18).* With u = a − m and v = b − m, the pair pays f(θ)·ψ(|u|/δ)·ψ(|v|/δ),
f(θ) the energy above (turned back, past the cap, or 0), δ = ½·s·ρ (`ORDER_FADE` = 0.5) and
ψ(t) = 3t² − 2t³ for t < 1, ψ = 1 from t = 1 on. Where both tops are at least half their drawn reach
from m the energy is exactly the one above; closer, the contact fades out, reaching 0 (with zero
gradient) when a top is on m. The turn about m means nothing there: without the fade θ flips by π as
a top crosses m — an energy jump — and its gradient grows as 1/|u|, which stopped the blocked solve at
its first line searches (docs/blocking_solver_convergence_2026-12-10.md). The energy is C¹ in the
positions except at θ = ±π (the continuous ridge above). The blocked solve allows 50 energy
evaluations per line search (the optimiser default is 20; a solve whose line searches all end within
20 is unchanged by this). The blocked result carries a convergence
report (the shown solve converged within 10 × gtol or not, its largest gradient component over the
free coordinates relative to f_taut, its iterations; and how many of the search's solves converged),
and the blocked view says so beside a verdict whose shown solve did not converge. Compression
C(s) = the largest judged round compression; stretch S(s) = the largest judged round stretch (judged
strain: course, else bars, above).

*Ring contact* (N9, 2026-12-09; blockflat.ts `ringPairs`/`ringEnergy`). Rings made mid-round are
covered discs of diameter D = (R + 2)/π cover-stitch widths (R its chains); two neighbouring rings
of one round (the last and the first too, in a closed round of three or more) closer than (Dᵢ + Dⱼ)/2
pay ½·k·gap² between their centres (the mean of each ring's chains and cover), k =
k_course·`ring_stiffness`/mean diameter, shared among each ring's particles. Pins on one ring move
together with the pin-out size (`ringPinAnchors`). In the verdict, rings still overlapping by more than
`fold_tol`, or touching (most of a round's pairs within 0.5 %) while needed > t1, are *crowded*: they
stand up out of the plane ("its rings are crowded", reason `rings`).

*Side fullness* (2026-12-10; `sideRuns`). A run of three or more counting stitches of one round all
worked into row ends (`part: "side"`) is compared, in the blocked state, with the side it covers
(the summed distance between the row ends it is worked into, plus half the end rows' heights): a run
too full by more than compression_tol and t1 is firm pinning, beyond t2 "will not block flat" ("Row k
is N % too full along the side it is worked on"). Round corner-to-corner tiles (N23) the row-end nodes
stand up to a tile away from the sides they mean: there the side is the run's stretch of the border's
reference curve, corners included, scaled as the way between its row ends is (`tileSide`). A border of
such a piece whose corners were not found has no layout: "will not block flat" is then not said but
"not judged", with the round named (`c2cUnlaid`; app only, as side fullness is).

*Row fullness* (N50, 2026-12-22; `rowFullness`). A row of three or more counting stitches, each worked into
stitches of one other round (none into a chain space, a ring or a row end), is compared, in the blocked
state, with that round: too full by (Σ widths − 2π·h̄)/E − 1, h̄ its mean stitch height, E the length of the
round it is worked into (its nodes in order, slip stitches aside). 2π·h̄ is what the outer edge of a strip of that
height gains in a whole turn, more than a flat row can turn. Judged and worded as side fullness is, by the same limits
("Row k is N % too full for the row it is worked into"); of the two the fuller is named. (A row's wale rest lengths
are its layout's distances, N8, so a last row of twice the stitches, its end stitches drawn 60 mm long for 6 mm of
height, held no strain and read "blocks flat, 1 %".)

*In-plane waves* (N29, round 10; `waveRounds`). A solid round (at most `WAVE_SOLID` = 10 % of its
nodes plain chains, at least 24 drawn stitches, not a ring or loop round, and classed ruffle by the
count rule) whose stitches are too many for their room waves in the plane with its springs near rest:
its windowed sinuosity (windows of a sixteenth of the round) against the reference embedding's, less
what its own course stretch accounts for. A wave above `wave_tol` and above needed (needed ≤ t2) is
firm pinning beyond t1, else blocks flat with a note; on its own it is never "will not block flat" —
when the piece is pinned at its natural size (s* = s_n), where the pins press the wave out (every
evidence piece with such a round, White's tidy, the trefoil, the fringe wheel, the gap wheel, the Irish
rosette, is). A round still waving beyond t2 when the edge has had to be pulled out beyond the natural
size (s* > s_n) is fullness the pins did not take up: "will not block flat" ("Rnd k still waves in the
plane with the edge pinned out N % beyond its natural size — its outline M % longer than its shape: it
would ruffle"), as a row too full along its side (2026-12-08, follow-up to audit §1.1 Problem 1: with the
edge measured from s_n, the hyperbolic plane — s_n 1.08, s* 1.28, Rnd 6 waving 89 % — read firm
pinning, rescued by this rule; the Dillmont hexagon, s_n 1.10, s* 1.20, wave 21 %, reads will not as
before the audit).

Natural size and s*. The *pin pull* f(s) = (dE/ds)/Σ|T − c| (E the network energy of the relaxed
state, the derivative through the pin targets: Σ_pins ∂E/∂x_p·(T_p − c)) is the mean outward force
a pin holds; the pins are *taut* when f ≥ k_course·stiffness(ch)·`taut_strain` (the force that
stretches a chain by taut_strain = 0.02). The natural size s_n = the smallest s in [s_lo,
`s_max`] at which they are taut, s_lo = `s_min`·min(1, ρ_fit/ρ_drawn) of the pinned round (ρ_drawn
its E2 radius, ρ_fit its v0.4.1 flat stitch-top radius, `CircleFit.rho`, spec/flatness.md; 1 when
the piece is not drawn on circles or the round has no fit), raised to the *arm reach* when pins
are worked into the tips of arms (lab/SPEC_NOTES N25: the median over those pins of |tip − c| /
|T − c|, so an arm is never pinned inside its own straight length): solve s = 1; if taut, solve s_lo (taut
there: s_n = s_lo, bound "min") else bisect down; if not taut at 1, solve s_max (still not taut: s_n = 1, bound "ref") else
bisect up; `search_steps` warm-started steps each. Then s* = s_n when C(s_n) ≤ `compression_tol`;
else the smallest s in (s_n, `s_max`] with C(s) ≤ compression_tol (s_max first — still compressed:
no s*, "will not block flat" — then `search_steps` bisection steps). *Absorbed fullness*: s* = s_n
also when C(s_n) ≤ `t2`, the most compressed round is not the pinned round, and the pinned round's
analytic class (v0.4.1) is neither ruffle nor "flat after blocking" — an over-full inner round inside
a flat edge is pressed out by the pins, not pulled out by them. needed = max(s*/s_n − 1, S(s*), C(s*)
when C(s*) > compression_tol) — the edge stretch is measured from the natural size s_n, as the
message ("pinned out N % beyond its natural size") says (2026-12-08, audit §1.1 Problem 1: it was
s* − 1, from the chart's reference size: a lace piece taut at s_n = 0.80 pinned to s* = 1.00 read 0 %,
a piece with s_n = s* = 1.21 read 21 %): a pressed-out fullness counts as firm pinning ("Rnd k is N % too full —
pinned at its natural size, the fullness is pressed out"), so the verdict lines are unchanged.
(2026-12-05, `docs/blocking_research.md` §11: the search used to pull an over-full inner round out
from the edge — rosette-8's Rnd 3, +20 % by the count rule, needed s 1.03 to shave its compression
from 11 % to 10 %, which drew the scalloped edge into a straight-edged star; and lace whose flat
stitch-top radius is smaller than the drawn one, ρ_fit/ρ_drawn 0.72–0.97, came taut below 0.85 and
was clamped there, P7. The cups, cone, sphere and hyperbolic plane have ρ_fit = ρ_drawn — their
s_lo stays 0.85 — and the hyperbolic plane's edge is analytically ruffle, so it is not absorbed.)
(Before 2026-12-04 the search took the smallest s with C ≤ tol, which for nearly every piece was
s_min = 0.85: in the plane a bulging course hides its compression, so lace was shown pinned 15 %
inside its natural size and crumpled; `docs/blocking_research.md` §P7.) The readout states s* as a
share of the chart size and where the pins come taut ("pinned out to 103 % of the chart size; taut
at ≤ 85 %"; "… the smallest tried; it comes taut smaller still" when s* = s_n = s_min).

* **will not block flat** — C(s_max) > compression_tol ("Rnd k stays N % too full even when pinned
  out: it would ruffle"; the state shown is the solve at s_max — before 2026-12-08, when s_n itself
  was s_max, the last bisection step below it was shown); or more than `fold_tol` of a judged round's fabric course segments cross in
  the pinned state ("folds over itself"; a round worked into a ring is not judged here either: 24 sc
  in a ch-8 ring bunch on it, a compliance the network lacks — the White fringe wheel's Rnd 1, 30 %
  crossed, was reported as a fold before 2026-12-04); or needed > `t2` ("would have to stretch N %: it would cup", or
  "the edge would have to be pinned out N %");
* **firm pinning** — t1 < needed ≤ t2;
* **blocks flat** — otherwise;
* **not judged** — no round of the piece can be judged (above).

Pins and their count (2026-12-08): fewer than two pins hold nothing out, so the piece has no verdict
(`NO_LAYOUT`) — a project's too (it used to be solved and could read "blocks flat").

Convergence (2026-12-08, audit §1.1 Problem 3). The blocked solves use the L-BFGS option `strict`
(lbfgs.ts): a line search ending on a step of 0 is a failed line search (memory refreshed, or
`stalled`), never "converged" by the relative-decrease test; the first step after a memory refresh is
scaled like the first one, min(1/|d|, 10¹⁰) (scipy's L-BFGS-B uses 1 there); a trial step with a
non-finite energy caps the later steps instead of marking the interval bracketed; and MINPACK's
cubic step guards the square root of a negative and the all-zero scale. A solve stopped with its
largest gradient component within 10 × gtol still counts as converged, and says so: `FlatSolve.loose`
and `FlatBlockResult.convergedLoose`. The free grower keeps scipy's behaviour (its placements are
checked against the lab's scipy runs), as does the snowflake generator, whose pattern text depends on
it.

Layers and the fold metric: the crossings counted are those among one round's own fabric course
segments, so they are always within one tier; segments of different tiers (E2L) crossing — a petal
of tier 2 lying over a loop of tier 1 — are overlap, never a fold, and are not counted. Within a tier
a round's crossings count as for any piece. (The per-round count is unchanged; what E2L changes is
that a behind round is no longer drawn outside the tier in front of it, so the solve no longer has to
pull it in through that tier.)

Thresholds in `sim_config.json` `blocking` (compression_tol 0.10 = the count rule's tol; t1 0.10,
t2 0.20, fold_tol 0.20, deep_relief 0.35, taut_strain 0.02 — fold_tol,
deep_relief and t1/t2 were set after looking at the corpus:
`docs/sim_corpus_report.md`, decision 39).

### 7.4 On a table (viewer only, TypeScript only)

The reference embedding of the shown rounds, lifted by the deterministic ½·perturb_eps·w̄·(1 +
sin(2.399963(p+1))), relaxed in 3D with the table energy of `table.ts` (weight 0.002 per particle,
one-sided penalty, table at −1e-3). The view itself is not used by `simulate()` or a verdict, but the
same table energy is: a project's shape report rests each piece on the table (`restOnTable`, rest.ts,
P12) and judges every piece's shape class and the project's `overall` verdict from it (decision 36).
(Corrected 2026-12-08, audit §1.4: this section used to say "never used by any verdict".)

**Hollow pieces stand in their free shape** (2026-12-23, `standing.ts`, the 3D view only). With this weight and these springs every bowl, basket, tube and
ball slumps, and what a real one does is not measured (decision 128). For such a piece the view's "On a table" is not this solve: it shows the state of the Free
view (the better of growth and own form), rigidly set down, with the words "Free shape, set on a table. The app doesn't know yet how much it
would slump." Shape word and measures are the free shape's. A piece is hollow when (a) it is worked in rounds only, has no chain spaces, project,
outline, spine or ring made mid-round, at most 4000 stitches, and its own form (each round on a circle of its own length, risen √(h² − ΔR²)) rises at least
0.35 of its largest radius (FORM_MIN_RISE, the limit from which the Free view starts there); and (b) its finished free shape is a cup (section 5) with W < tau_flat,
no round waving. Every other piece keeps the solve above. Way up, read off the finished shape and kept for its earlier rounds: with a last round
at least half as wide as the widest one (a mouth), that round up, unless the foot, what lies within one stitch height of the lowest point, reaches less
than tan 10° times the height of the centre (a pointed cone: mouth down); otherwise the end with the wider foot down. The free axis is vertical and the
lowest particle at z = 0. `createSim({ table: true })`, `restOnTable` and every report are as above.

**Which side is outside** (2026-12-23, `formStart.ts`, the 3D view only; decision 133). A shape and its mirror image have the same energy, lengths, shape word and
measures, so the solve does not know the right side of the fabric. Pieces the Free view also starts from their own form, and those worked in rounds from a foundation
chain, are shown with the right side of round 1 outside: with every round r read in the direction it runs in the flat layout (right side up), area vector a_r
and middle c_r, a state with Σ (a_r + a_(r+1)) · (c_(r+1) − c_r) > 0 climbs towards its right side and is mirrored in z. The own form is started climbing the other
way. "On a table" sets the same shape down. Flat pieces, lace, `simulate()`, the blocked and table states and every report are as before.

### 7.5 Stuffed (viewer only, TypeScript only)

An estimate of a closed piece filled with stuffing (`stuff.ts`, `closedSurface.ts`, `skirt.ts`, `ovalStart.ts`, `brim.ts`, `flap.ts`). Not used by
`simulate()`, the free, blocked or table states, or any verdict. No spring constant changes.

**Which pieces.** Decided from the graph. The rounds must start at a magic ring, a ring of at most
8 chains, or a foundation chain worked round both its sides, have no chain spaces, and each go once round the round below in order. The last round is
closed when it has at most 8 stitches (drawn shut with the yarn end, the generator's `endMax`).
A piece with a wider last round is open: it gets no stuffed state unless the person asks to see it
"as if sewn onto something flat". A flat fan then closes the opening, and the piece is shown standing
on it. Every other piece is shown the way it was worked, round 1 down. In a project each piece that
closes by itself is filled. A part worked in plain rounds all round one round of such a piece (a skirt, a brim,
a frill; at least three stitches in four of that round used) is hung on it, see below, and so is a part worked in plain rows on
the open last round of a piece shown as if sewn on (an earflap). The others are left out.

**Surface.** A fan at the magic ring. Between rounds, stitch k is joined to its anchors, and each
gap between neighbours is filled with triangles, so an increase shares an anchor and a decrease
spans two. A flat fan to the mean of the edge closes the last round (and a chain ring). A foundation chain is an
opening that round 1 closes from both sides. Turned rounds
are read backwards. The surface is accepted only if every edge is met once in each direction and
V − E + F = 2.

**Energy.** One term per closed piece is added to the spring energy of §3:

E_fill = ½ · k · V0 · (V/V0 − 1)²,  V = (1/6) Σ a · (b × c),

never below zero, so nothing runs away (a constant pressure −P·V does: the springs grow as R², −P·V
as −R³). The filling's pressure is p = k(1 − V/V0). **V0 is not an input.** It is adjusted (secant on
ln V0) until the fabric's mean stretch, Σ|d|/ΣL − 1 over the piece's course and wale springs, is the
asked value to 5e-4. So the absolute stiffness of the yarn drops out, and k = 0.02 only sets the
solver's path. Light is 3 % and firm 8 %. **Both are assumed** until swatch tasks 2 and 12 of the
gauge sheet are measured.

**A wide flat ring** partway up (the underside of a mushroom cap) is puffed into a ball by an even
filling. In life packed fibre also resists a change of shape: it carries shear, which air does not.
Straight chords through the inside of the piece's own form, from stitch to stitch, stand for that:

E_shape = ½ κ Σ (d − βL)² / L,  β = Σd / ΣL,

d a chord's length now and L in the form. Growing evenly costs nothing, so the pressure and the wall
tension stay those of E_fill. κ is fixed before each solve so that the shear stiffness is G = µ·P:
κ = 5µ·s·Σ(k_q L_q)_fabric / Σ L_chords, from the pressure an even stretch s needs (3PV = s Σ k_q L_q). In the
solved shapes G/P is µ to within about 6 %. **µ = 3 is assumed** (`PACKED_SHEAR`). The pressure in a loose mass of fibre grows as
its density cubed (van Wyk 1946), so its bulk stiffness is at least 3P, and a Poisson's ratio between 0
and 0.3 makes G 1.4P to 4.5P. The ratio itself is not known for toy filling.

The term is used only for a piece with a flat ring. `flatRing` is the width of its flat rings as a share
of the widest radius: a step counts nothing where it goes out half as far as up, and in full from two
and a half times; a disc at a closed end does not count. µ rises smoothly from 0 at a share of 0.25 to 3
at 0.55 (assumed; chosen so that no shape jumps, `docs/audit/2026-12-23-stuffing-2/models.txt`). With µ = 3 on every piece
most would come nearer to their drawing, but the textbook ball would turn from 66 × 49 mm into 66 × 43 (light).
So ordinary pieces keep the even filling.

The last round, when drawn shut, has course springs one yarn thickness long (a third of an sc's
width) and one more from its last stitch to its first. It is left out of the mean stretch.
In a spiral, round 1 has one more course spring from its last stitch to its first (one stitch long): the two are
neighbours in the fabric, and without it the first stitch sank up to 3 mm below the ring.
From round 2 on, the step from the last stitch of a spiral's round to the first of the next is one stitch long, and the bending
springs across it two (2026-12-24, `docs/audit/2026-12-24-spiral-seam/`). The reference lays every round as a ring of its own, so that
step went one row up as well, 7.7 to 11.2 mm for a 6.5 mm stitch, and hats and balls gaped along it from pole to pole. A last round drawn
shut is a closed ring like round 1, and the spiral stops before it. The step now measures 1.01 to 1.03 of a stitch elsewhere (1.40 before);
widths change by -1.0 to +0.2 mm and heights by -0.8 to +2.1 mm (a hat, six amigurumi shapes), and the first stitch lies 0.9 to 2.3 mm low (0.5 to 2.5 before).

**Ovals.** The network's lengths up and across the rounds of a piece begun on a chain come from the flat
stadium layout (§4), where every round lies outside the one before. Where the rounds go straight up or draw in
they are far too long. In this view only, they are taken from the piece's own form (`ovalForm`: every
round a stadium round the chain, as wide as its count), and no longer than one stitch height with half a stitch's lean
(one and a half for a diagonal); a bend is straight. An open end shown sewn on is held in one plane, since that of
an oval otherwise arches. The flat-ring term is not used. The right side of round 1 is outside, read from the order of its
stitches (the flat layout draws an oval's rounds the other way round from a disc's).

**Parts worked into a body** (`skirt.ts`). The body is filled and settled first and then held still. A
part starts outside it at the angle its counts give, hanging towards round 1, and settles under its own
springs. A stitch nearer to the body's outline (each round's mean radius and height, turned round the
axis) than one yarn thickness is pushed out: E = ½ k_c Σ (gap − d)², k_c = 2 per mm². The part's first round may not rise
above the round it is worked into. A nearly flat part can rest in two ways, up or down, so it first hangs by a small
weight (0.01 per stitch), which is then removed. From 0.005 to 0.04 that weight changes one of the eight
tested parts, a wide cape at a neck, whose waves then fall differently (hem 11 to 24 mm below the
join). Several parts are placed from round 1's end up, each outside those before. A part whose hem stays
within 0.4 of its own length of the join is reported as bunched up. **Assumed:** the gap, and that
the part hangs towards round 1: the stitch graph does not say which way a skirt points. The graph works a part round in the
body's own direction, so one that hangs down shows its wrong side, as it would in life if worked with the body the right way up.

**A hat's brim** (`brim.ts`; only where the caller says at which round a brim begins, option `brim`: the Hats page). A brim is worked
straight on from the band, so the graph does not show where it starts, and it is never guessed. The filling ends at the
band, which is held in one plane. The hat is settled without the brim and then held still. The brim
goes on from the band, away from round 1, under its own springs, unchanged. **Every round of it is
kept round (assumed)**: solved for are the radius and height of each round, and where the chain and slip stitch of a joined
round go. It starts as wide as its counts, down an even slope.

Left free, the springs lay such a brim in waves (4 to 8 round the edge; its heights 7 to 40 mm apart, the edge 6 to 22 % narrower).
That is neither the solver nor the join: three things together do it (`loose.txt` there). The filling stretches the band by about 5 %, the brim's
own rounds not. The springs resist the fold at the round worked into the front loops as if the fabric ran straight on.
And the designer's counts go up in steps (six more, six more, none), so that the pattern repeats, and each step is a small fold.
With even counts (11 more in every round, 0.92 of the flat rate), that fold free and a band of its own size, the same springs keep the
brim calm, its edge within 0.5 % of its counts, with bending 0.2 to 20 times as stiff or in proportion to the angle. With one of the three back, it
waves again. But waves save only 0.0002 to 0.001 (k_course·mm) a stitch, what the table's assumed weight (0.002) does over
half a millimetre. So weight and stiffness decide whether a brim ripples, neither is measured, and the page says so. The counts lie within 9 % of
an even slope, inside the 10 % that the flatness rule takes as flat.

The edge comes out within 1.1 % of the counts (34 hats), its drop within 9 mm of an even cone's. From other starts the width stays within 6 mm.
The height has more than one resting place: a nearly flat brim can as well be turned up, at the same energy. The start used gave
the lowest energy found for every hat.

**Flaps on an open edge** (`flap.ts`; found from the graph, nothing has to be asked for). A flap is a part whose rounds are all rows, without
chain loops, with its first row on stitches of the last round of a piece that is shown as if sewn on, and every other
row on the row before. The piece is filled and settled without it and then held still. The flap starts on the wall carried
on straight down: each row centred over what it is worked into, its stitches side by side by their widths, one row height further on. Then
every stitch is free under the flap's own springs; there is no contact and nothing else holds it.
In eleven hats that start comes to rest in under 0.2 s a flap, with every row as long as its counts and the flap within 2 mm of the wall carried on (3 mm on a
spiral, 4 mm on the longest). That is not luck: a straight row that keeps its length on a round edge can only go on along the wall, like a strip bent round a tube.
**Assumed: that start.** The springs hardly resist a slight bend, so a flap started 20° inwards keeps 80 to 97 % of that lean, one started 20° outwards
mostly 55 to 90 %, at an energy as near to nothing. Weight, a head inside and the curl of the fabric's own are not in it. A tie (a chain after the last
stitch, or a part worked into a flap) is left out. An ear, in rows on an earlier round, is left out as before: the graph does not say which way it stands.

**Start and order.** The surface of revolution of the piece's own stitch sizes (`formOf`; an oval's `ovalForm`), right
side outside. Every piece is filled to 10 % first and then let down (or adjusted) to the asked
stretch: filled lightly from the start, a piece can keep a fold.

**Checks** (`stuff.test.ts`; `docs/audit/2026-12-23-stuffing/` and `…-stuffing-2/`): volume of a sphere and a prism;
gradient against finite differences; an even net stays a sphere with wall tension p·R/2; a tube is
pulled twice as hard round as along; one shape from different starts (to 0.7 mm; in the pucker of a top drawn shut, single stitches differ by 1 to 3 mm); bending 3× stiffer or softer;
the chords' gradient, G/P, and no pull on an even growth; no stitch of a hung part inside the body.

**What the shape rests on.** With the stretch held, three times more or less bending or shear
stiffness, or all stretch stiffness together, moves width by at most 0.6 % and height by at most
1.9 %, except where the centre of a pointed start flips in or out (3 mm, 5 % of one height). The
ratio between stretching along the rounds and up them matters more: 3× either way moves width by up
to 6 % and height by up to 8 % at firm. That ratio is not measured (swatch task 2).

With a flat ring the assumed µ matters more: at µ = 1 and µ = 9 the five test pieces are 4 to 12 mm taller and 3 to 9 mm
lower (light) than at 3. Another model, a soft solid of the piece's own form pressed in 1.15 to 2.5 times too large, gives
heights in much the same range (`models.txt`).

**Limits.** The filling cannot be packed harder in one place. A flat closed end (a base) still domes. A closed
piece does not touch itself, and there is no gravity: a hanging part's edge sits lower in life, most of all a wide flat one.

### 7.6 On a ball (viewer only, TypeScript only)

Ball lace (an ornament) shown on the balloon it is stiffened on (`onBall.ts`). Not used by `simulate()`, the free, blocked, table or
stuffed states, or any verdict. No spring constant changes.

**Which pieces** (`ballOf`), from the graph alone. In rounds from a ring, with chain loops, and either
The limit of 4000 stitches for a project that is assembled does not hold here: nothing is grown on a balloon, and 4114 stitches settle in about 2 s.

* two pieces, the second worked into the first one's last round in its own last round, and nowhere else, all the way round (no stretch
  of that edge longer than a third without a join); or
* one piece that closes again: its last round, stitches and chains side by side, fills at most 0.2 of a flat circle at its distance from the
  centre along the links (`CLOSED_AT`; an opening 60° wide fills 0.19). A last round of at most 8 stitches is drawn shut, as in §7.5.

Flat lace fills that circle: 0.31 is the least of the 292 such pieces in the library and the fixtures, none of which is taken. Any other piece gets a reason: rows, not begun
on a ring, solid (that is stuffed), open, two pieces not joined all round, other pieces.

**Shape.** Every particle x_i stays on a sphere of radius R round the origin, x_i = R·y_i/|y_i|, and the spring energy of §3 is least over y (L-BFGS).
The balloon only holds the stitches out: they slide over it, and no contact between threads is in it. The yarn's middle lies half a
thread above the balloon, whose size is stated as 2R − thread. Start: down from its pole by a stitch's distance along the links, round by the
piece's own flat layout; the second half turned over and round until its joins lie on the loops they are worked into. If they run backwards round the
other half (`corresponding`), both right sides are outside. If they run forwards (`next`), one half can only lie there inside out, and the
report says so.

**A spiral's turns** (`spiralSteps`). In a piece worked without joins the last chain of a turn and the first stitch of the next are one step apart, as
any two neighbours on the thread. The network measures that step over the closed ring of the reference layout, as a step up into a new round (N31): 8 to
16 mm in a mesh whose other steps are 2 mm, so the last loop of every turn hung loose and a slit stood open from pole to pole. From round 3 on that link
and the two bends across it get their length along the thread, here only: 43 library and corpus patterns have such turns (`spirals.txt`), and their flat
results stay as they are until swatches are made. The drawing needed nothing: it leaves a strand out only where its ends lie over four stitches apart.

**Which balloon.** The push of the balloon is dE/d ln R = Σ k_q e_q d_q / L_q over all springs (d the length now, e = d − L, 0 for a loose chain).
The *pull* on the lace is that over Σ k_q d_q of its yarn links (course, wale): the even stretch that would push as hard. Squeezed links
count against it. On a small balloon the lace carries nothing (0.0 % at 5 % below the suggested
size); from there on the pull grows fast and evenly, by 0.7 to 0.9 of a balloon's own growth (`pull.txt`), so the size is well defined.
Suggested: the size at which it is 2 % (`blocking.taut_strain`, what makes a pin taut in §7.3). The range begins where it is a quarter of that,
and ends where a round's mean stretch reaches 10 % (`blocking.t1`, the limit of easy blocking). Found by bracketing, 7 to 24 solves.

**The same in every browser.** The last digit of sines, arc tangents and logarithms is not the same in every JavaScript engine, and settling makes up to 0.14 %
of the size out of it (measured on 24 balls, Node 22 against Chromium 158). The lace ball designer chooses by these sizes, so what goes into the solver (rest lengths, the
start's directions, the sizes tried) is rounded to 2⁻²⁰; the solver itself adds, multiplies and takes roots only, which are exact everywhere. Since then the
same 24 balls and 60 drawn ones come out alike to the last digit. The size shown for a ball changed by less than 0.15 % through this.

**Rounds that do not fit.** At the suggested size a round stretched more than 6 %, on average or along itself, is *too narrow* for its place; one
squeezed along itself by more than 2 % is *too full* (its stitches side by side; loose chains say nothing). Rounds with less than 2 % of the yarn, and a round drawn shut and the
one before it, are not judged. A round is named only when it is 0.15 of a per cent beyond a limit: settled from starts a hair apart, stretches scatter by that
much. (Round 7 of Merry-go-round is squeezed by 2.0 to 2.1 %: at the limit, not named.) **Assumed:** these limits and the quarter. A mesh of loops forgives a round too wide: the loops open the other way
and the ball is bigger, still even.

**Checks** (`onBall.test.ts`, `docs/audit/2026-12-24-on-a-ball/`): every stitch at its height; the pull against dE/d ln R by finite differences; right side out for both kinds of
join; one shape from up to seven starts (0.54 mm rms at most over all stitches; single loops flip, up to 8.5 mm); a spiral's turns close; rounds
spoilt on purpose are named.

**Limits.** The shape shown is on the balloon. Whether the ball keeps it once the balloon is gone depends on the stiffener, which is not in this, nor is the
rubber giving way. How a thread stretches is not measured (swatch task 16). The height of the poles, where many threads lie over one another, is not modelled.

### 7.7 Pieces sewn together (viewer only, TypeScript only)

The Stuffed view of a pattern with sewing lines (`toy.ts`; spec/project.md 3.y). Everything is read from `graph.sewing`; `simulate()`, the free, blocked, table and
ball states and the verdicts never use it, and a pattern without such lines is shown as before.

**Each piece by itself.** A stuffed piece is filled as in §7.5, its open end closed by a flat lid, always evenly (µ = 0): the packed filling holds a piece to its own
form, and the form of counts that go up by six, then none, then six is much too squat (a head with a neck came out a fifth too low). A piece sewn on `flat` is not solved. It is a sheet
folded at both sides: every stitch lies as far from the first ring as it was worked, each round an arc round the ring, half in front and half
behind, 0.3 stitch widths either side of the middle. A piece `laid flat` keeps its rounds as circles. Pieces of one definition are shaped once.

**Start.** A part is begun from its outline (`puff.ts`): every round a circle, with the same springs and the same filling, solved in a few milliseconds. From there the solve above takes a fifth of the time or less and
ends in the same shape (under 0.1 mm for heads and bodies; a long thin tube may lie bent by a few millimetres after the one and straight after the other). Other stuffed pieces start as before.

**Placing**, the piece it is sewn to first. The surface normal at the seam is the mean over the triangles within about the part's own radius.
* *Open edge.* The part's axis lies along the normal. Each stitch of its last round moves along the normal until it lies 0.3 stitch widths off the surface; the mean of these moves
  shifts the whole part, the rest fades out over 2 radii.
* *Pointing.* The middle line leaves the surface along the normal and turns smoothly to the direction asked for within 2.4·θ·ρ (θ the angle, ρ the radius at the seam, so that the inner side of the bend is not
  squeezed); a part more than five radii long turns over 0.7 of its length. If a stitch away from the seam came nearer to the piece it is sewn to than half a
  stitch, the part turns only as far as it can: it rests there (`resting`).
* *Shut edge.* Near the seam the tube's section goes over into a flat edge half its stitches wide, and it folds over there within 0.6 of a round, like a hinge. When it hangs, its inner side goes nearly straight down from the seam.
* *Flat.* The sheet stands on the line between its two ends and turns only round that line. Pointing down it goes on step by step, half a stitch clear of the surface: it hangs over what
  is below. If something is in its way it turns back, straight out at the most: a wide ear whose lower corners touch the head beside its own seam stays upright. Cupped, it is bent round its middle
  line until its ends lie where the pattern says.
* *Edge to edge.* Along the axis of the other piece; the two last rounds are brought to the same ring, fading over five rounds.
* *Laid flat.* Every stitch as far along the surface from the middle as it is from the first ring.

The object then stands on its lowest stitch and opens from the front.

**Checks** (`toy.test.ts`): every edge lies on its surface, neither floating nor buried; left and right mirror each other to within a stitch (a spiral climbs half a round from one side to
the other); parts of one definition have the same shape; `buried` lists any stitch of one piece inside another, away from its seam (none in the sixteen animals); lengths in a bent part change
by less than a tenth on average.

**Assumed, not calculated**: the bend at the seam and its length, that a part keeps its shape while it is sewn on, the thickness of a pressed part, the hinge of a shut edge. No weight: an
arm rests on the body only because it is told to point down. The seam does not pull the two surfaces in, and parts do not push each other aside. The gaps between
the stitches are drawn in the yarn's colour, not as stuffing: such pieces are worked tighter than the stitch sizes of the yarn sets say.

### 7.7a Bent on purpose (viewer only, TypeScript only)

Parts made by `core/anything` (from a drawing or a 3D model) may have uneven rounds, whose increases and decreases are placed so that the part comes out bent. The network of
§7.1 takes every round for a circle and lengthens each wale and shear spring by how far its stitch would lean there; that works such a bend out of the fabric again. For
these parts (`bent.ts`) the wales, shears and wale bends get the plain sizes of the stitches instead: height h, √(h² + w²), 2h. Everything else (stiffnesses, filling µ = 0, the asked
stretch, the straight start) is as in §7.5. The start knows nothing of the wish.

*Used only where the pattern's `source:` line says `generated (from a drawing)` or `generated (from a 3D model)`* (`StuffOptions.asWorked`), and there only for pieces that have uneven rounds. No
other pattern changes. Two starts, the straight one and the wished-for form itself, end in the same bend (tubes of 15 to 28 mm radius, bends of 60 to 120°), so the
result is the fabric's own.

A tube worked for a bend θ comes out with about 0.8 θ (θ = 40°) to 0.55 θ (θ = 80°) between the directions of its two ends; with shear three times as stiff 0.7 θ. The planner therefore
works a part for a bend 1.3 times as strong (`core/anything/bend.ts`), limited so that the inner side cannot meet itself. **Assumed, not measured**: that crocheted fabric bends as this network does. Nothing
has been tried in yarn.

For patterns of this page a part told to point somewhere leans at its seam only: it turns within 1.7·θ·ρ, however long it is, instead of 0.7 of its length (§7.7), so that no long part shows a curve
that is not in its stitches. The turn itself stays assumed.

A bent part sewn on by its open edge is set by the plane and the middle of that edge, not by the middle line of the part.

### 7.8 On a form (viewer only, TypeScript only)

Stiffened lace on the cone, bell, egg or jar it is dried on (`onForm.ts`; the shapes: `core/form/shape.ts`; the header `form:`, notation.md 1). What 7.6 does
for a ball, for any round body. Not used by `simulate()`, the other states or any verdict; no spring constant changes; `onBall.ts` is not touched, and balls
come out as they were, bit for bit (24 designs, positions and texts hashed before and after).

**Which patterns.** Those that say so. What kind of form lace fits cannot be read from its stitches: the first half of a ball, a wide bell and a flat doily
with a rim differ by what the maker had in mind. Every piece needs a form of its own (`flat` for one that lies on the table), is worked in rounds, and begins on a
magic ring, or, for a jar, on a ring of more than 24 chains. Anything else gets a reason.

**The surface** is a curve turned round an axis: distance from the axis r(s) and height z(s) at a distance s along it from where the lace begins, in a table with a
step of half a millimetre, corners rounded over 1.25 mm either way, all entries rounded to 2^-20; between two entries a cubic. The unknowns are planar, y_i: |y_i| is the distance
along the form, its direction the angle round it, x_i = k (r cos, r sin, z) at |y_i|/k. Only sums, products and roots go into the solver, so a form comes out the same
in every browser, as a ball does.

**The halves of an egg** end in loops, and it is these that are pinned along the line round the middle, as their pattern says, by their middle chains; half a thread's width lies between the two
halves. The stitches the loops hang on come to lie before the line, as far as a loop drawn out to a point is high (2 to 4 mm). With the stitches on the line, as it was at first, the slack loops of both halves lay
across each other in a band. The loops say nothing about the size (the ribbon holds them). Where both halves have as many, one is turned on its form, by half a loop at most, until the points meet.

**Which size.** All of the form scaled by k; the rest as in 7.6: suggested where the mean pull is 2 %, a range from a quarter of that to where a round is stretched 10 %, the same
limits for a round too narrow (6 %) or too full (-2 %). A round is named 0.4 of a per cent beyond a limit, not 0.15: rounds of tall posts between close ones (Basket egg) come
to rest up to 0.6 of a per cent apart when the size asked for differs by a hair. The designer keeps 0.3 away from the limits where it can. The pull here is measured on the links on the form alone. The stitches of the round that ends at the foot
are held there, as by pins; on a jar nothing is held, and the lace is shown standing at its foot.

**Past the foot** the surface goes on at an angle from upright found from the counts: as wide as the last but one of the edge's rounds is, laid straight, against the round
at the foot; 50 degrees at most. An edge of loops alone goes on as the form does, one that does not grow hangs straight down, a narrower one is drawn in. An edge cannot lie turned up
over the form: there a narrow one would be just as much at ease, and a person would turn it down. **Flounces**, rounds worked into an earlier round, get a surface each that leaves the form where that round
has come to lie, 65 degrees at most; the step of the thread from the round before to a flounce begun elsewhere is not a link here.

**For the designer** a draft is settled with the faster loop of 7.6 (`fastpass.ts`): the same numbers to the last bit (all designs come to the same texts), in about half the time. It gives a draft up after 12 million
steps times stitches, where a good one comes to rest within 1 to 7 million. The picture on the designer's page needs only the size that fits, not the range of sizes (`quick`). The yarn drawing puts the ring of the first round round the tip of a cone
(`placeFrames`, `onTip`): drawn as wide as elsewhere it floated over the point as a small plate.

**The ring of a sleeve** is chained loosely, as the pattern says: its chains count as long as the stitches worked into them are wide.

**Pieces beside each other.** The two ends of an egg are put together where they are widest. Pieces called flat beside a doll are an angel's: a wing on either side of the neck, by their
names, and a halo over the head. They are laid there, not sewn: the joins of `spec/project.md` do not know wings yet.

**Checks** (`onForm.test.ts`, `form.test.ts`): every stitch as far from the axis as the form is there; the slope against finite differences; a sleeve of close sc fits a jar as wide as
its stitches side by side and 2 % more; rounds spoilt on purpose are named, and no others; an edge that grows more stands out further; a flounce does not pull the lace out of place;
stopped and started again it comes to the same end; all 21 designs fit the form their header names within 1 %.

**Limits.** As in 7.6: neither stiffener nor the lace after it is taken off is part of this. An edge is not held up by anything and does not wave. Flounces count
for the pull through their first round only a little (up to 3 % of the size in a test with a heavy one); the designer looks for the size without them. A jar with a neck or a taper
is not among the forms.

### 7.9 Shawls in turned rows (both sims)

A triangle, half circle or crescent worked to and fro from the middle of its long edge is no circle and no strip. §7.1 had no drawing for it: up to
1500 stitches its flat place came from the springs' own distances (E5), above that there was none; what it got was 6 to 14 pins at its corners, and a triangle of clusters "folds
over itself". Such a piece now has its own flat drawing, its own pins and its own measure of when it is taut. **All of this happens only where the
rules below recognise one**; every other piece keeps its springs, its drawing, its pins and its numbers bit for bit. Implemented in `app/src/core/sim/shawl.ts` and
`crolab/shawl.py`; the chart is drawn from the same places (`core/chart/shawl.ts`, app only).

**Which pieces** (`findShawl`). One piece of at least 7 rows, each turned, none short; the first row all worked into one place (a ring, a loop, a
stitch); in nine rows of ten the first and the last stitch stand on the ends of the row below, on opposite sides. Then the shape is read from how the columns of stitches move
outwards. Lay every row out by its own widths with its middle at 0 (a chain of a loop takes 1, 0.95, 0.95, 0.85 or 0.75 of its width in a loop
of 1, 2, 3, 4, 5 or more). A stitch at y whose foot is at y₀ has moved by δ = sgn(y₀)(y − y₀)/H, H the height the row adds; over the rows of the body (all but the last four, or a quarter
if that is less: a border has points of its own) fit δ = A + |y₀|/R.

* A > 0.5 (and < 2.2): **triangle** with a spine; A is the tangent of the angle between the spine and the way the rows are laid on. Within 0.3 of 1 it is 1, a right angle at the
  point.
* A < −0.5: nothing. Else the ends decide, E = how far the row ends move out per height of row beyond what the columns do. E < 0.6: **half circle**, if the rows
  widen as about one point near the start (R0 < 0.35 of the depth) and the last body row is as long as half a turn, within a half either way.
* Otherwise **crescent**, if its last row is over 1.6 times as long as the piece is deep and goes round by less than 1.9 half turns.
  R0, how far above the neck its rows' centre lies, comes from how much wider the same columns are from row to row, all rows multiplied; at least 0.3 of the depth.

**Drawing** (`shawlLayout`). The start at the origin, the long edge along the top. Row by row, the stitches stand along the row's line (a triangle's two straight
halves; arcs about R0 above the neck) by their own widths, drawn towards the places over their feet: one spring between neighbours, one to the foot, 0.2 as strong (0.6 in the border), solved
exactly as three terms a line. Each stands out from its foot as far as its height reaches when it leans there; the row's distance d is their mean. A crescent's half rows are as long as a parabola in d fitted to the rows'
own lengths, so its top edge is a smooth line. Chains hang in a bow as long as they are; a picot stands out from its stitch. Only sums, products, roots and `dsin` / `dcos`
go into it. The network's wales take the stitches' own heights (not the slant that rows laid side by side as rectangles would have, N8).

**Pins** (`shawlPins`). As a blocker pins: *a wire* through the row ends along the long edge, each held at its place in the drawing (left free
to slide they bunch at the neck); *a pin in each wing tip, in every point of the border and at the end of the spine*. The points are the last row's picots, else the middles of
its fans (five stitches or more in one place), else the runs that stand in the upper half of the edge's relief, if there are at least four, at least 0.6 of `pin_spacing` apart on average, and at even distances (no gap over 1.7 of the usual one; 2.6 for picots
and fans, which are points by their stitches). An edge without points has a pin about every `pin_spacing`. Points stand at even distances, equally far out, the wings as each other's mirror image; the spine is one of the
points, or stands half way between two.

**Solve and verdict.** §7.3, with three differences. *Taut* is read from the yarn: the mean stretch of all courses and wales, slack loops too, as the
force of a chain stretched so. (The mean pull on a pin says little: a shell pulled out by one pin pulls hard on that pin while the shawl is slack.) The sizes tried are 0.9 to 1.2 of the drawing, which is made from the stitches'
own lengths. The solver stops at a residual of 3·10⁻⁴ instead of 10⁻⁵, looks back 8 steps, and the size is found in 4 steps: thousands of loops hang free, and
a finer solve only takes longer. Verdict and thresholds are those of §7.3.

**Rows that are too full.** §7.3 does not judge a row of fans on chain loops by its springs (N20), and nearly every row of a lace shawl is one; pinned in the
plane, a cluster shawl twice as full as its shape has room for passed as flat. So a shawl's rows are also judged by their length: how long a row's line is in
the drawing over what its stitches take up side by side (`pull`), the mean over four rows on end, from the fifth row of the body on (the rows of a half circle are a little full and a little
short in turn). Below 1 − `t2` (0.8) those rows ruffle, whatever the plane makes of them: "Row 5 to Row 8 have 50 % more stitches than room". With at least one such group of rows to judge
by, a shawl is never "not judged", and the view does not say that it cannot judge the piece (`byLength`). Tried on granny triangles: 3 and 4 trebles to a group fit (0.98, 0.81), 5 and 7 do not (0.65, 0.52).

**What to make of it.** Assumed: the room a loop's chains take, the pull towards the feet, the limits by which shapes are told apart; they are set by looking at drawings and strains, not at blocked
shawls. Wingspan and depth follow from the nominal stitch sizes (§2) and are no better than those. Not seen: a shawl pinned so far that its start is pushed up over the long
edge; the weight of the wet cloth; how much the yarn gives. **Checks:** `shawl.test.ts` (shapes, mirrored wings, straight edge, one pin in a point, what is
*not* a shawl), `spec/fixtures/extra/blocking/shawl_*.blocking.json` against the lab.

### 7.10 Mathematical pieces (viewer only, TypeScript only)

Bands with twists, tubes tied into knots, rings with bars across, a Klein bottle, coral (`core/maths`, page `#/maths`). None of them is a disc, a strip or a ball, and most of them
close on themselves in a way the layouts above do not know. They have a path of their own, which `simulate()`, the other states, the verdicts and the lab never use. The spring
constants are those of §2 and §3.

**The surface** (`fabric.ts`) is read from the stitch graph alone. Corners: the tops of the stitches, the chains of a starting ring, the centre of a magic ring. Edges: from a stitch to the next one
on the yarn, and to every place it is worked into. Between two neighbours on the yarn and the shortest way over the fabric between the places they stand on lies one face. A chain bridge has nothing
under it: a slit stays open. A stitch with two legs in places that are not neighbours (`sc2tog (in next st, in other side of next ch of Rnd 1)`) closes a seam and has a face on either side. A last
round of at most six stitches is drawn shut. Stitches side by side in one chain loop run along it the way that goes on from the stitch before and to the one after (round the second lip of a slit, backwards).
The faces are turned alike, breadth first; if that fails the fabric has one side. So follow V − E + F, sides, edges, pieces, and handles or crosscaps. *How* a band is twisted or a tube is
knotted is not in the graph: a band worked along both sides of its chain has one side, whether it was given one half twist or three.

**Rest lengths.** Along the round the mean width, a chain as wide as the stitch on it; up a stitch its height h, and √(h² + (w/4)²) where two stitches share a place or one stands on two; shears across every
four-cornered face; bends over two edges that go straight on. No reference layout: a frill is not laid out flat first.

**Energy** (`solve.ts`): the springs; places of the fabric that are not neighbours and nearer than D push each other away, ½ k Σ (D − d)². A place that touches the middle of a cell of the mesh is
0.71 of a stitch from its corners. So D is 1.25 stitches for tubes, bottles and reefs (more than two edges apart), which leaves about the yarn's thickness between two layers, and 0.8 for frills and single bands (more than three edges apart). No place may move
further than D/3 in one step of the solver, or a long step could carry fabric through fabric; the filling of §7.5, with its stretch held at 4 %; a weak tie to given places where something is *placed*.
Narrow stuffed tubes (up to 16 stitches round) have weak chords across them (0.25) and struts along them (0.08): packed fibre carries shear, and without it a bend folds at one place. **Assumed:** D and these stiffnesses.

**What is worked out and what is placed.** A frill or plane is grown round by round (`grow.ts`); which way it first bends is a small push from a number. A trumpet begins as a body of revolution. A band begins as a
round band with its twists spread evenly, a tube along a drawn line that is brought to its length without crossing itself (`curves.ts`), a cut band where it lay in the uncut one. From there they come to rest. In the two cut bands a soft push holds the turns up to 2.2
stitches apart, so that the cut can be seen. The unknot is held in its disguise; without that it falls open. The **Klein bottle** is placed: body and funnel turned about an axis, the neck round a drawn line, the wall
round the slit opened by Zhukovsky's map; then the stitches settle with a tie of 0.02. Corals on the rock begin at an eighth of their size and grow at their places by a tenth at a time, so that none starts inside another.

**Checks** (`maths.test.ts`, every piece in every size): V − E + F, sides, edges and genus against theory. Curvature as the angles missing at the corners over the area: 0.8 to 1.1 of
−1/R², R = h / ln((n + 2)/(n + 1)); a ring 4π outside and −4π round its hole, to a quarter of that, and zero in all. Linking numbers by Gauss's integral, exact for lines of straight pieces; Alexander's polynomial at −1 and 2 and the Jones polynomial from the crossings,
read from the finished stitches (the middle of every round of a tube, the stitches along an edge), not from the drawn lines. And no triangle of the finished fabric cuts another that it shares no corner with
(`cutsOf`): 0 for every piece but the reef in sizes 1 to 3; in a reef a few faces at most, where a coral is sewn to the rock. The first version of this check found up to 150 such cuts in tubes that looked sound; hence the numbers above. Bands are solved again with a harder push if their linking
numbers have changed, and a Klein bottle with its slit laid open a little wider if its neck cuts the wall.

**Limits.** No weight, no friction. Fabric has many ways to lie, and one is shown. Tight knots are drawn a little softer than stuffed yarn is. The trumpet comes out less curved than its rule near the rim (0.6 to 0.9), because the springs spread the
widening. Sizes are nominal.
