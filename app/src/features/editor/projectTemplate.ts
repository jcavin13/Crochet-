// "Motif blanket (2 × 2, join as you go)" — the editor's template for a multi-piece pattern (spec/project.md).
export const MOTIF_BLANKET_TEMPLATE = {
  id: 'motif-blanket-2x2',
  title: 'Motif blanket (2 × 2, join as you go)',
  description: 'Four granny squares joined as you go on their last round, with a border round the whole piece.',
  text: `title: Motif blanket (2 x 2, join as you go)
terms: US
yarn: worsted-4
hook: 5.0mm
params: worsted-4_5.0mm
colors: A Cream #f2ead8; B Sage #a3b18a; C Clay #c97b5a
join: as you go
notation: 2

# One definition; "assembly:" makes 4 copies and joins each new square to the finished ones.
piece Square:
shape: square
Rnd 1 (A): ch 4, join to form ring, ch 3 (counts as dc), 2 dc in ring, ch 2, *3 dc in ring, ch 2* x3, join. (12 dc, 4 ch-2 sps)
Rnd 2 (B): sl st in same st, sl st in next st, sl st in next ch-2 sp, ch 3 (counts as dc), (2 dc, ch 2, 3 dc) in same sp, ch 1, *(3 dc, ch 2, 3 dc) in next ch-2 sp, ch 1* x3, join. (24 dc, 4 ch-2 sps, 4 ch-1 sps)
Rnd 3 (A): sl st in same st, sl st in next st, sl st in next ch-2 sp, ch 3 (counts as dc), (2 dc, ch 2, 3 dc) in same sp, ch 1, 3 dc in next ch-1 sp, ch 1, *(3 dc, ch 2, 3 dc) in next ch-2 sp, ch 1, 3 dc in next ch-1 sp, ch 1* x3, join. Fasten off. (36 dc, 4 ch-2 sps, 8 ch-1 sps)

assembly: grid 2 x 2 of Square, joined as you go.

border (C):
Rnd 1: *3 sc in corner, sc in each st and sp across to corner* x4, join. (112)
Rnd 2: ch 1, sc in same st, *3 sc in corner, sc in each st across to corner* x4, join. Fasten off. (120)
`,
};
