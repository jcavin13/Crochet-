# Amigurumi generator: audit, calibration, stuffing

Notes for `app/src/core/amigurumi/` (surface of revolution → rounds) and its Shape tab. Written
2026-12-04 after the owner asked whether the generator is calibrated, and whether cones really get
different increases from domes.

## 1. What the generator does, and what the audit found

The drawn meridian r(s) is walked by arc length in steps of one round height h. Round k gets
N_k = round(2π·r(s_k)/w) stitches. Each round is rounded independently against the exact target, so
rounding error does not accumulate: every unclamped round is within half a stitch of 2πr/w. The
limits that can override that are: at most doubling, at most halving, at most about 1.2 × the flat
rate, and at least 4 stitches. *(Corrected 2026-12-08: this used to say the 1.2 × cap is "never
binding under arc-length stepping, because |dr/ds| ≤ 1". That holds only for plain rounds with no
repeats. It can bind with symmetric repeats, where the cap is rounded down to a multiple of the
repeat (with a repeat of 6 the cap is 6). It also bound, wrongly, on taller one-loop rounds before
those rounds got their own cap, and it can bind for a round after a doubling clamp, while the count
catches up.)*

**The counts for cones and domes really are different.** A round that adds Δn stitches widens the
radius by Δρ = Δn·w/2π. Over a round height h the fabric therefore leaves the axis at the
half-angle α with

    sin α = Δn·w / (2π·h) = Δn / flatRate,      flatRate = 2π·h/w (≈ 6 for nominal sc).

A cone has a constant α, so it has a constant Δn: a 30° cone is +3 every round. A dome's α turns
from 90° (flat at the pole) towards 0° (vertical at the equator), so its increases taper:
6, 5, 5, 3, 1. The old UI gave no hint of this. Both shapes printed `*n sc, inc* xk` lines, and a
smooth spline gave every tip a rounded pole. That is why they looked the same.

Exact cases (tests in `exact.test.ts`). Each was run at the nominal worsted gauge (h/w = 0.95) and
at a short-stitch gauge (h/w = 0.80):

| shape | formula | result |
|---|---|---|
| cone, half-angle α = 15°, 30°, 45°, 60° | Δn = flatRate·sin α, constant | every body round is ⌊Δn⌋ or ⌈Δn⌉, the mean is within 1/len, and the realised angle read back from the counts is within 2.5° |
| cylinder | Δn = 0 | exact |
| flat disc | N_k = round(k·flatRate) | exact, and the flatness checker calls it flat |
| sphere of radius R | N_k = round(2πR·sin(k·h′/R)/w), h′ = πR/G | within ½ stitch; nearly symmetric (see below) |
| frustum (open both ends) | constant Δn from a chain ring | exact |
| outer half of a torus, past the top and back down (overhang) | N_k = round(2π(c + ρ·cos θ_k)/w) | within ½ stitch |

*Correction (2026-12-08):* the sphere's counts are not exactly symmetric in general. The start
snaps a rounded ring to the flat-circle count D when it is within ±1 of it. The closing end is
clamped below D but never snapped to it, so a closing round that wants D + 1 keeps D + 1. The two
halves can therefore differ by one stitch near the poles at some gauges. The nominal worsted sc
sphere happens to be symmetric: 6, 11, 17, …, 17, 11, 6.

Bugs fixed:

1. **The last round of an open piece was squeezed.** When the drawing ended part-way through a
   round, that round was placed at the drawn end and asked for too few stitches. A flat disc ended
   …54, 58 instead of …54, 60, and its edge cupped. The last round now follows the end tangent, so
   the piece ends within h/2 of the drawn length.
2. **There was a one-round lag at open starts.** Round 1 was always "sc in each ch around", so a
   flaring start fell a round behind and caught up with a +4 or a rate-capped jump. Round 1 now
   increases or decreases into the chain (`2 sc in next ch`, `sc2tog over next 2 ch`). This
   compiles.
3. **A cone tip was snapped to the flat-circle start.** A pointed start within ±1 of 6 became 6. A
   60° cone started 6, 10 instead of 5, 10. Only rounded starts snap now.
4. **The reconstruction of the realised shape was biased.** Each round was a rigid band of slant h,
   so it rose Δz = √(h² − Δρ²). Near flat, √ is very steep. Rounding noise (+5, +6, +5…) gave a
   zig-zag, and because √ is concave the piece also came out too short: the sphere was 60 mm for a
   62 mm drawing. The first fix (2026-12-04) averaged Δρ with neighbouring rounds and added a 1 %
   "flat slack". **That fix was itself replaced on 2026-12-08** (see §9). The slack made every band
   steeper than 81.9° look flat, and took 16 % off the rise of a 75° band.

Limits found (not bugs, stated in tests and UI):

- **Integer counts cannot express a gentle curve near the flat rate.** Near a pole, a sphere asks
  for flatRate·(1 − θ²/2) a round. That rounds to the flat rate until the difference reaches half
  a stitch, so the cap of a ball is worked as a flat circle, with a sag of about R/(2·flatRate).
  The textbook ball has the same flat caps. Stuffing rounds them.
- **A closed end lands on a whole number of rounds.** The round spacing is stretched to
  h′ = L/round(L/h), so the finished piece can be up to half a round longer or shorter than drawn.
- **No round inside the drawing has fewer than 4 stitches**, the minimum ring (`MIN_RING`). A
  sharp tip is held at 4 stitches (⌀ ≈ 0.8 cm in worsted) for as many rounds as the drawing is
  narrower. The pattern says so, and by how much. *(Corrected 2026-12-08: this used to say "no
  round can have fewer than 4". There are three exceptions. A caller of `revolve` may ask for a
  magic ring of 3 (`startCount`, clamped to at least 3). An open start's chain ring may be 3. The
  closing rounds after the drawing decrease to `endMax` (8) or fewer, so they can end at 3 to 7,
  and a dc piece with repeats of 12 closes 12 → 6. And since the second audit, a part of the
  piece narrower than 3/4 of a symmetric repeat leaves the repeats and gets the count it would
  have without them, at least 4: §10.)*

## 2. Tips

An end on the axis is a tip, and it is either **pointed** (a true cone tip) or **rounded** (a pole
that meets the axis square, like a ball). This is a per-end toggle under the editor. The default is
rounded for smooth profiles, pointed for polylines and for the Cone preset. A rounded tip on a
polyline gets a short cubic fillet. The schedule names the start ("pointed tip — magic ring of 4,
held at 4", "rounded start — magic ring of 6, like a flat circle").

## 3. Schedule in plain words

`sections.ts` splits the per-round changes into pieces by dynamic programming. Each piece is fitted
by a straight line in Δn, at a fixed cost per piece. Increases and decreases are not mixed in one
piece unless every change is ±1, and a back-loop round is always a piece on its own. Pieces are then
named: flat base, cone (with its angle from the mean Δn), dome (increases taper), flaring out,
straight tube, narrowing cone, closing (dome), narrowing then straighter, corner. They appear in a
"What the rounds do" card and as `#` lines before the first round of each section in the pattern.
The notation allows these as comments, and every generated pattern still compiles cleanly.

## 4. Gauge and calibration

The shape depends only on **h/w**: sin α = Δn·w/(2π·h). The size scales with w. The nominal presets
fix h/w = 0.95, chosen so that the textbook +6 sc circle is flat. That number is **not measured**
for amigurumi fabric, which is worked tighter, in a spiral, and stuffed. How far a given
crocheter's fabric is from it is unknown.

*Which state of the fabric (corrected 2026-12-08).* The generator needs w and h of the **stuffed**
fabric, because the finished piece is stuffed. §5 says that stuffing stretches stitches unequally
and so changes h/w. Of the inputs below, only the stuffed sample measures both numbers in that
state. The "two checks" mix two states. Check (1) is an **unstuffed** flat circle, which gives the
relaxed h/w. Check (2) is a tube stretched over something the size of the filling, which gives
roughly the stuffed w. Combining them assumes stuffing does not change h/w, and §5 says it does.
Use the two checks when no stuffed sample is available, and expect the shape error to be about the
size of the stuffing stretch difference. The card's own text says the stuffed sample is the better
calibration.

The Shape tab's "Amigurumi gauge" card offers three inputs:

- **Nominal**: the default, labelled nominal and not measured.
- **Stuffed sample**: stitches and rounds in 5 cm, counted on a small stuffed ball or tube.
- **Two checks**: (1) the +N a round that makes a flat circle lie flat gives h/w = N/2π; (2) a tube
  of K stitches that measures C around gives w = C/K.

No "typical tight gauge" number is built in. The sample and check fields are prefilled with nominal
values and say so. *Since 2026-12-08* a number counts as measured only if the user typed it for
the current stitch and yarn. Prefilled values, values typed for another stitch or yarn, and a set
of numbers only partly typed all generate with the **nominal** gauge, and the card says which case
applies. Before this, switching the stitch from sc to dc kept the sc numbers under a green
"measured" badge. A measured gauge now has `status: 'fitted'`, and the card asks for the hook used.
Without a hook the pattern header keeps the yarn preset's hook, and the source line says "hook not
given".

What calibration buys: a ±10 % error in h/w moves a +3 sc cone between about 27° and 34°, against
30° nominal. The card lists this for each cone section, gives the height range of the piece, and
can draw the two ±10 % shapes as dashed lines in the editor (`realiseAt`, `coneAngleBand`). The
±10 % is an illustration, not a measured uncertainty.

## 5. Stuffing

What stuffing does, qualitatively:

- **Pressure rounds out low-curvature regions.** Fibrefill pushes outward roughly evenly. Fabric
  that is flat or straight in one direction (a flat base, a cone's straight sides, a cylinder's
  wall) has no curvature to resist it, so it bulges. A flat base becomes a shallow dome, cone sides
  bow out, and tips and corners round off.
- **Fabric stretches.** Stuffed stitches are wider and taller than relaxed ones, and not equally,
  so both w and h/w change. This is why the best calibration is a stuffed sample.
- **Already-curved regions change less, but they do change.** A sphere's counts give a surface that
  is already round, so pressure mostly tensions it. The textbook ball (+6 to the equator, even, −6)
  relies on stuffing to round a disc-tube-disc. *(Corrected 2026-12-08: this used to say a sphere
  "keeps its shape". That holds only for fabric that is equally stiff in both directions. Under
  uniform pressure P a sphere of radius R carries the same membrane tension T = PR/2 along the
  rounds and up the wales. Crochet is stiffer one way than the other (k_w ≠ k_h), so the strains
  differ, and the sphere stretches into an ellipsoid. It becomes oblate (squat) if the stitches
  stretch more across the rounds than along the wales, and prolate (tall) if the other way round.
  Which way, and by how much, is not measured.)*

What the generator does now, honestly and only inside its own module: for closed (stuffed) pieces,
info notes say that a flat base or flat part will dome (with the diameter for a stiff insert), that
cone sides bulge and the point rounds, and that stuffing pulls corners round (the back-loop round
keeps a fold line, not a sharp edge). The existing back-loop round after sharp corners stays.

**Built 2026-12-23: the Stuffed view** (`app/src/core/sim/stuff.ts`, `spec/physics.md` §7.5; pictures
and numbers in `docs/audit/2026-12-23-stuffing/`). It follows the design below with two changes:

- **The firmness is a stretch.** The target volume is not chosen. It is adjusted until the fabric is
  3 % (light) or 8 % (firm) longer on average, so the unmeasured stiffness of the yarn drops out.
  Both figures are assumed until swatch tasks 2 and 12 of the gauge sheet are measured.
- **Fill firmly first, then let down.** Filled lightly from the start, a piece can keep a fold.

What it shows, on 16 shapes: balls stay round, flat bases dome, cone sides bow a little, corners round
off, and necks stay but widen (the head-and-body neck: 3.0 cm drawn, 3.5 light, 3.9 firm). No piece
passes through itself. Apart from two mushrooms, the
stuffed outline lies 1 to 5 mm from the drawn one at light and 2 to 8 mm at firm, mostly because it
is larger. Two things to know when designing:

- **A flat or hollow underside does not survive an even filling.** The mushroom cap puffed up to
  72–82 mm tall against 40 drawn, and a cap on a stalk to 106–116 against 81. *(Since later that day the filling of such
  a piece also resists a change of shape, as packed fibre does. The cap is then 62–67 mm tall, the
  cap on a stalk 97–103, a flying saucer drawn 50 tall 48–50, and undersides are slightly domed. How strongly
  fibre resists is assumed. A hollow underside is still filled out, and a flat base still domes. A stiff
  insert or shaping stitches hold them in life.)*
- **The textbook ball (+6 to 30, five even rounds, −6) is squat** when the stitch sizes are the
  app's: 6.6 × 4.9 cm light, 6.9 × 5.5 cm firm. It has 14 rounds from end to end, and a ball that
  wide needs about 16.

**Skirts, brims, frills and ovals** (2026-12-23, `docs/audit/2026-12-23-stuffing-2/`). A part worked into the body now hangs
outside it, at the angle its counts give, without weight. Skirts up to about 60° of flare look right. A
wide flat brim or tutu waves and droops a little; in life its weight decides how much. A skirt
that is narrower than the body below its join bunches up, and the view says so. Feet and muzzles begun on
a chain are filled as well.

A part in plain rows on the open last round of a piece shown as if sewn on (an earflap, a bag's flap) goes straight on from that edge.
An ear in rows on an earlier round is still left out.

Not covered: sewn-on limbs, firmer packing in one place, the weight of a skirt, and a skirt that points
up: the pattern does not say so to the 3D view, which lets every part hang towards round 1. A skirt that hangs down
shows its wrong side, because the pattern works it in the body's own direction (issue AM-skirt-side); the written
pattern says to hold the body upside down, which puts the right side outside.

The design it was built from, as written before:

**A pressure term in the spring-network simulation** (`app/src/core/sim`) would need:

1. A closed surface to measure volume on. Triangulate the stitch graph of a closed piece: quads
   between consecutive rounds split into triangles, triangles at increases and decreases, and fans
   at the magic ring and at the closing gather (to a virtual pole particle). The open ends of an
   unclosed piece need a cap or a "no stuffing" flag.
2. A **bounded** volume term. The enclosed volume is V = (1/6) Σ_triangles x_a · (x_b × x_c), with
   gradient ∂V/∂x_a = (1/6) Σ (x_b × x_c). *(Corrected 2026-12-08: this used to propose −P·V(x)
   at constant pressure. With the Hookean (quadratic) springs that energy is unbounded below. The
   −P·V term grows like −R³ and the springs only like +R², so above a critical pressure the
   minimiser runs off to R → ∞.)* Bounded choices are:
   - a target-volume penalty ½·k_V·(V − V₀)². This states stuffing as "fill to V₀", and the
     firmness is k_V.
   - an ideal-gas term −P₀V₀·ln V. The pressure P₀V₀/V falls as the piece grows, but the energy
     still falls without limit as V grows, so it needs springs that stiffen faster than ln V.
   - constant pressure −P·V together with springs that stiffen with stretch (for example a
     quartic, or a limit on stretch), so that tension outgrows pressure.

   The target-volume form is the simplest bounded choice. It is added beside the springs the way
   `addTableEnergy` adds the table's.
3. Finite stretch in the springs. Pressure is balanced by fabric tension, so the springs' stretch
   stiffness sets how much the piece inflates. The nominal stiffness is not fitted, so P has to be
   stated as a target strain ("stuffed firmly ≈ x % stretch"), not as a physical pressure.
4. Calibration against photographs or measurements of stuffed pieces with known counts (flat base,
   cone, ball), to fit P and stretch stiffness. Until then the result is a direction, not a size.
5. Self-contact is not needed for convex pieces, but is needed for necks and waists, which would
   otherwise pinch through.

**What the generator could pre-compensate** once that exists: draw the target, simulate the stuffed
result of the counts, and adjust the counts so the stuffed shape matches. For example, it could
under-increase a flat base slightly so it bulges back to flat, add an extra even round under a cone
tip, or deepen a waist. That needs the pressure simulation to be trustworthy, so it is not done
now.

## 6. What the generator still cannot do

- **Shapes that are not surfaces of revolution.** It cannot make anything without an axis of
  symmetry: no snouts, flattened ovals, ears or faces.
- **Bends.** It cannot bend a piece (a curved tail or banana). That needs short rows or
  increases on one side.
- **Limbs and branching.** It cannot make a body with legs. That needs segmentation into pieces
  and join instructions, as AmiGo does (`docs/literature_review.md` §1.1).
  *(Since 2026-12-24 the animal builder does, for animals put together from parts of its own: §11. A body
  drawn in the Shape tab still has none.)*
- **Increase placement that follows curvature.** Increases are spread evenly and staggered around
  each round, which is right for a surface of revolution. AmiGo places them non-uniformly by
  curvature on general meshes. That is roadmap Phase 4.
- **A measured stuffed shape.** The Stuffed view is an estimate (§5): how much the fabric stretches is
  assumed. The lathe preview shows the shape the counts ask for with rigid stitches.
- **A measured default gauge for amigurumi fabric.** There is no such number in the app. Measure
  your own.

## 7. Front-loop-only / back-loop-only rounds (2026-12-12)

The owner asked for front and back loop rounds in the designer. The notation already had them
(`sc blo`, `inc blo`, `hdc2tog flo`, notation 3.1). The compiler puts `loop: "blo" | "flo"` on each
node. The chart draws the FLO / BLO arcs. The spring simulation and the flatness rule ignore
`loop`, so neither shows a fold.

**What the designer does** (`core/amigurumi/loops.ts`, `revolve({ loops, loopHeight, cornerDeg })`):

- **Edge folds.** The automatic back-loop round after a sharp corner is unchanged: the first even
  round after a corner. Its threshold is now a setting ("Corner sharper than", default 45°). A
  corner whose next round changes count used to get only a note. It is now *proposed* ("Corner of
  112° at Rnd 13 (−3)", with a **Fold here** button). Marking it writes the whole round in that
  loop, increases and decreases included (`*4 sc blo, dec blo* x…`). A marked fold is a section of
  its own ("corner — back loops only, −3 — folds the fabric"), and the realised profile does not
  smooth across it. A **fold** placed near a corner stands in for that corner's automatic round.
  *(Since 2026-12-08 only a fold does. Before, a ridge or texture round there also cancelled the
  automatic fold without folding anything.)*
- **Attachment ridges.** A round marked as a ridge is worked in back loops only (or front loops
  only). The pattern gets a `# Ridge:` line that says how many loops of the round below stay free
  and for what, and a closing note on where to join the attached part. *(Corrected 2026-12-08:
  this said the attached part "is not generated". Since the skirts of §8, a ridge that carries a
  part (skirt or brim) has that part generated as its own piece, worked into the free loops. A
  ridge without a part, or one for hair or anything else, still gets only the ridge and the
  notes.)*
- **Texture bands.** A span of rounds in one loop. The rounds keep their counts and the shape is
  unchanged. The schedule lists the band under its section.
- **Per round or per section, by thumb.** The "Front & back loops" card has big − / + steppers
  for the round, segmented choices (Edge fold / Ridge / Texture, Back / Front loops), and a list of
  marks, each with a delete button. Tapping a round range in "What the rounds do" picks those
  rounds. Marks are stored by round number in the saved state (`loops`). Switching preset clears
  them. A mark past the last round is ignored, with a note.

**What is nominal.** A one-loop round is said to come out a little taller and looser. There is
no measured figure for this in the project. "Height of a one-loop round" (`loopHeight`) multiplies
the height of the **marked** rounds only. It moves where they sample the outline, and the piece
fits fewer rounds. *(Since 2026-12-08 the rounds are counted by adding up their real heights,
h or h × loopHeight, until the drawn length is reached. Before, the count was G = round(L/h −
n·(loopHeight − 1)), and n was counted against the unadjusted count. With Rnds 2–20 of a 20-round
piece at ×1.3 that gave 14 rounds, 2.1 round heights short of the drawing; it now gives 16. A
tall round also gets its own rate cap, 1.2 × its own flat rate. Closing rounds keep their marked
height, and the schedule's cone angles use the heights of the rounds they describe.)* It also moves the realised profile. Its default is ×1.00, no adjustment,
and the card and the warnings call it nominal (in the spirit of decision 42). Automatic corner
rounds are never adjusted.

**Unchanged output.** When none of the new options are used, the generated text, sections,
warnings and realised profile are identical to before. `loops.test.ts` pins this with a hash over
864 patterns: every preset × param set × stitch × stagger × repeats × crisp corners. Old saved
designs load unchanged (`shapeState.test.ts`). One bug was fixed on the way: a dc piece with
symmetric repeats (repeat 12 > endMax 8) and a closed end looped forever. It then stopped at 12 dc
and told the maker to cinch a 12-dc opening shut, about 2.5 cm across. *Since 2026-12-08* the last
round leaves the repeats and decreases in every pair (12 → 6), and a note says so (§9).

**Open.** A swatch would answer two questions. (1) How much taller is a sc BLO round than a sc round
in stuffed amigurumi fabric? Measure 10 rounds of each on a tube. (2) Does a BLO fold on an
increase or decrease round hold as crisply as on an even round? The simulation would need a fold
term (a lower bending stiffness, or a preferred angle, across rounds whose nodes have
`loop: blo/flo`) before the 3D view could show any of this.

## 8. Loop rounds on the outline, folds on shaped rounds, skirts (2026-12-08)

The owner's answers: folds on increase or decrease rounds are fine where they help the shape;
"marks" was unclear (they belong on the profile); attached parts are wanted.

- **Placed on the outline.** A loop round can now be placed on the drawing instead of on a round
  number. The place (`at`) is either a control point of the profile (`{ point }`, for corners) or a
  fraction of the outline's length (`{ t }`). For each outline and gauge, a fold or ridge goes on
  the round whose bottom edge is nearest that place. A texture band runs from there to the round
  whose top is nearest its end (`until`). So the round moves when the drawing, the size or the
  gauge changes, and stays at the corner. Adding or removing a control point keeps these rounds on
  the same points. A round placed on a removed point keeps its place as a fraction of the old
  outline. Round-number entries (`from`/`to`) from earlier saved designs still work unchanged:
  288 such patterns are pinned by a hash against the previous code.
- **Folds on shaped rounds.** A fold placed at a corner is worked on that corner's round, even if
  the round increases or decreases (`inc blo`, `dec blo`). The stitch counts do not change. Every
  sharp corner without a fold is *offered* ("Fold the edge here"), never applied by itself. The
  old automatic fold (the first round after the corner that keeps its count) is unchanged.
- **Skirts and brims** (`parts.ts`). A ridge can carry a part: length, flare from the axis (0°
  hangs straight, 90° is a flat brim), pointing down or up, plain or corded (reverse sc) edge. Its
  Rnd 1 has exactly the free loops of the round below the ridge. Later rounds follow its line,
  with the usual increase limits. The part is its own piece, worked straight into the body
  (notation.md 3.13, spec/project.md "Working into a round of another piece"): its first round is
  `Rnd 1: sc in flo of each st of Rnd 11 of Body. (29)` (`blo` when the free loop is the back one;
  the part's own stitch), and the pattern ends with `make Body: Body.` and one `make` line per part.
  The compiler anchors each stitch of that round in a stitch of the body, so the join is in the
  stitch graph, and a pattern with a skirt compiles with no diagnostics. *(Until 2026-12-08 the
  notation could not say this: the part started from a stand-in chain ring with a comment telling
  the reader not to chain, and the compiler reported `W_PIECE_UNJOINED`. Patterns without a part
  are unchanged byte for byte.)* The 2D drawing and the lathe preview show the skirt attached. The
  3D view still shows it as a separate, unattached piece (it does not use the join yet), and the
  UI says so. *(Since 2026-12-23 the Stuffed view hangs it on the body, §5.)*

## 9. Independent audit fixes (2026-12-08)

The independent audit (`docs/audit/2026-12-08-independent-audit.md` §2) listed bugs in the
designer. Each item was confirmed or refuted, and each confirmed item first got a test that failed
on the old code. The tests are in `core/amigurumi/audit.test.ts` and
`features/amigurumi/audit.test.tsx`.

**The drawing of what the counts make** (`realiseCounts`). The neighbour averaging and the 1 %
flat slack were replaced by a small least-squares fit:

    minimise Σ (r_k − ρ_k)² + Σ λ_k·h̄²·(σ_k − 2σ_{k−1} + σ_{k−2})²,

where:

- ρ_k = N_k·w/2π is the radius round k's count asks for;
- σ_k = (r_k − r_{k−1})/h_k is the slope of band k;
- h_k is the band's height (h, or h × the nominal height of a one-loop round);
- λ_k is a bending weight, 0.25 for changes up to about one stitch (Huber-reweighted, so a larger
  change of slope keeps most of it).

The fit has these properties:

- The bending term is on the change of **curvature**. A steady cone, dome or bead rim costs
  nothing, and a zig-zag of rounding costs a lot.
- No term is applied across a deliberate fold, an overhang that turns back, or the first round out
  of a magic ring.
- Each band then rises √(h_k² − Δr²). The drawn curve keeps the length Σh_k. A band that would
  have to widen by more than its height is drawn flat (it ruffles).
- There is no flat slack, so there is no dead zone: a 75°, 85° or 88° band rises h·cos α
  (tested).
- The closing gather adds no height. Pulling the last round's loops shut draws existing stitch
  tops together; it does not work a new round.
- The weights are a modelling choice, not a measurement.

**The stitch counts and the text never depend on the drawing.** The tests show this: the pinned
hashes hold, and every preset's text is unchanged.

Before and after for six shapes, in worsted, with heights in cm. "Furthest off" is the largest
distance of a round from the drawn outline, in mm. h ≈ 6.2 mm for sc and ≈ 8 mm for hdc.

| shape | stitch | drawn | before | after | furthest off before | after |
|---|---|---|---|---|---|---|
| sphere | sc | 6.2 | 6.2 | 6.4 | 0.8 | 3.0 |
| bead | sc | 2.4 | 2.6 | 2.6 | 2.0 | 2.7 |
| mushroom | sc | 4.0 | 4.1 | 4.3 | 2.3 | 3.3 |
| cone | hdc | 10.0 | 9.6 | 9.7 | 1.9 | 1.8 |
| bowl | hdc | 5.0 | 5.5 | 5.6 | 4.9 | 6.6 |
| 75° flare (open band) | sc | 1.6 | 1.0 | 1.3 | 5.4 | 3.2 |

The image is `docs/feedback/2026-12-08-amigurumi-realised.jpg`. The old rule was tuned on the
sphere, and it matched the sphere better: 0.8 mm off, against 3.0 mm now. It did so by flattening
every near-flat band. The new drawing shows the rigid-band answer. Near the poles the counts 6,
11, 17 (where the drawing wants 6, 11.5, 17.2) give bands slightly steeper than drawn, and the
error stays within half a round height. Steep flares are no longer squashed: the 75° band goes
from 1.0 to 1.3 cm against 1.6 cm drawn. What is left of that gap is the rounding of +5 and +6
against 5.8 wanted, not the model. A flat disc at a flat rate a fraction of a percent above its
count (+5 at 5.03) is now drawn as the shallow cone that rigid bands make, about 5°. Real fabric
that close to flat usually lies flat, and the drawing does not model that compliance; the
flatness checker still calls those rounds flat.

**Other fixes**, each with its test:

- **Gauge card.** A number counts as measured only if it was typed for the current stitch and
  yarn (§4). `status` is set to `'fitted'`. A hook input was added.
- **`loopHeight`.** Rounds are counted by accumulated real heights (§7). Each tall round has its
  own rate cap, closing rounds keep their height, and section angles use the real heights.
- **Only a fold cancels a corner's automatic fold** (§7).
- **No crash with symmetric repeats and a small start.** A ring of 3 with repeats of 12 used to
  throw "more than doubling". Any round that cannot stay a multiple of the repeat is now kept at
  most doubling and at most halving, and a warning says so. A property test runs 300 random
  designs over the Shape tab's input range: profiles, both tip styles, stitches, yarn presets,
  measured gauges from 2 to 20 per 5 cm, repeats, loop rounds, skirts, loop heights and corner
  angles. None throws, and every step is at most doubling and at most halving.
- **The unclosed end** is now closed. dc with repeats of 12 used to stop at 12; it now goes 12 → 6.
  If an opening ever stays larger than asked, the closing line gives its size in stitches and cm.
  *(Corrected by the second audit: that happens only when a caller asks for `endMax` below 1, 0
  or 0.5 say. The closing rounds can always halve down to a single stitch, so with `endMax` ≥ 1 the
  end always closes. It used to say "only for `endMax` 0", and the code comment said "< 2".)*
- **Hat finish.** It used to say "sc, hdc, then sl st", which steps back up. It now says "hdc, sc,
  then sl st" for hdc and dc hats, and "a sl st" for sc hats.
- **Equal-height stepping** (`stepping: 'height'`, a comparison option not used by the UI) now
  interpolates between the sample points. A polyline cone used to put every round at its base.
- **Gauge tab.** Each calculator checks its own inputs. A 0 or negative value says so in that card
  only; before, 0 gave "Infinity %" and a negative diameter reached the circle. `circle` and
  `convertGauge` also refuse such input. Sizes above 250 cm and ease outside −100…100 % are
  refused too: a 10 m circle took minutes to plan (its rounds grow with the diameter) and froze the
  tab. The property test over awkward inputs found this.
- **Reset** now clears the loop rounds. **The sphere note** says "the same 30" only when the sphere
  really has 30 sc at its equator. **The "Saved" label** is shown only for the text that was saved.
- **Adding a round by number inside a texture band** splits the band around the new round. It used
  to delete the whole band.
- **One threshold for "on the axis"**: `AXIS_MM` = 0.5 mm. The sampler (which used 1e-6), the tip
  controls (which used 0.5) and the editor's snap all use it. Whether an end is *closed* is a
  separate question about stitches: an end on the axis, or narrower than
  `CLOSED_BELOW_STITCHES` = 2.5 stitches around, is closed. The tip controls now appear exactly
  where the generator closes an end. **Snap off** no longer forces r < 2 mm onto the axis; only
  r ≤ AXIS_MM.
- **A held pointed start no longer swallows loop rounds.** A fold inside it ends the start
  section, and texture or ridge rounds inside it are listed with the start.
- **The lathe preview** draws small facets and lines from back to front, so a mushroom's cap hides
  the stem behind it.
- **Invisible decreases** are an option, off by default: "Write decreases as invisible decreases
  (invdec)". The notation has `invdec` for sc only (spec/notation.md 3.1: it compiles to
  `sc2tog`). hdc and dc patterns keep `hdc2tog` and `dc2tog`, with a note. One-loop rounds keep
  `dec blo` / `dec flo`, since an invisible decrease is itself worked through front loops.

**Patterns that changed (all with default options except where marked).** Each case below was
wrong before.

1. The 80 dc patterns with symmetric repeats on a closed end, out of the 864 pinned: they now
   close 12 → 6.
2. Every hat from the Gauge tab: the finishing line changed.
3. A custom design with a held pointed start that has an automatic corner fold inside it now lists
   that fold in the schedule comments. A design with a loop round inside a held pointed start now
   lists that round.
4. A design whose end point sits between 1e-6 and 0.5 mm off the axis with a rounded tip is now
   sampled as a tip. Before, the Shape tab showed the tip control there, but the sampler ignored it.
5. With loop rounds, which is not the default:
   - designs with `loopHeight` ≠ 1 (round count, schedule angles);
   - ridge or texture rounds at a corner (the corner's fold comes back).

   Of the 288 pinned round-number designs, 13 changed, each listed in `parts.test.ts` with its
   reason. The other 275, and the remaining 784 of the 864, are pinned to the old texts.

`stepping: 'height'` output also changed. It is not a default and not used by the UI.

## 10. Second independent audit (2026-12-08)

The second audit (`docs/audit/2026-12-08-independent-audit-2.md`, §7 problem 3, §7.2 and §2
problem 3) checked the fixes of §9. Its items, each with a test written first that failed on the
code before the fix (`core/amigurumi/audit2.test.ts`):

- **Doubling and halving caps.** In the count loop, the halving cap was a second `if`, not
  `else if`. With repeats of 12 and a ring of 3, the doubling cap asked for 0 (the multiple of 12
  below 6), and the halving cap then said "capped at halving" on a round that doubled 3 → 6. The
  counts were right (legalise() held them at doubling); the warning was wrong. Fixed: one or the
  other, and a doubling round that has no multiple of R below it asks for R, so legalise() caps
  it at doubling and says it leaves the repeats.
- **Narrow parts ballooned by repeats.** `snap()` rounded every width to a multiple of the
  repeat, at least R, and the floor of a round was R. A tube 6 dc around with repeats of 12 was
  worked at 12, and a 5-dc neck became 12. A width under 3/4 of a repeat now gets the count it
  would have without repeats (at least 4), and a warning says those rounds leave the repeats.
  Why 3/4: rounding to the nearest multiple of R is off by at most a factor 4/3 anywhere else
  (at 1.5 R, one or two repeats); below 0.75 R the multiple R would be off by more. This applies
  once the piece has been wider than R, or from an open start. Right after a magic ring of R (a
  cone's tip) the rounds stay at R as before, so all 864 pinned preset patterns are unchanged.
- **Loop rounds placed on the outline drifted with `loopHeight`.** A mark at 75 % of the outline
  was given its round number from the plain round spacing, before the taller loop rounds moved
  every round above them. With a texture band of ×1.3 rounds, a ridge at 75 % landed at 87 %, and
  at ×1.6 it fell off the end. The marks are now anchored again on the rounds as placed, until
  they stay put (a few passes). Round-number marks and `loopHeight` 1 are unaffected.
- **The realised drawing** (§9 and `realiseCounts`):
  - *The noise threshold was half the size of the noise.* Rounding of one stitch (+1, +2, +1 …)
    changes the slope by one stitch every band, so its change of curvature (the second difference
    the fit penalises) is two stitches, not one. The Huber threshold is now two stitches. Ordinary
    rounding is smoothed at full weight; a real kink still keeps most of its shape.
  - *The fit was unconstrained.* r ≥ 0 and |r_k − r_{k−1}| ≤ h_k are now constraints of the fit,
    held by an active set, not clipped afterwards. A magic ring of 6 sc (6.2 mm) is wider than the
    sc height (6.175 mm), so its first band is now exactly flat.
  - *How it squares with `revolve()`.* `revolve()` places a closed end's rounds h' = L/G apart
    (stretched by at most half a round over the piece) and keeps the last h' for the gather. The
    drawing uses the true h for every band and a flat gather ρ_K across. Both are deliberate: the
    counts are worked at the true gauge, so the stretch is a small placement error that the drawing
    shows, not hides. For sc, the gather's width and the arc kept for it agree (6 sc: 6.2 mm
    against h' ≈ 6.1 mm). For hdc and dc, whose rounds are taller than the gather is wide, the drawn
    end sits up to h − ρ_K short of the pole. The unused `endDir` input was removed.

  Six shapes again, worsted, heights in cm and distances in mm: original rule → first audit →
  second audit. Counts and text are identical in all three.

  | shape | stitch | drawn | height | | | furthest off | | |
  |---|---|---|---|---|---|---|---|---|
  | | | | original | 1st | 2nd | original | 1st | 2nd |
  | sphere | sc | 6.2 | 6.2 | 6.4 | 6.4 | 0.8 | 3.0 | 3.0 |
  | bead | sc | 2.4 | 2.6 | 2.6 | 2.4 | 2.0 | 2.7 | 1.2 |
  | mushroom | sc | 4.0 | 4.1 | 4.3 | 4.2 | 2.3 | 3.3 | 2.5 |
  | cone | hdc | 10.0 | 9.6 | 9.7 | 9.7 | 1.9 | 1.8 | 1.8 |
  | bowl | hdc | 5.0 | 5.5 | 5.6 | 5.6 | 4.9 | 6.6 | 6.6 |
  | 75° flare | sc | 1.6 | 1.0 | 1.3 | 1.2 | 5.4 | 3.2 | 4.0 |

  **The sphere did not move** (3.0 mm). Its error is not smoothing. Near each pole the counts
  6 → 12 (wanted 6 → 11.5) ask the first bands to widen by nearly their full height, where the rise
  √(h² − Δr²) is most sensitive: half a stitch of rounding there moves a band by about 1.6 mm in
  height. Rigid bands cannot absorb that; real yarn stretches 1–4 % around and does. The bead and
  the mushroom improved (2.7 → 1.2 mm, 3.3 → 2.5 mm). The 75° flare got a little worse
  (3.2 → 4.0 mm): its +5/+6 rounding is now smoothed into the mean slope, which is slightly
  flatter than drawn. The image is `docs/feedback/2026-12-08-amigurumi-realised.jpg`.
- **Parts** (`parts.ts`):
  - *Past 90° the drawing went to the wrong side.* A part that turns back (flare > 90°) was drawn
    in the direction the user picked, not the direction its line goes. It now follows the line.
  - *One round short, counts one round late.* Round k ≥ 2 was placed (k − 1)·h along the line
    whatever the angle, so a skirt stopped one round before the end of its line. Round 1 is worked
    into the free loops, one stitch in each, so it cannot widen: it is a collar whose tops are h
    along the body's axis, which covers h·|cos a| of the line (all of it for a straight skirt,
    none for a flat brim). Round k ≥ 2 now sits h·|cos a| + (k − 1)·h along the line, and there are
    as many rounds as reach its end. A straight skirt keeps its counts; flared ones and brims get
    one more round and counts that are no longer late. A flat brim is still drawn with its
    vertical first round: that collar is real (no stitch of round 1 can increase), and the drawing
    shows it.
  - *Reverse sc edge.* It was drawn as another band a full round tall. It is a cord on the edge,
    about half a round thick, and is now drawn so.
  - *Piece names* were trimmed and then cut to 24 characters, which could leave a space before
    the colon. Now cut, then trimmed.
  - *Totals.* `totalStitches`, `yarnMm` (with two more 20 cm tails for each part's new yarn), `dims`
    and `targetDims` now include the parts. The Shape tab's numbers include the skirt. The
    calibration card's ±10 % height compares the body alone, since its band is the body's.
- **The property test now compiles its output** (`audit2.test.ts`, 300 random designs over the
  Shape tab's ranges, flares to 120°, invdec on some). Each pattern must compile with no warning
  or error, its compiled counts must be the generator's, `validateGraph` must pass on the whole
  graph, and for designs with parts each piece must be joined (`worksInto` naming the right body
  round, no join stitch in the worked round) and its own `pieceGraph` must validate. Every preset
  with a brim and a skirt in every stitch is compiled the same way.

  One check is set aside, and it is outside this module: `pieceGraph` (core/project/pieces.ts)
  keeps the stitches of a round worked into another piece but drops their anchors, which are in
  the body, so `validateGraph` on the part's own view reports `G_ANCHOR_COUNT "sc 0 is not worked
  into anything"` for each stitch of its first round. The spec's fixture
  `spec/fixtures/extra/n10/skirt_free_loops.cro` gives the same 12 errors. The test allows exactly
  those errors (on the view's first round, on stitches with no anchors left) and nothing else.

**Patterns that changed.** Designs with default options and no loop rounds are unchanged: all 864
pinned preset patterns, and all 1,443 random designs without repeats, parts or a loop height
(loop rounds included), out of 3,000 random designs checked against the code before this round
of fixes. The exceptions, each a case the second audit found
wrong:

1. Designs with symmetric repeats that have a part narrower than 3/4 of a repeat after being
   wider (a neck, the rounds before a closing end), or an open start that narrow: those rounds
   leave the repeats (about 6 % of random repeat designs; none of the presets).
2. Designs with loop rounds placed on the outline and `loopHeight` ≠ 1: the marks land where they
   were placed (about a third of such random designs).
3. Every design with a skirt or brim: the part's rounds (one more round for a flared part or a
   brim, and counts placed one round further on). The body's counts are unchanged.

The realised drawing changed for every design (the fit), but no count or text depends on it.

## 11. Animals: parts, and where to sew them (2026-12-24)

`app/src/core/animal/`: `animal(species)` is a design, `planAnimal(design)` works it out into parts, sewing lines and text. The sewing lines are part of the notation
(`spec/project.md` 3.y), and the Stuffed view puts the animal together from the text alone (`spec/physics.md` 7.7). Pictures and checks:
`docs/audit/2026-12-24-animals/`.

- **Counts.** Heads, bodies and limbs are surfaces of revolution (`revolve`, a multiple of 6 stitches where the part is 21 or more around, of 3 or 2 where it is thinner). Ears, wings and fins are
  worked in the round and pressed flat. A round of such a sheet is an arc round the first ring, half on each side, so its count is twice the length of that arc inside the outline
  (`flatCounts`; a round ear: `discWidth`). A ring of 4 is the sharpest tip.
- **Size.** Counts rounded to six make steps, and stuffing puffs up flat parts, so adding round heights was up to 27 % off (the turtle). `puff.ts` blows up the outline alone, every round a
  circle, with the springs and the filling of the Stuffed view: 1 to 5 ms a part, within 5 mm of the solved shape. The whole is scaled until the head's top is as high as asked. Over all animals, three
  yarns and sizes from 12 to 30 cm the solved height is within 4 %.
- **Where to sew.** A place is chosen as a direction from the middle of the head or body and read off as a round and a stitch. Which stitch lies where depends on how the rounds lie over each other:
  `ringsOf` turns each round to fit the stitches it is worked into, and lets a spiral fall back a little every round. Its stitches stand square on a line that climbs one round in a turn, so a round of
  radius r falls back by about 1.1·h²/2πr² (fitted to the solved shapes; an arm of 10 stitches turns 20° over its length, a body 3°).
  In life a spiral wanders more, by an amount that depends on the hand. The pattern therefore says to mark the middle of the front.
- **Pairs.** The front of a round is taken to half a stitch and both sides are the same number of stitches from it. What is left between left and right is under a stitch: a spiral is half a round higher on one side
  than on the other.
- **Not covered.** Parts with a bend of their own (short rows), a head that is not round, two colours in one round, wire, weight in the seat. Sizes stand and fall with the gauge, and the app's
  stitch sizes are for ordinary fabric, not for the tight one a toy needs.
- **What can be chosen** (`choices.ts`). `offersOf` lists what an animal can have as it stands now, `refusal` says why one of these cannot be had together with the rest, `settled` leaves out
  what gives way and names the choice that caused it, `choose` changes one thing and what must follow. The page has no rules of its own. A test makes every choice offered and checks that the pattern changes.
- **The same in every browser.** Sines, powers and logarithms may differ in their last digit; what is decided by them, or goes into the solver of `puff.ts`, is rounded first (`same`, `sim/detmath.ts`).
- **Room on a face** (`room.ts`, `face.ts`). Everything on a head is noted as the places it covers and how far it reaches round them; distances run along the curve of the head. What comes next asks for the
  nearest place with room (`nearest`), then for a round less, and is left out with a reason (`AnimalPlan.notes`) if there is none. Order: middle of the face, eyes, whiskers, ears, horns, tusks, cheeks.
  The check does not use these sums: `onFace.ts` lets the Stuffed view put the head together and measures between the stitches (`face.test.ts`; every corner, yarn and size: `docs/audit/2026-12-24-animals/page/crowd.mts`).
- **The front of a pressed ear** is counted from the start of its widest round (`layer` in `maker.ts`), the same as in the Stuffed view. Counted from another round it is up to one stitch off, and the disc inside the ear sits askew.

