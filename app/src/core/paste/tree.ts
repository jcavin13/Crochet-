/**
 * What a round says, before it is written in the app's notation: a small tree that keeps the
 * openness of the wording ("in next 3", "repeat 5 times") instead of settling it.
 */
import type { Place as Span } from './types';

export type Unit =
  /** nothing named: "dc in next 3" */
  | { u: 'any' }
  /** a stitch; `name` when the pattern names it: "in next dc" */
  | { u: 'st'; name?: string }
  /** a chain space or loop; `len` when named: "ch-2 sp"; `mid`: its centre; `nth`: its nth chain */
  | { u: 'sp'; len?: number; mid?: boolean; nth?: number; /** said as "loop": in old patterns the top of a stitch */ loop?: true; /** said as "gap" */ gap?: true }
  | { u: 'ch' }
  | { u: 'corner' }
  | { u: 'row' }
  /** "in each st and ch-1 sp" */
  | { u: 'both'; len?: number; perCh?: boolean }
  /** a shell, V-stitch, cluster…: `part` is where in it: its space, its centre, its nth stitch */
  | { u: 'special'; name: string; part?: 'sp' | 'center' | number; len?: number };

/** "around", "to the last 3 sts", "to the next corner" */
export type Extent = { last?: { n: number; unit: Unit }; upto?: Unit };

export type Where =
  /** `bare`: "in the corner space", without the word next */
  | { p: 'next'; n: number; unit: Unit; each?: boolean; ref?: number; bare?: boolean; /** "in the second st" */ ord?: number; /** "into successive loops": one in each */ run?: true }
  | { p: 'each'; unit: Unit; ext: Extent; ref?: number }
  | { p: 'same'; /** "in same ch as first st": where the round began */ first?: true }
  | { p: 'first'; n: number; unit: Unit }
  | { p: 'last'; n: number; unit: Unit }
  | { p: 'ring'; make?: boolean }
  | { p: 'hook'; n: number }
  /** the chain at the start of the round below (rows) or of this one (joins); `ord`: "3rd ch of ch-5" */
  | { p: 'tch'; ord?: number }
  | { p: 'between'; name?: string; /** "in each space between groups" */ each?: true }
  /** "in the sc just made" */
  | { p: 'made' };

export type Loop = 'flo' | 'blo';

export interface Counts { as?: string; ch?: number; no?: boolean; /** the chain is one leg of the cluster behind it */ leg?: true }

export interface Times {
  /** a number: `n` in all */
  n?: number;
  /** "3 more times" */
  more?: boolean;
  /** "repeat from * 5 times": 5 in all, or 5 more? */
  open?: boolean;
  /** said as "repeat from *": the part has been worked once by then */
  from?: boolean;
  /** around / across / to end, perhaps "to last 3 sts" */
  ext?: Extent;
}

interface Base { at: Span }
export type Item = Base & (
  | { i: 'ch'; n: number; counts?: Counts; open?: boolean }
  /** `skipped`: what the pattern says about the chains skipped before it */
  | { i: 'st'; st: string; n?: number; where?: Where; loop?: Loop; post?: 'fp' | 'bp'; evenly?: boolean; skipped?: Counts; /** "sl st across to the corner space": over every stitch on the way */ far?: true; /** "*2 sc, sc*": beside a single one of the same kind, so perhaps both in one stitch */ pair?: true }
  /** sc2tog and friends; `n` times */
  | { i: 'tog'; st: string; legs: number; n?: number; where?: Where; loop?: Loop }
  | { i: 'inc'; dir: 'inc' | 'dec'; base?: string; n?: number; where?: Where; loop?: Loop; evenly?: boolean }
  | { i: 'special'; name: string; legs?: number; base?: string; n?: number; where?: Where; loop?: Loop }
  | { i: 'group'; items: Item[]; where?: Where; loop?: Loop; skipped?: Counts }
  | {
    i: 'rep'; items: Item[]; times: Times; ending?: Item[]; whole?: boolean;
    /** "sc 2, inc around": repeated is the list, or only its last stitch? What it is then */
    alt?: Item[];
    /** "sc 2, inc" and nothing about how often */
    unsaid?: true;
    /** the numbers of "every 4th and 5th st" */
    nth?: number[];
  }
  | { i: 'skip'; n: number; unit: Unit; first?: boolean }
  /** `sure`: said to be the join of the round ("sl st to join", "join"); else a slip stitch that may be */
  | { i: 'join'; where?: Where; sure: boolean; /** just "close.": the round, or the hole at the end of a ball */ hole?: true }
  | { i: 'mr' }
  | { i: 'close' }
  | { i: 'turn' }
  | { i: 'stay' }
  | { i: 'fo' }
  | { i: 'color'; key: string }
  | { i: 'loops'; loop: Loop | undefined }
  | { i: 'otherside' }
  /** "starting in the 2nd ch from hook" */
  | { i: 'from'; n: number }
  /** "making the last dc in the top of the turning chain": says what an `each` before it ends on */
  | { i: 'lastin'; where: Where }
  /** "(ch 3 counts as first dc)" said away from the chain itself */
  | { i: 'told'; n?: number; counts: Counts }
  /** "omit the last sl st in the last repeat" */
  | { i: 'cut' }
  | { i: 'like'; kind: 'round' | 'row' | undefined; from: number; to: number }
  | { i: 'note'; text: string; /** done after the round */ late?: true; /** words nobody expects in the middle of a round */ odd?: true }
  | { i: 'unknown'; text: string }
);

export type ItemOf<K extends Item['i']> = Extract<Item, { i: K }>;

export function walkItems(items: Item[], f: (it: Item) => void): void {
  for (const it of items) {
    f(it);
    if (it.i === 'group' || it.i === 'rep') { walkItems(it.items, f); if (it.i === 'rep' && it.ending) walkItems(it.ending, f); }
  }
}
export const has = (items: Item[], f: (it: Item) => boolean): boolean => { let r = false; walkItems(items, (x) => { if (f(x)) r = true; }); return r; };
