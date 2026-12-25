/**
 * How near the crocheted piece comes to what was wished for. A drawing: its outline against the outline of the finished piece seen
 * from the same side. A model: surface against surface (`compareSurface`). The two are laid over each other as well as
 * they go, moved and turned but never stretched: a piece that comes out too large counts as wrong. Distances as shares of the longest side.
 */
import { add, cross, dot, len, sub, unit, type P3 } from './cut';
import { areaOf, contourOf, evenly, type P2 } from './outline';
import { pointAt, skinFrom, type Skin } from './skinmesh';

export interface Likeness {
  /** mean and largest distance between the two, as a share of the longest side of the wish */
  mean: number; worst: number;
  /** … the distance that nine tenths of it stay below */
  most: number;
  /** size of the piece over the size asked for */
  size: number;
}

/** The outline of triangles (nine numbers each) seen along an axis; `u`, `v`: which coordinate runs right and up. */
export function shadow(T: ArrayLike<number>, u: 0 | 1 | 2, v: 0 | 1 | 2, cells = 220): P2[] {
  let a = Infinity, b = -Infinity, c = Infinity, d = -Infinity;
  for (let k = 0; k < T.length; k += 3) { a = Math.min(a, T[k + u]); b = Math.max(b, T[k + u]); c = Math.min(c, T[k + v]); d = Math.max(d, T[k + v]); }
  const s = cells / Math.max(b - a, d - c), M = 4, w = Math.ceil((b - a) * s) + 2 * M, h = Math.ceil((d - c) * s) + 2 * M, m = new Uint8Array(w * h);
  for (let t = 0; t < T.length; t += 9) {
    const X = [0, 3, 6].map((k) => (T[t + k + u] - a) * s + M), Y = [0, 3, 6].map((k) => (T[t + k + v] - c) * s + M), x0 = Math.floor(Math.min(...X)), x1 = Math.ceil(Math.max(...X)), y0 = Math.floor(Math.min(...Y)), y1 = Math.ceil(Math.max(...Y)), D = (X[1] - X[0]) * (Y[2] - Y[0]) - (X[2] - X[0]) * (Y[1] - Y[0]);
    if (Math.abs(D) < 1e-9) continue;
    for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
      const p = x + 0.5, q = y + 0.5, e = ((X[1] - p) * (Y[2] - q) - (X[2] - p) * (Y[1] - q)) / D, f = ((X[2] - p) * (Y[0] - q) - (X[0] - p) * (Y[2] - q)) / D;
      if (e >= -0.02 && f >= -0.02 && e + f <= 1.02) m[y * w + x] = 1;
    }
  }
  return contourOf(m, w, h).map((p): P2 => [(p[0] - M) / s + a, (p[1] - M) / s + c]);
}

const box = (P: readonly P2[]) => { let a = Infinity, b = -Infinity, c = Infinity, d = -Infinity; for (const p of P) { a = Math.min(a, p[0]); b = Math.max(b, p[0]); c = Math.min(c, p[1]); d = Math.max(d, p[1]); } return Math.max(b - a, d - c); };
/** The nearest point of a closed line to p. */
function onLine(L: readonly P2[], p: P2): { q: P2; d: number } {
  let best = Infinity, q: P2 = L[0];
  for (let k = 0; k < L.length; k++) {
    const a = L[k], b = L[(k + 1) % L.length], x = b[0] - a[0], y = b[1] - a[1], t = Math.max(0, Math.min(1, ((p[0] - a[0]) * x + (p[1] - a[1]) * y) / (x * x + y * y || 1))), e: P2 = [a[0] + t * x, a[1] + t * y], d = (p[0] - e[0]) ** 2 + (p[1] - e[1]) ** 2;
    if (d < best) { best = d; q = e; }
  }
  return { q, d: Math.sqrt(best) };
}
const middle = (P: readonly P2[]): P2 => { const A = areaOf(P); let x = 0, y = 0; P.forEach((a, k) => { const b = P[(k + 1) % P.length], c = a[0] * b[1] - b[0] * a[1]; x += (a[0] + b[0]) * c; y += (a[1] + b[1]) * c; }); return [x / (6 * A), y / (6 * A)]; };

/** Lays the wish over the made outline. `moved`: the wish in the frame of the made piece. */
export function compareOutline(wish: readonly P2[], made: readonly P2[]): { likeness: Likeness; moved: P2[] } {
  const W = evenly(wish, 240).line, G = evenly(made, 240).line, size = box(W), cw = middle(W), cg = middle(G);
  let P: P2[] = W.map((p) => [p[0] - cw[0] + cg[0], p[1] - cw[1] + cg[1]]);
  for (let i = 0; i < 25; i++) {
    const pairs = [...P.map((p) => [p, onLine(G, p).q] as const), ...G.map((g) => [onLine(P, g).q, g] as const)], n = pairs.length;
    const a = pairs.reduce((s, [p]) => [s[0] + p[0] / n, s[1] + p[1] / n], [0, 0]), b = pairs.reduce((s, [, q]) => [s[0] + q[0] / n, s[1] + q[1] / n], [0, 0]);
    let c = 0, s = 0;
    for (const [p, q] of pairs) { const x = p[0] - a[0], y = p[1] - a[1], u = q[0] - b[0], v = q[1] - b[1]; c += x * u + y * v; s += x * v - y * u; }
    const l = Math.sqrt(c * c + s * s) || 1; c /= l; s /= l;
    P = P.map((p) => [c * (p[0] - a[0]) - s * (p[1] - a[1]) + b[0], s * (p[0] - a[0]) + c * (p[1] - a[1]) + b[1]]);
  }
  const d = [...P.map((p) => onLine(G, p).d), ...G.map((g) => onLine(P, g).d)].sort((x, y) => x - y);
  return { likeness: { mean: d.reduce((x, y) => x + y, 0) / d.length / size, worst: d[d.length - 1] / size, most: d[Math.floor(0.9 * d.length)] / size, size: box(G) / size }, moved: P };
}

/* ------------------------------------------------------------------ surfaces */

/** Points of a surface in boxes, to find the nearest quickly. */
class Near {
  private readonly at = new Map<number, number[]>();
  private readonly o: P3; private readonly n: number[];
  constructor(readonly s: Skin, private readonly h: number) {
    const lo: P3 = [Infinity, Infinity, Infinity], hi: P3 = [-Infinity, -Infinity, -Infinity], N = s.X.length / 3;
    for (let i = 0; i < 3 * N; i++) { lo[i % 3] = Math.min(lo[i % 3], s.X[i]); hi[i % 3] = Math.max(hi[i % 3], s.X[i]); }
    this.o = lo; this.n = [0, 1, 2].map((d) => Math.floor((hi[d] - lo[d]) / h) + 1);
    for (let i = 0; i < N; i++) { if (!s.round[i].length) continue; const [x, y, z] = [0, 1, 2].map((d) => Math.floor((s.X[3 * i + d] - lo[d]) / h)), k = (z * this.n[1] + y) * this.n[0] + x; const l = this.at.get(k); if (l) l.push(i); else this.at.set(k, [i]); }
  }
  /** the nearest place of the surface to p */
  find(p: P3): { q: P3; d: number } {
    const c = [0, 1, 2].map((d) => Math.max(0, Math.min(this.n[d] - 1, Math.floor((p[d] - this.o[d]) / this.h)))), X = this.s.X; let best = Infinity, b = -1;
    for (let r = 0; r <= Math.max(...this.n); r++) {
      if (b >= 0 && Math.sqrt(best) < (r - 1) * this.h) break;
      for (let z = Math.max(0, c[2] - r); z <= Math.min(this.n[2] - 1, c[2] + r); z++) for (let y = Math.max(0, c[1] - r); y <= Math.min(this.n[1] - 1, c[1] + r); y++) for (let x = Math.max(0, c[0] - r); x <= Math.min(this.n[0] - 1, c[0] + r); x++) {
        if (Math.max(Math.abs(x - c[0]), Math.abs(y - c[1]), Math.abs(z - c[2])) !== r) continue;
        for (const i of this.at.get((z * this.n[1] + y) * this.n[0] + x) ?? []) { const d = (X[3 * i] - p[0]) ** 2 + (X[3 * i + 1] - p[1]) ** 2 + (X[3 * i + 2] - p[2]) ** 2; if (d < best) { best = d; b = i; } }
      }
    }
    // then the triangles round that point
    let q = pointAt(this.s, b), dist = Math.sqrt(best);
    for (const t of this.s.round[b]) { const e = onTriangle([0, 1, 2].map((k) => pointAt(this.s, this.s.T[3 * t + k])) as [P3, P3, P3], p), d = len(sub(e, p)); if (d < dist) { dist = d; q = e; } }
    return { q, d: dist };
  }
}
function onTriangle([a, b, c]: [P3, P3, P3], p: P3): P3 {
  const n = unit(cross(sub(b, a), sub(c, a))), h = dot(sub(p, a), n), q: P3 = [p[0] - h * n[0], p[1] - h * n[1], p[2] - h * n[2]], inside = [[a, b], [b, c], [c, a]].every(([u, v]) => dot(cross(sub(v, u), sub(q, u)), n) >= 0);
  if (inside) return q;
  let best: P3 = a, d = Infinity;
  for (const [u, v] of [[a, b], [b, c], [c, a]]) { const e = sub(v, u), t = Math.max(0, Math.min(1, dot(sub(p, u), e) / (dot(e, e) || 1))), x: P3 = [u[0] + t * e[0], u[1] + t * e[1], u[2] + t * e[2]], l = len(sub(x, p)); if (l < d) { d = l; best = x; } }
  return best;
}
/** A soup of triangles as a surface with every corner of its own. */
export const loose = (T: Float64Array): Skin => skinFrom(T, Int32Array.from({ length: T.length / 3 }, (_, k) => k));
const boxOf = (X: ArrayLike<number>) => { const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity]; for (let i = 0; i < X.length; i++) { lo[i % 3] = Math.min(lo[i % 3], X[i]); hi[i % 3] = Math.max(hi[i % 3], X[i]); } return { lo, hi, long: Math.max(...hi.map((v, d) => v - lo[d])) }; };
const heart = (s: Skin): P3 => { let v = 0; const c: P3 = [0, 0, 0]; for (let t = 0; t < s.T.length; t += 3) { const a = pointAt(s, s.T[t]), b = pointAt(s, s.T[t + 1]), d = pointAt(s, s.T[t + 2]), q = dot(a, cross(b, d)); v += q; for (let k = 0; k < 3; k++) c[k] += (q * (a[k] + b[k] + d[k])) / 4; } return [c[0] / v, c[1] / v, c[2] / v]; };
/** every so-manyth corner of a surface that has triangles */
const some = (s: Skin, n: number): P3[] => { const all: number[] = []; for (let i = 0; i < s.round.length; i++) if (s.round[i].length) all.push(i); const step = Math.max(1, all.length / n), out: P3[] = []; for (let k = 0; k < all.length; k += step) out.push(pointAt(s, all[Math.floor(k)])); return out; };

/** The turn that brings the first of every pair nearest to the second (Horn 1987: the longest direction of a 4 × 4 table), and the two middles it turns about. */
export function bestTurn(pairs: readonly (readonly [P3, P3])[]): { R: [P3, P3, P3]; a: P3; b: P3 } {
  const n = pairs.length, a: P3 = [0, 0, 0], b: P3 = [0, 0, 0];
  for (const [p, q] of pairs) for (let d = 0; d < 3; d++) { a[d] += p[d] / n; b[d] += q[d] / n; }
  const S = [[0, 0, 0], [0, 0, 0], [0, 0, 0]]; for (const [p, q] of pairs) for (let x = 0; x < 3; x++) for (let y = 0; y < 3; y++) S[x][y] += (p[x] - a[x]) * (q[y] - b[y]);
  const [[xx, xy, xz], [yx, yy, yz], [zx, zy, zz]] = S, N = [[xx + yy + zz, yz - zy, zx - xz, xy - yx], [yz - zy, xx - yy - zz, xy + yx, zx + xz], [zx - xz, xy + yx, yy - xx - zz, yz + zy], [xy - yx, zx + xz, yz + zy, zz - xx - yy]], shift = N.reduce((m, r) => Math.max(m, r.reduce((s, v) => s + Math.abs(v), 0)), 0) || 1;
  // (squared a few times over: the longest direction stands out however near the next one is)
  let M = N.map((r, i) => r.map((v, j) => v / shift + (i === j ? 1 : 0)));
  for (let k = 0; k < 14; k++) { const Q = M.map((r) => M[0].map((_, j) => r.reduce((s, v, i) => s + v * M[i][j], 0))), l = Math.max(...Q.flat().map(Math.abs)) || 1; M = Q.map((r) => r.map((v) => v / l)); }
  const c = [0, 1, 2, 3].reduce((x, y) => (M[y][y] > M[x][x] ? y : x)), l = Math.sqrt(M.reduce((s, r) => s + r[c] * r[c], 0)), [e, x, y, z] = M.map((r) => r[c] / l);
  return { a, b, R: [[e * e + x * x - y * y - z * z, 2 * (x * y - e * z), 2 * (x * z + e * y)], [2 * (x * y + e * z), e * e - x * x + y * y - z * z, 2 * (y * z - e * x)], [2 * (x * z - e * y), 2 * (y * z + e * x), e * e - x * x - y * y + z * z]] };
}
/** Lays the wished-for surface over the made one. `moved`: the wish in the frame of the made piece. Parts that lie inside others count for nothing. */
export function compareSurface(wish: Skin, made: Float64Array, inside: (p: P3) => boolean = () => false): { likeness: Likeness; moved: Skin } {
  const M = loose(made), { long } = boxOf(wish.X), near = new Near(M, long / 28), wn = new Near(wish, long / 28), cw = heart(wish), cm = heart(M);
  // turn R and shift: x → R(x − cw) + t
  let R: [P3, P3, P3] = [[1, 0, 0], [0, 1, 0], [0, 0, 1]], t: P3 = [...cm];
  const go = (p: P3): P3 => { const v = sub(p, cw); return [dot(R[0], v) + t[0], dot(R[1], v) + t[1], dot(R[2], v) + t[2]]; }, un = (p: P3): P3 => { const v = sub(p, t); return [0, 1, 2].map((d) => R[0][d] * v[0] + R[1][d] * v[1] + R[2][d] * v[2] + cw[d]) as P3; };
  const A = some(wish, 350), B = some(M, 500).filter((p) => !inside(p));
  for (let i = 0; i < 22; i++) { const f = bestTurn([...A.map((p) => [p, near.find(go(p)).q] as const), ...B.map((q) => [wn.find(un(q)).q, q] as const)]); R = f.R; t = add(f.b, [dot(R[0], sub(cw, f.a)), dot(R[1], sub(cw, f.a)), dot(R[2], sub(cw, f.a))]); }
  const d = [...some(wish, 1200).map((p) => near.find(go(p)).d), ...some(M, 1600).filter((p) => !inside(p)).map((q) => wn.find(un(q)).d)].sort((x, y) => x - y), X = new Float64Array(wish.X.length);
  for (let i = 0; i < X.length / 3; i++) X.set(go(pointAt(wish, i)), 3 * i);
  // (the size of the made piece as it lies over the wish)
  const U = new Float64Array(M.X.length); for (let i = 0; i < U.length / 3; i++) U.set(un(pointAt(M, i)), 3 * i);
  return { likeness: { mean: d.reduce((x, y) => x + y, 0) / d.length / long, most: d[Math.floor(0.9 * d.length)] / long, worst: d[d.length - 1] / long, size: boxOf(U).long / long }, moved: skinFrom(X, wish.T) };
}
