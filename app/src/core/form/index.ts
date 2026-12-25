/**
 * Stiffened lace on forms: bells, eggs, icicles, trees, angels and lantern covers, on the same principle as the lace balls (docs/lace-forms).
 *
 *   planForm(design)    → round by round, tried on its form: its size, thread, warnings and the written pattern (1 to 15 s)
 *   FORM_STYLES         starting points
 *   shape.ts            the forms themselves: header `form:`, profiles, the card to cut out
 */
export * from './types';
export { cardOf, formText, neckOf, outline, parseForms, Profile, scaled, slope, type CardCut, type FormKind, type FormSpec } from './shape';
export { formsOf, onTriedForm, planForm, planPiece, sketchForm } from './plan';
export { FORM_STYLES, formStyle, type FormStyle } from './styles';
export { dressForm, fitted, formPatternText, LED_ONLY, makingForm, makingUp, NOT_A_TOY, pieceText, SHAPE_WORDS, sizeWords } from './text';
export { cannot, certainForm, edgesFor, formLiesWell, formsNearBy, formThreads, ideasFor, leastIn, LOOK_FOR, MEASURES, nearestForm, ordersFor, sizeFor, takesSecond, tooLarge, VARIANTS, withForm, type Measure } from './choices';
export { drawForm, drawnFrom, FORM_GENERATOR_VERSION, formFaults, nameWord, randomForm, type FormKeep } from './generate';
export { BARS, cardSheets, ringSheet, SHEET, sheetsOf, type CardSheet, type RingSheet, type Sheet } from './sheets';
