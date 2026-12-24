/**
 * "On a ball": finished ball lace on the balloon it is stiffened on (physics.md §7.6). A viewer-level state like the
 * others: `simulate()`, the free, blocked, table and stuffed states and the verdicts never use it.
 *
 * Every stitch stays on a sphere, half a thread above the balloon, and the usual springs settle there. The balloon only
 * holds the stitches out: nothing sticks, and they slide over it freely.
 */
import { stitchParam, type SimConfig } from '../params';
import { GATHER_MAX } from './closedSurface';
import { dsincos, npMean } from './detmath';
import { referenceEmbedding } from './embedding';
import { vectors, type Vectors } from './fastpass';
import { Lbfgs, springEnergy, type SpringSet } from './lbfgs';
import { BEND_COURSE, COURSE, countsAsStitch, roundNodeIds, WALE, type Network } from './network';

/**
 * Rounded to about a millionth (a power of two, so that no plain decimal lies on the edge). Sines, logarithms and the like may differ in
 * their last digit from one browser to another, and the solver makes a tenth of a per cent of that: another size in the pattern, or another
 * draft chosen by the lace ball designer. What goes into the solver is rounded, the solver itself only adds, multiplies and takes roots:
 * so a ball comes out the same everywhere (seed contract, decision 65).
 */
const same = (v: number) => Math.round(v * 1048576) / 1048576 + 0;
/** The direction of a point, the point rounded first: opposite the start, a hair above or below decides between half a turn one way or the other. */
const bearing = (y: number, x: number) => same(Math.atan2(same(y), same(x)));

/** One half of a ball, or the whole of it: a piece worked in rounds out from a pole. */
export interface BallPart { piece: number; first: number; last: number; /** round 1 at the lower pole */ south: boolean; /** its right side lies inside */ insideOut: boolean }
export interface Ball {
  kind: 'halves' | 'whole';
  parts: BallPart[];
  /** stitches of the second half that are worked into the first one's last round */
  joins: number[];
}
/**
 * Why a piece is no ball lace: worked in rows; not begun on a ring; no chain loops (a solid piece is stuffed, stuff.ts); one piece that does not
 * close again (`open`: how much of a flat circle at its distance from the centre its last round fills); two pieces not joined all round in their last rounds; or other pieces.
 */
export type NoBall = 'rows' | 'start' | 'solid' | 'open' | 'apart' | 'pieces';
export type BallResult = { ok: true; ball: Ball } | { ok: false; reason: NoBall; open?: number };

/**
 * A piece worked from pole to pole has closed when its last round, its stitches and chains side by side, is at most this share of a
 * flat circle as far from the centre as it lies along the links. Flat lace fills that circle (0.3 and up in the library); on a ball an opening of
 * 60° from edge to edge still fills 0.19 of it.
 */
export const CLOSED_AT = 0.2;

/**
 * Whether the stitches make a ball: read off the graph alone. Either two pieces in rounds from a ring, the second joined to the
 * first in both their last rounds, all the way round; or one that grows from a ring and closes again. Both with chain loops.
 */
export function ballOf(net: Network): BallResult {
  const g = net.graph, no = (reason: NoBall, open?: number): BallResult => ({ ok: false, reason, ...(open === undefined ? {} : { open }) });
  const pieces = g.pieces?.length ? g.pieces : null;
  if (pieces && (pieces.length !== 2 || pieces.some((p) => p.firstNode < 0 || (p.role && p.role !== 'piece')))) return no('pieces');
  if (!g.rounds.length || g.rounds.some((r) => r.kind === 'row')) return no('rows');
  const parts: BallPart[] = (pieces ?? [null]).map((p, k) => ({ piece: p ? p.id : -1, first: p ? p.firstRound : 0, last: p ? p.lastRound : g.rounds.length - 1, south: k === 1, insideOut: false }));
  if (parts.some((p) => !g.spaces.some((s) => s.kind === 'ring' && s.round === p.first) || p.last - p.first < 2)) return no('start');
  if (parts.some((p) => !g.spaces.some((s) => s.kind === 'chsp' && s.round >= p.first && s.round <= p.last))) return no('solid');
  if (!pieces) {
    const ids = roundNodeIds(g, g.rounds.length - 1), d = fromPole(net, parts[0], ownOf(net, parts[0]).to), open = ids.reduce((s, i) => s + net.width[i], 0) / (2 * Math.PI * npMean(ids.map((i) => d[i])));
    return open <= CLOSED_AT ? { ok: true, ball: { kind: 'whole', parts, joins: [] } } : no('open', open);
  }
  const [A, B] = pieces, joins: number[] = [];
  for (let i = B.firstNode; i <= B.lastNode; i++) {
    const into = net.anchors[i].filter((a) => a >= A.firstNode && a <= A.lastNode);
    if (!into.length) continue;
    if (g.nodes[i].round !== B.lastRound || into.some((a) => g.nodes[a].round !== A.lastRound)) return no('apart');
    joins.push(i);
  }
  // all the way round: no stretch of the first one's edge longer than a third without a join
  const edge = roundNodeIds(g, A.lastRound), at = [...new Set(joins.flatMap((i) => net.anchors[i]))].map((a) => edge.indexOf(a)).filter((k) => k >= 0).sort((a, b) => a - b);
  if (at.length < 3 || at.some((k, q) => (q ? k - at[q - 1] : k + edge.length - at[at.length - 1]) > edge.length / 3)) return no('apart');
  return { ok: true, ball: { kind: 'halves', parts, joins } };
}

/** The network of a part, and which particle of the whole each of its particles is. */
const ownOf = (net: Network, p: BallPart) => { const pn = net.project?.nets[p.piece]; return pn ? { own: pn.net, to: pn.toGlobal } : { own: net, to: Int32Array.from({ length: net.nParticles }, (_, i) => i) }; };

/** How far every particle of a part lies from its pole along the links (mm). */
export function fromPole(net: Network, p: BallPart, ids: Int32Array): Float64Array {
  const g = net.graph, d = new Float64Array(net.nParticles).fill(Infinity), mine = new Uint8Array(net.nParticles), near: number[][] = Array.from({ length: net.nParticles }, () => []);
  for (const i of ids) mine[i] = 1;
  for (let q = 0; q < net.m; q++) if ((net.kind[q] === COURSE || net.kind[q] === WALE) && mine[net.I[q]] && mine[net.J[q]]) { near[net.I[q]].push(q); near[net.J[q]].push(q); }
  const todo = new Set<number>();
  const from = (i: number, v: number) => { if (v < d[i]) { d[i] = v; todo.add(i); } };
  const ring = g.spaces.find((s) => s.kind === 'ring' && s.round === p.first), pole = ring && net.spaceParticle.get(ring.id);
  if (pole !== undefined) from(pole, 0);
  else for (const c of ring?.chains ?? []) from(c, ring!.chains.reduce((t, k) => t + net.width[k], 0) / (2 * Math.PI));
  // (few thousand stitches, every link about as long as the next: passes over what changed are quick enough)
  while (todo.size) { const now = [...todo]; todo.clear(); for (const i of now) for (const q of near[i]) from(net.I[q] === i ? net.J[q] : net.I[q], d[i] + net.L[q]); }
  return d;
}

/**
 * The start, as unit vectors: how far down from its pole a stitch lies by its distance along the links, how far round by the
 * piece's own flat layout. Where the second half's joins run backwards round the first one's edge, both halves have their
 * right side outside; where they run forwards, the second is put on inside out (`BallPart.insideOut` is set).
 */
export function ballStart(net: Network, cfg: SimConfig, ball: Ball): Float64Array {
  const Y = new Float64Array(3 * net.nParticles).fill(NaN), angle = new Float64Array(net.nParticles).fill(NaN), put = (i: number, down: number, round: number) => { const [sd, cd] = dsincos(down), [sr, cr] = dsincos(round); Y[3 * i] = sd * cr; Y[3 * i + 1] = sd * sr; Y[3 * i + 2] = cd; };
  for (const p of ball.parts) {
    const { own, to } = ownOf(net, p), E = referenceEmbedding(own, own.graph.rounds.length - 1, cfg), d = fromPole(net, p, to), lie = (k: number) => bearing(E.P[2 * k + 1] - E.centre[1], E.P[2 * k] - E.centre[0]);
    const back = new Map(Array.from(to, (q, k) => [q, k])), rim = roundNodeIds(net.graph, p.last).filter((i) => countsAsStitch(net.graph.nodes[i]));
    const long = ball.kind === 'halves' ? 2 * npMean(rim.map((i) => d[i])) : npMean(rim.map((i) => d[i])) + rim.reduce((s, i) => s + net.width[i], 0) / (2 * Math.PI);
    // the second half: turned over, and round until its joins lie on the loops they are worked into
    let way = 1, off = 0;
    if (p.south) {
      let best = -1;
      for (const w of [-1, 1]) {
        let c = 0, s = 0;
        for (const i of ball.joins) for (const a of net.anchors[i]) if (!Number.isNaN(angle[a])) { const t = angle[a] - w * lie(back.get(i)!); const [st, ct] = dsincos(t); c += ct; s += st; }
        const l = Math.sqrt(c * c + s * s);
        if (l > best) { best = l; way = w; off = bearing(s, c); }
      }
      p.insideOut = way > 0;
    }
    to.forEach((i, k) => {
      const down = Math.PI * Math.min(ball.kind === 'halves' ? 0.4985 : 0.9985, Math.max(0.0015, d[i] / long)), a = way * lie(k) + off;
      angle[i] = a; put(i, p.south ? Math.PI - down : down, a);
    });
  }
  return Y;
}

/** The links settling on a sphere of radius R (the yarn's middle), from unit vectors Y; resumable. */
export class BallSettle {
  readonly opt: Lbfgs;
  private readonly x: Float64Array;
  private readonly room: Vectors | null;
  /** `fast`: with the faster loop where there is one (fastpass.ts); it is let go when the solver is done, so it has to be run to its end at once. */
  constructor(net: Network, readonly R: number, Y: Float64Array, gtol = 1e-3, fast = false) {
    const N = net.nParticles, x = this.x = new Float64Array(3 * N), gx = new Float64Array(3 * N);
    const S: SpringSet = { n: N, m: net.m, I: net.I, J: net.J, L: net.L, kL: Float64Array.from(net.k, (k, q) => k / net.L[q]), slack: net.slack };
    this.room = fast ? vectors(3 * N, 43) : null; // (20 pairs, the direction, and a pair on its way in)
    this.opt = new Lbfgs((y, gy) => {
      this.lay(y);
      const E = springEnergy(S, x, gx);
      for (let i = 0; i < N; i++) {
        const o = 3 * i, a = y[o], b = y[o + 1], c = y[o + 2], l = Math.sqrt(a * a + b * b + c * c), t = (gx[o] * a + gx[o + 1] * b + gx[o + 2] * c) / (l * l), k = R / l;
        gy[o] = k * (gx[o] - t * a); gy[o + 1] = k * (gx[o + 1] - t * b); gy[o + 2] = k * (gx[o + 2] - t * c);
      }
      return E;
    }, Y, { gtol: gtol * R, maxIter: 20000, vectors: this.room });
  }
  private lay(y: ArrayLike<number>) { const { x, R } = this; for (let o = 0; o < x.length; o += 3) { const k = R / Math.sqrt(y[o] * y[o] + y[o + 1] * y[o + 1] + y[o + 2] * y[o + 2]); x[o] = k * y[o]; x[o + 1] = k * y[o + 1]; x[o + 2] = k * y[o + 2]; } }
  run(deadline = Infinity) { const st = this.opt.run(this.room ? Infinity : deadline); this.room?.free(); return st; }
  /** positions on the sphere */
  positions(): Float64Array { this.lay(this.opt.x); return Float64Array.from(this.x); }
}

/**
 * Links whose rest length is not the network's on a ball: [link, length]. A turn of a spiral runs on into the next: its last chain (or
 * stitch) and the first stitch of the next turn are neighbours like any two on the thread, one step on. The network measures that step over the
 * closed ring of the reference layout, as a step up into a new round (SPEC_NOTES N31): 8 to 16 mm in a mesh where every other such step is
 * 2 mm, and the last loop of every turn hangs loose there. (From the third turn on; round 1 is a ring pulled tight.)
 */
export function spiralSteps(net: Network, first = 0, last = net.graph.rounds.length - 1): [number, number][] {
  const g = net.graph, starts = new Set<number>(), out: [number, number][] = [];
  for (let r = first + 2; r <= last; r++) {
    const rd = g.rounds[r], f = rd.first;
    if (rd.kind === 'round' && !rd.turned && !g.rounds[r - 1].joined && f > 0 && g.nodes[f - 1].round === r - 1 && g.nodes[f - 1].type !== 'slst' && g.nodes[f].type !== 'slst' && net.anchors[f].length) starts.add(f);
  }
  if (!starts.size) return out;
  const step = (i: number) => (net.width[i] + net.width[i + 1]) / 2;
  for (let q = 0; q < net.m; q++) {
    const a = net.I[q], b = net.J[q];
    if (net.kind[q] === COURSE && b === a + 1 && starts.has(b)) out.push([q, step(a)]);
    else if (net.kind[q] === BEND_COURSE && b === a + 2 && (starts.has(b) || starts.has(a + 1))) out.push([q, step(a) + step(a + 1)]);
  }
  return out;
}

/** The lace as it is put on: a spiral's turns run on (`spiralSteps`), and a last round of a few stitches is drawn shut with the thread's end (as in the Stuffed view), its stitches one thread apart. */
function laceOf(net: Network, ball: Ball): { net: Network; shut: number } {
  const L = Float64Array.from(net.L, same), last = ball.parts[0].last, st = roundNodeIds(net.graph, last).filter((i) => countsAsStitch(net.graph.nodes[i])), shut = ball.kind === 'whole' && st.length <= GATHER_MAX;
  for (const p of ball.parts) for (const [q, l] of spiralSteps(net, p.first, p.last)) L[q] = l;
  if (shut) {
    const yarn = stitchParam(net.params, 'sc').width / 3;
    for (let q = 0; q < net.m; q++) if ((net.kind[q] === COURSE || net.kind[q] === BEND_COURSE) && net.particleRound[net.I[q]] === last && net.particleRound[net.J[q]] === last) L[q] = Math.min(L[q], net.kind[q] === COURSE ? yarn : 2 * yarn);
  }
  return { net: { ...net, L }, shut: shut ? last : -1 };
}

/** `along` is given where at least this share of a round's yarn runs between stitches side by side. */
const SIDE = 0.15;

/** One round on the balloon: how far its middle lies from the first pole (degrees), and how much its links are stretched on average (less than 0: squeezed);
 * `along`: only the links along the round, where stitches stand side by side (chains do not resist being squeezed, and say nothing). */
export interface BallRound { round: number; from: number; stretch: number; along?: number; /** its share of all the yarn, 0 to 1 */ share: number; /** drawn shut with the thread's end, or the round before that, which draws in with it: not judged */ shut?: boolean }
export interface Pull {
  /** the balloon's push as an even stretch: Σ pull · length of all links over Σ stiffness · length of the yarn's. Squeezed links count against it. */
  net: number;
  rounds: BallRound[];
  /** the most stretched link: by how much, and its later stitch */
  worst: { stretch: number; node: number };
}
/** What the lace does on a balloon: the pull it is under, round by round. */
export function pullOf(net: Network, x: ArrayLike<number>, shut = -1): Pull {
  const g = net.graph, sum = g.rounds.map(() => [0, 0, 0, 0]), worst = { stretch: 0, node: 0 };
  let w = 0, s = 0;
  for (let q = 0; q < net.m; q++) {
    const a = 3 * net.I[q], b = 3 * net.J[q], dx = x[a] - x[b], dy = x[a + 1] - x[b + 1], dz = x[a + 2] - x[b + 2], d = Math.sqrt(dx * dx + dy * dy + dz * dz), e = net.slack[q] && d < net.L[q] ? 0 : d - net.L[q];
    w += (net.k[q] * e * d) / net.L[q];
    if (net.kind[q] !== COURSE && net.kind[q] !== WALE) continue;
    s += net.k[q] * d;
    const r = sum[Math.max(net.particleRound[net.I[q]], net.particleRound[net.J[q]])];
    r[0] += e; r[1] += net.L[q];
    if (net.kind[q] === COURSE && !net.slack[q]) { r[2] += e; r[3] += net.L[q]; }
    if (!(shut > 0 && Math.max(net.particleRound[net.I[q]], net.particleRound[net.J[q]]) >= shut - 1) && e / net.L[q] > worst.stretch) { worst.stretch = e / net.L[q]; worst.node = Math.max(net.I[q] < net.nNodes ? net.I[q] : -1, net.J[q] < net.nNodes ? net.J[q] : -1); }
  }
  const all = sum.reduce((t, r) => t + r[1], 0), rounds = sum.map(([e, l, ea, la], round) => { const ids = roundNodeIds(g, round), z = npMean(ids.map((i) => x[3 * i + 2] / Math.sqrt(x[3 * i] ** 2 + x[3 * i + 1] ** 2 + x[3 * i + 2] ** 2))); return { round, from: (Math.acos(Math.max(-1, Math.min(1, z))) * 180) / Math.PI, stretch: l ? e / l : 0, share: l / all, ...(la > SIDE * l ? { along: ea / la } : {}), ...(shut > 0 && round >= shut - 1 ? { shut: true } : {}) }; });
  return { net: s ? w / s : 0, rounds, worst };
}

/** The lace is taut enough to show and dry its pattern: the pull of links stretched this much on average (blocking.taut_strain: what a taut pin does). */
const TAUT = (cfg: SimConfig) => cfg.blocking.taut_strain;
/** … and it begins to lie on the balloon all over at a quarter of that. */
const FIRST = 0.25;
/** At the size suggested, a round stretched this many times the mean is too narrow for its place; one squeezed along itself as much as the rest is stretched is too full. */
const NARROW = 3, FULL = -1;
/** … and by this much more: settled from starts a hair apart, a round's stretch comes out up to 0.15 of a per cent apart. What is within that of a limit is not named. */
const SCATTER = 0.0015;
/** Rounds with less of the lace than this are not judged: a few stitches round a pole, which draw together anyhow. */
const COUNTS = 0.02;

/** What is known as soon as the lace has settled at the size suggested. */
export interface BallFit {
  /** the balloon's size, mm across */
  diameter: number;
  pull: Pull;
  /** rounds (indices) too narrow, and too full, for where they lie on a ball */
  narrow: number[]; full: number[];
  /** rounds at one of these limits: beyond it, but by no more than the settling scatters (not named; the lace ball designer looks for something better) */
  atLimit?: number[];
}
export interface BallReport extends BallFit {
  /** the balloon's size (mm across): suggested; from where the lace begins to be taut; up to where a round is stretched as far as easy blocking goes (blocking.t1). Null: there is no such size at or above the suggested one */
  diameter: number; from: number; to: number | null;
  /** the thread's thickness (mm): the yarn's middle lies half of it above the balloon */
  thread: number;
  kind: Ball['kind'];
  /** the second half shows its wrong side */
  insideOut: boolean;
  solves: number; iterations: number;
}
export interface BallOptions { /** a balloon of this size (mm across) instead of the one that fits */ diameter?: number; /** the thread's thickness, mm */ thread?: number; /** for work that is not cut in slices: about a third less time, the same numbers */ fast?: boolean }

type Try = { R: number; pull: Pull };

/** Lace on the balloon that fits it, as a resumable job. Throws for a piece that is no ball (`ballOf` tells beforehand). */
export function setupBall(whole: Network, cfg: SimConfig, o: BallOptions = {}) {
  const found = ballOf(whole);
  if (!found.ok) throw new Error('These stitches do not make a ball.');
  const ball = found.ball, { net, shut } = laceOf(whole, ball), half = (o.thread ?? 0) / 2, start = ballStart(net, cfg, ball), want = TAUT(cfg);
  let Y = start, now: BallSettle | null = null, shown: Float64Array | null = null, result: BallReport | null = null, solves = 0, iterations = 0, converged = true;
  const tries: Try[] = [];
  type Goal = 'size' | 'settle' | 'to' | 'from';
  let goal: Goal = o.diameter ? 'settle' : 'size', R = o.diameter ? o.diameter / 2 + half : firstSize(net, ball), steps = 0, best: { R: number; X: Float64Array; Y: Float64Array; pull: Pull } | null = null, to: number | null = null, from = 0;
  const judged = (p: Pull) => p.rounds.filter((r) => !r.shut && r.share >= COUNTS), tightest = (p: Pull) => Math.max(...judged(p).map((r) => r.stretch));
  /**
   * The next size to try for `value(pull) = aim`. Once taut the pull grows by about 0.6 for every unit of ln R; between the biggest try below
   * the aim and the smallest one above it, on the line between them, but well inside (the pull can jump where rounds slide past each other).
   */
  const next = (value: (p: Pull) => number, aim: number) => {
    const at = tries.map((t) => ({ u: Math.log(t.R), v: value(t.pull) - aim })), hi = at.filter((t) => t.v >= 0).sort((a, b) => a.u - b.u)[0], lo = at.filter((t) => t.v < 0 && (!hi || t.u < hi.u)).sort((a, b) => b.u - a.u)[0];
    if (lo && hi) { const f = -lo.v / (hi.v - lo.v); return same(Math.exp(lo.u + Math.max(0.15, Math.min(0.85, f)) * (hi.u - lo.u))); }
    const t = lo ?? hi;
    return same(Math.exp(t.u + Math.max(-0.12, Math.min(0.12, -t.v / 0.6)) * 1.15));
  };
  const net1 = (p: Pull) => p.net;
  function done(X: Float64Array, y: Float64Array) {
    const pull = pullOf(net, X, shut), t: Try = { R, pull };
    steps++;
    if (goal === 'size') {
      tries.push(t);
      if (Math.abs(pull.net - want) < 0.05 * want || steps > 14) { if (Math.abs(pull.net - want) > 0.25 * want) converged = false; goal = 'settle'; Y = y; return; }
      Y = y; R = next(net1, want); return;
    }
    if (goal === 'settle') {
      best = { R, X, Y: y, pull }; shown = X;
      if (o.diameter) { finish(); return; }
      tries.push(t); steps = 0; goal = 'to'; Y = y;
      if (tightest(pull) >= cfg.blocking.t1) { to = null; goal = 'from'; R = next(net1, FIRST * want); return; }
      R = next(tightest, cfg.blocking.t1); return;
    }
    tries.push(t);
    if (goal === 'to') {
      if (Math.abs(tightest(pull) - cfg.blocking.t1) < 0.004 || steps > 5) { to = R; steps = 0; goal = 'from'; Y = best!.Y; R = next(net1, FIRST * want); return; }
      Y = y; R = next(tightest, cfg.blocking.t1); return;
    }
    if (Math.abs(pull.net - FIRST * want) < 0.2 * FIRST * want || steps > 5) { from = R; finish(); return; }
    Y = y; R = next(net1, FIRST * want);
  }
  /** What the settled lace says at the size suggested. */
  function fitOf(): BallFit | null {
    if (!best) return null;
    const { R, pull } = best, mean = TAUT(cfg);
    /** the rounds too narrow and too full, by more than `more` */
    const beyond = (more: number) => [(r: BallRound) => Math.max(r.stretch, r.along ?? 0) > NARROW * Math.max(mean, pull.net) + more, (r: BallRound) => (r.along ?? 0) < FULL * mean - more].map((is) => judged(pull).filter(is).map((r) => r.round));
    const [narrow, full] = beyond(SCATTER);
    return { diameter: 2 * (R - half), pull, narrow, full, atLimit: beyond(0).flat().filter((r) => !narrow.includes(r) && !full.includes(r)) };
  }
  function finish() {
    const fit = fitOf()!, across = (r: number) => 2 * (r - half);
    result = { ...fit, from: from ? across(from) : fit.diameter, to: to === null ? null : across(to), thread: o.thread ?? 0, kind: ball.kind, insideOut: ball.parts.some((p) => p.insideOut), solves, iterations };
  }
  return {
    ball,
    /** the network that is solved: the piece's, with a spiral's turns running on and a small last round drawn shut */
    lace: net,
    /** Goes on until all is known; with `fit` only until the lace has settled at the size suggested (`fit()`): the range of sizes takes about as long again. */
    run(deadline = Infinity, until: 'fit' | 'end' = 'end'): 'running' | 'done' {
      while (!result && !(until === 'fit' && best)) {
        now ??= new BallSettle(net, R, Y, goal === 'settle' ? 2e-4 : 2e-3, o.fast);
        const st = now.run(deadline), X = now.positions();
        if (goal === 'size' || goal === 'settle') shown = X;
        if (st === 'running') return 'running';
        solves++; iterations += now.opt.iter;
        if (goal === 'settle' && st !== 'converged') converged = false;
        const y = Float64Array.from(X, (v) => v / R);
        now = null;
        done(X, y);
      }
      return 'done';
    },
    /** the yarn's middle, first pole up */
    positions(): Float64Array { return Float64Array.from(best?.X ?? shown ?? start.map((v) => v * R)); },
    converged: () => converged,
    fit: fitOf,
    report: () => result,
  };
}
export type BallJob = ReturnType<typeof setupBall>;

/** The size to try first: the way from pole to pole along the links is half a great circle. */
function firstSize(net: Network, ball: Ball): number {
  const way = ball.parts.reduce((s, p) => { const d = fromPole(net, p, ownOf(net, p).to), rim = roundNodeIds(net.graph, p.last).filter((i) => countsAsStitch(net.graph.nodes[i])); return s + npMean(rim.map((i) => d[i])); }, 0);
  return way / Math.PI;
}
