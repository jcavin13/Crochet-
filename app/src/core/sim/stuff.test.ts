// The Stuffed view's physics (physics.md §7.5): the closed surface read off the graph, the bounded
// filling term against finite differences and known answers, and one shape from every start.
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { compilePattern } from '@/core/notation';
import { paramsFor, simConfig } from '@/core/params';
import { revolve, presetProfile } from '@/core/amigurumi';
import { axisOf, closedSurface, isClosed, selfCrossings, volume, type ClosedSurface } from './closedSurface';
import { buildNetwork, type Network } from './network';
import { springEnergy, type SpringSet } from './lbfgs';
import { formOf } from './formStart';
import { createSim } from './sim';
import { simulate } from './solve';
import { addFillEnergy, addShapeEnergy, chordsOf, closedParts, fillPressure, flatRing, Filling, meanStretch, PACKED_SHEAR, packedStiffness, RING_FROM, RING_FULL, setupStuffing, shapeStiffness, STUFFED_STRETCH, type StuffOptions } from './stuff';
import { ovalForm, ovalLength } from './ovalStart';
import { hungPart, outlineDistance } from './skirt';

const HEAD = 'title: t\nterms: US\nyarn: medium-4\nhook: 5.0mm\nnotation: 2\n\n';
function pattern(text: string) {
  const c = compilePattern(text.includes('notation:') ? text : HEAD + text);
  if (!c.pattern) throw new Error('does not compile: ' + JSON.stringify(c).slice(0, 400));
  return c.pattern;
}
const preset = (n: string) => pattern(readFileSync(fileURLToPath(new URL(`../../../../data/presets/amigurumi/${n}.cro`, import.meta.url)), 'utf8'));
const netOf = (p: ReturnType<typeof pattern>) => buildNetwork(p, paramsFor(p));
const TOADSTOOL = revolve({ profile: { points: [{ r: 0, z: 0 }, { r: 14, z: 0 }, { r: 12, z: 40 }, { r: 45, z: 38 }, { r: 46, z: 46 }, { r: 30, z: 72 }, { r: 0, z: 80 }] }, params: paramsFor(preset('sphere')) }).text;
const BALL = `Rnd 1: mr, 6 sc in ring. (6)
Rnd 2: inc x6. (12)
Rnd 3: *sc, inc* x6. (18)
Rnd 4: *2 sc, inc* x6. (24)
Rnd 5: *3 sc, inc* x6. (30)
Rnds 6-10: sc in each st around. (30)
Rnd 11: *3 sc, dec* x6. (24)
Rnd 12: *2 sc, dec* x6. (18)
Rnd 13: *sc, dec* x6. (12)
Rnd 14: dec x6. (6)
`;

/** a sphere of near-equal triangles, radius R */
function icosphere(R: number, times: number): { x: Float64Array; tri: number[] } {
  const t = (1 + Math.sqrt(5)) / 2;
  let V = [[-1, t, 0], [1, t, 0], [-1, -t, 0], [1, -t, 0], [0, -1, t], [0, 1, t], [0, -1, -t], [0, 1, -t], [t, 0, -1], [t, 0, 1], [-t, 0, -1], [-t, 0, 1]];
  let F = [[0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11], [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8], [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9], [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1]];
  for (let k = 0; k < times; k++) {
    const mid = new Map<string, number>(), W = V.slice();
    const m = (a: number, b: number) => { const e = a < b ? `${a}-${b}` : `${b}-${a}`; let q = mid.get(e); if (q === undefined) { q = W.length; W.push([0, 1, 2].map((d) => (V[a][d] / Math.hypot(...V[a]) + V[b][d] / Math.hypot(...V[b])) / 2)); mid.set(e, q); } return q; };
    F = F.flatMap(([a, b, c]) => { const p = m(a, b), q = m(b, c), r = m(c, a); return [[a, p, r], [p, b, q], [r, q, c], [p, q, r]]; });
    V = W;
  }
  return { x: Float64Array.from(V.flatMap((v) => { const l = Math.hypot(...v); return v.map((q) => (R * q) / l); })), tri: F.flat() };
}
const mesh = (tri: number[], lids: ClosedSurface['lids'] = []): ClosedSurface => ({ tri: Int32Array.from(tri), lids, rounds: [], spiral: [], end: 'sewn' });
function net(edges: [number, number, number][], n: number): SpringSet {
  const m = edges.length;
  return { n, m, I: Int32Array.from(edges, (e) => e[0]), J: Int32Array.from(edges, (e) => e[1]), L: Float64Array.from(edges, (e) => e[2]), kL: Float64Array.from(edges, (e) => 1 / e[2]), slack: new Uint8Array(m) };
}
const dist = (x: ArrayLike<number>, a: number, b: number) => Math.hypot(x[3 * a] - x[3 * b], x[3 * a + 1] - x[3 * b + 1], x[3 * a + 2] - x[3 * b + 2]);

const run = (w: Network, stretch: number, sewn = false) => { const j = setupStuffing(w, simConfig, { stretch, sewn }); j.run(Infinity); return { X: j.positions(), r: j.report(), j }; };

describe('the closed surface of the stitch graph', () => {
  it('closes every piece that ends in a round to draw shut, and turns outward where the right side is outside', () => {
    for (const n of ['bead', 'sphere', 'egg', 'pear', 'headbody']) {
      const w = netOf(preset(n)), r = closedSurface(w);
      if (!r.ok) throw new Error(`${n}: ${r.reason}`);
      expect(isClosed(r.surface), n).toBe(true);
      expect(r.surface.end).toBe('gathered');
      // every counting stitch is a corner of it
      expect(new Set(r.surface.rounds.flat()).size).toBe(w.graph.nodes.length);
    }
  });
  it('a missing triangle, or one turned over, is not closed', () => {
    const r = closedSurface(netOf(pattern(BALL)));
    if (!r.ok) throw new Error(r.reason);
    const T = Array.from(r.surface.tri);
    expect(isClosed({ ...r.surface, tri: Int32Array.from(T.slice(3)) })).toBe(false);
    expect(isClosed({ ...r.surface, tri: Int32Array.from([T[1], T[0], ...T.slice(2)]) })).toBe(false);
  });
  it('joined rounds, turned rounds, taller stitches, one-loop rounds and a small chain ring close too', () => {
    const joined = (extra: string, st = 'sc') => `Rnd 1: mr, ch 1, 6 ${st} in ring, join. (6)
Rnd 2: ${extra}ch 1, 2 ${st} in each st around, join. (12)
Rnd 3: ${extra}ch 1, *${st}, 2 ${st} in next st* x6, join. (18)
Rnd 4: ${extra}ch 1, ${st} in each st around, join. (18)
Rnd 5: ${extra}ch 1, *${st}, ${st}2tog* x6, join. (12)
Rnd 6: ${extra}ch 1, ${st}2tog x6, join. (6)
`;
    const cases: [string, string][] = [
      ['joined', joined('')], ['joined and turned', joined('turn, ')], ['hdc', joined('', 'hdc')],
      ['back loops', BALL.replace('Rnds 6-10: sc in', 'Rnds 6-10: sc blo in')],
      ['invisible decreases', BALL.replace(/dec/g, 'invdec')],
      ['chain ring', BALL.replace('mr, 6 sc in ring.', 'ch 4, join to form a ring, 6 sc in ring.')],
    ];
    for (const [n, t] of cases) {
      const r = closedSurface(netOf(pattern(t)));
      expect(r.ok ? 'closed' : r.reason, n).toBe('closed');
    }
  });
  it('says why an open, flat or lacy piece has none', () => {
    const why = (p: ReturnType<typeof pattern>) => { const r = closedParts(netOf(p)); return r.ok ? 'closed' : [r.reason, r.stitches]; };
    expect(why(preset('bowl'))).toEqual(['open', 57]);
    expect(why(preset('cylinder'))).toEqual(['open', 29]);
    expect(why(preset('cone'))).toEqual(['open', 29]);
    expect(why(pattern('Row 1: ch 11, sc in 2nd ch from hook and each ch across, turn. (10)\nRow 2: ch 1, sc in each st across. (10)\n'))).toEqual(['rows', undefined]);
    expect(why(pattern('Rnd 1: ch 4, join to form a ring, ch 1, *sc in ring, ch 3* x6, join. (6)\nRnd 2: *3 sc in next ch-3 sp* x6. (18)\n'))[0]).toBe('lace');
    // asked for, an open end is closed by a flat lid
    for (const n of ['bowl', 'cylinder', 'cone']) expect(closedParts(netOf(preset(n)), true).ok, n).toBe(true);
  });
});

describe('a wide flat ring partway up', () => {
  it('is measured on the form: not a disc at a closed end, not a step of one round', () => {
    const h = 6, tube = (n: number, r: number, z0: number) => Array.from({ length: n }, (_, k) => [r, z0 + h * k]);
    const R = (p: number[][]) => p.map((q) => q[0]), Z = (p: number[][]) => p.map((q) => q[1]);
    const disc = [6, 12, 18, 24, 30].map((r) => [r, 0]);
    const drum = [...disc, ...tube(8, 30, 6), ...[24, 18, 12, 6].map((r) => [r, 48])];
    expect(flatRing(R(drum), Z(drum), true)).toBe(0);
    // left open at 6, the same end is a ring round a hole
    expect(flatRing(R(drum), Z(drum), false)).toBeCloseTo(24 / 30);
    const stalk = [[6, 0], [12, 0], ...tube(6, 12, 6), [18, 36], [24, 36], [30, 36], ...tube(3, 36, 40)];
    expect(flatRing(R(stalk), Z(stalk), true)).toBeCloseTo((18 + 0.5 * 6) / 36); // the last step, 6 out and 4 up, counts half
  });
  it('counts a slope in part, so that nothing jumps as an underside gets steeper', () => {
    const at = (up: number) => { const p = [[6, 0], [12, 0], [12, 6], [12, 12], [18, 12 + up], [24, 12 + 2 * up], [30, 12 + 3 * up], [30, 40]]; return flatRing(p.map((q) => q[0]), p.map((q) => q[1]), true); };
    expect(at(0)).toBeCloseTo(0.6); expect(at(2.4)).toBeCloseTo(0.6); expect(at(12)).toBe(0);
    for (let up = 0; up < 12; up += 0.2) { expect(at(up + 0.2)).toBeLessThanOrEqual(at(up) + 1e-12); expect(at(up) - at(up + 0.2)).toBeLessThan(0.07); }
    expect(packedStiffness(RING_FROM)).toBe(0); expect(packedStiffness(RING_FULL)).toBe(PACKED_SHEAR); expect(packedStiffness((RING_FROM + RING_FULL) / 2)).toBeCloseTo(PACKED_SHEAR / 2);
  });
  it('is found on mushrooms, and on no other preset', () => {
    const mu = (w: Network) => { const j = setupStuffing(w, simConfig, { stretch: 0.03, sewn: true }); return j.filling.parts[0].mu; };
    for (const w of [netOf(preset('mushroom')), netOf(pattern(TOADSTOOL))]) expect(mu(w)).toBe(PACKED_SHEAR);
    for (const n of ['bead', 'sphere', 'egg', 'pear', 'headbody', 'cone', 'cylinder', 'bowl']) expect(mu(netOf(preset(n))), n).toBe(0);
  });
});

describe('the filling term', () => {
  it('volume of known solids, wherever they stand', () => {
    const { x, tri } = icosphere(10, 3);
    expect(volume(mesh(tri), x) / ((4 / 3) * Math.PI * 1000)).toBeCloseTo(1, 1);
    expect(volume(mesh(tri), x.map((v, i) => v + [100, -40, 7][i % 3]))).toBeCloseTo(volume(mesh(tri), x), 6);
    // a 24-sided prism: walls and two lids
    const n = 24, R = 5, h = 8, P: number[] = [], T: number[] = [], up: number[] = [], low: number[] = [];
    for (let k = 0; k < n; k++) { const a = (2 * Math.PI * k) / n; low.push(P.length / 3); P.push(R * Math.cos(a), R * Math.sin(a), 0); up.push(P.length / 3); P.push(R * Math.cos(a), R * Math.sin(a), h); }
    for (let k = 0; k < n; k++) { const j = (k + 1) % n; T.push(low[k], low[j], up[j], low[k], up[j], up[k]); }
    const s = mesh(T, [{ rim: up, turn: 1 }, { rim: low, turn: -1 }]);
    expect(isClosed(s)).toBe(true);
    expect(volume(s, P)).toBeCloseTo((n / 2) * R * R * Math.sin((2 * Math.PI) / n) * h, 8);
  });
  it('gradient agrees with finite differences, lids and all', () => {
    const w = netOf(preset('cylinder')), r = closedSurface(w, { sewn: true });
    if (!r.ok) throw new Error(r.reason);
    const x = formOf(w, simConfig)!.X.map((v, i) => v + Math.sin(3.7 * i)), g = new Float64Array(x.length), t = new Float64Array(x.length), buf = new Float64Array(x.length);
    const V0 = 1.2 * Math.abs(volume(r.surface, x)), E = (y: Float64Array) => addFillEnergy(r.surface, y, t.fill(0), 0, V0, buf);
    addFillEnergy(r.surface, x, g, 0, V0, buf);
    let worst = 0, size = 0;
    for (let i = 0; i < x.length; i += 7) {
      const y = Float64Array.from(x); y[i] += 1e-3; const a = E(y); y[i] -= 2e-3;
      worst = Math.max(worst, Math.abs((a - E(y)) / 2e-3 - g[i])); size = Math.max(size, Math.abs(g[i]));
    }
    expect(size).toBeGreaterThan(0.1);
    expect(worst / size).toBeLessThan(1e-6);
  });
  it('is bounded: blown up or turned inside out it only costs more, where a constant pressure runs away', () => {
    const w = netOf(pattern(BALL)), r = closedSurface(w);
    if (!r.ok) throw new Error(r.reason);
    const X = formOf(w, simConfig)!.X, V0 = 1.3 * Math.abs(volume(r.surface, X)), buf = new Float64Array(X.length), g = new Float64Array(X.length);
    const at = (s: number) => addFillEnergy(r.surface, X.map((v) => s * v), g.fill(0), 0, V0, buf);
    for (const s of [-30, -3, -1, 0, 0.5, 1, 1.1, 3, 30, 300]) expect(at(s)).toBeGreaterThanOrEqual(0);
    expect(at(300)).toBeGreaterThan(at(30));
    const springs: SpringSet = { n: w.nParticles, m: w.m, I: w.I, J: w.J, L: w.L, kL: w.k.map((k, q) => k / w.L[q]), slack: w.slack };
    const pressure = (s: number) => springEnergy(springs, X.map((v) => s * v), g) - 0.002 * s ** 3 * Math.abs(volume(r.surface, X));
    expect(pressure(300)).toBeLessThan(pressure(30));
    expect(pressure(30)).toBeLessThan(0);
  });
});

describe('known answers', () => {
  it('a sphere of an even net stays a sphere, its wall tension P·R/2 and the stretch that tension asks for', () => {
    const { x, tri } = icosphere(30, 3), seen = new Set<string>(), E: [number, number, number][] = [];
    for (let t = 0; t < tri.length; t += 3) for (let k = 0; k < 3; k++) { const a = tri[t + k], b = tri[t + ((k + 1) % 3)], e = a < b ? `${a}-${b}` : `${b}-${a}`; if (!seen.has(e)) { seen.add(e); E.push([a, b, dist(x, a, b)]); } }
    const s = mesh(tri), springs = net(E, x.length / 3), part = { surface: s, fabric: E.map((_, q) => q), V0: 0 };
    const f = new Filling(springs, [part], x, 0.08);
    f.run();
    expect(f.converged).toBe(true);
    const r = Array.from({ length: x.length / 3 }, (_, i) => Math.hypot(f.x[3 * i], f.x[3 * i + 1], f.x[3 * i + 2])), R = r.reduce((a, b) => a + b, 0) / r.length;
    expect(R / 30).toBeCloseTo(1.08, 2);
    expect((Math.max(...r) - Math.min(...r)) / R).toBeLessThan(0.02);
    // the pull across a cut through the middle, per length of the cut
    const P = fillPressure(volume(s, f.x), part.V0);
    let pull = 0;
    for (const [a, b, L] of E) if ((f.x[3 * a + 2] > 0.01) !== (f.x[3 * b + 2] > 0.01)) { const d = dist(f.x, a, b); pull += ((d / L - 1) * Math.abs(f.x[3 * a + 2] - f.x[3 * b + 2])) / d; }
    const T = pull / (2 * Math.PI * R);
    expect(T / ((P * R) / 2)).toBeCloseTo(1, 1);
    // an even net of triangles of side a carries √3·(force of one side)/a
    const a = E.reduce((q, [i, j]) => q + dist(f.x, i, j), 0) / E.length;
    expect((Math.sqrt(3) * 0.08) / a / ((P * R) / 2)).toBeCloseTo(1, 1);
  });
  it('a closed tube is pulled twice as hard round as along', () => {
    const n = 36, m = 25, w = 6.5, h = 6.2, R = (n * w) / (2 * Math.PI), P: number[] = [], T: number[] = [], E: [number, number, number][] = [];
    const id = (r: number, k: number) => r * n + (k % n);
    for (let r = 0; r < m; r++) for (let k = 0; k < n; k++) { const a = (2 * Math.PI * k) / n; P.push(R * Math.cos(a), R * Math.sin(a), r * h); }
    for (let r = 0; r < m; r++) for (let k = 0; k < n; k++) {
      E.push([id(r, k), id(r, k + 1), w]);
      if (r) { E.push([id(r - 1, k), id(r, k), h]); T.push(id(r - 1, k), id(r - 1, k + 1), id(r, k + 1), id(r - 1, k), id(r, k + 1), id(r, k)); }
    }
    const rim = (r: number) => Array.from({ length: n }, (_, k) => id(r, k));
    const s = mesh(T, [{ rim: rim(m - 1), turn: 1 }, { rim: rim(0), turn: -1 }]);
    expect(isClosed(s)).toBe(true);
    const part = { surface: s, fabric: E.map((_, q) => q), V0: 0 }, f = new Filling(net(E, n * m), [part], Float64Array.from(P), 0.08);
    f.run();
    expect(f.converged).toBe(true);
    const c = 12, dw = dist(f.x, id(c, 0), id(c, 1)), dh = dist(f.x, id(c, 0), id(c + 1, 0));
    const round = (dw / w - 1) / dh, along = (dh / h - 1) / dw, p = fillPressure(volume(s, f.x), part.V0), r = dw / (2 * Math.sin(Math.PI / n));
    expect(round / along).toBeCloseTo(2, 1);
    expect(round / (p * r)).toBeCloseTo(1, 1);
  });
});

describe('stuffed pieces', () => {
  /** mean radius and height of every round, from the piece's own axis */
  const outline = (s: ClosedSurface, X: Float64Array) => {
    const ax = axisOf(s, X), c = [0, 1, 2].map((d) => s.rounds.flat().reduce((t, i) => t + X[3 * i + d], 0) / s.rounds.flat().length);
    return s.rounds.map((ids) => { let r = 0, z = 0; for (const i of ids) { const v = [0, 1, 2].map((d) => X[3 * i + d] - c[d]), t = v[0] * ax[0] + v[1] * ax[1] + v[2] * ax[2]; z += t; r += Math.sqrt(Math.max(0, v[0] ** 2 + v[1] ** 2 + v[2] ** 2 - t * t)); } return { r: r / ids.length, z: z / ids.length }; });
  };
  it('selfCrossings sees one side pushed through the other', () => {
    const { j, X } = run(netOf(pattern(BALL)), 0.08), s = j.surfaces[0];
    expect(selfCrossings(s, X)).toBe(0);
    const ax = axisOf(s, X), pushed = Float64Array.from(X);
    for (const i of s.rounds[0]) for (let d = 0; d < 3; d++) pushed[3 * i + d] += 80 * ax[d];
    expect(selfCrossings(s, pushed)).toBeGreaterThan(0);
  });
  it('reach the stretch asked for, settle and do not pass through themselves', () => {
    for (const n of ['bead', 'sphere', 'egg', 'pear', 'headbody', 'cone', 'cylinder']) for (const stretch of Object.values(STUFFED_STRETCH)) {
      const w = netOf(preset(n)), { r, j } = run(w, stretch, true);
      expect(j.converged(), n).toBe(true);
      expect(Math.abs(r.stretch - stretch), n).toBeLessThan(2e-3);
      expect(r.crossings, n).toBe(0);
    }
  });
  it('the generated ball stays a ball; a neck stays a neck; a flat base domes', () => {
    const ball = run(netOf(preset('sphere')), 0.08).r;
    expect(ball.height / ball.width).toBeGreaterThan(0.94);
    expect(ball.height / ball.width).toBeLessThan(1.06);
    const hb = run(netOf(preset('headbody')), 0.08), o = outline(hb.j.surfaces[0], hb.X), rs = o.map((p) => p.r), neck = Math.min(...rs.slice(8, 20));
    expect(neck).toBeLessThan(0.62 * Math.max(...rs.slice(0, 12)));
    expect(neck).toBeLessThan(0.5 * Math.max(...rs.slice(16)));
    // the flat base (Rnds 1–5) bulges: its middle stands proud of its edge by a good part of a round
    const cy = run(netOf(preset('cylinder')), 0.08, true), b = outline(cy.j.surfaces[0], cy.X);
    expect(b[4].z - b[0].z).toBeGreaterThan(5);
    // it is shown standing on its open end, a closed piece the way it was worked
    const rise = (q: typeof cy, a: number[]) => { const at = (ids: number[]) => ids.reduce((t, i) => t + a[0] * q.X[3 * i] + a[1] * q.X[3 * i + 1] + a[2] * q.X[3 * i + 2], 0) / ids.length, R = q.j.surfaces[0].rounds; return at(R[R.length - 1]) - at(R[0]); };
    expect(rise(cy, cy.r.axis)).toBeLessThan(-50);
    expect(rise(hb, hb.r.axis)).toBeGreaterThan(100);
  });
  it('ends in one shape from the form, from the empty bag and from a squashed start', () => {
    const p = preset('egg'), w = netOf(p), { j } = run(w, 0.03), empty = Float64Array.from(simulate(p, paramsFor(p), { network: w, gtolRound: 1e-4, gtolFinal: 1e-5 }).positions), form = formOf(w, simConfig)!.X;
    const outer = (X: Float64Array) => w.nNodes && Array.from({ length: w.nNodes }, (_, i) => dist(X, i, (i * 37 + 150) % w.nNodes));
    const want = outer(j.positions()) as number[];
    for (const start of [empty, form.map((v, i) => (i % 3 === 2 ? 0.3 * v : v))]) {
      const x0 = Float64Array.from(start);
      if (volume(j.surfaces[0], x0) < 0) for (let i = 0; i < x0.length; i += 3) x0[i] = -x0[i];
      const f = new Filling(j.filling.springs, j.filling.parts.map((q) => ({ ...q })), x0, 0.03);
      f.run();
      expect(f.converged).toBe(true);
      // distances between stitches all over the piece: the same shape, however it lies
      expect(Math.max(...(outer(f.x) as number[]).map((d, k) => Math.abs(d - want[k])))).toBeLessThan(0.3);
    }
  });
  it('depends little on the stiffness of the yarn: three times stiffer or softer against bending', () => {
    const w = netOf(preset('headbody')), base = run(w, 0.08), size = base.r;
    for (const f of [3, 1 / 3]) {
      const stiff: Network = { ...w, k: w.k.map((k, q) => (w.kind[q] >= 3 ? f * k : k)) }, r = run(stiff, 0.08).r;
      expect(Math.abs(r.width / size.width - 1)).toBeLessThan(0.01);
      expect(Math.abs(r.height / size.height - 1)).toBeLessThan(0.02);
    }
  });
  it('createSim shows it round by round and leaves the network and the other states alone', () => {
    const p = pattern(BALL), P = paramsFor(p), w = buildNetwork(p, P), L = Float64Array.from(w.L), k = Float64Array.from(w.k);
    const sim = createSim(p, P, { network: w, stuff: { stretch: 0.08 }, start: 'form' });
    expect(sim.stuffed()).toBeUndefined();
    for (let n = 0; n < 5000 && !sim.step(20).done; n++) { /* fill */ }
    expect(sim.converged()).toBe(true);
    const r = sim.stuffed()!;
    expect(r.stretch).toBeCloseTo(0.08, 3);
    expect(sim.metric()).toBeUndefined();
    sim.setUptoRound(4); sim.step(5);
    w.particleRound.forEach((q, i) => expect(Number.isNaN(sim.positions[3 * i])).toBe(q > 4));
    expect(w.L).toEqual(L); expect(w.k).toEqual(k);
    const open = createSim(preset('bowl'), P, { stuff: { stretch: 0.08 } });
    expect(() => open.step(10)).toThrow(/does not close/);
  }, 60000);
});

describe('packed filling keeps its shape (a wide flat underside)', () => {
  it('costs what the stated shear stiffness says, nothing for growing evenly, and has the right gradient', () => {
    // a ball of 642 points, the chords from the generator's own rule
    const { x, tri } = icosphere(30, 3), n = x.length / 3, order = Array.from({ length: n }, (_, i) => i).sort((a, b) => x[3 * a + 2] - x[3 * b + 2]);
    const Z = Array.from({ length: 41 }, (_, k) => -30 + 1.5 * k), R = Z.map((z) => Math.sqrt(Math.max(0, 900 - z * z)));
    const c = chordsOf(order, x, 0, R, Z, 6.5), V = volume(mesh(tri), x);
    expect(c.L.length).toBeGreaterThan(5 * n);
    const E = (y: Float64Array) => addShapeEnergy(c, 1, y, new Float64Array(y.length), 0);
    expect(E(x.map((v) => 1.3 * v))).toBeLessThan(1e-18);
    // κ = 15 G V / ΣL: a small squash ε at constant volume stores G V ε:ε
    const len = c.L.reduce((a, b) => a + b, 0), e = 1e-3;
    const bent = [[e, e, -2 * e], [-2 * e, e, e], [e, -e, 0]];
    for (const [a, b, d] of bent) { const k = (E(x.map((v, i) => v * (1 + [a, b, d][i % 3]))) * 15) / len; expect(k / (a * a + b * b + d * d)).toBeGreaterThan(0.85); expect(k / (a * a + b * b + d * d)).toBeLessThan(1.15); }
    expect(V).toBeGreaterThan(0);
    const y = x.map((v, i) => v * (1 + 0.1 * [1, -0.5, 0.3][i % 3]) + 0.3 * Math.sin(7 * i)), g = new Float64Array(y.length);
    addShapeEnergy(c, 0.7, y, g, 0);
    for (const i of [0, 100, 501, 1200]) { const h = 1e-4, p = y.slice(), m = y.slice(); p[i] += h; m[i] -= h; const no = new Float64Array(y.length); expect(g[i]).toBeCloseTo((addShapeEnergy(c, 0.7, p, no, 0) - addShapeEnergy(c, 0.7, m, no, 0)) / (2 * h), 6); }
  });
  const flat = (w: Network, o: StuffOptions) => { const j = setupStuffing(w, simConfig, { sewn: true, ...o }); j.run(Infinity); return { j, r: j.report() }; };
  it('a mushroom stays a mushroom: lower and wider than under an even filling, near its drawn size', () => {
    for (const [w, drawn] of [[netOf(preset('mushroom')), 40], [netOf(pattern(TOADSTOOL)), 80]] as const) for (const stretch of [0.03, 0.08]) {
      const air = flat(w, { stretch, mu: 0 }).r, own = flat(w, { stretch });
      expect(own.j.converged()).toBe(true); expect(own.r.packed).toBe(true); expect(own.r.crossings).toBe(0);
      expect(own.r.stretch).toBeCloseTo(stretch, 3);
      expect(own.r.height).toBeLessThan(air.height - 7); expect(own.r.height).toBeGreaterThan(drawn);
      expect(own.r.width).toBeGreaterThan(air.width);
      // G = µP, P the pressure the fabric really is under
      const [p] = own.j.filling.parts, s = own.j.filling.springs, x = own.j.filling.x; let f = 0;
      for (const q of p.fabric) { const d = dist(x, s.I[q], s.J[q]); f += s.kL[q] * (d - s.L[q]) * d; }
      const V = volume(p.surface, x), G = (shapeStiffness(s, p, stretch) * p.chords!.L.reduce((a, b) => a + b, 0)) / 15 / V;
      expect(G / (f / 3 / V)).toBeGreaterThan(0.85 * PACKED_SHEAR); expect(G / (f / 3 / V)).toBeLessThan(1.15 * PACKED_SHEAR);
      expect(meanStretch(s, x, p.fabric)).toBeCloseTo(stretch, 3);
    }
  });
  it('is the same shape from different starts', () => {
    const j = setupStuffing(netOf(pattern(TOADSTOOL)), simConfig, { stretch: 0.03, sewn: true }), x0 = j.filling.x.slice();
    j.run(Infinity);
    // every stitch up to the last four rounds: the same to half a millimetre. Where the top is drawn shut, it depends on the start
    // which stitches of the pucker stand up and which lie down, 1 to 3 mm (before the seam of the spiral was closed as well;
    // the first version of this test looked at every seventh stitch and missed most of that)
    const rs = j.surfaces[0].rounds, off = (x: ArrayLike<number>, ids: number[]) => ids.flatMap((a, k) => ids.slice(k + 1).filter((_, q) => q % 5 === 0).map((b) => Math.abs(dist(x, a, b) - dist(j.filling.x, a, b))));
    const rms = (v: number[]) => Math.sqrt(v.reduce((a, b) => a + b * b, 0) / v.length);
    for (const start of [x0.map((v, i) => v * [0.7, 0.7, 1.4][i % 3]), x0.map((v, i) => v + 2 * Math.sin(3 * i))]) {
      const f = new Filling(j.filling.springs, j.filling.parts.map((q) => ({ ...q })), start, 0.03);
      f.run();
      expect(f.converged).toBe(true);
      const most = off(f.x, rs.slice(0, -4).flat());
      expect(rms(most)).toBeLessThan(0.15); expect(Math.max(...most)).toBeLessThan(0.7);
      expect(rms(off(f.x, rs.flat()))).toBeLessThan(0.5);
    }
  });
});

describe('the seam of a spiral', () => {
  const step = (w: Network) => {
    const { X, j } = run(w, 0.03, true), rs = j.surfaces[0].rounds.map((q) => [...q].sort((a, b) => a - b));
    let seam = 0, side = 0;
    for (let r = 1; r + 2 < rs.length; r++) { seam += dist(X, rs[r].at(-1)!, rs[r + 1][0]); side += dist(X, rs[r][2], rs[r][3]); }
    return { ratio: seam / side, j };
  };
  it('closes: from one round to the next is one stitch on, as anywhere else (it gaped by a third)', () => {
    for (const n of ['sphere', 'pear', 'bowl']) { const { ratio, j } = step(netOf(preset(n))); expect(j.converged(), n).toBe(true); expect(ratio, n).toBeGreaterThan(0.95); expect(ratio, n).toBeLessThan(1.08); }
  });
  it('the first round stays a closed ring, and joined rounds and the network keep their lengths', () => {
    const w = netOf(preset('sphere')), L = Float64Array.from(w.L), s = run(w, 0.03).j, own = s.filling.springs, first = s.surfaces[0].rounds[1].reduce((a, b) => Math.min(a, b));
    expect(w.L).toEqual(L);
    const at = (a: number, b: number) => { for (let q = 0; q < w.m; q++) if (w.kind[q] === 0 && w.I[q] === a && w.J[q] === b) return q; throw new Error('no link'); };
    expect(own.L[at(first - 1, first)]).toBe(L[at(first - 1, first)]);
    // and so does a last round drawn shut
    const shut = Math.min(...s.surfaces[0].rounds.at(-1)!);
    expect(s.surfaces[0].end).toBe('gathered'); expect(own.L[at(shut - 1, shut)]).toBe(L[at(shut - 1, shut)]);
    const joined = netOf(pattern(`${HEAD}Rnd 1: mr, ch 1, 6 sc in ring, join. (6)\nRnd 2: ch 1, 2 sc in each st around, join. (12)\nRnds 3-6: ch 1, sc in each st around, join. (12)\n`)), J = setupStuffing(joined, simConfig, { stretch: 0.03, sewn: true });
    expect(J.surfaces[0].spiral.some(Boolean)).toBe(false);
    expect(Array.from(J.filling.springs.L.subarray(0, joined.m))).toEqual(Array.from(joined.L));
  });
});

describe('parts worked into a stuffed body', () => {
  const P = paramsFor(preset('sphere'));
  const skirt = (t: number, flareDeg: number, lengthMm = 30, name = 'skirt') => ({ at: { t }, loop: 'blo' as const, use: 'ridge' as const, for: name, part: { kind: 'skirt' as const, lengthMm, flareDeg, down: true, edge: 'plain' as const } });
  const dressed = (profile: string | { r: number; z: number }[], ...loops: ReturnType<typeof skirt>[]) => pattern(revolve({ profile: typeof profile === 'string' ? presetProfile(profile) : { points: profile }, params: P, loops }).text);
  const go = (p: ReturnType<typeof pattern>, stretch = 0.08) => { const w = netOf(p), j = setupStuffing(w, simConfig, { stretch }); expect(j.positions().some(Number.isNaN)).toBe(true); j.run(Infinity); return { w, j, X: j.positions(), r: j.report() }; };
  /** signed solid angle of the closed surface seen from stitch i, in turns: 1 inside, 0 outside */
  const turns = (s: ClosedSurface, X: ArrayLike<number>, i: number) => {
    const mid = s.lids.map(({ rim }) => [0, 1, 2].map((d) => rim.reduce((t, q) => t + X[3 * q + d], 0) / rim.length)), T = [...s.tri];
    s.lids.forEach(({ rim, turn }, l) => rim.forEach((a, k) => { const b = rim[(k + 1) % rim.length]; T.push(...(turn > 0 ? [a, b] : [b, a]), -1 - l); }));
    let w = 0;
    for (let t = 0; t < T.length; t += 3) {
      const [a, b, c] = [0, 1, 2].map((k) => [0, 1, 2].map((d) => (T[t + k] < 0 ? mid[-1 - T[t + k]][d] : X[3 * T[t + k] + d]) - X[3 * i + d]));
      const dot = (u: number[], v: number[]) => u[0] * v[0] + u[1] * v[1] + u[2] * v[2], [la, lb, lc] = [a, b, c].map((v) => Math.hypot(...v));
      w += 2 * Math.atan2(a[0] * (b[1] * c[2] - b[2] * c[1]) + a[1] * (b[2] * c[0] - b[0] * c[2]) + a[2] * (b[0] * c[1] - b[1] * c[0]), la * lb * lc + dot(a, b) * lc + dot(b, c) * la + dot(c, a) * lb);
    }
    return Math.abs(w) / (4 * Math.PI);
  };
  it('knows how far a point is from an outline, and which way is out', () => {
    const drum = [{ r: 0, z: 0 }, { r: 10, z: 0 }, { r: 10, z: 20 }, { r: 0, z: 20 }];
    expect(outlineDistance(drum, 13, 10)).toMatchObject({ d: 3, nr: 1, nz: 0 });
    expect(outlineDistance(drum, 8, 10)).toMatchObject({ d: -2, nr: 1 });
    expect(outlineDistance(drum, 13, 24)).toMatchObject({ d: 5, nr: 0.6, nz: 0.8 });
    expect(outlineDistance(drum, 10, 10)).toMatchObject({ d: 0, nr: 1 });
  });
  it('a skirt hangs outside its body, below its join, at light and firm; the body is the one without it', () => {
    const p = dressed('pear', skirt(0.6, 30)), first = p.graph.pieces![1].firstNode;
    const bare = netOf(pattern(revolve({ profile: presetProfile('pear'), params: P }).text));
    expect(bare.nNodes).toBe(first);
    for (const stretch of [0.03, 0.08]) {
      const { w, j, X, r } = go(p, stretch);
      expect(j.converged()).toBe(true);
      expect(r).toMatchObject({ leftOut: [], hung: ['Skirt'], bunched: [], crossings: 0, bodies: 1 });
      expect(X.some(Number.isNaN)).toBe(false);
      const z = (i: number) => [0, 1, 2].reduce((t, d) => t + X[3 * i + d] * r.axis[d], 0), mean = (v: number[]) => v.reduce((a, b) => a + b, 0) / v.length;
      const h = hungPart(w, 1)!, join = mean(h.rounds[0].flatMap((i) => w.anchors[i]).map(z)), hem = mean(h.rounds[h.rounds.length - 1].map(z));
      expect(join - hem).toBeGreaterThan(18); expect(join - hem).toBeLessThan(31);
      for (let i = first; i < w.nNodes; i++) expect(turns(j.surfaces[0], X, i)).toBeLessThan(0.5);
      // the body has the shape it has without the skirt: the same distances between its stitches
      const own = setupStuffing(bare, simConfig, { stretch }); own.run(Infinity);
      const Y = own.positions(), ids = Array.from({ length: first }, (_, i) => i).filter((i) => i % 7 === 0);
      let worst = 0;
      for (const a of ids) for (const b of ids) worst = Math.max(worst, Math.abs(dist(X, a, b) - dist(Y, a, b)));
      expect(worst).toBeLessThan(0.5);
    }
  });
  it('two skirts: the upper one lies outside the lower one', () => {
    const p = dressed('headbody', skirt(0.2, 45, 24, 'under'), skirt(0.32, 30, 40, 'over')), { w, j, X, r } = go(p);
    expect(r).toMatchObject({ hung: ['Under', 'Over'], bunched: [] });
    const h = [1, 2].map((k) => hungPart(w, k)!), ax = r.axis, all = j.surfaces[0].rounds.flat(), c = [0, 1, 2].map((d) => all.reduce((t, i) => t + X[3 * i + d], 0) / all.length);
    const rz = (i: number) => { const v = [0, 1, 2].map((d) => X[3 * i + d] - c[d]), z = v[0] * ax[0] + v[1] * ax[1] + v[2] * ax[2]; return { r: Math.sqrt(Math.max(0, v[0] ** 2 + v[1] ** 2 + v[2] ** 2 - z * z)), z }; };
    const ring = (ids: number[]) => { const v = ids.map(rz); return { r: v.reduce((t, q) => t + q.r, 0) / v.length, z: v.reduce((t, q) => t + q.z, 0) / v.length }; };
    const u = [...h[0].rounds].reverse().map(ring), under = [{ r: 0, z: u[0].z }, ...u, { r: 0, z: u[u.length - 1].z }];
    expect(Math.min(...h[1].rounds.flat().map(rz).map((q) => outlineDistance(under, q.r, q.z).d))).toBeGreaterThan(1.5);
  });
  it('says so when a part is too narrow to pass over the body, and leaves out what is not worked all round', () => {
    // a tube from the neck of a body 7.6 cm wide
    const body = [[0, 0], [38, 30], [30, 60], [16, 72], [34, 105], [0, 140]].map(([r, z]) => ({ r, z }));
    expect(go(dressed(body, skirt(0.5, 10, 40, 'cape'))).r).toMatchObject({ hung: ['Cape'], bunched: ['Cape'] });
    const ear = BALL.replace('Rnds 6-10: sc in each st around. (30)', 'Rnds 6-8: sc in each st around. (30)\nRnd 9: sc in blo of each st around. (30)\nRnd 10: sc in each st around. (30)');
    const ears = [1, 2].map((k) => `piece Ear${k}:\n${k === 1 ? 'Row 1' : 'Rnd 1'}: sc in flo of next 5 st of Rnd 8 of Body${k === 1 ? ', turn' : ''}. (5)\n${k === 1 ? 'Row 2: ch 1, sc in each st across' : 'Rnd 2: sc in each st around'}. (5)\n`);
    for (const [k, e] of ears.entries()) {
      const w = netOf(pattern(`${HEAD}piece Body:\n${ear}\n${e}\nmake Body: Body.\nmake Ear: Ear${k + 1}.\n`));
      expect(hungPart(w, 1), String(k)).toBeNull();
      const j = setupStuffing(w, simConfig, { stretch: 0.03 }); j.run(Infinity);
      expect(j.report()).toMatchObject({ leftOut: ['Ear'], hung: [] });
      expect(j.positions().slice(3 * w.graph.pieces![1].firstNode, 3 * w.nNodes).every(Number.isNaN)).toBe(true);
    }
  });
});

describe('a piece worked round both sides of a chain', () => {
  const SOLE = `Foundation: ch 9.
Rnd 1: sc in 2nd ch from hook, sc in next 6 chs, 3 sc in next ch, working along the other side of the chain, sc in next 6 chs, 2 sc in next ch. (18)
Rnd 2: 2 sc in next st, sc in next 6 sts, 2 sc in each of next 3 sts, sc in next 6 sts, 2 sc in each of next 2 sts. (24)
Rnds 3-5: sc in each st around. (24)
`;
  const FOOT = `${SOLE}Rnd 6: sc in next 6 sts, dec x6, sc in next 6 sts. (18)
Rnds 7-10: sc in each st around. (18)
Rnd 11: *sc, dec* x6. (12)
Rnd 12: dec x6. (6)
`;
  it('closes: the chain is an opening sewn up by round 1 on both its sides', () => {
    const w = netOf(pattern(FOOT)), r = closedSurface(w);
    if (!r.ok) throw new Error(r.reason);
    expect(isClosed(r.surface)).toBe(true);
    expect(r.surface).toMatchObject({ end: 'gathered', lids: [{ turn: -1 }] });
    expect(r.surface.rounds).toHaveLength(12);
    // eight chains, one skipped to turn: all of them are corners of the surface
    expect(new Set(r.surface.tri).size).toBe(w.nNodes - 1);
    // the sole alone is open; a chain worked along one side only is no such start
    expect(closedParts(netOf(pattern(SOLE)))).toEqual({ ok: false, reason: 'open', stitches: 24 });
    expect(closedParts(netOf(pattern(SOLE)), true).ok).toBe(true);
  });
  it('its stitches keep their size where the rounds stop growing, and the network is left as it is', () => {
    const w = netOf(pattern(FOOT)), f = ovalForm(w, simConfig)!, L = Float64Array.from(w.L);
    expect(Math.max(...Array.from(L).filter((_, q) => w.kind[q] === 2))).toBeGreaterThan(40); // the flat reference's
    for (let q = 0; q < w.m; q++) { const l = ovalLength(w, f.X, q); if (l !== null) { expect(l).toBeLessThan(13); expect(l).toBeGreaterThan(3); } }
    // where every round lies outside the one before, both say the same
    for (let q = 0; q < w.m; q++) if (Math.max(w.particleRound[w.I[q]], w.particleRound[w.J[q]]) <= 2 && w.kind[q] === 1) expect(Math.abs(ovalLength(w, f.X, q)! - L[q])).toBeLessThan(0.6);
    setupStuffing(w, simConfig, { stretch: 0.03 }).run(Infinity);
    expect(w.L).toEqual(L);
  });
  it('a foot fills out without folds: longer than wide, the leg behind the toe; the same as one of two pieces', () => {
    const w = netOf(pattern(FOOT)), { X, j, r } = run(w, 0.08);
    expect(j.converged()).toBe(true);
    expect(r).toMatchObject({ crossings: 0, sewn: false, packed: false });
    const mid = (ids: number[]) => [0, 1, 2].map((d) => ids.reduce((t, i) => t + X[3 * i + d], 0) / ids.length), s = j.surfaces[0];
    // the middle of the sole lies well in front of the line up the leg
    const a = mid(s.rounds[7]), up = mid(s.rounds[9]).map((v, d) => v - a[d]), v = mid(s.rounds[2]).map((q, d) => q - a[d]);
    const along = v.reduce((t, q, d) => t + q * up[d], 0) / Math.hypot(...up);
    expect(Math.sqrt(v.reduce((t, q) => t + q * q, 0) - along * along)).toBeGreaterThan(5);
    const two = netOf(pattern(`${HEAD}piece Foot:\n${FOOT}\npiece Ball:\n${BALL}\nmake Foot: Foot.\nmake Ball: Ball.\n`)), both = run(two, 0.08);
    expect(both.r).toMatchObject({ bodies: 2, leftOut: [], crossings: 0 });
    const ids = s.rounds.flat().filter((_, k) => k % 5 === 0);
    for (const a of ids) for (const b of ids) expect(Math.abs(dist(both.X, a, b) - dist(X, a, b))).toBeLessThan(1);
  });
  it('has its right side outside, like a ball: the rounds run the same way seen from the last one', () => {
    const way = (text: string) => {
      const { X, j } = run(netOf(pattern(text)), 0.03), s = j.surfaces[0], p = (i: number) => [0, 1, 2].map((d) => X[3 * i + d]), mid = (ids: number[]) => ids.map(p).reduce((a, b) => a.map((v, d) => v + b[d] / ids.length), [0, 0, 0]);
      const ids = s.rounds[4].slice().sort((a, b) => a - b), c = mid(ids), up = mid(s.rounds[5]).map((v, d) => v - c[d]);
      return Math.sign(ids.reduce((t, i, k) => { const u = p(i).map((v, d) => v - c[d]), w = p(ids[(k + 1) % ids.length]).map((v, d) => v - c[d]); return t + (u[1] * w[2] - u[2] * w[1]) * up[0] + (u[2] * w[0] - u[0] * w[2]) * up[1] + (u[0] * w[1] - u[1] * w[0]) * up[2]; }, 0));
    };
    expect(way(BALL)).toBe(-1);
    expect(way(FOOT)).toBe(-1);
  });
  it('sewn onto something flat, its open end is flat', () => {
    const { X, j, r } = run(netOf(pattern(SOLE)), 0.08, true), rim = j.surfaces[0].rounds.at(-1)!;
    // every stitch of the edge in the plane through three of them
    const p = (i: number) => [0, 1, 2].map((d) => X[3 * i + d]), [a, b, c] = [0, 8, 16].map((k) => p(rim[k])), u = b.map((v, d) => v - a[d]), v = c.map((q, d) => q - a[d]);
    const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], l = Math.hypot(...n);
    for (const i of rim) expect(Math.abs(p(i).reduce((t, q, d) => t + ((q - a[d]) * n[d]) / l, 0))).toBeLessThan(0.5);
    expect(r.sewn).toBe(true);
  });
});
