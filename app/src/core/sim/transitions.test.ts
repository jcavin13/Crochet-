// Parametric verdict transitions (audit 2 §2.4 item 1): sweep one count through blocks flat →
// firm pinning → will not block flat and check the verdict moves one way only, that the sweep reaches
// both ends where the measure can judge it, and that where it cannot (a chain pulled past its nominal
// length, a chain loop longer than a half circle over its span) the round is named "not judged" —
// never a silent "blocks flat, 0 %", and never 'not judged' for the piece as a whole.
import { describe, expect, it } from 'vitest';
import { compilePattern } from '../notation';
import { paramsFor, simConfig } from '../params';
import { buildNetwork } from './network';
import { blockFlat, type FlatBlockResult } from './blockflat';

const H = 'params: worsted-4_5.0mm\n\n';
const RANK: Record<string, number> = { 'blocks flat': 0, 'firm pinning': 1, 'will not block flat': 2 };
const block = (text: string): FlatBlockResult => {
  const c = compilePattern(H + text);
  expect(c.pattern, text).toBeTruthy();
  return blockFlat(buildNetwork(c.pattern!, paramsFor(c.pattern!), simConfig));
};
/** `base` stitches each worked into with 1, 2 or 3 of `st`, N in all, spread evenly */
const spread = (base: number, N: number, st: string) =>
  Array.from({ length: base }, (_, i) => Math.floor(((i + 1) * N) / base) - Math.floor((i * N) / base))
    .map((k) => (k === 1 ? `${st} in next st` : `${k} ${st} in next st`)).join(', ');
const ranks = (bs: FlatBlockResult[]) => bs.map((b) => {
  expect(Object.keys(RANK), b.message).toContain(b.verdict);   // never 'not judged' for the piece
  return RANK[b.verdict];
});
const monotone = (r: number[], dir: 1 | -1) => { for (let k = 1; k < r.length; k++) expect(dir * (r[k] - r[k - 1]), r.join(',')).toBeGreaterThanOrEqual(0); };
const named = (b: FlatBlockResult, round: number, why: string) => b.notJudged.some((x) => x.round === round && x.why === why);

describe('verdict transitions (audit 2 §2.4)', () => {
  it('a solid round, 18 → N sc: blocks flat at 24, will not block flat by 54, one way only', () => {
    const SOLID = 'Rnd 1: mr, 6 sc in ring, join. (6)\nRnd 2: 2 sc in each st around, join. (12)\nRnd 3: *sc in next st, 2 sc in next st* x6, join. (18)\n';
    const r = ranks([24, 27, 30, 33, 36, 42, 48, 54].map((n) => block(SOLID + `Rnd 4: ${spread(18, n, 'sc')}, join. (${n})\n`)));
    expect(r[0]).toBe(0);
    expect(r).toContain(1);
    expect(r[r.length - 1]).toBe(2);
    monotone(r, 1);
  }, 600_000);

  it('a ring round, N sc in a ch-6 ring then doubled: blocks flat at 8, will not block flat by 36, one way only', () => {
    const r = ranks([8, 12, 16, 20, 24, 30, 36].map((n) => block(`Rnd 1: ch 6, join to form ring, ${n} sc in ring, join. (${n})\nRnd 2: 2 sc in each st around, join. (${2 * n})\n`)));
    expect(r[0]).toBe(0);
    expect(r[r.length - 1]).toBe(2);
    monotone(r, 1);
  }, 600_000);

  it('tight bars, 12 dc with ch K between on 12 dc: a cup at K = 0, flat by K = 2, one way only; a bar pulled past its chain is named', () => {
    // (K = 3 is drawn as a loop, more chain than a half circle over its span: not judged, see below)
    const bs = [0, 1, 2].map((k) => block(`Rnd 1: mr, ch 3 (counts as dc), 11 dc in ring, join. (12)\nRnd 2: ch 3 (counts as dc), ${k ? `ch ${k}, ` : ''}*dc in next st, ${k ? `ch ${k}, ` : ''}* x11, join. (12)\n`));
    const r = ranks(bs);
    expect(r[0]).toBe(2);
    expect(r[2]).toBe(0);
    monotone(r, -1);
    // what the bars cannot judge is said: a "blocks flat" with its chains pulled past their nominal length names them
    bs.forEach((b) => { if ((b.rounds.find((x) => x.round === 1)?.barStretch ?? 0) > simConfig.blocking.t1) expect(named(b, 1, 'taut chains'), b.message).toBe(true); });
    expect(named(bs[1], 1, 'taut chains'), bs[1].message).toBe(true);
  }, 600_000);

  it('over-long chain loops, sc with ch K between on 6 sc: the measure cannot see excess chain, and says so', () => {
    const bs = [1, 12, 24].map((k) => block(`Rnd 1: mr, 6 sc in ring, join. (6)\nRnd 2: *sc in next st, ch ${k}* x6, join. (6)\n`));
    // ch 1 over one sc: a spacer, judged
    expect(Object.keys(RANK), bs[0].message).toContain(bs[0].verdict);
    // ch-12 and ch-24 loops (2–4 × the ch-6 the round has room for): drawn as loops, named, never "0 %";
    // the ring round below is not judged either, so the piece as a whole is 'not judged'
    for (const b of bs.slice(1)) {
      expect(named(b, 1, 'loop length'), b.message).toBe(true);
      expect(b.verdict, b.message).toBe('not judged');
    }
  }, 600_000);
});
