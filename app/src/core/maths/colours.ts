/** Yarns that go together: the main colour, the one beside it, and more for pieces of many parts. */
import type { Yarn } from './types';

export interface ColourSet { id: string; label: string; yarns: readonly (readonly [string, string])[] }
export const COLOUR_SETS: readonly ColourSet[] = [
  { id: 'lagoon', label: 'Lagoon', yarns: [['Sea green', '#4fb3a5'], ['Sunflower', '#f2b33d'], ['Coral', '#ec7063'], ['Lilac', '#a98bd0'], ['Sky', '#6fb4dc'], ['Sand', '#d8c9ab']] },
  { id: 'reef', label: 'Reef', yarns: [['Coral', '#ee7a68'], ['Sea green', '#3aa6a0'], ['Sunflower', '#f2b33d'], ['Lilac', '#a98bd0'], ['Blush', '#f4a7a0'], ['Sand', '#cfc0a5']] },
  { id: 'berry', label: 'Berry', yarns: [['Raspberry', '#c9446a'], ['Cream', '#f3e7d0'], ['Plum', '#7c4a7d'], ['Rose', '#e79aa8'], ['Moss', '#8fa66a'], ['Oat', '#d9cbb2']] },
  { id: 'nordic', label: 'Nordic', yarns: [['Ink blue', '#3d5a80'], ['Snow', '#f4f1ea'], ['Red', '#c8443f'], ['Ice', '#a9c9dc'], ['Grey', '#9aa3ab'], ['Stone', '#c4bdb1']] },
  { id: 'meadow', label: 'Meadow', yarns: [['Leaf', '#7fae5b'], ['Daisy', '#f6e27f'], ['Poppy', '#e2583e'], ['Cornflower', '#6c8fd0'], ['Clover', '#c78fc4'], ['Bark', '#a98f73']] },
  { id: 'dusk', label: 'Dusk', yarns: [['Violet', '#7d6bb5'], ['Apricot', '#f3a76b'], ['Midnight', '#34416b'], ['Pink', '#e48fb1'], ['Mint', '#9fd3c0'], ['Taupe', '#b7a99a']] },
];
export const yarnsOf = (id: string): Yarn[] => (COLOUR_SETS.find((s) => s.id === id) ?? COLOUR_SETS[0]).yarns.map(([name, hex], k) => ({ key: 'ABCDEF'[k], name, hex }));
