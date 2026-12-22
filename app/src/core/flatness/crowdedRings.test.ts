// Rings made side by side on a round (audit 2026-12-22 F4, break F5: no test noticed it).
import { describe, expect, it } from 'vitest';
import { compilePattern } from '../notation';
import { paramsFor, simConfig } from '../params';
import { analyzeFlatness } from './index';

/** `rounds` rounds of a flat sc circle (6 more each round), then 2 rings of ch `ch` for each of them. */
function ringRound(rounds: number, ch: number) {
  let t = 'title: t\nterms: US\nparams: worsted-4_5.0mm\nnotation: 2\nRnd 1: mr, 6 sc in ring, join. (6)\n';
  for (let i = 1; i < rounds; i++) t += `Rnd ${i + 1}: ch 1, *${i === 1 ? '' : i === 2 ? 'sc in next st, ' : `sc in next ${i - 1} sts, `}2 sc in next st* x6, join. (${6 * (i + 1)})\n`;
  t += `Rnd ${rounds + 1}: ch 1, *sc in next 2 sts, ch ${ch}, sl st in ${ch}th ch from hook to form ring, ${2 * ch} sc in ring just made, sc in next st* x${2 * rounds}, join.\n`;
  const r = compilePattern(t);
  expect(r.diagnostics.filter((d) => d.severity === 'error')).toEqual([]);
  const rd = analyzeFlatness(r.pattern!.graph, paramsFor(r.pattern!), { rule: 'v0.4.4' }).rounds[rounds];
  return { rd, over: rd.rings!.need / rd.rings!.have - 1 };
}

describe('crowded rings', () => {
  it('ruffle as soon as they need more room than the flat tolerance, also when blocking could take the rest', () => {
    const { rd, over } = ringRound(7, 14);
    expect(rd.rings!.n).toBe(14);
    // over by more than the flat tolerance (10 %) but by less than what blocking takes up (the
    // class and the words used to be able to say different things there)
    expect(over).toBeGreaterThan(simConfig.flatness.tol);
    expect(over).toBeLessThan(0.2);
    expect(rd.class).toBe('ruffle');
    expect(rd.message).toMatch(/will ruffle: its 14 rings are crowded/);
  });
  it('rings with room to stand are not called crowded', () => {
    const { rd, over } = ringRound(7, 6);
    expect(over).toBeLessThan(0);
    expect(rd.rings!.crowded).toBe(false);
    expect(rd.message).not.toMatch(/crowded/);
  });
});
