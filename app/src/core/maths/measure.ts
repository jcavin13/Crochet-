/** Numbers read from a solved shape or a line in space, to be held against the theory: curvature, linking, the kind of knot. */
import type { Fabric } from './fabric';

export type P3 = readonly [number, number, number];

/**
 * Gauss's curvature of a shape made of flat faces sits in its corners: 2π less the angles that meet there. Summed over `at` (corners inside the
 * fabric, not on its edge) and divided by the area that belongs to them, a third of every triangle round them.
 */
export function curvature(f: Fabric, x: ArrayLike<number>, at: Iterable<number>): { total: number; area: number; mean: number } {
  const sum = new Float64Array(f.n), area = new Float64Array(f.n), p = (i: number): P3 => [x[3 * i], x[3 * i + 1], x[3 * i + 2]];
  // a four-cornered face is not flat: its angles are taken from both ways of cutting it, and the mean is used
  const cut = (a: number, b: number, c: number, w: number) => {
    const P = [p(a), p(b), p(c)], id = [a, b, c];
    const side = [0, 1, 2].map((k) => { const u = P[(k + 1) % 3], v = P[(k + 2) % 3]; return Math.hypot(u[0] - v[0], u[1] - v[1], u[2] - v[2]); });
    const s = (side[0] + side[1] + side[2]) / 2, A = Math.sqrt(Math.max(0, s * (s - side[0]) * (s - side[1]) * (s - side[2])));
    id.forEach((v, k) => { const m = side[(k + 1) % 3], n = side[(k + 2) % 3]; sum[v] += w * Math.acos(Math.max(-1, Math.min(1, (m * m + n * n - side[k] * side[k]) / (2 * m * n || 1)))); area[v] += (w * A) / 3; });
  };
  for (const F of f.faces) {
    if (F.length === 3) cut(F[0], F[1], F[2], 1);
    else if (F.length === 4) { cut(F[0], F[1], F[2], 0.5); cut(F[0], F[2], F[3], 0.5); cut(F[1], F[2], F[3], 0.5); cut(F[1], F[3], F[0], 0.5); }
    else for (let k = 1; k + 1 < F.length; k++) cut(F[0], F[k], F[k + 1], 1);
  }
  let total = 0, all = 0;
  for (const i of at) { total += 2 * Math.PI - sum[i]; all += area[i]; }
  return { total, area: all, mean: total / all };
}

/** Gauss's integral over two closed lines, each segment with each: exactly the whole number of times one goes through the other. */
export function linking(a: readonly P3[], b: readonly P3[]): number {
  let sum = 0;
  const sub = (p: P3, q: P3): P3 => [p[0] - q[0], p[1] - q[1], p[2] - q[2]], cr = (p: P3, q: P3): P3 => [p[1] * q[2] - p[2] * q[1], p[2] * q[0] - p[0] * q[2], p[0] * q[1] - p[1] * q[0]], dot = (p: P3, q: P3) => p[0] * q[0] + p[1] * q[1] + p[2] * q[2];
  const tri = (p: P3, q: P3, r: P3) => { const u = Math.hypot(...p), v = Math.hypot(...q), w = Math.hypot(...r); return 2 * Math.atan2(dot(p, cr(q, r)), u * v * w + dot(p, q) * w + dot(q, r) * u + dot(r, p) * v); };
  for (let i = 0; i < a.length; i++) for (let j = 0; j < b.length; j++) {
    const p = a[i], q = a[(i + 1) % a.length], r = b[j], s = b[(j + 1) % b.length], A = sub(r, p), B = sub(s, p), C = sub(s, q), D = sub(r, q);
    // the solid angle of the four-cornered patch of differences
    sum += tri(A, B, C) + tri(A, C, D);
  }
  return sum / (4 * Math.PI);
}

/** Where a line in space crosses itself or another, seen from a direction that is in no way special. */
interface Cross { over: number; under: number; sign: number }
function crossings(lines: readonly (readonly P3[])[]): { crosses: Cross[]; under: number[] } {
  // seen along a skew direction
  const e1 = [0.8017, -0.5345, 0.2673], e2 = [0.4629, 0.2645, -0.8460], len = Math.hypot(...e1), u = e1.map((v) => v / len), d2 = e2[0] * u[0] + e2[1] * u[1] + e2[2] * u[2], v0 = e2.map((v, k) => v - d2 * u[k]), l2 = Math.hypot(...v0), v = v0.map((q) => q / l2);
  const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], pts: number[][] = [], next: number[] = [], start: number[] = [];
  for (const l of lines) { const b = pts.length; start.push(b); l.forEach((p, k) => { pts.push([u, v, n].map((q) => q[0] * p[0] + q[1] * p[1] + q[2] * p[2])); next.push(b + ((k + 1) % l.length)); }); }
  const hits: { t: number; other: number; s: number; over: boolean; sign: number }[] = [];
  for (let i = 0; i < pts.length; i++) for (let j = i + 1; j < pts.length; j++) {
    if (next[i] === j || next[j] === i) continue;
    const a = pts[i], b = pts[next[i]], c = pts[j], d = pts[next[j]];
    const D = (b[0] - a[0]) * (d[1] - c[1]) - (b[1] - a[1]) * (d[0] - c[0]); if (D === 0) continue;
    const s = ((c[0] - a[0]) * (d[1] - c[1]) - (c[1] - a[1]) * (d[0] - c[0])) / D, t = ((c[0] - a[0]) * (b[1] - a[1]) - (c[1] - a[1]) * (b[0] - a[0])) / D;
    if (s < 0 || s >= 1 || t < 0 || t >= 1) continue;
    const zi = a[2] + s * (b[2] - a[2]), zj = c[2] + t * (d[2] - c[2]), up = zi > zj, sign = (up ? D : -D) > 0 ? 1 : -1;
    hits.push({ t: i + s, other: j + t, s: 0, over: up, sign }, { t: j + t, other: i + s, s: 0, over: !up, sign });
  }
  hits.sort((p, q) => p.t - q.t);
  // arcs run from one crossing below to the next
  const crosses: Cross[] = [], arcAt = new Map<number, [number, number]>(); let arc = 0;
  lines.forEach((l, k) => {
    const mine = hits.filter((q) => q.t >= start[k] && q.t < start[k] + l.length), first = arc, downs = mine.filter((q) => !q.over).length; let at = 0;
    for (const q of mine) { const now = first + (downs ? at % downs : 0); if (q.over) arcAt.set(q.t, [now, now]); else { arcAt.set(q.t, [now, first + ((at + 1) % downs)]); at++; } }
    arc += Math.max(1, downs);
  });
  const under: number[] = [];
  for (const q of hits) if (!q.over) { const [i, o] = arcAt.get(q.t)!; crosses.push({ over: arcAt.get(q.other)![0], under: i, sign: q.sign }); under.push(o); }
  return { crosses, under };
}
/**
 * Alexander's polynomial of the line at a whole number t, without the factors ±t^k it is only known up to (for several lines: the same determinant
 * in one variable). At t = −1 it is the knot's determinant: 1 for a plain ring, 3 for the trefoil, 5 for the figure of eight and the five-crossing
 * torus knot, which t = 2 tells apart (1 and 11).
 */
export function alexanderAt(lines: readonly (readonly P3[])[], t: number): number {
  const { crosses, under } = crossings(lines), n = 1 + Math.max(-1, ...crosses.flatMap((c, k) => [c.over, c.under, under[k]]));
  if (crosses.length < 1) return lines.length > 1 ? 0 : 1;
  if (n < crosses.length || lines.length + n > crosses.length + lines.length + 0 && n !== crosses.length) return 0;
  const M = crosses.map((c, k) => { const r = new Array<bigint>(n).fill(0n), T = BigInt(t), a = c.sign > 0 ? c.under : under[k], b = c.sign > 0 ? under[k] : c.under; r[c.over] += 1n - T; r[a] += T; r[b] += -1n; return r; });
  let d = det(M.slice(0, -1).map((r) => r.slice(0, -1)));
  if (d < 0n) d = -d;
  const T = BigInt(Math.abs(t)); if (T > 1n && d > 0n) while (d % T === 0n) d /= T;
  return Number(d);
}
/** Bareiss: whole numbers stay whole. */
function det(M: bigint[][]): bigint {
  const n = M.length; let sign = 1n, before = 1n;
  if (!n) return 1n;
  for (let k = 0; k < n - 1; k++) {
    if (M[k][k] === 0n) { const s = M.findIndex((r, i) => i > k && r[k] !== 0n); if (s < 0) return 0n; [M[k], M[s]] = [M[s], M[k]]; sign = -sign; }
    for (let i = k + 1; i < n; i++) for (let j = k + 1; j < n; j++) M[i][j] = (M[i][j] * M[k][k] - M[i][k] * M[k][j]) / before;
    before = M[k][k];
  }
  return sign * M[n - 1][n - 1];
}
/** Length over thickness of the line, the thickness being the widest rope that can lie along it without touching itself (by its points). */
export function ropeLength(line: readonly P3[]): { length: number; thickness: number } {
  const n = line.length; let L = 0, D = Infinity; const at = [0];
  for (let i = 0; i < n; i++) { const p = line[i], q = line[(i + 1) % n]; L += Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]); at.push(L); }
  for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) { const s = at[j] - at[i], along = Math.min(s, L - s), p = line[i], q = line[j], d = Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]); if (along > 1.6 * d) D = Math.min(D, d); }
  return { length: L, thickness: D };
}
