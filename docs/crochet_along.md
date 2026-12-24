# Crochet along

The counter (`#/counter/<pattern>`) shows the piece itself beside the words: what is made, the
stitches to make now, where the hook goes in, what comes next. For someone with a hook in one hand
and yarn in the other, who looks at the phone for a second at a time.

## What is where

| Part | File |
|---|---|
| Where the work is: now, done, next, what it goes into; long runs; the two taps | `app/src/core/along/place.ts` |
| The step as a sentence; the position; what comes next | `core/along/words.ts`, `say.ts` |
| The end of a round: the count, turn, colour, fasten off, next piece, sew together | `core/along/ends.ts` |
| "My count is different" | `core/along/different.ts` |
| How the chart lies: the work in one spot, the back after a turn, left-handed | `core/along/view.ts` |
| The screen | `app/src/features/counter/CounterScreen.tsx`, `counter/along/` |
| The chart (canvas, three layers) | `counter/along/AlongChart.tsx`, `draw.ts` |
| The piece in 3D | `counter/along/Along3D.tsx`, the shape in `shape.ts` |

## Steps and stitches

The counter's place is one number, `nodeIndex`: how many nodes of the stitch graph are done. That is
what was always stored; nothing about the stored record changed. A step list (`buildSteps`) cuts the
graph's nodes into steps, by stitch, by group or by round, and `placeAt` reads the place against it.
Words, marks in the chart and marks in 3D all come from the same nodes.

`core/along/along.test.ts` holds them against each other over every pattern in the repository (506
files, 584,458 stitches and chains): each round's steps are exactly its nodes in working order; tap
after tap from first to last meets each node once; the number of stitches each step's text tells one
to make is the number it makes; every "sk" of a round is in its steps, as often as it is worked.

This found real faults in the counter's steps, now mended in `core/counter/steps.ts`:

- A skip after a shell, an increase or a "V", between two repeats, before a round's first repeat, or
  beside a change of colour was left out ("shell in next st, sk 1 st" said only "shell in next st"):
  in 154 of 5,667 rounds.
- A step made of one of several equal parts told all of them ("dc in next 7 sts" seven times over,
  "(tr, ch 3) in ring x5" at each of the five).
- A corner taken apart by a join told the whole corner at each part.
- "6 dec" read as "dec in next 6 sts".

A whole snowflake arm in one place ("(sc, ch 16, sl st in 4th ch from hook, …, sc) in next sp") is now
a step per part.

**Runs.** From 8 equal stitches in a row (20 chains) a step counts down: each tap is one, "All 24
done" takes the rest. "Back" undoes the last tap, whatever it took.

## The chart

Turned so that the stitches of the round stand up at the place of work; the way up is evened out over
a few stitches, so a corner turns gradually. What is made lies on the working hand's side. A row
worked the other way shows the back, as in the hand after a turn. Crab stitch runs backwards without
turning. For the left hand everything is the mirror image.

Three layers of canvas: the ground under the current group, the stitches, the marks. A tap paints only
the stitches made since, then the view glides after. Only what is near the picture is drawn; a big
piece seen whole is drawn in plain strokes.

Measured in the built app with the processor slowed four times, from the tap to the next picture
(median of 24 taps, browser without graphics hardware, other work on the machine): 56 ms for a
doily of 396 and one of 2,064 stitches, 80 ms for a throw of 49,349. With the machine fully loaded
it was up to 144 ms. Our own part of that is 15 to 35 ms; the rest is painting.

A chart the app cannot draw truly (`chartVerdict`) is not shown while one works from it: the screen
says so and the words go on. Of 500 patterns this is so for 6.

## In 3D

The finished piece is solved once, in a worker, and kept on the device (IndexedDB `crochet-along`, the
12 used last). Counting never solves: a tap changes how many stitches of the finished shape are drawn
(`YarnScene` with `grows`). So a piece looks at every step as those stitches lie in the finished
piece, not as they would lie at that moment; the picture says how it is shown (pinned out flat,
stuffed, on its balloon). Pieces of more than 10,000 stitches are worked out only when asked.

The view follows gently. Once the person has turned the piece it stays, until "Back to the work".

## Not possible yet

- Row ends, corners and seams have a mark but no picture of how to hold two pieces together.
- A pattern without notation (an imported graph) has no skips in its words: the graph does not say
  "skip", it only has stitches without anything in them.
- The browser's own voice reads aloud; some browsers have none, then the button is not there.
