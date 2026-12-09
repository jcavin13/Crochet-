# Geometry sources: snow crystals, radial organisms, ornament (study of 2026-12-08)

This note reads three groups of historical sources for **geometry and structure only**, and
asks what each adds to the three generators: the snowflake designer
(`app/src/core/generate/snowflake/`), the mandala designer (`app/src/core/generate/mandala/`)
and the doily designer (`app/src/core/generate/` doily `DoilySpec`). It does not repeat
`docs/mandala_design_notes.md` (Teneriffe, Cusack, Day, Meyer, Owen Jones, Audsley); where a
source only restates those notes, it is passed over.

Ground rules followed: no image and no wording from any source is reproduced here; everything is
described in my own words with a citation (book, plate or figure number, PDF page of the scan,
and printed page where readable). No sacred or ritual layouts, and no colour schemes, are
proposed. Nothing in the code or data was changed.

**Page numbers.** "PDF p." is the page of the scanned PDF in the project's source folder
(`books5/`), counting from 1. Printed page numbers are given where the scan shows them.

---

## 0. Sources and date checks

| Source | Date used | Where checked |
|---|---|---|
| W. A. Bentley, "Twenty years' study of snow crystals", *Monthly Weather Review* (MWR) vol. 29 no. 5, pp. 212–214 + plates I–III | May 1901 | masthead, PDF p.1; article PDF p.12–14; plates PDF p.53, 55, 57 |
| W. A. Bentley, "Studies among the snow crystals during the winter of 1901–2", MWR vol. 30, Annual Summary | 1902 | masthead, PDF p.1; article printed pp. 607–616 = PDF p.5–14 (printed = PDF + 602); plates I–XXII = PDF p.41–83 (plate *n* on PDF p.39 + 2*n*) |
| W. A. Bentley, "Studies of frost and ice crystals", parts 1–5, MWR vol. 35 nos. 8–12 | Aug.–Dec. 1907 | mastheads, PDF p.1 of each issue. These issues carry text only; the crystal photographs were not printed with them |
| J. Bourgoin, *Les éléments de l'art arabe: le trait des entrelacs*, Firmin-Didot, Paris | 1879 | title page, PDF p.5 |
| H. Dolmetsch, *Der Ornamentenschatz*, Julius Hoffmann, Stuttgart | 1887 | title page, PDF p.3 |
| R. Glazier, *A Manual of Historic Ornament*, B. T. Batsford, London | 1899 | title page, PDF p.7 |
| A. Racinet, *L'Ornement polychrome*, Firmin-Didot, Paris, 3rd edition | **no date printed** (n.d.) | title page, PDF p.12. Treated as survey only, per the project rules for undated books |
| E. Haeckel, *Kunstformen der Natur*, Bibliographisches Institut, Leipzig und Wien | 1899 (preface date) | title page PDF p.7 has no year; the preface is dated 16 February 1899, PDF p.10 |

All dates agree with `books5/ALL_sources.csv`.

---

## 1. Bentley's snow crystals

### 1.1 Terms

- **Crystal axis / arm / ray.** A snow crystal is a thin six-sided ice crystal. Bentley calls
  the six main arms *primary rays*; side branches growing off them are *secondary rays*; branches
  off those are third-order. In the snowflake designer, a primary ray is an `arm`, a secondary
  ray is a `branch`.
- **Tabular** (Bentley, after Hellmann): flat, plate-like crystals. **Columnar**: crystals
  elongated along the six-sided prism's long axis, like a short pencil.
- **Lamellar** (solid tabular): a solid flat hexagon or six-lobed plate.
- **Stellar**: an open star with a small solid plate (a *nucleus*) in the middle.
- **Fern-stellar**: an open star with no solid nucleus, arms heavily branched like fern fronds.
- **Dendrite** (tree-like): an arm carrying many side branches. A "stellar dendrite" is a
  six-armed dendrite.
- **Sectored plate**: a plate whose six sectors are marked off by raised ridges running from the
  centre to the corners (the ridges are thickened lines in the ice, not gaps).
- **Nucleus**: the first-formed central part, seen as a distinct small shape (star, hexagon or
  disc) in the middle of a larger crystal.
- **Doublet / capped column**: a short column with a flat plate grown on one or both ends
  (Bentley's "doublets"); a three-dimensional object.
- **Granular / rimed**: crystals coated with frozen cloud droplets, giving a lumpy surface.
- **Trigonal**: three-fold; a crystal that grew with three long and three short sides, so it looks
  triangular.

### 1.2 What Bentley himself states (text)

Bentley (1902, printed p. 607, PDF p.5) warns that he chose the most beautiful crystals to
photograph, not the most typical ones, so his plates over-represent symmetric forms. Any
"frequency" of a form taken from his plates is therefore biased. His frequency tables (Tables 4–6,
pp. 609–610) are not readable in the scan, so **no counts of form frequencies are reported here**.

Points of structure he states in words (own paraphrase):

- **Classification** (1902, p. 609, PDF p.7): lamellar (examples 746, 850), stellar (709, 731),
  fern-stellar (842, 920, 737), doublets (561), needles (700, 227), granular (529, 700, 704, 807).
- **Growth history read from the centre** (1902, p. 611, PDF p.9): the commonest nuclei are a
  six-rayed star, a solid hexagon and a circle; a crystal often went star → hexagon → further
  arms, each stage visible as a ring. This is exactly the order the designer already builds
  (centre, then `body` rounds, then `arm`s).
- **Lines inside crystals** are trapped air, not cracks (1902, pp. 610–611).
- **Irregular forms** (1902, pp. 612–613): wind breakage and the closeness of a neighbouring
  crystal spoil symmetry. Named cases: one stunted point (859); two oversized points (740); three
  large plates on alternate corners (775); faster side-branching on two opposite arms (781);
  outgrowths on alternate opposite arms (792); one abnormal half (815, 833); four arms alike and
  two stunted (884); overlapping additions (885); growth in one direction only (702).
- **1901** (MWR May 1901, PDF p.13–14): small plates acquire branching additions at their corners
  in lower cloud (nos. 7, 8, 11, 15, 16); hexagonal nuclei can turn partly triangular (19); on one
  day secondary rays grew so broad that a little more growth would have filled the gaps between
  them; local storms gave large, frail branched crystals with no solid centre (24). Sizes listed
  run from about 1/5 to 1/3 inch across.
- **Branch angle** (1907, part 2, PDF p.13; part 3, MWR Oct. 1907 pp. 438–439, PDF p.3): in the
  branched frost forms Bentley describes, secondary rays leave the primary at **about 60°**, and
  sometimes deviate toward a right angle. In snow crystals, side branches run parallel to the
  neighbouring arm, which is also a 60° angle (visible in 1902 pl. I no. 108 and pl. VI no. 730).
- **Growth sequence of a thin ice crystal** (1907, part 4, MWR Nov. 1907 pp. 512–513,
  PDF p.10–11): disc → disc with six equally spaced scallops → scallops all round, the first six
  growing fastest → six-petalled "flower" → six primary rays → secondary rays → fully branched.
  This is a ready-made **series of presets of rising complexity**.

### 1.3 Structural taxonomy from the plates

Each entry says what the arm does: where the branches sit, at what angle, whether they shorten
toward the tip, what the centre is, and whether the sides match. Plate numbers are 1902 plates
unless marked 1901; the three-digit numbers are Bentley's photograph numbers.

**A. Plain plates (no arms).**
- Solid hexagon (850; pl. XV); concentric hexagons inside one another (745, 746; pl. VII);
  hexagon with a scalloped edge (826; pl. XIII).
- *Sectored plate*: ridges from centre to corners (10, pl. I; 741, pl. VII; 761, 765, pl. VIII;
  900, pl. XIX). In 837 (pl. XIV) there are about twelve ridges, six to the corners and six to
  the mid-sides, plus a hexagonal line at about half the radius and notched lobe tips.
- *Six-lobed plate*: the plate's six corners grown out into broad rounded lobes (564, pl. III;
  770, 790, pl. IX–X; 792–797, pl. XI).

**B. Plate with things at the corners.**
- Small hexagonal plates on short necks at each corner (739, pl. VII; 768, pl. IX; 707, pl. IV).
  In 866–868 (pl. XVII), 889–890 (pl. XIX) and 936–937 (pl. XXII) these corner plates are large
  enough to look like six hexagonal petals round a hexagonal centre.
- Unequal corner plates: two larger (740), three large on alternate corners (775), unequal round
  a triangular centre (750).
- Short tufts of dendrite growing only from the six corners of a plate (736, pl. VI); a ring of
  tiny fringe inside a plate (779, pl. IX).

**C. Stellar crystals: arms from a plate centre.**
- *Bare arm, branching only at the tip*: thin arms, no side branches near the centre, then a
  small burst of branches or a small plate at the very end (342, pl. I; 584, pl. III; 733, pl. VI;
  817, pl. XIII; 1901 no. 5). In 895 (pl. XIX) branches occupy only the outer half of each arm.
- *Arm ending in a plate*: arm tip widens into a flat hexagon (733, 786, 872, 892). Short stubby
  arms ending in plates (257, pl. I; 824, 862).
- *T-shaped or arrow tips*: a broad arm capped by a crosswise plate (709, pl. IV; 814, pl. XII;
  927, pl. XXI), or ending in an arrowhead or leaf shape (904, pl. XX).
- *Paired plate-branches*: one or two pairs of short flat side plates on each arm (504, pl. II;
  726, pl. VI; 789, pl. X; 841, pl. XV; 894, pl. XIX), sometimes at two levels.
- *Slender ray with no branches*: six thin arms, no secondaries (712, pl. V; 875, pl. XVII,
  which has only very short spurs). In the photographs each ray seems to be made of two parallel
  ribs. This may be what is meant elsewhere by a "split" arm; I describe it cautiously because
  Bentley does not name such a class.

**D. Dendrites (fern-like arms).**
- *Fern / stellar dendrite*: arms carrying many parallel side branches at about 60°, longest
  near the centre and shortening toward the tip, so each arm's outline is a long triangle
  (108, pl. I; 773, pl. IX; 783–784, pl. X; 877–883, pl. XVIII). In 108 and 731 the lowest
  branches almost reach the neighbouring arm.
- *Lance-shaped envelope*: branches short at the base, longest at mid-arm, short at the tip
  (852, pl. XVI; 735, pl. VI). In 735 ("starfish", Bentley's name) six long narrow ribbed rays
  carry short dense barbs along their whole length, and sit in a six-lobed plate that reaches
  about one third of the way out.
- *Fork into a small star*: in 920 (pl. XX), the centre is open (only a tiny six-rayed star);
  each arm forks at about 0.45 of the radius into a branch pair as long as the rest of the arm,
  so each arm ends in what looks like a small three-pointed star, and there are third-order barbs.
- *Fern from a large plate*: a hexagonal plate about half the full radius, with fern arms
  leaving its corners (823, pl. XIII; 723, pl. V).
- *Broad-armed dendrites*: arms with wide, lobed branches (582, pl. III; 848, pl. XV; 852).

**E. Plates with windows (a ring joining the arms).**
- In 755 (pl. VIII) and 787 (pl. X) the first branch pair of each arm meets the first pair of the
  next arm at about half the radius, making a hexagonal ring with six triangular openings between
  ring and centre; the arm spines continue beyond the ring.
- In 785 (pl. X) the central plate is pierced by six round windows at about a quarter of the
  radius, and fern arms start at about 0.55 of the radius.

**F. Three-fold and two-fold forms.**
- *Truncated triangle*: a hexagon with alternate sides long and short (405, pl. II; 754, pl. VIII;
  776, pl. IX; 801, pl. XI). 482 (pl. II) has three large and three small lobes.
- *Trigonal dendrite*: 730 (pl. VI) has a triangular centre, three arms 120° apart, each carrying
  about five broad branches per side running parallel to the next arm.
- *Oblong (two-fold) hexagons*: 488, 513 (pl. II); 749 (pl. VII); 812 (pl. XII).
- 1901 plates nos. 2 and 3 are triangular.

**G. Columns, needles, doublets, rimed crystals.**
- Needles (227, pl. I); columns (700, 701, pl. IV; 857, pl. XVI); hollow-ended columns (777,
  pl. IX); doublets seen from the side (561, pl. II; 580, pl. III); rimed (529, pl. II; 718, pl. V).

**H. Twelve-branched crystals: not found.** I found **no clear twelve-armed crystal** in the
1901 plates or the 22 plates of 1902. The nearest is 837 (pl. XIV), a plate with twelve ridges.
The designer's 12-point and `major-minor` options are fine as design choices but have no support
from these Bentley plates. (Twelve-branched snow crystals are known from later literature as two
six-armed crystals joined at 30°; that is outside these sources.)

**I. Capped columns seen end-on: not shown.** Doublets appear only in side view (561, 580). Seen
end-on, a capped column would look like a hexagon inside a hexagon; the plain concentric hexagons
of 745 and 746 give the look, but Bentley does not say these are columns viewed end-on.

### 1.4 Mapping to the snowflake designer

The rule for every entry: **a chain can only branch where a stitch can be worked.** In crochet, a
branch is a chain worked out from the arm and then worked back toward it (with slip stitches or
single crochet), so a branch needs an existing stitch or chain at its root. A plate needs a base
of stitches to build rows or rounds on. Anything floating free (a branch that starts in mid-air,
two layers stacked at different heights) has nowhere to start.

| Bentley form | Today in the designer | Verdict |
|---|---|---|
| Fern dendrite, branches shortening toward tip (108, 773) | `arm.branches` up to 3 pairs, `graded` | **Can make** (the `fern` preset). More pairs would need a longer arm |
| Branches at 60° to the arm (108, 730; 1907 text) | branch angle fixed at 50° (`BRANCH_ANGLE`, `core/sim/spine.ts`) | **Needs parameter** (angle 50/60°). In crochet the angle is set by blocking and by the length of the return; 60° asks for slightly longer branches |
| Branches only near tip (342, 584, 817, 895) | branches spread along the arm | **Needs parameter**: branch position (spread / outer half / tip only) |
| Lance-shaped envelope (852, 735) | `graded` gives shortening only | **Needs parameter**: branch length profile (equal / shortening / lance / tip-heavy) |
| More than 3 branch pairs (735, 877–883) | 0–3 | **Needs parameter range** 4–6, with a minimum arm length (each pair needs at least two chains of arm between roots) |
| Arm ends in a plate (733, 786, 872, 892) | tips: picot, trefoil, spike, bobble, loop, crown, cluster | **Needs new tip**: a small ring of chains filled with stitches (a "plate tip"). `bobble` and `loop` only approximate it |
| T-cap or arrow tip (709, 814, 927, 904) | `crown`, `trefoil` are close | **Can make, roughly**; a true crosswise bar is a new tip (`bar`: chain out, chain across, work back) |
| Paired flat plate-branches (504, 726, 841) | `branchForm` picot or chain | **Needs new branch form** `plate` (a branch that ends in a small filled ring) |
| Broad paddle / lobed arms (257, 564, 792–797) | arms are chain spines with thin branches | **Needs new arm form**: a blade worked in rows of taller stitches on both sides of the spine. Crochetable, heavier |
| Solid / sectored plate (10, 761, 837, 850) | `body` motifs: hexagon, corners, major-minor | **Can make** as hexagon body; ridges need a raised-stitch (post stitch) line along corners: **new body option** |
| Concentric hexagons / ridged rings (745, 746, 744, 837) | `body` rounds | **Can make** as several body rounds; a visible ridge needs a back-loop-only round (crochet into one strand to leave a line). **New option** |
| Corner plates on necks, six-petal plate (739, 866–868, 936) | `body` 'corners' motif and arm tips | **Needs new preset**: short arms (2–4 chains) with plate tips |
| Ring joining first branch pairs (755, 787) | `outer.chains` joins arm *tips* only | **Needs new element**: an inner join that links the first branch pair of each arm to its neighbour's (join-as-you-go at mid-radius) |
| Arm forking into a small star (920) | no third-order branching | **Needs new element**: one fork pair whose branches carry their own picots. Crochetable as chain branches with picot tips |
| Windows in the plate (785) | none | **Can make in principle** as a body round with chain gaps (like a filet ring); new body motif |
| Truncated triangle / trigonal (754, 730, 482) | `points` 3, `major-minor` | **Can make** with points 3 or major-minor, but there is no preset |
| Oblong two-fold hexagons (488, 513) | none; everything is n-fold | **Not worth it**: would break the round-based symmetry the generator relies on |
| Unequal arms (740, 781, 884) | none | **Needs parameter** (off by default). Crochetable, but most users want symmetry |
| Needles, columns, hollow columns (227, 700, 777) | — | **Not crochetable** as flat lace: they are solid rods or 3-D prisms |
| Doublets / capped columns (561, 580) | — | **Not crochetable** in the flat; would need two motifs stitched to a short tube |
| Rime / granular coat (529, 718) | `bobble` tip | **Texture only**: bobbles or popcorns can hint at it; not a structure |
| Interior air lines (1902 p. 610) | — | **Surface only**: could be added as surface slip stitch afterwards, not part of the fabric |
| Overlapping additions (885) | — | **Not crochetable**: two layers at the same place |

### 1.5 Proposed presets and parameters (each tied to plates)

All of these must be new options defaulting to today's behaviour, or a new sampler version,
because the existing presets are pinned byte-for-byte by tests.

1. **`branchAngle` 50° | 60°** (new parameter). Source: 1902 pl. I no. 108, pl. VI no. 730;
   1907 part 2 PDF p.13. 60° gives the parallel-to-the-next-arm look of real dendrites.
2. **`branchPlacement` spread | outer | tip** (new parameter). Source: 342 (pl. I), 584 (pl. III),
   817 (pl. XIII), 895 (pl. XIX). Preset **"bare-stem star"**: long bare arm, 2 short branch pairs
   in the last third, picot tip.
3. **`branchProfile` shortening | lance | tip-heavy** (extends `graded`). Source: 108 (shortening),
   852 and 735 (lance). Preset **"starfish"** after 735: hexagon body of two rounds, long arm,
   5–6 pairs of short picot branches along its whole length, lance profile.
4. **Plate tip** (new `tip`: chain ring filled with stitches). Source: 733 (pl. VI), 786 (pl. X),
   872 (pl. XVII), 892 (pl. XIX). Preset **"plate-tipped star"**: thin arms of 8–10 chains, no
   branches, plate tips.
5. **Six-petal plate** preset: hexagon body plus very short arms (2–3 chains) with plate tips,
   so the tips touch and read as six hexagon petals. Source: 739 (pl. VII), 866–868 (pl. XVII),
   936–937 (pl. XXII).
6. **Plate branches** (new `branchForm: 'plate'`). Source: 504 (pl. II), 726 (pl. VI), 841
   (pl. XV), 894 (pl. XIX). Preset **"paired plates"**: one pair near mid-arm, plate tip.
7. **Inner join ring** (new element: first branch pair of each arm joined to the neighbour's).
   Source: 755 (pl. VIII), 787 (pl. X). Preset **"windowed star"**: six triangular openings
   round the centre, spines continuing past the ring. Stiffens the motif, which crocheters value.
8. **Forked arm** (new element: one long branch pair at about 0.45 of arm length, each branch
   carrying a picot pair). Source: 920 (pl. XX). Preset **"open fern-star"** with `ring` centre.
9. **Broad blade arm and T-cap** (new arm form and tip). Source: 257 (pl. I), 709 (pl. IV),
   792–797 (pl. XI), 927 (pl. XXI). Preset **"paddle star"**: short wide arms worked in tall
   stitches with a crosswise bar tip.
10. **Ridged plate body** (new body option: back-loop-only round, or post-stitch ridges to the
    corners). Source: 10 (pl. I), 744–746 (pl. VII), 837 (pl. XIV). Preset **"sectored plate"**:
    two or three body rounds with corner ridges and no arms, or very short ones.
11. **Truncated-triangle preset** using existing `points: 3` or `major-minor`. Source: 754
    (pl. VIII), 776 (pl. IX), 730 (pl. VI). Uses only existing parameters.
12. **Growth-stage series**: five presets of rising difficulty that follow Bentley's own
    sequence, disc → scalloped disc → six-petal → six rays → branched (1907 part 4, PDF
    p.10–11; 1902 p. 611). Useful as a learning path; uses existing parameters plus #4.

Optional, off by default: **`irregular`** (one or two arms shorter), after 740, 781, 884. Real
crystals are rarely perfect (Bentley says so, 1902 p. 607), but this is a style choice, not a
priority.

---

## 2. Haeckel, *Kunstformen der Natur* (1899): radial organisms

### 2.1 Terms

- **Radiolarian**: a single-celled sea organism that builds a glassy skeleton, often a
  perforated sphere ("lattice shell") with spines.
- **Lattice shell**: a shell made of a net of bars with holes (pores) between them.
- **Diatom**: a single-celled alga in a two-part glassy case, often a flat disc with radial ribs.
- **Desmid**: a single-celled freshwater alga made of two mirror-image halves.
- **Medusa**: a jellyfish. **Radial canal**: a canal running from the centre to the rim.
- **Echinoderm**: starfish, sea urchins, brittle stars, sea lilies; usually five-fold.
- **Ambulacrum** (plural ambulacra): in echinoderms, one of the five radial bands carrying rows
  of small pores for the tube feet. In a sand dollar they form a five-petalled pattern.
- **Dichotomous branching**: each branch splits into two equal branches, again and again.
- **n-fold**: having n identical sectors around the centre.

### 2.2 What is new against `mandala_design_notes.md`

The design notes cover divisions 3–16 (with 7, 9, 11 rare), star polygons, ×2 and ×1.5 growth,
and alternation of A/B sectors. Haeckel adds the following, all purely geometric. Plate (Tafel)
numbers are Haeckel's; PDF pages are where the plate appears in the scan. Counts marked "about"
were made by eye on renders and may be off by one or two.

**a. Five-fold structures and their doublings (5 → 10 → 20).**
- Brittle star with five arms carrying spines on every segment (T. 10, PDF p.57); starfish with
  five arms (T. 40, PDF p.191).
- Sand dollar (T. 30, PDF p.145): a five-petal flower of ambulacra, each petal edged by two rows of
  pores, and five radial grooves forking repeatedly toward the rim. Haeckel's text (PDF p.141)
  describes the shell as 20 meridian rows of plates grouped as 5 × (2 pore-bearing + 2 plain):
  a **grouped order 20 = 5 × (2 + 2)**, which is an A A B B pattern, not the A B alternation in
  the notes.
- Sea lily bud (T. 80, PDF p.395): five-pointed star of petals, each petal ribbed in a chevron
  (feather) pattern, inside a pentagon.
- Basket star (T. 70, PDF p.345): five arms forking in halves, 5 → 10 → 20 → … with curled tips:
  **dichotomous growth**.

**b. A ring whose count does not divide the centre.**
- Narcomedusae (T. 16, PDF p.83): a four-fold centre (cross) inside a ring of about 9–10 lobes;
  another figure has about 7–8 lobes. The outer count is not a multiple of four.
- For the generators this means a **"free change of order"** between zones (4 → 9 or 4 → 10),
  which neither ×2 nor ×1.5 provides. In crochet it needs one plain round (all stitches
  identical) between the zones, on which the new repeat count is laid out evenly; the stitch total
  of that round must be divisible by both counts or have a stated remainder. 4 → 10 is easy
  (a 20- or 40-stitch round); 4 → 9 needs a 36-stitch round.

**c. Pentagonal web: radial beams joined by concentric polygons.**
- *Heliodiscus* and relatives (T. 11, PDF p.63): a five-armed star whose five radial beams carry
  short crosswise spurs that join into three or four concentric pentagons, like a spider's web.
  The same plate has discs with 2, 3, 4 and 5 arms and an eight-armed form.
- Crochet: a spoke-and-ring net. Spokes of chain, and each "ring" a round of chains caught to each
  spoke with a single crochet. The doily `chainmesh`/`wheel` motifs come close; the new part is
  that the rings are **straight polygon sides** (chains pulled taut between spokes), not arcs, and
  that the number of sides is odd (5).

**d. Lattice shells: meshes multiplying outward.**
- *Dorataspis* and relatives (T. 41, PDF p.199; text PDF p.195): spines each grow two (opposite)
  or four (crosswise) side processes; these meet and fuse into a lattice, leaving two or four
  pores round the base of each spine. A flat view shows a central ring, a four-armed cross, then
  rings of polygonal meshes whose count increases outward. The visible spines are four long ones
  on the axes and four shorter ones (about three quarters as long) on the diagonals.
- *Circogonia* (T. 1, PDF p.15; text PDF p.13): a twenty-faced shell with hollow spines at the
  twelve corners, each spine ringed by pores at its base and ending in five small teeth.
- Crochet: the notes have trellis rounds that double. What is new is **pores clustered round each
  spoke** (a small ring of chain loops at every spoke root, then a net round) and **spokes of two
  lengths, long on the axes and shorter on the diagonals**.

**e. Alternating spine lengths on a 4 + 4 or 8 + 8 plan.**
- *Xiphacantha* and the twenty-spine radiolarians (T. 21, PDF p.105; text PDF p.105–107): twenty
  spines placed in five parallel circles (equator, two tropics, two near the poles), four per
  circle, the tropical ones turned 45° from the others. Seen from a pole, eight spines show, in
  two lengths, with tufts between them.
- For a flat design: **eight spokes in two lengths, long and short alternating**, each with a
  small ornament between. Today's `major-minor` in the snowflake does long/short for points; the
  mandala `rays` zone could take an `alternate` length option.

**f. Tips that end in a whorl or crown.**
- *Aulographis* (T. 61, PDF p.307): radial hollow tubes ending in small whorls of knobbed
  branches; some stalks carry paired whorls at intervals along their length.
- Desmids (T. 24, PDF p.117): three- and four-armed cells with forked tips.
- Crochet: a ray that ends in a small picot cluster (three or four picots from one stitch). The
  snowflake has `crown` and `cluster` tips; the mandala `rays` zone does not.

**g. A sawtooth girdle.** *Astrosphaera* (T. 91, PDF p.453): a perforated sphere surrounded by a
flat girdle of about 16 triangular teeth, each with a radial rib; another figure is a four-armed
spongy cross whose arms fork twice (4 → 8 → 16 tips). A sawtooth band is easy in crochet (a round
of graduated stitches, short-tall-short); it may already be covered by `waveband` zigzag.

**h. Network between spokes.** Jellyfish *Pilema* (T. 88, PDF p.437): eight radial canals with an
irregular joined-up net filling the spaces between them, inside about 16 sectors and 8 rim lobes.
In crochet a net between spokes is a mesh round; the new point is that the net is **finer than the
spoke spacing** and runs right up to the spokes (mesh stitched into the spokes on both sides).

**i. Cell colonies: rings of cells.** *Pediastrum* (T. 34, PDF p.165): flat colonies of cells in
rings, e.g. 1 central + 5 + about 10, and another with rings of about 6–8, 14–16 and 26–30
cells; the rim cells each bear two horns; small holes sit between cells. This is a direct model
for **motif-join doilies**: small motifs (cells) joined in rings whose counts roughly double, with
the rim motifs given two picot "horns". The 1–5–10 colony is a five-fold version of the
hexagonal join layouts common in crochet.

**j. A/B textured sectors at order 16.** Diatom discs (T. 4, PDF p.29): a disc of 16 radial
sectors, alternately hatched and plain (8 + 8), with small knobs on the rim; another disc has
about 32 ribs. The notes cover A/B alternation; the new point is alternation by **texture only**
(solid stitches versus open mesh) in a single round, which is easy in crochet.

**k. Bead ring of satellites.** *Collosphaera* colony (T. 51, PDF p.251): about twelve small
spheres round a central one; another ring of about 14–16. In crochet, a ring of bobbles or small
joined circles, comparable to `stations` but without the satellites.

**l. Six- and four-fold medusae.** *Carmarina* (T. 26, PDF p.125), *Periphylla* (T. 38, PDF
p.181) 4 → 8 → 16, *Aurelia* (T. 98, PDF p.487) 4 → 8 → 16 rim parts, *Aequorea* (T. 36, PDF
p.173) with very many (50 or more) radial canals. These confirm ×2 growth already in the notes;
*Aequorea* suggests a fine-spoke round (many thin spokes) as a texture.

Plates looked at and judged of little geometric use for the designers: T. 22 (bilateral),
T. 31 (bell-shaped lattice shells), T. 71 (rings with two-sided symmetry), T. 84 (diatoms
duplicating T. 4), T. 90 and T. 95.

### 2.3 Mapping to mandala and doily designers

| Idea | Plate | Designer fit |
|---|---|---|
| Orders 5, 10, 20 as a family (×2 and 5 × 4) | T. 30, T. 70, T. 80 | Mandala V3 orders already include 5 and 10; add 20 and a `5 → 10 → 20` growth path |
| Order 9 | T. 16 | Mandala orders lack 9; doily symmetry range allows it |
| Free order change between zones (4 → 9, 4 → 10) | T. 16 | New zone transition: plain "redistribution" round |
| Polygon web (straight sides between spokes) | T. 11 | New mandala zone or doily motif |
| Pores round each spoke + mesh rings growing outward | T. 41, T. 1 | Extension of `trellis` |
| Long/short alternating spokes | T. 21, T. 41 | `rays` option |
| Crowned/whorled ray tips | T. 61, T. 24 | `rays` tip option |
| Grouped order 5 × (2 + 2) | T. 30 text | `petalring` or `chequer` grouping (A A B B) |
| Dichotomous arms 5 → 10 → 20 | T. 70, T. 91 | New zone: forked rays, each fork a ×2 step |
| Ring-of-cells joined motifs (1–5–10, 6–12–18…) | T. 34 | Doily: joined-motif layout; large change |
| Texture-only alternate sectors | T. 4 | `chequer` texture variant |

---

## 3. Ornament books: what is new

### 3.1 Bourgoin 1879 (*Les éléments de l'art arabe*)

Bourgoin treats geometric interlace (bands that cross over and under one another) as a
construction problem. What goes beyond the design notes:

- **Rosette from a star and a cutting circle** (text for pl. 68, PDF p.24; pl. 48 similar for the
  octagonal case). Divide a circle into *N* equal parts (24 in his example), join every *k*-th
  point to draw a star, extend the star's sides, then draw a second, smaller circle whose radius
  you choose freely: where it cuts the extended sides you get a ring of petal-shaped cells round
  the star. **The free radius controls how fat or thin the petals are.** The notes describe star
  polygons; the second-circle rule is new and is one parameter (ratio of inner circle to outer).
  A plate in the dodecagonal series (PDF p.193; plate number unreadable in my render) shows the
  result: a twelve-pointed star, a ring of twelve petal cells, and small kite shapes outside.
- **Rosettes of different counts do not fit exactly** (text for pl. 163, PDF p.40). Fitting
  rosettes of 5, 6, 7 and 8 cells together leaves small errors (he gives fractions such as 8/105,
  1/30, 1/105), largest on the smallest rosette; craftsmen absorbed them by eye. For crochet this
  is the honest statement that **changing repeat count between rounds always needs a
  fudge**, and the fudge is best put where the count is smallest. Pl. 185–189 combine rosettes of
  9, 10, 12 and 16 cells.
- **Seven-fold family** (pl. 164–167, text PDF p.41): circle in 28 parts, joining every 2nd, 4th
  or 6th point; rosettes of 14 cells linked by small heptagons. Gives a worked order-14 case.
- **Families by initial figure** (intro, PDF p.11–16): patterns grouped as hexagonal, octagonal,
  dodecagonal, heptagonal, pentagonal, and stars grouped by 3 and 4. He recommends reducing a
  pattern to its basic square or triangular tile and repeating it, and warns against
  over-exactness (PDF p.14).
- **Pinwheel ("revolved") arrangement** (PDF p.16): a three-armed figure rotated so that its arms
  all lean the same way. The notes' `wings` lean `oneway` already does this; Bourgoin confirms it
  as a standard family.
- **Two or three layers of interlace** in one design (intro). Crochet imitation: **two loop
  rounds** where the chains of the second round pass behind or through the loops of the first
  before being caught down, so the loops appear to interlock. This is crochetable (it is how
  linked-loop or "woven" chain rounds are made) but hard to pattern clearly and hard to block.
  Surface crochet (slip stitches worked on top afterwards) is an easier fake.

### 3.2 Glazier 1899 (*A Manual of Historic Ornament*)

Mostly overlaps the notes (frets, interlace, radiation). One item is new:
- **Guilloche** (PDF p.135): a band of two or more curving strands twisted round each other, with
  small round "eyes" between the crossings, and the eyes filled with small rosettes or dots.
  Glazier also notes the straight fret used concentrically inside round cups (same page).
  In crochet, a guilloche band is a pair of arched chain rounds offset by half a repeat (already
  in the notes), with **a bobble or a small picot ring set in each eye**: that filler is new.
- A list of design principles (repetition, alternation, symmetry, radiation, balance,
  proportion, contrast, intersection, and others; PDF p.143), all already implied by the notes.

### 3.3 Dolmetsch 1887 (*Der Ornamentenschatz*)

Taf. 19 (PDF p.65) shows round plates with: a hub of about 16 thin petals; a ring of 8 large
pointed lobes alternating with 8 small; and a sawtooth rim band. The **large/small lobe
alternation inside one ring** (8 + 8) is the useful structure; it maps to `petalring` with the
existing `broadnarrow` alternation, so it confirms rather than adds. An eight-pointed star built
of interlocking pointed arches appears on the same plate. Little else is new.

### 3.4 Racinet, n.d. (survey only)

Undated, so used only as a pointer. Two structural remarks from its introduction to geometric
ornament (page not located; the scan has no text layer):
- Rosette scrolls all start from one common root at the centre.
- Broad, bold shapes are kept for the outer ring and fine work for the centre: the **reverse** of
  the "finer outward" grading in the notes. A designer option to grade **coarser outward** is
  worth having either way.
A bookbinding plate text notes the special joining figure needed where two rosettes of unequal
size touch, which agrees with Bourgoin's pl. 163 point. The rosette plate PL. XXVII is from a
religious manuscript and is excluded under the owner's rule.

---

## 4. Ranked list: the ten most useful additions

Ranked by usefulness to users weighed against effort. "Difficulty" is the crocheter's
difficulty, not the programmer's.

1. **Plate tip for snowflake arms** (filled chain ring at the arm end) unlocks the whole family of
   plate-tipped and six-petal crystals. Bentley 1902 pl. VI 733, pl. XVII 866–872, pl. XXII 936.
   Difficulty: easy (a small ring worked into a chain).
2. **Branch placement and profile** (spread / outer / tip-only; shortening / lance) changes the
   silhouette more than any other single control. Bentley 1902 pl. I 108, 342; pl. VI 735;
   pl. XIII 817; pl. XIX 895. Difficulty: easy, same stitches as today.
3. **60° branch angle option**, matching real dendrites where branches run parallel to the next
   arm. Bentley 1902 pl. I 108, pl. VI 730; 1907 part 2 PDF p.13. Difficulty: easy; the angle
   comes from blocking and a slightly longer return.
4. **Inner join ring (windowed star)**: first branch pairs joined to the neighbour's at mid-radius,
   making a stiffer motif with six triangular windows. Bentley 1902 pl. VIII 755, pl. X 787.
   Difficulty: moderate (one join-as-you-go per arm, needs counting).
5. **Free order change with a redistribution round** (for example 4 → 9 or 4 → 10) in the
   mandala, with the fudge placed where the count is smallest. Haeckel T. 16; Bourgoin pl. 163.
   Difficulty: moderate; the plain round is easy but the even spacing must be written out.
6. **Bourgoin's star-plus-second-circle rosette**, one new ratio parameter controlling petal
   width in a star rosette zone. Bourgoin pl. 68 and pl. 48 text, PDF p.24. Difficulty: moderate;
   petals become chain loops of computed length.
7. **Alternating long/short spokes and crowned ray tips** in the mandala `rays` zone. Haeckel
   T. 21 and T. 41 (lengths), T. 61 (crowns). Difficulty: easy.
8. **Polygon web zone** (straight chains between spokes, odd orders like 5). Haeckel T. 11.
   Difficulty: moderate; taut chains need exact lengths or the polygon sags into arcs.
9. **Growth-stage snowflake presets** (disc → scallops → petals → rays → branches), a teaching
   ladder taken from the crystals' own growth. Bentley 1907 part 4 PDF p.10–11; 1902 p. 611.
   Difficulty: easy to hard across the five presets, which is the point.
10. **Ridged and sectored plate bodies** (back-loop-only rounds for concentric hexagon lines,
    post-stitch ridges to the corners). Bentley 1902 pl. I 10, pl. VII 744–746, pl. XIV 837.
    Difficulty: easy to moderate; post stitches are a known technique but slower.

Considered and left out of the ten: dichotomous forking arms (Haeckel T. 70, T. 91; heavy to
crochet, as each fork doubles the work); ring-of-cells motif-join doilies (Haeckel T. 34; a large
generator change); interlace imitation (Bourgoin; hard to pattern clearly); broad paddle arms with
T-caps (Bentley pl. XI, XXI; good but heavier and less lace-like).

---

## 5. Uncertainties and limits

- Bentley's frequency tables (1902 Tables 4–6) are unreadable in the scan; no frequencies are
  claimed. His plates are deliberately biased toward symmetric crystals.
- Descriptions of individual Bentley photographs come from my viewing of page renders at modest
  resolution; fine details (exact branch counts, "two-ribbed" rays in 712 and 875) could be off.
- No twelve-branched crystal and no end-on capped column were found in these plates; this is a
  negative finding for these items only.
- Haeckel counts marked "about" were counted by eye; organisms vary, and Haeckel's plates are
  partly idealised drawings.
- Several Bourgoin plate numbers could not be read on the renders; the plate numbers given come
  from his text, which refers to them by number.
- Racinet is undated and its scan has no text layer; its points are survey-only and the page of
  the introduction was not located.
- Dolmetsch's Rouen faience plates (text near PDF p.211) were not viewed.
