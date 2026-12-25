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
import { ovalForm, ovalLength } from './ovalStart';
import { Lbfgs, now, springEnergy, type SpringSet } from './lbfgs';
import { npMean } from './detmath';
import { BEND_COURSE, COURSE, WALE, type Network } from './network';
import { Brim } from './brim';
import { Flap, flapPart, type FlapPart } from './flap';
import { Hanging, hungPart, type HungPart } from './skirt';
import { gather, scatter, subProblem } from './solve';
import { isToy, toySurfaces, type ToyReport } from './toy';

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

/**
 * What the filling holds its shape by: chords through the inside of the shape it was packed in, from stitch
 * to stitch, L their lengths there.
 */
export interface Chords { I: Int32Array; J: Int32Array; L: Float64Array }

/**
 * The filling's resistance to changing its shape (not its size), added to E and g:
 *
 *     E = ½ κ Σ (d − βL)² / L,  β = Σd / ΣL,
 *
 * d the chords' lengths now. β is the size at which the packed shape fits best (E is smallest over β), so the
 * gradient is the one with β held; a shape grown or shrunk evenly costs nothing. Never below zero.
 */
export function addShapeEnergy(c: Chords, kappa: number, x: ArrayLike<number>, g: Float64Array, E: number): number {
  const m = c.L.length;
  let D = 0, W = 0;
  const { I, J, L } = c, d = chordScratch.length < m ? (chordScratch = new Float64Array(m)) : chordScratch;
  for (let q = 0; q < m; q++) {
    const a = 3 * I[q], b = 3 * J[q], dx = x[a] - x[b], dy = x[a + 1] - x[b + 1], dz = x[a + 2] - x[b + 2];
    d[q] = Math.sqrt(dx * dx + dy * dy + dz * dz); D += d[q]; W += L[q];
  }
  const beta = D / W;
  let s = 0;
  for (let q = 0; q < m; q++) {
    const e = d[q] - beta * L[q], f = (kappa * e) / (L[q] * Math.max(d[q], 1e-12)), a = 3 * I[q], b = 3 * J[q];
    s += (e * e) / L[q];
    for (let k = 0; k < 3; k++) { const v = f * (x[a + k] - x[b + k]); g[a + k] += v; g[b + k] -= v; }
  }
  return E + 0.5 * kappa * s;
}
let chordScratch = new Float64Array(0);

/** Chords per stitch, the least length of one (stitch widths), and the points at which one is tested to lie inside. */
const CHORDS = 10, CHORD_MIN = 2.5, CHORD_TESTS = 7;
/**
 * The chords of a form (axis at x = cx, radius R and height Z of every round, positions X): from every stitch of `ids` to up to
 * CHORDS others, taken in an even deterministic order, as long as the straight line between them stays inside.
 */
export function chordsOf(ids: number[], X: ArrayLike<number>, cx: number, R: number[], Z: number[], w: number): Chords {
  const n = ids.length, I: number[] = [], J: number[] = [], L: number[] = [];
  // the form's radius at a height (Z never falls); the widest where a flat ring makes it many
  const lo = Z[0], hi = Z[Z.length - 1], N = 400, at = new Float64Array(N + 1);
  for (let k = 0; k <= N; k++) {
    const z = lo + (k / N) * (hi - lo);
    for (let r = 0; r < R.length; r++) if (Math.abs(Z[r] - z) <= (hi - lo) / (2 * N)) at[k] = Math.max(at[k], R[r]);
    for (let r = 0; r + 1 < R.length; r++) if (Z[r] <= z && z <= Z[r + 1] && Z[r + 1] > Z[r]) at[k] = Math.max(at[k], R[r] + ((z - Z[r]) / (Z[r + 1] - Z[r])) * (R[r + 1] - R[r]));
  }
  // odd step near the golden share of n: j runs once through every stitch
  const gcd = (a: number, b: number): number => (b ? gcd(b, a % b) : a);
  let step = Math.max(1, Math.round(0.6180339887 * n));
  while (gcd(step, n) > 1) step++;
  for (let a = 0; a < n; a++) {
    let got = 0;
    for (let t = 1; t < n && got < CHORDS; t++) {
      const b = (a + t * step) % n, p = 3 * ids[a], q = 3 * ids[b];
      const dx = X[q] - X[p], dy = X[q + 1] - X[p + 1], dz = X[q + 2] - X[p + 2], l = Math.sqrt(dx * dx + dy * dy + dz * dz);
      if (l < CHORD_MIN * w) continue;
      let inside = true;
      for (let k = 1; k <= CHORD_TESTS && inside; k++) {
        const s = k / (CHORD_TESTS + 1), x = X[p] - cx + s * dx, y = X[p + 1] + s * dy, z = X[p + 2] + s * dz;
        const r = at[Math.max(0, Math.min(N, Math.round(((z - lo) / (hi - lo || 1)) * N)))];
        inside = Math.sqrt(x * x + y * y) <= r - 0.05 * w;
      }
      if (inside) { I.push(ids[a]); J.push(ids[b]); L.push(l); got++; }
    }
  }
  return { I: Int32Array.from(I), J: Int32Array.from(J), L: Float64Array.from(L) };
}

/** One closed surface to fill, the springs its stretch is read on, and what the filling holds its shape by. */
export interface FillPart { surface: ClosedSurface; fabric: number[]; V0: number; chords?: Chords; /** shear stiffness of the filling over its pressure (0: like air) */ mu?: number; /** an open end to hold in one plane, sewn onto something flat (a round one lies nearly flat by itself, an oval arches) */ flat?: number[] }

/** The direction across a closed line of stitches (of the area it encloses). */
function acrossOf(ids: number[], x: ArrayLike<number>): number[] {
  const n = [0, 0, 0], c = [0, 1, 2].map((d) => npMean(ids.map((i) => x[3 * i + d])));
  ids.forEach((i, k) => {
    const j = ids[(k + 1) % ids.length], [a, b] = [i, j].map((q) => [0, 1, 2].map((d) => x[3 * q + d] - c[d]));
    n[0] += a[1] * b[2] - a[2] * b[1]; n[1] += a[2] * b[0] - a[0] * b[2]; n[2] += a[0] * b[1] - a[1] * b[0];
  });
  const l = Math.sqrt(n[0] * n[0] + n[1] * n[1] + n[2] * n[2]) || 1;
  return n.map((v) => v / l);
}
/** Holds the stitches `ids` in a plane across n: E = ½ k Σ ((x − mean)·n)², k 1. */
function addFlatEnergy(ids: number[], n: ArrayLike<number>, x: Float64Array, g: Float64Array, E: number): number {
  const t = ids.map((i) => x[3 * i] * n[0] + x[3 * i + 1] * n[1] + x[3 * i + 2] * n[2]), m = npMean(t);
  ids.forEach((i, k) => { E += 0.5 * (t[k] - m) * (t[k] - m); for (let d = 0; d < 3; d++) g[3 * i + d] += (t[k] - m) * n[d]; });
  return E;
}

/**
 * κ for a filling µ times as stiff in shear as the pressure it is packed to: G = µP, for the asked mean stretch s.
 *
 * An even stretch s needs 3PV = Σ kL·L·s·L over the fabric (the virial theorem). A small change of shape ε
 * (ε:ε, no change of volume) stores G·V·ε:ε, and on average over its directions the chords store κ·ΣL·ε:ε/15.
 * The volume drops out: κ = 5 µ s Σ kL·L² / ΣL(chords). So κ is known before the solve and does not change in it.
 */
export function shapeStiffness(s: SpringSet, p: FillPart, stretch: number): number {
  if (!p.mu || !p.chords?.L.length) return 0;
  let f = 0, l = 0;
  for (const q of p.fabric) f += s.kL[q] * s.L[q] * s.L[q];
  for (let q = 0; q < p.chords.L.length; q++) l += p.chords.L[q];
  return (5 * p.mu * stretch * f) / l;
}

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
        const kappa = this.parts.map((p) => shapeStiffness(this.springs, p, this.targets[this.at]));
        const up = this.parts.map((p) => (p.flat ? acrossOf(p.flat, this.x) : null));
        this.opt = new Lbfgs((x, g) => this.parts.reduce((E, p, k) => {
          let F = addFillEnergy(p.surface, x, g, E, p.V0, buf, this.k);
          if (p.flat) F = addFlatEnergy(p.flat, up[k]!, x, g, F);
          return kappa[k] ? addShapeEnergy(p.chords!, kappa[k], x, g, F) : F;
        }, springEnergy(this.springs, x, g)),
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
  /**
   * A hat: the first round of its brim (0-based). The filling ends at the round before, the band, which is held flat,
   * and the brim hangs on it. Only the maker of the design knows it: a brim is worked straight on from the band.
   */
  brim?: number;
  /**
   * The outline this one piece is known to come to, near enough (puff.ts): the filling begins there and at the stretch asked for, not
   * from the piece laid out by its counts. The end is the same, to a fraction of the solver's tolerance, in a third of the time or less.
   */
  from?: { rounds: { r: number; z: number }[]; over: number };
  /** The pattern's uneven rounds are meant to bend it (bent.ts), and a part sewn on at a slant leans at its seam, without a curve of its own (toy.ts). */
  asWorked?: boolean;
  /** the filling's shear stiffness over its pressure in every piece, for the audit; the app takes `packedStiffness` */
  mu?: number;
}

/**
 * Fibre filling is not air: it holds the shape it is packed in. Its shear stiffness G as a multiple of the
 * pressure P it is packed to, where a piece has a wide flat ring partway up.
 *
 * ASSUMED, not measured. A loose fibre mass is pressed together as P ~ (density)³ (van Wyk 1946), so its bulk
 * stiffness is 3P or more. A Poisson's ratio between 0 and 0.3 then puts G between 4.5P and 1.4P.
 */
export const PACKED_SHEAR = 3;
/** The flat ring (`flatRing`) at which that begins, and at which it is all there. Between them it grows smoothly. */
export const RING_FROM = 0.25, RING_FULL = 0.55;

/**
 * The widest flat ring partway up a piece (the underside of a mushroom cap), as a share of its widest radius.
 * R, Z: radius and height of every round of its own form. A step between two rounds counts for nothing where it
 * goes half as far out (or in) as up, and in full from 2.5 times as far. A disc at a closed end is not such a ring:
 * a person rolls the flat ends of a ball round, and a flat base domes.
 */
export function flatRing(R: ArrayLike<number>, Z: ArrayLike<number>, closedEnd: boolean): number {
  const n = R.length;
  const flat = (r: number) => (r + 1 < n ? Math.max(0, Math.min(1, Math.abs(R[r + 1] - R[r]) / Math.max(1e-9, Math.abs(Z[r + 1] - Z[r])) / 2 - 0.25)) : 0);
  let widest = 0, top = 0;
  for (let r = 0; r < n; r++) top = Math.max(top, R[r]);
  for (let r = 0; r + 1 < n;) {
    if (!flat(r)) { r++; continue; }
    const out = R[r + 1] > R[r];
    let e = r, w = 0;
    for (; flat(e) && R[e + 1] > R[e] === out; e++) w += flat(e) * Math.abs(R[e + 1] - R[e]);
    if (!(out ? r === 0 : closedEnd && e === n - 1)) widest = Math.max(widest, w);
    r = e;
  }
  return widest / top;
}
/** G/P of the filling of a piece with that flat ring: none for a ball, PACKED_SHEAR for a mushroom, no jump between. */
export function packedStiffness(ring: number): number {
  const t = Math.max(0, Math.min(1, (ring - RING_FROM) / (RING_FULL - RING_FROM)));
  return PACKED_SHEAR * t * t * (3 - 2 * t);
}

/** The form a piece is filled from: a surface of revolution, or an oval round its foundation chain. */
const bodyForm = (net: Network, cfg: SimConfig) => (net.stadium ? ovalForm(net, cfg) : formOf(net, cfg));

/** The closed surfaces of a piece, or of a project's pieces that close, or why there is none to fill. */
export function closedParts(net: Network, sewn = false, cfg: SimConfig = simConfig, brim?: number): { ok: true; surfaces: { surface: ClosedSurface; piece: number }[] } | { ok: false; reason: OpenReason; stitches?: number } {
  const one = (o: { from?: number; to?: number }, own: Network | undefined, mayLid: boolean): SurfaceResult => {
    const r = closedSurface(net, { ...o, sewn: true });
    if (!r.ok) return r;
    const f = own && bodyForm(own, cfg), last = r.surface.rounds[r.surface.rounds.length - 1];
    if (!f) return { ok: false, reason: 'order' };
    return r.surface.end === 'gathered' || mayLid ? r : { ok: false, reason: 'open', stitches: last.length };
  };
  const pieces = net.graph.pieces;
  // pieces sewn together: every open end lies on another piece
  if (isToy(net)) { const surfaces = toySurfaces(net); if (surfaces.length) return { ok: true, surfaces }; }
  if (!pieces?.length) {
    const r = one(brim ? { to: brim - 1 } : {}, net, sewn || !!brim);
    return r.ok ? { ok: true, surfaces: [{ surface: r.surface, piece: -1 }] } : r;
  }
  const surfaces: { surface: ClosedSurface; piece: number }[] = [];
  let why: { ok: false; reason: OpenReason; stitches?: number } = { ok: false, reason: 'start' };
  for (const P of pieces) {
    if (P.firstNode < 0) continue;
    const r = one({ from: P.firstRound, to: P.lastRound }, net.project?.nets[P.id]?.net, sewn && !P.worksInto?.length);
    if (r.ok) surfaces.push({ surface: r.surface, piece: P.id });
    else if (r.reason === 'open' || why.reason === 'start') why = r;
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
  /** parts hung on a filled body (skirt.ts), and those of them too narrow for the body, which fold up */
  hung: string[];
  bunched: string[];
  /** parts in rows that go on from an open edge (flap.ts): earflaps */
  flaps: string[];
  /** the filling holds a wide flat ring in shape (`packedStiffness`) */
  packed: boolean;
  /** closed pieces filled (side by side when more than one) */
  bodies: number;
  /** pieces sewn together into one object (toy.ts) */
  toy?: ToyReport;
  /** up: the way the work climbs, or away from the end that is sewn on */
  axis: [number, number, number];
}

/**
 * The start: each closed piece as the surface of revolution its own rest lengths ask for (formStart.ts),
 * mirrored if need be so that the right side of round 1 is outside (the volume positive); a piece worked into its stitches (a skirt) stands out from it.
 */
function startOf(net: Network, cfg: SimConfig, parts: { surface: ClosedSurface; piece: number }[]): { X: Float64Array; shift: number[] } | null {
  const X = new Float64Array(3 * net.nParticles).fill(NaN);
  /** where each piece's axis stands */
  const shift: number[] = [];
  let right = 0;
  for (const { surface, piece } of parts) {
    const pn = piece < 0 ? null : net.project?.nets[piece];
    if (piece >= 0 && !pn) return null;
    const f = bodyForm(pn ? pn.net : net, cfg);
    if (!f) return null;
    const Y = f.X, n = Y.length / 3;
    const Z = new Float64Array(X.length).fill(NaN);
    for (let p = 0; p < n; p++) { const q = pn ? pn.toGlobal[p] : p; for (let d = 0; d < 3; d++) Z[3 * q + d] = Y[3 * p + d]; }
    const sg = volume(surface, Z) < 0 ? -1 : 1;
    // several closed pieces stand side by side
    const R = Math.max(...f.R), dx = right ? right + 1.3 * R : 0;
    right = dx + 1.3 * R; shift.push(dx);
    for (let p = 0; p < n; p++) {
      const q = 3 * (pn ? pn.toGlobal[p] : p);
      if (Number.isNaN(Z[q])) continue;
      X[q] = sg * Z[q] + dx; X[q + 1] = Z[q + 1]; X[q + 2] = Z[q + 2];
    }
  }
  // an open piece that is sewn to nothing here (the wings that lie beside a bird) is not shown: it only needs some place
  const beside = new Uint8Array(net.nParticles);
  for (const P of net.graph.pieces ?? []) if (!parts.some((s) => s.piece === P.id)) for (const p of net.project?.nets[P.id]?.toGlobal ?? []) beside[p] = 1;
  const aside = (p: number) => { X[3 * p] = right; X[3 * p + 1] = X[3 * p + 2] = 0; };
  for (let i = 0; i < net.nNodes; i++) {
    if (!Number.isNaN(X[3 * i])) continue;
    const at = net.anchors[i].filter((a) => !Number.isNaN(X[3 * a]));
    const b = at.length ? at : i > 0 && !Number.isNaN(X[3 * i - 3]) ? [i - 1] : [];
    if (!b.length) { if (!beside[i]) return null; aside(i); continue; }
    const c = [0, 1, 2].map((d) => npMean(b.map((a) => X[3 * a + d])));
    const l = Math.sqrt(c[0] * c[0] + c[1] * c[1]) || 1, h = Math.max(net.height[i], 0.1);
    X[3 * i] = c[0] * (1 + h / l); X[3 * i + 1] = c[1] * (1 + h / l); X[3 * i + 2] = c[2];
  }
  for (let p = 0; p < net.nParticles; p++) if (Number.isNaN(X[3 * p])) { if (!beside[p]) return null; aside(p); }
  return { X, shift };
}

export interface StuffJob { /** its rounds do not lie round a straight axis (core/anything) */ bent?: true; run(deadline: number): 'running' | 'done'; positions(): Float64Array; converged(): boolean; report(): StuffReport; filling: Filling; surfaces: ClosedSurface[]; /** springs of a last round drawn shut */ gathered: Set<number> }

/** The filling's problem without the particles marked in `out`: springs, surfaces and chords renumbered; `idx`: which particle each is. */
function onlyThe(out: Uint8Array, s: SpringSet, parts: FillPart[], X: Float64Array): { springs: SpringSet; parts: FillPart[]; x: Float64Array; idx: Int32Array } {
  const idx = Int32Array.from(Array.from(out.keys()).filter((p) => !out[p])), to = new Int32Array(out.length).fill(-1);
  idx.forEach((p, k) => { to[p] = k; });
  const sel = Array.from(s.I.keys()).filter((q) => to[s.I[q]] >= 0 && to[s.J[q]] >= 0), at = new Map(sel.map((q, k) => [q, k])), ids = (v: number[]) => v.map((p) => to[p]);
  const springs: SpringSet = {
    n: idx.length, m: sel.length, I: Int32Array.from(sel, (q) => to[s.I[q]]), J: Int32Array.from(sel, (q) => to[s.J[q]]),
    L: Float64Array.from(sel, (q) => s.L[q]), kL: Float64Array.from(sel, (q) => s.kL[q]), slack: Uint8Array.from(sel, (q) => s.slack[q]),
  };
  return {
    springs, idx, x: gather(X, idx), parts: parts.map((p) => ({
      ...p, fabric: p.fabric.map((q) => at.get(q)!), flat: p.flat && ids(p.flat), chords: p.chords && { ...p.chords, I: p.chords.I.map((q) => to[q]), J: p.chords.J.map((q) => to[q]) },
      surface: { ...p.surface, tri: p.surface.tri.map((q) => to[q]), rounds: p.surface.rounds.map(ids), lids: p.surface.lids.map((l) => ({ ...l, rim: ids(l.rim) })) },
    })),
  };
}

/** Every round of a piece laid out round the z axis brought to its place in an outline; its stitches keep their angles, and a zigzag its depth. */
function blownUp(X: Float64Array, s: ClosedSurface, to: { r: number; z: number }[]) {
  const mid = s.rounds.map((ids) => npMean(ids.map((i) => X[3 * i + 2]))), up = mid[mid.length - 1] >= mid[0] ? 1 : -1;
  s.rounds.forEach((ids, k) => {
    const r = npMean(ids.map((i) => Math.sqrt(X[3 * i] * X[3 * i] + X[3 * i + 1] * X[3 * i + 1]))), f = to[k].r / Math.max(r, 1e-6);
    for (const i of ids) { X[3 * i] *= f; X[3 * i + 1] *= f; X[3 * i + 2] += up * to[k].z - mid[k]; }
  });
}

/** The stuffed state of the finished piece as a resumable job. Throws when nothing in it closes (ask `closedParts` first). */
export function setupStuffing(net: Network, cfg: SimConfig, o: StuffOptions): StuffJob {
  const c = closedParts(net, o.sewn, cfg, o.brim);
  if (!c.ok) throw new Error('This piece does not close, so it cannot be stuffed.');
  const start = startOf(net, cfg, c.surfaces);
  if (!start) throw new Error('The stuffed shape has no start for this piece.');
  const { X, shift } = start, known = o.from && c.surfaces.length === 1 && c.surfaces[0].piece < 0 && c.surfaces[0].surface.rounds.length === o.from.rounds.length ? o.from : null;
  if (known) blownUp(X, c.surfaces[0].surface, known.rounds);
  const { springs } = subProblem(net, new Uint8Array(net.nParticles).fill(1));
  // a skirt or brim worked all round a closed body is hung on it once it is filled (skirt.ts); any other piece
  // that does not close is left out. Meanwhile their springs pull on nothing.
  const out = new Uint8Array(net.nParticles), leftOut: string[] = [], hung: HungPart[] = [], flaps: FlapPart[] = [];
  for (const P of net.graph.pieces ?? []) {
    if (P.firstNode < 0 || c.surfaces.some((s) => s.piece === P.id)) continue;
    const h = hungPart(net, P.id);
    // (the contact takes the body for round: not on an oval)
    if (h && c.surfaces.some((s) => s.piece === h.into) && !net.project?.nets[h.into]?.net.stadium) hung.push(h);
    else {
      // worked in rows into the edge of a piece shown as if sewn on: it goes on from there (flap.ts)
      const f = flapPart(net, P.id);
      if (f && c.surfaces.some((s) => s.piece === f.into && s.surface.end === 'sewn')) flaps.push(f); else leftOut.push(P.name);
    }
    for (const p of net.project?.nets[P.id]?.toGlobal ?? []) out[p] = 1;
  }
  // a hat's brim: hung on the band afterwards (brim.ts)
  const brim = o.brim && c.surfaces[0].piece < 0 ? o.brim : 0;
  if (brim) for (let i = 0; i < net.nNodes; i++) if (net.graph.nodes[i].round >= brim) out[i] = 1;
  for (let q = 0; q < springs.m; q++) if (out[springs.I[q]] || out[springs.J[q]]) springs.kL[q] = 0;
  // (kL = k/L: only the length changes, never the constant k)
  const setLength = (q: number, L: number) => { springs.kL[q] *= springs.L[q] / L; springs.L[q] = L; };
  for (const { piece } of c.surfaces) {
    const own = piece < 0 ? net : net.project!.nets[piece]!.net, to = piece < 0 ? null : net.project!.nets[piece]!.toGlobal;
    if (!own.stadium) continue;
    const form = ovalForm(own, cfg)!.X, at = new Map<string, number>();
    for (let q = 0; q < own.m; q++) { const L = ovalLength(own, form, q); if (L !== null) at.set(`${own.kind[q]} ${to ? to[own.I[q]] : own.I[q]} ${to ? to[own.J[q]] : own.J[q]}`, L); }
    for (let q = 0; q < net.m; q++) { const L = at.get(`${net.kind[q]} ${net.I[q]} ${net.J[q]}`); if (L !== undefined) setLength(q, L); }
  }
  // a spiral runs on: the first stitch of a round stands beside the last one of the round before, one stitch on and not one
  // round up. The reference lays every round as a ring of its own, which makes that step up to 1.7 times too long, and the
  // fabric gapes there from the bottom to the top. (Round 1 is a closed ring pulled tight, and so is
  // a last round drawn shut: the spiral runs between them.)
  for (const { surface } of c.surfaces) for (let r = 2; r < surface.rounds.length - (surface.end === 'gathered' ? 1 : 0); r++) if (surface.spiral[r]) {
    const f = Math.min(...surface.rounds[r]), e = f - 1, run = (a: number, b: number) => { let L = 0; for (let i = a; i < b; i++) L += (net.width[i] + net.width[i + 1]) / 2; return L; };
    for (let q = 0; q < net.m; q++) {
      const a = net.I[q], b = net.J[q];
      if ((net.kind[q] === COURSE && a === e && b === f) || (net.kind[q] === BEND_COURSE && b === a + 2 && (a === e || a === e - 1))) setLength(q, run(a, b));
    }
  }
  // a last round drawn shut with the yarn end: its stitches sit one yarn thickness apart (a third of an
  // sc's width, as in the padded rounds), its last stitch beside its first
  const yarn = stitchParam(net.params, 'sc').width / 3;
  const extra: [number, number, number][] = [];
  const drawn = new Set<number>();
  for (const { surface } of c.surfaces) {
    // round 1 of a spiral stands on a ring pulled tight, so its last stitch stands beside its first as well
    const ring = surface.rounds[0], f = ring[0], e = ring[ring.length - 1];
    if (net.width[f] > 0 && surface.spiral[1]) extra.push([f, e, (net.width[f] + net.width[e]) / 2]);
    if (surface.end !== 'gathered') continue;
    const last = surface.rounds[surface.rounds.length - 1], r = net.particleRound[last[0]];
    for (let q = 0; q < net.m; q++) {
      if ((net.kind[q] !== COURSE && net.kind[q] !== BEND_COURSE) || net.particleRound[net.I[q]] !== r || net.particleRound[net.J[q]] !== r) continue;
      drawn.add(q);
      setLength(q, net.kind[q] === COURSE ? yarn : 2 * yarn);
    }
    const a = Math.min(...last), b = Math.max(...last);
    extra.push([a, b, yarn]);
  }
  const m = springs.m + extra.length, grown = (A: Float64Array, v: number[]) => { const B = new Float64Array(m); B.set(A); B.set(v, A.length); return B; };
  const all: SpringSet = {
    n: springs.n, m, L: grown(springs.L, extra.map((e) => e[2])), kL: grown(springs.kL, extra.map((e) => cfg.k_course / e[2])),
    I: Int32Array.from([...springs.I, ...extra.map((e) => e[0])]), J: Int32Array.from([...springs.J, ...extra.map((e) => e[1])]),
    slack: Uint8Array.from([...springs.slack, ...extra.map(() => 0)]),
  };
  const wbar = npMean(Array.from(net.width));
  const parts = c.surfaces.map(({ surface, piece }, k): FillPart => {
    const own = new Set(surface.rounds.flat()), fabric: number[] = [];
    for (const t of surface.tri) own.add(t);
    for (let q = 0; q < net.m; q++) if ((net.kind[q] === COURSE || net.kind[q] === WALE) && !net.slack[q] && !drawn.has(q) && own.has(net.I[q]) && own.has(net.J[q])) fabric.push(q);
    // the filling is packed in the piece's own form; a round drawn shut is not part of it
    const own1 = piece < 0 ? net : net.project!.nets[piece]!.net, f = bodyForm(own1, cfg)!, to = brim || f.R.length, R = f.R.slice(0, to), Z = f.Z.slice(0, to);
    const ids = surface.rounds.slice(0, surface.end === 'gathered' ? -1 : undefined).flat();
    const mu = own1.stadium ? 0 : o.mu ?? packedStiffness(flatRing(R, Z, surface.end === 'gathered'));
    return { surface, fabric, V0: 0, mu, flat: (own1.stadium || to < f.R.length) && surface.end === 'sewn' ? surface.rounds[surface.rounds.length - 1] : undefined, chords: mu ? chordsOf(ids, X, shift[k], R, Z, wbar) : undefined };
  });
  // (a brim's or a flap's stitches take no part in the filling: leaving them out of that solve saves up to half its time)
  const body = brim || flaps.length ? onlyThe(out, all, parts, X) : { springs: all, parts, x: X, idx: null };
  const filling = known ? new Filling(body.springs, body.parts, body.x, o.stretch, FILL_STIFFNESS, o.stretch) : new Filling(body.springs, body.parts, body.x, o.stretch);
  if (known) body.parts[0].V0 *= known.over;
  // the filled bodies, and from then on the parts hung on them
  let shown: Float64Array | null = null, hangs: (Hanging | Brim | Flap)[] = [], at = 0;
  const bodies = () => {
    if (body.idx) { const P = new Float64Array(3 * net.nParticles).fill(NaN); scatter(P, body.idx, filling.x); return P; }
    const P = Float64Array.from(filling.x);
    for (let p = 0; p < net.nParticles; p++) if (out[p]) P.fill(NaN, 3 * p, 3 * p + 3);
    return P;
  };
  const positions = () => (shown ? Float64Array.from(shown) : bodies());
  return {
    filling, surfaces: parts.map((p) => p.surface), gathered: drawn, positions,
    run(deadline) {
      if (filling.run(deadline) === 'running') return 'running';
      if (!shown) {
        const X = shown = bodies();
        hangs = c.surfaces.map(({ surface, piece }) => new Hanging(net, cfg, X, surface, hung.filter((h) => h.into === piece), yarn)).filter((_, k) => hung.some((h) => h.into === c.surfaces[k].piece));
        // the last round, and the direction across it, away from round 1
        const edge = (s: ClosedSurface) => { const band = s.rounds[s.rounds.length - 1], a = axisOf(s, X), n = acrossOf(band, X), way = n[0] * a[0] + n[1] * a[1] + n[2] * a[2] < 0 ? -1 : 1; return { band, up: n.map((v) => way * v) }; };
        if (brim) { const { band, up } = edge(c.surfaces[0].surface); hangs.push(new Brim(net, X, formOf(net, cfg)!, brim, band, up)); }
        for (const f of flaps) { const { band, up } = edge(c.surfaces.find((s) => s.piece === f.into)!.surface); hangs.push(new Flap(net, X, f, band, up)); }
      }
      for (; at < hangs.length; at++) if (hangs[at].run(deadline) === 'running') return 'running';
      return 'done';
    },
    converged: () => filling.converged && hangs.every((h) => h.converged),
    report() {
      const P = positions(), axis = axisOf(parts[0].surface, P);
      // sewn onto something flat, a piece stands on its open end
      if (parts[0].surface.end === 'sewn') for (let d = 0; d < 3; d++) axis[d] = -axis[d];
      return {
        asked: o.stretch, stretch: npMean(filling.stretches()), ...sizeAlong(P, net.nNodes, axis),
        volume: parts.reduce((s, p) => s + volume(p.surface, P), 0), crossings: parts.reduce((s, p) => s + selfCrossings(p.surface, P), 0),
        sewn: parts.some((p) => p.surface.end === 'sewn'), leftOut, hung: hung.map((h) => h.name), flaps: flaps.map((f) => f.name), bunched: hangs.flatMap((h) => ('bunched' in h ? h.bunched : [])),
        packed: parts.some((p) => !!p.mu), bodies: parts.length, axis,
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
