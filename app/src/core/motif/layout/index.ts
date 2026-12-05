/**
 * Motif layout planner core (pure TS, no DOM). See ./README.md.
 *
 *   planLayout(spec, designs, params, yarn?) → slots, contacts, placements, compat, totals,
 *                                              yarn (YarnEstimate), joining, border, size, warnings
 *   TILINGS, PROJECT_TEMPLATES, JOIN_METHODS, BORDER_ROUNDS, COLORWAY_GENS
 *   suggestLayouts(designs, constraints), generateColorways(design, palette, gen)
 *   sampleMotifs(paramsId) — built-in sample MotifDesigns (also test fixtures)
 */
export * from './spec';
export * from './tilings';
export * from './geometry';
export * from './colorways';
export * from './placement';
export * from './compat';
export * from './join';
export * from './border';
export * from './plan';
export * from './templates';
export * from './samples';
export * from './state';
export * from './sheet';
export * from './compressSteps';
export * from './emit';
export * from './compiled';
export type { Slot, LayoutContact, Placement } from './model';
