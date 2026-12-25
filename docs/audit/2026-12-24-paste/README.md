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
| after seven batches of other patterns | 13 | 0 | 5 | 2 | 87 of 99 |
| at the end (`holdout-last-run.txt`) | 15 | 0 | 3 | 2 | 98 of 101 |
| at the end, with the numbers behind the rounds taken out | 15 | 0 | 2 | 3 | 98 of 101 |

## 2. New patterns at first sight

Nine batches were written one after the other, each read once before any rule was changed for it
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
| 8 | 20 | 13 | 4 | 3 | 81 of 88 |
| 9 (none with a number) | 12 | 7 | 3 | 2 | 57 of 61 |

The same patterns, apart by whether they give stitch counts:

| at first sight | patterns | right or asked | said | wrong |
|---|---|---|---|---|
| with counts, batches 1 to 7 | 96 | 39 | 48 | 9 |
| with counts, batch 8 | 6 | 4 | 2 | 0 |
| **without a single count**, batches 1 to 7 | 16 | 4 | 7 | 5 |
| **without a single count**, batches 8 and 9 | 26 | 16 | 5 | 5 |

Before batch 8 the reader had learnt to weigh both readings of "sc 2, inc around". Still, one in five new
patterns without numbers was misread without a word at first sight. That is why the page marks every
number that nothing confirms.

Some meanings of batches 8 and 9 were wrong themselves and were corrected before counting (a forgotten "make 2" and a
colour, a last round that began one stitch too early). One of the three wrong ones of batch 8 differs in two slip
stitches only; "slip stitch over to the corner space" is read as one slip stitch into the space, as everywhere else.
Between batches 6 and 7, and again after batch 9, some thirty short texts in everyday wording were tried by hand; most
silent mistakes were found that way. Batch 7 is small: "six of eight" is no rate to rely on.

The practice set has 190 patterns now; 184 are right, 3 are asked about, 3 are read in part (`practice-last-run.txt`).
With the numbers behind the rounds taken out of all of them: 177 right, 4 asked, 9 said, none wrong
(`no-counts-last-run.txt`).

## 3. The app's own patterns, written loosely at random

`messer.mts` rewrites every preset, corpus pattern and fixture it has loose words for in a random
voice: abbreviations or words, US or UK, stars or brackets, counts or none, broken lines, chat.

| | texts | right | asked | said | wrong |
|---|---|---|---|---|---|
| first run | 283 | 127 | 2 | 138 | 16 |
| last run (`messer-last-run.txt`) | 1692 | 1645 (97 %) | 15 | 31 | 1 |
| no counts at all, plain lists without a star (`--bare`), first run | 567 | 471 | 14 | 76 | 6 |
| the same, last run (`no-counts-last-run.txt`) | 1692 | 1637 (97 %) | 37 | 18 | 0 |

It leaves out what it has no loose words for: projects of several parts, leg lists, cords, knots,
rolls, stitches between others, pieces over 6000 stitches. The rules were tuned on it, so this number
shows that nothing the app can say is misread often, not how well strangers' texts are read. The one left
is a very large lace ball in which "repeat from * 3 times" is once three and once four; earlier runs with other
seeds had up to four, mostly in such balls.

## 3a. Stuffed shapes without a number

`balls.mts` writes balls and pears of random size in every common way of saying "2 sc, inc, all the way round"
and checks the stitches of each round.

| | shapes | right | without a question | asked | said | wrong |
|---|---|---|---|---|---|---|
| without a count | 2000 | 2000 | 1391 | 0 | 0 | 0 |
| without a count or a round number, a line for each round: first run | 400 | 340 | 239 | 16 | 30 | 14 |
| the same, last run | 2000 | 2000 | 1314 | 0 | 0 | 0 |

The questions are about "inc" between double crochets and about US or UK terms. These shapes follow a rule,
and the rules were mended on them: they show that this way of writing is covered, not that every toy is.

## 4. Real texts, as printed between 1846 and 1920

`vintage.mts` reads the words as they stand and compares each round with the careful transcription.

| | texts | whole | in part | not at all | rounds read | with the transcription's stitches |
|---|---|---|---|---|---|---|
| words as printed (`data/corpus/sources`), first run | 74 | 0 | 5 | 69 | 7 of 389 | 0 |
| the same, last run | 74 | 3 | 20 | 51 | 55 of 560 | 28 |
| raw text of Project Gutenberg 15147 and of the Internet Archive's OCR, first run | 55 | 0 | 5 | 50 | 6 of 407 | 0 |
| the same, last run | 55 | 1 | 24 | 30 | 66 of 388 | 31 |

(More rounds are counted in the last run because more of them are recognised as rounds.) The three read whole are
D'Oyley patterns of 1870: every stitch as in the transcription; only the slip stitch that closes the last round
is not in the print. The raw texts were fetched for the measurement and are not kept here. In short: the prose of that
time is mostly beyond the reader, and it says so.

## Files

- `patterns.mts`, `messer.mts`, `balls.mts`, `vintage.mts`: the scripts; how to run them stands in their first lines.
- `*-first-run.txt`, `*-first-working.txt`, `*-last-run.txt`: what they printed.
