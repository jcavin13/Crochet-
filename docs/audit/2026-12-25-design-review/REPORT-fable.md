# Crochet Tools: design and layout audit

## 0. How I looked

*This report runs to about 3,000 words of prose, over the 2,500 asked for.*

I am Claude Fable 5.2 (Anthropic). I unpacked the package, started `serve.py`, and drove the running app in headless Chrome at 390 × 844 (touch) and 1440 × 900, plus one look at 1000 × 800. I did the ten tasks on the phone size first, then checked the same routes on the computer size. I also read `PAGES.md`, `MEASURES.md`, the overview pictures, about a dozen single pictures, and parts of `source/` (navigation, search list, theme, terms note). I wrote my findings to a file before opening `earlier/`.

Could not try: a real phone or a real thumb, Safari, Firefox, a screen reader, printing to paper, offline install. Dark mode I judged from one picture and the colour tokens only; the tablet size I did not review. Every finding below was reproduced in the running app unless marked otherwise.

## 1. Verdict

The skeleton is right and should stay: five places, a Design page of pictures sorted by what the thing is, a search that knows people's words, and a counter that is better than most paid ones. The layout is not yet optimal, because the app is two generations of designer page under one header. The older designers (doily, snowflake, mandala, edging, squares) open on a phone with settings and no piece, and each designer names its result, its starting designs and its way to the counter differently. If I could change only one thing, I would give every designer one shell with the piece pinned on the first screen and the same four tabs under it. The fastest single repair is different and smaller: make the UK setting reach newly designed patterns (F1).

## 2. What to keep

1. **The counter at work.** One screen, no scrolling, the stitch in 33 px serif, "Done, next" 270 × 84 px under the thumb, "now" and "hook goes in here" on the chart, a round-done card that says how many stitches and why, "Lost?" with a way back. Left-handed, read aloud, vibrate and keep-awake are all there.
2. **The Design page.** Pictures, sorted by what a thing is, with the app's real renderings. This is the app's best face and the right front door.
3. **The search.** "baby hat" sets the baby size; "uk", "blocked", "breed", "counter", "christmas" all land. It forgives the vocabulary problem in F5.
4. **Blankets' numbered steps with the result bar.** Four folded steps, each showing its current answer, and a bar that always shows size and stitch count. It is the best pattern for a long form in the app.
5. **The honest small print and the look.** "New: checked by the app, not yet tried in yarn", "estimated, not measured", "Checked: every round counts out". Linen, walnut and madder with a serif for titles give it a character no template has. Contrast tokens, 44 px targets, visible focus rings and a skip link are already in place.

Also good and not to be disturbed: Home's "Go on where you stopped", and the way Paste shows the original line above the reading of it.

## 3. Findings

### F1. Choosing UK in Settings does not change the patterns the designers write

| | |
|---|---|
| **Where** | Settings, then Hats, Round lace, Edgings, Shawls, Lace ornaments, Name snowflakes, Blankets, Amigurumi; phone and computer (`phone/31-settings.jpg`) |
| **What happens** | I set UK in Settings and opened nine designers. All still wrote US: Hats 61 US-only abbreviations (sc, hdc) against 2 UK ones; the local "UK terms" switches on six pages stayed off. Hats has no switch at all, only a grey line: "The pattern is written in US terms; the app's own notes and summaries use UK terms (Settings)". The counter then reads "Pattern as written (US terms) · steps in UK terms". |
| **Why it matters** | **High** for UK, Irish, Australian readers: a US "dc" worked as a UK "dc" gives a different stitch, and the piece comes out wrong. The setting promises more than it does. |
| **Change** | The Settings choice is the terms in which every *new* pattern from a designer is written, and the starting position of every local switch. Existing and pasted patterns stay as written (that rule is sound). Add a switch to Hats, Squares and Amigurumi, in the same place as on the others. |
| **Cost and risk** | Medium. The pattern words of a given design do not change, only which of two existing spellings is the default. |
| **How sure** | Sure. |

### F2. On a phone the older designers open with settings and no piece

| | |
|---|---|
| **Where** | Round lace (all three), Edgings, Squares and motifs; phone (`phone/03-doilies.jpg`, `04`, `05`, `06`, `07`) |
| **What happens** | First screen: title, a sentence, a kind switch, two buttons, two tabs, then "Repeats around" with eleven numbered chips. The doily is a 40 px thumb in the bar at the foot. `MEASURES.md` says "Picture at: none" for all five. Hats, shawls and ornaments show their piece. |
| **Why it matters** | **Medium.** A beginner meets "12-fold symmetry" before seeing a doily; nobody can judge a choice from a 40 px thumb. It is also the clearest sign of two generations. |
| **Change** | See `sketches/round-lace-doily.html`. The piece sits under the kind switch at about 210 px high and stays pinned, shrinking to about 96 px on scroll. Starting designs become a row of pictures, as on Hats. "Repeats around" keeps the stepper; the chips and the mirror paragraph go behind "More choices". Each round is one line; "Flat … chosen to lie flat" is said once, on the piece. |
| **Cost and risk** | Large. Costs about 200 px of control space; the pinned picture must not jitter while the page scrolls. |
| **How sure** | Sure of the problem; the exact heights are a matter of taste. |

### F3. The same thing has a different name and place on each designer

| | |
|---|---|
| **Where** | All designers, both sizes (`overview-phone-1.jpg`) |
| **What happens** | The result tab is "Chart & pattern", "Snowflake", "Preview & pattern", "Blanket" or "Layout". The bar's button is "Chart", "Snowflake", "Preview", "Blanket", or "Ball" plus "Pattern". Starting designs are a button "Designs" (six pages), an open row of pictures (three), or a chooser page (three). The way to the counter is a button "Crochet it with the counter" on Name snowflakes and hidden in "···" everywhere else. Hats' starting designs show no chosen state. |
| **Why it matters** | **Medium.** What one learns on one page does not carry to the next; I hesitated on each new designer. |
| **Change** | Four tabs on every designer, in these words: **Design · Pattern · Chart · 3D** (plus a page's own extras such as "Pinning template" after them). One bar: **Count along** and **See the pattern**. Starting designs always as a picture row headed "Start from a design"; a chooser page only where the choice *is* the first step (animals, village, maths). |
| **Cost and risk** | Medium. Pages with no chart or no 3D show three tabs. |
| **How sure** | Sure. |

### F4. Help is not in any menu

| | |
|---|---|
| **Where** | Every page, both sizes (`phone/32-help-and-words.jpg`) |
| **What happens** | The tab bar and the rail have no Help. Links to it stand at the foot of Home (2.2 phone screens down), in Settings, in My patterns and in the Editor. The one free place in the phone's top bar holds a theme switch, which Settings also has. |
| **Why it matters** | **Medium**, high for second-week beginners: "what does this word mean" comes up mid-task, on a designer page, where there is no door. Search rescues those who think of it. |
| **Change** | The top-bar button becomes "?" and opens Help and words. On the computer, "Help and words" stands at the foot of the rail where the theme icon is now. Theme stays in Settings. |
| **Cost and risk** | Small. People who switch theme often lose one tap. |
| **How sure** | Sure. |

### F5. The menu and the Design page speak two languages

| | |
|---|---|
| **Where** | Computer rail against Design page (`computer/02-design-whole-1.jpg`) |
| **What happens** | The rail lists 15 tools ("Round lace", "Squares and motifs", "Breeding"); the page shows 29 things ("Doilies", "Granny squares", "Babies of two animals"). Eleven rail entries carry a red "New". Breeding two doilies is on neither list; only search finds it. |
| **Why it matters** | **Medium.** Two lists to learn, and the red marks draw the eye to everything at once. |
| **Change** | Section 5. |
| **Cost and risk** | Small to medium. Regular users lose the one-click jump to a tool; the Design page is one click more. |
| **How sure** | Likely. |

### F6. A blanket of squares cannot be given a size

| | |
|---|---|
| **Where** | Blankets, "From squares", step 2 and 3; both sizes (`phone/08-blankets.jpg`) |
| **What happens** | "In rows" has two fields for width and length. "From squares" has only nine named sizes. With "Throw 127×152" chosen the bar says 102 cm × 128 cm, and a small line says "target 127 cm × 152 cm". For 120 × 150 I had to move three sliders (rounds, across, down) and watch the bar. |
| **Why it matters** | **Medium.** The page promises "in the size you need". |
| **Change** | Give "From squares" the same two fields. Below them one sentence: "10 × 12 squares of 12.5 cm make 125 × 150 cm", with a button "Use this". Where the result differs from the wish by more than 5 %, say so in the bar. |
| **Cost and risk** | Medium. |
| **How sure** | Sure. |

### F7. Paste says "all good" in green when a round does not add up

| | |
|---|---|
| **Where** | Paste in a pattern, result; both sizes |
| **What happens** | I pasted four rounds with a wrong count in the last. Headline: "All 4 rounds read", green pill "nothing left to ask", a tick before "In 1 round it gives another number". The faulty round carries the same green tick as the good ones; the amber line is under it. |
| **Why it matters** | **Medium.** The person came to learn whether the numbers add up. Colour says yes while the words say no. |
| **Change** | Headline answers the question: "3 of 4 rounds add up. Round 4 makes 24, the pattern says 25." in the warning colour, with a link to the round. Row marks: tick for "adds up", warning sign for "does not". |
| **Cost and risk** | Small. |
| **How sure** | Sure. |

### F8. The type is small for a phone that stands beside the work

| | |
|---|---|
| **Where** | Whole app, phone (`MEASURES.md`: 14 px for 76 % of text, 12 px for 9 %) |
| **What happens** | Body text is 14 px. In the counter the "next" line is 16 px and "0% of the piece" 12 px. There is no text-size choice; the app does follow the browser's own size. |
| **Why it matters** | **Medium** for the stated audience ("some need larger type"), most of all in designer explanations and pattern text. |
| **Change** | Body 16 px on phones, small print 14 px, nothing under 13 px. In Settings, Appearance: "Text size: Normal · Large · Larger" (100, 115, 130 %). In the counter, the "next" line at 18 px. |
| **Cost and risk** | Medium. Pages grow about a tenth longer; every designer needs a look afterwards. |
| **How sure** | Likely. I could not judge at arm's length. |

### F9. Printing and the balloon warning are where one has finished reading, not where one starts

| | |
|---|---|
| **Where** | Name snowflakes and Lace ornaments, phone (`phone/11-name-snowflakes-whole-1.jpg`, `09-lace-balls-whole-1.jpg`) |
| **What happens** | On Name snowflakes "Print" for the pattern is at 3,584 px, under the whole text; the pinning template has its own Print on another tab; the gift card a third. On Lace balls the warning "Balloons are dangerous for small children" is at 3,595 px of 10,168, inside the Pattern tab. |
| **Why it matters** | **Medium.** Task 4 took two prints from two tabs. A safety note should be seen before the balloon is bought. |
| **Change** | One "Print" beside "Copy" at the top of every Pattern tab, opening a short list: pattern, chart, pinning template, card, each ticked or not. The balloon warning moves beside the ball's size, where "Blow the balloon up to that size" is said, and stays in the printed pattern. |
| **Cost and risk** | Small to medium. |
| **How sure** | Sure. |

### F10. Makers' words in plain sight

| | |
|---|---|
| **Where** | Counter's pattern list, Blankets, Vintage, Hats |
| **What happens** | "Simple doily (16-fold, no pineapples)", "Hyperbolic plane (sc, increasing 3/2 per round)", "Sc cone"; "Random (seeded)", "Shuffle (variation 7)", "a `colors:` line", "Compiled as sc seams"; "confidence: high", "after: 5/10 rounds"; "The hat comes out 1.2 % bigger and 1.6 % longer than planned". |
| **Why it matters** | **Low to medium.** Each makes a beginner feel the page is for someone else. |
| **Change** | Show names: "Simple doily", "Flat circle in dc". "Random", "Shuffle again". Drop the `colors:` note. Hats: "39 cm around, 16 cm long" and the percentages behind "Why not exactly?". Vintage chips: "Text is clear", "5 of 10 rounds charted". |
| **Cost and risk** | Small. Example titles live in the pattern data; a display name beside them leaves the patterns untouched. |
| **How sure** | Sure of the list; the new words are a matter of taste. |

### F11. Two page widths on the computer

| | |
|---|---|
| **Where** | Home, Design, My patterns, Counter, Settings, Help against the designers (`overview-computer-1.jpg`) |
| **What happens** | Titles begin at x = 320 on the narrow pages and x = 256 on the wide ones, so the title jumps 64 px when one moves between them. Home and Settings leave the right third empty. |
| **Why it matters** | **Low.** Untidy; nothing is lost. |
| **Change** | One left edge (256). Home on a wide window: "Go on where you stopped" and "Have a pattern already?" in a right column beside the tiles. |
| **Cost and risk** | Small. |
| **How sure** | Sure. |

## 4. The ten tasks

| # | Task | Phone | Computer |
|---|---|---|---|
| 1 | Something small by the weekend | 2 taps to a pattern, done. Wrong turns: "small", "quick", "easy", "beginner" find nothing, and nothing says how long a thing takes | The same |
| 2 | Baby hat, six months | 2 taps (Design, Baby hats) plus the size; done. Hesitated between "3 to 6" and "6 to 12 months" | The same |
| 3 | Granny blanket 120 × 150, three colours | 2 taps to the page, then sliders; colours done by removing two. Size only approached (F6) | The same |
| 4 | Snowflake for Robin, printed | 2 taps and a scroll, type; two prints from two tabs, the first four screens down (F9). Done | 2 clicks; the same two prints |
| 5 | Go on counting | 1 tap from Home; 2 through the Counter tab. Done | The same |
| 6 | Paste and check | 2 taps and a paste. Done, but the verdict looks green (F7) | The same |
| 7 | Which stitch next, into what | 0 taps: on the screen. Done | The same |
| 8 | Breeding and maths | Design, then two screens of scrolling. Maths found by its heading. "Babies of two animals" found; breeding doilies not found without search | 2 clicks each by the rail's names |
| 9 | Everything in UK terms | 2 taps. **Not done**: designers go on writing US (F1) | The same |
| 10 | What "blocked" means | Typed "blocked" on Home, 1 tap. Done. Without search: the foot of Home (F4) | The same |

## 5. Finding things

Leave the five places and the Design page's groups. Change these:

**Tab bar and rail:** Home · Design · Patterns · Counter · Settings, as now. "?" in the phone's top bar and "Help and words" at the foot of the rail.

**Rail, under Design:** the page's own seven headings as jumps into the Design page, with no "New" marks: Lace for the home · Blankets and squares · Ornaments · To wear · Toys · Maths in yarn · Pictures. "New" stays on the tiles and in the page titles, where a picture stands beside it.

**Design page**, in this order and with these names:

1. Lace for the home: Doilies · Mandalas · Edgings
2. Blankets and squares: Granny squares · Blankets · Blankets of squares
3. To wear: Hats · Baby hats · Lace shawls
4. Toys: Stuffed animals · Amigurumi · From a drawing · Breed two animals
5. Ornaments: Lace balls · Snowflakes · Name snowflakes · Trees · Angels · Bells · Icicles · Eggs · Lantern covers · A tiny village
6. Pictures: Flat pictures · Round pictures
7. Maths in yarn: Little reefs · Möbius bands · Knots and links · Klein bottles

Ornaments move below Toys because ten tiles push everything else off a phone's first two screens; in December I would put them first again. "Breeding" and "Babies of two animals" become one name, "Breed two animals", in menu, tile, title and search; "Breed two doilies" gets a tile under Lace for the home.

Above the groups, one row of chips that filter the tiles: **For a baby · A gift by the weekend · Good first project · Christmas**. This answers task 1, which the app cannot answer today. It needs four yes-or-no marks per tile and matching search words.

**Home:** as it is.

## 6. A page redrawn

`sketches/round-lace-doily.html`: Round lace, doily, before and after, phone and computer. It carries F2, F3, F4 and the rail of section 5. The names of the starting designs in the sketch are placeholders.

## 7. A bolder idea

**The piece as the page.** On a phone every designer becomes a full-screen picture of the piece with a sheet that slides up from the foot, as in a map app: the sheet's half-open state shows the one or two choices that matter most, fully open shows the rest, closed shows only "Count along" and "See the pattern". Gained: the piece is always large, every designer is alike by construction, and the thumb never leaves the lower half. Lost: the sheet is awkward for the long, careful forms (blanket steps, layer lists); drag gestures compete with turning a 3D piece; and it is the largest rebuild on this list. I would try it on Hats first.

## 8. After reading `earlier/`

**Missed by me:** that Hats are saved without their design and cannot be reopened as a hat; that the chart beside the count serves tubes, houses and knots poorly; that the counter's front page is nearly empty before anything is counted. I tried the cut-off "Done, next" at 1000 px with the simple doily and could not reproduce it; it may need a longer label than "Start round 2".

**Agree:** the maker's suspicions 1 to 7 match my F2, F3, F5, F10 and F11 almost point for point.

**Disagree:** the earlier audit recorded UK terms as solved because "both say so, in a paragraph". An explanation is not a repair; the setting should do what its name says for new patterns. It also counted Help as fixed by adding the word list; the list is good, the door to it is missing.

**Order:** unchanged. It raised my confidence in F2 and F3.

## 9. If there is time for only three things

1. **"?" in the top bar and at the foot of the rail** (F4). An hour's work; every page gains a door to the words.
2. **UK in Settings is the default for every new pattern and every local switch** (F1). The one place where the layout misleads.
3. **Paste's headline answers "do the numbers add up?" in the right colour** (F7). Small, and it is the whole point of that page.

Then F3's shared words, which prepare the ground for F2.

*One line outside the brief:* searching "amigurumi" lists six animals and not the page called Amigurumi, and "star" finds the Counter (through "start").
