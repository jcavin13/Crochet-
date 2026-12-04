import { compilePattern, print, parse } from '../src/core/notation';
import { colorRuns, colorOf } from '../src/core/graph';
const t = `title: t
colors: A Oatmeal #e9dfcc; B Sage #a3b18a; C Clay #c97b5a
shape: square

Rnd 1 (A): mr, 8 sc in ring, join. (8)
Rnd 2 in B: ch 1, *sc in next st, 3 sc in next st* x4, join. (16)
Rnds 3-4 (C): ch 1, sc in next st, *3 sc in next st, sc in next 3 sts* x3, 3 sc in next st, sc in next st, change to A, sc in next st, join.
`;
const r = compilePattern(t);
console.log(r.diagnostics, r.pattern?.meta, r.pattern?.graph.shape);
console.log(colorRuns(r.pattern!.graph));
console.log(print(parse(t).ast));
const t2 = t.replace('change to A', 'change to Z').replace('Rnd 2 in B', 'Rnd 2 in Q');
console.log(compilePattern(t2).diagnostics);
