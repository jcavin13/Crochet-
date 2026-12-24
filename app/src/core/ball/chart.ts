/**
 * Figures on a ball: solid shapes between thin uprights, with chains straight across from one to the next. Every stitch of a round
 * has its place on the ball, and the chains between two of them are counted from the room there is, so that a figure keeps its shape
 * at every latitude and in every size.
 */
import type { Item, Op } from '../generate/types';
import { Build, range } from './build';
import { arcAt } from './model';
import { BallError } from './types';
import { ch, chs, each, inRing, inSp, inSt, of, PUFF, skSp, skSt, st, tidy } from './weave';

export type High = 'sc' | 'hdc' | 'dc' | 'tr';
/** An upright or a figure: where in the repeat its middle stands (0 to 1), and which stitches it has in a round, counted from the middle; none: it is not there. */
export interface Line { x: number; at: (r: RowAt) => readonly number[]; /** a puff instead of a stitch in this round */ bead?: (r: RowAt) => boolean; /** all its stitches go into the middle one of the round below: a shell */ shell?: boolean }
/** The round to be made: its number from 0, how far from the pole it comes, that as a share of the way to the other pole, and the room for one repeat in stitches. */
export interface RowAt { k: number; s: number; lat: number; room: number }

/** `n` stitches side by side, the middle one at 0. */
export const span = (n: number): number[] => { const h = Math.floor((Math.max(1, Math.round(n)) - 1) / 2); return range(-h, h); };

/** The same, any number: an even one has a stitch more after the middle. */
export const block = (n: number): number[] => { const m = Math.max(1, Math.floor(n + 1e-9)); return range(-Math.floor((m - 1) / 2), Math.floor(m / 2)); };

interface Stitch { line: number; col: number; x: number }
interface Row { sts: Stitch[]; /** chains after each stitch, 0: none */ gaps: number[] }

export class Chart {
  private row: Row | null = null;
  private k = 0;
  /** `ease`: chains a little longer than the room, so that the uprights are not pulled. `clear`: an upright nearer to a figure than this is left out, mm. */
  constructor(readonly b: Build, readonly lines: readonly Line[], readonly ease = 1.06, readonly clear = 3.6) {}
  private get wide() { return this.b.g.params.stitches.dc.width; }
  private get chain() { return this.b.g.params.stitches.ch.width; }
  private get s() { return this.b.s; }

  /** The stitches of a round, in order from the middle of the first line. */
  private place(r: RowAt, arc: number): Stitch[] {
    const w = this.wide / arc, all: (Stitch & { post: boolean })[] = [];
    this.lines.forEach((l, line) => { const cols = l.at(r); for (const col of cols) all.push({ line, col, x: l.x + col * w, post: cols.length === 1 }); });
    const near = (a: number, b: number) => { const d = a - b; return Math.abs(d - Math.round(d)) * arc; };
    const kept = all.filter((p) => !p.post || p.line === 0 || !all.some((q) => q.line !== p.line && near(p.x, q.x) < this.clear + this.wide && (!q.post || q.line < p.line)));
    const zero = kept.find((p) => p.line === 0 && p.col === 0);
    if (!zero) throw new BallError('The repeat has no beginning.');
    // (a figure over the start of the repeat goes on at its end)
    for (const p of kept) p.x -= Math.floor(p.x - zero.x + 1e-9) + zero.x;
    kept.sort((a, b) => a.x - b.x);
    for (let i = 0; i < kept.length; i++) { const a = kept[i], c = kept[(i + 1) % kept.length], d = (c.x + (i + 1 === kept.length ? 1 : 0) - a.x) * arc; if (kept.length > 1 && d < 0.93 * this.wide) throw new BallError('Two figures run into each other.'); }
    return kept.map(({ line, col, x }) => ({ line, col, x }));
  }
  /** Chains between two stitches so far apart (middle to middle, mm); 0: they stand side by side. */
  private between(d: number) { const gap = d - this.wide; return gap < 0.55 * this.wide ? 0 : Math.max(1, Math.round((gap * this.ease) / this.chain)); }

  /** The first round, into the ring. */
  start(tall: High = 'dc') {
    const s = this.b.g.params.stitches[tall].height, arc = arcAt(this.b.g, s), sts = this.place(this.look(s, arc), arc), gaps = sts.map((p, i) => Math.min(3, this.between((i + 1 < sts.length ? sts[i + 1].x : 1) * arc - p.x * arc)));
    const items: Item[] = [];
    sts.forEach((_, i) => { items.push(st(tall)); if (gaps[i]) items.push(chs(gaps[i])); });
    this.b.put([inRing(...items)]); this.row = { sts, gaps }; this.k++;
  }
  private look(s: number, arc: number): RowAt { return { k: this.k, s, lat: s / (Math.PI * this.b.g.R), room: arc / this.wide }; }

  /** The next round. */
  next(tall: High = 'dc') {
    const below = this.row!, s = this.s + this.b.g.params.stitches[tall].height, arc = arcAt(this.b.g, Math.min(s, this.b.end)), r = this.look(s, arc), sts = this.place(r, arc);
    const gaps = sts.map((p, i) => (i + 1 < sts.length && sts[i + 1].line === p.line && sts[i + 1].col === p.col + 1 ? 0 : this.between(((i + 1 < sts.length ? sts[i + 1].x : 1) - p.x) * arc)));
    // the places below, in order: each stitch, and the loop after it if there is one
    const places: { st?: Stitch; len?: number; from: number; to: number }[] = [];
    below.sts.forEach((p, i) => { places.push({ st: p, from: p.x, to: p.x }); if (below.gaps[i]) places.push({ len: below.gaps[i], from: p.x, to: i + 1 < below.sts.length ? below.sts[i + 1].x : 1 }); });
    const own = new Map(places.flatMap((p, i) => (p.st ? [[`${p.st.line} ${p.st.col}`, i] as const] : []))), used = new Set(sts.flatMap((p) => own.get(`${p.line} ${this.lines[p.line].shell ? 0 : p.col}`) ?? []));
    const reach = (0.62 * this.wide) / arcAt(this.b.g, this.s);
    let at = 0;
    const into = sts.map((p): number => {
      const mid = this.lines[p.line].shell ? own.get(`${p.line} 0`) : undefined;
      if (mid !== undefined) { at = mid + 1; return mid; }
      const same = own.get(`${p.line} ${p.col}`);
      if (same !== undefined && same >= at) { at = same + 1; return same; }
      // a stitch below that nobody else takes, right under it; else the loop it lies over
      let best = -1, off = reach;
      for (let i = at; i < places.length; i++) if (places[i].st && !used.has(i)) { const d = Math.abs(places[i].from - p.x); if (d < off) { off = d; best = i; } }
      if (best >= 0) { used.add(best); at = best + 1; return best; }
      for (let i = Math.max(0, at - 1); i < places.length; i++) if (places[i].len && places[i].from - 1e-9 <= p.x && p.x <= places[i].to + 1e-9) { at = i; return i; }
      throw new BallError('A stitch has no place in the round below.');
    });
    const ops: Op[] = []; let done = 0;
    const pass = (to: number) => { for (; done < to; done++) ops.push(places[done].st ? skSt(1) : skSp(places[done].len!)); };
    for (let i = 0; i < sts.length;) {
      const t = into[i];
      pass(t); done = t + 1;
      if (places[t].st && this.lines[sts[i].line].shell) { const from = i; while (i < sts.length && into[i] === t) i++; ops.push(i - from > 1 ? inSt(st(tall, i - from)) : each(tall, 1)); if (gaps[i - 1]) ops.push(ch(gaps[i - 1])); continue; }
      if (places[t].st) { ops.push(this.lines[sts[i].line].bead?.(r) ? inSt(of(PUFF)) : each(tall, 1)); if (gaps[i]) ops.push(ch(gaps[i])); i++; continue; }
      const items: Item[] = []; let last = 0;
      for (; i < sts.length && into[i] === t; i++) { if (last) items.push(chs(last)); const p = items[items.length - 1]; if (p?.k === 'st') p.n++; else items.push(st(tall)); last = gaps[i]; }
      ops.push(inSp(places[t].len!, ...items)); if (last) ops.push(ch(last));
    }
    pass(places.length);
    this.b.put(tidy(ops)); this.row = { sts, gaps }; this.k++;
  }

  /** A close round, a hoop: a stitch in every stitch, and as many in every loop as there is room for. */
  hoop(tall: High = 'dc') {
    const below = this.row!, s = this.s + this.b.g.params.stitches[tall].height, arc = arcAt(this.b.g, Math.min(s, this.b.end)), ops: Op[] = []; let n = 0;
    below.sts.forEach((p, i) => { ops.push(each(tall, 1)); n++; const len = below.gaps[i]; if (len) { const d = ((i + 1 < below.sts.length ? below.sts[i + 1].x : 1) - p.x) * arc, m = Math.max(1, Math.round(d / this.wide) - 1); ops.push(inSp(len, st(tall, m))); n += m; } });
    this.b.put(tidy(ops)); this.row = { sts: range(0, n - 1).map((col) => ({ line: 0, col, x: col / n })), gaps: new Array<number>(n).fill(0) }; this.k++;
  }
  get left() { return this.b.left; }
  /** The last round of a whole ball: one stitch to a repeat, ready to be drawn up. */
  shut() {
    const sts = this.b.tier.spots.filter((x) => x.e.kind === 'st').length, sps = this.b.tier.spots.flatMap((x) => (x.e.kind === 'sp' ? [x.e.len] : []));
    if (sts !== 1 || sps.length > 1) throw new BallError('The other pole does not close.');
    this.b.put([each('dc', 1), ...sps.map((l) => skSp(l))]);
    if (Math.abs(this.b.left - 1.5) > 5) throw new BallError('The other pole is not met.');
  }
}
