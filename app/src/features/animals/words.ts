/** What the animal page calls things. */
import { LOOKS, offersOf, settled, type AnimalDesign, type AnimalPlan, type ArmKind, type EarKind, type Extra, type LegKind, type MuzzleKind, type Posture, type Proportions, type Role, type Species, type TailKind } from '@/core/animal';

export const EAR_WORDS: Readonly<Record<EarKind, string>> = { none: 'None', round: 'Round', pointed: 'Pointed', long: 'Long', floppy: 'Hanging', big: 'Very big', side: 'Sideways' };
export const MUZZLE_WORDS: Readonly<Record<MuzzleKind, string>> = { none: 'Flat face', round: 'Round', pointed: 'Pointed', snout: 'Pig’s snout', beak: 'Beak', bill: 'Duck’s bill', trunk: 'Trunk' };
export const ARM_WORDS: Readonly<Record<ArmKind, string>> = { none: 'None', arms: 'Arms', wings: 'Wings', flippers: 'Flippers' };
export const LEG_WORDS: Readonly<Record<LegKind, string>> = { none: 'None', legs: 'Legs', feet: 'Only feet', eight: 'Eight arms' };
export const TAIL_WORDS: Readonly<Record<TailKind, string>> = { none: 'None', ball: 'Ball', long: 'Long', thin: 'Very thin', bushy: 'Bushy', thick: 'Thick', curl: 'Curly', stub: 'Short', fluke: 'Tail fin' };
export const POSTURE_WORDS: Readonly<Record<Posture, string>> = { sitting: 'Sitting', standing: 'Standing', fours: 'On four legs', low: 'Low', arms: 'On its arms' };
export const EXTRA_WORDS: Readonly<Record<Extra, { label: string; blurb: string }>> = {
  belly: { label: 'Belly patch', blurb: 'A round patch on the front.' }, cheeks: { label: 'Pink cheeks', blurb: 'Two small circles below the eyes.' }, whiskers: { label: 'Whiskers', blurb: 'Embroidered on either side of the nose.' },
  innerears: { label: 'Lined ears', blurb: 'The inside of the ears in another colour.' }, horns: { label: 'Horns', blurb: 'Two small horns on top of the head.' }, spikes: { label: 'Spikes', blurb: 'A row of points down the back.' },
  wings: { label: 'Wings on the back', blurb: 'Two flat wings behind the shoulders.' }, eyebumps: { label: 'Eyes on bumps', blurb: 'As a frog has them.' }, eyepatches: { label: 'Eye patches', blurb: 'A round patch under each eye.' },
  wool: { label: 'Wool', blurb: 'Body and cap worked in bobbles.' }, tusks: { label: 'Tusks', blurb: 'One on either side of a trunk.' }, spout: { label: 'Water spout', blurb: 'It blows.' }, shell: { label: 'Shell', blurb: 'A turtle’s shell on the back.' },
};
export const PART_WORDS: Readonly<Record<keyof Proportions, string>> = { head: 'Head', body: 'Body', ears: 'Ears', muzzle: 'Nose', arms: 'Arms', legs: 'Legs', tail: 'Tail', eyes: 'Eyes' };
/** The same slider under another name, where the animal has it otherwise. */
export const partWord = (d: AnimalDesign, k: keyof Proportions): string => {
  if (k === 'head' && d.species === 'octopus') return 'Head and body';
  if (k === 'body' && d.species === 'turtle') return 'Shell';
  if (k === 'legs') return d.species === 'octopus' ? 'The eight arms' : d.legs === 'feet' && d.posture !== 'fours' ? 'Feet' : 'Legs';
  if (k === 'arms') return d.arms === 'arms' ? 'Arms' : ARM_WORDS[d.arms];
  if (k === 'muzzle') return ({ beak: 'Beak', bill: 'Bill', trunk: 'Trunk', snout: 'Snout' } as Partial<Record<MuzzleKind, string>>)[d.muzzle] ?? 'Muzzle';
  return PART_WORDS[k];
};
export const share = (v: number, long = false) => (v === 1 ? 'as usual' : v < 1 ? `${Math.round(100 * (1 - v))} % ${long ? 'shorter' : 'smaller'}` : `${Math.round(100 * (v - 1))} % ${long ? 'longer' : 'larger'}`);

/** Whether a part is said to be longer or shorter, not larger or smaller. */
export const isLong = (d: AnimalDesign, k: keyof Proportions): boolean => k === 'arms' || k === 'tail' || (k === 'legs' && (d.legs !== 'feet' || d.posture === 'fours'));
/** The group of what hangs on the body, by what this animal has: "Arms, legs and tail", "Flippers and tail"; empty when there is nothing to choose. */
export function limbsWord(d: AnimalDesign): string {
  const o = offersOf(d), has = (x: readonly unknown[], k: keyof Proportions) => x.length > 1 || o.sizes.includes(k), l = [...(has(o.arms, 'arms') ? [d.species === 'whale' ? 'flippers' : 'arms'] : []), ...(has(o.legs, 'legs') ? [d.species === 'octopus' ? 'arms' : 'legs'] : []), ...(has(o.tails, 'tail') ? ['tail'] : [])];
  const t = l.length > 1 ? `${l.slice(0, -1).join(', ')} and ${l[l.length - 1]}` : l[0] ?? ''; return t && t[0].toUpperCase() + t.slice(1);
}
/** The present answers of a group of choices in a few words, as they are on the finished animal: "Pointed ears, round nose, safety eyes". */
export function nowOf(d: AnimalDesign, group: 'body' | 'face' | 'limbs' | 'extras'): string {
  const x = settled(d).design, o = offersOf(d), low = (w: string) => w.toLowerCase();
  const sizes = (ks: readonly (keyof Proportions)[]) => ks.filter((k) => o.sizes.includes(k) && d.proportions[k] !== 1).map((k) => `${low(partWord(d, k))} ${share(d.proportions[k], isLong(d, k))}`);
  const words = {
    body: () => [...(o.postures.length > 1 ? [low(POSTURE_WORDS[x.posture])] : []), ...(x.onePiece ? ['in one piece'] : []), ...sizes(['head', 'body'])],
    face: () => [...(o.ears.length > 1 ? [x.ears === 'none' ? 'no ears' : `${low(EAR_WORDS[x.ears])} ears`] : []), ...(o.muzzles.length > 1 ? [x.muzzle === 'round' || x.muzzle === 'pointed' ? `${x.muzzle} nose` : low(MUZZLE_WORDS[x.muzzle])] : []), x.eyes === 'safety' ? 'safety eyes' : 'stitched eyes', ...sizes(['ears', 'muzzle', 'eyes'])],
    limbs: () => [...(o.arms.length > 1 ? [x.arms === 'none' ? `no ${d.species === 'whale' ? 'flippers' : 'arms'}` : low(ARM_WORDS[x.arms])] : []), ...(o.legs.length > 1 ? [x.legs === 'none' ? 'no legs' : low(LEG_WORDS[x.legs])] : []), ...(o.tails.length > 1 ? [x.tail === 'none' ? 'no tail' : x.tail === 'fluke' ? 'tail fin' : `${low(TAIL_WORDS[x.tail])} tail`] : []), ...sizes(['arms', 'legs', 'tail'])],
    extras: () => x.extras.filter((e) => o.extras.includes(e)).map((e) => low(EXTRA_WORDS[e].label)),
  }[group]();
  const t = words.join(', ') || (group === 'extras' ? 'none' : 'as usual'); return t[0].toUpperCase() + t.slice(1);
}

/** What each colour is used for in this animal: the pieces, by name, that are worked in it. */
export function usesOf(p: AnimalPlan): { role: Role; what: string }[] {
  const by = new Map<Role, string[]>(), put = (r: Role, x: string) => { const l = by.get(r) ?? []; if (!l.includes(x)) l.push(x); by.set(r, l); };
  // the colour a piece has most of comes first, a tip or a paw after it
  for (const d of p.defs) for (const r of [...new Set(d.rounds.map((x) => x.role))]) put(r, d.name.toLowerCase());
  const drawn: Partial<Record<string, string>> = {};
  for (const s of p.sewing) { const m = /^(nose|mouth|nostrils|whiskers|eyes?) on .*\bin ([A-K])\b/.exec(s.text); if (m) drawn[m[1].replace(/^eye$/, 'eyes')] = m[2]; }
  const key: Record<string, Role> = { A: 'main', B: 'light', C: 'dark', D: 'accent', E: 'blush', K: 'thread' };
  for (const [what, k] of Object.entries(drawn)) put(key[k!], what);
  return (['main', 'light', 'dark', 'accent', 'blush', 'thread'] as const).flatMap((role) => (by.has(role) ? [{ role, what: by.get(role)!.slice(0, 4).join(', ') + (by.get(role)!.length > 4 ? ' and more' : '') }] : []));
}

const AN: readonly Species[] = ['elephant', 'octopus'];
export const aAnimal = (s: Species) => `${AN.includes(s) ? 'an' : 'a'} ${LOOKS[s].title.toLowerCase()}`;
/** "sitting", "on four legs", as it is said after a size. */
export const stands = (d: AnimalDesign): string => ({ sitting: 'sitting', standing: 'standing', fours: 'on four legs', low: '', arms: '' })[d.posture];

export const SAFETY = 'Safety eyes are not for children under 3: they can come off and be swallowed. For a small child choose stitched eyes.';
export const STITCHED = 'Stitched eyes: the choice for children under 3. Sew every other part on firmly, too, and check the seams now and then.';
/** The same in a few words, for under the picture. */
export const SAFETY_SHORT = 'Safety eyes: not for children under 3.';
export const STITCHED_SHORT = 'Stitched eyes: the choice for under 3.';
