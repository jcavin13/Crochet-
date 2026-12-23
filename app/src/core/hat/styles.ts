/** Starting points of the hat designer: seven original designs, each made for any head (`size` is only where it starts). */
import type { HatColor, HatDesign } from './types';

export type StyleId = 'beanie' | 'watch-cap' | 'slouchy' | 'bucket' | 'sun' | 'winter' | 'baby';
export interface HatStyle { id: StyleId; label: string; blurb: string; design: HatDesign }

const c = (key: string, name: string, hex: string): HatColor => ({ key, name, hex });
const WORSTED = 'worsted-4_5.0mm', DK = 'dk-3_4.0mm';

export const HAT_STYLES: readonly HatStyle[] = [
  {
    id: 'beanie', label: 'Beanie', blurb: 'A close, plain hat with two thin stripes above the edge.',
    design: {
      title: 'Two-stripe beanie', size: 'adult-m', fit: 'regular', yarnId: WORSTED, stitch: 'hdc', crown: 'round', brim: 'plain',
      colors: [c('A', 'Slate', '#4f6272'), c('B', 'Oat', '#eadfc8')],
      stripes: [{ color: 'B', at: 0.62, rounds: 1 }, { color: 'B', at: 0.86, rounds: 1 }],
    },
  },
  {
    id: 'watch-cap', label: 'Folded-rib cap', blurb: 'A short cap with a deep rib folded up.',
    design: {
      title: 'Harbour cap', size: 'adult-l', fit: 'snug', yarnId: WORSTED, stitch: 'hdc', crown: 'star', brim: 'folded', rib: 2,
      colors: [c('A', 'Navy', '#2f4460')],
    },
  },
  {
    id: 'slouchy', label: 'Slouchy hat', blurb: 'Long and full, drawn in to a narrow rib.',
    design: {
      title: 'Low tide slouchy', size: 'adult-m', fit: 'slouchy', yarnId: DK, stitch: 'dc', crown: 'spiral', brim: 'rib', rib: 1,
      colors: [c('A', 'Sea', '#4e8a8b'), c('B', 'Sand', '#e3d3b0'), c('C', 'Deep water', '#2c5563')],
      stripes: [{ color: 'B', at: 0.3, rounds: 1 }, { color: 'C', at: 0.62, rounds: 1 }],
    },
  },
  {
    id: 'bucket', label: 'Bucket hat', blurb: 'Flat top, straight sides and a sloping brim.',
    design: {
      title: 'Orchard bucket hat', size: 'adult-m', fit: 'regular', yarnId: WORSTED, stitch: 'sc', crown: 'round', brim: 'bucket',
      colors: [c('A', 'Leaf', '#7d9a5b'), c('B', 'Cream', '#f2e9d5')], stripes: [{ color: 'B', at: 0.8, rounds: 3 }],
    },
  },
  {
    id: 'sun', label: 'Sun hat', blurb: 'A wide brim that stands out all round.',
    design: {
      title: 'Meadow sun hat', size: 'adult-m', fit: 'regular', yarnId: WORSTED, stitch: 'sc', crown: 'round', brim: 'sun',
      colors: [c('A', 'Straw', '#dcc58e'), c('B', 'Poppy', '#c2573f')], stripes: [{ color: 'B', at: 0.9, rounds: 4 }],
    },
  },
  {
    id: 'winter', label: 'Textured winter hat', blurb: 'Two bands of texture over a rib: bobbles and a basket weave.',
    design: {
      title: 'First frost hat', size: 'adult-m', fit: 'regular', yarnId: WORSTED, stitch: 'hdc', crown: 'round', brim: 'rib', rib: 1, brimDepth: 0.75,
      colors: [c('A', 'Berry', '#93384c'), c('B', 'Snow', '#f3efe6')],
      textures: [{ kind: 'bobbles', at: 0.35, rows: 1, color: 'B' }, { kind: 'basket', at: 0.75, rows: 2 }],
    },
  },
  {
    id: 'baby', label: 'Baby cap', blurb: 'A small soft cap with a rolled edge.',
    design: {
      title: 'Little acorn cap', size: 'baby', fit: 'regular', yarnId: DK, stitch: 'hdc', crown: 'round', brim: 'rolled',
      colors: [c('A', 'Acorn', '#b98a5e'), c('B', 'Milk', '#f5eee0')], brimColor: 'B',
    },
  },
];

export const hatStyle = (id: StyleId): HatStyle => HAT_STYLES.find((s) => s.id === id)!;
