import { compilePattern } from '../src/core/notation';
const show = (t: string) => { const r = compilePattern(t); console.log(r.diagnostics.map(d=>d.code+' '+d.message)); if (r.pattern) { const g = r.pattern.graph; const R = g.rounds[g.rounds.length-1]; console.log(g.nodes.slice(R.first, R.last+1).map(n=>`${n.id}:${n.type}${n.role?'/'+n.role:''}${n.countsAs?'='+n.countsAs:''}>${JSON.stringify(n.into)}`).join(' ')); console.log(JSON.stringify(g.spaces.filter(s=>s.round===R.index))); } };
show(`Rnd 1: mr, 8 sc in ring, join. (8)
Rnd 2: ch 3 (counts as dc), ch 2, dc in same st, *(dc, ch 2, dc) in next st* x7, join.`);
show(`Rnd 1: mr, 8 sc in ring, join. (8)
Rnd 2: ch 3 (counts as dc), ch 2, dc in same st, ch 1, *(dc, ch 2, dc) in next st, ch 1* x7, join.`);
show(`Row 1: ch 5, sc in 2nd ch from hook, sc in each ch across. (4)
Row 2: ch 3 (counts as dc), ch 1, sk next st, dc in next st, ch 1, dc in next st. (3)`);
