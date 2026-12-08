# Amigurumi generator: audit, calibration, stuffing

Notes for `app/src/core/amigurumi/` (surface of revolution → rounds) and its Shape tab. Written
2026-12-04 after the owner asked whether the generator is calibrated, and whether cones really get
different increases from domes.

## 1. What the generator does, and what the audit found

The drawn meridian r(s) is walked by arc length in steps of one round height h. Round k gets
N_k = round(2π·r(s_k)/w) stitches. Each round is rounded independently against the exact target, so
rounding error does not accumulate: every unclamped round is within half a stitch of 2πr/w. The
limits that can override that are: at most doubling, at most halving, at most about 1.2 × the flat
rate (never binding under arc-length stepping, because |dr/ds| ≤ 1), and at least 4 stitches.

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
| sphere of radius R | N_k = round(2πR·sin(k·h′/R)/w), h′ = πR/G | within ½ stitch; symmetric |
| frustum (open both ends) | constant Δn from a chain ring | exact |
| outer half of a torus, past the top and back down (overhang) | N_k = round(2π(c + ρ·cos θ_k)/w) | within ½ stitch |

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
   62 mm drawing. Now Δρ is averaged with neighbouring rounds whose change differs by at most one
   stitch. That removes rounding noise but keeps real curvature such as a bead's rim. The average
   never crosses a back-loop fold or an overhang. A 1 % "flat slack" (an assumption, in the spirit
   of the flatness checker's compliance band) stops a 0.6 % short flat rate from drawing a flat
   disc as a bowl. The sphere now comes out at 62 mm.

Limits found (not bugs, stated in tests and UI):

- **Integer counts cannot express a gentle curve near the flat rate.** Near a pole, a sphere asks
  for flatRate·(1 − θ²/2) a round. That rounds to the flat rate until the difference reaches half
  a stitch, so the cap of a ball is worked as a flat circle, with a sag of about R/(2·flatRate).
  The textbook ball has the same flat caps. Stuffing rounds them.
- **A closed end lands on a whole number of rounds.** The round spacing is stretched to
  h′ = L/round(L/h), so the finished piece can be up to half a round longer or shorter than drawn.
- **No round can have fewer than 4 stitches.** A sharp tip is held at 4 stitches (⌀ ≈ 0.8 cm in
  worsted) for as many rounds as the drawing is narrower. The pattern now says so, and by how much.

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
crocheter's fabric is from it is unknown. The Shape tab's "Amigurumi gauge" card offers three
inputs:

- **Nominal**: the default, labelled nominal and not measured.
- **Stuffed sample**: stitches and rounds in 5 cm, counted on a small stuffed ball or tube.
- **Two checks**: (1) the +N a round that makes a flat circle lie flat gives h/w = N/2π; (2) a tube
  of K stitches that measures C around gives w = C/K.

No "typical tight gauge" number is built in. The sample and check fields are prefilled with nominal
values and say so.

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
- **Already-curved regions keep their shape.** A sphere's counts give a surface that is already
  round, so pressure mostly tensions it. The textbook ball (+6 to the equator, even, −6) relies on
  stuffing to round a disc-tube-disc.

What the generator does now, honestly and only inside its own module: for closed (stuffed) pieces,
info notes say that a flat base or flat part will dome (with the diameter for a stiff insert), that
cone sides bulge and the point rounds, and that stuffing pulls corners round (the back-loop round
keeps a fold line, not a sharp edge). The existing back-loop round after sharp corners stays.

**A pressure term in the spring-network simulation** (`app/src/core/sim`, not touched here) would
need:

1. A closed surface to measure volume on. Triangulate the stitch graph of a closed piece: quads
   between consecutive rounds split into triangles, triangles at increases and decreases, and fans
   at the magic ring and at the closing gather (to a virtual pole particle). The open ends of an
   unclosed piece need a cap or a "no stuffing" flag.
2. An energy term −P·V(x), with V = (1/6) Σ_triangles x_a · (x_b × x_c) and gradient
   ∂V/∂x_a = (1/6) Σ (x_b × x_c). It can be added beside the springs, the way `addTableEnergy`
   adds the table's.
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
- **Increase placement that follows curvature.** Increases are spread evenly and staggered around
  each round, which is right for a surface of revolution. AmiGo places them non-uniformly by
  curvature on general meshes. That is roadmap Phase 4.
- **A stuffed preview.** The 3D view shows the unstuffed spring simulation. The lathe preview shows
  the shape the counts ask for with rigid stitches.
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
  smooth across it. A marked round near a corner stands in for that corner's automatic round.
- **Attachment ridges.** A round marked as a ridge is worked in back loops only (or front loops
  only). The pattern gets a `# Ridge:` line that says how many loops of the round below stay free
  and for what, and a closing note on where to join the attached part. The attached part (skirt,
  brim, hair) is **not generated**. Only the ridge and the notes are written.
- **Texture bands.** A span of rounds in one loop. The rounds keep their counts and the shape is
  unchanged. The schedule lists the band under its section.
- **Per round or per section, by thumb.** The "Front & back loops" card has big − / + steppers
  for the round, segmented choices (Edge fold / Ridge / Texture, Back / Front loops), and a list of
  marks, each with a delete button. Tapping a round range in "What the rounds do" picks those
  rounds. Marks are stored by round number in the saved state (`loops`). Switching preset clears
  them. A mark past the last round is ignored, with a note.

**What is nominal.** A one-loop round is said to come out a little taller and looser. There is
no measured figure for this in the project. "Height of a one-loop round" (`loopHeight`) multiplies
the height of the **marked** rounds only. It moves where they sample the outline, and a closed
piece fits fewer rounds. It also moves the realised profile. Its default is ×1.00, no adjustment,
and the card and the warnings call it nominal (in the spirit of decision 42). Automatic corner
rounds are never adjusted.

**Unchanged output.** When none of the new options are used, the generated text, sections,
warnings and realised profile are identical to before. `loops.test.ts` pins this with a hash over
864 patterns: every preset × param set × stitch × stagger × repeats × crisp corners. Old saved
designs load unchanged (`shapeState.test.ts`). One bug was fixed on the way: a dc piece with
symmetric repeats (repeat 12 > endMax 8) and a closed end looped forever. It now stops closing at
the repeat count. That case had no output before.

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
  with the usual increase limits. **Notation gap:** the notation cannot say "work into the free
  front loops of Rnd 11 of the Body". `of Rnd N` names a round of the same piece, and pieces join
  only along another piece's last round. So the pattern becomes a project with `piece Body:` and
  `piece Skirt:`. The skirt piece starts from a chain ring with the same count, and a comment says
  not to chain but to join in the free loops. The compiler reports one info diagnostic
  (`W_PIECE_UNJOINED`). The 2D drawing and the lathe preview show the skirt attached. The 3D view
  shows it as a separate, unattached piece, and the UI says so.
