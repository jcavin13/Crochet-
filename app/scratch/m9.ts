import { compilePattern } from '../src/core/notation';
const show = (t: string) => { const r = compilePattern(t); console.log(r.diagnostics.map(d=>d.code+' '+d.message)); if (r.pattern) { const g = r.pattern.graph; const R = g.rounds[g.rounds.length-1]; console.log(g.nodes.slice(R.first, R.last+1).map(n=>`${n.id}:${n.type}${n.role?'/'+n.role:''}${n.countsAs?'='+n.countsAs:''}>${JSON.stringify(n.into)}`).join(' ')); console.log(g.spaces.filter(s=>s.round===R.index)); } };
show(`Rnd 1: ch 4, join to form ring, ch 3 (counts as dc), 2 dc in ring, ch 2, *3 dc in ring, ch 2* x3, join. (12)
Rnd 2: sl st in next 2 sts, sl st in next ch-2 sp, ch 3 (counts as dc), ch 1, dc in same sp, ch 1, *(dc, ch 1, dc) in next ch-2 sp, ch 1* x3, join.`);
show(`Rnd 1: mr, ch 3 (counts as dc), ch 1, *dc in ring, ch 1* x7, join.`);
