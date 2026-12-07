// Vintage layers: with the vintage parameters each layer reproduces the signature of its source
// rounds exactly (core/mine signatures: structure and numbers), and on auto it compiles and solves
// flat across symmetry orders.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { compilePattern } from '../../notation';
import { buildSequences } from '../../symmetry';
import { roundSignature } from '../../mine/signature';
import { paramSetById } from '../../params';
import { generateDoily, MOTIFS, VINTAGE_ORDER, type DoilySpec, type MotifId, type RoundSpec } from '..';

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

/** Generated rounds `from..to` (1-based, inclusive) against vintage rounds `vfrom..` of `slug`. */
function reproduces(spec: DoilySpec, slug: string, gen: [number, number], vin: [number, number]) {
  const r = generateDoily(spec, ps);
  expect(r.diagnostics).toEqual([]);
  const a = sigs(r.text).slice(gen[0] - 1, gen[1]).map(brief);
  const b = sigs(corpus(slug)).slice(vin[0] - 1, vin[1]).map(brief);
  expect(a).toEqual(b);
  return r;
}

const centre = (st: string, per: number): RoundSpec => ({ motif: 'centre', params: { style: 'solid', st, per, ring: 'mr' } });
const solid = (st: string, inc: number): RoundSpec => ({ motif: 'solid', params: { st, inc } });

describe('vintage layers reproduce their source rounds', () => {
  it('covered arches: Beeton D\'Oyley No. 2, Pattern No. 1 (whole piece, 12 rounds)', () => {
    reproduces({
      symmetry: 8, rounds: [centre('sc', 1), solid('sc', 1), solid('sc', 1), solid('sc', 0),
        { motif: 'covered', params: { ch: 5, per: 1, st: 'sc', anchor: 0, fill: 9, crest: 1, picot: 5 } },
        { motif: 'covered', params: { ch: 11, per: 1, st: 'sc', anchor: 0, fill: 15, crest: 1, picot: 5 } },
        { motif: 'covered', params: { ch: 17, per: 1, st: 'sc', anchor: 0, fill: 21 } }],
    }, 'vintage-beeton-doyley-rosette-8', [1, 12], [1, 12]);
  });
  it('covered arches from the ring: Beeton D\'Oyley No. 5, Pattern No. 1 (rounds 1–4)', () => {
    reproduces({
      symmetry: 6, rounds: [
        { motif: 'covered', params: { ch: 7, per: 1, ringCh: 8, st: 'sc', anchor: 0, fill: 11 } },
        { motif: 'covered', params: { ch: 9, per: 2, st: 'sc', anchor: 0, fill: 13 } }],
    }, 'vintage-beeton-doyley-rosette-6', [1, 4], [1, 4]);
  });
  it('deep loop net: Priscilla Fig. 42, rounds 15–20', () => {
    reproduces({
      symmetry: 16, rounds: [centre('dc', 1), solid('dc', 1), solid('dc', 2), solid('dc', 4), solid('dc', 4), solid('dc', 3),
        { motif: 'net', params: { ch: 12, per: 3, grow: 0, rounds: 6 } }],
    }, 'vintage-priscilla-plate-doily-15', [7, 12], [15, 20]);
  });
  it('star-point wedges: Priscilla Fig. 88 star medallion, rounds 6–10', () => {
    reproduces({
      symmetry: 8, rounds: [centre('dc', 2), solid('dc', 2), solid('dc', 4), solid('dc', 8),
        { motif: 'wedges', params: { st: 'dc', width: 12, ch: 5, rounds: 5, 'taper@1': 0, 'taper@2': 0, 'taper@3': 4, 'taper@4': 4 } }],
    }, 'vintage-priscilla-star-medallion-8', [5, 9], [6, 10]);
  });
  it('star-point wedges in sc: Priscilla Fig. 3, rounds 9–12', () => {
    reproduces({
      symmetry: 16, rounds: [centre('sc', 1), solid('sc', 1), solid('sc', 2), solid('sc', 4), solid('sc', 4),
        { motif: 'wedges', params: { st: 'sc', width: 7, ch: 5, rounds: 4, 'taper@1': 2, 'taper@2': 2, 'taper@3': 1 } }],
    }, 'vintage-priscilla-irish-doily-16', [6, 9], [9, 12]);
  });
  it('widening wedges: Priscilla Fig. 42, rounds 5–8', () => {
    reproduces({
      symmetry: 15, rounds: [centre('dc', 2), solid('sc', 2), { motif: 'mesh', params: { ch: 5, per: 1 } },
        { motif: 'widen', params: { st: 'dc', size: 5, ch: 3, per: 1, gap: 'v', close: 2, rounds: 3 } }],
    }, 'vintage-priscilla-plate-doily-15', [3, 6], [5, 8]);
  });
  it('picot-studded loops: Priscilla Fig. 3, rounds 6 and 13', () => {
    reproduces({
      symmetry: 16, rounds: [centre('dc', 1), solid('dc', 1), solid('dc', 2), solid('dc', 1),
        { motif: 'picotloops', params: { picots: 4, ch: 2, mid: 7, picot: 5, per: 1 } }],
    }, 'vintage-priscilla-irish-doily-16', [5, 5], [6, 6]);
    // round 13 sits on the star-point wedges of rounds 9–12 (the wedges layer reproduces those)
    reproduces({
      symmetry: 16, rounds: [centre('sc', 1), solid('sc', 1), solid('sc', 2), solid('sc', 4), solid('sc', 4),
        { motif: 'wedges', params: { st: 'sc', width: 7, ch: 5, rounds: 4, 'taper@1': 2, 'taper@2': 2, 'taper@3': 1 } },
        { motif: 'picotloops', params: { picots: 1, ch: 3, mid: 0, picot: 5 } }],
    }, 'vintage-priscilla-irish-doily-16', [6, 10], [9, 13]);
  });
  it('trefoil crown: Kerzman rosette, rounds 3–4', () => {
    reproduces({
      symmetry: 8, rounds: [centre('sc', 1), solid('sc', 1), { motif: 'spokes', params: { st: 'dc', ch: 5, per: 1 } },
        { motif: 'trefoil', params: { st: 'dc', picots: 3, picot: 5, ch: 3 } }],
    }, 'vintage-kerzman-rosette-8', [1, 4], [1, 4]);
  });
  it('chain points: Beeton D\'Oyley No. 6, Pattern No. 1, round 10', () => {
    reproduces({
      symmetry: 16, rounds: [centre('sc', 1), solid('sc', 1), solid('sc', 1), solid('sc', 3),
        { motif: 'points', params: { ch: 7, tall: 'tr', per: 1 } }],
    }, 'vintage-beeton-doyley-star-16', [5, 5], [10, 10]);
  });
  it('gathered clusters: Priscilla Fig. 88 star medallion, round 4', () => {
    reproduces({
      symmetry: 16, rounds: [centre('dc', 1), solid('dc', 1), solid('dc', 2),
        { motif: 'gathered', params: { base: 'tr', legs: 3, ch: 6, per: 1 } }],
    }, 'vintage-priscilla-star-medallion-8', [4, 4], [4, 4]);
  });
  it('web & picot arches: Beeton D\'Oyley No. 4, pattern No. 6 (whole piece, 7 rounds)', () => {
    reproduces({
      symmetry: 11, rounds: [centre('sc', 2), solid('sc', 0), solid('sc', 1),
        { motif: 'webarches', params: { st: 'dc', pairs: 2, per: 1, picot: 3, bar: 4, 'ch@0': 5, 'fill@1': 3, 'ch@2': 7, 'fill@3': 4 } }],
    }, 'vintage-beeton-doyley-rosette-11', [1, 7], [1, 7]);
  });
  it('gap shells: Priscilla Fig. 67, rounds 1–4 (a shell in the middle gap of each group, a sl st in the gap between)', () => {
    const r = reproduces({
      symmetry: 6, rounds: [{ motif: 'centre', params: { style: 'solid', st: 'sc', per: 2, ring: 'chain', ringCh: 4 } },
        { motif: 'covered', params: { ch: 3, per: 1, st: 'dc', form: 'solid', anchor: 0, fill: 6 } },
        { motif: 'gapshells', params: { st: 'dc', size: 12, per: 1 } }],
    }, 'vintage-priscilla-gap-shell-rosette-6', [1, 4], [1, 4]);
    expect(r.text).toMatch(/12 dc between next 2 sts, sk 2 sts, sl st between next 2 sts/);
  });
  it('pair wheel: Priscilla Fig. 76, rounds 1–5 (spokes on the fans\' stitches, then pairs with the 7th space missed)', () => {
    const r = reproduces({
      symmetry: 6, rounds: [{ motif: 'centre', params: { style: 'solid', st: 'dc', per: 3, ring: 'chain', ringCh: 8 } },
        { motif: 'vstitch', params: { gap: 3, ch: 2, per: 1 } },
        { motif: 'shells', params: { size: 7, gap: 0, ch: 1, alt: 0, per: 1 } },
        { motif: 'spokes', params: { st: 'dc', ch: 1, per: 7 } },
        { motif: 'shells', params: { size: 2, gap: 0, ch: 1, alt: 0, per: 6 } }],
    }, 'vintage-priscilla-pair-wheel-6', [1, 5], [1, 5]);
    expect(r.text).toMatch(/Rnd 4: .*dc in next st, ch 1, .*sk next ch-1 sp/);
  });
  it('pointed mesh: Beeton D\'Oyley No. 5, pattern No. 3, rounds 5–6', () => {
    reproduces({
      symmetry: 17, rounds: [centre('sc', 2), solid('sc', 2),
        { motif: 'spokes', params: { st: 'dc', ch: 1, per: 2 } },
        { motif: 'pointmesh', params: { point: 5, bar: 1, every: 2 } }],
    }, 'vintage-beeton-doyley-rosette-4', [3, 4], [5, 6]);
  });
});

/** A prefix that leaves a solid round of about 8 stitches per repeat (n-fold), or a lace one. */
function prefix(id: MotifId, n = 8): RoundSpec[] {
  const m = MOTIFS[id];
  // granny corners need one corner space per repeat: they go on a granny centre (or on themselves)
  if (id === 'corners') return [{ motif: 'centre', params: { style: 'granny', st: 'dc' } }];
  const base: RoundSpec[] = [{ motif: 'centre', params: { style: 'solid', st: 'dc' } }];
  for (let k = 0; k < Math.max(2, Math.ceil((8 * n) / 12)); k++) base.push({ motif: 'solid', params: { st: 'dc' } });
  if (!m.accepts.includes('solid')) return [...base, { motif: 'spokes', params: { st: 'dc' } }];
  return base;
}

describe('vintage layers compile and solve flat on auto', () => {
  for (const id of VINTAGE_ORDER) {
    it(`${id}: flat across symmetry orders`, () => {
      for (const n of [5, 6, 8, 12]) {
        const spec: DoilySpec = { symmetry: n, rounds: [...prefix(id, n), { motif: id }] };
        const r = generateDoily(spec, ps);
        expect(r.diagnostics, `${id} ${n}-fold`).toEqual([]);
        const own = r.rounds.filter((x) => x.motif === id);
        expect(own.length, `${id} ${n}-fold placed`).toBeGreaterThan(0);
        expect((MOTIFS[id].span?.({}) ?? 1), `${id} span`).toBe(own.length);
        for (const x of own) expect(x.class, `${id} ${n}-fold rnd ${x.number}: ${x.message}`).toBe('flat');
      }
    });
  }
  it('credits every vintage layer and writes the credit into the notes', () => {
    for (const id of VINTAGE_ORDER) expect(MOTIFS[id].credit?.slug).toMatch(/^vintage-/);
    const r = generateDoily({ symmetry: 8, rounds: [...prefix('covered'), { motif: 'covered' }] }, ps);
    expect(r.text).toMatch(/notes: .*covered arches after Beeton's Book of Needlework, 1870, D'Oyley No\. 5, Pattern No\. 1/);
  });
});

describe('vintage layers in the suggestions', () => {
  it('offers the vintage layers that fit, each solved flat', async () => {
    const { suggestNext } = await import('..');
    const spec: DoilySpec = { symmetry: 8, rounds: [{ motif: 'centre', params: { style: 'solid', st: 'dc' } }, { motif: 'solid' }, { motif: 'solid' }, { motif: 'solid' }] };
    const s = suggestNext(spec, ps, { motifs: [...VINTAGE_ORDER], motifsOnly: true });
    expect(s.finish).toEqual([]);
    const ids = s.motifs.map((m) => m.add[m.add.length - 1].motif);
    for (const id of ['covered', 'wedges', 'points', 'gathered']) expect(ids).toContain(id);
    expect(s.motifs.filter((m) => m.flat).length).toBeGreaterThanOrEqual(4);
  });
});
