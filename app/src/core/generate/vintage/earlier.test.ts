// Layers worked into earlier rounds, picots and the other side of chains (notation 3.13):
// two-sided leaves, layered petals, picot crown & join, spike stitches. Each compiles with zero
// diagnostics, round-trips through the notation printer, makes the counts it says, is judged flat by
// the v0.4.1 circle rule (leaves as points, petals as scallops), is deterministic, and with the
// vintage parameters reproduces its source rounds' signatures.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { compilePattern, parse, print } from '../../notation';
import { compile, stripSrc } from '../../graph';
import { buildSequences } from '../../symmetry';
import { roundSignature } from '../../mine/signature';
import { paramSetById } from '../../params';
import { generateDoily, MOTIFS, type DoilySpec, type GenerateResult, type RoundSpec } from '..';

const ps = paramSetById('thread-10_1.5mm')!;
const corpus = (slug: string) => readFileSync(new URL(`../../../../../data/corpus/${slug}.cro`, import.meta.url), 'utf8');

function sigs(text: string) {
  const c = compilePattern(text);
  expect(c.diagnostics.filter((d) => d.severity === 'error')).toEqual([]);
  const g = c.pattern!.graph;
  const s = buildSequences(g);
  return g.rounds.map((_, r) => roundSignature(g, r, s)!);
}
const brief = (x: ReturnType<typeof sigs>[number]) => ({ key: x.key, numbers: x.numbers, repeats: x.repeats });
function reproduces(spec: DoilySpec, slug: string, gen: [number, number], vin: [number, number]) {
  const r = generateDoily(spec, ps);
  expect(r.diagnostics).toEqual([]);
  const a = sigs(r.text).slice(gen[0] - 1, gen[1]).map(brief);
  const b = sigs(corpus(slug)).slice(vin[0] - 1, vin[1]).map(brief);
  expect(a).toEqual(b);
  return r;
}

/** Zero diagnostics, and the text survives parse → print → parse → compile (US and UK) to the same graph. */
function roundTrips(r: GenerateResult) {
  expect(r.diagnostics, r.text).toEqual([]);
  const g = stripSrc(r.pattern!).graph;
  const ast = parse(r.text).ast;
  for (const terms of ['US', 'UK'] as const) {
    const out = print(ast, { terms });
    const again = parse(out);
    expect(again.diagnostics.filter((d) => d.severity === 'error'), out).toEqual([]);
    const c = compile(again.ast);
    expect(c.diagnostics.filter((d) => d.severity !== 'info'), out).toEqual([]);
    expect(stripSrc(c.pattern!).graph).toEqual(g);
    expect(print(again.ast, { terms })).toBe(out);
  }
}

const centre = (st: string, per: number, extra: Record<string, string | number> = {}): RoundSpec => ({ motif: 'centre', params: { style: 'solid', st, per, ring: 'mr', ...extra } });
const spokes1: RoundSpec = { motif: 'spokes', params: { st: 'dc', ch: 1, per: 2 } };

const SPECS: Record<string, DoilySpec> = {
  'leaves, one ring, tips joined': { symmetry: 8, rounds: [centre('sc', 2), spokes1, { motif: 'leaves', params: { tiers: 1 } }] },
  'leaves, two rings, sl st finish': { symmetry: 8, rounds: [centre('sc', 2), spokes1, { motif: 'leaves', params: { tiers: 2, finish: 'slst', shape: 'even' } }] },
  'leaves on solid, free tips': { symmetry: 6, rounds: [centre('dc', 2), { motif: 'solid' }, { motif: 'leaves', params: { join: 0 } }] },
  'layered petals (fan)': { symmetry: 6, rounds: [{ motif: 'centre', params: { style: 'spoked' } }, { motif: 'rose' }] },
  'layered petals (Irish), 4 tiers, mesh after': { symmetry: 8, rounds: [centre('dc', 2), { motif: 'mesh' }, { motif: 'rose', params: { petal: 'irish', tiers: 4 } }, { motif: 'mesh' }] },
  'layered petals (open loops), no loops behind the last': { symmetry: 5, rounds: [{ motif: 'centre', params: { style: 'spoked' } }, { motif: 'rose', params: { petal: 'loops', tiers: 3, back: 0 } }] },
  'layered petals on solid (flo / blo)': { symmetry: 8, rounds: [centre('sc', 2), { motif: 'rose', params: { tiers: 3 } }] },
  'layered petals, tall (dc, tr…, dc)': { symmetry: 6, rounds: [centre('dc', 2), { motif: 'spokes', params: { st: 'dc' } }, { motif: 'rose', params: { petal: 'tall', tiers: 3 } }] },
  'picot crown & join': { symmetry: 12, rounds: [centre('dc', 2), spokes1, { motif: 'picotjoin' }, { motif: 'solid' }] },
  'picot join of a picot edge': { symmetry: 8, rounds: [centre('dc', 2), { motif: 'solid' }, { motif: 'picot' }, { motif: 'picotjoin', params: { crown: 0 } }] },
  'spikes, 2 and 3 rounds down': { symmetry: 8, rounds: [centre('sc', 2), { motif: 'solid', params: { st: 'sc' } }, { motif: 'spikes' }, { motif: 'spikes', params: { depth: 3 } }] },
};

describe('3.13 layers: compile, round-trip, flat (v0.4.1), deterministic', () => {
  for (const [name, spec] of Object.entries(SPECS)) {
    it(name, () => {
      const r = generateDoily(spec, ps);
      roundTrips(r);
      const li = spec.rounds.findIndex((x) => ['leaves', 'rose', 'picotjoin', 'spikes'].includes(x.motif));
      const layer = spec.rounds[li];
      const own = r.rounds.filter((x) => x.source === li && !x.auto);
      expect(own.length, `${name}: all its rounds placed`).toBe(MOTIFS[layer.motif].span?.(layer.params ?? {}) ?? 1);
      for (const x of r.rounds) expect(x.class, `${name} Rnd ${x.number}: ${x.message}`).toBe('flat');
      // no warning about its own rounds (long loops behind petals are by design)
      expect(r.warnings.filter((w) => own.some((x) => w.startsWith(`Rnd ${x.number} `))), r.warnings.join('\n')).toEqual([]);
      expect(generateDoily(spec, ps).text).toBe(r.text);
    });
  }
});

describe('3.13 layers: counts and verdicts', () => {
  it('leaves: one leaf per place used, points by the v0.4.1 rule, the join flat at nominal loops', () => {
    const r = generateDoily(SPECS['leaves, two rings, sl st finish'], ps);
    const own = r.rounds.filter((x) => x.motif === 'leaves');
    expect(own.map((x) => x.step)).toEqual([0, 1, 2, 3, 4]);
    const f = r.flatness!.rounds;
    for (const x of own.slice(0, 4)) expect(f[x.number - 1].fit?.kind, x.text).toBe('points');
    // 16 ch-1 spaces: 8 leaves in each ring, 8 + 8 tips joined
    const L = Number(own[0].params.ch);
    expect(r.pattern!.graph.rounds[own[0].number - 1].stitchCount).toBe(8 * L);
    expect(own[4].text).toMatch(/\(16 sc, 16 ch-\d+ sps\)/);
    // the second ring works into the round under the first (its own cursor), the finish along the other side
    expect(own[2].text).toMatch(/of Rnd 2/);
    expect(own[1].text).toMatch(/dc in other side of next \d+ ch, ch 1, sk other side of next ch, sl st in blo of next \d+ sts/);
  });
  it('layered petals: petals scallop over their loops, loops behind into the round below, each tier larger', () => {
    const r = generateDoily(SPECS['layered petals (fan)'], ps);
    const own = r.rounds.filter((x) => x.motif === 'rose');
    const f = r.flatness!.rounds;
    const petals = own.filter((x) => (x.step ?? 0) % 2 === 0);
    for (const x of petals) expect(f[x.number - 1].fit?.kind, x.text).toBe('scallop');
    const fills = petals.map((x) => Number(x.params.fill));
    for (let i = 1; i < fills.length; i++) expect(fills[i]).toBeGreaterThan(fills[i - 1]);
    for (const x of own.filter((y) => (y.step ?? 0) % 2 === 1)) expect(x.text).toMatch(new RegExp(`sc in next st of Rnd ${x.number - 2}, ch \\d+`));
    // each tier's petals sit further out than the last
    const rho = petals.map((x) => f[x.number - 1].fit!.base);
    for (let i = 1; i < rho.length; i++) expect(rho[i]).toBeGreaterThan(rho[i - 1]);
  });
  it('picot join: one stitch into the middle picot of each crown', () => {
    const r = generateDoily(SPECS['picot crown & join'], ps);
    const join = r.rounds.find((x) => x.motif === 'picotjoin' && x.step === 1)!;
    expect(join.text).toMatch(/\*sk next picot, (sc|dc|tr) in next picot, sk next picot, ch \d+\* x12/);
  });
  it('spikes: one spike in every few stitches, going down 2 or 3 rounds', () => {
    const r = generateDoily(SPECS['spikes, 2 and 3 rounds down'], ps);
    const sp = r.rounds.filter((x) => x.motif === 'spikes' && x.params.every);
    expect(sp.map((x) => x.params.depth)).toEqual([2, 3]);
    expect(sp[0].text).toMatch(/in next st 2 rnds below/);
    expect(sp[1].text).toMatch(/in next st 3 rnds below/);
  });
});

describe('3.13 layers reproduce their vintage sources', () => {
  it('layered petals: Beeton D\'Oyley No. 1, pattern No. 2 (whole piece, 13 rounds)', () => {
    reproduces({
      symmetry: 6, rounds: [{ motif: 'centre', params: { style: 'spoked', st: 'sc', ch: 4, per: 1, ring: 'chain', ringCh: 6 } },
        { motif: 'rose', params: { petal: 'fan', tiers: 6, back: 1, 'fill@0': 4, 'ch@1': 6, 'fill@2': 6, 'ch@3': 8, 'fill@4': 8, 'ch@5': 10, 'fill@6': 10, 'ch@7': 12, 'fill@8': 12, 'ch@9': 14, 'fill@10': 14, 'ch@11': 14 } }],
    }, 'vintage-beeton-doyley-layered-rose-6', [1, 13], [1, 13]);
  });
  it('two-sided leaves: the 1888 Mat No. 21, rounds 1–6 (two rings of eight leaves)', () => {
    reproduces({
      symmetry: 8, rounds: [{ motif: 'centre', params: { style: 'solid', st: 'sc', per: 2, ring: 'chain', ringCh: 6 } }, spokes1,
        { motif: 'leaves', params: { ch: 10, shape: 'even', finish: 'slst', tiers: 2, join: 0, every: 2 } }],
    }, 'vintage-white-mat-leaves-8', [1, 6], [1, 6]);
  });
  it('picot crown & join: the 1888 wheel, rounds 3–4', () => {
    reproduces({
      symmetry: 12, rounds: [centre('dc', 2), spokes1,
        { motif: 'picotjoin', params: { crown: 1, tall: 'dc', picots: 3, picot: 4, a: 2, per: 1, st: 'sc', ch: 7 } }],
    }, 'vintage-white-wheel-12', [3, 4], [3, 4]);
  });
});
