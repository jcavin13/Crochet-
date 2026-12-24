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
| Craft Yarn Council, head circumference chart, craftyarncouncil.com. **Not checked at the source**: the site could not be opened from here, so these are the figures as a web search quoted them | preemie 23 to 30.5; baby 35.5 to 40.5; toddler 40.5 to 46; child 45.5 to 51; tween 51 to 56; woman 53 to 58.5; man 56 to 61 |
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
  10 % (`spec/flatness.md`). The crown of a hat that is pulled on may stay up to 9.5 % under the rate, because it
  becomes a dome anyway. Otherwise the count follows the rate and the increases vary by one.
- **Round**: the increases are moved in every round, so no corners form. **Star**: they stand in straight lines.
  **Spiral**: each line moves one stitch on in every round.
- For hats that are pulled on, the last fifth of the stitches goes in with a plain round between, so the crown
  turns down softly. A bucket or sun hat has a flat top and turns down at once.

## 4. Sides, ribs and textures

- The stitch count is one that the rib and every texture divide. Among those, a **tidy** count wins over a nearer
  one when it costs no more than 3 % of the size: one that keeps the rounds of the crown alike and lets those of a
  brim come out even. So an adult M bucket hat has 84 stitches (2.5 % under), not 86.
- More than 4 % off, around or along: the app says so. More than 10 % around: it refuses, and says what to change.
- Texture gives way before length: on a short hat a band loses rows, then is left out, and the app says so.
- Hats with textures, ribs or colour changes are worked in joined rounds, always with the right side facing.
  Post stitches therefore stay in their columns. The chain at the start is never a stitch, and the first stitch goes
  into the stitch of the join.
- Posts are worked in hdc, also on a dc hat: dc posts stand open, and gaps then hide the texture.
- Textures offered, each looked at close up in the app's yarn view: **bobbles** and **puffs**, a dot in every
  third or fourth stitch or "close together" in every second or third, with every other row between the dots of the
  one before; **raised lines**, one front post in three to five stitches; a **ribbed band**; and **basket weave** in
  blocks of 4 to 6 stitches. Left out because they cannot be read at the size of a hat: basket weave in blocks of 2 or
  3, textures of dc posts, and dots more than 4 stitches apart.
- Bobbles worked with the right side facing tend to pop to the back. The pattern says to push them out.

## 5. Brims

| Brim | Rounds worked | Part of the length |
|---|---|---|
| Plain | none; hdc and dc hats get 2 rounds of sc | all |
| Rib | front and back post hdc (dc on a dc hat), 1 and 1 or 2 and 2 | all |
| Folded rib | twice the depth that shows | half |
| Rolled | three times the depth that shows (an estimate) | a third |
| Bucket | grows at 0.68 of the flat rate: slopes down | not counted |
| Sun | grows at 0.92 of the flat rate: nearly flat | not counted |

A bucket or sun brim adds the same number of stitches as a round of the crown, with a plain round wherever it runs
ahead of its slope, so its rounds come out even too. Where no such count is near enough, the few stitches left over
stand together, so that each round still reads as one repeat.

On an sc hat one round of hdc comes before the rib, because sc posts are too short to work round.

## 6. Earflaps

On a plain edge or a single rib. Two flaps, each its own piece, worked into the last round of the hat in turned rows and
with a round end. The round starts at the centre back, so both lie alike.

**Measured by others** (figures as web searches quoted them on 2026-12-23; the pages could not be opened from here):

| What | Men | Women | Source |
|---|---|---|---|
| Head around | 57.6 cm | 55.5 cm | ISO/TS 16976-2, the survey of respirator users of Zhuang and Bradtmiller (2005); 2543 men, 1454 women |
| Ear hole to ear hole over the brow | 30.4 cm | 28.7 cm | the same |
| Ear hole to ear hole over the top | 35.1 cm | 33.9 cm | the same |
| Ear, width | 3.5 cm | 3.4 cm | Anthropometric Study of Human Ear (ResearchGate 355175057) |
| Ear, length: at birth, at 20 | 5.2, 6.5 cm | 5.2, 6.1 cm | Berlin study of 1448 ears (PubMed 18196763) |

**Worked out from them.** 52 to 53 % of the head lies in front of the ear holes. So, going round from the centre back, the
ear hole is at 0.24 of the head and the back of the ear at 0.18. The ear hole is 17 to 17.5 cm below the crown.

**Our judgement**

- The middle of a flap is at 0.21, the middle of the ear. A flap is 18 % of the hat wide and as deep as 17 % of the
  head: 9.1 by 9.3 cm for an adult M. That leaves about 24 % free at the back and 40 % at the front. Sliders: width 75 to
  125 % and depth 60 to 150 % of that; the narrowest still covers the ear.
- Straight at first, then a round end: half a circle as wide as the flap (owner, 2026-12-24; before, it drew in evenly to a
  blunt tip). One stitch fewer at both ends of a row at first, two in the last rows. Adult M: 14 stitches for 8 rows, then
  12, 10 and 6.
- The hat itself is 15 % of the ear-covering length shorter (adult M: 19.1 instead of 22.5 cm). It then ends 1.5 to 2 cm
  below the ear hole and above the lobe, with the flap over the rest.
- **Children: the same shares.** No figures for where a child's ears lie were found. A child's ear is wide for its head
  (at one year already about 94 % of its grown width, in a North American study), and the flap still covers it.
- hdc rows on hdc and dc hats, because rows of dc stand open; sc rows on sc hats.

**Ties** are 28 cm long (a judgement), off by default, and only for heads from "Teen, adult S" (54 cm) up; a measured
head goes by its measure. For every smaller head there is no choice, no line in the pattern, and a stored design loses
them. Why: cords at the neck can strangle a child. The United States treat drawstrings at the hood and neck of children's
outerwear, sizes 2T to 12, as a substantial hazard (16 CFR part 1120, Consumer Product Safety Commission: 26 deaths from
1985 to 2019). EN 14682 allows no cords there on clothes for children under 7 and limits them up to 14. Neither text
could be opened here, and whether EN 14682 names the ties of a hat was not confirmed; we keep to its ages. A head of
54 cm can also be a child's of ten or twelve, so page and pattern say "14 and over only".

## 7. Yarns

The app's own stitch sizes for fingering, DK and worsted, and two thicker yarns scaled from worsted to a typical
11 sc (bulky, 6.5 mm hook) and 7.5 sc (super bulky, 9 mm hook) in 10 cm. All five are estimates, marked so on the
page until the person enters a gauge. A gauge holds for the yarn and the stitch it was measured in, and is used for
nothing else. Crochet cotton no. 10 is not offered.

## 8. Surprise me

`core/hat/generate.ts`, version 2: the hats of version 1, about one in eight of them with earflaps (never with ties).
`randomHat(seed, keep, 1)` still gives version 1. A seed gives a style, a palette of three colours and one idea for the sides;
drafts with a fault are drawn again: more than 3 % off in size, any warning, one colour with little texture,
neighbouring colours that are hard to tell apart, a texture cut by a stripe, basket weave or raised lines in dark yarn,
a single round of colour hidden by the posts after it, too many colour changes. It draws adult
sizes unless the person has chosen another, and keeps the head, yarn and gauge that the person has entered. Same
seed and same choices give the same text (golden hashes in `generate.test.ts`); a change to that needs version 3.

## 9. Babies

Every hat for a head under 46.5 cm carries one line: no ties, cords, buttons or pompoms that can come off, and take
the hat off for sleep. The second half follows the safe-sleep advice of the American Academy of Pediatrics
(healthychildren.org, "A Parent's Guide to Safe Sleep", retrieved 2026-12-23): no hat on a sleeping baby
indoors. The first half is common sense about small parts; no source was looked up for it.
