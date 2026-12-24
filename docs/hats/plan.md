# Hats: the page, and what is missing

Status: version 1 is built (`#/hats`, `app/src/features/hats/`, core in `app/src/core/hat/`). Section 1 is what the page
has now; sections 2 and 3 are wishes, none of them needed for version 1.

## 1. The page on a phone, from top to bottom

1. **Title, "New" badge, Save, Open in;** then Surprise me, Undo and Redo.
2. **Start from a style:** seven cards with a picture, in one row that scrolls sideways.
3. **The hat.** A side drawing, redrawn at once: every round at its own height, with stripes, textures, the rib
   folded up and the edge rolled. Beside it "52 cm around, 22.4 cm long", the head, the stitches, and buttons to the
   pattern and to 3D. This card stays in sight while the choices scroll by.
4. **What the stitches do to the size:** planned and real, in words; in yellow above 4 %.
5. **Who is it for?** Size or own measurement (cm or inches), fit, ease in % and cm, length.
6. **Yarn and stitch.** Yarn and hook, stitch, "Your gauge". While it is empty: "Estimated. Make a swatch."
7. **Shape.** Crown, brim (six pictures), rib, depth of the brim. **Earflaps:** a switch, the hat from the front, the side
   and the back, width, depth, colour; ties for grown heads only. What does not fit is greyed out, with the reason.
8. **Colours, texture.** Up to five colours, stripes one by one or all over, up to two bands of texture.
9. **Results** in tabs: Pattern, Chart, 3D, Yarn (per colour), Heads (the ten sizes, too tight to too loose).

On a wide screen 5 to 8 are the left column; 3, 4 and 9 the right one. The page keeps its last design, reads
stored designs with care, and remembers a gauge for each yarn and stitch.

Not in version 1: opening a saved hat again in the designer (it is saved as a pattern; the store knows only the
round-lace and pixel designers), a pompom, a link that carries a design.

## 2. 3D

**The view that exists.** The 3D page's "Stuffed" view, with "Show it sewn onto something flat", shows a hat as one
expects it: crown up, standing on its edge, filled out. The Hats page shows the same view in its 3D tab through a thin
wrapper (`FilledOut.tsx`), with a dark inside in place of the cream stuffing (`inside="dark"`, an optional property of
`SimView` that no other page uses) and its own words: "Not measured: how much your fabric stretches."

- It works for all seven styles in ten sizes and three stitches (210 hats) and for the first 60 surprises.
- Folded ribs and rolled edges are shown before they are folded or rolled.
- **A brim that stands out hangs on the band** (since 2026-12-23, `core/sim/brim.ts`, `docs/audit/2026-12-23-hat-brims/`). The
  filling ends at the band, and the brim goes on from it under its own springs. `brimRound(plan)` says where it begins. Its edge is within
  1.1 % of its stitch counts; filled like the crown it was 2 to 14 % too narrow. Every round of it is kept
  round: whether a real brim droops or ripples depends on weight and firmness, which are not measured, and the page says so.
- **The drawing shows a brim flatter than its stitches make it.** It takes the counts round by round, a staircase of flat and upright
  rounds. In 3D, as in an even cone of the same counts, a bucket brim drops 34 to 51 mm on hats from toddler up, where the drawing has 19 to 31.
- "Free" and "On a table" are poor for hats: the fabric is limp, so it dents, and it lies crown down.

**Would "On a head" work?** Yes for close hats, with limits.

- `stuff.ts` adds one energy term to the springs and solves; `closedSurface.ts` gives the surface and which side is
  out. A head would be another term: no stitch may be inside a smooth egg shape (one-sided, like the table's push).
  The solver, the start shape and the worker can stay as they are.
- It needs an answer to what holds the hat. Without friction a tight hat slides up. Simplest: the middle of the crown
  touches the top of the head.
- It would be right for beanies, plain rib caps and baby caps, and show honestly where a hat ends on the head and
  which part is stretched. It would say little about **how tight** it feels: stretch is not measured.
- Not for a slouchy hat (it has to hang, and weight against stiffness is not measured, as with the bowls, decision
  128), nor for a folded or rolled brim (fabric on fabric has no contact in the solver).
- Suggestion: a swatch or a real hat first, then this.

## 3. Things the notation, checks or 3D do not have

None of these is needed for version 1. In the order they would help:

1. **An intended form.** A hat with `shape: circle` still reads "will cup" from the first round of the sides on. A
   header such as `form: hat` could turn that into "as intended", and check the crown and the brim by themselves.
2. **`gauge:` header.** A pattern made to someone's own gauge has no yarn of the app behind it. Editor, 3D and yarn
   estimate fall back to the usual sizes.
3. **Crown up in "On a table"**, and a hat's brim as its foot.
4. **An edging round a hat with flaps.** Earflaps are built (principles.md, section 6), but one round of sc along the
   hat's edge, down a flap, round its tip and up again cannot be written so that a person can read it. A flap has no
   foundation row, so both its slopes are one side (side 2) and cannot be named one by one; and `next row end` after
   `12th row end` starts again at the beginning. It takes a name for each slope ("the row ends of Right flap, from Row 1
   up") and a cursor that goes on from an ordinal.
5. **Fold and roll.** The 3D view shows a folded rib and a rolled edge at full depth, not turned up.
6. **Bulky (5) and super bulky (6) yarns** in the stitch sizes. The page has both, scaled from worsted; a pattern in
   them opens in the editor and 3D view with the usual worsted sizes.

**Swatches and measurements** that would replace a guess, best first: one real beanie (width flat, then on a head);
a post-stitch rib of 1 and 1 beside plain fabric with the same stitches (width, and height of 10 rounds); how a rolled
edge of 6 rounds of hdc lies.
