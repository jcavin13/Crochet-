/**
 * Motif generator (pure TS; no React/DOM): one crochet motif worked in the round from the centre —
 * centre → shaping round → polygon rounds → edge — every round solved for flatness.
 *
 *   designMotif(spec, params) → MotifDesign (+ extras: plan, flatness, symmetry, diagnostics)
 *   planMotif(spec, params)   → the solved rounds without compiling
 *   explainLayer / fixesFor / suggestNextLayer / suggestNextRounds
 *   matchEdge / fillerFor / partialMotif (half and quarter motifs in rows)
 *   MOTIF_PRESETS, randomMotif(seed, constraints), LAYERS (the layer library)
 */
export type * from './types';
export { SIDES_OF } from './types';
export type * from './spec';
export { DEFAULT_REPEATS } from './spec';
export { designMotif, planMotif, solveTarget, scoreLayer, motifScore, edgeFromGraph, compatibleRepeats, shapesForRepeats, defaultMotifTitle, acrossOf, MOTIF_SHAPES, Planner, plannerAccepts, cornerShareOf } from './design';
export type { DesignResult, DesignExtras, MotifPlan, PlannedRound, TargetResult, Step } from './design';
export { LAYERS, LAYER_ORDER, cornerLabel } from './layers';
export type { LayerInfo, ParamDef } from './layers';
export { explainLayer, fixesFor, roundWords, suggestNextLayer, suggestNextRounds } from './explain';
export type { LayerExplain, ParamExplain, ParamAlt, Fix, LayerSuggestion } from './explain';
export { matchEdge, fillerFor, fillerShape, partialMotif, partsFor, regenerate } from './family';
export type { Part } from './family';
export { MOTIF_PRESETS, presetById } from './presets';
export type { MotifPreset } from './presets';
export { randomMotif } from './random';
export type { MotifConstraints } from './random';
export { MOTIF_PALETTES, DEFAULT_PALETTE, COLOR_PLANS, planColors } from './colors';
