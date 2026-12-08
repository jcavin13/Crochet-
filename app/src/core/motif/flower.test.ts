/**
 * Round three of the motif vocabulary: flower centres (popcorns, clusters, puffs or bobbles in the
 * ring, the chain spaces the corners) — four presets, random version 5, half and quarter motifs.
 * Also the guard for issue M12: the planner declares the shape at a third up to generator 2 (its own
 * copy, so old texts stay) and at half from generator 3; every preset and every version-6 draw has its
 * corners in at least half its polygon rounds, so the designer judges generator-3 texts at half
 * (`cornerShareOf`); the old draws below half are pinned as they are and judged at a third.
 */
import { describe, expect, it } from 'vitest';
import { compilePattern } from '../notation';
import { paramSetById } from '../params';
import { blanketParams } from '../blanket';
import { cornerShareOf, designMotif, MOTIF_PRESETS, partialMotif, partsFor, planMotif, plannerAccepts, randomMotif, type MotifDesign } from '.';
import { detectPolygon } from '../flatness';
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
  const share = (spec: Parameters<typeof planMotif>[0], P = W) => {
    const plan = planMotif(spec, P);
    if (!plan.n) return undefined;
    const poly = plan.rounds.filter((r, i) => r.poly && i >= plan.polyFrom && !(r.base && i === 0));
    return { guided: !!plan.guided, seen: poly.filter((r) => r.pred.guided?.found).length, of: poly.length };
  };
  const low = (x: ReturnType<typeof share>) => !!x && x.guided && 2 * x.seen < x.of;

  it('the planner declares the shape at a third up to generator 2, at half from generator 3', () => {
    expect([plannerAccepts(2, 2, 6), plannerAccepts(2, 1, 4), plannerAccepts(3, 2, 5), plannerAccepts(3, 3, 6), plannerAccepts(3, 0, 1)]).toEqual([true, false, false, true, false]);
  });

  it('every preset is declared, with its corners in at least half its polygon rounds (both yarns); so are seeds 1–60 of random versions 1–5', () => {
    const bad: string[] = [];
    for (const P of [W, DK]) for (const p of MOTIF_PRESETS) { const x = share(p.spec, P); if (x && (!x.guided || 2 * x.seen < x.of)) bad.push(`${p.id} ${P.id}`); }
    for (const version of [1, 2, 3, 4, 5] as const) for (let seed = 1; seed <= 60; seed++) if (low(share(randomMotif(seed, { version })))) bad.push(`v${version}:${seed}`);
    expect(bad).toEqual([]);
  }, 300_000);

  it('version 6, default draws 1–40 and octagon-only draws 1–30 (rounds 3–8; seeds 1–200 and 1–100 scanned): every polygon is declared, with its corners in at least half its polygon rounds, in both yarns', () => {
    const bad: string[] = [];
    const draws = [
      ...Array.from({ length: 40 }, (_, k) => [`v6:${k + 1}`, randomMotif(k + 1, { version: 6 })] as const),
      ...Array.from({ length: 30 }, (_, k) => [`oct v6:${k + 1}`, randomMotif(k + 1, { version: 6, shape: 'octagon', rounds: [3, 8] })] as const),
    ];
    for (const [label, spec] of draws) for (const P of [W, DK]) {
      const x = share(spec, P);
      if (x && (!x.guided || 2 * x.seen < x.of)) bad.push(`${label} ${P.id}: ${x.guided ? `${x.seen}/${x.of}` : 'not declared'}`);
    }
    expect(bad).toEqual([]);
  }, 600_000);

  it('the old draws below half stay as they are (their texts must not change): versions 1–2 seed 145, octagon-only v3 60 and 95, v4–v5 6, 45 and 60', () => {
    const oct = (seed: number, version: 3 | 4 | 5) => randomMotif(seed, { version, shape: 'octagon', rounds: [3, 8] });
    const got = [share(randomMotif(145, { version: 1 })), share(randomMotif(145, { version: 2 })), share(oct(60, 3)), share(oct(95, 3)), share(oct(6, 4)), share(oct(45, 4)), share(oct(60, 4)), share(oct(6, 5)), share(oct(45, 5)), share(oct(60, 5))]
      .map((x) => x && `${x.guided ? 'declared' : 'not declared'} ${x.seen}/${x.of}`);
    expect(got).toEqual(['declared 2/6', 'declared 2/6', 'declared 2/5', 'declared 3/7', 'declared 3/7', 'declared 1/3', 'declared 2/5', 'declared 3/7', 'declared 1/3', 'declared 2/5']);
  }, 300_000);
});

describe('the checker\'s declared-shape threshold per generator (M12)', () => {
  it('a third up to generator 2, half from generator 3', () => {
    expect([cornerShareOf(1), cornerShareOf(2), cornerShareOf(3)]).toEqual(['third', 'third', 'half']);
  });
  it('the old draws below half are judged at a third, so they stay polygons; at half they would be circles', () => {
    const oct = (seed: number, version: 3 | 4 | 5) => randomMotif(seed, { version, shape: 'octagon', rounds: [3, 8] });
    for (const [label, spec] of [['v1:145', randomMotif(145, { version: 1 })], ['oct v3:60', oct(60, 3)], ['oct v4:45', oct(45, 4)]] as const) {
      const d = designMotif(spec, W);
      expect(d.extras.flatness!.rule, label).toMatchObject({ shape: 'polygon', source: 'declared' });
      expect(detectPolygon(d.pattern!.graph, { corners: 'half' }), label).toBeNull();
    }
  }, 120_000);
  it('generator 3 judges its own text at half: the generator-3 polygon presets are declared polygons there', () => {
    // the M14 picot circles and fillers are gen 3 too, but circles: judged by the circle rule
    const gen3 = MOTIF_PRESETS.filter((x) => x.spec.gen === 3);
    expect(gen3.filter((x) => x.spec.shape !== 'circle').length).toBeGreaterThan(0);
    for (const p of gen3.filter((x) => x.spec.shape === 'circle')) expect(designMotif(p.spec, W).extras.flatness!.rule, p.id).toMatchObject({ shape: 'circle' });
    for (const p of gen3.filter((x) => x.spec.shape !== 'circle')) {
      const d = designMotif(p.spec, W);
      expect(d.extras.flatness!.rule, p.id).toMatchObject({ shape: 'polygon', source: 'declared' });
      expect(detectPolygon(d.pattern!.graph, { corners: 'half' })?.n, p.id).toBe(d.extras.plan.n);
    }
  }, 120_000);
});
