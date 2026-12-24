/**
 * Lace balls: ornament balls in fine cotton, stiffened over a balloon (docs/audit/2026-12-24-lace-ball).
 *
 *   planBall(design)          → the ball round by round, tried on its balloon: its size, thread, warnings, and the written pattern (0.5 to 5 s)
 *   sketchBall(design)        → the same with the pencil only: quick, its size good to about 5 %
 *   BALL_STYLES               starting points, one design each
 *   randomBall(seed, keep)    "Surprise me" (not frozen yet); randomPlan: the same, worked out already
 *   WAYS, FORMS, PICOTS, TWO_COLOURS   what goes with which idea
 */
export * from './types';
export { planBall, sketchBall, SIZES, tautOver } from './plan';
export { BALL_STYLES, ballStyle, type BallStyle } from './styles';
export { ballFaults, randomBall, randomPlan, solidity, type BallKeep } from './generate';
export { LOOPS_IN_TURN, RIBBON_TURNS } from './spiral';
export { BALLOON_WARNING } from './text';
export { around } from './model';
