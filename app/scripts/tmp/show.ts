import { readFileSync } from 'node:fs';
import { compilePattern } from '../../src/core/notation/index';
import { describeNode } from '../../src/core/graph/queries';
import { describeJoin, sidesOf } from '../../src/core/project/index';
const r = compilePattern(readFileSync(process.argv[2], 'utf8'));
const g = r.pattern!.graph;
const pid = +process.argv[3];
const P = g.pieces![pid];
const R = g.rounds[P.lastRound];
const out: string[] = [];
for (let i = R.first; i <= R.last; i++) { const j = describeJoin(g, i); out.push(j ? `[${j}]` : describeNode(g, i).replace(/ \(.*/, '')); }
console.log(out.join(' | '));
const S = sidesOf(g, pid);
console.log(S.shape, S.n, S.sides.map((s) => `${s.index}:${s.entries.length}/${s.interiorSpaces}sp`).join(' '));
