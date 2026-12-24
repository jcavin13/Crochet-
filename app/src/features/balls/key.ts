import type { BallDesign } from '@/core/ball/types';
import { THREADS } from './threads';

/** What decides a ball's stitches: not its name, nor the number of the variation, nor which colours it has; but how many there are. */
export const keyOf = (d: BallDesign): string => {
  const { title: _t, seed: _s, ...rest } = d, colors: ReadonlySet<string> = new Set(THREADS.map((t) => t.key));
  return JSON.stringify(Object.entries(rest).filter(([, v]) => v !== undefined && v !== false).map(([k, v]) => [k, colors.has(k) ? true : v] as const).sort(([a], [b]) => (a < b ? -1 : 1)));
};
