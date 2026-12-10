/**
 * Public API of the edging / insertion designer (pure TS; no React/DOM).
 *
 *   generateEdging(spec, params) → { text, pattern, rows, warnings, notes, stats, diagnostics }
 *   randomEdging(seed) → EdgingSpec  (seeded; deterministic within one version of the app)
 *   GEN_LATEST                                 (the generator version new designs use; spec.gen absent = 1, frozen)
 *   EDGING_PRESETS                             (named EdgingSpecs)
 *   LAYERS / BODY_ORDER / EDGE_ORDER / HEADINGS (the layer catalogue, for UIs)
 *   solveRepeat / repeatsFor / lcm             (the repeat solver)
 */
export type * from './types';
export { generateEdging, planRows, defaultTitle, closingLayer, HEADINGS } from './generate';
export { LAYERS, BODY_ORDER, EDGE_ORDER, layerInfo, filetSolid, filetRows } from './layers';
export type { LayerDef } from './layers';
export { solveRepeat, repeatsFor, framePlan, columnsFor, headingPeriod, nests, lcm, gcd, lcmAll, MAX_REPEATS, MAX_COLUMNS, MIN_WIDTH } from './solve';
export { writeRow, countText, starred, compressSeq, columnsOf, word, inTerms } from './emit';
export { measureRows, classify, roundRuleSilent, SCALLOP_MAX, DEPTH_MAX, ROLL_WRAPS_PER_SC, rollWidthSc } from './check';
export { EDGING_PRESETS, ALL_EDGING_PRESETS, EDGING_PRESET_GALLERY, edgingPresetById } from './presets';
export type { EdgingPreset } from './presets';
export { randomEdging, rng, RANDOM_LATEST } from './random';
export { generateCrosswise, bandWidth, fanItems, crossRepeats, CROSS_BANDS, DEFAULT_CROSSWISE, CROSS_SHAPES, shapeItems, cornerPlan, cornerPlan2, crossCornersFor, CROSS_CORNER_TOL_DEG } from './crosswise';
export { cornerArms, mergeRuns, cornerStitch, frameRow, frameSegments, frameHeading, type Seg } from './frame';
export { GEN_LATEST } from './generate';
