# Crochet anything: notes (branch `crochet-anything`, 2026-12-25)

From a drawn outline, or a 3D model on the device, to a pattern in rounds. Code: `app/src/core/anything`, page `app/src/features/anything` (`#/anything`), Stuffed view of bent
parts `app/src/core/sim/bent.ts`, `spec/physics.md` 7.7a.

## How it works

1. **Outline** (`outline.ts`): filled (it may cross itself), the largest part kept, holes closed, evened out, read off again as 720 points.
2. **Middle lines** (`middle.ts` in the plane, `solid.ts` in space): where the largest circles or balls that fit inside have their middles, as a tree with a thickness everywhere. A model is made solid first:
   every row of a grid in three directions votes for what is inside, so gaps, turned triangles and shells inside each other do little harm. Handles and rings are cut open.
3. **Cutting** (`cut.ts`): the trunk is the way through the tree that holds most of the shape without choosing between two limbs that are alike. Two legs: it ends where they part. A star: only its middle. The
   rest is sewn on, limbs on limbs too. Both sides of a mirrored shape are made exactly alike.
4. **Rounds.** A part about a straight line is turned (core/amigurumi), its length and thickness corrected twice for the stuffing. A bent part gets rounds at even distances along its
   surface (`skinmesh.ts`), each with as many stitches as it is long, and increases and decreases where stitches lean least (`uneven.ts`).
5. **Sewing up** in the notation of `spec/project.md` 3.y, nothing new in it.
6. **Comparison** (`solve.ts`, `compare.ts`): the text alone is put together in 3D, laid over the wish (moved and turned, never stretched), and the distances reported.

Ideas from published work, written from scratch: rounds at even distances from a start (Igarashi and others 2008; AmiGo, Edelstein and others 2022), shapes by their largest inner balls (Blum's medial axis).

## Numbers (18 cm, DK yarn, 4 mm hook; mean and largest distance over the longest side)

| Drawing | mean | worst | | Model | mean | worst |
|---|---|---|---|---|---|---|
| Gingerbread man, 5 parts | 1.0 % | 3.2 % | | Cat, 9 parts | 2.5 % | 13 % |
| Star, 6 parts | 1.0 % | 4.8 % | | Teapot, 3 parts | 1.7 % | 9.9 % |
| Fish, 3 parts | 0.8 % | 5.4 % | | Mug with a handle, 2 parts | 2.3 % | 22 % |
| Hand, 6 parts | 2.6 % | 12 % | | Bent tube, one piece | 2.6 % | 10 % |
| Mushroom, one piece (12 cm) | 2.4 % | 6.4 % | | Fork of three, 2 parts | 2.0 % | 11 % |
| Christmas tree, one piece (15 cm) | 2.1 % | 5.8 % | | Ball | 0.6 % | 2.1 % |
| Banana 2.5 / 13 %, snake 3.2 / 12 %, crescent 6.0 / 30 %, heart 4.1 / 23 % | | | | Box 5.1 / 18 %, ring 12 / 55 % (not like it) | | |

Hundreds of random outlines (blobs, scribbles, spiky stars, winding bands; 8 to 45 cm, every yarn) gave a pattern that compiles, or a plain refusal; so did random tangles of tubes and models with triangles missing.

## What does not work well

* Strong bends come out weaker than asked, thin winding shapes above all; a crescent loses its far tip. Rings do not close.
* How a part leans at its seam ("pointing up and out") is assumed by the view, not calculated; the pattern and the page say so. Of the 74° that the mug's handle turns in the picture, about 47° are in its stitches.
* Flat things: every part becomes as thick as it is wide. Boxes come out as cushions.
* Limbs pressed against the body (a sitting cat's front legs) are found, but too thick at the seam; the pattern then warns that two parts are sewn to the same place.
* The directions of the sewing lines go in steps of 45°, so a limb may point some 20° off the drawing.
* A wide flat underside (mushroom) takes several times as long to work out, up to half a minute on a slow device.
* Nothing has been tried in yarn. The bend rests on an assumption (physics.md 7.7a).

## Matters of taste, decided

* Name in the menu "From a drawing"; the 3D model is the second choice on the page. It opens with a gingerbread man, not with an empty sheet.
* "Both sides alike" is on from the start: hardly anyone draws two equal halves by hand.
* A long limb with a slight bend (a teapot's spout) is worked with uneven rounds too, not as a straight tube that only leans.
* A fish in parts, a mushroom and a tree in one piece; both ways are offered where both work.
* The drawing lies over the crocheted piece from the start, the model does not (it hides the stitches).
* The gingerbread man is of one colour with a round of white icing on each limb (a switch, for any shape with limbs).
* No faces: eyes and mouths are left to the maker.
* Names of parts (head, ear, arm, leg, tail) are guesses from where a part lies and how it looks.

## Shared files touched

`nav.ts`, `makes.ts`, `find.ts`, `routes.ts`, `App.tsx`, `newFeatures.ts`, `designerReset.ts`, their tests (one line each), `ui/icons.tsx` (icon `pen`), `features/README.md`, `core/README.md`, `scripts/design-cards.mjs`; `core/sim/toy.ts` (a bent part
is placed by its edge), `stuff.ts` and `sim.ts` (option `asWorked`), `sim/stuffed.tsx`, `SimView.tsx` (passes the `source:` line), `Scene3D.tsx` (takes children), `animal/maker.ts` (`written`).

## Proposed row for docs/decisions.md

| 156 | Patterns from a drawing or a 3D model (owner's idea, 2026-12-25; `docs/christmas/NOTES-crochet-anything.md`, `spec/physics.md` 7.7a): an outline or a mesh is cut into a trunk and limbs along its middle lines, straight parts are turned, bent ones get uneven rounds at even distances along their surface, and the piece is put together from its text alone and compared with the wish in numbers. Files are read on the device and not kept. The Stuffed view takes the rounds of bent parts as they are worked, only for patterns whose `source:` line names this page; no other result changes. | "How near does it come?" can only be answered honestly by a view that knows nothing of the wish. | One geodesic net over the whole model with pieces crocheted on (unreadable joins); showing the wish itself in stitches (a faked picture); a new notation for angles. |
