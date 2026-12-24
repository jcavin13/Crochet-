/** Starting points of the lace ball designer: original designs, in all three constructions. */
import type { BallColor, BallDesign, Construction, Idea } from './types';

export interface BallStyle { id: string; label: string; blurb: string; design: BallDesign }

const THREAD = 'thread-10_1.5mm';
const WHITE: BallColor = { name: 'White', hex: '#f6f3ec' }, ECRU: BallColor = { name: 'Ecru', hex: '#eadfc6' };
const RED: BallColor = { name: 'Holly red', hex: '#a83232' }, GOLD: BallColor = { name: 'Old gold', hex: '#cfa445' }, ICE: BallColor = { name: 'Ice blue', hex: '#a9c3d6' };
const PINE: BallColor = { name: 'Pine', hex: '#3f6a55' }, SILVER: BallColor = { name: 'Silver grey', hex: '#c3c5c8' };

const style = (id: string, label: string, blurb: string, idea: Idea, construction: Construction, order: number, diameterCm: number, color: BallColor, form?: number, second?: BallColor): BallStyle =>
  ({ id, label, blurb, design: { title: label, threadId: THREAD, diameterCm, order, construction, idea, ...(form ? { form } : {}), color, ...(second ? { second } : {}) } });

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
  // the second set (figures.ts, stripes.ts, beads.ts)
  style('cobweb', 'Cobweb', 'Thin spokes from end to end and straight threads between them. Hardly any thread, and quick to work.', 'web', 'one-piece', 8, 8, SILVER),
  style('holly-berries', 'Holly berries', 'A white web with red puffs on its spokes in every third round.', 'web', 'one-piece', 8, 8, WHITE, 1, RED),
  style('water-lilies', 'Water lilies', 'A six-petalled flower at each end. The petals reach far past the middle and stand between one another.', 'lotus', 'one-piece', 6, 9, WHITE),
  style('harlequin', 'Harlequin', 'Solid diamonds in rows, each row over the gaps of the one before.', 'argyle', 'one-piece', 6, 9, GOLD, 1),
  style('chessboard', 'Chessboard', 'Close blocks and open ones that change places every few rounds.', 'chequers', 'one-piece', 6, 8, WHITE),
  style('sampler', 'Sampler', 'Six red hearts in a red belt round the middle, between two hoops of close stitches, and a white web above and below.', 'belt', 'one-piece', 6, 9.5, WHITE, 0, RED),
  style('jingle-bells', 'Jingle bells', 'The same belt with six bells in it, all in one colour.', 'belt', 'one-piece', 6, 9, WHITE, 1),
  style('winter-wood', 'Winter wood', 'Eight firs, each a pile of shells that grow wider and wider, with snow at their feet.', 'firs', 'one-piece', 8, 9, WHITE),
  style('candy-cane', 'Candy cane', 'Twelve stripes in two colours wind from end to end, with a line of holes between them.', 'stripes', 'one-piece', 6, 8, WHITE, 0, RED),
  // (9 cm; at 9.000 another draft is as good, and this is the one that was looked at and approved)
  style('ric-rac', 'Ric-rac', 'Twelve stripes in zigzag, like the braid on an apron.', 'stripes', 'one-piece', 6, 9.002, WHITE, 2, PINE),
  style('red-roofs', 'Red roofs', 'Rows of close fans, white and red by turns, like tiles after the first snow.', 'scales', 'one-piece', 10, 8, WHITE, 0, RED),
  style('snowball', 'Snowball', 'Puffs side by side all over the ball.', 'berries', 'halves', 8, 7, WHITE, 0),
  style('string-of-pearls', 'String of pearls', 'Ropes of puffs, two side by side, wind over bare chains from end to end.', 'ropes', 'one-piece', 6, 7.5, WHITE, 0),
];

export const ballStyle = (id: string): BallStyle | undefined => BALL_STYLES.find((s) => s.id === id);

/** The designs shown first where there is room for a few only: unlike one another, and in every construction. */
const FIRST: readonly string[] = ['first-frost', 'candy-cane', 'winter-wood', 'winding-ribbon', 'holly-berries', 'feather-crown'];
/** So many designs that look different from one another: those above, and in place of one that is gone, others with an idea not shown yet. */
export function showcase(n: number, of: readonly BallStyle[] = BALL_STYLES): BallStyle[] {
  const out = FIRST.flatMap((id) => of.filter((s) => s.id === id)).slice(0, n);
  for (const fresh of [true, false]) for (const s of of) if (out.length < n && !out.includes(s) && (!fresh || !out.some((o) => o.design.idea === s.design.idea))) out.push(s);
  return out;
}
