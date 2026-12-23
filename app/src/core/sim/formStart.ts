/**
 * Another start for the Free 3D view (createSim `start: 'form'`; docs/audit/2026-12-22-physics/P1_engine.md
 * E1, E2). Viewer only: `simulate()`, the blocked and table states, reports and the lab never use it.
 *
 * The energy is the shared one (physics.md §3); only where each round is put before it relaxes differs:
 *  - a cup, tube or closed form: each round on a circle of its own course length C_r / 2π, risen
 *    √(h² − ΔR²) above the round before (the growth of physics.md §4 lays a wall out flat first, and it
 *    buckles into a crumpled local minimum);
 *  - an oval or rectangle worked round a foundation chain (chain along x, nudge P6 along z only: y stays
 *    exactly 0 and the two halves lie in each other): an oval from its flat layout, a rectangle by the
 *    ordinary placement nudged in y as well as z.
 *
 * Both this and today's growth are solved, round by round, and the state of lower energy is kept, so no
 * round ends at a higher energy than without the option (up to FORM_MAX_NODES stitches; above, only today's). Deterministic (only +, −, ×, ÷, √ and detmath).
 *
 * The springs do not know the right side of the fabric from the wrong one: a shape and its mirror image have the
 * same energy, lengths and measures. Hollow pieces are shown with the right side of round 1 outside, as they are
 * made up (decision 133): the form climbs away from it, and a state that came out the other way is mirrored.
 */
import type { SimConfig } from '../params';
import { hyp, now } from './lbfgs';
import { dsin, npMean } from './detmath';
import { referenceEmbedding } from './embedding';
import { countsAsStitch, roundNodeIds, type Network } from './network';
import { GOLDEN, Grower, Placer, type GrowPhase } from './solve';

const TAU = 2 * Math.PI;
/** The form start is for pieces standing at least this much of their largest radius off the plane. */
export const FORM_MIN_RISE = 0.35;
/** Above this many stitches only today's growth runs: the other start about doubles the time (3150 stitches: 13 → 24 s). */
export const FORM_MAX_NODES = 4000;

export interface Form {
  /** the form's position of every particle, flat [3n] */
  X: Float64Array;
  /** per round: radius and height of its stitch tops */
  R: number[];
  Z: number[];
}

/** The piece as a surface of revolution read off its own rest lengths, or null when that has no meaning for it. */
export function formOf(net: Network, cfg: SimConfig): Form | null {
  const g = net.graph, cg = net.course, nR = g.rounds.length;
  if (net.project || net.outline || net.c2c || net.stadium || !cg || !nR) return null;
  if (net.spines.length || net.pointedLoops.length || g.rounds.some((r) => r.kind !== 'round')) return null;
  // the courses in working order: a chain ring is one of its own, below the round worked into it
  const ringOfRound = new Map<number, number>();
  for (const sp of g.spaces) if (sp.kind === 'ring' && sp.chains.length) {
    if (sp.mid || ringOfRound.size) return null;
    ringOfRound.set(sp.round, nR + sp.id);
  }
  const R: number[] = [], Z: number[] = [];
  const ring = { key: -1, R: 0, Z: 0 };
  let r0 = 0, z0 = 0, any = false;
  for (let r = 0; r < nR; r++) {
    const rk = ringOfRound.get(r);
    if (rk !== undefined) { ring.key = rk; ring.R = r0 = (cg.C.get(rk) ?? 0) / TAU; ring.Z = z0; any = true; }
    const st = roundNodeIds(g, r).filter((i) => countsAsStitch(g.nodes[i]));
    if (st.length) {
      const h = npMean(st.map((i) => net.height[i]));
      // a round fuller than a flat one goes no further out than its stitches reach
      const rr = any ? Math.min((cg.C.get(r) ?? 0) / TAU, r0 + h) : (cg.C.get(r) ?? 0) / TAU;
      if (any) z0 += Math.sqrt(Math.max(0, h * h - (rr - r0) * (rr - r0)));
      r0 = rr; any = true;
    }
    R.push(r0); Z.push(z0);
  }
  const emb = referenceEmbedding(net, nR - 1, cfg);
  const X = new Float64Array(3 * net.nParticles);
  const wbar = npMean(Array.from(net.width));
  const put = (p: number, rad: number, z: number) => {
    const x = emb.P[2 * p] - emb.centre[0], y = emb.P[2 * p + 1] - emb.centre[1], q = hyp(x, y);
    X[3 * p] = q > 1e-9 ? (rad * x) / q : 0;
    X[3 * p + 1] = q > 1e-9 ? (rad * y) / q : 0;
    X[3 * p + 2] = z + 0.2 * cfg.perturb_eps * wbar * dsin(GOLDEN * (p + 1));
  };
  for (let p = 0; p < net.nParticles; p++) if (Number.isNaN(emb.P[2 * p])) return null;
  for (let p = net.nNodes; p < net.nParticles; p++) put(p, 0, 0);
  for (let r = 0; r < nR; r++) {
    const ids = roundNodeIds(g, r);
    const Rb = r ? R[r - 1] : ring.R, Zb = r ? Z[r - 1] : ring.Z;
    // the turning chain a round begins with climbs from the round before to this one's tops
    const lead: number[] = [];
    for (const i of ids) { if (countsAsStitch(g.nodes[i])) break; if (g.nodes[i].type === 'ch' && cg.group[i] === r) lead.push(i); }
    for (const i of ids) {
      if (cg.isRing(cg.group[i])) { put(i, ring.R, ring.Z); continue; }
      const k = lead.indexOf(i);
      if (k >= 0) { const t = (k + 1) / (lead.length + 1); put(i, Rb + t * (R[r] - Rb), Zb + t * (Z[r] - Zb)); } else put(i, R[r], Z[r]);
    }
  }
  return { X, R, Z };
}

/**
 * Starts every round from the form of the whole piece so far, not from the relaxed round before (which carries
 * that state's own distortions along: the squat sphere fixture ends at 0.86 that way, 0.26 this way).
 */
class FormPlacer extends Placer {
  constructor(net: Network, cfg: SimConfig, private readonly form: Float64Array) { super(net, cfg); }

  override placeRound(r: number): number[] {
    const { net, X, form } = this;
    const added: number[] = [];
    for (let p = 0; p < net.nParticles; p++) {
      if (net.particleRound[p] > r) continue;
      if (net.particleRound[p] === r && p < net.nNodes) added.push(p);
      for (let d = 0; d < 3; d++) X[3 * p + d] = form[3 * p + d];
    }
    return added;
  }
}

/** The ordinary placement, nudged in y as well as z. */
class NudgePlacer extends Placer {
  constructor(net: Network, private readonly eps: number, cfg: SimConfig) { super(net, cfg); }

  override placeRound(r: number): number[] {
    const added = super.placeRound(r);
    if (added.length) {
      const w = npMean(added.map((i) => this.net.width[i]));
      for (const i of added) this.X[3 * i + 1] += this.eps * w * dsin(GOLDEN * (i + 1) + 0.5 * Math.PI);
    }
    return added;
  }
}

/** The piece laid flat as its reference layout draws it, with the placement's nudge in z. */
function flatLayout(net: Network, cfg: SimConfig): Float64Array {
  const e = referenceEmbedding(net, net.graph.rounds.length - 1, cfg);
  const wbar = npMean(Array.from(net.width));
  const X = new Float64Array(3 * net.nParticles);
  for (let p = 0; p < net.nParticles; p++) {
    X[3 * p] = e.P[2 * p];
    X[3 * p + 1] = e.P[2 * p + 1];
    X[3 * p + 2] = cfg.perturb_eps * wbar * dsin(GOLDEN * (p + 1));
  }
  return X;
}

/** The mirror image in the plane the piece was begun in: same energy, the other side of the fabric outside. */
const mirrored = (X: Float64Array): Float64Array => X.map((v, k) => (k % 3 === 2 ? -v : v));

/**
 * Tells whether the rounds 0…r of a state climb towards the right side of round 1, which is then inside: the sum over
 * neighbouring rounds of (mean area vector) · (step from middle to middle), each round read in the direction in
 * which it runs in the flat layout, right side up. Null when that layout cannot be drawn.
 */
export function wrongSideOut(net: Network, cfg: SimConfig): ((X: ArrayLike<number>, r: number) => boolean) | null {
  const g = net.graph;
  let P: ArrayLike<number>;
  try { P = referenceEmbedding(net, g.rounds.length - 1, cfg).P; } catch { return null; }
  const rounds = g.rounds.map((_, r) => roundNodeIds(g, r).filter((i) => countsAsStitch(g.nodes[i])));
  const way = rounds.map((ids) => {
    let a = 0;
    ids.forEach((i, k) => { const j = ids[(k + 1) % ids.length]; a += P[2 * i] * P[2 * j + 1] - P[2 * j] * P[2 * i + 1]; });
    return a < 0 ? -1 : 1;
  });
  if (way.length === 0 || rounds.some((ids) => ids.some((i) => !Number.isFinite(P[2 * i])))) return null;
  return (X, r) => {
    let climb = 0;
    let before: { a: number[]; c: number[] } | null = null;
    for (let q = 0; q <= r && q < rounds.length; q++) {
      const ids = rounds[q], n = ids.length;
      if (n < 3) continue;
      const c = [0, 0, 0], a = [0, 0, 0];
      for (const i of ids) for (let d = 0; d < 3; d++) c[d] += X[3 * i + d] / n;
      for (let k = 0; k < n; k++) {
        const u = 3 * ids[k], v = 3 * ids[(k + 1) % n];
        const ux = X[u] - c[0], uy = X[u + 1] - c[1], uz = X[u + 2] - c[2], vx = X[v] - c[0], vy = X[v + 1] - c[1], vz = X[v + 2] - c[2];
        a[0] += way[q] * (uy * vz - uz * vy); a[1] += way[q] * (uz * vx - ux * vz); a[2] += way[q] * (ux * vy - uy * vx);
      }
      if (before) for (let d = 0; d < 3; d++) climb += (before.a[d] + a[d]) * (c[d] - before.c[d]);
      before = { a, c };
    }
    return climb > 0;
  };
}

export type StartKind = 'form' | 'layout' | 'nudge';

/** Which other start suits the piece, or null: today's growth alone (also when its layout cannot be drawn). */
export function startFor(net: Network, cfg: SimConfig): { kind: StartKind; placer: Placer } | null {
  try { return pick(net, cfg); } catch { return null; }
}

function pick(net: Network, cfg: SimConfig): { kind: StartKind; placer: Placer } | null {
  const rounds = net.graph.rounds;
  if (net.project || rounds.length < 2 || net.nNodes > FORM_MAX_NODES) return null;
  if (rounds[0].kind === 'foundation') {
    // an oval grown with the nudge in y alone ends as a shallow dish (out of plane 0.6 of its radius, energy
    // 0.056 on the oval mat); from its flat layout it stays flat (0.04, 0.044)
    if (net.stadium && !net.outline) return { kind: 'layout', placer: new FormPlacer(net, cfg, flatLayout(net, cfg)) };
    return !net.outline && rounds.slice(1).every((r) => r.kind === 'round') ? { kind: 'nudge', placer: new NudgePlacer(net, cfg.perturb_eps, cfg) } : null;
  }
  const f = formOf(net, cfg);
  if (!f) return null;
  if (!(Math.max(...f.Z) - Math.min(...f.Z) >= FORM_MIN_RISE * Math.max(...f.R))) return null;
  return { kind: 'form', placer: new FormPlacer(net, cfg, mirrored(f.X)) };
}

/**
 * The other start's state is taken only when it is lower by this share: two crumples of the same energy
 * (open lace has many) are no reason to change the picture.
 */
export const FORM_MIN_GAIN = 0.02;
const better = (other: number, today: number) => other < (1 - FORM_MIN_GAIN) * today;

/** what createSim reads of a grower */
export interface FreeStates {
  readonly X: Float64Array;
  readonly snapshots: Float64Array[];
  readonly roundConverged: boolean[];
  readonly phase: GrowPhase;
  readonly energy: number;
  readonly converged: boolean;
  advance(deadline?: number): boolean;
}

/** Runs the other start and today's growth side by side; per round, and at the end, keeps the lower energy. */
export class BestStart implements FreeStates {
  readonly snapshots: Float64Array[] = [];
  readonly roundEnergies: number[] = [];
  readonly roundConverged: boolean[] = [];
  phase: GrowPhase = 'round';
  /** the finished piece is the other start's (false: today's) */
  usedOther = false;
  private final: Float64Array | null = null;

  /** `inside`: tells a state with the wrong side out (`wrongSideOut`); such a state is mirrored. Null: left as solved. */
  constructor(readonly today: Grower, readonly other: Grower, private readonly inside: ((X: ArrayLike<number>, r: number) => boolean) | null = null) {}

  private get best(): Grower { return this.usedOther ? this.other : this.today; }
  private faced(X: Float64Array, r: number): Float64Array { return this.inside?.(X, r) ? mirrored(X) : X; }
  get X(): Float64Array { return this.final ?? this.faced(this.other.X, this.other.round); }
  get energy(): number { return this.phase === 'done' ? this.best.energy : this.other.energy; }
  get converged(): boolean { return this.phase === 'done' && this.best.converged; }

  advance(deadline = Infinity): boolean {
    // the other start first, so what is on screen meanwhile is the likelier shape
    while (this.phase !== 'done') {
      const r = this.snapshots.length;
      const last = r > this.today.lastRound;
      for (const gr of [this.other, this.today]) {
        while (last ? gr.phase !== 'done' : gr.snapshots.length <= r) {
          // (short slices: a grower stops between rounds only at its deadline; slicing does not change its result)
          gr.advance(Math.min(deadline, now() + 2));
          if (deadline !== Infinity && now() >= deadline) return false;
        }
      }
      if (last) {
        this.usedOther = better(this.other.energy, this.today.energy);
        this.final = this.faced(this.best.X, this.today.lastRound);
        this.phase = 'done';
      } else {
        const b = better(this.other.roundEnergies[r], this.today.roundEnergies[r]) ? this.other : this.today;
        this.snapshots.push(this.faced(b.snapshots[r], r));
        this.roundEnergies.push(b.roundEnergies[r]);
        this.roundConverged.push(b.roundConverged[r]);
        if (r === this.today.lastRound) this.phase = 'final';
      }
    }
    return true;
  }
}
