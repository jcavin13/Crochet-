/**
 * The threads of a design, in one place: everything on the page that has to do with colours goes by this list (the choices, what
 * "Surprise me" keeps, the picture, what is stored, what counts as the same ball). Another colour is one more line here:
 *   { key: 'second', mark: 'B', label: 'Second colour', ideas: TWO_COLOURS }
 */
import type { BallColor, BallDesign, Idea } from '@/core/ball/types';

/** The fields of a design that are colours. */
export type ColorKey = { [K in keyof BallDesign]-?: BallColor extends NonNullable<BallDesign[K]> ? K : never }[keyof BallDesign];
export interface ThreadChoice { key: ColorKey; /** its letter in the pattern */ mark: 'A' | 'B'; label: string; /** the ideas that can have it, if they want; without: every ball has it */ ideas?: readonly Idea[] }
export const THREADS: readonly ThreadChoice[] = [{ key: 'color', mark: 'A', label: 'Thread colour' }];

/** The colours a design has, by their letters. */
export const inksOf = (d: BallDesign): { mark: 'A' | 'B'; color: BallColor }[] => THREADS.flatMap((t) => { const c = d[t.key]; return c ? [{ mark: t.mark, color: c }] : []; });
/** The design with something done to each colour it has. */
export const eachColor = (d: BallDesign, to: (c: BallColor, t: ThreadChoice) => BallColor): BallDesign => { const n = { ...d }; for (const t of THREADS) { const c = n[t.key]; if (c) n[t.key] = to(c, t); } return n; };
