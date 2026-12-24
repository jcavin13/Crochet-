/**
 * "Surprise me": an animal from a number. The same number gives the same animal in this version of the app. The version of the
 * generator and the golden hashes of its first draws are NOT RECORDED YET: that is done at the release, once the choices below are
 * settled (seed contract, decision 65). Until then a number promises nothing, and nothing made from one is frozen.
 */
import { prng } from '../generate/random';
import { choose, offersOf, refusal } from './choices';
import { animal } from './looks';
import { setsOf } from './sets';
import { SPECIES, type AnimalDesign, type EarKind, type Extra, type Proportions, type Role, type Species, type TailKind, type Colour } from './types';

/** What the person has settled. */
export interface AnimalKeep {
  species?: Species;
  sizeCm?: number;
  yarn?: Pick<AnimalDesign, 'yarnId' | 'hookMm' | 'gauge'>;
  colours?: Record<Role, Colour>;
  /** always the person's choice: it is a matter of who the toy is for */
  eyes?: AnimalDesign['eyes'];
}

/**
 * What suits an animal beside its own, so that it is told at a glance whatever is drawn. A bear with pointed ears reads as a fox, a cat with round
 * ones as a bear. Wings, horns, spikes and bobbles belong to the dragon and the sheep; on any other animal they are chosen by hand.
 */
const FURRY: readonly Species[] = ['bear', 'bunny', 'cat', 'dog', 'fox', 'pig', 'mouse', 'elephant', 'sheep'];
const EARS_TOO: Partial<Record<Species, readonly EarKind[]>> = { bunny: ['floppy'], dog: ['pointed'], pig: ['floppy'], sheep: ['floppy'] };
const TAILS_TOO: Partial<Record<Species, readonly TailKind[]>> = { bear: ['stub'], cat: ['bushy', 'stub'], dog: ['bushy', 'curl', 'stub'], mouse: ['curl'], sheep: ['stub'], turtle: ['long'] };
/** On four legs a dragon has neither wings nor spikes nor a belly to show, and a frog is no frog. */
const UPRIGHT: readonly Species[] = ['dragon', 'frog'];

export function randomAnimal(seed: number, keep: AnimalKeep = {}): AnimalDesign {
  const r = prng(seed >>> 0), one = <T>(a: readonly T[]) => a[Math.floor(r() * a.length)], often = (p: number) => r() < p;
  // (every draw is made, whatever is kept: what is settled does not change the rest)
  const drawn = one(SPECIES), species = keep.species ?? drawn, furry = FURRY.includes(species);
  let d = animal(species);
  const size = one([0.75, 0.9, 1, 1, 1, 1.15, 1.35]);
  d.sizeCm = keep.sizeCm ?? Math.round(d.sizeCm * size);
  if (keep.yarn) Object.assign(d, keep.yarn);
  if (keep.eyes) d.eyes = keep.eyes;
  const set = one(setsOf(species)); d.colours = keep.colours ?? set.colours;

  const own = d.posture, o = offersOf(d), may = o.postures.filter((p) => p !== 'fours' || !UPRIGHT.includes(species)), wanted = often(0.6) ? own : one(may.length ? may : [own]);
  if (wanted !== own && !refusal(d, 'posture', wanted)) d = choose(d, { posture: wanted });
  const ears = EARS_TOO[species], tails = TAILS_TOO[species], a = often(0.45), b = often(0.35), ear = one(ears ?? [d.ears]), tail = one(tails ?? [d.tail]);
  if (a) d = choose(d, { ears: ear });
  if (b) d = choose(d, { tail });
  if (often(0.2)) d = choose(d, { onePiece: !d.onePiece });

  // (broad ears that hang down lie where cheeks would go)
  const more: [Extra, number][] = [['belly', furry ? 0.35 : 0.2], ['cheeks', d.ears === 'floppy' && species !== 'bunny' ? 0 : 0.3], ['innerears', d.ears === 'none' ? 0 : 0.3], ['whiskers', species === 'mouse' ? 0.5 : species === 'bunny' ? 0.25 : 0], ['tusks', species === 'elephant' ? 0.45 : 0]];
  const offered = offersOf(d).extras;
  for (const [x, p] of more) { const yes = often(p); if (yes && offered.includes(x) && !d.extras.includes(x) && !refusal(d, 'extras', x)) d = choose(d, { extras: [...d.extras, x] }); }
  // now and then one of its own is missing
  if (often(0.15)) { const gone = one(d.extras.filter((x) => ['cheeks', 'belly', 'spout', 'spikes'].includes(x)).concat(d.extras.length ? [] : ['cheeks'])); d = choose(d, { extras: d.extras.filter((x) => x !== gone) }); }
  if (d.extras.includes('wings') && often(0.4)) d = choose(d, { wingSize: 'small' });
  if (d.legs === 'feet' && often(0.25)) d = choose(d, { feet: 'round' });

  const span: Record<keyof Proportions, [number, number]> = { head: [0.92, 1.15], body: [0.88, 1.15], ears: [0.85, 1.35], muzzle: [0.9, 1.15], arms: [0.9, 1.2], legs: [0.85, 1.2], tail: [0.8, 1.3], eyes: [0.9, 1.3] };
  const p = { ...d.proportions };
  for (const k of Object.keys(span) as (keyof Proportions)[]) { const [lo, hi] = span[k], v = lo + (hi - lo) * r(); if (offersOf(d).sizes.includes(k)) p[k] = Math.round(v * 20) / 20; }
  return { ...d, proportions: p };
}
