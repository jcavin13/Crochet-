/**
 * Who comes from whom. A creature's id is its whole ancestry, written like a sum on an old pocket calculator: parents first, then the number of
 * the litter and which of the six it is. `dragon.bunny.12-3` is the third baby of litter 12 of the dragon and the bunny, and
 * `dragon.bunny.12-3.octopus.5-1` the first one that baby has with the octopus in litter 5. So a link of a few words is enough to have the same baby
 * again anywhere, and the family tree needs no list of its own.
 */
export const BREED_VERSION = 0;
export const LITTER = 6;
/** Litters are numbered from 1 to this. */
export const LAST_LITTER = 9999;
/** Generations an id may go back: more would be a very long word. */
export const DEEPEST = 8;

/** FNV-1a, 32 bit. */
export function hash(s: string): number { let h = 0x811c9dc5; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193); } return h >>> 0; }

export interface Birth { a: string; b: string; litter: number; /** 1 to 6 */ which: number }
/** The two as they are written in an id: the order they were picked in makes no difference. */
export const inOrder = (a: string, b: string): [string, string] => (a <= b ? [a, b] : [b, a]);
export const childId = (a: string, b: string, litter: number, which: number): string => { const [x, y] = inOrder(a, b); return `${x}.${y}.${litter}-${which}`; };

const BIRTH = /^(\d{1,4})-([1-6])$/;
/** Where an id comes from; null for one that starts a family, undefined for a word that is no id. */
export function birthOf(id: string): Birth | null | undefined {
  const stack: { id: string; birth: Birth | null; deep: number }[] = [];
  if (id.length > 4000) return undefined;
  for (const word of id.split('.')) {
    const m = BIRTH.exec(word);
    if (!m) { if (!/^[a-z][a-z0-9_-]*$/i.test(word)) return undefined; stack.push({ id: word, birth: null, deep: 0 }); continue; }
    const b = stack.pop(), a = stack.pop();
    if (!a || !b || +m[1] < 1) return undefined;
    const deep = Math.max(a.deep, b.deep) + 1;
    if (deep > DEEPEST) return undefined;
    stack.push({ id: `${a.id}.${b.id}.${+m[1]}-${m[2]}`, birth: { a: a.id, b: b.id, litter: +m[1], which: +m[2] }, deep });
  }
  return stack.length === 1 ? stack[0].birth : undefined;
}
export const generation = (id: string): number => { const b = birthOf(id); return b ? 1 + Math.max(generation(b.a), generation(b.b)) : 0; };

/** A family from one back to its first ancestors. */
export interface Tree { id: string; birth?: Birth; parents?: [Tree, Tree] }
export function treeOf(id: string, deep = DEEPEST): Tree { const birth = birthOf(id); return birth && deep > 0 ? { id, birth, parents: [treeOf(birth.a, deep - 1), treeOf(birth.b, deep - 1)] } : { id }; }
export const ancestors = (id: string): string[] => { const t = treeOf(id), out = new Set<string>(), go = (x: Tree) => { out.add(x.id); x.parents?.forEach(go); }; go(t); return [...out]; };

/** Which parent something comes from: the first or the second as written in the id, both, or neither. */
export type Giver = 'a' | 'b' | 'both' | 'new';
export interface Gift { what: string; by: Giver }
