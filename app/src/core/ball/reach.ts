/** The sizes an idea has room for in a thread. */
import { paramSetById } from '../params';
import { SIZES } from './plan';
import { LEAST_CM, MOST_CM, type Idea } from './types';

/** Sizes are chosen in steps of a quarter of a centimetre. */
export const SIZE_STEP = 0.25;
/** How much wider the stitches of a thread are than those of cotton no. 10, which the sizes of the ideas are written down for. */
const stouter = (threadId: string): number => { const w = (id: string) => paramSetById(id)?.stitches.sc.width, a = w(threadId), b = w('thread-10_1.5mm'); return a && b ? a / b : 1; };
const step = (cm: number, round: (x: number) => number) => Math.min(SIZES.most, Math.max(SIZES.least, round(cm / SIZE_STEP - 1e-6) * SIZE_STEP));
/** The smallest and the largest ball of an idea in a thread. */
export const leastOf = (idea: Idea, threadId: string): number => step((LEAST_CM[idea] ?? SIZES.least) * stouter(threadId), Math.ceil);
export const mostOf = (idea: Idea, threadId: string): number => step((MOST_CM[idea] ?? SIZES.most) * stouter(threadId), (x) => Math.floor(x + 2e-6));
