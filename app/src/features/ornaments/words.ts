/** What the page of the lace shapes calls things, and the colour of the form in the picture. */
import type { Edge, FormDesign, FormIdea, FormStyle, Shape } from '@/core/form';
import { BALLOONS, contrast, unlike, type Balloon } from '@/features/balls/words';

export type Ornament = Shape | 'ball';
/** The shapes in the order they are offered; the lace balls are one of them. */
export const ORNAMENTS: readonly { shape: Ornament; label: string; blurb: string }[] = [
  { shape: 'ball', label: 'Ball', blurb: 'On a balloon' }, { shape: 'tree', label: 'Tree', blurb: 'On a paper cone' }, { shape: 'bell', label: 'Bell', blurb: 'On a ball in a cone' }, { shape: 'egg', label: 'Egg', blurb: 'On a plastic egg' },
  { shape: 'icicle', label: 'Icicle', blurb: 'On a slim cone' }, { shape: 'angel', label: 'Angel', blurb: 'On a paper cone' }, { shape: 'lantern', label: 'Lantern cover', blurb: 'On a jam jar' },
];
/** 'tree', 'lantern cover': in the middle of a sentence. */
export const THING: Readonly<Record<Shape, string>> = { tree: 'tree', bell: 'bell', egg: 'egg', icicle: 'icicle', angel: 'angel', lantern: 'lantern cover' };
export const aThing = (s: Shape): string => `${/^[aei]/.test(THING[s]) ? 'an' : 'a'} ${THING[s]}`;
/** What it is dried on, as "its …". */
export const ITS_FORM: Readonly<Record<Shape, string>> = { tree: 'cone', bell: 'form', egg: 'egg', icicle: 'cone', angel: 'cone', lantern: 'jar' };

const IDEA_WORDS: Readonly<Record<FormIdea, string>> = {
  star: 'Star', leaves: 'Straight bands', fans: 'Columns of shells', scales: 'Scales', puffs: 'Puffs in a net', wheel: 'Spokes and hoops', pineapple: 'Pineapples', swirl: 'Slanting bands', berries: 'Puffs side by side',
  boughs: 'Rows of fans', petals: 'Petals', web: 'Web', diamonds: 'Diamonds', chequers: 'Chequers', belt: 'Belt of pictures', arches: 'Arched windows', twist: 'Winding bands', ropes: 'Ropes of puffs', ribs: 'Ribs', tiers: 'Flounces', garland: 'Garlands',
};
export const ideaWord = (i: FormIdea): string => IDEA_WORDS[i];
export const EDGE_WORDS: Readonly<Record<Edge, string>> = { plain: 'Plain', loops: 'Loops', scallops: 'Scallops', points: 'Points', picots: 'Picots', fans: 'Open fans', flounce: 'A last flounce' };

/** Colours for the form in the picture: those of the balloons, and card as it is. */
export const PAINTS: readonly Balloon[] = [{ name: 'Blue-grey', hex: '#7f93a3' }, { name: 'Card', hex: '#d9cdb6' }, ...['Dark blue', 'Dark green', 'Red', 'Wine', 'Purple', 'Dusty rose'].map((n) => BALLOONS.find((b) => b.name === n)!)];
const paint = (name: string) => PAINTS.find((p) => p.name === name)!.hex;
/** A colour that the thread stands out from; `pick` chooses among those that do. */
export function paintFor(d: Pick<FormDesign, 'color' | 'second' | 'shape'>, pick?: number): string {
  // (an icicle over a warm colour does not look like ice)
  const ok = PAINTS.filter((p) => (d.shape !== 'icicle' || /blue/i.test(p.name) || p.name === 'Purple') && contrast(p.hex, d.color.hex) >= 1.9 && unlike(p.hex, d.color.hex) && (!d.second || d.shape === 'angel' || (contrast(p.hex, d.second.hex) >= 1.25 && unlike(p.hex, d.second.hex)))), strong = ok.filter((p) => contrast(p.hex, d.color.hex) >= 3.5);
  if (pick !== undefined && strong.length) return strong[pick % strong.length].hex;
  return (ok[0] ?? [...PAINTS].sort((a, b) => contrast(b.hex, d.color.hex) - contrast(a.hex, d.color.hex))[0]).hex;
}
/** Chosen for a design; any other gets one that its thread stands out from. */
const CHOSEN: Readonly<Record<string, string>> = {
  'petticoat-tree': 'Dark green', 'garland-tree': 'Card', 'chapel-bell': 'Red', 'dewdrop-bell': 'Dark green', 'fan-bell': 'Wine', 'star-bell': 'Dark blue', 'star-egg': 'Purple', 'basket-egg': 'Dark green', 'shell-egg': 'Purple', 'petal-egg': 'Wine',
  'needle-icicle': 'Dark blue', 'twisted-icicle': 'Purple', 'little-town': 'Dark blue', 'church-windows': 'Wine', 'diamond-panes': 'Dark blue', 'feather-angel': 'Dark blue', 'pleated-angel': 'Red',
};
export const paintOf = (s: FormStyle): string => (CHOSEN[s.id] ? paint(CHOSEN[s.id]) : paintFor(s.design));

const r1 = (v: number) => (Math.round(v * 10) / 10).toFixed(1).replace(/\.0$/, '');
/** A length in mm, in the person's unit: "12.5 cm", "4.9 in". */
export const long = (mm: number, units: 'cm' | 'in'): string => (units === 'cm' ? `${r1(mm / 10)}\u00a0cm` : `${r1(mm / 25.4)}\u00a0in`);
/** Both units, the person's own first. */
export const both = (mm: number, units: 'cm' | 'in'): string => `${long(mm, units)} (${long(mm, units === 'cm' ? 'in' : 'cm')})`;
