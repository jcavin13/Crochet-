/**
 * Animals: parts worked in rounds, and where to sew each one.
 *
 *   animal(species, over?)   a design as it comes
 *   planAnimal(design)       → every part round by round, the sewing up, the pattern text
 */
export * from './types';
export { animal, LOOKS, ROLE_KEY, type Look } from './looks';
export { planAnimal, settled } from './plan';
export { animalText } from './text';
