/**
 * Mathematical pieces: coral and curved planes, bands with twists, bottles without an inside, rings with holes, knots, links, and surfaces on knots.
 *
 *   mathDesign(piece, over?)  a design as it comes
 *   planMaths(design)         → its pattern, and what the solver has to know
 *   shapeOf(plan)             → the shape in space, and its numbers: from the stitch graph (fabric.ts) and from the shape (measure.ts)
 */
export * from './types';
export { NAMES, type About } from './about';
export { COLOUR_SETS, yarnsOf, type ColourSet } from './colours';
export { CORAL_FORMS, type CoralForm } from './coral';
export { DEFAULTS, MATHS_SOURCE, mathDesign, mostOf, planMaths, readSource, settled, type MathPlan } from './plan';
export { shapeOf, type Numbers, type Shaped } from './shape';
export { factsOf, type Fact } from './facts';
/** A reef's number gives the same reef only within one version of the app until it is released (seed contract, decision 65). */
export const MATHS_GENERATOR_VERSION = 0;
