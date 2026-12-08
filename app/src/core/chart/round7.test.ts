/**
 * Chart round 7: a mitred frame's corner stitches fanned round the mitre without piling on one
 * another (small and large frames), a crosswise picot-mesh band standing upright, a filet row's
 * end square on its own two chains, and a square whose corners the next round turns ("bridged
 * corners") squared without swirling.
 */
import { describe, expect, it } from 'vitest';
import type { Graph, Pattern } from '../graph';
import { EDGING_PRESETS, generateEdging } from '../edging';
import { designMotif, presetById } from '../motif';
import { paramSetById, paramsFile, paramsFor, stitchParam } from '../params';
import { blanketParams } from '../blanket';
import { designMotif as designOne } from '../motif/design';
import { presetById as motifPreset } from '../motif/presets';
import { DEFAULT_SPEC, checkProject, planLayout, type LayoutSpec } from '../motif/layout';
import { compilePattern } from '../notation';
import { assemblyPoses, layoutChart } from './index';
import type { ChartLayout } from './types';

const T = paramSetById('thread-10_1.5mm')!;

const edging = (id: string, len?: { w: number; h: number }): Pattern => {
  const pr = EDGING_PRESETS.find((q) => q.id === id)!;
  const sp = pr.spec;
  const full = generateEdging(sp, T);
  const reps = sp.crosswise ? Math.min(full.stats.repeats || 1, 4) : Math.min(full.stats.repeats || 1, Math.max(2, Math.ceil(24 / Math.max(1, full.stats.repeatWidth))));
  const length = len
    ? { mode: 'frame' as const, widthCm: (len.w * full.stats.repeatMm) / 10, heightCm: (len.h * full.stats.repeatMm) / 10 }
    : { mode: 'repeats' as const, repeats: reps };
  return generateEdging({ ...sp, length } as typeof sp, T, { yarnPerRepeat: false }).pattern!;
};

type Pt = { x: number; y: number };
/** A symbol's box: centre, unit axis, half-lengths along and across it. */
type Box = { c: Pt; u: Pt; a: number; b: number; id: number };

/** Boxes of the symbols: a chain's oval, an sc's cross, a taller stitch's stem (its upper three quarters). */
function boxes(L: ChartLayout): Box[] {
  const out: Box[] = [];
  for (const n of L.nodes) {
    if (!n) continue;
    if (n.kind === 'chain' || n.kind === 'tch') {
      out.push({ c: { x: n.x, y: n.y }, u: { x: Math.cos(n.rot), y: Math.sin(n.rot) }, a: 0.25, b: 0.12, id: n.id });
    } else if (n.kind === 'stitch' && n.legs.length) {
      const m = { x: n.legs.reduce((a, p) => a + p.x, 0) / n.legs.length, y: n.legs.reduce((a, p) => a + p.y, 0) / n.legs.length };
      let dx = n.x - m.x, dy = n.y - m.y;
      const l = Math.hypot(dx, dy) || 1;
      dx /= l; dy /= l;
      if (n.type === 'sc' || n.type === 'rsc') {
        const ls = Math.max(0.2, l - 0.1), a = Math.min(0.21, Math.max(0.12, ls * 0.3)) * 0.75;
        out.push({ c: { x: n.x - dx * Math.min(ls / 2, 0.42), y: n.y - dy * Math.min(ls / 2, 0.42) }, u: { x: 1, y: 0 }, a, b: a, id: n.id });
      } else {
        const s0 = 0.25 * l;
        out.push({ c: { x: m.x + (dx * (s0 + l)) / 2, y: m.y + (dy * (s0 + l)) / 2 }, u: { x: dx, y: dy }, a: (l - s0) / 2, b: 0.13, id: n.id });
      }
    }
  }
  return out;
}

const proj = (B: Box, ax: Pt) => {
  const c = B.c.x * ax.x + B.c.y * ax.y;
  const r = B.a * Math.abs(B.u.x * ax.x + B.u.y * ax.y) + B.b * Math.abs(-B.u.y * ax.x + B.u.x * ax.y);
  return [c - r, c + r];
};
const hit = (A: Box, B: Box) => {
  for (const ax of [A.u, { x: -A.u.y, y: A.u.x }, B.u, { x: -B.u.y, y: B.u.x }]) {
    const p = proj(A, ax), q = proj(B, ax);
    if (p[1] < q[0] + 0.01 || q[1] < p[0] + 0.01) return false;
  }
  return true;
};

/** Overlapping symbol pairs with one in the frame's corners (a fan's stitches meet at their feet by design). */
function cornerOverlaps(L: ChartLayout, g: Graph): number {
  const f = g.nodes.map((n, i) => (n.round === 0 && n.type === 'ch' && !n.role ? i : -1)).filter((i) => i >= 0);
  const fx = f.map((i) => L.nodes[i].x), fy = f.map((i) => L.nodes[i].y);
  const x0 = Math.min(...fx), x1 = Math.max(...fx), y0 = Math.min(...fy), y1 = Math.max(...fy);
  const corner = new Set(L.nodes.filter((n) => {
    if (!n) return false;
    const cx = (n.x + n.cx) / 2, cy = (n.y + n.cy) / 2;
    return Math.max(x0 - cx, cx - x1) > -2 && Math.max(y0 - cy, cy - y1) > -2;
  }).map((n) => n.id));
  const key = (id: number) => { const a = g.nodes[id]?.into; return a && a.length === 1 ? JSON.stringify(a[0]) : 'x' + id; };
  const bx = boxes(L);
  let n = 0;
  for (let i = 0; i < bx.length; i++) for (let j = i + 1; j < bx.length; j++) {
    if (!corner.has(bx[i].id) && !corner.has(bx[j].id)) continue;
    if (key(bx[i].id) === key(bx[j].id)) continue;
    if (Math.abs(bx[i].c.x - bx[j].c.x) > 3 || Math.abs(bx[i].c.y - bx[j].c.y) > 3) continue;
    if (hit(bx[i], bx[j])) n++;
  }
  return n;
}

describe('chart round 7', () => {
  // (before round 7: 11/9, 16/13, 29/37 and 6/5 overlapping pairs in the corners, 1×1 / 6×4 repeats)
  const limits: Record<string, number> = { 'frame-scallop': 4, 'frame-fan-arches': 5, 'frame-filet': 12, 'frame-crab': 4 };
  for (const [id, lim] of Object.entries(limits)) {
    it(`${id}: the corners fan round the mitre without piling up, small and large`, () => {
      for (const len of [{ w: 1, h: 1 }, { w: 6, h: 4 }]) {
        const p = edging(id, len);
        const L = layoutChart(p.graph, T);
        expect(L.mitre).toBeTruthy();
        expect(cornerOverlaps(L, p.graph)).toBeLessThanOrEqual(lim);
      }
    });
  }

  it('crosswise picot mesh: the band stands upright (its dc over the dc below)', () => {
    const p = edging('crosswise-picot-mesh');
    const g = p.graph, L = layoutChart(g, T);
    let seen = 0;
    for (const n of g.nodes) {
      const q = L.nodes[n.id];
      if (n.type !== 'dc' || !q || q.legs.length !== 1 || n.into.length !== 1) continue;
      const a = n.into[0];
      if (!('node' in a) || g.nodes[a.node].type !== 'dc') continue;
      seen++;
      expect(Math.abs(q.x - q.legs[0].x)).toBeLessThan(0.05);
    }
    expect(seen).toBeGreaterThan(4);
  });

  it("filet first mesh: the end square stands on two chains of its own, spaced like the rest", () => {
    for (const id of ['trefoil-mesh', 'filet-checks']) {
      const p = edging(id);
      const g = p.graph, L = layoutChart(g, T);
      const R = g.rounds[0];
      // (the base line: the foundation chain, not the first mesh's chains above it)
      const y0 = L.nodes[R.first].y;
      const xs: number[] = [];
      for (let i = R.first; i <= R.last; i++) if (L.nodes[i]?.kind === 'chain' && Math.abs(L.nodes[i].y - y0) < 0.1) xs.push(L.nodes[i].x);
      xs.sort((a, b) => a - b);
      const gaps = xs.slice(1).map((x, i) => x - xs[i]);
      const med = [...gaps].sort((a, b) => a - b)[gaps.length >> 1];
      for (const d of gaps) expect(Math.abs(d - med)).toBeLessThan(0.05);
    }
  });

  it('a square whose corners the next round turns (bridged corners) is squared without a swirl', () => {
    const params = (paramSetById(paramsFile.default_set) ?? paramsFile.sets[0])!;
    for (const id of ['wheel-square', 'fan-border-square']) {
      const g = designMotif(presetById(id)!.spec, params).pattern!.graph;
      const L = layoutChart(g, params);
      // each round's stems lean off the radial direction by their median angle (before: 122° in round 3)
      const tilt = new Map<number, number[]>();
      for (const n of L.nodes) {
        if (!n || n.kind !== 'stitch' || !n.legs.length) continue;
        const lx = n.legs.reduce((s, l) => s + l.x, 0) / n.legs.length, ly = n.legs.reduce((s, l) => s + l.y, 0) / n.legs.length;
        const dx = n.x - lx, dy = n.y - ly;
        const t = (Math.abs(Math.atan2(dx * ly - dy * lx, dx * lx + dy * ly)) * 180) / Math.PI;
        tilt.set(n.round, [...(tilt.get(n.round) ?? []), t]);
      }
      for (const [r, a] of tilt) {
        if (r < 2) continue;
        a.sort((u, v) => u - v);
        expect(a[a.length >> 1], `${id} round ${r}`).toBeLessThan(45);
      }
    }
  });
});

describe('picot-joined circle packings (round 7 follow-up)', () => {
  const W = blanketParams('worsted-4_5.0mm');
  const mk = (id: string) => ({ ...designOne(motifPreset(id)!.spec, W), id });
  const build = (tiling: 'circle-square' | 'circle-hex') => {
    const [main, fill] = tiling === 'circle-hex' ? [mk('picot-circle-24'), mk('picot-filler-3')] : [mk('picot-circle-8'), mk('picot-filler-4')];
    const spec: LayoutSpec = {
      ...DEFAULT_SPEC, name: 'x', tiling, region: { kind: 'rect', cols: 3, rows: 3 }, options: { fillers: true, fillerJoins: 'picots' },
      kinds: { C: { designs: [{ id: main.id, weight: 1, colorways: [] }], blocks: 'checkerboard' }, F: { designs: [{ id: fill.id, weight: 1, colorways: [] }], blocks: 'checkerboard' } },
      join: { method: 'jayg', color: 'E' }, border: { enabled: false, rounds: [] },
    };
    const plan = planLayout(spec, [main, fill], W);
    const c = checkProject(plan, { params: W, noFlatness: true });
    const p = compilePattern(c.text).pattern!;
    const params = paramsFor(p);
    return { main, fill, text: c.text, L: layoutChart(p.graph, params), mm: stitchParam(params, 'sc').width };
  };

  for (const tiling of ['circle-hex', 'circle-square'] as const) {
    it(`${tiling}: the chart turns the circles as \`place\` does (no piece off its direction)`, () => {
      const { text, L } = build(tiling);
      expect(L.project!.problems.filter((m) => /off the direction/.test(m))).toEqual([]);
      // one rigid motion maps the places onto the drawn centres: it turns by (almost) nothing
      const place = new Map<string, { x: number; y: number }>();
      for (const m of text.slice(text.indexOf('assembly: place')).matchAll(/(Motif \d+) at (-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)/g)) place.set(m[1], { x: +m[2], y: +m[3] });
      const poses = assemblyPoses(L);
      const pr = L.project!.pieces.filter((P) => poses.has(P.id) && place.has(P.name)).map((P) => ({ P: place.get(P.name)!, Q: poses.get(P.id)! }));
      expect(pr.length).toBeGreaterThan(9);
      const n = pr.length;
      const pc = { x: pr.reduce((a, q) => a + q.P.x, 0) / n, y: pr.reduce((a, q) => a + q.P.y, 0) / n };
      const qc = { x: pr.reduce((a, q) => a + q.Q.x, 0) / n, y: pr.reduce((a, q) => a + q.Q.y, 0) / n };
      let sxx = 0, sxy = 0;
      for (const { P, Q } of pr) {
        const a = { x: P.x - pc.x, y: P.y - pc.y }, b = { x: Q.x - qc.x, y: Q.y - qc.y };
        sxx += a.x * b.x + a.y * b.y; sxy += a.x * b.y - a.y * b.x;
      }
      expect(Math.abs((Math.atan2(sxy, sxx) * 180) / Math.PI)).toBeLessThan(3);
    });

    it(`${tiling}: joined circles stand apart by their radii plus at most a picot each`, () => {
      // the designer spaces picot-joined circles by their stitch radii alone (R1 + R2); the picots
      // stand beyond that: the chart's spacing lies between the two
      const { main, fill, L, mm } = build(tiling);
      const picot = 5.85; // worsted picot height, mm
      const R = (def?: string) => (def === L.project!.pieces[0].def ? main : fill).edge.circumradiusMm;
      const reach = (P: NonNullable<typeof L.project>["pieces"][number]) => (P.points ?? []).reduce((a, q) => a + Math.hypot(q.x - P.center.x, q.y - P.center.y), 0) / (P.points?.length || 1) * mm;
      for (const P of L.project!.pieces) {
        if (!P.points?.length) continue;
        expect(reach(P)).toBeGreaterThanOrEqual(R(P.def) - 0.5);
        expect(reach(P)).toBeLessThanOrEqual(R(P.def) + picot);
      }
    });
  }
});
