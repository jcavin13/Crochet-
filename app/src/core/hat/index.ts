/**
 * Hats worked from the crown down.
 *
 *   planHat(design)        → the hat round by round, its size, how far it is from what was asked, warnings, text
 *   HEAD_SIZES / easeFor   head sizes (docs/hats/principles.md) and ease
 *   onHeads(cm, brim)      how a hat of that circumference sits on each named head
 *   HAT_STYLES             starting points, one design each
 */
export * from './types';
export * from './sizes';
export { crownCounts, crownRounds, steadyRate } from './crown';
export { planHat, hatText, WARN_PCT, REFUSE_PCT, TIDY_PCT, SLOUCH, TEXTURE_ROWS } from './plan';
export { HAT_STYLES, hatStyle, type HatStyle, type StyleId } from './styles';
