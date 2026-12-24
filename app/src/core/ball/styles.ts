/** Starting points of the lace ball designer: eleven original designs, in all three constructions. */
import type { BallColor, BallDesign, Construction, Idea } from './types';

export interface BallStyle { id: string; label: string; blurb: string; design: BallDesign }

const THREAD = 'thread-10_1.5mm';
const WHITE: BallColor = { name: 'White', hex: '#f6f3ec' }, ECRU: BallColor = { name: 'Ecru', hex: '#eadfc6' };
const RED: BallColor = { name: 'Holly red', hex: '#a83232' }, GOLD: BallColor = { name: 'Old gold', hex: '#cfa445' }, ICE: BallColor = { name: 'Ice blue', hex: '#a9c3d6' };

const style = (id: string, label: string, blurb: string, idea: Idea, construction: Construction, order: number, diameterCm: number, color: BallColor, form?: number): BallStyle =>
  ({ id, label, blurb, design: { title: label, threadId: THREAD, diameterCm, order, construction, idea, ...(form === undefined ? {} : { form }), color } });

export const BALL_STYLES: readonly BallStyle[] = [
  style('first-frost', 'First frost', 'A solid star at each end, diamonds between its points, and an open net where the halves meet.', 'star', 'halves', 6, 9, WHITE),
  style('fir-cone', 'Fir cone', 'Rows of close fans like the scales of a cone, with a belt of open diamonds round the middle.', 'scales', 'halves', 12, 8, ECRU),
  style('mistletoe', 'Mistletoe', 'Puffs set like berries in a net, thickest at the ends.', 'puffs', 'halves', 12, 6.5, WHITE),
  style('merry-go-round', 'Merry-go-round', 'Tall spokes, three from a place, between hoops of close stitches.', 'wheel', 'halves', 8, 7.2, RED, 2),
  style('pineapple-glass', 'Pineapple glass', 'Six pineapples in each half, narrowing towards the middle between columns of shells.', 'pineapple', 'halves', 6, 10, WHITE),
  style('feather-crown', 'Feather crown', 'Columns of shells that run from the ends to the middle like ribs of feathers.', 'fans', 'halves', 8, 8, ICE),
  style('paper-lantern', 'Paper lantern', 'Eight solid bands from end to end, a net between.', 'leaves', 'one-piece', 8, 8, WHITE),
  style('slow-eddy', 'Slow eddy', 'Eight narrow bands that step on by about two stitches every round and slant round the ball from end to end.', 'swirl', 'one-piece', 8, 8.5, ICE),
  style('open-fans', 'Open fans', 'Airy fans standing between one another, all the way from end to end.', 'scales', 'one-piece', 10, 9, GOLD, 1),
  style('one-thread', 'One thread', 'A plain net in one unbroken spiral. Its loops grow and shrink so slowly that no turn shows.', 'net', 'spiral', 18, 8, WHITE),
  style('winding-ribbon', 'Winding ribbon', 'One unbroken spiral. Four bands grow out of the net, wind round the ball and run out again.', 'ribbon', 'spiral', 17, 8.5, RED, 1),
];

export const ballStyle = (id: string): BallStyle | undefined => BALL_STYLES.find((s) => s.id === id);

/** The designs shown first where there is room for a few only: unlike one another, and in every construction. */
const FIRST: readonly string[] = ['first-frost', 'winding-ribbon', 'mistletoe', 'paper-lantern', 'fir-cone', 'slow-eddy'];
/** So many designs that look different from one another: those above, and in place of one that is gone, others with an idea not shown yet. */
export function showcase(n: number, of: readonly BallStyle[] = BALL_STYLES): BallStyle[] {
  const out = FIRST.flatMap((id) => of.filter((s) => s.id === id)).slice(0, n);
  for (const fresh of [true, false]) for (const s of of) if (out.length < n && !out.includes(s) && (!fresh || !out.some((o) => o.design.idea === s.design.idea))) out.push(s);
  return out;
}
