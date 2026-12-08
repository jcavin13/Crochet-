/**
 * Placement of circles joined at picots (spec/project.md 4): a picot / loop join carries the exact
 * touch position of each picot (`pointAt` / `toPointAt`, fractional point steps), and the placement
 * solver (layout.ts) touches the circles there, so the joined picots meet. The whole touch points
 * (`point` / `toPoint`) tie whenever the two picots' offsets are not opposite, and placing from them
 * turned a circle 30° differently from one join to the next.
 */
import { describe, expect, it } from 'vitest';
import { blanketParams } from '../blanket';
import { designMotif } from '../motif/design';
import { presetById } from '../motif/presets';
import { DEFAULT_SPEC, checkProject, planLayout, type LayoutSpec } from '../motif/layout';
import { picotReachMm } from '../motif/layout/plan';
import type { MotifDesign } from '../motif/types';
import { compilePattern } from '../notation';
import type { Graph } from '../graph/types';
import { circleGeo, joinPoint, placePoint, pointAtStep, solvePlacements, type PieceGeo, type PlaceEdge, type Placement } from './layout';

const HEAD = 'title: t\nterms: US\nnotation: 2\n';
/** a circle of n sc with a picot after each */
const circle = (n: number) => `piece C:\nRnd 1: mr, ch 1, ${n} sc in ring, join. (${n})\nRnd 2: ch 1, sc in same st, picot, *sc in next st, picot* x${n - 1}, join, fasten off. (${n}, ${n} picots)\n`;

describe('three circles joined at picots in a triangle, no place lines', () => {
  // C 2 sits opposite picot n/2+1 of C 1; C 3 touches both, 60° round each: picot (n/2+1) − n/6 of
  // C 1 and picot 1 + n/6 of C 2, with its own picots 1 and 1 − n/6 (mod n), 60° apart
  for (const n of [6, 12, 18, 24]) {
    it(`${n} picots each: compiles with no W_JOIN_LOOP, every pair of joined picots together`, () => {
      const opp = n / 2 + 1, s = n / 6;
      const text = `${HEAD}${circle(n)}make C 1: C.\nmake C 2: C, joining picot 1 to picot ${opp} of C 1.\n` +
        `make C 3: C, joining picot 1 to picot ${opp - s} of C 1 and picot ${n + 1 - s} to picot ${1 + s} of C 2.\n`;
      const r = compilePattern(text);
      expect(r.diagnostics.filter((d) => d.severity === 'error' || d.code === 'W_JOIN_LOOP')).toEqual([]);
      const g = r.pattern!.graph;
      const joins = (g.pieces ?? []).flatMap((p) => p.joins ?? []);
      expect(joins).toHaveLength(3);
      for (const j of joins) {
        expect(j.point).toBeDefined();
        expect(j.pointAt).toBeDefined();
        expect(j.toPointAt).toBeDefined();
      }
      const { worst } = fromJoins(g, () => 1);
      expect(worst).toBeLessThan(1e-6);
    });
  }

  it('stitch-to-stitch point joins carry no fractional position', () => {
    const text = `${HEAD}${circle(6)}make C 1: C.\nmake C 2: C, joining point 1 to point 7 of C 1.\n`;
    const j = compilePattern(text).pattern!.graph.pieces![1].joins![0];
    expect(j.point).toBe(1);
    expect(j.pointAt).toBeUndefined();
    expect(j.toPointAt).toBeUndefined();
  });
});

/** Place every piece from its joins alone (circles of radius rOf(piece name)); the worst distance between two joined picots. */
function fromJoins(g: Graph, rOf: (name: string) => number): { place: Map<number, Placement>; worst: number; geo: Map<number, PieceGeo> } {
  const pieces = (g.pieces ?? []).filter((p) => p.role === 'piece');
  const faces = new Map<number, PieceGeo[]>(pieces.map((p) => [p.id, [circleGeo(rOf(p.name))]]));
  const edges: PlaceEdge[] = [];
  for (const p of pieces) for (const j of p.joins ?? []) {
    edges.push({ x: j.to, sx: 1, y: j.piece, sy: 1, gap: 0, point: joinPoint(j) });
  }
  const sol = solvePlacements({ order: pieces.map((p) => p.id), faces, edges });
  const geo = new Map([...faces].map(([k, v]) => [k, v[0]]));
  let worst = 0;
  for (const p of pieces) for (const j of p.joins ?? []) {
    const a = placePoint(sol.place.get(j.piece)!, pointAtStep(geo.get(j.piece)!, j.pointAt!)!);
    const b = placePoint(sol.place.get(j.to)!, pointAtStep(geo.get(j.to)!, j.toPointAt!)!);
    worst = Math.max(worst, Math.hypot(a.x - b.x, a.y - b.y));
  }
  return { place: sol.place, worst, geo };
}

describe('motif layouts joined at picots (fillerJoins: picots), placed from the joins alone', () => {
  const W = blanketParams('worsted-4_5.0mm');
  type Named = MotifDesign & { id: string };
  const mk = (id: string): Named => ({ ...designMotif(presetById(id)!.spec, W), id });
  const specOf = (tiling: 'circle-square' | 'circle-hex', main: Named, fill: Named): LayoutSpec => ({
    ...DEFAULT_SPEC, name: 'x', tiling, region: { kind: 'rect', cols: 3, rows: 3 },
    options: { fillers: true, fillerJoins: 'picots' },
    kinds: { C: { designs: [{ id: main.id, weight: 1, colorways: [] }], blocks: 'checkerboard' }, F: { designs: [{ id: fill.id, weight: 1, colorways: [] }], blocks: 'checkerboard' } },
    join: { method: 'jayg', color: 'E' }, border: { enabled: false, rounds: [] },
  });
  const run = (tiling: 'circle-square' | 'circle-hex', mainId: string, fillId: string, tol: number) => {
    const main = mk(mainId), fill = mk(fillId);
    const c = checkProject(planLayout(specOf(tiling, main, fill), [main, fill], W), { params: W, noFlatness: true });
    // the emitted centres (mm)
    const emitted = new Map<string, { x: number; y: number }>();
    const asm = c.text.slice(c.text.indexOf('assembly: place'));
    for (const m of asm.matchAll(/(Motif \d+) at (-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)/g)) emitted.set(m[1], { x: +m[2], y: +m[3] });
    expect(emitted.size).toBeGreaterThan(9);
    // the same text without its place lines
    let inPlace = false;
    const bare = c.text.split('\n').filter((l) => {
      if (l.startsWith('assembly: place')) inPlace = true;
      else if (inPlace && !l.startsWith('  ')) inPlace = false;
      return !inPlace;
    }).join('\n');
    expect(bare).not.toMatch(/ at -?\d+(\.\d+)?,/);
    const r = compilePattern(bare);
    expect(r.diagnostics.filter((d) => d.severity === 'error' || d.code === 'W_JOIN_LOOP')).toEqual([]);
    const g = r.pattern!.graph;
    const defOf = new Map<string, string>();
    for (const line of bare.split('\n')) { const m = line.match(/^make (Motif \d+): ([^,.]+)/); if (m) defOf.set(m[1], m[2]); }
    const mainDef = defOf.get('Motif 1')!;
    // a piece joined at picots touches at its picot tips: circumradius + picot reach (motif/layout/plan.ts)
    const rOf = (name: string) => { const d = defOf.get(name) === mainDef ? main : fill; return d.edge.circumradiusMm + picotReachMm(d, W); };
    const { place, worst } = fromJoins(g, rOf);
    // the centres match the emitted ones, up to one rigid motion (fixed by Motif 1 and the piece farthest from it)
    const pieces = (g.pieces ?? []).filter((p) => p.role === 'piece');
    const id = new Map(pieces.map((p) => [p.name, p.id]));
    const S = (n: string) => place.get(id.get(n)!)!;
    const E = (n: string) => emitted.get(n)!;
    const far = [...emitted.keys()].sort((a, b) => Math.hypot(E(b).x - E('Motif 1').x, E(b).y - E('Motif 1').y) - Math.hypot(E(a).x - E('Motif 1').x, E(a).y - E('Motif 1').y))[0];
    const th = Math.atan2(E(far).y - E('Motif 1').y, E(far).x - E('Motif 1').x) - Math.atan2(S(far).y - S('Motif 1').y, S(far).x - S('Motif 1').x);
    let off = 0;
    for (const n of emitted.keys()) {
      const dx = S(n).x - S('Motif 1').x, dy = S(n).y - S('Motif 1').y;
      const x = E('Motif 1').x + dx * Math.cos(th) - dy * Math.sin(th), y = E('Motif 1').y + dx * Math.sin(th) + dy * Math.cos(th);
      off = Math.max(off, Math.hypot(x - E(n).x, y - E(n).y));
    }
    expect(worst).toBeLessThan(tol);
    expect(off).toBeLessThan(tol);
    return { worst, off };
  };
  it('hex packing (picot-circle-24, picot-filler-3): joined picots within 2 mm, centres as emitted', () => { run('circle-hex', 'picot-circle-24', 'picot-filler-3', 2); });
  // the square-gap filler is about 12 % small for its gap: its picots reach the circles' within 3 mm
  it('square packing (picot-circle-8, picot-filler-4): joined picots within 3 mm, centres as emitted', () => { run('circle-square', 'picot-circle-8', 'picot-filler-4', 3); });
});
