import { describe, expect, it } from 'vitest';
import type { Gauge } from '../amigurumi';
import { paramSetById, paramsFile, stitchParam } from '../params';
import { estimateYarn } from '../yarn';
import { fiddly, growUnits } from './crown';
import { measure } from './measure';
import {
  crownCounts, easeFor, HAT_STYLES, hatStyle, HatError, HEAD_SIZES, headSize, lengthForHead, onHeads, planHat, REFUSE_PCT, steadyRate, TEXTURE_KINDS, TIDY_PCT, WARN_PCT,
  type BrimKind, type CrownKind, type HatDesign, type HatStitch, type TextureBand,
} from './index';

const W = 'worsted-4_5.0mm', DK = 'dk-3_4.0mm', FINE = 'fingering-1_2.75mm';
/** Gauges people report: loose and tall, tight and short, and one between. */
const OWN: Record<HatStitch, Gauge[]> = {
  sc: [{ stitches: 13, rows: 15 }, { stitches: 22, rows: 21 }, { stitches: 16, rows: 20 }],
  hdc: [{ stitches: 12, rows: 8.5 }, { stitches: 20, rows: 15 }, { stitches: 15, rows: 13 }],
  dc: [{ stitches: 13, rows: 7.5 }, { stitches: 20, rows: 10 }, { stitches: 15, rows: 7 }],
};
const BRIMS: BrimKind[] = ['plain', 'rib', 'folded', 'rolled', 'bucket', 'sun'];
const CROWNS: CrownKind[] = ['round', 'star', 'spiral'];
const FITS = ['regular', 'snug', 'slouchy'] as const;
const TEXTURES: (TextureBand[] | undefined)[] = [
  undefined, [{ kind: 'bobbles', at: 0.3, rows: 2 }], [{ kind: 'puffs', at: 0.5, rows: 1, close: true }, { kind: 'lines', at: 0.8, rows: 3 }], [{ kind: 'basket', at: 0.6, rows: 2 }],
  [{ kind: 'bobbles', at: 0.5, rows: 2, close: true }, { kind: 'ribs', at: 0.6, rows: 4 }],
];
const base: HatDesign = {
  title: 'Test hat', size: 'adult-m', fit: 'regular', yarnId: W, stitch: 'hdc', crown: 'round', brim: 'plain',
  colors: [{ key: 'A', name: 'Blue', hex: '#224466' }, { key: 'B', name: 'Cream', hex: '#eeddcc' }],
};
const near = (a: number, b: number, tol: number, what: string) => expect(Math.abs(a - b), `${what}: ${a} against ${b}`).toBeLessThanOrEqual(tol);

/** Everything that has to hold for every hat, read off its compiled text. */
function holds(d: HatDesign, name: string) {
  const p = planHat(d), m = measure(p);
  expect(m.problems, name).toEqual([]);
  expect(m.counts, name).toEqual(p.rounds.map((r) => r.count));
  // the size said is the size the stitches make
  near(m.circumferenceCm, p.finished.circumferenceCm, 0.01, `${name} circumference`);
  near(m.lengthCm, p.finished.lengthCm, 0.01, `${name} length`);
  const head = d.headCm ?? headSize(d.size).headCm, off = 100 * (m.circumferenceCm / (head * (1 - (d.easePct ?? easeFor(d.fit, d.brim)) / 100)) - 1);
  expect(Math.abs(off), `${name} off by ${off} %`).toBeLessThanOrEqual(REFUSE_PCT);
  expect(p.warnings.some((w) => w.includes('divides evenly')), `${name} off by ${off} %`).toBe(Math.abs(off) > WARN_PCT);
  const offLength = 100 * (m.lengthCm / p.target.lengthCm - 1);
  expect(p.warnings.some((w) => /whole rounds|alone are longer/.test(w)), `${name} length off by ${offLength} %`).toBe(Math.abs(offLength) > WARN_PCT);
  // crown flat, then nothing fuller than flat; the sides keep their count
  p.rounds.forEach((r, k) => {
    if (r.part === 'crown' && r.flat) expect(m.classes[k], `${name} round ${r.n}`).toBe('flat');
    expect(m.classes[k], `${name} round ${r.n}`).not.toBe('ruffle');
    if (r.part === 'sides') expect(m.counts[k], `${name} round ${r.n}`).toBe(p.sideStitches);
  });
  return { p, m, off, offLength };
}

describe('every size, stitch, gauge and brim', () => {
  for (const stitch of ['sc', 'hdc', 'dc'] as const) {
    it(stitch, () => {
      let k = 0, worst = 0, worstLength = 0;
      const gauges: Partial<HatDesign>[] = [{ yarnId: W }, { yarnId: DK }, { yarnId: FINE }, ...OWN[stitch].map((gauge) => ({ gauge }))];
      for (const size of HEAD_SIZES) for (const g of gauges) for (const brim of BRIMS) {
        // the other choices take turns, so that each meets each brim and size
        const d: HatDesign = {
          ...base, ...g, size: size.id, stitch, brim, fit: FITS[k % 3], crown: CROWNS[k % 3], rib: k % 2 ? 2 : 1, textures: TEXTURES[Math.floor(k / 2) % 5],
          stripes: k % 5 ? [] : [{ color: 'B', at: 0.5, rounds: 2 }],
        };
        const r = holds(d, `${size.id} ${stitch} ${JSON.stringify(g)} ${brim} ${d.crown} ${d.fit}`);
        worst = Math.max(worst, Math.abs(r.off)); worstLength = Math.max(worstLength, Math.abs(r.offLength));
        k++;
      }
      expect(k).toBe(360);
      expect(worst).toBeLessThan(6);
      expect(worstLength).toBeLessThan(7);
    });
  }

  it('a plain hat is within 3 % (or half a stitch) and half a round of what was asked', () => {
    for (const size of HEAD_SIZES) for (const stitch of ['sc', 'hdc', 'dc'] as const) for (const yarnId of [W, DK, FINE]) {
      const p = planHat({ ...base, size: size.id, stitch, yarnId }), set = paramSetById(yarnId)!;
      near(p.finished.circumferenceCm, p.target.circumferenceCm, Math.max(TIDY_PCT / 100 * p.target.circumferenceCm, 0.05 * stitchParam(set, stitch).width) + 1e-9, `${size.id} ${stitch} ${yarnId}`);
      near(p.finished.lengthCm, p.target.lengthCm, 0.051 * stitchParam(set, stitch).height, `${size.id} ${stitch} ${yarnId}`);
    }
  });
});

describe('tidy counts', () => {
  it('a count that keeps the rounds of the crown alike wins, up to 3 % of the size', () => {
    const bucket = planHat(hatStyle('bucket').design);   // 86.2 stitches would be exact
    expect(bucket.stitches).toBe(84);
    expect(bucket.off.circumferencePct).toBeCloseTo(-2.5, 6);
    // the size line says so
    expect(bucket.text).toMatch(/The band is 54\.6 cm around before it stretches, 3 % smaller than the head/);
    expect(planHat({ ...base, stitch: 'hdc' }).stitches).toBe(80);   // 81.0
    expect(planHat({ ...base, stitch: 'hdc', size: 'adult-xl' }).stitches).toBe(88);   // 89.7
  });
  it('every style, every size: rounds that come out even, or the count is the nearest that can be had', () => {
    let even = 0, all = 0;
    for (const s of HAT_STYLES) for (const size of HEAD_SIZES) {
      const p = planHat({ ...s.design, size: size.id }), of = (part: string) => p.rounds.filter((r) => r.part === part).map((r) => r.count);
      const odd = fiddly(of('crown')) + (p.sideStitches > p.stitches ? fiddly([p.sideStitches, p.stitches]) : 0) + fiddly([p.stitches, ...of('brim')]);
      if (!odd) { even++; expect(Math.abs(p.off.circumferencePct), `${s.id} ${size.id}`).toBeLessThan(WARN_PCT); }
      all++;
    }
    expect(even).toBeGreaterThanOrEqual(all - 2);
  });
  it('the text of an even round is one group, repeated', () => {
    for (const id of ['bucket', 'sun', 'beanie'] as const) {
      for (const r of planHat(hatStyle(id).design).rounds) if (r.added) expect(r.text.match(/\*[^*]+\* x\d+/g)?.length ?? 1, r.text).toBe(1);
    }
  });
});

describe('crown', () => {
  it('grows at the rate of its own stitch and gauge, not by 6, 8 or 12', () => {
    const first = (d: Partial<HatDesign>) => planHat({ ...base, ...d }).rounds[0].count;
    expect(first({ stitch: 'sc' })).toBe(6);
    expect(first({ stitch: 'hdc' })).toBe(8);
    expect(first({ stitch: 'dc' })).toBe(12);
    expect(first({ stitch: 'hdc', gauge: { stitches: 15, rows: 13 } })).toBe(7);   // 2π · 15/13 = 7.25
    expect(first({ stitch: 'dc', gauge: { stitches: 15, rows: 7 } })).toBe(13);    // 2π · 15/7 = 13.46
  });
  it('keeps one number of increases where that lies flat, or else follows the rate', () => {
    expect(steadyRate(8.17, 'round')).toBe(8);
    expect(steadyRate(5.45, 'round')).toBeNull();
    expect(steadyRate(5.45, 'star')).toBe(5);
    expect(crownCounts(5.45, 40, 'round', 0).counts.slice(0, 4)).toEqual([5, 10, 16, 22]);
    // the crown of a hat that is pulled on may be a slight dome
    expect(steadyRate(5.45, 'round', true)).toBe(5);
    expect(steadyRate(5.6, 'round', true)).toBeNull();   // 5 is 11 % under, 6 is 7 % over
  });
  it('round: no increase stands over another; star: they stand in lines', () => {
    const at = (crown: CrownKind) => planHat({ ...base, crown }).rounds.filter((r) => r.part === 'crown' && r.flat).map((r) => r.text);
    const star = at('star'), round = at('round');
    // every flat round of the star starts with the same number of plain stitches, one more each second round
    expect(new Set(star.slice(2)).size).toBe(star.length - 2);
    expect(star.join()).not.toBe(round.join());
    expect(at('spiral').join()).not.toBe(star.join());
  });
});

describe('brims that stand out', () => {
  it('grow on their slope, below the flat rate, each round one repeat', () => {
    for (const brim of ['bucket', 'sun'] as const) for (const size of HEAD_SIZES) {
      const p = planHat({ ...base, stitch: 'sc', brim, size: size.id }), rs = p.rounds.filter((r) => r.part === 'brim');
      const slope = p.flatRate * (brim === 'sun' ? 0.92 : 0.68);
      let got = 0;
      rs.forEach((r, k) => {
        got += r.added!;
        // never further from the slope than half a round of increases of the crown
        near(got, (k + 1) * slope, 3.01, `${brim} ${size.id} round ${r.n}`);
        expect(r.text.match(/\*[^*]+\* x\d+/g)?.length ?? 0, r.text).toBeLessThanOrEqual(1);
      });
      expect(rs[0].text).toMatch(/flo/);
      expect(rs[0].added).toBeGreaterThan(0);
    }
  });
  it('increases do not stand over those of the round before', () => {
    const history: number[][] = [];
    for (const [a, b] of [[86, 90], [90, 94], [94, 98], [98, 102], [146, 152], [152, 157]]) {
      const g = growUnits(a, b, history);
      expect(g.units.filter((u) => u === 'inc')).toHaveLength(b - a);
      expect(g.units).toHaveLength(a);
      if (history[0]) for (const x of g.angles) for (const y of history[0]) expect(Math.min(Math.abs(x - y), 1 - Math.abs(x - y)) * b).toBeGreaterThan(2);
      history.unshift(g.angles);
    }
  });
});

describe('ribs and textures', () => {
  it('counts divide by the rib and by every texture', () => {
    for (const rib of [1, 2] as const) for (const textures of TEXTURES) {
      const p = planHat({ ...base, brim: 'rib', rib, textures });
      expect(p.stitches % (2 * rib)).toBe(0);
      expect(p.rounds.filter((r) => r.part === 'brim').every((r) => r.text.includes('fphdc around') && r.text.includes('bphdc around'))).toBe(true);
    }
  });
  it('dots: a second row stands between those of the first; close ones stand in every second stitch', () => {
    const rows = (kind: 'puffs' | 'bobbles', close: boolean, size: 'adult-m' | 'adult-l') => planHat({ ...base, size, textures: [{ kind, at: 0.5, rows: 2, close }] })
      .rounds.filter((r) => /puff|bobble/.test(r.text)).map((r) => r.text);
    const [a, b] = rows('puffs', false, 'adult-m');
    expect(a).toMatch(/hdc in same st, puff in next st, hdc in next 2 sts,/);
    expect(b).toMatch(/hdc in same st, hdc in next 2 sts, puff in next st,/);
    expect(rows('bobbles', false, 'adult-l')[0]).toMatch(/\*hdc in next st, bobble in next st, hdc in next st\* x27/);
    expect(rows('bobbles', true, 'adult-m')).toEqual([expect.stringMatching(/\*hdc in next st, bobble in next st\* x39/), expect.stringMatching(/bobble in same st, hdc in next st, \*bobble in next st, hdc in next st\* x39/)]);
    // small puffs far apart: their rows follow one another
    expect(planHat({ ...base, textures: [{ kind: 'puffs', at: 0.5, rows: 3 }] }).text.match(/^Rnds? .*puff/gm)).toHaveLength(3);
  });
  it('posts have posts to work round, and no texture is worked in dc', () => {
    for (const kind of TEXTURE_KINDS) for (const stitch of ['sc', 'dc'] as const) {
      const rs = planHat({ ...base, stitch, textures: [{ kind, at: 0.5, rows: 3 }] }).rounds.filter((r) => r.part === 'sides');
      rs.forEach((r, k) => {
        if (/[fb]p/.test(r.text)) expect(rs[k - 1].text, `${kind} ${stitch}`).toMatch(/hdc|\bdc/);
        if (/[fb]p|puff|bobble/.test(r.text)) expect(r.text).not.toMatch(/\bdc|[fb]pdc/);
      });
    }
  });
  it('says so over 4 %, and refuses over 10 %', () => {
    const tiny = { ...base, headCm: 15, lengthCm: 25, easePct: 0, brim: 'rib', rib: 2, gauge: { stitches: 9, rows: 7 } } as const;
    // 13.5 stitches wanted, 12 or 16 can be had
    expect(() => planHat({ ...tiny })).toThrow(HatError);
    const p = planHat({ ...tiny, headCm: 21.4 });   // 19.3 wanted, 20 made
    expect(p.warnings.length).toBe(0);
    const q = planHat({ ...tiny, headCm: 20.9 });   // 18.8 wanted, 20 made: 6 % over
    expect(q.warnings.join()).toMatch(/6\.\d % bigger than planned/);
  });
  it('a short hat gives up texture before it gets too long, and says so', () => {
    const p = planHat({ ...base, size: 'preemie', textures: [{ kind: 'basket', at: 0.5, rows: 3 }] });
    expect(p.warnings.join()).toMatch(/too short/);
    near(p.finished.lengthCm, p.target.lengthCm, 0.6, 'length');
  });
  it('a folded rib is worked twice as deep as it shows', () => {
    const one = planHat({ ...base, brim: 'folded' }), h = stitchParam(one.params, 'hdc').height;
    expect(one.rounds.filter((r) => r.part === 'brim').length * h / 10).toBeCloseTo(2 * one.finished.brimCm, 6);
    expect(one.text).toMatch(/Fold the rib up by half/);
  });
});

describe('another size keeps the look', () => {
  it('styles: same parts, colours and textures in the same order on every head', () => {
    const look = (d: HatDesign) => {
      const p = planHat(d), out: string[] = [];
      for (const r of p.rounds) {
        const s = `${r.part} ${r.color} ${[...new Set(r.text.match(/bobble|puff|fp\w+|bp\w+|flo/g) ?? [])]}`;
        if (out[out.length - 1] !== s) out.push(s);
      }
      return out.join(' | ');
    };
    for (const s of HAT_STYLES) {
      const own = look(s.design);
      const sizes = s.id === 'baby' ? ['newborn', 'baby', 'baby-big', 'toddler'] as const : ['child', 'adult-s', 'adult-m', 'adult-l', 'adult-xl'] as const;
      for (const size of sizes) expect(look({ ...s.design, size }), `${s.id} ${size}`).toBe(own);
    }
  });
  it('a colour repeat fills the hat from the crown or from the sides', () => {
    const colors = (from: 'crown' | 'sides') => planHat({ ...base, repeat: { colors: ['A', 'B'], rounds: [2, 1], from } }).rounds.filter((r) => r.part !== 'brim');
    colors('crown').forEach((r, k) => expect(r.color).toBe(k % 3 === 2 ? 'B' : 'A'));
    expect(colors('sides').filter((r) => r.part === 'crown').every((r) => r.color === 'A')).toBe(true);
    expect(colors('sides').filter((r) => r.part === 'sides')[2].color).toBe('B');
    expect(measure(planHat({ ...base, stitch: 'sc', repeat: { colors: ['A', 'B'], rounds: [2, 1], from: 'crown' } })).problems).toEqual([]);
  });
  it('a head measured by the person falls between the named sizes', () => {
    expect(lengthForHead(56)).toBe(22.5);
    expect(lengthForHead(57.5)).toBeCloseTo(22.75, 6);
    const p = planHat({ ...base, headCm: 57.5 });
    near(p.finished.circumferenceCm, 57.5 * 0.94, 0.7, 'circumference');
  });
});

describe('texts', () => {
  it('styles: compile, close to the size asked for, no warnings, under the 3D limit', () => {
    for (const s of HAT_STYLES) {
      const { p, m, off, offLength } = holds(s.design, s.id);
      expect(p.warnings, s.id).toEqual([]);
      expect(Math.abs(off), s.id).toBeLessThan(TIDY_PCT);
      expect(Math.abs(offLength), s.id).toBeLessThan(2.5);
      expect(m.pattern.graph.nodes.length, s.id).toBeLessThan(4000);
      const y = estimateYarn(m.pattern, p.params);
      expect(y.total.meters, s.id).toBeGreaterThan(0);
    }
  });
  it('the last round is fastened off, and there is a finishing line', () => {
    for (const s of HAT_STYLES) {
      const t = planHat(s.design).text;
      expect(t.match(/, fasten off\./g), s.id).toHaveLength(1);
      expect(t).toMatch(/^# Finish: /m);
    }
  });
  it('babies: the safety line, on named sizes and measured heads; not for adults', () => {
    const safe = /no ties, cords, buttons or pompoms/;
    expect(planHat(hatStyle('baby').design).text).toMatch(safe);
    expect(planHat({ ...base, headCm: 43 }).text).toMatch(safe);
    expect(planHat(base).text).not.toMatch(safe);
    expect(planHat({ ...base, size: 'baby', headCm: 56 }).text).not.toMatch(safe);
  });
  it('a gauge that was not measured is called an estimate', () => {
    expect(planHat(base).text).toMatch(/estimated, make a swatch/);
    const own = planHat({ ...base, gauge: { stitches: 15, rows: 12 } });
    expect(own.text).toMatch(/your own/);
    // the pattern must not claim the yarn's own stitch sizes then
    expect(own.text).not.toMatch(/^params:/m);
  });
  it('same design, same text', () => {
    for (const s of HAT_STYLES) expect(planHat(s.design).text).toBe(planHat(JSON.parse(JSON.stringify(s.design))).text);
  });
  it('what cannot be made is refused in plain words', () => {
    expect(() => planHat({ ...base, headCm: 8 })).toThrow(/between 15 and 80/);
    expect(() => planHat({ ...base, gauge: { stitches: 0, rows: 10 } })).toThrow(HatError);
    expect(() => planHat({ ...base, yarnId: 'nothing' })).toThrow(HatError);
    expect(() => planHat({ ...base, lengthCm: 200 })).toThrow(HatError);
  });
  it('every yarn of the app works', () => {
    for (const set of paramsFile.sets) expect(measure(planHat({ ...base, yarnId: set.id, size: 'baby' })).problems, set.id).toEqual([]);
  });
});

describe('sizes', () => {
  it('grow from one to the next, each inside its own range', () => {
    HEAD_SIZES.forEach((s, k) => {
      expect(s.headCm).toBeGreaterThanOrEqual(s.range[0]);
      expect(s.headCm).toBeLessThanOrEqual(s.range[1]);
      if (k) { expect(s.headCm).toBeGreaterThan(HEAD_SIZES[k - 1].headCm); expect(s.lengthCm).toBeGreaterThan(HEAD_SIZES[k - 1].lengthCm); }
    });
  });
  it('a hat made for a head is comfortable on it', () => {
    for (const s of HEAD_SIZES) for (const brim of BRIMS) {
      expect(onHeads(s.headCm * (1 - easeFor('regular', brim) / 100), brim).find((x) => x.size.id === s.id)!.fit, `${s.id} ${brim}`).toBe('comfortable');
    }
  });
});
