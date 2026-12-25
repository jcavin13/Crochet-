/** The village page's words. */
import type { HouseKind, PieceDesign, RoofKind, SnowKind, TileKind, TreeKind, V3, WindowKind } from '@/core/village';

export const KIND_WORDS: Readonly<Record<HouseKind, string>> = { cottage: 'Cottage', town: 'Town house', church: 'Church', shop: 'Shop' };
export const ROOF_WORDS: Readonly<Record<RoofKind, string>> = { gable: 'Gable in front', side: 'Gables at the sides', stepped: 'Stepped gable', hip: 'Pyramid' };
export const TILE_WORDS: Readonly<Record<TileKind, string>> = { scales: 'Shells', loops: 'Loops', ribs: 'Ribs', snow: 'Bobbles' };
export const SNOW_WORDS: Readonly<Record<SnowKind, string>> = { none: 'None', ridge: 'On the ridge', eaves: 'At the eaves', both: 'Both' };
export const WINDOW_WORDS: Readonly<Record<WindowKind, string>> = { panes: 'Four panes', small: 'Small panes', curtain: 'With curtains', tall: 'Church windows', wide: 'Shop window' };
export const TREE_WORDS: Readonly<Record<TreeKind, string>> = { frilled: 'Frilled', snowy: 'Snow on every frill', slim: 'Slim, with bobbles' };

export const LED = 'Light: only a small LED tea light, never a candle. Yarn, card and stiffener burn.';
export const PLACED = 'Houses, trees, lamp and fence are drawn lying on their card form, stitch by stitch; the snowman and the animals are stuffed by the app’s own calculation. Sizes and yarn are estimates.';

const cm = (mm: number) => (mm / 10).toFixed(1).replace(/\.0$/, '');
/** "10.4 x 9.4 cm with its eaves, 11.6 cm tall" */
export function sizeWords(d: PieceDesign, s: V3): string {
  if (d.what === 'ground' || d.what === 'pond') return Math.abs(s[0] - s[1]) < 4 ? `${cm(s[0])} cm across` : `${cm(s[0])} x ${cm(s[1])} cm`;
  if (d.what === 'fence') return `${cm(s[0])} cm long, ${cm(s[2])} cm high`;
  return d.what === 'house' ? `${cm(s[0])} x ${cm(s[1])} cm with its eaves, ${cm(s[2])} cm tall` : `${cm(s[2])} cm tall`;
}
/** What kind of thing it is, beside its name. */
export function whatWords(d: PieceDesign): string {
  switch (d.what) {
    case 'house': return 'Over a card form'; case 'tree': return 'On a card cone, or stuffed'; case 'snowman': case 'animal': return 'Stuffed'; case 'lamp': return 'Over a straw'; case 'fence': return 'Stiffened';
    case 'ground': case 'pond': return 'Flat, blocked'; case 'text': return d.from;
  }
}
/** How the animals compare with the houses, in a sentence; null when nothing is out of scale. */
export function scaleWords(name: string, high: number, houses: readonly { title: string; high: number }[]): string | null {
  if (!houses.length) return null;
  const low = houses.reduce((a, b) => (b.high < a.high ? b : a)), share = high / low.high, n = name.toLowerCase();
  if (share >= 0.95) return `Your ${n} is ${cm(high)} cm tall, ${share > 1.15 ? 'taller than' : 'as tall as'} the house called ${low.title} (${cm(low.high)} cm). The people inside may be worried.`;
  if (share >= 0.62) return `Your ${n} (${cm(high)} cm) comes up to the roof of ${low.title}.`;
  return null;
}
