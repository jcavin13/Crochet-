/**
 * Breeding: two parents, a litter of six, and a family tree.
 *
 *   animalLitter(a, b, number)  → six animals, one after the other
 *   doilyLitter(a, b, number)   → six doilies, solved round by round so that they lie flat
 *   birthOf(id), treeOf(id)     → where one comes from: its id says it all
 */
export * from './kin';
export { animalLitter, firstAnimal, type AnimalBaby, type AnimalKin, type AnimalWish } from './animals';
export { kindName, PET_NAMES } from './names';
export { doilyLitter, DOILY_THREAD, FIRST_DOILIES, firstDoily, surpriseId, type DoilyBaby, type DoilyKin, type DoilyWish } from './doilies';
