/**
 * What a baby is called. Its kind comes from both parents ("Drabbit"): the front of one word, the end of the other. All of them were read through as
 * they come out; where one read badly (a rude word at the join, somebody's character) `BETTER` has another. The pet names are plain things, no
 * people's names.
 */
import type { Species } from '../animal';

const FRONT: Record<Species, string> = {
  bear: 'Bea', bunny: 'Bun', cat: 'Cat', dog: 'Dog', fox: 'Fox', pig: 'Pig', mouse: 'Mou', elephant: 'Ele', sheep: 'Shee', frog: 'Fro', dragon: 'Dra', turtle: 'Tur', penguin: 'Pen', duck: 'Duck', octopus: 'Octo', whale: 'Wha',
};
/** The end of a word, two of them; after a vowel, and after another letter where that reads better. */
const END: Record<Species, readonly [string, string, string?]> = {
  bear: ['bear', 'cub'], bunny: ['bunny', 'bbit', 'rabbit'], cat: ['cat', 'kitty'], dog: ['dog', 'pup'], fox: ['fox', 'foxling'], pig: ['pig', 'piglet'], mouse: ['mouse', 'squeak'], elephant: ['phant', 'lephant'], sheep: ['sheep', 'lamb'],
  frog: ['frog', 'hopper'], dragon: ['dragon', 'gon'], turtle: ['turtle', 'tle'], penguin: ['penguin', 'guin'], duck: ['duck', 'quack'], octopus: ['topus', 'topus', 'opus'], whale: ['whale', 'fin'],
};
const BETTER: Readonly<Record<string, readonly [string, string]>> = {
  'dragon bunny': ['Drabbit', 'Drabunny'], 'bear octopus': ['Bearopus', 'Bearopus'], 'bear turtle': ['Beaturtle', 'Bearturtle'], 'octopus cat': ['Octokitten', 'Octopurr'], 'cat dog': ['Catpup', 'Catpup'], 'pig dog': ['Piggypup', 'Piggypup'],
  'turtle dog': ['Turtlepup', 'Turpup'], 'turtle duck': ['Turtleduck', 'Turquack'], 'turtle dragon': ['Turtlegon', 'Turgon'], 'frog turtle': ['Frogturtle', 'Frurtle'], 'frog octopus': ['Froctopus', 'Froctopus'], 'whale sheep': ['Whaleep', 'Whalamb'], 'dog dragon': ['Dogdragon', 'Dragpup'],
};
/** The word for a baby whose head is of one kind and whose body, or the next most of it, is of another; `which`: 0 or 1, for there are two of nearly each. */
export function kindName(front: Species, end: Species, which: 0 | 1 = 0): string {
  if (front === end) return front[0].toUpperCase() + front.slice(1);
  const own = BETTER[`${front} ${end}`], a = FRONT[front], e = END[end];
  return own ? own[which] : a + (/[aeiou]$/.test(a) || !e[2] || (end === 'bunny' && !which) ? e[which] : e[2]);
}

/** What six of a litter are called, so that they can be told apart in the family tree. */
export const PET_NAMES = [
  'Pickle', 'Biscuit', 'Button', 'Crumpet', 'Noodle', 'Pudding', 'Bobbin', 'Muffin', 'Pebble', 'Waffle', 'Tuppence', 'Acorn', 'Dumpling', 'Tassel', 'Marmalade', 'Nutmeg', 'Turnip', 'Pretzel', 'Bramble', 'Thimble', 'Custard', 'Radish', 'Mitten', 'Sprout',
  'Truffle', 'Parsnip', 'Pompom', 'Clover', 'Gherkin', 'Tinsel', 'Cobble', 'Treacle', 'Fidget', 'Pancake', 'Bubbles', 'Walnut', 'Trinket', 'Porridge', 'Conker', 'Doodle', 'Tumble', 'Chutney', 'Ribbon', 'Popcorn', 'Whistle', 'Crouton', 'Puddle', 'Snowdrop',
] as const;

/** A doily's own two words, of which its young get one each. */
export const DOILY_WORDS: Readonly<Record<string, readonly [string, string]>> = {
  'classic-12': ['Classic', 'Wheel'], spiderweb: ['Spider', 'Web'], 'shell-fan': ['Shell', 'Fan'], 'petal-flower': ['Petal', 'Flower'], 'popcorn-mandala': ['Popcorn', 'Medallion'], coaster: ['Little', 'Coaster'], 'irish-rose': ['Irish', 'Rose'], 'leaf-rosette': ['Leaf', 'Rosette'],
  'picot-scallops': ['Picot', 'Star'], 'victorian-fans': ['Victorian', 'Fans'], 'trtr-wheel': ['Long-spoke', 'Wheel'], 'fringe-rosette': ['Fringed', 'Bloom'], 'chain-lace': ['Chain', 'Lace'], 'crab-coaster': ['Corded', 'Coaster'], 'ridged-rosette': ['Ridged', 'Rosette'], 'raised-coaster': ['Raised', 'Clover'],
  'point-rosette': ['Pointed', 'Rosette'], 'tiered-star': ['Tiered', 'Star'],
};
/** … and for one drawn from a number, or with a name of its own that gives no two words. */
export const LACE_FRONT = ['Frosted', 'Moonlit', 'Meadow', 'Harbour', 'Garden', 'Winter', 'Orchard', 'Evening', 'Dewdrop', 'Feather', 'Silver', 'Lantern', 'Ripple', 'Willow', 'Honeycomb', 'Thistle'] as const;
export const LACE_END = ['Dahlia', 'Compass', 'Daisy', 'Sunburst', 'Aster', 'Fountain', 'Ripples', 'Wreath', 'Crown', 'Clover', 'Lattice', 'Carousel', 'Ember', 'Pinwheel', 'Tide', 'Cobweb'] as const;
