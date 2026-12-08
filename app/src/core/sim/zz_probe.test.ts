import { readFileSync } from 'node:fs';
import { it } from 'vitest';
import { compilePattern } from '../notation';
import { paramsFor, simConfig } from '../params';
import { buildNetwork } from './network';
it('probe', () => {
  const p = compilePattern(readFileSync(new URL('../../../../spec/fixtures/extra/n8/drop_petals.cro', import.meta.url).pathname, 'utf8')).pattern!;
  const nt = buildNetwork(p, paramsFor(p), simConfig);
  const z: string[] = [];
  for (let q = 0; q < nt.m; q++) if (!(nt.L[q] > 0)) z.push(`${q} k${nt.kind[q]} ${nt.I[q]}-${nt.J[q]} L=${nt.L[q]}`);
  console.log('zeroL', z.length, z.slice(0, 10));
});
