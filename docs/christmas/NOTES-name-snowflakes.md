# Name snowflakes (Christmas sprint, idea 1)

Page: Design, Ornaments, "Name snowflakes" (`#/names`, `features/names`). Core: `core/name`. The generator is the snowflake designer's
(`core/generate/snowflake`), with two additions that change nothing where they are not used: an arm given twig by twig (`arm.twigs`) and a
second kind of arm for every other point (`arm2`).

## How a name becomes a snowflake

| What | Decided by |
|---|---|
| Heart (centre and the one or two rounds round it) | the first letter: 26 hearts, five centres by six surrounds |
| Pairs of side branches on the arms, read from the middle outwards | every letter in turn |
| Tip | the last letter: a, e, o/u, n/l/r/m, the rest |
| One kind of arm or two | up to six letters stand on all six arms; a longer name, or two words of about the same length, is divided between every second arm and the arms between |

Vowels are loops (4, 6 or 8 chains), consonants plain twigs (2 to 6 stitches) or twigs that end in a picot (2 to 6). That is 13 pairs for 26
letters: a common and a seldom letter share each pair, and the seldom one stands two stitches further out. An accent is one stitch more, a new word four.
So the arm is a code that can be read back (`spell`, `readBack`), and nothing is drawn by lot.

## What can be promised

* Names that are read differently never share a snowflake. This is by construction, not by luck: the test reads 4000 invented words back from their
  arms and finds 4000 different ones, and reads the name back from the written stitches for 43 names.
* How many there are: 26 + 26² + … + 26⁶ = 321,272,406 with one to six plain letters; at most 24 letters fit.
* The same snowflake on purpose: capitals, stray spaces, hyphen or space, apostrophes and full stops, one accent or another, and a name in another
  alphabet that is read as the same letters (Лора, Lora). Hebrew and Arabic are read without vowel points.
* Alike to the eye: of the 4000 words 327 have a neighbour that differs in nothing but the length of a bare stretch (an a for a y, say).
  Two different names can therefore look the same across a room, though no stitch count is the same.

## Checked

400 more invented words: every heart flat, every star clear of its neighbours by 6 mm or more, every name read back from its written pattern; 7 to 19 cm
across (middle one 11.5), 4 to 13 m of thread. 50 of them pinned out in the 3D model: no thread stretched by more than 10 % (the app warns at 15 %).
None has been crocheted yet.

## Matters of taste, decided

* Letters mean something, rather than a number drawn from the name. The price is that the size follows the name: about 6 cm for one letter, 9 to 14 cm usually, up to 19 cm.
* Six points always, like ice. One thread (cotton no. 10, 1.5 mm hook): in another yarn the hearts would need other counts to lie flat.
* Slip stitches back along arms and twigs (finer than sc); bobble tips were tried and dropped, they hid the last letter.
* The family sheet and the card are printed as pale yarn with a line round it, which saves ink; the saved picture is white on evening blue.
* The name is in the title of the pattern and beside its letters. "Leave the name out of the pattern" writes neither. Copying a share link asks first.
* Version 0 (`NAME_VERSION`): before release the alphabet, the hearts, the tips and the reading tables have to be fixed by golden hashes.
