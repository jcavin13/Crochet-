# Design audit, 2026-12-24

Owner's request: "After everything do a general app design audit. Make sure the organization and placement makes sense."

Looked at: the state of branch `together` (the live app plus crochet along, paste in, stuffed animals and lace ornaments), in a real
browser at 390 x 844 (touch) and 1440 x 900, as somebody who opens the app for the first time and as somebody who has saved and counted
something. Not tried: a real phone, Safari, a screen reader.

Severity: **high** (people do not find it, or cannot do it), **medium** (they hesitate or take a detour), **low** (untidy).

## In short

1. **The buttons everybody needs moved about.** Ten designer pages, ten layouts: "Surprise me" stood in eight places and four looks,
   premade designs had four names, undo was missing on three pages, and Amigurumi had no Save at the top.
2. **One name in the menu, another on the page, and none of them the word people look for.** "Round lace" opened "Doily designer",
   "Amigurumi" opened "Round shape". Nobody types "motif" when they want a granny square, or "grid" when they want a round picture.
3. **What the person does most was not on the first screen.** On a phone Home was 10,235 px long (12 screens), the saved patterns
   stood under nine designer tiles, and the written pattern could not be printed from the page that shows it.
4. **The app explains its words where one is not looking.** "Blocked", "Two halves", "End to end", "New" had their explanation behind
   a hover, below the picture, or nowhere.
5. **The app's best side, its pictures, was missing where one chooses.** Home and Design showed line icons.

## The thirteen tasks, before

Taps from Home; "scroll" is how far the thing is below the first screen.

| # | Task | Phone | Computer | Wrong turns and doubts |
|---|---|---|---|---|
| 1 | A hat for a baby | 2 taps, and a swipe sideways | 2 | "Hats" is at the very foot of the first screen. "Baby cap" is the seventh card, out of sight; one is more likely to look for a size, and changes "Adult M" by hand |
| 2 | A granny square blanket | 2 taps | 2 | "Granny" is nowhere on Home. Motifs or Blankets? In Blankets the choice is called "Motifs" |
| 3 | A Christmas ornament | 1 tap | 1 | "Lace ornaments" does it. "Snowflake" is as good an answer and is hidden behind "Round lace" |
| 4 | Something round for the table | 1 tap | 1 | One has to know that a doily is "Round lace". On a phone the page then shows numbers and no doily |
| 5 | A stuffed bear | 2 taps | 2 | None for "Stuffed animals"; "Amigurumi" beside it is where a crocheter would look first |
| 6 | A round picture in pixels | 2 taps | 2 | Nothing before the second tap says that round is possible (the owner's own question) |
| 7 | A pattern I have as a PDF | 1 tap | 1 | "New pattern", "Paste one in" and, in the Library, "Import": three doors. Paste is the right one |
| 8 | The thing I saved yesterday | 1 tap after 0.3 screens of scrolling | 1 after scrolling | Under the designer tiles. The Library is not in the phone's tab bar at all |
| 9 | Go on counting where I stopped | 2 taps | 2 | Good, once one is in the Counter. Home offers "Carry on", which opens the text and not the count |
| 10 | Print a pattern | **not possible** | **not possible** | Chart has "Print…" 2.2 screens down, and it prints the chart. The Editor has no print for the words |
| 11 | See a pattern in 3D | 2 taps | 2 | Good |
| 12 | Change US to UK terms | 2 taps in Settings, or 2 in the Editor | the same | Settings does not change the pattern, the Editor's switch does. Both say so, in a paragraph |
| 13 | What does "blocked" mean? | not found | not found | It is said under the picture in 3D, and nowhere one would search |

And without anything chosen: the Pattern tab opened "Simple doily (16-fold, no pineapples)", an example nobody had asked for.

## The same tasks, after

Taps from Home on a phone; a word typed into the search is named. The computer needs the same number.

| # | Task | Before | `design-audit` (small fixes) | `design-moves` (proposal) |
|---|---|---|---|---|
| 1 | A hat for a baby | 2 and a swipe | 2 and "baby hat"; the baby size is set | 2: Design, Baby hats |
| 2 | A granny square blanket | 2 | 2 and "granny square blanket" | 2: Design, Blankets of squares |
| 3 | A Christmas ornament | 1 | 2 and "christmas" (balls, trees, angels, snowflakes …) | 1, by picture |
| 4 | Something round for the table | 1 | 2 and "doily", or 1 below the fold | 1, by picture |
| 5 | A stuffed bear | 2 | 2 and "bear" | 2, by pictures |
| 6 | A round picture in pixels | 2 | 2 and "round picture" | 1, by picture |
| 7 | A pattern I have as a PDF | 1 | 1 | 1 |
| 8 | The thing I saved yesterday | 1 after scrolling | 1, on the first screen | 1, on the first screen, with its picture |
| 9 | Go on counting where I stopped | 2 | 2 | 1 |
| 10 | Print a pattern | not possible | 3 | 3 |
| 11 | See a pattern in 3D | 2 | 2 | 2 |
| 12 | Change US to UK terms | 2 | 2; the search and the word list say which switch does what | 2 |
| 13 | What does "blocked" mean? | not found | 2 and "blocked"; and a line in 3D itself | 2 and "blocked" |

Tasks 3 to 5 cost a tap more on `design-audit` because my patterns now stand above the tiles there; the proposal has room for both.

Page length on a phone (390 px): Home 10,235 → 4,832 → 2,149 px; Techniques 58,241 → 5,040 px; Library 10,818 → 10,818 → about 1,800 px.

## Findings

Status: **fixed** on `design-audit`; **moves** is proposed on `design-moves`; **open** is for later.

### Organization

| Severity | Where | What | Fix | Status |
|---|---|---|---|---|
| high | Menu, Home, Design page | Three lists with three orders, by how a thing is made ("In the round", "Picture grids"), three groups of one, and empty rows beside them | One list in the code (`DESIGN_GROUPS`), by what people make: Lace; Blankets and squares; To wear; Toys; Pictures. A new page is one line; Lace shawls goes to "To wear" | fixed |
| high | Home | 10,235 px on a phone; all 24 examples one under the other; my patterns below the tiles | Mine first, six examples and a way to the rest | fixed; the real answer is on moves |
| medium | Phone | My patterns have no tab. The tab "Pattern" is a document, not a place | The third tab becomes "Patterns": the list, and in it the open one | moves |
| medium | New pattern, Paste in, Import | Three doors for one wish | One "New pattern" with four ways | moves |
| medium | Vintage | In three places: a row on Home, a filter in the Library, a page. On a phone 17 book chips filled the first screen | Chips become one list on a phone | fixed; one place for them: moves |
| medium | Techniques | Research in the main menu: 58,241 px on a phone, "14 of 44 judged ruffle", "9 the designer already made" | Twelve at a time, plain words, numbers folded away; out of the menu, under Vintage | fixed; the menu: moves |

### Names

| Severity | Where | What | Fix | Status |
|---|---|---|---|---|
| high | Six designers | Menu and title differ (Round lace / Doily designer, Motifs / Motif designer, Edgings / Edging designer, Amigurumi / Round shape, Pixel grid with "Design studio" above it) | The title is the menu's name, the kind after it: "Round lace: doily", "Pixel grid: round" | fixed |
| high | Everywhere | People look by the thing's name: granny, beanie, bauble, circular pixel art | A search of 50 things on Home and Design; it also knows "blocked", "UK terms", "print", "PDF" | fixed |
| medium | Small capitals above titles | "Design studio", "Generative designer", "Amigurumi & sizing" say nothing; "Editor", "Chart", "3D view" repeat the tab above them | Gone, except where they name a book or a year | fixed |
| medium | Premade designs | "Presets", "Start from a design", "Start from an example", "Load an original example", or no name | "Start from a design" on every page ("Designs" on a phone) | fixed |
| low | Blankets, step 1 | The way "Motifs" is what everybody calls squares | "From squares" | fixed |
| low | Examples | "Simple doily (16-fold, no pineapples)", "Teaching example - little sc basket (NOT flat)" are names for the makers of the app | The titles are part of the patterns (`data/`), so not touched here | open |

### Placement of the shared controls

| Severity | Where | What | Fix | Status |
|---|---|---|---|---|
| high | Ten designers | "Surprise me" at eight different spots, as toolbar button, red pill, tab, white button, pink bar, button beside a heading or under the drawing | One header for all (`app/DesignerHeader.tsx`): title, Save, Open in; one line and "How this works"; what to make; Start from a design, Surprise me, Undo, Redo | fixed |
| high | Snowflake, Edgings, Amigurumi | No undo. Doily and mandala: undo did not take back a surprise or a premade design | Undo and redo everywhere, for every change | fixed |
| medium | Amigurumi | No Save at the top; it is 2,000 px down on a phone | Save and Open in, as everywhere | fixed |
| medium | Phone: lace, edgings, blankets | The choices fill the screen and the piece is on another tab | A small picture in the bar at the foot that changes with every choice | fixed |
| medium | Editor | The written pattern cannot be printed | "Print the pattern" in the menu with the three dots; "Print the chart" at the top of Chart | fixed |
| low | Phone | The page's name twice, in the top bar and as title | The bar names the page only when the title has been scrolled away | fixed |

### Choices that explain themselves

| Severity | Where | What | Fix | Status |
|---|---|---|---|---|
| high | Lace balls | "Two halves", "End to end", "One spiral" were bare words, and only the chosen one had a line | A small drawing and a line for each, always in view, and the same drawings on the filter | fixed |
| medium | 3D | "Blocked", "On a table", "Free" are explained below the picture | One short line under the choice, always in view; "More" leads to the word list | fixed |
| medium | Help | No place for words | "Words and where things are" in the guide: blocked, gauge, 8-fold, filet, US and UK, printing, New … | fixed |
| medium | Pattern tab with nothing open | Opens an example | Says so and offers mine, three examples, or a new one | fixed |

### "New"

Five of ten designers said "New" in a red label, so it told one nothing. The owner's rule stands: the mark stays until a part is verified.
The word stands in the menu, on the Design page and in the page titles. New is a line that says what it means (checked by the app, not yet tried in yarn), under the
lists and in every "How this works", and on the small tiles of Home a dot in place of the word.

### Also found, not touched

- **Motifs, a fault, fixed:** one press of Undo often did nothing, because the page counted its own tidying as a step.
- **Hats** are saved without their design, so they cannot be opened again as a hat. Animals, lace balls and ornaments do it right. (open)
- **Printing from the Chart** prints one page of chart and nothing else; a sheet with words and chart together would be better. (open)
- **The classic granny square** in 3D has a loose bit of yarn at one corner. It shows on the new card. (open, drawing)
- **Library, "Open in Lace balls"**: the menu calls the page "Lace ornaments". (open, low)

### Looks right, leave it

The colours, the paper look and the type; tap sizes (44 px nearly everywhere, 9 exceptions in the whole app); one title per page and headings in order;
contrast (tested in `a11y.test.ts`); no page scrolls sideways at 390 px; saving, and the counter with crochet along; the animals page, which asks one question
and shows sixteen pictures: the best start of a page in the app and the model for the Design page on `design-moves`.


## The proposal (`design-moves`): what there is to decide

**Decided on 2026-12-25 by the owner:** all of it, and "Amigurumi" keeps its name (decision 151). What follows is the proposal as it was put.

| | Proposal | Recommendation |
|---|---|---|
| 1 | **Home** begins with what one was counting, then my patterns with pictures, then eight pictures of things to make with a search, then "Have a pattern already?" (paste, write, open a file), then short rows: examples, lace balls, vintage. For somebody new it begins with the question and the pictures. A saved pattern shows the piece: the picture of its design, that design's quick drawing, or a sketch from its stitch counts (a hat from the side, a blanket as its stripes); the disc of dots only where there is nothing else | Take it. The other way, a Home that is only the pictures, hides one's own work |
| 2 | **Design** shows 21 things in pictures, by the names people use (Doilies, Baby hats, Lace shawls, Round pictures …), in six groups. One designer can stand there several times | Take it |
| 3 | **The third tab is "Patterns"** and always leads to the list: mine, the examples, the vintage ones. Before, "Pattern" led to the one that was open last. That one is on Home, first in the list, and on a computer in the menu by its name. **Vintage patterns**, **Techniques** and **How to write a pattern** stand on this page, between mine and the examples; Vintage patterns also in the menu of a computer | Take it. It costs one tap more when one goes back and forth between counter and pattern |
| 4 | **One "New pattern"**: design one, paste one in, write one, open a file | Take it |
| 5 | **Three names**: "Motifs" becomes "Squares and motifs", "Pixel grid" "Pixel pictures", "Amigurumi" "Stuffed shapes" (beside "Stuffed animals") | Take the first two. The third is a matter of taste: "Amigurumi" is the word crocheters know, but they mean toys by it, and those are on the page beside it. The name stands in one place (`SHAPES_NAME` in `nav.ts`); the words beside it follow |
| 6 | **Techniques** leaves the menu; it is on the Patterns page and with the vintage patterns. **Help and words** is in the menu under Settings | Take it |

Lace shawls (joined on 24 December): a card in "To wear", beside Hats and Baby hats, and among the eight pictures on Home in the place of Snowflakes, which
Doilies and Lace balls already stand for. Any shawl among my patterns, saved from the designer or pasted, is shown as the designer's quick drawing.
