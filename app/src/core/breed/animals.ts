/**
 * A litter of animals: six babies of two parents. Each part comes from one of them with its measures and its markings (`Cross`, core/animal); how it
 * is sewn on, what fits beside what on a face and what has to give way is the animal builder's own affair. Of many draws the one is kept in which both
 * parents are to be seen and which is like none of its brothers and sisters. Pure; no DOM. The same parents and number give the same six.
 */
import { prng } from '../generate/random';
import {
  animal, choose, kindOf, LOOKS, LOW, setsOf, settled, SPECIES, type AnimalDesign, type ArmKind, type Colour, type EarKind, type Extra, type LegKind, type MuzzleKind, type Part, type Posture, type Proportions, type Role, type Species, type TailKind,
} from '../animal';
import { childId, hash, inOrder, LITTER, type Gift, type Giver } from './kin';
import { kindName, PET_NAMES } from './names';
import { faultsOf, quickToy } from './toy';

export interface AnimalKin { id: string; design: AnimalDesign }
export interface AnimalBaby extends AnimalKin { pet: string; kind: string; gifts: Gift[] }
/** What the person has settled, whatever the parents are: it changes no draw. */
export interface AnimalWish { yarnId?: string; eyes?: AnimalDesign['eyes'] }

/** What a parent has to give. */
interface Genes { kinds: Record<Part, Species>; posture: Posture; onePiece: boolean; ears: EarKind; muzzle: MuzzleKind; arms: ArmKind; legs: LegKind; tail: TailKind; feet?: 'flat' | 'round'; wingSize?: 'small' | 'large'; extras: Extra[]; colours: Record<Role, Colour>; p: Proportions; size: number }
function genesOf(d: AnimalDesign): Genes {
  const s = settled(d).design, kinds = Object.fromEntries((['head', 'body', 'ears', 'muzzle', 'arms', 'legs', 'tail'] as const).map((k) => [k, kindOf(s, k)])) as Record<Part, Species>;
  return {
    kinds, posture: s.posture, onePiece: !!s.onePiece, ears: s.ears, muzzle: s.muzzle,
    // (on four legs the front ones are its arms)
    arms: s.posture === 'fours' ? 'arms' : s.arms, legs: s.species === 'octopus' ? 'eight' : s.legs, tail: s.tail, ...(s.feet ? { feet: s.feet } : {}), ...(s.wingSize ? { wingSize: s.wingSize } : {}),
    extras: [...new Set([...s.extras, ...(s.species === 'turtle' ? ['shell' as const] : [])])], colours: d.colours, p: d.proportions, size: d.sizeCm / LOOKS[d.species].size,
  };
}

/* ------------------------------------------------------------------ colours */

const rgb = (hex: string) => [1, 3, 5].map((k) => parseInt(hex.slice(k, k + 2), 16)), gap = (a: Colour, b: Colour) => { const x = rgb(a.hex), y = rgb(b.hex); return Math.sqrt(x.reduce((s, v, k) => s + (v - y[k]) ** 2, 0)); }, bright = (c: Colour) => { const [r, g, b] = rgb(c.hex); return 0.3 * r + 0.59 * g + 0.11 * b; };
const BLACK: Colour = { name: 'Black', hex: '#2a2624' }, PALE: Colour = { name: 'Cream', hex: '#f3e7d0' };
/** Every main colour the animals come in: a colour between two parents is one of these, so that there is a yarn like it. */
const YARNS: readonly Colour[] = SPECIES.flatMap((s) => setsOf(s).map((x) => x.colours.main));
function between(a: Colour, b: Colour): Colour { const x = rgb(a.hex), y = rgb(b.hex), mid = { name: '', hex: `#${x.map((v, k) => Math.round((v + y[k]) / 2).toString(16).padStart(2, '0')).join('')}` }; // (no grey between two colours, though green and oatmeal do meet there)
  const vivid = (c: Colour) => { const v = rgb(c.hex); return Math.max(...v) - Math.min(...v); }, all = vivid(a) > 40 || vivid(b) > 40 ? YARNS.filter((c) => vivid(c) > 40) : YARNS;
  return all.reduce((m, c) => (gap(c, mid) < gap(m, mid) ? c : m)); }

/* ------------------------------------------------------------------ one baby */

type Side = 'a' | 'b';
const other = (s: Side): Side => (s === 'a' ? 'b' : 'a');
/** What is said of a part. */
const SAY: Readonly<Record<string, string>> = {
  belly: 'belly patch', cheeks: 'cheeks', whiskers: 'whiskers', innerears: 'lined ears', horns: 'horns', spikes: 'spikes', wings: 'wings', eyebumps: 'eyes on bumps', eyepatches: 'eye patches', wool: 'wool', tusks: 'tusks', spout: 'water spout', shell: 'shell',
  round: 'round ears', pointed: 'pointed ears', long: 'long ears', floppy: 'hanging ears', big: 'big ears', side: 'ears at the side',
};
const EARS_SAY = (k: EarKind) => SAY[k] ?? 'ears', NOSE_SAY: Readonly<Record<MuzzleKind, string>> = { none: 'flat face', round: 'muzzle', pointed: 'pointed nose', snout: 'snout', beak: 'beak', bill: 'bill', trunk: 'trunk' };
const LEG_SAY: Readonly<Record<LegKind, string>> = { none: 'no legs', legs: 'legs', feet: 'feet', eight: 'eight arms' }, ARM_SAY: Readonly<Record<ArmKind, string>> = { none: 'no arms', arms: 'arms', wings: 'wings', flippers: 'flippers' };
const TAIL_SAY: Readonly<Record<TailKind, string>> = { none: 'no tail', ball: 'ball of a tail', long: 'long tail', thin: 'thin tail', bushy: 'bushy tail', thick: 'thick tail', curl: 'curly tail', stub: 'short tail', fluke: 'tail fin' };

interface Draw { design: AnimalDesign; gifts: Gift[]; /** what tells it from the others */ marks: string[]; score: number }
/** How much of an animal each part is, to the eye. */
const SEEN: Record<Part | 'coat', number> = { head: 0.7, body: 1, ears: 1, muzzle: 0.8, arms: 0.5, legs: 0.7, tail: 0.6, coat: 0.9 };
/** What looks well on another animal because it is so clearly not its own. */
const ODD: readonly string[] = ['eight arms', 'tail fin', 'water spout', 'shell', 'wool', 'horns', 'wings', 'trunk', 'bill', 'eyes on bumps', 'spikes', 'beak'];

function draw(rnd: () => number, G: Record<Side, Genes>, body: Side, wish: AnimalWish, yarnId: string): Draw {
  const often = (p: number) => rnd() < p, coin = (p = 0.5): Side => (rnd() < p ? body : other(body)), one = <T>(a: readonly T[]) => a[Math.floor(rnd() * a.length)], B = G[body], O = G[other(body)], kind = B.kinds.body, low = LOW.includes(kind), whole = kind === 'whale' || kind === 'octopus';
  // where one parent has nothing to give, the other's is the likelier
  const from = (part: 'ears' | 'muzzle' | 'arms' | 'legs' | 'tail', p: number): Side => { const s = coin(p); return G[s][part] === 'none' && G[other(s)][part] !== 'none' && often(0.7) ? other(s) : s; };
  const who: Record<Part, Side> = { body, head: whole ? body : coin(0.35), ears: from('ears', whole ? 0.25 : 0.45), muzzle: from('muzzle', whole ? 0.35 : 0.5), arms: from('arms', 0.5), legs: from('legs', 0.5), tail: from('tail', 0.5) };
  const kinds = Object.fromEntries((Object.keys(who) as Part[]).map((k) => [k, G[who[k]].kinds[k]])) as Record<Part, Species>;
  const up = often(0.62), posture: Posture = low ? B.posture : B.posture === 'fours' && !up ? 'fours' : B.posture === 'fours' ? 'sitting' : B.posture;
  const extras = [...new Set([...B.extras, ...O.extras])].filter((x) => { const both = B.extras.includes(x) && O.extras.includes(x), y = often(both ? 0.9 : ODD.includes(SAY[x]) ? 0.62 : 0.45); return y; });
  const holds: Posture = posture === 'fours' && extras.includes('shell') ? 'sitting' : posture;
  const p = Object.fromEntries((Object.keys(B.p) as (keyof Proportions)[]).map((k) => { const s: Side = k === 'eyes' ? who.head : who[k as Part], v = 0.9 + 0.25 * rnd(); return [k, Math.max(0.7, Math.min(1.4, Math.round(G[s].p[k] * v * 20) / 20))]; })) as unknown as Proportions;
  const coat = one(['a', 'b', 'patch', 'patch', 'mix'] as const), swap = often(0.35), size = (B.size + O.size) / 2;
  let d: AnimalDesign = {
    ...animal(kind), title: '', species: kind, cross: { parts: kinds }, posture: holds, yarnId, eyes: wish.eyes ?? 'safety', ears: G[who.ears].ears, muzzle: G[who.muzzle].muzzle, arms: G[who.arms].arms, legs: G[who.legs].legs, tail: G[who.tail].tail, extras, proportions: p,
  };
  delete d.onePiece;
  if (B.onePiece && who.head === body) d.onePiece = true;
  if (G[who.legs].feet) d.feet = G[who.legs].feet;
  const wings = [B, O].find((g) => g.wingSize)?.wingSize; if (wings && extras.includes('wings')) d.wingSize = wings;
  if (d.posture === 'sitting' && d.legs !== 'legs' && d.legs !== 'eight') d.posture = 'standing';
  // a small surprise now and then
  let odd: string | undefined;
  if (often(0.3)) {
    const own = d, may: [string, () => AnimalDesign][] = [
      ...(['cheeks', 'eyepatches', 'whiskers', 'horns', 'innerears', 'belly', 'wings'] as const).filter((x) => !own.extras.includes(x)).map((x) => [SAY[x], () => choose(own, { extras: [...own.extras, x], ...(x === 'wings' ? { wingSize: 'small' as const } : {}) })] as [string, () => AnimalDesign]),
      ...(own.ears !== 'none' ? [['very big ears', () => ({ ...own, proportions: { ...own.proportions, ears: 1.4 } })] as [string, () => AnimalDesign]] : []), ['big eyes', () => ({ ...own, proportions: { ...own.proportions, eyes: 1.4 } })],
    ];
    const [say, make] = one(may), next = make(), x = (Object.keys(SAY) as Extra[]).find((k) => SAY[k] === say && next.extras.includes(k) && !own.extras.includes(k));
    if (!x || settled(next).design.extras.includes(x)) { d = next; odd = say; }
  }
  d = { ...settled(d).design, proportions: d.proportions };
  // sizes go with the body; a shell with a head on a neck is taller than one alone
  const usual = kind === 'turtle' ? 13 : LOOKS[kind].size; d.sizeCm = Math.round(Math.max(0.6 * usual, Math.min(1.8 * usual, usual * size)));

  /* colours */
  const near = gap(B.colours.main, O.colours.main) < 40, mode = near && coat === 'patch' ? body : coat, skin: Side = mode === 'a' || mode === 'b' ? mode : body, S = G[skin].colours, T = G[other(skin)].colours;
  const c: Record<Role, Colour> = { ...S, ...(swap ? { accent: T.accent, light: T.light } : {}) }, gifts: Gift[] = [];
  // what is worked in the darker colour by itself: a shell, the face and legs of a sheep, tips and hanging ears
  const darkly = d.extras.includes('wool') || kind === 'turtle' || d.extras.includes('shell');
  if (mode === 'patch') {
    c.dark = T.main;
    if (!darkly) { const second = (Object.keys(who) as Part[]).filter((k) => k !== 'body' && who[k] !== body && !(k === 'head' && (whole || d.onePiece))); if (second.length) d.cross!.second = second; }
    gifts.push({ what: `${c.main.name.toLowerCase()} yarn`, by: skin }, { what: `${c.dark.name.toLowerCase()} yarn`, by: other(skin) });
  } else if (mode === 'mix' && !near) { c.main = between(B.colours.main, O.colours.main); gifts.push({ what: `${c.main.name.toLowerCase()}, a colour between the two`, by: 'both' }); }
  else gifts.push({ what: `${c.main.name.toLowerCase()} yarn`, by: near ? 'both' : skin });
  if (darkly && gap(c.dark, c.main) < 45) c.dark = gap(T.main, c.main) > 45 ? T.main : bright(c.main) > 128 ? { name: 'Chestnut', hex: '#7d5138' } : { name: 'Sand', hex: '#ecd6b2' };
  if (gap(c.light, c.main) < 28) c.light = bright(c.main) > 200 ? { name: 'Sand', hex: '#ecd6b2' } : PALE;
  if (d.extras.includes('spout') && !['snout', 'beak', 'bill'].includes(d.muzzle)) c.accent = [S.accent, T.accent].find((x) => rgb(x.hex)[2] > rgb(x.hex)[0] + 15) ?? { name: 'Pale aqua', hex: '#c4e4e8' };
  else if (gap(c.accent, c.main) < 45) c.accent = gap(T.accent, c.main) > 45 ? T.accent : { name: 'Coral', hex: '#e98662' };
  // nose and mouth have to show on what they are on
  const wool = d.extras.includes('wool'), noseKind = kinds.muzzle, second = d.cross!.second ?? [], face = d.muzzle === 'none' || d.muzzle === 'beak' || d.muzzle === 'bill' || d.muzzle === 'trunk' ? (second.includes('head') || (wool && kind !== 'turtle') ? c.dark : c.main) : d.muzzle === 'snout' ? c.accent : noseKind === 'mouse' || noseKind === 'dragon' ? (second.includes('muzzle') ? c.dark : c.main) : c.light;
  c.thread = bright(face) < 115 ? PALE : BLACK;
  d.colours = c;

  /* who gave what */
  const same = (part: Part): boolean => part === 'head' || part === 'body' ? B.kinds[part] === O.kinds[part] : B[part] === O[part] && B.kinds[part] === O.kinds[part];
  let sum: Record<Side, number> = { a: 0, b: 0 }; const told: Gift[] = [], tell = (what: string, side: Side, weight: number, shared: boolean) => { told.push({ what, by: shared ? 'both' : side }); if (!shared) sum = { ...sum, [side]: sum[side] + weight }; };
  tell(low ? (kind === 'turtle' ? 'shell and body' : 'body') : 'body', who.body, SEEN.body, same('body'));
  if (!whole) tell('head', who.head, SEEN.head, same('head'));
  if (d.ears !== 'none') tell(EARS_SAY(d.ears), who.ears, SEEN.ears, same('ears'));
  if (d.muzzle !== 'none') tell(NOSE_SAY[d.muzzle], who.muzzle, SEEN.muzzle, same('muzzle'));
  if (d.arms !== 'none') tell(ARM_SAY[d.arms], who.arms, SEEN.arms, same('arms'));
  if (d.legs === 'eight' || d.legs !== 'none') tell(LEG_SAY[d.legs], d.legs === G[who.legs].legs ? who.legs : body, SEEN.legs, same('legs'));
  if (kind === 'octopus') tell('eight arms', body, SEEN.legs, O.legs === 'eight');
  if (d.tail !== 'none') tell(TAIL_SAY[d.tail], who.tail, SEEN.tail, same('tail'));
  for (const x of d.extras) if (SAY[x] !== odd) tell(SAY[x], B.extras.includes(x) ? body : other(body), 0.6, B.extras.includes(x) && O.extras.includes(x));
  for (const g of gifts) if (g.by === 'a' || g.by === 'b') sum[g.by] += SEEN.coat;
  const all = [...told, ...gifts, ...(odd ? [{ what: odd, by: 'new' as Giver }] : [])], share = Math.min(sum.a, sum.b) / Math.max(1e-6, sum.a + sum.b);
  // things only the other parent could have brought, on a body that never has them
  const strange = told.filter((t) => ODD.includes(t.what) && t.by !== body && t.by !== 'both').length;
  // nothing at all on top of the head: it looks like a seal, whoever its parents are
  const bald = d.ears === 'none' && !(['horns', 'eyebumps', 'spout', 'wool', 'spikes'] as const).some((x) => d.extras.includes(x));
  return { design: d, gifts: all, marks: [...told.map((t) => `${t.what} ${t.by}`), `coat ${c.main.hex} ${d.cross!.second ? 'patch' : ''}`, holds], score: 2 * Math.min(1, share / 0.4) + 0.3 * Math.min(3, strange) - (bald ? 0.8 : 0) };
}

/** How unlike two are: the share of what is said of one that is not said of the other. */
const unlike = (x: readonly string[], y: readonly string[]): number => { const a = new Set(x), b = new Set(y), both = [...a].filter((v) => b.has(v)).length; return 1 - both / Math.max(1, a.size + b.size - both); };

/** Draws looked at for one baby, and how many of the best are put together until one is sound. */
const DRAWS = 36, TRIED = 12;

/** The six babies of litter `litter`, each ready as soon as it is asked for. */
export function* animalLitter(first: AnimalKin, second: AnimalKin, litter: number, wish: AnimalWish = {}): Generator<AnimalBaby> {
  const [ia] = inOrder(first.id, second.id), [A, B] = first.id === ia ? [first, second] : [second, first], G: Record<Side, Genes> = { a: genesOf(A.design), b: genesOf(B.design) }, seed = hash(`${A.id}+${B.id}#${litter}`);
  const deal = prng(seed), bodies: Side[] = ['a', 'b', 'a', 'b', 'a', 'b'];
  for (let k = bodies.length - 1; k > 0; k--) { const j = Math.floor(deal() * (k + 1)); [bodies[k], bodies[j]] = [bodies[j], bodies[k]]; }
  const pet0 = Math.floor(deal() * PET_NAMES.length), step = 1 + 2 * Math.floor(deal() * (PET_NAMES.length / 2 - 1)), yarnId = wish.yarnId ?? A.design.yarnId, eyes = wish.eyes ?? (A.design.eyes === 'stitched' || B.design.eyes === 'stitched' ? 'stitched' : 'safety');
  const before: Draw[] = [], names = new Set<string>([A, B].map((x) => x.design.title.split(' ')[0]));
  for (let k = 0; k < LITTER; k++) {
    const rnd = prng(hash(`${seed}/${k}`)), all = Array.from({ length: DRAWS }, () => draw(rnd, G, bodies[k], { ...wish, eyes }, yarnId));
    const rank = (x: Draw) => x.score + 1.6 * Math.min(1, ...before.map((y) => unlike(x.marks, y.marks))), sorted = all.map((x, i) => ({ x, i, r: rank(x) })).sort((p, q) => q.r - p.r || p.i - q.i);
    // the pet name: six different ones, and none a parent has
    let j = (pet0 + k * step) % PET_NAMES.length; while (names.has(PET_NAMES[j])) j = (j + 1) % PET_NAMES.length;
    const pet = PET_NAMES[j]; names.add(pet);
    let got: { x: Draw; kind: string; design: AnimalDesign; bad: number } | undefined;
    for (const { x } of sorted.slice(0, TRIED)) {
      const kind = wordFor(x.design, k), now = sound({ ...x.design, title: `${pet} the ${kind}` });
      if (now && (!got || now.bad < got.bad)) got = { x, kind, ...now };
      if (got && !got.bad) break;
    }
    if (!got) continue;
    const { x, kind, design } = got, lost = x.design.extras.filter((e) => !design.extras.includes(e)).map((e) => SAY[e]); before.push(x);
    yield { id: childId(A.id, B.id, litter, k + 1), design, pet, kind, gifts: x.gifts.filter((g) => !lost.includes(g.what)) };
  }
}
/** The front of the word from the kind the head is of, its end from the body's, or from whatever else there is most of. */
function wordFor(d: AnimalDesign, k: number): string {
  const { parts } = d.cross!, count = new Map<Species, number>(); (Object.keys(parts) as Part[]).forEach((p) => { if (p === 'head' || p === 'body' || d[p] !== 'none') count.set(parts[p], (count.get(parts[p]) ?? 0) + SEEN[p]); });
  const most = [...count].sort((x, y) => y[1] - x[1] || (x[0] < y[0] ? -1 : 1)).map(([s]) => s), body = parts.body, front = parts.head !== body ? parts.head : parts.ears !== body && d.ears !== 'none' ? parts.ears : most.find((s) => s !== body) ?? body;
  // (an octopus with a bear's ears is an "Octobear", a bear on eight arms a "Bearopus": what it stands on goes first)
  return front === body ? kindName(body, body) : kindName(body, front, (k % 2) as 0 | 1);
}
/**
 * The design as it can be made, and how much is wrong with it, or null. What finds no room on the face is taken off it; it must come out as tall as asked; and
 * put together it has to stay up, with no part in another and nothing to say from the checks every pattern goes through (toy.ts).
 */
function sound(d: AnimalDesign): { design: AnimalDesign; bad: number } | null {
  try {
    let design = d, toy = quickToy(d);
    const out = toy.plan.notes.filter((n) => n.by === 'extras').map((n) => n.what as Extra);
    if (out.length) { design = { ...d, extras: d.extras.filter((x) => !out.includes(x)) }; toy = quickToy(design); }
    return { design, bad: faultsOf(toy).length + (Math.abs(toy.plan.heightCm / d.sizeCm - 1) > 0.06 ? 1 : 0) + (out.length > 1 ? 0.5 : 0) };
  } catch { return null; }
}
/** Any one of the sixteen, to begin a family with. */
export const firstAnimal = (s: Species): AnimalKin => ({ id: s, design: animal(s) });
