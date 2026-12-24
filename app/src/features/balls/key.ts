import type { BallDesign } from '@/core/ball/types';

/** What decides a ball's stitches: the name, the colours and the number of the variation do not. */
export const keyOf = (d: BallDesign): string => { const { title: _t, color: _c, seed: _s, ...rest } = d; return JSON.stringify(Object.entries(rest).filter(([, v]) => v !== undefined && v !== false).sort(([a], [b]) => (a < b ? -1 : 1))); };
