/** Models made here, from balls and tubes run together: to try the page with, and to test it. mm-free: any size. z is up, the front towards −y. */
import type { Ball, P3 } from './cut';
import { pointAt, skinOf, type Grid } from './skinmesh';

type Tube = readonly (readonly [x: number, y: number, z: number, r: number])[];
/** The surface of tubes that flow into each other where they meet (`soft`: how far), as triangles, nine numbers each. */
export function soupOf(tubes: readonly Tube[], cells = 80, soft = 0.12): Float64Array {
  const all = tubes.flat(), lo = [0, 1, 2].map((d) => Math.min(...all.map((b) => b[d] - b[3]))), hi = [0, 1, 2].map((d) => Math.max(...all.map((b) => b[d] + b[3]))), h = Math.max(...hi.map((v, d) => v - lo[d])) / cells, o = lo.map((v) => v - 3 * h) as P3, n = [0, 1, 2].map((d) => Math.ceil((hi[d] - lo[d]) / h) + 7) as [number, number, number], g: Grid = { n, o, h, f: new Float32Array(n[0] * n[1] * n[2]) };
  for (let z = 0; z < n[2]; z++) for (let y = 0; y < n[1]; y++) for (let x = 0; x < n[0]; x++) {
    const p = [o[0] + x * h, o[1] + y * h, o[2] + z * h];
    let v = -Infinity;
    for (const t of tubes) {
      let best = -Infinity;
      for (let k = 0; k < Math.max(1, t.length - 1); k++) {
        const a = t[k], b = t[Math.min(k + 1, t.length - 1)], d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], l = d[0] * d[0] + d[1] * d[1] + d[2] * d[2], u = l ? Math.max(0, Math.min(1, ((p[0] - a[0]) * d[0] + (p[1] - a[1]) * d[1] + (p[2] - a[2]) * d[2]) / l)) : 0;
        best = Math.max(best, a[3] + u * (b[3] - a[3]) - Math.sqrt((p[0] - a[0] - u * d[0]) ** 2 + (p[1] - a[1] - u * d[1]) ** 2 + (p[2] - a[2] - u * d[2]) ** 2));
      }
      // run together: the larger one, and a little more where both are near
      const q = Math.max(0, soft - Math.abs(v - best)) / soft; v = Math.max(v, best) + (v === -Infinity ? 0 : (q * q * soft) / 4);
    }
    g.f[(z * n[1] + y) * n[0] + x] = v;
  }
  const s = skinOf(g, 2), T = new Float64Array(3 * s.T.length); for (let k = 0; k < s.T.length; k++) T.set(pointAt(s, s.T[k]), 3 * k);
  return T;
}
const arc = (n: number, f: (t: number) => [number, number, number, number]): Tube => Array.from({ length: n + 1 }, (_, k) => f(k / n));
const both = (t: Tube): Tube[] => [t, t.map(([x, y, z, r]) => [-x, y, z, r] as const)];

export interface TryModel { id: string; label: string; make: () => Float64Array }
export const MODELS: readonly TryModel[] = [
  { id: 'cat', label: 'Cat', make: () => soupOf([[[0, -1.5, 2.75, 0.98], [0, 1.6, 2.7, 1.02]], [[0, -1.7, 3.1, 0.75], [0, -2.5, 4.35, 0.85]], [[0, -2.75, 4.7, 1.22]], ...both([[0.62, -2.6, 5.4, 0.55], [0.85, -2.55, 6.35, 0.16]]), ...both([[0.62, -1.75, 0.45, 0.47], [0.6, -1.6, 2.2, 0.5]]), ...both([[0.62, 1.75, 0.45, 0.47], [0.6, 1.7, 2.2, 0.55]]), arc(10, (t) => [0, 2.3 + 1.7 * Math.sin(1.5 * t), 2.9 + 2.6 * t * t, 0.4 - 0.08 * t])]) },
  { id: 'sitting-cat', label: 'Sitting cat', make: () => soupOf([[[0, -0.1, 1.3, 1.15], [0, 0, 2.6, 0.85]], [[0, -0.15, 4.1, 1.2]], ...both([[0.55, -0.1, 4.7, 0.62], [0.95, -0.1, 5.7, 0.14]]), ...both([[0.65, -0.55, 2.7, 0.42], [0.72, -1.35, 1.2, 0.4], [0.72, -1.5, 0.45, 0.45]]), ...both([[0.95, -0.2, 0.75, 0.6], [1.15, -1.35, 0.4, 0.45]]), arc(10, (t) => [1.2 * Math.sin(1.2 * t) * t, 1.0 + 1.9 * Math.sin(2.2 * t), 0.5 + 2.6 * t * t, 0.36 - 0.1 * t])]) },
  { id: 'teapot', label: 'Teapot', make: () => soupOf([[[0, 0, 0.9, 1.15], [0, 0, 1.5, 1.55], [0, 0, 2.2, 1.2]], [[0, 0, 3.3, 0.35], [0, 0, 3.75, 0.36]], [[1.3, 0, 1.3, 0.55], [2.2, 0, 1.9, 0.42], [2.8, 0, 2.9, 0.34], [3.2, 0, 3.2, 0.34]]]) },
  { id: 'bend', label: 'Bent tube', make: () => soupOf([arc(24, (t) => [3 * Math.cos(2 * t + 0.57), 0, 3 * Math.sin(2 * t + 0.57), 0.85])]) },
  { id: 'fork', label: 'Fork of three', make: () => soupOf([[[0, 0, 0, 0.75], [0, 0, 2.6, 0.75]], [[0, 0, 2.6, 0.75], [1.9, 0, 4.6, 0.6]], [[0, 0, 2.6, 0.75], [-1.5, -0.8, 4.8, 0.6]]]) },
  { id: 'ball', label: 'Ball', make: () => soupOf([[[0, 0, 0, 1]]], 50) },
];
export const modelOf = (id: string) => MODELS.find((m) => m.id === id);
export type { Ball };
