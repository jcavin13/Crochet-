// Three texts to try the page with, written for it in the loose ways patterns are written.
export interface PasteExample { id: string; label: string; what: string; text: string }

export const PASTE_EXAMPLES: PasteExample[] = [
  {
    id: 'coaster', label: 'A chatty coaster', what: 'with a story and a materials list',
    text: `Rainy Afternoon Coaster

This is the first thing I ever made up myself, and I still make one whenever it rains!

You will need
- a little worsted cotton
- 5 mm hook, scissors, a yarn needle

Round 1: Make a magic ring. Ch 3 (counts as dc here and throughout), 11 dc into the ring. Sl st to the top of the ch-3. (12 dc)
Round 2: Ch 3, dc in the same st, 2 dc in each st around, join with a sl st. [24]
Round 3: Ch 3, 2 dc in next st, *dc in next st, 2 dc in next st; repeat from * 11 times, join. - 36 sts
Round 4: Ch 1, sc in the same st, ch 3, skip 1 st, *sc in next st, ch 3, sk 1 st; rep from * around, sl st to first sc.
Fasten off and weave in your ends. Put the kettle on.`,
  },
  {
    id: 'ball', label: 'A bird copied from a PDF', what: 'broken lines, page numbers, two parts',
    text: `ROUND  LITTLE  BIRD                                  Page 1 of 2

BODY (blue)
Rnd 1:  6 sc in a magic ring                              (6)
Rnd 2:  inc in each st around                             (12)
Rnd 3:  [1 sc, inc] x 6                                    (18)
Rnd 4:  [2 sc, inc] x 6                                    (24)
Rnds 5–8:  sc in each st around                           (24)
Put the eyes between rounds 6 and 7, five stitches
apart.
Rnd 9:  [2 sc, invisible decrease] repeat
6 times                                                   (18)

                                                     Page 2 of 2
Rnd 10:  [1 sc, dec] x 6                                  (12)
Stuff firmly.
Rnd 11:  dec around                                       (6)
Fasten off, leaving a tail.

WINGS (make 2, yellow)
Rnd 1:  5 sc in a magic ring                              (5)
Rnd 2:  inc in each st around                             (10)
Fold flat and sew to the sides of the body.`,
  },
  {
    id: 'scarf', label: 'A scarf in UK terms', what: 'that does not say how many rows',
    text: `Evening scarf

Aran yarn, 5 mm hook.

28 ch.
Row 1: 1 tr into 4th ch from hook, 1 tr into each ch to end, turn.
Row 2: 3 ch, miss first st, 1 tr into each st to end, working the last tr into top of the turning ch, turn.
Rep Row 2 until the scarf measures 150 cm.
Border: 1 ch, 1 dc into each st along the top only. Fasten off.`,
  },
];
