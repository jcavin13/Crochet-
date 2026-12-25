/** Colours that go together, the pieces as they come, and the villages to start from. */
import { animal, type Species } from '../animal';
import { paramSetById, stitchParam } from '../params';
import { WINDOW } from './walls';
import type { AnimalPiece, FenceDesign, GroundDesign, HouseColours, HouseDesign, HouseKind, Ink, LampDesign, PieceDesign, PondDesign, RoofKind, SnowmanDesign, TreeDesign, TreeKind, WindowKind } from './types';

export const ink = (name: string, hex: string): Ink => ({ name, hex });
const WHITE = ink('Snow white', '#ffffff'), HOLLY = ink('Holly', '#3f7a4a'), STONE = ink('Stone', '#8c8a86');
type Set = { id: string; label: string; word: string; colours: HouseColours };
const set = (id: string, label: string, word: string, wall: Ink, roof: Ink, tile: Ink, door: Ink, base: Ink = STONE, green: Ink = HOLLY): Set => ({ id, label, word, colours: { wall, base, roof, tile, snow: WHITE, door, green } });
/** `word`: what a house in these colours is called. */
export const HOUSE_SETS: readonly Set[] = [
  set('cream', 'Cream and berry', 'Berry', ink('Cream', '#f1e6d3'), ink('Berry', '#a8323a'), ink('Rose', '#c9555a'), ink('Teal', '#2e6f7e')),
  set('ginger', 'Gingerbread', 'Ginger', ink('Gingerbread', '#b97a4a'), ink('Icing', '#f7efe4'), ink('Pink icing', '#eec6cc'), ink('Candy red', '#c0392f'), ink('Cocoa', '#6b4327')),
  set('pine', 'Pale yellow and pine', 'Pine', ink('Butter', '#f2dd9f'), ink('Pine', '#2f5d46'), ink('Moss', '#5d8b62'), ink('Brick', '#a4452f')),
  set('sky', 'Sky blue', 'Harbour', ink('Sky', '#a9c7dc'), ink('Navy', '#2c3f63'), ink('Denim', '#5574a0'), ink('Mustard', '#d59f36')),
  set('rose', 'Rose and slate', 'Rose', ink('Pale rose', '#e3a6a1'), ink('Slate', '#565d6d'), ink('Pigeon', '#828b9d'), ink('Cream', '#f1e6d3')),
  set('falu', 'Red with grey', 'Lingonberry', ink('Barn red', '#a03b30'), ink('Charcoal', '#4a4b4f'), ink('Grey', '#7b7d82'), ink('White', '#f8f5ee')),
  set('mint', 'Mint and coral', 'Mint', ink('Mint', '#b5d8c6'), ink('Coral', '#d96f58'), ink('Peach', '#eda58c'), ink('Plum', '#6b3f61')),
  set('lilac', 'Lilac and plum', 'Lilac', ink('Lilac', '#cdbfe0'), ink('Plum', '#6b3f61'), ink('Heather', '#8c6796'), ink('Butter', '#f2dd9f')),
];
export const houseSet = (id: string) => HOUSE_SETS.find((s) => s.id === id) ?? HOUSE_SETS[0];

export const VILLAGE_YARN = 'dk-3_4.0mm';
/** The yarns a village can be made in: the thinner, the smaller. */
export const VILLAGE_YARNS = ['dk-3_4.0mm', 'fingering-1_2.75mm', 'worsted-4_5.0mm'] as const;
/** How large everything comes out in this yarn, against DK. */
export const scaleOf = (yarnId: string) => { const p = paramSetById(yarnId), d = paramSetById(VILLAGE_YARN); return p && d ? stitchParam(p, 'sc').width / stitchParam(d, 'sc').width : 1; };

const KIND_WORD: Record<HouseKind, string> = { cottage: 'cottage', town: 'town house', church: 'church', shop: 'shop' };
/** Widths of the front and the sides of a house (stitches), and what each kind takes. */
export const HOUSE_RANGE: Record<HouseKind, { front: readonly number[]; side: readonly number[]; storeys: readonly number[]; windows: readonly WindowKind[]; roofs: readonly RoofKind[] }> = {
  cottage: { front: [15, 17, 19, 21], side: [13, 15, 17, 19], storeys: [1, 2], windows: ['panes', 'small', 'curtain'], roofs: ['gable', 'side', 'hip'] },
  town: { front: [11, 13, 15], side: [13, 15, 18], storeys: [2, 3, 4], windows: ['small', 'panes', 'curtain'], roofs: ['stepped', 'gable', 'hip'] },
  church: { front: [13, 15, 17], side: [15, 21, 27], storeys: [1], windows: ['tall'], roofs: ['gable'] },
  shop: { front: [23, 25], side: [13, 15, 17], storeys: [1, 2], windows: ['wide', 'panes', 'curtain'], roofs: ['side', 'hip', 'gable'] },
};
const FIRST: Record<HouseKind, Partial<HouseDesign>> = {
  cottage: { front: 17, side: 15, storeys: 1, window: 'panes', roof: 'gable', tiles: 'scales', chimney: true },
  town: { front: 13, side: 15, storeys: 3, window: 'small', roof: 'stepped', tiles: 'ribs', chimney: true },
  church: { front: 13, side: 21, storeys: 1, window: 'tall', roof: 'gable', tiles: 'scales', chimney: false },
  shop: { front: 23, side: 13, storeys: 2, window: 'wide', roof: 'side', tiles: 'snow', chimney: true, awning: true },
};
export function house(kind: HouseKind, colours = 'cream', over: Partial<HouseDesign> = {}, yarnId: string = VILLAGE_YARN): HouseDesign {
  const s = houseSet(colours);
  return tidy({ what: 'house', title: `${s.word} ${KIND_WORD[kind]}`, kind, front: 17, side: 15, storeys: 1, window: 'panes', roof: 'gable', tiles: 'scales', snow: 'both', door: 'left', chimney: true, wreath: true, awning: false, colours: s.colours, yarnId, ...FIRST[kind], ...over });
}
/** Brings choices that do not go together back to the nearest that do. */
export function tidy(d: HouseDesign): HouseDesign {
  const r = HOUSE_RANGE[d.kind], near = (x: number, of: readonly number[]) => of.reduce((a, b) => (Math.abs(b - x) < Math.abs(a - x) ? b : a)), one = <T>(x: T, of: readonly T[]) => (of.includes(x) ? x : of[0]);
  const o = { ...d, front: near(d.front, r.front), side: near(d.side, r.side), storeys: near(d.storeys, r.storeys), window: one(d.window, r.windows), roof: one(d.roof, r.roofs) };
  // a gable at the side needs an odd number, a window of three panes a front that takes it beside the door
  if (o.roof === 'side' && o.side % 2 === 0) o.side = o.side > r.side[0] ? o.side - 1 : o.side + 1;
  if (o.window === 'wide' && o.front < 5 + 3 + WINDOW.wide.wide) o.window = 'panes';
  if (o.roof === 'hip') o.chimney = false;
  if (o.kind === 'church') o.chimney = false;
  if (o.kind !== 'shop') o.awning = false;
  return o;
}

const FIR = ink('Fir', '#2f6b4a'), BARK = ink('Bark', '#7a5534');
export const TREE_COLOURS: readonly { id: string; label: string; colours: TreeDesign['colours'] }[] = [
  { id: 'fir', label: 'Fir and moss', colours: { tree: FIR, edge: ink('Moss', '#5d8b62'), trunk: BARK } },
  { id: 'snow', label: 'Fir and snow', colours: { tree: FIR, edge: WHITE, trunk: BARK } },
  { id: 'spruce', label: 'Blue spruce', colours: { tree: ink('Spruce', '#3c7f78'), edge: ink('Frost', '#dcebea'), trunk: BARK } },
  { id: 'berry', label: 'Fir and berries', colours: { tree: ink('Deep fir', '#24553c'), edge: ink('Berry', '#a8323a'), trunk: BARK } },
  { id: 'winter', label: 'All white', colours: { tree: ink('Winter white', '#f4f3ee'), edge: ink('Silver', '#c9cfd6'), trunk: BARK } },
];
export const tree = (kind: TreeKind = 'frilled', highCm = 11, set = kind === 'frilled' ? 'fir' : 'snow', yarnId: string = VILLAGE_YARN): TreeDesign => ({ what: 'tree', title: { frilled: 'Frilled fir', snowy: 'Snowy fir', slim: 'Slim fir' }[kind], kind, highCm: round1(highCm * scaleOf(yarnId)), colours: (TREE_COLOURS.find((c) => c.id === set) ?? TREE_COLOURS[0]).colours, yarnId });
export const SNOWMAN_COLOURS: readonly { id: string; label: string; hat: Ink; scarf: Ink }[] = [
  { id: 'red', label: 'Berry and pine', hat: ink('Berry', '#a8323a'), scarf: ink('Pine', '#2f5d46') }, { id: 'blue', label: 'Navy and mustard', hat: ink('Navy', '#2c3f63'), scarf: ink('Mustard', '#d59f36') }, { id: 'pink', label: 'Pink and plum', hat: ink('Pink', '#d9849b'), scarf: ink('Plum', '#6b3f61') },
];
export const snowman = (round = 24, set = 'red', yarnId: string = VILLAGE_YARN): SnowmanDesign => { const c = SNOWMAN_COLOURS.find((x) => x.id === set) ?? SNOWMAN_COLOURS[0]; return { what: 'snowman', title: 'Snowman', round, colours: { snow: WHITE, hat: c.hat, scarf: c.scarf, nose: ink('Carrot', '#e0792b') }, yarnId }; };
export const lamp = (highCm = 9, yarnId: string = VILLAGE_YARN): LampDesign => ({ what: 'lamp', title: 'Street lamp', highCm: round1(highCm * scaleOf(yarnId)), colours: { post: ink('Iron', '#3a3d43'), snow: WHITE }, yarnId });
export const fence = (posts = 8, yarnId: string = VILLAGE_YARN): FenceDesign => ({ what: 'fence', title: 'Garden fence', posts, colours: { fence: ink('Wood', '#9a7049'), snow: WHITE }, yarnId });
export const pond = (wideCm = 9, yarnId: string = VILLAGE_YARN): PondDesign => ({ what: 'pond', title: 'Frozen pond', wideCm: round1(wideCm * scaleOf(yarnId)), colours: { ice: ink('Ice', '#a9d3e6'), edge: WHITE }, yarnId });
/** The snow is worked in a thicker yarn: it is large, and may be coarser than what stands on it. */
export const ground = (wideCm = 32, longCm = 46, yarnId: string = VILLAGE_YARN): GroundDesign => ({ what: 'ground', title: 'Snow', wideCm: Math.round(wideCm * scaleOf(yarnId)), longCm: Math.round(longCm * scaleOf(yarnId)), bobbles: true, colours: { snow: WHITE }, yarnId: yarnId === 'fingering-1_2.75mm' ? 'dk-3_4.0mm' : 'worsted-4_5.0mm' });
/** The smallest an animal can be planned (cm), and the yarn for it: thin enough that a head this small still has a face. */
export const SMALLEST = 6;
export const villager = (species: Species, sizeCm: number = SMALLEST + 1, colours?: AnimalPiece['animal']['colours']): AnimalPiece => { const a = animal(species, { sizeCm, yarnId: sizeCm <= 9 ? 'fingering-1_2.75mm' : 'dk-3_4.0mm', ...(colours ? { colours } : {}) }); return { what: 'animal', title: a.title, animal: a, yarnId: a.yarnId }; };

const round1 = (x: number) => Math.round(x * 10) / 10;
/** Everything of one village in another yarn; the snow and the animals go along. */
export function inYarn(d: PieceDesign, yarnId: string): PieceDesign {
  const from = d.what === 'ground' || d.what === 'animal' || d.what === 'text' ? null : d.yarnId;
  if (from === null) return d;
  const f = scaleOf(yarnId) / scaleOf(from);
  return d.what === 'tree' || d.what === 'lamp' ? { ...d, yarnId, highCm: round1(d.highCm * f) } : d.what === 'pond' ? { ...d, yarnId, wideCm: round1(d.wideCm * f) } : { ...d, yarnId } as PieceDesign;
}
