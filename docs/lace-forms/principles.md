# Stiffened lace on forms: what it is made on, how it comes off, and what is offered

The rules behind `app/src/core/form/` and the 3D view "On a form". They follow those of the lace balls (`docs/lace-balls/principles.md`). Every design is our own;
no published pattern was used. Pictures of all of them: `designs.jpg` in this folder.

**What is measured and what is not.** Nobody has made one of these pieces yet. Stitch sizes are the usual ones of `spec/stitch_params.json`, how far cotton
stretches is a guess (2 % on average is called "taut"), thread is the app's estimate. The patterns say so.

## 1. The forms, and which way the lace comes off

Lace that is stiff has to come off its form, so a form may only get wider towards the end it is drawn out at.

| shape | form | worked | comes off |
|---|---|---|---|
| tree | a cone rolled from card | from the tip down | lifted off upwards |
| icicle | a thin cone of card, or a metal cream horn mould | from the tip up | the form is drawn out at the wide end |
| bell | a ball pushed up into a cone of card from below: a round crown and straight sides | from the crown down | lifted off upwards |
| egg | a plastic or polystyrene egg | two halves, each from its end to the middle | each over its own end; then tied together with a ribbon, so the egg opens |
| angel | a cone for the skirt; a ball of cotton wool or wood in the head | head and skirt in one piece, wings and halo apart | the cone comes out below, the ball stays |
| lantern cover | the jar itself | a sleeve from the top edge down | drawn off over the top |

An egg in one piece would be locked onto its egg. A balloon would let it go, but a balloon is not egg-shaped where it is held, and its size is hard to repeat. So no
balloon is used here, and no pattern speaks of one.

**The card to cut out** is a part of a ring: for a cone with half-angle a at its tip, 360 x sin a degrees of it, from r/sin a at the tip to R/sin a at the foot, 10 mm more at the foot to hold it by, and
10 mm along one side for the glue (`cardOf`). A bell's cone is the one its ball sits tight in.

**Sizes.** A cone can be made in any size, so the pattern gives the size its lace came out at. An egg, a ball or a jar is bought: the pattern names the size asked for, and the thread takes up what is
missing. More than 3 % off is said in words.

## 2. How a design is worked out

As a ball is: `build.ts` lays each round on the form with the same pencil, told how wide the form is at every distance along it; the ideas of the balls that go from a pole to the middle are used as they
are, with the foot of the form for the middle; `ideas.ts` has those that suit these shapes. `plan.ts` takes the drafts that look best, tries each on its form
(`core/sim/onForm.ts`, `spec/physics.md` 7.8) and keeps the first at the size asked for with no round too narrow or too full and no place pulled much harder than the rest.
The rounds are nudged longer or shorter until the last one lies at the foot without being dragged there.

- **Loops passed over are named** (`sk next ch-2 sp`), as in the balls; the text is checked by a reader of its own that follows it with a hook (`core/ball/follow.ts`).
- **The edge** past the foot is worked into a close round. A bell gets a round of wider loops first (`flare`), which turns its lip out.
- **Flounces** are worked last, from the top down, into front loops left free; the round over them goes into the back loops.
- **A sleeve** begins with a ring of chains as long as the jar is round. The pattern says to chain it loosely: a chain is a third shorter than an sc is wide.

## 3. What every pattern says

How the form is made, with its measures; how the lace is wetted, drawn on, pinned (by the number of the round), dried and taken off; how it is hung up. And always:

- a **lantern cover** is for an LED light inside the glass only, never over or beside a flame, in the notes and again at the end;
- everything else is no toy and not within reach of children under 3.

## 4. The page (`app/src/features/ornaments/`, Design, Lace ornaments)

One page for the lace balls and the six other shapes, with the choice of shape at its top. The balls keep their address (`#/balls`), their state, their frozen
texts and "Surprise me" version 1; every other shape has an address (`#/ornaments/tree`) and a state of its own. `#/ornaments` leads to the shape looked at last.

- **Sizes are asked for the way a maker has them** (`MEASURES` in `choices.ts`): height and width of the cone; the ball that is there; the length of the egg; round the jar and the
  height to cover. The rest follows (`sizeFor`): a bell is 1.64 times as wide and 1.56 times as high as its ball, an egg three quarters as wide as long, an angel's head a fifth of its height.
- **What is offered** (`suited.ts`) was found by working every idea out on every shape with every number of repeats, some 700 times. What does not go in one size is greyed out once the page has
  had time to try it. Rows of fans go round a jar only with one or two numbers of repeats, by its size (`ordersFor`); a star is for bells round a ball of 45 mm at most (`tooLarge`).
- **A design that does not lie well** gets half a minute in all, its own drafts included (`LOOK_FOR`); then the search for the nearest that does stops, in the middle of a design if it has to, and the page
  offers one with the same idea that is known to lie well (`knownToLie`, `certainForm`: repeats, edge and size of every one of the 63 pairs of shape and idea, worked out once and checked with `FORMS=all`).
  Before, such a choice could take more than a minute and a half and end with nothing.
- **Names of drawn ones** say what they look like, after a word that comes from the number ("Harbour petal bell"); the page hands out numbers whose words differ, so no two in a row are called the same.
- **The halves of an egg meet with their loops.** Each half ends in loops that reach to the line round the middle, and the lace they hang on stops as much earlier as they are high (`archOf` in `edges.ts`); the pointed half
  gets as many loops as the blunt one wherever the idea allows it, so that the ribbon goes through both in turn. At first the last stitches lay on the line and the loops of both halves across each other.
- **The quick drawing** (`drawing.ts`) is there after one or two seconds; the pattern is ready when the design has been tried on its form, with a count and a Stop. From a click to the settled
  picture it took 5 to 21 seconds for the designs and surprises of all shapes (once 37, the feather angel), on a computer with four processors that had other work to do.
- **The card at true size** (`sheets.ts`): laid out within 186 by 254 mm, which both A4 and Letter have inside margins of 12 mm, so nobody has to say which paper is in the printer. A larger card is
  made of alike pieces, one to a sheet, each with its flap; short lines on both edges meet when it is glued. Two bars, 5 cm and 2 inches, show whether the printer has kept the size. For a ball or an egg
  there is a ring to push it through. 
  Printed to PDF with Chromium on A4 and on Letter and read back: the bars 50.0 and 50.8 mm, the line where the lace ends rolls up to 79.7 mm for a cone of 79.7, 119.4 for 119.4 (two pieces),
  81.7 for 81.7 (bell) and 13.8 for 13.8 (icicle); the rings 50.0 and 60.0 mm. What a paper printer does with it is for the two bars to say.

**Tests.** The texts of all designs are recorded in `app/src/core/form/recorded/`: not presets, only what they came out as last. Seven quick designs are worked out again and compared whenever the tests run,
all of them with `FORMS=all`; `RECORD=1` writes them anew.

**Beside the counter** (crochet along) the finished piece is shown on the form its pattern names, as on the 3D page (`features/counter/along/shape.ts`).

## 5. What is not there yet

- "Surprise me" is version 0: the same number draws the same design within one build only. At the release it becomes version 1 with golden hashes, and the
  designs are frozen as presets. Until then nothing is promised about either.
- Sleeves, arms or a face for the angel: each is one more form and one more thing to sew on.
- Sewing wings and halo on as joins (`spec/project.md` on the branch `animals`): the angel has its pieces by name, so only the lines `make ...` change.
- Jars that narrow at the top, square lanterns, hearts and other flat hangings.
