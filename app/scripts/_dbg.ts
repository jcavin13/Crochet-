import { readFileSync } from 'node:fs';
import { compilePattern } from '../src/core/notation/index';
const root = new URL('../../', import.meta.url).pathname;
const pat = compilePattern(readFileSync(root + 'data/corpus/' + process.argv[2] + '.cro', 'utf8')).pattern!;
const g = pat.graph;
for (const sp of g.spaces) if (sp.round === +process.argv[3]) console.log(JSON.stringify(sp));
for (const nd of g.nodes) if (nd.round === +process.argv[3]) console.log(nd.id, nd.type, JSON.stringify(nd.into), nd.role ?? '');
