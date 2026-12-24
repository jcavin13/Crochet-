/** What the lace ball page calls things, and the balloon that suits a thread. */
// (from the light parts of the core only: Home shows these words too, and must not load the designer for them)
import type { BallStyle } from '@/core/ball/styles';
import { CONSTRUCTIONS, type BallDesign, type Construction, type Idea } from '@/core/ball/types';

/** The ideas by name. One that is not listed yet goes by its own word, so that a new idea shows up at once. */
const IDEA_WORDS: Partial<Record<Idea, string>> = {
  star: 'Star', leaves: 'Straight bands', pineapple: 'Pineapples', swirl: 'Slanting bands', fans: 'Columns of shells', puffs: 'Puffs in a net', wheel: 'Spokes and hoops', scales: 'Scales', net: 'Plain net', ribbon: 'Winding bands',
  web: 'Spider’s web', lotus: 'Two flowers', argyle: 'Diamonds', chequers: 'Chequers', belt: 'Belt of pictures', firs: 'Fir trees', drops: 'Ribs with drops', stripes: 'Stripes', berries: 'Puffs side by side', ropes: 'Ropes of puffs',
};
export const ideaWord = (i: Idea): string => IDEA_WORDS[i] ?? `${i[0].toUpperCase()}${i.slice(1).replace(/-/g, ' ')}`;

export const WAY_WORDS: Readonly<Record<Construction, { label: string; short: string; blurb: string }>> = {
  halves: { label: 'Two halves', short: 'halves', blurb: 'Two equal halves. The second is joined to the first in its last round.' },
  'one-piece': { label: 'End to end', short: 'end to end', blurb: 'One piece in joined rounds, from one end of the ball to the other.' },
  spiral: { label: 'One spiral', short: 'spiral', blurb: 'One unbroken spiral from end to end: no joins and no rounds to be seen.' },
};
/** A filter over the cards: all first, then by the way they are made, then those in two colours. */
export type Filter = 'all' | Construction | 'two';
export const passes = (f: Filter, s: BallStyle): boolean => f === 'all' || (f === 'two' ? !!s.design.second : s.design.construction === f);
export const filters = (styles: readonly BallStyle[]): { value: Filter; label: string; n: number }[] =>
  (['all', ...CONSTRUCTIONS, 'two'] as const).map((value) => ({ value, label: value === 'all' ? 'All' : value === 'two' ? 'Two colours' : WAY_WORDS[value].label, n: styles.filter((s) => passes(value, s)).length })).filter((f) => f.n > 0);

export interface Balloon { name: string; hex: string }
export const BALLOONS: readonly Balloon[] = [
  { name: 'Red', hex: '#a32626' }, { name: 'Dark green', hex: '#1f5a45' }, { name: 'Dark blue', hex: '#1c3557' }, { name: 'Blue', hex: '#1f4e79' }, { name: 'Purple', hex: '#6a3a86' }, { name: 'Wine', hex: '#7b2d4f' }, { name: 'Dusty rose', hex: '#b3908a' }, { name: 'Pearl', hex: '#efe6d2' },
];
/** Balloons chosen for a design; any other gets one that its thread stands out from. */
const CHOSEN: Readonly<Record<string, string>> = {
  'first-frost': '#a32626', 'fir-cone': '#1f5a45', mistletoe: '#1f4e79', 'merry-go-round': '#efe6d2', 'pineapple-glass': '#1f4e79', 'feather-crown': '#7b2d4f', 'paper-lantern': '#6a3a86', 'slow-eddy': '#1c3557', 'open-fans': '#1f5a45', 'one-thread': '#a32626', 'winding-ribbon': '#efe6d2',
  cobweb: '#1c3557', 'holly-berries': '#1f5a45', 'water-lilies': '#1f5a45', harlequin: '#6a3a86', chessboard: '#1c3557', sampler: '#1f5a45', 'jingle-bells': '#a32626', 'winter-wood': '#1c3557', 'candy-cane': '#1f5a45', 'ric-rac': '#a32626', 'red-roofs': '#1c3557', snowball: '#1f4e79', 'string-of-pearls': '#7b2d4f',
};
/** How light a colour looks, 0 to 1 (relative luminance). */
export function lightness(hex: string): number {
  const c = [1, 3, 5].map((k) => { const v = parseInt(hex.slice(k, k + 2), 16) / 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; });
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
}
/** How well two colours are told apart: 1 the same, 21 black on white. */
export const contrast = (a: string, b: string): number => { const [x, y] = [lightness(a), lightness(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
const lab = (hex: string): number[] => {
  const [r, g, b] = [1, 3, 5].map((k) => { const v = parseInt(hex.slice(k, k + 2), 16) / 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; });
  const [x, y, z] = [(0.4124 * r + 0.3576 * g + 0.1805 * b) / 0.9505, 0.2126 * r + 0.7152 * g + 0.0722 * b, (0.0193 * r + 0.1192 * g + 0.9505 * b) / 1.089].map((t) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116));
  return [116 * y - 16, 500 * (x - y), 200 * (y - z)];
};
/** Two colours side by side that are not taken for one: by lightness or by hue (CIE 1976, 100 is black beside white). Red and green are as light as each other. */
export const unlike = (a: string, b: string): boolean => { const p = lab(a), q = lab(b); return Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]) >= 30; };
/** A balloon for a thread: one it stands out from, `pick` choosing among those that do. A second thread must not be lost on it either. */
export function balloonFor(thread: string, pick = 0, second?: string): string {
  const all = second ? BALLOONS.filter((b) => unlike(b.hex, second)) : BALLOONS, good = all.filter((b) => contrast(b.hex, thread) >= 4), of = good.length ? good : [...all].sort((a, b) => contrast(b.hex, thread) - contrast(a.hex, thread)).slice(0, 1);
  return of[pick % of.length].hex;
}
export const balloonOf = (s: BallStyle): string => CHOSEN[s.id] ?? balloonFor(s.design.color.hex, s.id.length, s.design.second?.hex);

/** Thread colours to choose from, besides one's own. */
export const THREAD_COLORS: readonly BallDesign['color'][] = [
  { name: 'White', hex: '#f6f3ec' }, { name: 'Ecru', hex: '#eadfc6' }, { name: 'Ice blue', hex: '#a9c3d6' }, { name: 'Silver grey', hex: '#c3c5c8' }, { name: 'Old gold', hex: '#cfa445' }, { name: 'Holly red', hex: '#a83232' }, { name: 'Pine', hex: '#3f6a55' }, { name: 'Plum', hex: '#7b4a68' },
];
/** A second colour to begin with: red with light threads, white with dark ones. */
export const secondFor = (first: string): BallDesign['color'] => ['Holly red', 'White', 'Pine'].map((n) => THREAD_COLORS.find((c) => c.name === n)!).find((c) => contrast(c.hex, first) >= 3) ?? THREAD_COLORS[0];
const r1 = (v: number) => (Math.round(v * 10) / 10).toFixed(1).replace(/\.0$/, '');
/** "8 cm (3.1 in)": both units, the person's own first. */
export const across = (cm: number, units: 'cm' | 'in'): string => (units === 'cm' ? `${r1(cm)}\u00a0cm (${r1(cm / 2.54)}\u00a0in)` : `${r1(cm / 2.54)}\u00a0in (${r1(cm)}\u00a0cm)`);
export const oneUnit = (cm: number, units: 'cm' | 'in'): string => (units === 'cm' ? `${r1(cm)}\u00a0cm` : `${r1(cm / 2.54)}\u00a0in`);
