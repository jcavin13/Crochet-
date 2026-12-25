/**
 * What an animal can have, and what gives way when two choices do not go together. Whatever is left out is named together
 * with the choice that caused it, so that a page can say it in the right place.
 */
import { LOW } from './looks';
import { ARMS, EARS, EXTRAS, MUZZLES, TAILS, AnimalError, type AnimalDesign, type ArmKind, type EarKind, type Extra, type LegKind, type MuzzleKind, type Posture, type Proportions, type Species, type TailKind } from './types';

/** The choices of a design. */
export type Choice = 'posture' | 'onePiece' | 'ears' | 'muzzle' | 'arms' | 'legs' | 'tail' | 'extras' | 'size';
export interface LeftOut { /** the choice that caused it */ by: Choice; /** what gives way */ what: Extra | Exclude<Choice, 'extras'>; why: string }

const BIRDS: readonly Species[] = ['penguin', 'duck'];
const upright = (p: Posture) => p === 'sitting' || p === 'standing';

/** Leaves out what cannot be there together with something else, and says so. */
export function settled(d: AnimalDesign): { design: AnimalDesign; left: LeftOut[] } {
  if (d.cross) return settledCross(d);
  const own = d.posture === 'low' || d.posture === 'arms';
  if (own !== LOW.includes(d.species)) throw new AnimalError(own ? 'Only a turtle, a whale or an octopus is made close to the ground.' : `A ${d.species} is made close to the ground; it does not sit or stand.`);
  const left: LeftOut[] = [], out = { ...d, extras: [...d.extras] }, has = (x: Extra) => out.extras.includes(x);
  const drop = (x: Extra, by: Choice, why: string) => { if (has(x)) { out.extras = out.extras.filter((e) => e !== x); left.push({ by, what: x, why }); } };
  if (d.posture === 'fours') {
    drop('belly', 'posture', 'On four legs the belly does not show, so its patch is left out.');
    drop('wings', 'posture', 'Wings on the back are made for animals that sit or stand.');
    drop('spikes', 'posture', 'Spikes down the back are made for animals that sit or stand.');
    if (d.arms !== 'none') { out.arms = 'none'; left.push({ by: 'posture', what: 'arms', why: 'On four legs the front legs take the place of arms.' }); }
    if (d.legs !== 'legs') { out.legs = 'legs'; left.push({ by: 'posture', what: 'legs', why: d.legs === 'feet' ? 'On four legs it has legs, not feet.' : 'On four legs it needs its legs.' }); }
  }
  // (a lying body and the bodies close to the ground are pieces of their own anyhow)
  if (out.onePiece && !upright(d.posture)) out.onePiece = false;
  // (only a baby of two kinds has these)
  out.extras = out.extras.filter((x) => x !== 'shell'); if (out.legs === 'eight') out.legs = 'legs';
  if (d.muzzle !== 'trunk') drop('tusks', 'muzzle', 'Tusks go beside a trunk, and this face has none.');
  if (d.ears === 'none') drop('innerears', 'ears', 'There are no ears to line.');
  if (d.ears === 'floppy') drop('innerears', 'ears', 'The inside of ears that hang down does not show.');
  if (has('eyebumps')) {
    drop('horns', 'extras', 'The bumps with the eyes sit where horns would go, so there are no horns.');
    drop('eyepatches', 'extras', 'The eyes sit on bumps, so there are no patches round them.');
  }
  if (has('wool')) {
    drop('spikes', 'extras', 'Spikes do not sit well on bobbles, so they are left out.');
    if (out.onePiece) { out.onePiece = false; left.push({ by: 'extras', what: 'onePiece', why: 'With wool the head is a piece of its own, because its face is worked smooth.' }); }
  }
  // what the animals close to the ground cannot have is not offered for them (`offersOf`); from an old file it is left out in silence
  if (LOW.includes(d.species)) {
    const o = offersOf(d);
    out.ears = 'none'; out.muzzle = 'none'; out.extras = out.extras.filter((x) => o.extras.includes(x));
    if (!o.arms.includes(out.arms)) out.arms = o.arms[0] ?? 'none';
    if (!o.legs.includes(out.legs)) out.legs = o.legs[0] ?? 'none';
    if (!o.tails.includes(out.tail)) out.tail = o.tails[0] ?? 'none';
  } else { if (out.tail === 'fluke') out.tail = 'stub'; out.extras = out.extras.filter((x) => x !== 'spout'); }
  return { design: out, left };
}

/**
 * … for a baby of two kinds, which may have on it what neither parent has there. What gives way is what would lie in something else, or could not
 * be sewn on; everything else stays, however odd it looks.
 */
function settledCross(d: AnimalDesign): { design: AnimalDesign; left: LeftOut[] } {
  const kind = d.species, own: Posture | null = kind === 'octopus' ? 'arms' : LOW.includes(kind) ? 'low' : null;
  if (own ? d.posture !== own : !upright(d.posture) && d.posture !== 'fours') throw new AnimalError(own ? `A body like ${kind === 'octopus' ? 'an' : 'a'} ${kind}'s is made close to the ground; it does not sit or stand.` : 'Only the body of a turtle, a whale or an octopus is made close to the ground.');
  const left: LeftOut[] = [], out = { ...d, extras: [...d.extras] }, has = (x: Extra) => out.extras.includes(x), fours = d.posture === 'fours';
  const drop = (x: Extra, by: Choice, why: string) => { if (has(x)) { out.extras = out.extras.filter((e) => e !== x); left.push({ by, what: x, why }); } }, put = (what: 'arms' | 'legs', v: ArmKind | LegKind, why: string) => { if (out[what] !== v) { (out as Record<string, unknown>)[what] = v; left.push({ by: 'posture', what, why }); } };
  if (fours) {
    drop('belly', 'posture', 'On four legs the belly does not show, so its patch is left out.');
    drop('wings', 'posture', 'Wings on the back are made for animals that sit or stand.');
    drop('spikes', 'posture', 'Spikes down the back are made for animals that sit or stand.');
    drop('shell', 'posture', 'A shell on the back is made for animals that sit or stand.');
    put('arms', 'none', 'On four legs the front legs take the place of arms.');
    put('legs', 'legs', 'On four legs it needs its legs.');
  }
  if (own) {
    drop('belly', 'posture', 'A body this low has no belly to show.');
    drop('shell', 'posture', kind === 'turtle' ? 'It is all shell already.' : 'A shell on the back is made for animals that sit or stand.');
    if (kind === 'octopus') { put('legs', 'none', 'It stands on its eight arms.'); put('arms', 'none', 'Eight arms are arms enough.'); }
    if (kind === 'turtle' && out.legs !== 'eight') put('legs', 'legs', 'A shell stands on four legs.');
    if (out.legs === 'feet') put('legs', 'legs', 'A body this low has legs, not feet.');
    if (out.arms === 'arms' || kind === 'turtle') put('arms', 'none', kind === 'turtle' ? 'Arms would be in the way of the legs.' : 'Arms would hang to the ground here, so there are none.');
    if (kind === 'turtle') drop('wool', 'posture', 'A shell is worked smooth.');
    if (kind === 'whale' || kind === 'octopus') drop('wings', 'posture', 'Wings on the back are made for animals that sit or stand.');
  }
  if (out.onePiece && (own || fours || has('wool') || has('spout'))) out.onePiece = false;
  if (out.muzzle !== 'trunk') drop('tusks', 'muzzle', 'Tusks go beside a trunk, and this face has none.');
  if (out.ears === 'none') drop('innerears', 'ears', 'There are no ears to line.');
  if (out.ears === 'floppy') drop('innerears', 'ears', 'The inside of ears that hang down does not show.');
  if (has('eyebumps')) {
    drop('horns', 'extras', 'The bumps with the eyes sit where horns would go, so there are no horns.');
    drop('eyepatches', 'extras', 'The eyes sit on bumps, so there are no patches round them.');
  }
  if (has('shell')) {
    drop('wings', 'extras', 'There is a shell where the wings would go.');
    drop('spikes', 'extras', 'There is a shell where the spikes would go.');
    drop('wool', 'extras', 'A shell does not sit well on bobbles, so there is no wool.');
    if (out.tail !== 'none') { out.tail = 'none'; left.push({ by: 'extras', what: 'tail', why: 'The shell covers the place where a tail would go.' }); }
  }
  if (has('spout')) drop('spikes', 'extras', 'The water comes out where the spikes would begin, so there are none.');
  if (has('wool')) drop('spikes', 'extras', 'Spikes do not sit well on bobbles, so they are left out.');
  return { design: out, left };
}

/** Everything there is to choose for this animal as it holds itself now. A list with fewer than two entries is no choice. */
export interface Offers {
  postures: Posture[]; ears: EarKind[]; muzzles: MuzzleKind[]; arms: ArmKind[]; legs: LegKind[]; tails: TailKind[]; extras: Extra[];
  /** head and body may be one piece */
  onePiece: boolean;
  /** feet may be flat or round */
  feet: boolean;
  /** the parts whose size can be changed */
  sizes: (keyof Proportions)[];
}
export function offersOf(d: AnimalDesign): Offers {
  if (d.cross) return offersCross(d);
  const kind = d.species, none = { postures: [], ears: [], muzzles: [], arms: [], legs: [], tails: [], extras: [], onePiece: false, feet: false };
  if (kind === 'turtle') return { ...none, tails: ['stub', 'long', 'none'], sizes: ['body', 'head', 'legs', ...(d.tail === 'none' ? [] : ['tail' as const]), 'eyes'] };
  if (kind === 'octopus') return { ...none, extras: ['cheeks', 'eyepatches'], sizes: ['head', 'legs', 'eyes'] };
  if (kind === 'whale') return { ...none, arms: ['flippers', 'none'], tails: ['fluke', 'none'], extras: ['cheeks', 'spout', 'eyepatches'], sizes: ['body', ...(d.arms === 'none' ? [] : ['arms' as const]), ...(d.tail === 'none' ? [] : ['tail' as const]), 'eyes'] };
  const fours = d.posture === 'fours', bird = BIRDS.includes(kind);
  return {
    postures: bird ? ['sitting', 'standing'] : ['sitting', 'standing', 'fours'],
    ears: [...EARS], muzzles: [...MUZZLES], arms: fours ? [] : [...ARMS], legs: fours ? [] : ['legs', 'feet', 'none'], tails: TAILS.filter((t) => t !== 'fluke'),
    extras: EXTRAS.filter((x) => x !== 'spout'), onePiece: !fours, feet: !fours && d.legs === 'feet',
    sizes: ['head', 'body', ...(d.ears === 'none' ? [] : ['ears' as const]), ...(d.muzzle === 'none' ? [] : ['muzzle' as const]), ...(fours || d.arms === 'none' ? [] : ['arms' as const]), ...(d.legs === 'none' && !fours ? [] : ['legs' as const]), ...(d.tail === 'none' ? [] : ['tail' as const]), 'eyes'],
  };
}

/** … for a baby of two kinds: nearly everything. */
function offersCross(d: AnimalDesign): Offers {
  const own = LOW.includes(d.species), fours = d.posture === 'fours', kind = d.species, no = (x: string) => !(own && ['belly', 'shell', ...(kind === 'turtle' ? ['wool'] : ['wings'])].includes(x));
  const legs: LegKind[] = own ? (kind === 'octopus' ? [] : kind === 'turtle' ? ['legs', 'eight'] : ['none', 'legs', 'eight']) : fours ? [] : ['legs', 'feet', 'eight', 'none'];
  return {
    postures: own ? [] : ['sitting', 'standing', 'fours'], ears: [...EARS], muzzles: [...MUZZLES], arms: fours || kind === 'turtle' || kind === 'octopus' ? [] : own ? ['flippers', 'wings', 'none'] : [...ARMS], legs, tails: [...TAILS],
    extras: ([...EXTRAS, 'shell'] as Extra[]).filter((x) => no(x) && !(fours && x === 'shell')), onePiece: !own && !fours, feet: !own && !fours && d.legs === 'feet',
    sizes: [...(kind === 'whale' ? [] : ['head' as const]), ...(kind === 'octopus' ? [] : ['body' as const]), ...(d.ears === 'none' ? [] : ['ears' as const]), ...(d.muzzle === 'none' ? [] : ['muzzle' as const]), ...(fours || d.arms === 'none' ? [] : ['arms' as const]), ...(d.legs === 'none' && !fours && kind !== 'octopus' ? [] : ['legs' as const]), ...(d.tail === 'none' ? [] : ['tail' as const]), 'eyes'],
  };
}

/** Why a choice cannot be made as things are, or null when it can. */
export function refusal(d: AnimalDesign, by: Choice, value: string | boolean): string | null {
  if (by === 'posture' && value === 'sitting' && d.legs !== 'legs' && !(d.cross && d.legs === 'eight') && !LOW.includes(d.species)) return d.legs === 'feet' ? 'With feet it stands on its seat. Give it legs to let it sit.' : 'Without legs it stands on its seat.';
  const next = by === 'extras' ? { ...d, extras: [...new Set([...d.extras, value as Extra])] } : { ...d, [by]: value };
  const { design, left } = settled(next);
  if (by === 'extras') return design.extras.includes(value as Extra) ? null : (left.find((l) => l.what === value)?.why ?? 'This animal cannot have it.');
  return design[by as 'ears'] === value ? null : (left.find((l) => l.what === by)?.why ?? 'This animal cannot have it.');
}

/** A design with one thing changed, and what has to follow from it. */
export function choose(d: AnimalDesign, patch: Partial<AnimalDesign>): AnimalDesign {
  const out = { ...d, ...patch };
  // feet, or no legs: there is no sitting on them
  if (patch.legs && patch.legs !== 'legs' && patch.legs !== 'eight' && out.posture === 'sitting') out.posture = 'standing';
  // up from four legs: the front ones become arms again
  if (patch.posture && upright(patch.posture) && d.posture === 'fours' && out.arms === 'none') out.arms = 'arms';
  for (const k of ['feet', 'wingSize', 'onePiece'] as const) if (out[k] === undefined) delete out[k];
  return out;
}
