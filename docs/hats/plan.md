# Hats: the page, and what is missing

Status: proposal for the owner. The core (`app/src/core/hat/`) is done; the page is not begun.

## 1. The page on a phone, from top to bottom

1. **Title, "New" badge, and two buttons:** Surprise me, Start from a style (seven cards with a picture).
2. **The hat.** A drawing of the hat from the side, redrawn at once: outline, stripes, textures, brim. Under it one
   line: "52 cm around, 22.4 cm long. For a 56 cm head." A button **Show in 3D** opens the filled-out view, which
   takes several seconds.
3. **Who is it for?** Size (Preemie to Adult XL) or "My measurement" with cm / in. Fit: Snug, Regular, Slouchy, with
   the ease in % and cm beside it.
4. **Yarn and stitch.** Yarn and hook, then "Your gauge": stitches and rounds in 10 cm. While it is empty, the
   typical gauge stands there with "Estimated. Make a swatch." Stitch: sc, hdc, dc.
5. **Shape.** Crown (Round, Star, Spiral), brim (six pictures), length and brim depth as sliders.
6. **Colours and texture.** Colours, stripes, up to two texture bands. A choice that cannot be made in this size is
   greyed out, with the reason.
7. **What the stitches do to the size.** Only when there is something to say: "The rib needs a number that divides
   by 4, so this hat is 1.2 cm bigger." In yellow above 4 %.
8. **Results**, in tabs: Pattern (with Copy, Open in editor, Save), Chart, Yarn needed (per colour), Fits which
   heads (the ten sizes, with too tight to too loose).

On a wide screen 3 to 6 are the left column; 1, 2, 7 and 8 the right one. The page keeps its last design, as the
pixel designer does. Order of building: state and page, drawing, results, Surprise me (version 1 with its own fixed
test values), pictures of the styles.

## 2. 3D

**Use the view that exists.** The 3D tab's "Stuffed" view, with "Show it sewn onto something flat", already shows a
hat as one expects it: crown up, standing on its edge, filled out. All seven designs work in it. The page should open
this view under a plain name such as "Filled out", with the text "Not measured: how much your fabric stretches."
It refuses a sun hat in
hdc or dc (a wide flat ring, a limit made for mushroom shapes); in sc it works in every size. The page needs a plain
sentence for that case, or the limit looked at again for brims.
"Free" and "On a table" are poor for hats: the fabric is limp, so it dents, and it lies crown down.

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
- Suggestion: first the page with the filled-out view, then a swatch or a real hat, then this.

## 3. Things the notation, checks or 3D do not have

None of these is needed for version 1. In the order they would help:

1. **An intended form.** A hat with `shape: circle` still reads "will cup" from the first round of the sides on. A
   header such as `form: hat` could turn that into "as intended", and check the crown and the brim by themselves.
2. **`gauge:` header.** A pattern made to someone's own gauge has no yarn of the app behind it. Editor, 3D and yarn
   estimate fall back to the usual sizes.
3. **Crown up in "On a table"**, and a hat's brim as its foot.
4. **Earflaps.** One flap worked on part of the last round compiles. Two do not: the second needs "skip n stitches of
   the last round of the hat" from another piece, which is a syntax error. Flaps also lose the hollow and filled-out
   views, because rows and rounds are mixed. Left out of version 1.
5. **Fold and roll.** The 3D view shows a folded rib and a rolled edge at full depth, not turned up.
6. **A bulky (5) yarn** in the stitch sizes; many hats are made in it. People can enter their own gauge meanwhile.

**Swatches and measurements** that would replace a guess, best first: one real beanie (width flat, then on a head);
a post-stitch rib of 1 and 1 beside plain fabric with the same stitches (width, and height of 10 rounds); how a rolled
edge of 6 rounds of hdc lies.
