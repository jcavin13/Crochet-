/**
 * The animals: what each is made of, and its proportions against the height of the whole. Generic animals only: no
 * characters, no brands. A person's own proportions (`AnimalDesign.proportions`) multiply these.
 */
import type { AnimalDesign, Colour, Extra, Part, Proportions, Role, Species } from './types';

export interface Look {
  title: string;
  /** usual height (cm) */
  size: number;
  /** width and height of the head and width of the body, over the height of the whole */
  headW: number; headH: number; bodyW: number;
  /** length of a body that lies (on four legs), over the height */
  bodyL: number;
  /** where the head is widest, from its top (0.5: in the middle) */
  low: number;
  /** width of the neck over the width of the head */
  neck: number;
  /** eyes: degrees above the middle of the head, degrees out from the front, size over the height */
  eyeUp: number; eyeOut: number; eye: number;
  /** muzzle: width over the head's width, depth over its own width, degrees above the middle */
  muzzleW: number; muzzleDeep: number; muzzleUp: number;
  /** ears: length and width over the head's width, degrees above the middle where they are sewn */
  earL: number; earW: number; earUp: number;
  /** arms, legs, tail: length and width over the height */
  armL: number; armW: number; legL: number; legW: number; tailL: number; tailW: number;
}

const BASE: Look = {
  title: '', size: 20, headW: 0.55, headH: 0.49, bodyW: 0.46, bodyL: 0.66, low: 0.53, neck: 0.42, eyeUp: 1, eyeOut: 28, eye: 0.048,
  muzzleW: 0.42, muzzleDeep: 0.4, muzzleUp: -21, earL: 0.27, earW: 0.34, earUp: 47,
  armL: 0.32, armW: 0.13, legL: 0.32, legW: 0.15, tailL: 0.1, tailW: 0.12,
};

export const LOOKS: Record<Species, Look> = {
  bear: { ...BASE, title: 'Bear' },
  bunny: { ...BASE, title: 'Bunny', headW: 0.5, eyeOut: 31, muzzleW: 0.32, muzzleDeep: 0.34, earL: 0.84, earW: 0.31, earUp: 74, armW: 0.115, legL: 0.35, tailW: 0.16 },
  cat: { ...BASE, title: 'Cat', headW: 0.58, headH: 0.47, bodyW: 0.42, eyeOut: 32, muzzleW: 0.32, muzzleDeep: 0.3, earL: 0.33, earW: 0.36, earUp: 53, armW: 0.11, legW: 0.135, tailL: 0.62, tailW: 0.07 },
  dog: { ...BASE, title: 'Dog', headW: 0.51, muzzleW: 0.48, muzzleDeep: 0.48, eyeUp: 8, eyeOut: 26, earL: 0.74, earW: 0.37, earUp: 40, tailL: 0.3, tailW: 0.075 },
  fox: { ...BASE, title: 'Fox', headW: 0.57, headH: 0.5, bodyW: 0.42, muzzleW: 0.42, muzzleDeep: 0.72, muzzleUp: -17, eyeUp: 5, eyeOut: 31, earL: 0.42, earW: 0.38, earUp: 55, armW: 0.11, legW: 0.135, tailL: 0.56, tailW: 0.17 },
  pig: { ...BASE, title: 'Pig', size: 18, headW: 0.58, headH: 0.53, bodyW: 0.5, bodyL: 0.74, muzzleW: 0.34, muzzleDeep: 0.4, muzzleUp: -8, eyeUp: 14, eyeOut: 33, earL: 0.3, earW: 0.4, earUp: 46, legL: 0.27, legW: 0.17, tailL: 0.16, tailW: 0.04 },
  mouse: { ...BASE, title: 'Mouse', headW: 0.5, headH: 0.46, bodyW: 0.42, muzzleW: 0.36, muzzleDeep: 0.62, muzzleUp: -16, eyeUp: 6, eyeOut: 29, earL: 0.48, earW: 0.56, earUp: 44, armW: 0.105, legW: 0.125, tailL: 0.7, tailW: 0.035 },
  elephant: { ...BASE, title: 'Elephant', headW: 0.53, headH: 0.49, bodyW: 0.48, muzzleW: 0.27, muzzleDeep: 2.6, muzzleUp: -10, eyeUp: 14, eyeOut: 34, earL: 0.5, earW: 0.66, earUp: 12, legL: 0.28, legW: 0.18, armW: 0.145, tailL: 0.2, tailW: 0.04 },
  sheep: { ...BASE, title: 'Sheep', size: 18, headW: 0.46, headH: 0.5, bodyW: 0.56, bodyL: 0.76, muzzleW: 0.5, earL: 0.42, earW: 0.24, earUp: 18, eyeUp: -4, legL: 0.27, legW: 0.125, tailW: 0.13 },
  frog: { ...BASE, title: 'Frog', headW: 0.64, headH: 0.44, bodyW: 0.47, eyeUp: 48, eyeOut: 40, eye: 0.055, armW: 0.105, legL: 0.38, legW: 0.135 },
  dragon: { ...BASE, title: 'Dragon', headW: 0.5, headH: 0.45, bodyW: 0.5, muzzleW: 0.56, muzzleDeep: 0.44, muzzleUp: -17, eyeUp: 13, eyeOut: 27, tailL: 0.62, tailW: 0.24, earL: 0.34, earW: 0.2, legW: 0.17 },
  turtle: { ...BASE, title: 'Turtle', size: 9, headW: 0.62, headH: 0.7, bodyW: 1.5, eyeUp: 18, eyeOut: 52, eye: 0.09, legL: 0.46, legW: 0.34, tailL: 0.24, tailW: 0.13 },
  penguin: { ...BASE, title: 'Penguin', headW: 0.5, headH: 0.42, bodyW: 0.58, neck: 0.86, eyeUp: 8, eyeOut: 24, muzzleW: 0.17, muzzleDeep: 0.85, muzzleUp: -21, armL: 0.38, armW: 0.17, legL: 0.17, legW: 0.15, tailL: 0.12, tailW: 0.12 },
  duck: { ...BASE, title: 'Duck', headW: 0.5, headH: 0.46, bodyW: 0.54, eyeUp: 8, eyeOut: 36, muzzleW: 0.4, muzzleDeep: 0.62, muzzleUp: -8, armL: 0.3, armW: 0.2, legL: 0.19, legW: 0.15, tailL: 0.15, tailW: 0.14 },
  octopus: { ...BASE, title: 'Octopus', size: 12, headW: 1, headH: 1, eyeUp: -14, eyeOut: 24, eye: 0.075, legL: 0.72, legW: 0.19 },
  whale: { ...BASE, title: 'Whale', size: 10, bodyW: 1.4, headW: 1.4, eyeUp: -2, eyeOut: 34, eye: 0.08, armL: 0.42, armW: 0.27, tailL: 0.78, tailW: 0.4 },
};

export const colour = (name: string, hex: string): Colour => ({ name, hex });
const c = colour;
const THREAD = c('Black', '#2a2624'), CREAM = c('Cream', '#fbf0da'), BLUSH = c('Blush', '#eda79d');
const ONE: Proportions = { head: 1, body: 1, ears: 1, muzzle: 1, arms: 1, legs: 1, tail: 1, eyes: 1 };

type Preset = Pick<AnimalDesign, 'posture' | 'ears' | 'muzzle' | 'arms' | 'legs' | 'tail'> & { extras?: Extra[]; onePiece?: boolean; colours: Partial<Record<Role, Colour>> };
const PRESETS: Record<Species, Preset> = {
  bear: { posture: 'sitting', ears: 'round', muzzle: 'round', arms: 'arms', legs: 'legs', tail: 'ball', colours: { main: c('Honey', '#d59a58') } },
  bunny: { posture: 'sitting', ears: 'long', muzzle: 'round', arms: 'arms', legs: 'legs', tail: 'ball', colours: { main: c('Oatmeal', '#e2cba8'), light: c('White', '#fffaf0'), accent: c('Rose', '#dc8f92') } },
  cat: { posture: 'sitting', ears: 'pointed', muzzle: 'round', arms: 'arms', legs: 'legs', tail: 'long', extras: ['whiskers'], colours: { main: c('Slate grey', '#9aa0ab'), light: c('White', '#fffaf0'), accent: c('Rose', '#dc8f92') } },
  dog: { posture: 'sitting', ears: 'floppy', muzzle: 'round', arms: 'arms', legs: 'legs', tail: 'long', colours: { main: c('Caramel', '#ddb27a'), dark: c('Chestnut', '#7d5138') } },
  fox: { posture: 'sitting', ears: 'pointed', muzzle: 'pointed', arms: 'arms', legs: 'legs', tail: 'bushy', colours: { main: c('Rust', '#d8703a'), dark: c('Dark brown', '#573f35') } },
  pig: { posture: 'fours', ears: 'pointed', muzzle: 'snout', arms: 'none', legs: 'legs', tail: 'curl', colours: { main: c('Pink', '#f0b5b0'), accent: c('Deep pink', '#df8b8a') } },
  mouse: { posture: 'sitting', ears: 'round', muzzle: 'pointed', arms: 'arms', legs: 'legs', tail: 'thin', extras: ['innerears'], colours: { main: c('Mouse grey', '#b3aca5'), light: c('Shell pink', '#f3cdc2'), accent: c('Rose', '#dc8f92') } },
  elephant: { posture: 'sitting', ears: 'big', muzzle: 'trunk', arms: 'arms', legs: 'legs', tail: 'thin', colours: { main: c('Blue grey', '#9fb1bf') } },
  sheep: { posture: 'fours', ears: 'side', muzzle: 'none', arms: 'none', legs: 'legs', tail: 'ball', extras: ['wool'], colours: { main: c('Wool white', '#f8f0e0'), dark: c('Biscuit', '#c9ab8c') } },
  frog: { posture: 'sitting', ears: 'none', muzzle: 'none', arms: 'arms', legs: 'legs', tail: 'none', extras: ['eyebumps', 'belly', 'cheeks'], colours: { main: c('Leaf green', '#8fb35c'), light: c('Pale lime', '#e9edb8') } },
  dragon: { posture: 'sitting', ears: 'none', muzzle: 'round', arms: 'arms', legs: 'legs', tail: 'thick', extras: ['horns', 'spikes', 'wings', 'belly'], colours: { main: c('Sea green', '#5fa294'), light: c('Straw', '#f3e2ab'), accent: c('Coral', '#e98662') } },
  turtle: { posture: 'low', ears: 'none', muzzle: 'none', arms: 'none', legs: 'legs', tail: 'stub', colours: { main: c('Moss', '#a6bb74'), dark: c('Bark', '#8f6b48'), light: c('Straw', '#ecd9a4') } },
  penguin: { posture: 'standing', ears: 'none', muzzle: 'beak', arms: 'flippers', legs: 'feet', tail: 'stub', extras: ['belly', 'eyepatches'], onePiece: true, colours: { main: c('Night blue', '#4a5a73'), light: c('White', '#fffaf0'), accent: c('Orange', '#ef9d42') } },
  duck: { posture: 'standing', ears: 'none', muzzle: 'bill', arms: 'wings', legs: 'feet', tail: 'stub', extras: ['cheeks'], colours: { main: c('Butter yellow', '#f7d876'), accent: c('Orange', '#ec9544') } },
  octopus: { posture: 'arms', ears: 'none', muzzle: 'none', arms: 'none', legs: 'none', tail: 'none', extras: ['cheeks'], colours: { main: c('Dusty violet', '#b79dc6') } },
  whale: { posture: 'low', ears: 'none', muzzle: 'none', arms: 'flippers', legs: 'none', tail: 'fluke', extras: ['cheeks', 'spout'], colours: { main: c('Harbour blue', '#7199b8'), light: c('White', '#fffaf0'), accent: c('Pale aqua', '#c4e4e8') } },
};

/** Its own colours, for every use a yarn can have. */
export function coloursOf(species: Species): Record<Role, Colour> {
  const o = PRESETS[species].colours;
  return { main: o.main!, light: o.light ?? CREAM, dark: o.dark ?? c('Dark brown', '#573f35'), accent: o.accent ?? c('Rose', '#dc8f92'), blush: BLUSH, thread: THREAD };
}

/** An animal as it comes. */
export function animal(species: Species, over: Partial<AnimalDesign> = {}): AnimalDesign {
  const { extras, colours: _own, ...p } = PRESETS[species];
  return {
    title: LOOKS[species].title, species, sizeCm: LOOKS[species].size, yarnId: 'dk-3_4.0mm', eyes: 'safety', ...p, extras: extras ?? [], proportions: { ...ONE },
    colours: coloursOf(species),
    ...over,
  };
}
/** Whose part each kind is: chosen for another animal, it brings its measures along (long ears on a bear are a bunny's). */
const OWNER = {
  ears: { round: 'bear', pointed: 'cat', long: 'bunny', floppy: 'dog', big: 'elephant', side: 'sheep' },
  muzzle: { round: 'bear', pointed: 'fox', snout: 'pig', beak: 'penguin', bill: 'duck', trunk: 'elephant' },
  arms: { arms: 'bear', wings: 'duck', flippers: 'penguin' },
  legs: { legs: 'bear', feet: 'penguin' },
  tail: { ball: 'bear', long: 'cat', thin: 'mouse', bushy: 'fox', thick: 'dragon', curl: 'pig', stub: 'penguin', fluke: 'whale' },
} as const satisfies Record<string, Record<string, Species>>;
const MEASURES = { ears: ['earL', 'earW', 'earUp'], muzzle: ['muzzleW', 'muzzleDeep', 'muzzleUp'], arms: ['armL', 'armW'], legs: ['legL', 'legW'], tail: ['tailL', 'tailW'] } as const;
/** Whose this part is: the animal's own kind, or the parent it comes from. */
export const kindOf = (d: AnimalDesign, part: Part): Species => d.cross?.parts[part] ?? d.species;
/** The kinds that are all head, or all shell, close to the ground. */
export const LOW: readonly Species[] = ['turtle', 'whale', 'octopus'];
/** The heads of those three when they sit on the neck of another body. */
const AS_HEAD: Partial<Record<Species, Partial<Look>>> = {
  octopus: { headW: 0.6, headH: 0.55, low: 0.46, neck: 0.4, eyeUp: -4, eyeOut: 24, eye: 0.052 },
  whale: { headW: 0.68, headH: 0.44, low: 0.56, neck: 0.36, eyeUp: 0, eyeOut: 33, eye: 0.048 },
  turtle: { headW: 0.48, headH: 0.45, low: 0.52, neck: 0.44, eyeUp: 10, eyeOut: 36, eye: 0.052 },
};
/** Limbs and tails of those three on a body that sits or stands, over its height. */
const AS_PART: Partial<Record<Species, Partial<Look>>> = {
  octopus: { legL: 0.5, legW: 0.13 }, whale: { armL: 0.34, armW: 0.18, tailL: 0.46, tailW: 0.24 }, turtle: { legL: 0.24, legW: 0.17, tailL: 0.13, tailW: 0.1 },
};
const HEAD = ['headW', 'headH', 'low', 'neck', 'eyeUp', 'eyeOut', 'eye'] as const;
/** A shell with the turtle's own head, which looks out from under it; with ears, a nose or anything else on it the head stands on a neck. */
export const ownHead = (d: AnimalDesign): boolean => d.species === 'turtle' && kindOf(d, 'head') === 'turtle' && d.ears === 'none' && d.muzzle === 'none' && !d.extras.some((x) => ON_HEAD.includes(x));
const ON_HEAD: readonly Extra[] = ['cheeks', 'whiskers', 'horns', 'eyebumps', 'eyepatches', 'wool', 'spout'];
/** A face without a nose of its own, only a smile. */
export const plainFace = (d: AnimalDesign): boolean => (d.cross ? LOW.includes(kindOf(d, 'head')) : d.posture === 'low' || d.posture === 'arms');
/** The measures of a baby, each part's from the parent it comes from. */
function crossLook(d: AnimalDesign): Look {
  const out = { ...LOOKS[d.species] }, low = LOW.includes(d.species), whole = d.species === 'whale' || d.species === 'octopus';
  const own = (part: 'ears' | 'muzzle' | 'arms' | 'legs' | 'tail'): Look => {
    // (a kind of part this parent does not have itself: whose it usually is)
    const s = kindOf(d, part), kind = d[part], usual = (OWNER[part] as Record<string, Species>)[kind], from = PRESETS[s][part] === kind || kind === 'eight' || !usual ? (kind === 'eight' ? 'octopus' : s) : usual;
    return { ...LOOKS[from], ...(low ? {} : AS_PART[from]) };
  };
  if (!whole) { const h = kindOf(d, 'head'), L = { ...LOOKS[h], ...AS_HEAD[h] }; if (!ownHead(d)) for (const k of HEAD) out[k] = L[k]; }
  for (const part of ['ears', 'muzzle', 'arms', 'legs', 'tail'] as const) if (d[part] !== 'none') { const from = own(part); for (const k of MEASURES[part]) out[k] = from[k]; }
  // short enough to end above eight arms on the table
  if (d.legs === 'eight' && !low) out.armL *= 0.84;
  if (low) {
    // on a body as wide as that, parts measured by a head or by the height of an animal that sits
    const f = whole ? (d.ears === 'long' || d.ears === 'floppy' || d.ears === 'big' ? 0.62 : 0.8) : 1;
    out.earL *= f; out.earW *= f; out.muzzleW *= whole ? 0.72 : 1;
    if (!LOW.includes(kindOf(d, 'tail')) && d.tail !== 'none' && d.tail !== 'fluke') { out.tailL *= 1.25; out.tailW *= 1.35; }
    if (d.species === 'whale' && kindOf(d, 'legs') !== 'turtle') { out.legL = d.legs === 'eight' ? 0.62 : 0.36; out.legW = d.legs === 'eight' ? 0.2 : 0.27; }
    if (d.species === 'turtle' && kindOf(d, 'legs') !== 'turtle') { out.legL = d.legs === 'eight' ? 0.66 : 0.46; out.legW = d.legs === 'eight' ? 0.22 : 0.3; }
    if (d.species === 'turtle' && !ownHead(d)) { const g = 1.5; out.headW *= g; out.headH *= g; out.eye *= g; }
    if (d.muzzle === 'trunk') out.muzzleDeep *= 0.62;
    if (whole && d.muzzle !== 'none') { out.eyeUp = Math.max(out.eyeUp, 8); out.muzzleUp = Math.max(out.muzzleUp, -17); }
  }
  return out;
}
export function lookOf(d: AnimalDesign): Look {
  if (d.cross) return crossLook(d);
  const out = { ...LOOKS[d.species] }, own = PRESETS[d.species];
  for (const part of ['ears', 'muzzle', 'arms', 'legs', 'tail'] as const) {
    if (d[part] === own[part] || d[part] === 'none') continue;
    const from = LOOKS[(OWNER[part] as Record<string, Species>)[d[part]]];
    for (const k of MEASURES[part]) out[k] = from[k];
  }
  return out;
}

/** Colour keys of the pattern. */
export const ROLE_KEY: Record<Role, string> = { main: 'A', light: 'B', dark: 'C', accent: 'D', blush: 'E', thread: 'K' };
