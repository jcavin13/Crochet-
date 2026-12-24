/**
 * Lace balls: ornament balls in fine cotton, stiffened over a balloon (docs/audit/2026-12-24-lace-ball).
 *
 *   planBall(design)          → the ball round by round, tried on its balloon: its size, thread, warnings, and the written pattern (0.5 to 5 s)
 *   sketchBall(design)        → the same with the pencil only: quick, its size good to about 5 %
 *   BALL_STYLES               starting points, one design each
 *   randomBall(seed, keep)    "Surprise me", version 1; randomPlan: the same, worked out already
 *   WAYS, FORMS, PICOTS, TWO_COLOURS   what goes with which idea; choices.ts: what a page may offer, and the nearest choice that lies well
 */
export * from './types';
export { onTried, planBall, planOfText, sketchBall, SIZES, tautOver } from './plan';
export { BALL_STYLES, ballStyle, showcase, type BallStyle } from './styles';
export { ballThreads, formsOf, ideasOf, liesWell, nearBy, nearestGood, ordersOf, withChoice } from './choices';
export { leastOf, mostOf, SIZE_STEP } from './reach';
export { BALL_GENERATOR_VERSION, ballFaults, randomBall, randomPlan, solidity, type BallKeep } from './generate';
export { LOOPS_IN_TURN, RIBBON_TURNS } from './spiral';
export { ballText, BALLOON_WARNING, dressText, chartText, finishing, inTerms, makingUp } from './text';
export { inksAt } from './ink';
export { around } from './model';
