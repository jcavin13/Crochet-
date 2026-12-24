/** Starting points: original designs of stiffened lace on forms. */
import type { BallColor } from '../ball/types';
import type { Edge, FormDesign, FormIdea, Shape } from './types';

const THREAD = 'thread-10_1.5mm';
const WHITE: BallColor = { name: 'White', hex: '#f6f3ec' }, ECRU: BallColor = { name: 'Ecru', hex: '#eadfc6' }, RED: BallColor = { name: 'Holly red', hex: '#a83232' }, GOLD: BallColor = { name: 'Old gold', hex: '#cfa445' }, ICE: BallColor = { name: 'Ice blue', hex: '#a9c3d6' }, PINE: BallColor = { name: 'Pine', hex: '#3f6a55' };
const PRIMROSE: BallColor = { name: 'Primrose', hex: '#ecd98a' }, LILAC: BallColor = { name: 'Lilac', hex: '#c3b1d8' }, BLUSH: BallColor = { name: 'Blush', hex: '#e8b9b4' };

export interface FormStyle { id: string; label: string; blurb: string; design: FormDesign }
const style = (shape: Shape, id: string, label: string, blurb: string, size: FormDesign['size'], idea: FormIdea, order: number, edge: Edge, color: BallColor, more: Partial<FormDesign> = {}): FormStyle => ({ id, label, blurb, design: { title: label, shape, size, idea, order, edge, threadId: THREAD, color, ...more } });

const TREE = { wide: 80, high: 125 }, BELL = { ball: 50, wide: 82, high: 78 }, EGG = { wide: 60, high: 80 }, ICICLE = { wide: 26, high: 125 }, JAR = { around: 230, high: 85 }, DOLL = { ball: 24, wide: 78, high: 120 };

export const FORM_STYLES: readonly FormStyle[] = [
  style('tree', 'petticoat-tree', 'Petticoat tree', 'Five flounces over a plain net, each worked into loops left free for it.', TREE, 'tiers', 6, 'flounce', WHITE),
  style('tree', 'garland-tree', 'Garland tree', 'A green net with garlands of red puffs, one below the other.', TREE, 'garland', 6, 'scallops', PINE, { second: RED }),
  style('tree', 'snowy-fir', 'Snowy fir', 'Rows of close fans like the boughs of a fir, twice as many below as above, with snow on every third row.', { wide: 84, high: 128 }, 'boughs', 6, 'loops', PINE, { second: WHITE }),
  style('tree', 'candy-tree', 'Candy tree', 'Close bands in two colours that wind from the tip to the foot.', TREE, 'twist', 4, 'points', WHITE, { second: RED }),
  style('bell', 'chapel-bell', 'Chapel bell', 'Eight petals hang from the crown over a web; a scalloped lip.', BELL, 'petals', 8, 'scallops', WHITE, { flare: 1 }),
  style('bell', 'dewdrop-bell', 'Dewdrop bell', 'A web with red puffs on its threads and a pointed lip.', BELL, 'web', 8, 'points', WHITE, { form: 1, flare: 1, second: RED }),
  style('bell', 'fan-bell', 'Fan bell', 'Eight columns of shells and an edge of open fans.', BELL, 'fans', 8, 'fans', GOLD),
  style('bell', 'star-bell', 'Star bell', 'A solid star on the crown, blocks between its points.', { ball: 40, wide: 66, high: 62 }, 'star', 6, 'points', ICE, { flare: 1 }),
  style('egg', 'star-egg', 'Star egg', 'A star at each end, a net between.', EGG, 'star', 6, 'loops', WHITE),
  style('egg', 'basket-egg', 'Basket egg', 'Long spokes between hoops of close stitches, like a basket.', EGG, 'wheel', 7, 'loops', PRIMROSE),
  style('egg', 'shell-egg', 'Shell egg', 'Eight columns of shells that meet round the middle.', EGG, 'fans', 8, 'loops', LILAC, { form: 1 }),
  style('egg', 'petal-egg', 'Petal egg', 'Six long petals at each end.', EGG, 'petals', 6, 'loops', BLUSH),
  style('icicle', 'needle-icicle', 'Needle icicle', 'Three strings of puffs down a slim icicle with a plain top.', { wide: 14, high: 125 }, 'ropes', 3, 'plain', WHITE, { form: 1 }),
  style('icicle', 'twisted-icicle', 'Twisted icicle', 'Three close bands wind round it, a line of holes between them.', ICICLE, 'twist', 3, 'picots', WHITE),
  style('icicle', 'beaded-icicle', 'Beaded icicle', 'Three ropes of puffs wind over bare threads.', ICICLE, 'ropes', 3, 'scallops', ICE),
  style('icicle', 'dripping-icicle', 'Dripping icicle', 'Three close ribs, and between them a thread with drops on it.', ICICLE, 'ribs', 3, 'points', WHITE, { form: 1 }),
  style('lantern', 'little-town', 'Little town', 'Houses and firs by turns, between two close bands.', JAR, 'belt', 3, 'scallops', WHITE),
  style('lantern', 'church-windows', 'Church windows', 'Six tall windows with pointed arches.', { around: 236, high: 85 }, 'arches', 6, 'scallops', ECRU),
  style('lantern', 'diamond-panes', 'Diamond panes', 'Solid diamonds in rows, each row over the gaps of the one before.', JAR, 'diamonds', 5, 'points', WHITE),
  style('lantern', 'shell-lantern', 'Shell lantern', 'Rows of fans standing between one another.', JAR, 'boughs', 9, 'loops', GOLD),
  style('angel', 'pleated-angel', 'Pleated angel', 'Broad pleats with puffs between them, scalloped wings and a gold halo.', DOLL, 'ribs', 6, 'points', WHITE, { form: 1, second: GOLD }),
  style('angel', 'feather-angel', 'Feather angel', 'A skirt of fans like feathers, fan wings and a gold halo.', { ball: 25, wide: 80, high: 125 }, 'boughs', 6, 'loops', WHITE, { second: GOLD }),
];
export const formStyle = (id: string): FormStyle | undefined => FORM_STYLES.find((s) => s.id === id);
