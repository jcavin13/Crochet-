/**
 * Incremental (interactive) sim: the same growth + relaxation as `simulate`, spread over many
 * short `step(budgetMs)` calls so a UI (or a Web Worker driving one) never blocks. Per-round
 * snapshots are kept, so once a round has been grown, showing it again is instant; blocked
 * solves are cached per round too.
 */
import type { Graph, Pattern } from '../graph';
import { simConfig as defaultConfig, type ParamSet, type SimConfig } from '../params';
import { hyp, now } from './lbfgs';
import { setupBlock, type BlockPin, type BlockResult, type BlockSetup, type PinStretch } from './blocking';
import { networkMetric, type ShapeMetric } from './metrics';
import { buildNetwork, type Network } from './network';
import { outlinePins } from './outline';
import { regionShape, type RegionReport } from './regions';
import { restOnTable } from './rest';
import { projectReport, type ProjectReport } from './projectReport';
import { projectPins } from './projectPins';
import { makeGrower } from './solve';

export interface CreateSimOptions {
  config?: SimConfig;
  /** Initial round to show (0-based). Default: the last. */
  uptoRound?: number;
  blocked?: boolean;
  /**
   * 'reference': the lab's tolerances (gtol 1e-6 per round, 1e-8 final) — results equal
   * `simulate()`; 'fast': 1e-4 / 1e-5 — same classes on every fixture, 10–40× fewer iterations,
   * but multistable shapes may settle in another minimum; 'auto' (default): reference up to
   * AUTO_REFERENCE_MAX_NODES nodes, fast above.
   */
  accuracy?: 'reference' | 'fast' | 'auto';
  gtolRound?: number;
  gtolFinal?: number;
  network?: Network;
  /**
   * Viewer option, not the shared spec (see table.ts): grow flat, then rest the piece on a table
   * under a weak weight. The relaxed state shown is the resting one; blocking starts from the flat
   * grown state. Default false (the plain free relaxation of physics.md).
   */
  table?: boolean;
  /**
   * Explicit pins for the blocked state of the last round (see BlockPin). Default: a piece with an
   * outline (rows, border, polygon) is pinned to its reference outline (outlinePins: a border's outer
   * round to its rectangle); any other piece physics.md §6.
   */
  pins?: BlockPin[];
}

export const AUTO_REFERENCE_MAX_NODES = 600;
/**
 * Projects (several pieces) always use the fast tolerances in 'auto' (a 2 × 2 granny blanket: under a
 * second; 12 motifs a few seconds), and are refused above this many nodes with a message that
 * suggests simulating a representative patch.
 */
export const PROJECT_MAX_NODES = 4000;
export const FAST_TOLERANCES = { gtolRound: 1e-4, gtolFinal: 1e-5 } as const;

export type SimPhase = 'growing' | 'relaxing' | 'blocking' | 'ready';

export interface BlockSummary {
  verdict: BlockResult['verdict'];
  message: string;
  meanAbsStrain: number;
  maxAbsStrain: number;
  buckleFraction: number;
  compressedFraction: number;
  converged: boolean;
  /** With explicit pins: the largest stretch per part. */
  pinStretch?: PinStretch;
  /** With explicit pins: number of pinned nodes. */
  pinCount?: number;
}

export interface StepResult {
  /** True when the requested state (round, relaxed/blocked) is fully solved. */
  done: boolean;
  energy: number;
  phase: SimPhase;
  /** Rounds relaxed so far (growth progress), and the round being shown. */
  roundsGrown: number;
  shownRound: number;
  /** Blocking: fraction of the pinned solve done (pin continuation stages), 0…1. */
  progress?: number;
}

export interface SimHandle {
  readonly network: Network;
  readonly nRounds: number;
  /** Tolerances in use. */
  readonly accuracy: 'reference' | 'fast';
  /** [3 nParticles] positions of the shown state (NaN: particle not made yet). Updated by step(). */
  readonly positions: Float32Array;
  step(budgetMs: number): StepResult;
  setUptoRound(r: number): void;
  setBlocked(b: boolean): void;
  /**
   * Did the shown state settle to its tolerance? For the last round: the final pass converged;
   * for an earlier round: that round's relaxation did; blocked: the blocking solve did.
   * Undefined until solved. With accuracy 'fast' "settled" means the looser fast tolerance.
   */
  converged(): boolean | undefined;
  /** Shape metric of the shown relaxed state (undefined until solved). */
  metric(): ShapeMetric | undefined;
  /**
   * Per-region shape (body / each side / each corner) of a piece with rows, a border or polygon
   * rounds (core/sim/regions.ts), for the relaxed full piece; undefined for other pieces, other
   * rounds, or until solved.
   */
  regions(): RegionReport | undefined;
  /**
   * A project's shape report (projectReport.ts): each piece's class, each join's verdict, the
   * border's regions — for the shown relaxed state (pieces made so far); undefined otherwise.
   */
  project(): ProjectReport | undefined;
  /** Blocking summary of the shown round (undefined unless blocked and solved). */
  block(): BlockSummary | undefined;
  /** Per-spring strain |d|/L − 1 of the shown state (NaN where not made). */
  strain(): Float32Array;
  dispose(): void;
}

export function createSim(input: Pattern | Graph, params: ParamSet, opts: CreateSimOptions = {}): SimHandle {
  const cfg = opts.config ?? defaultConfig;
  const g0: Graph = 'graph' in input ? input.graph : input;
  if (g0.pieces?.length && g0.nodes.length > PROJECT_MAX_NODES) {
    throw new Error(`This project has ${g0.nodes.length} stitches; the 3D view assembles up to ${PROJECT_MAX_NODES}. `
      + 'Simulate a representative patch instead (for a blanket: the 3 × 3 corner with its border).');
  }
  const net = opts.network ?? buildNetwork(input, params, cfg);
  const nRounds = net.graph.rounds.length;
  const want = opts.accuracy ?? 'auto';
  const accuracy: 'reference' | 'fast' = want === 'auto' ? (!net.project && net.nNodes <= AUTO_REFERENCE_MAX_NODES ? 'reference' : 'fast') : want;
  const tol = accuracy === 'fast' ? FAST_TOLERANCES : { gtolRound: 1e-6, gtolFinal: 1e-8 };
  const grower = makeGrower(net, cfg, { gtolRound: opts.gtolRound ?? tol.gtolRound, gtolFinal: opts.gtolFinal ?? tol.gtolFinal, table: !!opts.table });
  const positions = new Float32Array(3 * net.nParticles).fill(NaN);
  let target = clampRound(opts.uptoRound ?? nRounds - 1);
  let blocked = !!opts.blocked;
  const blockCache = new Map<number, BlockResult>();
  const metricCache = new Map<number, ShapeMetric>();
  let regionCache: RegionReport | null | undefined;
  const projectCache = new Map<number, ProjectReport | null>();
  let blockJob: { round: number; setup: BlockSetup } | null = null;
  let shown: Float64Array | null = null;
  let lastEnergy = 0;
  let disposed = false;

  function clampRound(r: number) { return Math.max(0, Math.min(nRounds - 1, Math.floor(r))); }

  /** Relaxed state of round r if available: snapshot (r < last) or final (r = last, after the final pass). */
  function relaxedState(r: number): Float64Array | null {
    if (r === nRounds - 1) return grower.phase === 'done' ? grower.X : null;
    return grower.snapshots[r] ?? null;
  }

  function show(X: Float64Array) {
    shown = X;
    for (let q = 0; q < positions.length; q++) positions[q] = X[q];
  }

  function step(budgetMs: number): StepResult {
    const deadline = now() + Math.max(1, budgetMs);
    const res = (done: boolean, phase: SimPhase): StepResult =>
      ({ done, energy: lastEnergy, phase, roundsGrown: grower.snapshots.length, shownRound: target });
    if (disposed || nRounds === 0) return res(true, 'ready');
    // 1. grow until the target round's relaxed state exists
    let X = relaxedState(target);
    if (!X) {
      grower.advance(deadline);
      lastEnergy = grower.energy;
      X = relaxedState(target);
      if (!X) {
        show(grower.X);
        return res(false, grower.phase === 'final' ? 'relaxing' : 'growing');
      }
    }
    if (!blocked) {
      show(X);
      return res(true, 'ready');
    }
    // 2. blocked state of the target round
    const cached = blockCache.get(target);
    if (cached) { show(cached.positions); lastEnergy = cached.energy; return res(true, 'ready'); }
    if (!blockJob || blockJob.round !== target) {
      // table mode: block from the flat grown state (the snapshot of an earlier round is flat too)
      const start = opts.table && target === nRounds - 1 && grower.planar ? grower.planar : X;
      // a piece with an outline (rows, border, polygon) blocks to its reference outline by default
      const pins = target === nRounds - 1
        ? (opts.pins ?? (net.project ? projectPins(net) ?? undefined : net.outline ? outlinePins(net) ?? undefined : undefined)) : undefined;
      // pinned blocking is a picture for the viewer: a looser tolerance (it converges in a second)
      blockJob = { round: target, setup: setupBlock(net, start, cfg, pins?.length ? 1e-6 : 1e-8, pins) };
    }
    const st = blockJob.setup.opt.run(deadline);
    const br = blockJob.setup.finish();
    lastEnergy = br.energy;
    show(br.positions);
    if (st === 'running') return { ...res(false, 'blocking'), progress: blockJob.setup.opt.progress() };
    blockCache.set(target, br);
    blockJob = null;
    return res(true, 'ready');
  }

  return {
    network: net,
    nRounds,
    accuracy,
    positions,
    step,
    setUptoRound(r: number) { target = clampRound(r); },
    setBlocked(b: boolean) { blocked = b; },
    converged() {
      if (blocked) return blockCache.get(target)?.converged;
      if (!relaxedState(target)) return undefined;
      if (target === nRounds - 1) return grower.converged;
      return grower.roundConverged[target];
    },
    metric() {
      const X = relaxedState(target);
      if (!X) return undefined;
      let m = metricCache.get(target);
      if (!m) {
        m = networkMetric(net, X, cfg);
        metricCache.set(target, m);
      }
      return m;
    },
    regions() {
      if (!net.outline || net.project || target !== nRounds - 1) return undefined;
      const X = relaxedState(target);
      if (!X) return undefined;
      if (regionCache === undefined) regionCache = regionShape(net, X);
      return regionCache ?? undefined;
    },
    project() {
      if (!net.project) return undefined;
      const X = relaxedState(target);
      if (!X) return undefined;
      // P12: the pieces of an assembly are judged resting on a table (its free hinges lie down); in
      // table mode the state shown already rests on one
      if (!projectCache.has(target)) projectCache.set(target, projectReport(net, X, cfg, opts.table ? undefined : restOnTable(net, X, { gtol: opts.gtolFinal ?? tol.gtolFinal })));
      return projectCache.get(target) ?? undefined;
    },
    block() {
      if (!blocked) return undefined;
      const b = blockCache.get(target);
      return b && {
        verdict: b.verdict, message: b.message, meanAbsStrain: b.meanAbsStrain, maxAbsStrain: b.maxAbsStrain,
        buckleFraction: b.buckleFraction, compressedFraction: b.compressedFraction, converged: b.converged,
        pinStretch: b.pinStretch, pinCount: b.pins?.length,
      };
    },
    strain() {
      const out = new Float32Array(net.m).fill(NaN);
      const X = shown;
      if (!X) return out;
      for (let s = 0; s < net.m; s++) {
        const a = 3 * net.I[s], b = 3 * net.J[s];
        const d = hyp(X[a] - X[b], X[a + 1] - X[b + 1], X[a + 2] - X[b + 2]);
        out[s] = d / net.L[s] - 1;
      }
      return out;
    },
    dispose() { disposed = true; blockCache.clear(); blockJob = null; },
  };
}
