/**
 * M14: circles joined at picots, with small picot fillers in the gaps (square packing: four
 * circles round a gap; hex packing: three in a triangle). Opt-in through `options.fillerJoins:
 * 'picots'` on a circle-family tiling with join as you go; without it the text is what it was.
 */
import { describe, expect, it } from 'vitest';
import { blanketParams } from '../../blanket';
import { designMotif } from '../design';
import { MOTIF_PRESETS, presetById } from '../presets';
import type { MotifDesign } from '../types';
import { assemblyPoses, layoutChart } from '../../chart';
import { compilePattern } from '../../notation';
import { paramsFor, stitchParam } from '../../params';
import { DEFAULT_SPEC, checkProject, picotReachMm, planLayout, type LayoutSpec } from '.';

const W = blanketParams('worsted-4_5.0mm');
type Named = MotifDesign & { id: string };
const mk = (id: string): Named => ({ ...designMotif(presetById(id)!.spec, W), id });
const c8 = mk('picot-circle-8'), f4 = mk('picot-filler-4'), c24 = mk('picot-circle-24'), f3 = mk('picot-filler-3');

const specOf = (tiling: 'circle-square' | 'circle-hex', main: Named, fill: Named, picots: boolean): LayoutSpec => ({
  ...DEFAULT_SPEC, name: 'x', tiling, region: { kind: 'rect', cols: 3, rows: 3 },
  options: { fillers: true, ...(picots ? { fillerJoins: 'picots' as const } : {}) },
  kinds: { C: { designs: [{ id: main.id, weight: 1, colorways: [] }], blocks: 'checkerboard' }, F: { designs: [{ id: fill.id, weight: 1, colorways: [] }], blocks: 'checkerboard' } },
  join: { method: 'jayg', color: 'E' }, border: { enabled: false, rounds: [] },
});

describe('picot presets (generator 3)', () => {
  it('are new ids, flat, and the fillers fit their gaps', () => {
    for (const id of ['picot-circle-8', 'picot-filler-4', 'picot-circle-24', 'picot-filler-3']) {
      expect(MOTIF_PRESETS.filter((p) => p.id === id)).toHaveLength(1);
      expect(presetById(id)!.spec.gen).toBe(3);
    }
    for (const d of [c8, f4, c24, f3]) expect(d.flat).toBe(true);
    // joined picot to picot, each piece reaches its circumradius + its picots' reach (one 3-chain
    // picot: the parameter set's picot height, 5.85 mm at worsted)
    for (const d of [c8, f4, c24, f3]) expect(picotReachMm(d, W)).toBeCloseTo(stitchParam(W, 'picot').height, 6);
    const dia = (d: MotifDesign) => 2 * (d.edge.circumradiusMm + picotReachMm(d, W));
    // four circles round a square gap: the gap is (√2 − 1)·D; three in a triangle: (2/√3 − 1)·D.
    // Square: the smallest flat 4-picot filler is about 8 % large (the joins ease it in); hex: the
    // 24-picot circle is sized so the smallest filler fits within about 6 %
    const sq = dia(f4) / ((Math.SQRT2 - 1) * dia(c8)), tri = dia(f3) / ((2 / Math.sqrt(3) - 1) * dia(c24));
    expect(sq).toBeGreaterThan(1.0); expect(sq).toBeLessThan(1.1);
    expect(tri).toBeGreaterThan(1.0); expect(tri).toBeLessThan(1.08);
  });
});

describe('circles and fillers joined at picots', () => {
  it('square packing: 9 circles + 4 fillers compile, every join at a picot, nothing in words', () => {
    const plan = planLayout(specOf('circle-square', c8, f4, true), [c8, f4], W);
    expect(plan.slots).toHaveLength(13);
    const c = checkProject(plan, { params: W, noFlatness: true });
    expect(c.status).toBe('ok');
    expect(c.emit.fallbacks).toEqual([]);
    expect(c.diagnostics.filter((d) => d.severity === 'error' || d.code === 'W_JOIN_LOOP')).toEqual([]);
    expect(c.text).toMatch(/picot \d+ to picot \d+/);
  });

  it('hex packing: circles + triangle fillers compile, nothing in words', () => {
    const plan = planLayout(specOf('circle-hex', c24, f3, true), [c24, f3], W);
    expect(plan.slots.length).toBeGreaterThan(9);
    const c = checkProject(plan, { params: W, noFlatness: true });
    expect(c.status).toBe('ok');
    expect(c.emit.fallbacks).toEqual([]);
    expect(c.diagnostics.filter((d) => d.severity === 'error' || d.code === 'W_JOIN_LOOP')).toEqual([]);
    expect(c.text).toMatch(/picot \d+ to picot \d+/);
  });

  it('without the option: no hex fillers, no picot joins (saved layouts keep their text)', () => {
    expect(planLayout(specOf('circle-hex', c24, f3, false), [c24, f3], W).slots).toHaveLength(9);
    const sq = checkProject(planLayout(specOf('circle-square', c8, f4, false), [c8, f4], W), { params: W, noFlatness: true });
    expect(sq.text).not.toMatch(/picot \d+ to picot/);
  });

});

describe('placement of picot-joined circles (M14)', () => {
  type Pl = { x: number; y: number; rot: number };
  /** the emitted `assembly: place` lines and `joining picot a to picot b of P` clauses */
  const parse = (text: string) => {
    const place = new Map<string, Pl>();
    const asm = text.slice(text.indexOf('assembly: place'));
    for (const m of asm.matchAll(/(Motif \d+) at (-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)/g)) place.set(m[1], { x: +m[2], y: +m[3], rot: +m[4] });
    const joins: { a: string; pa: number; b: string; pb: number }[] = [];
    for (const line of text.split('\n').filter((l) => l.startsWith('make '))) {
      const a = line.match(/^make (Motif \d+):/)![1];
      for (const m of line.matchAll(/picot (\d+) to picot (\d+) of (Motif \d+)/g)) joins.push({ a, pa: +m[1], b: m[3], pb: +m[2] });
    }
    return { place, joins };
  };
  const check = (tiling: 'circle-square' | 'circle-hex', main: Named, fill: Named, picotTol: number) => {
    const plan = planLayout(specOf(tiling, main, fill, true), [main, fill], W);
    const c = checkProject(plan, { params: W, noFlatness: true });
    const { place, joins } = parse(c.text);
    const nameOf = new Map(c.emit.names.map((n, i) => [n, i] as [string | undefined, number]));
    const design = (name: string) => (plan.slots[nameOf.get(name)!].kind === 'C' ? main : fill);
    const picots = (name: string) => c.emit.defs.find((d) => d.name === c.emit.defOf[nameOf.get(name)!])!.picots!;
    // a picot's tip: the circumradius + the picot's reach
    const R = (name: string) => design(name).edge.circumradiusMm + picotReachMm(design(name), W);
    const D = 2 * R([...place.keys()].find((n) => design(n) === main)!);
    // centres: the main circles on the lattice (one diameter, picots included, apart; hex: rows √3/2·D apart, offset D/2)
    const mains = [...place].filter(([n]) => design(n) === main).map(([, p]) => p);
    for (const p of mains) {
      const near = mains.map((q) => Math.hypot(q.x - p.x, q.y - p.y)).filter((d) => d > 1).sort((a, b) => a - b);
      expect(Math.abs(near[0] - D)).toBeLessThan(0.5);
      for (const q of mains) {
        const d = Math.hypot(q.x - p.x, q.y - p.y);
        if (d < 1 || d > D * 1.01) continue;
        const th = (Math.atan2(q.y - p.y, q.x - p.x) * 180) / Math.PI;
        const step = tiling === 'circle-hex' ? 60 : 90;
        expect(Math.abs(th / step - Math.round(th / step))).toBeLessThan(0.01);
      }
    }
    // every declared join: its two picots' tips meet where the pieces are placed (picot k of a circle
    // faces its def's picot direction + the piece's rot; its tip lies one picot reach beyond the edge)
    expect(joins.length).toBeGreaterThan(0);
    let worst = 0;
    for (const j of joins) {
      const at = (name: string, k: number) => {
        const P = place.get(name)!, a = ((picots(name)[k - 1] + P.rot) * Math.PI) / 180;
        return { x: P.x + R(name) * Math.cos(a), y: P.y + R(name) * Math.sin(a) };
      };
      const A = at(j.a, j.pa), B = at(j.b, j.pb);
      worst = Math.max(worst, Math.hypot(A.x - B.x, A.y - B.y));
    }
    expect(worst).toBeLessThan(picotTol);
    return worst;
  };
  it('hex packing: centres on the hex lattice, joined picots within 2 mm', () => { check('circle-hex', c24, f3, 2); });
  // the square-gap filler is about 8 % large for its gap: its picots meet the circles' within 3 mm
  it('square packing: centres on the square lattice, joined picots within 3 mm', () => { check('circle-square', c8, f4, 3); });
});

describe('the chart places picot-joined circles where the pattern says (M14)', () => {
  // the assembly view places joined pieces from their joins (exact picot positions, core/project
  // `joinPoint`), not from `place`. Both space a piece by its circumradius + its picots' reach, so
  // the best similarity between the two has scale 1 (±1 %), and after one rigid motion (no scale)
  // every centre lies where `assembly: place` puts it
  const fit = (tiling: 'circle-square' | 'circle-hex', main: Named, fill: Named) => {
    const plan = planLayout(specOf(tiling, main, fill, true), [main, fill], W);
    const c = checkProject(plan, { params: W, noFlatness: true });
    const place = new Map<string, { x: number; y: number }>();
    for (const m of c.text.slice(c.text.indexOf('assembly: place')).matchAll(/(Motif \d+) at (-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)/g)) place.set(m[1], { x: +m[2], y: +m[3] });
    const p = compilePattern(c.text).pattern!;
    const L = layoutChart(p.graph, paramsFor(p));
    const poses = assemblyPoses(L);
    const k = L.project!.placeScale;
    const pairs = L.project!.pieces.filter((P) => poses.has(P.id) && place.has(P.name)).map((P) => ({ name: P.name, P: place.get(P.name)!, Q: { x: poses.get(P.id)!.x / k, y: poses.get(P.id)!.y / k } }));
    expect(pairs.length).toBe(plan.slots.length);
    const n = pairs.length;
    const pc = { x: pairs.reduce((s, q) => s + q.P.x, 0) / n, y: pairs.reduce((s, q) => s + q.P.y, 0) / n };
    const qc = { x: pairs.reduce((s, q) => s + q.Q.x, 0) / n, y: pairs.reduce((s, q) => s + q.Q.y, 0) / n };
    let sxx = 0, sxy = 0, pp = 0;
    for (const { P, Q } of pairs) {
      const a = { x: P.x - pc.x, y: P.y - pc.y }, b = { x: Q.x - qc.x, y: Q.y - qc.y };
      sxx += a.x * b.x + a.y * b.y; sxy += a.x * b.y - a.y * b.x; pp += a.x * a.x + a.y * a.y;
    }
    const th = Math.atan2(sxy, sxx), s = Math.hypot(sxx, sxy) / pp;
    const off = new Map(pairs.map(({ name, P, Q }) => {
      const a = { x: P.x - pc.x, y: P.y - pc.y };
      const r = { x: (a.x * Math.cos(th) - a.y * Math.sin(th)) + qc.x, y: (a.x * Math.sin(th) + a.y * Math.cos(th)) + qc.y };
      return [name, Math.hypot(r.x - Q.x, r.y - Q.y)] as [string, number];
    }));
    const nameOf = new Map(c.emit.names.map((nm, i) => [nm, i] as [string | undefined, number]));
    const fillers = [...off].filter(([nm]) => plan.slots[nameOf.get(nm)!].kind === 'F');
    expect(fillers.length).toBeGreaterThan(0);
    return { scale: s, fillers: Math.max(...fillers.map(([, d]) => d)), all: Math.max(...off.values()) };
  };
  it('hex packing: scale 1, every piece within 1 mm of its place after one rigid motion', () => {
    const r = fit('circle-hex', c24, f3);
    expect(Math.abs(r.scale - 1)).toBeLessThan(0.01);
    expect(r.fillers).toBeLessThan(1);
    expect(r.all).toBeLessThan(1);
  });
  it('square packing: scale 1, every piece within 1 mm of its place after one rigid motion', () => {
    const r = fit('circle-square', c8, f4);
    expect(Math.abs(r.scale - 1)).toBeLessThan(0.01);
    expect(r.fillers).toBeLessThan(1);
    expect(r.all).toBeLessThan(1);
  });
});
