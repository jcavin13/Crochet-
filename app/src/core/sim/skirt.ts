/**
 * Parts worked into a round of a stuffed body (a skirt, a brim, a frill), in the Stuffed view only (physics.md §7.5).
 *
 * The body is filled and settled first and then held still: a skirt is one layer of loose fabric, and what it
 * does to the filled body is left out. The part starts outside the body at the angle its own stitch counts give it,
 * hanging towards the body's round 1, and settles under its own springs. The body pushes it out where it comes
 * closer than one yarn thickness: one-sided, E = ½ k_c Σ (gap − d)² over its stitches with d < gap, d the signed
 * distance to the body's outline (the mean radius and height of each of its rounds, turned round its axis).
 *
 * There is no gravity in the shape shown: it is the one its stitch counts ask for, resting on the body where that
 * is in the way. But a nearly flat skirt can rest in two ways, up or down, and its first round would sooner fold
 * up over the join, where the body is narrower, than hang. So a part is first let hang by a small weight, which is
 * then taken off, and its first round may not rise above the round it is worked into.
 * Several parts are placed from round 1's end up, each outside the ones before.
 */
import type { SimConfig } from '../params';
import { axisOf, type ClosedSurface } from './closedSurface';
import { dsin, npMean } from './detmath';
import { Lbfgs, springEnergy, type SpringSet } from './lbfgs';
import type { Network } from './network';

const GOLDEN = Math.PI * (3 - Math.sqrt(5));
/** Stiffness of the contact (k_course per mm²; the springs are about 0.15): how it is reached, not where the part ends. */
export const CONTACT_STIFFNESS = 2;
const GTOL = 1e-5;
/** The weight a part is first let hang by, per stitch (k_course): taken off again, so it only settles which way a nearly flat part goes. */
export const FIRST_PULL = 0.01;
/** A part whose hem ends nearer to its join than this share of its own length has folded up. */
const BUNCHED = 0.4;
const SIN2 = 0.03489949670250097, COS2 = 0.9993908270190958;

/** A part that can hang on a body: its rounds of stitches, and the piece it is worked into. */
export interface HungPart { piece: number; name: string; into: number; rounds: number[][] }

/** The part `piece`, if it is worked all round one round of another piece in rounds without chain loops; else null. */
export function hungPart(net: Network, piece: number): HungPart | null {
  const g = net.graph, P = g.pieces?.[piece];
  if (!P || P.firstNode < 0 || P.worksInto?.length !== 1 || g.spaces.some((s) => s.round >= P.firstRound && s.round <= P.lastRound)) return null;
  const W = P.worksInto[0], Q = g.pieces![W.piece], rounds: number[][] = [];
  for (let r = P.firstRound; r <= P.lastRound; r++) {
    if (g.rounds[r].kind !== 'round') return null;
    const ids: number[] = [];
    // (the node of a joining slip stitch has an anchor like any other)
    for (let i = P.firstNode; i <= P.lastNode; i++) if (g.nodes[i].round === r) { if (!net.anchors[i].length) return null; ids.push(i); }
    if (ids.length < 3) return null;
    rounds.push(ids);
  }
  // all round: at least three stitches in four of that round carry one of the part's
  const at = new Set(rounds[0].flatMap((i) => net.anchors[i])), of = g.nodes.reduce((n, _, i) => n + (i >= Q.firstNode && i <= Q.lastNode && g.nodes[i].round === W.round ? 1 : 0), 0);
  return at.size >= 0.75 * of ? { piece, name: P.name, into: W.piece, rounds } : null;
}

/** A region round the axis: its outline as radius and height, from axis to axis. */
export type Outline = { r: number; z: number }[];
/** Signed distance (outside > 0) of a point at radius r, height z to a region, and its slope along r and z. */
export function outlineDistance(o: Outline, r: number, z: number): { d: number; nr: number; nz: number } {
  let best = Infinity, cr = 0, cz = 0, inside = false, sr = 1, sz = 0;
  for (let k = 0; k + 1 < o.length; k++) {
    const a = o[k], b = o[k + 1], ur = b.r - a.r, uz = b.z - a.z, l2 = ur * ur + uz * uz;
    const t = l2 > 0 ? Math.max(0, Math.min(1, ((r - a.r) * ur + (z - a.z) * uz) / l2)) : 0;
    const qr = a.r + t * ur, qz = a.z + t * uz, d = (r - qr) * (r - qr) + (z - qz) * (z - qz);
    if (d < best) { best = d; cr = qr; cz = qz; const l = Math.sqrt(l2) || 1; sr = uz / l; sz = -ur / l; }
    if (a.z > z !== b.z > z && r < a.r + ((z - a.z) / uz) * ur) inside = !inside;
  }
  const l = Math.sqrt(best), s = inside ? -1 : 1;
  // on the line itself: the line's own normal
  return l > 1e-9 ? { d: s * l, nr: (s * (r - cr)) / l, nz: (s * (z - cz)) / l } : { d: 0, nr: sr, nz: sz };
}
const nearest = (os: Outline[], r: number, z: number) => os.map((o) => outlineDistance(o, r, z)).reduce((a, b) => (b.d < a.d ? b : a));

/** Hangs parts on one filled body, one after the other; resumable. */
export class Hanging {
  converged = true;
  iterations = 0;
  /** what the parts must stay outside of: the body, then every part placed before */
  readonly outlines: Outline[];
  /** parts too narrow to pass over the body below them: they fold up near the join instead of hanging */
  readonly bunched: string[] = [];
  private readonly o: number[];
  private readonly B: number[][];
  private readonly todo: HungPart[];
  private opt: Lbfgs | null = null;
  private now: HungPart | null = null;

  /** X: positions of all particles, the body's settled; the parts' are filled in. `gap`: how far a stitch keeps from the body. */
  constructor(private readonly net: Network, private readonly cfg: SimConfig, readonly X: Float64Array, body: ClosedSurface, parts: HungPart[], readonly gap: number, private readonly pull = FIRST_PULL) {
    // the body's own frame: its axis up, from round 1
    const a = axisOf(body, X), all = body.rounds.flat();
    const u0 = Math.abs(a[0]) < 0.9 ? [1 - a[0] * a[0], -a[0] * a[1], -a[0] * a[2]] : [-a[0] * a[1], 1 - a[1] * a[1], -a[1] * a[2]];
    const l = Math.sqrt(u0[0] * u0[0] + u0[1] * u0[1] + u0[2] * u0[2]), u = u0.map((v) => v / l);
    this.B = [u, [a[1] * u[2] - a[2] * u[1], a[2] * u[0] - a[0] * u[2], a[0] * u[1] - a[1] * u[0]], a];
    this.o = [0, 1, 2].map((d) => npMean(all.map((i) => X[3 * i + d])));
    const line = body.rounds.map((ids) => this.ring(ids)), own = new Set(all), pole = [...new Set(body.tri)].find((i) => !own.has(i));
    this.outlines = [[{ r: 0, z: pole === undefined ? line[0].z : this.rz(pole).z }, ...line, { r: 0, z: line[line.length - 1].z }]];
    const z = (p: HungPart) => npMean(p.rounds[0].flatMap((i) => net.anchors[i]).map((i) => this.rz(i).z));
    this.todo = parts.map((p) => ({ p, z: z(p) })).sort((p, q) => p.z - q.z).map(({ p }) => p);
  }
  private local(p: number): number[] { return this.B.map((b) => b[0] * (this.X[3 * p] - this.o[0]) + b[1] * (this.X[3 * p + 1] - this.o[1]) + b[2] * (this.X[3 * p + 2] - this.o[2])); }
  private rz(p: number): { r: number; z: number } { const v = this.local(p); return { r: Math.sqrt(v[0] * v[0] + v[1] * v[1]), z: v[2] }; }
  private ring(ids: number[]): { r: number; z: number } { const v = ids.map((i) => this.rz(i)); return { r: npMean(v.map((q) => q.r)), z: npMean(v.map((q) => q.z)) }; }

  /** Start: every round at its own radius (its count), one stitch height along from the round before, turned outwards until clear of the body. */
  private start(p: HungPart) {
    const { net, cfg, X } = this, w = npMean(p.rounds.flat().map((i) => net.width[i]));
    let count = p.rounds[0].length, at: { r: number; z: number } | null = null;
    p.rounds.forEach((ids) => {
      const base = ids.map((i) => { const v = net.anchors[i].map((q) => this.local(q)); return [0, 1, 2].map((d) => npMean(v.map((q) => q[d]))); });
      at ??= { r: npMean(base.map((v) => Math.sqrt(v[0] * v[0] + v[1] * v[1]))), z: npMean(base.map((v) => v[2])) };
      const h = npMean(ids.map((i) => net.height[i])), dr = Math.max(-h, Math.min(h, ((ids.length - count) * w) / (2 * Math.PI)));
      // the way on: s outwards, c down; turned outwards 2° at a time
      let s = dr / h, c = Math.sqrt(1 - s * s);
      for (let k = 0; k < 90 && nearest(this.outlines, at.r + h * s, at.z - h * c).d < this.gap; k++) [s, c] = [s * COS2 + c * SIN2, c * COS2 - s * SIN2];
      ids.forEach((i, k) => {
        const v = base[k], r = Math.sqrt(v[0] * v[0] + v[1] * v[1]) || 1e-9, e = cfg.perturb_eps * w * dsin(GOLDEN * (i + 1));
        const q = [v[0] * (1 + (h * s + e * c) / r), v[1] * (1 + (h * s + e * c) / r), v[2] - h * c + e * s];
        for (let d = 0; d < 3; d++) X[3 * i + d] = this.o[d] + q[0] * this.B[0][d] + q[1] * this.B[1][d] + q[2] * this.B[2][d];
      });
      at = { r: at.r + h * s, z: at.z - h * c }; count = ids.length;
    });
  }

  /** The part's own springs, the contact and the hinge; `pull`: the first weight. */
  private problem(p: HungPart, pull: number): Lbfgs {
    const { net, X, gap, B, o } = this, ids = p.rounds.flat(), own = new Uint8Array(net.nParticles), sel: number[] = [];
    for (const i of ids) own[i] = 1;
    for (let q = 0; q < net.m; q++) if (own[net.I[q]] || own[net.J[q]]) sel.push(q);
    // the part's stitches move; everything they hang on is held
    const idx = [...ids], to = new Map(idx.map((i, k) => [i, k]));
    for (const q of sel) for (const e of [net.I[q], net.J[q]]) if (!to.has(e)) { to.set(e, idx.length); idx.push(e); }
    const n = ids.length, S: SpringSet = {
      n: idx.length, m: sel.length, I: Int32Array.from(sel, (q) => to.get(net.I[q])!), J: Int32Array.from(sel, (q) => to.get(net.J[q])!),
      L: Float64Array.from(sel, (q) => net.L[q]), kL: Float64Array.from(sel, (q) => net.k[q] / net.L[q]), slack: Uint8Array.from(sel, (q) => net.slack[q]),
    };
    const x0 = new Float64Array(3 * idx.length);
    idx.forEach((i, k) => { for (let d = 0; d < 3; d++) x0[3 * k + d] = X[3 * i + d]; });
    this.ids = idx;
    // the first round stays on the side of the join it was started on: how high each of its stitches may stand
    const hinge = Float64Array.from(p.rounds[0], (i) => npMean(net.anchors[i].map((a) => this.rz(a).z)));
    return new Lbfgs((x, g) => {
      let E = springEnergy(S, x, g);
      for (let k = 0; k < n; k++) {
        const v = [x[3 * k] - o[0], x[3 * k + 1] - o[1], x[3 * k + 2] - o[2]], [a, b, c] = B.map((u) => u[0] * v[0] + u[1] * v[1] + u[2] * v[2]);
        const r = Math.sqrt(a * a + b * b), q = nearest(this.outlines, r, c);
        if (k < hinge.length && c > hinge[k]) {
          E += 0.5 * CONTACT_STIFFNESS * (c - hinge[k]) * (c - hinge[k]);
          for (let d = 0; d < 3; d++) g[3 * k + d] += CONTACT_STIFFNESS * (c - hinge[k]) * B[2][d];
        }
        E += pull * c;
        for (let d = 0; d < 3; d++) g[3 * k + d] += pull * B[2][d];
        if (q.d >= gap) continue;
        E += 0.5 * CONTACT_STIFFNESS * (gap - q.d) * (gap - q.d);
        const f = -CONTACT_STIFFNESS * (gap - q.d), fr = (f * q.nr) / (r || 1);
        for (let d = 0; d < 3; d++) g[3 * k + d] += fr * (a * B[0][d] + b * B[1][d]) + f * q.nz * B[2][d];
      }
      g.fill(0, 3 * n);
      return E;
    }, x0, { gtol: pull ? 100 * GTOL : GTOL, maxIter: 20000 });
  }
  private ids: number[] = [];
  private pulled = false;

  run(deadline = Infinity): 'running' | 'done' {
    for (;;) {
      if (!this.now) {
        const p = this.todo.shift();
        if (!p) return 'done';
        this.now = p; this.start(p); this.opt = this.problem(p, this.pull); this.pulled = true;
      }
      const opt = this.opt!, st = opt.run(deadline);
      this.ids.forEach((i, k) => { for (let d = 0; d < 3; d++) this.X[3 * i + d] = opt.x[3 * k + d]; });
      if (st === 'running') return 'running';
      this.iterations += opt.iter;
      if (this.pulled) { this.pulled = false; this.opt = this.problem(this.now, 0); continue; }
      this.converged &&= st === 'converged' || opt.gnorm <= 10 * GTOL;
      // the next part lies outside this one too: outside the space between it and the axis
      const line = [this.ring([...new Set(this.now.rounds[0].flatMap((i) => this.net.anchors[i]))]), ...this.now.rounds.map((ids) => this.ring(ids))].reverse();
      const top = line[line.length - 1], long = this.now.rounds.reduce((t, ids) => t + npMean(ids.map((i) => this.net.height[i])), 0);
      if (Math.sqrt((line[0].r - top.r) ** 2 + (line[0].z - top.z) ** 2) < BUNCHED * long) this.bunched.push(this.now.name);
      this.outlines.push([{ r: 0, z: line[0].z }, ...line, { r: 0, z: line[line.length - 1].z }]);
      this.now = null; this.opt = null;
    }
  }
}
