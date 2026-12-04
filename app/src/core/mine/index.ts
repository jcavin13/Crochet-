/**
 * core/mine — technique mining of the pattern corpus (pure TS; runs in node and the browser).
 *
 *   roundSignature(graph, r, seqs)   a round reduced to its repeat unit, structure vs numbers
 *   mineCorpus(files), transitions() techniques with provenance, what follows what
 *   designerKeys(), coverageOf()     what the designer's motifs make ("covered" is computed)
 *   reconstruct(), compareReconstruction()  "after …" presets and how close they come
 *   vintageSpec(), moreLike()        the vintage-style sampler over the mined priors
 *   loadCatalogue()                  the shipped catalogue.json (lazy: its own chunk)
 *
 * The report and the catalogue are written by `npm run mine:corpus` (scripts/mine-corpus.ts).
 */
export { roundSignature, unitWords, heightClass, plainOf, tokenStructure, compressRuns } from './signature';
export type { RoundSig, Token, GItem, Into } from './signature';
export { nameKey, describeTechnique, featuresOf, FAMILY_WORDS } from './names';
export type { Family, Features } from './names';
export { mineCorpus, minePattern, transitions, keyId, provenance, slugOf } from './corpus';
export type { CorpusFile, Mining, MinedPattern, MinedPiece, MinedRound, Technique, Transitions, Occurrence, Range } from './corpus';
export { reconstruct, compareReconstruction, symmetryFor, sourceSignatures } from './reconstruct';
export type { Reconstruction, Comparison, Match, RoundMatch } from './reconstruct';
export { vintageSpec, moreLike } from './vintage';
export type { VintageOptions } from './vintage';
export { buildCatalogue, unitEntries } from './catalogue';
export type { Catalogue, CatTechnique, CatPattern, CatRecon, LayerPriors } from './catalogue';

export { loadCatalogue } from './load';
