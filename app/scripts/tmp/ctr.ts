import { readFileSync } from 'node:fs';
import { compilePattern } from '../../src/core/notation/index';
import { buildSteps } from '../../src/core/counter';
const p = compilePattern(readFileSync(process.argv[2], 'utf8')).pattern!;
const L = buildSteps(p, { granularity: 'group' });
for (const ps of L.pieces!) console.log(ps.header, '|', ps.sameAsText ?? '', ps.joinSteps.length);
const P = L.pieces![3];
for (let k = P.firstStep; k <= P.lastStep; k++) { const s = L.steps[k]; if (s.round === p.graph.pieces![3].lastRound) console.log(k, s.text, s.join ?? ''); }
