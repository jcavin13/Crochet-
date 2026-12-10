// Design elements, round two: picot scallops, loop fringe, shell & loop, long-spoke wheel, mesh into
// the chains and the crab-stitch edge. Each compiles with zero diagnostics, round-trips through the
// notation printer (US and UK) to the same graph, makes the counts it says, is solved flat by the
// designers' rule, is deterministic, and with the vintage parameters reproduces its source rounds'
// signatures. The new presets and the version-2 sampler are checked here too; version 1 is unchanged.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { compilePattern, parse, print } from '../../notation';
import { compile, stripSrc } from '../../graph';
import { buildSequences } from '../../symmetry';
import { roundSignature } from '../../mine/signature';
import { analyzeFlatness } from '../../flatness';
import { paramSetById } from '../../params';
import { GRAMMAR, generateDoily, MOTIFS, PRESETS, suggestNext, type DoilySpec, type GenerateResult, type MotifId, type RoundSpec } from '..';
import { GRAMMAR_V2, grammarDoily } from '../testing/fuzz';
import { ELEMENT_MOTIFS } from './elements';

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
  // the UK text the generator writes compiles to the same graph too
  const uk = generateDoily({ ...spec, terms: 'UK' }, ps);
  expect(uk.diagnostics, uk.text).toEqual([]);
  expect(stripSrc(uk.pattern!).graph).toEqual(g);
}

const spoked: RoundSpec = { motif: 'centre', params: { style: 'spoked' } };
const solidC = (st: string): RoundSpec => ({ motif: 'centre', params: { style: 'solid', st } });

const SPECS: Record<string, { spec: DoilySpec; layer: MotifId }> = {
  'picot scallops on loops': { layer: 'picotarch', spec: { symmetry: 6, rounds: [spoked, { motif: 'mesh' }, { motif: 'picotarch' }] } },
  'picot scallops, three picots, on arches': { layer: 'picotarch', spec: { symmetry: 5, rounds: [spoked, { motif: 'mesh' }, { motif: 'arches' }, { motif: 'picotarch', params: { picots: 3 } }] } },
  'picot scallops with an sc on bars between': { layer: 'picotarch', spec: { symmetry: 8, rounds: [solidC('dc'), { motif: 'solid' }, { motif: 'spokes' }, { motif: 'mesh' }, { motif: 'picotarch', params: { bar: 2 } }] } },
  'loop fringe on solid': { layer: 'fringe', spec: { symmetry: 8, rounds: [solidC('sc'), { motif: 'solid' }, { motif: 'solid' }, { motif: 'fringe' }] } },
  'loop fringe on loops': { layer: 'fringe', spec: { symmetry: 6, rounds: [spoked, { motif: 'mesh' }, { motif: 'fringe' }] } },
  'shell & loop, fans only': { layer: 'shellloop', spec: { symmetry: 6, rounds: [spoked, { motif: 'mesh' }, { motif: 'shellloop' }] } },
  'shell & loop with its crown': { layer: 'shellloop', spec: { symmetry: 6, rounds: [solidC('dc'), { motif: 'solid' }, { motif: 'shellloop', params: { crown: 1, open: 1, size: 3, st: 'tr' } }, { motif: 'mesh' }] } },
  'long-spoke wheel (dtr)': { layer: 'wheel', spec: { symmetry: 8, rounds: [solidC('dc'), { motif: 'solid' }, { motif: 'wheel', params: { st: 'dtr' } }, { motif: 'mesh' }] } },
  'long-spoke wheel, trtr between the stitches, covered': { layer: 'wheel', spec: { symmetry: 10, rounds: [solidC('dc'), { motif: 'solid' }, { motif: 'wheel', params: { st: 'trtr', between: 1, cover: 1 } }, { motif: 'mesh' }] } },
  'mesh into the chains': { layer: 'chainmesh', spec: { symmetry: 8, rounds: [spoked, { motif: 'mesh' }, { motif: 'mesh' }, { motif: 'chainmesh' }, { motif: 'mesh' }] } },
  'crab edge on solid': { layer: 'crab', spec: { symmetry: 8, rounds: [solidC('dc'), { motif: 'solid' }, { motif: 'crab' }] } },
  'crab edge on loops': { layer: 'crab', spec: { symmetry: 6, rounds: [spoked, { motif: 'mesh' }, { motif: 'crab' }] } },
};

describe('round-two elements: compile, round-trip US/UK, flat, deterministic', () => {
  for (const [name, { spec, layer }] of Object.entries(SPECS)) {
    it(name, () => {
      const r = generateDoily(spec, ps);
      roundTrips(r, spec);
      const li = spec.rounds.findIndex((x) => x.motif === layer);
      const own = r.rounds.filter((x) => x.source === li && !x.auto);
      expect(own.length, `${name}: all its rounds placed`).toBe(MOTIFS[layer].span?.(spec.rounds[li].params ?? {}) ?? 1);
      for (const x of own) expect(x.motif).toBe(layer);
      for (const x of r.rounds) expect(x.class, `${name} Rnd ${x.number}: ${x.message}`).toBe('flat');
      // the compiled counts are the ones the text announces (the compiler checks every annotation)
      const g = r.pattern!.graph;
      for (const x of own) expect(g.rounds[x.number - 1].stitchCount, x.text).toBe(x.stitches);
      expect(generateDoily(spec, ps).text).toBe(r.text);
    });
  }
});

describe('round-two elements: what each round says', () => {
  it('picot scallops: (n sc, picot, …, n sc) in every loop; a bigger middle picot on request', () => {
    const r = generateDoily({ symmetry: 6, rounds: [spoked, { motif: 'mesh', params: { ch: 8 } }, { motif: 'picotarch', params: { picots: 3, fill: 2, picot: 5, mid: 7 } }] }, ps);
    expect(r.diagnostics).toEqual([]);
    expect(r.rounds[2].text).toMatch(/\(2 sc, ch-5 picot, 2 sc, ch-7 picot, 2 sc, ch-5 picot, 2 sc\) in next ch-8 sp/);
    expect(r.rounds[2].text).toMatch(/\(48 sc, 18 picot\)/);
  });
  it('picot scallops are not worked over short loops (every space at least ch 3)', () => {
    const r = generateDoily({ symmetry: 8, rounds: [solidC('dc'), { motif: 'spokes', params: { ch: 1 } }, { motif: 'picotarch' }] }, ps);
    const own = r.rounds.find((x) => x.motif === 'picotarch');
    expect(own).toBeDefined();
    // a round of loops went in first
    expect(r.rounds[r.rounds.indexOf(own!) - 1].auto).toBe(true);
  });
  it('loop fringe: (sc, ch L, sc) in a stitch; judged as a pointed round by its sc and bars', () => {
    const r = generateDoily({ symmetry: 8, rounds: [solidC('sc'), { motif: 'fringe', params: { ch: 5, every: 1, bar: 1 } }] }, ps);
    expect(r.rounds[1].text).toMatch(/\(sc, ch 5, sc\) in next st, ch 1/);
    expect(MOTIFS.fringe.judge).toBe('pointed');
  });
  it('shell & loop crown: a V on the middle stitch of each fan, (sc, ch t, sc) in each loop', () => {
    const r = generateDoily(SPECS['shell & loop with its crown'].spec, ps);
    const crown = r.rounds.find((x) => x.motif === 'shellloop' && x.step === 1)!;
    expect(crown.text).toMatch(/\(2 tr, ch \d, 2 tr\) in next st, ch \d, sk 1 st, \(sc, ch \d, sc\) in next ch-\d sp/);
  });
  it('long-spoke wheel: trtr between the stitches (notation 3.13), UK qtr; the cover skips the spokes or works on them', () => {
    const r = generateDoily(SPECS['long-spoke wheel, trtr between the stitches, covered'].spec, ps);
    const sp = r.rounds.find((x) => x.motif === 'wheel' && !x.step)!;
    expect(sp.text).toMatch(/trtr between next 2 sts, ch \d+/);
    expect(generateDoily({ ...SPECS['long-spoke wheel, trtr between the stitches, covered'].spec, terms: 'UK' }, ps).text).toMatch(/qtr between next 2 sts/);
    const on = generateDoily({ symmetry: 8, rounds: [solidC('dc'), { motif: 'solid' }, { motif: 'wheel', params: { st: 'dtr', cover: 1, spoke: 1 } }] }, ps);
    expect(on.rounds[on.rounds.length - 1].text).toMatch(/sc in next st, \d+ sc in next ch-\d+ sp/);
  });
  it('mesh into the chains: stitches into single chains of each loop (1st, then "same sp")', () => {
    const r = generateDoily({ symmetry: 8, rounds: [spoked, { motif: 'mesh', params: { ch: 6 } }, { motif: 'chainmesh', params: { k: 3, st: 'dc', ch: 2 } }] }, ps);
    expect(r.diagnostics).toEqual([]);
    expect(r.rounds[2].text).toMatch(/\*dc in 1st ch of next ch-6 sp, ch 2, dc in 3rd ch of same sp, ch 2, dc in 5th ch of same sp, ch 2\* x8/);
  });
  it('crab edge: ch 1, do not turn, rsc walking the round below backwards (UK rdc); always the last round', () => {
    const r = generateDoily(SPECS['crab edge on solid'].spec, ps);
    const last = r.rounds[r.rounds.length - 1];
    expect(last.text).toMatch(/^Rnd 3: ch 1, do not turn, \*rsc in next \d+ sts, 2 rsc in next st\* x8, join, fasten off\./);
    expect(r.pattern!.graph.rounds[2].reversed).toBe(true);
    expect(generateDoily({ ...SPECS['crab edge on solid'].spec, terms: 'UK' }, ps).text).toMatch(/rdc in next/);
    const mid = generateDoily({ symmetry: 8, rounds: [solidC('dc'), { motif: 'crab' }, { motif: 'solid' }] }, ps);
    expect(mid.rounds.some((x) => x.motif === 'crab')).toBe(false);
    expect(mid.warnings.join(' ')).toMatch(/crab-stitch edge can only be the last round/);
  });
  it('every element has the metadata the UI needs; the vintage ones credit a corpus piece', () => {
    for (const [id, m] of Object.entries(ELEMENT_MOTIFS)) {
      expect(m.label.length, id).toBeGreaterThan(2);
      expect(m.blurb.length, id).toBeGreaterThan(10);
      for (const d of m.params) expect(d.values.length, `${id}.${d.key}`).toBeGreaterThan(0);
      if (id !== 'crab') expect(m.credit?.slug, id).toMatch(/^vintage-/);
    }
  });
});

describe('round-two elements reproduce their vintage sources', () => {
  it("picot scallops: Beeton's D'Oyley No. 6, pattern No. 3, rounds 1–2", () => {
    reproduces({ symmetry: 4, rounds: [{ motif: 'centre', params: { style: 'spoked', st: 'sc', ch: 11, per: 1, ring: 'chain', ringCh: 8 } }, { motif: 'picotarch', params: { picots: 3, fill: 3, picot: 5, mid: 0, bar: 0 } }] },
      'vintage-beeton-doyley-flower-4', [1, 2], [1, 2]);
  });
  it('loop fringe: the 1888 tea-cosy rosette, rounds 1–2', () => {
    reproduces({ symmetry: 8, rounds: [{ motif: 'centre', params: { style: 'solid', st: 'sc', per: 1, ring: 'chain', ringCh: 5 } }, { motif: 'fringe', params: { ch: 5, every: 1, bar: 1 } }] },
      'vintage-white-cosy-rosette-8', [1, 2], [1, 2]);
  });
  it("shell & loop: Beeton's D'Oyley No. 8, pattern No. 2, rounds 1–4 (fans, then the crown)", () => {
    reproduces({ symmetry: 6, rounds: [{ motif: 'centre', params: { style: 'solid', st: 'sc', per: 2, ring: 'chain', ringCh: 6 } }, { motif: 'mesh', params: { ch: 9, per: 1 } },
      { motif: 'shellloop', params: { st: 'dc', size: 3, open: 1, ch: 7, crown: 1, vch: 5, tie: 3, bar: 5 } }] },
    'vintage-beeton-doyley-fan-rosette-6', [1, 4], [1, 4]);
  });
  it("long-spoke wheel: Clark's coaster doily No. 221, rounds 1–3 (bars, then covered)", () => {
    reproduces({ symmetry: 11, rounds: [{ motif: 'centre', params: { style: 'solid', st: 'sc', per: 2, ring: 'chain', ringCh: 10 } },
      { motif: 'wheel', params: { st: 'dc', ch: 2, per: 1, between: 0, cover: 1, fill: 3, spoke: 0 } }] },
    'vintage-clark-coaster-doily-11', [1, 3], [1, 3]);
  });
  it('a big chain ring (more than 36 stitches) only when the ring and the count are both given', () => {
    const big = generateDoily({ symmetry: 11, rounds: [{ motif: 'centre', params: { style: 'solid', st: 'sc', per: 4, ring: 'chain', ringCh: 22 } }] }, ps);
    expect(big.diagnostics).toEqual([]);
    expect(big.text).toMatch(/Rnd 1: ch 22, join to form ring, ch 1, 44 sc in ring, join, fasten off\. \(44\)/);
    const free = generateDoily({ symmetry: 11, rounds: [{ motif: 'centre', params: { style: 'solid', st: 'sc', per: 4, ring: 'chain' } }] }, ps);
    expect(free.warnings.join(' ')).toMatch(/no way to work it here/);
  });
  it('mesh into the chains: the 1888 Mat No. 21, round 8 (dc in the 1st, 3rd and 5th ch of each ch-6)', () => {
    const r = generateDoily({ symmetry: 16, rounds: [spoked, { motif: 'mesh', params: { ch: 6, per: 1 } }, { motif: 'chainmesh', params: { st: 'dc', k: 3, ch: 2 } }] }, ps);
    expect(r.diagnostics).toEqual([]);
    const a = brief(sigs(r.text)[2]);
    const b = brief(sigs(corpus('vintage-white-mat-leaves-8'))[7]);
    expect(a.key).toBe(b.key);
    expect(a.repeats).toBe(b.repeats);
  });
});

describe('round-two elements in the designer', () => {
  it('the new presets are flat by the designer rule, with no loose-loop rounds, and compile', () => {
    for (const id of ['picot-scallops', 'victorian-fans', 'trtr-wheel', 'fringe-rosette', 'chain-lace', 'crab-coaster']) {
      const p = PRESETS.find((x) => x.id === id)!;
      const r = generateDoily(p.spec, ps);
      expect(r.diagnostics, id).toEqual([]);
      for (const x of r.rounds) {
        expect(x.class, `${id} Rnd ${x.number}: ${x.message}`).toBe('flat');
        expect(x.slackOnly ?? false, `${id} Rnd ${x.number}: ${x.message}`).toBe(false);
      }
      const v3 = analyzeFlatness(r.pattern!.graph, ps, { rule: 'v0.3' });
      expect(v3.rounds.length).toBe(r.rounds.length);
    }
  });
  it('finishing suggestions include picot scallops, a loop fringe and a crab edge', () => {
    const spec: DoilySpec = { symmetry: 8, rounds: [solidC('dc'), { motif: 'solid' }, { motif: 'spokes' }, { motif: 'mesh' }] };
    const s = suggestNext(spec, ps, { motifs: Object.keys(ELEMENT_MOTIFS) as MotifId[], motifsOnly: true });
    const ids = s.motifs.map((m) => m.add[m.add.length - 1].motif);
    for (const id of ['picotarch', 'fringe', 'chainmesh', 'crab']) expect(ids).toContain(id);
  });
});

// the first "surprise me" grammar (versions 1–3), kept as a test input since generators v7 (testing/fuzz.ts)
describe('the round grammar: version 2 draws the new elements, version 1 is unchanged', () => {
  it('version 1 (the default) never draws them; its weights are the old grammar', () => {
    for (let seed = 1; seed <= 40; seed++) {
      const a = grammarDoily(seed, {}, { raw: true });
      expect(grammarDoily(seed, { version: 1 }, { raw: true })).toEqual(a);
      for (const r of a.rounds) expect(Object.keys(ELEMENT_MOTIFS)).not.toContain(r.motif);
    }
    for (const k of Object.keys(GRAMMAR) as MotifId[]) for (const [m, w] of Object.entries(GRAMMAR[k])) expect(GRAMMAR_V2[k][m as MotifId]).toBe(w);
  });
  it('version 2 draws them, and every draw compiles with zero errors and the US/UK texts agree', () => {
    const seen = new Set<string>();
    for (let seed = 1; seed <= 40; seed++) {
      const spec = grammarDoily(seed, { version: 2, params: ps }, { raw: true });
      for (const r of spec.rounds) seen.add(r.motif);
      const r = generateDoily(spec, ps);
      expect(r.diagnostics, `seed ${seed}`).toEqual([]);
      const uk = generateDoily({ ...spec, terms: 'UK' }, ps);
      expect(uk.diagnostics, `seed ${seed} UK`).toEqual([]);
      expect(stripSrc(uk.pattern!).graph).toEqual(stripSrc(r.pattern!).graph);
    }
    for (const id of ['wheel', 'shellloop', 'chainmesh']) expect(seen, id).toContain(id);
    expect(['picotarch', 'fringe', 'crab'].some((id) => seen.has(id))).toBe(true);
  }, 120_000);
});
