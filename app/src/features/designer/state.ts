// Designer page state (persisted with usePersistentState), migrations, and how it becomes a spec.
import {
  generateDoily, onlyHeights, randomSpec, PRESETS, MIN_SYMMETRY, MAX_SYMMETRY,
  type DoilySpec, type Engine, type GenerateResult, type Height, type RoundSpec, type ShapeTarget,
} from '@/core/generate';
import { SNOWFLAKE_PRESETS, type SnowflakeSpec } from '@/core/generate/snowflake';
import { paramSetById, paramsFile, type ParamSet } from '@/core/params';
import { moreLike, vintageSpec } from '@/core/mine/vintage';
import type { Catalogue } from '@/core/mine/catalogue';
import { vintagePriors } from '@/core/generate/vintage/priors';
import { likeBase } from '@/app/frozen/after';
import { generateOval, type OvalDesign, type OvalSpec } from '@/core/generate/oval';
import type { GeneratorCall } from '@/app/frozen/key';
import type { SavedSettings } from '@/store/types';

export type Mode = 'guided' | 'random' | 'presets';
export type Kind = 'doily' | 'snowflake' | 'mandala';

export interface RandomSettings {
  seed: number;
  roundsMin: number;
  roundsMax: number;
  /** Largest finished diameter wanted, cm (0 = any size). Kept for old saves; the target below wins. */
  maxCm: number;
  /** Let the sampler choose the symmetry too. */
  anySymmetry: boolean;
  /** Vintage style: sample from the priors mined from the 1847–1915 corpus. */
  vintage?: boolean;
  /** Vintage style restricted to one book's pieces (a key of the catalogue's per-book priors). */
  book?: string;
  /** "More like this": vary the reconstruction of this vintage piece (corpus slug). */
  like?: string;
  /**
   * Sampler version (RandomConstraints.version): 9 (2026-12-22) is the only one. A save made with
   * an earlier version opens on 9: a seed is the same design only within one version of the app
   * (decision 65), and a saved pattern keeps its text.
   */
  version?: 9;
  /**
   * The growth style ('vintage': the count held, one late ×3 – ×6 re-cut; 'double': one ×2 or ×1.5
   * step). Absent: the seed chooses (vintage growth about two times in three).
   */
  growth?: 'double' | 'vintage';
  /**
   * Version of the pinned vintage weights (core/generate/vintage/priors.ts). Saves without one sample
   * from version 1, the weights before the catalogue was regenerated, so their seeds keep their design.
   * It also picks the pinned reconstruction "more like this" varies (app/frozen/after.ts `likeBase`):
   * versions 1–3 the pieces' first pins, version 4 their newest as of 2026-12-11.
   */
  vintageVersion?: 1 | 2 | 3 | 4;
}

/** A layer of the stack: a round spec plus UI flags. */
export interface Layer extends RoundSpec {
  /** Numbers frozen: auto-solving (and "re-solve all") leaves this layer alone. */
  locked?: boolean;
}

export interface DesignerState {
  v: 2;
  kind: Kind;
  mode: Mode;
  symmetry: number;
  rounds: Layer[];
  target: ShapeTarget;
  lacy: number;
  heights: Height[];
  terms: 'US' | 'UK';
  paramsId: string;
  title: string;
  random: RandomSettings;
  presetId?: string;
  /** Wanted finished diameter, cm (0 = no target). Suggestions and "surprise me" respect it. */
  targetCm: number;
  /**
   * Mirror symmetry (the zone grammar): false = rotation only by design (leaning zones offered, the
   * pattern declares C<n>); true = D<n> declared. Absent on designs from before it: nothing declared.
   */
  mirror?: boolean;
  /**
   * DoilySpec.engine: 2 on designs started from a recipe or a zone-grammar draw (generator fixes
   * opted into); absent on saves and presets from before it, which stay exactly as they were.
   */
  engine?: Engine;
  /**
   * A "surprise me" design opened layer by layer: the heights its draw preferred where a layer leaves
   * the choice open (vintage growth prefers no tr). Without them the same layers come out differently.
   * Gone once the maker sets the heights or loads another design.
   */
  drawHeights?: Height[];
  /**
   * The oval start (round catalogue #10): the design is an oval worked round a foundation chain
   * (core/generate/oval.ts) instead of the layers; absent on every round design.
   */
  oval?: OvalSpec;
}

/** The first version (before layers, locks, kinds and the size target). */
export interface DesignerStateV1 extends Omit<DesignerState, 'v' | 'kind' | 'targetCm' | 'rounds'> { v: 1; rounds: RoundSpec[] }

const classic = PRESETS[0];

export const initialState: DesignerState = {
  v: 2,
  kind: 'doily',
  mode: 'guided',
  symmetry: classic.spec.symmetry,
  rounds: classic.spec.rounds,
  target: { shape: 'flat' },
  lacy: 0.6,
  heights: ['sc', 'hdc', 'dc', 'tr'],
  terms: 'US',
  paramsId: 'thread-10_1.5mm',
  title: '',
  random: { seed: 2026, roundsMin: 12, roundsMax: 18, maxCm: 0, anySymmetry: false, version: 9 },
  presetId: classic.id,
  targetCm: 0,
};

const isObj = (x: unknown): x is Record<string, unknown> => !!x && typeof x === 'object' && !Array.isArray(x);
const okRounds = (x: unknown): x is RoundSpec[] => Array.isArray(x) && x.every((r) => isObj(r) && typeof r.motif === 'string');

/**
 * Bring any saved value up to the current version. Unknown shapes fall back to the initial state;
 * every field is checked, so a damaged save can never crash the page.
 */
export function migrateState(saved: unknown): DesignerState {
  if (!isObj(saved)) return initialState;
  if (saved.v !== 1 && saved.v !== 2) return initialState;
  const s = saved as Partial<DesignerState> & Record<string, unknown>;
  const num = (x: unknown, d: number) => (typeof x === 'number' && Number.isFinite(x) ? x : d);
  // every save opens on the one sampler left (version 9): its seed draws today's design
  const random = isObj(s.random) ? { ...initialState.random, ...(s.random as Partial<RandomSettings>), version: 9 as const } : initialState.random;
  // up to version 8 the range counted layers (7 – 10 of them made 10 – 20 rounds); it counts finished
  // rounds now, so a page left on the old start takes the new one. A range the maker chose is kept
  if (isObj(s.random) && s.random.version !== 9 && random.roundsMin === 7 && random.roundsMax === 10) { random.roundsMin = initialState.random.roundsMin; random.roundsMax = initialState.random.roundsMax; }
  const out: DesignerState = {
    v: 2,
    kind: s.v === 2 && (s.kind === 'snowflake' || s.kind === 'doily' || s.kind === 'mandala') ? s.kind : 'doily',
    mode: s.mode === 'random' || s.mode === 'presets' || s.mode === 'guided' ? s.mode : 'guided',
    symmetry: clampSym(num(s.symmetry, initialState.symmetry)),
    rounds: okRounds(s.rounds) ? (s.rounds as Layer[]) : initialState.rounds,
    target: isObj(s.target) && typeof s.target.shape === 'string' ? (s.target as ShapeTarget) : initialState.target,
    lacy: num(s.lacy, initialState.lacy),
    heights: Array.isArray(s.heights) && s.heights.length ? (s.heights as Height[]) : initialState.heights,
    terms: s.terms === 'UK' ? 'UK' : 'US',
    paramsId: typeof s.paramsId === 'string' && paramSetById(s.paramsId) ? s.paramsId : initialState.paramsId,
    title: typeof s.title === 'string' ? s.title : '',
    random,
    presetId: typeof s.presetId === 'string' ? s.presetId : undefined,
    // v1 had only "largest diameter" in the random settings: carry it over as the size target
    targetCm: s.v === 2 ? num(s.targetCm, 0) : num(random.maxCm, 0),
    ...(typeof s.mirror === 'boolean' ? { mirror: s.mirror } : {}),
    ...(s.engine === 2 || s.engine === 3 || s.engine === 4 || s.engine === 5 || s.engine === 6 || s.engine === 7 || s.engine === 8 || s.engine === 9 ? { engine: s.engine } : {}),
    ...(Array.isArray(s.drawHeights) && s.drawHeights.length ? { drawHeights: s.drawHeights } : {}),
    ...(okOval(s.oval) ? { oval: s.oval } : {}),
  };
  return out;
}

const okOval = (x: unknown): x is OvalSpec => isObj(x) && typeof x.length === 'number' && (x.st === 'sc' || x.st === 'hdc' || x.st === 'dc') && Array.isArray(x.rounds)
  && x.rounds.every((r) => isObj(r) && (r.kind === 'beading' || (r.kind === 'solid' && typeof r.st === 'string') || (r.kind === 'picot' && typeof r.every === 'number')));

export const clampSym = (n: number) => Math.min(MAX_SYMMETRY, Math.max(MIN_SYMMETRY, Math.round(n)));

export function paramsOf(state: Pick<DesignerState, 'paramsId'>): ParamSet {
  return paramSetById(state.paramsId) ?? paramSetById(paramsFile.default_set) ?? paramsFile.sets[0];
}

/** Strip UI flags: the spec the generator sees. */
export const layerSpecs = (rounds: Layer[]): RoundSpec[] => rounds.map(({ locked: _l, ...r }) => r);

/** The spec the page is showing (random mode samples it from the seed). */
/**
 * The vintage priors to sample from: one book's, or every book's, from the weights pinned for the
 * page's version (not the live catalogue, so regenerating it changes no saved seed).
 */
export function priorsOf(r: Pick<RandomSettings, 'book' | 'vintageVersion'>) {
  return vintagePriors(r.vintageVersion, r.book);
}

/** The size "Surprise me" cuts to, cm (0: none): the target size, or a version 1 save's largest diameter. */
export const sizeCmOf = (state: Pick<DesignerState, 'targetCm' | 'random'>): number => state.targetCm || state.random.maxCm;

/**
 * "Surprise me" with a size: the size decides the layers (size.ts), so the round-count range is not
 * read (issues G11). The vintage draws ("vintage", "more like") take no size and keep the range.
 */
export const sizeSetsRounds = (state: Pick<DesignerState, 'targetCm' | 'random'>): boolean =>
  sizeCmOf(state) > 0 && !state.random.vintage && !state.random.like;

export function specOf(state: DesignerState, cat?: Catalogue | null): DoilySpec {
  const style = { lacy: state.lacy, heights: state.heights };
  if (state.mode === 'random') {
    const r = state.random;
    const lo = Math.min(r.roundsMin, r.roundsMax), hi = Math.max(r.roundsMin, r.roundsMax);
    if ((r.vintage || r.like) && cat) {
      const params = paramsOf(state);
      // the piece's pinned reconstruction for the page's version (app/frozen/after.ts), not the live
      // catalogue's, so regenerating the catalogue moves no "more like this" seed
      const base = r.like ? likeBase(r.like, r.vintageVersion) : undefined;
      const spec = base
        ? moreLike(base, r.seed, priorsOf(r), { params })
        : vintageSpec(r.seed, priorsOf(r), { params, rounds: [lo, hi], terms: state.terms });
      return { ...spec, terms: state.terms, style, title: state.title || spec.title };
    }
    const maxCm = sizeCmOf(state);
    const spec = randomSpec(r.seed, {
      symmetry: r.anySymmetry ? [4, 16] : clampSym(state.symmetry),
      rounds: [lo, hi],
      // the sampler cuts the design to the size itself (size.ts)
      ...(maxCm > 0 ? { sizeCm: maxCm } : {}),
      lacy: state.lacy,
      heights: state.heights,
      target: state.target,
      terms: state.terms,
      params: paramsOf(state),
      version: 9,
      ...(state.mirror !== undefined ? { mirror: state.mirror } : {}),
      ...(r.growth ? { growth: r.growth } : {}),
    });
    return { ...spec, title: state.title || undefined };
  }
  return {
    symmetry: clampSym(state.symmetry),
    rounds: layerSpecs(state.rounds),
    target: state.target,
    // engine 9: heights switched off bind the rounds (heights.ts); earlier engines read them as before
    style: { lacy: state.lacy, heights: state.drawHeights ?? state.heights, ...((state.engine ?? 0) >= 9 && onlyHeights(state.heights) ? { only: onlyHeights(state.heights) } : {}) },
    terms: state.terms,
    title: state.title || undefined,
    ...(state.mirror !== undefined ? { mirror: state.mirror } : {}),
    ...(state.engine ? { engine: state.engine } : {}),
  };
}

/**
 * The generator and its exact input for the page (no generation): what a frozen preset is looked up
 * by (app/frozen) and what a saved design keeps so it can be regenerated later.
 */
export function doilyCall(state: DesignerState, cat?: Catalogue | null, spec: DoilySpec = specOf(state, cat)): GeneratorCall & { spec: DoilySpec; params: ParamSet } {
  const params = paramsOf(state);
  // the oval start: its own generator (two sectors, solved against the oval check)
  if (state.oval && state.mode !== 'random') {
    const oval: OvalDesign = { oval: state.oval, title: state.title || undefined, terms: state.terms };
    return { spec, params, generator: 'oval', input: { spec: oval, params } };
  }
  return { spec, params, generator: 'doily', input: { spec, params } };
}

/**
 * The page settings a saved "surprise me" design keeps, so "Regenerate with the latest designer" can
 * draw them again with the sampler of the day (issues G9); undefined for anything else (layers,
 * presets, and the vintage draws, which need the catalogue: those keep their layers).
 */
export function doilySettings(state: DesignerState): SavedSettings | undefined {
  if (state.mode !== 'random' || state.random.vintage || state.random.like) return undefined;
  return { designer: 'doily', state };
}

/** The page's call for saved settings, with today's sampler and engine (issues G9). */
export function latestDoilyCall(saved: unknown): GeneratorCall {
  const { spec: _s, params: _p, ...call } = doilyCall(migrateState(saved));
  return call;
}

/** `drawn`: the page's spec when it is already known (make.ts keeps the last draw). */
export function compute(state: DesignerState, cat?: Catalogue | null, drawn?: DoilySpec): { spec: DoilySpec; result: GenerateResult; params: ParamSet; call: GeneratorCall } {
  const { spec, params, ...call } = doilyCall(state, cat, drawn);
  const result = call.generator === 'oval' ? generateOval((call.input as { spec: OvalDesign }).spec, params) : generateDoily(spec, params);
  return { spec, result, params, call };
}

/* ------------------------------------------------------------------ presets (pure) */

type PresetLike = { id: string; spec: DoilySpec };

/**
 * What picking a preset does to the page (the preset list's buttons, and the frozen-preset catalogue
 * in app/frozen, which must ask the generator for exactly what the page asks). `classic`: the
 * presets of core/generate/presets.ts (their own target, mirror cleared); `recipe`: the recipe and
 * catalogue presets (flat, their own mirror).
 */
export function presetPick(p: PresetLike, family: 'classic' | 'recipe', state: Pick<DesignerState, 'lacy'>): Pick<DesignerState, 'symmetry' | 'rounds'> & Partial<DesignerState> {
  return {
    symmetry: p.spec.symmetry, rounds: p.spec.rounds,
    presetId: p.id, title: p.spec.title ?? '',
    target: family === 'classic' ? p.spec.target ?? { shape: 'flat' } : { shape: 'flat' },
    lacy: p.spec.style?.lacy ?? state.lacy,
    mirror: family === 'classic' ? undefined : p.spec.mirror,
    engine: p.spec.engine, oval: undefined, drawHeights: undefined,
  };
}

/** Picking an oval preset. */
export function ovalPick(p: { id: string; title: string; oval: OvalSpec }): Partial<DesignerState> {
  return { presetId: p.id, title: p.title, oval: p.oval, mode: 'presets', target: { shape: 'flat' } };
}

/** Picking a vintage reconstruction ("After …", a pinned `recon`, app/frozen/after.ts) by its preset id. */
export function afterPick(id: string, recon: { spec: DoilySpec }): Pick<DesignerState, 'symmetry' | 'rounds'> & Partial<DesignerState> {
  return {
    symmetry: recon.spec.symmetry, rounds: recon.spec.rounds as Layer[],
    presetId: id, title: recon.spec.title ?? '', target: { shape: 'flat' }, mirror: undefined, engine: recon.spec.engine, oval: undefined, drawHeights: undefined,
  };
}
/** Preset ids of vintage reconstructions (vintage.tsx `AFTER`). */
export const AFTER_PREFIX = 'after:';

/** A short shareable code for a random design: seed + settings. */
export function shareCode(state: DesignerState, spec: DoilySpec): string {
  const r = state.random;
  return [
    `seed ${r.seed} (${r.vintage || r.like ? `vintage v${r.vintageVersion ?? 1}` : 'v9'})`, `${spec.symmetry}-fold`, `${spec.rounds.length} rnds`,
    `lacy ${Math.round(state.lacy * 100)}%`, state.heights.join('/'),
    state.target.shape !== 'flat' ? state.target.shape : '',
  ].filter(Boolean).join(' · ');
}

/** "Surprise me" result → editable layers (preferences become fixed choices). */
export function toLayers(spec: DoilySpec): Layer[] {
  // a layer keeps everything but the solver's preferences, which become its starting numbers:
  // `double` (the repeats double here), `regroup` and anything else the round carries
  return spec.rounds.map(({ prefer, params, ...rest }) => ({ ...rest, params: { ...(prefer ?? {}), ...(params ?? {}) } }));
}

/** The first change to a round of a variation: its rounds, with that change, are the person's own from then on, and the rest of the page goes with them. */
export function madeOwn(spec: DoilySpec, rounds: RoundSpec[]): Partial<DesignerState> {
  return {
    symmetry: spec.symmetry, rounds: toLayers({ ...spec, rounds }), mode: 'guided', presetId: undefined, ...(spec.mirror !== undefined ? { mirror: spec.mirror } : {}),
    engine: spec.engine, oval: undefined, drawHeights: spec.style?.heights,
  };
}

/* ------------------------------------------------------------------ layer operations (pure) */

export function lockLayer(rounds: Layer[], i: number, chosen: RoundSpec['params']): Layer[] {
  return rounds.map((r, j) => (j === i ? { ...r, locked: true, params: { ...(chosen ?? {}), ...(r.params ?? {}) } } : r));
}
export function unlockLayer(rounds: Layer[], i: number): Layer[] {
  return rounds.map((r, j) => (j === i ? { ...r, locked: false } : r));
}
/** "Work out the unlocked layers again": every number of an unlocked layer goes back on auto. */
export function resolveUnlocked(rounds: Layer[]): Layer[] {
  return rounds.map((r) => {
    if (r.locked) return r;
    const color = (r as Layer & { color?: string }).color;
    return { motif: r.motif, ...(r.double ? { double: true } : {}), ...(r.regroup ? { regroup: r.regroup } : {}), ...(color ? { color } : {}) };
  });
}
export function moveLayer(rounds: Layer[], i: number, d: number): Layer[] {
  const j = i + d;
  if (i < 1 || j < 1 || j >= rounds.length) return rounds; // the centre stays first
  const next = rounds.slice();
  [next[i], next[j]] = [next[j], next[i]];
  return next;
}
export function duplicateLayer(rounds: Layer[], i: number): Layer[] {
  if (i < 1) return rounds;
  const copy: Layer = JSON.parse(JSON.stringify(rounds[i]));
  delete copy.double;
  return [...rounds.slice(0, i + 1), copy, ...rounds.slice(i + 1)];
}
export function insertLayer(rounds: Layer[], at: number, layers: Layer[]): Layer[] {
  const k = Math.max(rounds.length ? 1 : 0, Math.min(rounds.length, at));
  return [...rounds.slice(0, k), ...layers, ...rounds.slice(k)];
}
export function removeLayer(rounds: Layer[], i: number): Layer[] {
  if (i === 0 && rounds.length > 1) return rounds;
  return rounds.filter((_, j) => j !== i);
}

/* ------------------------------------------------------------------ snowflake state */

export interface SnowState {
  v: 1;
  spec: SnowflakeSpec;
  paramsId: string;
  /** Style sliders and size for "surprise me" and the gallery. */
  bold: number;
  spiky: number;
  ornate: number;
  sizeCm: number;
  seed: number;
  /** Seed of the variations gallery. */
  gallerySeed: number;
  /** "More like this": variations are mutations of this spec. */
  base?: SnowflakeSpec;
}

export const initialSnow: SnowState = {
  v: 1,
  spec: SNOWFLAKE_PRESETS[1].spec,
  paramsId: 'thread-10_1.5mm',
  bold: 0.4, spiky: 0.6, ornate: 0.5, sizeCm: 8,
  seed: 1,
  gallerySeed: 1,
};

export function migrateSnow(saved: unknown): SnowState {
  if (!isObj(saved) || saved.v !== 1 || !isObj(saved.spec) || typeof (saved.spec as Record<string, unknown>).points !== 'number') return initialSnow;
  const s = saved as unknown as SnowState;
  const spec = s.spec;
  if (!isObj(spec.arm) || !isObj(spec.centre) || !Array.isArray(spec.body) || !isObj(spec.minor) || !isObj(spec.valley)) return initialSnow;
  return { ...initialSnow, ...s, paramsId: paramSetById(s.paramsId) ? s.paramsId : initialSnow.paramsId };
}
