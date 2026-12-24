# Paste in a pattern: how well does it read?

24 December 2026. The reader: `app/src/core/paste/`, what it does: `docs/paste.md`.

A pattern counts as **right** when the graph of the reading is stitch for stitch the graph of the
strict text that says what was meant (`core/paste/same.ts`), **asked** when one of the answers offered
gives it, **said** when a line is reported as not understood or a count as not agreeing, and **wrong**
when it differs and nothing says so. The last is the one that matters.

All loose patterns were written for this project by the same hand as the reader. They are made to
vary, but they are not patterns by other people: expect real ones to do worse.

## 1. Twenty patterns set aside

`testdata/holdout`, written and committed before the reader existed. Only the tally was ever looked at.

| | right | asked | said | wrong | rounds read |
|---|---|---|---|---|---|
| very first run (`holdout-first-run.txt`) | 3 | 0 | 14 | 3 | 62 of 97 |
| first version that read all 46 practice patterns | 7 | 0 | 8 | 5 | 73 of 95 |
| at the end (`holdout-last-run.txt`) | 13 | 0 | 5 | 2 | 87 of 99 |

## 2. New patterns at first sight

Seven batches were written one after the other, each read once before any rule was changed for it
(`new-patterns-at-first-sight.txt`), and then used to teach the reader.

| batch | patterns | right or asked | said | wrong | rounds read |
|---|---|---|---|---|---|
| 1 | 20 | 7 | 10 | 3 | 55 of 77 |
| 2 | 20 | 8 | 10 | 2 | 51 of 82 |
| 3 | 20 | 8 | 10 | 2 | 75 of 102 |
| 4 | 20 | 4 | 12 | 4 | 58 of 88 |
| 5 | 13 | 4 | 7 | 2 | 53 of 65 |
| 6 | 11 | 6 | 4 | 1 | 45 of 55 |
| 7 | 8 | 6 | 2 | 0 | 40 of 42 |

Between batches 6 and 7 some thirty short texts in everyday wording were tried by hand; most silent
mistakes were found that way. Batch 7 is small: "six of eight" is no rate to rely on.

The practice set has 158 patterns now; 152 are right, 3 are asked about, 3 are read in part (`practice-last-run.txt`).

## 3. The app's own patterns, written loosely at random

`messer.mts` rewrites every preset, corpus pattern and fixture it has loose words for in a random
voice: abbreviations or words, US or UK, stars or brackets, counts or none, broken lines, chat.

| | texts | right | asked | said | wrong |
|---|---|---|---|---|---|
| first run | 283 | 127 | 2 | 138 | 16 |
| last run (`messer-last-run.txt`) | 1694 | 1631 (96 %) | 25 | 35 | 3 |

It leaves out what it has no loose words for: projects of several parts, leg lists, cords, knots,
rolls, stitches between others, pieces over 6000 stitches. The rules were tuned on it, so this number
shows that nothing the app can say is misread often, not how well strangers' texts are read. Of the three, two
are very large lace balls without a word on which loop is which, and one pattern uses the same
starting chain in two meanings without saying so.

## 4. Real texts, as printed between 1846 and 1920

`vintage.mts` reads the words as they stand and compares each round with the careful transcription.

| | texts | whole | in part | not at all | rounds read | with the transcription's stitches |
|---|---|---|---|---|---|---|
| words as printed (`data/corpus/sources`), first run | 74 | 0 | 5 | 69 | 7 of 389 | 0 |
| the same, last run | 74 | 3 | 21 | 50 | 56 of 560 | 28 |
| raw text of Project Gutenberg 15147 and of the Internet Archive's OCR, first run | 55 | 0 | 5 | 50 | 6 of 407 | 0 |
| the same, last run | 55 | 1 | 23 | 31 | 63 of 388 | 29 |

(More rounds are counted in the last run because more of them are recognised as rounds.) The three read whole are
D'Oyley patterns of 1870: every stitch as in the transcription; only the slip stitch that closes the last round
is not in the print. The raw texts were fetched for the measurement and are not kept here. In short: the prose of that
time is mostly beyond the reader, and it says so.

## Files

- `patterns.mts`, `messer.mts`, `vintage.mts`: the scripts; how to run them stands in their first lines.
- `*-first-run.txt`, `*-first-working.txt`, `*-last-run.txt`: what they printed.
