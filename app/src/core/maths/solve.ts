/**
 * The shape of a mathematical piece (spec/physics.md 7.10; viewer only): the same springs as everywhere in the app (3), on the fabric read from
 * the stitch graph (fabric.ts), and one thing more: the fabric does not pass through itself.
 *
 *   E = Σ ½ (k/L)(d − L)²  +  ½ k_t Σ (D − d)² over places of the fabric nearer to each other than D that are not neighbours
 *       + the filling of 7.5 for a piece that is stuffed  + a weak tie to a given form, where a piece is said to be placed.
 *
 * Only pictures and measures come from it, never a pattern's text.
 */
import type { SimConfig } from '../params';
import type { Network } from '../sim/network';
import { Lbfgs, springEnergy, type SpringSet } from '../sim/lbfgs';
import { same } from '../sim/detmath';
import type { Fabric } from './fabric';

export interface MathSprings extends SpringSet { /** the fabric proper: along the rounds and up the stitches */ yarn: number[] }

/** Course, wale, shear and bending springs of a fabric, from the stitches' own sizes. */
export function springsFor(net: Network, f: Fabric, cfg: SimConfig, o: { bend?: number; /** stitches sewn edge to edge */ } = {}): MathSprings {
  const I: number[] = [], J: number[] = [], L: number[] = [], k: number[] = [], yarn: number[] = [], bend = o.bend ?? 1, soft = (i: number) => (net.graph.nodes[i]?.type === 'ch' ? 1 : 1);
  const chainW = (i: number) => (net.graph.nodes[i]?.type === 'ch' ? sizeOver(i) : net.width[i]);
  // a chain with a stitch on it is as wide as that stitch
  const on = new Map<number, number>();
  for (const i of f.course) for (const p of f.legs[i]) on.set(p, Math.max(on.get(p) ?? 0, net.width[i]));
  function sizeOver(i: number) { return on.get(i) ?? net.width[i]; }
  // stitches that share a place fan out a little, and one worked over two stands between them
  const share = new Map<number, number>();
  for (const i of f.course) if (f.legs[i].length === 1) share.set(f.legs[i][0], (share.get(f.legs[i][0]) ?? 0) + 1);
  const ringLeg = (p: number) => net.virtualSpace.has(p);
  const add = (a: number, b: number, l: number, q: number) => { I.push(a); J.push(b); L.push(l); k.push(q); return I.length - 1; };
  for (const e of f.edges) {
    if (e.kind === 'course') { yarn.push(add(e.a, e.b, (chainW(e.a) + chainW(e.b)) / 2, cfg.k_course * soft(e.a))); continue; }
    const i = e.a, p = e.b, h = Math.max(net.height[i], 0.3 * net.width[i]), two = f.legs[i].length === 2;
    if (ringLeg(p)) { add(i, p, Math.max(h, (share.get(p)! * net.width[i]) / (2 * Math.PI)), cfg.k_wale); continue; }
    const n = share.get(p) ?? 1, off = two || n > 1 ? net.width[i] / 4 : 0;
    yarn.push(add(i, p, Math.sqrt(h * h + off * off), cfg.k_wale));
  }
  const len = new Map<string, number>();
  for (let q = 0; q < I.length; q++) { len.set(`${I[q]} ${J[q]}`, L[q]); len.set(`${J[q]} ${I[q]}`, L[q]); }
  const l = (a: number, b: number) => len.get(`${a} ${b}`);
  for (const face of f.faces) if (face.length === 4) {
    const [a, b, c, d] = face, s = [l(a, b), l(b, c), l(c, d), l(d, a)];
    if (s.some((v) => v === undefined)) continue;
    const m = Math.sqrt((((s[0]! + s[2]!) / 2) ** 2) + (((s[1]! + s[3]!) / 2) ** 2));
    add(a, c, m, cfg.k_shear); add(b, d, m, cfg.k_shear);
  }
  for (const t of f.through) { const a = l(t.a, t.mid), b = l(t.mid, t.b); if (a && b && t.a !== t.b) add(t.a, t.b, a + b, cfg.k_bend * bend); }
  return { n: f.n, m: I.length, I: Int32Array.from(I), J: Int32Array.from(J), L: Float64Array.from(L), kL: Float64Array.from(k, (v, q) => v / L[q]), slack: new Uint8Array(I.length), yarn };
}

/** Which corners are too near on the fabric itself to push each other away: up to `steps` edges apart. */
export function neighbourhood(f: Fabric, steps: number): Int32Array[] {
  const near: number[][] = Array.from({ length: f.n }, () => []);
  for (const e of f.edges) { near[e.a].push(e.b); near[e.b].push(e.a); }
  return near.map((_, a) => {
    const seen = new Set([a]); let edge = [a];
    for (let d = 0; d < steps; d++) { const next: number[] = []; for (const p of edge) for (const q of near[p]) if (!seen.has(q)) { seen.add(q); next.push(q); } edge = next; }
    return Int32Array.from([...seen].sort((x, y) => x - y));
  });
}
const holds = (a: Int32Array, v: number) => { let lo = 0, hi = a.length - 1; while (lo <= hi) { const m = (lo + hi) >> 1; if (a[m] === v) return true; if (a[m] < v) lo = m + 1; else hi = m - 1; } return false; };

/**
 * How far apart places are kept that are not neighbours, in stitches. A place opposite the middle of a cell of the mesh is 0.71 of a stitch from its
 * corners when it touches the fabric; so 1.25 leaves about the thickness of the yarn between two layers.
 */
export const KEPT = 1.25;
/** Keeps places of the fabric apart that are not neighbours. The pairs are looked up again whenever something has moved half the margin. */
export class Apart {
  private pairs: Int32Array = new Int32Array(0);
  private at: Float64Array | null = null;
  /** `size`: a share of D for every place (pieces drawn small while they find room) */
  size: Float64Array | null = null;
  constructor(readonly D: number, readonly near: Int32Array[], readonly on: Uint8Array, readonly k = 1, private readonly margin = 0.6 * D) {}
  private look(x: Float64Array) {
    const R = this.D + this.margin, n = x.length / 3, cells = new Map<number, number[]>(), c = (v: number) => Math.floor(v / R) + 512, out: number[] = [];
    for (let i = 0; i < n; i++) if (this.on[i]) { const q = c(x[3 * i]) * 1048576 + c(x[3 * i + 1]) * 1024 + c(x[3 * i + 2]), l = cells.get(q); if (l) l.push(i); else cells.set(q, [i]); }
    for (const [q, l] of cells) for (let dx = 0; dx <= 1; dx++) for (let dy = dx ? -1 : 0; dy <= 1; dy++) for (let dz = dx || dy ? -1 : 0; dz <= 1; dz++) {
      const m = dx || dy || dz ? cells.get(q + dx * 1048576 + dy * 1024 + dz) : l;
      if (m) for (let u = 0; u < l.length; u++) for (let v = m === l ? u + 1 : 0; v < m.length; v++) {
        const i = l[u], j = m[v], a = x[3 * i] - x[3 * j], b = x[3 * i + 1] - x[3 * j + 1], d = x[3 * i + 2] - x[3 * j + 2];
        if (a * a + b * b + d * d < R * R && !holds(this.near[i], j)) out.push(i, j);
      }
    }
    this.pairs = Int32Array.from(out); this.at = Float64Array.from(x);
  }
  add(x: Float64Array, g: Float64Array, E: number): number {
    let far = !this.at;
    if (this.at) { const lim = (this.margin / 2) ** 2, A = this.at; for (let q = 0; q < x.length && !far; q += 3) { const a = x[q] - A[q], b = x[q + 1] - A[q + 1], c = x[q + 2] - A[q + 2]; if (!(a * a + b * b + c * c < lim)) far = true; } }
    if (far) this.look(x);
    const P = this.pairs, D = this.D, k = this.k;
    for (let q = 0; q < P.length; q += 2) {
      const i = 3 * P[q], j = 3 * P[q + 1], a = x[i] - x[j], b = x[i + 1] - x[j + 1], c = x[i + 2] - x[j + 2], s = a * a + b * b + c * c;
      const Z = this.size, W = Z ? (D * (Z[P[q]] + Z[P[q + 1]])) / 2 : D;
      if (s >= W * W) continue;
      const d = Math.sqrt(s) || 1e-9, e = W - d, m = (-k * e) / d;
      E += 0.5 * k * e * e;
      g[i] += m * a; g[i + 1] += m * b; g[i + 2] += m * c; g[j] -= m * a; g[j + 1] -= m * b; g[j + 2] -= m * c;
    }
    return E;
  }
  /** the nearest two places that are not neighbours, over D */
  least(x: Float64Array): number { this.look(x); let m = Infinity; for (let q = 0; q < this.pairs.length; q += 2) { const i = 3 * this.pairs[q], j = 3 * this.pairs[q + 1]; m = Math.min(m, Math.hypot(x[i] - x[j], x[i + 1] - x[j + 1], x[i + 2] - x[j + 2])); } return Math.min(1, m / this.D); }
}

/** Volume enclosed by triangles turned alike, and its gradient into dV. */
export function enclosed(T: ArrayLike<number>, x: ArrayLike<number>, dV?: Float64Array): number {
  let V = 0;
  for (let t = 0; t < T.length; t += 3) {
    const a = 3 * T[t], b = 3 * T[t + 1], c = 3 * T[t + 2];
    const ax = x[a], ay = x[a + 1], az = x[a + 2], bx = x[b], by = x[b + 1], bz = x[b + 2], cx = x[c], cy = x[c + 1], cz = x[c + 2];
    const ux = by * cz - bz * cy, uy = bz * cx - bx * cz, uz = bx * cy - by * cx;
    V += ax * ux + ay * uy + az * uz;
    if (dV) {
      dV[a] += ux / 6; dV[a + 1] += uy / 6; dV[a + 2] += uz / 6;
      dV[b] += (cy * az - cz * ay) / 6; dV[b + 1] += (cz * ax - cx * az) / 6; dV[b + 2] += (cx * ay - cy * ax) / 6;
      dV[c] += (ay * bz - az * by) / 6; dV[c + 1] += (az * bx - ax * bz) / 6; dV[c + 2] += (ax * by - ay * bx) / 6;
    }
  }
  return V / 6;
}
/** The volume under a lid over a closed line of stitches (a fan to its middle), added to dV as well. */
function lidVolume(rim: readonly number[], x: ArrayLike<number>, dV?: Float64Array): number {
  const m = rim.length, c = [0, 0, 0]; for (const p of rim) for (let d = 0; d < 3; d++) c[d] += x[3 * p + d] / m;
  let V = 0; const gc = [0, 0, 0];
  for (let k = 0; k < m; k++) {
    const a = 3 * rim[k], b = 3 * rim[(k + 1) % m], ax = x[a], ay = x[a + 1], az = x[a + 2], bx = x[b], by = x[b + 1], bz = x[b + 2];
    const u = [ay * bz - az * by, az * bx - ax * bz, ax * by - ay * bx]; V += u[0] * c[0] + u[1] * c[1] + u[2] * c[2];
    if (dV) {
      for (let d = 0; d < 3; d++) gc[d] += u[d] / 6;
      dV[a] += (by * c[2] - bz * c[1]) / 6; dV[a + 1] += (bz * c[0] - bx * c[2]) / 6; dV[a + 2] += (bx * c[1] - by * c[0]) / 6;
      dV[b] += (c[1] * az - c[2] * ay) / 6; dV[b + 1] += (c[2] * ax - c[0] * az) / 6; dV[b + 2] += (c[0] * ay - c[1] * ax) / 6;
    }
  }
  if (dV) for (const p of rim) for (let d = 0; d < 3; d++) dV[3 * p + d] += gc[d] / m;
  return V / 6;
}
/** Something stuffed: its faces, turned outwards, the lids over its open ends, and the volume at which the stuffing pushes no more. */
export interface Filled { tri: Int32Array; lids: number[][]; V0: number }
export const volumeOf = (f: Pick<Filled, 'tri' | 'lids'>, x: ArrayLike<number>, dV?: Float64Array): number => f.lids.reduce((v, l) => v + lidVolume(l, x, dV), enclosed(f.tri, x, dV));
export interface Terms { springs: SpringSet; apart?: Apart | readonly Apart[] | null; filled?: Filled[]; /** pulls towards given places */ tie?: { to: Float64Array; k: ArrayLike<number> }; /** a table to lie on, at this height */ floor?: number }
export const FILL_K = 0.02;

export function objective(t: Terms) {
  let buf: Float64Array | null = null;
  return (x: Float64Array, g: Float64Array): number => {
    let E = springEnergy(t.springs, x, g);
    if (t.apart) for (const a of 'length' in t.apart ? t.apart : [t.apart]) E = a.add(x, g, E);
    for (const f of t.filled ?? []) { buf ??= new Float64Array(x.length); buf.fill(0); const q = volumeOf(f, x, buf) / f.V0 - 1, c = FILL_K * q; for (let i = 0; i < g.length; i++) g[i] += c * buf[i]; E += 0.5 * FILL_K * f.V0 * q * q; }
    if (t.tie) for (let p = 0; p < t.tie.k.length; p++) { const k = t.tie.k[p]; if (k) for (let d = 3 * p; d < 3 * p + 3; d++) { const e = x[d] - t.tie.to[d]; E += 0.5 * k * e * e; g[d] += k * e; } }
    if (t.floor !== undefined) for (let q = 2; q < x.length; q += 3) { const e = x[q] - t.floor; if (e < 0) { E += 0.5 * e * e; g[q] += e; } }
    return E;
  };
}
/** Runs a solve in steps of at most `ms`, so that a page or a worker can answer in between. */
export async function settle(t: Terms, x: Float64Array, o: { gtol?: number; maxIter?: number; pause?: () => Promise<boolean>; ms?: number } = {}): Promise<{ x: Float64Array; iterations: number; ok: boolean } | null> {
  // Fabric that is pushed apart could still be carried through fabric in one long step. So no place may go further in a step than a third of the
  // distance kept; a longer try counts as endless energy, and the solver shortens it.
  const D = t.apart ? Math.min(...('length' in t.apart ? t.apart : [t.apart]).map((a) => a.D)) : Infinity, most = (D / 3) ** 2, from = new Float64Array(x.length), E = objective(t); let free = true;
  const guarded = (y: Float64Array, g: Float64Array): number => { if (!free) for (let q = 0; q < y.length; q += 3) { const a = y[q] - from[q], b = y[q + 1] - from[q + 1], c = y[q + 2] - from[q + 2]; if (!(a * a + b * b + c * c <= most)) { g.fill(0); return Infinity; } } return E(y, g); };
  // (the start is rounded, so that the last digit of a sine, which differs between browsers, does not decide where a piece comes to rest)
  const opt = new Lbfgs(guarded, Float64Array.from(x, same), { gtol: o.gtol ?? 1e-3, maxIter: o.maxIter ?? 4000, m: 12, maxLs: 30, strict: true });
  let due = performance.now() + (o.ms ?? 40);
  while (opt.status === 'running') {
    from.set(opt.x); free = D === Infinity; opt.iterate();
    if (o.pause && performance.now() > due) { if (!(await o.pause())) return null; due = performance.now() + (o.ms ?? 40); }
  }
  return { x: opt.x, iterations: opt.iter, ok: opt.status === 'converged' };
}
/** Mean stretch over the given springs. */
export function stretchOf(s: SpringSet, x: ArrayLike<number>, ids: number[]): number {
  let d = 0, l = 0;
  for (const q of ids) { const a = 3 * s.I[q], b = 3 * s.J[q]; d += Math.hypot(x[a] - x[b], x[a + 1] - x[b + 1], x[a + 2] - x[b + 2]); l += s.L[q]; }
  return d / l - 1;
}
