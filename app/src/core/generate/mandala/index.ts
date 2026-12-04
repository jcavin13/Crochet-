/**
 * Mandala mode of the designer (pure TS): a doily engine with dense textured rounds and a colour
 * per round.
 *
 *   generateMandala(spec, params) → doily result + colours, yarn per colour, symmetry
 *   randomMandala(seed, constraints)                      seeded "surprise me", sized to a diameter
 *   MANDALA_PRESETS, MANDALA_PALETTES, COLOR_PLANS        data
 *   biggerMandala / smallerMandala / recolourPlan         layer-stack helpers
 */
export type * from './types';
export { generateMandala, planMandala, engineSpec, planColors, defaultMandalaTitle } from './generate';
export { randomMandala, biggerMandala, smallerMandala, edgeStart, HEAVY, EDGES } from './random';
export type { MandalaConstraints } from './random';
export { MANDALA_PRESETS } from './presets';
export type { MandalaPreset } from './presets';
export {
  MANDALA_PALETTES, COLOR_PLANS, DEFAULT_MANDALA_PALETTE, KEYS, paletteOf, paletteById, planRoundColors, roundColorsOf, colorsHeader, recolourPlan, isLight,
} from './colors';
export type { MandalaPalette } from './colors';
export { MANDALA_ORDER, MANDALA_GRAMMAR, MANDALA_EDGES, MANDALA_CONTINUATIONS, MANDALA_CENTRES } from './suggest';
export { petalItems, LOOP_WORD } from './rounds';
