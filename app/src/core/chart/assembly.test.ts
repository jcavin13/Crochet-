/**
 * Assembled chart of multi-piece patterns (assembly.ts): placement, joins, seams, borders, views,
 * on every project fixture and corpus project, plus generated grids for size and speed.
 */
import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { withinBudget } from './timing';
import { compilePattern } from '../notation';
import { paramsFor } from '../params';
import { pieceGraph, pieceView } from '../project';
import { layoutChart } from './layout';
import { placePt, SEAM_CLEAR } from './assembly';
import { assemblyToSvg, insidePolygon, joinSpots, pieceFocus } from './assemblyView';
import { roundAt } from './hit';
import { glyph, legendEntries } from './symbols';
import type { ChartLayout, Pt } from './types';

const FIX = fileURLToPath(new URL('../../../../spec/fixtures/extra/projects/', import.meta.url));
const CORPUS = fileURLToPath(new URL('../../../../data/corpus/projects/', import.meta.url));
const files = [
  ...readdirSync(FIX).filter((f) => f.endsWith('.cro')).map((f) => FIX + f),
  ...readdirSync(CORPUS).filter((f) => f.endsWith('.cro')).map((f) => CORPUS + f),
];
const compile = (text: string) => {
  const r = compilePattern(text);
  if (!r.pattern) throw new Error(r.diagnostics.map((d) => d.message).join('\n'));
  return r.pattern;
};
const lay = (text: string) => { const p = compile(text); return { p, L: layoutChart(p.graph, paramsFor(p)) }; };
const name = (f: string) => f.replace(/^.*\//, '').replace(/\.cro$/, '');
const dist = (a: Pt, b: Pt) => Math.hypot(a.x - b.x, a.y - b.y);
function distToSeg(p: Pt, a: Pt, b: Pt) {
  const dx = b.x - a.x, dy = b.y - a.y, L2 = dx * dx + dy * dy;
  const t = L2 < 1e-12 ? 0 : Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / L2));
  return Math.hypot(a.x + dx * t - p.x, a.y + dy * t - p.y);
}
/** Outline shrunk towards its centroid by `d` (for overlap tests with a tolerance). */
function shrink(V: Pt[], d: number): Pt[] {
  const c = V.reduce((a, p) => ({ x: a.x + p.x / V.length, y: a.y + p.y / V.length }), { x: 0, y: 0 });
  return V.map((p) => { const l = dist(p, c) || 1; return { x: p.x + ((c.x - p.x) * d) / l, y: p.y + ((c.y - p.y) * d) / l }; });
}
function segsCross(a: Pt, b: Pt, c: Pt, d: Pt) {
  const o = (p: Pt, q: Pt, r: Pt) => Math.sign((q.x - p.x) * (r.y - p.y) - (q.y - p.y) * (r.x - p.x));
  return o(a, b, c) * o(a, b, d) < 0 && o(c, d, a) * o(c, d, b) < 0;
}
function overlap(A: Pt[], B: Pt[]) {
  if (A.some((p) => insidePolygon(p, B)) || B.some((p) => insidePolygon(p, A))) return true;
  for (let i = 0; i < A.length; i++) for (let j = 0; j < B.length; j++) if (segsCross(A[i], A[(i + 1) % A.length], B[j], B[(j + 1) % B.length])) return true;
  return false;
}
const pieces = (L: ChartLayout) => L.project!.pieces.filter((P) => P.role === 'piece');

describe('assembled chart: every project fixture and corpus project', () => {
  for (const f of files) {
    describe(name(f), () => {
      const { p, L } = lay(readFileSync(f, 'utf8'));
      const A = L.project!;
      it('lays out every node with finite coordinates, ids = graph ids', () => {
        expect(L.nodes.length).toBe(p.graph.nodes.length);
        L.nodes.forEach((n, i) => {
          expect(n.id).toBe(i);
          for (const v of [n.x, n.y, n.cx, n.cy, n.rot]) expect(Number.isFinite(v)).toBe(true);
          for (const q of n.legs) expect(Number.isFinite(q.x) && Number.isFinite(q.y)).toBe(true);
        });
        expect(L.rounds.length).toBe(p.graph.rounds.length);
      });
      it('pieces do not overlap', () => {
        const ps = pieces(L);
        for (let i = 0; i < ps.length; i++) for (let j = i + 1; j < ps.length; j++) {
          expect(overlap(shrink(ps[i].outline, 0.15), shrink(ps[j].outline, 0.15)), `${ps[i].name} / ${ps[j].name}`).toBe(false);
        }
      });
      const inLoop = (a: number, b: number) => A.problems.some((m) => m.includes('inconsistent loop') && m.includes(A.pieces[a].name) && m.includes(A.pieces[b].name));
      it('joined sides coincide (a separate seam: parallel, a seam width apart)', () => {
        for (const s of A.seams) {
          if (inLoop(s.a, s.b) || A.pieces[s.a].shape === 'circle') continue;
          const a = A.pieces[s.a].sides.find((x) => x.index === s.sideA), b = A.pieces[s.b].sides.find((x) => x.index === s.sideB);
          if (!a || !b) { expect(s.method).toBe('as you go'); continue; } // circles at points
          const rev = dist(a.a, b.b) + dist(a.b, b.a), same = dist(a.a, b.a) + dist(a.b, b.b);
          const gap = s.method === 'as you go' ? 0 : s.method === 'sc seam' ? 0.9 : s.method === 'sl st seam' ? 0.7 : 0.55;
          // an eased seam joins sides of different lengths, centred
          const dl = Math.abs(dist(a.a, a.b) - dist(b.a, b.b));
          expect(Math.min(rev, same) / 2).toBeLessThan(gap + dl / 2 + 0.05);
        }
      });
      it('join stitches lie on the shared edge, tied to their target in the neighbour', () => {
        for (const J of A.joins) {
          if (inLoop(J.piece, J.to)) continue;
          const s = A.seams.find((x) => (x.a === J.piece && x.b === J.to) || (x.b === J.piece && x.a === J.to));
          expect(s, `join ${J.id}`).toBeTruthy();
          const n = L.nodes[J.id];
          expect(n.kind).toBe('slst');
          if (J.kind === 'jayg') expect(distToSeg(n, s!.p0, s!.p1)).toBeLessThan(0.45);
          expect(dist(J.at, J.target)).toBeLessThan(2);
        }
      });
      it('seam stitches sit on the seam line between their two pieces, a leg in each', () => {
        for (const s of A.seams.filter((x) => x.seam !== undefined)) {
          for (const id of s.nodes) {
            const n = L.nodes[id];
            if (!n.symbol.seam) continue;
            expect(distToSeg(n, s.p0, s.p1)).toBeLessThan(0.05);
            expect(insidePolygon(n, shrink(A.pieces[s.a].outline, 0.1))).toBe(false);
            expect(insidePolygon(n, shrink(A.pieces[s.b].outline, 0.1))).toBe(false);
            expect(n.legs.length).toBe(2);
            const [la, lb] = n.legs;
            const inA = (q: Pt) => insidePolygon(q, shrink(A.pieces[s.a].outline, -0.6)), inB = (q: Pt) => insidePolygon(q, shrink(A.pieces[s.b].outline, -0.6));
            expect((inA(la) && inB(lb)) || (inA(lb) && inB(la))).toBe(true);
          }
        }
      });
      it('border rounds lie outside the assembled outline, later rounds further out', () => {
        const B = A.pieces.find((x) => x.role === 'border');
        if (!B) return;
        expect(A.outline.length).toBeGreaterThan(2);
        let prevMean = 0;
        for (let r = B.firstRound; r <= B.lastRound; r++) {
          const R = p.graph.rounds[r];
          let sum = 0, k = 0;
          for (let id = R.first; id <= R.last; id++) {
            const n = L.nodes[id];
            if (n.kind !== 'stitch') continue;
            expect(insidePolygon(n, A.outline), `node ${id}`).toBe(false);
            let d = Infinity;
            for (let i = 0; i < A.outline.length; i++) d = Math.min(d, distToSeg(n, A.outline[i], A.outline[(i + 1) % A.outline.length]));
            sum += d; k++;
          }
          expect(sum / k).toBeGreaterThan(prevMean);
          prevMean = sum / k;
        }
      });
      it('one-piece view: the single-piece layout of pieceGraph, rigidly placed', () => {
        for (const P of pieces(L)) {
          if (P.shape === 'fan') continue; // half / quarter motifs are redrawn as fans
          const own = layoutChart(pieceGraph(p.graph, P.id), paramsFor(p));
          expect(own.nodes.length).toBe(P.local!.nodes.length);
          const v = pieceView(p.graph, P.id);
          own.nodes.forEach((n, l) => {
            const ln = P.local!.nodes[l];
            expect(ln.x).toBeCloseTo(n.x, 9);
            expect(ln.y).toBeCloseTo(n.y, 9);
            const g = L.nodes[v.nodes[l]];
            if (g.joinMark) return; // a join stitch moves onto the seam line
            const q = placePt(P.place, n);
            // a chain reaching (or crossing, by up to 0.6) a seam line is moved back to its own
            // side, SEAM_CLEAR from the line (at a corner, off two seams)
            if (g.kind === 'chain' && Math.hypot(g.x - q.x, g.y - q.y) <= Math.SQRT2 * (SEAM_CLEAR + 0.6) + 1e-6) return;
            expect(g.x).toBeCloseTo(q.x, 6);
            expect(g.y).toBeCloseTo(q.y, 6);
          });
          const f = pieceFocus(L, P.id);
          for (let id = P.firstNode; id <= P.lastNode; id++) expect(f.level[id]).toBe(2);
        }
      });
      it('views and exports work: tap to round, SVG of the whole, one piece and a join detail', () => {
        const P = pieces(L)[0];
        const c = P.center;
        const r = roundAt(L, c.x + 0.6, c.y + 0.6);
        expect(r === -1 || (r >= P.firstRound && r <= P.lastRound)).toBe(true);
        const svg = assemblyToSvg(L, { title: 't' });
        expect(svg).toMatch(/^<svg/);
        expect(svg).not.toMatch(/NaN|Infinity/);
        expect(assemblyToSvg(L, { view: { kind: 'piece', piece: P.id } })).not.toMatch(/NaN/);
        const s = joinSpots(L)[0];
        if (s) expect(assemblyToSvg(L, { view: { kind: 'join', at: s.at } })).not.toMatch(/NaN/);
        for (const n of L.nodes) { const g = glyph(n); expect(`${g.stroke}${g.fill}`).not.toMatch(/NaN/); }
      });
    });
  }
});

describe('placement follows core/project side convention', () => {
  it('grids and honeycombs: solved from the joins, agreeing with `place` (no problems)', () => {
    for (const f of files.filter((x) => /2x2|hex_3|honeycomb|whipstitched|3x3/.test(x))) {
      const { L } = lay(readFileSync(f, 'utf8'));
      expect(L.project!.problems, name(f)).toEqual([]);
      expect(pieces(L).every((P) => P.placedBy === 'join' || P.placedBy === 'origin')).toBe(true);
    }
  });
  it('2 × 2 grid: Motif 2 right of Motif 1, Motif 4 above it (y down)', () => {
    const { L } = lay(readFileSync(`${FIX}project_granny_2x2_jayg.cro`, 'utf8'));
    const [m1, m2, m3, m4] = pieces(L).map((P) => P.center);
    expect(m2.x - m1.x).toBeGreaterThan(5); expect(Math.abs(m2.y - m1.y)).toBeLessThan(1e-6);
    expect(m4.y - m1.y).toBeLessThan(-5); expect(Math.abs(m3.x - m2.x)).toBeLessThan(1e-6);
    // side 1 faces down
    const s1 = pieces(L)[0].sides.find((s) => s.index === 1)!;
    expect((s1.a.y + s1.b.y) / 2).toBeGreaterThan(m1.y + 3);
  });
  it('a half-hexagon filler is turned over to fit both its seams (it is worked in rows)', () => {
    const { L } = lay(readFileSync(`${FIX}project_hex_halves.cro`, 'utf8'));
    const F = L.project!.pieces.find((P) => P.name === 'Filler')!;
    expect(F.shape).toBe('fan');
    expect(L.project!.problems).toEqual([]);
  });
  it('the four-corner meeting of a 2 × 2 join-as-you-go grid keeps its join stitches apart', () => {
    const { L } = lay(readFileSync(`${FIX}project_granny_2x2_jayg.cro`, 'utf8'));
    const spot = joinSpots(L).find((s) => s.kind === 'corner')!;
    expect(spot.pieces).toEqual([0, 1, 2, 3]);
    const near = L.project!.joins.filter((J) => dist(J.at, spot.at) < 1);
    expect(near.length).toBeGreaterThanOrEqual(3);
    for (let i = 0; i < near.length; i++) for (let j = i + 1; j < near.length; j++) expect(dist(near[i].at, near[j].at)).toBeGreaterThan(0.15);
  });
});

describe('legend and symbols of seams', () => {
  it('sc seams and sewn seams have their own legend entries', () => {
    const sc = lay(readFileSync(`${FIX}project_granny_2x2_sc_seam.cro`, 'utf8')).L;
    expect(legendEntries(sc).map((e) => e.abbr)).toContain('sc seam');
    const sewn = lay(readFileSync(`${CORPUS}solid-squares-whipstitched.cro`, 'utf8')).L;
    expect(legendEntries(sewn).map((e) => e.abbr)).toContain('sewn seam');
  });
});

describe('size and speed', () => {
  const grid = (c: number, r: number) => readFileSync(`${FIX}project_granny_2x2_jayg.cro`, 'utf8').replace('grid 2 x 2', `grid ${c} x ${r}`);
  for (const [c, r, budget] of [[4, 3, 1500], [10, 8, 6000]] as const) {
    it(`${c * r} motifs lay out within ${budget} ms`, () => {
      const p = compile(grid(c, r));
      let L = layoutChart(p.graph, paramsFor(p));
      // (against a reference workload timed alongside: timing.ts)
      const run = withinBudget(() => (L = layoutChart(p.graph, paramsFor(p))), budget, 3);
      expect(pieces(L).length).toBe(c * r);
      expect(L.project!.problems).toEqual([]);
      expect(run.ok, run.seen).toBe(true);
      // a regular grid: centres on a lattice
      const xs = new Set(pieces(L).map((P) => Math.round(P.center.x * 100)));
      expect(xs.size).toBe(c);
    }, 30000);
  }
});

describe('single-piece charts are unchanged', () => {
  it('no project data on a single-piece layout', () => {
    const p = compile(readFileSync(fileURLToPath(new URL('../../../../spec/fixtures/simple_doily.cro', import.meta.url)), 'utf8'));
    const L = layoutChart(p.graph, paramsFor(p));
    expect(L.project).toBeUndefined();
    expect(L.nodes.some((n) => n.joinMark || n.symbol.seam)).toBe(false);
  });
});
