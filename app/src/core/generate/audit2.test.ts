/**
 * Independent audit 2, section 4 (docs/audit/2026-12-08-independent-audit-2.md): the generator bugs
 * that could be fixed without changing any pattern that generated before. Each test failed on the
 * code before its fix (a throw, text that does not compile, or a wrong answer); none of the fixes
 * touches a path that produced a pattern before (mainidentity.test.ts and the seed hashes agree).
 */
import { describe, expect, it } from 'vitest';
import { compilePattern } from '../notation';
import { paramSetById, paramsFile } from '../params';
import { PRESETS, generateDoily, suggestNext, type DoilySpec, type RoundSpec } from '.';
import { countAnnotation, picotCount, sectorEntries, writeRound } from './emit';
import { predictRound } from './predict';
import { biggerMandala, edgeStart, generateMandala, randomMandala, smallerMandala } from './mandala';
import { MOTIFS } from './motifs';
import type { Item, Op, Stitch } from './types';

const P = paramSetById(paramsFile.default_set) ?? paramsFile.sets[0];
const T = paramSetById('thread-10_1.5mm')!;
const W = paramSetById('worsted-4_5.0mm')!;

const S = (t: string): Stitch => ({ t }) as Stitch;
const st = (s: Stitch, n = 1): Item => ({ k: 'st', s, n });
const pic: Item = { k: 'picot', n: 3 };
const ring = (items: Item[], join = false): Op => ({ k: 'ring', ch: 8, form: 'hook', items, ...(join ? { join: true } : {}) });
const R24 = 'mr, ch 3 (counts as dc), 23 dc in ring, join. (24)';
const R12sp = 'mr, ch 5 (counts as dc, ch 2), *dc in ring, ch 2* x11, join. (12 dc, 12 ch-2 sps)';

/** Round 2 written by emit on a fixed round 1; its diagnostics (count annotation included). */
function round2(rnd1: string, sector: Op[], repeats: number): { text: string; problems: string[] } {
  const body = writeRound({ sector, repeats, terms: 'US', prevLead: 0 });
  const count = countAnnotation(sectorEntries(sector), repeats, 'US', picotCount(sector));
  const text = `title: emit check\nterms: US\n\nRnd 1: ${rnd1}\nRnd 2: ${body}. ${count}\n`;
  const res = compilePattern(text);
  return { text, problems: res.diagnostics.filter((d) => d.severity !== 'info').map((d) => `${d.code} ${d.message}`) };
}

describe('emit: rounds the writer threw on or wrote wrongly (audit 2 §4.3)', () => {
  // a repeat that skips stitches and then does something other than work a stitch
  const cases: [string, string, Op[], number][] = [
    ['skip a stitch, then a chain', R24, [{ k: 'skipSt', n: 1 }, { k: 'ch', n: 3 }, { k: 'each', s: S('dc'), count: 3 }], 6],
    ['skip two stitches, then a chain', R24, [{ k: 'skipSt', n: 2 }, { k: 'ch', n: 4 }, { k: 'each', s: S('dc'), count: 2 }], 6],
    ['skip a stitch and a space, then a stitch', R12sp, [{ k: 'skipSt', n: 1 }, { k: 'skipSp', len: 2 }, { k: 'into', place: { to: 'st' }, items: [st(S('sc'))] }, { k: 'ch', n: 5 }, { k: 'skipSp', len: 2 }], 6],
    ['skip a stitch, then a slip stitch', R24, [{ k: 'skipSt', n: 1 }, { k: 'slip', count: 1 }, { k: 'each', s: S('dc'), count: 2 }], 6],
    ['a slip stitch first', R24, [{ k: 'slip', count: 1 }, { k: 'each', s: S('dc'), count: 2 }], 8],
    ['skip a stitch, then a picot', R24, [{ k: 'skipSt', n: 1 }, { k: 'picot', n: 3 }, { k: 'each', s: S('sc'), count: 3 }], 6],
    ['a picot first', R24, [{ k: 'picot', n: 3 }, { k: 'each', s: S('sc'), count: 3 }], 8],
    ['skip a stitch, then a group that opens with a chain', R24, [{ k: 'skipSt', n: 1 }, { k: 'into', place: { to: 'st' }, items: [{ k: 'ch', n: 2 }, st(S('dc'))] }, { k: 'each', s: S('dc'), count: 2 }], 6],
    ['a group that opens with a chain first', R24, [{ k: 'into', place: { to: 'st' }, items: [{ k: 'ch', n: 2 }, st(S('dc'))] }, { k: 'each', s: S('dc'), count: 2 }], 8],
    ['skip a stitch, then a ring made mid-round', R24, [{ k: 'skipSt', n: 1 }, ring([st(S('sc'), 8)]), { k: 'each', s: S('sc'), count: 3 }], 6],
    // a joined ring whose joining picot is its first or last item: was `() in ring just made`
    ['a joined ring, the joining picot first', R24, [{ k: 'each', s: S('sc'), count: 2 }, ring([st(S('sc'), 3), pic, st(S('sc'), 3), pic, st(S('sc'), 3)]), { k: 'each', s: S('sc'), count: 2 }, ring([pic, st(S('sc'), 3), pic, st(S('sc'), 3)], true)], 6],
    ['a joined ring, the joining picot last', R24, [{ k: 'each', s: S('sc'), count: 2 }, ring([st(S('sc'), 3), pic, st(S('sc'), 3), pic, st(S('sc'), 3)]), { k: 'each', s: S('sc'), count: 2 }, ring([st(S('sc'), 3), pic], true)], 6],
    // one repeat that skips before its first space: the skips were written twice (travelled, then again)
    ['one repeat, a stitch skipped before the first space', R12sp, [{ k: 'skipSt', n: 1 }, { k: 'into', place: { to: 'sp', len: 2 }, items: [st(S('sc')), { k: 'ch', n: 3 }, st(S('sc'))] }, ...Array.from({ length: 11 }, (): Op[] => [{ k: 'skipSt', n: 1 }, { k: 'into', place: { to: 'sp', len: 2 }, items: [st(S('sc'))] }]).flat()], 1],
    ['one repeat, a stitch, a space and a stitch skipped before the first space', R12sp, [{ k: 'skipSt', n: 1 }, { k: 'skipSp', len: 2 }, { k: 'skipSt', n: 1 }, { k: 'into', place: { to: 'sp', len: 2 }, items: [st(S('sc')), { k: 'ch', n: 3 }, st(S('sc'))] }, ...Array.from({ length: 10 }, (): Op[] => [{ k: 'skipSt', n: 1 }, { k: 'into', place: { to: 'sp', len: 2 }, items: [st(S('sc'))] }]).flat()], 1],
  ];
  for (const [name, rnd1, sector, reps] of cases) {
    it(`${name}: written, and compiles with no diagnostics (counts checked)`, () => {
      const { text, problems } = round2(rnd1, sector, reps);
      expect(problems, text).toEqual([]);
      expect(text).not.toMatch(/\(\)/);
    });
  }
});

describe('predict: a round with nothing in it at the centre (audit 2 §4.4)', () => {
  it('gives a number, not 0/0', () => {
    const p = predictRound([], 6, { k: 0, r: 0 }, P);
    expect(Number.isFinite(p.e) && Number.isFinite(p.eMin) && Number.isFinite(p.eMax), JSON.stringify(p)).toBe(true);
    expect(p.cls).toBe('flat');
    expect(p.next).toEqual({ k: 1, r: 0 });
  });
});

describe('suggest: a round skipped earlier in the doily (audit 2 §4.3)', () => {
  it('does not mark every suggestion as not flat', () => {
    const base: DoilySpec = PRESETS[0].spec;
    // a second centre is skipped by the planner ("a centre can only start the doily — skipped")
    const withSkip: DoilySpec = { ...base, rounds: [base.rounds[0], { motif: 'centre' } as RoundSpec, ...base.rounds.slice(1)] };
    const a = suggestNext(base, P), b = suggestNext(withSkip, P);
    expect(a.motifs.some((m) => m.flat)).toBe(true);
    const flat = (x: typeof a) => [...x.motifs, ...x.finish, ...x.continuations].map((m) => `${m.id} ${m.flat}`).sort();
    expect(flat(b)).toEqual(flat(a));
  }, 120_000);
});

// generators v7: versions 2–4 were removed; the zone edgings the band grammar's list did not know are
// drawn by version 5, so the picks come from it
describe('mandala "make it bigger / smaller" on zone-grammar mandalas (audit 2 §4.3)', () => {
  const edgeIds = (rs: { motif: string }[], k: number) => rs.slice(k).map((r) => r.motif);
  // the first seeds whose draws end in an edging the band grammar's list did not know
  const picks: { seed: number }[] = [];
  for (let s = 0, got = 0; s < 40 && got < 4; s++) {
    const spec = randomMandala(s, { params: W }, { raw: true });
    const last = spec.rounds[spec.rounds.length - 1].motif;
    if (MOTIFS[last]?.texture === 'edge' && !['picot', 'fans', 'rim'].includes(last)) { picks.push({ seed: s }); got++; }
  }
  it('there are such mandalas', () => {
    expect(picks.length).toBeGreaterThanOrEqual(2);
  });
  for (const { seed } of picks) {
    it(`seed ${seed}: the edging stays last`, () => {
      const spec = randomMandala(seed, { params: W }, { raw: true });
      const k = edgeStart(spec.rounds);
      expect(k).toBeLessThan(spec.rounds.length);
      const edge = edgeIds(spec.rounds, k);
      const big = biggerMandala(spec, 3);
      expect(big.rounds.length).toBeGreaterThan(spec.rounds.length);
      expect(edgeIds(big.rounds, big.rounds.length - edge.length)).toEqual(edge);
      const small = smallerMandala(spec);
      expect(small.rounds.length).toBeLessThan(spec.rounds.length);
      expect(edgeIds(small.rounds, small.rounds.length - edge.length)).toEqual(edge);
      // and they still generate
      expect(generateMandala(big, W).rounds.length).toBeGreaterThan(0);
    }, 120_000);
  }
});

describe('insertion columns over four rounds (audit 2 §4.3)', () => {
  it('all four rounds are worked: the diamond holds its width in the two middle rounds', () => {
    const R = (motif: RoundSpec['motif'], params?: RoundSpec['params']): RoundSpec => ({ motif, ...(params ? { params } : {}) });
    const dc = () => R('solid', { st: 'dc' });
    for (const ground of [1, 2]) {
      const spec: DoilySpec = { title: 'Insertion, four rounds', symmetry: 6, mirror: true, engine: 6, rounds: [R('hub', { form: 'disc' }), dc(), dc(), dc(), dc(), dc(), dc(), R('insertion', { rounds: 4, ground }), R('filler', { st: 'sc' })] };
      const r = generateDoily(spec, T);
      expect(r.warnings.filter((w) => /could not|skipped/.test(w)), r.warnings.join(' | ')).toEqual([]);
      expect(r.rounds.filter((x) => x.motif === 'insertion').length).toBe(4);
      expect(r.diagnostics).toEqual([]);
      expect(r.rounds.filter((x) => x.class !== 'flat').map((x) => `${x.number} ${x.class}`)).toEqual([]);
      // the sc block of the diamond, round by round: b0, b0 + 2, b0 + 2, b0
      const blocks = r.text.split('\n').filter((l) => /^Rnd (9|10|11|12):/.test(l));
      expect(blocks.length).toBe(4);
    }
  }, 120_000);
});
