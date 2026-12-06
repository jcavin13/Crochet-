/**
 * Public API of the edging / insertion designer (pure TS; no React/DOM).
 *
 *   generateEdging(spec, params) → { text, pattern, rows, warnings, notes, stats, diagnostics }
 *   randomEdging(seed) → EdgingSpec            (seeded; deterministic)
 *   EDGING_PRESETS                             (named EdgingSpecs)
 *   LAYERS / BODY_ORDER / EDGE_ORDER / HEADINGS (the layer catalogue, for UIs)
 *   solveRepeat / repeatsFor / lcm             (the repeat solver)
 */
export type * from './types';
export { generateEdging, planRows, defaultTitle, closingLayer, HEADINGS } from './generate';
export { LAYERS, BODY_ORDER, EDGE_ORDER, layerInfo, filetSolid, filetRows } from './layers';
export type { LayerDef } from './layers';
export { solveRepeat, repeatsFor, columnsFor, headingPeriod, nests, lcm, gcd, lcmAll, MAX_REPEATS, MAX_COLUMNS, MIN_WIDTH } from './solve';
export { writeRow, countText, starred, compressSeq, columnsOf, word, inTerms } from './emit';
export { measureRows, classify, roundRuleSilent, SCALLOP_MAX, DEPTH_MAX } from './check';
export { EDGING_PRESETS } from './presets';
export type { EdgingPreset } from './presets';
export { randomEdging, rng } from './random';
