// Mandala mode state (persisted as 'designer:mandala'), its migration, and how it becomes a spec.
import {
  DEFAULT_MANDALA_PALETTE, MANDALA_PRESETS, type MandalaPreset, generateMandala, planMandala, randomMandala,
  type MandalaColor, type MandalaColorPlan, type MandalaResult, type MandalaRound, type MandalaSpec,
} from '@/core/generate/mandala';
import type { Engine, Height, Plan, ShapeTarget } from '@/core/generate';
import { paramSetById, paramsFile, type ParamSet } from '@/core/params';
import type { Mode } from '../state';
import type { GeneratorCall } from '@/app/frozen/key';
import type { SavedSettings } from '@/store/types';

/** A layer of the mandala stack: a round spec, its hand-tapped colour, and the lock flag. */
export interface MandalaLayer extends MandalaRound {
  locked?: boolean;
}

export interface MandalaState {
  v: 1;
  mode: Mode;
  symmetry: number;
  rounds: MandalaLayer[];
  palette: MandalaColor[];
  /** The ready palette the colours came from (undefined once edited). */
  paletteId?: string;
  colorPlan: MandalaColorPlan;
  paramsId: string;
  /** Wanted diameter, cm: "surprise me" sizes to it; the layer builder shows how far off it is. */
  targetCm: number;
  target: ShapeTarget;
  terms: 'US' | 'UK';
  title: string;
  /** "Surprise me" seed and whether the seed chooses the symmetry. */
  seed: number;
  anySymmetry: boolean;
  presetId?: string;
  /**
   * Mirror symmetry (the zone grammar): false = rotation only by design (leaning zones offered, the
   * pattern declares C<n>); true = D<n> declared; absent on designs from before it.
   */
  mirror?: boolean;
  /**
   * DoilySpec.engine: 2 on designs started from a recipe or a zone-grammar draw (generator fixes
   * opted into); absent on saves and presets from before it, which stay exactly as they were.
   */
  engine?: Engine;
  /**
   * "Surprise me" version: 6 (issues G10: version 5's draws on engine 8) is the only one. A save made
   * with an earlier version opens on 6: a seed is the same design only within one version of the app
   * (decision 65), and a saved pattern keeps its text.
   */
  surprise?: 6;
  /**
   * The growth style ('vintage': the count held, one late ×3 – ×6 re-cut; 'double': one ×2 or ×1.5
   * step). Absent: the seed chooses.
   */
  growth?: 'double' | 'vintage';
  /**
   * A draw whose rounds have become the person's own: the stitch heights it preferred where a round leaves the choice open (vintage
   * growth takes no tr). Without them the same rounds come out differently. Gone once another design is loaded.
   */
  drawHeights?: Height[];
}

const HEIGHTS: readonly Height[] = ['sc', 'hdc', 'dc', 'tr'];
const first = MANDALA_PRESETS.find((p) => p.id === 'ripple-rings') ?? MANDALA_PRESETS[0];

export const initialMandala: MandalaState = {
  v: 1,
  mode: 'guided',
  symmetry: first.spec.symmetry,
  rounds: first.spec.rounds,
  palette: first.spec.palette,
  paletteId: 'desert',
  colorPlan: first.spec.colorPlan,
  paramsId: first.paramsId,
  targetCm: first.sizeCm,
  target: { shape: 'flat' },
  terms: 'US',
  title: '',
  seed: 7,
  anySymmetry: false,
  presetId: first.id,
  surprise: 6,
};

/** Orders "let the variation choose the symmetry" draws from (P16: odd orders as freely as even ones). */
export const SURPRISE_ORDERS = [5, 6, 7, 8, 10, 11, 12, 15];
/** Orders offered as chips (7, 9 and 11 follow, marked unusual). */
export const MANDALA_USUAL = [4, 5, 6, 8, 10, 12, 16];
const isObj = (x: unknown): x is Record<string, unknown> => !!x && typeof x === 'object' && !Array.isArray(x);
const HEX = /^#[0-9a-f]{6}$/i;

/** Any saved value → a valid state (damaged fields fall back one by one; never throws). */
export function migrateMandala(saved: unknown): MandalaState {
  if (!isObj(saved) || saved.v !== 1) return initialMandala;
  const s = saved as Partial<MandalaState> & Record<string, unknown>;
  const num = (x: unknown, d: number) => (typeof x === 'number' && Number.isFinite(x) ? x : d);
  const palette = Array.isArray(s.palette) && s.palette.length && s.palette.every((c) => isObj(c) && typeof c.key === 'string' && typeof c.name === 'string' && typeof c.hex === 'string' && HEX.test(c.hex))
    ? (s.palette as MandalaColor[]) : initialMandala.palette;
  const rounds = Array.isArray(s.rounds) && s.rounds.length && s.rounds.every((r) => isObj(r) && typeof r.motif === 'string') ? (s.rounds as MandalaLayer[]) : initialMandala.rounds;
  const plan = isObj(s.colorPlan) && typeof s.colorPlan.kind === 'string' ? (s.colorPlan as MandalaColorPlan) : initialMandala.colorPlan;
  return {
    v: 1,
    mode: s.mode === 'random' || s.mode === 'presets' || s.mode === 'guided' ? s.mode : 'guided',
    symmetry: Math.min(24, Math.max(3, Math.round(num(s.symmetry, initialMandala.symmetry)))),
    rounds,
    palette,
    paletteId: typeof s.paletteId === 'string' ? s.paletteId : undefined,
    colorPlan: plan,
    paramsId: typeof s.paramsId === 'string' && paramSetById(s.paramsId) ? s.paramsId : initialMandala.paramsId,
    targetCm: Math.min(60, Math.max(0, num(s.targetCm, initialMandala.targetCm))),
    target: isObj(s.target) && (s.target.shape === 'flat' || s.target.shape === 'bowl') ? (s.target as ShapeTarget) : initialMandala.target,
    terms: s.terms === 'UK' ? 'UK' : 'US',
    title: typeof s.title === 'string' ? s.title : '',
    seed: Math.max(0, Math.round(num(s.seed, initialMandala.seed))),
    anySymmetry: s.anySymmetry === true,
    presetId: typeof s.presetId === 'string' ? s.presetId : undefined,
    ...(typeof s.mirror === 'boolean' ? { mirror: s.mirror } : {}),
    ...(s.engine === 2 || s.engine === 3 || s.engine === 4 || s.engine === 5 || s.engine === 6 || s.engine === 7 || s.engine === 8 || s.engine === 9 ? { engine: s.engine } : {}),
    // every save opens on the one sampler left (version 6): its seed draws today's design
    surprise: 6,
    ...(s.growth === 'double' || s.growth === 'vintage' ? { growth: s.growth } : {}),
    ...(Array.isArray(s.drawHeights) && s.drawHeights.length && s.drawHeights.every((h) => HEIGHTS.includes(h)) ? { drawHeights: s.drawHeights } : {}),
  };
}

export function mandalaParams(state: Pick<MandalaState, 'paramsId'>): ParamSet {
  return paramSetById(state.paramsId) ?? paramSetById('worsted-4_5.0mm') ?? paramSetById(paramsFile.default_set) ?? paramsFile.sets[0];
}

const strip = (rounds: MandalaLayer[]): MandalaRound[] => rounds.map(({ locked: _l, ...r }) => r);

/** The spec of the layer stack (build / presets). */
export function layersSpec(state: MandalaState): MandalaSpec {
  return {
    symmetry: state.symmetry, rounds: strip(state.rounds), palette: state.palette, colorPlan: state.colorPlan,
    target: state.target, terms: state.terms, title: state.title || undefined, style: { lacy: 0.15, ...(state.drawHeights ? { heights: state.drawHeights } : {}) },
    ...(state.mirror !== undefined ? { mirror: state.mirror } : {}),
    ...(state.engine ? { engine: state.engine } : {}),
  };
}

/** The orders, mirror and growth of the page's "surprise me" draws. */
export function surpriseConstraints(state: Pick<MandalaState, 'anySymmetry' | 'symmetry' | 'mirror' | 'growth'>) {
  return {
    symmetry: state.anySymmetry ? SURPRISE_ORDERS : state.symmetry,
    version: 6 as const,
    ...(state.mirror !== undefined ? { mirror: state.mirror } : {}),
    ...(state.growth ? { growth: state.growth } : {}),
  };
}

/** The "surprise me" draw for the state's seed and size (colours from the state's palette and plan). */
export function surpriseSpec(state: MandalaState): MandalaSpec {
  const params = mandalaParams(state);
  const spec = randomMandala(state.seed, { ...surpriseConstraints(state), sizeCm: surpriseCm(state), params, target: state.target, terms: state.terms, colorPlan: state.colorPlan });
  return { ...spec, palette: state.palette, colorPlan: state.colorPlan, title: state.title || undefined };
}

/** The page's spec for a "surprise me" draw: the draw dressed in the page's colours, title and terms. */
export const dressDrawn = (drawn: MandalaSpec, state: MandalaState): MandalaSpec =>
  ({ ...drawn, palette: state.palette, colorPlan: state.colorPlan, title: state.title || undefined, terms: state.terms });

/**
 * The page settings a saved "surprise me" mandala keeps, so "Regenerate with the latest designer" can
 * draw them again with the sampler of the day (issues G9); undefined for a layer stack or a preset.
 */
export function mandalaSettings(state: MandalaState): SavedSettings | undefined {
  return state.mode === 'random' ? { designer: 'mandala', state } : undefined;
}

/** The page's call for saved settings, with today's sampler and engine (issues G9). */
export function latestMandalaCall(saved: unknown): GeneratorCall {
  const state = migrateMandala(saved);
  const params = mandalaParams(state);
  return { generator: 'mandala', input: { spec: dressDrawn(surpriseSpec(state), state), params } };
}

export function computeMandala(spec: MandalaSpec, params: ParamSet): { result: MandalaResult; plan: Plan } {
  const plan = planMandala(spec, params);
  return { result: generateMandala(spec, params, plan), plan };
}

/** Surprise / preset spec → editable layers (preferences become fixed choices). */
export function toMandalaLayers(spec: MandalaSpec): MandalaLayer[] {
  return spec.rounds.map((r) => ({ motif: r.motif, params: { ...(r.prefer ?? {}), ...(r.params ?? {}) }, ...(r.double ? { double: true } : {}), ...(r.regroup ? { regroup: r.regroup } : {}), ...(r.color ? { color: r.color } : {}) }));
}

/** A draw, taken over to be changed round by round: the same pattern until something is changed. */
export function madeOwn(spec: MandalaSpec): Partial<MandalaState> {
  return { symmetry: spec.symmetry, rounds: toMandalaLayers(spec), mode: 'guided', presetId: undefined, ...(spec.mirror !== undefined ? { mirror: spec.mirror } : {}), engine: spec.engine, drawHeights: spec.style?.heights };
}

export { DEFAULT_MANDALA_PALETTE };

/**
 * What picking a preset or recipe does to the page (the preset list, and the frozen-preset
 * catalogue in app/frozen, which must ask the generator for exactly what the page asks).
 */
export function mandalaPresetPick(p: MandalaPreset): Partial<MandalaState> {
  return {
    symmetry: p.spec.symmetry, rounds: p.spec.rounds, palette: p.spec.palette, colorPlan: p.spec.colorPlan, paletteId: undefined,
    presetId: p.id, title: p.spec.title ?? '', paramsId: p.paramsId, targetCm: p.sizeCm, target: { shape: 'flat' }, mirror: p.spec.mirror, engine: p.spec.engine, drawHeights: undefined,
  };
}

/** The six variation seeds shown under a base seed. */
export function variationSeeds(base: number): number[] {
  return Array.from({ length: 6 }, (_, i) => base + i + 1);
}

/** True while `seed` is the base itself or one of its six variations, so the row need not change. */
export function variationHolds(base: number, seed: number): boolean {
  return seed === base || variationSeeds(base).includes(seed);
}

/**
 * The smallest mandala "surprise me" can be asked for in a yarn, cm: a centre, a ring of petals, a zone
 * and an edge take about 31 sc widths. Measured over 15 seeds at the page's orders (2026-12-22):
 * worsted at 20 cm, none more than 10 % off (at 18 cm 3, at 10 cm 14).
 */
export const minMandalaCm = (params: ParamSet): number => Math.max(10, Math.round((params.stitches.sc.width ?? 6.5) * 3.1));
/** The size "surprise me" works to: the one asked, or the smallest the yarn allows. */
export const surpriseCm = (s: Pick<MandalaState, 'targetCm' | 'paramsId'>): number => Math.max(minMandalaCm(mandalaParams(s)), s.targetCm || 30);
