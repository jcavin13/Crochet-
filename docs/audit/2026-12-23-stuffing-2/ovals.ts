// Pieces worked round both sides of a foundation chain, written for this audit.
const HEAD = 'title: oval\nterms: US\nyarn: medium-4\nhook: 5.0mm\nnotation: 2\n\n';
const OVAL = `Foundation: ch 9.
Rnd 1: sc in 2nd ch from hook, sc in next 6 chs, 3 sc in next ch, working along the other side of the chain, sc in next 6 chs, 2 sc in next ch. (18)
Rnd 2: 2 sc in next st, sc in next 6 sts, 2 sc in each of next 3 sts, sc in next 6 sts, 2 sc in each of next 2 sts. (24)
Rnd 3: *sc, inc* x1, sc in next 6 sts, *sc, inc* x3, sc in next 6 sts, *sc, inc* x2. (30)
`;
export const OVALS = [
  { name: 'muzzle (open, sewn on)', text: `${HEAD}${OVAL}Rnds 4-6: sc in each st around. (30)\nRnd 7: sc in each st around, fasten off. (30)\n` },
  { name: 'oval cushion', text: `${HEAD}${OVAL}Rnds 4-9: sc in each st around. (30)\nRnd 10: *3 sc, dec* x6. (24)\nRnd 11: *2 sc, dec* x6. (18)\nRnd 12: *sc, dec* x6. (12)\nRnd 13: dec x6, fasten off. (6)\n` },
  { name: 'foot and leg', text: `${HEAD}${OVAL}Rnds 4-6: sc in each st around. (30)\nRnd 7: sc in next 9 sts, dec x6, sc in next 9 sts. (24)\nRnd 8: sc in next 8 sts, dec x4, sc in next 8 sts. (20)\nRnds 9-16: sc in each st around. (20)\nRnd 17: *3 sc, dec* x4. (16)\nRnd 18: *2 sc, dec* x4. (12)\nRnd 19: dec x6, fasten off. (6)\n` },
];
