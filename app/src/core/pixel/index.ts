/**
 * Public API for `app/src/core/pixel` — pure TypeScript pixel crochet engine (no React, no DOM).
 *
 * Supports rectangular and round grids across three cell modes:
 * - Colour (tapestry in rows/rounds, C2C tiles, overlay mosaic, colour-by-ring);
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
  mosaicGround,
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

export type { MosaicReason } from './mosaic';
export {
  MOSAIC_TAIL_MM,
  isCovered,
  isDropStitch,
  isValidMosaic,
  mosaicEnds,
  mosaicHeight,
  mosaicProblems,
  mosaicReason,
  mosaicReasonText,
  mosaicRowKey,
  strongestPair,
  nearestMosaic,
  twoColours,
} from './mosaic';

export type { FiletRoundPlanOptions, RoundPlanValidation, SolidRoundPlanOptions } from './planner';
export {
  FILET_HDC_MAX_START_SECTORS,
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
  sameAngleSector,
  validateRoundPlanOptions,
} from './planner';

export type { RowGuideEntry, WritePixelOptions, WrittenPixelPattern } from './writers';
export {
  FILET_SOLVER_OPEN_SWITCH,
  buildRowByRowGuide,
  computeSolidRoundRegistration,
  formatRowRanges,
  increaseTargets,
  reliefIncreaseTargets,
  rectReliefRowMap,
  reliefWord,
  rotatedRing,
  writePixelPattern,
  writeRectC2C,
  writeRectFilet,
  writeRectMosaic,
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
export {
  CARRIED_BAND_GAP_ROWS,
  CARRIED_STRAND_WIDTH_FACTOR,
  DEFAULT_CHECK_THRESHOLDS,
  FLOATED_BAND_GAP_ROWS,
  FLOATED_STRAND_WIDTH_FACTOR,
  MAX_RELIEF_WIDTH_EXCESS,
  backgroundKeyOf,
  checkPixelGrid,
} from './checks';

export type { ImageToRectOptions, ImageToRoundOptions, RGB } from './image';
export {
  despeckleRect,
  despeckleRound,
  extractPalette,
  extractImagePalette,
  pruneEdgeBlendColours,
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
  GENERATOR_MAX_CONTRAST,
  GENERATOR_MAX_UNIFORM_RING_SHARE,
  GENERATOR_MAX_UNIFORM_RING_SHARE_SURPRISE,
  GENERATOR_MIN_CONTRAST,
  PATTERN_LABELS,
  MAX_GENERATOR_ATTEMPTS,
  PIXEL_GENERATOR_VERSION,
  RECT_PATTERN_KINDS,
  ROUND_PATTERN_KINDS,
  generatePixelDesign,
  generateRectPixel,
  generateRoundPixel,
  generatedDesignTitle,
  gridMaskSimilarity,
  gridPictureSimilarity,
  isPlainBullseye,
  isSeparableFiller,
  uniformRingShare,
  passesGeneratorQuality,
} from './generate';

export type { PixelExampleSpec } from './examples';
export { PIXEL_EXAMPLES, buildPixelExample } from './examples';
