/**
 * Stuffing pulls a bent part straighter than its rounds are made for: in the app's own reckoning a gentle bend keeps about four
 * fifths of itself, a strong one little more than half. So a bent part is worked for a bend a little stronger than it is to have.
 */
import { same } from '../sim/detmath';
import { add, cross, dot, len, sub, unit, type Ball, type P3 } from './cut';
import { pointAt, skinFrom, type Skin } from './skinmesh';

/** How much stronger. Kept small: real fabric may give in less than the reckoning says. */
export const MORE = 1.3;

type M = readonly [P3, P3, P3];
const times = (m: M, p: P3): P3 => [dot(m[0], p), dot(m[1], p), dot(m[2], p)];
const mul = (a: M, b: M): M => { const c = [0, 1, 2].map((k) => times(a, [b[0][k], b[1][k], b[2][k]])); return [0, 1, 2].map((r) => [c[0][r], c[1][r], c[2][r]] as P3) as unknown as M; };
/** a turn by the angle between two directions, k times as far */
function turn(a: P3, b: P3, k: number): M {
  const v = cross(a, b), s = len(v), c = dot(a, b), g = same(Math.atan2(s, c) * k), n = s > 1e-9 ? unit(v) : ([1, 0, 0] as P3), C = same(Math.cos(g)), S = same(Math.sin(g)), t = 1 - C;
  return [[C + n[0] * n[0] * t, n[0] * n[1] * t - n[2] * S, n[0] * n[2] * t + n[1] * S], [n[1] * n[0] * t + n[2] * S, C + n[1] * n[1] * t, n[1] * n[2] * t - n[0] * S], [n[2] * n[0] * t - n[1] * S, n[2] * n[1] * t + n[0] * S, C + n[2] * n[2] * t]];
}
const ONE: M = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];

/** The surface bent more along its middle line, and the way back for places on it. */
export function bentMore(s: Skin, line: readonly Ball[], k = MORE): { skin: Skin; back: (p: P3) => P3 } {
  // the line at even steps, without the unrest of the grid
  const L: P3[] = [], S = [0]; line.forEach((b, i) => { if (i) S.push(S[i - 1] + len(sub(b.p, line[i - 1].p))); });
  const n = Math.max(6, Math.min(24, Math.round(S[S.length - 1] / (0.6 * Math.max(...line.map((b) => b.r))))));
  for (let i = 0; i <= n; i++) { const t = (i / n) * S[S.length - 1]; let j = 1; while (j < line.length - 1 && S[j] < t) j++; const u = (t - S[j - 1]) / (S[j] - S[j - 1] || 1); L.push([0, 1, 2].map((d) => line[j - 1].p[d] + u * (line[j].p[d] - line[j - 1].p[d])) as P3); }
  for (let r = 0; r < 3; r++) for (let i = 1, was = L[0]; i < n; i++) { const now = L[i]; L[i] = [0, 1, 2].map((d) => (was[d] + 2 * now[d] + L[i + 1][d]) / 4) as P3; was = now; }
  const T = L.slice(1).map((p, i) => unit(sub(p, L[i]))), mid = Math.floor(n / 2), R: M[] = Array(n).fill(ONE), P: P3[] = L.map((p) => [...p]);
  // from the middle outwards every piece turns against the one before by as much more; never so far that the inside meets itself
  const wide = Math.max(...line.map((b) => b.r)), step = S[S.length - 1] / n, most = 0.75 * (step / wide), f = (a: P3, b: P3) => { const g = Math.atan2(len(cross(a, b)), dot(a, b)); return g < 1e-6 ? 0 : Math.max(0, Math.min(k - 1, most / g - 1)); };
  for (let i = mid + 1; i < n; i++) R[i] = mul(R[i - 1], turn(T[i - 1], T[i], f(T[i - 1], T[i])));
  for (let i = mid - 1; i >= 0; i--) R[i] = mul(R[i + 1], turn(T[i + 1], T[i], f(T[i + 1], T[i])));
  for (let i = mid + 1; i <= n; i++) P[i] = add(P[i - 1], times(R[i - 1], sub(L[i], L[i - 1])));
  for (let i = mid - 1; i >= 0; i--) P[i] = sub(P[i + 1], times(R[i], sub(L[i + 1], L[i])));
  const X = new Float64Array(s.X.length);
  for (let i = 0; i < X.length / 3; i++) {
    const p = pointAt(s, i); let sum: P3 = [0, 0, 0], W = 0;
    // by all pieces near it, the nearest most, so that nothing folds where two meet
    let near = Infinity; const D = T.map((t, j) => { const v = sub(p, L[j]), l = len(sub(L[j + 1], L[j])), a = j === 0 ? Math.min(l, dot(v, t)) : j === n - 1 ? Math.max(0, dot(v, t)) : Math.max(0, Math.min(l, dot(v, t))), d = len(sub(v, [t[0] * a, t[1] * a, t[2] * a])); near = Math.min(near, d); return d; });
    D.forEach((d, j) => { const w = Math.max(0, 1 - (d - near) / (0.5 * step)) ** 2; if (w > 0) { sum = add(sum, add(P[j], times(R[j], sub(p, L[j]))), w); W += w; } });
    X[3 * i] = same(sum[0] / W); X[3 * i + 1] = same(sum[1] / W); X[3 * i + 2] = same(sum[2] / W);
  }
  const skin = skinFrom(X, s.T);
  return { skin, back: (p) => { let b = 0, v = Infinity; for (let i = 0; i < X.length / 3; i++) { const d = (X[3 * i] - p[0]) ** 2 + (X[3 * i + 1] - p[1]) ** 2 + (X[3 * i + 2] - p[2]) ** 2; if (d < v) { v = d; b = i; } } return add(pointAt(s, b), sub(p, pointAt(skin, b))); } };
}
