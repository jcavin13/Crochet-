/**
 * designMotif(spec, params) — the motif generator.
 *
 *   1. expand the layers into rounds: a centre ring where the first layer needs one, the shaping
 *      round (circle → n-gon) where the polygon would otherwise never get its corners, a chain-loop
 *      or straightening round where a centre layer needs spaces or stitches, and (with a size /
 *      stitches-per-side target) extra body rounds and the edge numbers that hit it;
 *   2. solve every round: enumerate the layer's candidates (pinned parameters stay), predict each
 *      one's flatness with the rule that will judge it (circle rule for the centre, polygon rule
 *      from the first cornered round on: predict.ts), keep the best;
 *   3. write the notation (doily emitter for the centre's sector repeats, the motif engine for
 *      cornered rounds), compile it, and check it with the real analyzeFlatness, detectPolygon and
 *      analyzeSymmetry; count the edge from the compiled graph.
 */
import { compilePattern, generatedNotation2 } from '../notation';
import { analyzeFlatness, type CornerShare, type FlatnessReport } from '../flatness';
import { analyzeSymmetry } from '../symmetry';
import { estimateYarn } from '../yarn';
import { paramSetById, stitchParam, type ParamSet } from '../params';
import type { Graph, Pattern } from '../graph';
import { targetsOfRound } from '../graph/queries';
import { countAnnotation, picotCount, writeRound } from '../generate/emit';
import { spaceSlots } from '../generate/motifs';
import { toUK } from '../blanket';
import { colorName, colorRuns, colorsHeader } from '../blanket/colors';
import { hookLabel } from '../amigurumi/rounds';
import { DEFAULT_PALETTE, planColors } from './colors';
import { type Tok } from './engine';
import {
  TRAVEL_RETRY,
  LAYERS, MULTI_ROUND, grannyV2, assignCorners, centreCandidates, centreFits, doilySteps, polygonCandidates, startCandidates, sectorIface, sidesOf, type Cand, type Ctx,
} from './layers';
import { MOTIFS } from '../generate/motifs';
import { predictCandidate, type Hist } from '../generate/motifkit';
import { detectMirror, predictStep, roundFacts, shapeScore, startTrack, type RoundFacts, type RoundPrediction, type TrackState } from './predict';
import { DEFAULT_REPEATS, isRingStart, isSpaceStart, type Height, type LayerKind, type LayerParams, type MotifLayer, type MotifSpec, type Stage } from './spec';
import { SIDES_OF, type MotifShapeKind, type MotifBand, type MotifColor, type MotifDesign, type MotifEdge, type MotifRoundInfo } from './types';

export const MOTIF_SHAPES = ['triangle', 'square', 'pentagon', 'hexagon', 'octagon', 'circle'] as const;
const SHAPE_WORD: Record<string, string> = { triangle: 'triangle', square: 'square', pentagon: 'pentagon', hexagon: 'hexagon', octagon: 'octagon', circle: 'circle' };

export interface PlannedRound {
  kind: LayerKind;
  stage: Stage;
  /** index into spec.layers; -1 for a round the planner added */
  source: number;
  auto?: boolean;
  autoReason?: string;
  params: LayerParams;
  cand: Cand;
  /** the list this round was worked into */
  prev: Tok[];
  facts: RoundFacts;
  pred: RoundPrediction;
  /** state before this round (for explaining) */
  before: TrackState;
  poly: boolean;
  base?: boolean;
  /** all candidates' best score (for the explainer) */
  score: number;
  /** a layer of several rounds (rose, leaves): which of its rounds */
  step?: number;
  span?: number;
}

export interface MotifPlan {
  rounds: PlannedRound[];
  warnings: string[];
  n: number;
  m: number;
  /** expected first polygon round (index), -1 for circles */
  polyFrom: number;
  /** the checker finds the corners in guided mode (the text declares shape: and shape-from:) */
  guided?: boolean;
}

const tolOf = () => 0.1;

/** Compatible centre repeats for n sides (m a multiple of n), near `m`. */
export function compatibleRepeats(n: number, m: number): number[] {
  if (!n) return [m];
  const out: number[] = [];
  for (let k = 1; k * n <= 24; k++) out.push(k * n);
  return out.sort((a, b) => Math.abs(a - m) - Math.abs(b - m) || a - b);
}

/** Which polygons a centre of m repeats can be squared into: "12 → 3, 4, 6". */
export function shapesForRepeats(m: number): string[] {
  return MOTIF_SHAPES.filter((s) => s === "circle" || m % SIDES_OF[s as MotifShapeKind] === 0);
}

interface SolveOpts {
  ctx: Ctx;
  track: TrackState;
  poly?: { n: number; base?: boolean };
  prefer?: LayerParams;
}

export interface Scored { cand: Cand; facts: RoundFacts; pred: RoundPrediction; score: number }

/** Every candidate of a layer on the current list, predicted and scored (best first). */
export function scoreLayer(kind: LayerKind, fixed: LayerParams, o: SolveOpts): Scored[] {
  const info = LAYERS[kind];
  const { ctx } = o;
  let cands: Cand[];
  if (isRingStart(kind)) cands = startCandidates(kind, ctx, fixed);
  else if (info.stage === 'centre' || (ctx.n === 0)) cands = centreCandidates(kind, ctx, fixed);
  else cands = polygonCandidates(kind, ctx, fixed);
  const out: Scored[] = [];
  const multi = MULTI_ROUND[kind];
  for (const cand of cands) {
    const facts = roundFacts(cand.round.nodes, ctx.P, cand.round.ring);
    const track = ctx.index === 0 ? startTrack(ctx.P, cand.round.ring ?? 0) : o.track;
    const poly = o.poly ? { ...o.poly, groupsOk: facts.cornerCount === o.poly.n, guided: { nodes: cand.round.nodes } } : undefined;
    // rounds worked into earlier rounds, petals and the other side of chains: the doily layer's own
    // v0.4-lite prediction (the motif's node model sees only the round below)
    const v03 = predictStep(facts, track, ctx.P, poly);
    const pred = multi && cand.doily ? multiPrediction(multi, ctx, cand, track, v03) : v03;
    // the checker should see the round's corners (guided detection, from the shape: header) —
    // except on a plain round of an alternate-round scheme, which has none by design
    const unseen = !!pred.guided && !pred.guided.found && !cand.plainRound;
    out.push({ cand, facts, pred, score: motifScore(pred, cand, info, fixed, o.prefer) + (unseen ? 3 : 0) });
  }
  return out.sort((a, b) => a.score - b.score);
}

/**
 * Score of a candidate (lower is better): within the flat tolerance flatness counts only a little
 * (0.3 at the edge of tolerance) so the usual stitches and the classic corner groups win; loose
 * loops and off-flat rounds are ranked after every flat one. Moving a parameter off its usual
 * value costs its `dcost`; the user's soft preferences cost 1 each.
 */
export function motifScore(pred: RoundPrediction, cand: Cand, info: (typeof LAYERS)[LayerKind], fixed: LayerParams, prefer?: LayerParams): number {
  let s: number;
  if (pred.cls === 'flat') s = (0.3 * Math.abs(pred.e)) / pred.tol + (pred.loose ? 5 : 0);
  else s = 10 + (pred.cls === 'cup' ? -pred.tol - pred.eMax : pred.eMin - pred.tol);
  let dev = 0;
  for (const d of info.params) {
    if (d.dflt === undefined || d.key in fixed || !(d.key in cand.params)) continue;
    if (String(cand.params[d.key]) === String(d.dflt)) continue;
    const steps = d.key === 'adj' ? Math.abs(Number(cand.params[d.key]) - Number(d.dflt)) : 1;
    dev += (d.dcost ?? 0.4) * steps;
  }
  let pref = 0;
  for (const [k, v] of Object.entries(prefer ?? {})) if (k in cand.params && String(cand.params[k]) !== String(v)) pref += 1;
  return s + cand.cost + dev + pref;
}

/**
 * A centre round of a rose / leaf layer: its verdict the way the doily designer predicts it (v0.4.1:
 * petals scallop, leaves are points, loops behind are worked into an earlier round), its radii the
 * v0.3 track (`v03`) — the polygon rule judges the rounds after it on that track.
 */
function multiPrediction(id: 'rose' | 'leaves', ctx: Ctx, cand: Cand, track: TrackState, v03: RoundPrediction): RoundPrediction {
  const d = cand.doily!;
  const dctx = { prev: sectorIface(ctx.prev, ctx.m), repeats: ctx.m, index: ctx.index, heights: ctx.heights, lacy: ctx.lacy, params: ctx.P, ...doilySteps(ctx) };
  const motif = MOTIFS[id];
  const pr = predictCandidate(motif, dctx as Parameters<typeof predictCandidate>[1], { params: cand.params, ops: d.ops, cost: cand.cost }, d.entries, { k: track.k, r: track.rPrev }, ctx.P);
  const tol = tolOf();
  const loose = pr.cls === 'flat' && Math.abs(pr.e) > tol && !motif.looseOk?.(ctx.step ?? 0, cand.params);
  return { ...v03, e: pr.e, eMin: pr.eMin, eMax: pr.eMax, cls: pr.cls, loose, tol, off: 0, next: { ...v03.next, off: v03.next.rPrev - pr.r } };
}

export type Step = { kind: LayerKind; params: LayerParams; prefer?: LayerParams; source: number; auto?: boolean; autoReason?: string; step?: number; span?: number };

/** A rose / leaf layer as its rounds (one step each). */
function stepsOf(step: Step): Step[] {
  const id = MULTI_ROUND[step.kind];
  if (!id) return [step];
  // leaves: their tips joined (the polygon works into those chains); a rose: no loops behind the last
  // tier, so the shaping round works into the petals' stitches (loops there are too few to square)
  const fixed = id === 'leaves' ? { join: 1, ...step.params } : { back: 0, ...step.params };
  const span = MOTIFS[id].span?.(fixed) ?? 1;
  return Array.from({ length: span }, (_, j) => ({ ...step, params: fixed, step: j, span }));
}

/** The rounds to make: the user's layers with the transitions they need. */
function expand(spec: MotifSpec, n: number, warnings: string[]): Step[] {
  const out: Step[] = [];
  const layers = spec.layers;
  let phase: 'centre' | 'poly' = 'centre';
  let hasCentre = false;
  layers.forEach((l, i) => {
    const info = LAYERS[l.kind];
    if (!info) { warnings.push(`Layer ${i + 1}: unknown kind "${l.kind}" — skipped.`); return; }
    // a crab-stitch round walks the round below backwards and closes the edge (notation 3.14)
    if (l.kind === 'edge-crab' && i < layers.length - 1) { warnings.push(`Layer ${i + 1} (${info.label}) can only be the last round — skipped.`); return; }
    const step: Step = { kind: l.kind, params: l.params ?? {}, source: i };
    if (n === 0) {
      if (!info.circle) { warnings.push(`Layer ${i + 1} (${info.label}) makes corners — a circle has none, so it was skipped.`); return; }
      out.push(...stepsOf(step));
      return;
    }
    if (!info.polygon) { warnings.push(`Layer ${i + 1} (${info.label}) is for circles only — skipped.`); return; }
    if (info.stage === 'centre') {
      if (phase === 'poly') { warnings.push(`Layer ${i + 1} (${info.label}) is a centre round: it cannot follow the corners (it would work round a circle) — skipped.`); return; }
      hasCentre = true;
      out.push(...stepsOf(step));
      return;
    }
    if (info.stage === 'shape') {
      if (phase === 'poly') { warnings.push(`Layer ${i + 1} (${info.label}): the motif already has its corners — skipped.`); return; }
      if (isRingStart(l.kind) && hasCentre) {
        out.push({ ...step, kind: 'shape-granny', params: {}, auto: true, autoReason: `${info.label} starts in the ring; after a centre the corners come from a shaping round` });
      } else if (!isRingStart(l.kind) && !hasCentre) {
        out.push({ kind: 'ring', params: { st: 'dc' }, source: i, auto: true, autoReason: 'the shaping round needs a centre to work into' });
        out.push(step);
      } else out.push(step);
      phase = 'poly';
      return;
    }
    // body / edge
    if (phase === 'centre') {
      if (!hasCentre) out.push({ kind: l.kind === 'granny' || l.kind === 'edge-granny' ? 'granny-start' : 'solid-start', params: {}, source: i, auto: true, autoReason: 'the corners start in the ring' });
      else out.push({ kind: 'shape-granny', params: {}, source: i, auto: true, autoReason: 'a shaping round turns the centre into corners' });
      phase = 'poly';
    }
    out.push(step);
  });
  if (!out.length) out.push(n ? { kind: 'granny-start', params: {}, source: -1, auto: true } : { kind: 'ring', params: {}, source: -1, auto: true });
  if (n && phase === 'centre') out.push({ kind: 'shape-granny', params: {}, source: -1, auto: true, autoReason: 'a polygon needs corners: a shaping round was added' });
  return out;
}

/** Incremental planner: rounds placed one by one on the list the round below left. */
export class Planner {
  rounds: PlannedRound[] = [];
  warnings: string[] = [];
  list: Tok[] = [];
  track: TrackState;
  polyFrom = -1;
  stage: Stage | undefined;
  readonly n: number;
  readonly m: number;
  readonly heights: Height[];
  readonly lacy: number;

  constructor(readonly spec: MotifSpec, readonly P: ParamSet) {
    this.n = SIDES_OF[spec.shape] ?? 0;
    let m = Math.round(spec.repeats ?? DEFAULT_REPEATS[spec.shape]);
    if (!(m >= 3 && m <= 24)) { this.warnings.push(`${m} repeats round the centre is outside 3–24; using ${DEFAULT_REPEATS[spec.shape]}.`); m = DEFAULT_REPEATS[spec.shape]; }
    if (this.n && m % this.n) {
      const ok = compatibleRepeats(this.n, m)[0];
      const fits = shapesForRepeats(m).filter((x) => x !== 'circle').map((x) => SIDES_OF[x as MotifShapeKind]);
      this.warnings.push(`A centre of ${m} repeats cannot be shared out evenly over ${this.n} sides (${m} repeats suit ${fits.length ? fits.join(', ') + ' sides' : 'no polygon'}); using ${ok} repeats.`);
      m = ok;
    }
    this.m = m;
    this.heights = spec.heights?.length ? spec.heights : ['sc', 'hdc', 'dc', 'tr'];
    this.lacy = spec.lacy ?? 0.5;
    this.track = startTrack(P, 0);
  }

  clone(): Planner {
    const c = Object.create(Planner.prototype) as Planner;
    Object.assign(c, this, { rounds: [...this.rounds], warnings: [...this.warnings] });
    return c;
  }

  /** Context and polygon mode for a round of `kind` on the current list. */
  context(kind: LayerKind, s?: Pick<Step, 'step' | 'span'>): { ctx: Ctx; poly?: { n: number; base?: boolean }; shaping: boolean } {
    const info = LAYERS[kind];
    const n = this.n;
    const isPolyRound = n > 0 && info.stage !== 'centre';
    const shaping = isPolyRound && this.polyFrom < 0 && this.list.length > 0 && !this.list.some((t) => t.corner);
    const prev = shaping ? assignCorners(this.list, this.m, n) : this.list;
    const firstPoly = isPolyRound && (this.polyFrom < 0 || this.polyFrom >= this.rounds.length);
    const ctx: Ctx = { prev, n: isPolyRound ? n : 0, m: this.m, P: this.P, heights: this.heights, lacy: this.lacy, index: this.rounds.length, prevStage: this.stage, firstPoly, ...(this.spec.gen ? { gen: this.spec.gen } : {}) };
    if (s?.span) Object.assign(ctx, { step: s.step ?? 0, span: s.span, history: this.history() });
    return { ctx, poly: isPolyRound ? { n, base: isSpaceStart(kind) || undefined } : undefined, shaping };
  }

  /** The rounds so far as the doily layers read them (multi-round layers work into earlier rounds). */
  history(): Hist[] {
    return this.rounds.map((r) => ({
      motif: (MULTI_ROUND[r.kind] ?? r.kind) as Hist['motif'], params: r.cand.params, ops: r.cand.doily?.ops ?? [], entries: r.cand.doily?.entries ?? [],
      reps: this.m, rho: r.pred.rho, r: r.pred.r, ...(r.step !== undefined ? { step: r.step } : {}),
    }));
  }

  /** All candidates of a step on the current list, scored. */
  candidates(s: Step): Scored[] {
    const { ctx, poly } = this.context(s.kind, s);
    return scoreLayer(s.kind, s.params, { ctx, track: this.track, poly, prefer: s.prefer ?? this.keepGroups(s.kind, ctx) });
  }

  /**
   * Generator 2 granny octagon (M10): a granny keeps its groups round after round — the same stitch
   * and group size as the granny round below, unless only a change lies flat (a soft preference).
   */
  private keepGroups(kind: LayerKind, ctx: Ctx): LayerParams | undefined {
    if (!grannyV2(ctx, kind)) return undefined;
    const below = this.rounds[this.rounds.length - 1];
    if (!below || !['granny', 'granny-start', 'edge-granny', 'shape-granny'].includes(below.kind)) return undefined;
    const p = below.params;
    const corner = below.kind === 'granny-start' ? p.ch : below.kind === 'shape-granny' ? undefined : p.corner;
    return { ...(p.size !== undefined ? { size: p.size } : {}), ...(p.st !== undefined ? { st: p.st } : {}), ...(corner !== undefined ? { corner } : {}) };
  }

  /** Place one round (its best candidate, or `pickIndex`-th); false when nothing fits. */
  place(s: Step, pickIndex = 0): boolean {
    const info = LAYERS[s.kind];
    const list2 = this.candidates(s);
    if (!list2.length) return false;
    const best = list2[Math.min(pickIndex, list2.length - 1)];
    const { ctx } = this.context(s.kind, s);
    const index = this.rounds.length;
    this.rounds.push({
      kind: s.kind, stage: info.stage, source: s.source, auto: s.auto, autoReason: s.autoReason, params: best.cand.params, cand: best.cand,
      prev: ctx.prev, facts: best.facts, pred: best.pred, before: index === 0 ? startTrack(this.P, best.cand.round.ring ?? 0) : this.track,
      poly: best.pred.shape === 'polygon', base: isSpaceStart(s.kind) && best.pred.shape === 'polygon', score: best.score,
      ...(s.span ? { step: s.step ?? 0, span: s.span } : {}),
    });
    if (isRingStart(s.kind)) this.polyFrom = index + 1;
    else if (ctx.n > 0 && this.polyFrom < 0) this.polyFrom = index;
    this.list = best.cand.round.next;
    this.track = best.pred.next;
    if (s.span && (s.step ?? 0) === s.span - 1) this.retrack();
    this.stage = info.stage;
    return true;
  }

  /**
   * After the last round of a rose / leaf layer: the v0.3 radii the checker's polygon rule will use
   * from the compiled rounds (the node model cannot follow stitches worked into earlier rounds or
   * along the other side of a chain), keeping the v0.4.1 radius the next circle round is judged on.
   */
  retrack() {
    const text = `params: ${this.P.id}\n` + this.rounds.map((r, i) => roundText(r, i, i === this.rounds.length - 1, this.rounds)).join('\n') + '\n';
    const g = compilePattern(text).pattern?.graph;
    const f = g ? analyzeFlatness(g, this.P).rounds[this.rounds.length - 1] : undefined;
    if (!f || !(f.r > 0)) return;
    const r04 = this.track.rPrev - (this.track.off ?? 0);
    this.track = { ...this.track, rPrev: f.r, rhoPrev: f.rho, cPrev: f.c, off: f.r - r04 };
  }

  /** Place a step with the transitions a centre layer needs (ring, loops, a straightening round). */
  add(s: Step): boolean {
    const info = LAYERS[s.kind];
    if (info.stage === 'centre' || this.n === 0) {
      if (!this.list.length) {
        if (!centreFits(s.kind, [], this.m)) this.place({ kind: 'ring', params: {}, source: s.source, auto: true, autoReason: `${info.label} needs stitches to work into` });
      } else if (!centreFits(s.kind, this.list, this.m)) {
        const tr: LayerKind = sectorIface(this.list, this.m).kind === 'solid' ? 'loops' : 'band';
        if (s.kind !== tr && centreFits(tr, this.list, this.m)) this.place({ kind: tr, params: {}, source: s.source, auto: true, autoReason: `${info.label} needs ${tr === 'loops' ? 'chain spaces' : 'stitches'} to work into` });
      }
    }
    if (this.place(s)) return true;
    // generator 2 (M5): turned ridges need stitches below — after lace, mesh or other spaces a solid
    // sc round covers the spaces first, instead of the layer being skipped
    if ((this.spec.gen ?? 1) >= 2 && s.kind === 'turned' && this.n > 0 && this.list.some((t) => t.kind === 'sp' && !t.corner)) {
      const saved = this.clone();
      if (this.place({ kind: 'solid', params: { st: 'sc' }, source: s.source, auto: true, autoReason: 'turned ridges are worked into stitches: a solid sc round covers the spaces below first' }) && this.place(s)) return true;
      Object.assign(this, saved);
    }
    this.warnings.push(`${info.label}: no way to work it on the round below with these settings — skipped.`);
    return false;
  }

  /**
   * The polygon the checker will see. The motif declares its shape (`shape:` / `shape-from:`), so
   * the checker finds the corners in guided mode from the planned first polygon round: it needs
   * them in at least half the polygon rounds. Otherwise it falls back to the unguided detector
   * (mirrored by detectMirror) and the predictions are made again with that.
   */
  finalize(): MotifPlan {
    const n = this.n;
    let polyFrom = this.polyFrom;
    const warnings = [...this.warnings];
    const polyRounds = this.rounds.filter((r, i) => r.poly && i >= polyFrom && !(r.base && i === 0));
    const seen = polyRounds.filter((r) => r.pred.guided?.found).length;
    if (n > 0 && polyFrom >= 0 && polyRounds.length && plannerAccepts(this.spec.gen ?? 1, seen, polyRounds.length)) return { rounds: this.rounds, warnings, n, m: this.m, polyFrom, guided: true };
    if (n > 0) {
      const det = detectMirror(this.rounds.map((r) => r.facts));
      if (!det) {
        warnings.push(this.rounds.length < 3
          ? `With ${this.rounds.length} round${this.rounds.length === 1 ? '' : 's'} the flatness check cannot recognise the ${SHAPE_WORD[this.spec.shape]} (it needs two cornered rounds with sides), so it judges the motif as a circle — add a round.`
          : `The flatness check does not recognise this as a ${SHAPE_WORD[this.spec.shape]} (it needs the corners in the last round and two cornered rounds with sides), so it judges it as a circle.`);
        repredict(this.rounds, this.P, -1, n);
        polyFrom = -1;
      } else if (det.n !== n) {
        warnings.push(`The corner detector reads ${det.n} corners, not ${n}.`);
      } else {
        repredict(this.rounds, this.P, det.from, n);
        polyFrom = det.from;
      }
    }
    return { rounds: this.rounds, warnings, n, m: this.m, polyFrom, guided: false };
  }
}

/**
 * When the planner declares the shape (issue M12). Generators 1 and 2 keep the checker's threshold of
 * v0.4.3 — the corners found in at least a third of the polygon rounds — as a copy of their own, so
 * their texts stay the same whatever the checker's `guidedAccepts` becomes. Generator 3 asks for half:
 * its designs are made to carry their corners in at least half of their polygon rounds (the random
 * sampler of version 6 draws again otherwise), so the checker can raise its threshold to half.
 */
export function plannerAccepts(gen: number, found: number, span: number): boolean {
  return found >= 1 && (gen >= 3 ? 2 * found >= span : 3 * found >= span);
}

/**
 * The checker's declared-shape threshold for a generator version (spec/flatness.md "Acceptance",
 * issue M12): a third up to generator 2 (their old seeds have corners in as few as a third of their
 * polygon rounds), half from generator 3 (what `plannerAccepts` plans for). Pass it to
 * `analyzeFlatness(…, { corners })` / `detectPolygon(…, { corners })` when judging a design's text.
 */
export function cornerShareOf(gen: number): CornerShare {
  return gen >= 3 ? 'half' : 'third';
}

/** Plan every round (no compile). `steps` replaces the expanded layer list (target solving). */
export function planMotif(spec: MotifSpec, P: ParamSet, opts: { steps?: Step[] } = {}): MotifPlan {
  const plan = planMotifOnce(spec, P, opts);
  const repaired = (spec.gen ?? 1) >= 2 && plan.n === 8 && !opts.steps ? repairOctagon(spec, P, plan) : plan;
  if ((spec.gen ?? 1) < 3 || opts.steps) return repaired;
  // the lookahead's choice is remembered (the same spec is planned again by the sampler, the design
  // and its checks); a remembered choice is planned once more, so the plan comes out the same
  const key = `${JSON.stringify(P)}|${JSON.stringify(spec)}`;
  const known = LOOKAHEAD_MEMO.get(key);
  if (known !== undefined) return known ? lookaheadPlan(spec, P, structuredClone(known)) : repaired;
  const res = lookahead(spec, P, repaired);
  if (LOOKAHEAD_MEMO.size >= 512) LOOKAHEAD_MEMO.delete(LOOKAHEAD_MEMO.keys().next().value!);
  LOOKAHEAD_MEMO.set(key, res.steps ? structuredClone(res.steps) : null);
  return res.plan;
}

const LOOKAHEAD_MEMO = new Map<string, Step[] | null>();

/** A plan with the lookahead's pinned steps; the warnings of the expanded layer list kept. */
function lookaheadPlan(spec: MotifSpec, P: ParamSet, steps: Step[]): MotifPlan {
  const pl0 = new Planner(spec, P);
  expand(spec, pl0.n, pl0.warnings);
  const q = planMotifOnce(spec, P, { steps });
  q.warnings = [...pl0.warnings.filter((w) => !q.warnings.includes(w)), ...q.warnings];
  return q;
}

/**
 * Generator 3 (issue M14): planner lookahead. The planner chooses round by round, so a round can
 * leave the next nothing that lies flat (a moss round on a 16-dc octagon start, a shell edge after
 * a loose puff round). When rounds of the plan do not lie flat, each round from the last of them back
 * to two rounds before the first (the bad rounds themselves included) is planned again with each of
 * its other parameter choices (up to LOOKAHEAD_ALTS, in the planner's own order) pinned, the rest
 * planned as usual. A choice is planned in full only when the rounds up to the one after it then have
 * fewer rounds off than the plan has there (none when it has none); at most LOOKAHEAD_TRIES choices are tried and LOOKAHEAD_PLANS
 * full plans made. The first
 * plan that lies flat, else the best (fewest rounds off, then score), is kept. Every layer must
 * still be worked.
 */
const LOOKAHEAD_ALTS = 5;
const LOOKAHEAD_PLANS = 6;
/** at most this many choices are tried at all (the cheap check included), so a plan nothing mends costs little */
const LOOKAHEAD_TRIES = 6;
function lookahead(spec: MotifSpec, P: ParamSet, plan: MotifPlan): { plan: MotifPlan; steps?: Step[] } {
  if (planOk(plan)) return { plan };
  const off = (r: PlannedRound) => r.pred.cls !== 'flat' || r.pred.loose;
  const offOf = (rs: PlannedRound[]) => rs.filter(off).length;
  const rank = (q: MotifPlan) => (planOk(q) ? 0 : 1000 + 10 * offOf(q.rounds)) + q.rounds.reduce((a, r) => a + r.score, 0);
  const sources = (q: MotifPlan) => [...new Set(q.rounds.filter((x) => !x.auto).map((x) => x.source))].join(',');
  const pl0 = new Planner(spec, P);
  const steps0 = expand(spec, pl0.n, pl0.warnings);
  const offs = plan.rounds.map((r, i) => (off(r) ? i : -1)).filter((i) => i >= 0);
  let best = plan, bestRank = rank(plan), full = 0, tries = 0, bestSteps: Step[] | undefined;
  for (let j = offs[offs.length - 1]; j >= Math.max(0, offs[0] - 2) && !planOk(best) && full < LOOKAHEAD_PLANS && tries < LOOKAHEAD_TRIES; j--) {
    const r = plan.rounds[j];
    if (r.auto || r.span || r.source < 0) continue;
    const si = steps0.findIndex((s) => s.source === r.source);
    if (si < 0) continue;
    // the planner as it stood before round j: its candidates there, in its own order
    const pl = new Planner(spec, P);
    let k = 0;
    while (k < si && pl.rounds.length < j) pl.add(steps0[k++]);
    if (k !== si || pl.rounds.length !== j) continue;
    const seen = new Set([JSON.stringify(r.params)]);
    const alts = pl.candidates(steps0[si]).map((c) => c.cand.params).filter((q) => { const key = JSON.stringify(q); if (seen.has(key)) return false; seen.add(key); return true; }).slice(0, LOOKAHEAD_ALTS);
    const upto = Math.min(plan.rounds.length - 1, j + 1);
    for (const params of alts) {
      if (full >= LOOKAHEAD_PLANS || tries >= LOOKAHEAD_TRIES) break;
      tries++;
      const steps = steps0.map((s, x) => (x === si ? { ...s, params: { ...params } } : s));
      // cheap first: up to the round after this one, fewer rounds off than the plan has there (none,
      // when the plan has none there)
      const pre = new Planner(spec, P);
      for (let x = 0; x < steps.length && pre.rounds.length <= upto; x++) pre.add(steps[x]);
      const was = offOf(plan.rounds.slice(0, upto + 1));
      if (pre.rounds.length <= upto || offOf(pre.rounds.slice(0, upto + 1)) > (was ? was - 1 : 0)) continue;
      full++;
      const q = lookaheadPlan(spec, P, structuredClone(steps));
      if (sources(q) !== sources(plan)) continue;
      const rk = rank(q);
      if (rk < bestRank) { best = q; bestRank = rk; bestSteps = steps; }
      if (planOk(best)) break;
    }
  }
  return { plan: best, steps: bestSteps };
}

const planOk = (plan: MotifPlan) => plan.rounds.every((r) => r.pred.cls === 'flat' && !r.pred.loose);
const planScore = (plan: MotifPlan) => plan.rounds.reduce((a, r) => a + r.score, 0) + (planOk(plan) ? 0 : 100);

/**
 * Generator 2, octagons: the planner chooses round by round, so a corner round or a plain round can
 * leave the next round nothing that lies flat (a shell or loop edge after a plain round, issue M11).
 * When a round does not lie flat, the up to three rounds before it are tried the other way — a
 * corner round as a plain round, a plain round with corners — one at a time, and the plan with the
 * best score that still works every layer is kept.
 */
function repairOctagon(spec: MotifSpec, P: ParamSet, plan: MotifPlan): MotifPlan {
  if (planOk(plan)) return plan;
  const bad = plan.rounds.findIndex((r) => r.pred.cls !== 'flat' || r.pred.loose);
  const pl0 = new Planner(spec, P);
  const steps0 = expand(spec, pl0.n, pl0.warnings);
  let best = plan, bestScore = planScore(plan);
  for (let j = bad - 1; j >= Math.max(1, bad - 3); j--) {
    const r = plan.rounds[j];
    if (r.auto || r.span || r.source < 0) continue;
    const si = steps0.findIndex((s) => s.source === r.source);
    if (si < 0 || 'corners' in steps0[si].params) continue;
    const plain = r.params.corners === 'plain' || r.params.corners === 'split';
    const steps = steps0.map((s, k) => (k === si ? { ...s, params: { ...s.params, corners: plain ? 'every' : 'plain' } } : s));
    const p = planMotifOnce(spec, P, { steps });
    // the layers the expansion skipped are said again (a plan from given steps does not expand)
    p.warnings = [...pl0.warnings.filter((w) => !p.warnings.includes(w)), ...p.warnings];
    // every layer still worked (a pinned corner a layer cannot take skips it: no repair)
    const sources = (q: MotifPlan) => [...new Set(q.rounds.filter((x) => !x.auto).map((x) => x.source))].join(',');
    if (sources(p) !== sources(plan)) continue;
    const sc = planScore(p);
    if (sc < bestScore) { best = p; bestScore = sc; }
  }
  return best;
}

function planMotifOnce(spec: MotifSpec, P: ParamSet, opts: { steps?: Step[] } = {}): MotifPlan {
  const pl0 = new Planner(spec, P);
  const steps0 = opts.steps ?? expand(spec, pl0.n, pl0.warnings);
  // generator 2 granny octagon (M10): the group size is chosen for the whole motif — a granny start
  // of 3-dc and of 2-dc groups are both planned and the one whose granny rounds keep their groups
  // (fewest broken preferences, then the better score) is kept
  const first = steps0[0];
  if ((spec.gen ?? 1) >= 2 && pl0.n === 8 && first?.kind === 'granny-start' && !('size' in first.params) && steps0.some((s) => s.kind === 'granny' || s.kind === 'edge-granny')) {
    const plans = [3, 2].map((size) => {
      const steps = [{ ...first, params: { ...first.params }, prefer: { size } }, ...steps0.slice(1)];
      const pl = new Planner(spec, P);
      pl.warnings = [...pl0.warnings];
      const plan = planSteps(steps, pl);
      const score = plan.rounds.reduce((a, r) => a + r.score, 0);
      const flat = plan.rounds.every((r) => r.pred.cls === 'flat' && !r.pred.loose);
      return { plan, score: score + (flat ? 0 : 100) };
    });
    return plans.reduce((a, b) => (b.score < a.score ? b : a)).plan;
  }
  return planSteps(steps0, pl0);
}

function planSteps(steps: Step[], pl: Planner): MotifPlan {
  // a rose / leaf layer that cannot start here is left out whole (its later rounds work into its first)
  let dropped = -2;
  for (const s of steps) {
    if (s.span && s.source === dropped) continue;
    if (!pl.add(s) && s.span) dropped = s.source;
  }
  return pl.finalize();
}

/** Predictions again with the polygon starting at `from` (−1: every round a circle). */
function repredict(rounds: PlannedRound[], P: ParamSet, from: number, n: number) {
  let track = startTrack(P, rounds[0]?.cand.round.ring ?? 0);
  rounds.forEach((r0, i) => {
    const r = { ...r0 };
    rounds[i] = r;
    const base = from === 1 && i === 0 && isSpaceStart(r.kind);
    const poly = from >= 0 && (i >= from || base) ? { n, base, groupsOk: r.facts.cornerCount === n } : undefined;
    r.before = track;
    // a rose / leaf round keeps its own (doily) circle prediction
    if (r.span && !poly && r0.pred.shape === 'circle') { track = r.pred.next; return; }
    r.pred = predictStep(r.facts, track, P, poly);
    r.poly = r.pred.shape === 'polygon';
    track = r.pred.next;
  });
}

/* ------------------------------------------------------------------ text */

const roundWord = (n: number) => `Rnd ${n}`;

function roundText(r: PlannedRound, i: number, last: boolean, planned: PlannedRound[]): string {
  if (r.cand.doily) {
    const d = r.cand.doily;
    const prevEntries = i > 0 ? sectorIface(planned[i - 1].cand.round.next, d.repeats).entries : [];
    const prevLead = prevEntries.length && prevEntries.some((e) => e.kind === 'sp') ? spaceSlots(prevEntries).leading : 0;
    const body = writeRound({ sector: d.ops, repeats: d.repeats, terms: 'US', prevLead, ring: i === 0 ? { chains: d.ringChains ?? 0 } : undefined, fastenOff: last });
    const count = countAnnotation(d.entries, d.repeats, 'US', picotCount(d.ops));
    return `${roundWord(i + 1)}: ${body}. ${count}`;
  }
  const er = r.cand.round;
  return `${roundWord(i + 1)}: ${er.text}${last ? ', fasten off' : ''}. ${er.count}`;
}

/* ------------------------------------------------------------------ edge */

/** Stitches per side of the last round, from the compiled graph (corners from the last round's corner groups). */
export function edgeFromGraph(graph: Graph, n: number, corners?: number[][]): { perSide: number[]; cornerKind: MotifEdge['cornerKind']; cornerChains?: number; stitch: string } | null {
  const r = graph.rounds.length - 1;
  const R = graph.rounds[r];
  if (!R) return null;
  const targets = targetsOfRound(graph, r);
  const isSt = (e: (typeof targets)[number]) => e.kind === 'stitch';
  if (!n) {
    const sts = targets.filter(isSt).map((e) => graph.nodes[(e as { node: number }).node]);
    return { perSide: [sts.length], cornerKind: 'none', stitch: dominant(sts.map((x) => x.countsAs ?? x.type)) };
  }
  if (!corners || corners.length !== n) return null;
  // the corner entry of each group: its chain space, else its middle stitch
  const cornerAt: number[] = [];
  let kind: MotifEdge['cornerKind'] = 'stitch';
  let chains: number | undefined;
  for (const g of corners) {
    const lo = g[0], hi = g[g.length - 1];
    const spIdx = targets.findIndex((e) => e.kind === 'space' && graph.spaces[e.space].chains.length && graph.spaces[e.space].chains[0] > lo && graph.spaces[e.space].chains[graph.spaces[e.space].chains.length - 1] < hi);
    if (spIdx >= 0) { cornerAt.push(spIdx); kind = 'ch-sp'; chains = graph.spaces[(targets[spIdx] as { space: number }).space].chains.length; continue; }
    const mid = g[Math.floor(g.length / 2)];
    cornerAt.push(targets.findIndex((e) => e.kind === 'stitch' && e.node === mid));
  }
  if (cornerAt.some((x) => x < 0)) return null;
  cornerAt.sort((a, b) => a - b);
  const perSide: number[] = [];
  const sideSts: string[] = [];
  for (let j = 0; j < n; j++) {
    const a = cornerAt[j], b = j + 1 < n ? cornerAt[j + 1] : cornerAt[0] + targets.length;
    let c = 0;
    for (let x = a + 1; x < b; x++) {
      const e = targets[x % targets.length];
      if (isSt(e)) { c++; const nd = graph.nodes[(e as { node: number }).node]; sideSts.push(nd.countsAs ?? nd.type); }
    }
    perSide.push(c);
  }
  return { perSide, cornerKind: kind, cornerChains: chains, stitch: dominant(sideSts) };
}

const dominant = (xs: string[]) => {
  const t = new Map<string, number>();
  for (const x of xs) t.set(x, (t.get(x) ?? 0) + 1);
  return [...t.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? 'sc';
};

/** Stitches per side from the planner's own list (no compile). */
export function edgeFromList(list: Tok[], n: number): number[] {
  if (!n) return [list.filter((t) => t.kind === 'st').length];
  const sd = sidesOf(list);
  if (!sd) return [];
  return sd.sides.map((ix) => ix.filter((i) => list[i].kind === 'st').length);
}

/* ------------------------------------------------------------------ the design */

export interface DesignExtras {
  plan: MotifPlan;
  flatness?: FlatnessReport;
  symmetry?: { order: number; group: string };
  diagnostics: { severity: string; code: string; message: string }[];
  /** per side counts of the last round (compiled graph) */
  perSide: number[];
}

export type DesignResult = MotifDesign & { extras: DesignExtras };

const fmtCm = (mm: number) => (mm / 10).toFixed(1);

export function defaultMotifTitle(spec: MotifSpec, plan?: MotifPlan): string {
  const kinds = new Set(spec.layers.map((l) => l.kind));
  const word = SHAPE_WORD[spec.shape];
  const Cap = (s: string) => s[0].toUpperCase() + s.slice(1);
  if (spec.shape === 'circle') return kinds.has('petals') || kinds.has('flower') ? 'Flower circle motif' : 'Circle motif';
  const lead = kinds.has('starburst') ? 'Sunburst' : kinds.has('flower') || kinds.has('petals') ? 'Flower' : kinds.has('popcorns') ? 'Popcorn' : kinds.has('lace') || kinds.has('vstitch') || kinds.has('loops') ? 'Lacy'
    : [...kinds].every((k) => k === 'granny' || k === 'granny-start' || k === 'edge-granny') ? 'Granny' : kinds.has('solid') || kinds.has('ridge') ? 'Solid' : kinds.has('granny') ? 'Granny' : 'Textured';
  void plan;
  return `${lead} ${word}`.replace(/^(\w)/, (c) => c.toUpperCase()).replace(Cap(word), word);
}

/**
 * The motif: notation, compiled pattern, edge, bands, colours, yarn, checks. `opts.steps`
 * replaces the expanded layer list (used by the target solver).
 */
export function designMotif(spec: MotifSpec, params: ParamSet, opts: { steps?: Step[]; skipTarget?: boolean } = {}): DesignResult & { target?: TargetResult } {
  const build = (): DesignResult & { target?: TargetResult } => {
    if (!opts.skipTarget && spec.target && (spec.target.stitchesPerSide || spec.target.sideMm || spec.target.acrossMm)) {
      return solveTarget(spec, params);
    }
    const plan = planMotif(spec, params, { steps: opts.steps });
    return finishDesign(spec, params, plan);
  };
  const first = build();
  if (!first.extras.diagnostics.length || TRAVEL_RETRY.on) return first;
  // the text did not compile cleanly: a second pass with the travel retry (a round that started one
  // space early leaves entries unworked; buildPolyRound slip-stitches over every entry instead). Kept
  // only when it compiles with fewer problems, so a design that compiled cleanly never changes.
  TRAVEL_RETRY.on = true;
  let second: (DesignResult & { target?: TargetResult }) | undefined;
  try { second = build(); } finally { TRAVEL_RETRY.on = false; }
  return second && second.extras.diagnostics.length < first.extras.diagnostics.length ? second : first;
}

function finishDesign(spec: MotifSpec, params: ParamSet, plan: MotifPlan, extraWarnings: string[] = []): DesignResult {
  const P = params;
  const n = plan.n;
  const warnings = [...plan.warnings, ...extraWarnings];
  const palette: MotifColor[] = spec.palette?.length ? spec.palette : DEFAULT_PALETTE;
  const stages = plan.rounds.map((r) => r.stage);
  const planned = planColors(spec.colorPlan, stages, palette);
  const colorOf = plan.rounds.map((r, i) => {
    const own = r.source >= 0 && !r.auto ? spec.layers[r.source]?.color : undefined;
    return own && palette.some((c) => c.key === own) ? own : planned[i];
  });
  const title = spec.title?.trim() || defaultMotifTitle(spec, plan);
  const used = new Set(colorOf);

  // ---- text
  const roundLines = plan.rounds.map((r, i) => roundText(r, i, i === plan.rounds.length - 1, plan.rounds));
  const lines: string[] = [];
  lines.push('# Generated by the motif designer. Edit freely: it is ordinary notation.');
  lines.push(`title: ${title}`, 'terms: US', `yarn: ${P.yarn_weight}`, `hook: ${hookLabel(P.hook_mm)}`);
  if (paramSetById(P.id)) lines.push(`params: ${P.id}`);
  lines.push(`source: generated by the motif designer (${spec.seed !== undefined ? `seed ${spec.seed}` : 'guided'}, ${SHAPE_WORD[spec.shape]}, ${plan.m}-fold centre)`);
  lines.push('license: CC0-1.0');
  const ch = colorsHeader(palette.map((c) => ({ ...c })), used);
  if (ch && used.size > 1) lines.push(`colors: ${ch}`);
  // the declared outline (notation.md 3.11): the checker then finds the corners in guided mode
  if (n > 0 && plan.guided) {
    lines.push(`shape: ${SHAPE_WORD[spec.shape]}`);
    if (plan.polyFrom >= 1) lines.push(`shape-from: Rnd ${plan.polyFrom + 1}`);
  } else if (n === 0) lines.push('shape: circle');
  lines.push(`notes: ${notesFor(spec, plan)}`);
  lines.push('');
  // colour changes are part of the graph (notation.md 3.10): "Rnd 3 (B):" where a colour starts
  const multi = used.size > 1;
  const starts = new Set(multi ? colorRuns(colorOf).map((r) => r.from) : []);
  const written = roundLines.map((l, i) => (starts.has(i) ? l.replace(/^Rnd (\d+):/, `Rnd $1 (${colorOf[i]}):`) : l));
  lines.push(...written);
  // notation 2 (notation.md 3.3): the same graph, `next st` after a join read as a crocheter reads it
  const v2 = generatedNotation2(lines.join('\n') + '\n');
  let text = v2.text;
  for (let i = 0; i < written.length; i++) written[i] = v2.line(written[i]);

  // ---- compile and check
  const compiled = compilePattern(text);
  const diagnostics = compiled.diagnostics.filter((d) => d.severity !== 'info').map((d) => ({ severity: d.severity, code: d.code, message: d.message }));
  for (const d of diagnostics) warnings.push(`Compiler ${d.severity}: ${d.message}`);
  const pattern = compiled.pattern;
  // the declared-shape threshold of the generator (issue M12): half from generator 3 on
  const flatness = pattern ? analyzeFlatness(pattern.graph, P, { corners: cornerShareOf(spec.gen ?? 1) }) : undefined;
  let symmetry: DesignExtras['symmetry'];
  if (pattern) {
    try { const s = analyzeSymmetry(pattern.graph); symmetry = { order: s.order, group: s.group }; } catch { symmetry = undefined; }
  }
  // flat: every round by the real check (polygon rule where it recognises the polygon)
  const flat = !!flatness && flatness.rounds.every((r) => r.class === 'flat' || r.class === 'n/a');
  if (flatness) for (const r of flatness.rounds) if (r.class === 'cup' || r.class === 'ruffle') warnings.push(r.message);
  if (symmetry && n && symmetry.order % n !== 0) warnings.push(`Symmetry check: the motif reads ${symmetry.group}, not ${n}-fold.`);

  // ---- edge
  const last = plan.rounds[plan.rounds.length - 1];
  let perSide = edgeFromList(last?.cand.round.next ?? [], n);
  let cornerKind: MotifEdge['cornerKind'] = n ? 'stitch' : 'none';
  let cornerChains: number | undefined;
  let edgeStitch = last?.cand.sideStitch ?? 'sc';
  if (pattern) {
    const groups = flatness?.polygon?.groups.get(pattern.graph.rounds.length - 1);
    const g = edgeFromGraph(pattern.graph, n, groups ?? (n ? cornerGroupsFromPlan(pattern.graph, last, n) : undefined));
    if (g) { perSide = g.perSide; cornerKind = g.cornerKind; cornerChains = g.cornerChains; edgeStitch = g.stitch; }
  }
  if (n && perSide.length && new Set(perSide).size > 1) warnings.push(`The sides of the last round have different stitch counts (${perSide.join(', ')}).`);
  const fl = flatness?.rounds[flatness.rounds.length - 1];
  const lastPred = last?.pred;
  let apothem = fl?.polygon?.apothem ?? lastPred?.apothem ?? lastPred?.rho ?? 0;
  const course = fl?.c ?? lastPred?.c ?? 0;
  let sideMm: number, circumradiusMm: number;
  if (n) {
    sideMm = course / n;
    if (!fl?.polygon) apothem = sideMm / (2 * Math.tan(Math.PI / n));
    circumradiusMm = apothem / Math.cos(Math.PI / n);
  } else {
    apothem = fl?.rho ?? lastPred?.rho ?? 0;
    sideMm = course;
    circumradiusMm = apothem;
  }
  const edge: MotifEdge = {
    sides: n, stitchesPerSide: perSide[0] ?? 0, cornerKind, ...(cornerChains ? { cornerChains } : {}), stitch: edgeStitch,
    sideMm, apothemMm: apothem, circumradiusMm,
  };
  if (last) {
    const nx = last.cand.round.next;
    const sideSpaces = nx.filter((t) => t.kind === 'sp' && !t.corner).length;
    edge.hasChainSpaces = sideSpaces > 0;
    edge.spacesPerSide = n ? Math.round(sideSpaces / n) : sideSpaces;
  }
  edge.lastRoundText = written[written.length - 1];

  // ---- bands
  const bands: MotifBand[] = [];
  let rIn = 0;
  plan.rounds.forEach((r, i) => {
    const f = flatness?.rounds[i];
    const outer = r.poly ? (f?.polygon?.apothem ?? r.pred.apothem ?? r.pred.rho) : (f?.rho ?? r.pred.rho);
    const rOut = Math.max(rIn + 0.5, outer);
    bands.push({ round: i, label: `Rnd ${i + 1}`, colorKey: colorOf[i], kind: r.kind, stitches: pattern?.graph.rounds[i]?.stitchCount ?? r.cand.round.stitches, rInner: rIn, rOuter: rOut, outline: r.poly || (n > 0 && i >= plan.polyFrom && plan.polyFrom >= 0) ? 'polygon' : 'circle', texture: LAYERS[r.kind].texture });
    rIn = rOut;
  });

  // ---- yarn
  const colors = palette.filter((c) => used.has(c.key));
  let yarnByColor: Record<string, number> = {};
  if (pattern) {
    // per colour from the graph's colour changes (one colour: all of it in that colour)
    const est = estimateYarn(pattern, P, multi ? {} : { colorOfRound: () => colorOf[0] });
    yarnByColor = Object.fromEntries(Object.entries(est.byColor ?? {}).map(([k, a]) => [k, a.meters]));
  }
  const stitches = pattern ? pattern.graph.nodes.filter((x) => x.type !== 'slst').length : 0;

  // ---- per-round info
  const roundsInfo: MotifRoundInfo[] = plan.rounds.map((r, i) => {
    const f = flatness?.rounds[i];
    return {
      index: i, kind: r.kind, stage: r.stage, source: r.source, auto: r.auto || undefined, autoReason: r.autoReason,
      params: r.params, colorKey: colorOf[i], text: written[i],
      class: f ? f.class : r.pred.cls, e: f?.e ?? r.pred.e, loose: f ? f.slackOnly : r.pred.loose, message: f?.message ?? '',
      shape: f?.shape === 'polygon' ? 'polygon' : 'circle', stitches: pattern?.graph.rounds[i]?.stitchCount ?? r.cand.round.stitches,
      acrossMm: 2 * bands[i].rOuter, perSide: edgeFromList(r.cand.round.next, r.stage === 'centre' && n ? 0 : n),
    };
  });

  if (spec.terms === 'UK') text = toUK(text);
  if (last && (last.kind === 'edge-picot' || last.kind === 'edge-shell')) {
    warnings.push(`${LAYERS[last.kind].label}: a decorative edge — motifs are hard to join stitch for stitch along it; join them before the edging round, or use a plain edge.`);
  }
  const design: DesignResult = {
    title, shape: spec.shape, text, pattern, edge, bands, colors, yarnByColor, stitches, flat, warnings: [...new Set(warnings)],
    paramsId: P.id, spec, seed: spec.seed, rounds: roundsInfo, part: 'whole',
    extras: { plan, flatness, symmetry, diagnostics, perSide },
  };
  return design;
}

/** Corner groups of the last round from the plan (when the detector did not see the polygon). */
function cornerGroupsFromPlan(graph: Graph, last: PlannedRound | undefined, n: number): number[][] | undefined {
  if (!last) return undefined;
  const R = graph.rounds[graph.rounds.length - 1];
  const groups = new Map<number, number[]>();
  // engine nodes and graph nodes of the round are in the same order apart from the join and travel
  const gNodes = graph.nodes.slice(R.first, R.last + 1).filter((x) => x.type !== 'slst');
  const eNodes = last.cand.round.nodes.filter((x) => x.kind !== 'slst');
  if (gNodes.length !== eNodes.length) return undefined;
  eNodes.forEach((e, i) => { if (e.group !== undefined && (e.kind === 'st' || e.countsAs)) { const l = groups.get(e.group) ?? []; l.push(gNodes[i].id); groups.set(e.group, l); } });
  const out = [...groups.values()];
  return out.length === n ? out : undefined;
}

function notesFor(spec: MotifSpec, plan: MotifPlan): string {
  const word = SHAPE_WORD[spec.shape];
  const names = plan.rounds.map((r) => LAYERS[r.kind].label.toLowerCase());
  return `A ${word} motif worked in the round from the centre: ${names.join(', ')}.`;
}

/* ------------------------------------------------------------------ targets */

export interface TargetResult {
  /** stitches per side reached, and whether it is the one asked for */
  stitchesPerSide: number;
  exact: boolean;
  sideMm: number;
  acrossMm: number;
  rounds: number;
  message: string;
}

/** Across flat-to-flat (circle: diameter) of a design, mm. */
export const acrossOf = (d: MotifDesign) => 2 * d.edge.apothemMm;

/**
 * Solve the outer rounds for a target: extra (or fewer) body rounds and the edge round's numbers
 * (stitch height, corner group, stitches per chain, ±stitches per side), then pick the option
 * closest to the target — exact stitches per side first, then side length / across, then flatness.
 */
export function solveTarget(spec: MotifSpec, P: ParamSet): DesignResult & { target: TargetResult } {
  const t = spec.target ?? {};
  const n = SIDES_OF[spec.shape] ?? 0;
  const root = new Planner({ ...spec, target: undefined }, P);
  const base = expand(spec, n, root.warnings);
  // the edge: the user's last layer if it is an edge, else a plain edge added for the target
  const lastStep = base[base.length - 1];
  const hasEdge = LAYERS[lastStep.kind].stage === 'edge';
  const body = hasEdge ? base.slice(0, -1) : base;
  const edgeStep: Step = hasEdge ? lastStep : { kind: 'edge', params: {}, source: -1, auto: true, autoReason: 'added to reach the size' };
  // body rounds that may be repeated or left out: the outer body layers (not the centre / shaping)
  // (never part of a rose / leaf layer: its rounds belong together)
  const bodyIdx = body.map((s, i) => (!s.span && (LAYERS[s.kind].stage === 'body' || (n === 0 && i > 0)) ? i : -1)).filter((i) => i >= 0);
  const repeatStep: Step = bodyIdx.length ? { ...body[bodyIdx[bodyIdx.length - 1]], source: -1, auto: true, autoReason: 'repeated to reach the size' } : { kind: n ? 'solid' : 'band', params: {}, source: -1, auto: true, autoReason: 'added to reach the size' };
  const locked = (i: number) => body[i].source >= 0 && !!spec.layers[body[i].source]?.locked;
  const wantSide = t.sideMm ?? (t.acrossMm && n ? t.acrossMm * Math.tan(Math.PI / n) : undefined);
  const wantAcross = t.acrossMm;
  const sps = t.stitchesPerSide;

  type Opt = { pl: Planner; spsOk: boolean; miss: number; flat: boolean; extra: number };
  const opts: Opt[] = [];
  const tryEdges = (pl: Planner, extra: number) => {
    for (const v of edgeVariants(edgeStep, n, sps)) {
      const c = pl.clone();
      if (!c.place(v)) continue;
      const lastR = c.rounds[c.rounds.length - 1];
      const per = edgeFromList(lastR.cand.round.next, n);
      const s0 = per[0] ?? 0;
      const sideMm = n ? lastR.pred.c / n : lastR.pred.c;
      const across = 2 * (lastR.pred.apothem ?? lastR.pred.rho);
      const spsOk = sps === undefined || (s0 === sps && per.every((x) => x === s0));
      const miss = (wantSide ? Math.abs(sideMm - wantSide) / wantSide : 0) + (wantAcross && !wantSide ? Math.abs(across - wantAcross) / wantAcross : 0)
        + (sps !== undefined && !spsOk ? Math.abs(s0 - sps) / Math.max(1, sps) * 10 + 1 : 0);
      const flat = c.rounds.every((r) => r.pred.cls === 'flat');
      opts.push({ pl: c, spsOk, miss, flat, extra });
    }
  };
  // fewer rounds: leave out outer body layers (not locked ones)
  for (let drop = bodyIdx.length; drop >= 1; drop--) {
    const gone = bodyIdx.slice(bodyIdx.length - drop);
    if (gone.some(locked)) continue;
    const pl = root.clone();
    for (const s of body.filter((_s, i) => !gone.includes(i))) pl.add(s);
    if (pl.rounds.length) tryEdges(pl, -drop);
  }
  // the layers as they are, then one more round at a time
  const pl = root.clone();
  for (const s of body) pl.add(s);
  for (let extra = 0; extra <= 12; extra++) {
    if (extra > 0) pl.add({ ...repeatStep });
    tryEdges(pl, extra);
    const lastR = pl.rounds[pl.rounds.length - 1];
    if (!lastR) break;
    const side = n ? lastR.pred.c / n : lastR.pred.c;
    const per = edgeFromList(lastR.cand.round.next, n)[0] ?? 0;
    if (wantSide && side > wantSide * 1.2) break;
    if (wantAcross && !wantSide && 2 * (lastR.pred.apothem ?? lastR.pred.rho) > wantAcross * 1.2) break;
    if (sps !== undefined && per > sps + 4) break;
  }
  const key = (x: Opt) => [x.spsOk ? 0 : 1, x.flat ? 0 : 1, Math.round(x.miss * 50) / 50, Math.abs(x.extra)];
  const cmp = (a: Opt, b: Opt) => { const ka = key(a), kb = key(b); for (let i = 0; i < ka.length; i++) if (ka[i] !== kb[i]) return ka[i] - kb[i]; return 0; };
  opts.sort(cmp);
  // compile the best few and keep the first whose compiled edge agrees
  let chosen: { d: DesignResult; o: Opt } | null = null;
  for (const o of opts.slice(0, 4)) {
    const d = finishDesign(spec, P, o.pl.finalize());
    const realOk = sps === undefined || (d.edge.stitchesPerSide === sps && d.extras.perSide.every((x) => x === sps));
    if (!chosen || (realOk && o.spsOk)) { chosen = { d, o: { ...o, spsOk: o.spsOk && realOk } }; if (realOk && o.spsOk) break; }
  }
  if (!chosen) {
    const d = designMotif(spec, P, { skipTarget: true });
    return { ...d, target: { stitchesPerSide: d.edge.stitchesPerSide, exact: false, sideMm: d.edge.sideMm, acrossMm: acrossOf(d), rounds: d.rounds?.length ?? 0, message: 'No way to reach the target with these layers.' } };
  }
  const { d, o } = chosen;
  const exact = sps !== undefined ? o.spsOk : wantSide ? Math.abs(d.edge.sideMm - wantSide) / wantSide < 0.05 : wantAcross ? Math.abs(acrossOf(d) - wantAcross) / wantAcross < 0.05 : true;
  const parts: string[] = [];
  if (sps !== undefined) parts.push(o.spsOk ? `${sps} stitches per side, exactly` : `closest: ${d.edge.stitchesPerSide} stitches per side (asked ${sps})`);
  if (wantSide) parts.push(`side ${fmtCm(d.edge.sideMm)} cm (asked ${fmtCm(wantSide)} cm)`);
  else if (wantAcross) parts.push(`${fmtCm(acrossOf(d))} cm across (asked ${fmtCm(wantAcross)} cm)`);
  const message = `${parts.join('; ')} — ${d.rounds?.length ?? 0} rounds${o.extra > 0 ? `, ${o.extra} round${o.extra > 1 ? 's' : ''} added` : o.extra < 0 ? `, ${-o.extra} round${o.extra < -1 ? 's' : ''} left out` : ''}.`;
  if (!exact) d.warnings.push(`Target: ${message}`);
  return { ...d, target: { stitchesPerSide: d.edge.stitchesPerSide, exact, sideMm: d.edge.sideMm, acrossMm: acrossOf(d), rounds: d.rounds?.length ?? 0, message } };
}

/** Edge-round variants to try for a target (the user's pins stay). */
function edgeVariants(edge: Step, n: number, sps?: number): Step[] {
  const out: Step[] = [{ ...edge }];
  const p = edge.params;
  if (n === 0) {
    for (const inc of [0, 1, 2, 3]) if (!('inc' in p)) out.push({ ...edge, params: { ...p, inc } });
    return out;
  }
  if (edge.kind !== 'edge') return out;
  const adjs = 'adj' in p ? [Number(p.adj)] : sps !== undefined ? [-2, -1, 0, 1, 2] : [0];
  // `cornerCh`: keep the corner chains of the motif this one joins to (equal side lengths)
  const cc = p.cornerCh !== undefined ? Number(p.cornerCh) : undefined;
  const corners = 'corner' in p ? [String(p.corner)] : cc ? [`1-${cc}`, `2-${cc}`, `3-${cc}`] : ['1-2', '2-2', '1-1', '2-1', '3-2'];
  const { cornerCh: _cc, ...rest } = p;
  for (const corner of corners) for (const adj of adjs) out.push({ ...edge, params: { ...rest, corner, adj } });
  return out;
}

export { tolOf };
