// Blocked view, round 8 (2026-12-09): ring contact (N9) and the blocked pictures it touches.
import { describe, expect, it } from 'vitest';
import { compilePattern } from '../notation';
import { paramsFor, simConfig } from '../params';
import { buildNetwork } from './network';
import { blockFlat, ringEnergy, ringOverlaps, ringPairs } from './blockflat';

const HEAD = 'params: worsted-4_5.0mm\n\nRnd 1: mr, 6 sc in ring. (6)\nRnd 2: inc x6. (12)\nRnd 3: *sc, inc* x6. (18)\n';
const RING = 'ch 5, sl st in 5th ch from hook to form ring, 8 sc in ring just made';
// the same notation as lab/tests/data/ring_crowd.graph.json and ring_fit.graph.json
const CROWD = `${HEAD}Rnd 4: *sc in next st, ${RING}* x18, join. (162)\n`;
const FIT = `${HEAD}Rnd 4: *sc in next st, ${RING}, 2 sc in next st, sc in next st* x6, join. (72)\n`;
const net = (text: string) => { const p = compilePattern(text).pattern!; return buildNetwork(p, paramsFor(p), simConfig); };

describe('N9: neighbouring rings made mid-round do not pass through each other', () => {
  it('pairs neighbouring rings of a round, closed round wrapping, D = (R+2)/π cover-stitch widths', () => {
    for (const [text, n] of [[CROWD, 18], [FIT, 6]] as const) {
      const nt = net(text);
      const rp = ringPairs(nt, new Uint8Array(nt.nParticles).fill(1), 1);
      expect(rp.a.length).toBe(n);
      expect([rp.a[n - 1], rp.b[n - 1]]).toEqual([n - 1, 0]);
      expect(rp.D[0]).toBeCloseTo((7 / Math.PI) * nt.params.stitches.sc.width, 9);
      // members: 5 chains + the closing slip stitch and 8 sc of the cover
      expect(rp.start[1] - rp.start[0]).toBe(14);
    }
  });

  it('the contact energy has the gradient it reports', () => {
    const nt = net(CROWD);
    const rp = ringPairs(nt, new Uint8Array(nt.nParticles).fill(1), 3);
    let seed = 7;
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647 - 0.5) * 4;
    const X = Float64Array.from({ length: 3 * nt.nParticles }, (_, i) => (i % 3 === 2 ? 0 : rnd()));
    const G = new Float64Array(X.length);
    const E = ringEnergy(rp, X, G);
    expect(E).toBeGreaterThan(0);
    const h = 1e-6;
    for (const p of [rp.members[0], rp.members[5], rp.members[20]]) {
      for (const d of [0, 1]) {
        const Xp = Float64Array.from(X), Xm = Float64Array.from(X);
        Xp[3 * p + d] += h; Xm[3 * p + d] -= h;
        const fd = (ringEnergy(rp, Xp, new Float64Array(X.length)) - ringEnergy(rp, Xm, new Float64Array(X.length))) / (2 * h);
        expect(Math.abs(fd - G[3 * p + d])).toBeLessThan(1e-5 * Math.max(1, Math.abs(fd)));
      }
    }
  });

  it('a ring on every stitch of 18 sc is crowded: no longer "blocks flat"; six rings on 18 sc still block flat', () => {
    const c = blockFlat(net(CROWD));
    expect(c.verdict).not.toBe('blocks flat');
    expect(c.reason).toBe('rings');
    expect(c.message).toMatch(/Rnd 4.s rings are crowded|Rnd 4: its rings are crowded/);
    const f = blockFlat(net(FIT));
    expect(f.verdict).toBe('blocks flat');
    // the six rings stand apart in the blocked state
    const nf = net(FIT);
    const rp = ringPairs(nf, new Uint8Array(nf.nParticles).fill(1), 1);
    expect(Math.max(...ringOverlaps(rp, f.positions, 3))).toBe(0);
  }, 120_000);
});
