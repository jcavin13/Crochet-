/**
 * How near the crocheted piece comes to what was wished for. A drawing: its outline against the outline of the finished piece seen
 * from the same side. A model: surface against surface (`compareSurface` in model.ts). The two are laid over each other as well as
 * they go, moved and turned but never stretched: a piece that comes out too large counts as wrong. Distances as shares of the longest side.
 */
import { evenly, type P2 } from './outline';
import { areaOf, contourOf } from './outline';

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
