/**
 * Public API of the generative doily designer (pure TS; no React/DOM).
 *
 *   generateDoily(spec, params) → { text, pattern, flatness, rounds, warnings, stats, diagnostics }
 *   randomSpec(seed, constraints) → DoilySpec          (seeded Markov grammar; deterministic)
 *   PRESETS                                            (named DoilySpecs)
 *   MOTIFS / MOTIF_ORDER / motifInfo(id)               (the motif library, for UIs)
 */
export type * from './types';
export { generateDoily, planDoily, defaultTitle, transitionFor, stepParams, spanOf, MIN_SYMMETRY, MAX_SYMMETRY } from './generate';
export type { WriteHooks, PlanOptions } from './generate';
export { randomSpec, surprise, prng } from './random';
export type { RandomConstraints } from './random';
export { PRESETS } from './presets';
export type { Preset } from './presets';
export { CATALOGUE_ORDER, CATALOGUE3_LAYERS, MOTIFS, MOTIF_ORDER, VINTAGE_ORDER, ZONE_ORDER, motifInfo } from './motifs';
export { ZONE_GROUPS } from './mandala/zones';
export { regroupEntries, intendedGroup } from './generate';
export { predictRound } from './predict';
export { explainRound, fixesFor, flatBudget, plainSentence } from './explain';
export type { ParamAlt, ParamExplain, Fix, RoundExplain, FlatBudget } from './explain';
export { suggestNext, compatibleOrders, previewOf, halveEntries } from './suggest';
export type { Suggestion, Suggestions, SuggestOptions, PreviewRound } from './suggest';
export { yarnOf, MAX_REPEATS } from './generate';
export { sectorEntries, writeRound, countAnnotation, picotCount, ordinal } from './emit';
export { GRAMMAR, GRAMMAR_V2, GRAMMAR_V3 } from './random';
export type { Plan, Planned } from './generate';
