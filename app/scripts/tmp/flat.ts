import { readFileSync } from 'node:fs';
import { compilePattern } from '../../src/core/notation/index';
import { analyzeFlatness } from '../../src/core/flatness';
import { paramsFor } from '../../src/core/params';
const p = compilePattern(readFileSync(process.argv[2], 'utf8')).pattern!;
const r = analyzeFlatness(p.graph, paramsFor(p));
console.log(r.rounds.map((x) => `${x.label}:${x.class}`).join(' '));
for (const j of r.joinFit ?? []) console.log(j.verdict, j.message);
if (r.border) { for (const x of r.border.runs) console.log(x.message); for (const c of r.border.corners) console.log(c.message); }
