// Example projects: #/motifs?tab=layout&demo=<id> loads one (screenshots, "start from an
// example"). Built from the sample motifs so they work without saved designs.
import {
  DEFAULT_PALETTE, DEFAULT_SPEC, generateColorways, sampleMotifs, type ColorwayGen, type LayoutSpec,
} from '@/core/motif/layout';
import type { MotifColor } from '@/core/motif/types';

const s = (id: string) => sampleMotifs().find((d) => d.id === id)!;
const cws = (id: string, palette: MotifColor[], g: ColorwayGen) => generateColorways(s(id), palette, g);

const SEA: MotifColor[] = [
  { key: 'A', name: 'Foam', hex: '#e6f2ef' }, { key: 'B', name: 'Sea glass', hex: '#9fd3c7' }, { key: 'C', name: 'Teal', hex: '#3d8f8a' },
  { key: 'D', name: 'Petrol', hex: '#1f5f6b' }, { key: 'E', name: 'Sand', hex: '#efe6d2' }, { key: 'F', name: 'Coral', hex: '#e07a5f' },
];
const SUNSET: MotifColor[] = [
  { key: 'A', name: 'Butter', hex: '#f6d98b' }, { key: 'B', name: 'Apricot', hex: '#f3a96b' }, { key: 'C', name: 'Coral', hex: '#e76f51' },
  { key: 'D', name: 'Berry', hex: '#a23e6b' }, { key: 'E', name: 'Cream', hex: '#f6efe2' }, { key: 'F', name: 'Plum', hex: '#5b2a4f' },
];

export const LAYOUT_DEMOS: { id: string; name: string; spec: () => LayoutSpec; step?: number }[] = [
  {
    id: 'granny-throw', name: 'Granny-square throw, 4 colourways',
    spec: () => ({
      ...DEFAULT_SPEC, name: 'Granny-square throw', region: { kind: 'rect', cols: 8, rows: 10 }, palette: DEFAULT_PALETTE,
      kinds: { A: { designs: [{ id: 'sample:granny', weight: 1, colorways: cws('sample:granny', DEFAULT_PALETTE, { kind: 'rotate', count: 4, seed: 1, outer: 'E', colors: ['A', 'B', 'C', 'D', 'F'] }) }], blocks: 'checkerboard' } },
      placement: { rule: 'no-adjacent', seed: 11 }, join: { method: 'sc-ridge', color: 'E' },
      border: { enabled: true, rounds: [{ kind: 'sc', color: 'E' }, { kind: 'dc', color: 'C' }, { kind: 'sc', color: 'E' }] },
    }),
  },
  {
    id: 'hex', name: 'Honeycomb with half hexagons',
    spec: () => ({
      ...DEFAULT_SPEC, name: 'Sea-glass honeycomb', tiling: 'hex-pointy', region: { kind: 'rect', cols: 7, rows: 9 }, options: { straighten: true }, palette: SEA,
      kinds: { A: { designs: [{ id: 'sample:hexagon', weight: 1, colorways: cws('sample:hexagon', SEA, { kind: 'shuffle', count: 5, seed: 3, outer: 'E', colors: ['A', 'B', 'C', 'D', 'F'] }) }], blocks: 'checkerboard' } },
      placement: { rule: 'no-adjacent', seed: 4 }, join: { method: 'slst', color: 'E' },
      border: { enabled: true, rounds: [{ kind: 'sc', color: 'E' }, { kind: 'sc', color: 'D' }] },
    }),
  },
  {
    id: 'octagon', name: 'Octagons and small squares',
    spec: () => ({
      ...DEFAULT_SPEC, name: 'Octagon throw', tiling: 'oct-square', region: { kind: 'rect', cols: 5, rows: 6 }, options: { straighten: true }, palette: SUNSET,
      kinds: {
        O: { designs: [{ id: 'sample:octagon', weight: 1, colorways: cws('sample:octagon', SUNSET, { kind: 'fixed-centre', count: 4, seed: 2, outer: 'E', colors: ['A', 'B', 'C', 'D'] }) }], blocks: 'checkerboard' },
        S: { designs: [{ id: 'sample:small-square', weight: 1, colorways: [{ id: 'cw1', name: 'Colourway 1', map: { A: 'F', B: 'D', C: 'F', D: 'D', E: 'E' } }] }], blocks: 'checkerboard' },
      },
      placement: { rule: 'no-adjacent', seed: 2 }, join: { method: 'whip-blo', color: 'E' },
      border: { enabled: true, rounds: [{ kind: 'sc', color: 'E' }, { kind: 'dc', color: 'F' }, { kind: 'picot', color: 'E' }] },
    }),
  },
  {
    id: 'bunting', name: 'Triangle bunting',
    spec: () => ({
      ...DEFAULT_SPEC, name: 'Party bunting', template: 'bunting', tiling: 'bunting', region: { kind: 'rect', cols: 9, rows: 1 }, options: { gapMm: 35 }, palette: DEFAULT_PALETTE,
      kinds: { A: { designs: [{ id: 'sample:triangle', weight: 1, colorways: cws('sample:triangle', DEFAULT_PALETTE, { kind: 'scrappy', count: 6, seed: 5, outer: 'E' }) }], blocks: 'checkerboard' } },
      placement: { rule: 'no-adjacent', seed: 1 }, join: { method: 'cord', color: 'F' }, border: { enabled: false, rounds: [] },
    }),
  },
  {
    id: 'jayg', name: 'Join as you go', step: 3,
    spec: () => ({
      ...DEFAULT_SPEC, name: 'JAYG baby blanket', region: { kind: 'rect', cols: 6, rows: 7 }, palette: DEFAULT_PALETTE,
      kinds: { A: { designs: [{ id: 'sample:granny', weight: 1, colorways: cws('sample:granny', DEFAULT_PALETTE, { kind: 'fixed-centre', count: 3, seed: 1, outer: 'E', colors: ['A', 'B', 'C', 'D'] }) }], blocks: 'checkerboard' } },
      placement: { rule: 'diagonal', seed: 1 }, join: { method: 'jayg', color: 'E' },
      border: { enabled: true, rounds: [{ kind: 'sc', color: 'E' }, { kind: 'shell', color: 'B' }] },
    }),
  },
  {
    id: 'granny-3x3', name: '3 × 3 granny squares, joined as you go, with a border',
    spec: () => ({
      ...DEFAULT_SPEC, name: 'Granny 3 × 3 (join as you go)', region: { kind: 'rect', cols: 3, rows: 3 }, palette: DEFAULT_PALETTE,
      kinds: { A: { designs: [{ id: 'sample:granny', weight: 1, colorways: cws('sample:granny', DEFAULT_PALETTE, { kind: 'rotate', count: 3, seed: 2, outer: 'E', colors: ['A', 'B', 'C', 'D'] }) }], blocks: 'checkerboard' } },
      placement: { rule: 'no-adjacent', seed: 3 }, join: { method: 'jayg', color: 'E' },
      border: { enabled: true, rounds: [{ kind: 'sc', color: 'E' }, { kind: 'sc', color: 'F' }] },
    }),
  },
  {
    id: 'granny-3x4', name: '3 × 4 granny squares, joined as you go, with a border',
    spec: () => ({
      ...DEFAULT_SPEC, name: 'Granny 3 × 4 (join as you go)', region: { kind: 'rect', cols: 3, rows: 4 }, palette: DEFAULT_PALETTE,
      kinds: { A: { designs: [{ id: 'sample:granny', weight: 1, colorways: cws('sample:granny', DEFAULT_PALETTE, { kind: 'rotate', count: 3, seed: 2, outer: 'E', colors: ['A', 'B', 'C', 'D'] }) }], blocks: 'checkerboard' } },
      placement: { rule: 'no-adjacent', seed: 3 }, join: { method: 'jayg', color: 'E' },
      border: { enabled: true, rounds: [{ kind: 'sc', color: 'E' }, { kind: 'sc', color: 'F' }] },
    }),
  },
  {
    id: 'hex-halves', name: 'Granny hexagons with half hexagons and a border',
    spec: () => ({
      ...DEFAULT_SPEC, name: 'Honeycomb with half hexagons', tiling: 'hex-pointy', region: { kind: 'rect', cols: 4, rows: 4 }, options: { straighten: true }, palette: SEA,
      kinds: {
        A: { designs: [{ id: 'sample:granny-hexagon', weight: 1, colorways: cws('sample:granny-hexagon', SEA, { kind: 'shuffle', count: 4, seed: 5, outer: 'E', colors: ['A', 'B', 'C', 'D', 'F'] }) }], blocks: 'checkerboard' },
        'A/half': { designs: [{ id: 'sample:granny-hexagon-half', weight: 1, colorways: [] }], blocks: 'checkerboard' },
      },
      placement: { rule: 'no-adjacent', seed: 4 }, join: { method: 'jayg', color: 'E' },
      border: { enabled: true, rounds: [{ kind: 'sc', color: 'E' }, { kind: 'sc', color: 'D' }] },
    }),
  },
  {
    // 3.6.3.6: hexagons (stitch corners) and triangles (ch-2 corners) seamed — a corner is one seam point
    id: 'trihex-seamed', name: 'Hexagons and triangles (3.6.3.6), sc seams',
    spec: () => ({
      ...DEFAULT_SPEC, name: 'Trihexagonal throw (sc seams)', tiling: 'trihex', region: { kind: 'rect', cols: 3, rows: 3 }, palette: SUNSET,
      kinds: {
        H: { designs: [{ id: 'sample:hexagon', weight: 1, colorways: cws('sample:hexagon', SUNSET, { kind: 'rotate', count: 3, seed: 2, outer: 'E', colors: ['A', 'B', 'C', 'D'] }) }], blocks: 'checkerboard' },
        T: { designs: [{ id: 'sample:triangle-small', weight: 1, colorways: [] }], blocks: 'checkerboard' },
      },
      placement: { rule: 'no-adjacent', seed: 2 }, join: { method: 'sc-ridge', color: 'E' },
      border: { enabled: false, rounds: [] },
    }),
  },
  {
    // a honeycomb edge: outer corners increase, inner corners decrease (sc2tog / dc3tog over inner corner)
    id: 'honeycomb-border', name: 'Honeycomb with a border (inner-corner decreases)',
    spec: () => ({
      ...DEFAULT_SPEC, name: 'Honeycomb with a border', tiling: 'hex-pointy', region: { kind: 'rect', cols: 3, rows: 2 }, palette: SEA,
      kinds: { A: { designs: [{ id: 'sample:hexagon', weight: 1, colorways: cws('sample:hexagon', SEA, { kind: 'shuffle', count: 3, seed: 3, outer: 'E', colors: ['A', 'B', 'C', 'D'] }) }], blocks: 'checkerboard' } },
      placement: { rule: 'no-adjacent', seed: 4 }, join: { method: 'jayg', color: 'E' },
      border: { enabled: true, rounds: [{ kind: 'sc', color: 'E' }, { kind: 'dc', color: 'C' }, { kind: 'sc', color: 'E' }] },
    }),
  },
  {
    // two squares whose sides do not offer the same join points: a compile error with its fix
    id: 'mismatch', name: 'Two squares that do not join stitch for stitch', step: 1,
    spec: () => ({
      ...DEFAULT_SPEC, name: 'Mixed squares (check the joins)', region: { kind: 'rect', cols: 3, rows: 2 }, palette: DEFAULT_PALETTE,
      kinds: { A: { designs: [{ id: 'sample:granny', weight: 1, colorways: [] }, { id: 'current', weight: 1, colorways: [] }], blocks: 'checkerboard' } },
      placement: { rule: 'no-adjacent', seed: 1 }, join: { method: 'sc-ridge', color: 'E' },
      border: { enabled: true, rounds: [{ kind: 'sc', color: 'E' }] },
    }),
  },
];

export const LAYOUT_DEMO_BY_ID = Object.fromEntries(LAYOUT_DEMOS.map((d) => [d.id, d]));
