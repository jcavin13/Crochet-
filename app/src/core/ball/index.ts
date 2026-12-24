/**
 * Lace balls: ornament balls in fine cotton, stiffened over a balloon (docs/audit/2026-12-24-lace-ball).
 *
 *   planBall(design)          → the ball round by round, its size, thread, warnings, and the written pattern
 *   BALL_STYLES               starting points, one design each
 *   randomBall(seed, keep)    "Surprise me" (not frozen yet)
 *   WAYS, FORMS, PICOTS       what goes with which idea
 */
export * from './types';
export { planBall, SIZES, tautOver } from './plan';
export { BALL_STYLES, ballStyle, type BallStyle } from './styles';
export { ballFaults, randomBall, solidity, type BallKeep } from './generate';
export { LOOPS_IN_TURN, RIBBON_TURNS } from './spiral';
export { BALLOON_WARNING } from './text';
export { around } from './model';
