/** Lace shawls: triangles, half circles and crescents, planned, written out, and pinned out. Pure; no React. */
export type * from './types';
export { FORMS, IDEAS, LEAST_CM, MOST_CM, SHAPES, ShawlError, SIZES, SPAN_CM, YARNS } from './types';
export { BORDERS, fits, type Border } from './border';
export { boardScale, draftShawl, planShawl, settled, shawlSteps, sheetOf, tryOut, verdictWords, widthOf, type Tried } from './plan';
export { blockingPlan, planWords } from './drawing';
export { sketchOf, sketchSvg, type Sketch } from './sketch';
export { besides, drafts, drawShawl, liesFlat, MOST_COLORS, nearestShawl, randomOf, randomShawl, randomTried, SHAWL_COLORS, SHAWL_GENERATOR_VERSION, shawlFaults, shawlName, shawlWord, STRIPED, type ShawlKeep } from './generate';
export { STYLES } from './styles';
export { blockingSteps, inTerms, paramsOf, shawlText } from './text';
