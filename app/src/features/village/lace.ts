/** Lace trees of the app's own ornament designer, as texts of their own here: what stands in a village does not change when the designer does. */
import candy from './lace/candy-tree.cro?raw';
import petticoat from './lace/petticoat-tree.cro?raw';
import fir from './lace/snowy-fir.cro?raw';
import type { TextPiece } from '@/core/village';

const piece = (title: string, text: string): TextPiece => ({ what: 'text', title, text, from: 'Lace tree on a paper cone', yarnId: 'thread-10_1.5mm' });
export const LACE_TREES: readonly { id: string; piece: TextPiece }[] = [
  { id: 'petticoat', piece: piece('Petticoat tree', petticoat) }, { id: 'snowy-fir', piece: piece('Snowy lace fir', fir) }, { id: 'candy', piece: piece('Candy tree', candy) },
];
