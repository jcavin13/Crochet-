/**
 * Finished pieces sewn together into one stuffed animal or toy, for the Stuffed view (physics.md §7.7; viewer only). Read off
 * `graph.sewing` alone (spec/project.md 3): what is sewn to what, over which rounds, centred on which stitch.
 *
 * Every piece is first shaped by itself. A stuffed one is filled as in stuff.ts, its open end closed by a flat lid. One
 * that is sewn on flat is pressed flat, both layers of it, each stitch as far from the first ring as it was worked. One laid
 * flat keeps its rounds as circles. Pieces of one definition are shaped once.
 *
 * Then each is set on its place, the piece it is sewn to first. Its open edge lies on the other piece's surface, stitch by
 * stitch, and what that takes fades out along the part. It leaves the surface square, as a sewn tube does, and turns towards
 * the way it points in a bend near the seam: as far as it points, or until it rests on the piece it is sewn to. A flat part
 * that points down hangs over what is below it.
 *
 * ASSUMED, not calculated: the bend near the seam, that a part keeps its own shape while it is sewn on, and the thickness
 * of a pressed part. No weight, and the sewing does not pull the two surfaces in.
 */
import type { SewnDetail, SewnPart, Facing, Spot, Way } from '../graph/types';
import type { SimConfig } from '../params';
import { ringsOf, roundStitches } from '../project/sewing';
import { axisOf, closedSurface, volume, type ClosedSurface } from './closedSurface';
import { npMean } from './detmath';
import type { Network } from './network';
import { puff } from './puff';
import { outlineDistance, type Outline } from './skirt';
import type { StuffJob, StuffOptions, StuffReport } from './stuff';

type V = [number, number, number];
const TAU = 2 * Math.PI;
const add = (a: V, b: V, k = 1): V => [a[0] + k * b[0], a[1] + k * b[1], a[2] + k * b[2]];
const sub = (a: V, b: V): V => add(a, b, -1);
const dot = (a: V, b: V) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: V, b: V): V => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const len = (a: V) => Math.sqrt(dot(a, a));
const unit = (a: V): V => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const mean = (P: V[]): V => [0, 1, 2].map((d) => npMean(P.map((p) => p[d]))) as V;
/** a without its part along the unit vector n */
const across = (a: V, n: V): V => add(a, n, -dot(a, n));
const at = (X: ArrayLike<number>, i: number): V => [X[3 * i], X[3 * i + 1], X[3 * i + 2]];

/** The object stands on the ground z = 0 and is seen from the front, from −y; its own left side is at +x. */
const FACE: Record<Facing, V> = { front: [0, -1, 0], back: [0, 1, 0], top: [0, 0, 1], bottom: [0, 0, -1] };
/** Half the thickness of a pressed part, and how far a seam stands off the surface, in stitch widths. */
const HALF_THICK = 0.3, LIFT = 0.3;

/** What the view draws on the finished object: eyes as beads, embroidery as yarn. */
export interface ShownDetail { what: string; kind: SewnDetail['kind']; mm?: number; stitched?: boolean; color?: string; /** eyes: one point per line; else the line on the surface */ lines: { at: V; out: V }[][] }
export interface ToyReport {
  details: ShownDetail[];
  /** deepest that a stitch of one piece lies inside another, away from the seams (mm), and the pieces concerned */
  buried: { mm: number; name: string; into: string }[];
  /** parts that rest on the piece they are sewn to before they point where the pattern says */
  resting: string[];
  depth: number;
}

/** A piece shaped by itself. z runs from Rnd 1 to the last round, the first stitch of the last round lies along +x. */
interface Shape {
  kind: 'stuffed' | 'flat' | 'laid';
  X: Float64Array;
  surface: ClosedSurface | null;
  /** middle radius and height of every round */
  R: number[]; Z: number[];
  /** the last round */
  rim: number[]; rimR: number;
  w: number; h: number;
}
interface Placed { id: number; shape: Shape; X: Float64Array; /** per triangle its three corners; every stuffed or flat piece */ T: Float64Array; nT: number; /** a piece that is still straight: its axis and outline */ straight: { o: V; a: V; line: Outline } | null }

/** The own shape of a filled piece, turned so that z climbs from Rnd 1. */
function upright(X: Float64Array, s: ClosedSurface, net: Network): Shape {
  const a = axisOf(s, X), P = s.rounds.map((ids) => ids.map((i) => at(X, i))), mid = P.map(mean), o = mean(mid);
  const rim = s.rounds[s.rounds.length - 1], e1 = unit(across(sub(at(X, rim[0]), mid[mid.length - 1]), a)), e2 = cross(a, e1), z0 = dot(sub(mid[0], o), a);
  const n = X.length / 3, Y = new Float64Array(X.length), R: number[] = [], Z: number[] = [];
  for (let i = 0; i < n; i++) { const v = sub(at(X, i), o); Y[3 * i] = dot(v, e1); Y[3 * i + 1] = dot(v, e2); Y[3 * i + 2] = dot(v, a) - z0; }
  s.rounds.forEach((ids) => { R.push(npMean(ids.map((i) => Math.hypot(Y[3 * i], Y[3 * i + 1])))); Z.push(npMean(ids.map((i) => Y[3 * i + 2]))); });
  return { kind: 'stuffed', X: Y, surface: s, R, Z, rim, rimR: R[R.length - 1], w: npMean(Array.from(net.width)), h: npMean(rim.map((i) => net.height[i])) };
}

/**
 * A bent part that is sewn on by its open edge: z runs across the edge, whose middle is the origin of x and y, for it is the edge
 * that lies on the other piece, not the middle of the part.
 */
function byItsEdge(S: Shape): Shape {
  const P = S.rim.map((i) => at(S.X, i)), c = mean(P);
  let a: V = [0, 0, 0];
  P.forEach((p, k) => { a = add(a, cross(sub(p, c), sub(P[(k + 1) % P.length], c))); });
  a = unit(a);
  if (dot(sub(c, mean(S.surface!.rounds[Math.max(0, S.surface!.rounds.length - 4)].map((i) => at(S.X, i)))), a) < 0) a = [-a[0], -a[1], -a[2]];
  const e1 = unit(across(sub(P[0], c), a)), e2 = cross(a, e1), top = S.Z[S.Z.length - 1], Y = new Float64Array(S.X.length);
  for (let i = 0; i < Y.length / 3; i++) { const v = sub(at(S.X, i), c); Y[3 * i] = dot(v, e1); Y[3 * i + 1] = dot(v, e2); Y[3 * i + 2] = dot(v, a) + top; }
  return { ...S, X: Y, rimR: npMean(S.rim.map((i) => Math.hypot(Y[3 * i], Y[3 * i + 1]))) };
}

/** How far along the fabric the stitches of every round lie from the first ring. */
const reach = (net: Network, rounds: number[][]) => { let s = 0; return rounds.map((ids) => (s += npMean(ids.map((i) => net.height[i])))); };

/**
 * A piece pressed flat, both layers: x across, y up from the edge to the first ring, z towards the front. A flat sheet folded
 * at both sides, so a stitch lies as far from the first ring as it was worked, and each round is an arc round it, half in front
 * and half behind. The start of the rounds lies in the middle of the back.
 */
function pressed(net: Network, params: Network['params'], surface: ClosedSurface): Shape {
  const g = net.graph, n = net.nParticles, X = new Float64Array(3 * n), S = reach(net, surface.rounds), rings = ringsOf(g, { firstRound: 0, lastRound: g.rounds.length - 1 }, params);
  const w = npMean(Array.from(net.width)), base = S[S.length - 1], t = HALF_THICK * w;
  // turned so that the first stitch of the widest round lies behind; each round lies over the one below
  let wide = 0;
  rings.forEach((q, k) => { if (q.count > rings[wide].count) wide = k; });
  const turn = rings[wide].turn - Math.PI / rings[wide].count;
  for (let i = 0; i < n; i++) X[3 * i + 1] = base;
  surface.rounds.forEach((ids, r) => {
    const W = ids.reduce((q, i) => q + net.width[i], 0), open = Math.min(0.55 * Math.PI, W / 4 / S[r]);
    ids.forEach((i, k) => {
      let p = (rings[r].turn - turn) / TAU + k / ids.length;
      p -= Math.floor(p);
      // from the middle of the back over one edge to the front, and back over the other
      const front = p >= 0.25 && p < 0.75, u = front ? 4 * (p - 0.5) : 4 * (p < 0.25 ? -p : 1 - p), edge = Math.min(1, ((1 - Math.abs(u)) * W) / 4 / (0.6 * w));
      const a = u * open;
      X[3 * i] = S[r] * Math.sin(a); X[3 * i + 1] = base - S[r] * Math.cos(a); X[3 * i + 2] = (front ? t : -t) * edge;
    });
  });
  const rim = surface.rounds[surface.rounds.length - 1];
  return { kind: 'flat', X, surface, R: [], Z: S, rim, rimR: (rim.reduce((q, i) => q + net.width[i], 0)) / 4, w, h: npMean(rim.map((i) => net.height[i])) };
}

/** A piece laid flat: circles round the first ring in the plane z = 0, seen from its right side. */
function disc(net: Network, params: Network['params'], rounds: number[][]): Shape {
  const g = net.graph, X = new Float64Array(3 * net.nParticles), S = reach(net, rounds), rings = ringsOf(g, { firstRound: 0, lastRound: g.rounds.length - 1 }, params);
  rounds.forEach((ids, r) => ids.forEach((i, k) => { const a = rings[r].turn + (TAU * k) / ids.length; X[3 * i] = S[r] * Math.cos(a); X[3 * i + 1] = S[r] * Math.sin(a); }));
  const rim = rounds[rounds.length - 1];
  return { kind: 'laid', X, surface: null, R: S, Z: S.map(() => 0), rim, rimR: S[S.length - 1], w: npMean(Array.from(net.width)), h: npMean(rim.map((i) => net.height[i])) };
}

/* ------------------------------------------------------------------ surfaces */

function triangles(s: ClosedSurface, X: Float64Array): Float64Array {
  const out: number[] = [], put = (a: V, b: V, c: V) => { out.push(...a, ...b, ...c); };
  for (let t = 0; t < s.tri.length; t += 3) put(at(X, s.tri[t]), at(X, s.tri[t + 1]), at(X, s.tri[t + 2]));
  for (const { rim, turn } of s.lids) { const m = mean(rim.map((i) => at(X, i))); rim.forEach((i, k) => { const a = at(X, i), b = at(X, rim[(k + 1) % rim.length]); if (turn > 0) put(a, b, m); else put(b, a, m); }); }
  const T = Float64Array.from(out);
  // outward: the volume of a surface turned outward is positive
  if (volume(s, X) < 0) for (let t = 0; t < T.length; t += 9) for (let d = 0; d < 3; d++) { const q = T[t + 3 + d]; T[t + 3 + d] = T[t + 6 + d]; T[t + 6 + d] = q; }
  return T;
}

/** Along the line p + t·d (|d| 1): the places where it leaves the surface outwards (`out`), or every crossing. */
function hits(T: Float64Array, p: V, d: V, out: boolean): number[] {
  const found: number[] = [];
  for (let t = 0; t < T.length; t += 9) {
    const ux = T[t + 3] - T[t], uy = T[t + 4] - T[t + 1], uz = T[t + 5] - T[t + 2], vx = T[t + 6] - T[t], vy = T[t + 7] - T[t + 1], vz = T[t + 8] - T[t + 2];
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx, nd = nx * d[0] + ny * d[1] + nz * d[2];
    if (Math.abs(nd) < 1e-9 || (out && nd <= 0)) continue;
    const ax = T[t] - p[0], ay = T[t + 1] - p[1], az = T[t + 2] - p[2], k = (nx * ax + ny * ay + nz * az) / nd;
    // the point in the triangle, by its two edges
    const qx = k * d[0] - ax, qy = k * d[1] - ay, qz = k * d[2] - az, uu = ux * ux + uy * uy + uz * uz, uv = ux * vx + uy * vy + uz * vz, vv = vx * vx + vy * vy + vz * vz;
    const qu = qx * ux + qy * uy + qz * uz, qv = qx * vx + qy * vy + qz * vz, D = uu * vv - uv * uv, a = (vv * qu - uv * qv) / D, b = (uu * qv - uv * qu) / D;
    if (a >= -1e-6 && b >= -1e-6 && a + b <= 1 + 1e-6) found.push(k);
  }
  return found;
}
/** The surface nearest to p along ±n, facing n; null where there is none. */
function land(Q: Placed, p: V, n: V): number | null {
  let best: number | null = null;
  for (const t of hits(Q.T, p, n, true)) if (best === null || Math.abs(t) < Math.abs(best)) best = t;
  return best;
}
const faceOf = (T: Float64Array, t: number): V => cross([T[t + 3] - T[t], T[t + 4] - T[t + 1], T[t + 5] - T[t + 2]], [T[t + 6] - T[t], T[t + 7] - T[t + 1], T[t + 8] - T[t + 2]]);
/** The triangle whose middle lies nearest to p. */
function nearest(T: Float64Array, p: V): number {
  let best = Infinity, at = 0;
  for (let t = 0; t < T.length; t += 9) {
    const q = ((T[t] + T[t + 3] + T[t + 6]) / 3 - p[0]) ** 2 + ((T[t + 1] + T[t + 4] + T[t + 7]) / 3 - p[1]) ** 2 + ((T[t + 2] + T[t + 5] + T[t + 8]) / 3 - p[2]) ** 2;
    if (q < best) { best = q; at = t; }
  }
  return at;
}
/** Which way the surface faces round p: the triangles within `r`, each by its area. */
function facing(Q: Placed, p: V, r: number): V {
  // of a pressed part, the layer nearest to p
  const layer = Q.shape.kind === 'flat' ? faceOf(Q.T, nearest(Q.T, p)) : null;
  const T = Q.T, near = (R: number): V => {
    let n: V = [0, 0, 0];
    for (let t = 0; t < T.length; t += 9) {
      if (layer && dot(faceOf(T, t), layer) <= 0) continue;
      const x = (T[t] + T[t + 3] + T[t + 6]) / 3 - p[0], y = (T[t + 1] + T[t + 4] + T[t + 7]) / 3 - p[1], z = (T[t + 2] + T[t + 5] + T[t + 8]) / 3 - p[2];
      const q = 1 - (x * x + y * y + z * z) / (R * R);
      if (q > 0) n = add(n, faceOf(T, t), q);
    }
    return n;
  };
  for (let R = r; ; R *= 1.6) { const n = near(R); if (len(n) > 1e-6 || R > 1000) return unit(n); }
}
/** Signed distance to a stuffed piece, outside positive: to its outline, or to the nearest triangle of one that is bent. */
function clear(Q: Placed, p: V): number {
  if (Q.shape.kind !== 'stuffed') return Infinity;
  if (!Q.straight) { const t = nearest(Q.T, p), n = unit(faceOf(Q.T, t)); return dot(sub(p, mean([0, 3, 6].map((k): V => [Q.T[t + k], Q.T[t + k + 1], Q.T[t + k + 2]]))), n); }
  const { o, a, line } = Q.straight, v = sub(p, o), z = dot(v, a);
  return outlineDistance(line, len(add(v, a, -z)), z).d;
}

/* ------------------------------------------------------------------ placing */

/** The way a part points; `out`: level, away from the piece where that faces n. */
function wayOf(ways: Way[] | undefined, n: V): V | null {
  if (!ways?.length) return null;
  const o: V = [n[0], n[1], 0], D: Record<Way, V> = { up: [0, 0, 1], down: [0, 0, -1], forwards: [0, -1, 0], backwards: [0, 1, 0], out: len(o) > 0.05 ? unit(o) : [0, 0, 0] };
  return unit(ways.reduce<V>((s, w) => add(s, D[w]), [0, 0, 0]));
}

interface Frame { o: V; n: V; q: V; k: V }
/** A middle line that leaves o along n and turns towards q by `bend` in all, over the length `over`: its point and direction at t. */
function middle(f: Frame, bend: number, over: number, t: number): { p: V; d: V; q: V } {
  const N = 24, T = Math.max(1e-6, over), ang = (x: number) => { const u = Math.max(0, Math.min(1, x / T)); return bend * u * u * (3 - 2 * u); };
  let a = 0, b = 0;
  const end = Math.max(0, Math.min(t, T));
  for (let i = 0; i < N; i++) { const u = ang(((i + 0.5) * end) / N); a += (Math.cos(u) * end) / N; b += (Math.sin(u) * end) / N; }
  const e = ang(t), rest = t - end;
  a += Math.cos(e) * rest; b += Math.sin(e) * rest;
  return { p: add(add(f.o, f.n, a), f.q, b), d: add([f.n[0] * Math.cos(e), f.n[1] * Math.cos(e), f.n[2] * Math.cos(e)], f.q, Math.sin(e)), q: add([f.q[0] * Math.cos(e), f.q[1] * Math.cos(e), f.q[2] * Math.cos(e)], f.n, -Math.sin(e)) };
}
const angleTo = (n: V, way: V | null): { bend: number; q: V } => {
  if (way) { const q = across(way, n); if (len(q) > 1e-3) return { bend: Math.acos(Math.max(-1, Math.min(1, dot(way, n)))), q: unit(q) }; }
  return { bend: 0, q: unit(across(Math.abs(n[2]) < 0.9 ? [0, 0, 1] : [0, -1, 0], n)) };
};
/** v turned by the bend of a middle line: what lies along n goes along d. */
const turned = (f: Frame, bend: number, v: V): V => {
  const a = dot(v, f.n), b = dot(v, f.q), k = dot(v, f.k), c = Math.cos(bend), s = Math.sin(bend);
  return add(add([f.n[0] * (a * c - b * s), f.n[1] * (a * c - b * s), f.n[2] * (a * c - b * s)], f.q, a * s + b * c), f.k, k);
};
/** How much of what lands the edge is left at t along the part. */
const fade = (t: number, over: number) => { const u = Math.max(0, 1 - Math.max(0, t) / over); return u * u; };

const placedSpot = (net: Network, Q: Placed, first: number, s: Spot): V => {
  const ids = roundStitches(net.project!.nets[Q.id]!.net.graph, s.round - first), n = ids.length, a = Math.floor(s.st), b = Math.ceil(s.st);
  return mean([at(Q.X, ids[(a - 1 + n) % n]), at(Q.X, ids[(b - 1 + n) % n])]);
};

/** Turns the part round its own axis: `spot`'s side towards `side`, else the first stitch down and to the back. */
function twist(net: Network, p: SewnPart, S: Shape, first: number, f: Frame, bend: number): { x: V; y: V } {
  // the part's own z runs towards its edge, so along −n
  let a = 0, want: V = [0, 0.6, -1];
  if (p.turn) {
    const ids = roundStitches(net.project!.nets[p.piece]!.net.graph, p.turn.spot.round - first), n = ids.length;
    const v = mean([at(S.X, ids[(Math.floor(p.turn.spot.st) - 1 + n) % n]), at(S.X, ids[(Math.ceil(p.turn.spot.st) - 1 + n) % n])]);
    a = Math.atan2(v[1], v[0]); want = FACE[p.turn.side];
  }
  let u = across(turned(f, -bend, want), f.n);
  if (len(u) < 1e-3) u = across([0, 0, 1], f.n);
  if (len(u) < 1e-3) u = [1, 0, 0];
  // the direction of angle a lies along u; angles run from x to y, and x × y = −n
  const e = unit(u), g = cross([-f.n[0], -f.n[1], -f.n[2]], e), c = Math.cos(a), s = Math.sin(a);
  return { x: add([e[0] * c, e[1] * c, e[2] * c], g, -s), y: add([e[0] * s, e[1] * s, e[2] * s], g, c) };
}

/** A stuffed part whose open edge lies on the surface as a ring. */
function placeOpen(net: Network, p: SewnPart, S: Shape, Q: Placed, first: number, firstOf: number, /** a long part leans at its seam only, and keeps its own form beyond it (`StuffOptions.asWorked`) */ atSeam = false): { X: Float64Array; bent: boolean; resting: boolean } {
  const c = placedSpot(net, Q, firstOf, p.at!), n = facing(Q, c, Math.max(S.rimR * 1.2, 2 * S.w)), way = wayOf(p.ways, n), { bend: ask, q } = angleTo(n, way);
  const f: Frame = { o: c, n, q, k: cross(n, q) }, top = S.Z[S.Z.length - 1], long = top + 0.5 * S.w;
  const over = (b: number) => Math.min(0.95 * long, Math.max((atSeam ? 1.7 : 2.4) * b * S.rimR, !atSeam && long > 5 * S.rimR ? 0.7 * long : 0));
  const N = S.X.length / 3, X = new Float64Array(S.X.length);
  // where the edge lands, by the angle round it
  const lay = (bend: number) => {
    const { x, y } = twist(net, p, S, first, f, bend);
    const rim = S.rim.map((i) => { const v = at(S.X, i), e = add([x[0] * v[0], x[1] * v[0], x[2] * v[0]], y, v[1]), t = land(Q, add(c, e), n); return { a: Math.atan2(v[1], v[0]), up: top - v[2], d: t }; });
    const known = rim.filter((r) => r.d !== null).map((r) => r.d!), low = known.length ? Math.min(...known) : 0;
    const need = rim.map((r) => ({ a: r.a, d: (r.d ?? low) + LIFT * S.w - r.up })).sort((u, v) => u.a - v.a), all = npMean(need.map((r) => r.d));
    const at2 = (a: number) => {
      const m = need.length;
      let k = need.findIndex((r) => r.a > a); if (k < 0) k = 0;
      const lo = need[(k - 1 + m) % m], hi = need[k], w = (hi.a - lo.a + TAU) % TAU || TAU, u = ((a - lo.a + TAU) % TAU) / w;
      return lo.d + u * (hi.d - lo.d) - all;
    };
    const T = over(bend), F: Frame = { ...f, o: add(c, n, all) }, soft = Math.max(2 * S.rimR, 4 * S.h);
    for (let i = 0; i < N; i++) {
      const v = at(S.X, i), t = top - v[2], e = add([x[0] * v[0], x[1] * v[0], x[2] * v[0]], y, v[1]), m = middle(F, bend, T, t);
      const s = add(add(m.p, m.q, dot(e, f.q)), f.k, dot(e, f.k)), d = Math.hypot(v[0], v[1]) > 1e-6 ? at2(Math.atan2(v[1], v[0])) * fade(t, soft) : 0;
      const z = add(s, m.d, d);
      X[3 * i] = z[0]; X[3 * i + 1] = z[1]; X[3 * i + 2] = z[2];
    }
  };
  // as far as it points, or until it rests on what it is sewn to
  const free = () => { for (let i = 0; i < N; i++) { const t = top - S.X[3 * i + 2]; if (t > Math.max(0.9 * S.rimR, 1.5 * S.h) && clear(Q, at(X, i)) < 0.45 * S.w) return false; } return true; };
  lay(ask);
  let bend = ask, resting = false;
  if (ask > 0 && !free()) {
    let lo = 0, hi = ask;
    for (let k = 0; k < 7; k++) { const m = (lo + hi) / 2; lay(m); if (free()) lo = m; else hi = m; }
    bend = lo; lay(lo); resting = true;
  }
  return { X, bent: bend > 0.05, resting };
}

/** Edge to edge on a round of the other piece: round the same axis. */
function placeRound(net: Network, p: SewnPart, S: Shape, Q: Placed, first: number, firstOf: number): Float64Array {
  const ids = roundStitches(net.project!.nets[p.to]!.net.graph, p.rounds![0] - firstOf), P = ids.map((i) => at(Q.X, i)), c = mean(P);
  let n: V = [0, 0, 0];
  P.forEach((a, k) => { n = add(n, cross(sub(a, c), sub(P[(k + 1) % P.length], c))); });
  // (a round of a spiral ends a row higher than it began, which tips its plane: a straight piece has its axis)
  n = Q.straight ? Q.straight.a : unit(n);
  // away from the middle of the other piece
  if (dot(sub(c, mean(Q.shape.surface!.rounds.flat().map((i) => at(Q.X, i)))), n) < 0) n = [-n[0], -n[1], -n[2]];
  const { q } = angleTo(n, null), f: Frame = { o: c, n, q, k: cross(n, q) }, { x, y } = twist(net, p, S, first, f, 0), top = S.Z[S.Z.length - 1];
  const ring = P.map((a) => { const v = sub(a, c); return { a: Math.atan2(dot(v, y), dot(v, x)), r: Math.hypot(dot(v, x), dot(v, y)), z: dot(v, n) }; }).sort((a, b) => a.a - b.a);
  const X = new Float64Array(S.X.length), soft = Math.max(5 * S.h, 0.8 * S.rimR), gap = 0.55 * S.w, own = S.rim.map((i) => at(S.X, i)).map((v) => ({ a: Math.atan2(v[1], v[0]), r: Math.hypot(v[0], v[1]), z: top - v[2] })).sort((a, b) => a.a - b.a);
  const on = (L: { a: number; r: number; z: number }[], a: number) => { const m = L.length; let k = L.findIndex((r) => r.a > a); if (k < 0) k = 0; const lo = L[(k - 1 + m) % m], hi = L[k], w = (hi.a - lo.a + TAU) % TAU || TAU, u = ((a - lo.a + TAU) % TAU) / w; return { r: lo.r + u * (hi.r - lo.r), z: lo.z + u * (hi.z - lo.z) }; };
  for (let i = 0; i < S.X.length / 3; i++) {
    const v = at(S.X, i), t = top - v[2], r = Math.hypot(v[0], v[1]), a = Math.atan2(v[1], v[0]), to = on(ring, a), my = on(own, a), k = r > 1e-6 ? fade(t, soft) : 0;
    const R = r > 1e-6 ? r * (1 + (k * (to.r - my.r)) / my.r) : 0, z = t + gap + k * (to.z - my.z), s = add(add(add(c, x, R * Math.cos(a)), y, R * Math.sin(a)), n, z);
    X[3 * i] = s[0]; X[3 * i + 1] = s[1]; X[3 * i + 2] = s[2];
  }
  return X;
}

/** A pressed part, its edge along the line between two places. */
function placeFlat(net: Network, p: SewnPart, S: Shape, Q: Placed, firstOf: number): { X: Float64Array; resting: boolean } {
  const A = placedSpot(net, Q, firstOf, p.from!), B = placedSpot(net, Q, firstOf, p.until!), u = unit(sub(B, A)), m = mean([A, B]), r = Math.max(len(sub(B, A)) / 2, 2 * S.w);
  let n = facing(Q, m, r);
  n = unit(across(n, u));
  const t0 = land(Q, m, n) ?? 0, c = add(m, n, t0), way = wayOf(p.ways, n), base = S.rimR * 2;
  // it turns only round its own edge
  const w0 = way ? across(way, u) : null, { bend: ask, q: q0 } = angleTo(n, w0 && len(w0) > 0.05 ? unit(w0) : null), q = unit(across(q0, u)), sign = 1;
  // the side that faces the viewer once it points where it points, or up where it lies level
  const dirAt = (b: number) => add([n[0] * Math.cos(b), n[1] * Math.cos(b), n[2] * Math.cos(b)], q, Math.sin(b));
  const end = dirAt(ask);
  let face = unit(cross(u, end));
  const seen = -face[1] + 0.35 * face[2];
  if (seen < 0) face = [-face[0], -face[1], -face[2]];
  // x to the right as seen from the front: x × y = front
  const xw = unit(cross(end, face)), f: Frame = { o: c, n, q, k: xw };
  const chord = len(sub(B, A)), cup = p.cupped ? cupOf(chord / base) : 0, Rc = cup ? base / cup : Infinity, top = S.Z[S.Z.length - 1];
  // the edge itself is an arc round the first ring: how far each place across lies above its middle
  const arc = (x: number) => { const s = Math.min(1, Math.abs(x) / top); return top * (1 - Math.sqrt(1 - s * s)); };
  const bow = (x: number, y: number) => { const k = cup ? 1 - 0.45 * Math.min(1, y / top) : 0; return cup && k ? { x: (Rc / k) * Math.sin((x * k) / Rc), z: (Rc / k) * (1 - Math.cos((x * k) / Rc)) } : { x, z: 0 }; };
  // the front of the sheet where it leaves the surface
  const front0 = cross(xw, n), L = landing(Q, n, S.rim.map((i) => at(S.X, i)).map((v) => { const b = bow(v[0], 0); return { x: v[0], p: add(add(c, xw, b.x), front0, b.z + v[2]) }; })), { lo, hi, mid } = L;
  // the way up the part, a step at a time: it turns as far as it points, unless what is below holds it out
  const step = 0.4 * S.h, tight = 1 / (1.1 * S.h), steps = Math.ceil((1.25 * top) / step), line: { p: V; b: number }[] = [{ p: add(c, n, mid + LIFT * S.w), b: 0 }];
  const wide = (y: number) => { let v = 0; for (let r2 = 0; r2 < S.surface!.rounds.length; r2++) { const h = top - S.Z[r2]; if (Math.abs(h - y) < S.h) v = Math.max(v, ...S.surface!.rounds[r2].map((i) => Math.abs(S.X[3 * i]))); } return v; };
  let resting = false;
  for (let k = 0; k < steps; k++) {
    const last = line[line.length - 1], y = (k + 1) * step, W = 0.85 * wide(y);
    let b = last.b + sign * Math.min(step * tight, Math.max(-step * tight, ask - last.b));
    if (ask > 0) for (let tries = 0; tries < 60; tries++) {
      const next = add(last.p, dirAt(b), step), off = Math.min(...[-1, -0.5, 0, 0.5, 1].map((s) => clear(Q, add(next, xw, s * W))));
      // (straight out is as far off as turning gets it: a wide part whose lower corners touch beside its own edge stays as it is)
      if (off >= 0.75 * S.w || y < 1.2 * S.h || b <= 0) break;
      b = Math.max(0, b - 0.04); resting = true;
    }
    line.push({ p: add(last.p, dirAt(b), step), b });
  }
  const X = new Float64Array(S.X.length), soft = Math.max(4 * S.h, 0.35 * top);
  for (let i = 0; i < S.X.length / 3; i++) {
    const v = at(S.X, i), k0 = fade(v[1], soft), y = v[1] - arc(Math.max(lo, Math.min(hi, v[0]))) * k0, b = bow(v[0], y);
    const s = Math.max(0, Math.min(steps, y / step)), k = Math.min(steps - 1, Math.floor(s)), e = s - k, P = add(line[k].p, sub(line[k + 1].p, line[k].p), e + (y < 0 ? y / step : 0)), ang = line[k].b + e * (line[k + 1].b - line[k].b);
    const d = dirAt(ang), fr = cross(xw, d), z = add(add(add(P, xw, b.x), fr, b.z + v[2]), d, k0 * (L.at(v[0]) - mid));
    X[3 * i] = z[0]; X[3 * i + 1] = z[1]; X[3 * i + 2] = z[2];
  }
  return { X, resting: resting && ask > 0 };
}
/** How the edge of a pressed or shut part comes to lie on the surface: by the place across it, how far it moves along n. */
function landing(Q: Placed, n: V, rim: { x: number; p: V }[]): { at(x: number): number; mid: number; lo: number; hi: number } {
  const need = rim.map((v) => ({ x: v.x, d: land(Q, v.p, n) })), known = need.filter((v) => v.d !== null).map((v) => v.d!), low = known.length ? Math.min(...known) : 0;
  const lo = Math.min(...need.map((v) => v.x)), hi = Math.max(...need.map((v) => v.x)), N = 12, soft = 0.09 * (hi - lo) + 1e-6;
  const drop = Array.from({ length: N + 1 }, (_, k) => { const x = lo + (k / N) * (hi - lo); let s = 0, W = 0; for (const v of need) { const g = Math.exp(-(((v.x - x) / soft) ** 2)); s += g * (v.d ?? low); W += g; } return W ? s / W : 0; });
  return { lo, hi, mid: npMean(drop), at: (x) => { const s = Math.max(0, Math.min(N, ((x - lo) / (hi - lo || 1)) * N)), k = Math.min(N - 1, Math.floor(s)); return drop[k] + (s - k) * (drop[k + 1] - drop[k]); } };
}

/**
 * A stuffed part whose last round is sewn shut along a line: a tube at its far end, a flat edge at the seam, as wide as half
 * its stitches. It hinges there, so it can hang against the piece it is sewn to.
 */
function placeShut(net: Network, p: SewnPart, S: Shape, Q: Placed, firstOf: number): { X: Float64Array; resting: boolean } {
  const A = placedSpot(net, Q, firstOf, p.from!), B = placedSpot(net, Q, firstOf, p.until!), u = unit(sub(B, A)), m = mean([A, B]);
  const n = unit(across(facing(Q, m, Math.max(len(sub(B, A)) / 2, 2 * S.w)), u)), c = add(m, n, land(Q, m, n) ?? 0), way = wayOf(p.ways, n), w0 = way && across(way, u);
  const { bend: ask, q: q0 } = angleTo(n, w0 && len(w0) > 0.05 ? unit(w0) : null), q = unit(across(q0, u)), k = cross(n, q), f: Frame = { o: c, n, q, k }, top = S.Z[S.Z.length - 1], N = S.X.length / 3;
  const soft = Math.min(0.8 * top, 3.2 * S.rimR), over = 0.6 * S.h, X = new Float64Array(S.X.length);
  /** across (along −k) and out of the part's middle plane, near the edge pressed flat */
  const section = (v: V) => {
    const r = Math.hypot(v[0], v[1]), a = Math.atan2(v[1], v[0]), t = Math.max(0, top - v[2]) / soft, g = t >= 1 ? 0 : (1 - t * t * (3 - 2 * t));
    // the first stitch lies on the side of the body; round the part from there
    const tri = Math.abs(a) <= Math.PI / 2 ? a / (Math.PI / 2) : Math.sign(a) * (2 - Math.abs(a) / (Math.PI / 2));
    const flat = [(Math.PI / 2) * r * tri, -Math.sign(Math.cos(a)) * HALF_THICK * S.w * Math.min(1, 3 * (1 - Math.abs(tri)))];
    return { x: (1 - g) * r * Math.sin(a) + g * flat[0], y: -(1 - g) * r * Math.cos(a) + g * flat[1], out: (1 - g) * r };
  };
  // (d × f = −k at every bend, with f the part's outer side: the way it faces once it hangs)
  const side: V = [-k[0], -k[1], -k[2]], sec = Array.from({ length: N }, (_, i) => section(at(S.X, i)));
  const L = landing(Q, n, S.rim.map((i) => ({ x: sec[i].x, p: add(c, side, sec[i].x) })));
  const lay = (bend: number) => {
    // a part that hangs has its inner side nearly straight down from the seam, and most of its thickness outside that
    const hang = 0.6 * Math.min(1, bend / (0.5 * Math.PI));
    for (let i = 0; i < N; i++) {
      const t = top - S.X[3 * i + 2], M = middle({ ...f, o: add(c, n, L.mid + LIFT * S.w) }, bend, over, t), out: V = [-M.q[0], -M.q[1], -M.q[2]];
      const z = add(add(add(M.p, side, sec[i].x), out, sec[i].y + hang * sec[i].out), M.d, (L.at(sec[i].x) - L.mid) * fade(t, Math.max(4 * S.h, soft)));
      X[3 * i] = z[0]; X[3 * i + 1] = z[1]; X[3 * i + 2] = z[2];
    }
  };
  const free = () => { for (let i = 0; i < N; i++) if (top - S.X[3 * i + 2] > 1.5 * S.h && clear(Q, at(X, i)) < 0.5 * LIFT * S.w) return false; return true; };
  lay(ask);
  if (ask <= 0 || free()) return { X, resting: false };
  let lo = 0, hi = ask;
  for (let j = 0; j < 7; j++) { const b = (lo + hi) / 2; lay(b); if (free()) lo = b; else hi = b; }
  lay(lo);
  return { X, resting: true };
}

/** The angle a strip is bent round so that its ends stand `share` of its length apart. */
function cupOf(share: number): number {
  let lo = 0, hi = 5;
  for (let k = 0; k < 40; k++) { const m = (lo + hi) / 2; if (Math.sin(m / 2) / (m / 2) > share) lo = m; else hi = m; }
  return lo < 0.02 ? 0 : lo;
}

/** A piece laid on another: every stitch as far along the surface from the middle as it is from the first ring. */
function placeLaid(net: Network, p: SewnPart, S: Shape, Q: Placed, first: number, firstOf: number): Float64Array {
  const c0 = placedSpot(net, Q, firstOf, p.at!), n0 = facing(Q, c0, Math.max(2.5 * S.w, 0.5 * S.rimR)), lift = 0.55 * S.w, X = new Float64Array(S.X.length);
  const { q } = angleTo(n0, null), f: Frame = { o: c0, n: [-n0[0], -n0[1], -n0[2]], q, k: cross(n0, q) }, { x, y } = twist(net, p, S, first, f, 0), c = add(c0, n0, land(Q, c0, n0) ?? 0);
  for (let i = 0; i < S.X.length / 3; i++) {
    const v = at(S.X, i), r = Math.hypot(v[0], v[1]), steps = Math.max(1, Math.ceil(r / (0.8 * S.w))), h = r / steps;
    let o = c, n = n0, d: V = r > 1e-6 ? unit(add([x[0] * v[0], x[1] * v[0], x[2] * v[0]], y, v[1])) : q;
    if (r > 1e-6) for (let k = 0; k < steps; k++) {
      const e = add(o, d, h), t = land(Q, e, n), z = t === null ? e : add(e, n, t), s = sub(z, o), l = len(s);
      // the step is as long as the fabric between two stitches
      o = l > 1e-9 ? add(o, s, Math.min(1.5, h / l)) : z;
      n = facing(Q, o, 2.2 * S.w); d = unit(across(d, n));
    }
    const z = add(o, n, lift);
    X[3 * i] = z[0]; X[3 * i + 1] = z[1]; X[3 * i + 2] = z[2];
  }
  return X;
}

/* ------------------------------------------------------------------ the whole object */

/** Is the pattern sewn together into one object (`sew`, `hold` or `eyes on` lines)? */
export const isToy = (net: Network): boolean => !!net.graph.sewing && !!net.project;

/** The surfaces of the pieces that take stuffing, by piece. */
export function toySurfaces(net: Network): { surface: ClosedSurface; piece: number }[] {
  const flat = new Set(net.graph.sewing!.parts.filter((p) => p.how === 'flat' || p.how === 'laid').map((p) => p.piece)), out: { surface: ClosedSurface; piece: number }[] = [];
  for (const P of net.graph.pieces!) {
    if (P.role !== 'piece' || P.firstNode < 0 || flat.has(P.id)) continue;
    const r = closedSurface(net, { from: P.firstRound, to: P.lastRound, sewn: true });
    if (r.ok) out.push({ surface: r.surface, piece: P.id });
  }
  return out;
}

export type ToyJob = Pick<StuffJob, 'run' | 'positions' | 'converged' | 'report' | 'gathered'>;

/** `stuff`: setupStuffing of stuff.ts, for one piece by itself. */
export function setupToy(net: Network, cfg: SimConfig, o: StuffOptions, stuff: (net: Network, cfg: SimConfig, o: StuffOptions) => StuffJob): ToyJob {
  const g = net.graph, pieces = g.pieces!, sew = g.sewing!, partOf = new Map(sew.parts.map((p) => [p.piece, p])), params = net.params;
  const own = (id: number) => net.project!.nets[id]!;
  const jobs = new Map<string, { job: StuffJob; surface: ClosedSurface; net: Network }>(), shapes = new Map<string, Shape>(), keyOf = new Map<number, string>(), leftOut: string[] = [];
  for (const P of pieces) {
    if (P.role !== 'piece' || P.firstNode < 0) continue;
    const N = own(P.id).net, how = partOf.get(P.id)?.how, kind = how === 'flat' || how === 'laid' ? how : 'stuffed', key = `${P.def ?? P.name}|${kind}`;
    const r = closedSurface(N, { sewn: true });
    if (kind === 'laid' ? N.graph.rounds.some((q) => q.kind !== 'round') || N.graph.spaces.some((s) => s.kind === 'chsp') : !r.ok) { leftOut.push(P.name); continue; }
    keyOf.set(P.id, key);
    if (shapes.has(key) || jobs.has(key)) continue;
    if (kind === 'laid') shapes.set(key, disc(N, params, N.graph.rounds.map((_, q) => roundStitches(N.graph, q)).filter((ids) => ids.length)));
    else if (kind === 'flat') shapes.set(key, pressed(N, params, (r as { surface: ClosedSurface }).surface));
    // evenly filled, like air (mu 0). Packed fibre would hold each part to its own form, and the form of counts that go up by six,
    // then none, then six is much too squat: a head with a neck came out a fifth lower than its rounds are long
    // It is begun from its outline, worked out in a few milliseconds.
    else { const from = o.mu ? undefined : puff(ringsOf(N.graph, { firstRound: 0, lastRound: N.graph.rounds.length - 1 }, params), o.stretch), job = stuff(N, cfg, { stretch: o.stretch, sewn: true, mu: o.mu ?? 0, ...(from ? { from } : {}) }); jobs.set(key, { job, surface: job.surfaces[0], net: N }); }
  }
  const list = [...jobs.values()], gathered = new Set<number>();
  let whole: { X: Float64Array; report: ToyReport } | null = null, done = 0;

  const assemble = () => {
    for (const [key, j] of jobs) { const S = upright(j.job.positions(), j.surface, j.net); shapes.set(key, j.job.bent && j.surface.end === 'sewn' ? byItsEdge(S) : S); }
    const isBent = (id: number) => !!jobs.get(keyOf.get(id)!)?.job.bent;
    const placed = new Map<number, Placed>(), resting: string[] = [], shape = (id: number) => shapes.get(keyOf.get(id)!)!;
    const put = (id: number, X: Float64Array, straight: boolean) => {
      const S = shape(id), T = S.surface ? triangles(S.surface, X) : new Float64Array(0);
      let line: Placed['straight'] = null;
      if (straight && S.kind === 'stuffed') {
        const mids = S.surface!.rounds.map((ids) => mean(ids.map((i) => at(X, i)))), a = unit(sub(mids[mids.length - 1], mids[0])), z0 = dot(sub(mids[0], mids[0]), a);
        line = { o: mids[0], a, line: [{ r: 0, z: z0 }, ...S.R.map((r, k) => ({ r, z: S.Z[k] })), { r: 0, z: S.Z[S.Z.length - 1] }] };
      }
      placed.set(id, { id, shape: S, X, T, nT: T.length / 9, straight: line });
    };
    // the pieces nothing holds stand by themselves: the one the others are sewn to as it is held, further ones beside it
    const roots = pieces.filter((P) => keyOf.has(P.id) && !partOf.has(P.id)), held = sew.hold?.piece ?? roots.find((P) => sew.parts.some((p) => p.to === P.id))?.id ?? roots[0]?.id;
    let right = 0;
    for (const P of [...roots].sort((a, b) => Number(b.id === held) - Number(a.id === held))) {
      const S = shape(P.id), h = P.id === held ? sew.hold : undefined, N = own(P.id).net.graph;
      // Rnd 1 on that side, so the work climbs away from it
      const s = FACE[h?.first ?? 'bottom'], a: V = [-s[0], -s[1], -s[2]], mid = Math.floor(S.surface ? S.surface.rounds.length / 2 : 0);
      const spot = h?.turn ? { round: h.turn.spot.round - P.firstRound, st: h.turn.spot.st } : { round: mid, st: 1 + roundStitches(N, mid).length / 2 }, ids = roundStitches(N, spot.round), n = ids.length;
      const v = mean([at(S.X, ids[(Math.floor(spot.st) - 1 + n) % n]), at(S.X, ids[(Math.ceil(spot.st) - 1 + n) % n])]), ang = Math.atan2(v[1], v[0]);
      let e = across(h?.turn ? FACE[h.turn.side] : Math.abs(a[2]) > 0.5 ? FACE.front : FACE.top, a);
      if (len(e) < 1e-3) e = across([0.3, -1, 0.2], a);
      e = unit(e);
      const q = cross(a, e), c = Math.cos(ang), k = Math.sin(ang), x = add([e[0] * c, e[1] * c, e[2] * c], q, -k), y = add([e[0] * k, e[1] * k, e[2] * k], q, c);
      const X = new Float64Array(S.X.length), wide = Math.max(...S.R, S.rimR), dx = P.id === held ? 0 : right + 1.3 * wide;
      right = dx + 1.3 * wide;
      for (let i = 0; i < X.length / 3; i++) { const u = at(S.X, i), z = add(add(add([dx, 0, 0], x, u[0]), y, u[1]), a, u[2]); X[3 * i] = z[0]; X[3 * i + 1] = z[1]; X[3 * i + 2] = z[2]; }
      put(P.id, X, !isBent(P.id));
    }
    // then every part whose piece is already there
    const todo = sew.parts.filter((p) => keyOf.has(p.piece));
    for (let more = true; more;) {
      more = false;
      for (const p of todo) {
        const Q = placed.get(p.to);
        if (!Q || placed.has(p.piece) || !Q.nT) continue;
        const S = shape(p.piece), first = pieces[p.piece].firstRound, firstOf = pieces[p.to].firstRound;
        if (p.how === 'open') { const r = placeOpen(net, p, S, Q, first, firstOf, o.asWorked); if (r.resting) resting.push(pieces[p.piece].name); put(p.piece, r.X, !r.bent && !isBent(p.piece)); }
        else if (p.how === 'round') put(p.piece, placeRound(net, p, S, Q, first, firstOf), true);
        else if (p.how === 'shut') { const r = placeShut(net, p, S, Q, firstOf); if (r.resting) resting.push(pieces[p.piece].name); put(p.piece, r.X, false); }
        else if (p.how === 'flat') { const r = placeFlat(net, p, S, Q, firstOf); if (r.resting) resting.push(pieces[p.piece].name); put(p.piece, r.X, false); }
        else put(p.piece, placeLaid(net, p, S, Q, first, firstOf), false);
        more = true;
      }
    }
    for (const P of pieces) if (keyOf.has(P.id) && !placed.has(P.id)) leftOut.push(P.name);
    const X = new Float64Array(3 * net.nParticles).fill(NaN);
    let floor = Infinity;
    for (const Q of placed.values()) for (let k = 2; k < Q.X.length; k += 3) floor = Math.min(floor, Q.X[k]);
    for (const Q of placed.values()) {
      for (let k = 2; k < Q.X.length; k += 3) Q.X[k] -= floor;
      for (let k = 2; k < Q.T.length; k += 3) Q.T[k] -= floor;
      own(Q.id).toGlobal.forEach((q, i) => { for (let d = 0; d < 3; d++) X[3 * q + d] = Q.X[3 * i + d]; });
    }
    const size = (d: number) => { let lo = Infinity, hi = -Infinity; for (let i = 0; i < net.nNodes; i++) if (!Number.isNaN(X[3 * i])) { lo = Math.min(lo, X[3 * i + d]); hi = Math.max(hi, X[3 * i + d]); } return hi - lo; };
    whole = { X, report: { details: details(net, placed), buried: buried(net, placed, partOf), resting, depth: size(1) } };
  };

  const blank = new Float64Array(3 * net.nParticles).fill(NaN);
  return {
    gathered,
    run(deadline) {
      for (; done < list.length; done++) if (list[done].job.run(deadline) === 'running') return 'running';
      if (!whole) assemble();
      return 'done';
    },
    positions: () => Float64Array.from(whole?.X ?? blank),
    converged: () => list.every((j) => j.job.converged()),
    report(): StuffReport {
      const X = whole!.X, reports = list.map((j) => j.job.report()), size = (d: number) => { let lo = Infinity, hi = -Infinity; for (let i = 0; i < net.nNodes; i++) if (!Number.isNaN(X[3 * i])) { lo = Math.min(lo, X[3 * i + d]); hi = Math.max(hi, X[3 * i + d]); } return hi - lo; };
      return {
        asked: o.stretch, stretch: reports.length ? npMean(reports.map((r) => r.stretch)) : 0, width: size(0), height: size(2),
        volume: [...keyOf].reduce((s, [, key]) => { const k = [...jobs.keys()].indexOf(key); return k < 0 ? s : s + reports[k].volume; }, 0),
        crossings: reports.reduce((s, r) => s + r.crossings, 0), sewn: false, leftOut, hung: [], bunched: [], flaps: [], packed: reports.some((r) => r.packed), bodies: 1, axis: [0, 0, 1], toy: whole!.report,
      };
    },
  };
}

/** Where the eyes sit and the embroidery runs, on the finished object. */
function details(net: Network, placed: Map<number, Placed>): ShownDetail[] {
  const pieces = net.graph.pieces!, out: ShownDetail[] = [];
  for (const d of net.graph.sewing!.details) {
    const Q = placed.get(d.piece);
    if (!Q) continue;
    const first = pieces[d.piece].firstRound, w = Q.shape.w, N = net.project!.nets[d.piece]!.net, ring = roundStitches(N.graph, 0).map((i) => at(Q.X, i));
    // a piece laid flat has no surface of its own: it faces the way its first round turns
    const up = unit(ring.reduce<V>((s, a, k) => add(s, cross(sub(a, mean(ring)), sub(ring[(k + 1) % ring.length], mean(ring)))), [0, 0, 0]));
    const spot = (s: Spot | 'ring'): V => (s === 'ring' ? mean(ring) : placedSpot(net, Q, first, s));
    const on = (p: V, r: number) => { if (!Q.nT) return { at: p, out: up }; const out = facing(Q, p, r), t = land(Q, p, out); return { at: t === null || Math.abs(t) > 4 * w ? p : add(p, out, t), out }; };
    // straight from place to place, held on the surface
    const run = (P: V[]) => {
      const pts: { at: V; out: V }[] = [];
      P.forEach((a, k) => {
        if (!k) { pts.push(on(a, 1.8 * w)); return; }
        const n = Math.max(2, Math.ceil(len(sub(a, P[k - 1])) / (0.5 * w)));
        for (let q = 1; q <= n; q++) pts.push(on(add(P[k - 1], sub(a, P[k - 1]), q / n), 1.8 * w));
      });
      return pts;
    };
    /** a smooth line through the places */
    const curve = (P: V[]): V[] => P.flatMap((b, k): V[] => {
      if (k + 1 === P.length) return [b];
      const a = P[Math.max(0, k - 1)], c = P[k + 1], e = P[Math.min(P.length - 1, k + 2)];
      return [0, 0.25, 0.5, 0.75].map((t) => [0, 1, 2].map((q) => 0.5 * (2 * b[q] + (c[q] - a[q]) * t + (2 * a[q] - 5 * b[q] + 4 * c[q] - e[q]) * t * t + (3 * b[q] - a[q] - 3 * c[q] + e[q]) * t * t * t)) as V);
    });
    /** the point a share t of the way along a line of corners */
    const along = (P: V[], t: number): V => { const s = t * (P.length - 1), k = Math.min(P.length - 2, Math.floor(s)); return add(P[k], sub(P[k + 1], P[k]), s - k); };
    const lines = d.lines.flatMap((l): { at: V; out: V }[][] => {
      if (d.kind === 'eye') return [[on(spot(l[0]), Math.max(1.6 * w, d.mm ?? 0))]];
      const P = l.map(spot);
      // a line of several stitches is a curve (backstitch); one of two or three has its corners
      if (d.kind === 'line') return [run(P.length < 4 ? P : curve(P))];
      // satin stitch: side by side from the first edge to the rest of the outline
      const rest = [P[0], ...P.slice(2).reverse(), P[1]], n = Math.max(3, Math.round(len(sub(P[1], P[0])) / (0.26 * w)));
      return Array.from({ length: n }, (_, k) => { const t = (k + 0.5) / n; return run([along([P[0], P[1]], t), along(rest, t)]); });
    });
    out.push({ what: d.what, kind: d.kind, lines, ...(d.mm ? { mm: d.mm } : {}), ...(d.stitched ? { stitched: true } : {}), ...(d.color ? { color: d.color } : {}) });
  }
  return out;
}

/** Stitches of one piece deep inside another, away from its own seam. */
function buried(net: Network, placed: Map<number, Placed>, partOf: Map<number, SewnPart>): ToyReport['buried'] {
  const out: ToyReport['buried'] = [], all = [...placed.values()], name = (id: number) => net.graph.pieces![id].name;
  const box = (Q: Placed) => { const lo: V = [Infinity, Infinity, Infinity], hi: V = [-Infinity, -Infinity, -Infinity]; for (let k = 0; k < Q.X.length; k++) { lo[k % 3] = Math.min(lo[k % 3], Q.X[k]); hi[k % 3] = Math.max(hi[k % 3], Q.X[k]); } return { lo, hi }; };
  const boxes = all.map(box);
  all.forEach((A, a) => all.forEach((B, b) => {
    // (what a hollow part is sewn over bulges into it, and nobody sees it)
    if (a === b || B.shape.kind !== 'stuffed' || A.shape.kind === 'laid' || partOf.get(B.id)?.to === A.id) return;
    const { lo, hi } = boxes[b], S = A.shape, on = partOf.get(A.id)?.to === B.id, top = S.Z[S.Z.length - 1];
    if ([0, 1, 2].some((d) => boxes[a].lo[d] > hi[d] || boxes[a].hi[d] < lo[d])) return;
    let deep = 0;
    for (const ids of S.surface!.rounds) for (const i of ids) {
      const p = at(A.X, i), t = S.kind === 'flat' ? S.X[3 * i + 1] : top - S.X[3 * i + 2];
      if ((on && t < 1.6 * S.h) || p.some((v, d) => v < lo[d] || v > hi[d])) continue;
      const n = facing(B, p, 3 * S.w), up = hits(B.T, p, n, false).filter((k) => k > 0);
      if (up.length % 2) deep = Math.max(deep, Math.min(...up));
    }
    if (deep > 0) out.push({ mm: deep, name: name(A.id), into: name(B.id) });
  }));
  return out.sort((a, b) => b.mm - a.mm);
}
