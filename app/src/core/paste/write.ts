/**
 * One round of the loose tree into the app's notation, with the round below in sight: how many
 * stitches and spaces are left, where the corners are, what the hook stands on. Where the wording
 * leaves two readings, `pick` is asked; the reader (read.ts) tries every answer and lets the counts
 * decide.
 */
import { targetsOfRound } from '../graph/queries';
import { borderListsCached, cornerTargets, type Entry, entryAnchor, perimeterTargets } from '../graph/targets';
import type { Graph, StitchType, Terms } from '../graph/types';
import { baseFromWord, nameOf, tchHeight } from '../notation/vocab';
import type { Counts, Extent, Item, ItemOf, Loop, Unit, Where } from './tree';
import { has, walkItems } from './tree';
import type { Place as Span, QuestionKind } from './types';

/** What the round can be worked into, in the order the hook meets it. */
export type Target = (
  | { k: 'st'; type: StitchType; tch: boolean; key: string }
  | { k: 'sp'; len: number }
  | { k: 'ch' }
  /** the end of a row, for a border */
  | { k: 'row' }) & { corner?: boolean };

export interface Below {
  graph?: Graph;
  /** name of the round below as the notation writes it ("Rnd 3") */
  label: string;
  row: boolean;
  /** a closed round: the hook is on the join stitch, last in the list */
  joined: boolean;
  /** nothing but a ring to work into */
  ring: boolean;
  /** a foundation chain: the list is its chains from the hook */
  chain: boolean;
  /** a chain closed into a big ring and worked chain by chain */
  tube: boolean;
  /** the first round round a piece made in rows */
  border?: boolean;
  list: Target[];
}

export interface PickOption { id: string; label: string; detail?: string }
export interface Pick {
  key: string;
  /** questions of the same kind in other places: one answer is taken for all of them */
  like?: string;
  kind: QuestionKind;
  at: Span;
  ask: string;
  options: PickOption[];
  /** index of the reading that is usual */
  prefer: number;
  /** the usual reading is so usual that it is only doubted when the counts speak against it */
  sure: boolean;
  /** why the usual one is usual */
  why: string;
  /**
   * Whether the usual reading is plainly the usual one here (it comes out even, it goes on as the rounds
   * before did). false: only a count of the pattern itself can settle it; anything else is asked.
   */
  clear?: boolean;
  /** what made it plain, for the list of what was settled */
  because?: string;
}

export interface SpecialDef { name: string; items: Item[]; /** a one-stitch thing: cluster, popcorn, puff */ single: boolean; ch?: number }

export interface WriteContext {
  terms: Terms;
  /** Rows are turned by the notation itself. */
  row: boolean;
  below: Below;
  defs: Map<string, SpecialDef>;
  /** what `inc` and `dec` are made of, when the pattern says so (its own word) */
  incBase?: string;
  decBase?: string;
  /** the stitch most of the pattern is in (its own word) */
  main?: string;
  /** the count written behind the round: stitches in all, or chain spaces when only those are counted */
  want?: { stitches?: number; spaces?: number };
  /** the round has a number of its own and nothing says that stitches are left */
  once?: boolean;
  /** stitches the last round that grew or shrank had more (or fewer) than the one before it */
  delta?: number;
  /** what the pattern says once about a chain of `n` at the start of a round */
  stated?(n: number, word: string | undefined): (Counts & { said?: boolean }) | undefined;
  pick(p: Pick): string;
}

export interface Written {
  /** the instructions without label and count */
  text: string;
  /** colour the round starts in */
  colour?: string;
  /** "Row 1: ch 28, dc in 4th …": the foundation chain has to stand in the same row */
  merge: boolean;
  fasten: boolean;
  /** words with stitches in them that were not understood */
  lost: { text: string; at: Span }[];
  notes: { text: string; at: Span; after?: true; odd?: true }[];
  remarks: string[];
  /** stitches passed over without a word about it */
  passed: string[];
  /** what cannot be: places that are not there, repeats that never end */
  problems: string[];
  /** small doubts about this reading */
  doubt: number;
  /** how often the only repeat of the round turns, when it is three times or more */
  turns?: number;
  /** the same words give another text in the next row */
  counted: boolean;
}

export const usType = (word: string, terms: Terms): StitchType | undefined => {
  const b = baseFromWord(word === 'slst' ? (terms === 'UK' ? 'ss' : 'slst') : word, terms);
  return b as StitchType | undefined;
};
/** the notation's word for a stitch of the pattern's own dialect */
export function stitchWord(v: string, terms: Terms): string {
  if (v === 'slst') return terms === 'UK' ? 'ss' : 'sl st';
  if (v === 'rsc') return terms === 'UK' ? 'rdc' : 'rsc';
  if (v === 'ttr') return 'ttr';
  return v;
}

/** The list a round works into (notation.md 3.3, 3.3.1), as far as the reader needs it. */
export function belowOf(graph: Graph | undefined, o: { row: boolean; turned: boolean; tube: boolean; /** a round of crab stitch walks back as a turned one does */ back?: boolean }): Below {
  const none: Below = { ...(graph ? { graph } : {}), label: '', row: o.row, joined: false, ring: false, chain: false, tube: o.tube, list: [] };
  if (!graph || !graph.rounds.length) return none;
  const r = graph.rounds.length - 1;
  const R = graph.rounds[r];
  const label = R.label;
  const nodes = graph.nodes.slice(Math.max(0, R.first), R.last + 1);
  const ring = graph.spaces.some((s) => s.kind === 'ring' && s.round === r && !s.mid);
  const target = (e: Entry): Target => {
    const c = e.corner ? { corner: true } : {};
    if (e.kind === 'space') return { k: 'sp', len: graph.spaces[e.space].chains.length, ...c };
    if (e.kind === 'stitch') { const n = graph.nodes[e.node]; return { k: 'st', type: n.type === 'ch' ? n.countsAs ?? 'ch' : n.type, tch: n.type === 'ch', key: JSON.stringify(n.into), ...c }; }
    if (e.kind === 'rowEnd') return { k: 'row' };
    return { k: 'ch', ...c };
  };
  // a border: all round the piece, over the ends of its rows and along its foundation chain
  if (R.kind === 'row' && !o.row) return { ...none, label, border: true, row: true, list: perimeterTargets(graph.nodes, graph.spaces, graph.rounds, r).map(target) };
  // a later round of a border keeps its corners
  const walked = borderListsCached(graph).get(r);
  const entries: Entry[] = walked ? cornerTargets(graph.nodes, graph.spaces, r, R, walked.filter((e) => e.corner).map(entryAnchor), undefined, walked) : targetsOfRound(graph, r);
  const list: Target[] = entries.map(target);
  if (R.kind === 'foundation' || !nodes.some((n) => n.type !== 'ch' && n.type !== 'slst')) {
    if (ring) return { ...none, label, ring: true };
    if (!list.some((t) => t.k === 'st')) {
      const chains = nodes.filter((n) => n.type === 'ch').length;
      if (!list.some((t) => t.k === 'sp') || R.kind === 'foundation') return { ...none, label, chain: true, list: Array.from({ length: chains }, () => ({ k: 'ch' as const })) };
    }
  }
  if (!list.length && ring) return { ...none, label, ring: true };
  const last = graph.nodes[R.last];
  let joined = false;
  let l = list;
  if (R.joined && last && last.type === 'slst' && last.into.length === 1) {
    const a = last.into[0];
    const T = entries;
    const j = 'node' in a ? T.findIndex((e) => e.kind === 'stitch' && e.node === a.node) : -1;
    if (j >= 0) { joined = true; l = [...list.slice(j + 1), ...list.slice(0, j), list[j]]; }
  }
  if (o.row || o.turned || o.back) l = joined ? [...l.slice(0, -1).reverse(), l[l.length - 1]] : [...l].reverse();
  return { ...none, label, joined: joined && !o.row, list: l };
}

class Out extends Error {}

interface State {
  at: number; hookFree: boolean; /** the join stitch is still last in the list */ hookLeft: boolean; used: boolean; local: number; run: number; same: 'st' | 'sp' | 'ch' | 'ring' | undefined; sameLen: number;
  /** chains left of an earlier chain a branch was made on */ spine: number;
  made: number; /** spaces used so far */ spaces: number; travel: number; travelled: boolean; /** the round began with a slip stitch away from the join */ slid: boolean; chainBase: boolean; wrapped: boolean; /** the hook slipped into a space and has made only chains since */ at0sp: boolean; loops: Loop | undefined; inside: number; other: Target[] | undefined;
}

const plural = (n: number, w: string) => (n === 1 ? w : w === 'ch' ? 'ch' : `${w}s`);
const nth = (n: number) => `${n}${n % 100 >= 11 && n % 100 <= 13 ? 'th' : n % 10 === 1 ? 'st' : n % 10 === 2 ? 'nd' : n % 10 === 3 ? 'rd' : 'th'}`;

/** "magic loop, 10 dc in loop": the loop is the ring; "into 1 loop", "into the next loop" are old words for its chains */
function intoRing(items: Item[]): Item[] {
  return items.map((x) => {
    let y = x;
    if ('where' in y && y.where?.p === 'next' && y.where.bare && y.where.n === 1 && y.where.unit.u === 'sp' && y.where.unit.loop && y.where.unit.len === undefined && y.where.ref === undefined) y = { ...y, where: { p: 'ring' } } as Item;
    if ('items' in y && y.items) y = { ...y, items: intoRing(y.items) } as Item;
    return y;
  });
}

export class Writer {
  private s: State;
  private list: Target[];
  readonly lost: Written['lost'] = [];
  readonly notes: Written['notes'] = [];
  readonly remarks: string[] = [];
  readonly problems: string[] = [];
  /** places passed over that the pattern says nothing about */
  readonly passed: string[] = [];
  private doubt = 0;
  private counted = false;
  /** how often the repeat of the round turns, and how many such repeats there are */
  private turns?: { k: number; n: number };
  private merge = false;
  private fasten = false;
  private colour?: string;
  private began = false;
  /** all items of the round, flat, to look ahead in */
  private all: Item[] = [];
  private depth = 0;

  private c: WriteContext;

  constructor(ctx: WriteContext) {
    this.c = { ...ctx, below: { ...ctx.below } };
    const b = ctx.below;
    this.list = [...b.list];
    this.corners0();
    this.s = { at: 0, hookFree: b.joined, hookLeft: b.joined, used: false, local: 0, run: 0, same: undefined, sameLen: 0, spine: 0, made: 0, spaces: 0, travel: 0, travelled: false, slid: false, chainBase: false, wrapped: false, at0sp: false, loops: undefined, inside: 0, other: undefined };
  }

  /** The slip stitch that closes a spiral is told as "sl st in next st". */
  private closing(items: Item[]): Item[] {
    if (this.c.row || this.c.below.joined || !this.c.below.list.length) return items;
    const k = items.map((x) => !['note', 'fo', 'color'].includes(x.i)).lastIndexOf(true);
    const z = items[k], y = items.slice(0, k).reverse().find((x) => x.i !== 'note');
    if (!z || !y || z.i !== 'st' || z.st !== 'slst' || z.where?.p !== 'next' || z.where.n > 3 || (z.where.unit.u !== 'st' && z.where.unit.u !== 'any')) return items;
    const all = ('where' in y && y.where?.p === 'each' && !y.where.ext.last) || (y.i === 'rep' && y.times.ext && !y.times.ext.last);
    if (!all) return items;
    if (z.where.n > 1) this.remarks.push(`The ${z.where.n} slip stitches at the end are written as one, into the first stitch of the round.`);
    return [...items.slice(0, k), { i: 'join', sure: true, at: z.at }, ...items.slice(k + 1)];
  }

  /** A border told side by side, begun at a corner: the corner the text ends with is where it starts. */
  private border(items: Item[]): Item[] {
    const flat: Item[] = [];
    const corner = (x: Item) => 'where' in x && !!x.where && 'unit' in x.where && x.where.unit.u === 'corner';
    const side = (x: Item) => 'where' in x && x.where?.p === 'each' && !corner(x);
    for (const x of items) {
      if (x.i !== 'rep' || (x as { map?: boolean }).map) { flat.push(x); continue; }
      const cs = x.items.filter(corner).length;
      const n = x.times.n !== undefined ? x.times.n + (x.times.more ? 1 : 0) : cs ? 4 / cs : 1;
      for (let k = 0; k < Math.min(4, n); k++) flat.push(...x.items);
    }
    const a = flat.findIndex((x) => corner(x) || side(x));
    if (a < 0) return items;
    let z = flat.length - 1; while (z > a && !corner(flat[z]) && !side(flat[z])) z--;
    // "sc evenly around, 3 sc in each corner": side and corner by turns
    const each = flat.filter((x) => corner(x) && 'where' in x && x.where?.p === 'each');
    const sides = flat.filter(side), corners = flat.filter(corner);
    if ((each.length === 1 && sides.length <= 1) || (sides.length === 1 && !corners.length)) {
      const s = sides[0], c = each[0];
      const st = (s ?? c) as ItemOf<'st'>;
      const S: Item = s ? ({ ...s, evenly: undefined, where: { p: 'each', unit: { u: 'st' }, ext: { upto: { u: 'corner' } } } } as Item) : ({ i: 'st', st: st.st, where: { p: 'each', unit: { u: 'st' }, ext: { upto: { u: 'corner' } } }, at: st.at } as Item);
      const C: Item = c ? ({ ...c, where: { p: 'next', n: 1, unit: { u: 'corner' } } } as Item) : ({ ...S, where: { p: 'next', n: 1, unit: { u: 'corner' } } } as Item);
      this.remarks.push('How many stitches go along the sides is left open; here it is one in every stitch and one in every row end.');
      return [...flat.slice(0, a), C, S, C, S, C, S, C, S, ...flat.slice(z + 1)];
    }
    if (side(flat[a]) && corner(flat[z])) return [...flat.slice(0, a), flat[z], ...flat.slice(a, z), ...flat.slice(z + 1)];
    return flat;
  }

  /** "sc in each st, through the back loops only": said at the end, meant for all of it. */
  private trailingLoop(items: Item[]): Item[] {
    const k = items.map((x) => !['note', 'fo', 'color', 'join', 'turn', 'stay'].includes(x.i)).lastIndexOf(true);
    const z = items[k];
    if (k > 0 && z.i === 'loops') { this.s.loops = z.loop; return [...items.slice(0, k), ...items.slice(k + 1)]; }
    return items;
  }

  write(told: Item[]): Written {
    // "4 sc in last ch, turn to other side": the work is turned round, not over
    const over = told.findIndex((x, k) => x.i === 'turn' && told.slice(k + 1).find((y) => y.i !== 'note')?.i === 'otherside');
    if (over >= 0) { told = told.filter((_, k) => k !== over); this.remarks.push('“Turn” in front of the other side of the chain is read as turning the work round, not over.'); }
    // "Rd 11: sc2tog around. Close.": rounds that were never joined are not joined now; the hole is closed
    if (!this.c.row && !this.c.below.joined && this.c.below.list.length) told = told.map((x) => (x.i === 'join' && x.hole ? { i: 'note', text: 'Close the hole', late: true, at: x.at } : x));
    if (!this.c.below.list.length && (this.c.below.ring || has(told, (x) => x.i === 'mr' || x.i === 'close'))) told = intoRing(told);
    const input = this.trailingLoop(told);
    const items = this.unsaid(this.c.below.border ? this.border(input) : this.closing(input));
    this.all = items;
    let text = '';
    try {
      text = this.seq(items, true).join(', ');
      // a loop left over at the end of a round that works into the loops
      if (!this.c.row && this.s.spaces > 0 && this.list.slice(this.s.at).some((x) => x.k === 'sp')) this.doubt += 1.5;
      // (stitches a closing chain could span: the notation lets them pass)
      else if (!this.c.row && this.c.below.joined && this.over() >= 2) this.doubt += 1.5;
    } catch (e) {
      if (!(e instanceof Out)) throw e;
      this.problems.push(e.message);
    }
    return {
      text, ...(this.colour ? { colour: this.colour } : {}), merge: this.merge, fasten: this.fasten, lost: this.lost, notes: this.notes,
      remarks: [...new Set(this.remarks)], passed: [...new Set(this.passed)], problems: this.problems, doubt: this.doubt, counted: this.counted, ...(this.turns && this.turns.n === 1 ? { turns: this.turns.k } : {}),
    };
  }

  // --- the list below ------------------------------------------------------------------------

  private snap(): State { return { ...this.s }; }
  private get end(): number { return this.list.length; }
  private left(k?: Target['k']): number { let n = 0; for (let i = this.s.at; i < this.end; i++) if (!k || this.list[i].k === k) n++; return n; }
  private entry(i = this.s.at): Target | undefined { return this.list[i]; }

  /** The unit meant when none is named: "dc in next 3". */
  private implied(): 'st' | 'sp' | 'ch' {
    if (this.s.local > 0) return 'ch';
    const e = this.entry();
    if (e) { if (e.k === 'ch') return 'ch'; if (e.k === 'st') return 'st'; return this.list.some((x) => x.k === 'st') ? 'st' : 'sp'; }
    return this.list.some((x) => x.k === 'st') || !this.list.length ? 'st' : this.list[0].k === 'ch' ? 'ch' : 'sp';
  }

  /** The hook leaves the join stitch: the first place of the round decides. */
  private leaveHook(): void { this.s.hookFree = false; this.s.used = true; }

  /** Work into the stitch the hook is on (the join stitch). */
  private onHook(): void {
    if (this.s.hookFree) { this.list = this.list.slice(0, -1); this.s.hookFree = false; this.s.hookLeft = false; }
    this.s.used = true; this.s.same = 'st';
  }

  /** Move to the next place of a kind; returns how many of the same kind it is. */
  private take(k: 'st' | 'sp' | 'ch', type?: StitchType, len?: number): Target {
    for (let i = this.s.at; i < this.end; i++) {
      const e = this.list[i];
      if (e.k !== k) { if (k === 'ch' && e.k === 'st') continue; if (k === 'st' && e.k === 'ch') continue; continue; }
      if (k === 'st' && type && (e as { type: StitchType }).type !== type) continue;
      if (k === 'sp' && len !== undefined && (e as { len: number }).len !== len) continue;
      this.s.at = i + 1; if (e.k === 'sp') this.s.spaces++; this.leaveHook(); this.s.same = k; this.s.sameLen = e.k === 'sp' ? e.len : 0; this.s.local = 0;
      return e;
    }
    throw new Out(k === 'sp' ? `there is no ${len ? `ch-${len} ` : 'chain '}space left in the round below` : `there is no stitch left in the round below`);
  }

  /** Entries that are corners: the spaces of the greatest length, else the middle of three in one stitch. */
  private corners0(): void { if (this.c.below.list.length) this.corners(); }

  private corners(): number[] {
    // looked up once, on the whole round below: what is used up later does not change its shape
    this.cornerSet ??= new Set(this.findCorners().map((i) => this.list[i]));
    return this.list.map((e, i) => (this.cornerSet!.has(e) ? i : -1)).filter((i) => i >= 0);
  }
  private cornerSet: Set<Target> | undefined;

  private findCorners(): number[] {
    const told = this.list.map((e, i) => (e.corner ? i : -1)).filter((i) => i >= 0);
    if (told.length) return told;
    const sp = this.list.map((e, i) => ({ e, i })).filter((x): x is { e: Extract<Target, { k: 'sp' }>; i: number } => x.e.k === 'sp');
    if (sp.length) {
      const max = Math.max(...sp.map((x) => x.e.len));
      return sp.filter((x) => x.e.len === max).map((x) => x.i);
    }
    const out: number[] = [];
    const n = this.end;
    // the group the round began with lies on both sides of the join: start looking behind it
    const key = (i: number) => { const e = this.list[((i % n) + n) % n]; return e.k === 'st' ? e.key : `sp${i}`; };
    if (this.c.below.joined && n > 3 && key(0) === key(n - 1)) {
      let a = 0; while (a < n && key(a) === key(0)) a++;
      let z = 0; while (z < n && key(-1 - z) === key(0)) z++;
      const size = a + z;
      if (size >= 3 && size % 2 === 1 && size < n) out.push((((size - 1) / 2 - z) % n + n) % n);
      for (let i = a; i < n - z; i++) { let b = i; while (b + 1 < n - z && key(b + 1) === key(i)) b++; if (b - i + 1 >= 3 && (b - i) % 2 === 0) out.push(i + (b - i) / 2); i = b; }
      return out.sort((x, y) => x - y);
    }
    for (let i = 0; i < n; i++) {
      const e = this.list[i]; if (e.k !== 'st') continue;
      let a = i; while (a + 1 < n && this.list[a + 1].k === 'st' && (this.list[a + 1] as { key: string }).key === e.key) a++;
      if (a - i + 1 >= 3 && (a - i) % 2 === 0) out.push(i + (a - i) / 2);
      i = a;
    }
    return out;
  }

  // --- sequences -----------------------------------------------------------------------------

  /** "ch 3, 2 dc, ch 2, 3 dc in the corner space": one place for all of it? */
  private runs(items: Item[]): Item[] {
    const out: Item[] = [];
    for (let i = 0; i < items.length; i++) {
      const a = items[i];
      const plain = (x: Item | undefined): x is ItemOf<'st'> => !!x && x.i === 'st' && x.st !== 'slst' && !x.where && !x.post;
      if (plain(a) && this.s.inside === 0 && !(this.c.below.ring && !this.c.below.list.length)) {
        let j = i;
        while (plain(items[j]) && (items[j + 1]?.i === 'ch')) j += 2;
        const z = items[j];
        if (j > i && z && z.i === 'st' && z.st !== 'slst' && z.where && ((z.where.p === 'next' && z.where.n === 1) || z.where.p === 'same')) {
          const lead = out[out.length - 1]?.i === 'ch' && !out.slice(0, -1).some((x) => x.i === 'st' && x.st !== 'slst') && this.s.made === 0 ? out[out.length - 1] : undefined;
          const spacey = z.where.p === 'same' || z.where.unit.u === 'corner' || z.where.unit.u === 'sp';
          const p = this.c.pick({
            key: `start:${a.at.line}:${a.at.start}`, kind: 'start', at: { line: a.at.line, start: a.at.start, end: z.at.line === a.at.line ? z.at.end : a.at.end }, sure: false, prefer: spacey ? 0 : 1,
            why: spacey ? 'chains between stitches usually mean one place for all of them' : 'a stitch without a place goes into the next one',
            ask: 'Do these stitches all go into the same place?', options: [{ id: 'together', label: 'Yes, all into the one place named at the end' }, { id: 'apart', label: 'No, only the last ones; those before go into the next stitches' }],
          });
          if (p === 'together') {
            const part = items.slice(i, j + 1).map((x) => ('where' in x ? ({ ...x, where: undefined } as Item) : x));
            if (lead) out.pop();
            out.push({ i: 'group', items: [...(lead ? [lead] : []), ...part], where: z.where, at: a.at });
            i = j; continue;
          }
        }
      }
      out.push(a);
    }
    return out;
  }

  /** "ch 3, sl st in 3rd ch from hook", "ch 3, sl st in the sc just made": a picot. */
  private picots(items: Item[]): Item[] {
    const out: Item[] = [];
    for (const it of items) {
      const p = out[out.length - 1];
      const w = (it.i === 'st' && it.st === 'slst') || it.i === 'join' ? it.where : undefined;
      const started = this.s.made > 0 || this.s.inside > 0 || out.slice(0, -1).some((x) => x.i !== 'note' && x.i !== 'color' && x.i !== 'ch');
      if (p && p.i === 'ch' && !p.counts && w && started && p.n >= 2 && p.n <= 8 && ((w.p === 'hook' && w.n === p.n) || (w.p === 'first' && w.unit.u === 'ch') || w.p === 'made')) {
        out[out.length - 1] = { i: 'special', name: 'picot', legs: p.n, at: p.at }; continue;
      }
      out.push(it);
    }
    return out;
  }

  /** `after`: what follows these items, when they are part of a longer list */
  private seq(input: Item[], top = false, after: Item[] = []): string[] {
    const items = this.mergeEach(this.runs(this.picots(input)));
    const out: string[] = [];
    for (let i = 0; i < items.length; i++) {
      const it = items[i];
      const rest = [...items.slice(i + 1), ...after];
      const got = this.one(it, rest, top, i === 0 || !items.slice(0, i).some((x) => x.i !== 'note' && x.i !== 'color' && x.i !== 'loops'));
      for (const g of got) if (g) { out.push(g); this.began = true; }
      if (it.i === 'group' || it.i === 'special' || it.i === 'tog' || it.i === 'inc' || it.i === 'rep') this.s.at0sp = false;
      if (it.i === 'join' || it.i === 'st') this.s.at0sp = (it.i === 'join' || it.st === 'slst') && this.s.same === 'sp';
    }
    return out;
  }

  /** "sc in each st, 3 sc in each corner" — two `each` side by side are one walk round. */
  private mergeEach(items: Item[]): Item[] {
    const out: Item[] = [];
    for (const it of items) {
      const p = out[out.length - 1];
      const each = (x: Item | undefined): x is Item & { where: Extract<Where, { p: 'each' }> } => !!x && 'where' in x && x.where?.p === 'each' && !x.where.ext.last && !x.where.ext.upto;
      if (each(it)) {
        const q = p && p.i === 'rep' && (p as { map?: boolean }).map ? p : undefined;
        // ("sc in each dc and dc in each sc": two rules as well)
        const kind = (u: Unit) => (u.u === 'sp' ? `sp${u.len ?? ''}` : u.u === 'any' ? 'st' : u.u === 'st' && u.name && this.list.some((x) => x.k === 'st' && x.type === usType(u.name!, this.c.terms)) ? `st ${u.name}` : u.u);
        if (q) { q.items.push(it); continue; }
        if (each(p) && kind(p.where.unit) !== kind(it.where.unit)) {
          out[out.length - 1] = { i: 'rep', items: [p, it], times: {}, at: p.at, map: true } as Item;
          continue;
        }
      }
      out.push(it);
    }
    return out;
  }

  private isLast(rest: Item[]): boolean {
    return !rest.some((x) => !['note', 'fo', 'turn', 'stay', 'color', 'lastin'].includes(x.i) && !(x.i === 'ch' && rest.every((y) => ['note', 'fo', 'turn', 'ch', 'color', 'stay'].includes(y.i))));
  }

  /** "miss 1 loop, 1 dc into the next loop" where the round below has no chain loops: its stitches are meant. */
  private noLoops = false;
  private stitchLoops(it: Item): Item {
    const plain = (u: Unit): Unit => (u.u === 'sp' && u.loop && u.len === undefined ? { u: 'st' } : u);
    if (this.list.some((x) => x.k === 'sp') || this.c.below.ring) return it;
    // (it speaks of loops and there are none: another reading of the round below may have them)
    const none = () => { if (!this.noLoops) { this.noLoops = true; this.doubt += 1; } };
    if (it.i === 'skip' && it.unit.u === 'sp' && it.unit.loop) { none(); return { ...it, unit: plain(it.unit) }; }
    if ('where' in it && it.where && 'unit' in it.where && it.where.unit.u === 'sp' && it.where.unit.loop) none();
    if ('where' in it && it.where && 'unit' in it.where && it.where.unit.u === 'sp' && it.where.unit.loop) return { ...it, where: { ...it.where, unit: plain(it.where.unit) } } as Item;
    return it;
  }

  private one(it: Item, rest: Item[], top: boolean, first: boolean): string[] {
    it = this.stitchLoops(it);
    switch (it.i) {
      case 'note': this.notes.push({ text: it.text, at: it.at, ...(this.fasten || it.late ? { after: true as const } : {}), ...(it.odd ? { odd: true as const } : {}) }); return [];
      case 'unknown': this.lost.push({ text: it.text, at: it.at }); return [];
      case 'like': this.lost.push({ text: 'work as another round, with changes', at: it.at }); return [];
      case 'color':
        if (!this.began && top) { this.colour = it.key; return []; }
        return [`change to ${it.key}`];
      case 'loops': this.s.loops = it.loop; return [];
      case 'mr': this.s.same = 'ring'; this.c.below.ring = true; return ['mr'];
      case 'told': case 'cut': return [];
      case 'close': if (this.c.below.tube && !this.c.below.list.length) return [`${this.ss()} in first ch`]; this.c.below.ring = true; this.s.run = 0; this.s.local = 0; this.s.same = 'ring'; return ['join to form ring'];
      case 'fo': this.fasten = true; return [];
      case 'turn':
        if (this.c.row) return [];
        return ['turn'];
      case 'stay': return this.c.row && top ? ['do not turn'] : [];
      case 'otherside': {
        // back along the chains just worked, not into the last one again
        const worked = this.s.at - 1;
        this.list = Array.from({ length: Math.max(0, worked) }, () => ({ k: 'ch' as const }));
        this.list = this.list.slice(0, Math.max(0, worked - this.firstChain));
        this.s.at = 0; this.s.local = 0; this.side = true;
        return ['working along the other side of the chain'];
      }
      case 'from': this.fromHook = it.n; return [];
      case 'lastin': {
        const last = this.list[this.end - 1];
        if (it.where.p === 'tch' && !(last && last.k === 'st' && last.tch)) this.doubt += 4;
        return [];
      }
      case 'ch': return this.chain(it, rest, top, first);
      case 'skip': return this.skip(it);
      case 'join': return this.join(it, rest, top);
      case 'st': this.far = !!it.far; try { return this.stitch(it, rest, top); } finally { this.far = false; }
      case 'inc': return this.inc(it, rest, top);
      case 'tog': return this.tog(it, rest);
      case 'special': return this.special(it, rest, top);
      case 'group': return this.group(it, rest, top);
      case 'rep': return (it as { map?: boolean }).map ? this.both(it.items, rest) : this.repeat(it, rest, top, first);
    }
  }

  private firstChain = 0;
  /** the next stitch goes into this chain from the hook */
  private fromHook: number | undefined;

  // --- chains ----------------------------------------------------------------------------------

  /** The first real stitch after a starting chain, in the pattern's own word. */
  private nextStitch(items: Item[]): string | undefined {
    let w: string | undefined;
    walkItems(items, (x) => {
      if (w) return;
      if (x.i === 'st' && x.st !== 'slst') w = x.st;
      else if (x.i === 'tog') w = x.st;
      else if (x.i === 'inc') w = x.base ?? (x.dir === 'inc' ? this.c.incBase : this.c.decBase) ?? this.c.main ?? (this.c.terms === 'UK' ? 'dc' : 'sc');
      else if (x.i === 'special' && x.name !== 'picot') { const d = this.c.defs.get(x.name); w = x.base ?? (d ? this.nextStitch(d.items) : undefined) ?? (this.c.terms === 'UK' ? 'tr' : 'dc'); }
    });
    return w;
  }

  private chain(it: ItemOf<'ch'>, rest: Item[], top: boolean, first: boolean): string[] {
    void first;
    const s = this.s;
    // a chain at the end of the round belongs to the next one; read.ts has moved it already
    if (s.made > 0 || (this.depth > 0 && !top) || s.inside > 0 || (this.c.below.list.length === 0 && !this.c.below.ring && !this.c.below.chain)) {
      if (!(this.c.below.ring && s.made === 0 && s.run === 0 && this.depth === 0 && s.inside === 0)) {
        s.run = it.n; if (!(rest[0] && 'where' in rest[0] && rest[0].where?.p === 'hook')) s.local = 0;
        if (this.depth > 0 && s.made === 0 && !this.startLoop && (this.c.below.list.length || (this.c.below.ring && it.n >= 2 && !it.counts && this.nextStitch(rest) !== undefined && !(rest[0]?.i === 'st' && rest[0].st === 'slst')))) { this.startLoop = true; return [`ch ${it.n} (loop)`]; }
        return [`ch ${it.n}`];
      }
    }
    // the chain is worked back on: a point, a leaf, a new row on its own chain
    if (rest[0] && 'where' in rest[0] && rest[0].where?.p === 'hook') { s.run = it.n; return [`ch ${it.n}`]; }
    if (rest[0]?.i === 'close') { s.run = it.n; return [`ch ${it.n}`]; }
    s.run = it.n;
    return [this.startChain(it, rest)];
  }
  private startLoop = false;
  /** the round goes back along the other side of its chain */
  private side = false;
  /** a repeat has been worked once: from now on its places have to be what they say */
  private settled = false;

  private startChain(it: ItemOf<'ch'>, rest: Item[]): string {
    const { terms } = this.c;
    const word = this.nextStitch(rest);
    const type = word ? usType(word, terms) : undefined;
    const n = it.n;
    if (it.counts?.leg) { this.s.made++; return `ch ${n} (counts as leg)`; }
    const counts = (as: string, ch: number): string => {
      this.base();
      this.s.made++; this.s.chainBase = true;
      const w = as === '?' ? word ?? (terms === 'UK' ? 'dc' : 'sc') : as;
      const fits = w === 'rsc' || w === 'slst' ? (terms === 'UK' ? 'dc' : 'sc') : w;
      return ch > 0 ? `ch ${n} (counts as ${fits}, ch ${ch})` : `ch ${n} (counts as ${fits})`;
    };
    const no = (): string => (tchHeight('dc') <= n ? `ch ${n} (does not count as st)` : `ch ${n}`);
    // a beginning cluster: "ch 3, dc2tog in same sp" (from a definition) is handled in special()
    const heard = it.counts ?? this.c.stated?.(n, word);
    // said once, of another round: very likely here too, but the counts may know better
    const said = heard && heard !== it.counts && !heard.ch ? heard : undefined;
    const told = said ? undefined : heard;
    // "ch 3, popcorn in same st": the chain stands beside the popcorn, it is no stitch of its own
    const lone = this.loneFirst(rest);
    if (told?.ch) this.spacesMade++;
    if (told?.no) return no();
    if (told) return counts(told.as ?? '?', told.ch ?? (told.as && told.as !== '?' && rest[0]?.i !== 'ch' && n > this.tch(told.as) && this.chainFollows(rest, n - this.tch(told.as)) ? n - this.tch(told.as) : 0));
    if (!type || type === 'slst') return n <= 1 ? `ch ${n}` : rest.some((x) => x.i === 'st' || x.i === 'join') ? `ch ${n}` : `ch ${n}`;
    const t = tchHeight(type);
    // the join says which chain is the top of the "stitch": "sl st in 3rd ch of beg ch-5"
    const ord = this.joinOrd(rest);
    let stands = word;
    const extra = ord !== undefined && ord < n ? n - ord : n > t && this.chainFollows(rest, n - t) ? n - t : 0;
    if (type === 'sc' && n <= 1) {
      const p = this.c.pick({
        key: 'chain:sc:1', kind: 'chain', at: it.at, sure: true, prefer: 1, why: 'a chain of 1 is too low to stand for a stitch',
        ask: `Does the chain of 1 at the start count as a ${word}?`, options: [{ id: 'counts', label: 'Yes, it counts as a stitch' }, { id: 'no', label: 'No, it only lifts the hook' }],
      });
      return p === 'counts' ? counts(word!, 0) : `ch ${n}`;
    }
    if (n < t - 1) return `ch ${n}`;
    // "ch 3, 4 dc in next sp, sl st in next st, *ch 3, 4 dc …": the first loop of many
    const at = rest.findIndex((x) => x.i === 'rep');
    const again = at > 0 ? (rest[at] as ItemOf<'rep'>).items.filter((x) => x.i !== 'note') : [];
    const shape = (x: Item): string => (x.i === 'st' ? `${x.st}${x.n ?? 1}` : x.i === 'ch' ? `ch${x.n}` : x.i === 'join' ? 'slst1' : x.i === 'group' ? `(${x.items.map(shape).join()})` : x.i === 'skip' ? `sk${x.n}` : x.i);
    if (again.length > 1 && again[0].i === 'ch' && again[0].n === n && !again[0].counts && n >= 2 && again.slice(1).map(shape).join() === rest.slice(0, at).filter((x) => x.i !== 'note').map(shape).join()) { this.s.made++; return `ch ${n} (loop)`; }
    // "ch 4, hdc, sc, *tr, hdc, sc* around": the chain stands where the repeat has its tr
    const again2 = again[0]?.i === 'skip' ? again.slice(1) : again;
    const mirror = again2.length > 1 && again2[0].i === 'st' && (again2[0].n ?? 1) === 1 && again2.slice(1).map(shape).join() === rest.slice(0, at).filter((x) => x.i !== 'note').map(shape).join() ? again2[0].st : undefined;
    if (mirror && !extra && n >= 2 && !heard?.no) {
      const p = this.c.pick({
        key: `chain:${mirror}:${n}:first`, kind: 'chain', at: it.at, sure: true, prefer: 0, why: `the repeat that follows has a ${mirror} where the chain stands`,
        ask: `Does the chain of ${n} at the start count as a ${mirror}?`, options: [{ id: 'counts', label: `Yes, it stands for the first ${mirror}` }, { id: 'no', label: 'No, it is only the way up' }],
      });
      return p === 'counts' ? counts(mirror, 0) : no();
    }
    if (n > t && !extra) {
      // more chain than the stitch is high: a loop ("ch 5, sk 2, sc in next") or a tall start
      // (worked into the ring beside tall stitches it is one of them, never a loop hanging in the air)
      const loop = !(this.c.below.ring && type !== 'sc');
      const p = this.c.pick({
        key: `chain:${word}:${n}`, kind: 'chain', at: it.at, sure: type === 'sc', prefer: type === 'sc' ? (has(rest, (x) => x.i === 'ch') ? 2 : 1) : rest[0]?.i === 'skip' ? 1 : 0, why: type === 'sc' ? `a ${word} needs only 1 chain, so this one is a loop` : `a chain at the start usually stands for the first ${word}`,
        ask: `What is the chain of ${n} at the start?`,
        options: [{ id: 'counts', label: `The first ${word}` }, ...(type === 'sc' ? [] : [{ id: 'extra', label: `The first ${word} and a chain of ${n - t}` }]), { id: 'no', label: 'Only the way up; it does not count' }, ...(loop ? [{ id: 'loop', label: 'A chain loop like the others in the round' }] : [])],
      });
      if (p === 'counts') return counts(word!, 0);
      if (p === 'extra') return counts(word!, n - t);
      if (p === 'loop') { this.s.made++; return `ch ${n} (loop)`; }
      return no();
    }
    if (extra) return counts(ord !== undefined && ord !== t ? this.wordOfHeight(ord) ?? word! : word!, extra);
    // "ch 3, dc2tog in same sp, *dc3tog in next sp": the chain is the first leg
    const t0 = rest.find((x) => x.i !== 'note');
    if (t0?.i === 'tog' && t0.st === word && n >= t) { let more = false; walkItems(rest, (x) => { if (x !== t0 && x.i === 'tog' && x.st === t0.st && x.legs === t0.legs + 1) more = true; }); if (more) { this.s.made++; return `ch ${n} (counts as leg)`; } }
    // a chain as high as another stitch of the round stands for that one: "ch 3, (tr, picot, tr, dc) in same st"
    if (n < t) { let w: string | undefined; walkItems(rest, (x) => { if (!w && x.i === 'st' && x.st !== 'slst') { const u = usType(x.st, terms); if (u && tchHeight(u) === n) w = x.st; } }); if (w) stands = w; }
    const high = stands === word ? n >= t : true;
    const usual = said && !lone ? !said.no : high && type !== 'hdc' && !lone;
    const p = this.c.pick({
      key: lone ? `chain:${lone}:${n}` : `chain:${stands}:${n}`, kind: 'chain', at: it.at, sure: !!said && !lone, prefer: usual ? 0 : 1,
      why: said && !lone ? 'the pattern says so of another round' : lone ? `the ${lone} after it goes into the same stitch, so the chain is only the way up` : usual ? `a chain of ${n} usually stands for the first ${stands}` : `a chain of ${n} before a ${word} usually does not count`,
      ask: lone ? `Does the chain of ${n} before the first ${lone} count as a stitch?` : `Does the chain of ${n} at the start of a round count as a ${stands}?`,
      options: [{ id: 'counts', label: `Yes, it stands for the first ${stands}` }, { id: 'no', label: 'No, it is only the way up' }],
    });
    // one round may do it the other way: only its own count can tell
    let r = p;
    if (this.c.want?.stitches !== undefined || (!this.c.row && rest.some((x) => x.i === 'rep' && (x.times.n === undefined || x.times.n + (x.times.more || x.times.open ? 1 : 0) >= 3)))) {
      const here = this.c.pick({
        key: `here:${it.at.line}:${it.at.start}`, kind: 'chain', at: it.at, sure: true, prefer: 0, why: 'as in the other rounds',
        ask: `Does the chain of ${n} mean the same here as in the other rounds?`, options: [{ id: 'same', label: 'Yes' }, { id: 'other', label: p === 'counts' ? 'No, here it does not count as a stitch' : 'No, here it counts as a stitch' }],
      });
      if (here === 'other') r = p === 'counts' ? 'no' : 'counts';
    }
    // "join to the top of the ch-3" is said of a chain that counts, "join to the first dc" of one that does not
    const j = this.joinsTo(rest);
    if (j === 'tch' && r === 'no') this.doubt += 2;
    if (j === 'first' && r === 'counts') this.doubt += 2;
    return r === 'counts' ? counts(stands!, 0) : no();
  }

  /** the cluster, popcorn or puff that follows a starting chain in the same stitch */
  private loneFirst(rest: Item[]): string | undefined {
    let x = rest.find((y) => y.i !== 'note');
    if (x?.i === 'rep' && this.c.below.ring) x = x.items.find((y) => y.i !== 'note');
    if (!x || (x.i !== 'special' && x.i !== 'tog')) return undefined;
    if (x.where && x.where.p !== 'same' && x.where.p !== 'first' && x.where.p !== 'ring') return undefined;
    if (x.i === 'tog') return x.where ? 'cluster' : undefined;
    if (!['cl', 'pc', 'puff', 'bobble'].includes(x.name) && !this.c.defs.get(x.name)?.single) return undefined;
    return ({ cl: 'cluster', pc: 'popcorn', puff: 'puff', bobble: 'bobble' } as Record<string, string>)[x.name] ?? 'cluster';
  }

  private tch(word: string): number { return tchHeight(usType(word, this.c.terms) ?? 'dc'); }
  private wordOfHeight(h: number): string | undefined { for (const t of ['sc', 'hdc', 'dc', 'tr', 'dtr'] as StitchType[]) if (tchHeight(t) === h) return nameOf(t, this.c.terms); return undefined; }
  private chainFollows(rest: Item[], m: number): boolean { return has(rest, (x) => x.i === 'ch' && x.n === m) && this.meshLike(rest, m); }
  /** the round is made of stitches with chains of `m` between them */
  private meshLike(rest: Item[], m: number): boolean { let n = 0, same = 0; walkItems(rest, (x) => { if (x.i === 'ch') { n++; if (x.n === m) same++; } }); return n > 0 && same > 0; }
  private joinOrd(rest: Item[]): number | undefined { let o: number | undefined; for (const x of rest) if (x.i === 'join' && x.where?.p === 'tch' && x.where.ord) o = x.where.ord; return o; }
  private joinsTo(rest: Item[]): 'tch' | 'first' | undefined { let o: 'tch' | 'first' | undefined; for (const x of rest) if (x.i === 'join' && x.where) { if (x.where.p === 'tch') o = 'tch'; else if (x.where.p === 'first' && x.where.unit.u === 'st' && x.where.unit.name) o = 'first'; } return o; }

  /** The stitch a counting chain stands on is used up. */
  private base(): void {
    if (this.s.used) { if (this.s.same === 'st') this.s.travelled = false; return; }
    if (this.c.below.joined) { this.onHook(); return; }
    // (the first place is a space: the chain leaves it to the stitches that go into it)
    if (this.list[0]?.k === 'sp') { this.s.used = true; return; }
    if (this.list.length) { this.s.at++; this.s.used = true; this.s.same = this.list[0].k === 'ch' ? 'ch' : 'st'; }
  }

  // --- skipping, joining -----------------------------------------------------------------------

  private skip(it: ItemOf<'skip'>): string[] {
    this.here = it.at;
    const s = this.s;
    if (it.first && !s.used && this.c.below.joined) return []; // the stitch the hook is on; the next one is the next one
    if (it.first && s.chainBase && it.n === 1) return []; // the chain stands on it
    // "skip the first chain, then sc in every chain"
    if (it.first && it.unit.u === 'ch' && !s.used && s.run === 0 && this.list.length > it.n + 1 && this.list.every((x) => x.k === 'ch')) { this.fromHook = it.n + 1; return []; }
    const e = this.entry();
    let k: 'st' | 'sp' | 'ch' = it.unit.u === 'sp' ? 'sp' : it.unit.u === 'ch' ? 'ch' : it.unit.u === 'corner' ? 'sp' : it.unit.u === 'st' ? 'st' : this.implied();
    if (s.local > 0 && k !== 'sp') { s.local -= it.n; return [`${this.sk()} next ${it.n === 1 ? '' : `${it.n} `}ch`]; }
    if (this.list[s.at]?.k === 'ch') k = 'ch';
    if (k === 'ch' && e?.k !== 'ch') {
      // "sk 1 ch" where the round below has a ch-1 space there
      if (e?.k === 'sp' && e.len === it.n) { this.take('sp', undefined, e.len); return [`${this.sk()} next ch-${e.len} sp`]; }
      k = 'st';
    }
    if (k === 'sp') {
      const len = it.unit.u === 'sp' ? it.unit.len : undefined;
      const names: string[] = [];
      for (let i = 0; i < it.n; i++) { const g = this.take('sp', undefined, len) as { len: number }; names.push(`${this.sk()} next ch-${g.len} sp`); }
      return names;
    }
    if (this.left(k) < it.n) throw new Out('there are not that many stitches left to skip');
    for (let i = 0; i < it.n; i++) this.take(k);
    if (k === 'ch') return [`${this.sk()} next ${it.n === 1 ? '' : `${it.n} `}ch`];
    return [`${this.sk()} next ${it.n === 1 ? 'st' : `${it.n} sts`}`];
  }
  private sk(): string { return this.c.terms === 'UK' ? 'miss' : 'sk'; }
  private ss(): string { return stitchWord('slst', this.c.terms); }

  private join(it: ItemOf<'join'>, rest: Item[], top: boolean): string[] {
    const s = this.s;
    const last = top && this.isLast(rest);
    // "ch 4, join": the ring to work into
    if (s.made === 0 && s.run > 0 && !this.c.below.list.length && !this.c.below.ring) {
      if (this.c.below.tube) return [`${this.ss()} in first ch`];
      this.c.below.ring = true; s.run = 0; s.same = 'ring';
      return ['join to form ring'];
    }
    if ((it.sure || last) && (s.made > 0 || last)) {
      const w = it.where;
      if (w && w.p === 'first' && w.unit.u === 'sp') return [`join with ${this.ss()} in first ${w.unit.len ? `ch-${w.unit.len} ` : 'ch-'}sp`.replace('ch-sp', 'sp')];
      if (w && w.p === 'next' && w.unit.u === 'sp') { return this.place(this.ss(), undefined, w, undefined, rest, top); }
      if (w && w.p === 'same' && !it.sure && s.made > 0 && this.meantHere()) return this.place(this.ss(), undefined, w, undefined, rest, top);
      if (s.made === 0 && !w) return [];
      if (this.petals()) return this.closePetals();
      return ['join'];
    }
    if (!it.where) {
      if (it.sure) return ['join'];
      return this.place(this.ss(), undefined, { p: 'next', n: 1, unit: { u: 'any' } }, undefined, rest, top);
    }
    return this.place(this.ss(), undefined, it.where, undefined, rest, top);
  }

  /** "sl st in same st" at the very end belongs to the petal, not to the round. */
  private meantHere(): boolean { return this.s.same === 'st' || this.s.same === 'sp'; }
  private petals(): boolean { return false; }
  private closePetals(): string[] { return ['join']; }

  // --- places ----------------------------------------------------------------------------------

  /** `name` worked somewhere. `n`: the number said before it. */
  private place(name: string, n: number | undefined, w: Where | undefined, loop: Loop | undefined, rest: Item[], top: boolean): string[] {
    const s = this.s;
    const lp = loop ?? s.loops;
    const inLoop = lp ? `in ${lp} of` : 'in';
    const slip = name === 'sl st' || name === 'ss';
    const made = (k: number) => { if (!slip) s.made += k; else if (!s.made) { s.travel++; } };
    const c = n && n > 1 ? `${n} ` : '';
    const ringy = this.c.below.ring && !this.list.length;
    if (!w) {
      if (s.inside > 0) { made(n ?? 1); return [`${c}${name}`]; }
      if (ringy && s.local === 0) { made(n ?? 1); return [`${c}${name} in ring`]; }
      const k = this.implied();
      if (k === 'st' && !lp && s.local === 0) {
        const m = n ?? 1;
        // the short way of amigurumi: "2 sc"
        const from = this.snap(); const lst = this.list;
        try { for (let i = 0; i < m; i++) this.take('st'); } catch (e) { if (!(e instanceof Out)) throw e; this.s = from; this.list = lst; return this.nextN(name, 1, m, { u: 'st' }, lp, slip); }
        made(m);
        return slip ? [`${name} in next ${m === 1 ? 'st' : `${m} sts`}`] : [`${c}${name}`];
      }
      return this.nextN(name, 1, n ?? 1, { u: k === 'st' ? 'st' : k === 'ch' ? 'ch' : 'sp' }, lp, slip);
    }
    if ('ref' in w && w.ref !== undefined && this.refNeeded(w.ref)) return this.earlier(name, n, w, lp, made);
    switch (w.p) {
      case 'ring': made(n ?? 1); s.same = 'ring'; { const t = `${c}${name} in ring`;
        // "Rnd 1: 12 dc in ring" and nothing before it
        if (!w.make && !this.madeRing() && !this.c.below.ring && !this.c.below.list.length && s.made === (n ?? 1) && s.run === 0) { this.remarks.push('The pattern does not say how the ring is made; a magic ring is taken.'); this.c.below.ring = true; return ['mr', t]; } return w.make && !this.madeRing() ? ['mr', t] : [t]; }
      case 'hook': return this.hook(name, n, w.n, made);
      case 'same': {
        // "2 sc in same ch as first st" at the end: the chain, or the stitch, the round began in
        if (w.first && !ringy && s.made > 0 && s.inside === 0) {
          const ends = this.list.slice(s.at);
          if (this.side && ends.length === 1 && ends[0].k === 'ch') return this.nextN(name, n ?? 1, 1, { u: 'ch' }, lp, slip);
          if (!this.side && this.c.below.joined && !s.hookLeft && !ends.some((x) => x.k === 'st')) return this.backTo(name, n, 'first st', lp, made);
        }
        if (ringy) { made(n ?? 1); return [`${c}${name} in ring`]; }
        if (!s.used) {
          if (this.c.below.joined) { this.onHook(); made(n ?? 1); return [`${c}${name} ${inLoop} same st`]; }
          return this.nextN(name, n ?? 1, 1, { u: 'any' }, lp, slip);
        }
        made(n ?? 1);
        if (s.same === 'st' && !slip) s.travelled = false; // the stitch slipped into is worked now
        return [`${c}${name} ${inLoop} same ${s.same === 'sp' ? 'sp' : s.same === 'ch' ? 'ch' : 'st'}`];
      }
      case 'first': {
        // "sc in the first st, 2 sc in the next st. Repeat 6 times."
        if (this.depth > 0 && s.used && w.unit.u !== 'sp' && w.unit.u !== 'corner') return this.nextN(name, n ?? 1, w.n, w.unit, lp, slip);
        if (w.unit.u === 'sp' || w.unit.u === 'corner') { if (s.spaces === 0) return this.nextN(name, n ?? 1, w.n, w.unit, lp, slip); return this.backTo(name, n, `first ${w.unit.u === 'sp' && w.unit.len ? `ch-${w.unit.len} ` : 'ch-'}sp`.replace('ch-sp', 'sp'), lp, made); }
        if (!s.used) {
          if (this.c.below.joined) {
            this.onHook(); made((n ?? 1));
            const one = [`${c}${name} ${inLoop} same st`];
            return w.n > 1 ? [...one, ...this.nextN(name, n ?? 1, w.n - 1, w.unit, lp, slip)] : one;
          }
          return this.nextN(name, n ?? 1, w.n, w.unit, lp, slip);
        }
        // the chain at the start stands on it: "ch 3, dc in first st"
        if (s.chainBase && s.made === 1) { made(n ?? 1); const one = [`${c}${name} ${inLoop} same st`]; return w.n > 1 ? [...one, ...this.nextN(name, n ?? 1, w.n - 1, w.unit, lp, slip)] : one; }
        return this.backTo(name, n, 'first st', lp, made);
      }
      case 'next': return this.nextN(name, n ?? 1, w.n, w.unit, lp, slip, n !== undefined && !w.each && w.n > 1 ? n : undefined, w);
      case 'last': case 'tch': {
        const m = w.p === 'last' ? w.n : 1;
        const k = w.p === 'last' && w.unit.u === 'sp' ? 'sp' : this.list[this.end - 1]?.k === 'ch' || this.s.local > 0 ? 'ch' : 'st';
        if (s.local > 0) { const out: string[] = []; if (s.local > m) { out.push(`${this.sk()} next ${s.local - m === 1 ? '' : `${s.local - m} `}ch`); this.doubt += 3; s.local = m; } return [...out, ...this.nextN(name, n ?? 1, m, { u: 'ch' }, lp, slip)]; }
        if (w.p === 'tch') {
          if (!this.c.row && !this.c.below.row) { return this.backTo(name, n, 'first st', lp, made); }
          const t = this.list[this.end - 1];
          if (!(t && t.k === 'st' && t.tch)) { this.doubt += 6; if (this.left('st') === 0) { return []; } }
        }
        // whatever stands before the last ones is passed over
        const idx: number[] = [];
        for (let i = this.s.at; i < this.end; i++) if (this.list[i].k === k) idx.push(i);
        if (idx.length < m) { const w2 = this.wrapAround(name, n, m - idx.length, lp, made, rest); if (w2) return idx.length ? [...this.nextN(name, n ?? 1, idx.length, { u: k === 'sp' ? 'sp' : k === 'ch' ? 'ch' : 'st' }, lp, slip), ...w2] : w2; throw new Out('the last stitches are already used'); }
        const out: string[] = [];
        const over = idx.length - m;
        if (over > 0) { this.doubt += w.p === 'tch' ? 0.4 * over : 2 + 0.5 * over; if (w.p === 'last') this.passed.push(`${over} ${k === 'ch' ? (over === 1 ? 'chain' : 'chains') : over === 1 ? 'stitch' : 'stitches'} before the last ${m === 1 ? 'one' : m} ${over === 1 ? 'is' : 'are'} passed over; the pattern does not say so.`); if (k !== 'sp') { for (let i = 0; i < over; i++) this.take(k); out.push(`${this.sk()} next ${k === 'ch' ? (over === 1 ? 'ch' : `${over} ch`) : over === 1 ? 'st' : `${over} sts`}`); } }
        return [...out, ...this.nextN(name, n ?? 1, m, { u: k }, lp, slip)];
      }
      case 'each': return this.each(name, n, w.unit, w.ext, lp, slip, rest, top, made);
      case 'between': return this.between(name, n, w, made);
      case 'made': made(n ?? 1); return [`${c}${name} in last st`];
    }
  }

  private madeRing(): boolean { return has(this.all, (x) => x.i === 'mr' || x.i === 'close') || (this.c.below.ring && this.c.below.label !== ''); }

  private refNeeded(ref: number): boolean { const m = /(\d+)$/.exec(this.c.below.label); return !!m && parseInt(m[1], 10) !== ref; }
  private earlier(name: string, n: number | undefined, w: Extract<Where, { p: 'next' | 'each' }>, lp: Loop | undefined, made: (k: number) => void): string[] {
    const kind = this.c.below.label.replace(/\s*\d+$/, '');
    const c = n && n > 1 ? `${n} ` : '';
    made(n ?? 1); this.s.used = true; this.s.same = w.unit.u === 'sp' ? 'sp' : 'st';
    const u = w.unit.u === 'sp' || w.unit.u === 'corner' ? `${w.unit.u === 'sp' && w.unit.len ? `ch-${w.unit.len} ` : ''}sp` : w.unit.u === 'st' && w.unit.name ? stitchWord(w.unit.name, this.c.terms) : 'st';
    const loop = lp ? `in ${lp} of` : 'in';
    if (w.p === 'each') return [`${c}${name} ${loop} each ${u} of ${kind} ${w.ref} around`];
    return [`${c}${name} ${loop} next ${w.n > 1 ? `${w.n} ${u}s` : u} of ${kind} ${w.ref}`];
  }

  /** Back at the start of the round: "1 tr into the first sp" at its end. */
  private backTo(name: string, n: number | undefined, what: string, lp: Loop | undefined, made: (k: number) => void): string[] {
    made(n ?? 1);
    this.s.same = /sp$/.test(what) ? 'sp' : 'st';
    return [`${n && n > 1 ? `${n} ` : ''}${name} ${lp ? `in ${lp} of` : 'in'} ${what} of ${this.c.below.label}`];
  }

  /** The stitches the round slipped over at its start, worked at its end. */
  private wrapAround(name: string, n: number | undefined, need: number, lp: Loop | undefined, made: (k: number) => void, rest: Item[]): string[] | undefined {
    void rest;
    if (need !== 1 || !this.s.travelled || this.s.wrapped) return undefined;
    this.s.wrapped = true; made(n ?? 1);
    return [`${n && n > 1 ? `${n} ` : ''}${name} ${lp ? `in ${lp} of` : 'in'} same st as first ${this.ss()}`];
  }

  /** `per` stitches into each of the next `count` places. `said`: the number as written, when it may be a total. */
  private nextN(name: string, per: number, count: number, unit: Unit, lp: Loop | undefined, slip: boolean, said?: number, w?: Extract<Where, { p: 'next' }>): string[] {
    const s = this.s;
    const made = (k: number) => { if (!slip) s.made += k; };
    // "sl st to the corner space. 3 dc in the corner space": the same one
    if (w?.bare && count === 1 && s.at0sp && s.same === 'sp' && (unit.u === 'sp' || unit.u === 'corner') && !slip) { made(per); return [`${per > 1 ? `${per} ` : ''}${name} ${lp ? `in ${lp} of` : 'in'} same sp`]; }
    // at the end of a spiral the next stitch is the first one of the round itself
    if (slip && s.made > 0 && !this.c.below.joined && !this.c.row && unit.u !== 'sp' && unit.u !== 'corner' && s.local === 0 && this.left('st') === 0 && this.list.length > 0 && s.inside === 0 && this.depth === 0) { if (count > 1) this.remarks.push(`The ${count} slip stitches at the end are written as one, into the first stitch of the round.`); return ['join']; }
    if (said !== undefined && count > 1) {
      if (said === count) per = 1;
      else if (said > count && said % count === 0) {
        const p = this.c.pick({
          key: `each:${w ? this.hereKey() : ''}`, kind: 'each', at: this.here, sure: false, prefer: 0, why: 'that is how it is mostly meant',
          ask: `${said} stitches into ${count} places: how many go into each?`,
          options: [{ id: 'each', label: `${said} into each of the ${count}, ${said * count} in all` }, { id: 'share', label: `${said / count} into each, ${said} in all` }],
        });
        per = p === 'share' ? said / count : said;
      } else if (said < count && said > 1) per = said;
    }
    const c = per > 1 ? `${per} ` : '';
    const loop = lp ? `in ${lp} of` : 'in';
    if (w?.ord !== undefined) {
      const at = this.list.slice(0, s.at).filter((x) => x.k === (unit.u === 'sp' ? 'sp' : 'st')).length + (this.c.below.joined && !s.hookLeft ? 1 : 0) + (this.c.below.joined && s.hookLeft && this.depth === 0 && s.made === 0 ? 1 : 0);
      if (this.depth === 0 && w.ord !== at + 1) { this.doubt += 3; this.passed.push(`The pattern counts to stitch ${w.ord} here; that is not the next one.`); }
    }
    let k: 'st' | 'sp' | 'ch' = unit.u === 'sp' || unit.u === 'corner' ? 'sp' : unit.u === 'ch' ? 'ch' : unit.u === 'st' ? 'st' : unit.u === 'any' ? this.implied() : 'st';
    if (unit.u === 'row') { made(per * count); s.used = true; return [`${c}${name} in ${per > 1 && count > 1 ? 'each of ' : ''}next ${count > 1 ? `${count} row ends` : 'row end'}`]; }
    if (unit.u === 'special') return this.inSpecial(name, per, count, unit, lp, slip);
    // "ch 1, sc in next st": strictly the stitch after the join; some mean the join stitch itself
    if (!s.used && this.depth === 0 && this.c.below.joined && s.made === 0 && !s.chainBase && !slip && k === 'st' && s.inside === 0 && w && w.ord === undefined && !w.bare && s.run > 0 && this.c.want?.stitches !== undefined) {
      const p = this.c.pick({
        key: `hook:${this.hereKey()}`, kind: 'start', at: this.here, sure: true, prefer: 0, why: 'the next stitch is the one after the join',
        ask: 'Where does the first stitch go?', options: [{ id: 'next', label: 'Into the stitch after the join' }, { id: 'same', label: 'Into the stitch the round was joined to' }],
      });
      if (p === 'same') { this.onHook(); made(per); const one = `${c}${name} ${loop} same st`; return count > 1 ? [one, ...this.nextN(name, per, count - 1, unit, lp, slip)] : [one]; }
    }
    if (this.fromHook !== undefined && k !== 'sp') {
      const ord = this.fromHook; this.fromHook = undefined;
      const one = this.hook(name, per > 1 ? per : undefined, ord, made);
      return count > 1 ? [...one, ...this.nextN(name, per, count - 1, { u: 'ch' }, lp, slip)] : one;
    }
    // along a chain made in this round
    if (s.local > 0 && k !== 'sp') {
      if (count > s.local) { if (unit.u === 'ch') throw new Out('the chain is not that long'); } else {
        s.local -= count; made(per * count); s.same = 'ch';
        if (s.local === 0 && s.spine > 0) { s.local = s.spine; s.spine = 0; }
        return [`${c}${name} ${loop} ${per > 1 && count > 1 ? 'each of ' : ''}next ${count === 1 ? 'ch' : `${count} ch`}`];
      }
    }
    if (this.list[s.at]?.k === 'ch' && k === 'st') k = 'ch';
    if (k === 'ch' && this.list.length && this.list[s.at]?.k !== 'ch') {
      // a chain of a space: worked into the chain itself
      const e = this.entry();
      const one = this.list.findIndex((x, i) => i >= s.at && x.k === 'sp');
      if (one >= 0 && (e?.k === 'sp' || !this.list.some((x) => x.k === 'st' && false))) {
        const sp = this.list[one] as { len: number };
        if (sp.len === 1 && !slip) { this.take('sp', undefined, 1); made(per); return [`${c}${name} ${loop} next ch-1 sp`]; }
        if (count > sp.len) throw new Out('the loop has fewer chains');
        s.at = one + 1; this.leaveHook(); s.same = 'sp'; s.sameLen = sp.len; made(per * count);
        return [`${c}${name} ${loop} next ${count === 1 ? 'ch' : `${count} ch`}`];
      }
      k = 'st';
    }
    if (unit.u === 'corner') return this.corner(name, per, lp, made);
    if (k === 'sp') {
      if (unit.u === 'sp' && (unit.mid || unit.nth)) {
        const e = this.list.slice(s.at).find((x) => x.k === 'sp' && (unit.len === undefined || x.len === unit.len)) as { len: number } | undefined;
        if (!e) throw new Out('there is no chain space left');
        const which = unit.nth ?? Math.ceil((e.len + (e.len % 2 ? 1 : 0)) / 2);
        this.take('sp', undefined, unit.len);
        if (slip && unit.mid) { return Array.from({ length: Math.ceil(e.len / 2) }, () => `${name} in next ch`); }
        made(per); s.same = 'ch';
        return [`${c}${name} ${loop} ${nth(which)} ch of next ch-${e.len} sp`];
      }
      const out: string[] = [];
      let len = unit.u === 'sp' ? unit.len : undefined;
      if (len !== undefined && !this.list.slice(s.at).some((x) => x.k === 'sp' && x.len === len)) {
        const other = this.list.slice(s.at).find((x) => x.k === 'sp') as { len: number } | undefined;
        if (!other || this.settled) throw new Out(`there is no ch-${len} space left in the round below`);
        this.doubt += 3; this.remarks.push(`The pattern says ch-${len} space here; the round below has ch-${other.len} spaces.`); len = undefined;
      }
      if (this.far && slip && count === 1) {
        // over every stitch on the way to it
        const to = this.list.findIndex((x, i) => i >= s.at && x.k === 'sp' && (len === undefined || x.len === len));
        const over = this.list.slice(s.at, to).filter((x) => x.k === 'st').length;
        if (over > 0) { for (let i = 0; i < over; i++) this.take('st'); out.push(`${name} in next ${over === 1 ? 'st' : `${over} sts`}`); }
      }
      const lens: number[] = [];
      for (let i = 0; i < count; i++) lens.push((this.take('sp', undefined, len) as { len: number }).len);
      for (let i = 0; i < lens.length;) { let j = i; while (j + 1 < lens.length && lens[j + 1] === lens[i]) j++; const m = j - i + 1; out.push(`${c}${name} ${loop} ${per > 1 && m > 1 ? 'each of ' : ''}next ${m > 1 ? `${m} ` : ''}ch-${lens[i]} ${plural(m, 'sp')}`); i = j + 1; }
      made(per * count);
      return out;
    }
    // stitches; a named one ("next dc") is looked for when the next stitch is another
    const type = unit.u === 'st' && unit.name && k === 'st' ? usType(unit.name, this.c.terms) : undefined;
    if (type && count === 1) {
      const nx = this.list.slice(s.at).find((x) => x.k === 'st') as Extract<Target, { k: 'st' }> | undefined;
      const ahead = this.list.slice(s.at).filter((x) => x.k === 'st').findIndex((x) => (x as { type: StitchType }).type === type);
      if (nx && nx.type !== type && ahead > 0) {
        this.take('st', type); made(per);
        return [`${c}${name} ${loop} next ${stitchWord(unit.u === 'st' ? unit.name! : 'st', this.c.terms)}`];
      }
      if (nx && nx.type !== type) this.doubt += 0.5;
    }
    const have = this.left(k);
    if (have < count) {
      const w2 = this.wrapAround(name, per, count - have, lp, made, []);
      // "…, sl st in next 2 sts" at the end of a round of petals: the last one is the stitch the round began in
      if (!w2 && slip && k === 'st' && per === 1 && count - have === 1 && this.c.below.joined && !s.hookLeft && !s.slid && s.made > 0 && !s.wrapped) {
        s.wrapped = true;
        return have > 0 ? [...this.nextN(name, per, have, unit, lp, slip), this.homeAgain()] : [this.homeAgain()];
      }
      if (!w2) throw new Out(k === 'ch' ? 'the chain is too short' : 'the round below has no stitches left');
      return have > 0 ? [...this.nextN(name, per, have, unit, lp, slip), ...w2] : w2;
    }
    const wasUnused = !s.used;
    for (let i = 0; i < count; i++) this.take(k);
    made(per * count);
    if (slip && s.made === 0 && wasUnused && this.c.below.joined) { s.travelled = true; s.slid = true; }
    return [`${c}${name} ${loop} ${per > 1 && count > 1 ? 'each of ' : ''}next ${count === 1 ? (k === 'ch' ? 'ch' : 'st') : `${count} ${k === 'ch' ? 'ch' : 'sts'}`}`];
  }

  /** "slip stitch across to …" */
  private far = false;
  private here: Span = { line: 1, start: 0, end: 0 };
  private hereKey(): string { return `${this.here.line}:${this.here.start}`; }

  private corner(name: string, per: number, lp: Loop | undefined, made: (k: number) => void): string[] {
    const cs = this.corners();
    const next = cs.find((i) => i >= this.s.at);
    if (this.c.below.border) {
      if (next === undefined) throw new Out('there is no corner left on the piece');
      if (next > this.s.at) this.doubt += 6;
      this.s.at = next + 1; made(per); this.s.used = true; this.s.same = 'st';
      return [`${per > 1 ? `${per} ` : ''}${name} in corner`];
    }
    const loop = lp ? `in ${lp} of` : 'in';
    if (next === undefined) throw new Out('there is no corner left in the round below');
    const e = this.list[next];
    if (e.k === 'sp' && this.far) {
      const on = this.list.slice(this.s.at, next).filter((x) => x.k === 'st').length;
      if (on > 0) { for (let i = 0; i < on; i++) this.take('st'); this.take('sp', undefined, e.len); made(per); return [`${name} in next ${on === 1 ? 'st' : `${on} sts`}`, `${name} ${loop} next ch-${e.len} sp`]; }
    }
    if (e.k === 'sp') { this.take('sp', undefined, e.len); made(per); return [`${per > 1 ? `${per} ` : ''}${name} ${loop} next ch-${e.len} sp`]; }
    const over = this.list.slice(this.s.at, next).filter((x) => x.k === 'st').length;
    const out: string[] = [];
    if (over > 0) { this.doubt += 2; for (let i = 0; i < over; i++) this.take('st'); out.push(`${this.sk()} next ${over === 1 ? 'st' : `${over} sts`}`); }
    this.take('st'); made(per);
    return [...out, `${per > 1 ? `${per} ` : ''}${name} ${loop} next st`];
  }

  /** "in each st around", with whatever follows it in the round left free. */
  private each(name: string, n: number | undefined, unit: Unit, ext: Extent, lp: Loop | undefined, slip: boolean, rest: Item[], top: boolean, made: (k: number) => void): string[] {
    const s = this.s;
    if (this.fromHook !== undefined) {
      const ord = this.fromHook; this.fromHook = undefined;
      return [...this.hook(name, n, ord, made), ...this.each(name, n, unit, ext, lp, slip, rest, top, made)];
    }
    const loop = lp ? `in ${lp} of` : 'in';
    const ringy = this.c.below.ring && !this.list.length;
    if (ringy && s.local === 0) { made(n ?? 1); return [`${n && n > 1 ? `${n} ` : ''}${name} in ring`]; }
    if (this.c.below.border) {
      // one side, up to the next corner; what it is made of is told by the piece, not by the wording
      if (this.list[s.at]?.corner) return [];
      const kind = this.list[s.at]?.k;
      if (!kind) return [];
      let m = s.at; while (m < this.end && !this.list[m].corner) m++;
      const w = unit.u === 'row' ? 'row' : unit.u === 'ch' ? 'ch' : 'st';
      if (w === 'row' && kind !== 'row') this.doubt += 3;
      made((n ?? 1) * (m - s.at)); s.at = m; s.used = true;
      const what = kind === 'row' ? 'row end' : kind;
      return [`${n && n > 1 ? `${n} ` : ''}${name} ${loop} each ${what} across${m < this.end ? ' to corner' : ''}`];
    }
    // "2 tr in each gap": between the stitches of a round without chain spaces
    if (unit.u === 'sp' && unit.gap && !ext.last && !this.list.some((x) => x.k === 'sp') && this.list.length > 1) {
      const out: string[] = [];
      for (let guard = 0; guard < 2000; guard++) { const from = this.snap(), lst = this.list; try { if (this.left('st') < (this.c.row ? 2 : 1)) break; out.push(this.between(name, n, { p: 'between' }, made).join(', ')); } catch (e) { if (!(e instanceof Out)) throw e; this.s = from; this.list = lst; break; } }
      if (out.length) return this.squeeze(out);
    }
    if (unit.u === 'row') { made(1); s.used = true; return [`${n && n > 1 ? `${n} ` : ''}${name} in each row end across`]; }
    const per = n ?? 1;
    const c = per > 1 ? `${per} ` : '';
    if (unit.u === 'both') return this.walk([{ unit: { u: 'st' }, items: [{ i: 'st', st: this.word(name), ...(n ? { n } : {}), at: this.here }] }, { unit: { u: 'sp', ...(unit.len ? { len: unit.len } : {}) }, items: [{ i: 'st', st: this.word(name), ...(n ? { n } : {}), at: this.here }], perCh: unit.perCh }], lp, rest);
    if (unit.u === 'special') {
      const out: string[] = [];
      for (let guard = 0; guard < 400; guard++) {
        const from = this.snap(); const lst = this.list;
        try { out.push(this.inSpecial(name, per, 1, unit, lp, slip).join(', ')); } catch (e) { if (!(e instanceof Out)) throw e; this.s = from; this.list = lst; break; }
      }
      if (!out.length) throw new Out('there is nothing of that name in the round below');
      return this.squeeze(out);
    }
    if (s.local > 0 && unit.u !== 'sp') {
      const keep = ext.last ? ext.last.n : this.need(rest, 'local');
      const m = s.local - keep; if (m < 0) throw new Out('the chain is too short');
      if (m === 0) return [];
      return this.nextN(name, per, m, { u: 'ch' }, lp, slip);
    }
    let k: 'st' | 'sp' | 'ch' = unit.u === 'sp' ? 'sp' : unit.u === 'corner' ? 'sp' : this.list[s.at]?.k === 'ch' ? 'ch' : unit.u === 'ch' && !this.list.some((x) => x.k === 'st' ) ? 'sp' : unit.u === 'any' ? this.implied() : 'st';
    if (unit.u === 'ch' && this.list[s.at]?.k !== 'ch') return this.walk([{ unit: { u: 'st' }, items: [{ i: 'st', st: this.word(name), ...(n ? { n } : {}), at: this.here }] }, { unit: { u: 'sp' }, items: [{ i: 'st', st: this.word(name), ...(n ? { n } : {}), at: this.here }], perCh: true }], lp, rest);
    if (unit.u === 'corner' && !this.list.some((x) => x.k === 'sp')) { const out: string[] = []; for (const _ of this.corners()) out.push(...this.corner(name, per, lp, made)); return this.squeeze(out); }
    // "sl st into next loop, ch 1, 5 sc in each loop around": the loop the hook is in comes first
    if (k === 'sp' && unit.u === 'sp' && !slip && s.at0sp && s.same === 'sp' && s.made === 0 && s.used) { s.at0sp = false; made(per); return [`${c}${name} ${loop} same sp`, ...this.each(name, n, unit, ext, lp, slip, rest, top, made)]; }
    // how many of them are left for this instruction?
    let have = this.left(k);
    if (!this.list.length) throw new Out('there is nothing yet to work into');
    if (ext.upto) {
      const cs = ext.upto.u === 'corner' ? this.corners() : this.list.map((x, i) => (x.k === 'sp' && (ext.upto as { len?: number }).len === undefined || (x.k === 'sp' && x.len === (ext.upto as { len?: number }).len) ? i : -1)).filter((i) => i >= 0);
      const nx = cs.find((i) => i >= s.at);
      have = this.list.slice(s.at, nx ?? this.end).filter((x) => x.k === k).length;
      if (nx === undefined && !this.isLast(rest)) throw new Out('there is no corner left');
      if (have === 0) return [];
      this.counted = true;
      return this.nextN(name, per, have, { u: k === 'sp' ? 'sp' : k }, lp, slip);
    }
    const tail = ext.last ? ext.last.n : this.need(rest, k);
    const m = have - tail;
    if (m < 0) throw new Out('the round below has too few stitches for this');
    if (m === 0) { return []; }
    if (tail === 0 && top && this.isTail(rest) && !(s.travelled && !slip && this.c.below.joined && k === 'st')) {
      const len = k === 'sp' ? (this.list.find((x, i) => i >= s.at && x.k === 'sp') as { len: number }).len : 0;
      const even = k !== 'sp' || this.list.every((x, i) => i < s.at || x.k !== 'sp' || x.len === len);
      if (k !== 'sp' || (even && s.at === 0)) {
        for (let i = 0; i < m; i++) this.take(k);
        made(per * m);
        const what = k === 'sp' ? `ch-${len} sp` : k;
        return [`${c}${name} ${loop} each ${what} ${this.c.row ? 'across' : 'around'}`];
      }
    }
    if (tail > 0 || ext.last) this.counted = true;
    const out = this.nextN(name, per, m, { u: k === 'sp' ? 'sp' : k, ...(unit.u === 'sp' && unit.len ? { len: unit.len } : {}) }, lp, slip);
    // the stitch slipped over at the start is worked at the end
    if (tail === 0 && top && k === 'st' && s.travelled && !slip && this.isTail(rest)) { const w = this.wrapAround(name, per, 1, lp, made, rest); if (w) out.push(...w); }
    return out;
  }
  private word(name: string): string { return name === 'sl st' || name === 'ss' ? 'slst' : name === 'rdc' ? 'rsc' : name; }
  private isTail(rest: Item[]): boolean { return !rest.some((x) => !['note', 'fo', 'turn', 'stay', 'color', 'lastin', 'join', 'ch'].includes(x.i)); }

  /** How many places of a kind the rest of the round uses up. */
  private need(rest: Item[], k: 'st' | 'sp' | 'ch' | 'local'): number {
    if (this.isTail(rest)) return 0;
    let n = 0;
    for (const x of rest) {
      if (x.i === 'skip') { if (x.unit.u !== 'sp' || k === 'sp') n += x.n; continue; }
      if (x.i === 'group' || x.i === 'st' || x.i === 'inc' || x.i === 'tog' || x.i === 'special' || x.i === 'join') {
        const w = x.where;
        if (x.i === 'join' && (x.sure || this.isLast(rest.slice(rest.indexOf(x) + 1)))) continue;
        if (!w) { if (x.i === 'group') n += this.need(x.items, k); else n += x.i === 'tog' ? x.legs * (x.n ?? 1) : x.i === 'inc' && x.dir === 'dec' ? 2 * (x.n ?? 1) : x.i === 'join' ? 0 : x.n ?? 1; continue; }
        if (w.p === 'last') n += (w.unit.u === 'sp') === (k === 'sp') ? w.n : 0;
        else if (w.p === 'tch') n += k === 'sp' ? 0 : 1;
        else if (w.p === 'next') n += (w.unit.u === 'sp' || w.unit.u === 'corner') === (k === 'sp') ? w.n : 0;
        else if (w.p === 'each') return n; // two walks round: the second finds nothing, and says so
        continue;
      }
      if (x.i === 'rep' && x.times.n !== undefined) { n += this.need(x.items, k) * (x.times.n + (x.times.more ? 1 : 0)); continue; }
      if (x.i === 'otherside' || x.i === 'rep') return n;
    }
    return n;
  }

  private between(name: string, n: number | undefined, w: Extract<Where, { p: 'between' }>, made: (k: number) => void): string[] {
    const c = n && n > 1 ? `${n} ` : '';
    let k = 0;
    if (w.name && /group|cluster|cl\b|shell|block|set|trebles?|fan/i.test(w.name)) {
      // the gap between two groups: where the stitch below changes
      let i = this.s.at;
      while (i + 1 < this.end && !(this.list[i].k === 'st' && this.list[i + 1].k === 'st' && (this.list[i] as { key: string }).key !== (this.list[i + 1] as { key: string }).key)) i++;
      if (i + 1 >= this.end) throw new Out('there is no gap between two groups left');
      k = i - this.s.at;
    }
    // beside the stitch the hook is on
    else if (!this.s.used && this.c.below.joined) { this.onHook(); made(n ?? 1); return [`${c}${name} between same st and next st`]; }
    for (let i = 0; i <= k; i++) this.take('st');
    made(n ?? 1);
    return [`${c}${name} between ${k === 0 ? 'next 2 sts' : `${k === 1 ? '2nd' : nth(k + 1)} and ${nth(k + 2)} sts`}`];
  }

  private hook(name: string, n: number | undefined, ord: number, made: (k: number) => void): string[] {
    const s = this.s;
    const c = n && n > 1 ? `${n} ` : '';
    // on the foundation chain
    if (s.run === 0 && this.list[0]?.k === 'ch') {
      if (this.list.length < ord) throw new Out('the chain is shorter than that');
      s.at = ord; s.used = true; s.same = 'ch';
      this.firstChain = ord - 1;
      const note = this.skipped(name, ord);
      made(n ?? 1);
      return [`${c}${name} in ${nth(ord)} ch from hook${note}`];
    }
    if (s.run < ord) throw new Out('the chain is shorter than that');
    const start = s.made === 0 && !this.c.below.list.length && !this.c.below.ring;
    if (s.local > 0) s.spine = s.local;
    s.local = s.run - ord; s.same = 'ch'; s.used = true;
    if (start) { // a chain that opens the piece in the same row
      this.list = Array.from({ length: s.run }, () => ({ k: 'ch' as const })); s.at = ord; s.local = 0; s.run = 0; this.firstChain = ord - 1;
      const note = this.skipped(name, ord);
      made(n ?? 1);
      return [`${c}${name} in ${nth(ord)} ch from hook${note}`];
    }
    s.run = 0;
    made(n ?? 1);
    return [`${c}${name} in ${nth(ord)} ch from hook`];
  }

  /** said behind the stitch: "(3 skipped chains count as a dc)" */
  private told: Counts | undefined;
  /** the chain and the skipped chains of the repeat, when the `spare` chains at the start are just as many */
  private firstHole(spare: number): { ch: number; under: number } | undefined {
    const rep = this.all.find((x) => x.i === 'rep');
    if (!rep || rep.i !== 'rep') return undefined;
    const v = rep.items.filter((x) => x.i !== 'note'), [a, b, c] = v;
    if (v.length !== 3 || a.i !== 'ch' || b.i !== 'skip' || b.unit.u === 'sp' || c.i !== 'st') return undefined;
    return a.n + b.n === spare ? { ch: a.n, under: b.n } : undefined;
  }

  /** Do the chains skipped at the start stand for a stitch? */
  private skipped(name: string, ord: number): string {
    const m = /(?:^|\()(?:\d+ )?(sc|hdc|dc|tr|htr|dtr)\b/.exec(name);
    const word = m?.[1];
    if (!word) return '';
    const type = usType(word, this.c.terms); if (!type) return '';
    const t = tchHeight(type);
    // "sc in 6th ch from hook, *ch 5, sk 3 ch, sc in next ch*": the chains passed over are the first loop
    if (type === 'sc' && ord >= 5 && !this.told && has(this.all, (x) => x.i === 'ch' && x.n >= 3)) {
      const p = this.c.pick({
        key: 'skipped:loop', kind: 'chain', at: this.here, sure: false, prefer: 0, why: `one chain is enough for the way up to a ${word}, so ${ord - 1} of them make a loop like the others in the row`,
        ask: `Do the ${ord - 1} chains skipped at the start make a loop?`,
        options: [{ id: 'loop', label: 'Yes, a chain loop like the others' }, { id: 'no', label: 'No, they are only the way up' }],
      });
      if (p !== 'loop') return '';
      this.merge = true;
      return ` (skipped ch form a ch-${ord - 1} sp)`;
    }
    if (type === 'sc' || ord - 1 < t) return '';
    const told = this.told;
    this.told = undefined;
    // a net: "dc in 6th ch from hook, *ch 1, skip 1 ch, dc in next ch*": the dc, its chain, and the chains passed over below them
    const net = told ? undefined : this.firstHole(ord - 1 - t);
    const p = told ? (told.no ? 'no' : 'counts') : this.c.pick({
      key: `skipped:${word}`, kind: 'chain', at: this.here, sure: false, prefer: 0, why: `skipped chains as high as a ${word} usually stand for the first one`,
      ask: `Do the ${ord - 1} chains skipped at the start count as a ${word}?`,
      options: [{ id: 'counts', label: net ? `Yes, they stand for the first ${word} and its chain of ${net.ch}, with ${net.under} left below` : `Yes, they stand for the first ${word}` }, { id: 'no', label: 'No, they are only the way up' }, ...(ord - 1 > t + 1 ? [{ id: 'loop', label: 'They make a loop to work into' }] : [])],
    });
    if (p === 'loop') { this.merge = true; return ` (skipped ch form a ch-${ord - 1} sp)`; }
    if (p !== 'counts') return '';
    this.merge = true;
    this.s.made++;
    // "dc in 8th ch from hook (counts as dc, ch 2 …)"
    if (net) return ` (skipped ch count as ${word}, ch ${net.ch})`;
    if (told?.ch && told.ch < ord - 1) return ` (skipped ch count as ${word}, ch ${told.ch})`;
    return ` (skipped ch count as ${word})`;
  }

  // --- stitches ---------------------------------------------------------------------------------

  private stitch(it: ItemOf<'st'>, rest: Item[], top: boolean): string[] {
    this.here = it.at;
    this.told = it.skipped;
    const name = `${it.post ?? ''}${stitchWord(it.st, this.c.terms)}`;
    if (it.post) {
      if (it.where?.p === 'each' || !it.where || it.where.p === 'next' || it.where.p === 'last') { /* the post is the place */ }
      this.s.loops = undefined;
      const got = this.place(name, it.n, it.where, undefined, rest, top);
      return got.map((g) => (g.startsWith('sk ') || g.startsWith('miss ') ? g : g.replace(/ in (?=next|same|each)/, ' around ')));
    }
    if (it.pair) {
      const p = this.c.pick({
        key: `each:${it.at.line}:${it.at.start}`, like: 'pair', kind: 'each', at: it.at, sure: false, prefer: 0, why: `“2 ${it.st}” beside a single ${it.st} mostly means two in one stitch`,
        ask: `“2 ${it.st}”: both into one stitch, or into the next two?`, options: [{ id: 'one', label: 'Both into one stitch (an increase)' }, { id: 'two', label: 'One into each of the next two' }],
      });
      if (p === 'one') return this.place(name, it.n, { p: 'next', n: 1, unit: { u: 'st' } }, it.loop, rest, top);
    }
    if (it.evenly && it.n && !it.where) {
      const have = this.left('st');
      if (have && have !== it.n) { this.remarks.push(`"evenly" leaves open where the stitches go`); this.problems.push(`${it.n} stitches spread over ${have}`); }
    }
    return this.place(name, it.n, it.where, it.loop, rest, top);
  }

  private main(rest: Item[]): string { void rest; let w: string | undefined; walkItems(this.all, (x) => { if (!w && x.i === 'st' && x.st !== 'slst') w = x.st; }); return w ?? this.c.main ?? (this.c.terms === 'UK' ? 'dc' : 'sc'); }

  private inc(it: ItemOf<'inc'>, rest: Item[], top: boolean): string[] {
    this.here = it.at;
    const single = this.c.terms === 'UK' ? 'dc' : 'sc';
    let base = it.base ?? (it.dir === 'inc' ? this.c.incBase : this.c.decBase);
    if (!base) {
      const m = this.main(rest);
      if (m !== single && usType(m, this.c.terms)) {
        const p = this.c.pick({
          key: `stitch:${it.dir}:${m}`, kind: 'stitch', at: it.at, sure: false, prefer: 1, why: `the round is worked in ${m}`,
          ask: `What is ${it.dir === 'inc' ? 'an increase' : 'a decrease'} here?`,
          options: it.dir === 'inc' ? [{ id: single, label: `2 ${single} in one stitch` }, { id: m, label: `2 ${m} in one stitch` }] : [{ id: single, label: `2 stitches together with ${single}` }, { id: m, label: `2 stitches together with ${m}` }],
        });
        base = p;
      } else base = single;
    }
    const s = this.s;
    if (it.evenly || (it.where?.p === 'each' && it.n && it.n > 1 && it.evenly !== undefined)) return this.evenly(it, base);
    if (it.dir === 'dec') return this.tog({ i: 'tog', st: base, legs: 2, at: it.at, ...(it.n ? { n: it.n } : {}), ...(it.where ? { where: it.where } : {}), ...(it.loop ? { loop: it.loop } : {}) }, rest, base === single ? 'dec' : undefined);
    const w = it.where;
    const word = base === single ? 'inc' : `${base} inc`;
    const lp = it.loop ?? s.loops;
    if (lp || (w && w.p !== 'each' && !(w.p === 'next' && w.unit.u !== 'sp')) || s.local > 0 || this.implied() !== 'st' || (w?.p === 'each' && (w.ext.last || w.ext.upto || this.need(rest, 'st') > 0))) {
      // spelled out: 2 sc in one stitch
      if (!w) { return it.n && it.n > 1 ? this.nextN(base, 2, it.n, { u: 'any' }, lp, false) : this.nextN(base, 2, 1, { u: 'any' }, lp, false); }
      return this.place(base, 2, w.p === 'next' ? { ...w, each: true } : w, it.loop, rest, top);
    }
    if (w?.p === 'each') { const m = this.left('st'); if (!m) throw new Out('the round below has no stitches left'); for (let i = 0; i < m; i++) this.take('st'); s.made += 2 * m; return [m === 1 ? word : base === single ? `inc x${m}` : `2 ${base} in each st ${this.c.row ? 'across' : 'around'}`]; }
    const n = (it.n ?? 1) * (w?.p === 'next' ? w.n : 1);
    if (it.n && w?.p === 'next' && w.n > 1 && it.n !== w.n) this.doubt += 1;
    const m = it.n && w?.p === 'next' && it.n === w.n ? w.n : n;
    if (this.left('st') < m) throw new Out('the round below has no stitches left');
    for (let i = 0; i < m; i++) this.take('st');
    s.made += 2 * m;
    return [m === 1 ? word : base === single ? `${m} inc` : `2 ${base} in each of next ${m} sts`];
  }

  private tog(it: ItemOf<'tog'>, rest: Item[], short?: string): string[] {
    this.here = it.at;
    const s = this.s;
    const name = `${stitchWord(it.st, this.c.terms)}${it.legs}tog`;
    const lp = it.loop ?? s.loops;
    const w = it.where;
    const loop = lp ? ` in ${lp} of next ${it.legs} sts` : '';
    const one = (): string => {
      if (s.inside > 0) { s.made++; return name; }
      if (this.c.below.ring && !this.list.length) { s.made++; return `${name} in ring`; }
      const k = this.implied() === 'ch' ? 'ch' : 'st';
      if (s.local > 0) { if (s.local < it.legs) throw new Out('the chain is too short'); s.local -= it.legs; } else { if (this.left(k) < it.legs) throw new Out('too few stitches left for a decrease'); for (let i = 0; i < it.legs; i++) this.take(k); }
      s.made++;
      return k === 'ch' ? `${name} in next ${it.legs} ch` : loop ? `${name}${loop}` : short ?? name;
    };
    if (w && !(w.p === 'next' && (w.unit.u === 'any' || w.unit.u === 'st' || w.unit.u === 'ch')) && w.p !== 'each' && !(w.p === 'last')) return this.place(name, it.n, w, it.loop, rest, false);
    let times = it.n ?? 1;
    if (w?.p === 'next') { if (w.n === 1 && !short) return this.place(name, it.n, w, it.loop, rest, false); if (w.n > it.legs && w.n % it.legs === 0) times = (w.n / it.legs); }
    if (w?.p === 'last') { const want = w.n === 1 ? it.legs : w.n; if (this.left('st') > want) { this.doubt += 3; } times = Math.max(1, Math.floor(want / it.legs)); }
    if (w?.p === 'each') { const free = this.left(this.implied() === 'ch' ? 'ch' : 'st') - (w.ext.last?.n ?? this.need(rest, 'st')); times = Math.floor(free / it.legs); if (times < 1) throw new Out('too few stitches left for a decrease'); }
    const parts = Array.from({ length: times }, one);
    if (times === 1) return parts;
    if (parts.every((p) => p === parts[0])) return /\s/.test(parts[0]) ? [`${this.wrap(parts[0])} x${times}`] : [short ? `${times} dec` : `${parts[0]} x${times}`];
    return parts;
  }
  /** `*…*` outside, `(…)` inside another repeat */
  private wrap(body: string): string { return this.depth > 0 ? `(${body})` : `*${body}*`; }

  /** "increase 6 sts evenly around" */
  private evenly(it: ItemOf<'inc'>, base: string): string[] {
    const n = it.n ?? 1;
    const legs = it.dir === 'dec' ? 2 : 1;
    const have = this.left('st');
    const plain = have - n * legs;
    if (plain < 0) throw new Out('there are not enough stitches for that');
    const single = this.c.terms === 'UK' ? 'dc' : 'sc';
    const st = this.c.main && usType(this.c.main, this.c.terms) !== 'slst' ? this.c.main : base;
    const word = it.dir === 'dec' ? (base === single ? 'dec' : `${base}2tog`) : base === single ? 'inc' : `2 ${base} in next st`;
    this.remarks.push(`The pattern leaves open where the ${n} ${it.dir === 'inc' ? 'increases' : 'decreases'} go; here they are spread evenly.`);
    for (let i = 0; i < have; i++) this.take('st');
    this.s.made += have;
    const out: string[] = [];
    for (let i = 0; i < n; i++) { const g = Math.floor(((i + 1) * plain) / n) - Math.floor((i * plain) / n); out.push([...(g ? [g === 1 ? st : `${g} ${st}`] : []), word].join(', ')); }
    this.counted = true;
    return this.squeeze(out);
  }

  // --- things with a name -----------------------------------------------------------------------

  private special(it: ItemOf<'special'>, rest: Item[], top: boolean): string[] {
    this.here = it.at;
    const tall = this.c.terms === 'UK' ? 'tr' : 'dc';
    let d = this.c.defs.get(it.name);
    // "Popcorn (pc): 5 dc in st, drop loop, …": the stitch the notation knows, with its number
    const own = d?.items[0];
    if (own && own.i === 'special' && own.name === it.name) { d = undefined; it = { ...it, ...(own.legs && !it.legs ? { legs: own.legs } : {}), ...(own.base && !it.base ? { base: own.base } : {}) }; }
    if (it.name === 'picot' && !(d && d.items.length)) { const n = it.legs; return [n && n !== 3 ? `ch-${n} picot` : 'picot']; }
    if (d && d.items.length) {
      // the starting chain inside it: "beg sh = ch 3, (dc, ch 2, 2 dc) in same sp"
      const flat = d.items.length === 1 && d.items[0].i === 'group' && !(d.items[0].where && d.items[0].where.p !== 'same') ? d.items[0].items : d.items;
      const items = this.strip(flat);
      const g: Item = { i: 'group', items, at: it.at, ...(it.where ? { where: it.where } : {}), ...(it.loop ? { loop: it.loop } : {}) };
      if (d.single && items.length === 1) { const x = items[0]; return this.one({ ...x, at: it.at, ...(it.n ? { n: it.n } : {}), ...(it.where ? { where: it.where } : {}) } as Item, rest, top, false); }
      if (!it.where && this.s.inside === 0) { const times = it.n ?? 1; const out: string[] = []; for (let k = 0; k < times; k++) out.push(...this.group({ ...g, where: { p: 'next', n: 1, unit: { u: 'any' } } } as ItemOf<'group'>, rest, top)); return out; }
      if (it.n && it.n > 1) this.doubt += 2;
      return this.one(g, rest, top, false);
    }
    const base = it.base ?? tall;
    const legs = it.legs;
    let name: string;
    switch (it.name) {
      case 'cl': name = `${legs ?? 3}-${base} cl`; break;
      case 'bobble': name = `${legs ?? 5}-${base} cl`; break;
      case 'pc': name = legs && legs !== 5 ? `${legs}-${tall} pc` : 'pc'; break;
      case 'puff': name = legs && legs !== 3 ? `${legs}-loop puff` : 'puff'; break;
      case 'vst': return this.group({ i: 'group', at: it.at, where: it.where ?? (this.s.inside ? undefined : { p: 'next', n: 1, unit: { u: 'any' } }), items: [{ i: 'st', st: base, at: it.at }, { i: 'ch', n: 1, at: it.at }, { i: 'st', st: base, at: it.at }] } as ItemOf<'group'>, rest, top);
      case 'shell': {
        const p = legs ? String(legs) : this.c.pick({
          key: 'stitch:shell', kind: 'stitch', at: it.at, sure: false, prefer: 0, why: 'five is the most usual shell',
          ask: 'The pattern does not say what its shell is. How many stitches in one?',
          options: [{ id: '5', label: `5 ${base} in one stitch` }, { id: '3', label: `3 ${base} in one stitch` }, { id: '7', label: `7 ${base} in one stitch` }],
        });
        return this.place(base, parseInt(p, 10), it.where ?? { p: 'next', n: 1, unit: { u: 'any' } }, it.loop, rest, top);
      }
      default: this.lost.push({ text: it.name, at: it.at }); return [];
    }
    return this.place(name, it.n, it.where, it.loop, rest, top);
  }

  /** The places inside a definition ("in same st") are where the thing itself is put. */
  private strip(items: Item[]): Item[] {
    return items.filter((x) => x.i !== 'note').map((x) => {
      if (x.i === 'group' && x.where && (x.where.p === 'same' || (x.where.p === 'next' && x.where.n === 1))) return { ...x, where: undefined } as Item;
      if ('where' in x && x.where && (x.where.p === 'same' || (x.where.p === 'next' && x.where.n === 1))) { const { where: _w, ...r } = x; void _w; return r as Item; }
      return x;
    }).flatMap((x) => (x.i === 'group' && !x.where ? x.items : [x]));
  }

  /** "sc in the 3rd dc of the next shell", "V-st in the ch-1 sp of the next V-st" */
  private inSpecial(name: string, per: number, count: number, unit: Extract<Unit, { u: 'special' }>, lp: Loop | undefined, slip: boolean): string[] {
    const d = this.c.defs.get(unit.name);
    const made = (k: number) => { if (!slip) this.s.made += k; };
    const chain = unit.len ?? (d ? this.chainIn(d.items) : unit.name === 'vst' ? 1 : undefined);
    if (unit.part === 'sp' || (chain !== undefined && typeof unit.part !== 'number')) return this.nextN(name, per, count, { u: 'sp', ...(chain ? { len: chain } : {}) }, lp, slip);
    if (['cl', 'pc', 'puff', 'bobble'].includes(unit.name) || d?.single) return this.nextN(name, per, count, { u: 'st' }, lp, slip);
    // a solid shell: the next run of stitches in one place
    const size = d ? this.sizeOf(d.items) : 5;
    let i = this.s.at;
    const runAt = (a: number) => { const e = this.list[a]; if (e?.k !== 'st') return 0; let b = a; while (b + 1 < this.end && this.list[b + 1].k === 'st' && (this.list[b + 1] as { key: string }).key === e.key) b++; return b - a + 1; };
    // "sk 2, sc in 3rd dc of shell": the skipped ones are the first two of that shell
    const here = this.list[i];
    let back = 0; while (here?.k === 'st' && this.s.used && i - back - 1 >= 0 && this.list[i - back - 1].k === 'st' && (this.list[i - back - 1] as { key: string }).key === (here as { key: string }).key) back++;
    if (typeof unit.part === 'number' && back > 0 && back === unit.part - 1 && back + runAt(i) === size) return this.nextN(name, per, 1, { u: 'st' }, lp, slip);
    while (i < this.end) { const m = runAt(i); if (m === size) break; i += Math.max(1, m); }
    if (i >= this.end) throw new Out('there is no shell left in the round below');
    const which = typeof unit.part === 'number' ? unit.part : Math.ceil(size / 2);
    const over = this.list.slice(this.s.at, i + which - 1).filter((x) => x.k === 'st').length;
    const out: string[] = [];
    if (over) { for (let k = 0; k < over; k++) this.take('st'); out.push(`${this.sk()} next ${over === 1 ? 'st' : `${over} sts`}`); }
    this.take('st'); made(per);
    out.push(`${per > 1 ? `${per} ` : ''}${name} ${lp ? `in ${lp} of` : 'in'} next st`);
    // the rest of the shell is behind the hook
    const behind = size - which;
    if (behind > 0 && this.left('st') >= behind) { this.pendingSkip = behind; }
    return out;
  }
  /** stitches of a shell left behind the hook, skipped when the next place is an unnamed one */
  private pendingSkip = 0;
  private chainIn(items: Item[]): number | undefined { let n: number | undefined; walkItems(items, (x) => { if (x.i === 'ch' && n === undefined) n = x.n; }); return n; }
  private sizeOf(items: Item[]): number { let n = 0; walkItems(items, (x) => { if (x.i === 'st') n += x.n ?? 1; }); return n; }

  private group(it: ItemOf<'group'>, rest: Item[], top: boolean): string[] {
    this.here = it.at;
    this.told = it.skipped;
    const s = this.s;
    let items = it.items;
    let where = it.where;
    const out: string[] = [];
    if (!where) return this.seq(items, top && s.inside === 0);
    if (where.p === 'ring' && where.make && !this.madeRing()) { out.push('mr'); this.c.below.ring = true; where = { p: 'ring' }; }
    if (where.p === 'next' && where.bare && s.at0sp && (where.unit.u === 'sp' || where.unit.u === 'corner')) where = { p: 'same' };
    // the round starts inside the group: "(ch 3, 2 dc, ch 2, 3 dc) in same sp"
    const lead = items.findIndex((x) => x.i !== 'note');
    const L = items[lead];
    if (L && L.i === 'ch' && s.made === 0 && this.depth === 0 && s.inside === 0) {
      if (where.p !== 'same' && where.p !== 'ring') {
        // the hook has to get there first
        const go = this.place(this.ss(), undefined, where.p === 'each' ? { p: 'next', n: 1, unit: where.unit } : where, undefined, [], false);
        out.push(...go);
        if (where.p === 'each') { const g = this.group({ ...it, where: { p: 'same' } }, rest, top); return [...out, ...g, ...this.group({ ...it, items: items.filter((x) => x !== L), where }, rest, top)]; }
        where = { p: 'same' };
      } else if (where.p === 'same' && !s.used && this.c.below.joined) this.onHook();
      const others = items.slice(lead + 1);
      // "ch 3, dc2tog in same sp": the chain is the first leg of a cluster
      const f = others[0];
      if (f && f.i === 'tog' && !L.counts?.no && others.length === 1) { s.run = L.n; out.push(`ch ${L.n} (counts as leg)`); s.made++; items = others; } else if (f && f.i === 'close') { out.push(`ch ${L.n}`); items = others; } else {
        s.run = L.n;
        out.push(this.startChain(L, [...others, ...rest]));
        items = others;
      }
      if (!items.length) return out;
    }
    if (where.p === 'each' && where.unit.u !== 'row') {
      const n = this.countEach(where, rest);
      const one: Item = { ...it, items, where: { p: 'next', n: 1, unit: where.unit } };
      const texts: string[] = [];
      // "sl st into 1st loop, ch 1, (…) into each loop": the loop the hook is in comes first
      if (where.unit.u === 'sp' && s.at0sp && s.same === 'sp' && s.made === 0 && where.ext.last === undefined) texts.push(this.group({ ...it, items, where: { p: 'same' } } as ItemOf<'group'>, rest, false).join(', '));
      for (let k = 0; k < n; k++) texts.push(this.group(one as ItemOf<'group'>, rest, false).join(', '));
      if (where.ext.last) this.counted = true;
      return [...out, ...this.squeeze(texts)];
    }
    if (where.p === 'next' && where.n > 1) {
      const texts: string[] = [];
      for (let k = 0; k < where.n; k++) texts.push(this.group({ ...it, items, where: { ...where, n: 1 } } as ItemOf<'group'>, rest, false).join(', '));
      return [...out, ...this.squeeze(texts)];
    }
    const flat = items.filter((x) => x.i !== 'note');
    for (const x of items) if (x.i === 'note') this.notes.push({ text: x.text, at: x.at });
    // one kind of stitch only: "3 dc in next sp"
    const inner = flat.length === 1 && flat[0].i === 'st' ? undefined : this.inner(flat);
    const name = inner === undefined ? stitchWord((flat[0] as ItemOf<'st'>).st, this.c.terms) : `(${inner})`;
    const n = inner === undefined ? (flat[0] as ItemOf<'st'>).n : undefined;
    const made = s.made;
    const got = this.place(name, n, where, it.loop ?? (inner === undefined ? (flat[0] as ItemOf<'st'>).loop : undefined), rest, top);
    if (inner !== undefined) s.made = Math.max(s.made, made + 1);
    s.run = 0;
    return [...out, ...got];
  }

  /** What stands inside the brackets of a group. */
  private inner(items: Item[]): string {
    const s = this.s;
    const keep = this.snap();
    s.inside++;
    const loops = s.loops; s.loops = undefined;
    const texts: string[] = [];
    items = this.picots(items);
    for (let k = 0; k < items.length; k++) {
      const x = items[k];
      if ('where' in x && x.where && x.where.p !== 'same' && !(x.where.p === 'hook') && s.local === 0) { this.lost.push({ text: 'another place inside a group', at: x.at }); continue; }
      const y = 'where' in x && x.where?.p === 'same' ? ({ ...x, where: undefined } as Item) : x;
      if (y.i === 'join') { texts.push(`${this.ss()}`); continue; }
      texts.push(...this.one(y, items.slice(k + 1), false, false));
    }
    s.inside--; s.loops = loops;
    this.s = { ...keep, made: s.made };
    return texts.join(', ');
  }

  private countEach(w: Extract<Where, { p: 'each' }>, rest: Item[]): number {
    if (w.unit.u === 'corner') return this.corners().filter((i) => i >= this.s.at).length;
    const k = w.unit.u === 'sp' ? 'sp' : w.unit.u === 'ch' ? 'ch' : w.unit.u === 'special' ? 'st' : this.implied();
    if (w.unit.u === 'special') {
      const from = this.snap(), lst = this.list; let n = 0;
      try { for (; n < 400; n++) this.inSpecial('sc', 1, 1, w.unit, undefined, true); } catch (e) { if (!(e instanceof Out)) throw e; }
      this.s = from; this.list = lst; this.pendingSkip = 0;
      return n;
    }
    const len = w.unit.u === 'sp' ? w.unit.len : undefined;
    let have = 0;
    for (let i = this.s.at; i < this.end; i++) { const e = this.list[i]; if (e.k === k && (len === undefined || (e.k === 'sp' && e.len === len))) have++; }
    return Math.max(0, have - (w.ext.last?.n ?? this.need(rest, k)));
  }

  // --- repeats ----------------------------------------------------------------------------------

  /** Equal texts side by side as a repeat. */
  private squeeze(texts: string[]): string[] {
    const out: string[] = [];
    for (let i = 0; i < texts.length;) {
      let best = { p: 1, n: 1 };
      for (let p = 1; p <= Math.min(12, Math.floor((texts.length - i) / 2)); p++) {
        let n = 1;
        while (i + (n + 1) * p <= texts.length && texts.slice(i, i + p).every((t, k) => t === texts[i + n * p + k])) n++;
        if (n > 1 && n * p > best.n * best.p) best = { p, n };
      }
      if (best.n === 1) { out.push(texts[i]); i++; continue; }
      const body = texts.slice(i, i + best.p).join(', ');
      out.push(`${this.wrap(body)} x${best.n}`);
      i += best.n * best.p;
    }
    return out.filter(Boolean);
  }

  /** `body` without its last stitch, for "…, ending with sc in the last st". */
  private butLast(body: Item[]): Item[] {
    const k = body.map((x) => x.i !== 'note' && x.i !== 'ch').lastIndexOf(true);
    return k > 0 ? body.slice(0, k) : [];
  }

  /** Work items for a look only: what they leave over, and by how much they widen the round. */
  private look(items: Item[], rest: Item[]): { left: number; delta: number; used: number; even: boolean } | undefined {
    const from = this.snap(), list = this.list, quiet = this.mute(), pick = this.c.pick, fh = this.fromHook, began = this.began, counted = this.counted;
    this.c.pick = (p) => p.options[p.prefer].id;
    try {
      const made = this.s.made, had = this.left('st');
      this.seq(items, false, rest);
      const left = this.over() - this.need(rest, 'st'), delta = this.s.made - made - (had - this.left('st')), used = had - this.left('st');
      // even: whole repeats, not one cut short by the join
      let even = left === 0;
      const one = items.length === 1 && items[0].i === 'rep' ? items[0] : undefined;
      if (even && one) { this.s = { ...from }; this.list = list; const per = this.look(one.items, [])?.used ?? 0; even = !per || used % per === 0; }
      return { left, delta, used, even };
    } catch (e) { if (!(e instanceof Out)) throw e; return undefined; } finally { this.c.pick = pick; this.s = from; this.list = list; this.fromHook = fh; quiet.back(); this.began = began; this.counted = counted; }
  }

  /** "R4: sc 2, inc (24)": a plain list that covers only a little of the round below, and nothing about how often. */
  private unsaid(items: Item[]): Item[] {
    if (!this.c.once || this.c.below.ring || this.c.below.border || this.list.some((x) => x.k !== 'st') || this.list.length < 4) return items;
    // "[sc 2, inc]": brackets, and nothing behind them
    const g = items.findIndex((x) => x.i === 'group');
    if (g >= 0) { const x = items[g] as ItemOf<'group'>; if (!x.where && !items.some((y, k) => k !== g && ['st', 'inc', 'tog', 'special', 'rep', 'group'].includes(y.i) && !(y.i === 'st' && y.st === 'slst'))) items = [...items.slice(0, g), ...x.items, ...items.slice(g + 1)]; }
    const plain = (x: Item) => (x.i === 'st' && x.st !== 'slst') || x.i === 'tog' || x.i === 'inc' || x.i === 'skip' || (x.i === 'ch' && items.indexOf(x) > 0);
    const a = items.findIndex((x) => plain(x) && x.i !== 'ch');
    if (a < 0) return items;
    let b = a; while (b < items.length && (plain(items[b]) || items[b].i === 'note')) b++;
    while (b > a && items[b - 1].i === 'note') b--;
    const list = items.slice(a, b);
    if (items.slice(0, a).some((x) => !['note', 'ch', 'turn', 'color', 'loops', 'stay'].includes(x.i)) || items.slice(b).some((x) => !['note', 'join', 'fo', 'turn', 'color', 'stay'].includes(x.i))) return items;
    if (list.some((x) => 'where' in x && x.where && !(x.where.p === 'next' && !x.where.ref && x.where.unit.u !== 'sp'))) return items;
    if (this.c.below.joined && items.slice(0, a).some((x) => x.i === 'ch' && x.n >= 2)) return items; // the chain may be the first stitch: told by the other rules
    const once = this.look(list, []);
    // worked once it leaves at least as much again
    if (!once || once.left * 2 < this.list.length) return items;
    const whole: Item = { i: 'rep', items: list, times: { ext: {} }, whole: true, at: { ...list[0].at, ...(list[list.length - 1].at.line === list[0].at.line ? { end: list[list.length - 1].at.end } : {}) } };
    const all = this.look([whole], []);
    if (!all?.even) return items;
    return [...items.slice(0, a), { ...whole, alt: list, unsaid: true } as Item, ...items.slice(b)];
  }

  /** "sc 2, inc around": is the whole list repeated, or only its last stitch? */
  private listOrLast(it: ItemOf<'rep'>, rest: Item[], top: boolean, first: boolean): string[] {
    const { alt, unsaid, ...whole } = it;
    const all = this.look([whole as Item], rest), one = this.look(alt!, rest);
    if (!all && !one) return this.repeat(whole as ItemOf<'rep'>, rest, top, first);
    const items = it.items.filter((x) => x.i !== 'note'), z = items[items.length - 1];
    // the list fits just once: both readings are the same
    const per = this.look(it.items, []);
    if (all && one && per && all.used === per.used && one.used === per.used && all.delta === one.delta) return this.seq(it.items, false, rest);

    const rounds = this.c.row ? 'rows' : 'rounds';
    const before = this.c.delta;
    const like = (x: typeof all) => !!x && before !== undefined && Math.abs(x.delta) === Math.abs(before);
    const grows = (v: number) => (v === 0 ? 'changes nothing' : v > 0 ? `adds ${v}` : `takes away ${-v}`);
    const even = !!all?.even;
    const more = (x: Item) => x.i === 'inc' || x.i === 'tog' || (x.i === 'st' && (x.n ?? 1) > 1 && x.where?.p === 'next' && x.where.n === 1);
    // (a corner worked into its space is a place of its own as well: "(2 dc, ch 2, 2 dc) in sp, dc across")
    const shapes = items.some((x) => more(x) || (x.i === 'group' && x.items.filter((y) => y.i === 'st').length > 1 && !!x.where && 'unit' in x.where && x.where.unit.u !== 'st' && x.where.unit.u !== 'any')), anchored = items.some((x) => 'where' in x && x.where?.p === 'first');
    // the list ends in its increase, "sc 2, inc around": said of the list. In a plain stitch, "dec, sc across": of the last one, above all in rows
    const plain = shapes && !more(z) && z.i === 'st' && (z.n ?? 1) === 1;
    const goesOn = even && like(all);
    let prefer = 0, clear = false, why = '';
    if (!all) { prefer = 1; why = 'the whole list does not fit into the round below'; } else if (plain && !goesOn) {
      prefer = one ? 1 : 0;
      clear = !!one && (!even || like(one));
      why = !even ? `the whole list does not come out even on the ${rounds.slice(0, -1)} below` : 'mostly it is the last stitch that goes on to the end';
    } else if (shapes) {
      prefer = even || !one ? 0 : 1;
      clear = even && !anchored && !unsaid && (goesOn || (more(z) && (before === undefined || all.delta === 0)));
      why = !even ? `the whole list does not come out even on the ${rounds.slice(0, -1)} below` : unsaid ? 'worked once it would leave most of the round below'
        : before !== undefined && !goesOn ? `it comes out even, but the whole list ${grows(all.delta)} and the ${rounds} before ${before > 0 ? 'added' : 'took away'} ${Math.abs(before)}` : 'it comes out even, and a list is mostly repeated as a whole';
    } else why = even ? 'it comes out even, but both are written like this' : 'a list of different stitches is mostly repeated as a whole';

    const say = (x: Item): string => (x.i === 'st' ? `${(x.n ?? 1) > 1 ? `${x.n} ` : x.where?.p === 'next' && x.where.n > 1 ? `${x.where.n} ` : ''}${x.post ?? ''}${stitchWord(x.st, this.c.terms)}${more(x) ? ' in one st' : ''}` : x.i === 'inc' ? x.dir : x.i === 'tog' ? `${stitchWord(x.st, this.c.terms)}${x.legs}tog` : x.i === 'ch' ? `ch ${x.n}` : x.i === 'skip' ? `skip ${x.n}` : x.i === 'group' ? `(${x.items.map(say).join(', ')})` : x.i === 'special' ? x.name : '…');
    const list = items.map(say).join(', ');
    const how = it.times.n !== undefined ? `${it.times.n} times` : this.c.row ? 'to the end' : 'all the way round';
    const p = this.c.pick({
      key: `list:${it.at.line}:${it.at.start}`, ...(unsaid ? { like: 'list once' } : {}), kind: 'repeat', at: it.at, sure: false, prefer, clear, why,
      ask: unsaid ? 'Is this worked once, or over and over?' : 'What is repeated here?',
      because: prefer === 1 ? (even ? `That ${grows(one!.delta)}, like the ${rounds} before.` : 'The whole list does not come out even.') : `It comes out even${all && all.delta !== 0 ? ` and ${grows(all.delta)}${goesOn ? `, like the ${rounds} before` : ''}` : ''}.`,
      options: [{ id: 'all', label: `(${list}), ${how}` }, { id: 'last', label: unsaid ? `${list}, once` : `${items.slice(0, -1).map(say).join(', ')} once, then ${say(z)} ${how}` }],
    });
    return p === 'all' ? this.repeat(whole as ItemOf<'rep'>, rest, top, first) : this.seq(alt!, top, rest);
  }

  private repeat(it: ItemOf<'rep'>, rest: Item[], top: boolean, first: boolean): string[] {
    void top; void first;
    if (it.alt) return this.listOrLast(it, rest, top, first);
    // nobody writes "*2 sc, sc*" for three plain stitches: the 2 are most likely an increase
    const bare = (x: Item, k: number) => x.i === 'st' && x.st !== 'slst' && !x.where && !x.loop && (x.n ?? 1) === k;
    if (it.items.length === 2 && ((bare(it.items[0], 2) && bare(it.items[1], 1)) || (bare(it.items[0], 1) && bare(it.items[1], 2))) && (it.items[0] as ItemOf<'st'>).st === (it.items[1] as ItemOf<'st'>).st) it = { ...it, items: it.items.map((x) => (bare(x, 2) ? ({ ...x, pair: true } as Item) : x)) };
    this.here = it.at;
    const t = it.times;
    const body = it.items;
    let n = t.n;
    if (n !== undefined) {
      if (t.more) n += 1;
      else if (t.open) {
        // which of the two makes a round of 4, 6 or 8 parts, the one written out before it counted along?
        const start = this.s.made > 0 ? 1 : 0;
        const round = (m: number) => (m % 4 === 0 ? 3 : m % 6 === 0 ? 2 : m % 2 === 0 ? 1 : 0);
        const a = round(n + start), b = round(n + 1 + start);
        const lean = t.from && !this.c.row && a !== b ? (b > a ? 1 : 0) : t.from && n <= 2 ? 1 : 0;
        const p = this.c.pick({
          key: `repeat:${it.at.line}:${it.at.start}`, like: t.from ? 'repeat from' : 'repeat', kind: 'repeat', at: it.at, sure: false, prefer: lean,
          why: t.from && !this.c.row && a !== b ? `that makes ${(lean ? n + 1 : n) + start} of them round the piece` : lean ? 'the part has been worked once when the pattern says to repeat it' : 'most patterns mean the number in all',
          ask: `How often is this part worked?`,
          options: [{ id: 'all', label: `${n} times in all` }, { id: 'more', label: `Once, and then ${n} times more: ${n + 1} in all` }],
        });
        if (p === 'more') n += 1;
      }
      if (n > 2000) throw new Out('that many repeats cannot be meant');
      const texts: string[] = [];
      this.depth++;
      const cut = rest.some((x) => x.i === 'cut');
      const flat = body.filter((x) => x.i !== 'note');
      const z = flat[flat.length - 1];
      try {
        for (let k = 0; k < n; k++) {
          if (k === n - 1 && cut) { texts.push(this.body(body.slice(0, body.lastIndexOf(z)))); break; }
          // a round of petals ends where it began: the last slip stitch goes into the first stitch again
          if (k === n - 1 && k > 0 && (z.i === 'st' || z.i === 'join') && (z.i === 'join' || z.st === 'slst') && z.where && (z.where.p === 'next') && this.c.below.joined) {
            const quiet = this.mute();
            try { texts.push(this.body(body)); } catch (e) {
              if (!(e instanceof Out)) throw e;
              quiet.back();
              texts.push(this.body(body.slice(0, body.lastIndexOf(z))));
              if (this.left('st') > 0) throw e;
              texts.push(this.homeAgain());
            }
            break;
          }
          texts.push(this.body(body));
          if (k === 1 && n >= 3 && this.depth === 1) this.turns = { k: n, n: (this.turns?.n ?? 0) + 1 };
        }
      } finally { this.depth--; }
      if (it.ending?.length) texts.push(...this.seq(it.ending));
      return this.squeeze(texts);
    }
    // as often as there is room, with the rest of the round left free
    if (this.c.below.ring && !this.list.length) return this.inRing(it, rest);
    interface Try { state: State; list: Target[]; texts: string[] }
    const tries: Try[] = [{ state: this.snap(), list: this.list, texts: [] }];
    this.depth++;
    try {
      const texts: string[] = [];
      for (let k = 0; k < 3000; k++) {
        const from = this.s.at, used = this.list.length;
        this.settled = k > 0;
        const quiet = this.mute();
        try { texts.push(this.body(body)); } catch (e) { if (!(e instanceof Out)) throw e; quiet.back(); break; }
        if (this.s.at === from && this.list.length === used) { quiet.back(); throw new Out('nothing says when this repeat ends'); }
        quiet.keep();
        tries.push({ state: this.snap(), list: this.list, texts: [...texts] });
        if (this.s.at >= this.end) break;
      }
    } finally { this.depth--; this.settled = false; }
    // "around to last dc, ch 3, join": nothing behind it works that last one, so it belongs to the repeat
    const want = t.ext?.last && (t.ext.last.n > 1 || rest.some((x) => ['st', 'tog', 'inc', 'special', 'group', 'rep', 'skip'].includes(x.i) && !(x.i === 'skip' && x.unit.u === 'sp'))) ? t.ext.last.n : undefined;
    // "ending with X": behind the last whole repeat, or in the place of its last stitch, or already said
    // (already said only when the repeat itself ends with the same: "…, sc in next st; rep from *, ending with sc in last st")
    const like = (x: Item | undefined): string => (!x ? '' : x.i === 'st' ? `${x.st}${x.n ?? 1}` : x.i === 'group' ? `(${x.items.map(like).join()})` : x.i === 'tog' ? `${x.st}${x.legs}t` : x.i === 'special' ? x.name : x.i);
    const lastOf = (v: Item[]) => v.filter((x) => x.i !== 'note' && x.i !== 'ch').at(-1);
    const told = !!it.ending?.length && like(lastOf(body)) === like(lastOf(it.ending)) && it.ending.filter((x) => x.i !== 'note').length <= 1;
    const ends: Item[][] = it.ending?.length ? [it.ending, [...this.butLast(body), ...it.ending], ...(told ? [[]] : [])] : [[]];
    // "to last 2 sts, 1 dc in ch sp, 1 dc in last dc": the space is counted along
    const both = want !== undefined && this.need(rest, 'sp') > 0 && this.need(rest, 'sp') + this.need(rest, 'st') === want;
    let best: { k: number; left: number; ending: Item[] } | undefined;
    for (let k = tries.length - 1; k >= 0 && tries.length - k <= 14; k--) {
      const T = tries[k];
      for (const ending of ends) {
        const left = this.leftAfter(T, [...ending, ...rest]);
        if (left === undefined) continue;
        if (want !== undefined) { const have = T.list.slice(T.state.at).filter((x) => x.k !== 'sp' || both).length; if (have !== want && T.list.some((x) => x.k !== 'sp')) { if (have < want) continue; if (have > want) continue; } }
        if (!best || left < best.left) best = { k, left, ending };
        if (left === 0 && k > 0) break;
      }
      if (best && best.left === 0 && best.k > 0) break;
    }
    if (want !== undefined && !best) this.doubt += 3;
    if (!best) best = { k: tries.length - 1, left: 99, ending: [] };
    // what is left over is a part of one more repeat, cut short by the join
    const T = tries[best.k];
    if (this.depth === 0 && best.k >= 3) this.turns = { k: best.k, n: (this.turns?.n ?? 0) + 1 };
    this.s = { ...T.state }; this.list = T.list;
    const out = this.depthDo(() => this.squeeze(T.texts));
    if (best.left > 0 && !it.ending?.length && want === undefined && this.isTail(rest)) {
      const cut = this.cutShort(body);
      if (cut) {
        out.push(...cut);
        this.doubt += 1.5;
        // a repeat with an increase in it that does not come out even: something is wrong, here or in the round below
        const odd = body.some((x) => x.i === 'inc' || x.i === 'tog' || (x.i === 'st' && (x.n ?? 1) > 1 && x.where?.p === 'next' && x.where.n === 1));
        if (odd) this.passed.push(`The repeat does not come out even on the ${this.c.row ? 'row' : 'round'} below: the last one is cut short.`);
        else this.remarks.push(this.c.row ? 'The row ends in the middle of the last repeat.' : 'The last repeat ends at the join: its last stitch would be the first one of the round.');
      }
    }
    // petals that sit where the hook stands and hop on: the last hop goes back to where the round began
    const worked = body.filter((x) => x.i !== 'note' && x.i !== 'ch'), hop = worked[worked.length - 1];
    if (best.left === 0 && best.k > 1 && !best.ending.length && want === undefined && this.isTail(rest) && worked.length > 1 && this.c.below.joined
      && hop.i === 'st' && hop.st === 'slst' && hop.where?.p === 'next' && hop.where.n === 1 && 'where' in worked[0] && worked[0].where?.p === 'same') {
      out.push(this.body(body.slice(0, body.lastIndexOf(hop))));
      if (!rest.some((x) => x.i === 'join')) out.push(this.homeAgain());
    }
    if (best.ending.length) out.push(...this.seq(best.ending));
    if (tries.length === 1 && !out.length) throw new Out('the round below has too few stitches for this repeat');
    return out;
  }
  /** the last slip stitch of a round of petals: where the first one began */
  private homeAgain(): string { return this.s.slid ? `${this.ss()} in same st as first ${this.ss()}` : `${this.ss()} in first st of ${this.c.below.label}`; }
  private depthDo<T>(f: () => T): T { return f(); }

  /** "*sc in ring, ch 5* around": only the count can say how often. */
  private inRing(it: ItemOf<'rep'>, rest: Item[]): string[] {
    const w = this.c.want;
    const count = (items: Item[]): { st: number; sp: number } => {
      let st = 0, sp = 0;
      for (const x of items) {
        if (x.i === 'st' && x.st !== 'slst') st += x.n ?? 1; else if (x.i === 'tog') st += x.n ?? 1; else if (x.i === 'inc') st += 2 * (x.n ?? 1); else if (x.i === 'special' && x.name !== 'picot') { const d = this.c.defs.get(x.name); st += d && !d.single ? this.sizeOf(d.items) : 1; } else if (x.i === 'group') { const g = count(x.items); st += g.st; sp += g.sp; } else if (x.i === 'rep' && x.times.n) { const g = count(x.items); st += g.st * x.times.n; sp += g.sp * x.times.n; } else if (x.i === 'ch') sp++;
      }
      return { st, sp };
    };
    const one = count(it.items), after = count(rest);
    let n: number | undefined;
    if (w?.stitches !== undefined && one.st > 0) n = (w.stitches - this.s.made - after.st) / one.st;
    else if (w?.spaces !== undefined && one.sp > 0) n = (w.spaces - this.spacesMade - after.sp) / one.sp;
    if (n === undefined || !Number.isInteger(n) || n < 1 || n > 400) throw new Out('the pattern does not say how often to repeat in the ring');
    this.remarks.push(`How often to repeat in the ring is not said; ${n} times makes the count written.`);
    return this.repeat({ ...it, times: { n } }, rest, true, false);
  }
  private spacesMade = 0;

  /** One round of a repeat as text. */
  private body(items: Item[]): string {
    this.pendingSkip = 0;
    return this.seq(items).join(', ');
  }

  /** Remember the side notes so that a repeat that did not fit leaves none behind. */
  private mute(): { back(): void; keep(): void } {
    const s = this.snap(), l = this.list, pa = this.passed.length, n = this.notes.length, x = this.lost.length, r = this.remarks.length, d = this.doubt, sl = this.startLoop, turns = this.turns;
    return {
      back: () => { this.s = s; this.list = l; this.notes.length = n; this.lost.length = x; this.remarks.length = r; this.passed.length = pa; this.doubt = d; this.startLoop = sl; this.turns = turns; },
      keep: () => { /* the notes of a repeat are said once */ if (n > 0 || x > 0) { this.dedupe(); } },
    };
  }
  private dedupe(): void {
    for (const a of [this.notes, this.lost]) { const seen = new Set<string>(); for (let i = 0; i < a.length; i++) { const k = `${a[i].at.line}:${a[i].at.start}:${a[i].text}`; if (seen.has(k)) { a.splice(i, 1); i--; } else seen.add(k); } }
  }

  /** Stitches left at the end if the rest of the round follows from here; undefined: it does not fit. */
  private leftAfter(T: { state: State; list: Target[] }, rest: Item[]): number | undefined {
    const quiet = this.mute();
    const began = this.began, counted = this.counted, doubt = this.doubt;
    this.s = { ...T.state }; this.list = T.list;
    try { this.seq(rest.filter((x) => x.i !== 'join' || !x.sure), true); return (this.doubt - doubt) + this.over(); } catch (e) { if (!(e instanceof Out)) throw e; return undefined; } finally { quiet.back(); this.began = began; this.counted = counted; }
  }

  /** Places left over at the end of the round. The join stitch behind a last space is not one of them (notation.md 3.3.1). */
  private over(): number {
    const rest = this.list.slice(this.s.at);
    const n = rest.filter((x, _i, a) => x.k !== 'sp' || !a.some((y) => y.k !== 'sp')).length;
    return n === 1 && rest.length === 1 && this.s.hookLeft && this.s.same === 'sp' ? 0 : n;
  }

  /** The part of a repeat before its last stitch, when exactly that much room is left. */
  private cutShort(body: Item[]): string[] | undefined {
    const flat = body.filter((x) => x.i !== 'note');
    let last = flat.length - 1;
    while (last > 0 && flat[last].i === 'ch') last--;
    if (last < 1) return undefined;
    // …the chains and skips up to the stitch that would close the round
    for (let cut = last; cut >= 1; cut--) {
      const part = flat.slice(0, cut);
      if (!part.some((x) => x.i === 'skip') && cut !== last) continue;
      const quiet = this.mute();
      this.depth++;
      this.settled = true;
      try {
        const texts = this.seq(part);
        const left = this.list.slice(this.s.at).filter((x) => x.k !== 'sp').length;
        if (left === 0) return texts;
        quiet.back();
      } catch (e) { if (!(e instanceof Out)) throw e; quiet.back(); } finally { this.depth--; this.settled = false; }
    }
    return undefined;
  }

  /** "2 sc in each ch-2 sp and sc in each st": one instruction for each kind of place, all the way round. */
  private both(items: Item[], rest: Item[]): string[] {
    // "sc in each st and ch-1 sp" beside "3 sc in each corner": three rules
    items = items.flatMap((x) => { const w = (x as { where: Extract<Where, { p: 'each' }> }).where; const u = w.unit; return u.u === 'both' ? [{ ...x, where: { ...w, unit: { u: 'st' } } } as Item, { ...x, where: { ...w, unit: { u: 'sp', ...(u.len ? { len: u.len } : {}) } } } as Item] : [x]; });
    return this.walk(items.map((x) => { const w = (x as { where: Extract<Where, { p: 'each' }> }).where; const { where: _w, ...r } = x as Item & { where: Where }; void _w; return { unit: w.unit, items: [r as Item] }; }), undefined, rest);
  }

  private walk(rules: { unit: Unit; items: Item[]; perCh?: boolean }[], lp: Loop | undefined, rest: Item[]): string[] {
    const cs = new Set(this.corners());
    const need = this.need(rest, 'st');
    const texts: string[] = [];
    const stLeft = () => this.left('st');
    while (this.s.at < this.end) {
      const e = this.list[this.s.at];
      if (e.k === 'st' && need > 0 && stLeft() <= need) break;
      const i = this.s.at;
      const rule = rules.find((r) => (r.unit.u === 'corner' ? cs.has(i) : false))
        ?? rules.find((r) => (r.unit.u === 'sp' && r.unit.len !== undefined ? e.k === 'sp' && e.len === r.unit.len : false))
        ?? rules.find((r) => (r.unit.u === 'sp' ? e.k === 'sp' : r.unit.u === 'st' || r.unit.u === 'any' ? e.k === 'st' && !(r.unit.u === 'st' && r.unit.name && rules.some((q) => q !== r && q.unit.u === 'st' && q.unit.name && usType(q.unit.name, this.c.terms) === e.type)) : r.unit.u === 'ch' ? e.k === 'sp' : false));
      if (!rule) { this.s.at++; if (e.k === 'st') this.doubt += 1; continue; }
      const unit: Unit = e.k === 'sp' ? { u: 'sp', len: e.len } : { u: 'st' };
      const items = rule.perCh && e.k === 'sp' ? rule.items.map((x) => (x.i === 'st' ? { ...x, n: (x.n ?? 1) * e.len } : x)) : rule.items;
      const g: Item = items.length === 1 && items[0].i !== 'group' ? ({ ...items[0], where: { p: 'next', n: 1, unit }, ...(lp ? { loop: lp } : {}) } as Item) : { i: 'group', items: items.length === 1 && items[0].i === 'group' ? items[0].items : items, where: { p: 'next', n: 1, unit }, at: this.here };
      this.depth++;
      try { texts.push(this.one(g, [], false, false).join(', ')); } finally { this.depth--; }
    }
    this.counted = true;
    // the stitch slipped over at the start is worked at the end
    if (this.s.travelled && need === 0 && this.isTail(rest)) { const r = rules.find((q) => q.unit.u === 'st' || q.unit.u === 'any'); const x = r?.items[0]; if (x && x.i === 'st') { const w = this.wrapAround(stitchWord(x.st, this.c.terms), x.n, 1, lp, (k) => { this.s.made += k; }, rest); if (w) texts.push(...w); } }
    return this.tidy(this.squeeze(texts));
  }

  /** "sc in next st, sc in next st" → "sc in next 2 sts" */
  private tidy(t: string[]): string[] {
    return t.map((x) => {
      const m = /^[*(]([^*(),]+? in (?:blo of |flo of )?next )st[*)] x(\d+)$/.exec(x);
      if (m && !/^\d/.test(m[1])) return `${m[1]}${m[2]} sts`;
      return x.replace(/(?:(?<=^|[*(]|, ))((?:sc|hdc|dc|tr|htr|dtr) in (?:blo of |flo of )?next )st((?:, \1st)+)/g, (_a, h: string, more: string) => `${h}${1 + more.split(', ').length - 1} sts`);
    });
  }
}
