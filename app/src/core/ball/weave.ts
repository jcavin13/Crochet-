/** Rounds of lace as repeats: blocks of dc in a net of chain loops, and how one round grows from the round below. */
import type { Item, Op, Stitch } from '../generate/types';
import { lay, misfit, type Stage, type Tier } from './model';

type Tall = 'hdc' | 'dc' | 'tr' | 'dtr' | 'trtr';
export const st = (t: 'sc' | Tall | 'puff', n = 1): Item => ({ k: 'st', s: { t }, n });
export const of = (s: Stitch, n = 1): Item => ({ k: 'st', s, n });
export const chs = (n: number): Item => ({ k: 'ch', n });
export const ch = (n: number): Op => ({ k: 'ch', n });
export const inSt = (...items: Item[]): Op => ({ k: 'into', place: { to: 'st' }, items });
export const inSp = (len: number, ...items: Item[]): Op => ({ k: 'into', place: { to: 'sp', len }, items });
export const inRing = (...items: Item[]): Op => ({ k: 'into', place: { to: 'ring' }, items });
export const each = (t: 'sc' | 'hdc' | 'dc' | 'tr' | 'puff', count: number): Op => ({ k: 'each', s: { t }, count });
/** `dc2tog`: so many stitches of the round below taken together. (The doily designer's ops name dc and tr only; the writer takes any.) */
export const tog = (s: 'sc' | 'hdc' | 'dc' | 'tr', legs: number): Op => ({ k: 'tog', s: s as 'dc', legs });
/** An sc of the net, with a picot on it or without. */
export const knob = (picot: boolean): Item[] => (picot ? [st('sc'), { k: 'picot', n: 3 }] : [st('sc')]);
export const skSt = (n: number): Op => ({ k: 'skipSt', n });
export const skSp = (len: number): Op => ({ k: 'skipSp', len });
export const cluster = (legs = 3, base: 'dc' | 'tr' = 'dc'): Stitch => ({ t: 'cl', base, legs });
export const PUFF: Stitch = { t: 'puff' };

/**
 * One side of a block in the next round: so many dc more, worked into the loop beside it (2), as it is (0), so many
 * stitches left (-1), or two dc in the edge stitch.
 */
export type Edge = number | 'widen';
/** A block's two sides, in working order; `cap`: the block is left and a loop goes over it. */
export interface Sides { start: Edge; end: Edge }
export type Block = Sides | 'cap';
export const both = (e: Edge): Sides => ({ start: e, end: e });
/** The loops between two blocks: an sc in every loop (one loop more), an sc in every sc (as many), or only in the inner loops (one fewer; the last one becomes a bar). */
export type Net = 'grow' | 'hold' | 'shrink';

export interface Weave {
  /** For each block of the repeat, in the order of their first stitches. */
  blocks?: readonly Block[];
  net?: Net;
  /** A loop or an sc of the net (its place in the repeat) that a new block of so many dc is begun in. */
  seed?: { at: number; n: number };
  /** Chains of a loop, and of a loop beside a block. */
  loop: number; side: number;
  tall?: 'dc' | 'tr' | 'puff';
  /** A little picot on every sc of the net. */
  picot?: boolean;
}

export const isBlock = (t: Tier, i: number) => { const e = t.spots[i].e; return e.kind === 'st' && e.type !== 'sc'; };

/** Which block each place of a repeat belongs to (-1: none). One that runs over the start of the repeat is one block. */
export function blocksOf(t: Tier): number[] {
  const N = t.spots.length, id: number[] = []; let b = -1;
  for (let i = 0; i < N; i++) id.push(isBlock(t, i) ? (i && isBlock(t, i - 1) ? b : ++b) : -1);
  const z = id[N - 1];
  if (z > 0 && id[0] === 0) for (let i = N - 1; i >= 0 && id[i] === z; i--) id[i] = 0;
  return id;
}
/** Stitches of each block, and loops of the net after it. */
export function shapeOf(t: Tier): { blocks: number[]; nets: number[] } {
  const id = blocksOf(t), n = Math.max(-1, ...id) + 1, blocks = Array.from({ length: n }, (_, k) => id.filter((x) => x === k).length), nets = new Array<number>(Math.max(1, n)).fill(0);
  let at = n - 1; id.forEach((x, i) => { if (x >= 0) at = x; else if (t.spots[i].e.kind === 'sp') nets[Math.max(0, at)]++; });
  return { blocks, nets };
}

/** The next round over blocks and loops. */
export function weave(t: Tier, w: Weave): Op[] {
  const N = t.spots.length, id = blocksOf(t), net = w.net ?? 'grow', tall = w.tall ?? 'dc';
  // a solid round has no loops yet: the block ends where the repeat does
  const solid = !t.spots.some((x) => x.e.kind === 'sp');
  const act = (k: number): Block => w.blocks?.[k] ?? both(0);
  const from = (i: number) => (solid ? i === 0 : id[(i + N - 1) % N] !== id[i]), to = (i: number) => (solid ? i === N - 1 : id[(i + 1) % N] !== id[i]);
  // how far each stitch of a block is from either end of it
  const ahead = (i: number) => { let n = 0; for (let q = i; !from(q); q = (q + N - 1) % N) n++; return n; }, behind = (i: number) => { let n = 0; for (let q = i; !to(q); q = (q + 1) % N) n++; return n; };
  /** `gap`: something was left out right before it; `end`: a block ends with it */
  interface Group { ops: Op[]; block: number; gap: boolean; end?: boolean }
  const out: Group[] = [], skip: Op[] = [];
  const add = (block: number, ...ops: Op[]) => { const before = skip.splice(0); out.push({ ops: [...before, ...ops], block, gap: before.length > 0 }); };
  for (let i = 0; i < N; i++) {
    const e = t.spots[i].e;
    if (w.seed?.at === i) { add(1000 + i, e.kind === 'st' ? inSt(st(tall, w.seed.n)) : inSp(e.len, st(tall, w.seed.n))); continue; }
    if (e.kind === 'st' && id[i] < 0) { if (net === 'hold') add(-1, inSt(st('sc'))); continue; }
    if (e.kind === 'st') {
      const a = act(id[i]), f = ahead(i), b = behind(i);
      if (a === 'cap' || (typeof a.start === 'number' && f < -a.start) || (typeof a.end === 'number' && b < -a.end)) { skip.push(skSt(1)); continue; }
      const wide = (f === 0 && a.start === 'widen' ? 1 : 0) + (b === 0 && a.end === 'widen' ? 1 : 0);
      if (wide) add(id[i], inSt(st(tall, 1 + wide))); else add(id[i], each(tall, 1));
      continue;
    }
    // a loop: the stitches or loops on either side say what happens to it
    const L = id[(i + N - 1) % N], R = id[(i + 1) % N], A = L >= 0 ? act(L) : null, B = R >= 0 ? act(R) : null;
    const l = A && A !== 'cap' && typeof A.end === 'number' ? Math.max(0, A.end) : 0, r = B && B !== 'cap' && typeof B.start === 'number' ? Math.max(0, B.start) : 0;
    if (l && r) { add(L, inSp(e.len, st(tall, l), chs(w.loop), st(tall, r))); out[out.length - 1].block = -2 - i; }
    else if (l) { add(L, inSp(e.len, st(tall, l))); out[out.length - 1].end = true; }
    else if (r) add(R, inSp(e.len, st(tall, r)));
    else if (net === 'hold' || (net === 'shrink' && ((A && A !== 'cap') || (B && B !== 'cap')))) skip.push(skSp(e.len));
    else add(-1, inSp(e.len, ...knob(!!w.picot)));
  }
  const ops: Op[] = [];
  out.forEach((g, k) => {
    const last = k === out.length - 1, h = out[(k + 1) % out.length];
    ops.push(...g.ops);
    // a loop taken from both sides belongs to the block before it and to the block after it
    if (g.block <= -2 || h.block <= -2) return;
    if (g.block === h.block && g.block !== -1 && !h.gap && !g.end && !(last && (solid || skip.length))) return;
    ops.push(ch(g.block === -1 && h.block === -1 ? w.loop : w.side));
  });
  return tidy([...ops, ...skip]);
}

/** Runs of the same op written as one: `dc in next 3 sts`, `sk next 2 sts`. */
export function tidy(ops: Op[]): Op[] {
  const out: Op[] = [];
  for (const o of ops) {
    const p = out[out.length - 1];
    if (o.k === 'each' && p?.k === 'each' && p.s.t === o.s.t) out[out.length - 1] = { ...p, count: p.count + o.count };
    else if (o.k === 'skipSt' && p?.k === 'skipSt') out[out.length - 1] = { ...p, n: p.n + o.n };
    else out.push(o);
  }
  return out;
}

export interface Fit<T> { ops: Op[]; tier: Tier; choice: T; ratio: number }
/** Of the rounds offered, the one whose width comes nearest `want` times the room there is; not one that is far too tight. */
export function fit<T>(g: Stage, below: Tier | null, choices: readonly T[], make: (c: T) => Op[], want = 1.08, tight = 0.87): Fit<T> | null {
  let best: Fit<T> | null = null, least = Infinity;
  for (const c of choices) {
    let ops: Op[], tier: Tier;
    try { ops = make(c); tier = lay(g, below, ops); } catch { continue; }
    const ratio = tier.width / tier.arc, off = misfit(tier, want) + (ratio < tight ? 1 : 0);
    if (off < least - 1e-9) { least = off; best = { ops, tier, choice: c, ratio }; }
  }
  return best;
}
export const range = (a: number, b: number) => Array.from({ length: Math.max(0, b - a + 1) }, (_, k) => a + k);
