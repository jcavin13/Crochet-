/**
 * Engine 5 and the newer samplers: vintage growth (docs/design_principles.md P1, P2; round catalogue
 * #31), the vintage covering ratios (P4), the pineapple panel (#1, #2), the wedge star of corpus
 * batch 7 and its trade into mesh, the gap round and the pair mesh, doily "surprise me" version 5 and
 * mandala version 3.
 */
import { describe, expect, it } from 'vitest';
import { compilePattern, parse, print } from '../notation';
import { compile, stripSrc } from '../graph';
import { paramSetById, paramsFile } from '../params';
import { analyzeSymmetry, declaredSymmetry } from '../symmetry';
import { generateDoily, planDoily } from './generate';
import { randomMandala } from './mandala';
import { composeVintage, recutFactors } from './mandala/grammar';
import { ROUND_RECIPES } from './mandala/recipes5';
import { prng, randomSpec } from './random';
import type { DoilySpec, GenerateResult } from './types';

const T = paramSetById('thread-10_1.5mm')!;
const W = paramSetById('worsted-4_5.0mm')!;
const P = paramSetById(paramsFile.default_set) ?? paramsFile.sets[0];

/** No diagnostics, counts as written, and the same graph printed in US and in UK terms. */
function valid(r: GenerateResult, where: string) {
  expect(r.diagnostics, where).toEqual([]);
  const res = compilePattern(r.text);
  expect(res.diagnostics.filter((d) => d.severity !== 'info').map((d) => `${d.code} ${d.message}`), where).toEqual([]);
  const base = stripSrc(res.pattern!).graph;
  const ast = parse(r.text).ast;
  for (const terms of ['US', 'UK'] as const) {
    const again = parse(print(ast, { terms }));
    expect(again.diagnostics.filter((d) => d.severity === 'error'), `${where} ${terms}`).toEqual([]);
    expect(stripSrc(compile(again.ast).pattern!).graph, `${where} ${terms}`).toEqual(base);
  }
}
const allFlat = (r: GenerateResult) => r.rounds.filter((x) => x.class !== 'flat').map((x) => `${x.number} ${x.motif} ${x.class}`);
const group = (r: GenerateResult) => {
  const declared = declaredSymmetry(r.pattern!.meta);
  return { declared, got: analyzeSymmetry(r.pattern!.graph, { intended: declared }).group };
};

describe('vintage growth (P1, P2)', () => {
  it('holds the count through the body and keeps one late re-cut by ×3 – ×6 for the tail', () => {
    for (let seed = 0; seed < 40; seed++) {
      const n = [4, 5, 6, 7, 8, 10, 11, 12, 15][seed % 9];
      const z = composeVintage(prng(seed + 1), { n, mirror: seed % 2 === 0, mode: seed % 3 ? 'doily' : 'mandala', accent: false });
      for (const b of z.blocks) for (const l of b) { expect(l.regroup, `seed ${seed}`).toBeUndefined(); expect(l.double).toBeUndefined(); }
      const cuts = z.tail.filter((l) => l.regroup !== undefined);
      expect(cuts).toHaveLength(1);
      const k = cuts[0].regroup! / n;
      expect(Number.isInteger(k) && k >= 3 && k <= 6, `seed ${seed}: ×${k}`).toBe(true);
      expect(cuts[0].regroup!).toBeLessThanOrEqual(48);
      // the re-cut stands on a solid sc band, a fine net follows
      expect(z.tail[0]).toMatchObject({ motif: 'solid', params: { st: 'sc' } });
      expect(cuts[0].motif).toBe('mesh');
    }
    expect(recutFactors(15)).toEqual([3, 3]);
    expect(recutFactors(16)).toEqual([3, 3]);
    expect(recutFactors(8)).toEqual([3, 3, 4, 5, 6]);
  });

  it('the held-count recipe re-cuts once, ×4, late, and is flat, D8 and round-trips', () => {
    const p = ROUND_RECIPES.find((x) => x.id === 'held-count')!;
    const r = generateDoily(p.spec, T);
    valid(r, p.id);
    expect(allFlat(r)).toEqual([]);
    const { declared, got } = group(r);
    expect(got).toBe(declared);
    const cuts = r.rounds.filter((x) => x.regroupedFrom);
    expect(cuts.map((x) => [x.regroupedFrom, x.repeats])).toEqual([[8, 32]]);
    // every round before the re-cut keeps 8 repeats
    const at = r.rounds.indexOf(cuts[0]);
    expect(r.rounds.slice(0, at).every((x) => x.repeats === 8)).toBe(true);
    const pos = r.rounds[at - 1].r / r.rounds[r.rounds.length - 1].r;
    expect(pos).toBeGreaterThanOrEqual(0.6);
    expect(pos).toBeLessThanOrEqual(0.95);
  }, 300_000);

  it('doily version 5 draws vintage growth often, on engine 5, odd orders included', () => {
    const specs = Array.from({ length: 12 }, (_, s) => randomSpec(s, { version: 5, params: P }, { raw: true }));
    for (const s of specs) expect(s.engine).toBe(5);
    const vintage = specs.filter((s) => s.rounds.some((r) => r.motif === 'mesh' && r.regroup !== undefined));
    expect(vintage.length).toBeGreaterThanOrEqual(5);
    // the growth style can be fixed; the same seed gives the same design
    const v = randomSpec(3, { version: 5, params: P, growth: 'vintage' }, { raw: true });
    expect(v.rounds.some((r) => r.motif === 'mesh' && r.regroup !== undefined)).toBe(true);
    expect(v.style?.heights).not.toContain('tr');
    const d = randomSpec(3, { version: 5, params: P, growth: 'double' }, { raw: true });
    expect(d.rounds.some((r) => r.motif === 'mesh' && r.regroup !== undefined)).toBe(false);
    expect(randomSpec(3, { version: 5, params: P, growth: 'vintage' }, { raw: true })).toEqual(v);
    // version 4 is untouched: engine 2 as on main (saved seeds keep their text), its own stream
    expect(randomSpec(3, { version: 4, params: P }, { raw: true }).engine).toBe(2);
    const orders = new Set(Array.from({ length: 30 }, (_, s) => randomSpec(s, { version: 5, params: P, symmetry: [4, 16] }, { raw: true }).symmetry));
    expect([...orders].some((n) => n === 7 || n === 11 || n === 15)).toBe(true);
  });

  it('mandala version 3: engine 5, vintage growth with a late re-cut', () => {
    const m = randomMandala(2, { params: W, version: 3, growth: 'vintage', mirror: true }, { raw: true });
    expect(m.engine).toBe(5);
    expect(m.rounds.filter((r) => r.regroup !== undefined)).toHaveLength(1);
    // version 2 is untouched: engine 2 as on main
    expect(randomMandala(2, { params: W, version: 2 }, { raw: true }).engine).toBe(2);
  });

  it('engine 5 plans a design once for the sampler and the page (cached), engine 4 is not cached', () => {
    const p = ROUND_RECIPES.find((x) => x.id === 'held-count')!;
    expect(planDoily(p.spec, T)).toBe(planDoily(p.spec, T));
    const four: DoilySpec = { ...p.spec, engine: 4 };
    expect(planDoily(four, T)).not.toBe(planDoily(four, T));
  }, 300_000);
});

describe('the vintage covering ratios (P4, engine 5)', () => {
  it('a long loop is covered with about 1.4 sc a chain where the flatness allows it', () => {
    // one covered loop of each repeat, worked over: the sc over each loop near round(1.4 × chains)
    const spec: DoilySpec = { symmetry: 8, engine: 5, rounds: [{ motif: 'centre', params: { style: 'solid', st: 'sc' } }, { motif: 'solid', params: { st: 'sc' } }, { motif: 'covered', params: { ch: 9, st: 'sc', form: 'solid', crest: 0 } }] };
    const r5 = generateDoily(spec, T);
    const r4 = generateDoily({ ...spec, engine: 4 }, T);
    const fill = (r: GenerateResult) => Number(r.rounds[3].params.fill) + Number(r.rounds[3].params.anchor);
    expect(Math.abs(fill(r5) - Math.round(1.4 * 9))).toBeLessThanOrEqual(Math.abs(fill(r4) - Math.round(1.4 * 9)));
    expect(allFlat(r5)).toEqual([]);
  }, 120_000);
});

describe('pineapple panel (round catalogue #1, #2)', () => {
  it('a mesh fewer each round while the shell column splits and grows; flat, D6, round-trips', () => {
    const p = ROUND_RECIPES.find((x) => x.id === 'pineapple-ring')!;
    const r = generateDoily(p.spec, T);
    valid(r, p.id);
    expect(allFlat(r)).toEqual([]);
    const { declared, got } = group(r);
    expect(got).toBe(declared);
    const rounds = r.rounds.filter((x) => x.motif === 'pineapple');
    expect(rounds).toHaveLength(6);
    // the panel: sc per repeat 6, 5, 4, 3, 2 after the fan of 7 dc
    const sc = rounds.slice(1).map((x) => x.entries.filter((e) => e.kind === 'st' && e.type === 'sc').length);
    expect(sc).toEqual([6, 5, 4, 3, 2]);
    // shells: one, split in two, then a third between them
    // shells: (2 dc, ch 1, 2 dc), read as st st sp-1 st st in the repeat's targets
    const shellsOf = (e: GenerateResult['rounds'][number]['entries']) => {
      let n = 0;
      for (let i = 0; i + 4 < e.length; i++) {
        if (e[i].kind === 'st' && e[i + 1].kind === 'st' && e[i + 2].kind === 'sp' && (e[i + 2] as { len: number }).len === 1 && e[i + 3].kind === 'st' && e[i + 4].kind === 'st') { n++; i += 4; }
      }
      return n;
    };
    expect(rounds.slice(1).map((x) => shellsOf(x.entries))).toEqual([1, 2, 2, 3, 3]);
    expect(r.text).toMatch(/\(2 dc, ch 1, 2 dc\) in same sp/);
  }, 300_000);
});

describe('wedge star (corpus batch 7, Priscilla Fig. 80)', () => {
  it('Fig. 80 as worked: wedges grow 2 sc a round, then trade 2 sc for a loop each round (rotation only)', () => {
    const p = ROUND_RECIPES.find((x) => x.id === 'star-in-mesh')!;
    const r = generateDoily(p.spec, T);
    valid(r, p.id);
    expect(allFlat(r)).toEqual([]);
    expect(r.rounds.slice(1, 11).map((x) => x.stitches)).toEqual([15, 25, 35, 45, 55, 65, 75, 85, 95, 105]);
    expect(r.rounds[2].text).toMatch(/sc in next 2 sts, 3 sc in next ch-3 sp, ch 3, sk 1 st/);
    expect(r.rounds[11].text).toMatch(/sc in next 19 sts, ch 5, sk 1 st, sc in next ch-3 sp, ch 5/);
    expect(r.rounds[20].text).toMatch(/ch 5/);
    expect(r.rounds[20].stitches).toBe(55);
    expect(group(r).got).toBe('C5');
  }, 300_000);

  it('the straight-pointed star keeps D5 and lies flat', () => {
    const p = ROUND_RECIPES.find((x) => x.id === 'wedge-star')!;
    const r = generateDoily(p.spec, T);
    valid(r, p.id);
    expect(allFlat(r)).toEqual([]);
    const { declared, got } = group(r);
    expect(declared).toBe('D5');
    expect(got).toBe('D5');
    expect(r.rounds[2].text).toMatch(/\(sc, ch \d, sc\) in next ch-\d sp/);
  }, 300_000);

  it('over a mesh of several loops a repeat: one point a repeat (a chain across the other loops), flat', () => {
    const base: DoilySpec['rounds'] = [{ motif: 'centre', params: { style: 'solid', st: 'dc' } }];
    for (let k = 0; k < 4; k++) base.push({ motif: 'solid', params: { st: 'dc' } });
    const r = generateDoily({ symmetry: 6, rounds: [...base, { motif: 'mesh' }, { motif: 'wedgestar', params: { grow: 3 } }] }, P);
    valid(r, 'wedgestar over a mesh');
    const own = r.rounds.filter((x) => x.motif === 'wedgestar');
    expect(own.length).toBe(3);
    expect(allFlat(r)).toEqual([]);
    // the first round: a wedge in one loop, the others passed under a chain; then 6 points, each
    // corner (sc, ch, sc)
    expect(own[0].text).toMatch(/\d sc in next ch-\d sp, ch \d+, sk next \d ch-\d sps/);
    expect(own[1].text).toMatch(/\(sc, ch \d+, sc\) in next ch-\d+ sp/);
    expect(own[1].text).toMatch(/x5, join/);
  }, 300_000);
});

describe('gap round and pair mesh (corpus batch 7)', () => {
  it('2 dc between the stitches doubles the count; a pair mesh of tr, closed by dc in every stitch and chain', () => {
    const gap = generateDoily({ symmetry: 12, engine: 5, rounds: [{ motif: 'centre', params: { style: 'solid', st: 'tr', per: 2 } }, { motif: 'gaps', params: { st: 'dc', k: 2, every: 1 } }] }, T);
    valid(gap, 'gaps');
    expect(gap.rounds[1].stitches).toBe(gap.rounds[0].stitches * 2);
    expect(gap.rounds[1].text).toMatch(/2 dc between next 2 sts/);
    const pair = generateDoily({ symmetry: 8, engine: 5, rounds: [{ motif: 'centre', params: { style: 'solid', st: 'dc', per: 3 } }, { motif: 'solid', params: { st: 'dc', inc: 3 } }, { motif: 'pairmesh', params: { st: 'tr', ch: 2, skip: 1 } }, { motif: 'filler', params: { st: 'dc' } }] }, T);
    valid(pair, 'pairmesh');
    expect(pair.rounds[2].text).toMatch(/tr in next 2 sts, ch 2, sk 1 st/);
  }, 300_000);
});

describe('counterchange wedges and crowned points (round catalogue #3, #7)', () => {
  const base = (st: string) => [{ motif: 'centre', params: { style: 'solid', st: 'dc', per: 2 } }, { motif: 'solid', params: { st: 'dc' } }, { motif: 'solid', params: { st: 'dc' } }, { motif: 'solid', params: { st } }] as DoilySpec['rounds'];
  it('the old wedge narrows 2 a round while the block in its gore grows 2 a round; flat, round-trips', () => {
    const r = generateDoily({ symmetry: 8, engine: 5, rounds: [...base('dc'), { motif: 'exchange', params: { st: 'dc', rounds: 4 } }, { motif: 'filler', params: { st: 'dc' } }] }, T);
    valid(r, 'exchange');
    const own = r.rounds.filter((x) => x.motif === 'exchange');
    expect(own.length).toBe(4);
    for (const x of own) expect(x.class, x.message).toBe('flat');
    // wedge 5 → 3 → 1 dc, the gore block 1 → 3 dc (plate doily Rnds 10–13)
    expect(own[0].text).toMatch(/dc in next 5 sts, ch \d, sk 2 sts/);
    expect(own[1].text).toMatch(/dc in next 3 sts, sk 1 st, ch \d, dc in next ch-\d sp, ch \d, sk 1 st/);
    expect(own[2].text).toMatch(/dc in next ch-\d sp, dc in next st, dc in next ch-\d sp/);
    expect(own[3].text).toMatch(/dc in next ch-\d sp, dc in next 3 sts, dc in next ch-\d sp/);
  }, 300_000);
  it('dc wedges narrow to a point between sc-anchored bars, and the point carries a fan of tall stitches', () => {
    const r = generateDoily({ symmetry: 8, engine: 5, rounds: [...base('dc'), { motif: 'solid', params: { st: 'dc' } }, { motif: 'crownpoint', params: { rounds: 4 } }] }, T);
    valid(r, 'crownpoint');
    const own = r.rounds.filter((x) => x.motif === 'crownpoint');
    expect(own.length).toBe(4);
    for (const x of own) expect(x.class, x.message).toBe('flat');
    expect(own[1].text).toMatch(/ch \d, sk next ch-\d sp, sc in next st, ch \d, sk next ch-\d sp/);
    expect(own[2].text).toMatch(/dc in next st, ch 2, dc in next st/);
    expect(own[3].text).toMatch(/(dtr|tr) in same sp, ch 1, (dtr|tr) in same sp/);
  }, 300_000);
});

describe('mandala version 3 at 11 repeats and more (hub arithmetic)', () => {
  it('the disc hub\'s second round is dc at 12 and 15 repeats (an sc round off the centre cannot grow by a whole repeat flat)', async () => {
    const { generateMandala } = await import('./mandala');
    for (const n of [12, 15]) {
      const r = generateMandala({ symmetry: n, engine: 5, mirror: true, palette: [], colorPlan: { kind: 'single' }, style: { lacy: 0.15, heights: ['sc', 'hdc', 'dc'] },
        rounds: [{ motif: 'hub', params: { form: 'disc' } }, { motif: 'solid', params: { st: 'dc' } }] } as never, W);
      expect(r.rounds[1].text, `${n}`).toMatch(/dc/);
      for (const x of r.rounds.slice(0, 3)) expect(x.class, `${n} Rnd ${x.number}: ${x.message}`).toBe('flat');
    }
  }, 300_000);
});
