import { compilePattern } from '../../../app/src/core/notation';
// An original design made for this test: six-pointed star, mesh, twelve shells; two halves joined at the widest round.
const half = `Rnd 1 (A): mr, ch 3 (counts as dc), 11 dc in ring, join. (12)
Rnd 2: ch 3 (counts as dc), dc in same st, 2 dc in each of next 11 sts, join. (24)
Rnd 3: ch 1, sc in same st, *ch 5, sk 1, sc in next st* x11, ch 5, sk 1, join.
Rnd 4: sl st in next ch-5 sp, ch 3 (counts as dc), 2 dc in same sp, ch 2, 3 dc in same sp, ch 2, sc in next ch-5 sp, ch 2, *(3 dc, ch 2, 3 dc) in next ch-5 sp, ch 2, sc in next ch-5 sp, ch 2* x5, join.
Rnd 5: sl st in next 2 sts, sl st in next ch-2 sp, ch 1, sc in same sp, ch 7, sk next ch-2 sp, sc in next sc, ch 7, sk next ch-2 sp, *sc in next ch-2 sp, ch 7, sk next ch-2 sp, sc in next sc, ch 7, sk next ch-2 sp* x5, join.
Rnd 6: sl st in next ch-7 sp, ch 3 (counts as dc), dc in same sp, ch 2, 2 dc in same sp, ch 1, *(2 dc, ch 2, 2 dc) in next ch-7 sp, ch 1* x11, join.
Rnd 7: sl st in next st, sl st in next ch-2 sp, ch 1, sc in same sp, ch 9, sk next ch-1 sp, *sc in next ch-2 sp, ch 9, sk next ch-1 sp* x11, join.
Rnd 8: sl st in next ch-9 sp, ch 3 (counts as dc), 2 dc in same sp, ch 2, 3 dc in same sp, ch 1, *(3 dc, ch 2, 3 dc) in next ch-9 sp, ch 1* x11, join.
Rnd 9: sl st in next 2 sts, sl st in next ch-2 sp, ch 1, sc in same sp, ch 5, sc in next ch-1 sp, ch 5, *sc in next ch-2 sp, ch 5, sc in next ch-1 sp, ch 5* x11, join.
Rnd 10: sl st in next ch-5 sp, ch 1, sc in same sp, ch 6, *sc in next ch-5 sp, ch 6* x23, join.
`;
export const TEXT = `title: Star and mesh ball (try-out)
terms: US
notation: 2
yarn: thread-10
hook: 1.5mm
params: thread-10_1.5mm
colors: A White #f4f1ea
source: original
license: CC0-1.0

piece First half:
${half}Rnd 11: sl st in next ch-6 sp, ch 1, sc in same sp, ch 7, *sc in next ch-6 sp, ch 7* x23, join, fasten off.

piece Second half:
${half}Rnd 11: sl st in next ch-6 sp, ch 1, sc in same sp, ch 3, sl st in next ch-7 sp of Rnd 11 of First half, ch 3, *sc in next ch-6 sp, ch 3, sl st in next ch-7 sp of Rnd 11 of First half, ch 3* x23, join, fasten off.

make First half: First half.
make Second half: Second half.
`;
if (typeof process !== 'undefined' && process.argv?.[2] === 'check') {
  const c = compilePattern(TEXT);
  for (const d of c.diagnostics) console.log(d.severity, d.code, d.piece ?? '', d.round ?? '', d.message.slice(0, 220));
  const g = c.pattern?.graph; if (g) { console.log(g.nodes.length, 'stitches'); for (const r of g.rounds) console.log(r.piece, r.label, r.stitchCount, g.spaces.filter((s) => s.round === g.rounds.indexOf(r)).length); }
}
