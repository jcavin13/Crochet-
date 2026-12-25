/** Closed lines in space for tubes to follow: a ring, torus knots, the figure of eight, and links of two and three rings. */
import { same } from '../sim/detmath';
import type { P3 } from './measure';
import { Apart, settle } from './solve';

export type KnotId = 'ring' | 'unknot' | 'trefoilleft' | 'trefoil' | 'eight' | 'cinquefoil' | 'seven' | 'eightnineteen' | 'hopf' | 'solomon' | 'borromean';
/**
 * `rope`: the least length over the thickness (diameter) of a rope that can be tied so, for all its rings together: the shortest known from
 * computer tightening (Ashton, Cantarella, Piatek and Rawdon, 2011); the ring and the Hopf link are exact (π and 4π).
 */
export interface Knot { id: KnotId; rings: number; rope: number; /** Alexander's polynomial at −1 and at 2, measure.ts */ marks: [number, number]; line: (k: number, t: number) => P3 }

const { cos, sin, PI } = Math;
const torus = (p: number, q: number, rings: number, fat = 0.42) => (k: number, t: number): P3 => { const a = 2 * PI * p * t, b = 2 * PI * (q * t + k / rings), r = 1 + fat * cos(b); return [r * cos(a), r * sin(a), -fat * sin(b)]; };
const mirrored = (f: (k: number, t: number) => P3) => (k: number, t: number): P3 => { const p = f(k, t); return [-p[0], p[1], p[2]]; };
const oval = (a: number, b: number) => (k: number, t: number): P3 => { const u = a * cos(2 * PI * t), v = b * sin(2 * PI * t); return k === 0 ? [u, v, 0] : k === 1 ? [0, u, v] : [v, 0, u]; };
export const KNOTS: readonly Knot[] = [
  { id: 'ring', rings: 1, rope: PI, marks: [1, 1], line: (_, t) => [cos(2 * PI * t), sin(2 * PI * t), 0] },
  { id: 'trefoil', rings: 1, rope: 16.372, marks: [3, 3], line: torus(2, 3, 1) },
  { id: 'trefoilleft', rings: 1, rope: 16.372, marks: [3, 3], line: mirrored(torus(2, 3, 1)) },
  // the trefoil's outline, but the cord always lies on top of what was laid before: such a tangle is no knot at all. It comes down again in one of the three lobes, where nothing crosses
  { id: 'unknot', rings: 1, rope: 16, marks: [1, 1], line: (_, t) => { const a = 2 * PI * (t + 0.29), e = (t - 0.752) / 0.248, up = t < 0.752 ? t / 0.752 : 1 - e * e * (3 - 2 * e); return [(sin(a) + 2 * sin(2 * a)) / 3, (cos(a) - 2 * cos(2 * a)) / 3, 1.1 * (up - 0.5)]; } },
  { id: 'eight', rings: 1, rope: 21.045, marks: [5, 1], line: (_, t) => { const a = 2 * PI * t, r = (2 + cos(2 * a)) / 2.4; return [r * cos(3 * a), r * sin(3 * a), 0.4 * sin(4 * a)]; } },
  { id: 'cinquefoil', rings: 1, rope: 23.601, marks: [5, 11], line: torus(2, 5, 1) },
  { id: 'seven', rings: 1, rope: 30.704, marks: [7, 43], line: torus(2, 7, 1, 0.36) },
  { id: 'eightnineteen', rings: 1, rope: 30.493, marks: [3, 39], line: torus(3, 4, 1) },
  { id: 'hopf', rings: 2, rope: 4 * PI, marks: [2, 1], line: torus(1, 1, 2, 0.5) },
  { id: 'solomon', rings: 2, rope: 20.006, marks: [4, 5], line: torus(1, 2, 2, 0.4) },
  { id: 'borromean', rings: 3, rope: 29.007, marks: [16, 1], line: oval(1.5, 0.8) },
];
export const knotOf = (id: KnotId): Knot => KNOTS.find((k) => k.id === id)!;

/**
 * The line of a rope of the given thickness and length per ring, at ease: drawn, brought to its length, and bent and pushed until no part of it
 * lies nearer to another than the rope is thick. The rope may not pass through itself, so it keeps its knot (tests hold the invariant against it).
 */
export async function ropeLine(id: KnotId, points: number, length: number, thick: number, o: { bend?: number; pause?: () => Promise<boolean> } = {}): Promise<P3[][] | null> {
  const K = knotOf(id), n = points * K.rings, step = length / points, x = new Float64Array(3 * n); let mean = 0;
  for (let k = 0; k < K.rings; k++) {
    // even steps along the drawn line
    const fine = Array.from({ length: 2001 }, (_, j) => K.line(k, j / 2000)), at = [0]; for (let j = 1; j <= 2000; j++) at.push(at[j - 1] + Math.hypot(fine[j][0] - fine[j - 1][0], fine[j][1] - fine[j - 1][1], fine[j][2] - fine[j - 1][2]));
    mean += at[2000] / K.rings;
    for (let i = 0, j = 0; i < points; i++) { const s = (i / points) * at[2000]; while (at[j + 1] < s) j++; const f = (s - at[j]) / (at[j + 1] - at[j]); for (let d = 0; d < 3; d++) x[3 * (k * points + i) + d] = fine[j][d] + f * (fine[j + 1][d] - fine[j][d]); }
  }
  // drawn so large first that nothing touches, then drawn in
  let big = 0; { const e = (i: number, j: number) => { const a = Math.abs((i % points) - (j % points)), same = Math.floor(i / points) === Math.floor(j / points); return same ? Math.min(a, points - a) * (mean / points) : Infinity; }; let near = Infinity; for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) { const d = Math.hypot(x[3 * i] - x[3 * j], x[3 * i + 1] - x[3 * j + 1], x[3 * i + 2] - x[3 * j + 2]); if (e(i, j) > 1.7 * d) near = Math.min(near, d); } big = Math.max(length / mean, thick / near); }
  for (let q = 0; q < x.length; q++) x[q] *= big;
  const wrap = (i: number, a: number) => Math.floor(i / points) * points + ((((i % points) + a) % points) + points) % points, reach = Math.ceil((1.45 * thick) / step);
  const near = Array.from({ length: n }, (_, i) => Int32Array.from(new Set(Array.from({ length: Math.min(points, 2 * reach + 1) }, (_, a) => wrap(i, a - reach)))).sort());
  const I: number[] = [], J: number[] = [], L: number[] = [], k: number[] = [];
  for (let i = 0; i < n; i++) { I.push(i); J.push(wrap(i, 1)); L.push(step); k.push(3); for (const a of [2, 4, Math.max(5, Math.round((0.8 * thick) / step))]) { I.push(i); J.push(wrap(i, a)); L.push(a * step); k.push((o.bend ?? 0.15)); } }
  let y: Float64Array = x, s = (big * mean) / points / step;
  // (left to itself the unknot falls open into a plain ring, as it does in the hand: it is held in its disguise)
  const on = new Uint8Array(n).fill(1), held = id === 'unknot' ? new Float64Array(n).fill(0.3) : null;
  for (;;) {
    s = Math.max(1, s * 0.93);
    const l = Float64Array.from(L, (v) => same(v * s)), r = await settle({ springs: { n, m: I.length, I: Int32Array.from(I), J: Int32Array.from(J), L: l, kL: Float64Array.from(k, (v, q) => v / l[q]), slack: new Uint8Array(I.length) }, apart: new Apart(thick, near, on, 2), ...(held ? { tie: { to: Float64Array.from(x, (v) => (v / big) * ((s * step * points) / mean) * 0.92), k: held } } : {}) }, y, { gtol: s > 1 ? 1e-2 : 1e-3, maxIter: s > 1 ? 200 : 3000, pause: o.pause });
    if (!r) return null; y = r.x; if (s === 1) break;
  }
  return Array.from({ length: K.rings }, (_, q) => Array.from({ length: points }, (_, i) => [y[3 * (q * points + i)], y[3 * (q * points + i) + 1], y[3 * (q * points + i) + 2]] as P3));
}
