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
import { addFillEnergy, closedParts, fillPressure, flatRing, Filling, setupStuffing, STUFFED_STRETCH } from './stuff';

const HEAD = 'title: t\nterms: US\nyarn: medium-4\nhook: 5.0mm\nnotation: 2\n\n';
function pattern(text: string) {
  const c = compilePattern(text.includes('notation:') ? text : HEAD + text);
  if (!c.pattern) throw new Error('does not compile: ' + JSON.stringify(c).slice(0, 400));
  return c.pattern;
}
const preset = (n: string) => pattern(readFileSync(fileURLToPath(new URL(`../../../../data/presets/amigurumi/${n}.cro`, import.meta.url)), 'utf8'));
const netOf = (p: ReturnType<typeof pattern>) => buildNetwork(p, paramsFor(p));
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
    expect(flatRing(R(stalk), Z(stalk), true)).toBeCloseTo(18 / 36);
  });
  it('keeps mushrooms out of the view, sewn on or not, and no other preset', () => {
    const toadstool = revolve({ profile: { points: [{ r: 0, z: 0 }, { r: 14, z: 0 }, { r: 12, z: 40 }, { r: 45, z: 38 }, { r: 46, z: 46 }, { r: 30, z: 72 }, { r: 0, z: 80 }] }, params: paramsFor(preset('sphere')) }).text;
    for (const w of [netOf(preset('mushroom')), netOf(pattern(toadstool))]) for (const sewn of [false, true]) expect(closedParts(w, sewn)).toMatchObject({ ok: false, reason: 'ring' });
    for (const n of ['bead', 'sphere', 'egg', 'pear', 'headbody', 'cone', 'cylinder', 'bowl']) expect(closedParts(netOf(preset(n)), true).ok, n).toBe(true);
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
  const run = (w: Network, stretch: number, sewn = false) => { const j = setupStuffing(w, simConfig, { stretch, sewn }); j.run(Infinity); return { X: j.positions(), r: j.report(), j }; };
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
  it('a body with a skirt worked into it is stuffed, and the skirt left out', () => {
    const P = paramsFor(preset('sphere'));
    const p = pattern(revolve({ profile: presetProfile('pear'), params: P, loops: [{ at: { t: 0.6 }, loop: 'blo', use: 'ridge', for: 'skirt', part: { kind: 'skirt', lengthMm: 30, flareDeg: 30, down: true, edge: 'plain' } }] }).text);
    const w = netOf(p), c = closedParts(w);
    expect(c.ok && c.surfaces.map((s) => p.graph.pieces![s.piece].name)).toEqual(['Body']);
    const { X, j, r } = run(w, 0.08);
    expect(j.converged()).toBe(true);
    expect(r.leftOut).toEqual(p.graph.pieces!.slice(1).map((q) => q.name));
    for (let i = 0; i < w.nNodes; i++) expect(Number.isNaN(X[3 * i]), String(i)).toBe(i >= p.graph.pieces![1].firstNode);
    // the skirt pulls on nothing: the body is the one without it
    const alone = run(netOf(pattern(revolve({ profile: presetProfile('pear'), params: P }).text)), 0.08).r;
    expect(r.width / alone.width).toBeCloseTo(1, 2);
    expect(r.height / alone.height).toBeCloseTo(1, 2);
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
