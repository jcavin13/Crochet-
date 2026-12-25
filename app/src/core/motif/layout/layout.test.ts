import { describe, expect, it } from 'vitest';
import { blanketParams } from '../../blanket';
import { SIDES_OF, type MotifDesign, type MotifShapeKind } from '../types';
import {
  DEFAULT_SPEC, JOIN_BY_ID, JOIN_METHODS, PROJECT_TEMPLATES, TILINGS, acrossDown, applyTemplate, area, generateColorways, historyOf, judge,
  migratePlanner, migrateSpec, planLayout, record, redo, sampleMotifs, suggestLayouts, undo, type LayoutPlan, type LayoutSpec,
  type Pt, type TilingId,
} from '.';

const P = blanketParams('worsted-4_5.0mm');
const samples = sampleMotifs();
const byId = (id: string) => samples.find((d) => d.id === id)!;

/** A fixed reference workload for the timing test (seeded points, sort by angle, a Map walk): about 8 ms on a quiet machine. */
const REF_QUIET_MS = 8;
function refWork(): number {
  let s = 1, acc = 0;
  const pts: { x: number; y: number; a: number }[] = [];
  for (let i = 0; i < 20000; i++) {
    s = (s * 16807) % 2147483647; const x = (s / 2147483647) * 2 - 1;
    s = (s * 16807) % 2147483647; const y = (s / 2147483647) * 2 - 1;
    pts.push({ x, y, a: Math.atan2(y, x) });
  }
  pts.sort((p, q) => p.a - q.a);
  const m = new Map<number, number>();
  for (let i = 0; i < pts.length; i++) { const p = pts[i], q = pts[(i + 1) % pts.length]; acc += Math.hypot(p.x - q.x, p.y - q.y); m.set(i, acc); }
  return acc + m.size;
}
/** How much slower than a quiet machine this process runs right now: best of three reference runs, from 1 to 4. */
function slowdown(): number {
  let b = Infinity;
  for (let i = 0; i < 3; i++) { const t0 = performance.now(); refWork(); b = Math.min(b, performance.now() - t0); }
  return Math.min(4, Math.max(1, b / REF_QUIET_MS));
}

/** An ideal motif of a shape with side s (mm), n stitches per side. */
function fixture(id: string, shape: MotifShapeKind, s: number, spp = 12): MotifDesign {
  const n = SIDES_OF[shape];
  const apo = n ? s / (2 * Math.tan(Math.PI / n)) : s / 2;
  return {
    id, title: id, shape, text: `Rnd 1: dc. (${spp * Math.max(1, n)})`,
    edge: { sides: n, stitchesPerSide: spp, cornerKind: n ? 'ch-sp' : 'none', cornerChains: 2, stitch: 'dc', sideMm: n ? s : Math.PI * s, apothemMm: apo, circumradiusMm: n ? s / (2 * Math.sin(Math.PI / n)) : s / 2 },
    bands: [{ round: 0, label: 'Rnd 1', colorKey: 'A', rInner: 0, rOuter: apo * 0.5, outline: n ? 'polygon' : 'circle', texture: 'solid' }, { round: 1, label: 'Rnd 2', colorKey: 'B', rInner: apo * 0.5, rOuter: apo, outline: n ? 'polygon' : 'circle', texture: 'solid' }],
    colors: [{ key: 'A', name: 'A', hex: '#ff0000' }, { key: 'B', name: 'B', hex: '#00ff00' }],
    yarnByColor: { A: 2, B: 3 }, stitches: 100, flat: true, warnings: [], paramsId: P.id,
  };
}

const S = 100;
const FIX: MotifDesign[] = (['triangle', 'square', 'hexagon', 'octagon', 'circle'] as MotifShapeKind[]).map((sh) => fixture(`fx-${sh}`, sh, S));

function specFor(tiling: TilingId, cols: number, rows: number, extra: Partial<LayoutSpec> = {}): LayoutSpec {
  const t = TILINGS.find((x) => x.id === tiling)!;
  const kinds: LayoutSpec['kinds'] = {};
  for (const k of t.kinds) {
    const shape = k.shape === 'any' ? 'square' : k.shape;
    kinds[k.id] = { designs: [{ id: `fx-${shape}`, weight: 1, colorways: [] }], blocks: 'checkerboard' };
  }
  return { ...DEFAULT_SPEC, tiling, region: { kind: 'rect', cols, rows }, kinds, border: { enabled: true, rounds: [{ kind: 'sc', color: 'A' }] }, ...extra };
}

/** Penetration depth of two convex polygons (0 if separated or only touching). */
function overlapDepth(a: Pt[], b: Pt[]): number {
  let min = Infinity;
  for (const poly of [a, b]) {
    for (let i = 0; i < poly.length; i++) {
      const p = poly[i], q = poly[(i + 1) % poly.length];
      const nx = -(q[1] - p[1]), ny = q[0] - p[0];
      const L = Math.hypot(nx, ny);
      const pa = a.map(([x, y]) => (x * nx + y * ny) / L), pb = b.map(([x, y]) => (x * nx + y * ny) / L);
      const o = Math.min(Math.max(...pa), Math.max(...pb)) - Math.max(Math.min(...pa), Math.min(...pb));
      if (o <= 0) return 0;
      min = Math.min(min, o);
    }
  }
  return min;
}

const sideLen = (poly: Pt[], i: number) => Math.hypot(poly[(i + 1) % poly.length][0] - poly[i][0], poly[(i + 1) % poly.length][1] - poly[i][1]);
const onSeg = (pt: Pt, p: Pt, q: Pt) => {
  const L = Math.hypot(q[0] - p[0], q[1] - p[1]);
  const cross = Math.abs((q[0] - p[0]) * (pt[1] - p[1]) - (q[1] - p[1]) * (pt[0] - p[0])) / L;
  const t = ((pt[0] - p[0]) * (q[0] - p[0]) + (pt[1] - p[1]) * (q[1] - p[1])) / (L * L);
  return cross < 1e-6 && t > -1e-6 && t < 1 + 1e-6;
};

describe('tilings: geometry', () => {
  for (const t of TILINGS) {
    for (const straighten of t.straighten ? [false, true] : [false]) {
      it(`${t.id}${straighten ? ' (straightened)' : ''}: no overlaps, meeting sides coincide`, () => {
        const plan = planLayout(specFor(t.id, 5, 4, { options: { straighten, fillers: true } }), FIX, P);
        const slots = plan.slots;
        expect(slots.length).toBeGreaterThan(0);
        // pairwise non-overlap (bbox prefilter)
        for (let i = 0; i < slots.length; i++) {
          for (let j = i + 1; j < slots.length; j++) {
            const a = slots[i], b = slots[j];
            if (Math.hypot(a.cx - b.cx, a.cy - b.cy) > 3 * S) continue;
            if (a.poly.length && b.poly.length) expect(overlapDepth(a.poly, b.poly), `${a.key} vs ${b.key}`).toBeLessThan(0.01);
            else if (!a.poly.length && !b.poly.length) expect(Math.hypot(a.cx - b.cx, a.cy - b.cy)).toBeGreaterThanOrEqual(a.size + b.size - 0.01);
          }
        }
        // every full polygon side has length s (the motifs' side)
        for (const s of slots) if (s.part === 'full' && s.poly.length) for (let k = 0; k < s.poly.length; k++) expect(sideLen(s.poly, k)).toBeCloseTo(S, 6);
        // contacts: the shared stretch lies on both sides; full pieces meet along whole sides except offset rows
        for (const c of plan.contacts) {
          if (c.type !== 'side') continue;
          const A = slots[c.a], B = slots[c.b];
          const pa = A.poly[c.sideA], qa = A.poly[(c.sideA + 1) % A.poly.length];
          const pb = B.poly[c.sideB], qb = B.poly[(c.sideB + 1) % B.poly.length];
          for (const pt of [c.p, c.q]) {
            // contacts are reported in drawn coordinates: undo the join spread
            const u: Pt = [pt[0] - (A.x - A.cx + B.x - B.cx) / 2, pt[1] - (A.y - A.cy + B.y - B.cy) / 2];
            expect(onSeg(u, pa, qa)).toBe(true);
            expect(onSeg(u, pb, qb)).toBe(true);
          }
          if (A.part === 'full' && B.part === 'full' && t.id !== 'square-brick' && t.id !== 'rows') expect(c.length).toBeCloseTo(S, 6);
        }
        expect(plan.compat.ok).toBe(true);
      });
    }
  }
});

describe('tilings: closed-form counts for rectangles', () => {
  const kinds = (p: LayoutPlan) => Object.fromEntries(p.kinds.map((k) => [k.id, k.count]));
  const cases: [TilingId, boolean, (c: number, r: number) => Record<string, number>, (c: number, r: number) => number][] = [
    ['square-grid', false, (c, r) => ({ A: c * r }), (c, r) => (c - 1) * r + c * (r - 1)],
    ['square-diamond', true, (c, r) => ({ A: c * r + (c - 1) * (r - 1), 'A/half': 2 * (c - 1) + 2 * (r - 1), 'A/quarter': 4 }), (c, r) => 4 * c * r],
    ['square-brick', true, (c, r) => ({ A: Math.ceil(r / 2) * c + Math.floor(r / 2) * (c - 1), 'A/half': 2 * Math.floor(r / 2) }), (c, r) => -1],
    ['hex-pointy', false, (c, r) => ({ A: c * r }), (c, r) => (c - 1) * r + (r - 1) * (2 * c - 1)],
    ['hex-pointy', true, (c, r) => ({ A: Math.ceil(r / 2) * c + Math.floor(r / 2) * (c - 1), 'A/half': 2 * Math.floor(r / 2) }), () => -1],
    ['triangle-grid', false, (c, r) => ({ A: r * (2 * c - 1) }), () => -1],
    ['oct-square', true, (c, r) => ({ O: c * r, S: (c - 1) * (r - 1), 'S/half': 2 * (c - 1) + 2 * (r - 1), 'S/quarter': 4 }), () => -1],
    ['circle-square', false, (c, r) => ({ C: c * r }), (c, r) => (c - 1) * r + c * (r - 1)],
  ];
  for (const [id, straighten, want, seams] of cases) {
    for (const [c, r] of [[4, 3], [7, 6], [2, 5]]) {
      it(`${id}${straighten ? ' straight' : ''} ${c}×${r}`, () => {
        const p = planLayout(specFor(id, c, r, { options: { straighten } }), FIX, P);
        expect(kinds(p)).toEqual(want(c, r));
        const n = seams(c, r);
        if (n >= 0) expect(p.contacts.length).toBe(n);
      });
    }
  }
  it('hexagon region of radius n has 3n(n−1)+1 hexagons; a triangle hexagon has 6n² triangles', () => {
    for (const n of [1, 2, 4]) {
      expect(planLayout({ ...specFor('hex-pointy', 1, 1), region: { kind: 'hex', n } }, FIX, P).slots.length).toBe(3 * n * (n - 1) + 1);
      expect(planLayout({ ...specFor('triangle-grid', 1, 1), region: { kind: 'hex', n } }, FIX, P).slots.length).toBe(6 * n * n);
      expect(planLayout({ ...specFor('triangle-grid', 1, 1), region: { kind: 'diamond', n } }, FIX, P).slots.length).toBe(2 * n * n);
    }
  });
  it('a flat-top honeycomb in a finished size: wide and long the right way round, and no neighbour nearer', () => {
    for (const [w, h] of [[275, 230], [127, 152], [60, 180]]) {
      const plan = (region: LayoutSpec['region']) => planLayout({ ...specFor('hex-flat', 1, 1), region, border: { enabled: false, rounds: [] } }, FIX, P).size;
      const p = planLayout({ ...specFor('hex-flat', 1, 1), region: { kind: 'size', widthCm: w, heightCm: h }, border: { enabled: false, rounds: [] } }, FIX, P);
      const r = p.region as { kind: 'rect'; cols: number; rows: number };
      const [across, down] = acrossDown('hex-flat', r);
      expect(Math.abs(p.size.widthMm - w * 10)).toBeLessThanOrEqual(Math.min(...[-1, 1].filter((d) => across + d > 0).map((d) => Math.abs(plan({ ...r, rows: across + d }).widthMm - w * 10))) + 1);
      expect(Math.abs(p.size.heightMm - h * 10)).toBeLessThanOrEqual(Math.min(...[-1, 1].filter((d) => down + d > 0).map((d) => Math.abs(plan({ ...r, cols: down + d }).heightMm - h * 10))) + 1);
    }
  });

  it('a target size picks counts and reports the achieved size', () => {
    const p = planLayout({ ...specFor('square-grid', 1, 1), region: { kind: 'size', widthCm: 90, heightCm: 120 }, border: { enabled: false, rounds: [] } }, FIX, P);
    expect(p.region).toEqual({ kind: 'rect', cols: 9, rows: 12 });
    expect(Math.abs(p.size.widthMm - 900)).toBeLessThan(S / 2 + 10);
  });
  it('the mask switches slots off: fewer motifs, a hole has its own border edge', () => {
    const base = planLayout(specFor('square-grid', 5, 5), FIX, P);
    const centre = base.slots.find((s) => s.col === 2 && s.row === 2)!.key;
    const p = planLayout({ ...specFor('square-grid', 5, 5), mask: [centre] }, FIX, P);
    expect(p.totals.pieces).toBe(24);
    expect(p.contacts.length).toBe(base.contacts.length - 4);
    expect(p.border.loops).toBe(2);
  });
});

describe('placement', () => {
  const g = byId('sample:granny');
  const withCw = (tiling: TilingId, n: number, rule: LayoutSpec['placement']['rule'], seed = 3, c = 8, r = 10): LayoutSpec => ({
    ...DEFAULT_SPEC, tiling, region: { kind: 'rect', cols: c, rows: r },
    kinds: { A: { designs: [{ id: tiling.startsWith('hex') ? 'sample:hexagon' : g.id!, weight: 1, colorways: generateColorways(tiling.startsWith('hex') ? byId('sample:hexagon') : g, DEFAULT_SPEC.palette, { kind: 'rotate', count: n, seed: 1 }) }], blocks: 'checkerboard' } },
    placement: { rule, seed },
  });
  it('no-adjacent-alike really has no adjacent equals when feasible (squares: 2 colourways suffice)', () => {
    for (const n of [2, 3, 4, 6]) {
      for (const seed of [1, 2, 3]) {
        const p = planLayout(withCw('square-grid', n, 'no-adjacent', seed), samples, P);
        expect(p.alike).toEqual([]);
        expect(p.warnings.filter((w) => w.includes('not possible'))).toEqual([]);
      }
    }
  });
  it('reports when it is not feasible (hexagons need 3)', () => {
    const p2 = planLayout(withCw('hex-pointy', 2, 'no-adjacent'), samples, P);
    expect(p2.alike.length).toBeGreaterThan(0);
    expect(p2.warnings.some((w) => /needs at least 3/.test(w))).toBe(true);
    const p3 = planLayout(withCw('hex-pointy', 3, 'no-adjacent'), samples, P);
    expect(p3.alike).toEqual([]);
  });
  it('balances counts across colourways', () => {
    const p = planLayout(withCw('square-grid', 4, 'no-adjacent'), samples, P);
    const counts = p.totals.rows.map((r) => r.count);
    expect(Math.max(...counts) - Math.min(...counts)).toBeLessThanOrEqual(2);
  });
  it('checkerboard alternates on a grid; rows go by row; mirror is symmetric', () => {
    const cb = planLayout(withCw('square-grid', 2, 'checkerboard'), samples, P);
    expect(cb.alike).toEqual([]);
    const rows = planLayout(withCw('square-grid', 3, 'rows'), samples, P);
    for (const s of rows.slots) expect(rows.placements[s.id]!.colorway).toBe(`cw${(s.row % 3) + 1}`);
    const m = planLayout(withCw('square-grid', 4, 'mirror', 5, 6, 4), samples, P);
    for (const s of m.slots) {
      const twin = m.slots.find((t) => t.row === s.row && t.col === 5 - s.col)!;
      expect(m.placements[s.id]!.colorway).toBe(m.placements[twin.id]!.colorway);
    }
  });
  it('is deterministic for a seed and changes with the seed', () => {
    const a = planLayout(withCw('square-grid', 4, 'random', 9), samples, P);
    const b = planLayout(withCw('square-grid', 4, 'random', 9), samples, P);
    const c = planLayout(withCw('square-grid', 4, 'random', 10), samples, P);
    expect(JSON.stringify(a.placements)).toBe(JSON.stringify(b.placements));
    expect(JSON.stringify(a.placements)).not.toBe(JSON.stringify(c.placements));
    expect(JSON.stringify(generateColorways(g, DEFAULT_SPEC.palette, { kind: 'scrappy', count: 5, seed: 4 }))).toBe(JSON.stringify(generateColorways(g, DEFAULT_SPEC.palette, { kind: 'scrappy', count: 5, seed: 4 })));
  });
  it('blocks: alternate two designs checkerboard; medallion puts the first in the centre', () => {
    const spec: LayoutSpec = { ...DEFAULT_SPEC, region: { kind: 'rect', cols: 5, rows: 5 }, kinds: { A: { designs: [{ id: 'sample:granny', weight: 1, colorways: [] }, { id: 'sample:solid', weight: 1, colorways: [] }], blocks: 'checkerboard' } } };
    const p = planLayout(spec, samples, P);
    for (const c of p.contacts) expect(p.placements[c.a]!.design).not.toBe(p.placements[c.b]!.design);
    const m = planLayout({ ...spec, kinds: { A: { ...spec.kinds.A, blocks: 'medallion', medallion: 1 } } }, samples, P);
    const centre = m.slots.find((s) => s.row === 2 && s.col === 2)!;
    expect(m.placements[centre.id]!.design).toBe('sample:granny');
    expect(m.slots.filter((s) => m.placements[s.id]!.design === 'sample:granny').length).toBe(1);
  });
  it('colourway generators: outer round fixed, scrappy never repeats a colour on consecutive rounds', () => {
    const cws = generateColorways(g, DEFAULT_SPEC.palette, { kind: 'scrappy', count: 8, seed: 2, outer: 'E' });
    for (const cw of cws) {
      const seq = g.bands.map((b) => cw.map[b.colorKey]);
      expect(seq[seq.length - 1]).toBe('E');
      for (let i = 1; i < seq.length - 1; i++) expect(seq[i]).not.toBe(seq[i - 1]);
    }
    const rot = generateColorways(g, DEFAULT_SPEC.palette, { kind: 'rotate', count: 3, seed: 0 });
    expect(rot.map((c) => c.map.A)).toEqual(['A', 'B', 'C']);
  });
  it('manual paint overrides the rule', () => {
    const spec = withCw('square-grid', 3, 'rows');
    const p0 = planLayout(spec, samples, P);
    const k = p0.slots[0].key;
    const p = planLayout({ ...spec, paint: { [k]: { colorway: 'cw3' } } }, samples, P);
    expect(p.placements[0]!.colorway).toBe('cw3');
    expect(p.placements[0]!.painted).toBe(true);
  });
});

describe('totals and yarn', () => {
  const cws = generateColorways(byId('sample:granny'), DEFAULT_SPEC.palette, { kind: 'rotate', count: 4, seed: 1, outer: 'E' });
  const spec: LayoutSpec = { ...DEFAULT_SPEC, region: { kind: 'rect', cols: 6, rows: 7 }, kinds: { A: { designs: [{ id: 'sample:granny', weight: 1, colorways: cws }], blocks: 'checkerboard' } } };
  it('counts are the sum over placements', () => {
    const p = planLayout(spec, samples, P);
    expect(p.totals.pieces).toBe(42);
    for (const r of p.totals.rows) expect(r.count).toBe(p.placements.filter((x) => x?.colorway === r.colorway).length);
    const two = planLayout({ ...spec, copies: 2 }, samples, P);
    expect(two.totals.pieces).toBe(84);
  });
  it('yarn per colour conserves metres: Σ colours = motifs + joins + border', () => {
    for (const join of JOIN_METHODS) {
      const p = planLayout({ ...spec, join: { method: join.id, color: 'E' } }, samples, P);
      const sum = Object.values(p.yarn.byColor!).reduce((a, b) => a + b.meters, 0);
      expect(sum).toBeCloseTo(p.totals.meters.motifs + p.totals.meters.joins + p.totals.meters.border, 6);
      expect(p.yarn.net.meters).toBeCloseTo(sum, 6);
      // motifs: Σ placements × design yarn
      const g = byId('sample:granny');
      const each = Object.values(g.yarnByColor).reduce((a, b) => a + b, 0);
      expect(p.totals.meters.motifs).toBeCloseTo(42 * each, 6);
    }
  });
  it('remaps yarn through colourways', () => {
    const p = planLayout(spec, samples, P);
    const g = byId('sample:granny');
    let expectA = 0;
    for (const x of p.placements) {
      const cw = cws.find((c) => c.id === x!.colorway)!;
      for (const [k, m] of Object.entries(g.yarnByColor)) if (cw.map[k] === 'A') expectA += m;
    }
    expect(p.yarn.byColor!.A.meters).toBeCloseTo(expectA, 6);
  });
  it('parts count as their fraction of the motif', () => {
    const p = planLayout(specFor('square-diamond', 3, 3, { options: { straighten: true }, border: { enabled: false, rounds: [] }, join: { method: 'whip-blo', color: 'A' } }), FIX, P);
    const eq = p.slots.reduce((a, s) => a + s.fraction, 0);
    expect(p.totals.motifEquivalents).toBeCloseTo(eq, 6);
    expect(p.totals.meters.motifs).toBeCloseTo(eq * 5, 6);
  });
});

describe('compatibility', () => {
  const whip = JOIN_BY_ID['whip-blo'];
  it('flags mismatched sides with a re-solve fix', () => {
    const j = judge(byId('sample:granny'), byId('sample:solid'), ['A', 'B'], whip);
    expect(j.verdict).toBe('mismatch');
    expect(j.message).toMatch(/12\.5 cm.*10\.4 cm.*pucker/);
    // the re-solve target is the compiler's own count: a whip-stitched side offers 2 corners + every
    // stitch and chain between (core/project seamCount) — granny 21, solid 17 → 15 + 4 stitches
    expect(j.notes.join(' ')).toMatch(/21 join points .* 17 when seamed/);
    expect(j.fix).toMatchObject({ design: 'sample:solid', matchTo: 'sample:granny', stitchesPerSide: 19 });
  });
  it('ease, ok and points verdicts', () => {
    expect(judge(fixture('a', 'square', 100), fixture('b', 'square', 93), ['A', 'B'], whip).verdict).toBe('ease');
    expect(judge(fixture('a', 'square', 100), fixture('b', 'square', 98), ['A', 'B'], whip).verdict).toBe('ok');
    expect(judge(fixture('a', 'square', 100, 12), fixture('b', 'square', 99, 16), ['A', 'B'], whip).verdict).toBe('ease');
    expect(judge(fixture('a', 'circle', 100), fixture('b', 'circle', 50), ['C', 'F'], whip).verdict).toBe('points');
  });
  it('the octagon sample and its small square match; a wrong shape is reported', () => {
    const p = planLayout(applyTemplate(PROJECT_TEMPLATES.find((t) => t.id === 'oct-throw')!, DEFAULT_SPEC, samples), samples, P);
    expect(p.compat.pairs.find((x) => x.b === 'sample:small-square')?.verdict).toBe('ok');
    const bad = planLayout({ ...DEFAULT_SPEC, tiling: 'hex-pointy', kinds: { A: { designs: [{ id: 'sample:granny', weight: 1, colorways: [] }], blocks: 'checkerboard' } } }, samples, P);
    expect(bad.compat.shapes.length).toBe(1);
    expect(bad.compat.ok).toBe(false);
  });
});

describe('joining', () => {
  it('JAYG order visits every motif once; every joined side is to a finished neighbour', () => {
    for (const id of ['square-grid', 'hex-pointy', 'triangle-grid', 'oct-square', 'rhombitrihex', 'square-brick'] as TilingId[]) {
      const p = planLayout(specFor(id, 5, 4, { join: { method: 'jayg', color: 'A' }, options: { straighten: true } }), FIX, P);
      const seq = p.joining.assembly.jayg!;
      const active = p.slots.filter((s) => !s.off).map((s) => s.id);
      expect(seq.map((e) => e.slot).sort((a, b) => a - b)).toEqual(active);
      const at = new Map(seq.map((e) => [e.slot, e.n]));
      for (const e of seq) {
        for (const j of e.joins) {
          expect(at.get(j.to)!).toBeLessThan(e.n);
          expect(p.contacts.some((c) => (c.a === e.slot && c.b === j.to) || (c.b === e.slot && c.a === j.to))).toBe(true);
        }
        if (e.n > 1) expect(e.joins.length).toBeGreaterThan(0);
      }
      // every contact is joined exactly once
      expect(seq.reduce((a, e) => a + e.joins.length, 0)).toBe(p.contacts.length);
    }
  });
  it('rewrites the last round for 1, 2 and 3 joined sides', () => {
    const p = planLayout({ ...DEFAULT_SPEC, region: { kind: 'rect', cols: 4, rows: 3 }, join: { method: 'jayg', color: 'E' } }, samples, P);
    expect(p.joining.jaygRounds.map((r) => r.sides)).toEqual([1, 2]);
    expect(p.joining.jaygRounds[0].text).toMatch(/instead of ch 2: ch 1, sl st in the corner space of the finished motif, ch 1/);
    expect(p.joining.jaygRounds[0].text).toMatch(/ch-1 space/);
  });
  it('seams, rows then columns, and join yarn from stitch counts', () => {
    const p = planLayout({ ...DEFAULT_SPEC, region: { kind: 'rect', cols: 4, rows: 3 }, join: { method: 'sc-ridge', color: 'E' } }, samples, P);
    expect(p.joining.seams).toBe(3 * 3 + 4 * 2);
    expect(p.joining.seamLines).toBe(3 + 2);
    expect(p.joining.assembly.kind).toBe('rows-then-columns');
    expect(p.joining.assembly.steps.length).toBe(3 + 2);
    // identical rows and long seams compressed
    expect(p.joining.assembly.summary).toEqual([
      'Rows 1–3: join the 4 motifs of each row left to right (3 seams per row) — motifs 1–12.',
      'Then join row 2 to row 1, row 3 to 2 along one long seam each (4 motif sides) — 2 long seams.',
    ]);
    expect(p.joining.cost.keys.sc).toBe(17 * (15 + 2));
    expect(p.joining.perSeam[0].text).toMatch(/each of the 15 dc along the side/);
  });
  it('compresses a 8 × 10 assembly list and groups JAYG motifs by joined sides', () => {
    const p = planLayout({ ...DEFAULT_SPEC, region: { kind: 'rect', cols: 8, rows: 10 }, join: { method: 'sc-ridge', color: 'E' } }, samples, P);
    expect(p.joining.assembly.steps.length).toBe(10 + 9);
    expect(p.joining.assembly.summary.length).toBe(2);
    expect(p.joining.assembly.summary[0]).toMatch(/^Rows 1–10: join the 8 motifs of each row left to right \(7 seams per row\)/);
    const j = planLayout({ ...DEFAULT_SPEC, region: { kind: 'rect', cols: 6, rows: 7 }, join: { method: 'jayg', color: 'E' } }, samples, P);
    const s = j.joining.assembly.summary;
    expect(s[0]).toMatch(/^Motif 1, the corner motif/);
    expect(s[1]).toMatch(/^First row — 5 motifs \(2–6\): join on the last round along the (left|right) side/);
    expect(s.some((x) => /^First motif of each later row — 6 motifs/.test(x))).toBe(true);
    // every motif is in exactly one group
    const counted = s.reduce((a, x) => a + (x.startsWith('Motif 1,') ? 1 : Number(/(\d+) motifs/.exec(x)?.[1] ?? (/^.*Motif \d+/.test(x) ? 1 : 0))), 0);
    expect(counted).toBe(42);
    expect(s.length).toBeLessThanOrEqual(5);
  });
});

describe('border', () => {
  it('perimeter count for a rectangle of squares = closed form', () => {
    for (const [c, r] of [[3, 4], [8, 10], [1, 1]]) {
      const n = 15;
      const p = planLayout({ ...DEFAULT_SPEC, region: { kind: 'rect', cols: c, rows: r }, border: { enabled: true, rounds: [{ kind: 'sc', color: 'E' }, { kind: 'dc', color: 'A' }] } }, samples, P);
      // n per free side, 1 in each motif corner either side of a seam, 3 sc in each outer corner
      expect(p.border.rounds[0].stitches).toBe(2 * (c + r) * n + 2 * (2 * (c - 1) + 2 * (r - 1)) + 4 * 3);
      expect(p.border.corners).toEqual([{ turn: 90, count: 4, perRound: [2, 4] }]);
      expect(p.border.rounds[1].stitches).toBe(p.border.rounds[0].stitches + 16);
    }
  });
  it('a honeycomb edge has outer and inner corners', () => {
    const p = planLayout(specFor('hex-pointy', 4, 3), FIX, P);
    const turns = p.border.corners.map((g) => g.turn);
    expect(turns).toContain(60);
    expect(turns).toContain(-60);
    expect(p.border.text[0]).toMatch(/inner corner/);
  });
});

describe('templates, suggestions, state, speed', () => {
  it('every template plans without throwing', () => {
    for (const t of PROJECT_TEMPLATES) {
      const p = planLayout(applyTemplate(t, DEFAULT_SPEC, samples), samples, P);
      expect(p.totals.pieces, t.id).toBeGreaterThan(0);
      expect(p.compat.shapes, t.id).toEqual([]);
    }
  });
  it('suggests layouts that fit the designs', () => {
    const s = suggestLayouts(samples, { widthCm: 100, heightCm: 120 });
    expect(s.length).toBeGreaterThan(3);
    expect(s.some((x) => x.tiling === 'oct-square' && x.kinds.S?.designs[0].id === 'sample:small-square')).toBe(true);
  });
  it('undo / redo and migration', () => {
    let h = historyOf(DEFAULT_SPEC);
    const a = { ...DEFAULT_SPEC, name: 'a' }, b = { ...DEFAULT_SPEC, name: 'b' };
    h = record(record(h, a), b);
    h = undo(h);
    expect(h.present.name).toBe('a');
    h = redo(h);
    expect(h.present.name).toBe('b');
    h = undo(undo(h));
    expect(h.present).toBe(DEFAULT_SPEC);
    expect(undo(h)).toBe(h);
    expect(migrateSpec({ v: 2 })).toBe(DEFAULT_SPEC);
    expect(migrateSpec({ ...DEFAULT_SPEC, tiling: 'nope', region: { kind: 'rect', cols: -1 } })).toMatchObject({ tiling: 'square-grid', region: DEFAULT_SPEC.region });
    expect(migrateSpec(JSON.parse(JSON.stringify(b)))).toEqual(b);
    const st = migratePlanner({ v: 1, projects: [{ id: 'x', name: 'X', spec: b, ticks: { r: 2, bad: 'no' } }], current: 'nope' });
    expect(st.current).toBe('x');
    expect(st.projects[0].ticks).toEqual({ r: 2 });
  });
  it('a 20 × 25 layout plans in well under 50 ms', () => {
    const cws = generateColorways(byId('sample:granny'), DEFAULT_SPEC.palette, { kind: 'rotate', count: 4, seed: 1 });
    const spec: LayoutSpec = { ...DEFAULT_SPEC, region: { kind: 'rect', cols: 20, rows: 25 }, kinds: { A: { designs: [{ id: 'sample:granny', weight: 1, colorways: cws }], blocks: 'checkerboard' } } };
    planLayout(spec, samples, P);
    refWork(); // warm up
    // Wall-clock samples fail on a busy machine (median 52 ms on a loaded CI runner against about
    // 19 ms, best 13 ms, quiet). Each sample is paired with a fixed reference workload timed just
    // before it, and the 50 ms budget grows by how much slower that reference ran than on a quiet
    // machine (capped at 4x, so a real regression still fails). Best of several pairs.
    const seen: string[] = [];
    let ok = false;
    for (let i = 0; i < 7 && !ok; i++) {
      const slow = slowdown();
      const t0 = performance.now();
      planLayout(spec, samples, P);
      const t = performance.now() - t0;
      seen.push(`${t.toFixed(1)} ms / budget ${(50 * slow).toFixed(1)}`);
      ok = t < 50 * slow;
    }
    console.log(`[motif layout] 20 × 25 plan: ${seen.join(', ')}`);
    expect(ok, seen.join(', ')).toBe(true);
  });
  it('areas of parts', () => {
    const p = planLayout(specFor('hex-pointy', 4, 4, { options: { straighten: true } }), FIX, P);
    for (const s of p.slots.filter((x) => x.part === 'half')) expect(area(s.poly)).toBeCloseTo((3 * Math.sqrt(3) * S * S) / 4, 3);
  });
});
