# Hats: sizes, fit and construction

The numbers and rules behind `app/src/core/hat/`. Facts and our own choices only; no published pattern was
used or reconstructed.

**What is measured and what is not.** Stitch sizes come from `spec/stitch_params.json` (nominal, not measured
on swatches) or from the person's own gauge. Nobody has measured in this project

- how much a rib draws in,
- how much a hat stretches on a head,
- the height of a round of post stitches (it is counted as a plain round of the same stitch),
- how far a rolled edge rolls up.

The app says so in words and gives no figure for them.

## 1. Head sizes

| Size | Head the pattern is made for (cm) | Usual range (cm) | Length, crown to edge (cm) |
|---|---|---|---|
| Preemie | 28 | 23 to 30.5 | 11 |
| Newborn (0 to 3 months) | 36 | 33 to 38 | 14 |
| Baby (3 to 6 months) | 41 | 38 to 43 | 16 |
| Baby (6 to 12 months) | 45 | 42 to 46 | 17 |
| Toddler (1 to 3 years) | 48 | 45 to 50 | 18.5 |
| Child (3 to 10 years) | 51 | 48 to 53 | 20 |
| Teen, adult S | 54 | 52 to 55 | 21.5 |
| Adult M | 56 | 54 to 58 | 22.5 |
| Adult L | 59 | 57 to 60 | 23 |
| Adult XL | 62 | 60 to 64 | 24 |

These are our choice from the sources below, which do not agree with each other. The length is for a hat that
covers the ears, measured along the fabric.

Sources, all retrieved 2026-12-23 **through a web search that quoted the figures; the pages themselves were not
all opened**. Check at the source before quoting any of them as exact.

| Source | What it gives (head around, cm) |
|---|---|
| Craft Yarn Council, head circumference chart, craftyarncouncil.com (the site could not be opened from here) | preemie 23 to 30.5; baby 35.5 to 40.5; toddler 40.5 to 46; child 45.5 to 51; tween 51 to 56; woman 53 to 58.5; man 56 to 61 |
| Knit Picks, hat size guide, knitpicks.com/learning-center/hat-size-chart | head / height: preemie 23 / 9; newborn 36 / 15; 3 to 6 months 43 / 18; 1 to 3 years 48 / 20; 3 to 10 years 51 / 21.5; teen 53 / 25; woman 57 / 28; man 61 / 29. Heights include a brim that is turned up |
| Stitches 'n Scraps, hat size chart, stitchesnscraps.com/knit-and-crochet-hat-size-chart | hat lengths: newborn 15; baby 16.5; child 19.5; small adult 21.5; medium 22; large 22.5 |
| WHO growth standards, head circumference for age, girls, medians | 3 months 39.5; 6 months 42.2; 11 months 44.6; 2 years 47.2; 4 years 49.3; 5 years 49.9 |
| CDC growth charts, birth medians | 35.8 boys; 34.7 girls |
| Two studies of adults (dergipark.org.tr article 140133; PMC8544058) | men 55.9 and 56.6; women 54.6 and 54.2 on average |

Where they differ we follow the growth charts: a two-year-old's head is about 47 to 48 cm, more than the
Craft Yarn Council's toddler (40.5 to 46).

A measured head gets the length read between the sizes on either side.

## 2. Fit

Circumference of the band = head × (1 − ease).

| Fit | Pulled on (beanie, cap, slouchy) | Set on the head (bucket, sun hat) |
|---|---|---|
| Snug | 10 % smaller | 3 % smaller |
| Regular | 6 % smaller | the same |
| Slouchy, loose | 5 % smaller at the band | 3 % larger |

Published advice for knitted hats is about 5 cm or 9 to 12 % smaller than the head (Knit Picks, Woolly
Wormhead). Crochet is generally held to give less than knitting, so we start at 6 %. **This is a judgement, not a measurement**, and
one of the first things to check with a real hat. So are the words of the size check (`onHeads`: too tight, snug,
comfortable, loose, too loose).

A slouchy hat has about 20 % more stitches in the sides than in the band, and is 22 % longer. A bucket or sun hat
sits higher: 78 % of the length down to its brim.

## 3. Crown

- A flat circle grows by 2π × height / width stitches a round, at the person's own gauge: about 6 in sc, 8 in hdc
  and 12 in dc at our nominal sizes, but 7 or 13 at others. Nothing is fixed at 6, 8 or 12.
- One number of increases is kept in every round when it is within 5 % of that rate. A circle lies flat within
  10 % (`spec/flatness.md`). Otherwise the count follows the rate and the increases vary by one.
- **Round**: the increases are moved in every round, so no corners form. **Star**: they stand in straight lines.
  **Spiral**: each line moves one stitch on in every round.
- For hats that are pulled on, the last fifth of the stitches goes in with a plain round between, so the crown
  turns down softly. A bucket or sun hat has a flat top and turns down at once.

## 4. Sides, ribs and textures

- The stitch count is the nearest one that the rib and every texture divide. A count that also keeps the crown's
  rounds alike is preferred when it costs less than about 1.5 % of the size.
- More than 4 % off: the app says so. More than 10 %: it refuses, and says what to change.
- Texture gives way before length: on a short hat a band loses rows, then is left out, and the app says so.
- Hats with textures, ribs or colour changes are worked in joined rounds, always with the right side facing.
  Post stitches therefore stay in their columns. The chain at the start is never a stitch, and the first stitch goes
  into the stitch of the join.
- Bobbles worked with the right side facing tend to pop to the back. The pattern says to push them out.

## 5. Brims

| Brim | Rounds worked | Part of the length |
|---|---|---|
| Plain | none; hdc and dc hats get 2 rounds of sc | all |
| Rib | front and back post dc, 1 and 1 or 2 and 2 | all |
| Folded rib | twice the depth that shows | half |
| Rolled | three times the depth that shows (an estimate) | a third |
| Bucket | grows at 0.68 of the flat rate: slopes down | not counted |
| Sun | grows at 0.92 of the flat rate: nearly flat | not counted |

Where a brim round's increases do not come out in even groups, the few stitches left over stand together, so that each
round reads as one repeat.

On an sc hat one round of dc comes before the rib, because sc posts are too short to work round.

## 6. Babies

Every hat for a head under 46.5 cm carries one line: no ties, cords, buttons or pompoms that can come off, and take
the hat off for sleep. The second half follows the safe-sleep advice of the American Academy of Pediatrics
(healthychildren.org, "A Parent's Guide to Safe Sleep", retrieved 2026-12-23): no hat on a sleeping baby
indoors. The first half is common sense about small parts; no source was looked up for it.
