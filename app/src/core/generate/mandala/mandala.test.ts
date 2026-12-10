import { describe, expect, it } from 'vitest';
import { compilePattern } from '../../notation';
import { analyzeSymmetry } from '../../symmetry';
import { estimateYarn } from '../../yarn';
import { paramSetById } from '../../params';
import type { Pattern } from '../../graph';
import {
  biggerMandala, edgeStart, generateMandala, MANDALA_PALETTES, MANDALA_PRESETS, paletteOf, planRoundColors, randomMandala, recolourPlan,
  smallerMandala, type ColorPlanKind, type MandalaResult, type MandalaSpec,
} from './index';
import { MOTIFS } from '../motifs';
import { bandMandala } from '../testing/fuzz';
import { EDGES } from './random';

const WORSTED = paramSetById('worsted-4_5.0mm')!;
const DK = paramSetById('dk-3_4.0mm')!;

interface Tally { designs: number; flatDesigns: number; rounds: number; flatRounds: number; loose: number; posts: number; ribs: number; failures: string[] }
const tally = (): Tally => ({ designs: 0, flatDesigns: 0, rounds: 0, flatRounds: 0, loose: 0, posts: 0, ribs: 0, failures: [] });

/** Everything a generated mandala must satisfy. Returns the compiled pattern. */
function check(r: MandalaResult, spec: MandalaSpec, where: string, t: Tally, params: typeof WORSTED): Pattern {
  expect(r.diagnostics, `${where}\n${r.text}`).toEqual([]);
  const res = compilePattern(r.text);
  expect(res.diagnostics.filter((d) => d.severity !== 'info').map((d) => `${d.code} ${d.message}`), `${where}\n${r.text}`).toEqual([]);
  const p = res.pattern!;
  expect(p, where).toBeDefined();
  const g = p.graph;
  expect(g.rounds.length).toBe(r.rounds.length);
  // counts on every round, and n-fold where the generator claims it (its repeats per round)
  g.rounds.forEach((round, i) => {
    expect(r.rounds[i].text, `${where} ${round.label}`).toMatch(/\)\s*$/);
    expect(round.declaredCount, `${where} ${round.label} declared`).toBe(round.stitchCount);
    expect(round.stitchCount % r.rounds[i].repeats, `${where} ${round.label} ${round.stitchCount} sts / ${r.rounds[i].repeats}`).toBe(0);
    expect(round.joined).toBe(true);
  });
  const sym = analyzeSymmetry(g);
  expect(sym.order % spec.symmetry, `${where}: symmetry ${sym.group}, claimed ${spec.symmetry}-fold`).toBe(0);
  expect(r.symmetry?.order).toBe(sym.order);
  // header contract
  expect(r.text).toMatch(/^title: .+$/m);
  expect(r.text).toMatch(/^yarn: .+$/m);
  expect(r.text).toMatch(/^shape: circle$/m);
  expect(r.text).toMatch(/^license: CC0-1.0$/m);
  // colours: every key a node carries is in the header palette; yarn by colour sums to the total
  const keys = new Set(g.nodes.map((n) => n.color).filter((c): c is string => c !== undefined));
  const header = new Set((p.meta.palette ?? []).map((c) => c.key));
  for (const k of keys) expect(header.has(k), `${where}: colour ${k} not in the colors: header`).toBe(true);
  for (const k of header) expect(keys.has(k), `${where}: header colour ${k} never used`).toBe(true);
  const distinct = new Set(r.colors);
  if (distinct.size > 1) {
    expect(keys.size, where).toBe(distinct.size);
    // each round starts in its planned colour
    g.rounds.forEach((round, i) => {
      const first = g.nodes.find((n) => n.round === i);
      let c: string | undefined;
      for (const n of g.nodes) { if (n.id > (first?.id ?? -1)) break; if (n.color !== undefined) c = n.color; }
      expect(c, `${where} ${round.label} colour`).toBe(r.colors[i]);
    });
  }
  const est = estimateYarn(p, params);
  if (est.byColor) {
    const sum = Object.values(est.byColor).reduce((a, x) => a + x.meters, 0);
    expect(Math.abs(sum - est.net.meters), where).toBeLessThan(1e-6 * Math.max(1, est.net.meters));
    expect(Object.keys(est.byColor).filter((k) => k !== 'main').sort()).toEqual([...keys].sort());
  }
  const byColorSum = r.byColor.reduce((a, x) => a + x.meters, 0);
  expect(Math.abs(byColorSum - r.stats.yarnM), where).toBeLessThan(1e-6 * Math.max(1, r.stats.yarnM));
  // post stitches: around a stitch of the round below; on a relief round over a relief round each
  // post stitch goes round a post stitch below (the ribs line up)
  const byId = new Map(g.nodes.map((n) => [n.id, n]));
  for (const n of g.nodes) {
    if (n.loop !== 'fp' && n.loop !== 'bp') continue;
    t.posts++;
    expect(n.into.length, where).toBe(1);
    const a = n.into[0];
    expect('node' in a, `${where}: post stitch ${n.id} must go round a stitch`).toBe(true);
    const below = byId.get((a as { node: number }).node)!;
    expect(below.round, `${where}: post stitch ${n.id} round`).toBe(n.round - 1);
    expect(below.type === 'ch' && !below.countsAs, `${where}: post round a chain`).toBe(false);
    const gr = r.rounds[n.round], prev = r.rounds[n.round - 1];
    if (gr?.motif === 'relief' && prev?.motif === 'relief' && !gr.doubled) {
      expect(below.loop, `${where}: rib of ${g.rounds[n.round].label} not over a rib`).toBe('fp');
      t.ribs++;
    }
  }
  // tally flatness
  t.designs++;
  const bad = r.rounds.filter((x) => x.class !== 'flat');
  t.rounds += r.rounds.length; t.flatRounds += r.rounds.length - bad.length; t.loose += r.looseLoops;
  if (!bad.length) t.flatDesigns++;
  else t.failures.push(`${where}: ${bad.map((b) => `${b.number} ${b.motif} ${b.message}`).join('; ')}`);
  return p;
}

describe('presets', () => {
  const t = tally();
  for (const pr of MANDALA_PRESETS) {
    it(pr.id, () => {
      const params = paramSetById(pr.paramsId)!;
      const r = generateMandala(pr.spec, params);
      check(r, pr.spec, pr.id, t, params);
      expect(r.rounds.every((x) => x.class === 'flat'), `${pr.id}: ${r.warnings.join(' | ')}`).toBe(true);
      expect(r.warnings, pr.id).toEqual([]);
      // sizes as advertised (±25 %)
      expect(r.stats.diameterMm / 10).toBeGreaterThan(pr.sizeCm * 0.75);
      expect(r.stats.diameterMm / 10).toBeLessThan(pr.sizeCm * 1.25);
    });
  }
  it('are 8–10, distinct, and use the mandala rounds', () => {
    expect(MANDALA_PRESETS.length).toBeGreaterThanOrEqual(8);
    expect(MANDALA_PRESETS.length).toBeLessThanOrEqual(10);
    expect(new Set(MANDALA_PRESETS.map((p) => p.id)).size).toBe(MANDALA_PRESETS.length);
    const used = new Set(MANDALA_PRESETS.flatMap((p) => p.spec.rounds.map((r) => r.motif)));
    for (const m of ['ridge', 'crunch', 'moss', 'relief', 'popcorns', 'scallops', 'granny', 'rim'] as const) expect(used.has(m), m).toBe(true);
  });
});

describe('property: random mandalas (symmetry 6/8/12/16 × 20–50 cm × worsted, DK × colour planners)', () => {
  const t = tally();
  const PLANNERS: ColorPlanKind[] = ['cycle', 'bands', 'gradient', 'mirror', 'random', 'single'];
  const SIZES = [20, 30, 40, 50];
  for (const n of [6, 8, 12, 16]) {
    for (const params of [WORSTED, DK]) {
      it(`${n}-fold, ${params.id}`, () => {
        for (const size of SIZES) {
          for (let s = 0; s < 7; s++) {
            const seed = n * 10_000 + size * 100 + s * 7 + (params === DK ? 1 : 0);
            const kind = PLANNERS[(s + size) % PLANNERS.length];
            const plan = kind === 'bands' ? { kind, band: 2 + (s % 2) } : kind === 'random' ? { kind, seed: seed + 3 } : { kind, offset: s % 3 };
            // raw: the grammar's first draw, so this measures the solver, not the sampler's retries (the
            // band grammar of the first "surprise me", kept as a test input: testing/fuzz.ts)
            const spec = bandMandala(seed, {
              symmetry: n, sizeCm: size, params, colorPlan: plan, paletteId: MANDALA_PALETTES[s % MANDALA_PALETTES.length].id,
            }, { raw: true });
            const r = generateMandala(spec, params);
            check(r, spec, `seed ${seed} ${n}-fold ${size} cm ${params.id} ${kind}`, t, params);
          }
        }
      }, 300_000);
    }
  }
  it('flat in every round ≥ 97 % of designs; loose-loop rounds rare', () => {
    const rate = t.flatDesigns / t.designs;
    console.log(`[mandala] random draws: ${t.flatDesigns}/${t.designs} designs flat in every round (${(rate * 100).toFixed(1)} %), `
      + `${t.flatRounds}/${t.rounds} rounds flat (${((t.flatRounds / t.rounds) * 100).toFixed(2)} %), ${t.loose} rounds flat only with loose loops, `
      + `${t.posts} post stitches checked, ${t.ribs} rib stitches over a rib`);
    if (t.failures.length) console.log('[mandala] non-flat:\n  ' + t.failures.join('\n  '));
    expect(t.designs).toBeGreaterThanOrEqual(200);
    expect(rate).toBeGreaterThanOrEqual(0.97);
    expect(t.loose / t.rounds).toBeLessThan(0.02);
    expect(t.ribs).toBeGreaterThan(0);
  });
});

describe('surprise me (the sampler, version 5)', () => {
  // the band grammar's test, rewritten for version 5 (generators v7): sized by a running radius budget,
  // so the tolerance is 10 %, not 20 %
  it('is deterministic, flat and sized to the target', () => {
    for (const [seed, size] of [[1, 20], [2, 30], [3, 45], [4, 60]] as const) {
      const c = { sizeCm: size, params: WORSTED };
      const a = randomMandala(seed, c);
      expect(randomMandala(seed, c)).toEqual(a);
      const r = generateMandala(a, WORSTED);
      expect(generateMandala(a, WORSTED).text).toBe(r.text);
      expect(r.rounds.every((x) => x.class === 'flat' || x.class === 'n/a'), r.warnings.join(' | ')).toBe(true);
      expect(Math.abs(r.stats.diameterMm / 10 - size) / size, `seed ${seed} ${size} cm: ${(r.stats.diameterMm / 10).toFixed(1)}`).toBeLessThanOrEqual(0.1);
      expect(r.text).toMatch(new RegExp(`source: generated by the designer \\(seed ${seed}, \\d+-fold mandala\\)`));
    }
  }, 1_200_000);
  it('follows the zone grammar: a centre first, an edging last', () => {
    for (let seed = 1; seed <= 12; seed++) {
      const spec = randomMandala(seed, { sizeCm: 25 + seed, params: DK }, { raw: true });
      expect(['hub', 'centre']).toContain(spec.rounds[0].motif);
      expect(EDGES.has(spec.rounds[spec.rounds.length - 1].motif), `seed ${seed}: ${spec.rounds[spec.rounds.length - 1].motif}`).toBe(true);
      expect(edgeStart(spec.rounds), `seed ${seed}`).toBeLessThan(spec.rounds.length);
    }
  }, 600_000);
});

describe('colour', () => {
  it('planners', () => {
    const keys = ['A', 'B', 'C', 'D'];
    expect(planRoundColors({ kind: 'cycle' }, 6, keys)).toEqual(['A', 'B', 'C', 'D', 'A', 'B']);
    expect(planRoundColors({ kind: 'bands', band: 2 }, 6, keys)).toEqual(['A', 'A', 'B', 'B', 'C', 'C']);
    expect(planRoundColors({ kind: 'gradient' }, 8, keys)).toEqual(['A', 'A', 'B', 'B', 'C', 'C', 'D', 'D']);
    expect(planRoundColors({ kind: 'mirror' }, 8, keys)).toEqual(['A', 'B', 'C', 'D', 'C', 'B', 'A', 'B']);
    expect(planRoundColors({ kind: 'single' }, 3, keys)).toEqual(['A', 'A', 'A']);
    const rnd = planRoundColors({ kind: 'random', seed: 5 }, 40, keys);
    for (let i = 1; i < rnd.length; i++) expect(rnd[i]).not.toBe(rnd[i - 1]);
    expect(planRoundColors({ kind: 'random', seed: 5 }, 40, keys)).toEqual(rnd);
  });

  it('writes real colour changes in the motif / blanket format', () => {
    const pr = MANDALA_PRESETS.find((p) => p.id === 'rainbow-rings')!;
    const r = generateMandala(pr.spec, WORSTED);
    expect(r.text).toMatch(/^colors: A Red #d93b3b; B Orange #f08a2c; C Yellow #f4d03f; /m);
    expect(r.text).toMatch(/^Rnd 1 \(A\): mr, /m);
    expect(r.text).toMatch(/^Rnd 2 \(B\): /m);
    expect(r.byColor.length).toBe(r.used.length);
  });

  it('a hand-tapped layer colour wins over the plan', () => {
    const pr = MANDALA_PRESETS.find((p) => p.id === 'ripple-rings')!;
    const spec = { ...pr.spec, rounds: pr.spec.rounds.map((x, i) => (i === 3 ? { ...x, color: 'F' } : x)) };
    const r = generateMandala(spec, WORSTED);
    expect(r.colors[3]).toBe('F');
    expect(r.text).toMatch(/^Rnd 4 \(F\): /m);
  });

  it('recolour keeps the stitch graph identical apart from colours', () => {
    const strip = (p: Pattern) => JSON.stringify(p.graph.nodes.map(({ color: _c, src: _s, ...n }) => n)) + JSON.stringify(p.graph.spaces.map((x) => ({ ...x, src: undefined }))) + JSON.stringify(p.graph.rounds.map(({ label: _l, ...x }) => ({ ...x, src: undefined })));
    for (const pr of MANDALA_PRESETS.slice(0, 5)) {
      const a = generateMandala(pr.spec, WORSTED);
      for (const seed of [1, 2, 3, 4]) {
        const { plan, rotate } = recolourPlan(seed, pr.spec.palette.length);
        const pal = pr.spec.palette.map((c, i, all) => ({ ...all[(i + rotate) % all.length], key: c.key }));
        const b = generateMandala({ ...pr.spec, colorPlan: plan, palette: pal, rounds: pr.spec.rounds.map(({ color: _c, ...x }) => x) }, WORSTED);
        const pa = compilePattern(a.text).pattern!, pb = compilePattern(b.text).pattern!;
        expect(strip(pb), `${pr.id} seed ${seed}`).toBe(strip(pa));
      }
    }
  });
});

describe('bigger / smaller', () => {
  it('keeps the edging and changes the size', () => {
    const pr = MANDALA_PRESETS.find((p) => p.id === 'petal-wheel')!;
    const base = generateMandala(pr.spec, WORSTED).stats.diameterMm;
    const big = biggerMandala(pr.spec, 3);
    expect(big.rounds.length).toBeGreaterThan(pr.spec.rounds.length);
    expect(big.rounds[big.rounds.length - 1]).toEqual(pr.spec.rounds[pr.spec.rounds.length - 1]);
    const rb = generateMandala(big, WORSTED);
    expect(rb.stats.diameterMm).toBeGreaterThan(base);
    expect(rb.diagnostics).toEqual([]);
    const small = smallerMandala(pr.spec);
    expect(small.rounds.length).toBeLessThan(pr.spec.rounds.length);
    expect(small.rounds[small.rounds.length - 1]).toEqual(pr.spec.rounds[pr.spec.rounds.length - 1]);
    expect(generateMandala(small, WORSTED).stats.diameterMm).toBeLessThan(base);
    expect(edgeStart(pr.spec.rounds)).toBe(pr.spec.rounds.length - 1);
  });
});

describe('library', () => {
  it('mandala rounds describe themselves and leave the doily library alone', () => {
    for (const id of ['ridge', 'crunch', 'moss', 'relief', 'popcorns', 'scallops', 'granny', 'rim'] as const) {
      const m = MOTIFS[id];
      expect(m.label.length).toBeGreaterThan(3);
      expect(m.blurb.length).toBeGreaterThan(20);
      expect(m.params.length).toBeGreaterThan(0);
    }
    const pal = paletteOf(MANDALA_PALETTES[0].colors);
    expect(pal[0].key).toBe('A');
  });
});
