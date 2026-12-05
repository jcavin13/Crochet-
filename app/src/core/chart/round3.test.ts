/**
 * Third chart quality pass (docs/issues.md C1, C2, C3, J4, S5):
 *  - picots drawn on top of the stitch they close into (C3);
 *  - tiers of a layered piece as a first-class view (C2);
 *  - a granny's corner ch-2 drawn apart at the corner (J4);
 *  - a 12-point snowflake's one-arm view not taller than a phone screen allows (S5);
 *  - border stitches next to a corner with legs of the usual length (C1).
 */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { compilePattern } from '../notation';
import { paramsFor, paramSetById } from '../params';
import type { Pattern } from '../graph';
import { generateSnowflake, randomSnowflake } from '../generate/snowflake';
import { designBlanket } from '../blanket';
import { specFromQuery } from '../../features/chart/swatch';
import { chartTiers, chartToSvg, layoutChart, levelBounds, symmetryWedge, tierLevels, tierOfRound, wedgeView } from './index';
import { analyzeSymmetry } from '../symmetry';

const CORPUS = fileURLToPath(new URL('../../../../data/corpus/', import.meta.url));
const compile = (text: string): Pattern => {
  const r = compilePattern(text);
  expect(r.pattern, r.diagnostics?.map((d) => d.message).join('; ')).toBeTruthy();
  return r.pattern!;
};
const corpus = (name: string) => compile(readFileSync(`${CORPUS}${name}.cro`, 'utf8'));
const lay = (p: Pattern) => layoutChart(p.graph, paramsFor(p));

describe('picots on top of the stitch they close into (C3)', () => {
  for (const st of ['sc', 'dc']) {
    it(`${st}, picot: the picot stands on the ${st}'s top, along it`, () => {
      const p = compile([
        'title: picot edge', 'params: worsted-4_5.0mm',
        'Rnd 1: ch 4, join to form ring, ch 3 (counts as dc), 11 dc in ring, join. (12)',
        `Rnd 2: ch 1, *${st} in next st, picot, ch 1* x12, join. (12 ${st}, 12 picots)`,
      ].join('\n'));
      const L = lay(p);
      const g = p.graph, R = g.rounds[1];
      let n = 0;
      for (let id = R.first; id <= R.last; id++) {
        if (g.nodes[id].type !== 'picot') continue;
        const s = id - 1;
        expect(g.nodes[s].type).toBe(st);
        const a = L.nodes[id], b = L.nodes[s];
        expect(Math.hypot(a.x - b.x, a.y - b.y), `picot ${id}`).toBeLessThan(1e-6);
        expect(Math.abs(Math.atan2(Math.sin(a.rot - b.rot), Math.cos(a.rot - b.rot)))).toBeLessThan(0.05);
        // its loop beyond the stitch's top, outward
        expect(Math.hypot(a.cx, a.cy)).toBeGreaterThan(Math.hypot(b.x, b.y));
        n++;
      }
      expect(n).toBe(12);
    });
  }
});

describe('tiers of a layered piece (C2)', () => {
  it('the layered rose: six tiers, each a ring worked behind and its petals', () => {
    const L = lay(corpus('vintage-beeton-doyley-layered-rose-6'));
    const T = chartTiers(L);
    expect(T.length).toBe(6);
    // every round with nodes in exactly one tier, in order
    const seen: number[] = [];
    for (const t of T) seen.push(...t.rounds);
    expect(seen).toEqual(L.rounds.map((r) => r.index));
    for (const t of T.slice(1)) expect(L.rounds[t.rounds[0]].behind).toBe(true);
    expect(T[2].label).toMatch(/^Tier 3 \(Rnds? /);
    expect(tierOfRound(T, T[3].rounds[0])).toBe(4);
    // tier 3 drawn, tier 2 ghosted, the rest left out
    const lv = tierLevels(L, T, 3);
    for (const n of L.nodes) {
      const k = tierOfRound(T, n.round);
      expect(lv[n.id], `node ${n.id}`).toBe(k === 3 ? 2 : k === 2 ? 1 : 0);
    }
    const b = levelBounds(L, lv)!;
    expect(b.maxX - b.minX).toBeLessThanOrEqual(L.bounds.maxX - L.bounds.minX + 1.5);
    // and the svg of one tier draws only it and the one in front
    const svg = chartToSvg(L, { tier: 3, legend: false });
    expect(svg).toContain('Tier 3 of 6');
  });

  it('the star of petals: five tiers', () => {
    expect(chartTiers(lay(corpus('vintage-beeton-doyley-star-petals-8'))).length).toBe(5);
  });

  it('a piece in one layer has no tiers', () => {
    expect(chartTiers(lay(corpus('granny-square-motif')))).toEqual([]);
    expect(chartTiers(lay(corpus('picot-coaster-24')))).toEqual([]);
  });

  it('the one-repeat view of a layered piece is a repeat, not one arm', () => {
    const p = corpus('vintage-beeton-doyley-star-petals-8');
    const W = symmetryWedge(lay(p), analyzeSymmetry(p.graph));
    expect(W).toBeTruthy();
    expect(W!.kind).toBe('repeat');
  });
});

describe('a granny square\'s corner chains (J4)', () => {
  it('the two ch of a corner ch-2 are drawn apart, not touching', () => {
    const p = corpus('granny-square-motif');
    const L = lay(p);
    const g = p.graph;
    const ring = (n: (typeof L.nodes)[number]) => Array.from({ length: 48 }, (_, i) => {
      const u = (i / 48) * 2 * Math.PI, k = Math.min(1, n.scale ?? 1);
      const ex = 0.25 * k * Math.cos(u), ey = 0.12 * Math.max(0.8, k) * Math.sin(u);
      return { x: n.x + ex * Math.cos(n.rot) - ey * Math.sin(n.rot), y: n.y + ex * Math.sin(n.rot) + ey * Math.cos(n.rot) };
    });
    let pairs = 0;
    for (let id = 1; id < g.nodes.length; id++) {
      if (g.nodes[id].type !== 'ch' || g.nodes[id - 1].type !== 'ch' || g.nodes[id].round !== g.nodes[id - 1].round || g.nodes[id].round === 0) continue;
      const A = ring(L.nodes[id - 1]), B = ring(L.nodes[id]);
      let gap = Infinity;
      for (const a of A) for (const b of B) gap = Math.min(gap, Math.hypot(a.x - b.x, a.y - b.y));
      expect(gap, `ch ${id - 1}–${id}`).toBeGreaterThan(0.16);
      pairs++;
    }
    expect(pairs).toBeGreaterThanOrEqual(16);
  });
});

describe('a 12-point snowflake\'s one-arm view (S5)', () => {
  it('is cropped no narrower than 0.62 × its height (fills a phone screen)', () => {
    const params = paramSetById('thread-10_1.5mm')!;
    for (const seed of [9201, 17, 4242]) {
      const { pattern } = generateSnowflake(randomSnowflake(seed, { points: 12 }), params);
      const L = layoutChart(pattern!.graph, params);
      const W = wedgeView(L, 12);
      expect(W).toBeTruthy();
      const b = W!.bounds;
      expect(b.maxX - b.minX, `seed ${seed}`).toBeGreaterThanOrEqual(0.62 * (b.maxY - b.minY) - 1e-6);
    }
  });
});

describe('border stitches next to a corner (C1)', () => {
  it('legs no longer than ~1.15 × the round\'s usual length for the stitch', () => {
    for (const q of ['rect:ripple:sc,sc', 'rect:dc:sc,sc']) {
      const d = designBlanket(specFromQuery(new URLSearchParams(`blanket=${q}`))!, undefined, { fullLimit: 0 });
      const L = layoutChart(d.swatch!.graph, d.params);
      for (const R of L.rounds) {
        if (!R.border || R.first < 0) continue;
        const byType = new Map<string, number[]>();
        const len = (id: number) => { const n = L.nodes[id]; return Math.hypot(n.x - n.legs[0].x, n.y - n.legs[0].y); };
        for (let id = R.first; id <= R.last; id++) {
          const n = L.nodes[id];
          if (n.kind !== 'stitch' || n.legs.length !== 1) continue;
          const a = byType.get(n.type); if (a) a.push(len(id)); else byType.set(n.type, [len(id)]);
        }
        for (const [t, a] of byType) {
          if (a.length < 6) continue;
          const s = [...a].sort((u, v) => u - v);
          expect(s[s.length - 1], `${q} ${R.label} ${t}`).toBeLessThanOrEqual(1.2 * s[s.length >> 1]);
        }
      }
    }
  });
});
