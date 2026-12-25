/**
 * Animals: parts worked in rounds, and where to sew each one.
 *
 *   animal(species, over?)   a design as it comes
 *   planAnimal(design)       → every part round by round, the sewing up, the pattern text
 */
export * from './types';
export { animal, coloursOf, kindOf, LOOKS, LOW, ROLE_KEY, type Look } from './looks';
export { needsOf, type Needs } from './needs';
export { ANIMAL_GENERATOR_VERSION, randomAnimal, type AnimalKeep } from './random';
export { setsOf, type ColourSet } from './sets';
export { planAnimal } from './plan';
export { choose, offersOf, refusal, settled, type Choice, type LeftOut, type Offers } from './choices';
export { animalInTerms, animalText } from './text';
