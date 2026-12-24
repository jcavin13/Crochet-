/**
 * Stiffened lace on forms: bells, eggs, icicles, trees, angels and lantern covers, on the same principle as the lace balls (docs/lace-forms).
 *
 *   planForm(design)    → round by round, tried on its form: its size, thread, warnings and the written pattern (1 to 15 s)
 *   FORM_STYLES         starting points
 *   shape.ts            the forms themselves: header `form:`, profiles, the card to cut out
 */
export * from './types';
export { cardOf, formText, neckOf, outline, parseForms, Profile, scaled, slope, type CardCut, type FormKind, type FormSpec } from './shape';
export { formsOf, planForm, planPiece } from './plan';
export { FORM_STYLES, formStyle, type FormStyle } from './styles';
export { fitted, formPatternText, makingForm, makingUp, SHAPE_WORDS, sizeWords } from './text';
