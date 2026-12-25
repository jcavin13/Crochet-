# Paste in a pattern

`#/paste` reads crochet patterns the way people write them and turns them into the app's own
notation (`spec/notation.md`). The strict parser is unchanged: the reader stands in front of it, and
what it makes has to pass `compilePattern`. Everything happens on the person's device.

Code: `app/src/core/paste/` (the reader), `app/src/features/paste/` (the page). Measurements:
`docs/audit/2026-12-24-paste/`.

## What comes out

`readPattern(text, { answers })` gives:

- `text`: the pattern in the strict notation, marked `source: pasted in; …`;
- `lines`: for every line of the original, what became of it: read (and into which lines of the new
  text), left out (and why: materials, a page number, an introduction …), a note, not understood, or
  waiting for a round that was not understood;
- `questions`: the place, the possible readings in plain words, the one taken for now and why;
- `remarks`: what was settled by the counts or by what is plainly usual, what does not add up, what
  was filled in or worded differently;
- `counts` and `checks`: for every round whether the pattern itself gives the same number (`yes`),
  another one (`no`) or none at all (`open`). The numbers in `text` are always the app's own.

What is not understood stays in the new text as a comment in its original words, at its place. The
rounds behind it wait: without the round below there is nothing to work into, so they are not
guessed at. The rest can be opened.

## How it decides

1. **Clean** (`clean.ts`): typography of web pages and PDFs; every character keeps its place in the original.
2. **Words** (`words.ts`): the many spellings of one thing become one name.
3. **Lines** (`lines.ts`): title, parts, rounds, lines broken in the middle, materials, chat.
4. **Facts** (`facts.ts`): US or UK, colours, stitches defined in the pattern, "counts as dc throughout", gauge, sizes (`sizes.ts`: the first size is read).
5. **Phrases** (`phrase.ts`): a round as a loose tree. Nothing is decided here.
6. **Writing** (`write.ts`): the tree is worked onto the round below, as a crocheter would. Where a wording has two readings, both are tried.
7. **Choosing** (`read.ts`): every reading of every round is compiled together with the rounds before it. Errors, stitches left unworked and counts that do not agree speak against a reading. If one is left, it is taken and said ("settled by the numbers"). If several are, the usual one is taken **and asked**.
8. **A second look** (`audit.ts`, `count.ts`): numbers and stitch names of the original that the reading made nothing of are reported; "8 petals" is held against the repeats; a loop that only gets the slip stitch at the start is reported.

A count that fits no reading is reported, and the pattern is never bent to it.

### When the pattern gives no numbers

Thousands of patterns for stuffed animals say "Rd 4: sc 2, inc around." and nothing else. Two readings
of that compile: the list over and over, or two stitches and then only increases. The rule
(`Writer.listOrLast`): both are worked, and the usual one is taken without a question only if it is
plainly the usual one:

- a list that ends in its increase or decrease is meant as a whole, if it comes out even on the round
  below and the round grows or shrinks by the same number as the last one that did;
- "dec, sc across" ends in a plain stitch: one decrease, then plain stitches, if the whole list does
  not come out even or the rows before changed by one as well;
- a printed number, of this round or of a later one that rests on it, settles it either way;
- everything else is asked, with the reason ("it comes out even, but the whole list adds 4 and the
  rounds before added 6").

The same holds with commas, for "to end", "across", "all", "rep", "x6", and for a list with nothing
behind it at all ("R4: sc 2, inc"), which is always asked. Other evidence that needs no number: the
parts of a round are mostly alike ("ch 3, 5 dc in next sp, *6 dc in next sp* x3" makes four parts of six
only if the chain counts); a loop or stitches left over at the end; a repeat that is cut short.

### When the rounds have no labels

"MR with 6 sc / inc x 6 / (1 sc, inc) x 6 / 6 rounds even": one round to a line. Plain arithmetic
(`flow.ts`) counts how many stitches of the round below each line uses up. A line that uses up exactly
that many, or says "around", is a round; two lines that only do so together are one broken line; a line
that does neither is not made to fit. In a ring any number fits, so "MR 6 sc" and "6 sc" below it could
be one round: that is asked. "6 rounds even", "sc even for 3 rounds", "3 rounds of sc" are that many
rounds; a colour on a line of its own holds from there on.

### What is shown as confirmed

The page shows the difference: a number that the pattern gives too has a tick, one that only the
reading makes has a dashed edge, and one line at the top says how many rounds have nothing to check
against. A pattern without any number says so before anything else, and nothing on its page is green.

US or UK is taken from what the pattern says, then from words (sc, hdc, htr, miss, "long stitch"),
turning chains and counts. It is asked when that does not settle it.

## What it reads

Rounds and rows with all kinds of labels (Rnd 1, R5-7, 1st round, 1., 6-11rnds, "Next round",
"Foundation row", tables); magic rings and chain rings; chains worked along both sides; numbers
before or after the stitch; places ("in next 3 sts", "2 dc in same st", "in the second st"); front and back
loops, post stitches, picots, clusters, popcorns, puffs, shells and V-stitches, defined in the
pattern or asked about; `*…* rep from *`, `[ ] 6 times`, `6 times ( )`, `x6`, "3 more times (4 in all)",
nested; "around", "to last 3 sts", "ending with …"; joins of all kinds; spirals; colours; several
parts with "make 2", also named in front of their work ("Centre: …", "Nut (tan): …"); "repeat Row 2 until 60 cm", "Rows 3-6
until you have 30 rows", "until you have 10 sts" (worked out row by row), "the last 2 rows"; "Ch a multiple of 6 + 1"; borders
round a piece worked in rows; rounds told in sentences or one to a line without numbers;
"double every 2nd st", "decrease every 4th and 5th st"; a start behind other words ("Market bag base. Ch 4, join …").

## What it cannot read yet

- Several rounds in one sentence without a full stop or a label between them ("mr 6, inc x6 (12), (sc, inc) x6 (18)"; "in round 2, work …").
- "In every corner 3 dc, ch 2, 3 dc with a ch 1 in between": shapes told rather than worked.
- Corner to corner, chainless foundations, short rows, joining motifs as you go, stitches into rounds further down than plain "of Rnd 3".
- "Decrease every 4th stitch": it leaves open which two are taken together ("every 4th and 5th" is read).
- "Body: same as head": kept as a note.
- "Continue increasing in this way": it needs the rounds written out.
- Sewing and assembly are kept as notes; the parts are not joined to each other.
- Pieces of more than 50,000 stitches (the app's own limit): as many rows as fit are shown, and it says so.
- Pictures, PDFs and scans: the words have to be copied out first. English only.
- Of a pattern with sizes, the first one is read; the others can be chosen.
- Prose of the 19th century mostly not: see the numbers.

A round it cannot read can be said in other words on the page ("Say it in other words"), and the
strict text can be edited like any other.

## Privacy

The pasted words and the answers are kept on the device: first as the page's draft, then, once the
pattern is opened, only with that pattern (`PatternRecord.pasted`; "Show the words it was read from"
in the editor's menu). A share link carries the new text only, never the original, and asks first,
because a pattern that was bought is not to be passed on. Backups the person makes include them.

## Trying and measuring

```
cd app
npx tsx --tsconfig tsconfig.json ../docs/audit/2026-12-24-paste/patterns.mts practice [name] [-v] [--no-counts]
npx tsx --tsconfig tsconfig.json ../docs/audit/2026-12-24-paste/patterns.mts holdout          # the tally only
npx tsx --tsconfig tsconfig.json ../docs/audit/2026-12-24-paste/messer.mts [texts per pattern] [seed] [filter] [-v] [--bare]
npx tsx --tsconfig tsconfig.json ../docs/audit/2026-12-24-paste/vintage.mts [folder of raw texts] [name] [-v]
```

A new wording: write a small text into `testdata/practice/` with what it means, run it, then teach
the step that misses it. The `holdout/` set is never used for that: only its tally is looked at.
