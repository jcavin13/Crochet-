/**
 * Figures on a ball: solid shapes between thin uprights, with chains straight across from one to the next. Every stitch of a round
 * has its place on the ball, and the chains between two of them are counted from the room there is, so that a figure keeps its shape
 * at every latitude and in every size.
 */
import type { Item, Op } from '../generate/types';
import { Build, range } from './build';
import { arcAt } from './model';
import { BallError } from './types';
import { ch, chs, each, inRing, inSp, inSt, of, PUFF, skSp, skSt, st, tidy, tog } from './weave';

export type High = 'dc' | 'tr';
/** The round to be made: its number from 0, how far from the pole it comes, that as a share of the way to the other pole, and the room for one repeat in stitches. */
export interface RowAt { k: number; s: number; lat: number; room: number }
/** An upright or a figure. */
export interface Line {
  /** Where in the repeat its middle stands, 0 to 1. */
  x: number;
  /** Which stitches it has in a round, counted from the middle; one alone is an upright; none: it is not there. The first line always has its middle one: the repeat begins there. */
  at: (r: RowAt) => readonly number[];
  /** A puff instead of an upright in this round. */
  bead?: (r: RowAt) => boolean;
  /** All its stitches go into the middle one of the round below: a shell. */
  shell?: boolean;
}

/** An odd number of stitches side by side, `n` or a little fewer, the middle one at 0. */
export const span = (n: number): number[] => { const h = Math.floor((Math.max(1, Math.round(n)) - 1) / 2); return range(-h, h); };
/** Any number, `n` or a little fewer: an even one has a stitch more after the middle. */
export const block = (n: number): number[] => { const m = Math.max(1, Math.floor(n + 1e-9)); return range(-Math.floor((m - 1) / 2), Math.floor(m / 2)); };

/** A stitch of a line; `x`: its place round the ball, in repeats. */
interface Stitch { line: number; col: number; x: number }
interface Row { sts: Stitch[]; /** chains after each stitch, 0: none */ gaps: number[]; /** a close round: its stitches belong to no line */ hoop?: boolean }
/** A place to work into: a stitch, or the loop between two. */
interface Place { st?: Stitch; len?: number; from: number; to: number }

export class Chart {
  private row: Row = { sts: [], gaps: [] };
  private k = 0;
  /**
   * `sharp`: a figure that gets narrower takes its last stitches together with the ones it leaves, so that its edge runs straight; else they are passed over.
   * `ease`: chains a little longer than the room, so that the uprights are not pulled. `clear`: an upright nearer to a figure than this is left out, mm.
   * `holes`: a hole in a figure, a window in a house, is closed by stitches in its loop, not by more in the stitches beside it.
   */
  constructor(readonly b: Build, readonly lines: readonly Line[], readonly ease = 1.06, readonly clear = 3.6, readonly sharp = true, readonly holes = false) {}
  private get wide() { return this.b.g.params.stitches.dc.width; }
  private look(s: number, arc: number): RowAt { return { k: this.k, s, lat: this.b.lat(s), room: arc / this.wide }; }
  private reach(tall: High | 'puff') { const s = this.b.s + this.b.g.params.stitches[tall].height; return { s, arc: arcAt(this.b.g, Math.min(s, this.b.end)) }; }

  /** The stitches of a round in working order, from the place where the round below begins. */
  private place(r: RowAt, arc: number): Stitch[] {
    const w = this.wide / arc, all: (Stitch & { post: boolean })[] = [];
    this.lines.forEach((l, line) => { const cols = l.at(r); for (const col of cols) all.push({ line, col, x: l.x + col * w, post: cols.length === 1 }); });
    const near = (a: number, b: number) => { const d = a - b; return Math.abs(d - Math.round(d)) * arc; };
    const kept = all.filter((p) => !p.post || !p.line || !all.some((q) => q.line !== p.line && near(p.x, q.x) < this.clear + this.wide && (!q.post || q.line < p.line)));
    // the repeat begins with the first line, where the one below did: at the left edge of its figure, or in the middle once the figure has spread to both sides at one go
    const own = kept.filter((p) => !p.line).sort((a, b) => a.col - b.col), before = this.row.sts[0]?.col, edge = before === undefined || (!this.row.hoop && !this.row.sts.some((p) => !p.line && p.col < before));
    const first = edge && own[0]?.col >= (before ?? 0) - 2 ? own[0] : own.find((p) => p.col >= (this.row.hoop ? 0 : before));
    if (!first) throw new BallError('The repeat has no beginning.');
    for (const p of kept) p.x -= Math.floor(p.x - first.x + 1e-9);
    kept.sort((a, b) => a.x - b.x);
    kept.forEach((a, i) => { const c = kept[(i + 1) % kept.length], d = (c.x + (i + 1 === kept.length ? 1 : 0) - a.x) * arc; if (kept.length > 1 && d < 0.93 * this.wide) throw new BallError('Two figures run into each other.'); });
    return kept.map(({ line, col, x }) => ({ line, col, x }));
  }
  /** Chains after each stitch; none where the next one stands beside it. */
  private links(sts: readonly Stitch[], arc: number): number[] {
    const chain = this.b.g.params.stitches.ch.width, room = sts.map((p, i) => {
      const q = sts[i + 1] ?? { ...sts[0], x: sts[0].x + 1 }, gap = (q.x - p.x) * arc - this.wide;
      return (q.line === p.line && q.col === p.col + 1 && sts.length > 1) || gap < 0.55 * this.wide ? 0 : (gap * this.ease) / chain;
    });
    const out = room.map((x) => (x ? Math.max(1, Math.round(x)) : 0));
    // rounded down everywhere a round of wide figures comes out too tight: then the loops that lost most get one more, those on either side of a figure together
    while (out.some((c) => c) && sts.length * this.wide + out.reduce((n, c) => n + c, 0) * chain < 1.01 * arc) { const lack = room.map((x, i) => (x ? x - out[i] : -9)), most = Math.max(...lack); lack.forEach((x, i) => { if (x > most - 0.2) out[i]++; }); }
    return out;
  }
  private done(ops: Op[], row: Row) { this.b.put(tidy(ops)); this.row = row; this.k++; }

  /** The first round, into the ring. */
  start(tall: High = 'dc') {
    const { s, arc } = this.reach(tall), sts = this.place(this.look(s, arc), arc), gaps = this.links(sts, arc).map((c) => Math.min(3, c));
    this.done([inRing(...sts.flatMap((_, i): Item[] => [st(tall), ...(gaps[i] ? [chs(gaps[i])] : [])]))], { sts, gaps });
  }

  /** Goes on over a close round that is there already (core/form: a sleeve begins with one, or the round of a star). */
  over() {
    const sts = this.b.tier.spots, n = sts.length, x = this.row.sts[0]?.x ?? 0;
    if (sts.some((p) => p.e.kind !== 'st')) throw new BallError('That round has loops.');
    this.row = { sts: range(0, n - 1).map((col) => ({ line: 0, col, x: x + col / n })), gaps: new Array<number>(n).fill(0), hoop: true }; this.k = this.b.rounds.length;
  }
  /** The next round. */
  next(tall: High = 'dc') {
    // (a round of nothing but puffs is lower)
    const at = this.reach(tall), low = this.lines.every((l) => { const r = this.look(at.s, at.arc); return !l.at(r).length || l.bead?.(r); }), { s, arc } = low ? this.reach('puff') : at, r = this.look(s, arc), sts = this.place(r, arc), gaps = this.links(sts, arc), into = this.into(sts), places = this.places();
    const ops: Op[] = []; let done = 0;
    const pass = (to: number) => { for (; done < to; done++) ops.push(places[done].st ? skSt(1) : skSp(places[done].len!)); };
    // stitches of the same figure below, one or two, that are left out right beside place t (`way`: before or after it)
    const left = (t: number, way: 1 | -1) => { let n = 0; for (let q = t + way; places[q]?.st && places[q].st!.line === places[t].st?.line && !into.includes(q); q += way) n++; return n; };
    for (let i = 0; i < sts.length;) {
      const line = this.lines[sts[i].line];
      if (this.sharp && !line.shell && !line.bead?.(r) && !this.row.hoop && places[into[i]].st?.line === sts[i].line && into[i + 1] !== into[i]) {
        const before = left(into[i], -1), after = left(into[i], 1);
        if (before + after && before < 3 && after < 3) { pass(into[i] - before); ops.push(tog(tall, 1 + before + after)); done = into[i] + after + 1; if (gaps[i]) ops.push(ch(gaps[i])); i++; continue; }
      }
      const t = into[i], items: Item[] = [], bead = line.bead?.(r); let link = 0;
      pass(t); done = t + 1;
      for (; i < sts.length && into[i] === t; i++) { if (link) items.push(chs(link)); const p = items[items.length - 1]; if (p?.k === 'st') p.n++; else items.push(bead ? of(PUFF) : st(tall)); link = gaps[i]; }
      ops.push(places[t].len ? inSp(places[t].len, ...items) : bead || items.length > 1 || (items[0] as { n: number }).n > 1 ? inSt(...items) : each(tall, 1));
      if (link) ops.push(ch(link));
    }
    pass(places.length);
    this.done(ops, { sts, gaps });
  }
  /** The places of the round below, in order. */
  private places(): Place[] {
    const { sts, gaps } = this.row;
    return sts.flatMap((p, i): Place[] => [{ st: p, from: p.x, to: p.x }, ...(gaps[i] ? [{ len: gaps[i], from: p.x, to: sts[i + 1]?.x ?? sts[0].x + 1 }] : [])]);
  }
  /** Which place each stitch goes into. */
  private into(sts: readonly Stitch[]): number[] {
    const places = this.places(), key = (line: number, col: number) => `${line} ${col}`, own = new Map(places.flatMap((p, i) => (p.st && !(this.row.hoop && p.st.col) ? [[key(p.st.line, p.st.col), i] as const] : [])));
    // its own stitch below, or the middle one for a shell. A figure that grows by one or two on either side has them in the stitch at its edge, which keeps the edge sharp; one that begins at one go has them in the loops
    const ends = (xs: readonly Stitch[], line: number) => { const cols = xs.filter((p) => p.line === line).map((p) => p.col); return [Math.min(...cols), Math.max(...cols)]; };
    const slow = this.lines.map((_, l) => { const [a, z] = ends(this.row.sts, l), [c, y] = ends(sts, l); return !this.row.hoop && a - c <= 2 && y - z <= 2; });
    const inside = this.lines.map((_, l) => ends(this.row.sts, l)), gap = (p: Stitch) => this.holes && !own.has(key(p.line, p.col)) && p.col > inside[p.line][0] && p.col < inside[p.line][1];
    const home = (p: Stitch) => gap(p) ? undefined : (this.lines[p.line].shell ? own.get(key(p.line, 0)) : [0, ...(slow[p.line] ? [1, -1, 2, -2] : [])].map((d) => own.get(key(p.line, p.col + d))).find((x) => x !== undefined));
    const taken = new Set(sts.flatMap((p) => home(p) ?? [])), reach = (0.62 * this.wide) / arcAt(this.b.g, this.b.s);
    let at = 0, last = -1;
    return sts.map((p): number => {
      const same = home(p);
      if (same !== undefined && (same >= at || same === last)) { at = same + 1; last = same; return same; }
      // a stitch below that nobody else takes, right under it; else the loop it lies over
      let best = -1, off = reach;
      for (let i = at; i < places.length; i++) if (places[i].st && !taken.has(i)) { const d = Math.abs(places[i].from - p.x); if (d < off) { off = d; best = i; } }
      if (best >= 0) { taken.add(best); at = best + 1; return best; }
      for (let i = Math.max(0, at - 1); i < places.length; i++) if (places[i].len && places[i].from - 1e-9 <= p.x && p.x <= places[i].to + 1e-9) { at = i; return i; }
      throw new BallError('A stitch has no place in the round below.');
    });
  }

  /** A close round, a hoop: a stitch in every stitch, and as many in every loop as there is room for. */
  hoop(tall: High = 'dc') {
    const { arc } = this.reach(tall), ops: Op[] = []; let n = 0;
    for (const p of this.places()) {
      if (p.st) { ops.push(each(tall, 1)); n++; continue; }
      const m = Math.max(1, Math.round(((p.to - p.from) * arc) / this.wide) - 1); ops.push(inSp(p.len!, st(tall, m))); n += m;
    }
    const x = this.row.sts[0].x;
    this.done(ops, { sts: range(0, n - 1).map((col) => ({ line: 0, col, x: x + col / n })), gaps: new Array<number>(n).fill(0), hoop: true });
  }
  get left() { return this.b.left; }
  /** The last round of a whole ball: one stitch to a repeat, ready to be drawn up. */
  shut() {
    const { sts, gaps } = this.row;
    if (sts.length !== 1) throw new BallError('The far end does not close.');
    this.b.put([each('dc', 1), ...(gaps[0] ? [skSp(gaps[0])] : [])]);
    if (Math.abs(this.b.left - 1.5) > 5) throw new BallError('The rounds do not come out at the far end.');
  }
}
