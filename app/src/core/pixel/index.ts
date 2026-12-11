/**
 * Public API for `app/src/core/pixel` — pure TypeScript pixel crochet engine (no React, no DOM).
 *
 * Supports rectangular and round grids across three cell modes:
 * - Colour (tapestry in rows/rounds, C2C tiles, colour-by-ring);
 * - Stitch vs space (rectangular filet, radial filet with held-spoke + power-of-two doubling);
 * - Stitch kind ("cross-section" / surface relief).
 */
export type {
  BaseStitch,
  CellMode,
  CellValue,
  GridShape,
  LeanRemedy,
  PaletteColor,
  PixelGrid,
  PixelStitchKind,
  PixelTechnique,
  RectGrid,
  RoundGrid,
  RoundRingPlan,
  YarnHandling,
} from './types';
export {
  DEFAULT_LEAN_PER_ROUND_STITCHES,
  FILET_2COL_PITCH_RATIO,
  FILET_3COL_PITCH_RATIO,
  PIXEL_STITCH_KINDS,
  PIXEL_TECHNIQUES,
  cellEqual,
  cellKey,
  cloneGrid,
  createRectGrid,
  defaultCell,
  defaultPalette,
  deserializeGrid,
  effectiveYarnHandling,
  gridDimensionsMm,
  gridTechnique,
  normalizeSeamSpoke,
  rectCellAspect,
  rectCellSizeMm,
  resizeRectGrid,
  roundGridCommonSpokes,
  serializeGrid,
  validSeamSpokes,
  validSymmetryFolds,
} from './types';

export type { FiletRoundPlanOptions, RoundPlanValidation, SolidRoundPlanOptions } from './planner';
export {
  FILET_HOLD_BEFORE_SPLIT,
  FILET_SPLIT_NEXT_TOL,
  FILET_SPLIT_NEXT_TOL_EARLY,
  FILET_SPLIT_NOW_TOL,
  SOLID_MULTIPLE_TOL,
  createRoundGrid,
  defaultSolidStartSectors,
  minSolidStartSectors,
  planRoundFilet,
  planRoundSolid,
  resizeRoundGrid,
  validateRoundPlanOptions,
} from './planner';

export type { RowGuideEntry, WritePixelOptions, WrittenPixelPattern } from './writers';
export {
  buildRowByRowGuide,
  computeSolidRoundRegistration,
  formatRowRanges,
  increaseTargets,
  rectReliefRowMap,
  reliefWord,
  rotatedRing,
  writePixelPattern,
  writeRectC2C,
  writeRectFilet,
  writeRectRelief,
  writeRectTapestry,
  writeRoundFilet,
  writeRoundRelief,
  writeRoundTapestry,
} from './writers';

export type {
  CheckSeverity,
  CheckThresholds,
  ColorYarnUsage,
  PixelCheckMetrics,
  PixelCheckReport,
  PixelCheckWarning,
} from './checks';
export { DEFAULT_CHECK_THRESHOLDS, backgroundKeyOf, checkPixelGrid } from './checks';

export type { ImageToRectOptions, ImageToRoundOptions, RGB } from './image';
export {
  despeckleRect,
  despeckleRound,
  extractPalette,
  hexToRgb,
  imageToRectGrid,
  imageToRoundGrid,
  luminance,
  otsuThreshold,
  rgbDistanceSq,
  rgbToHex,
} from './image';

export type { GridChartOptions, PixelChartColors } from './chart';
export { PIXEL_CHART_PRINT, PIXEL_CHART_THEME, pixelChartToSvg, roundCellPath } from './chart';

export type {
  GenerateRectOptions,
  GenerateRoundOptions,
  RectPatternKind,
  RoundPatternKind,
} from './generate';
export {
  PIXEL_GENERATOR_VERSION,
  RECT_PATTERN_KINDS,
  ROUND_PATTERN_KINDS,
  generatePixelDesign,
  generateRectPixel,
  generateRoundPixel,
} from './generate';

export type { PixelExampleSpec } from './examples';
export { PIXEL_EXAMPLES, buildPixelExample } from './examples';
