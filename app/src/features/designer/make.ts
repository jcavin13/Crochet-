// What the designers make from their settings, apart from React: run on the page for small designs
// and in designer.worker.ts for everything that can take seconds (useMade.ts chooses).
import { onlyHeights, planDoily, straysOf, suggestNext, type DoilySpec, type GeneratedRound, type GenerateResult, type Plan, type SuggestOptions, type Suggestions } from '@/core/generate';
import { planMandala, randomMandala, roundColorsOf, type MandalaConstraints, type MandalaSpec } from '@/core/generate/mandala';
import type { ParamSet } from '@/core/params';
import type { Catalogue } from '@/core/mine/catalogue';
import type { GeneratorCall } from '@/app/frozen/key';
import { compute, paramsOf, specOf, type DesignerState } from './state';
import { computeMandala, dressDrawn, layersSpec, mandalaParams, surpriseSpec, type MandalaState } from './mandala/state';
import type { RingRound } from './mandala/RingPreview';
import { blockedShape, normaliseSpec, planSnowflake, randomSnowflake, snowflakeVariations, type BlockedShape, type SnowflakeSpec } from '@/core/generate/snowflake';
import { snowParams } from './snowflake/params';

/** A design of this many layers or fewer is worked out on the page (a few hundred ms at most). */
export const QUICK_LAYERS = 14;
export const isQuick = (s: Pick<DesignerState | MandalaState, 'mode' | 'rounds'>): boolean => s.mode !== 'random' && s.rounds.length <= QUICK_LAYERS;

export interface DoilyMade {
  /** The settings it was made from. */
  state: DesignerState;
  spec: DoilySpec; result: GenerateResult; params: ParamSet; call: GeneratorCall; plan: Plan;
  /** The rounds that use a stitch height that is switched off, and which. */
  strays?: string;
}
let lastDoily: { key: string; spec: DoilySpec } | null = null;
/** The page's spec; typing a title over a "surprise me" draw does not draw it again. */
function doilySpec(state: DesignerState, cat?: Catalogue | null): DoilySpec {
  if (state.mode !== 'random') return specOf(state, cat);
  const { title, ...rest } = state;
  const key = JSON.stringify([rest, !!cat]);
  if (lastDoily?.key !== key) lastDoily = { key, spec: specOf({ ...state, title: '' }, cat) };
  return title ? { ...lastDoily.spec, title } : lastDoily.spec;
}
export function makeDoily(state: DesignerState, cat?: Catalogue | null): DoilyMade {
  const c = compute(state, cat, doilySpec(state, cat));
  const plan = planDoily(c.spec, c.params);
  const only = onlyHeights(state.heights);
  const strays = only && !(state.oval && state.mode !== 'random') ? straysOf(plan.planned, only, state.terms) : undefined;
  return { state, ...c, plan, ...(strays ? { strays } : {}) };
}

export interface MandalaMade { state: MandalaState; spec: MandalaSpec; result: ReturnType<typeof computeMandala>['result']; plan: Plan }
/** What a "surprise me" mandala's stitches depend on: not its colours, its title or the rest of the page. */
export const surpriseKey = (s: MandalaState): string => JSON.stringify([s.seed, s.anySymmetry ? 0 : s.symmetry, s.targetCm, s.paramsId, s.target, s.terms, s.mirror, s.growth ?? '']);
let lastDraw: { key: string; spec: MandalaSpec } | null = null;
export function makeMandala(state: MandalaState): MandalaMade {
  let spec: MandalaSpec;
  if (state.mode === 'random') {
    // recolouring a draw does not draw it again
    const key = JSON.stringify([surpriseKey(state), state.colorPlan]);
    if (lastDraw?.key !== key) lastDraw = { key, spec: surpriseSpec(state) };
    spec = dressDrawn(lastDraw.spec, state);
  } else spec = layersSpec(state);
  return { state, spec, ...computeMandala(spec, mandalaParams(state)) };
}

/** Planned rounds → ring preview rounds in their colours. */
export function ringsOf(rounds: Pick<GeneratedRound, 'entries' | 'repeats' | 'rho' | 'r'>[], hexes: string[]): RingRound[] {
  return rounds.map((r, i) => ({ entries: r.entries, reps: r.repeats, rho: r.rho, r: r.r, hex: hexes[i] ?? '#999999' }));
}
export interface RingThumb { id: string; rings: RingRound[]; cm: number; rounds: number }
/** A small ring preview of a mandala (planning only, no compile). */
export function ringThumb(id: string, spec: MandalaSpec, params: ParamSet): RingThumb {
  const plan = planMandala(spec, params, { backtrack: false });
  const keys = roundColorsOf(spec.colorPlan, plan.planned.map((p) => p.source), spec.rounds, spec.palette);
  const colors = keys.map((k) => spec.palette.find((c) => c.key === k)?.hex ?? '#999999');
  return { id, rings: ringsOf(plan.planned.map((p) => ({ entries: p.entries, repeats: p.reps, rho: p.pred.rho, r: p.pred.r })), colors), cm: (2 * (plan.planned[plan.planned.length - 1]?.pred.r ?? 0)) / 10, rounds: plan.planned.length };
}
/** The preview of one variation of a "surprise me" mandala. */
export function variationThumb(seed: number, c: MandalaConstraints & { params: ParamSet }, dress: Pick<MandalaSpec, 'palette' | 'colorPlan'>): RingThumb {
  return ringThumb(String(seed), { ...randomMandala(seed, { ...c, colorPlan: dress.colorPlan }, { raw: true }), ...dress }, c.params);
}

/** What "surprise me" for a snowflake is asked for (its stitch sizes by id). */
export type SnowWish = NonNullable<Parameters<typeof randomSnowflake>[1]>;
export interface SnowThumb { spec: SnowflakeSpec; shape: BlockedShape; ok: boolean }
/** The variations gallery. */
export function snowGallery(seed: number, count: number, base: SnowflakeSpec | undefined, wish: SnowWish, paramsId: string): SnowThumb[] {
  const params = snowParams(paramsId);
  return snowflakeVariations(seed, count, { ...wish, params }, base).map((spec) => {
    const s = normaliseSpec(spec);
    const shape = blockedShape(s, planSnowflake(s, params), params);
    return { spec, shape, ok: shape.tipR > 1.3 * shape.valleyR };
  });
}

/** Beside the size: the design came out more than 10 % off the size asked for (nothing to say otherwise). */
export const sizeMiss = (madeCm: number | undefined, askedCm: number): string =>
  (madeCm !== undefined && askedCm > 0 && Math.abs(madeCm - askedCm) / askedCm > 0.1 ? `No design tried came out flat at ${askedCm} cm: this one is ${madeCm.toFixed(1)} cm. ` : '');

/* ------------------------------------------------------------------ between the page and the worker */

export type Job =
  /** `catalogue`: the vintage catalogue has loaded (the vintage draws wait for it). */
  | { kind: 'doily'; state: DesignerState; catalogue: boolean }
  | { kind: 'mandala'; state: MandalaState }
  | { kind: 'thumb'; seed: number; constraints: MandalaConstraints & { params: ParamSet }; dress: Pick<MandalaSpec, 'palette' | 'colorPlan'> }
  /** One snowflake drawn, or the gallery: each draw sizes its valleys with the net model (about half a second). */
  | { kind: 'snowflake'; seed: number; wish: SnowWish; paramsId: string }
  | { kind: 'gallery'; seed: number; count: number; base?: SnowflakeSpec; wish: SnowWish; paramsId: string }
  | { kind: 'suggest'; spec: DoilySpec; params: ParamSet; options: SuggestOptions };
export type Done<J extends Job> = J extends { kind: 'snowflake' } ? SnowflakeSpec : J extends { kind: 'gallery' } ? SnowThumb[] : J extends { kind: 'doily' } ? DoilyMade : J extends { kind: 'mandala' } ? MandalaMade : J extends { kind: 'thumb' } ? RingThumb : Suggestions;

export function perform<J extends Job>(job: J): Done<J> {
  const run = (j: Job): DoilyMade | MandalaMade | RingThumb | SnowflakeSpec | SnowThumb[] | Suggestions => {
    switch (j.kind) {
      case 'doily': return makeDoily(j.state, j.catalogue ? ({} as Catalogue) : null);
      case 'mandala': return makeMandala(j.state);
      case 'thumb': return variationThumb(j.seed, j.constraints, j.dress);
      case 'snowflake': return randomSnowflake(j.seed, { ...j.wish, params: snowParams(j.paramsId) });
      case 'gallery': return snowGallery(j.seed, j.count, j.base, j.wish, j.paramsId);
      case 'suggest': return suggestNext(j.spec, j.params, j.options);
    }
  };
  return run(job) as Done<J>;
}

/**
 * A plan that can be copied to the page: each round's stitches written out (a candidate may write
 * them only when they are read), without the symmetry models, which only the planner reads.
 */
export function plainPlan(plan: Plan): Plan {
  return {
    ...plan,
    planned: plan.planned.map(({ mirror: _m, ...p }) => ({ ...p, cand: { params: p.cand.params, ops: p.cand.ops, cost: p.cand.cost, ...(p.cand.ringChains !== undefined ? { ringChains: p.cand.ringChains } : {}), ...(p.cand.round ? { round: p.cand.round } : {}) } })),
  };
}
/** The worker's answer, ready to be copied. */
export function pack<J extends Job>(job: J, done: Done<J>): Done<J> {
  return (job.kind === 'doily' || job.kind === 'mandala') ? ({ ...done, plan: plainPlan((done as DoilyMade | MandalaMade).plan) } as Done<J>) : done;
}
/** The page's own objects put back in place of their copies (the generators keep notes by stitch-size set). */
export function unpack<J extends Job>(job: J, done: Done<J>): Done<J> {
  if (job.kind !== 'doily') return done;
  const d = done as DoilyMade;
  const params = paramsOf(d.state);
  return { ...d, params, call: { ...d.call, input: { ...(d.call.input as object), params } } } as Done<J>;
}
