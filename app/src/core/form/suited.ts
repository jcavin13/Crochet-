/**
 * Which ideas suit a shape, and with how many repeats round it. Found by working every idea out on every shape at a usual size with every
 * number of repeats (2026-12-24, 700 tries): those that lie well, or nearly, and look like something, are offered; the rest is not.
 * (Rows of fans round a jar: `ordersFor` picks those that go round it.)
 */
import type { FormIdea, Shape } from './types';

const SUITED: Readonly<Record<Shape, readonly (readonly [FormIdea, readonly number[]])[]>> = {
  tree: [['boughs', [6, 8]], ['garland', [4, 5, 6]], ['tiers', [4, 5, 6]], ['twist', [4, 5, 6, 7, 8]], ['petals', [5, 6]], ['web', [4, 5, 6]], ['diamonds', [4, 5, 6]], ['chequers', [4, 5, 6]], ['ribs', [4, 5, 6]], ['fans', [4, 5, 7, 8]], ['leaves', [4, 5, 6, 7, 8]], ['swirl', [4, 5, 6, 7, 8]], ['berries', [4, 5, 6, 7, 8]]],
  bell: [['petals', [6, 7, 8, 9, 10]], ['web', [6, 7, 8, 9, 10]], ['fans', [6, 7, 8, 10]], ['star', [6]], ['diamonds', [6, 7, 8, 9, 10]], ['chequers', [6, 7, 8, 9, 10]], ['pineapple', [7, 8, 9]], ['leaves', [6, 7, 8, 9, 10]], ['swirl', [6, 7, 8, 9, 10]], ['twist', [6, 7, 8, 9, 10]], ['puffs', [6, 7, 8, 9, 10]], ['berries', [6, 7, 8, 9, 10]]],
  egg: [['star', [6, 7]], ['petals', [6, 7, 8, 9]], ['fans', [6, 8, 9]], ['wheel', [6, 7]], ['diamonds', [6, 7, 8, 9]], ['chequers', [6, 7, 8, 9]], ['web', [6, 7, 9]], ['twist', [6, 7, 8, 9]], ['ropes', [7, 8, 9]], ['leaves', [7, 9]], ['swirl', [6, 7, 8, 9]], ['puffs', [6, 7, 8, 9]], ['berries', [6, 7, 8, 9]]],
  icicle: [['twist', [2, 3, 4, 5]], ['ropes', [3, 4, 5]], ['ribs', [2, 3]], ['garland', [2, 3, 4]], ['web', [2, 3]], ['fans', [2, 3, 4, 5]], ['berries', [2, 3, 4, 5]], ['swirl', [2, 4, 5]], ['chequers', [2, 3]]],
  lantern: [['belt', [3]], ['arches', [3, 5, 6, 12]], ['diamonds', [4, 5, 6]], ['boughs', [5, 6, 7, 8, 9, 10, 11, 12, 13, 14]], ['web', [4, 6, 8, 12]], ['chequers', [3, 4, 6]], ['petals', [3, 4, 6, 10]], ['ribs', [3, 4, 5]], ['garland', [5, 6, 8]]],
  angel: [['ribs', [5, 6, 7, 8]], ['boughs', [6]], ['petals', [5, 6, 7, 8]], ['garland', [5, 6, 7, 8]], ['tiers', [5, 6, 7]], ['diamonds', [5, 6]], ['chequers', [5, 6, 7, 8]], ['arches', [5, 6, 7]]],
};
export const suitedTo = (shape: Shape) => SUITED[shape];
