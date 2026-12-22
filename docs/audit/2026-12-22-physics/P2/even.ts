import { countsAsStitch, referenceEmbedding, travelNodes } from '../../../../app/src/core/sim/index';
const q = (v: number[], p: number) => { const s = [...v].sort((a, b) => a - b); return s.length ? s[Math.min(s.length - 1, Math.floor(p * s.length))] : 0; };
/** The piece's own rotation: the largest n for which its flat layout maps onto itself, and the partner of every node for each turn. */
export function turns(net: any, e: any, candidates: number[]) {
  const P = e.P, [cx, cy] = e.centre, g = net.graph, rounds = g.rounds;
  const N = net.nNodes, ok = (i: number) => !Number.isNaN(P[2 * i]);
  const all = g.rounds.map((R: any) => { const v: number[] = []; for (let i = Math.max(0, R.first); i <= R.last; i++) if (ok(i)) v.push(i); return v; });
  const map = (a: number) => { const c = Math.cos(a), s = Math.sin(a), m = new Int32Array(N).fill(-1); let hit = 0, tot = 0;
    for (const v of all) for (const i of v) { const x = P[2 * i] - cx, y = P[2 * i + 1] - cy, X = c * x - s * y + cx, Y = s * x + c * y + cy; let b = -1, bd = Infinity; for (const j of v) if (countsAsStitch(g.nodes[j]) === countsAsStitch(g.nodes[i])) { const d = Math.hypot(P[2 * j] - X, P[2 * j + 1] - Y); if (d < bd) { bd = d; b = j; } }
      const st = countsAsStitch(g.nodes[i]); if (st) tot++; if (b >= 0 && bd < 0.3 * Math.min(net.width[i], net.width[b])) { m[i] = b; if (st) hit++; } } return { m, f: hit / Math.max(1, tot) }; };
  for (const n of candidates) { const m1 = map(2 * Math.PI / n); if (m1.f < 0.85) continue; const maps = [m1.m]; for (let k = 2; k < n; k++) maps.push(map(2 * Math.PI * k / n).m); return { n, maps, f: m1.f }; }
  return null;
}
export const divisors = (n: number) => { const o: number[] = []; for (let d = n; d >= 3; d--) if (n % d === 0) o.push(d); return o; };
/** Mean over the turns: node i's new place = average of its partners' places turned back. */
export function symmetrise(net: any, T: any, Y: Float64Array, c: number[]) {
  const O = Float64Array.from(Y); for (let i = 0; i < net.nNodes; i++) { let x = Y[2 * i] - c[0], y = Y[2 * i + 1] - c[1], k = 1; T.maps.forEach((m: Int32Array, t: number) => { const j = m[i]; if (j < 0) return; const a = -2 * Math.PI * (t + 1) / T.n, u = Y[2 * j] - c[0], v = Y[2 * j + 1] - c[1]; x += Math.cos(a) * u - Math.sin(a) * v; y += Math.sin(a) * u + Math.cos(a) * v; k++; }); if (k >= T.n / 2 + 1) { O[2 * i] = c[0] + x / k; O[2 * i + 1] = c[1] + y / k; } } return O; }
/** Distance of every counting stitch from the mean of its turned-back partners, in stitch widths: median, 90 %, worst. */
export function uneven(net: any, T: any, Y: Float64Array, c: number[]) { const S = symmetrise(net, T, Y, c), tr = travelNodes(net.graph), v: number[] = []; for (let i = 0; i < net.nNodes; i++) if (countsAsStitch(net.graph.nodes[i]) && !tr.has(i) && T.maps[0][i] >= 0) v.push(Math.hypot(Y[2 * i] - S[2 * i], Y[2 * i + 1] - S[2 * i + 1]) / net.width[i]); return { med: q(v, 0.5), p90: q(v, 0.9), max: Math.max(0, ...v) }; }
/** The same network with every repeat alike: a spring is kept when at least half of its turned copies exist, for all turns, at their mean rest length. */
export function evenSprings(net: any, T: any, S: any) {
  const N = net.nParticles, key = (a: number, b: number) => (a < b ? a * N + b : b * N + a); const at = new Map<number, number>(); for (let q = 0; q < S.m; q++) at.set(key(S.I[q], S.J[q]), q);
  const im = (i: number, t: number) => (t === 0 ? i : i < net.nNodes ? T.maps[t - 1][i] : partner(i, t));
  // particles that are not nodes (space / ring centres): partner by the nodes they are tied to
  const near = new Map<number, number[]>(); for (let q = 0; q < S.m; q++) for (const [a, b] of [[S.I[q], S.J[q]], [S.J[q], S.I[q]]]) if (a >= net.nNodes && b < net.nNodes) (near.get(a) ?? near.set(a, []).get(a)!).push(b);
  const memo = new Map<number, number>(); const partner = (p: number, t: number): number => { const k = p * T.n + t; if (memo.has(k)) return memo.get(k)!; const want = new Set((near.get(p) ?? []).map((i) => T.maps[t - 1][i]).filter((x) => x >= 0)); let b = -1, bs = 0; for (const [o, v] of near) { const h = v.filter((x) => want.has(x)).length; if (h > bs) { bs = h; b = o; } } if (bs < 0.5 * want.size) b = -1; memo.set(k, b); return b; };
  const out = { I: [] as number[], J: [] as number[], L: [] as number[], kL: [] as number[], slack: [] as number[] }, seen = new Set<number>(); let dropped = 0, added = 0; let differ = 0;
  for (let q = 0; q < S.m; q++) { const pairs: [number, number][] = [], found: number[] = []; for (let t = 0; t < T.n; t++) { const a = im(S.I[q], t), b = im(S.J[q], t); if (a < 0 || b < 0 || a === b) continue; pairs.push([a, b]); const h = at.get(key(a, b)); if (h !== undefined) found.push(h); }
    if (seen.has(key(S.I[q], S.J[q]))) continue; if (found.length < T.n / 2) { dropped++; continue; }
    const m = (A: any) => { const v = found.map((h) => A[h]).sort((x: number, y: number) => x - y); return v[v.length >> 1]; }; const L = m(S.L), kL = m(S.kL), sl = m(S.slack); if (Math.abs(S.L[q] / L - 1) > 0.02) differ++;
    for (const [a, b] of pairs) { if (seen.has(key(a, b))) continue; seen.add(key(a, b)); if (!at.has(key(a, b))) added++; out.I.push(a); out.J.push(b); out.L.push(L); out.kL.push(kL); out.slack.push(sl); } }
  return { set: { n: S.n, m: out.I.length, I: Int32Array.from(out.I), J: Int32Array.from(out.J), L: Float64Array.from(out.L), kL: Float64Array.from(out.kL), slack: Uint8Array.from(out.slack) }, dropped, added, differ };
}
