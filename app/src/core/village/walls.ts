/**
 * The walls of a house: rounds of dc in one piece round an oblong, a front post stitch at every corner, windows left open as chains. The
 * round begins two stitches before a corner, on a side without a gable, so that a gable can be worked over whole corners.
 */
import type { WindowKind } from './types';
import { phrase, sts, type Line } from './words';

/** Sides in working order, seen from above with the clock: back, right, front, left. */
export const SIDES = ['back', 'right', 'front', 'left'] as const;
export type Side = (typeof SIDES)[number];
/** Stitches between the start of the round and the corner after it. */
export const LEAD = 2;

/** Stitches a window takes with the ones on both sides of it; `gap`: chains of a pane. */
export const WINDOW: Record<WindowKind, { wide: number; rounds: number }> = {
  panes: { wide: 7, rounds: 2 }, small: { wide: 5, rounds: 2 }, curtain: { wide: 7, rounds: 2 }, tall: { wide: 5, rounds: 3 }, wide: { wide: 13, rounds: 2 },
};
const PANES: Record<'panes' | 'small' | 'wide', [gap: number, many: number]> = { panes: [2, 2], small: [1, 2], wide: [3, 3] };

/** A window: its first stitch on the wall (from 0), the round it begins in (from 0), how many rounds. */
export interface Window { side: Side; at: number; from: number; rounds: number; kind: WindowKind }

/** What a window is made of in a round, between the stitch before it and the stitch after it. `k`: which of its rounds, `rounds` for the one that closes it. */
function inside(w: Window, k: number): string[] {
  const first = k === 0, last = k === w.rounds - 1, shut = k === w.rounds;
  if (w.kind === 'curtain') {
    if (shut) return ['2 dc in next ch-3 sp', 'dc in next sc', '2 dc in next ch-3 sp'];
    if (last) return ['ch 3', 'sc in next ch-5 sp', 'ch 3'];
    return first ? ['ch 5', 'sk 5 sts'] : ['ch 5'];
  }
  if (w.kind === 'tall') {
    if (shut) return ['dc in next ch-1 sp', 'dc in next dc', 'dc in next ch-1 sp'];
    if (last) return ['ch 1', 'dc in next ch-3 sp', 'ch 1'];
    return first ? ['ch 3', 'sk 3 sts'] : ['ch 3'];
  }
  const [gap, many] = PANES[w.kind], one = shut ? [gap === 1 ? 'dc in next ch-1 sp' : `${gap} dc in next ch-${gap} sp`] : first ? [`ch ${gap}`, `sk ${sts(gap)}`] : [`ch ${gap}`];
  return Array.from({ length: many }, (_, j) => (j ? ['|', ...one] : one)).flat();
}

export interface WallSpec {
  /** stitches of the four sides, without corners */
  count: Record<Side, number>;
  /** the side the round begins on */
  start: Side;
  rounds: number;
  windows: Window[];
  /** the yarn of a round (from 0) */
  colour: (round: number) => string;
}
export const aroundOf = (w: WallSpec) => SIDES.reduce((n, s) => n + w.count[s] + 1, 0);

/** The steps of one side in one round, from stitch `a` to before `b`; '.' is a plain dc, '^' one that follows an opening. */
function side(w: WallSpec, s: Side, r: number, a: number, b: number): string[] {
  const out: string[] = [], n = w.count[s];
  const here = w.windows.filter((q) => q.side === s && r >= q.from && r <= q.from + q.rounds);
  for (let i = 0; i < n; i++) {
    const q = here.find((x) => x.at === i);
    if (!q) { if (i >= a && i < b) out.push('.'); continue; }
    if (i < a || i >= b) throw new Error('a window lies across the start of the round');
    out.push('.', ...inside(q, r - q.from).map((t) => (t === '|' ? '^' : t)), '^');
    i += WINDOW[q.kind].wide - 1;
  }
  return out;
}
/** Runs of plain stitches in words. */
function said(steps: readonly string[]): string[] {
  const out: string[] = [];
  for (let i = 0; i < steps.length;) {
    if (steps[i] !== '.' && steps[i] !== '^') { out.push(steps[i++]); continue; }
    let j = i + 1;
    while (steps[j] === '.') j++;
    out.push(j - i > 1 ? `dc in next ${j - i} sts` : 'dc in next st');
    i = j;
  }
  return out;
}

export function wallLines(w: WallSpec): Line[] {
  const s0 = SIDES.indexOf(w.start), order = [1, 2, 3].map((k) => SIDES[(s0 + k) % 4]), n0 = w.count[w.start], all = aroundOf(w), corner = 'fpdc in next st';
  return Array.from({ length: w.rounds }, (_, r): Line => {
    const colour = w.colour(r);
    if (r === 0) return { word: 'Rnd', text: 'ch 2 (does not count as st), dc in each ch around, join', count: all, colour };
    // (the dc in the join, then one more before the first corner)
    const steps = ['ch 2 (does not count as st)', 'dc in same st', 'dc in next st', corner, ...order.flatMap((s) => [...said(side(w, s, r, 0, w.count[s])), corner]), ...said(side(w, w.start, r, 0, n0 - LEAD))];
    const open = w.windows.filter((q) => r >= q.from && r < q.from + q.rounds);
    const gone = open.reduce((t, q) => t + missing(q, r - q.from), 0);
    return { word: 'Rnd', text: `${phrase(steps)}, join`, count: all - gone, colour };
  });
}
/** Stitches fewer than on the closed wall, while a window is open. */
function missing(q: Window, k: number): number {
  if (q.kind === 'curtain') return k === q.rounds - 1 ? 4 : 5;
  if (q.kind === 'tall') return k === q.rounds - 1 ? 2 : 3;
  const [gap, many] = PANES[q.kind];
  return gap * many;
}

/** Windows of one kind spread evenly over a side: where each begins. `margin`: stitches kept free at both ends. */
export function spread(n: number, wide: number, most: number, margin = 2): number[] {
  for (let m = most; m > 0; m--) {
    const free = n - m * wide;
    if (free < 2 * margin + (m - 1)) continue;
    // as much between two as at the ends, and the same at both ends
    let gap = m > 1 ? Math.max(1, Math.floor(free / (m + 1))) : 0;
    while ((free - gap * (m - 1)) % 2 || (free - gap * (m - 1)) / 2 < margin) { gap += (free - gap * (m - 1)) / 2 < margin ? -1 : 1; if (gap < 0 || gap > free) break; }
    const end = (free - gap * (m - 1)) / 2;
    if (gap < 0 || gap > free || end < margin || end % 1) { if (m === 1) return [Math.floor(free / 2)]; continue; }
    return Array.from({ length: m }, (_, k) => end + k * (wide + gap));
  }
  return [];
}
