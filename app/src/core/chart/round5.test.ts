/**
 * Chart round 5 (edging designer round 2): crosswise short rows stacked squarely with their fans off
 * the side, fans into chain spaces fanning over the arch, a foundation chain's skipped chains
 * standing beyond the row instead of leaning it, mitred frames turned round their rectangle, and a
 * granny's corners over the diagonals of its square.
 */
import { describe, expect, it } from 'vitest';
import type { Pattern } from '../graph';
import { EDGING_PRESETS, generateEdging } from '../edging';
import { designMotif, presetById } from '../motif';
import { paramsFile, paramSetById } from '../params';
import { layoutChart } from './index';
import type { ChartLayout } from './types';

const T = paramSetById('thread-10_1.5mm')!;
/** the designer's chart swatch of an edging preset (a few repeats; a frame: a small one) */
const swatch = (id: string): Pattern => {
  const pr = EDGING_PRESETS.find((q) => q.id === id)!;
  const sp = pr.spec;
  const full = generateEdging(sp, T);
  const reps = sp.crosswise ? Math.min(full.stats.repeats || 1, 4) : Math.min(full.stats.repeats || 1, Math.max(2, Math.ceil(24 / Math.max(1, full.stats.repeatWidth))));
  const len = sp.length.mode === 'frame' && !sp.crosswise && full.stats.repeatMm
    ? { mode: 'frame' as const, widthCm: (2 * full.stats.repeatMm) / 10, heightCm: full.stats.repeatMm / 10 }
    : { mode: 'repeats' as const, repeats: reps };
  return generateEdging({ ...sp, length: len } as typeof sp, T, { yarnPerRepeat: false }).pattern!;
};
const lay = (p: Pattern) => layoutChart(p.graph, T);
const legX = (L: ChartLayout, id: number) => L.nodes[id].legs.reduce((a, q) => a + q.x, 0) / L.nodes[id].legs.length;
const isFan = (p: Pattern, sp: number) => {
  const sts = p.graph.nodes.filter((n) => n.into.some((a) => 'space' in a && a.space === sp) && n.type !== 'slst' && n.type !== 'picot');
  return sts.length >= 3 && sts.length > p.graph.spaces[sp].chains.length + 1;
};

describe('crosswise short rows', () => {
  for (const id of ['crosswise-fan', 'crosswise-picot-mesh']) {
    it(`${id}: the band's rows stack squarely, the fans stand off its side`, () => {
      const p = swatch(id), L = lay(p), g = p.graph;
      let bandMin = Infinity, bandMax = -Infinity;
      const rows: { band: number[]; fan: number[] }[] = [];
      g.rounds.forEach((R, k) => {
        if (k === 0 || L.rounds[k]?.side) return;
        const band: number[] = [], fan: number[] = [];
        for (let id2 = R.first; id2 <= R.last; id2++) {
          const n = g.nodes[id2];
          if (n.type === 'ch' || n.type === 'slst' || n.type === 'picot' || !n.into.length) continue;
          const a = n.into[0];
          if ('space' in a && isFan(p, a.space)) fan.push(id2); else band.push(L.nodes[id2].x);
        }
        rows.push({ band, fan });
        for (const x of band) { bandMin = Math.min(bandMin, x); bandMax = Math.max(bandMax, x); }
      });
      expect(rows.some((r) => r.fan.length)).toBe(true);
      // the band no wider than its own stitches (no drift row by row)
      const widest = Math.max(...rows.map((r) => (r.band.length ? Math.max(...r.band) - Math.min(...r.band) : 0)));
      expect(bandMax - bandMin).toBeLessThan(widest + 1.2);
      // every fan beyond the band, on one side: worked into the loop beyond its end, centred off it
      for (const r of rows) {
        if (!r.fan.length) continue;
        for (const i of r.fan) expect(legX(L, i)).toBeGreaterThan(bandMax);
        expect(r.fan.reduce((a, i) => a + L.nodes[i].x, 0) / r.fan.length).toBeGreaterThan(bandMax + 0.5);
      }
    });
  }
});

describe('fans into chain spaces', () => {
  it('fan-arches: "5 dc in next ch-3 sp" fans out over the arch', () => {
    const p = swatch('fan-arches'), L = lay(p), g = p.graph;
    let fans = 0;
    for (const sp of g.spaces) {
      if (!isFan(p, sp.id)) continue;
      const ids = g.nodes.map((n, i) => (n.into.some((a) => 'space' in a && a.space === sp.id) && n.type !== 'slst' ? i : -1)).filter((i) => i >= 0);
      const tops = ids.map((i) => L.nodes[i].x), legs = ids.map((i) => legX(L, i));
      // tops spread wider than the legs: a fan, not parallel uprights
      expect(Math.max(...tops) - Math.min(...tops)).toBeGreaterThan(Math.max(...legs) - Math.min(...legs) + 0.6);
      fans++;
    }
    expect(fans).toBeGreaterThanOrEqual(2);
  });
});

describe('foundation turning chains', () => {
  it('"dc in 4th ch from hook (skipped ch count as dc)": the row stands upright, the chains beyond it', () => {
    const p = swatch('clover-rings'), L = lay(p), g = p.graph;
    const R = g.rounds[0];
    const dcs: number[] = [];
    let tch = -1;
    for (let id = R.first; id <= R.last; id++) {
      const n = g.nodes[id];
      if (n.type === 'dc') dcs.push(id);
      if (n.role === 'tch' && n.countsAs && n.into.length) tch = id;
    }
    expect(tch).toBeGreaterThanOrEqual(0);
    for (const id of dcs) expect(Math.abs(L.nodes[id].x - legX(L, id))).toBeLessThan(0.05);
    // the chains stand one stitch beyond the last dc, upright
    const xs = dcs.map((id) => L.nodes[id].x);
    const beyond = Math.min(...xs.map((x) => Math.abs(L.nodes[tch].x - x)));
    expect(beyond).toBeGreaterThan(0.45);
    expect(L.nodes[tch].x > Math.max(...xs) || L.nodes[tch].x < Math.min(...xs)).toBe(true);
  });
  it('a mesh begun "dc in 8th ch from hook": its end square as wide as the others', () => {
    const p = swatch('trefoil-mesh'), L = lay(p), g = p.graph;
    const R = g.rounds[0];
    const cols: number[] = [];
    for (let id = R.first; id <= R.last; id++) {
      const n = g.nodes[id];
      if (n.type === 'dc' || (n.role === 'tch' && n.countsAs && n.into.length)) cols.push(L.nodes[id].x);
    }
    cols.sort((a, b) => a - b);
    const gaps = cols.slice(1).map((x, i) => x - cols[i]);
    expect(Math.max(...gaps) - Math.min(...gaps)).toBeLessThan(0.1);
  });
});

describe('mitred frames', () => {
  for (const id of ['frame-scallop', 'frame-fan-arches', 'frame-filet', 'frame-crab']) {
    it(`${id}: turned round its rectangle`, () => {
      const L = lay(swatch(id));
      expect(L.mitre).toBeTruthy();
      const b = L.bounds;
      // a frame, not a strip
      expect((b.maxY - b.minY) / (b.maxX - b.minX)).toBeGreaterThan(0.6);
      for (const n of L.nodes) { expect(Number.isFinite(n.x) && Number.isFinite(n.y) && Number.isFinite(n.rot)).toBe(true); }
    });
  }
  it('a straight edging, and a swatch of three shells, stay strips', () => {
    for (const id of ['fan-arches', 'shell-v-insertion', 'v-shell', 'crosswise-fan']) expect(lay(swatch(id)).mitre, id).toBeUndefined();
  });
  it('frame-scallop: the corners\' chains of the last row on the diagonals', () => {
    const p = swatch('frame-scallop'), L = lay(p), g = p.graph;
    const last = g.rounds.length - 1;
    const corners = g.spaces.filter((s) => s.round === last && s.chains.length === 1);
    expect(corners.length).toBe(3);
    // the inner rectangle: the foundation chain
    const f = g.nodes.map((n, i) => (n.round === 0 && n.type === 'ch' && !n.role ? i : -1)).filter((i) => i >= 0);
    const fx = f.map((i) => L.nodes[i].x), fy = f.map((i) => L.nodes[i].y);
    const x0 = Math.min(...fx), x1 = Math.max(...fx), y0 = Math.min(...fy), y1 = Math.max(...fy);
    for (const sp of corners) {
      const n = L.nodes[sp.chains[0]];
      // outside the rectangle, off one of its corners (beyond it both ways)
      const ox = n.x < x0 ? x0 - n.x : n.x > x1 ? n.x - x1 : 0, oy = n.y < y0 ? y0 - n.y : n.y > y1 ? n.y - y1 : 0;
      expect(ox).toBeGreaterThan(1);
      expect(oy).toBeGreaterThan(1);
      expect(Math.abs(ox - oy)).toBeLessThan(0.45 * Math.max(ox, oy));
    }
  });
});

describe('flower-centre granny squares', () => {
  it('popcorn-flower-square: the corner shells over the square\'s diagonals', () => {
    const ps = paramSetById(paramsFile.default_set) ?? paramsFile.sets[0];
    const p = designMotif(presetById('popcorn-flower-square')!.spec, ps).pattern!;
    const L = layoutChart(p.graph, ps), g = p.graph;
    const ch2 = g.spaces.filter((s) => s.round === 1 && s.chains.length === 2);
    expect(ch2.length).toBe(4);
    for (const s of ch2) {
      const a = s.chains.map((c) => L.nodes[c]);
      const ang = Math.atan2(-(a[0].y + a[1].y) / 2, (a[0].x + a[1].x) / 2) * (180 / Math.PI);
      const off = Math.abs((((ang - 45) % 90) + 135) % 90 - 45);
      expect(off).toBeLessThan(12);
    }
  });
});
