/**
 * Public API of the edging / insertion designer (pure TS; no React/DOM).
 *
 *   generateEdging(spec, params) → { text, pattern, rows, warnings, notes, stats, diagnostics }
 *   randomEdging(seed, version?) → EdgingSpec  (seeded; deterministic per version; v1 frozen)
 *   EDGING_PRESETS                             (named EdgingSpecs)
 *   LAYERS / BODY_ORDER / EDGE_ORDER / HEADINGS (the layer catalogue, for UIs)
 *   solveRepeat / repeatsFor / lcm             (the repeat solver)
 */
export type * from './types';
export { generateEdging, planRows, defaultTitle, closingLayer, HEADINGS } from './generate';
export { LAYERS, BODY_ORDER, EDGE_ORDER, BODY_ORDER_V1, EDGE_ORDER_V1, BODY_ORDER_V2, EDGE_ORDER_V2, BODY_ORDER_V3, EDGE_ORDER_V3, layerInfo, filetSolid, filetRows } from './layers';
export type { LayerDef } from './layers';
export { solveRepeat, repeatsFor, framePlan, columnsFor, headingPeriod, nests, lcm, gcd, lcmAll, MAX_REPEATS, MAX_COLUMNS, MIN_WIDTH } from './solve';
export { writeRow, countText, starred, compressSeq, columnsOf, word, inTerms } from './emit';
export { measureRows, classify, roundRuleSilent, SCALLOP_MAX, DEPTH_MAX } from './check';
export { EDGING_PRESETS } from './presets';
export type { EdgingPreset } from './presets';
export { randomEdging, rng, RANDOM_LATEST, RANDOM_VERSIONS, type RandomVersion } from './random';
export { generateCrosswise, bandWidth, fanItems, crossRepeats, CROSS_BANDS, DEFAULT_CROSSWISE, CROSS_SHAPES, shapeItems, cornerPlan, crossCornersFor } from './crosswise';
export { cornerArms, mergeRuns, cornerStitch, frameRow, frameSegments, type Seg } from './frame';
