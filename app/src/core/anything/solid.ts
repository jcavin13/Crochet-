/**
 * A model as a solid on a grid. Triangles from a file may have gaps, lie inside each other or run the wrong way round; what counts
 * here is only what is inside. Every row of the grid, along each of the three directions, says what it takes for inside, and most
 * votes win: a gap in the surface spoils one direction, seldom two. Then the middle lines of the solid, as a tree. Pure.
 */
import { same } from '../sim/detmath';
import { len, sub, type Ball, type P3, type Tree3 } from './cut';
import { ShapeError } from './outline';
import type { Grid } from './skinmesh';

export interface Solid extends Grid { inside: Uint8Array; /** cells to the surface */ deep: Float32Array; notes: string[] }

/** `T`: triangles in mm; `cells`: along the longest side. */
export function solidOf(T: Float64Array, cells: number): Solid {
  const lo: P3 = [Infinity, Infinity, Infinity], hi: P3 = [-Infinity, -Infinity, -Infinity], notes: string[] = [];
  for (let k = 0; k < T.length; k++) { lo[k % 3] = Math.min(lo[k % 3], T[k]); hi[k % 3] = Math.max(hi[k % 3], T[k]); }
  const long = Math.max(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]);
  if (!(long > 0)) throw new ShapeError('This model has no size.');
  const h = same(long / cells) || long / cells, M = 4, o = lo.map((v) => v - M * h) as P3, n = [0, 1, 2].map((d) => Math.ceil((hi[d] - lo[d]) / h) + 2 * M + 1) as [number, number, number], N = n[0] * n[1] * n[2], yes = new Uint8Array(N), said = new Uint8Array(N), S = [1, n[0], n[0] * n[1]];
  let broken = 0, rows = 0;
  for (let d = 0; d < 3; d++) {
    const u = (d + 1) % 3, v = (d + 2) % 3, at: number[][] = Array.from({ length: n[u] * n[v] }, () => []);
    // (a little beside the middle of the cells, so that no row runs along an edge)
    const eu = 0.00137 + 0.0001 * d, ev = 0.00211;
    for (let t = 0; t < T.length; t += 9) {
      const A = [0, 3, 6].map((k) => [(T[t + k + u] - o[u]) / h - eu, (T[t + k + v] - o[v]) / h - ev, (T[t + k + d] - o[d]) / h]), D = (A[1][0] - A[0][0]) * (A[2][1] - A[0][1]) - (A[2][0] - A[0][0]) * (A[1][1] - A[0][1]);
      if (Math.abs(D) < 1e-12) continue;
      const a0 = Math.ceil(Math.min(A[0][0], A[1][0], A[2][0])), a1 = Math.floor(Math.max(A[0][0], A[1][0], A[2][0])), b0 = Math.ceil(Math.min(A[0][1], A[1][1], A[2][1])), b1 = Math.floor(Math.max(A[0][1], A[1][1], A[2][1]));
      for (let b = b0; b <= b1; b++) for (let a = a0; a <= a1; a++) {
        const e = ((A[1][0] - a) * (A[2][1] - b) - (A[2][0] - a) * (A[1][1] - b)) / D, f = ((A[2][0] - a) * (A[0][1] - b) - (A[0][0] - a) * (A[2][1] - b)) / D, g = 1 - e - f;
        if (e >= 0 && f >= 0 && g > 0) at[b * n[u] + a].push(e * A[0][2] + f * A[1][2] + g * A[2][2], D > 0 ? 1 : -1);
      }
    }
    at.forEach((c, q) => {
      if (!c.length) { for (let k = 0; k < n[d]; k++) said[(q % n[u]) * S[u] + Math.floor(q / n[u]) * S[v] + k * S[d]]++; return; }
      const X = Array.from({ length: c.length / 2 }, (_, k) => [c[2 * k], c[2 * k + 1]]).sort((x, y) => x[0] - y[0]), sum = X.reduce((s, x) => s + x[1], 0), base = (q % n[u]) * S[u] + Math.floor(q / n[u]) * S[v];
      rows++;
      if (sum !== 0) broken++;
      // all surfaces the right way round: inside anything at all. Otherwise in and out by turns, if that comes out even
      if (sum !== 0 && X.length % 2) return;
      let w = 0, k = 0;
      for (let z = 0; z < n[d]; z++) { while (k < X.length && X[k][0] <= z) { w += sum === 0 ? X[k][1] : 1; k++; } const q2 = base + z * S[d]; said[q2]++; if (sum === 0 ? w !== 0 : w % 2) yes[q2]++; }
    });
  }
  let inside = new Uint8Array(N); for (let q = 0; q < N; q++) inside[q] = said[q] && 2 * yes[q] > said[q] ? 1 : 0;
  if (broken > 0.03 * rows) notes.push('The surface of this model has gaps. They were closed as well as it goes: check the picture.');
  /* one piece, without hollows */
  const parts = (v: 0 | 1) => { const of = new Int32Array(N), size = [0], stack: number[] = []; for (let s = 0; s < N; s++) { if (inside[s] !== v || of[s]) continue; const id = size.length; let c = 0; stack.push(s); of[s] = id; while (stack.length) { const q = stack.pop()!; c++; for (const e of S) for (const t of [q - e, q + e]) if (t >= 0 && t < N && inside[t] === v && !of[t]) { of[t] = id; stack.push(t); } } size.push(c); } return { of, size }; };
  const out = parts(0), sea = out.of[0]; for (let q = 0; q < N; q++) if (!inside[q] && out.of[q] !== sea) inside[q] = 1;
  const got = parts(1); let big = 0; got.size.forEach((c, k) => { if (k && c > (got.size[big] || 0)) big = k; });
  const box = (n[0] - 2 * M) * (n[1] - 2 * M) * (n[2] - 2 * M);
  if (!big || got.size[big] < Math.max(150, 0.004 * box)) throw new ShapeError(rows && broken > 0.3 * rows ? 'This model is an open surface, not a solid: there is no inside to stuff. Close it in the program it was made with.' : 'This model is too thin everywhere to be stuffed, or it is an open surface without an inside.');
  const rest = got.size.reduce((s, c, k) => (k && k !== big ? s + c : s), 0); if (rest > 0.02 * got.size[big]) notes.push('This model falls into pieces that do not touch. The largest one is used.');
  for (let q = 0; q < N; q++) if (got.of[q] !== big) inside[q] = 0;
  const f = softened(inside, n, 1); for (let q = 0; q < N; q++) f[q] -= 0.5;
  inside = Uint8Array.from(f, (v) => (v > 0 ? 1 : 0));
  return { n, o, h, f, inside, deep: depth(inside, n), notes };
}
/** Evened out over the next `r` cells, twice. */
export function softened(a: ArrayLike<number>, n: readonly number[], r: number): Float32Array {
  let x = Float32Array.from(a); const S = [1, n[0], n[0] * n[1]], N = x.length;
  for (let k = 0; k < 2; k++) for (let d = 0; d < 3; d++) { const y = new Float32Array(N), s = S[d]; for (let q = 0; q < N; q++) { const c = Math.floor(q / s) % n[d]; let t = 0; for (let e = -r; e <= r; e++) if (c + e >= 0 && c + e < n[d]) t += x[q + e * s]; y[q] = t / (2 * r + 1); } x = y; }
  return x;
}
/** Distance of every cell inside to the nearest one outside (cells), exactly. */
function depth(inside: Uint8Array, n: readonly number[]): Float32Array {
  const N = inside.length, S = [1, n[0], n[0] * n[1]], big = 1e9; let D = Float64Array.from(inside, (v) => (v ? big : 0));
  for (let d = 0; d < 3; d++) {
    const s = S[d], m = n[d], E = new Float64Array(N), v = new Int32Array(m), z = new Float64Array(m + 1);
    for (let q = 0; q < N; q++) {
      if (Math.floor(q / s) % m) continue;
      let k = 0; v[0] = 0; z[0] = -Infinity; z[1] = Infinity;
      const f = (i: number) => D[q + i * s];
      for (let i = 1; i < m; i++) { let t = (f(i) + i * i - f(v[k]) - v[k] * v[k]) / (2 * (i - v[k])); while (t <= z[k]) { k--; t = (f(i) + i * i - f(v[k]) - v[k] * v[k]) / (2 * (i - v[k])); } k++; v[k] = i; z[k] = t; z[k + 1] = Infinity; }
      k = 0; for (let i = 0; i < m; i++) { while (z[k + 1] < i) k++; E[q + i * s] = (i - v[k]) * (i - v[k]) + f(v[k]); }
    }
    D = E;
  }
  return Float32Array.from(D, (v) => Math.sqrt(v));
}

/**
 * A ring cannot be worked in rounds, so every ring or handle is cut open where the two ways round it meet, seen from the thickest place.
 * Two cells side by side that are reached from far apart lie on such a cut.
 */
export function cutOpen(s: Solid): Solid {
  const { n, deep, h } = s, N = s.inside.length, S = [1, n[0], n[0] * n[1]]; let root = 0; for (let q = 0; q < N; q++) if (deep[q] > deep[root]) root = q;
  const { D, from } = ways(s, root, () => 1), half = new Int32Array(N).fill(-1), x = (q: number) => [q % n[0], Math.floor(q / n[0]) % n[1], Math.floor(q / S[2])], gone = new Uint8Array(N);
  for (let q = 0; q < N; q++) if (s.inside[q] && D[q] < Infinity) { let a = q; while (D[a] > D[q] / 2 && from[a] >= 0) a = from[a]; half[q] = a; }
  for (let q = 0; q < N; q++) if (half[q] >= 0) for (const e of S) { const t = q + e; if (t >= N || half[t] < 0) continue; const a = x(half[q]), b = x(half[t]), d = Math.sqrt((a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2); if (d > Math.max(4, 0.3 * D[q], 1.5 * Math.min(deep[q], deep[t]))) for (const c of [q, t]) { gone[c] = 1; for (const g of S) { gone[c - g] = 1; gone[c + g] = 1; } } }
  const inside = Uint8Array.from(s.inside, (v, q) => (v && !gone[q] ? 1 : 0)), f = softened(inside, n, 1); for (let q = 0; q < N; q++) f[q] -= 0.5;
  return { ...s, h, inside, f, deep: depth(inside, n) };
}

/** The shortest ways from one cell to every other; `cost` of a step into a cell. */
function ways(s: Solid, root: number, cost: (q: number) => number): { D: Float32Array; from: Int32Array } {
  const { n, inside } = s, N = inside.length, S = [1, n[0], n[0] * n[1]], near: [number, number][] = [];
  for (let z = -1; z <= 1; z++) for (let y = -1; y <= 1; y++) for (let x = -1; x <= 1; x++) if (x || y || z) near.push([x + y * S[1] + z * S[2], Math.sqrt(x * x + y * y + z * z)]);
  const D = new Float32Array(N).fill(Infinity), from = new Int32Array(N).fill(-1), done = new Uint8Array(N), H: number[] = [root], K: number[] = [0]; D[root] = 0;
  while (H.length) {
    const q = H[0], e = H.pop()!, ek = K.pop()!; if (H.length) { let i = 0; for (;;) { let c = 2 * i + 1; if (c >= H.length) break; if (c + 1 < H.length && (K[c + 1] < K[c] || (K[c + 1] === K[c] && H[c + 1] < H[c]))) c++; if (K[c] < ek || (K[c] === ek && H[c] < e)) { H[i] = H[c]; K[i] = K[c]; i = c; } else break; } H[i] = e; K[i] = ek; }
    if (done[q]) continue; done[q] = 1;
    for (const [d, l] of near) { const t = q + d; if (!inside[t] || done[t]) continue; const c = Math.fround(D[q] + l * cost(t)); if (c < D[t]) { D[t] = c; from[t] = q; let i = H.length; H.push(t); K.push(c); while (i) { const p = (i - 1) >> 1; if (K[p] < c || (K[p] === c && H[p] <= t)) break; H[i] = H[p]; K[i] = K[p]; i = p; } H[i] = t; K[i] = c; } }
  }
  return { D, from };
}

/** The middle lines of a solid: from its thickest place to every end, each new way ending where it meets one that is there. mm. */
export function middleTree(s: Solid): Tree3 {
  const { n, inside, deep, h, o } = s, N = inside.length, S = [1, n[0], n[0] * n[1]];
  let root = 0; for (let q = 0; q < N; q++) if (deep[q] > deep[root]) root = q;
  const plain = ways(s, root, () => 1).D, { from } = ways(s, root, (q) => 1 / (deep[q] * deep[q] * deep[q]) + 1e-4);
  const at = (q: number): P3 => [same(o[0] + h * (q % n[0])), same(o[1] + h * (Math.floor(q / n[0]) % n[1])), same(o[2] + h * Math.floor(q / S[2]))], ball = (q: number): Ball => ({ p: at(q), r: same(h * (deep[q] - 0.5)) });
  const free = Uint8Array.from(inside), clear = (q: number) => { const R = deep[q] * 1.25 + 2, x = q % n[0], y = Math.floor(q / n[0]) % n[1], z = Math.floor(q / S[2]), k = Math.ceil(R); for (let c = Math.max(0, z - k); c <= Math.min(n[2] - 1, z + k); c++) for (let b = Math.max(0, y - k); b <= Math.min(n[1] - 1, y + k); b++) for (let a = Math.max(0, x - k); a <= Math.min(n[0] - 1, x + k); a++) if ((a - x) ** 2 + (b - y) ** 2 + (c - z) ** 2 <= R * R) free[c * S[2] + b * S[1] + a] = 0; };
  const t: Tree3 = { nodes: [{ ...ball(root) }], limbs: [] }, place = new Map<number, { node: number } | { limb: number; k: number }>([[root, { node: 0 }]]);
  clear(root);
  for (let tries = 0; tries < 400; tries++) {
    let tip = -1; for (let q = 0; q < N; q++) if (free[q] && plain[q] < Infinity && (tip < 0 || plain[q] > plain[tip])) tip = q;
    if (tip < 0) break;
    // an end is where nothing near it lies further off: not a ridge along the side of something, nor a second corner of the same end
    {
      // (as thick as the end is: the largest ball that still touches it)
      let c = tip; for (let i = 0; i < 60 && deep[from[c]] > deep[c] && len(sub(at(from[c]), at(tip))) < h * (1.15 * deep[from[c]] + 1.5); i++) c = from[c];
      const R = 1.9 * deep[c] + 2.5, x = tip % n[0], y = Math.floor(tip / n[0]) % n[1], z = Math.floor(tip / S[2]), k = Math.ceil(R); let over = false;
      for (let e = Math.max(0, z - k); e <= Math.min(n[2] - 1, z + k) && !over; e++) for (let b = Math.max(0, y - k); b <= Math.min(n[1] - 1, y + k) && !over; b++) for (let a = Math.max(0, x - k); a <= Math.min(n[0] - 1, x + k); a++) { const t2 = e * S[2] + b * S[1] + a; if (inside[t2] && plain[t2] > plain[tip] + 0.01 && (a - x) ** 2 + (b - y) ** 2 + (e - z) ** 2 <= R * R) { over = true; break; } }
      if (over) { clear(tip); clear(c); continue; }
    }
    const way = [tip]; let q = tip; while (!place.has(q) && from[q] >= 0) { q = from[q]; way.push(q); }
    way.forEach(clear);
    if (way.length < 5 || !place.has(q)) continue;
    way.reverse();
    const hit = place.get(q)!; let node: number;
    if ('node' in hit) node = hit.node;
    else { const L = t.limbs[hit.limb], id = t.limbs.length; node = t.nodes.length; t.nodes.push({ ...L.line[hit.k] }); t.limbs.push({ a: node, b: L.b, line: L.line.slice(hit.k) }); L.b = node; L.line = L.line.slice(0, hit.k + 1); for (const [c, v] of place) if ('limb' in v && v.limb === hit.limb && v.k > hit.k) place.set(c, { limb: id, k: v.k - hit.k }); place.set(q, { node }); }
    // the way ends at the skin: its last ball is the one that touches the end
    const B = way.map(ball), end = at(tip); let last = B.length - 1; for (let k = B.length - 1; k > 0; k--) { const d = len(sub(B[k].p, end)); if (B[k].r >= 0.8 * d - 0.3 * h) last = k; else if (d > 2.5 * h) break; }
    last = Math.max(last, 1);
    const id = t.limbs.length, e = t.nodes.length; t.nodes.push({ ...B[last], tip: end }); t.limbs.push({ a: node, b: e, line: B.slice(0, last + 1) });
    way.forEach((c, k) => { if (k) place.set(c, k >= last ? { node: e } : { limb: id, k }); });
  }
  return t;
}

/** The upright plane in which the two sides of a solid mirror each other: across which axis (0 or 1), and where (mm); null for none. */
export function mirrorOf(s: Solid): { d: 0 | 1; at: number } | null {
  const { n, inside } = s, S = [1, n[0], n[0] * n[1]], c = [0, 0]; let all = 0;
  for (let q = 0; q < inside.length; q++) if (inside[q]) { c[0] += q % n[0]; c[1] += Math.floor(q / n[0]) % n[1]; all++; }
  let best = 0.86, out: { d: 0 | 1; at: number } | null = null;
  for (const d of [0, 1] as const) for (const e of [-1, -0.5, 0, 0.5, 1]) {
    const m = Math.round(2 * (c[d] / all + e)); let both = 0;
    for (let q = 0; q < inside.length; q++) if (inside[q]) { const x = Math.floor(q / S[d]) % n[d], y = m - x; if (y >= 0 && y < n[d] && inside[q + (y - x) * S[d]]) both++; }
    if (both / all > best + 0.01) { best = both / all; out = { d, at: s.o[d] + (s.h * m) / 2 }; }
  }
  return out;
}
/**
 * The tree of a solid that is the same on both sides, made so: what lies in the plane is set on it, and of two limbs that mirror each
 * other the plainer one is taken for both. A limb without its like is given one only where the solid has it.
 */
export function mirroredTree(t: Tree3, s: Solid, plane: { d: 0 | 1; at: number }): Tree3 {
  const { d, at } = plane, thick = (n: number) => Math.max(0, ...t.limbs.filter((l) => l.a === n || l.b === n).map((l) => [...l.line].sort((a, b) => a.r - b.r)[l.line.length >> 1].r)), off = (p: P3) => p[d] - at, flip = (p: P3): P3 => { const q: P3 = [...p]; q[d] = 2 * at - p[d]; return q; }, onto = (p: P3): P3 => { const q: P3 = [...p]; q[d] = at; return q; };
  const flat = t.nodes.map((n, k) => { const w = n.tip ? 0.85 * thick(k) : 0; return Math.abs(off(n.p)) < Math.max(0.35 * n.r, 2.5 * s.h, w) && (!n.tip || Math.abs(off(n.tip)) < Math.max(0.5 * n.r, 3 * s.h, w)); });
  // a limb from a place in the plane to one beside it carries everything beyond it
  interface Side { root: number; limbs: number[]; tip: P3; r: number; way: number }
  const at2 = (n: number) => t.limbs.flatMap((l, k) => (l.a === n || l.b === n ? [k] : [])), sides: Side[] = [];
  t.limbs.forEach((l, k) => {
    for (const [a, b] of [[l.a, l.b], [l.b, l.a]]) {
      if (!flat[a] || flat[b]) continue;
      const S: Side = { root: a, limbs: [], tip: t.nodes[b].tip ?? t.nodes[b].p, r: t.nodes[b].r, way: 0 }, go = (q: number, from: number) => { S.limbs.push(q); const L = t.limbs[q], e = L.a === from ? L.b : L.a, N = t.nodes[e], p = N.tip ?? N.p; if (len(sub(p, t.nodes[a].p)) >= len(sub(S.tip, t.nodes[a].p))) { S.tip = p; S.r = N.r; } for (const m of at2(e)) if (m !== q) go(m, e); };
      go(k, a); S.way = S.limbs.reduce((v, q) => v + t.limbs[q].line.filter((x) => len(sub(x.p, t.nodes[a].p)) > t.nodes[a].r).length, 0); sides.push(S);
    }
  });
  if (!sides.length) return { nodes: t.nodes.map((n, k) => (flat[k] ? { ...n, p: onto(n.p), ...(n.tip ? { tip: onto(n.tip) } : {}) } : n)), limbs: t.limbs.map((l) => (flat[l.a] && flat[l.b] ? { ...l, line: l.line.map((b) => ({ ...b, p: Math.abs(off(b.p)) < 0.5 * b.r + 2 * s.h ? onto(b.p) : b.p })) } : l)) };
  const has = (p: P3) => { const c = p.map((v, k) => Math.round((v - s.o[k]) / s.h)); for (let z = -2; z <= 2; z++) for (let y = -2; y <= 2; y++) for (let x = -2; x <= 2; x++) { const q = ((c[2] + z) * s.n[1] + c[1] + y) * s.n[0] + c[0] + x; if (s.inside[q]) return true; } return false; };
  const out: Tree3 = { nodes: t.nodes.map((n, k) => (flat[k] ? { ...n, p: onto(n.p), ...(n.tip ? { tip: onto(n.tip) } : {}) } : n)), limbs: [] }, gone = new Set(sides.flatMap((x) => x.limbs)), done = new Set<Side>();
  t.limbs.forEach((l, k) => { if (!gone.has(k)) out.limbs.push({ ...l, line: l.line.map((b) => ({ ...b, p: Math.abs(off(b.p)) < 0.5 * b.r + 2 * s.h ? onto(b.p) : b.p })) }); });
  const put = (S: Side, f: (p: P3) => P3) => {
    const to = new Map<number, number>([[S.root, S.root]]), node = (n: number) => { let v = to.get(n); if (v === undefined) { const N = t.nodes[n]; v = out.nodes.length; out.nodes.push({ p: f(N.p), r: N.r, ...(N.tip ? { tip: f(N.tip) } : {}) }); to.set(n, v); } return v; };
    for (const q of S.limbs) { const L = t.limbs[q], line = L.line.map((b) => ({ p: f(b.p), r: b.r })); if (L.a === S.root) line[0] = { p: out.nodes[S.root].p, r: t.nodes[S.root].r }; if (L.b === S.root) line[line.length - 1] = { p: out.nodes[S.root].p, r: t.nodes[S.root].r }; out.limbs.push({ a: node(L.a), b: node(L.b), line }); }
  };
  for (const S of sides) {
    if (done.has(S)) continue; done.add(S);
    const m = flip(S.tip); let twin: Side | null = null, near = Math.max(2.2 * S.r, 6 * s.h);
    for (const R of sides) if (!done.has(R)) { const e = len(sub(R.tip, m)); if (e < near) { near = e; twin = R; } }
    if (twin) { done.add(twin); const one = twin.way < S.way ? twin : S; put(one, (p) => p); put(one, flip); }
    else { put(S, (p) => p); if (Math.abs(off(S.tip)) > 1.2 * S.r && has(m)) put(S, flip); }
  }
  return out;
}

/**
 * Can the whole solid be worked in one straight piece? Then hardly anything of it stands out from the piece of revolution that has the
 * same slices: a box, an egg, a bottle, but not something with limbs. The axis, or null. Upright is tried first, then its long way.
 */
export function oneAxis(s: Solid): { d: P3; a: P3; b: P3 } | null {
  const { n, o, h, inside } = s, P: P3[] = [], c: P3 = [0, 0, 0]; for (let q = 0; q < inside.length; q++) if (inside[q]) { const p: P3 = [o[0] + h * (q % n[0]), o[1] + h * (Math.floor(q / n[0]) % n[1]), o[2] + h * Math.floor(q / (n[0] * n[1]))]; P.push(p); for (let k = 0; k < 3; k++) c[k] += p[k]; }
  for (let k = 0; k < 3; k++) c[k] /= P.length;
  let v: P3 = [0.3, 0.5, 0.8]; { const M = [0, 1, 2].map((i) => [0, 1, 2].map((j) => P.reduce((t, p) => t + (p[i] - c[i]) * (p[j] - c[j]), 0))); for (let k = 0; k < 60; k++) { const w = M.map((r) => r[0] * v[0] + r[1] * v[1] + r[2] * v[2]), l = Math.sqrt(w[0] * w[0] + w[1] * w[1] + w[2] * w[2]) || 1; v = [same(w[0] / l), same(w[1] / l), same(w[2] / l)]; } if (v[2] < 0) v = [-v[0], -v[1], -v[2]]; }
  for (const d of [v[2] > 0.92 ? ([0, 0, 1] as P3) : v, [0, 0, 1] as P3, [0, 1, 0] as P3, [1, 0, 0] as P3]) {
    const t = P.map((p) => (p[0] - c[0]) * d[0] + (p[1] - c[1]) * d[1] + (p[2] - c[2]) * d[2]); let lo = Infinity, hi = -Infinity; for (const x of t) { lo = Math.min(lo, x); hi = Math.max(hi, x); }
    const w = 2 * h, m = Math.ceil((hi - lo) / w) + 1, area = new Float64Array(m); for (const x of t) area[Math.floor((x - lo) / w)] += (h * h * h) / w;
    let out = 0; P.forEach((p, i) => { const r = Math.sqrt(Math.max(0, (p[0] - c[0]) ** 2 + (p[1] - c[1]) ** 2 + (p[2] - c[2]) ** 2 - t[i] * t[i])), a = Math.sqrt(area[Math.floor((t[i] - lo) / w)] / Math.PI); if (r > 1.42 * a + h) out++; });
    if (out < 0.012 * P.length) return { d, a: [0, 1, 2].map((k) => c[k] + d[k] * lo) as P3, b: [0, 1, 2].map((k) => c[k] + d[k] * hi) as P3 };
  }
  return null;
}
