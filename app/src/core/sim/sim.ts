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
import { buildNetwork, countsAsStitch, type Network } from './network';
import { outlinePins } from './outline';
import { regionShape, type RegionReport } from './regions';
import { restOnTable } from './rest';
import { projectReport, type ProjectReport } from './projectReport';
import { projectPins } from './projectPins';
import { GOLDEN, Grower, makeGrower } from './solve';
import { BestStart, startFor, wrongSideOut, type FreeStates } from './formStart';
import { NO_LAYOUT, setupFlatBlock, type FlatSolvePool, type FlatBlockJob, type FlatBlockResult, type RoundStrain, type FlatVerdict, type FlatReason, type Disagreement, type FlatConvergence, type NotJudged } from './blockflat';
import { referenceEmbedding, travelNodes, type PinMode } from './embedding';
import { Lbfgs, springEnergy, type SpringSet } from './lbfgs';
import { addTableEnergy } from './table';
import { setupBall, type BallJob, type BallOptions, type BallReport } from './onBall';
import { setupForm, type FormJob, type FormOptions, type FormReport } from './onForm';
import { stuffAsWorked } from './bent';
import { setupStuffing, type StuffOptions, type StuffReport } from './stuff';
import { isToy, setupToy, type ToyJob } from './toy';
import { dsin, npMean } from './detmath';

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
  /**
   * Pins for the blocked state when no explicit pins are given (spec/physics.md §7.2): 'auto' (the
   * points, plus the valleys of a deeply scalloped edge), 'points', 'valleys' (points + valleys),
   * 'every' (every loop and picot). Default 'auto'.
   */
  pinMode?: PinMode;
  /**
   * Blocked and table states start from the reference embedding (physics.md §7) — default true. false:
   * the old behaviour (blocked from the free relaxed state, physics.md §6; table grown flat).
   */
  fromReference?: boolean;
  /**
   * (2026-12-22) Viewer option, free state only. 'form': a cup, tube or closed form is also grown from its own
   * surface of revolution, an oval also from its flat layout (formStart.ts); each round keeps the state of lower
   * energy. Same springs and tolerances. Default 'grown': physics.md §4 alone. Blocked, table: unaffected.
   */
  start?: 'grown' | 'form';
  /**
   * (2026-12-11) Helpers for the blocked solve from the reference (FlatBlockOptions.pool): called with
   * the round when its blocked job starts; the pool is disposed when that job ends or is dropped.
   * Speed only: the result is the same with or without.
   */
  flatPool?: (round: number) => (FlatSolvePool & { dispose(): void }) | null;
  /**
   * Fill the closed piece until its fabric is stretched this much (stuff.ts, physics.md §7.5); the free
   * and table states of this handle are then not solved. Earlier rounds are shown as they sit in the
   * stuffed piece. Throws in step() for a piece that does not close (`closedParts` tells beforehand).
   */
  stuff?: StuffOptions;
  /**
   * Put ball lace on the balloon that fits it (onBall.ts, physics.md §7.6), in place of the free and table states. Throws in step()
   * for a piece that is no ball (`ballOf` tells beforehand).
   */
  ball?: BallOptions;
  /** Put stiffened lace on the forms its pattern names (onForm.ts, physics.md §7.8), in the same way. */
  form?: FormOptions;
}

/** The blocking verdict of physics.md §7 for the viewer (BlockSummary.flat). */
export interface FlatBlockSummary {
  verdict: FlatVerdict;
  reason: FlatReason;
  message: string;
  /** what the blocker has to stretch: max(edge pinned out beyond the natural size, largest round stretch) */
  needed: number;
  neededRound: number;
  /** pin-out size relative to the reference embedding (null: still too full at the largest size tried) */
  s: number | null;
  /** natural size (pins taut), relative to the reference embedding; naturalBound 'min': at most this */
  natural: number;
  naturalBound: 'min' | 'ref' | null;
  rounds: RoundStrain[];
  /** pinned nodes and their targets (plane coordinates) */
  pins: { node: number; x: number; y: number }[];
  pinMode: PinMode;
  /** (N54) drawn with the strip's two ends sewn together, which the pattern does not say */
  sewnEnds: boolean;
  repeats: number;
  symmetric: boolean;
  valleys: boolean;
  solves: number;
  ms: number;
  /** (2026-12-09) where the blocked verdict and the stitch-count rule disagree (FlatBlockResult.disagrees) */
  disagrees: Disagreement[];
  /** (2026-12-10) the convergence report (FlatBlockResult.convergence): an unconverged verdict is uncertain */
  convergence: FlatConvergence;
  /** the pin-out size of the shown state (FlatBlockResult.shownS: s, or s_max when no size works) */
  shownS: number;
  /** rounds not judged, or only partly, and why (FlatBlockResult.notJudged) */
  notJudged: NotJudged[];
  /** (7.9) a shawl: its rows are judged by how long they are for their place, those in `notJudged` too */
  byLength?: true;
  /** (7.9) a shawl: how many of `pins`, the last ones, are row ends on the wire along the long edge */
  wire?: number;
}

/**
 * Can this network block / rest from the reference embedding? Single pieces always; projects when at
 * least 90 % of their nodes have an assembled reference position (N15), belong to a piece with none
 * (laid out by its own reference embedding and put in place by its joins, physics.md §7.1 E6), or are
 * slip stitches, chains or travel stitches (filled by E5: join slip stitches, turning chains).
 */
export function referenceUsable(net: Network): boolean {
  const pr = net.project;
  if (!pr) return true;
  const trav = travelNodes(net.graph);
  const withQ = new Set<number>();
  for (let i = 0; i < net.nNodes; i++) if (pr.hasQ[i]) withQ.add(pr.pieceOf[i]);
  let k = 0;
  for (let i = 0; i < net.nNodes; i++) {
    const P = pr.pieceOf[i];
    if (pr.hasQ[i] || net.outline?.has[i] || (P >= 0 && pr.nets[P] && !withQ.has(P)) || !countsAsStitch(net.graph.nodes[i]) || trav.has(i)) k++;
  }
  return k >= 0.9 * net.nNodes;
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
  /** Blocked from the reference embedding (physics.md §7): the blocking verdict. */
  flat?: FlatBlockSummary;
  /** Pinned nodes (both kinds of blocking), for drawing the pins. */
  pinNodes?: number[];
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
  /** The stuffed state's numbers (undefined unless `stuff` was asked for and is solved). */
  stuffed(): StuffReport | undefined;
  /** The balloon's size and the pull on the lace (undefined unless `ball` was asked for and is solved). */
  ball(): BallReport | undefined;
  /** The forms that fit and the pull on the lace (undefined unless `form` was asked for and is solved). */
  form(): FormReport | undefined;
  /** Per-spring strain |d|/L − 1 of the shown state (NaN where not made). */
  strain(): Float32Array;
  dispose(): void;
}

export function createSim(input: Pattern | Graph, params: ParamSet, opts: CreateSimOptions = {}): SimHandle {
  const cfg = opts.config ?? defaultConfig;
  const g0: Graph = 'graph' in input ? input.graph : input;
  // a large project is not assembled (grown) in the viewer; blocked from its reference embedding
  // (physics.md §7) it needs no growth, so it is shown blocked. Lace on a balloon is not grown either (§7.6)
  const oversize = !!g0.pieces?.length && g0.nodes.length > PROJECT_MAX_NODES && !opts.ball && !opts.form && !(opts.stuff && g0.sewing);
  const tooBig = () => new Error(`This project has ${g0.nodes.length} stitches; the 3D view assembles up to ${PROJECT_MAX_NODES}. `
    + 'Simulate a representative patch instead (for a blanket: the 3 × 3 corner with its border).');
  if (oversize && (!opts.blocked || opts.fromReference === false || opts.pins?.length)) throw tooBig();
  const net = opts.network ?? buildNetwork(input, params, cfg);
  const nRounds = net.graph.rounds.length;
  const want = opts.accuracy ?? 'auto';
  const accuracy: 'reference' | 'fast' = want === 'auto' ? (!net.project && net.nNodes <= AUTO_REFERENCE_MAX_NODES ? 'reference' : 'fast') : want;
  const tol = accuracy === 'fast' ? FAST_TOLERANCES : { gtolRound: 1e-6, gtolFinal: 1e-8 };
  let useRef = opts.fromReference !== false && referenceUsable(net);
  if (oversize && !useRef) throw tooBig();
  // the grower runs only for the free state (and, without the reference, for the legacy table and blocked states)
  const grower = makeGrower(net, cfg, { gtolRound: opts.gtolRound ?? tol.gtolRound, gtolFinal: opts.gtolFinal ?? tol.gtolFinal, table: !!opts.table && !useRef });
  const tableRef = !!opts.table && useRef;
  // the free state's own solver: today's growth, or (start: 'form') the better of it and another start. Made
  // when first needed; it drives `grower`, which stays as it is for the legacy blocked and table states.
  let freeGrower: FreeStates | null = null;
  function free(): FreeStates {
    if (!freeGrower) {
      const other = opts.start === 'form' && !opts.table && grower instanceof Grower ? startFor(net, cfg) : null;
      freeGrower = other ? new BestStart(grower as Grower, new Grower(net, cfg, { gtolRound: opts.gtolRound ?? tol.gtolRound, gtolFinal: opts.gtolFinal ?? tol.gtolFinal, placer: other.placer }),
        other.kind === 'layout' ? null : wrongSideOut(net, cfg)) : grower;
    }
    return freeGrower;
  }
  const positions = new Float32Array(3 * net.nParticles).fill(NaN);
  let target = clampRound(opts.uptoRound ?? nRounds - 1);
  let blocked = !!opts.blocked;
  const blockCache = new Map<number, BlockResult>();
  const metricCache = new Map<number, ShapeMetric>();
  let regionCache: RegionReport | null | undefined;
  const projectCache = new Map<number, ProjectReport | null>();
  let blockJob: { round: number; setup: BlockSetup } | null = null;
  let flatJob: { round: number; job: FlatBlockJob; pool: (FlatSolvePool & { dispose(): void }) | null } | null = null;
  const dropFlatJob = () => { flatJob?.pool?.dispose(); flatJob = null; };
  const flatCache = new Map<number, FlatBlockResult>();
  let tableJob: { round: number; job: TableJob } | null = null;
  const tableCache = new Map<number, { X: Float64Array; converged: boolean; metric: ShapeMetric }>();
  let stuffJob: ToyJob | null = null;
  let stuffReport: StuffReport | undefined;
  let ballJob: BallJob | null = null, formJob: FormJob | null = null;
  let shown: Float64Array | null = null;
  let lastEnergy = 0;
  let disposed = false;

  function clampRound(r: number) { return Math.max(0, Math.min(nRounds - 1, Math.floor(r))); }
  const refCache = new Map<number, Float64Array>();
  /** The reference embedding of rounds 0..r as 3D positions (z = 0). */
  function reference3(r: number): Float64Array {
    let X = refCache.get(r);
    if (!X) {
      const emb = referenceEmbedding(net, r, cfg);
      X = new Float64Array(3 * net.nParticles).fill(NaN);
      for (let p = 0; p < net.nParticles; p++) if (!Number.isNaN(emb.P[2 * p])) { X[3 * p] = emb.P[2 * p]; X[3 * p + 1] = emb.P[2 * p + 1]; X[3 * p + 2] = 0; }
      refCache.set(r, X);
    }
    return X;
  }

  /** Relaxed state of round r if available: snapshot (r < last) or final (r = last, after the final pass). */
  function relaxedState(r: number, gr: FreeStates = free()): Float64Array | null {
    if (tableRef) return tableCache.get(r)?.X ?? null;
    if (r === nRounds - 1) return gr.phase === 'done' ? gr.X : null;
    return gr.snapshots[r] ?? null;
  }

  function show(X: Float64Array) {
    shown = X;
    for (let q = 0; q < positions.length; q++) positions[q] = X[q];
  }

  /** the solver behind the state being shown: the legacy blocked states always start from today's growth */
  const solver = (): FreeStates => (blocked ? grower : free());

  function step(budgetMs: number): StepResult {
    const deadline = now() + Math.max(1, budgetMs);
    const res = (done: boolean, phase: SimPhase): StepResult =>
      ({ done, energy: lastEnergy, phase, roundsGrown: (opts.stuff || opts.ball || opts.form) && !blocked ? nRounds : solver().snapshots.length, shownRound: target });
    if (disposed || nRounds === 0) return res(true, 'ready');
    // blocked from the reference embedding (physics.md §7): no growth needed
    if (blocked && useRef && !(opts.pins?.length && target === nRounds - 1)) {
      const hit = flatCache.get(target);
      if (hit) { show(hit.positions); lastEnergy = 0; return res(true, 'ready'); }
      if (!flatJob || flatJob.round !== target) {
        dropFlatJob();
        try {
          const pool = opts.flatPool?.(target) ?? null;
          try {
            flatJob = { round: target, job: setupFlatBlock(net, { uptoRound: target, mode: opts.pinMode ?? 'auto', config: cfg, pool: pool ?? undefined }), pool };
          } catch (e) { pool?.dispose(); throw e; }
        } catch (e) {
          // the chart layout does not draw this piece: block it the legacy way (grown, then pinned)
          if (!(e instanceof Error && e.message === NO_LAYOUT)) throw e;
          useRef = false;
          return res(false, 'growing');
        }
      }
      const st = flatJob.job.run(deadline);
      show(flatJob.job.positions());
      if (st === 'running') return { ...res(false, 'blocking'), progress: flatJob.job.progress() };
      flatCache.set(target, flatJob.job.result()!);
      dropFlatJob();
      return res(true, 'ready');
    }
    // on a ball or on a form (viewer only): the whole piece, of which the rounds up to the target are shown
    if (!blocked && (opts.ball || opts.form)) {
      const job = opts.form ? (formJob ??= setupForm(net, cfg, opts.form)) : (ballJob ??= setupBall(net, cfg, opts.ball));
      const st = job.run(deadline), X = job.positions();
      for (let p = 0; p < net.nParticles; p++) if (net.particleRound[p] > target) X.fill(NaN, 3 * p, 3 * p + 3);
      show(X);
      return res(st === 'done', st === 'done' ? 'ready' : 'relaxing');
    }
    // stuffed (viewer only): the whole piece, of which the rounds up to the target are shown
    if (!blocked && opts.stuff) {
      { const stuff = opts.stuff.asWorked ? stuffAsWorked : setupStuffing; stuffJob ??= isToy(net) ? setupToy(net, cfg, opts.stuff, stuff) : stuff(net, cfg, opts.stuff); }
      const st = stuffReport ? 'done' : stuffJob.run(deadline);
      const X = stuffJob.positions();
      for (let p = 0; p < net.nParticles; p++) if (net.particleRound[p] > target) X.fill(NaN, 3 * p, 3 * p + 3);
      show(X);
      if (st === 'running') return res(false, 'relaxing');
      stuffReport ??= stuffJob.report();
      return res(true, 'ready');
    }
    // resting on a table from the reference embedding (viewer only)
    if (!blocked && tableRef) {
      const hit = tableCache.get(target);
      if (hit) { show(hit.X); return res(true, 'ready'); }
      if (!tableJob || tableJob.round !== target) tableJob = { round: target, job: setupTableRest(net, target, cfg) };
      const st = tableJob.job.run(deadline);
      show(tableJob.job.positions());
      if (st === 'running') return res(false, 'relaxing');
      const X = tableJob.job.positions();
      tableCache.set(target, { X, converged: tableJob.job.converged(), metric: networkMetric(net, X, cfg, [0, 0, 1]) });
      tableJob = null;
      return res(true, 'ready');
    }
    if (oversize && !(blocked && useRef)) throw tooBig();
    // 1. grow until the target round's relaxed state exists (not needed when blocking from the reference)
    let X = blocked && useRef ? reference3(target) : relaxedState(target, solver());
    if (!X) {
      const gr = solver();
      gr.advance(deadline);
      lastEnergy = gr.energy;
      X = relaxedState(target, gr);
      if (!X) {
        show(gr.X);
        return res(false, gr.phase === 'final' ? 'relaxing' : 'growing');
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
      // explicit pins (a template) from the reference embedding; without it the legacy start: table
      // mode the flat grown state (the snapshot of an earlier round is flat too), else the relaxed state
      const start = useRef ? reference3(target) : opts.table && target === nRounds - 1 && grower.planar ? grower.planar : X;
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
      if (blocked && flatCache.has(target)) return flatCache.get(target)!.converged;
      if (blocked) return blockCache.get(target)?.converged;
      if (opts.ball) return ballJob?.report() ? ballJob.converged() : undefined;
      if (opts.form) return formJob?.report() ? formJob.converged() : undefined;
      if (opts.stuff) return stuffReport && stuffJob!.converged();
      if (tableRef) return tableCache.get(target)?.converged;
      if (!relaxedState(target)) return undefined;
      if (target === nRounds - 1) return free().converged;
      return free().roundConverged[target];
    },
    metric() {
      if (opts.stuff || opts.ball || opts.form) return undefined;
      if (tableRef) return tableCache.get(target)?.metric;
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
      if (opts.stuff || opts.ball || opts.form || !net.outline || net.project || target !== nRounds - 1) return undefined;
      const X = relaxedState(target);
      if (!X) return undefined;
      if (regionCache === undefined) regionCache = regionShape(net, X);
      return regionCache ?? undefined;
    },
    project() {
      if (opts.stuff || opts.ball || opts.form || !net.project) return undefined;
      const X = relaxedState(target);
      if (!X) return undefined;
      // P12: the pieces of an assembly are judged resting on a table (its free hinges lie down); in
      // table mode the state shown already rests on one
      if (!projectCache.has(target)) projectCache.set(target, projectReport(net, X, cfg, opts.table ? undefined : restOnTable(net, X, { gtol: opts.gtolFinal ?? tol.gtolFinal })));
      return projectCache.get(target) ?? undefined;
    },
    block() {
      if (!blocked) return undefined;
      const f = flatCache.get(target);
      if (f) return flatSummary(net, f);
      const b = blockCache.get(target);
      return b && {
        verdict: b.verdict, message: b.message, meanAbsStrain: b.meanAbsStrain, maxAbsStrain: b.maxAbsStrain,
        buckleFraction: b.buckleFraction, compressedFraction: b.compressedFraction, converged: b.converged,
        pinStretch: b.pinStretch, pinCount: b.pins?.length, pinNodes: b.pins?.map((p) => p.node),
      };
    },
    stuffed: () => (blocked ? undefined : stuffReport),
    ball: () => (blocked ? undefined : ballJob?.report() ?? undefined),
    form: () => (blocked ? undefined : formJob?.report() ?? undefined),
    strain() {
      const out = new Float32Array(net.m).fill(NaN);
      const X = shown;
      if (!X) return out;
      for (let s = 0; s < net.m; s++) {
        const a = 3 * net.I[s], b = 3 * net.J[s];
        const d = hyp(X[a] - X[b], X[a + 1] - X[b + 1], X[a + 2] - X[b + 2]);
        out[s] = d / net.L[s] - 1;
      }
      // a round drawn shut with the yarn end is gathered, not squeezed
      if (stuffJob && !blocked) for (const s of stuffJob.gathered) out[s] = NaN;
      return out;
    },
    dispose() { disposed = true; blockCache.clear(); blockJob = null; flatCache.clear(); dropFlatJob(); tableCache.clear(); tableJob = null; stuffJob = null; ballJob = null; formJob = null; },
  };
}

const LEGACY_VERDICT: Record<FlatVerdict, BlockResult['verdict']> = { 'blocks flat': 'easy', 'firm pinning': 'firm', 'will not block flat': 'impossible', 'not judged': 'unjudged' };

/** The viewer's summary of a blocked solve from the reference (physics.md §7), with the legacy fields filled. */
function flatSummary(net: Network, f: FlatBlockResult): BlockSummary {
  let sumAbs = 0, maxAbs = 0, cnt = 0, nComp = 0, nSolid = 0, nCourse = 0, nBuckle = 0;
  const X = f.positions;
  for (let q = 0; q < net.m; q++) {
    const a = 3 * net.I[q], b = 3 * net.J[q];
    if (Number.isNaN(X[a]) || Number.isNaN(X[b])) continue;
    const st = hyp(X[a] - X[b], X[a + 1] - X[b + 1], X[a + 2] - X[b + 2]) / net.L[q] - 1;
    const eff = net.slack[q] && st < 0 ? 0 : st;
    sumAbs += Math.abs(eff); maxAbs = Math.max(maxAbs, Math.abs(eff)); cnt++;
    if (!net.slack[q]) { nSolid++; if (st < -0.1) nComp++; if (net.kind[q] === 0) { nCourse++; if (st < -0.1) nBuckle++; } }
  }
  return {
    verdict: LEGACY_VERDICT[f.verdict], message: f.message, meanAbsStrain: cnt ? sumAbs / cnt : 0, maxAbsStrain: maxAbs,
    buckleFraction: nCourse ? nBuckle / nCourse : 0, compressedFraction: nSolid ? nComp / nSolid : 0, converged: f.converged,
    pinCount: f.pins.length, pinNodes: f.pins.map((p) => p.node),
    flat: {
      verdict: f.verdict, reason: f.reason, message: f.message, needed: f.needed, neededRound: f.neededRound, s: f.s, natural: f.natural, naturalBound: f.naturalBound, rounds: f.rounds,
      pins: f.pins, pinMode: f.pinMode, sewnEnds: f.sewnEnds, repeats: f.repeats, symmetric: f.symmetric, valleys: f.valleys, solves: f.solves.length, ms: f.ms, disagrees: f.disagrees, convergence: f.convergence, shownS: f.shownS, notJudged: f.notJudged, ...(f.byLength ? { byLength: f.byLength } : {}), ...(f.wire ? { wire: f.wire } : {}),
    },
  };
}

/** Resting on a table from the reference embedding (viewer only, TS only; core/sim/table.ts energy). */
interface TableJob { run(deadline: number): 'running' | 'done'; positions(): Float64Array; converged(): boolean }

function setupTableRest(net: Network, upto: number, cfg: SimConfig): TableJob {
  const N = net.nParticles;
  const emb = referenceEmbedding(net, upto, cfg);
  const idx: number[] = [];
  const map = new Int32Array(N).fill(-1);
  for (let p = 0; p < N; p++) if (!Number.isNaN(emb.P[2 * p])) { map[p] = idx.length; idx.push(p); }
  const sel: number[] = [];
  for (let q = 0; q < net.m; q++) if (map[net.I[q]] >= 0 && map[net.J[q]] >= 0) sel.push(q);
  const springs: SpringSet = {
    n: idx.length, m: sel.length,
    I: Int32Array.from(sel, (q) => map[net.I[q]]), J: Int32Array.from(sel, (q) => map[net.J[q]]),
    L: Float64Array.from(sel, (q) => net.L[q]), kL: Float64Array.from(sel, (q) => net.k[q] / net.L[q]),
    slack: Uint8Array.from(sel, (q) => net.slack[q]),
  };
  const wbar = npMean(Array.from(net.width));
  const x0 = new Float64Array(3 * idx.length);
  idx.forEach((p, q) => {
    x0[3 * q] = emb.P[2 * p]; x0[3 * q + 1] = emb.P[2 * p + 1];
    // a small deterministic lift off the table (as the grower's release), so a ruffle can rise
    x0[3 * q + 2] = 0.5 * cfg.perturb_eps * wbar * (1 + dsin(GOLDEN * (p + 1)));
  });
  const opt = new Lbfgs((x, g) => addTableEnergy(x, g, springEnergy(springs, x, g), { z0: -1e-3 }), x0, { gtol: 1e-5, maxIter: 20000 });
  const out = () => {
    const X = new Float64Array(3 * N).fill(NaN);
    idx.forEach((p, q) => { X[3 * p] = opt.x[3 * q]; X[3 * p + 1] = opt.x[3 * q + 1]; X[3 * p + 2] = opt.x[3 * q + 2]; });
    return X;
  };
  return {
    run(deadline) { return opt.run(deadline) === 'running' ? 'running' : 'done'; },
    positions: out,
    converged: () => opt.status === 'converged' || opt.gnorm <= 1e-4,
  };
}
