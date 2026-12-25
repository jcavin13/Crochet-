/**
 * Rounds for a form that is bent or lopsided. A round of single crochet is as high everywhere, so the rounds have to lie at even
 * distances along the surface from where the work begins; each has as many stitches as its line is long; and which stitch is worked
 * into which is chosen so that every stitch stands as straight as it can over the one below. Increases then come where the surface
 * fans out and decreases where it closes up. On a bent tube that is the inner side and the outer side: seen from the start the ways along
 * the inner side, which is saddle-shaped, part from each other, and those along the outer side, which is round, meet.
 * (The idea of rounds at even distances: Igarashi and others 2008, Edelstein and others 2022. Written from scratch.)
 */
import { compressUnits, type Unit } from '../amigurumi';
import { GROWS } from '../animal/shape';
import { stitchParam, type ParamSet } from '../params';
import { same } from '../sim/detmath';
import { len, sub, type P3 } from './cut';
import { distancesFrom, facingOf, linesAt, middleOfRing, ringLength, type Skin } from './skinmesh';

export interface Worked { rounds: { count: number; text: string; units: Unit[] }[]; /** where every stitch belongs */ at: P3[][]; /** lines beside the one worked on that were longer than a few stitches: humps left out */ lost: number }

/** Points at even steps on a closed line, the first at distance `t0` along it. */
function spaced(L: readonly P3[], n: number, t0: number): P3[] {
  const S = [0]; L.forEach((p, k) => S.push(S[k] + len(sub(L[(k + 1) % L.length], p))));
  const all = S[L.length], out: P3[] = [];
  for (let i = 0; i < n; i++) { let t = (t0 + (i * all) / n) % all; if (t < 0) t += all; let a = 0, b = L.length; while (b - a > 1) { const m = (a + b) >> 1; if (S[m] <= t) a = m; else b = m; } const p = L[a], q = L[(a + 1) % L.length], u = (t - S[a]) / (S[a + 1] - S[a] || 1); out.push([0, 1, 2].map((d) => same(p[d] + u * (q[d] - p[d]))) as P3); }
  return out;
}
/** How far along a closed line its nearest point to p lies. */
function along(L: readonly P3[], p: P3): number {
  let best = Infinity, at = 0, s = 0;
  L.forEach((a, k) => { const b = L[(k + 1) % L.length], v = sub(b, a), l = len(v), t = Math.max(0, Math.min(1, ((p[0] - a[0]) * v[0] + (p[1] - a[1]) * v[1] + (p[2] - a[2]) * v[2]) / (l * l || 1))), d = (a[0] + t * v[0] - p[0]) ** 2 + (a[1] + t * v[1] - p[1]) ** 2 + (a[2] + t * v[2] - p[2]) ** 2; if (d < best - 1e-12) { best = d; at = s + t * l; } s += l; });
  return at;
}

/** What an increase or a decrease costs against stitches that lean, and one that stands right over another of its kind. */
const EACH = 0.15, OVER = 0.25;
/**
 * Which stitches of a round of P are worked how, for a round Q: the way through both rounds on which stitches lean least. Both
 * begin at their first stitch, as a spiral does.
 */
export function matched(P: readonly P3[], Q: readonly P3[], w: number, before: readonly { p: P3; u: Unit }[]): Unit[] {
  const m = P.length, n = Q.length, W = 1 / (w * w), C = new Float64Array((m + 1) * (n + 1)).fill(Infinity), B = new Int8Array(C.length), at = (i: number, j: number) => i * (n + 1) + j, far = (i: number, j: number) => W * ((P[i][0] - Q[j][0]) ** 2 + (P[i][1] - Q[j][1]) ** 2 + (P[i][2] - Q[j][2]) ** 2);
  const crowd = (p: P3, u: Unit) => { let s = 0; for (const b of before) if (b.u === u) { const d = W * ((b.p[0] - p[0]) ** 2 + (b.p[1] - p[1]) ** 2 + (b.p[2] - p[2]) ** 2); if (d < 9) s = Math.max(s, 1 - d / 9); } return EACH + OVER * s; };
  C[0] = 0;
  for (let i = 0; i <= m; i++) for (let j = 0; j <= n; j++) {
    const c = C[at(i, j)]; if (c === Infinity) continue;
    // (what is left must be reachable)
    const go = (a: number, b: number, v: number, k: number) => { if (a > m || b > n || n - b > 2 * (m - a) || m - a > 2 * (n - b)) return; const q = at(a, b), t = same(c + v); if (t < C[q] - 1e-9) { C[q] = t; B[q] = k; } };
    if (i < m && j < n) go(i + 1, j + 1, far(i, j), 1);
    if (i < m && j + 1 < n) go(i + 1, j + 2, far(i, j) + far(i, j + 1) + crowd(P[i], 'inc') - 0.5, 2);
    if (i + 1 < m && j < n) go(i + 2, j + 1, far(i, j) + far(i + 1, j) + crowd(Q[j], 'dec') - 0.5, 3);
  }
  const out: Unit[] = [];
  for (let i = m, j = n; i || j;) { const k = B[at(i, j)]; if (k === 1) { out.push('st'); i--; j--; } else if (k === 2) { out.push('inc'); i--; j -= 2; } else if (k === 3) { out.push('dec'); i -= 2; j--; } else throw new Error('no way through the round'); }
  return out.reverse();
}

export interface Unevenly { /** the work ends at this distance, open; without it the piece closes */ until?: number; ring?: number; /** the direction the start of the rounds lies in, from the middle */ start: P3 }
/** Works a surface from its point `from` on. */
export function workedOver(s: Skin, from: number, params: ParamSet, o: Unevenly): Worked {
  const sc = stitchParam(params, 'sc'), w = sc.width * GROWS, h = sc.height * GROWS, D = distancesFrom(s, from), end = o.until ?? Math.max(...D);
  const out: Worked = { rounds: [], at: [], lost: 0 };
  let last: P3[] = [], seen: { p: P3; u: Unit }[] = [], was: { p: P3; u: Unit }[] = [], beforeAxis: P3 | null = null;
  for (let k = 1; k * h <= end + 0.3 * h && k < 600; k++) {
    const all = linesAt(s, D, Math.min(k * h, end - 0.15 * h)).map((L) => ({ L, l: ringLength(L) })).sort((a, b) => b.l - a.l);
    if (!all.length) break;
    // of several lines the one that goes on from the round before, if it is not much shorter
    const L = all[0].L, l = all[0].l;
    for (const x of all.slice(1)) if (x.l > 8 * w) out.lost++;
    const exact = l / w, prev = last.length;
    let n = Math.round(exact);
    if (!prev) n = Math.max(5, Math.min(o.ring ?? 6, Math.max(5, n)));
    else {
      if (Math.abs(exact - prev) < 0.75) n = prev;
      n = Math.max(Math.ceil(prev / 2), Math.min(2 * prev, n, prev + 8));
      // (thin near the end: it is drawn together; thin before that: as narrow as a round can be)
      if (n < 5) { if (o.until === undefined && k * h > end - 2.5 * h) { n = Math.max(4, Math.ceil(prev / 2)); if (prev <= 8) break; } else n = 5; }
    }
    if (!prev) {
      const c = middleOfRing(L); let b = 0, v = -Infinity;
      L.forEach((p, i) => { const q = (p[0] - c[0]) * o.start[0] + (p[1] - c[1]) * o.start[1] + (p[2] - c[2]) * o.start[2]; if (q > v) { v = q; b = i; } });
      const Q = spaced(L, n, along(L, L[b]));
      out.rounds.push({ count: n, units: Array(n).fill('st'), text: `mr, ${n} sc in ring` }); out.at.push(Q); last = Q; beforeAxis = facingOf(L);
      continue;
    }
    void beforeAxis;
    // a spiral falls back a little against the round below (project/sewing.ts)
    const Q = spaced(L, n, along(L, last[0]) - (1.1 * h * h) / l), u = matched(last, Q, w, seen);
    out.rounds.push({ count: n, units: u, text: compressUnits(u, 'sc') }); out.at.push(Q);
    // where this round has its increases and decreases, for the next ones
    let i = 0, j = 0; const now: { p: P3; u: Unit }[] = [];
    for (const x of u) { if (x !== 'st') now.push({ p: Q[j], u: x }); i += x === 'dec' ? 2 : 1; j += x === 'inc' ? 2 : 1; }
    void i; seen = [...now, ...was]; was = now;
    last = Q;
  }
  if (o.until === undefined) while (last.length > 8) {
    // the far end is a ridge, not a point: it is drawn together
    const n = Math.ceil(last.length / 2), c = middleOfRing(last), Q = Array.from({ length: n }, (_, k) => { const a = last[Math.min(last.length - 1, 2 * k)], b = last[Math.min(last.length - 1, 2 * k + 1)]; return [0, 1, 2].map((d) => (a[d] + b[d]) / 4 + c[d] / 2) as P3; }), u: Unit[] = Array.from({ length: n }, (_, k) => (2 * k + 1 < last.length ? 'dec' : 'st'));
    out.rounds.push({ count: n, units: u, text: compressUnits(u, 'sc') }); out.at.push(Q); last = Q;
  }
  return out;
}
