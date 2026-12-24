/**
 * Crochet along (docs/crochet_along.md): where the work is in the stitch graph, what the screen says
 * and shows there. Pure: no DOM, no drawing.
 *
 *   placeAt(list, graph, nodeIndex)     → what is made now, what is done, what comes next, what it goes into
 *   advance / back                      → the two taps
 *   sayPlace(graph, list, place, terms) → the step in words and in abbreviations, the count, what comes next
 *   roundEnd(pattern, r, terms, line)   → the end of a round: the count and what to do
 *   whereToLook(graph, r, got)          → "my count is different"
 *   seatAt / viewAt (view.ts)           → how the chart is turned so that the work is always in the same spot
 */
export { placeAt, runAt, advance, back, intoOf, RUN_MIN, CHAIN_RUN_MIN } from './place';
export type { Place, Range, Run, Into } from './place';
export { sayPlace, stepSaid, positionAt, roundName, runText, reaches } from './say';
export type { AlongText, Said, Position } from './say';
export { inWords, inWordsLow, fullName, leftOver } from './words';
export { roundEnd, startingChain, startingChainSaid } from './ends';
export type { RoundEnd, Todo, TodoKind } from './ends';
export { whereToLook, roundFacts } from './different';
export type { Hint, RoundFacts } from './different';
export { seatAt, seatsOf, turnsOver } from './view';
export type { Seat, Hand } from './view';
