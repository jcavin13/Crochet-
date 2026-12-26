/** What the page of the lace shawls calls things, in a crocheter's words. */
import { FORMS, SPAN_CM, type Border, type Idea, type Shape, type ShawlColor, type ShawlDesign, type Size, type YarnId } from '@/core/shawl';

export const SHAPE_WORDS: Readonly<Record<Shape, { label: string; blurb: string }>> = {
  triangle: { label: 'Triangle', blurb: 'Straight along the top, a point at the back' }, 'half circle': { label: 'Half circle', blurb: 'Straight along the top, round below' }, crescent: { label: 'Crescent', blurb: 'Bent round the neck, with long wings' },
};
const IDEA_WORDS: Readonly<Record<Idea, string>> = { net: 'Open mesh', clusters: 'Groups of three', bands: 'Solid and open bands', diamonds: 'Diamonds', leaves: 'Twigs', steps: 'Staircase', star: 'Rosettes', pineapples: 'Pineapples' };
export const ideaWord = (i: Idea): string => IDEA_WORDS[i];
export const IDEA_BLURB: Readonly<Record<Idea, string>> = {
  net: 'A light net with a thin line now and then', clusters: 'Three stitches in every gap, as in a granny square', bands: 'Closed rows and net in turn', diamonds: 'Closed diamonds in a net', leaves: 'Small slanting twigs in a net', steps: 'Closed blocks set like stairs', star: 'Rosettes in a net', pineapples: 'A ring of pineapples',
};
/** The variants an idea has in a shape, where it has two. */
export function variants(d: Pick<ShawlDesign, 'idea' | 'shape'>): readonly string[] {
  if ((FORMS[d.idea][d.shape] ?? 0) < 2) return [];
  return d.idea === 'bands' ? ['Narrow bands of groups', 'Groups and wide net'] : d.idea === 'steps' ? ['Stairs', 'Frames'] : d.shape === 'triangle' ? ['Diamonds', 'Lozenges'] : ['Small diamonds', 'Large diamonds'];
}
export const BORDER_WORDS: Readonly<Record<Border, string>> = { shells: 'Shells', 'open fans': 'Open fans', 'leaf points': 'Leaf points', 'picot loops': 'Picot loops' };
export const YARN_WORDS: Readonly<Record<YarnId, { label: string; hook: string; hint: string }>> = {
  lace: { label: 'Lace', hook: '3.5 mm hook', hint: 'The finest: light as a cobweb, and the most rows' }, fingering: { label: 'Fingering', hook: '4 mm hook', hint: 'Fine sock yarn: soft folds, many rows' },
  dk: { label: 'DK', hook: '4 mm hook', hint: 'A middle yarn on a hook a size larger than usual' }, worsted: { label: 'Worsted', hook: '5 mm hook', hint: 'Quick and warm: the fewest rows' },
};
export const yarnLine = (y: YarnId): string => `${YARN_WORDS[y].label}, ${YARN_WORDS[y].hook}`;
export const SIZE_WORDS: Readonly<Record<Size, string>> = { small: 'Small, for the shoulders', medium: 'Medium', large: 'Large, to wrap in' };
export const sizeSpan = (shape: Shape, z: Size): number => SPAN_CM[shape][z];

/** What the yarns do, one word each: what "colours" means for this idea. */
export const colorRoles = (d: Pick<ShawlDesign, 'idea' | 'colors'>): string[] => {
  const n = d.colors.length;
  if (n < 2) return ['Colour'];
  if (d.idea === 'clusters') return n > 2 ? ['First stripe and border', 'Second stripe', 'Third stripe'] : ['First stripe', 'Second stripe and border'];
  if (d.idea === 'bands') return ['Closed bands', 'Open bands and border'];
  if (d.idea === 'net') return ['Shawl', 'Border'];
  return ['Shawl', d.idea === 'pineapples' || d.idea === 'diamonds' ? 'Border and lines' : 'Border'];
};

type Units = 'cm' | 'in';
const inches = (cm: number) => cm / 2.54;
/** A length in cm in the person's unit: "150 cm", "59 in". */
export const long = (cm: number, units: Units): string => (units === 'cm' ? `${Math.round(cm)}\u00a0cm` : `${Math.round(inches(cm))}\u00a0in`);
/** Both units, the person's own first. */
export const both = (cm: number, units: Units): string => `${long(cm, units)} (${long(cm, units === 'cm' ? 'in' : 'cm')})`;
/** "149 by 69 cm (59 by 27 in)" */
export function across(span: number, deep: number, units: Units, other = true): string {
  const one = (u: Units) => { const f = (x: number) => Math.round(u === 'cm' ? x : inches(x)); return `${f(span)} by ${f(deep)}\u00a0${u}`; };
  return other ? `${one(units)} (${one(units === 'cm' ? 'in' : 'cm')})` : one(units);
}
export const yards = (m: number): number => Math.ceil((m * 1.0936) / 10) * 10;
export const metres = (m: number): string => `${m}\u00a0m (${yards(m)}\u00a0yd)`;

/** Yarns to choose from besides one's own. Any can be chosen; "Surprise me" draws from those that stand out from the page. */
export const COLORS: readonly ShawlColor[] = [
  { name: 'Cream', hex: '#efe6d2' }, { name: 'Oat', hex: '#d1bd93' }, { name: 'Pearl grey', hex: '#b9bcc2' }, { name: 'Honey', hex: '#d2a24c' }, { name: 'Rust', hex: '#b5603c' }, { name: 'Raspberry', hex: '#a8485f' }, { name: 'Blush', hex: '#dcb0a4' }, { name: 'Heather', hex: '#9a7fa3' },
  { name: 'Aubergine', hex: '#6d4a6a' }, { name: 'Midnight', hex: '#3f4f78' }, { name: 'Slate blue', hex: '#5f7d99' }, { name: 'Sea', hex: '#5d8f9c' }, { name: 'Pine', hex: '#40695a' }, { name: 'Moss', hex: '#7f8f5a' }, { name: 'Charcoal', hex: '#4a4a4f' },
];
const light = (hex: string) => { const [r, g, b] = [1, 3, 5].map((k) => parseInt(hex.slice(k, k + 2), 16)); return 0.3 * r + 0.6 * g + 0.1 * b; };
/** Another colour to go with these: one that is easily told apart from all of them. */
export const another = (have: readonly ShawlColor[]): ShawlColor => [...COLORS].sort((a, b) => Math.min(...have.map((h) => Math.abs(light(b.hex) - light(h.hex)))) - Math.min(...have.map((h) => Math.abs(light(a.hex) - light(h.hex)))))[0];
