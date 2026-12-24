/**
 * Which ideas suit a shape, and with how many repeats round it. Found by working every idea out on every shape at a usual size with every
 * number of repeats (2026-12-24, 700 tries): those that lie well, or nearly, and look like something, are offered; the rest is not.
 * (Rows of fans round a jar: `ordersFor` picks those that go round it.)
 */
import type { Edge, FormDesign, FormIdea, Shape } from './types';

const SUITED: Readonly<Record<Shape, readonly (readonly [FormIdea, readonly number[]])[]>> = {
  tree: [['boughs', [6, 8]], ['garland', [4, 5, 6]], ['tiers', [4, 5, 6]], ['twist', [4, 5, 6, 7, 8]], ['petals', [5, 6]], ['web', [4, 5, 6]], ['diamonds', [4, 5, 6]], ['chequers', [4, 5, 6]], ['ribs', [4, 5, 6]], ['fans', [4, 5, 7, 8]], ['leaves', [4, 5, 6, 7, 8]], ['swirl', [4, 5, 6, 7, 8]], ['berries', [4, 5, 6, 7, 8]]],
  bell: [['petals', [6, 7, 8, 9, 10]], ['web', [6, 7, 8, 9, 10]], ['fans', [6, 7, 8, 10]], ['star', [6]], ['diamonds', [6, 7, 8, 9, 10]], ['chequers', [6, 7, 8, 9, 10]], ['pineapple', [7, 8, 9]], ['leaves', [6, 7, 8, 9, 10]], ['swirl', [6, 7, 8, 9, 10]], ['twist', [6, 7, 8, 9, 10]], ['puffs', [6, 7, 8, 9, 10]], ['berries', [6, 7, 8, 9, 10]]],
  egg: [['star', [6, 7]], ['petals', [6, 7, 8, 9]], ['fans', [6, 8, 9]], ['wheel', [6, 7]], ['diamonds', [6, 7, 8, 9]], ['chequers', [6, 7, 8, 9]], ['web', [6, 7, 9]], ['twist', [6, 7, 8, 9]], ['ropes', [7, 8, 9]], ['leaves', [7, 9]], ['swirl', [6, 7, 8, 9]], ['puffs', [6, 7, 8, 9]], ['berries', [6, 7, 8, 9]]],
  icicle: [['twist', [2, 3, 4, 5]], ['ropes', [3, 4, 5]], ['ribs', [2, 3]], ['garland', [2, 3, 4]], ['fans', [2, 3, 4, 5]], ['berries', [2, 3, 4, 5]], ['swirl', [2, 4, 5]], ['chequers', [2, 3]]],
  lantern: [['belt', [3]], ['arches', [3, 5, 6, 12]], ['diamonds', [4, 5, 6]], ['boughs', [5, 6, 7, 8, 9, 10, 11, 12, 13, 14]], ['web', [4, 6, 8, 12]], ['chequers', [3, 4, 6]], ['petals', [3, 4, 6, 10]], ['ribs', [3, 4, 5]], ['garland', [5, 6, 8]]],
  angel: [['ribs', [5, 6, 7, 8]], ['boughs', [6]], ['petals', [5, 6, 7, 8]], ['garland', [5, 6, 7, 8]], ['tiers', [5, 6, 7]], ['diamonds', [5, 6]], ['chequers', [5, 6, 7, 8]], ['arches', [5, 6, 7]]],
};
export const suitedTo = (shape: Shape) => SUITED[shape];

/** Repeats, edge and size that an idea lies well in on a shape: worked out in cotton no. 10, one for every idea (tested with FORMS=all). */
export interface Known { order: number; edge: Edge; size: FormDesign['size']; form?: number; flare?: number }
const known = (size: FormDesign['size'], bell = false) => (order: number, edge: Edge, more: Partial<Known> = {}): Known => ({ order, edge, size, ...(bell && edge !== 'fans' ? { flare: 1 } : {}), ...more });
const KNOWN: Readonly<Record<Shape, Partial<Record<FormIdea, Known>>>> = {
  tree: ((at) => ({ boughs: at(6, 'loops', { size: { wide: 84, high: 128 } }), garland: at(6, 'scallops'), tiers: at(6, 'flounce'), twist: at(4, 'points'), petals: at(6, 'scallops'), web: at(6, 'scallops'), diamonds: at(6, 'scallops'), chequers: at(6, 'scallops'), ribs: at(6, 'scallops'), fans: at(5, 'scallops'), leaves: at(6, 'scallops'), swirl: at(6, 'scallops'), berries: at(6, 'scallops') }))(known({ high: 125, wide: 80 })),
  bell: ((at) => ({ petals: at(8, 'scallops'), web: at(6, 'scallops'), fans: at(8, 'fans'), star: at(6, 'points', { size: { ball: 40, wide: 66, high: 62 } }), diamonds: at(6, 'scallops'), chequers: at(6, 'scallops'), pineapple: at(7, 'scallops'), leaves: at(6, 'scallops'), swirl: at(6, 'scallops'), twist: at(6, 'scallops'), puffs: at(6, 'scallops'), berries: at(6, 'scallops') }))(known({ ball: 50, high: 78, wide: 82 }, true)),
  egg: ((at) => ({ star: at(6, 'loops'), petals: at(6, 'loops'), fans: at(6, 'loops'), wheel: at(7, 'loops'), diamonds: at(6, 'loops'), chequers: at(6, 'loops'), web: at(6, 'loops'), twist: at(6, 'loops'), ropes: at(7, 'loops'), leaves: at(7, 'loops'), swirl: at(6, 'loops'), puffs: at(6, 'loops'), berries: at(6, 'loops') }))(known({ high: 80, wide: 60 })),
  icicle: ((at) => ({ twist: at(3, 'picots'), ropes: at(3, 'scallops'), ribs: at(3, 'scallops'), garland: at(4, 'scallops'), fans: at(5, 'scallops'), berries: at(5, 'scallops'), swirl: at(5, 'scallops'), chequers: at(3, 'scallops') }))(known({ high: 125, wide: 26 })),
  angel: ((at) => ({ ribs: at(6, 'scallops'), boughs: at(6, 'loops', { size: { ball: 25, wide: 80, high: 125 } }), petals: at(6, 'scallops'), garland: at(6, 'scallops'), tiers: at(6, 'flounce'), diamonds: at(6, 'scallops'), chequers: at(6, 'scallops'), arches: at(6, 'scallops') }))(known({ ball: 24, high: 120, wide: 78 })),
  lantern: ((at) => ({ belt: at(3, 'scallops'), arches: at(6, 'scallops', { size: { around: 236, high: 85 } }), diamonds: at(5, 'points'), boughs: at(9, 'loops'), web: at(6, 'scallops'), chequers: at(6, 'scallops'), petals: at(4, 'scallops'), ribs: at(4, 'scallops'), garland: at(6, 'scallops') }))(known({ around: 230, high: 85 })),
};
export const knownToLie = (shape: Shape, idea: FormIdea): Known | undefined => KNOWN[shape][idea];
