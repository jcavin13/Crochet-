/**
 * "Stuffed": a closed piece filled until its fabric is stretched by a stated amount (physics.md §7.5).
 * A viewer-level state, like the table (table.ts): `simulate()`, the blocked, table and free states,
 * the verdicts and the lab never use it.
 *
 * The filling is one bounded term per closed piece added to the shared spring energy,
 *
 *     E = ½ · k · V0 · (V/V0 − 1)²,
 *
 * V the volume inside the piece's closed surface (closedSurface.ts). A constant pressure (−P·V) has no
 * floor against linear springs and runs away; this is never below zero. V0 is not an input: it is
 * adjusted until the fabric's mean stretch is the one asked for, so the firmness is stated in what
 * can be measured (stretch of the fabric), never as a pressure, and k only sets how the solve gets there.
 *
 * Every solve first fills to FIRST_FILL and is then let down (or filled further) to the stretch
 * asked for. Filled that far, the piece ends in the same shape from every start tried; filled lightly
 * from the start it can keep a fold.
 */
import type { SimConfig } from '../params';
import { simConfig, stitchParam } from '../params';
import { axisOf, closedSurface, selfCrossings, volume, type ClosedSurface, type OpenReason, type SurfaceResult } from './closedSurface';
import { formOf } from './formStart';
import { Lbfgs, now, springEnergy, type SpringSet } from './lbfgs';
import { npMean } from './detmath';
import { BEND_COURSE, COURSE, WALE, type Network } from './network';
import { subProblem } from './solve';

/** Mean stretch of the fabric when stuffed. ASSUMED until swatch tasks 2 and 12 of the gauge sheet are measured. */
export const STUFFED_STRETCH = { light: 0.03, firm: 0.08 } as const;
export type Firmness = keyof typeof STUFFED_STRETCH;
/** Every piece is filled to this stretch first (see above). */
export const FIRST_FILL = 0.1;
/** Stiffness of the filling term (k_course per mm²): sets the solve's path, not its result. */
export const FILL_STIFFNESS = 0.02;
/** The stretch is met to within this much. */
export const STRETCH_TOL = 5e-4;
const GTOL_STEP = 1e-4, GTOL_LAST = 1e-5, MAX_STEPS = 14;

/** The filling term of one closed surface at positions x (flat [3n]), added to E and g; `buf` as long as x. */
export function addFillEnergy(s: ClosedSurface, x: Float64Array, g: Float64Array, E: number, V0: number, buf: Float64Array, k = FILL_STIFFNESS): number {
  buf.fill(0);
  const q = volume(s, x, buf) / V0 - 1, c = k * q;
  for (let i = 0; i < g.length; i++) g[i] += c * buf[i];
  return E + 0.5 * k * V0 * q * q;
}
/** The pressure the filling puts on the fabric at volume V (outward positive; force unit k_course × strain, per mm²). */
export const fillPressure = (V: number, V0: number, k = FILL_STIFFNESS) => k * (1 - V / V0);

/** Mean stretch of the springs `ids`: total length over total rest length, less one. */
export function meanStretch(s: SpringSet, x: ArrayLike<number>, ids: number[]): number {
  let d = 0, l = 0;
  for (const q of ids) {
    const a = 3 * s.I[q], b = 3 * s.J[q], dx = x[a] - x[b], dy = x[a + 1] - x[b + 1], dz = x[a + 2] - x[b + 2];
    d += Math.sqrt(dx * dx + dy * dy + dz * dz); l += s.L[q];
  }
  return d / l - 1;
}

/** One closed surface to fill, and the springs its stretch is read on. */
export interface FillPart { surface: ClosedSurface; fabric: number[]; V0: number }

/** Fills the surfaces of a spring set until each part's fabric is stretched as asked; resumable. */
export class Filling {
  x: Float64Array;
  converged = true;
  solves = 0;
  iterations = 0;
  done = false;
  private opt: Lbfgs | null = null;
  private readonly targets: number[];
  private at = 0;
  private steps = 0;
  private last = false;
  /** per part: the last two tries, ln V0 and the stretch reached */
  private tries: [number, number][][];

  constructor(readonly springs: SpringSet, readonly parts: FillPart[], x0: Float64Array, stretch: number, private readonly k = FILL_STIFFNESS, first = FIRST_FILL) {
    this.x = Float64Array.from(x0);
    this.targets = Math.abs(stretch - first) < STRETCH_TOL ? [stretch] : [first, stretch];
    for (const p of parts) p.V0 = Math.max(volume(p.surface, this.x), 1);
    this.tries = parts.map(() => []);
  }

  /** the stretch of each part now */
  stretches(): number[] { return this.parts.map((p) => meanStretch(this.springs, this.x, p.fabric)); }

  private next(target: number) {
    this.parts.forEach((p, k) => {
      const T = this.tries[k], s = meanStretch(this.springs, this.x, p.fabric);
      T.push([Math.log(p.V0), s]);
      if (T.length > 2) T.shift();
      const [u, v] = [T[T.length - 1], T[0]];
      const slope = T.length > 1 && Math.abs(u[0] - v[0]) > 1e-9 ? (u[1] - v[1]) / (u[0] - v[0]) : 1 / 3;
      // (a third of the volume's growth is the length's; far off that, the last two tries say little)
      p.V0 = Math.exp(u[0] + Math.max(-0.5, Math.min(0.5, (target - s) / Math.max(0.08, Math.min(1, slope)))));
    });
  }

  run(deadline = Infinity): 'running' | 'done' {
    const buf = new Float64Array(this.x.length);
    while (!this.done) {
      if (!this.opt) {
        this.opt = new Lbfgs((x, g) => this.parts.reduce((E, p) => addFillEnergy(p.surface, x, g, E, p.V0, buf, this.k), springEnergy(this.springs, x, g)),
          this.x, { gtol: this.last ? GTOL_LAST : GTOL_STEP, maxIter: 20000 });
      }
      const opt = this.opt, st = opt.run(deadline);
      this.x = opt.x;
      if (st === 'running') return 'running';
      this.solves++; this.iterations += opt.iter; this.opt = null;
      if (this.last) { this.converged = this.converged && (st === 'converged' || opt.gnorm <= 10 * GTOL_LAST); this.done = true; break; }
      const target = this.targets[this.at];
      // the first fill only has to get there roughly
      const tol = this.at < this.targets.length - 1 ? 0.01 : STRETCH_TOL;
      const off = Math.max(...this.stretches().map((s) => Math.abs(s - target)));
      if (off <= tol || this.steps >= MAX_STEPS) {
        if (off > tol && this.at === this.targets.length - 1) this.converged = false;
        this.steps = 0;
        if (this.at === this.targets.length - 1) { this.last = true; continue; }
        this.at++;
      }
      this.steps++;
      this.next(this.targets[this.at]);
      if (deadline !== Infinity && now() >= deadline) return 'running';
    }
    return 'done';
  }
}

export interface StuffOptions {
  /** mean stretch of the fabric */
  stretch: number;
  /** fill a piece whose last round is open, as if that round were sewn onto something flat */
  sewn?: boolean;
  /** fill a piece with a wide flat ring too (`flatRing`; for the audit, not offered in the app) */
  ring?: boolean;
}

/** A flat ring wider than this share of the widest round's radius is left out of the Stuffed view. */
const RING = 0.25;
/**
 * The widest flat ring partway up a piece, as a share of its widest radius: consecutive rounds of its own form
 * (radius R, height Z per round) that spread or draw in more than twice as far as they rise (within 27° of flat),
 * except a disc at a closed end. The underside of a mushroom cap: an even filling puffs it into a ball. Measured on
 * 40 shapes, balls, necks and stepped shoulders reach 0.20 and the mushrooms begin at 0.33.
 */
export function flatRing(R: ArrayLike<number>, Z: ArrayLike<number>, closedEnd: boolean): number {
  const n = R.length;
  const flat = (r: number) => r + 1 < n && Math.abs(R[r + 1] - R[r]) > 2 * Math.abs(Z[r + 1] - Z[r]);
  let widest = 0, top = 0;
  for (let r = 0; r < n; r++) top = Math.max(top, R[r]);
  for (let r = 0; r + 1 < n;) {
    if (!flat(r)) { r++; continue; }
    const out = R[r + 1] > R[r];
    let e = r + 1;
    while (flat(e) && R[e + 1] > R[e] === out) e++;
    if (!(out ? r === 0 : closedEnd && e === n - 1)) widest = Math.max(widest, Math.abs(R[e] - R[r]));
    r = e;
  }
  return widest / top;
}

/** The closed surfaces of a piece, or of a project's pieces that close, or why there is none to fill. */
export function closedParts(net: Network, sewn = false, cfg: SimConfig = simConfig, ring = false): { ok: true; surfaces: { surface: ClosedSurface; piece: number }[] } | { ok: false; reason: OpenReason; stitches?: number } {
  const one = (o: { from?: number; to?: number }, own: Network | undefined, mayLid: boolean): SurfaceResult => {
    const r = closedSurface(net, { ...o, sewn: true });
    if (!r.ok) return r;
    const f = own && formOf(own, cfg), last = r.surface.rounds[r.surface.rounds.length - 1];
    if (!f) return { ok: false, reason: 'order' };
    if (!ring && flatRing(f.R, f.Z, r.surface.end === 'gathered') > RING) return { ok: false, reason: 'ring' };
    return r.surface.end === 'gathered' || mayLid ? r : { ok: false, reason: 'open', stitches: last.length };
  };
  const pieces = net.graph.pieces;
  if (!pieces?.length) {
    const r = one({}, net, sewn);
    return r.ok ? { ok: true, surfaces: [{ surface: r.surface, piece: -1 }] } : r;
  }
  const surfaces: { surface: ClosedSurface; piece: number }[] = [];
  let why: { ok: false; reason: OpenReason; stitches?: number } = { ok: false, reason: 'start' };
  for (const P of pieces) {
    if (P.firstNode < 0) continue;
    const r = one({ from: P.firstRound, to: P.lastRound }, net.project?.nets[P.id]?.net, sewn && !P.worksInto?.length);
    if (r.ok) surfaces.push({ surface: r.surface, piece: P.id });
    else if (r.reason === 'open' || r.reason === 'ring' || why.reason === 'start') why = r;
  }
  return surfaces.length ? { ok: true, surfaces } : why;
}

export interface StuffReport {
  /** the stretch asked for, and the one reached (mean over the closed pieces) */
  asked: number;
  stretch: number;
  /** size over the whole of what is shown (mm): across the axis and along it */
  width: number;
  height: number;
  /** volume of the filling, mm³ */
  volume: number;
  /** pairs of places where a closed piece's fabric passes through itself (0 for every shape tried) */
  crossings: number;
  /** the last round was open and is drawn as if sewn onto something flat */
  sewn: boolean;
  /** pieces of the project that are not shown: they do not close by themselves (a skirt, a brim) */
  leftOut: string[];
  /** closed pieces filled (side by side when more than one) */
  bodies: number;
  /** up: the way the work climbs, or away from the end that is sewn on */
  axis: [number, number, number];
}

/**
 * The start: each closed piece as the surface of revolution its own rest lengths ask for (formStart.ts),
 * mirrored if need be so that the right side of round 1 is outside (the volume positive); a piece worked into its stitches (a skirt) stands out from it.
 */
function startOf(net: Network, cfg: SimConfig, parts: { surface: ClosedSurface; piece: number }[]): Float64Array | null {
  const X = new Float64Array(3 * net.nParticles).fill(NaN);
  let right = 0;
  for (const { surface, piece } of parts) {
    const pn = piece < 0 ? null : net.project?.nets[piece];
    if (piece >= 0 && !pn) return null;
    const f = formOf(pn ? pn.net : net, cfg);
    if (!f) return null;
    const Y = f.X, n = Y.length / 3;
    const Z = new Float64Array(X.length).fill(NaN);
    for (let p = 0; p < n; p++) { const q = pn ? pn.toGlobal[p] : p; for (let d = 0; d < 3; d++) Z[3 * q + d] = Y[3 * p + d]; }
    const sg = volume(surface, Z) < 0 ? -1 : 1;
    // several closed pieces stand side by side
    const R = Math.max(...f.R), dx = right ? right + 1.3 * R : 0;
    right = dx + 1.3 * R;
    for (let p = 0; p < n; p++) {
      const q = 3 * (pn ? pn.toGlobal[p] : p);
      if (Number.isNaN(Z[q])) continue;
      X[q] = sg * Z[q] + dx; X[q + 1] = Z[q + 1]; X[q + 2] = Z[q + 2];
    }
  }
  for (let i = 0; i < net.nNodes; i++) {
    if (!Number.isNaN(X[3 * i])) continue;
    const at = net.anchors[i].filter((a) => !Number.isNaN(X[3 * a]));
    const b = at.length ? at : i > 0 && !Number.isNaN(X[3 * i - 3]) ? [i - 1] : [];
    if (!b.length) return null;
    const c = [0, 1, 2].map((d) => npMean(b.map((a) => X[3 * a + d])));
    const l = Math.sqrt(c[0] * c[0] + c[1] * c[1]) || 1, h = Math.max(net.height[i], 0.1);
    X[3 * i] = c[0] * (1 + h / l); X[3 * i + 1] = c[1] * (1 + h / l); X[3 * i + 2] = c[2];
  }
  for (let p = 0; p < net.nParticles; p++) if (Number.isNaN(X[3 * p])) return null;
  return X;
}

export interface StuffJob { run(deadline: number): 'running' | 'done'; positions(): Float64Array; converged(): boolean; report(): StuffReport; filling: Filling; surfaces: ClosedSurface[]; /** springs of a last round drawn shut */ gathered: Set<number> }

/** The stuffed state of the finished piece as a resumable job. Throws when nothing in it closes (ask `closedParts` first). */
export function setupStuffing(net: Network, cfg: SimConfig, o: StuffOptions): StuffJob {
  const c = closedParts(net, o.sewn, cfg, o.ring);
  if (!c.ok) throw new Error('This piece does not close, so it cannot be stuffed.');
  const X = startOf(net, cfg, c.surfaces);
  if (!X) throw new Error('The stuffed shape has no start for this piece.');
  const { springs } = subProblem(net, new Uint8Array(net.nParticles).fill(1));
  // a skirt or brim worked into a closed body is left out: without contact between them it would sink into
  // the body. Its springs pull on nothing, and it is shown nowhere.
  const out = new Uint8Array(net.nParticles), leftOut: string[] = [];
  for (const P of net.graph.pieces ?? []) {
    if (P.firstNode < 0 || c.surfaces.some((s) => s.piece === P.id)) continue;
    leftOut.push(P.name);
    for (const p of net.project?.nets[P.id]?.toGlobal ?? []) out[p] = 1;
  }
  for (let q = 0; q < springs.m; q++) if (out[springs.I[q]] || out[springs.J[q]]) springs.kL[q] = 0;
  // a last round drawn shut with the yarn end: its stitches sit one yarn thickness apart (a third of an
  // sc's width, as in the padded rounds), its last stitch beside its first
  const yarn = stitchParam(net.params, 'sc').width / 3;
  const extra: [number, number][] = [];
  const drawn = new Set<number>();
  for (const { surface } of c.surfaces) {
    if (surface.end !== 'gathered') continue;
    const last = surface.rounds[surface.rounds.length - 1], r = net.particleRound[last[0]];
    for (let q = 0; q < net.m; q++) {
      if ((net.kind[q] !== COURSE && net.kind[q] !== BEND_COURSE) || net.particleRound[net.I[q]] !== r || net.particleRound[net.J[q]] !== r) continue;
      drawn.add(q);
      const L = net.kind[q] === COURSE ? yarn : 2 * yarn;
      springs.kL[q] *= springs.L[q] / L; springs.L[q] = L;
    }
    const a = Math.min(...last), b = Math.max(...last);
    extra.push([a, b]);
  }
  const m = springs.m + extra.length, grown = (A: Float64Array, v: number) => { const B = new Float64Array(m).fill(v); B.set(A); return B; };
  const all: SpringSet = {
    n: springs.n, m, L: grown(springs.L, yarn), kL: grown(springs.kL, cfg.k_course / yarn),
    I: Int32Array.from([...springs.I, ...extra.map((e) => e[0])]), J: Int32Array.from([...springs.J, ...extra.map((e) => e[1])]),
    slack: Uint8Array.from([...springs.slack, ...extra.map(() => 0)]),
  };
  const parts = c.surfaces.map(({ surface }): FillPart => {
    const own = new Set(surface.rounds.flat()), fabric: number[] = [];
    for (const t of surface.tri) own.add(t);
    for (let q = 0; q < net.m; q++) if ((net.kind[q] === COURSE || net.kind[q] === WALE) && !net.slack[q] && !drawn.has(q) && own.has(net.I[q]) && own.has(net.J[q])) fabric.push(q);
    return { surface, fabric, V0: 0 };
  });
  const filling = new Filling(all, parts, X, o.stretch);
  const positions = () => { const P = Float64Array.from(filling.x); for (let p = 0; p < net.nParticles; p++) if (out[p]) P.fill(NaN, 3 * p, 3 * p + 3); return P; };
  return {
    filling, surfaces: parts.map((p) => p.surface), gathered: drawn, positions,
    run: (deadline) => filling.run(deadline),
    converged: () => filling.converged,
    report() {
      const P = positions(), axis = axisOf(parts[0].surface, P);
      // sewn onto something flat, a piece stands on its open end
      if (parts[0].surface.end === 'sewn') for (let d = 0; d < 3; d++) axis[d] = -axis[d];
      return {
        asked: o.stretch, stretch: npMean(filling.stretches()), ...sizeAlong(P, net.nNodes, axis),
        volume: parts.reduce((s, p) => s + volume(p.surface, P), 0), crossings: parts.reduce((s, p) => s + selfCrossings(p.surface, P), 0),
        sewn: parts.some((p) => p.surface.end === 'sewn'), leftOut, bodies: parts.length, axis,
      };
    },
  };
}

/** Height along the axis, and the widest distance across it (over directions 6° apart). */
function sizeAlong(X: Float64Array, n: number, ax: [number, number, number]): { width: number; height: number } {
  const u0 = Math.abs(ax[0]) < 0.9 ? [1 - ax[0] * ax[0], -ax[0] * ax[1], -ax[0] * ax[2]] : [-ax[0] * ax[1], 1 - ax[1] * ax[1], -ax[1] * ax[2]];
  const l = Math.sqrt(u0[0] * u0[0] + u0[1] * u0[1] + u0[2] * u0[2]), u = u0.map((v) => v / l);
  const w = [ax[1] * u[2] - ax[2] * u[1], ax[2] * u[0] - ax[0] * u[2], ax[0] * u[1] - ax[1] * u[0]];
  const span = (v: number[]) => { let lo = Infinity, hi = -Infinity; for (let i = 0; i < n; i++) { if (Number.isNaN(X[3 * i])) continue; const t = v[0] * X[3 * i] + v[1] * X[3 * i + 1] + v[2] * X[3 * i + 2]; lo = Math.min(lo, t); hi = Math.max(hi, t); } return hi - lo; };
  let width = 0;
  for (let k = 0; k < 30; k++) { const a = (k * Math.PI) / 30, c = Math.cos(a), s = Math.sin(a); width = Math.max(width, span(u.map((v, d) => c * v + s * w[d]))); }
  return { width, height: span(ax) };
}
