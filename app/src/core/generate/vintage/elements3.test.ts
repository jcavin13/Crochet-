// Design elements, round three (corpus batch 5): popcorn / puff rings, raised spike clusters worked
// two rounds down, turned ridge rounds, graduated points worked back from the hook, and two tiers of
// shells on loops (the star). Each compiles with zero diagnostics, round-trips through the notation
// printer (US and UK) to the same graph, makes the counts it says, is solved flat by the designers'
// rule, is deterministic, and with the vintage parameters reproduces its source rounds' signatures.
// The new presets and the version-3 sampler are checked here too; versions 1 and 2 are unchanged.
import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { compilePattern, parse, print } from '../../notation';
import { compile, stripSrc } from '../../graph';
import { buildSequences } from '../../symmetry';
import { roundSignature } from '../../mine/signature';
import { analyzeFlatness } from '../../flatness';
import { paramSetById } from '../../params';
import { generateDoily, MOTIFS, PRESETS, type DoilySpec, type GenerateResult, type MotifId, type RoundSpec } from '..';
import { GRAMMAR_V2, GRAMMAR_V3, grammarDoily } from '../testing/fuzz';
import { ELEMENT3_MOTIFS } from './elements3';

const ps = paramSetById('thread-10_1.5mm')!;
// a credited piece is a corpus file or a project (a multi-part piece under corpus/projects/)
const corpus = (slug: string) => {
  const at = (dir: string) => new URL(`../../../../../data/corpus/${dir}${slug}.cro`, import.meta.url);
  return readFileSync(existsSync(at('')) ? at('') : at('projects/'), 'utf8');
};

function sigs(text: string) {
  const c = compilePattern(text);
  expect(c.diagnostics.filter((d) => d.severity === 'error')).toEqual([]);
  const g = c.pattern!.graph;
  const s = buildSequences(g);
  return g.rounds.map((_, r) => roundSignature(g, r, s)!);
}
const brief = (x: ReturnType<typeof sigs>[number]) => ({ key: x.key, numbers: x.numbers, repeats: x.repeats });

/** Zero diagnostics, and the text survives parse → print → parse → compile (US and UK) to the same graph. */
function roundTrips(r: GenerateResult, spec: DoilySpec) {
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
  const uk = generateDoily({ ...spec, terms: 'UK' }, ps);
  expect(uk.diagnostics, uk.text).toEqual([]);
  expect(stripSrc(uk.pattern!).graph).toEqual(g);
}

const spoked: RoundSpec = { motif: 'centre', params: { style: 'spoked' } };
const solidC = (st: string): RoundSpec => ({ motif: 'centre', params: { style: 'solid', st } });

const SPECS: Record<string, { spec: DoilySpec; layer: MotifId }> = {
  'popcorn ring on solid': { layer: 'bumps', spec: { symmetry: 8, rounds: [solidC('dc'), { motif: 'solid' }, { motif: 'bumps' }, { motif: 'solid' }] } },
  'raised clusters, one tier': { layer: 'raised', spec: { symmetry: 6, rounds: [solidC('sc'), { motif: 'solid' }, { motif: 'solid' }, { motif: 'raised' }, { motif: 'solid' }] } },
  'raised clusters, two tiers': { layer: 'raised', spec: { symmetry: 6, rounds: [solidC('sc'), { motif: 'solid' }, { motif: 'solid' }, { motif: 'raised', params: { tiers: 2 } }, { motif: 'solid' }] } },
  'turned ridges (back loop)': { layer: 'ridges', spec: { symmetry: 8, rounds: [solidC('sc'), { motif: 'ridges' }, { motif: 'solid' }] } },
  'turned plain rounds (both loops)': { layer: 'ridges', spec: { symmetry: 6, rounds: [solidC('sc'), { motif: 'solid' }, { motif: 'ridges', params: { loop: 'both', rounds: 2 } }] } },
  'graduated points': { layer: 'gradpoints', spec: { symmetry: 11, rounds: [solidC('sc'), { motif: 'gradpoints' }] } },
  'graduated points (tr tops) after a solid round': { layer: 'gradpoints', spec: { symmetry: 8, rounds: [solidC('dc'), { motif: 'solid' }, { motif: 'gradpoints', params: { top: 'tr' } }] } },
  'two-tier star on loops': { layer: 'startier', spec: { symmetry: 5, rounds: [spoked, { motif: 'startier', params: { rounds: 3 } }] } },
  'star, four rounds, after mesh': { layer: 'startier', spec: { symmetry: 6, rounds: [spoked, { motif: 'mesh' }, { motif: 'startier', params: { rounds: 4 } }] } },
};

describe('round-three elements: compile, round-trip US/UK, flat, deterministic', () => {
  for (const [name, { spec, layer }] of Object.entries(SPECS)) {
    it(name, () => {
      const r = generateDoily(spec, ps);
      roundTrips(r, spec);
      const li = spec.rounds.findIndex((x) => x.motif === layer);
      const own = r.rounds.filter((x) => x.source === li && !x.auto);
      expect(own.length, `${name}: all its rounds placed\n${r.text}\n${r.warnings.join('\n')}`).toBe(MOTIFS[layer].span?.(own[0]?.params ?? spec.rounds[li].params ?? {}) ?? 1);
      for (const x of own) expect(x.motif).toBe(layer);
      for (const x of r.rounds) expect(x.class, `${name} Rnd ${x.number}: ${x.message}`).toBe('flat');
      const g = r.pattern!.graph;
      for (const x of own) expect(g.rounds[x.number - 1].stitchCount, x.text).toBe(x.stitches);
      expect(generateDoily(spec, ps).text).toBe(r.text);
    });
  }
});

describe('round-three elements: what each round says', () => {
  it('popcorn ring: popcorns, puffs or bobbles with chains or stitches between', () => {
    const r = generateDoily(SPECS['popcorn ring on solid'].spec, ps);
    expect(r.rounds.find((x) => x.motif === 'bumps')!.text).toMatch(/\bpc\b|\bpuff\b|-dc cl\b/);
    const pc = generateDoily({ symmetry: 8, rounds: [solidC('dc'), { motif: 'solid' }, { motif: 'bumps', params: { kind: 'pc' } }, { motif: 'solid' }] }, ps);
    expect(pc.diagnostics).toEqual([]);
    expect(pc.rounds.find((x) => x.motif === 'bumps')!.text).toMatch(/\bpc\b/);
  });
  it('raised clusters: plain rounds, then clusters worked two rounds down into the stitches below', () => {
    const r = generateDoily(SPECS['raised clusters, two tiers'].spec, ps);
    const own = r.rounds.filter((x) => x.motif === 'raised');
    expect(own.length).toBe(4);
    expect(own[1].text).toMatch(/-dc cl in next st 2 rnds below/);
    expect(own[3].text).toMatch(/-dc cl in next st 2 rnds below/);
    expect(own[0].text).not.toMatch(/rnds below/);
  });
  it('turned ridges: "turn" before the turning chain, sc in the back loop; the compiler walks them backwards', () => {
    const r = generateDoily(SPECS['turned ridges (back loop)'].spec, ps);
    const own = r.rounds.filter((x) => x.motif === 'ridges');
    expect(own.length).toBe(Number(own[0].params.rounds));
    for (const x of own) expect(x.text).toMatch(/: turn, ch [12], .*(sc|hdc) blo/);
    for (const x of own) expect(r.pattern!.graph.rounds[x.number - 1].turned).toBe(true);
    const both = generateDoily(SPECS['turned plain rounds (both loops)'].spec, ps);
    for (const x of both.rounds.filter((y) => y.motif === 'ridges')) { expect(x.text).toMatch(/: turn, ch/); expect(x.text).not.toMatch(/blo/); }
  });
  it('graduated points: sl st into the middle of each loop, then ch, back down from the hook sc → tallest; no join', () => {
    const r = generateDoily({ symmetry: 11, rounds: [solidC('sc'), { motif: 'gradpoints', params: { ch: 7, point: 5, top: 'dtr', per: 1 } }] }, ps);
    expect(r.diagnostics).toEqual([]);
    const last = r.rounds[r.rounds.length - 1];
    expect(last.text).toMatch(/\*sl st in 4th ch of next ch-7 sp, ch 5, sc in 2nd ch from hook, dc in next ch, tr in next ch, dtr in next ch\* x11, fasten off\./);
    expect(last.text).not.toMatch(/join/);
    expect(MOTIFS.gradpoints.judge).toBe('pointed');
  });
  it('the star: (sc, half dc, ch c, half dc, sc) points, then tiers of shells standing on ch loops', () => {
    const r = generateDoily(SPECS['two-tier star on loops'].spec, ps);
    const own = r.rounds.filter((x) => x.motif === 'startier');
    expect(own[0].text).toMatch(/\(sc, \d dc, ch \d, \d dc, sc\)|\(sc, dc, ch \d, dc, sc\)/);
    expect(own[1].text).toMatch(/ch \d \(loop\), \(\d dc, ch \d, \d dc\) in next ch-\d sp/);
  });
  it('every element has the metadata the UI needs and credits a corpus piece that exists', () => {
    for (const [id, m] of Object.entries(ELEMENT3_MOTIFS)) {
      expect(m.label.length, id).toBeGreaterThan(2);
      expect(m.blurb.length, id).toBeGreaterThan(10);
      for (const d of m.params) expect(d.values.length, `${id}.${d.key}`).toBeGreaterThan(0);
      expect(m.credit?.slug, id).toMatch(/^vintage-/);
      expect(corpus(m.credit!.slug!).length, id).toBeGreaterThan(50);
    }
  });
});

describe('round-three elements reproduce their vintage sources', () => {
  it("graduated points: Beeton's No. 280 rosette, rounds 1–3 exactly", () => {
    const r = generateDoily({ symmetry: 11, rounds: [{ motif: 'centre', params: { style: 'solid', st: 'sc', per: 4, ring: 'chain', ringCh: 22 } },
      { motif: 'gradpoints', params: { ch: 7, per: 1, point: 5, top: 'dtr' } }] }, ps);
    expect(r.diagnostics).toEqual([]);
    expect(sigs(r.text).map(brief)).toEqual(sigs(corpus('vintage-beeton-point-rosette-11')).slice(0, 3).map(brief));
  });
  it("two tiers of shells: The Lady's Crochet-Book star, rounds 1–4 (shape; rounds 1, 2 and 4 exactly)", () => {
    const r = generateDoily({ symmetry: 5, rounds: [{ motif: 'centre', params: { style: 'spoked', st: 'dc', ch: 5, per: 1, ring: 'chain', ringCh: 8 } },
      { motif: 'startier', params: { st: 'dc', half: 2, c: 3, tier: 3, ch: 5, gap: 2, rounds: 4 } }] }, ps);
    expect(r.diagnostics).toEqual([]);
    const a = sigs(r.text).slice(0, 4).map(brief);
    const b = sigs(corpus('vintage-lady-star-5')).slice(0, 4).map(brief);
    expect(a.map((x) => x.key)).toEqual(b.map((x) => x.key));
    for (const i of [0, 1, 3]) expect(a[i]).toEqual(b[i]);
  });
});

describe('round-three elements in the designer', () => {
  it('graduated points: the last round closes on itself without a join (no join, every anchor in its own scallop in order)', () => {
    const p = PRESETS.find((x) => x.id === 'point-rosette')!;
    const r = generateDoily(p.spec, ps);
    expect(r.diagnostics).toEqual([]);
    const g = r.pattern!.graph;
    const last = g.rounds.length - 1;
    expect(g.rounds[last].joined).toBe(false);
    expect(r.rounds[last].text).not.toMatch(/join/);
    const slips = g.nodes.filter((nd) => nd.round === last && nd.type === 'slst');
    expect(slips.length).toBe(p.spec.symmetry);
  });
  it('the new presets compile, are flat by the designer rule with no loose-loop rounds; v0.3 sees every round', () => {
    for (const id of ['ridged-rosette', 'raised-coaster', 'point-rosette', 'tiered-star']) {
      const p = PRESETS.find((x) => x.id === id)!;
      expect(p, id).toBeDefined();
      const r = generateDoily(p.spec, ps);
      expect(r.diagnostics, id).toEqual([]);
      for (const x of r.rounds) {
        expect(x.class, `${id} Rnd ${x.number}: ${x.message}`).toBe('flat');
        expect(x.slackOnly ?? false, `${id} Rnd ${x.number}: ${x.message}`).toBe(false);
      }
      const v3 = analyzeFlatness(r.pattern!.graph, ps, { rule: 'v0.3' });
      expect(v3.rounds.length).toBe(r.rounds.length);
      expect(r.rounds.some((x) => x.motif in ELEMENT3_MOTIFS), id).toBe(true);
    }
  });
});

// the first "surprise me" grammar (versions 1–3), kept as a test input since generators v7 (testing/fuzz.ts)
describe('the round grammar: version 3 draws the new elements, versions 1 and 2 are unchanged', () => {
  it('version 3 is version 2 plus new weights; versions 1 and 2 never draw the new elements', () => {
    for (const k of Object.keys(GRAMMAR_V2) as MotifId[]) for (const [m, w] of Object.entries(GRAMMAR_V2[k])) expect(GRAMMAR_V3[k][m as MotifId]).toBe(w);
    for (let seed = 1; seed <= 40; seed++) {
      for (const version of [1, 2] as const) {
        const a = grammarDoily(seed, { version }, { raw: true });
        for (const r of a.rounds) expect(Object.keys(ELEMENT3_MOTIFS)).not.toContain(r.motif);
      }
    }
  });
  it('version 3 draws them, and every draw compiles with zero errors and the US/UK texts agree', () => {
    const seen = new Set<string>();
    for (let seed = 1; seed <= 40; seed++) {
      const spec = grammarDoily(seed, { version: 3, params: ps }, { raw: true });
      for (const r of spec.rounds) seen.add(r.motif);
      const r = generateDoily(spec, ps);
      expect(r.diagnostics, `seed ${seed}`).toEqual([]);
      const uk = generateDoily({ ...spec, terms: 'UK' }, ps);
      expect(uk.diagnostics, `seed ${seed} UK`).toEqual([]);
      expect(stripSrc(uk.pattern!).graph).toEqual(stripSrc(r.pattern!).graph);
    }
    expect(Object.keys(ELEMENT3_MOTIFS).filter((id) => seen.has(id)).length).toBeGreaterThanOrEqual(2);
  }, 180_000);
});
