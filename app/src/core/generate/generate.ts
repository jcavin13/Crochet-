/**
 * generateDoily(spec, params): the flatness-aware solver.
 *
 * Round by round: make sure the motif can be worked onto the current interface (otherwise insert
 * the transition round it needs: a centre into the ring, a chain-loop mesh to open solid fabric,
 * a straightening round to close lace), enumerate the motif's candidates, predict each one's
 * flatness from its sector entries (predict.ts), and keep the best:
 *
 *   score = shapeCost + 0.1 · styleCost
 *   shapeCost (aim flat)   = |e| (+5 if |e| > tol: flat only with loose loops)   if flat, else 10 + distance
 *   shapeCost (aim ruffle) = |eMin − (block_tol + amount)| (+10 unless it ruffles past block_tol:
 *                            a round only up to block_tol too full lies flat after blocking — v0.4)
 *   shapeCost (aim cup)    = |eMax + (tol + amount)|     (+10 unless it cups)
 *
 * Then the text is compiled with the real compiler and checked with the real analyzeFlatness;
 * what the result reports (per-round e and class) comes from those, not from the predictor.
 */
import { compilePattern, generatedNotation2 } from '../notation';
import { analyzeSymmetry } from '../symmetry';
import { analyzeFlatness } from '../flatness';
import { simConfig, stitchParam, type ParamSet } from '../params';
import type { Pattern } from '../graph';
import { estimateYarn } from '../yarn';
import { countAnnotation, isCrab, picotCount, plainName, sectorEntries, writeRound } from './emit';
import { buildModel, mirrorStatus, sectorAxes, type MirrorModel } from './mirror';
import { naturalText } from './natural';
import { MOTIFS, spaceSlots, type Candidate, type MotifCtx } from './motifs';
import { onlyHeights, outsideHeights } from './heights';
import { predictCandidate, type Hist } from './motifkit';
import { startState, type FlatState, type Prediction } from './predict';
import type {
  DoilySpec, Entry, GeneratedRound, GenerateResult, Height, Iface, MotifId, RoundParams, RoundSpec,
} from './types';
import { engineOf } from './types';

export const MIN_SYMMETRY = 3;
export const MAX_SYMMETRY = 24;
/** Doubling may take the outer rounds up to this many repeats. */
export const MAX_REPEATS = 48;

/** One repeat's targets split into two identical halves (for doubling the repeats), or null. */
export function halveEntries(entries: Entry[]): Entry[] | null {
  if (entries.length < 2 || entries.length % 2) return null;
  const h = entries.length / 2;
  const a = entries.slice(0, h), b = entries.slice(h);
  if (JSON.stringify(a) !== JSON.stringify(b)) return null;
  if (!a.some((e) => e.kind === 'st')) return null;
  return a;
}
/**
 * One repeat's targets re-cut for `to` repeats instead of `reps` (the zone grammar's ×1.5 steps and
 * coarse counts that return): the whole round, read all the way round, must repeat with the new
 * period. Null when it does not (or the new sector would have no stitch).
 */
export function regroupEntries(entries: Entry[], reps: number, to: number): Entry[] | null {
  const total = entries.length * reps;
  if (to < 1 || to === reps || total % to) return null;
  const P = total / to;
  const at = (i: number) => JSON.stringify(entries[i % entries.length]);
  for (let i = 0; i + P < total; i++) if (at(i) !== at(i + P)) return null;
  const out: Entry[] = [];
  for (let i = 0; i < P; i++) out.push(entries[i % entries.length]);
  if (!out.some((e) => e.kind === 'st')) return null;
  return out;
}

/** gcd of two counts. */
const gcd2 = (a: number, b: number): number => (b ? gcd2(b, a % b) : a);
/** The symmetry group a design declares: rotation order = gcd of every round's repeats; D or C by `mirror`. */
export function intendedGroup(planned: { reps: number }[], mirror: boolean): string {
  const order = planned.reduce((g, p) => gcd2(g, p.reps), 0) || 1;
  return `${mirror ? 'D' : 'C'}${order}`;
}

/** Candidates of a round re-scored by how well the next round can follow them. */
const LOOKAHEAD = 10;
/** Dense mandala rounds have fewer distinct good choices (and many more rounds): a shorter list. */
const MANDALA_LOOKAHEAD = 10;

interface Planned {
  motif: MotifId;
  params: RoundParams;
  auto: boolean;
  cand: Candidate;
  pred: Prediction;
  entries: Iface['entries'];
  iface: Iface;
  aim: GeneratedRound['aim'];
  prevLead: number;
  /** Repeats around in this round. */
  reps: number;
  doubled?: boolean;
  /** Flatness state before this round (for explaining the choice). */
  before: FlatState;
  /** Index into spec.rounds of the user round this was made for (transitions: the round they serve). */
  source: number;
  autoReason?: GeneratedRound['autoReason'];
  /** Multi-round layers: this round's index within the layer and the layer's number of rounds. */
  step?: number;
  span?: number;
  /** This round regrouped the repeats: from this many, and the re-cut targets of the round below it worked on. */
  regroupedFrom?: number;
  inEntries?: Entry[];
  /** Engine 4, mirror on: the round as the symmetry check reads it, with the mirror centres the piece keeps (mirror.ts). */
  mirror?: MirrorModel | null;
}

/** The fixed parameters of round `step` of a layer: the shared ones, with `key@step` pins applied. */
export function stepParams(params: RoundParams | undefined, step = 0): RoundParams {
  const out: RoundParams = {};
  if (!params) return out;
  for (const [k, v] of Object.entries(params)) if (!k.includes('@')) out[k] = v;
  for (const [k, v] of Object.entries(params)) {
    const at = k.indexOf('@');
    if (at > 0 && Number(k.slice(at + 1)) === step) out[k.slice(0, at)] = v;
  }
  return out;
}

/** Rounds a layer makes (1 for a single-round motif). */
export function spanOf(rs: RoundSpec): number {
  const m = MOTIFS[rs.motif];
  return Math.max(1, m?.span ? m.span(rs.params ?? {}) : 1);
}

const NUMBER_WORDS = ['', '', '', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve',
  'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen', 'Twenty', 'Twenty-one', 'Twenty-two', 'Twenty-three', 'Twenty-four'];

export function defaultTitle(spec: DoilySpec): string {
  const n = spec.symmetry;
  const word = NUMBER_WORDS[n] ?? String(n);
  const motifs = new Set(spec.rounds.map((r) => r.motif));
  const kind = motifs.has('petals') ? 'petal' : motifs.has('shells') ? 'shell' : motifs.has('clusters') ? 'cluster'
    : motifs.has('fans') ? 'scallop' : motifs.has('arches') || motifs.has('mesh') ? 'lace' : 'round';
  return `${word}-point ${kind} doily`;
}

function scoreOf(pred: Prediction, aim: GeneratedRound['aim'], amount: number): number {
  const tol = simConfig.flatness.tol;
  if (aim === 'ruffle') {
    const tolB = simConfig.flatness.block_tol;
    return Math.abs(pred.eMin - (tolB + amount)) + (pred.cls === 'ruffle' && pred.eMin > tolB ? 0 : 10);
  }
  if (aim === 'cup') return Math.abs(pred.eMax + (tol + amount)) + (pred.cls === 'cup' ? 0 : 10);
  // flat only by chain compliance (nominal |e| beyond tol, the band reaching back inside it) means
  // long, floppy or strained loops: rank it after every truly flat candidate (review R4)
  if (pred.cls === 'flat') return Math.abs(pred.e) + (Math.abs(pred.e) > tol ? 5 : 0);
  return 10 + (pred.cls === 'cup' ? -tol - pred.eMax : pred.eMin - tol);
}

function ifaceOf(entries: Iface['entries']): Iface {
  return { kind: entries.some((e) => e.kind === 'sp') ? 'lace' : 'solid', entries };
}

/** The transition a motif needs on this interface, if any. */
export function transitionFor(motif: MotifId, iface: Iface, mode: DoilySpec['mode'] = 'doily'): MotifId | null {
  const m = MOTIFS[motif];
  if (m.accepts.includes(iface.kind)) return null;
  if (iface.kind === 'ring') return 'centre';
  // a mandala opens solid fabric with a dense moss round (`sc, ch 1`), a doily with a chain-loop mesh
  if (iface.kind === 'solid') return mode === 'mandala' ? 'moss' : 'mesh';
  return 'filler';
}
const OPENER_WORDS: Partial<Record<MotifId, string>> = { mesh: 'chain-loop mesh', moss: 'moss (sc, ch 1)' };

export interface SolveOptions {
  /** Restrict to the first k user rounds (used by the random sampler to grow designs). */
  maxRounds?: number;
}

export interface Plan {
  planned: Planned[]; warnings: string[]; ringChains: number; score: number; overrides: Map<number, number>;
  /**
   * Engine 4, mirror on: the first planned round (0-based) from which no candidate kept a mirror axis
   * — the design is rotation only from there (−1: the mirror is kept throughout; absent: not tracked).
   */
  mirrorLost?: number;
}
export type { Planned };

/** A planned round as the history a later layer reads (motifkit `Hist`). */
export const histOf = (p: Planned): Hist => ({
  motif: p.motif, params: p.params, ops: p.cand.ops, entries: p.entries, reps: p.reps, rho: p.pred.rho, r: p.pred.r,
  ...(p.span ? { step: p.step } : {}),
});
const missed = (p: Planned) => p.pred.cls !== (p.aim === 'cup' ? 'cup' : p.aim);

/** Engine 4: what losing the mirror costs a candidate (more than any style preference, less than a round off flat). */
const MIRROR_COST = 2;
/**
 * Engine 7: losing the mirror costs more than a flat-only-by-loose-loops round (+5), less than a round
 * off flat (10 and more). With the vintage layers and rays now offering symmetric placements, this
 * raised the mirror-symmetric share of doily v7 draws (31 seeds that asked: 16 → 18) at no flatness cost.
 */
const MIRROR_COST_7 = 6;
/** Engine 5: the most candidates one round predicts (see scoreAll). */
const CANDIDATE_CAP = 400;
/** Engine 4: candidates checked for a mirror axis, best first (at least, and at most when none keeps it). */
const MIRROR_CHECK = 12;
const MIRROR_CHECK_MAX = 120;
/** Engine 5: at most this many (a model per candidate is most of a plan's time). */
const MIRROR_CHECK_MAX_5 = 40;
/** Mirror symmetry tracked through the interfaces (engine 4, mirror on). */
export const tracksMirror = (spec: Pick<DoilySpec, 'engine' | 'mirror'>) => (spec.engine ?? 0) >= 4 && spec.mirror === true;
/** The model of a candidate round on the rounds below (mirror.ts). */
function modelOf(c: Candidate, reps: number, hist: (MirrorModel | null)[]): MirrorModel | null {
  return buildModel(c.ops, reps, hist, { turn: c.round?.turn, crab: c.ops.some(isCrab), ...(hist.length === 0 ? { g: reps } : {}) });
}

/**
 * Plan all rounds (no compile). Greedy with one-step lookahead; when a round still misses its aim,
 * backtrack: re-plan with the 2nd…6th choice at the round before it (or at it, or two before) and
 * keep the plan with the fewest missed rounds. Exposed for the random sampler and tests.
 */
export interface PlanOptions {
  /** false: the greedy plan only (no backtracking on a missed round). */
  backtrack?: boolean;
  /**
   * Keep the rounds a plan of the same spec's first `prefixLayers` layers made, and plan only the
   * layers after them (used by the mandala suggestions: try a round on top of a long mandala
   * without re-solving all of it).
   */
  prefix?: { plan: Plan; layers: number };
  /** false: plan without tracking the mirror axes (as engine 3), even for an engine 4 mirror spec. */
  track?: boolean;
}

/**
 * Engine 5: the last few full plans, by parameter set and spec, so the sampler's own check and the
 * page's generation of the same design plan it once ("Surprise me" on a phone).
 */
const PLAN_CACHE = new WeakMap<ParamSet, Map<string, { plan: Plan; plans: number }>>();
const PLAN_CACHE_SIZE = 6;
/** Engine 5: the most extra plans one search may make (the backtracking), and its rotation-only fallback. */
const PLAN_BUDGET = 20;
const PLAN_BUDGET_PLAIN = 10;
/**
 * Plans made so far (a cached plan counts the plans it once took, so the count, and every sampler
 * decision made on it, does not depend on what was planned before). The version 5 samplers stop
 * drawing once a sample has cost enough plans.
 */
let PLANS = 0;
export const plansMade = () => PLANS;

/** What a generator is doing, for a progress line: the sampler's draw (1, 2, …) and the layouts worked out so far. */
export interface Work { draw: number; plans: number }
let watcher: ((w: Work) => void) | null = null;
const work: Work = { draw: 0, plans: 0 };
/** Tell `fn` about the work as it goes (null: stop). It only listens: no design depends on it. */
export function watchWork(fn: ((w: Work) => void) | null): void { watcher = fn; work.draw = 0; work.plans = 0; }
export function drawStarted(): void { work.draw++; watcher?.({ ...work }); }

export function planDoily(spec: DoilySpec, params: ParamSet, opts: PlanOptions = {}): Plan {
  if (engineOf(spec) >= 5 && !opts.prefix && opts.backtrack === undefined && opts.track === undefined) {
    let m = PLAN_CACHE.get(params);
    if (!m) PLAN_CACHE.set(params, (m = new Map()));
    // (planning reads neither the title nor the notes: adding them plans nothing again)
    const key = JSON.stringify({ ...spec, title: undefined, notes: undefined });
    const hit = m.get(key);
    if (hit) { PLANS += hit.plans; return hit.plan; }
    const before = PLANS;
    const plan = planSearch(spec, params, opts);
    if (m.size >= PLAN_CACHE_SIZE) m.delete(m.keys().next().value!);
    m.set(key, { plan, plans: PLANS - before });
    return plan;
  }
  return planSearch(spec, params, opts);
}

/**
 * Engine 7: the rounds of a plan that miss their aim as the displayed flatness rule (v0.4.4) reads the
 * compiled pattern (indices into `planned`), as generateDoily reports them. A mandala is read as a
 * circle (`shape: circle`), as its own header declares.
 */
const REAL = new WeakMap<Plan, number[]>();
/**
 * The same verdict for the same rounds (issues G8): two plans whose rounds are the same Planned objects
 * (the place cache makes each once: a backtracking override past the end of a short ranking picks the
 * round the plan already had) write the same text, so they are judged once. Keyed on everything
 * generateDoily reads: the spec, the parameter set, the plan's rounds, ring, warnings and mirror loss.
 */
const REAL_BY_ROUNDS = new Map<string, number[]>();
const PLANNED_ID = new WeakMap<Planned, number>();
let plannedIds = 0;
const plannedId = (p: Planned) => { let id = PLANNED_ID.get(p); if (id === undefined) PLANNED_ID.set(p, (id = ++plannedIds)); return id; };
const roundsKey = (spec: DoilySpec, params: ParamSet, plan: Plan) =>
  `${params.id}|${plan.ringChains}|${plan.mirrorLost ?? ''}|${plan.planned.map(plannedId).join(',')}|${JSON.stringify(spec)}|${plan.warnings.join('\n')}`;
export function realMissesOf(spec: DoilySpec, params: ParamSet, plan: Plan): number[] {
  const hit = REAL.get(plan);
  if (hit) return hit;
  const key = roundsKey(spec, params, plan);
  const same = REAL_BY_ROUNDS.get(key);
  if (same) { REAL.set(plan, same); return same; }
  const r = writeDoily(spec, params, {
    plan,
    ...(spec.mode === 'mandala' ? { header: ({ title }: { title: string }) => [`title: ${title}`, `terms: ${spec.terms ?? 'US'}`, 'shape: circle'] } : {}),
  }, true);
  // a plan whose text does not compile misses every round
  const out = !r.pattern ? r.rounds.map((_, i) => i)
    : r.rounds.map((x, i) => (x.class !== (x.aim === 'cup' ? 'cup' : x.aim) && x.class !== 'n/a' ? i : -1)).filter((i) => i >= 0);
  REAL.set(plan, out);
  if (REAL_BY_ROUNDS.size >= 5000) REAL_BY_ROUNDS.clear();
  REAL_BY_ROUNDS.set(key, out);
  return out;
}

/**
 * Engine 7: one flatness model. The search mends the rounds the real check (v0.4.4) finds off their
 * aim, not those the closed-form predictor finds, and keeps the mirror while it does; there is no
 * rotation-only re-plan (engine 4 – 6's "flatness first" fallback, which existed only because the
 * predictor and the real check disagreed). The predictor still ranks a round's candidates.
 */
function planSearch7(spec: DoilySpec, params: ParamSet, opts: PlanOptions): Plan {
  const track = opts.track !== false;
  const once = (ov: Map<number, number>) => planOnce(spec, params, ov, opts.prefix, track);
  let best = once(new Map());
  if (opts.backtrack === false) return best;
  let left = PLAN_BUDGET;
  const bad = (pl: Plan) => realMissesOf(spec, params, pl).length;
  const lost = (pl: Plan) => (pl.mirrorLost === undefined || pl.mirrorLost < 0 ? Infinity : pl.mirrorLost);
  const better = (a: Plan, b: Plan) => bad(a) < bad(b) || (bad(a) === bad(b) && (lost(a) > lost(b) || (lost(a) === lost(b) && a.score < b.score - 1e-9)));
  const from = opts.prefix ? opts.prefix.plan.planned.filter((p) => p.source < opts.prefix!.layers).length : 0;
  // a lost mirror alone gets one round of search (the steps below it, three ranks each): the
  // sampler's judge can also take another draw that keeps it
  for (let tries = 0, mirrorTries = 0; tries < 5 && left > 0 && (bad(best) > 0 || (lost(best) < Infinity && mirrorTries++ < 1)); tries++) {
    const forMirror = bad(best) === 0;
    const j = forMirror ? lost(best) : realMissesOf(spec, params, best)[0];
    let improved = false;
    for (const step of forMirror ? [j - 1, j - 2, j] : [j - 1, j, j - 2, j - 3]) {
      if (step < from) continue;
      for (let r = 1; r <= (forMirror ? 3 : 4) && left > 0; r++, left--) {
        if (best.overrides.get(step) === r) continue;
        const ov = new Map(best.overrides);
        ov.set(step, r);
        const cand = once(ov);
        if (better(cand, best)) { best = cand; improved = true; }
      }
      if (improved) break;
    }
    if (!improved) break;
  }
  keepWritten(best);
  return best;
}

/**
 * The text and compiled pattern a verdict was read from, for writing the same plan out in full (speed;
 * no design changes): the search compiles the plan it settles on to judge it, and generateDoily then
 * needs exactly that. Taken once, like the hand-off below, so no two results share a pattern; only the
 * plan a search returns keeps its own, and only the newest few of those.
 */
interface Written { spec: string; params: ParamSet; text: string; compiled: ReturnType<typeof compilePattern>; roundLines: string[]; flatness: ReturnType<typeof analyzeFlatness> | undefined }
const WRITTEN = new Map<Plan, Written>();
const KEPT: Plan[] = [];
function keepWritten(best: Plan) {
  for (const p of [...WRITTEN.keys()]) if (p !== best && !KEPT.includes(p)) WRITTEN.delete(p);
  if (WRITTEN.has(best) && !KEPT.includes(best)) KEPT.push(best);
  while (KEPT.length > 2) WRITTEN.delete(KEPT.shift()!);
}
function takeWritten(plan: Plan, spec: DoilySpec, params: ParamSet): Written | undefined {
  const w = WRITTEN.get(plan);
  if (!w || w.params !== params || w.spec !== JSON.stringify(spec)) return undefined;
  WRITTEN.delete(plan);
  return w;
}

function planSearch(spec: DoilySpec, params: ParamSet, opts: PlanOptions): Plan {
  if (engineOf(spec) >= 7) return planSearch7(spec, params, opts);
  if (opts.track === false) return planPlain(spec, params, opts);
  // engine 5 caps the mirror-only search (one round of it, a smaller second budget): mirror on cost
  // 2 – 2.5× the time of a rotation-only plan, too slow for "Surprise me" on a phone
  const capped = engineOf(spec) >= 5;
  let best = planOnce(spec, params, new Map(), opts.prefix);
  if (opts.backtrack === false) return best;
  // engine 5 also bounds the whole search: at most PLAN_BUDGET more plans (a seed whose misses
  // the overrides cannot mend no longer runs the full 5 × 15 + 8)
  let left = capped ? PLAN_BUDGET : Infinity;
  const bad = (pl: Plan) => pl.planned.filter(missed).length;
  // engine 4, mirror on: a plan that keeps the mirror further out is better (at equal flatness)
  const lost = (pl: Plan) => (pl.mirrorLost === undefined || pl.mirrorLost < 0 ? Infinity : pl.mirrorLost);
  const better = (a: Plan, b: Plan) => bad(a) < bad(b) || (bad(a) === bad(b) && (lost(a) > lost(b) || (lost(a) === lost(b) && a.score < b.score - 1e-9)));
  // (a lost mirror alone gets two rounds of it: each costs up to 15 plans)
  for (let tries = 0, mirrorTries = 0; tries < (tracksMirror(spec) ? 5 : 3) && (bad(best) > 0 || (lost(best) < Infinity && mirrorTries++ < (capped ? 1 : 2))); tries++) {
    const j = bad(best) > 0 ? best.planned.findIndex(missed) : lost(best);
    let improved = false;
    for (const step of [j - 1, j, j - 2]) {
      if (step < 0) continue;
      for (let r = 1; r <= 5 && left > 0; r++, left--) {
        const ov = new Map(best.overrides);
        ov.set(step, r);
        const cand = planOnce(spec, params, ov, opts.prefix);
        if (better(cand, best)) { best = cand; improved = true; }
      }
      if (improved) break;
    }
    if (!improved) break;
  }
  // engine 4: a layer can need the axes of a parity the round two or three below set (a broad and
  // narrow petal ring needs an even repeat with both axes through stitches: an odd increase can never
  // make one). Try the next ranks there too, a bounded number of plans.
  if (tracksMirror(spec) && bad(best) === 0 && lost(best) < Infinity) {
    const j = lost(best);
    let budget = capped ? Math.min(4, left) : 8;
    outer: for (const step of [j - 2, j - 3, j - 1]) {
      if (step < 0) continue;
      for (let r = 1; r <= 4 && budget > 0; r++, budget--) {
        if (best.overrides.get(step) === r) continue;
        const ov = new Map(best.overrides);
        ov.set(step, r);
        const cand = planOnce(spec, params, ov, opts.prefix);
        if (better(cand, best)) { best = cand; if (lost(best) === Infinity) break outer; }
      }
    }
  }
  // flatness comes first: when tracking the mirror cost a flat round (as planned, or as the real
  // check reads the finished rounds), plan as engine 3 does and keep rotation only
  if (tracksMirror(spec) && !opts.prefix) {
    const realMisses = (pl: Plan) => generateDoily(spec, params, { plan: pl }).rounds
      .filter((x) => x.class !== (x.aim === 'cup' ? 'cup' : x.aim) && x.class !== 'n/a').length;
    const mine = realMisses(best);
    if (mine > 0) {
      const plain = capped ? planPlain(spec, params, { ...opts, track: false }, PLAN_BUDGET_PLAIN) : planDoily(spec, params, { ...opts, track: false });
      if (bad(plain) <= bad(best) && realMisses(plain) < mine) best = { ...plain, mirrorLost: 0 };
    }
  }
  return best;
}

/** The plan without mirror tracking (engine 3's search), with its backtracking on missed rounds. */
function planPlain(spec: DoilySpec, params: ParamSet, opts: PlanOptions, left = engineOf(spec) >= 5 ? PLAN_BUDGET : Infinity): Plan {
  let best = planOnce(spec, params, new Map(), opts.prefix, false);
  if (opts.backtrack === false) return best;
  const bad = (pl: Plan) => pl.planned.filter(missed).length;
  for (let tries = 0; tries < 3 && bad(best) > 0; tries++) {
    const j = best.planned.findIndex(missed);
    let improved = false;
    for (const step of [j - 1, j, j - 2]) {
      if (step < 0) continue;
      for (let r = 1; r <= 5 && left > 0; r++, left--) {
        const ov = new Map(best.overrides);
        ov.set(step, r);
        const cand = planOnce(spec, params, ov, opts.prefix, false);
        if (bad(cand) < bad(best) || (bad(cand) === bad(best) && cand.score < best.score - 1e-9)) { best = cand; improved = true; }
      }
      if (improved) break;
    }
    if (!improved) break;
  }
  return best;
}

/**
 * The place cache (issues G8, speed; no design changes). Placing a round — scoring every candidate,
 * the mirror models, the one-step lookahead — is a pure function of the rounds placed before it and
 * of what the call reads: the layer, the layer after it (the lookahead, a regroup), the aim, the
 * interface and repeats it works on, and the spec's settings other than its layers. A search plans one
 * draw many times over (the backtracking, the sampler's quick plan and its full search, the draft and
 * the cuts of size.ts), and the plans share their first rounds; each such round is now ranked once.
 *
 * Keyed on the previous round's Planned object: every Planned object is made in one place only (below)
 * and kept with its ranking, so an object stands for the whole chain of rounds below it. The ranking
 * keeps every candidate in order; the override rank only picks from it, so the plans of a backtracking
 * search hit the cache at the very round they change. Bounded: past PLACE_CACHE_MAX rankings the whole
 * cache is let go (only the time changes).
 */
type Ranked = { cand: { c: Candidate; p: Prediction; s: number; entries: Entry[]; m?: MirrorModel | null }; comb: number }[];
type PlaceEntry = { ranked: Ranked; made: { planned: Planned; s: number; model: MirrorModel | null | undefined }[] };
type PlaceBucket = Map<string, PlaceEntry>;
interface PlaceCache { root: PlaceBucket; byPrev: Map<Planned, PlaceBucket> }
let PLACE = new WeakMap<ParamSet, Map<string, PlaceCache>>();
let placeCacheSize = 0;
const PLACE_CACHE_MAX = 5000;
function clearPlaceCache() { PLACE = new WeakMap(); placeCacheSize = 0; }
function newBucket(m: Map<Planned, PlaceBucket>, prev: Planned): PlaceBucket {
  const b: PlaceBucket = new Map();
  m.set(prev, b);
  return b;
}
function placeCacheFor(spec: DoilySpec, params: ParamSet, mirrorOn: boolean): PlaceCache {
  // what planOnce reads of the spec besides its layers (not its seed, title, notes or terms)
  const key = `${mirrorOn ? 1 : 0}|${JSON.stringify([spec.symmetry, spec.target ?? null, spec.style ?? null, spec.mode ?? null, spec.mirror ?? null, spec.engine ?? null])}`;
  let m = PLACE.get(params);
  if (!m) PLACE.set(params, (m = new Map()));
  let c = m.get(key);
  if (!c) m.set(key, (c = { root: new Map(), byPrev: new Map() }));
  return c;
}

function planOnce(spec: DoilySpec, params: ParamSet, overrides: Map<number, number>, prefix?: PlanOptions['prefix'], track = true): Plan {
  PLANS++;
  if (watcher) { work.plans++; watcher({ ...work }); }
  const n = Math.round(Math.min(MAX_SYMMETRY, Math.max(MIN_SYMMETRY, spec.symmetry)));
  const warnings: string[] = [];
  if (n !== spec.symmetry) warnings.push(`Symmetry ${spec.symmetry} is outside ${MIN_SYMMETRY}–${MAX_SYMMETRY}; using ${n}.`);
  const only = engineOf(spec) >= 9 ? onlyHeights(spec.style?.only) : undefined;
  const heights: Height[] = only ?? (spec.style?.heights?.length ? spec.style.heights : ['sc', 'hdc', 'dc', 'tr']);
  const lacy = spec.style?.lacy ?? 0.5;
  const target = spec.target ?? { shape: 'flat' };
  const offRounds = target.shape === 'flat' ? 0 : Math.max(1, target.rounds ?? 2);
  const amount = target.amount ?? 0.15;

  // expand: every user round, with transitions inserted where the interface demands one
  const user: RoundSpec[] = spec.rounds.length ? spec.rounds : [{ motif: 'centre' }];
  const planned: Planned[] = [];
  let iface: Iface = { kind: 'ring', entries: [] };
  let state: FlatState = startState(params, 0);
  let ringChains = 0;
  let score = 0;
  let reps = n;
  const total = user.length;
  // engine 4, mirror on: the rounds as the symmetry check reads them (parallel to `planned`)
  const mirrorOn = track && tracksMirror(spec);
  const MC = engineOf(spec) >= 7 ? MIRROR_COST_7 : MIRROR_COST;
  const models: (MirrorModel | null)[] = [];
  let mirrorLost = -1;
  const cache = placeCacheFor(spec, params, mirrorOn);

  type Scored = { c: Candidate; p: Prediction; s: number; entries: Entry[]; m?: MirrorModel | null };
  /** Interface a round sees, with the mirror axes the piece keeps (engine 4, mirror on). */
  const withAxes = (ifc: Iface, hist: (MirrorModel | null)[]): Iface => {
    if (!mirrorOn || !hist.length) return ifc;
    const ax = sectorAxes(hist[hist.length - 1], ifc.entries.length);
    return ax ? { ...ifc, axes: ax } : ifc;
  };
  /** Mirror cost of a candidate on these rounds: MIRROR_COST when it loses the last axis the piece had. */
  const mirrorCost = (sc: Scored, r: number, hist: (MirrorModel | null)[]): number => {
    if (!mirrorOn || (hist.length && mirrorStatus(hist[hist.length - 1]) !== 'kept')) return 0;
    if (sc.m === undefined) sc.m = modelOf(sc.c, r, hist);
    return mirrorStatus(sc.m) === 'lost' ? MC : 0;
  };
  const aimFor = (userIndex: number, auto: boolean): GeneratedRound['aim'] =>
    offRounds && total - 1 - userIndex < offRounds && !auto ? (target.shape === 'ruffle' ? 'ruffle' : 'cup') : 'flat';

  /** Every candidate of a round, scored (lower is better). */
  /** Every candidate of a round, scored by its own prediction (sorted, before the mirror pass). */
  const scoreBase = (rs: RoundSpec, aim: GeneratedRound['aim'], ifc: Iface, st: FlatState, index: number, prev: { motif: MotifId; params: RoundParams } | undefined, step: number, span: number, history: Hist[] | undefined, hist: (MirrorModel | null)[], plain: boolean): Scored[] => {
    const ctx: MotifCtx = {
      prev: plain ? ifc : withAxes(ifc, hist), repeats: reps, index, heights, lacy, prevMotif: prev?.motif, prevParams: prev?.params, params,
      ...(spec.mode === 'mandala' ? { mandala: true, r: target.shape === 'flat' ? st.r : undefined } : {}),
      ...(span > 1 ? { step, span } : {}),
      ...(history ? { history } : {}),
      ...(spec.mirror !== undefined ? { mirror: spec.mirror } : {}),
      ...(spec.engine ? { engine: spec.engine } : {}),
      ...(only ? { only } : {}),
    };
    return scoreFresh(rs, aim, ctx, stepParams(rs.params, step), st, index);
  };
  /** The mirror pass applies (engine 4, mirror on, the piece still has its mirror). */
  const mirrorPass = (hist: (MirrorModel | null)[], plain: boolean) => mirrorOn && !plain && (!hist.length || mirrorStatus(hist[hist.length - 1]) === 'kept');
  /**
   * The best score scoreAll(…, want = 1)[0] would have (the lookahead reads only that), without a
   * model for every candidate it would check: with the list in score order, the best is the first
   * candidate that keeps the mirror or the first one plus MIRROR_COST, whichever is lower, so the walk
   * stops at the first that keeps it, or once a score cannot beat what is in hand (issues G8; the
   * same number, exactly).
   */
  const scoreMin = (rs: RoundSpec, aim: GeneratedRound['aim'], ifc: Iface, st: FlatState, index: number, prev: { motif: MotifId; params: RoundParams } | undefined, step: number, span: number, history: Hist[], hist: (MirrorModel | null)[], plain: boolean): number | undefined => {
    const out = scoreBase(rs, aim, ifc, st, index, prev, step, span, history, hist, plain);
    if (!out.length) return undefined;
    if (!mirrorPass(hist, plain)) return out[0].s;
    const most = (spec.engine ?? 0) >= 5 ? MIRROR_CHECK_MAX_5 : MIRROR_CHECK_MAX;
    let best = out[0].s + MC;
    for (let i = 0; i < out.length && i < most; i++) {
      const x = out[i];
      if (x.s >= best) break;
      if (!mirrorCost(x, reps, hist)) { best = x.s; break; }
    }
    return best;
  };
  const scoreAll = (rs: RoundSpec, aim: GeneratedRound['aim'], ifc: Iface, st: FlatState, index: number, prev?: { motif: MotifId; params: RoundParams }, step = 0, span = 1, history?: Hist[], hist: (MirrorModel | null)[] = models, want = 4, plain = false): Scored[] => {
    const n = reps;
    const out = scoreBase(rs, aim, ifc, st, index, prev, step, span, history, hist, plain);
    // engine 4, mirror on: a candidate that loses the mirror the piece has pays for it. Checked from
    // the best down (a model per candidate is not free): the first MIRROR_CHECK, then on until one
    // keeps it; the rest are taken as losing it
    if (mirrorPass(hist, plain)) {
      let checked = 0, kept = 0;
      const most = (spec.engine ?? 0) >= 5 ? MIRROR_CHECK_MAX_5 : MIRROR_CHECK_MAX;
      for (const x of out) {
        if ((checked >= MIRROR_CHECK && kept >= want) || checked >= most) { x.s += MC; continue; }
        checked++;
        const c = mirrorCost(x, n, hist);
        if (!c) kept++;
        x.s += c;
      }
      out.sort((x, y) => x.s - y.s);
    }
    return out;
  };
  /**
   * Engine 9: the first `most` ways to work a round that keep to the heights allowed; when there are
   * none the layer keeps its own stitches (writeDoily says so).
   */
  const allowed = (cands: Candidate[], most = Infinity): Candidate[] => {
    if (!only) return cands.length > most ? cands.slice(0, most) : cands;
    const kept: Candidate[] = [];
    for (const c of cands) if (!outsideHeights(c.ops, only).length && kept.push(c) >= most) break;
    return kept.length ? kept : cands.slice(0, most);
  };
  /** Every candidate of a round, scored and sorted (before the mirror pass). */
  const scoreFresh = (rs: RoundSpec, aim: GeneratedRound['aim'], ctx: MotifCtx, fixed: RoundParams, st: FlatState, index: number): Scored[] => {
    const out: Scored[] = [];
    const motif = MOTIFS[rs.motif];
    let cands = motif.candidates(ctx, fixed);
    // engine 5: a round predicts at most CANDIDATE_CAP candidates, the cheapest by their own cost
    // (stable, so ties keep the motif's order). An edge over a large piece offered thousands, and
    // predicting each, again in every lookahead, took most of a minute
    if ((spec.engine ?? 0) >= 5 && cands.length > CANDIDATE_CAP) {
      const byCost = cands.map((c, i) => ({ c, i })).sort((x, y) => x.c.cost - y.c.cost || x.i - y.i).map((x) => x.c);
      cands = allowed(byCost, CANDIDATE_CAP);
    } else cands = allowed(cands);
    // a motif that predicts from the entries alone gives one prediction per entries (shared by the
    // candidates a motif hands the same entries)
    const prefer = Object.entries(rs.prefer ?? {});
    const byEntries = !motif.predict && !motif.flatEntries && index > 0 ? new Map<Entry[], Prediction>() : null;
    for (const c of cands) {
      const entries = c.sector ?? sectorEntries(c.ops);
      if (!entries.some((e) => e.kind === 'st')) continue;
      let p = byEntries?.get(entries);
      if (!p) {
        p = predictCandidate(motif, ctx, c, entries, index === 0 ? startState(params, c.ringChains ?? 0) : st, params);
        byEntries?.set(entries, p);
      }
      let pref = 0;
      for (const [k, v] of prefer) if (k in c.params && c.params[k] !== v) pref += 1;
      out.push({ c, p, s: scoreOf(p, aim, amount) + 0.1 * (c.cost + pref), entries });
    }
    out.sort((x, y) => x.s - y.s);
    return out;
  };

  /** The round that will follow this one (for the one-step lookahead). */
  const following = (userIndex: number, auto: boolean, step = 0, span = 1): { rs: RoundSpec; aim: GeneratedRound['aim']; step: number; span: number } | undefined => {
    if (!auto && step + 1 < span) return { rs: user[userIndex], aim: aimFor(userIndex, false), step: step + 1, span };
    for (let j = auto ? userIndex : userIndex + 1; j < total; j++) {
      const r = user[j];
      if (MOTIFS[r.motif] && r.motif !== 'centre') return { rs: r, aim: aimFor(j, false), step: 0, span: spanOf(r) };
    }
    return undefined;
  };

  const place = (rs: RoundSpec, auto: boolean, userIndex: number, autoReason?: GeneratedRound['autoReason'], step = 0, span = 1): boolean => {
    const aim = aimFor(userIndex, auto);
    const prev = planned[planned.length - 1];
    const nxt = following(userIndex, auto, step, span);
    const nextUser = !auto && step + 1 >= span ? user[userIndex + 1] : undefined;
    // the ranking is a function of the rounds placed so far (the previous Planned object stands for
    // all of them: every one is made once, here) and of what this call reads (see placeCache)
    const bucket = prev ? (cache.byPrev.get(prev) ?? newBucket(cache.byPrev, prev)) : cache.root;
    const key = `${userIndex}|${auto ? 1 : 0}|${autoReason ?? ''}|${step}|${span}|${aim}|${reps}|${pendingDouble ? 1 : 0}|${pendingRegroup ? pendingRegroup.from : ''}|${JSON.stringify(rs)}|${JSON.stringify(nextUser ?? null)}|${nxt ? `${JSON.stringify(nxt.rs)}|${nxt.aim}|${nxt.step}|${nxt.span}` : '-'}|${prev && iface === prev.iface ? '=' : `${iface.kind}|${JSON.stringify(iface.entries)}`}`;
    let entry = bucket.get(key);
    if (!entry) {
      entry = { ranked: rankRound(rs, aim, userIndex, auto, step, span, prev, nxt, nextUser), made: [] };
      bucket.set(key, entry);
      if (++placeCacheSize > PLACE_CACHE_MAX) clearPlaceCache();
    }
    const ranked = entry.ranked;
    if (!ranked.length) return false;
    const at = Math.min(ranked.length - 1, overrides.get(planned.length) ?? 0);
    let made = entry.made[at];
    if (!made) {
      const best = ranked[at].cand;
      let model: MirrorModel | null | undefined;
      if (mirrorOn) model = best.m !== undefined ? best.m : modelOf(best.c, reps, models);
      const lead = iface.kind === 'lace' ? spaceSlots(iface.entries).leading : 0;
      const nextIface = ifaceOf(best.entries);
      made = {
        s: best.s, model,
        planned: { motif: rs.motif, params: best.c.params, auto, cand: best.c, pred: best.p, entries: best.entries, iface: nextIface, aim, prevLead: lead, source: userIndex, autoReason, reps, before: planned.length === 0 ? startState(params, best.c.ringChains ?? 0) : state, doubled: pendingDouble || undefined, ...(span > 1 ? { step, span } : {}), ...(pendingRegroup ? { regroupedFrom: pendingRegroup.from, inEntries: pendingRegroup.entries } : {}), ...(mirrorOn ? { mirror: model } : {}) },
      };
      entry.made[at] = made;
    }
    const p = made.planned;
    score += made.s;
    if (planned.length === 0) ringChains = p.cand.ringChains ?? 0;
    if (mirrorOn) {
      const model = made.model;
      if (mirrorLost < 0 && (models.length === 0 || mirrorStatus(models[models.length - 1]) === 'kept') && mirrorStatus(model) === 'lost') mirrorLost = planned.length;
      models.push(model ?? null);
    }
    iface = p.iface;
    state = p.pred.next;
    planned.push(p);
    pendingDouble = false;
    pendingRegroup = undefined;
    return true;
  };

  /** The candidates of a round ranked with the one-step lookahead (best first); empty when none fits. */
  const rankRound = (rs: RoundSpec, aim: GeneratedRound['aim'], userIndex: number, auto: boolean, step: number, span: number, prev: Planned | undefined, nxt: ReturnType<typeof following>, nextUser: RoundSpec | undefined): { cand: Scored; comb: number }[] => {
    const history = planned.map(histOf);
    let list = scoreAll(rs, aim, iface, state, planned.length, prev, step, span, history);
    if (!list.length) return [];
    // engine 4: when no candidate of this layer keeps the axes, the planner gives the mirror up here
    // (recorded: mirrorLost) and the layer is chosen as engine 3 chooses it, without the symmetric
    // variants (which would only move it round the repeat for nothing)
    const keptSoFar = mirrorOn && (!models.length || mirrorStatus(models[models.length - 1]) === 'kept');
    let plain = false;
    if (keptSoFar) {
      const top = list[0];
      if (top.m === undefined) top.m = modelOf(top.c, reps, models);
      if (mirrorStatus(top.m) === 'lost') {
        const again = scoreAll(rs, aim, iface, state, planned.length, prev, step, span, history, models, 4, true);
        if (again.length) { list = again; plain = true; }
      }
    }
    // the next layer regroups the repeats (×1.5, ×2, a coarse return): keep to the candidates whose
    // round re-cuts into that many identical repeats, when there are any
    const to = nextUser?.regroup !== undefined ? Math.round(nextUser.regroup) : reps;
    if (to !== reps && to <= MAX_REPEATS) {
      const fits = list.filter((c) => regroupEntries(c.entries, reps, to));
      if (fits.length) list = fits;
    }
    // one-step lookahead: among the best few distinct candidates, rank by own score plus the best
    // score the next round can reach on top of it
    const ranked: { cand: Scored; comb: number }[] = [];
    const seen = new Set<string>();
    for (const cand of list) {
      if (seen.size >= (spec.mode === 'mandala' ? MANDALA_LOOKAHEAD : LOOKAHEAD)) break;
      // engine 4, mirror on: where the groups sit matters as well as what the round leaves
      const key = JSON.stringify(cand.entries) + cand.p.r.toFixed(3) + (keptSoFar && !plain ? JSON.stringify(cand.c.ops) : '');
      if (seen.has(key)) continue;
      seen.add(key);
      let comb = cand.s;
      if (nxt) {
        const ifc = ifaceOf(cand.entries);
        const tr = nxt.step === 0 ? transitionFor(nxt.rs.motif, ifc, spec.mode) : null;
        const look = tr ? { motif: tr } : nxt.rs;
        const h: Hist = { motif: rs.motif, params: cand.c.params, ops: cand.c.ops, entries: cand.entries, reps, rho: cand.p.rho, r: cand.p.r, ...(span > 1 ? { step } : {}) };
        const nh = mirrorOn ? [...models, cand.m !== undefined ? cand.m : (cand.m = modelOf(cand.c, reps, models))] : models;
        const nl = scoreMin(look, tr ? 'flat' : nxt.aim, ifc, cand.p.next, planned.length + 1, { motif: rs.motif, params: cand.c.params }, tr ? 0 : nxt.step, tr ? 1 : nxt.span, [...history, h], nh, plain || !keptSoFar);
        comb += nl ?? 100;
      }
      ranked.push({ cand, comb });
    }
    ranked.sort((a, b) => a.comb - b.comb);
    return ranked;
  };

  let pendingDouble = false;
  let pendingRegroup: { from: number; entries: Entry[] } | undefined;
  const limit = spec.rounds.length ? total : 1;
  let from = 0;
  if (prefix && prefix.layers > 0 && prefix.layers <= total) {
    const kept = prefix.plan.planned.filter((p) => p.source < prefix.layers);
    const last = kept[kept.length - 1];
    // only a contiguous prefix (the kept rounds come first in the plan)
    if (last && kept.every((p, k) => prefix.plan.planned[k] === p)) {
      planned.push(...kept);
      if (mirrorOn) {
        for (const p of kept) models.push(p.mirror ?? null);
        const k = kept.findIndex((p, i) => mirrorStatus(p.mirror) === 'lost' && (i === 0 || mirrorStatus(kept[i - 1].mirror) === 'kept'));
        if (k >= 0) mirrorLost = k;
      }
      iface = last.iface; state = last.pred.next; ringChains = prefix.plan.ringChains; reps = last.reps;
      from = prefix.layers;
    }
  }
  for (let i = from; i < limit; i++) {
    const rs = user[i];
    if (!MOTIFS[rs.motif]) { warnings.push(`Round ${i + 1}: unknown motif "${rs.motif}" — skipped.`); continue; }
    if (i > 0 && rs.motif === 'centre') { warnings.push(`Round ${i + 1}: a centre can only start the doily — skipped.`); continue; }
    // a crab-stitch round walks the round below backwards and closes the edge (notation 3.14)
    if (rs.motif === 'crab' && (i === 0 || i < limit - 1)) { warnings.push(`Round ${i + 1}: a crab-stitch edge can only be the last round — skipped.`); continue; }
    if (rs.double && i > 0) {
      const half = planned.length ? halveEntries(iface.entries) : null;
      if (!half) warnings.push(`Round ${i + 1}: the round below does not split into two equal halves per repeat, so the repeats cannot be doubled here (give it 2, 4… groups per repeat first).`);
      else if (reps * 2 > MAX_REPEATS) warnings.push(`Round ${i + 1}: doubling would make ${reps * 2} repeats (at most ${MAX_REPEATS}).`);
      else { iface = ifaceOf(half); reps *= 2; pendingDouble = true; }
    } else if (rs.regroup !== undefined && rs.regroup !== reps && i > 0) {
      const to = Math.round(rs.regroup);
      const cut = planned.length ? regroupEntries(iface.entries, reps, to) : null;
      if (!cut) warnings.push(`Round ${i + 1}: the round below does not divide evenly into ${to} identical repeats (${reps} now), so the repeats stay ${reps}.`);
      else if (to > MAX_REPEATS) warnings.push(`Round ${i + 1}: regrouping would make ${to} repeats (at most ${MAX_REPEATS}).`);
      else { iface = ifaceOf(cut); pendingRegroup = { from: reps, entries: cut }; reps = to; }
    }
    const tr = transitionFor(rs.motif, iface, spec.mode);
    if (tr) {
      const opens = tr === 'mesh' || tr === 'moss';
      place({ motif: tr }, true, i, opens ? 'spaces' : tr === 'filler' ? 'stitches' : undefined);
      if (tr !== 'centre') warnings.push(`${MOTIFS[rs.motif].label} needs ${opens ? 'chain spaces' : 'stitches'} to work into, so a ${opens ? OPENER_WORDS[tr] : 'straightening'} round was added before it.`);
    }
    const span = spanOf(rs);
    const rest = () => {
      // the further rounds of a multi-round layer
      for (let step = 1; step < span; step++) {
        if (!place(rs, false, i, undefined, step, span)) {
          warnings.push(`${MOTIFS[rs.motif].label}: round ${step + 1} of ${span} could not be worked on the one before — the layer stops after ${step}.`);
          break;
        }
      }
    };
    if (place(rs, false, i, undefined, 0, span)) { rest(); continue; }
    // no candidate fits this interface (e.g. alternating motifs on an odd number of spaces):
    // open the fabric with a mesh round (a moss round in a mandala) and try again
    const opener: MotifId = spec.mode === 'mandala' ? 'moss' : 'mesh';
    if (place({ motif: opener }, true, i, 'fit') && place(rs, false, i, undefined, 0, span)) {
      warnings.push(`${MOTIFS[rs.motif].label} did not fit the round below, so a ${OPENER_WORDS[opener]} round was added before it.`);
      rest();
      continue;
    }
    warnings.push(`Round ${i + 1} (${MOTIFS[rs.motif].label}): no way to work it here with these settings — skipped.`);
  }
  return { planned, warnings, ringChains, score, overrides, ...(mirrorOn ? { mirrorLost } : {}) };
}

/**
 * Yarn of a generated pattern: core/yarn's nominal estimate (net, without the waste allowance; no
 * calibration — the designers show the user's own yarn through `estimateYarn` / YarnPanel). One
 * source of truth: the old rule of thumb here (2 × (w + h) per stitch) was half to two thirds of it.
 */
export function yarnOf(pattern: Pattern, params: ParamSet): { meters: number; grams: number } {
  const est = estimateYarn(pattern, params);
  return { meters: est.net.meters, grams: est.net.grams ?? 0 };
}

/**
 * How a kind built on the doily engine writes its pattern (the mandala designer): its own header
 * lines and a colour key per round, written on the round's label (`Rnd 3 (B):`, notation.md 3.10).
 */
export interface WriteHooks {
  /** A plan already made for this spec (saves planning twice). */
  plan?: Plan;
  /** The header lines (everything before the blank line); replaces the doily header. */
  header?: (ctx: { title: string; n: number; planned: Planned[] }) => string[];
  /** Colour key the round starts in (written only where it changes), or undefined. */
  roundColor?: (planIndex: number) => string | undefined;
  /** Title when the spec has none. */
  title?: (spec: DoilySpec, n: number) => string;
}

/** `symmetry: C8 (rotation only, by design)` / `symmetry: D8` — the group a zone design declares. */
export function symmetryHeader(planned: { reps: number }[], mirror: boolean): string {
  const g = intendedGroup(planned, mirror);
  return `symmetry: ${g}${mirror ? '' : ' (rotation only, by design)'}`;
}
/** " Zones after …" for the notes header (zones of the round-ornament grammar), or ''. */
export function zoneNote(planned: { motif: MotifId }[]): string {
  const after = [...new Set(planned.map((p) => MOTIFS[p.motif].after).filter(Boolean))];
  return after.length ? ` Zones ${after.join('; ')}.` : '';
}

/** "Rnd 4 (petal ring) needs dc and tr, …" for the rounds outside the heights allowed; undefined when none is. */
export function heightStrays(spec: DoilySpec, planned: Pick<Planned, 'motif' | 'cand'>[], terms: 'US' | 'UK' = 'US'): string | undefined {
  const only = engineOf(spec) >= 9 ? onlyHeights(spec.style?.only) : undefined;
  if (!only) return undefined;
  return straysOf(planned, only, terms);
}
/** The same for any engine's plan and any choice of heights (the page shows it beside the setting). */
export function straysOf(planned: Pick<Planned, 'motif' | 'cand'>[], only: Height[], terms: 'US' | 'UK' = 'US'): string | undefined {
  const list = (xs: string[]) => (xs.length > 1 ? `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}` : xs[0]);
  const out = planned.map((p, i) => ({ i, p, hs: outsideHeights(p.cand.ops, only) })).filter((x) => x.hs.length);
  if (!out.length) return undefined;
  const parts = out.map((x) => `Rnd ${x.i + 1} (${MOTIFS[x.p.motif].label.toLowerCase()}) needs ${list(x.hs.map((h) => plainName(h, terms)))}`);
  return `Stitch heights: ${parts.join('; ')}, although only ${list(only.map((h) => plainName(h, terms)))} ${only.length > 1 ? 'were' : 'was'} asked for.`;
}

export function generateDoily(spec: DoilySpec, params: ParamSet, hooks: WriteHooks = {}): GenerateResult {
  if (HANDOFF && HANDOFF.params === params && Object.keys(hooks).length === 0 && HANDOFF.key === JSON.stringify(spec)) {
    const { result, plans } = HANDOFF;
    HANDOFF = null;
    // the plans it took count again, as a cached plan's do, so a sampler run after the hand-off (the
    // judge of the next "surprise me") spends the same budget and draws the same design
    PLANS += plans;
    return result;
  }
  return writeDoily(spec, params, hooks, false);
}

/**
 * The sampler's judged result for the draw it returns, handed once to the next generateDoily of the
 * same spec and parameter set (the page generates the design it was just handed: issues G8). The
 * judge made it with this very call, so it is the same result; it is taken, not shared: the slot is
 * emptied on use, so no two callers ever hold one result object. `plans` is what making it cost
 * (plansMade before and after); taking it counts them, so plansMade, and every sampler decision made
 * on it, does not depend on whether the result was handed off.
 */
let HANDOFF: { key: string; params: ParamSet; result: GenerateResult; plans: number } | null = null;
export function handOffResult(spec: DoilySpec, params: ParamSet, result: GenerateResult, plans: number): void {
  HANDOFF = { key: JSON.stringify(spec), params, result, plans };
}

/**
 * generateDoily, or (`verdict`) only as much of it as the rounds' verdicts read (realMissesOf, issues G8):
 * no symmetry header (it changes a header line only, never the stitches the flatness check reads), no
 * yarn estimate. The rounds and their classes are exactly those generateDoily reports.
 */
function writeDoily(spec: DoilySpec, params: ParamSet, hooks: WriteHooks, verdict: boolean): GenerateResult {
  const terms = spec.terms ?? 'US';
  const plan = hooks.plan ?? planDoily(spec, params);
  const { planned, ringChains } = plan;
  const warnings = [...plan.warnings];
  const n = Math.round(Math.min(MAX_SYMMETRY, Math.max(MIN_SYMMETRY, spec.symmetry)));
  // engine 4: the planner tracked the mirror axes and had to give them up (recorded, not hidden)
  if (plan.mirrorLost !== undefined && plan.mirrorLost >= 0) {
    warnings.push(plan.mirrorLost === 0
      ? `Mirror symmetry: the flat plan for these layers repeats by rotation only (C${n}); no mirror-true plan of them lies flat.`
      : `Mirror symmetry: kept through Rnd ${plan.mirrorLost}; from Rnd ${plan.mirrorLost + 1} the rounds repeat by rotation only (C${n}) — no candidate for that layer keeps the axes.`);
  }
  // engine 9: the rounds that needed a stitch that was turned off, said in the pattern and beside the setting
  const strays = heightStrays(spec, planned, terms);
  if (strays) warnings.push(strays);
  const title = spec.title?.trim() || (hooks.title ? hooks.title(spec, n) : defaultTitle({ ...spec, symmetry: n }));

  let lines: string[] = [];
  lines.push('# Generated by the doily designer. Edit freely: it is ordinary notation.');
  lines.push(`title: ${title}`);
  lines.push(`terms: ${terms}`);
  lines.push(`hook: ${params.hook_mm}mm`);
  lines.push(`params: ${params.id}`);
  lines.push(`source: generated by the designer (${spec.seed !== undefined ? `seed ${spec.seed}` : 'guided'}, ${n}-fold)`);
  lines.push('license: CC0-1.0');
  const shapeNote = spec.target && spec.target.shape !== 'flat'
    ? ` Intended shape: ${spec.target.shape === 'ruffle' ? 'ruffled edge' : 'bowl'} (last ${Math.max(1, spec.target.rounds ?? 2)} rounds deliberately ${spec.target.shape === 'ruffle' ? 'over' : 'under'}).`
    : ' Intended shape: flat.';
  const credits = [...new Set(planned.map((p) => p.motif))].map((m) => MOTIFS[m]).filter((m) => m.credit)
    .map((m) => `${m.label.toLowerCase()} after ${m.credit!.book}, ${m.credit!.year}, ${m.credit!.piece}`);
  const creditNote = credits.length ? ` Vintage techniques: ${credits.join('; ')}.` : '';
  lines.push(`notes: ${spec.notes ? spec.notes + ' ' : ''}${planned.map((p) => MOTIFS[p.motif].label.toLowerCase()).join(', ')}.${shapeNote}${strays ? ` ${strays}` : ''}${creditNote}${zoneNote(planned)}`);
  if (hooks.header) lines = hooks.header({ title, n, planned });
  // the zone grammar declares the symmetry it means (absent on every design made before it)
  if (spec.mirror !== undefined) lines.push(symmetryHeader(planned, spec.mirror));
  lines.push('');

  const roundLines: string[] = [];
  let colorNow: string | undefined;
  planned.forEach((p, i) => {
    const body = writeRound({
      sector: p.cand.ops, repeats: p.reps, terms, prevLead: p.prevLead,
      ring: i === 0 ? { chains: ringChains } : undefined, fastenOff: i === planned.length - 1,
      ...(p.cand.round?.turn ? { turn: true } : {}), ...(p.cand.round?.noJoin ? { noJoin: true } : {}),
    });
    const count = countAnnotation(p.entries, p.reps, terms, picotCount(p.cand.ops));
    const key = hooks.roundColor?.(i);
    const label = key !== undefined && key !== colorNow ? `Rnd ${i + 1} (${key})` : `Rnd ${i + 1}`;
    if (key !== undefined) colorNow = key;
    roundLines.push(`${label}: ${body}. ${count}`);
  });
  // notation 2 (notation.md 3.3): the same graph, `next st` after a join read as a crocheter reads it
  const plainHooks = !Object.keys(hooks).some((k) => k !== 'plan');
  const done = plainHooks && !verdict ? takeWritten(plan, spec, params) : undefined;
  const v2 = done ? undefined : generatedNotation2([...lines, ...roundLines].join('\n') + '\n');
  let text = done?.text ?? v2!.text;
  for (let i = 0; i < roundLines.length; i++) roundLines[i] = done?.roundLines[i] ?? v2!.line(roundLines[i]);

  let compiled = done?.compiled ?? compilePattern(text);
  // engine 3: natural notation-2 round starts (natural.ts), kept only when they compile to the same
  // diagnostics (the structure is the same by construction; generate.test checks it)
  if (!done && (spec.engine ?? 0) >= 3) {
    const nat = naturalText(text);
    if (nat.text !== text) {
      const c2 = compilePattern(nat.text);
      const codes = (c: typeof compiled) => c.diagnostics.filter((d) => d.severity !== 'info').map((d) => d.code).join(',');
      if (c2.pattern && codes(c2) === codes(compiled)) {
        text = nat.text; compiled = c2;
        for (let i = 0; i < roundLines.length; i++) roundLines[i] = nat.line(roundLines[i]);
      } else if ((spec.engine ?? 0) >= 4) {
        // engine 4: round by round, keeping each natural start that compiles the same (a travel
        // that slips into J can be what works J, when the round ends by skipping up to it)
        for (let i = 0; i < roundLines.length; i++) {
          const nl = nat.line(roundLines[i]);
          if (nl === roundLines[i] || !text.includes(roundLines[i])) continue;
          const t2 = text.replace(roundLines[i], nl);
          const c3 = compilePattern(t2);
          if (c3.pattern && codes(c3) === codes(compiled)) { text = t2; compiled = c3; roundLines[i] = nl; }
        }
      }
    }
  }
  // engine 6: declare the group the stitches have (G7). The planner keeps the mirror where a flat plan
  // can; where single-stitch features fall between the axes or a ring turns one way, the finished
  // rounds read rotation only, and the header says so rather than promise a mirror
  let redeclared = false;
  if (!verdict && engineOf(spec) >= 6 && spec.mirror !== undefined && compiled.pattern) {
    const declared = intendedGroup(planned, spec.mirror);
    const got = analyzeSymmetry(compiled.pattern.graph, { intended: declared }).group;
    if (got !== declared && /^[CD]\d+$/.test(got)) {
      const was = symmetryHeader(planned, spec.mirror);
      const now = `symmetry: ${got}${got[0] === 'C' ? ' (rotation only)' : ''}`;
      const t2 = text.replace(`\n${was}\n`, `\n${now}\n`);
      const c2 = t2 !== text ? compilePattern(t2) : null;
      if (c2?.pattern) {
        text = t2; compiled = c2; redeclared = true;
        warnings.push(spec.mirror && got[0] === 'C'
          ? `Symmetry: declared ${got} — the finished rounds repeat by rotation only (some groups cannot sit on a mirror line).`
          : `Symmetry: declared ${got}, the group the finished stitches have.`);
      }
    }
  }
  const diagnostics = compiled.diagnostics
    .filter((d) => d.severity !== 'info')
    .map((d) => ({ severity: d.severity, code: d.code, message: d.message }));
  for (const d of diagnostics) warnings.push(`Compiler ${d.severity}: ${d.message}`);
  const pattern = compiled.pattern;
  // engine 7: judged by the rule the app displays (v0.4.4); earlier engines by the default rule
  const flatness = done && !redeclared ? done.flatness : pattern ? analyzeFlatness(pattern.graph, params, engineOf(spec) >= 7 ? { rule: 'v0.4.4' } : {}) : undefined;
  if (verdict && plainHooks) WRITTEN.set(plan, { spec: JSON.stringify(spec), params, text, compiled, roundLines: [...roundLines], flatness });

  let chspByRound: number[] | undefined;
  if (pattern) {
    chspByRound = pattern.graph.rounds.map(() => 0);
    for (const s of pattern.graph.spaces) if (s.kind === 'chsp' && s.round !== undefined && s.round < chspByRound.length) chspByRound[s.round]++;
  }

  const rounds: GeneratedRound[] = planned.map((p, i) => {
    // a pointed round (points pinned out when blocking) is judged by the solver's own measure
    const pointed = MOTIFS[p.motif].judge === 'pointed' && (MOTIFS[p.motif].judgeStep?.(p.step ?? 0) ?? true);
    const f = pointed ? undefined : flatness?.rounds[i];
    const gr = pattern?.graph.rounds[i];
    return {
      number: i + 1, motif: p.motif, params: p.params, auto: p.auto || undefined, autoReason: p.autoReason, source: p.source,
      e: f?.e ?? p.pred.e, eMin: f?.eMin ?? p.pred.eMin, eMax: f?.eMax ?? p.pred.eMax,
      class: f?.class ?? p.pred.cls, aim: p.aim, slackOnly: f?.slackOnly || undefined, afterBlocking: f?.afterBlocking || undefined,
      stitches: gr?.stitchCount ?? p.entries.filter((e) => e.kind === 'st').length * p.reps,
      // the compiler's count (issues G14: a tatting ring round's rings are chain spaces too, as the
      // compiler reads them; the written count annotation still names the arcs only)
      spaces: chspByRound?.[i] ?? p.entries.filter((e) => e.kind === 'sp').length * p.reps,
      message: f?.message ?? (pointed
        ? `Rnd ${i + 1}: pointed round — the points are pinned out when blocking; judged by the chain between anchors (${p.pred.e >= 0 ? '+' : '−'}${Math.abs(Math.round(p.pred.e * 100))} %).`
        : ''),
      text: roundLines[i],
      repeats: p.reps, entries: p.entries, rho: f?.rho ?? p.pred.rho, r: f?.r ?? p.pred.r, doubled: p.doubled,
      ...(p.regroupedFrom ? { regroupedFrom: p.regroupedFrom } : {}),
      ...(p.span ? { step: p.step, span: p.span } : {}),
    };
  });
  for (const r of rounds) {
    const want = r.aim === 'cup' ? 'cup' : r.aim;
    if (r.class !== want && r.class !== 'n/a') {
      warnings.push(r.aim === 'flat'
        ? `${r.message} (closest the ${MOTIFS[r.motif].label.toLowerCase()} motif gets with these settings).`
        : `Rnd ${r.number} was meant to ${r.aim === 'ruffle' ? 'ruffle' : 'cup'} but is ${r.afterBlocking ? 'flat after blocking' : r.class}${r.class === 'flat' && r.aim === 'ruffle' ? ' — its extra fullness scallops the edge or sits in the chain loops; solid rounds ruffle' : ''}.`);
    } else if (r.aim === 'flat' && r.slackOnly && MOTIFS[r.motif].looseOk?.(r.step ?? 0, r.params)) {
      // long loops by design (behind petals, from tip to tip): nothing to warn about
    } else if (r.aim === 'flat' && (r.slackOnly || r.afterBlocking)) {
      warnings.push(`${r.message} (closest the ${MOTIFS[r.motif].label.toLowerCase()} motif gets with these settings).`);
    }
  }

  const last = flatness?.rounds[flatness.rounds.length - 1];
  const stats = {
    rounds: rounds.length,
    stitches: rounds.reduce((a, r) => a + r.stitches, 0),
    chains: pattern ? pattern.graph.nodes.filter((nd) => nd.type === 'ch').length : 0,
    diameterMm: 2 * (last?.r ?? planned[planned.length - 1]?.pred.r ?? 0),
    ...(() => { const y = pattern && !verdict ? yarnOf(pattern, params) : { meters: 0, grams: 0 }; return { yarnM: y.meters, yarnG: y.grams }; })(),
  };
  const result: GenerateResult = { text, pattern, flatness, rounds, warnings, stats, diagnostics };
  // The predictor sees a round as a smooth circle (v0.3); the real check (v0.4) knows that fans
  // scallop the edge and stitches pack on chains, so a gentle "ruffle" may in fact lie flat (or
  // flat after blocking). Ask for more fullness until the aimed rounds really ruffle (or give up
  // and keep the closest, with its warning).
  const amount = spec.target?.amount ?? 0.15;
  const missedAim = (rs: GeneratedRound[]) => rs.filter((x) => x.aim === 'ruffle' && x.class !== 'ruffle' && x.class !== 'n/a').length;
  if (!hooks.plan && spec.target?.shape === 'ruffle' && missedAim(rounds) > 0 && amount < 0.9) {
    const again = generateDoily({ ...spec, target: { ...spec.target, amount: amount + 0.25 } }, params, hooks);
    if (missedAim(again.rounds) < missedAim(rounds) && !again.diagnostics.some((d) => d.severity === 'error')) return again;
  }
  return result;
}
