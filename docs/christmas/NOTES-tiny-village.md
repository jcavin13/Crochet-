# Tiny village: how it is made, and matters of taste

Page `#/village` (Design, Ornaments, "New"); `core/village` (patterns, card forms, places), `features/village` (scene, list, booklet).
Links: `?ready=<id>` a ready village, `?number=<n>` that village of "Surprise me", `&at=day|evening`.

## The pieces

* **Houses** (cottage, town house, church with a tower, shop). Walls in joined rounds of dc from the ground up, open at the bottom for an
  LED light; a front post stitch at each corner makes a ridge there. The round begins two stitches before a back corner. Windows are filet
  panes, a two-round lacet ("with curtains"), or a three-round church window that divides at the top. Gables are rows of sc worked onto the
  last round between the corners, smooth or in steps. The roof starts with a chain at the ridge and is worked down both sides of it, so the
  shells point down on both slopes. Tiles: shells, chain loops, ribs, bobbles. A pyramid roof and the spire are spirals from the tip.
* **Card form**: walls with window holes and gables, folded roof, tower, spire; laid out on sheets of 186 x 254 mm (A4 and Letter), two
  walls to a sheet where they fit.
* **Trees**: a cone in a spiral; rounds in the back loops leave front loops for frills of 3 dc and a slip stitch. Three lace trees of the
  ornaments page are in the list too, as texts of their own.
* **Snowman**: six parts with sewing lines (`spec/project.md` 3). The scarf is the last round of body and head in another colour, with one
  end sewn on: a scarf worked in rows cannot be placed by the app, and this one cannot be lost.
* Street lamp, fence, frozen pond, snow (round or oblong).

## The 3D

* Houses, trees, lamp, fence, pond and snow are **placed**, not simulated (`core/village/raise.ts`): the card is given, so a stitch lies where
  the form and the stitch it is worked into put it, at its own height; shells fan out, chains hang in a bow if they are longer than the way.
  On the walls the distance between neighbours is within 8 % of the stitch width (test). The page and the pattern say it is a card form.
* Snowman and animals go through the Stuffed solver, lace trees through "On a form"; both results are kept on the device.
* One drawing per different piece, as fine as its nearest copy asks (`sim/yarnScene.ts`), with one budget of triangles for the whole village
  (`BUDGET` in `stage.ts`). Sides that look away from the viewer are left out (`sides.ts`). The largest ready village (12 pieces, 14 100
  stitches) comes to about 1.05 million triangles on a phone; it has not been timed on a real one. Where frames are slow the picture is
  coarser while it moves. Nothing is drawn while nothing moves; the falling snow is a flat canvas over the scene.
* A pattern carries its choices in its `source:` line (`core/village/code.ts`), so the 3D page and the counter show it on its form wherever it
  is opened, as long as nobody has changed its stitches.

## Matters of taste

* Everything in DK by default, the snow in worsted: a cottage is about 9 cm wide. Fingering and worsted scale the whole village.
* Animals start at 6 cm, the least the animal planner still gives a face. That is half a cottage. The page says so and does not hide it.
* Evening first: it is what people will want to see.
* Every other row of tiles in a second shade, or the shells do not show in one dark colour.
* No candles anywhere, no people, no crosses or other signs on the church.
* "Surprise me" is `VILLAGE_GENERATOR_VERSION` 0 until the release.

## Changes outside the village

* `core/project/compile.ts`: `W_PIECE_UNJOINED` is a note, not a warning, when the pattern has no joining, seam or sewing line at all and one
  piece only grows out of another (gables on walls). No stitch changes.
* `sim/yarnScene.ts`: `budget` can be set from outside, `grouping` and `thin` are new and off unless asked for. `sim/index.tsx`, `counter/along/shape.ts`: ask `core/village` first.

## Not done

* No bridge. The chimney's slanted foot is drawn on a straight tube; a real one is pulled into shape when it is sewn on.
* The thickness of the card is not taken into account. Cut the card after measuring the finished walls.
