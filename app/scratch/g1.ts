import { compilePattern } from '../src/core/notation';
import { analyzeFlatness } from '../src/core/flatness';
import { detectPolygon, shapeVerdict, guidedPolygon } from '../src/core/flatness/corners';
import { paramsFor } from '../src/core/params';
const cases: Record<string, string> = {
  twoRoundSquare: `Rnd 1: mr, ch 1, 8 sc in ring, join. (8)
Rnd 2: ch 1, *sc in next st, 3 sc in next st* x4, join. (16)`,
  granny3: `Rnd 1: ch 4, join to form ring, ch 3 (counts as dc), 2 dc in ring, ch 2, *3 dc in ring, ch 2* x3, join. (12)
Rnd 2: sl st in next 2 sts, sl st in next ch-2 sp, ch 3 (counts as dc), (2 dc, ch 2, 3 dc) in same sp, ch 1, *(3 dc, ch 2, 3 dc) in next ch-2 sp, ch 1* x3, join. (24)
Rnd 3: sl st in next 2 sts, sl st in next ch-2 sp, ch 3 (counts as dc), (2 dc, ch 2, 3 dc) in same sp, ch 1, 3 dc in next ch-1 sp, ch 1, *(3 dc, ch 2, 3 dc) in next ch-2 sp, ch 1, 3 dc in next ch-1 sp, ch 1* x3, join. (36)`,
  mitred2sc: `Rnd 1: mr, ch 1, 8 sc in ring, join. (8)
Rnd 2: ch 1, (sc in next st, 3 sc in next st) x4, join. (16)
Rnd 3: ch 1, sc in next 2 sts, (2 sc in next st, sc in next 3 sts) x3, 2 sc in next st, sc in next st, join. (20)
Rnd 4: ch 1, sc in next 2 sts, (3 sc in next st, sc in next 4 sts) x3, 3 sc in next st, sc in next 2 sts, join. (28)
Rnd 5: ch 1, sc in next 3 sts, (2 sc in next st, sc in next 6 sts) x3, 2 sc in next st, sc in next 3 sts, join. (32)`,
  vstitch: `Rnd 1: mr, ch 3 (counts as dc), 15 dc in ring, join. (16)
Rnd 2: ch 3 (counts as dc), (dc, ch 2, 2 dc) in same st, *dc in next 3 sts, (2 dc, ch 2, 2 dc) in next st* x3, dc in next 3 sts, join. (28)
Rnd 3: sl st in next st, sl st in next ch-2 sp, ch 3 (counts as dc), (dc, ch 2, 2 dc) in same sp, *sk next st, (dc, ch 1, dc) in next st, sk next st, (dc, ch 1, dc) in next st, sk next st, (dc, ch 1, dc) in next st, sk next st, (2 dc, ch 2, 2 dc) in next ch-2 sp* x3, sk next st, (dc, ch 1, dc) in next st, sk next st, (dc, ch 1, dc) in next st, sk next st, join.`,
  hexTch: `Rnd 1: ch 6, join to form ring, ch 3 (counts as dc), dc in ring, ch 2, *2 dc in ring, ch 2* x5, join. (12)
Rnd 2: sl st in next st, sl st in next ch-2 sp, ch 5 (counts as dc, ch 2), dc in same sp, *ch 1, (dc, ch 2, dc) in next ch-2 sp* x5, ch 1, join. (12)
Rnd 3: sl st in next ch-2 sp, ch 5 (counts as dc, ch 2), dc in same sp, *2 dc in next ch-1 sp, (dc, ch 2, dc) in next ch-2 sp* x5, 2 dc in next ch-1 sp, join. (24)`,
};
for (const [name, body] of Object.entries(cases)) {
  for (const sh of ['', 'shape: square\n', 'shape: hexagon\n']) {
    const r = compilePattern(`title: ${name}\n${sh}\n${body}\n`);
    if (!r.pattern) { console.log(name, sh, r.diagnostics.map(d => d.message)); continue; }
    const g = r.pattern.graph;
    const p = detectPolygon(g);
    const f = analyzeFlatness(g, paramsFor(r.pattern));
    const v = shapeVerdict(g);
    console.log(name, JSON.stringify(sh.trim()), p ? `${p.n}@${p.from} [${[...p.groups.keys()]}]` : null, JSON.stringify(v), f.rounds.map(x => `${x.class}/${x.shape}`).join(' '), r.diagnostics.filter(d=>d.severity!=='info').map(d=>d.code).join(','));
  }
}
