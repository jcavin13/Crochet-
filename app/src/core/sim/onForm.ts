/**
 * "On a form": stiffened lace on the cone, bell, egg or jar it is dried on (physics.md §7.8). The view of a ball (onBall.ts) for any round
 * body whose width at every distance along it is known (core/form/shape.ts). A viewer-level state like the others: `simulate()`, the free,
 * blocked, table and stuffed states, the ball and the verdicts never use it.
 *
 * Every stitch stays on the form and slides over it freely; the round that ends at its foot is held there, as by pins. What is worked after that
 * round leaves the form at the angle its stitch counts ask for: a flared edge, or a flounce worked into an earlier round.
 */
import type { SimConfig } from '../params';
import { neckDrop, outline, Profile, same, scaled, slope, type FormSpec } from '../form/shape';
import { dcos, dsin, dsincos, npMean } from './detmath';
import { vectors, type Vectors } from './fastpass';
import { referenceEmbedding } from './embedding';
import { Lbfgs, springEnergy, type SpringSet } from './lbfgs';
import { BEND_COURSE, COURSE, countsAsStitch, roundNodeIds, WALE, type Network } from './network';
import { fromPole, spiralSteps, type BallPart, type BallRound } from './onBall';
import type { Graph } from '../graph';

const bearing = (y: number, x: number) => same(Math.atan2(same(y), same(x)));

/** Why lace is not shown on a form: the pattern names none; it names a piece that is not there; or a piece for a round form is worked in rows or not begun on a ring. */
export type NoForm = 'none' | 'names' | 'rows' | 'start' | 'round';
export interface FormPart { /** id of the piece; -1: the whole pattern */ piece: number; spec: FormSpec; first: number; last: number }
export function formParts(net: Network, specs: readonly FormSpec[] | undefined): { ok: true; parts: FormPart[] } | { ok: false; reason: NoForm } {
  const g = net.graph, no = (reason: NoForm) => ({ ok: false as const, reason });
  if (!specs?.length) return no('none');
  const parts: FormPart[] = [];
  for (const spec of specs) {
    const own = g.pieces?.length ? g.pieces.filter((p) => p.firstNode >= 0 && (!spec.piece || p.name === spec.piece || p.def === spec.piece)) : spec.piece ? [] : [null];
    if (!own.length) return no('names');
    for (const p of own) parts.push({ piece: p ? p.id : -1, spec, first: p ? p.firstRound : 0, last: p ? p.lastRound : g.rounds.length - 1 });
  }
  if (g.pieces?.length && parts.length !== g.pieces.filter((p) => p.firstNode >= 0).length) return no('names');
  for (const p of parts) {
    if (p.spec.kind === 'flat') continue;
    if (g.rounds.slice(p.first, p.last + 1).some((r) => r.kind === 'row')) return no('rows');
    if (p.last - p.first < 1 || !g.spaces.some((s) => s.kind === 'ring' && s.round === p.first && (p.spec.kind === 'jar') === s.chains.length > 24)) return no('start');
    if (p.spec.to !== undefined && numbered(g, p.first, p.last, p.spec.to) <= p.first) return no('round');
  }
  return { ok: true, parts: parts.sort((a, b) => a.first - b.first) };
}

/** The round with this number in a piece; -1: none. */
const numbered = (g: Graph, first: number, last: number, n: number): number => { for (let r = first; r <= last; r++) if (g.rounds[r].label === `Rnd ${n}`) return r; return -1; };

/** What a piece does round by round: on the form, or on which other surface (0: the form and its edge). */
interface Lie { foot: number; surface: Int32Array; /** surfaces beside the form: the round each leaves it at */ leaves: number[]; /** the rounds they begin with: the thread is joined anew there */ fresh: number[] }
function lieOf(net: Network, p: BallPart, spec: FormSpec): Lie {
  const g = net.graph, n = g.rounds.length, foot = spec.to === undefined ? p.last : numbered(g, p.first, p.last, spec.to), surface = new Int32Array(n), leaves: number[] = [], fresh: number[] = [];
  for (let r = foot + 1; r <= p.last; r++) {
    // the round most of its stitches are worked into
    const votes = new Map<number, number>();
    for (const i of roundNodeIds(g, r)) for (const a of net.anchors[i]) { const q = net.particleRound[a]; if (q < r) votes.set(q, (votes.get(q) ?? 0) + 1); }
    const into = [...votes].sort((a, b) => b[1] - a[1] || b[0] - a[0])[0]?.[0] ?? r - 1;
    if (into === r - 1) surface[r] = surface[r - 1];
    else if (surface[into] === 0 && into <= foot) { leaves.push(into); fresh.push(r); surface[r] = leaves.length; } else surface[r] = surface[into];
  }
  return { foot, surface, leaves, fresh };
}

/** Lace settling on a form `k` times the size of the one named; resumable. y: every particle's distance along the form, laid out in the plane by its direction round it. */
export class FormSettle {
  readonly opt: Lbfgs;
  private readonly x: Float64Array;
  private readonly room: Vectors | null;
  /** `fast`: with the faster loop where there is one (fastpass.ts); it has to be run to its end at once then, as a ball. */
  constructor(net: Network, readonly k: number, private readonly on: readonly Profile[], private readonly which: Int32Array, private readonly held: Float64Array, y0: Float64Array, gtol: number, fast = false) {
    const N = net.nParticles, x = this.x = new Float64Array(3 * N), gx = new Float64Array(3 * N), q = new Float64Array(4);
    const S: SpringSet = { n: N, m: net.m, I: net.I, J: net.J, L: net.L, kL: Float64Array.from(net.k, (v, i) => v / net.L[i]), slack: net.slack };
    this.room = fast ? vectors(2 * N, 43) : null; // (20 pairs, the direction, and a pair on its way in)
    this.opt = new Lbfgs((y, gy) => {
      this.lay(y);
      const E = springEnergy(S, x, gx);
      for (let i = 0; i < N; i++) {
        const a = y[2 * i], b = y[2 * i + 1], l = Math.sqrt(a * a + b * b), c = a / l, d = b / l, fixed = held[i] >= 0;
        on[which[i]].read((fixed ? held[i] : l) / k, q);
        const out = fixed ? 0 : q[2] * (gx[3 * i] * c + gx[3 * i + 1] * d) + q[3] * gx[3 * i + 2], round = ((gx[3 * i + 1] * c - gx[3 * i] * d) * k * q[0]) / l;
        gy[2 * i] = out * c - round * d; gy[2 * i + 1] = out * d + round * c;
      }
      return E;
    }, y0, { gtol, maxIter: fast ? Math.ceil(PATIENCE / net.nNodes) : 20000, vectors: this.room });
  }
  private lay(y: ArrayLike<number>) {
    const { x, k, on, which, held } = this, q = new Float64Array(4);
    for (let i = 0; i < which.length; i++) {
      const a = y[2 * i], b = y[2 * i + 1], l = Math.sqrt(a * a + b * b);
      on[which[i]].read((held[i] >= 0 ? held[i] : l) / k, q);
      x[3 * i] = (k * q[0] * a) / l; x[3 * i + 1] = (k * q[0] * b) / l; x[3 * i + 2] = k * q[1];
    }
  }
  run(deadline = Infinity) { const st = this.opt.run(this.room ? Infinity : deadline); this.room?.free(); return st; }
  positions(): Float64Array { this.lay(this.opt.x); return Float64Array.from(this.x); }
}

export interface FormRound extends Omit<BallRound, 'from' | 'shut'> { /** how far along the form its middle lies, mm from where the lace begins; past the foot: its edge */ at: number }
export interface FormFit {
  piece: number;
  /** The form as the pattern names it. */
  named: FormSpec;
  /** The one that fits: `size` times as large; from where the lace begins to be taut, up to where a round is stretched too far (null: no such size at or above). Flat pieces: 1. */
  size: number; from: number; to: number | null;
  fits: FormSpec;
  pull: number; rounds: FormRound[];
  worst: { stretch: number; node: number };
  narrow: number[]; full: number[]; atLimit?: number[];
  /** The edge past the foot, and each flounce: how far it stands out, degrees from upright. */
  flare?: number;
  /** A sleeve on a jar: how much of its height the lace covers, mm. */
  tall?: number;
  flounces?: { round: number; angle: number }[];
}
export interface FormReport { parts: FormFit[]; thread: number; solves: number; iterations: number }
export interface FormOptions { forms: FormSpec[]; thread?: number; /** only the size that fits, not the range of sizes */ quick?: boolean }

/** Steps times stitches for a draft that is only tried on: a good one comes to rest within 1 to 7 million, one that takes much more is no use. */
const PATIENCE = 1.2e7;
const SIDE = 0.15, FIRST = 0.25, NARROW = 3, FULL = -1, /** a round is named only this much beyond a limit, and called near it this much before: rounds of tall posts come to rest up to 0.6 % apart from starts a hair apart */ SCATTER = 0.004, NEAR = 0.003, COUNTS = 0.02;
/** The chains of an egg's two halves lie beside each other along the line, not on top of each other: so many half threads from it. */
const BESIDE = 2;
/** An edge is pinned out at no more than 50° from upright, a flounce at no more than 65°: with more stitches than that takes its loops hang deeper, or it waves. */
const EDGE = 0.87, FLOUNCE = 1.13;

/** The mean width of what a round's loops hang on. */
const stitchWidth = (net: Network, r: number) => { const ids = roundNodeIds(net.graph, r).filter((i) => countsAsStitch(net.graph.nodes[i])); return ids.length ? npMean(ids.map((i) => net.width[i])) : 0; };

/** One piece on its form. */
function setupPart(net: Network, cfg: SimConfig, spec: FormSpec, half: number, quick: boolean) {
  const g = net.graph, p: BallPart = { piece: -1, first: 0, last: g.rounds.length - 1, south: false, insideOut: false }, lie = lieOf(net, p, spec), want = cfg.blocking.taut_strain, N = net.nParticles;
  const ids = Int32Array.from({ length: N }, (_, i) => i), d = fromPole(net, p, ids), E = referenceEmbedding(net, g.rounds.length - 1, cfg);
  const stitches = (r: number) => roundNodeIds(g, r).filter((i) => countsAsStitch(g.nodes[i])), mean = (r: number) => npMean((stitches(r).length ? stitches(r) : roundNodeIds(g, r)).map((i) => d[i]));
  const L = Float64Array.from(net.L, same), ringed = new Set(g.spaces.find((s) => s.kind === 'ring' && s.round === 0)?.chains);
  for (const [q, l] of spiralSteps(net)) L[q] = l;
  if (spec.kind === 'jar') {
    // the pattern has the ring of a sleeve chained loosely, as long as the stitches worked into it are wide (at its usual size a chain is a third shorter than an sc)
    const ring = ringed, wide = roundNodeIds(g, 0).filter((i) => !ring.has(i) && countsAsStitch(g.nodes[i])).reduce((s, i) => s + net.width[i], 0), loose = same(Math.max(1, wide / [...ring].reduce((s, i) => s + net.width[i], 0)));
    for (let q = 0; q < net.m; q++) if ((net.kind[q] === COURSE || net.kind[q] === BEND_COURSE) && ring.has(net.I[q]) && ring.has(net.J[q])) L[q] = same(L[q] * loose);
  }
  // a flounce is begun with the thread joined anew: the network has it run on from the end of the round before
  const K = Float64Array.from(net.k), begun = new Set(lie.fresh);
  for (let q = 0; q < net.m; q++) { const a = net.particleRound[net.I[q]], b = net.particleRound[net.J[q]]; if (a !== b && begun.has(Math.max(a, b)) && Math.min(a, b) === Math.max(a, b) - 1) K[q] = 0; }
  const lace: Network = { ...net, L, k: K };

  /* the surfaces */
  const body = new Profile(spec, 800), foot = body.foot, from = body.from, start = from ? Math.min(...d) : 0;
  /**
   * Half an egg ends in loops, and what is pinned along the line round the middle is the loops, as the pattern says, not the stitches they hang on:
   * the ribbon that ties the halves goes through them. So the last stitches lie as far before the line as a loop drawn out to a point is high.
   */
  const loops = spec.kind === 'egg' ? g.spaces.filter((s) => s.kind === 'chsp' && s.round === lie.foot && s.chains.length > 1).map((s) => s.chains) : [], tips = loops.flatMap((c) => [...new Set([Math.floor((c.length - 1) / 2), Math.ceil((c.length - 1) / 2)])].map((q) => c[q]));
  const arch = loops.length ? npMean(loops.map((c) => { const side = (c.reduce((s, i) => s + net.width[i], 0) + net.width[c[0]]) / 2, base = Math.max(0, body.around(foot) / loops.length - stitchWidth(net, lie.foot)) / 2; return Math.sqrt(Math.max(0, side * side - base * base)); })) : 0;
  const reach = mean(lie.foot) + arch, along = (r: number) => from + ((mean(r) - start) * (foot - from)) / Math.max(1e-6, reach - start);
  const width = (r: number) => roundNodeIds(g, r).reduce((s, i) => s + (g.nodes[i].type === 'slst' ? 0 : net.width[i]), 0);
  /**
   * The angle from upright at which rounds worked beyond a place lie smooth: as wide as they are at the end against the round they leave (both laid
   * straight). A last round of scallops says nothing: each is a bow on the loop below it. An edge of loops goes on as the form
   * does, for loops give that much; one of several rounds that do not grow hangs straight down, and a narrower one is drawn in under the foot (`hem`).
   */
  const angleOf = (rs: number[], base: number, r0: number, d0: number, least: number, most: number, hem = false) => {
    const wide = rs.length > 1 ? rs[rs.length - 2] : base, off = Math.max(1, mean(rs[rs.length - 1]) - d0), by = width(wide) / width(base), grow = Math.max(by, 1.04) - 1;
    if (hem && rs.length > 1 && by < 1.04) return same(by < 1 ? Math.max(-0.5, -Math.asin(Math.min(1, (r0 * (1 - by)) / off))) : Math.max(25 * (by - 1) * least, Math.asin(Math.min(1, (r0 * (by - 1)) / off))));
    return same(Math.max(least, Math.min(most, Math.asin(Math.min(1, (r0 * grow) / off)))));
  };
  const steep = spec.kind === 'cone' || spec.kind === 'bell' || spec.kind === 'doll' ? slope(spec) : 0, beyond = Array.from({ length: p.last - lie.foot }, (_, k) => lie.foot + 1 + k);
  const edge = beyond.filter((r) => lie.surface[r] === 0), long = foot + d.reduce((m, v) => (Number.isFinite(v) ? Math.max(m, v) : m), 0) + 60;
  const flare = edge.length ? angleOf(edge, lie.foot, body.around(foot) / (2 * Math.PI), reach, steep, EDGE, true) : undefined;
  let angles = lie.leaves.map(() => 0);
  const surfaces = (at: (r: number) => number): Profile[] => {
    const wide = new Profile(spec, long);
    angles = lie.leaves.map((r, k) => angleOf(beyond.filter((q) => lie.surface[q] === k + 1), r, wide.around(at(r)) / (2 * Math.PI), mean(r), steep + 0.12, FLOUNCE));
    return [new Profile(spec, long, { edge: flare ?? steep }), ...lie.leaves.map((r, k) => new Profile(spec, long, { leave: { at: at(r), angle: angles[k] } })), new Profile(spec, long, { edge: flare ?? steep, past: true })];
  };
  let on = surfaces(along);
  // (its edge has the last of the surfaces)
  const which = Int32Array.from(ids, (i) => lie.surface[net.particleRound[i]] || (net.particleRound[i] > lie.foot ? lie.leaves.length + 1 : 0)), pinned = new Set(spec.kind === 'jar' ? [] : tips.length ? tips : stitches(lie.foot));
  const Y0 = new Float64Array(2 * N);
  ids.forEach((i) => {
    const r = net.particleRound[i], a = bearing(E.P[2 * i + 1] - E.centre[1], E.P[2 * i] - E.centre[0]);
    const s = lie.surface[r] ? along(lie.leaves[lie.surface[r] - 1]) + d[i] - mean(lie.leaves[lie.surface[r] - 1]) : r > lie.foot ? foot + d[i] - reach : from + ((d[i] - start) * (foot - from)) / Math.max(1e-6, reach - start);
    const v = same(Math.max(from ? from * 0.5 : 0.3, tips.includes(i) || !Number.isFinite(s) ? foot : s));
    Y0[2 * i] = v * dcos(a); Y0[2 * i + 1] = v * dsin(a);
  });

  const inside = Uint8Array.from({ length: net.m }, (_, q) => { const a = net.particleRound[net.I[q]], b = net.particleRound[net.J[q]]; return a <= lie.foot && b <= lie.foot ? 1 : 0; });
  function pullOf(x: ArrayLike<number>, y: ArrayLike<number>) {
    const sum = g.rounds.map(() => [0, 0, 0, 0]), worst = { stretch: 0, node: 0 }; let w = 0, s = 0;
    for (let q = 0; q < net.m; q++) {
      if (!inside[q]) continue;
      const a = 3 * net.I[q], b = 3 * net.J[q], dx = x[a] - x[b], dy = x[a + 1] - x[b + 1], dz = x[a + 2] - x[b + 2], l = Math.sqrt(dx * dx + dy * dy + dz * dz), e = net.slack[q] && l < L[q] ? 0 : l - L[q];
      const r = Math.max(net.particleRound[net.I[q]], net.particleRound[net.J[q]]), t = sum[r], /** (the loops that a ribbon goes through say nothing about the size) */ ends = tips.length > 0 && r === lie.foot;
      if (!ends) w += (net.k[q] * e * l) / L[q];
      if (net.kind[q] !== COURSE && net.kind[q] !== WALE) continue;
      if (!ends) s += net.k[q] * l;
      t[0] += e; t[1] += L[q];
      if (net.kind[q] === COURSE && !net.slack[q]) { t[2] += e; t[3] += L[q]; }
      // (the first round lies round the hole at the tip, or is the ring of a sleeve: a chain that counts as a stitch is thinner than one there)
      if (r > 0 && e / L[q] > worst.stretch) { worst.stretch = e / L[q]; worst.node = Math.max(net.I[q] < net.nNodes ? net.I[q] : -1, net.J[q] < net.nNodes ? net.J[q] : -1); }
    }
    const all = sum.reduce((t, r) => t + r[1], 0);
    const rounds: FormRound[] = sum.map(([e, l, ea, la], round) => ({ round, at: npMean(roundNodeIds(g, round).map((i) => Math.sqrt(y[2 * i] ** 2 + y[2 * i + 1] ** 2))) - from * now!.k, stretch: l ? e / l : 0, share: l / all, ...(la > SIDE * l ? { along: ea / la } : {}) }));
    return { net: s ? w / s : 0, rounds, worst };
  }
  type Pull = ReturnType<typeof pullOf>;
  /** How far along the form the stitches of a round lie. */
  const far = (y: ArrayLike<number>, r: number) => npMean(stitches(r).filter((i) => !ringed.has(i)).map((i) => Math.sqrt(y[2 * i] ** 2 + y[2 * i + 1] ** 2)));

  let k = 1, y: Float64Array = Y0, now: FormSettle | null = null, last: { k: number; X: Float64Array; y: Float64Array; pull: Pull } | null = null, shown: Float64Array | null = null;
  let goal: 'size' | 'settle' | 'to' | 'from' = 'size', steps = 0, to: number | null = null, low = 0, result: FormFit | null = null, converged = true, solves = 0, iterations = 0;
  const tries: { k: number; pull: Pull }[] = [], judged = (q: Pull) => q.rounds.filter((r) => r.share >= COUNTS && r.round <= lie.foot), tightest = (q: Pull) => Math.max(...judged(q).map((r) => r.stretch));
  const next = (value: (q: Pull) => number, aim: number) => {
    const at = tries.map((t) => ({ u: Math.log(t.k), v: value(t.pull) - aim })), hi = at.filter((t) => t.v >= 0).sort((a, b) => a.u - b.u)[0], lo = at.filter((t) => t.v < 0 && (!hi || t.u < hi.u)).sort((a, b) => b.u - a.u)[0];
    if (lo && hi) { const f = -lo.v / (hi.v - lo.v); return same(Math.exp(lo.u + Math.max(0.15, Math.min(0.85, f)) * (hi.u - lo.u))); }
    const t = lo ?? hi;
    return same(Math.exp(t.u + Math.max(-0.12, Math.min(0.12, -t.v / 0.6)) * 1.15));
  };
  const net1 = (q: Pull) => q.net;
  function finish() {
    const b = last!, limit = NARROW * Math.max(want, b.pull.net), over = (more: number) => [(r: FormRound) => Math.max(r.stretch, r.along ?? 0) > limit + more, (r: FormRound) => (r.along ?? 0) < FULL * want - more].map((is) => judged(b.pull).filter(is).map((r) => r.round));
    const [narrow, full] = over(SCATTER);
    /** the thread's middle lies half a thread off the form */
    const size = (v: number) => { const w = spec.kind === 'jar' ? spec.around! / Math.PI : spec.wide!; return (v * w - 2 * half) / w; };
    result = {
      piece: -1, named: spec, size: size(b.k), from: size(low || b.k), to: to === null ? null : size(to), fits: scaled(spec, size(b.k)), pull: b.pull.net, rounds: b.pull.rounds, worst: b.pull.worst, narrow, full,
      atLimit: over(-NEAR).flat().filter((r) => !narrow.includes(r) && !full.includes(r)), ...(flare === undefined ? {} : { flare: (flare * 180) / Math.PI }), ...(spec.kind === 'jar' ? { tall: far(b.y, lie.foot) - far(b.y, 0) + net.height[stitches(0)[0]] } : {}), ...(lie.leaves.length ? { flounces: lie.leaves.map((round, q) => ({ round, angle: (angles[q] * 180) / Math.PI })) } : {}),
    };
  }
  function done(X: Float64Array, v: Float64Array) {
    const pull = pullOf(X, v), at = { k, pull }; steps++;
    if (goal === 'size') {
      tries.push(at); y = v;
      if (Math.abs(pull.net - want) < 0.02 * want || steps > 14) {
        if (Math.abs(pull.net - want) > 0.25 * want) converged = false;
        goal = 'settle';
        // the flounces leave the form where their rounds have come to lie
        if (lie.leaves.length) on = surfaces((r) => same((pull.rounds[r].at + from * k) / k));
        return;
      }
      k = next(net1, want); return;
    }
    if (goal === 'settle') {
      last = { k, X, y: v, pull }; shown = X;
      if (quick) { finish(); return; }
      tries.push(at); steps = 0; y = v;
      if (tightest(pull) >= cfg.blocking.t1) { goal = 'from'; k = next(net1, FIRST * want); } else { goal = 'to'; k = next(tightest, cfg.blocking.t1); }
      return;
    }
    tries.push(at);
    if (goal === 'to') {
      if (Math.abs(tightest(pull) - cfg.blocking.t1) < 0.004 || steps > 5) { to = k; steps = 0; goal = 'from'; y = last!.y; k = next(net1, FIRST * want); return; }
      y = v; k = next(tightest, cfg.blocking.t1); return;
    }
    if (Math.abs(pull.net - FIRST * want) < 0.2 * FIRST * want || steps > 5) { low = k; finish(); return; }
    y = v; k = next(net1, FIRST * want);
  }
  let before = 1;
  return {
    net: lace, foot: () => foot * (last?.k ?? k), /** the middles of an egg half's last loops */ tips,
    run(deadline = Infinity): 'running' | 'done' {
      while (!result) {
        if (!now) {
          // from the last size to this one everything moves along with the form
          const f = k / before, held = new Float64Array(N).fill(-1); before = k;
          for (const i of pinned) held[i] = same(k * foot - (tips.length ? BESIDE * half : 0));
          now = new FormSettle(lace, k, on, which, held, f === 1 ? y : y.map((v) => v * f), goal === 'settle' ? 2e-4 : 2e-3, quick);
        }
        const st = now.run(deadline), X = now.positions();
        if (goal === 'size' || goal === 'settle') shown = X;
        if (st === 'running') return 'running';
        solves++; iterations += now.opt.iter;
        if ((goal === 'settle' && st !== 'converged') || (quick && (st !== 'converged' || iterations * net.nNodes > PATIENCE))) { converged = false; if (quick) goal = 'settle'; }
        const v = Float64Array.from(now.opt.x); done(X, v); before = now.k; now = null;
      }
      return 'done';
    },
    positions(): Float64Array {
      if (!shown || spec.kind !== 'jar') return shown ?? new Float64Array(3 * N);
      // a sleeve can lie anywhere along its jar: it is shown standing at the foot of it
      const X = Float64Array.from(shown), low = npMean(stitches(lie.foot).map((i) => X[3 * i + 2])), by = -(foot - from) * (last?.k ?? k) - low;
      for (let i = 0; i < N; i++) X[3 * i + 2] += by;
      return X;
    },
    converged: () => converged, report: () => result, solves: () => solves, iterations: () => iterations,
  };
}

/** Lace on the forms its pattern names, as a resumable job. Throws where there are none (`formParts` tells beforehand). */
export function setupForm(whole: Network, cfg: SimConfig, o: FormOptions) {
  const found = formParts(whole, o.forms);
  if (!found.ok) throw new Error('This pattern names no form that fits its stitches.');
  const half = (o.thread ?? 0) / 2, parts = found.parts.map((p) => {
    const pn = whole.project?.nets[p.piece], own = pn ? pn.net : whole, to = pn ? pn.toGlobal : Int32Array.from({ length: whole.nParticles }, (_, i) => i);
    return { ...p, own, to, job: p.spec.kind === 'flat' ? null : setupPart(own, cfg, p.spec, half, !!o.quick) };
  });
  /**
   * The two halves of an egg are held loop to loop: where both have as many, one is turned, by half a loop at most, until the points meet. Lace
   * can be turned on its form as one likes, so nothing else changes.
   */
  let turn: { k: number; c: number; s: number } | null = null;
  const meet = () => {
    const [a, b] = parts.flatMap((p, k) => (p.job && p.spec.kind === 'egg' && p.job.tips.length ? [{ k, job: p.job, end: p.spec.end }] : [])); if (!a || !b || a.job.tips.length !== b.job.tips.length || a.end === b.end) return;
    // (one half is shown upside down, so that its angles run the other way)
    const n = a.job.tips.length, phase = (j: typeof a) => { const X = j.job.positions(); let c = 0, s = 0; for (const i of j.job.tips) { const [q, r] = dsincos(n * bearing(X[3 * i + 1], X[3 * i])); s += q; c += r; } return bearing(s, c); };
    const step = (2 * Math.PI) / n, by = -(phase(a) + phase(b)) / n, [s, c] = dsincos(same(by - step * Math.round(by / step))); turn = { k: b.k, c, s };
  };
  const L = Float64Array.from(whole.L);
  let report: FormReport | null = null;
  const flat = new Map<number, Float64Array>();
  /** Every piece by itself: its beginning at the origin, its form hanging down from there. */
  const own = (k: number): Float64Array => {
    const p = parts[k];
    if (p.job && turn?.k === k) { const X = Float64Array.from(p.job.positions()), { c, s } = turn; for (let i = 0; i + 2 < X.length; i += 3) { const x = X[i], y = X[i + 1]; X[i] = c * x - s * y; X[i + 1] = s * x + c * y; } return X; }
    if (p.job) return p.job.positions();
    let X = flat.get(k);
    if (!X) { const E = referenceEmbedding(p.own, p.own.graph.rounds.length - 1, cfg); X = new Float64Array(3 * p.own.nParticles); for (let i = 0; i < p.own.nParticles; i++) { X[3 * i] = E.P[2 * i] - E.centre[0]; X[3 * i + 1] = E.P[2 * i + 1] - E.centre[1]; } flat.set(k, X); }
    return X;
  };
  return {
    parts: found.parts,
    lace: { ...whole, L },
    run(deadline = Infinity): 'running' | 'done' {
      for (const p of parts) if (p.job && p.job.run(deadline) === 'running') return 'running';
      if (!report) meet();
      report ??= {
        parts: parts.map((p) => { const r = p.job?.report(), at = (q: number) => q + p.first; return r ? { ...r, piece: p.piece, rounds: r.rounds.map((x) => ({ ...x, round: at(x.round) })), worst: { ...r.worst, node: p.to[r.worst.node] }, narrow: r.narrow.map(at), full: r.full.map(at), atLimit: r.atLimit?.map(at), ...(r.flounces ? { flounces: r.flounces.map((x) => ({ ...x, round: at(x.round) })) } : {}) } : { piece: p.piece, named: p.spec, size: 1, from: 1, to: null, fits: p.spec, pull: 0, rounds: [], worst: { stretch: 0, node: 0 }, narrow: [], full: [] }; }),
        thread: o.thread ?? 0, solves: parts.reduce((s, p) => s + (p.job?.solves() ?? 0), 0), iterations: parts.reduce((s, p) => s + (p.job?.iterations() ?? 0), 0),
      };
      return 'done';
    },
    positions(): Float64Array {
      const X = new Float64Array(3 * whole.nParticles).fill(NaN);
      parts.forEach((p, k) => { const x = own(k), put = placing(parts.map((q) => ({ spec: q.job?.report()?.fits ?? q.spec, name: whole.graph.pieces?.[q.piece]?.name ?? '' })), k, x); for (let i = 0; i < p.to.length; i++) if (p.to[i] >= 0) { const v = put(x[3 * i], x[3 * i + 1], x[3 * i + 2]); X.set(v, 3 * p.to[i]); } });
      return X;
    },
    converged: () => parts.every((p) => !p.job || p.job.converged()),
    report: () => report,
  };
}
export type FormJob = ReturnType<typeof setupForm>;

type Put = (x: number, y: number, z: number) => [number, number, number];
/**
 * How a piece goes from its own frame (its beginning at the origin, the form below it) to its place among the others, z up, the front towards -y.
 * Flat pieces beside a doll are an angel's: a wing on either side of its neck, by the names of the pieces, and a halo over its head. `x`: the piece's own places.
 */
export function placing(all: { spec: FormSpec; name: string }[], k: number, x?: ArrayLike<number>): Put {
  const { spec, name } = all[k], doll = all.find((q) => q.spec.kind === 'doll')?.spec;
  if (spec.kind === 'egg') { const h = -outline(spec, 1)[1][1]; return spec.end === 'pointed' ? (x, y, z) => [x, y, z + h] : (x, y, z) => [x, -y, -z - h]; }
  if (spec.kind === 'flat') {
    if (!doll) return (a, b, c) => [a, b, c];
    if (/halo/i.test(name)) return (a, b, c) => [a, 0.97 * b, doll.high! + 0.1 * doll.ball! + 0.24 * b + c];
    // a wing points away from the ring it was begun on, and is sewn on there
    const [u0, v0] = x ? [x[0], x[1]] : [0, 0]; let u = 0, v = 0; for (let i = 0; i + 2 < (x?.length ?? 0); i += 3) if (Number.isFinite(x![i])) { u += x![i] - u0; v += x![i + 1] - v0; }
    const l = Math.sqrt(u * u + v * v) || 1, c = u / l, d = v / l, side = /left/i.test(name) ? -1 : 1, up = 0.25, z0 = doll.high! - neckDrop(doll) - 3, y0 = 0.29 * doll.ball!;
    return (a, b) => { const along = (a - u0) * c + (b - v0) * d, across = (b - v0) * c - (a - u0) * d, out = along * dcos(up) - across * dsin(up); return [side * (1 + out), y0 + 0.28 * Math.max(0, out), z0 + along * dsin(up) + across * dcos(up)]; };
  }
  if (spec.down) return (x, y, z) => [x, -y, -z];
  return (x, y, z) => [x, y, z + spec.high!];
}
