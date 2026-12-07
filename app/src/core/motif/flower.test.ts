/**
 * Round three of the motif vocabulary: flower centres (popcorns, clusters, puffs or bobbles in the
 * ring, the chain spaces the corners) — four presets, random version 5, half and quarter motifs.
 * Also the guard for issue M12: every motif the designer makes has its corners in at least half of
 * its polygon rounds, so the checker's guided acceptance can be raised from a third to a half.
 */
import { describe, expect, it } from 'vitest';
import { compilePattern } from '../notation';
import { paramSetById } from '../params';
import { blanketParams } from '../blanket';
import { designMotif, MOTIF_PRESETS, partialMotif, partsFor, planMotif, randomMotif, type MotifDesign } from '.';
import { DEFAULT_SPEC, checkProject, planLayout, sampleMotifs } from './layout';

const W = paramSetById('worsted-4_5.0mm')!;
const DK = paramSetById('dk-3_4.0mm')!;
const FLOWERS = ['popcorn-flower-square', 'cluster-flower-square', 'puff-flower-hexagon', 'bobble-flower-octagon'];
const clean = (text: string) => compilePattern(text).diagnostics.filter((x) => x.severity !== 'info').map((x) => x.message);

describe('flower centres', () => {
  it('the presets compile, lie flat and are seen as their polygon, in both yarns', () => {
    for (const P of [W, DK]) for (const id of FLOWERS) {
      const d = designMotif(MOTIF_PRESETS.find((p) => p.id === id)!.spec, P);
      expect(clean(d.text), id).toEqual([]);
      expect(d.flat, id).toBe(true);
      expect(d.extras.flatness!.polygon?.n, id).toBe(d.extras.plan.n);
      expect(d.text, id).toMatch(/^Rnd 1[^\n]*\*(pc|3-dc cl|puff|5-dc cl) in ring, ch \d\* x\d+/m);
    }
  });
  it('half and quarter motifs start with half a flower and keep the full edges', () => {
    for (const id of FLOWERS) {
      const d = designMotif(MOTIF_PRESETS.find((p) => p.id === id)!.spec, W);
      for (const part of partsFor(d.shape)) {
        const h = partialMotif(d, part, W)!;
        expect(clean(h.text), `${id} ${part}`).toEqual([]);
        expect(h.text).toMatch(/^Row 1[^\n]*(pc|cl|puff) in ring/m);
        for (const f of h.edge.parts!.filter((p) => p.kind === 'full')) expect(f.stitches, `${id} ${part}`).toBe(d.edge.stitchesPerSide);
      }
    }
  });
  it('random version 5 draws flower centres; every one compiles and lies flat', () => {
    let n = 0;
    for (let seed = 1; seed <= 200; seed++) {
      const s = randomMotif(seed, { version: 5 });
      expect(s.gen).toBe(2);
      if (!s.layers.some((l) => l.kind === 'flower-start')) continue;
      n++;
      const d = designMotif(s, W);
      expect(clean(d.text), `${seed}`).toEqual([]);
      expect(d.flat, `${seed}`).toBe(true);
      expect(d.extras.flatness!.polygon, `${seed}`).toBeTruthy();
    }
    expect(n).toBeGreaterThan(10);
  }, 240_000);
  it('a flower square joins as you go in a layout, with a compiled picot border', () => {
    const P = blanketParams('worsted-4_5.0mm');
    const d = { ...designMotif(MOTIF_PRESETS.find((p) => p.id === 'popcorn-flower-square')!.spec, P), id: 'flower' } as MotifDesign;
    for (const method of ['jayg', 'sc-ridge'] as const) {
      const spec = { ...DEFAULT_SPEC, tiling: 'square-grid' as const, region: { kind: 'rect' as const, cols: 3, rows: 2 }, kinds: { A: { designs: [{ id: 'flower', weight: 1, colorways: [] }], blocks: 'checkerboard' as const } }, join: { method, color: 'E' }, border: { enabled: true, rounds: [{ kind: 'sc' as const, color: 'E' }, { kind: 'picot' as const, color: 'A' }] } };
      const c = checkProject(planLayout(spec, [d, ...sampleMotifs()], P), { params: P });
      expect(c.status, method).toBe('ok');
      expect(c.emit.fallbacks, method).toEqual([]);
      expect(c.border.compiled && c.border.words.length === 0, method).toBe(true);
    }
  }, 120_000);
  it('versions 1–4 never draw one', () => {
    for (const version of [1, 2, 3, 4] as const) for (let seed = 1; seed <= 100; seed++) expect(randomMotif(seed, { version }).layers.some((l) => l.kind === 'flower-start')).toBe(false);
  });
});

describe('guided corners in at least half the polygon rounds (M12 guard)', () => {
  it('every preset and seeds 1–60 of each random version', () => {
    const low: string[] = [];
    const check = (label: string, spec: Parameters<typeof planMotif>[0]) => {
      const plan = planMotif(spec, W);
      if (!plan.n || !plan.guided) return;
      const poly = plan.rounds.filter((r, i) => r.poly && i >= plan.polyFrom && !(r.base && i === 0));
      const seen = poly.filter((r) => r.pred.guided?.found).length;
      if (2 * seen < poly.length) low.push(`${label}: ${seen}/${poly.length}`);
    };
    for (const p of MOTIF_PRESETS) check(p.id, p.spec);
    for (const version of [1, 2, 3, 4, 5] as const) for (let seed = 1; seed <= 60; seed++) check(`v${version}:${seed}`, randomMotif(seed, { version }));
    expect(low).toEqual([]);
  }, 300_000);
});
