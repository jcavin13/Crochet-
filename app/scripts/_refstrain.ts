import { readFileSync } from 'node:fs';
import { compilePattern } from '../src/core/notation/index';
import { buildNetwork } from '../src/core/sim/index';
import { paramsFor, simConfig } from '../src/core/params/index';
import { referenceEmbedding } from '../src/core/sim/embedding';
import { roundStrains } from '../src/core/sim/blockflat';
const root = new URL('../../', import.meta.url).pathname;
(globalThis as any).FANBUMP = !process.env.NOBUMP; (globalThis as any).NORAY = !!process.env.NORAY;
for (const f of process.argv.slice(2)) {
  const path = f.includes('/') ? root + f : root + 'data/corpus/' + f + '.cro';
  const pat = path.endsWith('.cro') ? compilePattern(readFileSync(path, 'utf8')).pattern! : JSON.parse(readFileSync(path, 'utf8'));
  const net = buildNetwork(pat, paramsFor(pat), simConfig);
  const emb = referenceEmbedding(net, undefined, simConfig);
  const inc = new Uint8Array(net.nParticles); for (let p = 0; p < net.nParticles; p++) inc[p] = Number.isNaN(emb.P[2*p]) ? 0 : 1;
  const rs = roundStrains(net, emb.P, inc);
  const pc = (x: number | null) => x === null ? '-' : (x*100).toFixed(0);
  console.log(f.split('/').pop(), [...rs].map(([r, v]) => `${r+1}:${pc(v.course)}/${pc(v.wale)}/${pc(v.loops)}`).join(' '));
}
