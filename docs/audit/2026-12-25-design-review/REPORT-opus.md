# Design and layout audit: Crochet Tools

## 0. How I looked

Claude Opus 5.6. I used the running app in Chromium, driven by script, at 390 x 844 (touch) and 1440 x 900. I tried the counter at 360 x 640, 375 x 667, 844 x 390 and 1000 x 800 as well, and twelve pages in dark mode. I read the code only to confirm what I had seen. Tap counts are planned routes, not observed people.

Not tried: a real phone, Safari, Firefox, a screen reader, printing on paper, real crocheters. Tablet: pictures only.

## 1. Verdict

The layout is good, but not optimal. The five places, Home, the Design page and the counter are right; leave their structure alone. The weak part is the designer pages: they put too much above the piece, and nearly everything one does with a finished pattern below it. Two controls also promise something they do not do: the UK setting, and the size buttons for blankets of squares. If I could change only one thing in the layout, I would give every designer page the same fixed bar: **Crochet it · Print · Save**.

## 2. What to keep

1. **The counter's main screen.** The stitch, what it goes into, what comes next and a very large button all fit without scrolling, down to 360 x 640. "Lost?" is an excellent idea in the right place.
2. **Home once it knows you.** "Go on where you stopped" comes first, one tap from the exact stitch.
3. **The pictures on the Design page**, in groups by what people make. They are the app's best argument.
4. **The stuffed animals page.** One question, sixteen pictures; then the animal at the top, and the buttons and explained abbreviations *before* the rounds. It is the model for the other designers.
5. **The look and the honest tone.** Linen, madder red and serif headings feel like a pattern book, and dark mode keeps that. "Estimated, not measured" earns trust. A contrast scan of twelve pages, light and dark, found no text below 4.5:1 (text on pictures not scanned).

## 3. Findings

### F1. "UK" in Settings leaves the patterns in US terms, so two languages stand on one screen

| | |
|---|---|
| **Where** | Settings, all designers, counter; both devices. `phone/31-settings.jpg`, `phone/13-hats.jpg`, `computer/30-counter-counting.jpg` |
| **What happens** | I chose UK. On Hats the stitch buttons became dc / htr / tr, but the pattern below still says "hdc", with a note that it is in US terms and no switch. In the counter on a computer, "Treble crochet, tr in next st" stands beside the highlighted "dc in next st". Name snowflakes and lace balls still start on "US terms". |
| **Why it matters** | **High.** "dc" is a different stitch in each language. A UK crocheter who has set UK can work the wrong one. |
| **Change** | The setting decides how every pattern the app *generates*, and every example, is shown. Pasted and vintage patterns stay as written, with the label "Written in US terms · Show in UK". In the counter, the written line follows the steps. The pages' own switches stay as an exception for that pattern. |
| **Cost and risk** | Medium. The app can already rewrite terms; the work is one shared default. Saved patterns must not be rewritten silently, only shown differently. |
| **How sure** | Sure |

### F2. For a blanket of squares, the size buttons do nothing

| | |
|---|---|
| **Where** | Blankets, "From squares", step 2; both devices. `phone/08-blankets.jpg` |
| **What happens** | Lovey (30 x 30), Crib and King (275 x 230) all leave the blanket at 102 x 128 cm. Only the small "target" changes. There is no field for one's own size. The real control is two sliders in step 3. On the other blankets the width field cannot be emptied: deleting "127" and typing 120 gives 10120. |
| **Why it matters** | **High.** The page promises "in the size you need". Somebody may buy yarn for the wrong size. |
| **Change** | Choosing a size sets Across and Down to the nearest whole squares and says so: "10 x 12 squares make 128 x 153 cm, the nearest to 120 x 150". Show Width and Length here too. Let a field be empty while typing. |
| **Cost and risk** | Small. Changing the size will overwrite sliders set by hand; Undo covers it. |
| **How sure** | Sure |

### F3. The way out of a finished pattern is in a different place, under a different name, on every page

| | |
|---|---|
| **Where** | All designers, worst on a phone. `phone/09-lace-balls-whole-2.jpg`, `phone/14-lace-shawls-whole-2.jpg` |
| **What happens** | On the lace ball, "Crochet it with the counter" and "Print" stand 9,957 px down a page of 10,214: twelve screens. On shawls it is eleven, on animals they come before the rounds. Doilies, snowflakes, mandalas, edgings, hats, amigurumi and pixel pictures have no Print beside the pattern. Printing a doily takes five taps: Doilies, "…", Editor, another "…", Print the pattern. The same act is called "Crochet it with the counter", "Counter" and "Count it". |
| **Why it matters** | **High.** This is what people came for. On a phone the shortcut hides behind "…", and Print is not in it. |
| **Change** | One bar on every designer: **Crochet it** (red), **Print**, **Save**. On a phone it is fixed above the tabs, in place of the small bars that some pages already have; on a computer it is at the top right. "…" keeps Editor, Chart, 3D, Copy link. Use "Crochet it" everywhere. |
| **Cost and risk** | Medium. About 64 px of a phone screen for good, and red moves from Save to Crochet it. Safety notes must also appear on the way into the counter. |
| **How sure** | Sure of the problem, likely of the form |

### F4. The piece is not on the first screen of most designers

| | |
|---|---|
| **Where** | `phone/09-lace-balls.jpg`, `phone/10-ornaments-tree.jpg`, `phone/03-doilies.jpg`, `computer/09-lace-balls.jpg` |
| **What happens** | The lace ball begins at 805 px of 844 on a phone, and at 688 of 900 on a computer. Shapes, Surprise me, two sentences and five filters stand above it. Doilies, edgings and blankets show settings, with a thumbnail in the bar. |
| **Why it matters** | **Medium.** One changes a setting and cannot see the result. |
| **Change** | One skeleton: title, choice of shape, **the piece**, designs, then the tabs "Change it / Pattern / Chart". Undo, Redo and Surprise me stand on the picture. Filters move behind "All 24". See section 6. |
| **Cost and risk** | Large for all pages; one page at a time is fine. Expert controls on the lace pages come one swipe later. |
| **How sure** | Sure of the problem, likely of the form |

### F5. One thing has several names

| | |
|---|---|
| **Where** | Menu, Home, Design, page titles, links. `computer/02-design.jpg`, `phone/01-home.jpg` |
| **What happens** | "Doilies" on Home opens "Round lace". "Babies of two animals" opens "Breeding". "Round pictures" opens "Pixel pictures". Blankets links twice to a "Motif designer", which is nowhere in the menu. |
| **Why it matters** | **Medium.** After each tap one checks whether it was the right one. |
| **Change** | The card's name is the page's title. "Round lace" goes: the page is called Doilies, Snowflakes or Mandalas. "Breeding" becomes "Mix two animals"; its search words stay. "Motif designer" and "Squares and motifs" become "Granny squares". |
| **Cost and risk** | Small. Addresses stay. |
| **How sure** | Sure; the new names are taste |

### F6. The search does not find patterns that stand on the same page

| | |
|---|---|
| **Where** | Home and Design, both devices |
| **What happens** | "Sunburst" says "Nothing by that name", with Sunburst doily among the examples below. My saved "Twelve-point shell doily" is not found by "twelve" either. "Amigurumi" lists six animals but not the page called Amigurumi. "Bag" finds nothing, though "basket" does. |
| **Why it matters** | **Medium.** A false "nothing" sends people away. |
| **Change** | Search saved patterns, examples and vintage titles too, in three short groups: "Yours", "Make", "Ready patterns". An exact page name comes first. If nothing fits, offer "From a drawing" and "Paste it in". |
| **Cost and risk** | Small to medium. Longer lists; at most three per group. |
| **How sure** | Sure |

### F7. The side menu is a flat list of fifteen, ten of them "New"

| | |
|---|---|
| **Where** | Computer, all designers. `computer/03-doilies.jpg` |
| **What happens** | The Design page has groups; the menu has the same order without them. The red "New" is the loudest thing in it. |
| **Why it matters** | **Low to medium.** One reads the whole list each time. |
| **Change** | Add the group headings. Use the small dot from Home in place of the word, with one line under the list: "New: not yet tried in yarn". The word stays in page titles. |
| **Cost and risk** | Small. The list grows by about 100 px and must scroll on low windows. |
| **How sure** | Sure of the headings, dots are taste |

### F8. Larger text chosen in the browser is ignored

| | |
|---|---|
| **Where** | Everywhere. `MEASURES.md`; `theme.css` fixes the page at 16 px |
| **What happens** | With the browser's text set to 24 px, the app stays at 16. On a phone 85 % of all characters are 14 px or smaller. |
| **Why it matters** | **Medium to high** for those who need larger type, whom the brief names. Zooming still works, but not without losing the overview. |
| **Change** | Base the size on the browser's (`font-size: 100%`). Make pattern text and explanations 16 px. Add "Text size: normal / large / larger" under Appearance. |
| **Cost and risk** | Medium. Pages grow, and the counter needs testing at the largest size. |
| **How sure** | Sure |

### F9. The written pattern looks like code on some pages

| | |
|---|---|
| **Where** | Lace balls, hats, shawls, blankets. `phone/09-lace-balls-whole-2.jpg`, compared with `phone/11-name-snowflakes-whole-1.jpg` |
| **What happens** | A grey block in typewriter letters, with lines such as "piece First half:", "make First half: First." and "# Weave in the ends". On the ball the finishing steps come twice, once as code and once as a proper list. |
| **Why it matters** | **Medium.** Beginners may think something has broken. |
| **Change** | Use the setting of the animals and name pages everywhere: part names as headings, bold round numbers, notes in italics, abbreviations first. The notation stays in the Editor. |
| **Cost and risk** | Medium. No stitch or word of the instructions changes. |
| **How sure** | Sure |

### F10. The counter's edges are weaker than its middle

| | |
|---|---|
| **Where** | `phone/29-counter-overview.jpg`; counter turned sideways (no picture) |
| **What happens** | To start a pattern one picks from a single drop-down list of about a hundred, below an announcement about "Crochet along". With the phone on its side, the computer menu takes 232 of 844 px and the page scrolls: 520 px in a window of 390. |
| **Why it matters** | **Medium.** A phone propped up beside the work often lies on its side. |
| **Change** | Front page: "Go on", then my patterns as cards, then "Another pattern…" with search, then the tally counter. Drop the announcement. Sideways: hide the menu, chart on the left, stitch and buttons on the right, no scrolling. |
| **Cost and risk** | Small for the front page, medium for sideways. |
| **How sure** | Sure of what happens; a guess how often |

## 4. The ten tasks

"Taps" are counted from Home and leave out typing and scrolling. Clicks on the computer are the same unless noted.

| # | Phone | Computer |
|---|---|---|
| 1 Small gift | 1 tap to a lace ball, 3 to its counter, twelve screens down to Print. Done | Same; Print about 4,600 px down. Done |
| 2 Hat, six months | "baby hat", 1 tap. It opens at 3–6 months; 6–12 is one choice more. Done | Same. Done |
| 3 Granny blanket | 1 tap to the page. Size buttons do nothing (wrong turn), then two sliders and two colours removed: 128 x 153. Done nearly | Same wrong turn; the picture helps. Done nearly |
| 4 Robin | "name snowflake", 3 taps to print the pinning template. The pattern is printed separately. Done | Same. Done |
| 5 Go on counting | 1 tap. Done, perfect | 1. Done |
| 6 Pasted pattern | 2 taps. My planted error (25 in place of 24) was found and named plainly. Done | 2; both texts side by side. Done |
| 7 Next stitch | 0 taps, all on the screen. Done | 0. Done |
| 8 Breed, maths | Search, 1 tap each. By eye: maths yes, in its own group; breeding no, its card is called "Babies of two animals" | The menu shows both. "Breeding" is odd but visible |
| 9 UK everywhere | 2 taps, **not done**: the patterns stay US (F1) | Same, not done |
| 10 "Blocked" | Search, 1 tap, right paragraph highlighted. Done | Same. Done |

## 5. Finding things

Fifteen ways are not too many, because the Design page shows pictures. I would keep its structure and correct names and headings.

**Main places:** Home, Design, Patterns, Counter, Settings. As they are.

**Side menu, with these headings:**

* **Lace for the home:** Doilies, Mandalas, Edgings
* **Blankets and squares:** Granny squares, Blankets
* **Ornaments:** Lace ornaments, Snowflakes, Name snowflakes, Tiny village
* **To wear:** Hats, Lace shawls
* **Toys:** Stuffed animals, Amigurumi, From a drawing, Mix two animals
* **Pictures and maths:** Pixel pictures, Maths in yarn

That is seventeen entries, because Round lace becomes three. "Granny squares" becomes the title of that page too, with the other shapes in its first line. Mixing doilies stays a choice on the mixing page and gets a link on Doilies.

**Design page:** the same groups and order. Keep the separate cards for balls, trees, angels, bells, icicles, eggs and lantern covers, and for baby hats and blankets of squares. Merge "Maths in yarn" and "Pictures".

**Home:** unchanged in order: go on, my patterns, make something, have a pattern already, examples.

## 6. A page redrawn

Lace balls, because it has both troubles: the piece too low and the way out too deep.

* `sketches/lace-balls-phone.html`
* `sketches/lace-balls-computer.html`

The ball moves from 805 to 112 px on the phone and from 688 to about 130 on the computer. Crochet it, Print and Save are always in reach. The balloon warning moves up to the first screen. What it costs: the filters are one tap away, "How this works" goes into "…", and on the phone the bars at the foot take 124 px.

## 7. A bolder idea

**One page per pattern.** Today a design, its saved text, chart, 3D view and count are separate places that open one another. Instead, a pattern would be one page with "Look · Change · Read · Crochet", whether designed, pasted or vintage.

Gain: the "Open in…" menu disappears. Loss: much rebuilding, and pasted and vintage patterns would have no "Change". F3 is the cheap first step.

## 8. After reading `earlier/`

**What I missed:** the two page widths (Home begins at 320 px, designers at 256; low), and specialists' words such as "confidence: high" on vintage cards. A saved hat still cannot be opened again as a hat, though a ball can; I confirmed that afterwards, and it belongs near F3.

**Where I disagree:** the earlier audit rated task 12, US to UK, as solved in two taps, because the page explains which switch does what. An explanation does not cure two stitch languages on one screen. It counts three taps to print; from Home, a doily takes five. The maker counts eleven "New" designers in the menu; I count ten.

**Not reproduced:** "Done, next" cut off at about 1000 px. It fitted with the simple doily, though "Start round 2" was tight; a longer pattern may differ.

**Did it change my order?** No. It confirmed F4, F5, F7 and F10; F1, F2, F6 and F8 are not among the maker's suspicions.

## 9. If there is time for only three things

1. **Blanket sizes that work** (F2): small, and it mends a broken promise.
2. **UK means UK** (F1): prevents wrong stitches.
3. **Crochet it · Print · Save on every designer** (F3): the largest gain in daily use.

*Not asked, one line:* the same granny blanket is given as 16,726 stitches in the phone's bar and 17,382 on its page.
