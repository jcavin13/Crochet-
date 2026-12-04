import { readFileSync } from 'node:fs';
import { compilePattern } from '../../src/core/notation/index';
const a = compilePattern(readFileSync(process.argv[2], 'utf8')).pattern!.graph;
const b = compilePattern(readFileSync(process.argv[3], 'utf8')).pattern!.graph;
const strip = (g: any) => JSON.stringify({ n: g.nodes, s: g.spaces, r: g.rounds }, (k, v) => (k === 'src' ? undefined : v));
console.log(strip(a) === strip(b) ? 'SAME' : 'DIFF');
const na = a.nodes, nb = b.nodes;
for (let i = 0; i < Math.max(na.length, nb.length); i++) { const x = JSON.stringify({ ...na[i], src: 0 }), y = JSON.stringify({ ...nb[i], src: 0 }); if (x !== y) { console.log(i, x, '\n ', y); break; } }
