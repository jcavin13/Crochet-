/**
 * The closed surface of a piece worked in the round, read off its stitch graph: triangles between
 * each round and the one before, a fan at the magic ring, a flat lid over the opening of the last
 * round. For the Stuffed view (physics.md §7.5; viewer only, stuff.ts): the volume inside it is what
 * the stuffing fills. Decided from the graph alone; a piece that does not close gets the reason why.
 */
import type { Graph } from '../graph';
import { countsAsStitch, isMagicRing, roundNodeIds, type Network } from './network';

/** An opening of at most this many stitches is drawn shut with the yarn end (the amigurumi designer's `endMax`). */
export const GATHER_MAX = 8;

export interface ClosedSurface {
  /** Triangles over the network's particles, all turned one way: outward where the right side of round 1 is outside. */
  tri: Int32Array;
  /**
   * Openings closed by a flat lid: a fan from the opening's edge (particles, in order) to the mean of its
   * points. `turn` +1: the lid's triangles are (edge k, edge k+1, middle), −1: (edge k+1, edge k, middle).
   */
  lids: { rim: number[]; turn: 1 | -1 }[];
  /** The stitches of each round that make the surface, all in round 1's direction. */
  rounds: number[][];
  /** Per round: worked on from the round before in a spiral, without a join. */
  spiral: boolean[];
  /** The last round: `gathered` shut with the yarn end, or `sewn` (left open, and closed as if sewn onto something flat). */
  end: 'gathered' | 'sewn';
}

/**
 * Why a piece has no closed surface: worked in rows; begun on a wide ring or along one side of a chain;
 * chain spaces or loops in the fabric; the last round left open (`stitches` round); or its stitches do
 * not go once round the round below in order (short rows, stitches worked further down).
 */
export type OpenReason = 'rows' | 'start' | 'lace' | 'open' | 'order';
export type SurfaceResult = { ok: true; surface: ClosedSurface } | { ok: false; reason: OpenReason; stitches?: number };

/** The stitches of round r that carry the fabric, in working order (turning chains and joins left out). */
const cycleOf = (g: Graph, r: number): number[] => roundNodeIds(g, r).filter((i) => countsAsStitch(g.nodes[i]));

/**
 * Triangles between an inner closed round `p` and the next one `o`, `legs[k]` the places in `p` that
 * stitch k is worked into. Null when the stitches do not go once round the inner round in order.
 */
export function strip(p: number[], o: number[], legs: number[][]): number[] | null {
  const m = p.length, n = o.length, T: number[] = [];
  const lo = legs.map((l) => l[0]), hi = legs.map((l) => l[l.length - 1]);
  const at = (j: number) => p[((j % m) + m) % m];
  // unwrapped: every stitch at or after the one before
  let end = lo[0] + ((hi[0] - lo[0] + m) % m);
  const A = [lo[0]], B = [end];
  for (let k = 1; k < n; k++) {
    const a = end + ((((lo[k] - end) % m) + m) % m);
    end = a + ((hi[k] - lo[k] + m) % m);
    A.push(a); B.push(end);
  }
  if (end > lo[0] + m) return null;
  A.push(lo[0] + m);
  for (let k = 0; k < n; k++) {
    const a = o[k], b = o[(k + 1) % n];
    for (let j = A[k]; j < B[k]; j++) T.push(at(j + 1), at(j), a);
    T.push(a, b, at(B[k]));
    for (let j = B[k]; j < A[k + 1]; j++) T.push(at(j + 1), at(j), b);
  }
  return T;
}

/**
 * The opening a foundation chain worked round both sides leaves: its chains out along one side and back along the
 * other, so the end chains come once and those between twice; read the way round 1 runs, so that its right side is
 * outside like a disc's. Null when round 1 is not worked into such a chain.
 */
function foundationSlit(g: Graph, from: number, to: number): number[] | null {
  const ch = roundNodeIds(g, from);
  if (to <= from || ch.length < 3 || ch.some((i) => g.nodes[i].type !== 'ch') || g.rounds[from + 1].kind !== 'round') return null;
  let lo = Infinity, hi = -1, other = false;
  const side: number[] = [];
  for (const i of cycleOf(g, from + 1)) for (const a of g.nodes[i].into) {
    if (!('node' in a) || a.node < ch[0] || a.node > ch[ch.length - 1]) return null;
    lo = Math.min(lo, a.node); hi = Math.max(hi, a.node);
    if (a.part === 'base') other = true; else side.push(a.node);
  }
  if (!other || hi - lo < 1 || !side.length) return null;
  const out = Array.from({ length: hi - lo + 1 }, (_, k) => lo + k);
  if (side[0] > side[side.length - 1]) out.reverse();
  return [...out, ...out.slice(1, -1).reverse()];
}

export interface SurfaceOptions {
  /** close an open last round with a lid, as if it were sewn onto something flat */
  sewn?: boolean;
  /** the rounds of one piece of a project (default: all) */
  from?: number;
  to?: number;
}

/** The closed surface of a piece, or why it has none. */
export function closedSurface(net: Network, o: SurfaceOptions = {}): SurfaceResult {
  const g = net.graph, from = o.from ?? 0, to = o.to ?? g.rounds.length - 1;
  const no = (reason: OpenReason, stitches?: number): SurfaceResult => ({ ok: false, reason, stitches });
  const mine = (r: number) => r >= from && r <= to;
  if (to < from || g.rounds.some((r, k) => mine(k) && r.kind === 'row')) return no('rows');
  const ring = g.spaces.find((s) => s.kind === 'ring' && mine(s.round));
  const slit = ring ? null : foundationSlit(g, from, to);
  if (!slit && (!ring || g.rounds[from].kind !== 'round')) return no('start');
  if (g.spaces.some((s) => s.kind === 'chsp' && mine(s.round))) return no('lace');
  const T: number[] = [], lids: ClosedSurface['lids'] = [], rounds: number[][] = [], spiral: boolean[] = [];
  // the centre: the particle of a magic ring, or a small ring of chains
  const pole = ring && isMagicRing(g, ring.id) ? net.spaceParticle.get(ring.id) : undefined;
  let inner: number[] | null = slit, before = -1;
  if (ring && pole === undefined) {
    inner = ring.chains.slice();
    if (inner.length < 3 || inner.length > GATHER_MAX) return no('start', inner.length);
    lids.push({ rim: inner, turn: 1 });
  }
  for (let r = slit ? from + 1 : from; r <= to; r++) {
    let o1 = cycleOf(g, r);
    if (!o1.length) { if (roundNodeIds(g, r).length) return no('lace'); continue; }
    if (o1.length < 3) return no('order');
    spiral.push(before >= 0 && o1[0] === before + 1);
    before = o1[o1.length - 1];
    if (!inner) {
      if (o1.some((i) => !net.anchors[i].length || net.anchors[i].some((a) => a !== pole))) return no('order');
      o1.forEach((i, k) => T.push(i, o1[(k + 1) % o1.length], pole!));
    } else {
      const chain = inner === slit ? slit : null, m = inner.length;
      // on a foundation chain, a stitch's place depends on the side of the chain it is worked into
      const place = new Map((chain ? chain.slice(0, m / 2 + 1) : inner).map((i, k) => [i, k] as const));
      let legs: number[][] = [];
      for (const i of o1) {
        const l = net.anchors[i].map((a) => place.get(a)).filter((a) => a !== undefined);
        if (!l.length || l.length < net.anchors[i].length) return no('order');
        const into = g.nodes[i].into[0];
        if (chain && into && 'node' in into && into.part === 'base') l.forEach((k, q) => { l[q] = (m - k) % m; });
        legs.push(l);
      }
      // a turned round runs the other way: read it backwards
      let fwd = 0;
      for (let k = 1; k < legs.length; k++) { const d = (((legs[k][0] - legs[k - 1][0]) % m) + m) % m; if (d) fwd += 2 * d <= m ? 1 : -1; }
      if (fwd < 0) { o1 = o1.slice().reverse(); legs = legs.map((l) => l.slice().reverse()).reverse(); }
      const s = strip(inner, o1, legs);
      if (!s) return no('order');
      for (const t of s) T.push(t);
    }
    rounds.push(o1);
    inner = o1;
  }
  const last = rounds[rounds.length - 1];
  if (rounds.length < 2) return no('open', last?.length);
  const gathered = last.length <= GATHER_MAX;
  if (!gathered && !o.sewn) return no('open', last.length);
  lids.push({ rim: last, turn: -1 });
  const surface: ClosedSurface = { tri: Int32Array.from(T), lids, rounds, spiral, end: gathered ? 'gathered' : 'sewn' };
  return isClosed(surface) ? { ok: true, surface } : no('order');
}

/** All triangles, the lids' included: the middle of lid k is numbered −1 − k. */
export function allTriangles(s: ClosedSurface): number[] {
  const T = Array.from(s.tri);
  s.lids.forEach(({ rim, turn }, k) => rim.forEach((a, q) => {
    const b = rim[(q + 1) % rim.length];
    if (turn > 0) T.push(a, b, -1 - k); else T.push(b, a, -1 - k);
  }));
  return T;
}

/** Every edge is met once in each direction (no hole, one consistent turn), and the surface is one ball: V − E + F = 2. */
export function isClosed(s: ClosedSurface): boolean {
  const T = allTriangles(s), seen = new Set<string>(), corners = new Set<number>();
  for (let t = 0; t < T.length; t += 3) for (let k = 0; k < 3; k++) {
    const a = T[t + k], b = T[t + ((k + 1) % 3)], e = `${a}>${b}`;
    if (a === b || seen.has(e)) return false;
    seen.add(e); corners.add(a);
  }
  for (const e of seen) { const [a, b] = e.split('>'); if (!seen.has(`${b}>${a}`)) return false; }
  return corners.size - seen.size / 2 + T.length / 3 === 2;
}

/**
 * Volume inside the surface, V = 1/6 Σ a·(b × c) (the middle of a lid is the mean of its edge), with its
 * gradient added to `dV` (flat [3n]). Positive when the triangles turn outward.
 */
export function volume(s: ClosedSurface, x: ArrayLike<number>, dV?: Float64Array): number {
  const { tri, lids } = s;
  // measured from one corner of the surface, so the terms stay small wherever the piece lies (the volume
  // of a closed surface, and its gradient, do not depend on the point)
  const o = 3 * tri[0], ox = x[o], oy = x[o + 1], oz = x[o + 2];
  let V = 0;
  for (let t = 0; t < tri.length; t += 3) {
    const a = 3 * tri[t], b = 3 * tri[t + 1], c = 3 * tri[t + 2];
    const ax = x[a] - ox, ay = x[a + 1] - oy, az = x[a + 2] - oz;
    const bx = x[b] - ox, by = x[b + 1] - oy, bz = x[b + 2] - oz;
    const cx = x[c] - ox, cy = x[c + 1] - oy, cz = x[c + 2] - oz;
    const ux = by * cz - bz * cy, uy = bz * cx - bx * cz, uz = bx * cy - by * cx;
    V += ax * ux + ay * uy + az * uz;
    if (!dV) continue;
    dV[a] += ux / 6; dV[a + 1] += uy / 6; dV[a + 2] += uz / 6;
    dV[b] += (cy * az - cz * ay) / 6; dV[b + 1] += (cz * ax - cx * az) / 6; dV[b + 2] += (cx * ay - cy * ax) / 6;
    dV[c] += (ay * bz - az * by) / 6; dV[c + 1] += (az * bx - ax * bz) / 6; dV[c + 2] += (ax * by - ay * bx) / 6;
  }
  for (const { rim, turn } of lids) {
    const n = rim.length;
    let mx = 0, my = 0, mz = 0, gx = 0, gy = 0, gz = 0;
    for (const p of rim) { mx += x[3 * p] - ox; my += x[3 * p + 1] - oy; mz += x[3 * p + 2] - oz; }
    mx /= n; my /= n; mz /= n;
    for (let k = 0; k < n; k++) {
      const a = 3 * rim[turn > 0 ? k : (k + 1) % n], b = 3 * rim[turn > 0 ? (k + 1) % n : k];
      const ax = x[a] - ox, ay = x[a + 1] - oy, az = x[a + 2] - oz;
      const bx = x[b] - ox, by = x[b + 1] - oy, bz = x[b + 2] - oz;
      const ux = ay * bz - az * by, uy = az * bx - ax * bz, uz = ax * by - ay * bx;
      V += mx * ux + my * uy + mz * uz;
      if (!dV) continue;
      gx += ux; gy += uy; gz += uz;
      dV[a] += (by * mz - bz * my) / 6; dV[a + 1] += (bz * mx - bx * mz) / 6; dV[a + 2] += (bx * my - by * mx) / 6;
      dV[b] += (my * az - mz * ay) / 6; dV[b + 1] += (mz * ax - mx * az) / 6; dV[b + 2] += (mx * ay - my * ax) / 6;
    }
    if (dV) for (const p of rim) { dV[3 * p] += gx / (6 * n); dV[3 * p + 1] += gy / (6 * n); dV[3 * p + 2] += gz / (6 * n); }
  }
  return V / 6;
}

/**
 * Direction of the axis: the sum of the rounds' area vectors, pointing the way the work climbs. A round of a
 * spiral ends one row higher than it began, which would tip its plane (a 12-stitch arm by 9°), so its stitches
 * are read as far down towards the round below as the spiral has climbed by then.
 */
export function axisOf(s: ClosedSurface, X: ArrayLike<number>): [number, number, number] {
  const n: [number, number, number] = [0, 0, 0];
  const mid = (ids: number[]) => [0, 1, 2].map((d) => ids.reduce((t, i) => t + X[3 * i + d], 0) / ids.length);
  s.rounds.forEach((ids, r) => {
    const low = s.spiral[r] ? s.rounds[r - 1] : null, N = ids.length;
    const P = ids.map((p, k) => [0, 1, 2].map((d) => (low ? (1 - k / N) * X[3 * p + d] + (k / N) * X[3 * low[Math.floor((k * low.length) / N)] + d] : X[3 * p + d])));
    P.forEach((u, k) => {
      const v = P[(k + 1) % N];
      n[0] += u[1] * v[2] - u[2] * v[1]; n[1] += u[2] * v[0] - u[0] * v[2]; n[2] += u[0] * v[1] - u[1] * v[0];
    });
  });
  const a = mid(s.rounds[0]), b = mid(s.rounds[s.rounds.length - 1]);
  const up = n[0] * (b[0] - a[0]) + n[1] * (b[1] - a[1]) + n[2] * (b[2] - a[2]);
  const l = Math.sqrt(n[0] * n[0] + n[1] * n[1] + n[2] * n[2]) || 1, sg = up < 0 ? -1 : 1;
  return [(sg * n[0]) / l, (sg * n[1]) / l, (sg * n[2]) / l];
}

/** How many pairs of triangles with no common corner pass through each other (0: the fabric does not cut itself). */
export function selfCrossings(s: ClosedSurface, X: ArrayLike<number>): number {
  const T = allTriangles(s), n = T.length / 3;
  const mids = s.lids.map(({ rim }) => [0, 1, 2].map((d) => rim.reduce((t, i) => t + X[3 * i + d], 0) / rim.length));
  const P = new Float64Array(9 * n), lo = new Float64Array(3 * n).fill(Infinity), hi = new Float64Array(3 * n).fill(-Infinity);
  for (let t = 0; t < n; t++) for (let k = 0; k < 3; k++) for (let d = 0; d < 3; d++) {
    const i = T[3 * t + k], v = i < 0 ? mids[-1 - i][d] : X[3 * i + d];
    P[9 * t + 3 * k + d] = v; lo[3 * t + d] = Math.min(lo[3 * t + d], v); hi[3 * t + d] = Math.max(hi[3 * t + d], v);
  }
  const order = Array.from({ length: n }, (_, t) => t).sort((a, b) => lo[3 * a + 2] - lo[3 * b + 2]);
  // does the edge k of triangle a pass through triangle b?
  const cuts = (a: number, k: number, b: number) => {
    const p = 9 * a + 3 * k, q = 9 * a + 3 * ((k + 1) % 3), o = 9 * b;
    const e1x = P[o + 3] - P[o], e1y = P[o + 4] - P[o + 1], e1z = P[o + 5] - P[o + 2], e2x = P[o + 6] - P[o], e2y = P[o + 7] - P[o + 1], e2z = P[o + 8] - P[o + 2];
    const nx = e1y * e2z - e1z * e2y, ny = e1z * e2x - e1x * e2z, nz = e1x * e2y - e1y * e2x;
    const h = (r: number) => nx * (P[r] - P[o]) + ny * (P[r + 1] - P[o + 1]) + nz * (P[r + 2] - P[o + 2]);
    const hp = h(p), hq = h(q);
    if (hp * hq >= 0) return false;
    const w = hp / (hp - hq), x = P[p] + w * (P[q] - P[p]), y = P[p + 1] + w * (P[q + 1] - P[p + 1]), z = P[p + 2] + w * (P[q + 2] - P[p + 2]);
    for (let j = 0; j < 3; j++) {
      const u = o + 3 * j, v = o + 3 * ((j + 1) % 3);
      const ex = P[v] - P[u], ey = P[v + 1] - P[u + 1], ez = P[v + 2] - P[u + 2], fx = x - P[u], fy = y - P[u + 1], fz = z - P[u + 2];
      if (nx * (ey * fz - ez * fy) + ny * (ez * fx - ex * fz) + nz * (ex * fy - ey * fx) < 0) return false;
    }
    return true;
  };
  let found = 0;
  for (let i = 0; i < n; i++) {
    const a = order[i];
    for (let j = i + 1; j < n && lo[3 * order[j] + 2] <= hi[3 * a + 2]; j++) {
      const b = order[j];
      if (lo[3 * b] > hi[3 * a] || hi[3 * b] < lo[3 * a] || lo[3 * b + 1] > hi[3 * a + 1] || hi[3 * b + 1] < lo[3 * a + 1]) continue;
      let joined = false;
      for (let k = 0; k < 9 && !joined; k++) joined = T[3 * a + ((k / 3) | 0)] === T[3 * b + (k % 3)];
      if (joined) continue;
      if (cuts(a, 0, b) || cuts(a, 1, b) || cuts(a, 2, b) || cuts(b, 0, a) || cuts(b, 1, a) || cuts(b, 2, a)) found++;
    }
  }
  return found;
}
