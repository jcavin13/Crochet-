# Lace balls: construction, sizes and what is offered

The rules behind `app/src/core/ball/` and the page `app/src/features/balls/` (Design, Lace balls). Every design is our own; no published
ball pattern was used. How the numbers were found, and pictures of the designs: `docs/audit/2026-12-24-lace-ball/`.

**What is measured and what is not.** Nobody has made one of these balls yet. Stitch sizes are the usual ones of
`spec/stitch_params.json`, not measured on swatches. How far cotton stretches on a balloon is a guess (2 % on average is called "taut").
Thread is the app's estimate, 20 % or more either way. The page and the printed pattern say "Estimated" beside the size.

## 1. A round fits when it is as wide as the ball is there

At a distance s from the end of the ball there is 2πR·sin(s/R) to go round, not the 2πs of a flat doily. `model.ts` lays each round on the
ball with a pencil: stitches keep their width, chains take the room that is left, and a chain longer than its room hangs down, which is
where the next round begins. `plan.ts` then puts the lace on its balloon (`core/sim/onBall.ts`, `spec/physics.md` 7.6) and takes the size
from there. Of the drafts that look best it keeps the first that comes out at the size asked with no round too tight or too full.

Where the rounds do not divide at a size, the nearest size at which they do is taken, up to a tenth away, and the plan says what it comes out at.

## 2. Three ways to make one

| made as | how it closes |
|---|---|
| Two halves | the second is joined to the first in its last round, loop by loop and going backwards round it (`corresponding`, `spec/notation.md` 3.13), so both right sides are outside |
| End to end | one piece in joined rounds; the last stitches are drawn together with the thread's end |
| One spiral | no joins; loops change by one chain at a time and never at the marker; stitches get lower at the end |

## 3. Ideas, and what each can do

`types.ts` is the list: `IDEAS`, `WAYS` (how each can be made), `FORMS` (its variants), `PICOTS`, `TWO_COLOURS`, `LEAST_CM` and `MOST_CM` (sizes with room for it).
The first ten ideas are in `ideas.ts` and `spiral.ts`; the ten that came later in `figures.ts` (a web, two flowers, diamonds, chequers, a belt of pictures,
fir trees, ribs with drops), `stripes.ts` and `beads.ts` (puffs side by side, ropes of puffs).
`styles.ts` holds the designs, one line each. `generate.ts` says which repeats suit an idea at a size (`suited`). The page reads everything
it offers from these, so a new idea or design needs no change to the page. A name for it goes into `features/balls/words.ts`; without one its own
word is shown.

- **Bands that slant** (`swirl`) step on by about two stitches a round. The slope is 40 to 55 degrees from end to end; a round in which the band
  stands still is seen at once, so it costs a draft more than anything else.
- **Bands of a spiral** (`ribbon`): a turn is one loop longer than a whole number of repeats, so the band comes one loop earlier each turn. It starts
  with 2 dc and grows by one, because near the end of the ball there is no room for more.
- **Pictures** (the belt's hearts, bells and baubles, the firs) are drawn on a grid of stitches and rounds and take the largest size there is room for.
- **Ribs with drops** (`drops`) is a choice on the page, not a premade design, and "Surprise me" draws it seldom: it was meant to be icicles and does not read as such.
- A thicker thread needs a larger ball, in the measure of its stitch width.

### Two colours

Stripes, scales, the belt, firs, the web and puffs side by side can have a second thread (`TWO_COLOURS`). Either whole rounds take turns, or both threads are
in every round (stripes). The pattern gives each round the letter of its thread, says how to carry the other one, and how much of the second it takes.
On the page everything that has to do with colours goes by one list (`features/balls/threads.ts`). Two threads that could not be told apart are not left
like that: the one the person has not chosen gives way. The balloon in the picture differs from both.

## 4. When a ball lies badly

It may be made, but the page says which rounds lie too tight or too full, and offers the nearest ball that lies well (`choices.ts`,
`nearestGood`): a little larger or smaller first, then the repeats that suit the idea, then both. A ball that cannot be made is not offered.

## 5. "Surprise me"

`randomBall(seed, keep)`: the same seed and the same choices kept give the same ball for as long as `BALL_GENERATOR_VERSION` is the same (golden
hashes in `generate.test.ts`), in every browser: ties between drafts are never left to the last digit of a number (`spec/physics.md` 7.6). A second colour that is settled is seen in what is drawn, except
in a spiral, which has none. A draw with a fault (`ballFaults`: too tight, too full, off its size, a belt of bare net, crowded stitches) is thrown away.
The page works out one ball ahead (`features/balls/ahead.ts`), so that pressing again shows it at once; another choice settled throws it away. Not on a
device that saves data or whose battery is low, where the browser tells. "The one before" goes back.

What may be made faster, and what may not: every number decides which draft is taken, so a faster way has to give the same ones to the last digit
(`sim/fastpass.ts` does). A draft is settled only as far as it is needed: how small and how large its balloon may be is worked out for the one that is taken.

## 6. What is kept

A saved or shared ball is its text (decision 65). Beside a saved one lie the design, its number and the version of the designer, so that it can be
opened on the page again. The designs open from frozen texts (`data/presets/ball/`); a frozen text is never changed. Another version of a design is a new design with a name of its own.
The pictures on the cards are taken from the page itself (`npm run build && node scripts/ball-cards.mjs`); a design without one is shown by its quick drawing.

## 7. Balloons

The warning for children under 8 stands in every pattern, above the pattern on the page, and first on paper. It follows 16 CFR 1500.19(b)(2) (US Consumer
Product Safety Commission), read as quoted by a web search: check it at the source before quoting it. Changing a pattern to UK terms keeps it, and the
starching steps with it, on the page and in the editor.
