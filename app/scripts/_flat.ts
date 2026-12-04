import { readFileSync } from 'node:fs';
import { compilePattern } from '../src/core/notation/index';
import { analyzeFlatness } from '../src/core/flatness';
import { paramsFor } from '../src/core/params/index';
const root = new URL('../../', import.meta.url).pathname;
const pat = compilePattern(readFileSync(root + 'data/corpus/' + process.argv[2] + '.cro', 'utf8')).pattern!;
const a: any = analyzeFlatness((pat as any).graph, paramsFor(pat) as any);
for (const r of a.rounds) console.log(JSON.stringify(Object.fromEntries(Object.entries(r).filter(([k, v]) => typeof v !== 'object'))));
