import { readFileSync } from 'node:fs';
import { compilePattern } from '../src/core/notation/index';
import { blockFlat, buildNetwork } from '../src/core/sim/index';
import { paramsFor, simConfig } from '../src/core/params/index';
const root = new URL('../../', import.meta.url).pathname;
for (const v of (process.env.VARIANTS ?? 'base').split(',')) {
  (globalThis as any).FANBUMP = v.includes('bump'); (globalThis as any).NORAY = v.includes('noray');
  for (const f of process.argv.slice(2)) {
    const path = f.includes('/') ? root + f : root + 'data/corpus/' + f + '.cro';
    const pat = path.endsWith('.cro') ? compilePattern(readFileSync(path, 'utf8')).pattern! : JSON.parse(readFileSync(path, 'utf8'));
    const net = buildNetwork(pat, paramsFor(pat), simConfig);
    const b = blockFlat(net, { config: simConfig });
    console.log(v, f, b.verdict, 'need', (b.needed*100).toFixed(0), 's', b.s?.toFixed(3), b.rounds.map((r) => `${net.graph.rounds[r.round].label.replace('Rnd ','')}:${r.course===null?'-':(r.course*100).toFixed(0)}/${[...b.crossings].find(([q])=>q===r.round)?.[1][0] ?? 0}`).join(' '));
  }
}
