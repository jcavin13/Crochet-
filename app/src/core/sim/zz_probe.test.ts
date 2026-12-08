import { readFileSync } from 'node:fs';
import { it } from 'vitest';
import { compilePattern } from '../notation';
import { paramsFor, simConfig } from '../params';
import { buildNetwork } from './network';
import { blockFlat } from './blockflat';
const H = 'params: worsted-4_5.0mm\n\n';
const P: Record<string, string> = {
  solid: H + 'Rnd 1: mr, 6 sc in ring, join. (6)\nRnd 2: 2 sc in each st around, join. (12)\nRnd 3: *sc, 2 sc in next st* x6, join. (18)\nRnd 4: *2 sc, 2 sc in next st* x6, join. (24)\n',
  solid2: H + 'Rnd 1: mr, 6 sc in ring, join. (6)\nRnd 2: 2 sc in each st around, join. (12)\nRnd 3: *sc, 2 sc in next st* x6, join. (18)\nRnd 4: *2 sc, 2 sc in next st* x6, join. (24)\nRnd 5: 2 sc in each st around, join. (48)\nRnd 6: *3 sc, 2 sc in next st* x12, join. (60)\n',
  lace: H + 'Rnd 1: mr, ch 4 (counts as dc and ch 1), *dc in ring, ch 1* x11, join. (12)\nRnd 2: sl st in next ch-1 sp, ch 4 (counts as dc and ch 1), dc in same sp, ch 1, *(dc, ch 1, dc, ch 1) in next ch-1 sp* x11, join. (24)\n',
  lace2: H + 'Rnd 1: mr, ch 4 (counts as dc and ch 1), *dc in ring, ch 1* x11, join. (12)\nRnd 2: sl st in next ch-1 sp, ch 4 (counts as dc and ch 1), (dc, ch 1, dc, ch 1, dc, ch 1) in same sp, *(dc, ch 1, dc, ch 1, dc, ch 1, dc, ch 1) in next ch-1 sp* x11, join. (48)\n',
  ring: H + 'Rnd 1: ch 6, join to form ring, 12 sc in ring, join. (12)\nRnd 2: 2 sc in each st around, join. (24)\n',
  ring2: H + 'Rnd 1: ch 6, join to form ring, 24 sc in ring, join. (24)\nRnd 2: 2 sc in each st around, join. (48)\n',
};
it('probe', () => {
  for (const [k, t] of Object.entries(P)) {
    const c = compilePattern(t);
    if (!c.pattern) { console.log(k, 'ERR', JSON.stringify(c).slice(0, 400)); continue; }
    const nt = buildNetwork(c.pattern, paramsFor(c.pattern), simConfig);
    try {
      const b = blockFlat(nt);
      console.log(k, b.verdict, '|', b.message, '| needed', b.needed.toFixed(3), 'nat', b.natural.toFixed(3), 's', b.s, JSON.stringify(b.rounds.map((r) => [r.round, r.course?.toFixed(3), r.bars?.toFixed(3), r.loops?.toFixed(3), r.judged])));
    } catch (e) { console.log(k, 'THROW', String(e)); }
  }
  const p = compilePattern(readFileSync(new URL('../../../../data/corpus/vintage-white-cosy-rosette-8.cro', import.meta.url).pathname, 'utf8')).pattern!;
  const nt = buildNetwork(p, paramsFor(p), simConfig);
  const b = blockFlat(nt);
  console.log('rosette', b.verdict, b.message, JSON.stringify(b.rounds.map((r) => [r.round, r.course?.toFixed(3), r.bars?.toFixed(3), r.loops?.toFixed(3), r.judged])));
});
