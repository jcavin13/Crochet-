import { compilePattern } from '../src/core/notation';
const show = (t: string) => { const r = compilePattern(t); console.log(r.diagnostics.map(d=>d.code+' '+d.message)); if (r.pattern) { const g = r.pattern.graph; const R = g.rounds[g.rounds.length-1]; console.log(g.nodes.slice(R.first, R.last+1).map(n=>`${n.id}:${n.type}>${JSON.stringify(n.into)}`).join(' ')); console.log(JSON.stringify(g.spaces.filter(s=>s.round===R.index-1))); } };
const base = `Rnd 1: mr, ch 3 (counts as dc), ch 1, dc in ring, ch 3, dc in ring, ch 1, dc in ring, ch 3, join. (4)\n`;
show(base + `Rnd 2: sc in each of next 2 ch-1 sps, join.`);
show(base + `Rnd 2: sc in next ch-1 sp, sc in next ch-1 sp, join.`);
show(base + `Rnd 2: sc in next 2 ch-1 sps, join.`);
show(base + `Rnd 2: 2 sc in each of next 2 ch-1 sps, join.`);
show(base + `Rnd 2: sc in next ch-3 sp, sc in each of next 2 ch-1 sps, join.`);
