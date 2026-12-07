/**
 * Chart round 6 (edging designer round 3): every crosswise shape's band stacked squarely (its last
 * point row too) with a short heading row, a shell fanned off the band's edge, the two-row fan's
 * second row wrapped round the fan, mitred corners no longer than their stitches, a filet row's
 * first mesh as wide as the others, knot loops arched over what they skip, a pineapple's shells
 * fanned rather than stretched, and the row under the pointer on a turned chart.
 */
import { describe, expect, it } from 'vitest';
import type { Pattern } from '../graph';
import { EDGING_PRESETS, generateEdging } from '../edging';
import { generateDoily } from '../generate';
import { ROUND_RECIPES } from '../generate/mandala/recipes5';
import { compilePattern } from '../notation';
import { paramSetById } from '../params';
import { roundAt } from './hit';
import { layoutChart } from './index';
import type { ChartLayout } from './types';

const T = paramSetById('thread-10_1.5mm')!;
const swatch = (id: string, over: Record<string, unknown> = {}, frame = false): Pattern => {
  const pr = EDGING_PRESETS.find((q) => q.id === id)!;
  const sp = { ...pr.spec, ...(pr.spec.crosswise ? { crosswise: { ...pr.spec.crosswise, ...over } } : {}) } as typeof pr.spec;
  const full = generateEdging(sp, T);
  const reps = sp.crosswise ? Math.min(full.stats.repeats || 1, 4) : Math.min(full.stats.repeats || 1, Math.max(2, Math.ceil(24 / Math.max(1, full.stats.repeatWidth))));
  const len = frame && full.stats.repeatMm
    ? { mode: 'frame' as const, widthCm: (3 * full.stats.repeatMm) / 10, heightCm: (2 * full.stats.repeatMm) / 10 }
    : { mode: 'repeats' as const, repeats: reps };
  return generateEdging({ ...sp, length: len } as typeof sp, T, { yarnPerRepeat: false }).pattern!;
};
const lay = (p: Pattern) => layoutChart(p.graph, T);
const legLen = (L: ChartLayout, id: number) => { const n = L.nodes[id]; return Math.hypot(n.x - n.legs[0].x, n.y - n.legs[0].y); };

describe('crosswise: every shape', () => {
  for (const shape of ['graduated', 'picot-point', 'shell', 'fan2']) {
    it(`${shape}: the band's dc stand over what they are worked into, the heading row's legs short`, () => {
      const p = swatch('crosswise-fan', { shape }), L = lay(p), g = p.graph;
      let worst = 0;
      for (const nd of g.nodes) {
        const n = L.nodes[nd.id];
        if (nd.type !== 'dc' || nd.into.length !== 1 || !('node' in nd.into[0]) || L.rounds[nd.round]?.side) continue;
        const a = g.nodes[nd.into[0].node];
        // (the band: a dc on a dc of the row below)
        if (a.type !== 'dc' && !(a.type === 'ch' && a.countsAs)) continue;
        if (g.nodes.filter((q) => q.round === nd.round && q.into.some((b) => 'node' in b && b.node === a.id)).length > 1) continue;
        worst = Math.max(worst, Math.abs(n.x - n.legs[0].x));
      }
      // (the two-row fan's band: "sl st in next 7 sts, ch 3 (counts as dc)" stands its counting chain
      // on the last wrap stitch, so the text moves the band a stitch along every fourth row — drawn so)
      if (shape !== 'fan2') expect(worst).toBeLessThan(0.45);
      // the heading row along the row ends: no leg longer than three stitches' height
      const side = L.rounds.findIndex((r) => r.side);
      expect(side).toBeGreaterThan(0);
      for (let id = g.rounds[side].first; id <= g.rounds[side].last; id++) {
        const n = L.nodes[id];
        if (n.kind !== 'stitch' || !n.legs.length) continue;
        expect(legLen(L, id), `heading ${id}`).toBeLessThan(shape === 'fan2' ? 6 : 4.5);
      }
    });
  }

  it('shell: the shell fans from the band\'s edge stitch, upright over it to well out beyond', () => {
    const p = swatch('crosswise-fan', { shape: 'shell' }), L = lay(p), g = p.graph;
    let groups = 0;
    for (let k = 1; k < g.rounds.length; k++) {
      const by = new Map<number, number[]>();
      for (let id = g.rounds[k].first; id <= g.rounds[k].last; id++) {
        const a = g.nodes[id].into[0];
        if (g.nodes[id].type === 'dc' && a && 'node' in a) by.set(a.node, [...(by.get(a.node) ?? []), id]);
      }
      for (const ids of by.values()) {
        if (ids.length < 5) continue;
        groups++;
        // each no longer than 1.3 × a dc's length on the band, the spread wide
        const band = g.nodes.filter((q) => q.round === k && q.type === 'dc' && !ids.includes(q.id)).map((q) => legLen(L, q.id));
        const nat = band.sort((a, b) => a - b)[band.length >> 1];
        for (const id of ids) expect(legLen(L, id)).toBeLessThan(1.3 * nat);
        const rots = ids.map((id) => Math.atan2(L.nodes[id].y - L.nodes[id].legs[0].y, L.nodes[id].x - L.nodes[id].legs[0].x));
        expect(Math.max(...rots) - Math.min(...rots)).toBeGreaterThan(0.9);
      }
    }
    expect(groups).toBeGreaterThanOrEqual(3);
  });

  it('two-row fan: "(dc, ch 1) in each st across" stands out from the fan\'s tops, wrapping it', () => {
    const p = swatch('crosswise-fan', { shape: 'fan2' }), L = lay(p), g = p.graph;
    let wraps = 0;
    for (const nd of g.nodes) {
      const a = nd.into[0];
      if (nd.type !== 'dc' || nd.into.length !== 1 || !a || !('node' in a)) continue;
      const f = g.nodes[a.node], fa = f.into[0];
      if (f.type !== 'dc' || !fa || !('space' in fa)) continue;
      // the fan's stitch: its leg at the loop, its top out; the wrap's top further out the same way
      const F = L.nodes[f.id], W = L.nodes[nd.id];
      const ux = F.x - F.legs[0].x, uy = F.y - F.legs[0].y, l = Math.hypot(ux, uy);
      const along = ((W.x - F.x) * ux + (W.y - F.y) * uy) / l;
      const across = Math.abs((W.x - F.x) * uy - (W.y - F.y) * ux) / l;
      expect(along).toBeGreaterThan(0.8);
      expect(across).toBeLessThan(0.3);
      expect(Math.hypot(W.legs[0].x - F.x, W.legs[0].y - F.y)).toBeLessThan(0.05);
      wraps++;
    }
    expect(wraps).toBeGreaterThanOrEqual(14);
  });

  it('crosswise picot fans: the fan stands beyond the band, the band\'s dc upright', () => {
    const p = swatch('crosswise-picot-mesh'), L = lay(p), g = p.graph;
    for (const nd of g.nodes) {
      const a = nd.into[0];
      if (nd.type !== 'dc' || nd.into.length !== 1 || !a || !('node' in a) || L.rounds[nd.round]?.side) continue;
      expect(Math.abs(L.nodes[nd.id].x - L.nodes[nd.id].legs[0].x), `dc ${nd.id}`).toBeLessThan(0.3);
    }
  });
});

describe('filet: the first mesh of a row from a foundation chain', () => {
  it('trefoil-mesh: as wide as the others ("dc in 8th ch from hook (skipped ch count as dc, ch 2)")', () => {
    const p = swatch('trefoil-mesh'), L = lay(p), g = p.graph;
    const R1 = g.rounds[0];
    const tops = [] as number[];
    for (let id = R1.first; id <= R1.last; id++) {
      const n = g.nodes[id];
      if (n.type === 'dc' || (n.role === 'tch' && n.countsAs)) tops.push(L.nodes[id].x);
    }
    tops.sort((a, b) => a - b);
    const w = tops.slice(1).map((x, i) => x - tops[i]);
    expect(Math.max(...w) - Math.min(...w)).toBeLessThan(0.15);
  });
});

describe('knot stitches in a strip', () => {
  it('knot-shell-v: the loops arch over what they skip, the row no wider than the one below', () => {
    const p = swatch('knot-shell-v'), L = lay(p), g = p.graph;
    const k = g.rounds.length - 1;
    const span = (r: number) => { const xs = L.nodes.filter((n) => n.round === r && n.kind !== 'chain').map((n) => n.x); return [Math.min(...xs), Math.max(...xs)]; };
    const [a1, b1] = span(k), [a0, b0] = span(k - 1);
    expect(a1).toBeGreaterThan(a0 - 1);
    expect(b1).toBeLessThan(b0 + 1);
    const knots = L.nodes.filter((n) => n.round === k && n.symbol.tag === 'knot');
    expect(knots.length).toBeGreaterThan(8);
    // standing up off the row (above the sc they join)
    const sc = L.nodes.filter((n) => n.round === k && n.type === 'sc');
    const scY = sc.reduce((a, n) => a + n.y, 0) / sc.length;
    for (const n of knots) expect(n.y).toBeLessThan(scY - 0.3);
  });
});

describe('mitred frames', () => {
  for (const id of ['frame-scallop', 'frame-fan-arches', 'frame-filet', 'frame-crab']) {
    it(`${id} (3 × 2 repeats): turned, no corner stitch longer than 1.25 × its row's own`, () => {
      const p = swatch(id, {}, true), L = lay(p);
      expect(L.mitre).toBeDefined();
      const by = new Map<string, number[]>();
      for (const n of L.nodes) if (n.kind === 'stitch' && n.legs.length === 1) { const key = `${n.round}:${n.type}`; by.set(key, [...(by.get(key) ?? []), legLen(L, n.id)]); }
      let over = 0, all = 0;
      for (const a of by.values()) {
        const m = [...a].sort((u, v) => u - v)[a.length >> 1];
        for (const l of a) { all++; if (l > 1.25 * m + 0.05) over++; }
      }
      // (the strip's ends meet on the fourth corner in fans of three: a few of those reach further)
      expect(over / all).toBeLessThan(0.06);
    });
  }

  it('hover: the row under the pointer is the row of the stitch there', () => {
    const p = swatch('frame-scallop', {}, true), L = lay(p);
    let ok = 0, n = 0;
    for (const nd of L.nodes) {
      if (!nd || nd.kind !== 'stitch') continue;
      n++;
      if (roundAt(L, nd.cx, nd.cy) === nd.round) ok++;
    }
    expect(ok / n).toBeGreaterThan(0.97);
  });
});

describe('engine-5 doilies', () => {
  it('pineapple-ring: no shell stitch stretched beyond 1.35 × its own length', () => {
    const r = ROUND_RECIPES.find((x) => x.id === 'pineapple-ring')!;
    const text = generateDoily(r.spec, T).text;
    const p = compilePattern(text).pattern!, L = lay(p), g = p.graph;
    const dcs = g.nodes.filter((q) => q.type === 'dc' && L.nodes[q.id]?.legs.length).map((q) => legLen(L, q.id)).sort((a, b) => a - b);
    const nat = dcs[dcs.length >> 2];
    for (const nd of g.nodes) {
      if (nd.type !== 'dc' || nd.into.length !== 1 || !('space' in nd.into[0])) continue;
      const sp = g.spaces[nd.into[0].space];
      if (sp.chains.length > 2) continue;
      const same = g.nodes.filter((q) => q.round === nd.round && q.type !== 'ch' && q.into.some((a) => 'space' in a && a.space === sp.id)).length;
      if (same < 4) continue;
      expect(legLen(L, nd.id), `dc ${nd.id}`).toBeLessThan(1.35 * nat);
    }
  }, 120_000);
});
