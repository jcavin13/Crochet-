/**
 * Presets of the doily designer for the round types of designers round 3 (round catalogue #4, #5,
 * #6, #9; vintage/catalogue3.ts): one design each, on engine 6 (the symmetry declared is the symmetry
 * the stitches have), every round flat by the real check and mirror-symmetric (round3.test.ts).
 */
import type { DoilySpec, MotifId, RoundSpec } from '../types';

const R = (motif: MotifId, params?: RoundSpec['params']): RoundSpec => ({ motif, ...(params ? { params } : {}) });
const dc = () => R('solid', { st: 'dc' });

export interface Catalogue3Preset {
  id: string;
  label: string;
  blurb: string;
  /** the layer of the round catalogue the preset shows */
  layer: 'lily' | 'starlattice' | 'insertion' | 'spikegather';
  spec: DoilySpec;
}

export const CATALOGUE3_PRESETS: Catalogue3Preset[] = [
  {
    id: 'cat3-lily', label: 'Lily wheel', layer: 'lily',
    blurb: 'After the Lily Doily (Clark 1915, No. 240): a solid treble centre, then blocks that narrow a stitch each side every round while the gore between them grows a spoke, three loops and a lily of double trebles crowned with clusters.',
    spec: { title: 'Lily wheel', symmetry: 8, mirror: true, engine: 6, rounds: [R('hub', { form: 'disc' }), dc(), dc(), dc(), dc(), R('lily', { rounds: 4 }), R('filler', { st: 'sc' })] },
  },
  {
    id: 'cat3-starlattice', label: 'Star lattice', layer: 'starlattice',
    blurb: 'After the Star Centerpiece (Clark 1915, No. 210): wedges of trebles that lose a stitch each side every round while a lattice of double-treble columns and picot bars opens between them, a new V in the middle each round.',
    spec: { title: 'Star lattice', symmetry: 8, mirror: true, engine: 6, rounds: [R('hub', { form: 'disc' }), dc(), dc(), dc(), dc(), dc(), R('starlattice', { rounds: 3, width: 8, inc: 4 }), R('filler', { st: 'sc' })] },
  },
  {
    id: 'cat3-insertion', label: 'Insertion wheel', layer: 'insertion',
    blurb: 'After the doily of Fig. 13 (The Priscilla Crochet Book: Centrepieces and Doilies, 1915): six radial insertion columns carried round after round, each group in the space below it, with a net between them whose sc blocks grow and shrink into little diamonds.',
    spec: { title: 'Insertion wheel', symmetry: 6, mirror: true, engine: 6, rounds: [R('hub', { form: 'disc' }), dc(), dc(), dc(), dc(), dc(), dc(), R('insertion', { rounds: 3, ground: 2 }), R('filler', { st: 'sc' })] },
  },
  {
    id: 'cat3-spikegather', label: 'Gathered spikes', layer: 'spikegather',
    blurb: 'After the point medallion of The Rundall Book (1915), Fig. 14: a treble wheel widened into blocks, each then gathered into one spike between long loops — a solid wheel turned into a star — with a picot-loop edge.',
    spec: { title: 'Gathered spikes', symmetry: 8, mirror: true, engine: 6, rounds: [R('hub', { form: 'disc' }), dc(), dc(), dc(), R('spikegather'), R('filler', { st: 'sc' }), R('picotloops')] },
  },
];
