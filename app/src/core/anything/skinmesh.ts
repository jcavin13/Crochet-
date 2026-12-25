/**
 * The surface of a solid given on a grid, as a closed net of triangles, and distances along it. The surface is the level 0 of a
 * field (inside above 0), one point for every cell it passes through (naive surface nets). Pure.
 */
import { same } from '../sim/detmath';
import { cross, dot, len, sub, unit, type Ball, type P3 } from './cut';

export interface Grid { n: [number, number, number]; /** corner of the grid and size of a cell */ o: P3; h: number; f: Float32Array }
export interface Skin {
  /** points, three numbers each */
  X: Float64Array;
  /** triangles, turned outward */
  T: Int32Array;
  /** the triangles round each point */
  round: number[][];
}

/** A soft body round a line of balls (mm), `cell` fine. */
export function gridOf(balls: readonly Ball[], cell: number): Grid {
  const lo: P3 = [Infinity, Infinity, Infinity], hi: P3 = [-Infinity, -Infinity, -Infinity];
  for (const b of balls) for (let d = 0; d < 3; d++) { lo[d] = Math.min(lo[d], b.p[d] - b.r); hi[d] = Math.max(hi[d], b.p[d] + b.r); }
  const o = lo.map((v) => v - 3 * cell) as P3, n = [0, 1, 2].map((d) => Math.ceil((hi[d] - lo[d]) / cell) + 7) as [number, number, number], f = new Float32Array(n[0] * n[1] * n[2]).fill(-1e3);
  // from ball to ball the body is a cone, not a string of beads
  const put = (p: P3, r: number) => {
    const R = r + 2.5 * cell, a = [0, 1, 2].map((d) => Math.max(0, Math.floor((p[d] - R - o[d]) / cell))), b = [0, 1, 2].map((d) => Math.min(n[d] - 1, Math.ceil((p[d] + R - o[d]) / cell)));
    for (let z = a[2]; z <= b[2]; z++) for (let y = a[1]; y <= b[1]; y++) for (let x = a[0]; x <= b[0]; x++) { const v = r - Math.sqrt((o[0] + x * cell - p[0]) ** 2 + (o[1] + y * cell - p[1]) ** 2 + (o[2] + z * cell - p[2]) ** 2), q = (z * n[1] + y) * n[0] + x; if (v > f[q]) f[q] = v; }
  };
  balls.forEach((b, k) => { put(b.p, b.r); const c = balls[k + 1]; if (c) { const s = Math.ceil(len(sub(c.p, b.p)) / (0.35 * cell)); for (let i = 1; i < s; i++) put([0, 1, 2].map((d) => b.p[d] + (i / s) * (c.p[d] - b.p[d])) as P3, b.r + (i / s) * (c.r - b.r)); } });
  return { n, o, h: cell, f };
}

/** The surface where the field passes 0; `even`: how often its points are drawn to the middle of their neighbours. */
export function skinOf(g: Grid, even = 4): Skin {
  const [nx, ny, nz] = g.n, { f } = g, at = (x: number, y: number, z: number) => (z * ny + y) * nx + x, id = new Int32Array(nx * ny * nz).fill(-1), P: number[] = [];
  const C = [0, 1, nx, nx + 1, nx * ny, nx * ny + 1, nx * ny + nx, nx * ny + nx + 1], E = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]];
  for (let z = 0; z + 1 < nz; z++) for (let y = 0; y + 1 < ny; y++) for (let x = 0; x + 1 < nx; x++) {
    const q = at(x, y, z); let s = 0; for (let k = 0; k < 8; k++) if (f[q + C[k]] > 0) s++;
    if (!s || s === 8) continue;
    let a = 0, b = 0, c = 0, m = 0;
    for (const [i, j] of E) { const u = f[q + C[i]], v = f[q + C[j]]; if (u > 0 === v > 0) continue; const t = u / (u - v); a += (i & 1) + t * ((j & 1) - (i & 1)); b += ((i >> 1) & 1) + t * (((j >> 1) & 1) - ((i >> 1) & 1)); c += (i >> 2) + t * ((j >> 2) - (i >> 2)); m++; }
    id[q] = P.length / 3; P.push(g.o[0] + g.h * (x + a / m), g.o[1] + g.h * (y + b / m), g.o[2] + g.h * (z + c / m));
  }
  const T: number[] = [], quad = (a: number, b: number, c: number, d: number, out: boolean) => { if (Math.min(a, b, c, d) < 0) return; if (out) T.push(a, b, c, a, c, d); else T.push(a, c, b, a, d, c); };
  for (let z = 1; z + 1 < nz; z++) for (let y = 1; y + 1 < ny; y++) for (let x = 1; x + 1 < nx; x++) {
    const q = at(x, y, z), v = f[q] > 0;
    if (v !== f[q + 1] > 0) quad(id[q - nx - nx * ny], id[q - nx * ny], id[q], id[q - nx], v);
    if (v !== f[q + nx] > 0) quad(id[q - 1 - nx * ny], id[q - 1], id[q], id[q - nx * ny], v);
    if (v !== f[q + nx * ny] > 0) quad(id[q - 1 - nx], id[q - nx], id[q], id[q - 1], v);
  }
  let X = Float64Array.from(P);
  const N = X.length / 3, near: Set<number>[] = Array.from({ length: N }, () => new Set());
  for (let t = 0; t < T.length; t += 3) for (let k = 0; k < 3; k++) { near[T[t + k]].add(T[t + ((k + 1) % 3)]); near[T[t + ((k + 1) % 3)]].add(T[t + k]); }
  // (there and back, so that the body does not shrink)
  for (let k = 0; k < 2 * even; k++) { const Y = new Float64Array(X.length), w = k % 2 ? -0.53 : 0.5; for (let i = 0; i < N; i++) { const S = near[i]; for (let d = 0; d < 3; d++) { let s = 0; for (const j of S) s += X[3 * j + d]; Y[3 * i + d] = X[3 * i + d] + (S.size ? w * (s / S.size - X[3 * i + d]) : 0); } } X = Y; }
  for (let i = 0; i < X.length; i++) X[i] = same(X[i]);
  return skinFrom(X, Int32Array.from(T));
}
export function skinFrom(X: Float64Array, T: Int32Array): Skin {
  const round: number[][] = Array.from({ length: X.length / 3 }, () => []);
  for (let t = 0; t < T.length; t++) round[T[t]].push(Math.floor(t / 3));
  return { X, T, round };
}
export const pointAt = (s: Skin, i: number): P3 => [s.X[3 * i], s.X[3 * i + 1], s.X[3 * i + 2]];
export function volumeOf(s: Skin): number { let v = 0; for (let t = 0; t < s.T.length; t += 3) v += dot(pointAt(s, s.T[t]), cross(pointAt(s, s.T[t + 1]), pointAt(s, s.T[t + 2]))) / 6; return v; }
/** the point nearest to p */
export function nearestTo(s: Skin, p: P3): number { let b = 0, v = Infinity; for (let i = 0; i < s.X.length / 3; i++) { const d = (s.X[3 * i] - p[0]) ** 2 + (s.X[3 * i + 1] - p[1]) ** 2 + (s.X[3 * i + 2] - p[2]) ** 2; if (d < v) { v = d; b = i; } } return b; }

/* ------------------------------------------------------------------ distances along the surface */

/**
 * How far every point lies from the point `from`, along the surface. A point is reached over a triangle as if the two others had
 * been reached from one far-off place in its plane, unfolded; a few parts in a hundred off at most, and even.
 */
export function distancesFrom(s: Skin, from: number): Float64Array {
  const N = s.X.length / 3, D = new Float64Array(N).fill(Infinity), heap: number[] = [], pos = new Int32Array(N).fill(-1), { T, X } = s;
  const less = (a: number, b: number) => D[a] < D[b] || (D[a] === D[b] && a < b);
  const up = (k: number) => { const v = heap[k]; while (k) { const p = (k - 1) >> 1; if (!less(v, heap[p])) break; heap[k] = heap[p]; pos[heap[k]] = k; k = p; } heap[k] = v; pos[v] = k; };
  const down = (k: number) => { const v = heap[k]; for (;;) { let c = 2 * k + 1; if (c >= heap.length) break; if (c + 1 < heap.length && less(heap[c + 1], heap[c])) c++; if (!less(heap[c], v)) break; heap[k] = heap[c]; pos[heap[k]] = k; k = c; } heap[k] = v; pos[v] = k; };
  const put = (i: number, d: number) => { if (d >= D[i] - 1e-9) return; D[i] = d; if (pos[i] < 0) { heap.push(i); up(heap.length - 1); } else up(pos[i]); };
  const gap = (a: number, b: number) => Math.sqrt((X[3 * a] - X[3 * b]) ** 2 + (X[3 * a + 1] - X[3 * b + 1]) ** 2 + (X[3 * a + 2] - X[3 * b + 2]) ** 2);
  const over = (a: number, b: number, c: number) => {
    // a at (0,0), b at (l,0), c above; the far-off place below the line
    const l = gap(a, b), u = gap(a, c), v = gap(b, c), da = D[a], db = D[b], cx = (l * l + u * u - v * v) / (2 * l), cy = Math.sqrt(Math.max(0, u * u - cx * cx)), sx = (l * l + da * da - db * db) / (2 * l), q = da * da - sx * sx;
    if (q < 0) return Math.min(da + u, db + v);
    const sy = -Math.sqrt(q), x = sx + ((cx - sx) * -sy) / (cy - sy || 1e-9);
    return x >= 0 && x <= l ? Math.sqrt((cx - sx) ** 2 + (cy - sy) ** 2) : Math.min(da + u, db + v);
  };
  put(from, 0);
  while (heap.length) {
    const i = heap[0], e = heap.pop()!; pos[i] = -1; if (heap.length) { heap[0] = e; down(0); }
    for (const t of s.round[i]) { const a = T[3 * t], b = T[3 * t + 1], c = T[3 * t + 2]; for (const [j, k] of [[a, b], [b, c], [c, a]]) if (j === i || k === i) { const o = j === i ? k : j, r = a + b + c - i - o; put(o, D[i] + gap(i, o)); if (D[o] < Infinity) put(r, over(i, o, r)); else put(r, D[i] + gap(i, r)); } }
  }
  for (let i = 0; i < N; i++) D[i] = same(D[i]);
  return D;
}

/** The closed lines at distance c, each anticlockwise as seen from the start with the surface's outer side towards one. */
export function linesAt(s: Skin, D: ArrayLike<number>, c: number): P3[][] {
  const { T } = s, N = s.X.length / 3, next = new Map<number, { to: number; p: P3 }>(), key = (a: number, b: number) => Math.min(a, b) * N + Math.max(a, b);
  const p = (a: number, b: number): P3 => { const [i, j] = a < b ? [a, b] : [b, a], t = (c - D[i]) / (D[j] - D[i]); return [0, 1, 2].map((d) => s.X[3 * i + d] + t * (s.X[3 * j + d] - s.X[3 * i + d])) as P3; };
  for (let t = 0; t < T.length; t += 3) {
    const V = [T[t], T[t + 1], T[t + 2]], I = V.map((i) => D[i] < c), n = I.filter(Boolean).length;
    if (!n || n === 3) continue;
    // the corner that is alone, and the two others in turn
    const k = I.findIndex((v) => v === (n === 1)), [a, b, d] = [V[k], V[(k + 1) % 3], V[(k + 2) % 3]], [x, y] = n === 1 ? [b, d] : [d, b];
    // with the near side on the left of the line, seen from outside, it runs anticlockwise round the start
    next.set(key(a, x), { to: key(a, y), p: p(a, x) });
  }
  const out: P3[][] = [], seen = new Set<number>();
  for (const k0 of next.keys()) {
    if (seen.has(k0)) continue;
    const L: P3[] = []; let k: number | undefined = k0;
    while (k !== undefined && !seen.has(k)) { seen.add(k); const n = next.get(k); if (!n) break; L.push(n.p); k = n.to; }
    if (k === k0 && L.length > 2) out.push(L);
  }
  return out;
}
export const ringLength = (L: readonly P3[]) => L.reduce((s, p, k) => s + len(sub(L[(k + 1) % L.length], p)), 0);
export const middleOfRing = (L: readonly P3[]): P3 => { const l = ringLength(L) || 1, c: P3 = [0, 0, 0]; L.forEach((p, k) => { const q = L[(k + 1) % L.length], w = len(sub(q, p)) / l; for (let d = 0; d < 3; d++) c[d] += (w * (p[d] + q[d])) / 2; }); return c; };
export const facingOf = (L: readonly P3[]): P3 => { const c = middleOfRing(L); let n: P3 = [0, 0, 0]; L.forEach((p, k) => { const v = cross(sub(p, c), sub(L[(k + 1) % L.length], c)); n = [n[0] + v[0], n[1] + v[1], n[2] + v[2]]; }); return unit(n); };
