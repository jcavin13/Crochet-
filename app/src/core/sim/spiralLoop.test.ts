// physics.md section 7.1 E3a (SPEC_NOTES N51): the last loop of a spiral round is drawn as the round's other loops.
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { compilePattern } from '../notation';
import { paramsFor } from '../params';
import { buildNetwork } from './network';
import { referenceEmbedding } from './embedding';

const ROOT = new URL('../../../../', import.meta.url);
const lay = (f: string) => { const p = compilePattern(readFileSync(new URL(f, ROOT), 'utf8')).pattern!; const net = buildNetwork(p, paramsFor(p)); return { net, P: referenceEmbedding(net).P }; };
const reach = ({ net, P }: ReturnType<typeof lay>, round: number) =>
  net.graph.spaces.filter((sp) => sp.kind === 'chsp' && sp.round === round && sp.chains.length > 3).map((sp) => Math.max(...sp.chains.map((c) => Math.hypot(P[2 * c], P[2 * c + 1]))));

describe('the last loop of a spiral round (N51)', () => {
  it.each([['rosette-6', 0], ['rosette-6', 2], ['rosette-8', 7], ['rosette-8', 10], ['mesh-wheel-8', 2]])('%s round index %i: as far out as the others (before: up to 45 %% further)', (name, round) => {
    const r = reach(lay(`data/corpus/vintage-beeton-doyley-${name}.cro`), round as number);
    expect(r.length).toBeGreaterThan(5);
    expect(Math.max(...r) / Math.min(...r)).toBeLessThan(1.04);
  });
});
