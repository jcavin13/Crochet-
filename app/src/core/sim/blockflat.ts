/**
 * Blocking from the reference embedding (spec/physics.md §7; port of `crolab.blocking.block_flat`).
 *
 * Start from the reference embedding (embedding.ts) — not from the crumpled free relaxation — pin
 * what a blocker pins (selectPins), and search the smallest pin-out size s at which no round's fabric
 * is compressed beyond `compression_tol`; each solve relaxes the piece in the plane with the pins
 * fixed (L-BFGS on the same spring network; tension-only chains stay tension-only). The blocking
 * verdict (`blocks flat` / `firm pinning` / `will not block flat`) and per-round strains come from
 * the state at that size. Resumable (`run(deadline)`) so the viewer never blocks.
 */
import { simConfig as defaultConfig, type SimConfig } from '../params';
import { Lbfgs, type LbfgsStatus, now as clock, springEnergy2, type SpringSet } from './lbfgs';
import { COURSE, FAN_ON_LOOP, WALE, countsAsStitch, type Network } from './network';
import { onArm } from './spine';
import { vectors, type Vectors } from './fastpass';
import { rowFit } from './shawl';
import { c2cUnlaid } from './c2c';
import { analyzeFlatness, midRingCovers } from '../flatness';
import { blockingConfig, pinRound, pinTargets, referenceEmbedding, segCross, selectPins, travelNodes, type Embedding, type PinMode, type Pins } from './embedding';

/** setupFlatBlock's error when the reference embedding leaves the piece undrawn or unpinned. */
export const NO_LAYOUT = 'blocking from the reference: the chart layout does not draw this piece (no verdict)';
/** (7.9) the sizes a shawl is tried at, as shares of its drawing; how closely it is solved, in how many steps its size is found, and how many past steps the solver looks back on */
export const SHAWL_S_MIN = 0.9, SHAWL_S_MAX = 1.2, SHAWL_GTOL = 3e-4, SHAWL_STEPS = 4, SHAWL_PAIRS = 8;

/**
 * 'not judged' (audit 2026-12-08): no round of the piece could be judged — every round with stitches
 * is worked into a ring, or has nothing to measure its course by. Never read as 'blocks flat'.
 */
export interface Disagreement { round: number; countClass: 'flat' | 'cup' | 'ruffle'; e: number }

export type FlatVerdict = 'blocks flat' | 'firm pinning' | 'will not block flat' | 'not judged';
export type FlatReason = '' | 'ruffle' | 'folds' | 'stretch' | 'cup' | 'full' | 'rings';

export interface RoundStrain {
  round: number;
  /** length-weighted strain of the round's fabric course (null: nothing to measure) */
  course: number | null;
  /**
   * (audit 2026-12-08; audit 2 §6) the crowding of its chain bars (`chainBars`, `barStrain`): Σ of
   * each bar's end stitches pushed into each other (a single chain's spacer shortened), over Σ of
   * what they need — a compression, ≤ 0; null when the round has no bars. Judged together with
   * `course` (the more compressed of the two, `judgedCompression`).
   */
  bars: number | null;
  /** a round with both: its fabric course and its bars together, length-weighted (Σ excess / Σ length); null otherwise */
  whole: number | null;
  /** the most a taut bar's chain is pulled past its nominal length (null: no taut bar) — reported, not judged */
  barStretch: number | null;
  /** the most a taut bar's ends are drawn into each other, as a share of what they need (≤ 0; null: no taut bar) — reported, not judged */
  barTautCrowd: number | null;
  /** how many of its bars the design draws as loops (`ChainBar.loop`: neither their crowding nor their length is judged) */
  longBars: number;
  /** of its stitches' wales */
  wale: number | null;
  /** of its chain loops (tension-only; for information) */
  loops: number | null;
  /** judged by the verdict (rounds worked into a ring are reported, not judged) */
  judged: boolean;
}

/** (audit 2026-12-08) a round the verdict could not judge, and why. */
export interface NotJudged { round: number; why: 'ring' | 'loops' | 'unmeasured' | 'taut chains' | 'loop length' }

/**
 * One blocked solve. `converged`: the optimiser met gtol, or stopped with its largest gradient
 * component within 10 × gtol (`loose` then says so; audit 2026-12-08); `gnorm` that component.
 */
export interface FlatSolve { s: number; compression: number; stretch: number; iters: number; converged: boolean; loose: boolean; gnorm: number; ms: number; pull: number; status: SolveStatus }

/** How a blocked solve ended (2026-12-10): met its tolerance, its line search failed, or it hit the iteration cap. */
export type SolveStatus = 'converged' | 'line search' | 'iteration cap' | 'running';
const STATUS_WORD: Record<LbfgsStatus, SolveStatus> = { converged: 'converged', stalled: 'line search', maxiter: 'iteration cap', running: 'running' };

/**
 * (2026-12-10) Evaluations allowed per line search of the blocked solve (the optimiser's default 20).
 * A line search that needs more has failed at 20 (memory refreshed, then `stalled`); raising the cap
 * changes nothing for a solve whose line searches all end within 20. Port: crolab.blocking.LINE_SEARCH_MAX.
 */
export const LINE_SEARCH_MAX = 50;


/**
 * (2026-12-10) The blocked result's convergence report (= crolab.blocking.convergence_report): the
 * shown solve's success flag (within 10 × gtol counts), its final largest gradient component over the
 * free coordinates relative to the pins' taut force f_taut = k_course × chain stiffness × taut_strain,
 * its iterations and how it ended; and over every solve
 * of the search how many there were and how many converged (each step's choice rests on one).
 */
export interface FlatConvergence { converged: boolean; gradRel: number; iters: number; status: SolveStatus; solves: number; solvesConverged: number }

export interface FlatBlockResult {
  verdict: FlatVerdict;
  reason: FlatReason;
  message: string;
  /** pin-out size relative to the reference embedding (null: still compressed at s_max) */
  s: number | null;
  /** the pin-out size of the shown state (s, or s_max when no size works; audit 2026-12-08) */
  shownS: number;
  /**
   * natural size: the smallest pin-out size at which the pins are taut (pull outward with the force
   * that stretches a chain by taut_strain), relative to the reference embedding; `naturalBound`: it is
   * the end of the range searched (min: taut already at s_min — the natural size may be smaller;
   * ref: never taut up to s_max, the reference size is used)
   */
  natural: number;
  naturalBound: 'min' | 'ref' | null;
  /** max(s* ÷ natural − 1, largest judged course stretch at s*, pressed compression): what the blocker has to
   *  stretch beyond the natural size; with no s* (stays too full), a lower bound: the largest stretch tried */
  needed: number;
  neededRound: number;
  stretch: number; stretchRound: number;
  compression: number; compressionRound: number;
  /** N29: the waviest judged round's outline excess over its reference shape, at the shown size and at the natural size */
  wave: number; waveRound: number; naturalWave: number; naturalWaveRound: number;
  rounds: RoundStrain[];
  /** [3 nParticles] blocked positions (z = 0, a crocheted seam's stitches above it, N53; NaN: not made) */
  positions: Float64Array;
  /** pins at the shown size: node and target (x, y) */
  pins: { node: number; x: number; y: number }[];
  pinMode: PinMode;
  /** (N54) drawn with the strip's two ends sewn together, which the pattern does not say */
  sewnEnds: boolean;
  repeats: number;
  symmetric: boolean;
  valleys: boolean;
  solves: FlatSolve[];
  /** the shown solve converged (see FlatSolve: within 10 × gtol counts, `convergedLoose` says so) */
  converged: boolean;
  convergedLoose: boolean;
  /** (2026-12-10) the convergence report; the blocked view says the verdict is uncertain when it did not converge */
  convergence: FlatConvergence;
  /** (audit 2026-12-08) rounds not judged, and why; the message names them */
  notJudged: NotJudged[];
  /** (7.9) a shawl: its rows are judged by how long they are for their place, those in `notJudged` too */
  byLength?: true;
  /** (7.9) a shawl: how many of `pins`, the last ones, are row ends on the wire along the long edge */
  wire?: number;
  /**
   * (2026-12-09) where the blocked verdict and the analytic stitch-count rule (flatness v0.4.4)
   * disagree — the sim says the piece blocks (flat or with firm pinning) and the count rule classes a
   * judged round ruffle or cup, or the sim says it will not and the count rule calls every judged
   * round flat. It changes no verdict; the message says so. e: the count rule's relative excess.
   */
  disagrees: Disagreement[];
  ms: number;
  /** per round: [crossing pairs, segments] of its fabric course in the shown state */
  crossings: Map<number, [number, number]>;
  embedding: Embedding;
}

/**
 * N53 (2026-12-23): the crocheted seam stitches of a project that stand up out of the blocked plane: worked through
 * both edges, which touch (the base tie of N14), a stitch of its own height has no room between them, so it stands over
 * the join as a ridge. [stitch, its two anchors], flattened. A slip stitch has no post to stand on (a slip-stitch seam, a
 * sewn one's thread): it lies on the join as before. A pinned stitch lies where its pin is.
 */
export function standingSeams(net: Network, inc: Uint8Array, pinned: Uint8Array): Int32Array {
  const out: number[] = [], seam = net.project?.seam;
  if (seam) for (let i = 0; i < net.nNodes; i++) {
    const [a, b] = net.anchors[i];
    if (seam[i] && inc[i] && !pinned[i] && net.graph.nodes[i].type !== 'slst' && net.anchors[i].length === 2 && a < net.nNodes && b < net.nNodes && inc[a] && inc[b] && !seam[a] && !seam[b]) out.push(i, a, b);
  }
  return Int32Array.from(out);
}

/** Rounds whose counting stitches are all worked into a ring (reported, not judged; physics.md §7.3). */
export function ringRounds(net: Network): Set<number> {
  const g = net.graph;
  const out = new Set<number>();
  g.rounds.forEach((rd, r) => {
    const st: number[] = [];
    for (let i = rd.first; i >= 0 && i <= rd.last; i++) if (countsAsStitch(g.nodes[i])) st.push(i);
    if (st.length && st.every((i) => g.nodes[i].into.some((a) => 'space' in a && g.spaces[a.space].kind === 'ring'))) out.add(r);
  });
  return out;
}

/**
 * Fan contact (physics.md §7.3, 2026-12-05). Pairs of consecutive stitch tops (a, b) of a round, at
 * least one of them a stitch of a fan on a chain loop (N18: FAN_ON_LOOP counting stitches worked
 * into one chain space), a stitch worked into a loop's chain itself (N33), or a stitch worked into either,
 * with their bases (first anchors) p, q. About the midpoint m of their
 * bases the reference embedding turns from a's top to b's in the round's direction σ (the sign of its
 * angular sweep about the centre); the blocked solves keep that order: a fan's cells cannot turn
 * inside out, a fan cannot swing over its neighbour or curl past its own loop. Pieces drawn on
 * circles only.
 */
export interface OrderPairs { a: Int32Array; b: Int32Array; p: Int32Array; q: Int32Array; sigma: Float64Array; rho: Float64Array; k: Float64Array; thc: Float64Array }

/**
 * (audit 2026-12-08) the angle beyond which a pair's forward turn pays too: the penalty rises from 0
 * at thc to its turned-back value at ±π, so it is continuous across atan2's branch cut (a pair turned
 * back past −π no longer drops to 0). At least 3π/4 and half way from the pair's reference turn to π.
 */
export const orderTurnCap = (th0: number) => Math.min(Math.PI - 0.01, Math.max(0.75 * Math.PI, 0.5 * (th0 + Math.PI)));

/** Stitches of fans on chain loops (N20): counting stitches worked into a chain space that holds >= FAN_ON_LOOP of them, more than its chains. */
export function fanStitches(net: Network): Set<number> {
  const g = net.graph, n = net.nNodes;
  const members = new Map<number, number[]>();
  for (let i = 0; i < n; i++) {
    if (!countsAsStitch(g.nodes[i])) continue;
    const ks = new Set<number>();
    for (const a of g.nodes[i].into) if ('space' in a && g.spaces[a.space].kind === 'chsp' && g.spaces[a.space].chains.length) ks.add(a.space);
    for (const k of ks) { if (!members.has(k)) members.set(k, []); members.get(k)!.push(i); }
  }
  const out = new Set<number>();
  // fuller than its loop (N20): a loop filled stitch for chain lies along its chain
  for (const [k, m] of members) if (m.length >= FAN_ON_LOOP && m.length > g.spaces[k].chains.length) for (const i of m) out.add(i);
  return out;
}

const turn = (P: ArrayLike<number>, a: number, b: number, p: number, q: number, sg: number, st = 2) => {
  const mx = 0.5 * (P[st * p] + P[st * q]), my = 0.5 * (P[st * p + 1] + P[st * q + 1]);
  const ux = P[st * a] - mx, uy = P[st * a + 1] - my, vx = P[st * b] - mx, vy = P[st * b + 1] - my;
  return Math.atan2(sg * (ux * vy - uy * vx), ux * vx + uy * vy);
};

export function orderPairs(net: Network, emb: Embedding, inc: Uint8Array, kOrder: number, contact?: BarPairs): OrderPairs {
  const g = net.graph, n = net.nNodes;
  const A: number[] = [], B: number[] = [], Pa: number[] = [], Qb: number[] = [], S: number[] = [], R: number[] = [], K: number[] = [], TC: number[] = [];
  const done = (): OrderPairs => ({ a: Int32Array.from(A), b: Int32Array.from(B), p: Int32Array.from(Pa), q: Int32Array.from(Qb), sigma: Float64Array.from(S), rho: Float64Array.from(R), k: Float64Array.from(K), thc: Float64Array.from(TC) });
  if (emb.kind !== 'circle' || net.project || !(kOrder > 0)) return done();
  // … and (N33) the stitches worked into a loop's chains one by one: a solid stretch across the loop
  const fans = fanStitches(net);
  if (net.borne) for (let i = 0; i < n; i++) if (countsAsStitch(g.nodes[i]) && g.nodes[i].into.some((x) => 'node' in x && net.borne![x.node])) fans.add(i);
  if (!fans.size) return done();
  const held = new Set<string>();
  if (contact) for (let k = 0; k < contact.a.length; k++) held.add(`${contact.a[k]},${contact.b[k]}`);
  const near = (i: number) => fans.has(i) || net.anchors[i].some((p) => fans.has(p));
  const trav = travelNodes(g);
  const arm = new Set<number>();
  for (const sp of net.spines) for (const x of sp.pos.keys()) arm.add(x);
  for (const pl of net.pointedLoops) for (const x of pl.pos.keys()) arm.add(x);
  const P = emb.P, [cx, cy] = emb.centre;
  const ang = (i: number) => Math.atan2(P[2 * i + 1] - cy, P[2 * i] - cx);
  g.rounds.forEach((rd) => {
    if (rd.first < 0) return;
    const st: number[] = [];
    for (let i = rd.first; i <= rd.last && i < n; i++) {
      if (inc[i] && countsAsStitch(g.nodes[i]) && !trav.has(i) && !arm.has(i) && net.anchors[i].length && inc[net.anchors[i][0]]) st.push(i);
    }
    if (st.length < 3 || !st.some(near)) return;
    let tot = 0;
    for (let q = 0; q + 1 < st.length; q++) {
      let d = ang(st[q + 1]) - ang(st[q]);
      d -= 2 * Math.PI * Math.round(d / (2 * Math.PI));
      tot += d;
    }
    const sigma = tot < 0 ? -1 : 1;
    for (let q = 0; q < st.length; q++) {
      const a = st[q], b = st[(q + 1) % st.length];
      if (!(near(a) || near(b))) continue;
      // a pair joined by a chain bar is held by bar contact instead (one contact energy per pair)
      if (held.has(`${a},${b}`) || held.has(`${b},${a}`)) continue;
      const m1 = net.anchors[a][0], m2 = net.anchors[b][0];
      const th0 = turn(P, a, b, m1, m2, sigma);
      if (th0 > 0) {
        A.push(a); B.push(b); Pa.push(m1); Qb.push(m2); S.push(sigma); TC.push(orderTurnCap(th0));
        const mx = 0.5 * (P[2 * m1] + P[2 * m2]), my = 0.5 * (P[2 * m1 + 1] + P[2 * m2 + 1]);
        R.push(0.5 * (Math.sqrt((P[2 * a] - mx) ** 2 + (P[2 * a + 1] - my) ** 2) + Math.sqrt((P[2 * b] - mx) ** 2 + (P[2 * b + 1] - my) ** 2)));
        K.push(kOrder / (0.5 * (net.width[a] + net.width[b])));
      }
    }
  });
  return done();
}

/**
 * The contact energy of `orderPairs` at pin-out size s, added to its gradient G ([stride·N]):
 * ½·k·(s·ρ·θ)² for a pair turned back past its neighbour (σ·θ < 0, θ the angle from a's top to b's
 * about the midpoint of their bases, ρ the pair's mean reference distance from it), 0 otherwise — a
 * course spring's stiffness (times order_stiffness) on the arc it is turned back. (audit 2026-12-08)
 * Past θc (`orderTurnCap`) a forward turn pays ½·k·(s·ρ)²·π²·((θ − θc)/(π − θc))², which meets the
 * turned-back value at θ = ±π: no drop to 0 across atan2's branch cut.
 */
/**
 * Bar contact (2026-12-09, physics.md §7.3): the two stitches at the ends of every chain bar
 * (`chainBars`) cannot come closer than the room they take, need = (w_a + w_b)/2 — a one-sided
 * repulsion ½·k·(need − chord)² when chord < need, 0 otherwise, k = k_course·order_stiffness/need
 * (the fan-contact constant: a course spring's stiffness per mm of the pair's width, times
 * order_stiffness). With it a slack bar's chord is set by a force, not left wherever the solver put it.
 */
export interface BarPairs { a: Int32Array; b: Int32Array; need: Float64Array; k: Float64Array }

export function barPairs(net: Network, bars: Map<number, ChainBar[]>, kContact: number): BarPairs {
  const A: number[] = [], B: number[] = [], Nd: number[] = [], K: number[] = [];
  if (kContact > 0) for (const bs of bars.values()) for (const { a, b } of bs) {
    const need = 0.5 * (net.width[a] + net.width[b]);
    if (!(need > 0)) continue;
    A.push(a); B.push(b); Nd.push(need); K.push(kContact / need);
  }
  return { a: Int32Array.from(A), b: Int32Array.from(B), need: Float64Array.from(Nd), k: Float64Array.from(K) };
}

/** The contact energy of `barPairs`, added to its gradient G ([stride·N]). */
export function barEnergy(bp: BarPairs, X: ArrayLike<number>, G: Float64Array, stride = 3): number {
  let E = 0;
  for (let k = 0; k < bp.a.length; k++) {
    const a = bp.a[k], b = bp.b[k];
    const dx = X[stride * b] - X[stride * a], dy = X[stride * b + 1] - X[stride * a + 1];
    const d = Math.sqrt(dx * dx + dy * dy);
    const gap = bp.need[k] - d;
    if (!(gap > 0)) continue;
    E += 0.5 * bp.k[k] * gap * gap;
    if (d < 1e-12) continue;
    // dE/dX_b = −k·gap·(X_b − X_a)/d, dE/dX_a = −dE/dX_b
    const f = (bp.k[k] * gap) / d;
    G[stride * b] -= f * dx; G[stride * b + 1] -= f * dy;
    G[stride * a] += f * dx; G[stride * a + 1] += f * dy;
  }
  return E;
}

/**
 * (2026-12-10, physics.md §7.3) The order contact fades in over the first ORDER_FADE·s·ρ of each
 * arm's length: a top within half its drawn reach of its pair's pivot m (the midpoint of the two
 * bases) has no meaningful turn about m. Without the fade the energy jumps where a top crosses m
 * (θ flips by π) and its gradient grows as 1/|u|: the solve stalled there (issues P18).
 * Port: `crolab.blocking.ORDER_FADE`.
 */
export const ORDER_FADE = 0.5;

/** ψ(r/d) = smoothstep 3t² − 2t³ (t = min(r/d, 1)) and dψ/dr: 0 at r = 0, 1 from r = d, both with zero slope. */
export function orderFade(r: number, d: number): [number, number] {
  const t = Math.min(r / d, 1);
  return [t * t * (3 - 2 * t), (6 * t * (1 - t)) / d];
}

/**
 * Fan-order contact energy at pin-out size s, its gradient added into G: per pair f(θ)·ψ(|u|/δ)·ψ(|v|/δ),
 * u = a − m, v = b − m, δ = ORDER_FADE·s·ρ; f = ½·k·(s·ρ·θ)² turned back (σθ < 0), past the forward
 * cap θc ½·k·(s·ρ)²·π²·((θ − θc)/(π − θc))², else 0.
 */
export function orderEnergy(op: OrderPairs, X: ArrayLike<number>, G: Float64Array, s: number, stride = 3): number {
  let E = 0;
  for (let k = 0; k < op.a.length; k++) {
    const a = op.a[k], b = op.b[k], p = op.p[k], q = op.q[k], sg = op.sigma[k];
    const mx = 0.5 * (X[stride * p] + X[stride * q]), my = 0.5 * (X[stride * p + 1] + X[stride * q + 1]);
    const ux = X[stride * a] - mx, uy = X[stride * a + 1] - my;
    const vx = X[stride * b] - mx, vy = X[stride * b + 1] - my;
    const th = Math.atan2(sg * (ux * vy - uy * vx), ux * vx + uy * vy);
    const tc = op.thc[k];
    if (!(th < 0) && !(th > tc)) continue;
    const u2 = ux * ux + uy * uy, v2 = vx * vx + vy * vy;
    const nu = Math.sqrt(u2), nv = Math.sqrt(v2);
    if (!(nu > 0) || !(nv > 0)) continue;
    const r = s * op.rho[k];
    const kk = op.k[k] * r * r;
    // f and df/dθ: k·θ turned back; past θc, k·π²·(θ − θc)/(π − θc)²
    let f: number, dE: number;
    if (th < 0) { f = 0.5 * kk * th * th; dE = kk * th; }
    else { const w = (th - tc) / (Math.PI - tc); f = 0.5 * kk * Math.PI * Math.PI * w * w; dE = (kk * Math.PI * Math.PI * w) / (Math.PI - tc); }
    const d = ORDER_FADE * r;
    const [pu, dpu] = orderFade(nu, d), [pv, dpv] = orderFade(nv, d);
    E += f * pu * pv;
    const ft = dE * sg * pu * pv;
    const cu = (f * dpu * pv) / nu, cv = (f * pu * dpv) / nv;
    // dθ/du = −σ(−u_y, u_x)/|u|², dθ/dv = σ(−v_y, v_x)/|v|², d|u|/du = u/|u|; dE/dm = −(dE/du + dE/dv), m = (p + q)/2
    const gux = ft * (uy / u2) + cu * ux, guy = ft * (-ux / u2) + cu * uy, gvx = ft * (-vy / v2) + cv * vx, gvy = ft * (vx / v2) + cv * vy;
    G[stride * a] += gux; G[stride * a + 1] += guy;
    G[stride * b] += gvx; G[stride * b + 1] += gvy;
    const gmx = -0.5 * (gux + gvx), gmy = -0.5 * (guy + gvy);
    G[stride * p] += gmx; G[stride * p + 1] += gmy;
    G[stride * q] += gmx; G[stride * q + 1] += gmy;
  }
  return E;
}

/**
 * Ring contact (N9, 2026-12-09). Rings made mid-round or mid-row (`Space.mid`) are covered discs
 * about D = (R+2)/π cover-stitch widths across (R its chains — as the flatness crowding check): two
 * neighbouring rings of one round (consecutive by their first chain; the last and the first of a
 * closed round too) cannot pass through each other. Each ring is the set of its chains and its
 * cover's particles, its centre their mean; a pair closer than (Di + Dj)/2 pays ½·k·(gap)² with k a
 * course spring's stiffness (times ring_stiffness) per mm of their mean width, its gradient shared
 * equally among each ring's particles. Pieces of one part only (not projects).
 */
export interface RingPairs {
  /** particles of each ring (flattened, offsets `start`, length nRing + 1) */
  members: Int32Array; start: Int32Array;
  /** per ring: its round, diameter D (mm) */
  round: Int32Array; D: Float64Array;
  /** neighbouring pairs (ring indices) and their stiffness */
  a: Int32Array; b: Int32Array; k: Float64Array;
}

/** a ring pair closer than this fraction of its contact distance is touching (pressed) */
const RING_TOUCH = 0.005;

export function ringPairs(net: Network, inc: Uint8Array, kRing: number): RingPairs {
  const g = net.graph;
  const mem: number[] = [], start: number[] = [0], rd: number[] = [], D: number[] = [];
  const A: number[] = [], B: number[] = [], K: number[] = [];
  const done = (): RingPairs => ({ members: Int32Array.from(mem), start: Int32Array.from(start), round: Int32Array.from(rd), D: Float64Array.from(D), a: Int32Array.from(A), b: Int32Array.from(B), k: Float64Array.from(K) });
  if (net.project || !(kRing > 0)) return done();
  const covers = midRingCovers(g);
  const scW = net.params.stitches.sc?.width ?? 1;
  const rings = g.spaces.filter((s) => s.kind === 'ring' && s.mid && s.chains.length && s.chains.every((c) => c < net.nNodes && inc[c]));
  rings.sort((x, y) => x.chains[0] - y.chains[0]);
  for (const s of rings) {
    const cov = (covers.get(s.id) ?? []).filter((i) => i < net.nNodes && inc[i]);
    const ws = cov.filter((i) => countsAsStitch(g.nodes[i])).map((i) => net.width[i]);
    const w = ws.length ? ws.reduce((x, y) => x + y, 0) / ws.length : scW;
    for (const p of [...s.chains, ...cov]) mem.push(p);
    start.push(mem.length);
    rd.push(s.round);
    D.push(((s.chains.length + 2) / Math.PI) * w);
  }
  const byRound = new Map<number, number[]>();
  rd.forEach((r, k) => { if (!byRound.has(r)) byRound.set(r, []); byRound.get(r)!.push(k); });
  for (const [r, ks] of byRound) {
    if (ks.length < 2) continue;
    const closed = g.rounds[r]?.kind === 'round' && ks.length >= 3;
    for (let q = 0; q < ks.length; q++) {
      if (q + 1 === ks.length && !closed) break;
      const i = ks[q], j = ks[(q + 1) % ks.length];
      A.push(i); B.push(j);
      K.push(kRing / (0.5 * (D[i] + D[j])));
    }
  }
  return done();
}

function ringCentre(rp: RingPairs, X: ArrayLike<number>, r: number, stride: number): [number, number] {
  let x = 0, y = 0;
  const a = rp.start[r], b = rp.start[r + 1];
  for (let t = a; t < b; t++) { x += X[stride * rp.members[t]]; y += X[stride * rp.members[t] + 1]; }
  return [x / (b - a), y / (b - a)];
}

/** The contact energy of `ringPairs`, added to its gradient G ([stride·N]). */
export function ringEnergy(rp: RingPairs, X: ArrayLike<number>, G: Float64Array, stride = 3): number {
  let E = 0;
  for (let k = 0; k < rp.a.length; k++) {
    const i = rp.a[k], j = rp.b[k];
    const [xi, yi] = ringCentre(rp, X, i, stride), [xj, yj] = ringCentre(rp, X, j, stride);
    const dmin = 0.5 * (rp.D[i] + rp.D[j]);
    let dx = xj - xi, dy = yj - yi;
    let d = Math.sqrt(dx * dx + dy * dy);
    if (!(d < dmin)) continue;
    const gap = dmin - d;
    E += 0.5 * rp.k[k] * gap * gap;
    if (d < 1e-12) { dx = 1; dy = 0; d = 1; }
    // dE/dcj = −k·gap·(cj − ci)/d; dE/dci = −dE/dcj; shared among each ring's particles
    const fx = (-rp.k[k] * gap * dx) / d, fy = (-rp.k[k] * gap * dy) / d;
    for (const [r, sg] of [[j, 1], [i, -1]] as const) {
      const a = rp.start[r], b = rp.start[r + 1], n = b - a;
      for (let t = a; t < b; t++) { const p = rp.members[t]; G[stride * p] += (sg * fx) / n; G[stride * p + 1] += (sg * fy) / n; }
    }
  }
  return E;
}

/** Per pair of `ringPairs`: how far the rings overlap at X, as a fraction of (Di + Dj)/2 (0: apart). */
export function ringOverlaps(rp: RingPairs, X: ArrayLike<number>, stride = 2): number[] {
  const out: number[] = [];
  for (let k = 0; k < rp.a.length; k++) {
    const i = rp.a[k], j = rp.b[k];
    const [xi, yi] = ringCentre(rp, X, i, stride), [xj, yj] = ringCentre(rp, X, j, stride);
    const dmin = 0.5 * (rp.D[i] + rp.D[j]);
    out.push(Math.max(0, dmin - Math.hypot(xj - xi, yj - yi)) / dmin);
  }
  return out;
}

/**
 * Per pin, the point its target scales from with the pin-out size: its own target, except for two or
 * more pins on one ring made mid-round (a node of the ring or its cover, or a stitch worked into one)
 * — those share the mean of their targets, so the ring is translated, not squeezed (N9).
 */
export function ringPinAnchors(net: Network, nodes: number[], T: ArrayLike<number>): Float64Array {
  const A = Float64Array.from(T);
  const ringOf = new Map<number, number>();
  for (const [sid, cov] of midRingCovers(net.graph)) { for (const x of cov) ringOf.set(x, sid); for (const x of net.graph.spaces[sid].chains) ringOf.set(x, sid); }
  if (!ringOf.size) return A;
  const by = new Map<number, number[]>();
  nodes.forEach((i, k) => {
    const r = ringOf.get(i) ?? (net.anchors[i] ?? []).map((a) => ringOf.get(a)).find((x) => x !== undefined);
    if (r === undefined) return;
    if (!by.has(r)) by.set(r, []);
    by.get(r)!.push(k);
  });
  for (const ks of by.values()) {
    if (ks.length < 2) continue;
    let x = 0, y = 0;
    for (const k of ks) { x += T[2 * k]; y += T[2 * k + 1]; }
    for (const k of ks) { A[2 * k] = x / ks.length; A[2 * k + 1] = y / ks.length; }
  }
  return A;
}

/** Rounds whose counting stitches (travel stitches left out) are all stitches of fans on chain loops (N20). */
export function loopRounds(net: Network): Set<number> {
  const g = net.graph;
  const fans = fanStitches(net);
  const trav = travelNodes(g);
  const out = new Set<number>();
  if (!fans.size) return out;
  g.rounds.forEach((rd, r) => {
    const st: number[] = [];
    for (let i = rd.first; i >= 0 && i <= rd.last; i++) if (countsAsStitch(g.nodes[i]) && !trav.has(i)) st.push(i);
    if (st.length && st.every((i) => fans.has(i))) out.add(r);
  });
  return out;
}

/**
 * (audit 2026-12-08) The chain bars of each round: in working order, the stretches of yarn from one
 * stitch (a node worked into something, or a counting stitch) to the next across one or more chains,
 * with their rest length (the sum of the springs along them). A round of `dc, ch 1` has no fabric
 * course spring (two counting stitches side by side): its bars are what holds its stitches apart
 * (`barStrain` says what each one measures). Left out: a loop whose two ends are worked into
 * the same place and whose yarn is longer than the two stitches' heights (an arch standing out from one
 * stitch, designed to stand out, not to span the round), or that a stitch of it closes on itself (a
 * picot); a bar with an end worked into a chain stitch of a tension-only chain (the network lets
 * that chain crumple, so its stitches' spacing is not modelled); a stretch through a travel stitch; two nodes
 * side by side with no chain between (fabric, measured by `course`, or a join). Port: `crolab.blocking.chain_bars`.
 */
/**
 * `loop` (audit 2 §6): the bar is drawn as a loop by the design — its chain longer than a half circle
 * over the span the reference embedding P gives it (an arch, a mesh loop): its stitches are not held
 * apart by it, so its crowding is not judged, and nor is its length (the plane cannot tell a designed
 * arch from excess chain); the round is named "not judged" for it. Without P no bar is a loop.
 */
export interface ChainBar { a: number; b: number; rest: number; loop: boolean }
export function chainBars(net: Network, inc: Uint8Array, P?: ArrayLike<number>): Map<number, ChainBar[]> {
  const g = net.graph, n = net.nNodes;
  const trav = travelNodes(g);
  const Lof = { get: (i: number) => { const L = restOf(net, i); return Number.isFinite(L) ? L : undefined; } };
  const into = (i: number) => g.nodes[i].into.map((x) => ('node' in x ? `n${x.node}` : `s${x.space}`));
  // chain nodes on tension-only yarn (a slack course spring touches them)
  const loose = new Set<number>();
  for (let q = 0; q < net.m; q++) if (net.kind[q] === COURSE && net.slack[q]) { if (g.nodes[net.I[q]]?.type === 'ch') loose.add(net.I[q]); if (g.nodes[net.J[q]]?.type === 'ch') loose.add(net.J[q]); }
  const out = new Map<number, ChainBar[]>();
  for (const R of g.rounds) {
    if (R.first < 0) continue;
    const ends: number[] = [];
    for (let i = R.first; i <= R.last && i < n; i++) {
      const nd = g.nodes[i];
      if (nd.into.length || countsAsStitch(nd)) ends.push(i);
    }
    const bars: ChainBar[] = [];
    for (let k = 0; k + 1 < ends.length; k++) {
      const a = ends[k], b = ends[k + 1];
      // at least one chain between (a stitch next to a join or slip stitch is no bar)
      if (b === a + 1) continue;
      let ok = inc[a] === 1 && inc[b] === 1, rest = 0;
      for (let i = a; ok && i <= b; i++) {
        if (trav.has(i) || !inc[i]) ok = false;
        else if (i > a && i < b && g.nodes[i].type !== 'ch') ok = false;
        if (ok && i < b) { const L = Lof.get(i); if (L === undefined) ok = false; else rest += L; }
      }
      if (!ok || !(rest > 0)) continue;
      // a loop: both ends worked into one place with more yarn between them than their two heights can
      // hold apart (an arch standing out from one stitch; a V-stitch's chain spans its two tops), or
      // an end worked into a chain of this stretch (a picot)
      const ia = into(a), ib = into(b);
      if (ia.some((x) => ib.includes(x)) && rest > net.height[a] + net.height[b]) continue;
      if ([...g.nodes[a].into, ...g.nodes[b].into].some((x) => 'node' in x && x.node > a && x.node < b)) continue;
      // an end worked into a chain stitch of a loose (tension-only) chain: the planar network lets that
      // chain crumple (no contact, no bending), so the spacing of its stitches is not modelled
      if ([...g.nodes[a].into, ...g.nodes[b].into].some((x) => 'node' in x && loose.has(x.node))) continue;
      const sw = 0.5 * (net.width[a] + net.width[b]);
      const loop = !!P && b - a - 1 >= 2 && rest > 0.5 * Math.PI * Math.max(Math.hypot(P[2 * b] - P[2 * a], P[2 * b + 1] - P[2 * a + 1]), sw);
      bars.push({ a, b, rest, loop });
    }
    if (bars.length) out.set(R.index, bars);
  }
  return out;
}

/** What `barStrain` reads off one chain bar. */
export interface BarReading {
  /** its end stitches pushed into each other: min(0, chord − need), ≤ 0 */
  crowd: number;
  /** what the ends need between them: (w_a + w_b)/2, or a single chain's whole rest length */
  need: number;
  /** a taut chain pulled past its nominal length: path / rest − 1 (0 when slack) */
  stretch: number;
  taut: boolean;
}

/**
 * What a chain bar a…b says at Y (audit 2026-12-08; reworked after audit 2 §6). Its reading, every
 * time: `crowd` = min(0, chord − need), the two stitches it joins pushed into each other — their tops
 * cannot overlap, so they need (w_a + w_b)/2 between them; a single chain, a spacer with no room to
 * bow, needs its whole rest length — and, when a link is longer than its rest (`taut`), `stretch` =
 * path / rest − 1. What the verdict judges: the crowding of a *slack* bar — yarn to spare between
 * two stitches pressed together is a round too full. What it cannot judge, and names (`NotJudged`):
 * (1) a *taut* bar — a chain pulled by the pins or by a later round worked into it; how far it is
 * pulled past its nominal length cannot be read as fabric stretch (chain rest lengths are nominal:
 * reading them so called flat designer pieces cups), and how close it draws its two stitches together
 * cannot be read as fullness (the network has no contact to hold them apart: a leaf's chain running
 * out and back draws them onto each other in a piece made flat, the White mat's leaves); (2) a bar
 * the design draws as a loop (`ChainBar.loop`).
 */
export function barStrain(net: Network, Y: ArrayLike<number>, a: number, b: number, rest: number, stride = 2): BarReading {
  let taut = false, path = 0;
  for (let i = a; i < b; i++) {
    const d = Math.hypot(Y[stride * (i + 1)] - Y[stride * i], Y[stride * (i + 1) + 1] - Y[stride * i + 1]);
    path += d;
    if (d > restOf(net, i) * (1 + 1e-9)) taut = true;
  }
  // the room the two stitches physically take: the mean of their widths; the bar's own chains add
  // nothing (chains sag), and never a network rest length (a layout pass may lengthen a link:
  // fan2 Row 5's 15.87 against 6.01 — 2026-12-09)
  const need = 0.5 * (net.width[a] + net.width[b]);
  const chord = Math.hypot(Y[stride * b] - Y[stride * a], Y[stride * b + 1] - Y[stride * a + 1]);
  return {
    crowd: Math.min(0, chord - need), need,
    stretch: taut ? Math.max(0, path / rest - 1) : 0, taut,
  };
}
const restCache = new WeakMap<Network, Map<number, number>>();
function restOf(net: Network, i: number): number {
  let m = restCache.get(net);
  if (!m) {
    m = new Map();
    for (let q = 0; q < net.m; q++) if (net.J[q] === net.I[q] + 1 && net.J[q] < net.nNodes) m.set(net.I[q], Math.min(m.get(net.I[q]) ?? Infinity, net.L[q]));
    restCache.set(net, m);
  }
  return m.get(i) ?? Infinity;
}

/** Per round strains of positions Y ([2N] in-plane), crolab.blocking.round_strains. */
export type RoundReading = { course: number | null; bars: number | null; whole: number | null; barStretch: number | null; barTautCrowd: number | null; longBars: number; wale: number | null; loops: number | null };
export function roundStrains(net: Network, Y: ArrayLike<number>, inc: Uint8Array, stride = 2, bars?: Map<number, ChainBar[]>, stands?: Int32Array): Map<number, RoundReading> {
  const g = net.graph, n = net.nNodes;
  const trav = travelNodes(g);
  const acc = new Map<number, number[]>();
  const up = new Set<number>();   // N53: a standing stitch's legs are as long as they are, the plane shows only their feet
  for (let k = 0; stands && k < stands.length; k += 3) up.add(stands[k]);
  for (let q = 0; q < net.m; q++) {
    const a = net.I[q], b = net.J[q];
    if (!(inc[a] && inc[b])) continue;
    const t = net.kind[q];
    let r: number, slot: number;
    if (t === COURSE) {
      if (a >= n || b >= n || trav.has(a) || trav.has(b)) continue;
      if (!net.slack[q] && !(countsAsStitch(g.nodes[a]) && countsAsStitch(g.nodes[b]))) continue;
      r = g.nodes[a].round;
      if (g.nodes[b].round !== r) continue;
      slot = net.slack[q] ? 4 : 0;
    } else if (t === WALE) {
      const node = b < n ? b : a;
      if (node >= n || !countsAsStitch(g.nodes[node])) continue;
      r = g.nodes[node].round;
      slot = 2;
    } else continue;
    const dx = Y[stride * a] - Y[stride * b], dy = Y[stride * a + 1] - Y[stride * b + 1];
    let d = Math.sqrt(dx * dx + dy * dy);
    if (t === WALE && (up.has(a) || up.has(b))) d = Math.max(d, net.L[q]);
    if (!acc.has(r)) acc.set(r, [0, 0, 0, 0, 0, 0]);
    const e = acc.get(r)!;
    e[slot] += d; e[slot + 1] += net.L[q];
  }
  const bs = bars ?? chainBars(net, inc);
  const out = new Map<number, RoundReading>();
  for (const r of [...new Set([...acc.keys(), ...bs.keys()])].sort((x, y) => x - y)) {
    const e = acc.get(r) ?? [0, 0, 0, 0, 0, 0];
    let bd = 0, bl = 0, bst: number | null = null, btc: number | null = null, nl = 0;
    for (const { a, b, rest, loop } of bs.get(r) ?? []) {
      if (loop) { nl++; continue; }
      const x = barStrain(net, Y, a, b, rest, stride);
      // judged: a slack bar's crowding; a taut bar counts as not compressed, its readings reported
      if (!x.taut) bd += x.crowd;
      bl += x.need;
      if (x.taut) { bst = Math.max(bst ?? 0, x.stretch); btc = Math.min(btc ?? 0, x.crowd / x.need); }
    }
    // the whole course of a round with both: its fabric springs and its bars in series, length-weighted
    const whole = e[1] > 0 && bl > 0 ? (e[0] - e[1] + bd) / (e[1] + bl) : null;
    out.set(r, { course: e[1] > 0 ? e[0] / e[1] - 1 : null, bars: bl > 0 ? bd / bl : null, whole, barStretch: bst, barTautCrowd: btc, longBars: nl, wale: e[3] > 0 ? e[2] / e[3] - 1 : null, loops: e[5] > 0 ? e[4] / e[5] - 1 : null });
  }
  return out;
}

/**
 * Crossing pairs among each round's fabric course segments (crolab.blocking.course_crossings); a
 * round with none (its stitches separated by chains) is checked on its chain bars' straight segments
 * instead (audit 2026-12-08).
 */
export function courseCrossings(net: Network, Y: ArrayLike<number>, inc: Uint8Array, stride = 2, bars?: Map<number, ChainBar[]>): Map<number, [number, number]> {
  const g = net.graph, n = net.nNodes;
  const trav = travelNodes(g);
  const byRound = new Map<number, [number, number][]>();
  for (let q = 0; q < net.m; q++) {
    if (net.kind[q] !== COURSE) continue;
    const a = net.I[q], b = net.J[q];
    if (a >= n || b >= n || !(inc[a] && inc[b]) || trav.has(a) || trav.has(b) || net.slack[q]) continue;
    if (!(countsAsStitch(g.nodes[a]) && countsAsStitch(g.nodes[b]))) continue;
    const r = g.nodes[a].round;
    if (g.nodes[b].round !== r) continue;
    if (!byRound.has(r)) byRound.set(r, []);
    byRound.get(r)!.push([a, b]);
  }
  for (const [r, bs] of bars ?? chainBars(net, inc)) if (!byRound.has(r) && bs.length >= 2) byRound.set(r, bs.map(({ a, b }) => [a, b] as [number, number]));
  const X = (i: number) => Y[stride * i], Yy = (i: number) => Y[stride * i + 1];
  const out = new Map<number, [number, number]>();
  for (const r of [...byRound.keys()].sort((x, y) => x - y)) {
    const segs = byRound.get(r)!;
    let cell = 0;
    for (const [a, b] of segs) cell = Math.max(cell, Math.sqrt((X(a) - X(b)) ** 2 + (Yy(a) - Yy(b)) ** 2));
    if (!(cell > 0)) cell = 1;
    const grid = new Map<string, number[]>();
    segs.forEach(([a, b], k) => {
      const x0 = Math.min(X(a), X(b)), x1 = Math.max(X(a), X(b)), y0 = Math.min(Yy(a), Yy(b)), y1 = Math.max(Yy(a), Yy(b));
      for (let gx = Math.floor(x0 / cell); gx <= Math.floor(x1 / cell); gx++) {
        for (let gy = Math.floor(y0 / cell); gy <= Math.floor(y1 / cell); gy++) {
          const key = `${gx},${gy}`;
          if (!grid.has(key)) grid.set(key, []);
          grid.get(key)!.push(k);
        }
      }
    });
    const seen = new Set<number>();
    const M = segs.length;
    let bad = 0;
    for (const ks of grid.values()) {
      for (let u = 0; u < ks.length; u++) {
        for (let v = u + 1; v < ks.length; v++) {
          const k1 = Math.min(ks[u], ks[v]), k2 = Math.max(ks[u], ks[v]);
          const key = k1 * M + k2;
          if (seen.has(key)) continue;
          seen.add(key);
          const [a, b] = segs[k1], [c, d] = segs[k2];
          if (new Set([a, b, c, d]).size < 4) continue;
          if (segCross(X(a), Yy(a), X(b), Yy(b), X(c), Yy(c), X(d), Yy(d))) bad++;
        }
      }
    }
    out.set(r, [bad, segs.length]);
  }
  return out;
}

interface SolveRec {
  /** (2026-12-11) which solve this is: its size, start and start size (`solveKey`) */
  key: string;
  s: number;
  status: SolveStatus;
  Y: Float64Array;           // [2N]
  converged: boolean;
  iters: number;
  ms: number;
  rounds: Map<number, RoundReading>;
  loose: boolean;
  gnorm: number;
  compression: [number, number];
  stretch: [number, number];
  /** mean outward pull of the pins (dE/ds over the sum of the pins' distances from the centre) */
  pull: number;
  /** the waviest judged round (N29): [its outline's excess over the reference shape, round] */
  wave: [number, number];
}

/**
 * Windowed sinuosity of the closed polygon through the points `ids`: over every window of k steps,
 * the summed path length over the summed chord (N29).
 */
export function sinuosity(ids: number[], X: ArrayLike<number>, k: number, stride = 2): number {
  const n = ids.length;
  const seg = new Float64Array(n);
  for (let j = 0; j < n; j++) {
    const a = ids[j], b = ids[(j + 1) % n];
    seg[j] = Math.hypot(X[stride * b] - X[stride * a], X[stride * b + 1] - X[stride * a + 1]);
  }
  let path = 0, chord = 0, run = 0;
  for (let m = 0; m < k; m++) run += seg[m % n];
  for (let j = 0; j < n; j++) {
    const a = ids[j], b = ids[(j + k) % n];
    path += run;
    chord += Math.hypot(X[stride * b] - X[stride * a], X[stride * b + 1] - X[stride * a + 1]);
    run += seg[(j + k) % n] - seg[j];
  }
  return chord > 0 ? path / chord : Infinity;
}

/** N29: the judged window, a sixteenth of the round (at least 3 stitches) */
export const WAVE_WINDOW = 16;
/** N29: a round is solid fabric when at most this fraction of its nodes are plain chains */
export const WAVE_SOLID = 0.1;

/**
 * N29 (round 10): the rounds judged for in-plane waves — closed rounds (not rows, not worked into a
 * ring, not fans on chain loops) of solid fabric (at most WAVE_SOLID of their nodes chains: a lace
 * round's stitches do not make a fabric edge) with at least 24 drawn stitches that the count rule
 * calls too full (class ruffle: the measure confirms and sizes what the count rule predicts; alone
 * it cannot tell a wave from the reshaping pins give lace and pointed rounds — round-10 scan),
 * each with its window and its sinuosity in the reference embedding (the designed shape).
 */
export function waveRounds(net: Network, P: ArrayLike<number>, inc: Uint8Array, skip: Set<number>, uptoRound?: number, config: SimConfig = defaultConfig): { round: number; ids: number[]; k: number; ref: number }[] {
  const g = net.graph, out: { round: number; ids: number[]; k: number; ref: number }[] = [];
  const fl = analyzeFlatness(g, net.params, { tol: config.flatness?.tol, chainSlackMin: config.flatness?.chain_slack_min, chainNominal: config.flatness?.chain_nominal });
  const full = new Set(fl.rounds.filter((r) => r.class === 'ruffle').map((r) => r.round));
  for (const R of g.rounds) {
    if (R.first < 0 || R.kind === 'row' || skip.has(R.index) || !full.has(R.index)) continue;
    if (uptoRound !== undefined && R.index > uptoRound) continue;
    const ids: number[] = [];
    let all = 0, chains = 0;
    for (let i = R.first; i <= R.last && i < net.nNodes; i++) {
      const nd = g.nodes[i];
      all++;
      if (nd.type === 'ch' && !countsAsStitch(nd)) chains++;
      if (inc[i] && countsAsStitch(nd)) ids.push(i);
    }
    if (ids.length < 24 || chains > WAVE_SOLID * all) continue;
    const k = Math.max(3, Math.round(ids.length / WAVE_WINDOW));
    const ref = sinuosity(ids, P, k);
    if (Number.isFinite(ref)) out.push({ round: R.index, ids, k, ref });
  }
  return out;
}

/** the judged strain of a round: its fabric course, else its chain bars (audit 2026-12-08) */
/**
 * (audit 2 §6) A round's judged compression: when it has both a fabric course and chain bars, the two
 * together — its whole course, fabric springs and bars in series, length-weighted (`whole`), so a round
 * of sc pairs and crushed chain bars is not judged by its sc pairs alone, and one bar between two
 * shells does not outweigh the shells; else whichever it has; a loop round's by its bars only. Its
 * judged stretch is its fabric course's (a bar's chain stretch is not judged, `barStrain`). null:
 * nothing to judge.
 */
export const judgedCompression = (v: { course: number | null; bars?: number | null; whole?: number | null }, barsOnly = false): number | null => {
  const b = v.bars ?? null;
  if (barsOnly) return b;
  if (v.course === null) return b;
  return b === null ? v.course : (v.whole ?? Math.min(v.course, b));
};
export const judgedStretch = (v: { course: number | null }) => v.course;
/** judged at all: a fabric course or chain bars to read */
export const isJudged = (v: { course: number | null; bars?: number | null }) => v.course !== null || (v.bars ?? null) !== null;

function worst(rs: Map<number, { course: number | null; bars: number | null }>, skip: Set<number>, sign: 1 | -1, barsOnly?: Set<number>): [number, number] {
  let w = 0, wr = -1;
  for (const [r, v] of rs) {
    const c = sign < 0 ? judgedCompression(v, !!barsOnly?.has(r)) : judgedStretch(v);
    if (skip.has(r) || c === null) continue;
    const x = sign * c;
    if (x > w) { w = x; wr = r; }
  }
  return [w, wr];
}

export interface FlatBlockOptions {
  uptoRound?: number;
  mode?: PinMode;
  config?: SimConfig;
  /**
   * (2026-12-11) Helpers that solve ahead (`FlatSolvePool`): while the job solves the size its search
   * needs, they solve the sizes it would need next if that solve turns out the way that does not need
   * its result (the bisection's lower half keeps the same warm start). A solve is a function of its
   * size, start and start size only, so a helper's result is the job's own, bit for bit; a guess that
   * turns out wrong is dropped. Speed only: without a pool the job solves every size itself.
   */
  pool?: FlatSolvePool;
  /** (2026-12-11) a helper's own job (`FlatBlockJob.solve`): set up, but no search started */
  serve?: boolean;
}

/** (2026-12-11) One blocked solve: its size s, its start (null: the reference embedding) and the start's size. */
export interface FlatSolveRequest { key: string; s: number; start: Float64Array | null; sStart: number }

/** (2026-12-11) A finished solve as the search reads it; the per-round readings are derived from Y. */
export interface FlatSolveRaw {
  /** [2 nParticles] the solved positions (the pins, the free particles; 0 off the piece) */
  Y: Float64Array;
  iters: number; gnorm: number; status: LbfgsStatus;
  /** the pins' mean outward pull */
  pull: number;
  ms: number;
}

/**
 * (2026-12-11) Helpers that run blocked solves for a job (see FlatBlockOptions.pool). `want` replaces
 * the list of solves worth having (most wanted first) and names the one the job needs now; `take`
 * returns a finished one, 'busy' while one is being solved, undefined when it is not held.
 */
export interface FlatSolvePool {
  /** `need`: the solve the job needs now — kept (being solved or solved) but not started for it */
  want(reqs: FlatSolveRequest[], need: string): void;
  take(key: string): FlatSolveRaw | 'busy' | undefined;
}

/** A solve's identity: its size, the identity of the solve it starts from ('ref': the reference embedding) and that solve's size. */
export const solveKey = (s: number, startKey: string, sStart: number) => `${s}|${sStart}|${startKey}`;

/** (2026-12-11) A helper's solve (FlatBlockJob.solve): run until done or the deadline; the result once done. */
export interface FlatServeJob { run(deadline?: number): FlatSolveRaw | null }

export interface FlatBlockJob {
  /** Work until done or the deadline (ms, performance clock). */
  run(deadline?: number): 'running' | 'done';
  /** Fraction of the planned solves done, 0…1. */
  progress(): number;
  /** [3 nParticles] positions of the current iterate (as `FlatBlockResult.positions`). */
  positions(): Float64Array;
  /** The result once done. */
  result(): FlatBlockResult | null;
  readonly embedding: Embedding;
  readonly pins: Pins;
  /** (2026-12-11) one solve, for a helper (`serve`): only one at a time per job */
  solve(s: number, start: Float64Array | null, sStart: number): FlatServeJob;
}

/** Prepare the blocked solve from the reference embedding (crolab.blocking.block_flat). */
export function setupFlatBlock(net: Network, opts: FlatBlockOptions = {}): FlatBlockJob {
  const t0 = clock();
  const config = opts.config ?? defaultConfig;
  const bc = blockingConfig(config);
  const mode = opts.mode ?? 'auto';
  const N = net.nParticles;
  const emb = referenceEmbedding(net, opts.uptoRound, config);
  const inc = new Uint8Array(N);
  for (let p = 0; p < N; p++) inc[p] = Number.isNaN(emb.P[2 * p]) ? 0 : 1;
  const pins = selectPins(net, emb, mode, config);
  // (7.9) a shawl has thousands of loops that hang free: it is solved to a tenth of a millimetre, in fewer steps
  const gtol = pins.shawl ? SHAWL_GTOL : bc.gtol, steps = pins.shawl ? SHAWL_STEPS : bc.search_steps;
  const nodes = pins.nodes;
  // no verdict without a layout: a piece the reference embedding cannot draw (or pin) is not blocked
  let drawn = 0, stitches = 0;
  for (let i = 0; !net.project && i < net.nNodes; i++) {
    const nd = net.graph.nodes[i];
    if (opts.uptoRound !== undefined && nd.round > opts.uptoRound) continue;
    if (!countsAsStitch(nd)) continue;
    stitches++;
    if (inc[i]) drawn++;
  }
  if (!net.project && (!stitches || drawn < 0.9 * stitches)) throw new Error(NO_LAYOUT);
  // fewer than two pins hold nothing out (a project's too, audit 2026-12-08): no verdict
  if (nodes.length < 2) throw new Error(NO_LAYOUT);
  const c = emb.centre;
  const T = pins.shawl ? pins.targets : pinTargets(pins, emb.P, c);
  // N54: the two ends of a strip that closes into a frame are drawn sewn together (the whole piece only): each two stitches that
  // meet are held as far apart as they are when the ends touch; two pins on such a pair stand at the seam likewise
  const sewn = net.outline?.sewn?.every((q) => inc[q.a] && inc[q.b]) ? net.outline.sewn : [];
  for (const { a, b, gap } of sewn) {
    const i = nodes.indexOf(a), j = nodes.indexOf(b);
    if (i < 0 || j < 0) continue;
    const d = Math.hypot(T[2 * i] - T[2 * j], T[2 * i + 1] - T[2 * j + 1]);
    if (d > gap) for (let q = 0; q < 2; q++) { const m = 0.5 * (T[2 * i + q] + T[2 * j + q]), v = (0.5 * gap * (T[2 * i + q] - T[2 * j + q])) / d; T[2 * i + q] = m + v; T[2 * j + q] = m - v; }
  }
  // pins on one ring made mid-round (its picots, and stitches joined to them) move together: the
  // ring is pinned out where it lies, translated with the pin-out size, not squeezed by it (N9)
  const A = ringPinAnchors(net, nodes, T);
  const at = (k: number, s: number, d: 0 | 1) => c[d] + (A[2 * k + d] - c[d]) * s + (T[2 * k + d] - A[2 * k + d]);
  const pinned = new Uint8Array(N);
  for (const i of nodes) pinned[i] = 1;
  const skip = ringRounds(net);
  // a round of fans on chain loops is not judged for compression by its fabric course: its stitches
  // slide and bunch on their loops (N20), a compliance the network lacks — as a ring round's do on the
  // ring. (audit 2026-12-08) Its chain bars between fans are: sliding moves the yarn, it does not
  // shorten it, so a bar with yarn to spare is a round too full (`worst(…, loopsR)`)
  const loopsR = loopRounds(net);
  const skipC = new Set([...skip, ...loopsR]);
  const bars = chainBars(net, inc, emb.P);
  // N29 (round 10): in-plane waves. A round whose stitches are too many for the room the pins give
  // it is not compressed spring by spring: it waves in the plane, its course length intact. Its
  // outline then winds more than its designed shape does: the sinuosity of the polygon through its
  // stitches over windows of a sixteenth of the round, against the reference embedding's (scale-free:
  // a round pinned larger or smaller but true to its shape reads 0; stitch-scale detail and the
  // round's own corners divide out). Judged on solid rounds only (`waveRounds`)
  const waveSets = waveRounds(net, emb.P, inc, skipC, opts.uptoRound, config);
  const waveOf = (Y: Float64Array, rs: Map<number, { course: number | null }>): [number, number] => {
    let w = 0, wr = -1;
    for (const ws of waveSets) {
      const course = rs.get(ws.round)?.course ?? null;
      if (course === null) continue;
      // a round pinned taut into points winds more too, but its course is stretched by as much: the
      // excess its own stretch accounts for is not a wave
      const x = sinuosity(ws.ids, Y, ws.k) / ws.ref / (1 + Math.max(0, course)) - 1;
      if (x > w) { w = x; wr = ws.round; }
    }
    return [w, wr];
  };
  // N53: a crocheted seam's stitches stand over the join, each midway between the two edge stitches it holds; they
  // follow those (their pull along the seam is shared by both), and their legs, out of the plane, do not push in it
  const stands = standingSeams(net, inc, pinned), stood = new Uint8Array(N);
  for (let k = 0; k < stands.length; k += 3) stood[stands[k]] = 1;
  const stand = (Y: Float64Array) => {
    for (let k = 0; k < stands.length; k += 3) for (let d = 0; d < 2; d++) Y[2 * stands[k] + d] = 0.5 * (Y[2 * stands[k + 1] + d] + Y[2 * stands[k + 2] + d]);
  };
  // springs among included particles
  const sel: number[] = [];
  for (let q = 0; q < net.m; q++) {
    const a = net.I[q], b = net.J[q];
    if (inc[a] && inc[b] && !(net.kind[q] === WALE && ((stood[a] && net.anchors[a].includes(b)) || (stood[b] && net.anchors[b].includes(a))))) sel.push(q);
  }
  // … the sewn ends (N54) last: as stiff as a seam stitch's legs (N14)
  const kSew = config.k_wale * (net.params.stitches.sc?.stiffness ?? 1);
  const springs: SpringSet = {
    n: N, m: sel.length + sewn.length,
    I: Int32Array.from([...sel.map((q) => net.I[q]), ...sewn.map((q) => q.a)]), J: Int32Array.from([...sel.map((q) => net.J[q]), ...sewn.map((q) => q.b)]),
    L: Float64Array.from([...sel.map((q) => net.L[q]), ...sewn.map((q) => q.gap)]),
    kL: Float64Array.from([...sel.map((q) => net.k[q] / net.L[q]), ...sewn.map((q) => kSew / q.gap)]),
    slack: Uint8Array.from([...sel.map((q) => net.slack[q]), ...sewn.map(() => 0)]),
  };
  const free: number[] = [];
  for (let p = 0; p < N; p++) if (inc[p] && !pinned[p] && !stood[p]) free.push(p);
  // (2026-12-10) the energy and gradient loops index a typed copy (the solve spends most of its time there)
  const freeIdx = Int32Array.from(free), nFree = freeIdx.length;
  // (2026-12-10) the plane only: z is 0 throughout and adds nothing (springEnergy2)
  const Y2 = new Float64Array(2 * N), G2 = new Float64Array(2 * N);
  let base = new Float64Array(2 * N);   // the fixed coordinates (pins) and start
  // (2026-12-11) Y2 holds base (the pins, and 0 off the piece) from the start of each solve: only the
  // free coordinates change between evaluations
  const load = (x: Float64Array) => {
    for (let q = 0; q < nFree; q++) { const p = freeIdx[q]; Y2[2 * p] = x[2 * q]; Y2[2 * p + 1] = x[2 * q + 1]; }
    stand(Y2);
  };
  // fan contact (physics.md §7.3): consecutive fan stitch tops keep their angular order
  const contact = barPairs(net, bars, config.k_course * bc.order_stiffness);
  const order = orderPairs(net, emb, inc, config.k_course * bc.order_stiffness, contact);
  // ring contact (N9): neighbouring rings made mid-round do not pass through each other
  const rings = ringPairs(net, inc, config.k_course * bc.ring_stiffness);
  let sNow = 1;
  const fg = (x: Float64Array, g: Float64Array) => {
    load(x);
    let E = springEnergy2(springs, Y2, G2);
    if (order.a.length) E += orderEnergy(order, Y2, G2, sNow, 2);
    if (contact.a.length) E += barEnergy(contact, Y2, G2, 2);
    if (rings.a.length) E += ringEnergy(rings, Y2, G2, 2);
    for (let k = 0; k < stands.length; k += 3) for (let d = 0; d < 2; d++) { const f = 0.5 * G2[2 * stands[k] + d]; G2[2 * stands[k + 1] + d] += f; G2[2 * stands[k + 2] + d] += f; }
    for (let q = 0; q < nFree; q++) { const p = freeIdx[q]; g[2 * q] = G2[2 * p]; g[2 * q + 1] = G2[2 * p + 1]; }
    return E;
  };

  const solves: SolveRec[] = [];
  // the floor of the pin-out size: s_min of the pinned round's flat size by the count rule (v0.4.1
  // fit.rho, from what its stitches are worked into), never above s_min of its drawn size — a lace
  // edge drawn at the v0.3 radius comes taut below 0.85 of it (physics.md §7.3)
  const pr = emb.kind === 'circle' ? pinRound(net, emb) : -1;
  const edge = emb.radii.get(pr);
  const floor = edge && edge.drawn > 0 && edge.fit > 0 ? Math.min(1, edge.fit / edge.drawn) : 1;
  // N25: a pin on a stitch worked into the tip of an arm (a spine, laid out straight
  // at its own length) is never drawn inside that tip's reach: below it the arms can only fit by
  // buckling or by the centre twisting round (a soft mode of a centre of chain loops), which the pull
  // reads as taut. The floor is the median over those pins of tip radius / pin radius (at most 1).
  const armFloor = armReachFloor(net, emb.P, c, nodes, T);
  // (7.9) a shawl is drawn at the lengths of its own stitches: it is never taut much inside that
  const tol = bc.compression_tol, wTol = bc.wave_tol, sLo = Math.max(bc.s_min * floor, armFloor, pins.shawl ? SHAWL_S_MIN : 0), sHi = pins.shawl ? SHAWL_S_MAX : bc.s_max;
  // fullness inside an edge the count rule calls flat is pressed out at the natural size, not pulled
  // out by stretching the whole piece (§7.3): within t2, a judged round other than the pinned one
  const absorbs = (r: SolveRec) => !!edge && !edge.full && r.compression[0] <= bc.t2 && r.compression[1] !== pr;
  // the solve the search needs now; `opt` once this job solves it itself (not before: a helper may have it)
  let cur: { key: string; s: number; start: SolveRec | null; sStart: number; opt: Lbfgs | null; t: number; then: (r: SolveRec) => void } | null = null;
  let finished: FlatBlockResult | null = null;
  // the planned number of solves (for progress): 2 + search steps
  const planned = 3 + 2 * steps;
  // (2026-12-11) every solve made, by key: the search can ask for one twice (the natural size is the
  // reference size, then s_max from it again), and gets the same solve
  const made = new Map<string, FlatSolveRaw>();

  let fast: Vectors | null = null;
  /** Set up the optimiser for size s from `start` (null: the reference embedding) at size sStart. */
  const makeOpt = (s: number, start: Float64Array | null, sStart: number): Lbfgs => {
    sNow = s;
    base = new Float64Array(2 * N);
    for (let p = 0; p < N; p++) {
      if (!inc[p]) continue;
      const src = start ?? emb.P;
      const f = start ? s / sStart : s;
      base[2 * p] = c[0] + (src[2 * p] - c[0]) * f;
      base[2 * p + 1] = c[1] + (src[2 * p + 1] - c[1]) * f;
    }
    nodes.forEach((i, k) => { base[2 * i] = at(k, s, 0); base[2 * i + 1] = at(k, s, 1); });
    Y2.set(base);
    const x0 = new Float64Array(2 * free.length);
    free.forEach((p, q) => { x0[2 * q] = base[2 * p]; x0[2 * q + 1] = base[2 * p + 1]; });
    // (7.9) (a shawl is large enough for the solver's inner loop to be worth doing in WebAssembly; the numbers are the same, bit for bit)
    if (pins.shawl) { fast?.free(); fast = vectors(x0.length, 2 * SHAWL_PAIRS + 3); }
    return new Lbfgs(fg, x0, { gtol, maxIter: 40000, strict: true, maxLs: LINE_SEARCH_MAX, ...(pins.shawl ? { vectors: fast, m: SHAWL_PAIRS } : {}) });
  };
  const keyOf = (s: number, start: SolveRec | null, sStart: number) => solveKey(s, start ? start.key : 'ref', sStart);
  const request = (s: number, start: SolveRec | null, sStart: number): FlatSolveRequest => ({ key: keyOf(s, start, sStart), s, start: start ? start.Y : null, sStart });
  /**
   * Ask for the solve at s from `start`; `then` receives it. `ahead`: the solves the search would ask
   * for next if this one decides the way that does not need its result (for the helpers).
   */
  const startSolve = (s: number, start: SolveRec | null, sStart: number, then: (r: SolveRec) => void, ahead: FlatSolveRequest[] = []) => {
    const key = keyOf(s, start, sStart);
    cur = { key, s, start, sStart, opt: null, t: clock(), then };
    if (opts.pool) opts.pool.want(ahead.filter((r) => r.key !== key && !made.has(r.key)), key);
  };
  let pinArm = 0;
  nodes.forEach((_, k) => { pinArm += Math.sqrt((A[2 * k] - c[0]) ** 2 + (A[2 * k + 1] - c[1]) ** 2); });
  // (7.9) A shawl is taut when its yarn is: how far its courses and wales are stretched on the whole, slack loops and all, as the force of a
  // chain stretched so. (The mean pull on a pin says little there: the points of a border stand far apart and pull at their own shells,
  // and half the pins are on the wire.)
  const shawlTension = (Y: Float64Array): number => {
    let d = 0, L = 0;
    for (const q of sel) {
      const a = net.I[q], b = net.J[q];
      if ((net.kind[q] !== WALE && net.kind[q] !== COURSE) || a >= net.nNodes || b >= net.nNodes) continue;
      d += Math.sqrt((Y[2 * a] - Y[2 * b]) ** 2 + (Y[2 * a + 1] - Y[2 * b + 1]) ** 2); L += net.L[q];
    }
    return config.k_course * (net.params.stitches.ch?.stiffness ?? 1) * (d / L - 1);
  };
  /** The solve the optimiser reached (fg's state is this solve's: no other evaluation since). */
  const rawOf = (opt: Lbfgs, t: number): FlatSolveRaw => {
    // the pins' pull: dE/ds = sum over pins of dE/dx_pin . (A - c) (A = T but for pins on one ring)
    fg(opt.x, new Float64Array(opt.x.length));
    let dEds = 0;
    nodes.forEach((i, k) => { dEds += G2[2 * i] * (A[2 * k] - c[0]) + G2[2 * i + 1] * (A[2 * k + 1] - c[1]); });
    const Y = Float64Array.from(base);
    free.forEach((p, q) => { Y[2 * p] = opt.x[2 * q]; Y[2 * p + 1] = opt.x[2 * q + 1]; });
    stand(Y);
    fast?.free(); fast = null;
    const pull = pins.shawl ? shawlTension(Y) : pinArm > 0 ? dEds / pinArm : 0;
    return { Y, iters: opt.iter, gnorm: opt.gnorm, status: opt.status, pull, ms: clock() - t };
  };
  const finishSolve = (raw: FlatSolveRaw) => {
    const { key, s, then } = cur!;
    cur = null;
    made.set(key, raw);
    const { Y, gnorm } = raw;
    const rounds = roundStrains(net, Y, inc, 2, bars, stands);
    // within 10 × gtol counts as converged, and says so (`loose`)
    const strictOk = raw.status === 'converged';
    const rec: SolveRec = {
      key, s, Y, converged: strictOk || gnorm <= 10 * gtol, loose: !strictOk && gnorm <= 10 * gtol, gnorm, iters: raw.iters, ms: raw.ms,
      status: STATUS_WORD[raw.status],
      rounds, compression: worst(rounds, skip, -1, loopsR), stretch: worst(rounds, skip, 1), pull: raw.pull, wave: waveOf(Y, rounds),
    };
    solves.push(rec);
    then(rec);
  };

  let best: SolveRec | null = null;
  let r1: SolveRec | null = null;
  let natural: SolveRec | null = null;
  // the solve at s_max that found the piece still compressed (shown when no size works)
  let atHi: SolveRec | null = null;
  // the pins are taut when each pulls outward with the force that stretches a chain by taut_strain
  const fTaut = config.k_course * (net.params.stitches.ch?.stiffness ?? 1) * bc.taut_strain;
  const taut = (r: SolveRec) => r.pull >= fTaut;
  // (2026-12-11) what a bisection from (lo, hi) with `left` steps asks for while every step turns out
  // the way that keeps hi (each next mid from hi's solve), then what follows it (`end`)
  const keepHi = (lo: number, hi: SolveRec, left: number, end: (hi: SolveRec) => FlatSolveRequest[]): FlatSolveRequest[] => {
    const out: FlatSolveRequest[] = [];
    for (let l = lo, k = left; k > 0; k--) { const mid = 0.5 * (l + hi.s); out.push(request(mid, hi, hi.s)); l = mid; }
    return [...out, ...end(hi)];
  };
  // after the natural size: s_max from it, unless the search ends there (step 2 below)
  const afterNatural = (nat: SolveRec): FlatSolveRequest[] =>
    nat.compression[0] <= tol || absorbs(nat) || nat.s >= sHi ? [] : [request(sHi, nat, nat.s)];
  const none = (): FlatSolveRequest[] => [];
  // 1. the natural size: the smallest s in [s_min, s_max] at which the pins are taut
  //    (bisection on the pull, warm-started from the nearest taut solve)
  const findNatural = (then: () => void) => {
    const bisectNat = (lo: number, hi: SolveRec, left: number) => {
      if (left <= 0) { natural = hi; then(); return; }
      const mid = 0.5 * (lo + hi.s);
      startSolve(mid, hi, hi.s, (rm) => { if (taut(rm)) bisectNat(lo, rm, left - 1); else bisectNat(mid, hi, left - 1); },
        keepHi(mid, hi, left - 1, afterNatural));
    };
    const rec = r1!;
    if (taut(rec)) {
      startSolve(sLo, rec, 1, (rlo) => { if (taut(rlo)) { natural = rlo; then(); } else bisectNat(sLo, rec, steps); },
        keepHi(sLo, rec, steps, afterNatural));
    } else {
      startSolve(sHi, rec, 1, (rhi) => {
        if (!taut(rhi)) { natural = rec; then(); return; }   // never taut: the reference size
        // smallest taut s in (1, s_max]
        const up = (lo: number, hi: SolveRec, left: number) => {
          if (left <= 0) { natural = hi; then(); return; }
          const mid = 0.5 * (lo + hi.s);
          startSolve(mid, hi, hi.s, (rm) => { if (taut(rm)) up(lo, rm, left - 1); else up(mid, hi, left - 1); },
            keepHi(mid, hi, left - 1, afterNatural));
        };
        up(1, rhi, steps);
      }, afterNatural(rec));
    }
  };
  // 2. the pin-out size s* >= the natural size at which no judged round is compressed beyond tol
  const bisect = (lo: number, hi: SolveRec, left: number) => {
    if (left <= 0) { best = hi; finalize(); return; }
    const mid = 0.5 * (lo + hi.s);
    startSolve(mid, hi, hi.s, (rm) => { if (rm.compression[0] <= tol) bisect(lo, rm, left - 1); else bisect(mid, hi, left - 1); },
      keepHi(mid, hi, left - 1, none));
  };
  const finalize = () => { finished = verdictOf(); };
  if (!opts.serve) startSolve(1, null, 1, (rec) => {
    r1 = rec;
    findNatural(() => {
      const nat = natural!;
      if (nat.compression[0] <= tol || absorbs(nat)) { best = nat; finalize(); return; }
      if (nat.s >= sHi) { best = null; atHi = nat; finalize(); return; }
      startSolve(sHi, nat, nat.s, (rhi) => {
        if (rhi.compression[0] > tol) { best = null; atHi = rhi; finalize(); } else bisect(nat.s, rhi, steps);
      });
    });
  });

  /** Plane coordinates as 3D positions: z = 0, but a standing seam stitch (N53) as high as its legs are long. */
  const placed = (Y: ArrayLike<number>): Float64Array => {
    const X = new Float64Array(3 * N).fill(NaN);
    for (let p = 0; p < N; p++) if (inc[p]) { X[3 * p] = Y[2 * p]; X[3 * p + 1] = Y[2 * p + 1]; X[3 * p + 2] = 0; }
    for (let k = 0; k < stands.length; k += 3) {
      const i = stands[k], a = stands[k + 1], h = net.height[i], d = Math.hypot(Y[2 * i] - Y[2 * a], Y[2 * i + 1] - Y[2 * a + 1]);
      X[3 * i + 2] = Math.sqrt(Math.max(0, h * h - d * d));
    }
    return X;
  };

  function verdictOf(): FlatBlockResult {
    const g = net.graph;
    const b = best as SolveRec | null;
    // no size works: the solve at s_max (audit 2026-12-08: not the last bisection step below it)
    const shown = b ?? atHi ?? solves[solves.length - 1];
    const cross = courseCrossings(net, shown.Y, inc, 2, bars);
    const folds: number[] = [];
    // a round worked into a ring is reported, not judged (its stitches slide on the ring): its
    // crossings neither (24 sc in a ch-8 ring bunch on it; the network has no such compliance)
    for (const [r, [k, m]] of cross) if (m && k / m > bc.fold_tol && !skip.has(r)) folds.push(r);
    const lab = (r: number) => (r >= 0 ? g.rounds[r].label : 'The piece');
    const pct = (x: number) => Math.round(x * 100);
    let needed = 0, needRound = -1;
    let verdict: FlatVerdict, reason: FlatReason, message: string;
    const natW = natural!.wave;
    if (!b) {
      const [comp, wr] = shown.compression;
      verdict = 'will not block flat'; reason = 'ruffle';
      // needed: at least the stretch tried (a lower bound — no size in range takes the fullness out), not 0
      needed = Math.max(0, shown.s / natural!.s - 1); needRound = wr;
      message = `${lab(wr)} stays ${pct(comp)} % too full even when pinned out ${pct(shown.s / natural!.s - 1)} % beyond its natural size: it would ruffle.`;
    } else {
      const [st, wr] = shown.stretch;
      const [comp, cr] = shown.compression;
      // how far the edge is pinned out beyond the natural size (audit 2026-12-08: not beyond the
      // reference size, which the message never meant)
      const edge = shown.s / natural!.s - 1;
      // the round that holds the edge out: the most compressed at the natural size (audit 2 §6: not at s = 1)
      if (edge >= st) { needed = Math.max(0, edge); needRound = natural!.compression[1]; } else { needed = st; needRound = wr; }
      // fullness pressed out at the natural size is blocking work too
      const pressed = comp > tol && comp > needed;
      if (pressed) { needed = comp; needRound = cr; }
      // ring contact (N9): rings that still overlap, or that hold their round stretched beyond what
      // a blocker can pin, are crowded — they stand up out of the plane: a ruffle
      const ov = rings.a.length ? ringOverlaps(rings, shown.Y) : [];
      // per round: its largest ring overlap, and whether most of its ring pairs touch (press)
      const ringMax = new Map<number, number>(), touch = new Map<number, [number, number]>();
      ov.forEach((o, k) => {
        const r = rings.round[rings.a[k]];
        ringMax.set(r, Math.max(ringMax.get(r) ?? 0, o));
        const t = touch.get(r) ?? [0, 0];
        touch.set(r, [t[0] + (o > RING_TOUCH ? 1 : 0), t[1] + 1]);
      });
      let ringR = -1, ringO = 0;
      for (const [r, o] of ringMax) if (o > ringO) { ringO = o; ringR = r; }
      let pressR = -1;
      for (const [r, [n, m]] of touch) if (2 * n >= m && (pressR < 0 || (ringMax.get(r) ?? 0) > (ringMax.get(pressR) ?? 0))) pressR = r;
      const overlap = ringO > bc.fold_tol;
      // side fullness: the course length of each run along row ends against the side it covers, in
      // the blocked state (from its first row end to its last, plus that row's height)
      let sideF = 0, sideR = -1;
      for (const run of sideRuns(net)) {
        const A = run.anchors.filter((a) => inc[a] && !Number.isNaN(shown.Y[2 * a]));
        if (A.length < 2) continue;
        let W = 0;
        for (let k = 0; k < run.ids.length; k++) W += net.width[run.ids[k]];
        let E = 0;
        const along = (X: ArrayLike<number>) => { let L = 0; for (let k = 0; k + 1 < A.length; k++) L += Math.hypot(X[2 * A[k + 1]] - X[2 * A[k]], X[2 * A[k + 1] + 1] - X[2 * A[k] + 1]); return L; };
        if (net.c2c) {
          const L = tileSide(net, run.ids);
          if (L === null) continue;
          E = (L * along(shown.Y)) / along(emb.P);
        } else E = along(shown.Y) + (net.height[A[0]] + net.height[A[A.length - 1]]) / 2;
        const f = W / E - 1;
        if (f > sideF) { sideF = f; sideR = run.round; }
      }
      // … and each row against the row it is worked into (N50): side by side or full, the fuller is named
      let onRow = false;
      for (const [r, f] of rowFullness(net, shown.Y, inc)) if (f > sideF) { sideF = f; sideR = r; onRow = true; }
      const crowdedStretch = needed > bc.t1 && pressR >= 0;
      if (overlap || crowdedStretch) {
        const r = overlap ? ringR : pressR;
        verdict = overlap || needed > bc.t2 ? 'will not block flat' : 'firm pinning'; reason = 'rings';
        message = overlap
          ? `${lab(r)}: its rings are crowded — neighbouring rings overlap by ${pct(ringO)} % even when pinned out: they stand up, it would ruffle.`
          : verdict === 'will not block flat'
            ? `${lab(r)}: its rings are crowded — side by side they push the piece out ${pct(needed)} %: they stand up, it would ruffle.`
            : `Blocks flat with firm pinning: ${lab(r)}'s rings are crowded — side by side they push the piece out ${pct(needed)} %.`;
      } else if (sideF > tol && sideF > bc.t1) {
        // (2026-12-10) a row or border worked along row ends with more stitches than the side is long:
        // pinned flat it can only wave in the plane — too full along that side, as a round too full
        verdict = sideF > bc.t2 ? 'will not block flat' : 'firm pinning'; reason = sideF > bc.t2 ? 'ruffle' : 'full';
        const where = onRow ? 'for the row it is worked into' : 'along the side it is worked on';
        needed = Math.max(needed, sideF); needRound = sideR;
        message = verdict === 'will not block flat'
          ? `${lab(sideR)} is ${pct(sideF)} % too full ${where}: it would ruffle.`
          : `Blocks flat with firm pinning: ${lab(sideR)} is ${pct(sideF)} % too full ${where}.`;
      } else if (folds.length) {
        let fr = folds[0];
        for (const r of folds) { const [k, m] = cross.get(r)!, [k0, m0] = cross.get(fr)!; if (k / m > k0 / m0) fr = r; }
        verdict = 'will not block flat'; reason = 'folds';
        message = `${lab(fr)} folds over itself even when pinned out: it would ruffle.`;
      } else if (shown.wave[0] > wTol && shown.wave[0] > needed && needed <= bc.t2) {
        // N29: a round waving in the plane has more stitches than its room. Pinned, its fullness is
        // pressed out (as `pressed` below): firm pinning beyond t1, never on its own a ruffle — the
        // evidence pieces with such rounds (White's tidy, trefoil, fringe wheel) do block; and they never
        // soften a piece that must stretch or cup beyond t2 (the hyperbolic plane)
        const [wv, wvr] = shown.wave;
        needed = wv; needRound = wvr;
        if (edge > 1e-9 && wv > bc.t2) {
          // (2026-12-08, follow-up to audit §1.1) the pins press a wave out at the natural size (every
          // evidence piece above is pinned there); a round still waving when the edge has been pulled
          // out beyond it is fullness the pins did not take up — beyond t2 a ruffle, as a round too
          // full along its side (the hyperbolic plane: pinned 18 % out, Rnd 6 still 89 % too long)
          verdict = 'will not block flat'; reason = 'ruffle';
          message = `${lab(wvr)} still waves in the plane with the edge pinned out ${pct(edge)} % beyond its natural size — its outline ${pct(wv)} % longer than its shape: it would ruffle.`;
        } else if (wv > bc.t1) {
          verdict = 'firm pinning'; reason = 'full';
          message = `Blocks flat with firm pinning: ${lab(wvr)} waves in the plane — its outline ${pct(wv)} % longer than its shape: it has more stitches than its room, pressed out by the pins.`;
        } else {
          verdict = 'blocks flat'; reason = '';
          message = `Blocks flat. (${lab(wvr)} waves a little in the plane: its outline ${pct(wv)} % longer than its shape.)`;
        }
      } else if (pressed && needed > bc.t1) {
        verdict = 'firm pinning'; reason = 'full';
        message = `Blocks flat with firm pinning: ${lab(needRound)} is ${pct(needed)} % too full — pinned at its natural size, the fullness is pressed out.`;
      } else if (needed > bc.t2) {
        verdict = 'will not block flat';
        reason = edge >= st ? 'stretch' : 'cup';
        message = edge >= st
          ? `The edge would have to be pinned out ${pct(needed)} % beyond its natural size (${lab(needRound)} is too full).`
          : `${lab(needRound)} would have to stretch ${pct(needed)} % to lie flat: it would cup.`;
      } else if (needed > bc.t1) {
        verdict = 'firm pinning'; reason = 'stretch';
        message = edge >= st
          ? `Blocks flat with firm pinning: pin the edge out ${pct(needed)} % (${lab(needRound)} is full).`
          : `Blocks flat with firm pinning: ${lab(needRound)} stretches ${pct(needed)} %.`;
      } else { verdict = 'blocks flat'; reason = ''; message = 'Blocks flat.'; }
    }
    // (audit 2026-12-08) the rounds the verdict could not judge, named in the message; none judged at all: no verdict
    const notJudged: NotJudged[] = [], fit = net.shawl ? rowFit(net.shawl, opts.uptoRound) : [];
    let anyJudged = false;
    g.rounds.forEach((R, r) => {
      if (R.first < 0 || (opts.uptoRound !== undefined && r > opts.uptoRound)) return;
      let st = 0;
      for (let i = R.first; i <= R.last && i < net.nNodes; i++) if (inc[i] && countsAsStitch(g.nodes[i])) st++;
      if (st < 2) return;
      const v = shown.rounds.get(r);
      if (skip.has(r)) notJudged.push({ round: r, why: 'ring' });
      else if (!v || !isJudged(v)) notJudged.push({ round: r, why: v && v.longBars > 0 ? 'loop length' : 'unmeasured' });
      else {
        anyJudged = true;
        if (loopsR.has(r) && v.bars === null) notJudged.push({ round: r, why: 'loops' });
        // partly judged (audit 2 §6): what the chain bars cannot say
        if ((v.barStretch ?? 0) > bc.t1 || -(v.barTautCrowd ?? 0) > tol) notJudged.push({ round: r, why: 'taut chains' });
        if (v.longBars > 0) notJudged.push({ round: r, why: 'loop length' });
      }
    });
    if (notJudged.length) {
      const why = {
        ring: 'worked into a ring, its stitches slide on it', loops: 'fans on chain loops with no chain between them, judged for stretch only', unmeasured: 'nothing to measure its course by',
        'taut chains': 'its chains are pulled taut: their stretch, and how close they draw its stitches, are not judged — nominal chain lengths, no contact',
        'loop length': 'chain loops longer than a half circle over their span: neither their length nor how close they draw its stitches is judged — the plane cannot tell a designed arch from excess chain',
      };
      // grouped by reason, in order of first appearance ("Rnd 3, Rnd 5 (…)")
      const groups = new Map<NotJudged['why'], number[]>();
      for (const x of notJudged) { if (!groups.has(x.why)) groups.set(x.why, []); groups.get(x.why)!.push(x.round); }
      const list = `Not judged: ${[...groups].map(([w, rs]) => `${rs.map(lab).join(', ')} (${why[w]})`).join('; ')}.`;
      // (7.9) a shawl's rows are judged by their length, below
      if (fit.length) message += ' Rows of groups worked into chain spaces and rows of chain loops are judged only by how long they are for their place.';
      else if (!anyJudged) { verdict = 'not judged'; reason = ''; needed = 0; needRound = -1; message = `${list} No round of this piece can be judged blocked.`; }
      else message += ` ${list}`;
    } else if (!anyJudged) { verdict = 'not judged'; reason = ''; needed = 0; needRound = -1; message = 'Not judged: no round of this piece can be judged blocked.'; }
    // (7.9) a shawl's rows against their places in the drawing: four rows on end with more stitches than room, by more than t2, ruffle,
    // whatever the plane makes of them (a fan slides on its loop, so its row is not judged by its springs, N20)
    const least = fit.indexOf(Math.min(...fit));
    if (least >= 0 && fit[least] < 1 - bc.t2) {
      verdict = 'will not block flat'; reason = 'ruffle'; needed = 1 / fit[least] - 1; needRound = least + 4;
      message = `${lab(least + 4)} to ${lab(least + 7)} have ${pct(needed)} % more stitches than room: they would ruffle.`;
    }
    // N23: a border round corner-to-corner tiles whose corners were not found starts from no layout of its
    // own: what it does then says nothing about the piece
    const unlaid = c2cUnlaid(g, net.c2c, net.outline?.roundKind);
    if (unlaid >= 0 && verdict === 'will not block flat') {
      verdict = 'not judged'; reason = ''; needed = 0; needRound = -1;
      message = `Not judged: the corners of ${lab(unlaid)} were not found, so the border could not be laid out round the corner-to-corner tiles.`;
    }
    // (2026-12-09) the sim and the stitch-count rule disagree: flagged, never silent, no verdict changed
    const disagrees: Disagreement[] = [];
    if (verdict !== 'not judged') {
      const judgedR = [...shown.rounds].filter(([r, v]) => !skip.has(r) && isJudged(v) && (opts.uptoRound === undefined || r <= opts.uptoRound)).map(([r]) => r);
      const fl = analyzeFlatness(g, net.params, { rule: 'v0.4.4', tol: config.flatness?.tol, chainSlackMin: config.flatness?.chain_slack_min, chainNominal: config.flatness?.chain_nominal });
      const cls = new Map(fl.rounds.map((x) => [x.round, x]));
      const read = judgedR.map((r) => cls.get(r)).filter((x): x is NonNullable<typeof x> => !!x && x.class !== 'n/a');
      // a project's border is read along its sides, not as a round (joinfit.ts): its first round, by side
      const border = fl.border, bRound = border ? g.pieces![border.piece].firstRound : -1;
      const off = border && judgedR.includes(bRound) ? border.runs.filter((x) => x.class !== 'ok') : [];
      const sides = (xs: typeof off, way: string) => {
        const n = xs.map((x) => Math.round(Math.abs(x.off))), lo = Math.min(...n), hi = Math.max(...n);
        return `about ${lo === hi ? lo : `${lo} to ${hi}`} ${hi === 1 ? 'stitch' : 'stitches'} too ${way} along ${xs.length} of its ${border!.runs.length} sides`;
      };
      const wavy = off.filter((x) => x.class === 'wavy'), tight = off.filter((x) => x.class !== 'wavy');
      const borderSays = [wavy.length ? `${sides(wavy, 'many')} (waves)` : '', tight.length ? `${sides(tight, 'few')} (pulls in)` : ''].filter(Boolean).join(' and ');
      if (verdict === 'blocks flat' || verdict === 'firm pinning') {
        for (const x of read) if (x.class === 'ruffle' || x.class === 'cup') disagrees.push({ round: x.round, countClass: x.class, e: x.e });
        const says = disagrees.map((d) => `${lab(d.round)} as ${pct(Math.abs(d.e))} % ${d.countClass === 'ruffle' ? 'over flat (ruffles)' : 'short of flat (cups)'}`);
        if (borderSays) {
          const rel = (x: (typeof off)[number]) => x.coverMm / x.lengthMm - 1;
          const worst = off.reduce((a, x) => (Math.abs(rel(x)) > Math.abs(rel(a)) ? x : a));
          disagrees.push({ round: bRound, countClass: worst.class === 'wavy' ? 'ruffle' : 'cup', e: rel(worst) });
          says.push(`the border’s ${lab(bRound)} as ${borderSays}`);
        }
        if (disagrees.length) {
          const say = says.join(', ');
          message += ` The stitch-count rule reads ${say}; the simulation finds room for ${disagrees.length > 1 ? 'them' : 'it'} in the plane. The two disagree — a swatch would settle it.`;
        }
      } else if (!borderSays && read.length && read.every((x) => x.class === 'flat')) {
        const x = read.find((y) => y.round === needRound) ?? read[read.length - 1];
        disagrees.push({ round: x.round, countClass: 'flat', e: x.e });
        message += ' The stitch-count rule reads every judged round as flat; the simulation does not find it blocks. The two disagree — a swatch would settle it.';
      }
    }
    const positions = placed(shown.Y);
    const s = b ? b.s : shown.s;
    return {
      verdict, reason, message, s: b ? b.s : null, shownS: shown.s, needed, neededRound: needRound,
      natural: natural!.s, naturalBound: natural!.s <= sLo ? 'min' : !taut(natural!) ? 'ref' : null,
      stretch: shown.stretch[0], stretchRound: shown.stretch[1], compression: shown.compression[0], compressionRound: shown.compression[1],
      wave: shown.wave[0], waveRound: shown.wave[1], naturalWave: natW[0], naturalWaveRound: natW[1],
      rounds: [...shown.rounds].map(([round, v]) => ({ round, ...v, judged: !skip.has(round) && isJudged(v) })),
      positions,
      pins: nodes.map((node, k) => ({ node, x: at(k, s, 0), y: at(k, s, 1) })),
      pinMode: mode, sewnEnds: sewn.length > 0, repeats: pins.repeats, symmetric: pins.symmetric, valleys: pins.valleys,
      solves: solves.map((r) => ({ s: r.s, compression: r.compression[0], stretch: r.stretch[0], iters: r.iters, converged: r.converged, loose: r.loose, gnorm: r.gnorm, ms: r.ms, pull: r.pull, status: r.status })),
      converged: shown.converged, convergedLoose: shown.loose,
      convergence: {
        converged: shown.converged, gradRel: fTaut > 0 ? shown.gnorm / fTaut : NaN, iters: shown.iters, status: shown.status,
        solves: solves.length, solvesConverged: solves.filter((r) => r.converged).length,
      }, notJudged, ...(fit.length ? { byLength: true as const } : {}), ...(pins.shawl ? { wire: nodes.length - pins.shawl.points } : {}), disagrees, ms: clock() - t0, crossings: cross, embedding: emb,
    };
  }

  return {
    embedding: emb,
    pins,
    run(deadline = Infinity) {
      while (!finished) {
        if (!cur) break;
        if (!cur.opt) {
          // made already (asked for twice), or by a helper; while a helper is on it, wait for it
          // (it started earlier) — unless this call may not return before the end
          const got = made.get(cur.key) ?? opts.pool?.take(cur.key);
          if (got === 'busy' && deadline !== Infinity) return 'running';
          if (got && got !== 'busy') { finishSolve(got); continue; }
          cur.opt = makeOpt(cur.s, cur.start ? cur.start.Y : null, cur.sStart);
        }
        const st = cur.opt.run(deadline);
        if (st === 'running') return 'running';
        finishSolve(rawOf(cur.opt, cur.t));
        if (deadline !== Infinity && clock() >= deadline && !finished) return 'running';
      }
      return 'done';
    },
    progress() { return finished ? 1 : Math.min(0.95, solves.length / planned); },
    positions() {
      if (finished) return (finished as FlatBlockResult).positions;
      const src = Float64Array.from(base);
      const opt = cur?.opt;
      if (opt) free.forEach((p, q) => { src[2 * p] = opt.x[2 * q]; src[2 * p + 1] = opt.x[2 * q + 1]; });
      stand(src);
      return placed(src);
    },
    solve(s: number, start: Float64Array | null, sStart: number): FlatServeJob {
      const t = clock();
      const opt = makeOpt(s, start, sStart);
      let raw: FlatSolveRaw | null = null;
      return {
        run(deadline = Infinity) {
          if (!raw && opt.run(deadline) !== 'running') raw = rawOf(opt, t);
          return raw;
        },
      };
    },
    result() { return finished; },
  };
}

/**
 * Runs of stitches worked along the row ends of one side (notation 3.9 / 3.15 `part: "side"`): per
 * run its round, its stitches and the distinct row-end nodes it is worked into, in working order.
 * A run is 3 or more consecutive counting stitches of one round (chains between them allowed) all
 * of whose legs go into row ends.
 */
export function sideRuns(net: Network): { round: number; ids: number[]; anchors: number[] }[] {
  const g = net.graph, out: { round: number; ids: number[]; anchors: number[] }[] = [];
  for (const R of g.rounds) {
    if (R.first < 0) continue;
    let cur: number[] = [];
    const flush = () => {
      if (cur.length >= 3) {
        const anchors: number[] = [];
        for (const i of cur) for (const a of g.nodes[i].into) if ('node' in a && !anchors.includes(a.node)) anchors.push(a.node);
        out.push({ round: R.index, ids: cur, anchors });
      }
      cur = [];
    };
    for (let i = R.first; i <= R.last && i < net.nNodes; i++) {
      const nd = g.nodes[i];
      if (!countsAsStitch(nd)) { if (nd.type !== 'ch' && cur.length) flush(); continue; }
      if (nd.into.length && nd.into.every((a) => 'node' in a && a.part === 'side')) cur.push(i); else flush();
    }
    flush();
  }
  return out;
}

/**
 * N50: how much too full each row is for the row it is worked into, in the plane (rounds with their share,
 * > 0 only). A row of height h lies along the row below or bends round it, and a strip that turns a whole
 * turn has its outer edge 2πh longer than its inner; what a row has beyond that it cannot lay down, though
 * its stitches lean. Judged: rows of 3 or more counting stitches, each worked into stitches of one other
 * round (none into a chain space, a ring or a row end: a loop leaves room of its own).
 */
export function rowFullness(net: Network, Y: ArrayLike<number>, inc: Uint8Array): [number, number][] {
  const g = net.graph, out: [number, number][] = [];
  for (const R of g.rounds) {
    if (R.kind !== 'row' || R.first < 0) continue;
    let W = 0, h = 0, k = 0, below = -1, ok = true;
    for (let i = R.first; i <= R.last && i < net.nNodes; i++) {
      const nd = g.nodes[i];
      if (!countsAsStitch(nd)) continue;
      if (!inc[i]) { ok = false; break; }
      W += net.width[i]; h += net.height[i]; k++;
      for (const a of nd.into) {
        const r = 'node' in a && a.part !== 'side' ? g.nodes[a.node].round : -1;
        if (r < 0 || r === R.index || (below >= 0 && r !== below)) ok = false;
        else below = r;
      }
    }
    if (!ok || below < 0 || k < 3) continue;
    let E = 0, last = -1;
    for (let i = g.rounds[below].first; i <= g.rounds[below].last; i++) {
      if (i < 0 || !inc[i] || Number.isNaN(Y[2 * i]) || g.nodes[i].type === 'slst') continue;
      if (last >= 0) E += Math.hypot(Y[2 * i] - Y[2 * last], Y[2 * i + 1] - Y[2 * last + 1]);
      last = i;
    }
    const f = E > 0 ? (W - 2 * Math.PI * (h / k)) / E - 1 : 0;
    if (f > 0) out.push([R.index, f]);
  }
  return out;
}

/**
 * The side a run of border stitches covers round corner-to-corner tiles (N23), mm: its own stretch of the
 * border's reference curve, the corners it turns included; null when the border has no layout. (The row
 * end of a tile hangs on the tile's last stitch, which stands for a cell's side and may be a cell away.)
 */
export function tileSide(net: Network, ids: number[]): number | null {
  const o = net.outline, r = net.graph.nodes[ids[0]].round, P = o?.courses.get(r)?.poly.P;
  if (!o || !P || !ids.every((i) => Number.isFinite(o.S[i]))) return null;
  let L = (net.width[ids[0]] + net.width[ids[ids.length - 1]]) / 2;
  for (let k = 0; k + 1 < ids.length; k++) { const d = o.S[ids[k + 1]] - o.S[ids[k]]; L += Math.abs(d - P * Math.floor(d / P + 0.5)); }
  return L;
}

/** Blocked solve from the reference embedding, synchronously. */
export function blockFlat(net: Network, opts: FlatBlockOptions = {}): FlatBlockResult {
  const job = setupFlatBlock(net, opts);
  job.run();
  return job.result()!;
}

/**
 * N25: the arm-reach floor of the pin-out size (setupFlatBlock): over the pins whose node is a stitch
 * of a later round worked into a node of an arm (`onArm` of a spine whose stem no round works on its
 * other side — not a leaf — the pinned node not itself on that arm: a frame on the tips, not a point
 * pinned at its own stitches), the median of |tip − c| / |target − c|, at most 1; 0 without such pins
 * (no floor). Port: `crolab.blocking.arm_reach_floor`.
 */
export function armReachFloor(net: Network, P: ArrayLike<number>, c: [number, number] | number[], nodes: number[], T: ArrayLike<number>): number {
  // a leaf (its chain worked on the other side, N17) is fabric, not an arm
  const g = net.graph;
  const otherSide = new Set<number>();
  for (const nd of g.nodes) for (const an of nd.into) if ('node' in an && an.part === 'base') otherSide.add(an.node);
  const arms = net.spines.filter((sp) => !sp.stem.some((v) => otherSide.has(v)));
  if (!arms.length) return 0;
  const r: number[] = [];
  nodes.forEach((i, k) => {
    const a = net.anchors[i]?.[0];
    // a stitch of a later round worked into the arm (a frame on the tips), not the arm's own stitch
    const tip = a !== undefined && arms.some((sp) => onArm(sp, a) && !onArm(sp, i));
    if (!tip || Number.isNaN(P[2 * a])) return;
    const dt = Math.hypot(T[2 * k] - c[0], T[2 * k + 1] - c[1]);
    if (dt > 0) r.push(Math.hypot(P[2 * a] - c[0], P[2 * a + 1] - c[1]) / dt);
  });
  if (!r.length) return 0;
  r.sort((x, y) => x - y);
  const m = r.length >> 1;
  return Math.min(1, r.length % 2 ? r[m] : 0.5 * (r[m - 1] + r[m]));
}
