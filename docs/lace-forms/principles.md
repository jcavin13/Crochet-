# Stiffened lace on forms: what it is made on, how it comes off, and what is offered

The rules behind `app/src/core/form/` and the 3D view "On a form". They follow those of the lace balls (`docs/lace-balls/principles.md`). Every design is our own;
no published pattern was used. Pictures: the contact sheet made for the owner on 2026-12-24.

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
(`core/sim/onForm.ts`, `spec/physics.md` 7.7) and keeps the first at the size asked for with no round too narrow or too full and no place pulled much harder than the rest.
The rounds are nudged longer or shorter until the last one lies at the foot without being dragged there.

- **Loops passed over are named** (`sk next ch-2 sp`), as in the balls; the text is checked by a reader of its own that follows it with a hook (`core/ball/follow.ts`).
- **The edge** past the foot is worked into a close round. A bell gets a round of wider loops first (`flare`), which turns its lip out.
- **Flounces** are worked last, from the top down, into front loops left free; the round over them goes into the back loops.
- **A sleeve** begins with a ring of chains as long as the jar is round. The pattern says to chain it loosely: a chain is a third shorter than an sc is wide.

## 3. What every pattern says

How the form is made, with its measures; how the lace is wetted, drawn on, pinned (by the number of the round), dried and taken off; how it is hung up. And always:

- a **lantern cover** is for an LED light inside the glass only, never over or beside a flame, in the notes and again at the end;
- everything else is no toy and not within reach of children under 3.

## 4. What is not there yet

- A page. The core has no choices list and no "Surprise me"; sizes other than those of the designs work, but are not all tried.
- Sewing wings and halo on as joins (`spec/project.md` on the branch `animals`): the angel has its pieces by name, so only the lines `make ...` change.
- Jars that narrow at the top, square lanterns, hearts and other flat hangings.
