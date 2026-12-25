/** What the page of the litters keeps: two parents and a number for the animals and for the doilies, and who has been made a parent before. Pure. */
import { ancestors, birthOf, FIRST_DOILIES, firstDoily, hash, LAST_LITTER, surpriseId } from '@/core/breed';
import { DOILY_WORDS } from '@/core/breed/names';
import { LOOKS, SPECIES, type AnimalDesign, type Species } from '@/core/animal';
import type { DoilySpec } from '@/core/generate';
import { stableStringify } from '@/app/frozen/key';
import { cleanDesign } from '@/features/animals/state';
import type { Kin, Owned } from './work';

export const STATE_KEY = 'breed:state';
export interface Pair { a: string; b: string; n: number }
export interface BreedState { v: 1; of: Kin; animals: Pair; doilies: Pair; /** made a parent, shared or saved before, latest first */ met: Record<Kin, string[]>; own: Owned }
export const initialBreed = (): BreedState => ({ v: 1, of: 'animals', animals: { a: 'dragon', b: 'bunny', n: 1 }, doilies: { a: 'irish-rose', b: 'spiderweb', n: 1 }, met: { animals: [], doilies: [] }, own: {} });

/** Which family an id is of, by its first ancestor. */
export function familyOf(id: string): Kin | null {
  if (birthOf(id) === undefined) return null;
  const first = ancestors(id).filter((x) => !birthOf(x));
  if (first.every((x) => SPECIES.includes(x as Species) || x.startsWith('own-a'))) return 'animals';
  return first.every((x) => firstWord(x) || x.startsWith('own-d')) ? 'doilies' : null;
}
/** (a surprise is told by its name: drawing it takes a second) */
const firstWord = (x: string) => FIRST_DOILIES.some((p) => p.id === x) || /^s[1-9]\d{0,6}$/.test(x);

export const litterNo = (n: unknown): number => (typeof n === 'number' && Number.isFinite(n) ? Math.max(1, Math.min(LAST_LITTER, Math.round(n))) : 1);
export const pairOf = (s: BreedState): Pair => s[s.of];
export const withPair = (s: BreedState, p: Partial<Pair>, of: Kin = s.of): BreedState => {
  const next = { ...s[of], ...p }; next.n = litterNo(next.n);
  const met = [next.a, next.b].filter((x) => birthOf(x) || x.startsWith('own-') || /^s\d/.test(x)), list = [...new Set([...met, ...s.met[of]])].slice(0, 12);
  return { ...s, of, [of]: next, met: { ...s.met, [of]: list } };
};
/** To the litter somebody was born in, or null for one who begins a family. */
export function birthplace(s: BreedState, id: string): { state: BreedState; which: number } | null {
  const b = birthOf(id), of = familyOf(id); return b && of ? { state: withPair(s, { a: b.a, b: b.b, n: b.litter }, of), which: b.which } : null;
}
export function lucky(s: BreedState, rnd: () => number = Math.random): BreedState {
  const one = <T,>(a: readonly T[]) => a[Math.floor(rnd() * a.length)], all: readonly string[] = s.of === 'animals' ? SPECIES : FIRST_DOILIES.map((p) => p.id), a = one(all), b = one(all.filter((x) => x !== a));
  return withPair(s, { a, b, n: 1 + Math.floor(rnd() * 999) });
}
export const randomDoily = (rnd: () => number = Math.random): string => surpriseId(1 + Math.floor(rnd() * 99999));

/** A design of the person's own as a parent. */
export function adopt(s: BreedState, what: { of: 'animals'; design: AnimalDesign } | { of: 'doilies'; spec: DoilySpec }): { state: BreedState; id: string } {
  const id = `own-${what.of === 'animals' ? 'a' : 'd'}${hash(stableStringify(what.of === 'animals' ? what.design : what.spec)).toString(36)}`, title = (what.of === 'animals' ? what.design.title : what.spec.title ?? 'Doily').split(/\s+/).filter((w) => /^[\p{L}-]+$/u.test(w));
  const own: Owned = { ...s.own, [id]: what.of === 'animals' ? what : { ...what, words: [title[0] ?? 'Own', title.length > 1 ? title[title.length - 1] : 'Lace'] } };
  return { state: { ...s, own }, id };
}

/** The name of somebody whose name needs no work: a kind of animal, a preset, one's own. */
export function plainName(id: string, own: Owned): string | undefined {
  if (SPECIES.includes(id as Species)) return LOOKS[id as Species].title;
  if (DOILY_WORDS[id]) return DOILY_WORDS[id].join(' ');
  const o = own[id]; if (o) return o.of === 'animals' ? o.design.title : o.spec.title || 'Your doily';
  return undefined;
}

const isObj = (x: unknown): x is Record<string, unknown> => !!x && typeof x === 'object' && !Array.isArray(x);
/** What was stored, read with care: an unknown parent becomes the first one again. */
export function cleanBreed(raw: unknown): BreedState {
  const base = initialBreed(); if (!isObj(raw) || raw.v !== 1) return base;
  const own: Owned = {};
  if (isObj(raw.own)) for (const [id, o] of Object.entries(raw.own).slice(0, 40)) {
    if (!isObj(o)) continue;
    if (/^own-a[a-z0-9]+$/.test(id)) { const design = cleanDesign(o.design); if (design) own[id] = { of: 'animals', design }; }
    else if (/^own-d[a-z0-9]+$/.test(id) && isObj(o.spec) && Array.isArray(o.spec.rounds) && typeof o.spec.symmetry === 'number') { const w = Array.isArray(o.words) ? o.words.filter((x): x is string => typeof x === 'string') : []; own[id] = { of: 'doilies', spec: o.spec as unknown as DoilySpec, words: [w[0] ?? 'Own', w[1] ?? 'Lace'] }; }
  }
  const good = (id: unknown, of: Kin): id is string => typeof id === 'string' && familyOf(id) === of && ancestors(id).every((x) => !x.startsWith('own-') || !!own[x]);
  const pair = (x: unknown, of: Kin): Pair => (isObj(x) && good(x.a, of) && good(x.b, of) && x.a !== x.b ? { a: x.a, b: x.b, n: litterNo(x.n) } : base[of]), met = isObj(raw.met) ? raw.met : {}, list = (of: Kin) => (Array.isArray(met[of]) ? (met[of] as unknown[]).filter((x): x is string => good(x, of)).slice(0, 12) : []);
  return { v: 1, of: raw.of === 'doilies' ? 'doilies' : 'animals', animals: pair(raw.animals, 'animals'), doilies: pair(raw.doilies, 'doilies'), met: { animals: list('animals'), doilies: list('doilies') }, own };
}

/** What an address asks for: `?a=dragon&b=bunny&n=3` a litter, `?baby=dragon.bunny.3-1` one of it, `?of=doilies` the other side of the page. */
export function fromLink(q: URLSearchParams, s: BreedState): { state: BreedState; which?: number } | null {
  const baby = q.get('baby'), a = q.get('a'), b = q.get('b');
  if (baby) return birthplace(s, baby);
  if (a && b) { const of = familyOf(a); return of && of === familyOf(b) && a !== b ? { state: withPair(s, { a, b, n: Number(q.get('n') ?? 1) }, of) } : null; }
  const of = q.get('of'); return of === 'animals' || of === 'doilies' ? { state: { ...s, of } } : null;
}
export { firstDoily };
