/**
 * Hats worked from the crown down.
 *
 *   planHat(design)        → the hat round by round, its size, how far it is from what was asked, warnings, text
 *   HEAD_SIZES / easeFor   head sizes (docs/hats/principles.md) and ease
 *   onHeads(cm, brim)      how a hat of that circumference sits on each named head
 *   HAT_STYLES             starting points, one design each
 *   randomHat(seed, keep)  "Surprise me"
 *   hatYarns()             yarns offered for hats
 */
export * from './types';
export * from './sizes';
export { crownCounts, crownRounds, steadyRate } from './crown';
export { planHat, hatText, brimRound, WARN_PCT, REFUSE_PCT, TIDY_PCT, SLOUCH, TEXTURE_ROWS, usualLength } from './plan';
export { EAR_AT, FLAP_DEEP, FLAP_DEPTH, FLAP_WIDE, FLAP_WIDTH, flapsBarred, flapsOf, tiesAllowed } from './flaps';
export { flapExamples } from './flapExamples';
export { HAT_STYLES, hatStyle, type HatStyle, type StyleId } from './styles';
export { hatYarn, hatYarns } from './yarns';
export { colorGap, hatFaults, HAT_GENERATOR_VERSION, HAT_PALETTES, onlyUsed, randomHat, type HatKeep } from './generate';
