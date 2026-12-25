/**
 * The instructions of one round, word by word, into the loose tree of `tree.ts`. Whatever is not
 * recognised becomes an `unknown` (it has stitch words in it) or a `note` (it has none): no word is
 * dropped in silence, except the few in `FILL` that carry nothing.
 */
import type { Counts, Extent, Item, Loop, Times, Unit, Where } from './tree';
import type { Place as Span } from './types';
import { isP, isW, stitchy, STITCHES, type Tok } from './words';

const FILL = new Set(['then', 'and', 'now', 'also', 'work', 'works', 'worked', 'make', 'place', 'put', 'just', 'loosely', 'the', 'a', 'an', 'crochet', 'again', 'so', 'finally', 'one', 'do', 'complete', 'have', 'only', 'regular', 'normal', 'normally', 'simply', 'another', 'your', 'made']);
const THE = new Set(['the', 'a', 'an', 'your', 'this', 'that', 'very', 'same2', 'both']);
const NOTE_START = new Set(['stuff', 'stuffing', 'insert', 'add', 'attach', 'sew', 'weave', 'leave', 'leaving', 'use', 'using', 'mark', 'marking', 'move', 'moving', 'pm', 'embroider', 'block', 'glue', 'pull', 'tighten', 'hide', 'secure', 'thread', 'adjust', 'being', 'taking', 'careful', 'making', 'be', 'this', 'these', 'you', 'note', 'tip', 'flatten', 'fold', 'press', 'eyes', 'pinch', 'remember', "don't", 'it', 'if', 'for', 'repositioning', 'i', 'we', 'my', 'enjoy', 'done', 'finished', 'optional', 'optionally', 'position', 'draw', 'when', 'as', 'to', 'optional:', 'cut', 'trim', 'gather', 'sewing', 'take', 'see', 'will', 'should', 'continue', 'go', 'keep', 'counts', 'count', 'finish', 'end', 'your']);

export interface PhraseContext {
  /** names defined in the pattern ("shell", "beg cl") are already single `special` tokens */
  /** does a colour start at this word? */
  colour(t: Tok[], i: number): { key: string; len: number } | undefined;
  /** the stitch meant by "MR 6" */
  main?: string;
}

/** makes or uses stitches */
const works = (x: Item): boolean => ['st', 'tog', 'inc', 'special', 'group'].includes(x.i) && !(x.i === 'st' && x.st === 'slst' && x.where?.p !== 'next');

export class Phrases {
  private i = 0;
  /** `loop` said for all that follows ("Working in back loops only:") */
  constructor(private t: Tok[], private ctx: PhraseContext) { this.lim = t.length; }

  static read(t: Tok[], ctx: PhraseContext): Item[] {
    const p = new Phrases(t, ctx);
    return p.seq(t.length);
  }

  // --- small helpers -------------------------------------------------------------------------

  /** no word behind this one may be looked at: the end of the bracket or the starred part being read */
  private lim: number;
  private get c(): Tok | undefined { return this.i < this.lim ? this.t[this.i] : undefined; }
  private peek(k = 1): Tok | undefined { return this.i + k < this.lim ? this.t[this.i + k] : undefined; }
  private span(from: number, to = this.i): Span {
    const a = this.t[from] ?? this.t[this.t.length - 1], b = this.t[Math.max(from, to - 1)] ?? a;
    return { line: a.line, start: a.start, end: b.line === a.line ? b.end : this.lastOnLine(from, to) };
  }
  private lastOnLine(from: number, to: number): number {
    let e = this.t[from].end;
    for (let k = from; k < to; k++) if (this.t[k].line === this.t[from].line) e = this.t[k].end;
    return e;
  }
  private text(from: number, to: number): string {
    let s = '';
    for (let k = from; k < to; k++) s += (k > from && !(this.t[k].tight && this.t[k - 1].line === this.t[k].line) ? ' ' : '') + this.t[k].raw;
    return s;
  }
  private eatThe(): void { while (this.c && this.c.k !== 'p' && THE.has(this.c.v)) this.i++; }
  private eat(...v: string[]): boolean { if (isW(this.c, ...v)) { this.i++; return true; } return false; }

  // --- a sequence ----------------------------------------------------------------------------

  /** Items up to token `end`. */
  private seq(end: number): Item[] {
    const lim = this.lim;
    this.lim = Math.min(lim, end);
    try { return this.run(end); } finally { this.lim = lim; }
  }

  private run(end: number): Item[] {
    const out: Item[] = [];
    let guard = 0;
    /** where the sentence being read begins in `out` */
    let cut = 0;
    /** the same for a semicolon: "ch 1, sc in same st; sc 2, inc around", but also "sc 2; inc around" */
    let semi = 0;
    while (this.i < end && guard++ < 5000) {
      const c = this.c!;
      if (c.k === 'p' && c.v === '.') cut = semi = out.length;
      if (c.k === 'p' && c.v === ';') semi = out.length;
      if (c.k === 'p' && [',', ';', '.', ':', '-', '–', '=', '/', '"', '|', ')', ']', '$', '%', '^', '@', '!', '?'].includes(c.v)) { this.i++; continue; }
      const from = this.i;
      const lone = this.loneTail(end, out, cut, semi);
      if (lone) { out.splice(lone.start, out.length, lone.item); continue; }
      this.tail = undefined;
      const got = this.item(end, out);
      const tail = this.tail as { bare: Item; times: Times } | undefined;
      this.tail = undefined;
      if (got && tail && got.length === 1) {
        // "sc 2, inc around", "sc 2, dec x6": the list over and over, or only its last stitch? The round below tells
        let start = this.listStart(out, semi);
        // nothing between the semicolon and this one: then it only separates the stitches of the list
        if (semi > cut && !out.slice(start).some(works)) start = this.listStart(out, cut);
        // "sc in first st, dc across": the first one is worked once
        const b = tail.bare, more = b.i === 'inc' || b.i === 'tog' || (b.i === 'st' && (b.n ?? 1) > 1 && !!b.where);
        if (!more) for (let k = out.length - 1; k >= start; k--) { const x = out[k]; if ('where' in x && x.where?.p === 'first') { start = k + 1; break; } }
        const list = out.slice(start);
        if (list.some(works) && this.i > from) {
          const r: Item = { i: 'rep', items: [...list, tail.bare], times: tail.times, whole: true, alt: [...list, got[0]], at: { ...list[0].at, end: got[0].at.line === list[0].at.line ? got[0].at.end : list[0].at.end } };
          const e = this.ending(end); if (e) r.ending = e;
          out.splice(start, out.length, r);
          continue;
        }
      }
      if (got) {
        if (this.i <= from) this.i = from + 1;
        // "3 dc in each space between groups around": one after the other
        for (const g of got) if ('where' in g && g.where?.p === 'between' && g.where.each) { const { each: _e, ...where } = g.where; void _e; out.push({ i: 'rep', items: [{ ...g, where } as Item], times: { ext: {} }, at: g.at }); } else out.push(g);
        continue;
      }
      this.i = from;
      if (c.k !== 'p' && FILL.has(c.v) && this.i + 1 < end) { this.i++; continue; }
      if (c.k !== 'p' && FILL.has(c.v)) { this.i++; if (['made', 'only', 'then', 'and', 'loosely', 'again', 'the'].includes(c.v)) continue; this.i = from; }
      this.i = from;
      this.lost(end, out);
    }
    return out;
  }

  /** the repeat words that hung on the last stitch read, without a star or brackets round it */
  private tail: { bare: Item; times: Times } | undefined;

  /** The plain list at the end of what has been read: "ch 1, sc in same st, | sc 2, inc". */
  private listStart(out: Item[], cut: number): number {
    let a = Math.min(cut, out.length);
    const closes = (x: Item): boolean => ['rep', 'join', 'turn', 'mr', 'close', 'fo', 'like', 'otherside', 'from', 'lastin', 'cut'].includes(x.i)
      || ('where' in x && !!x.where && (x.where.p === 'each' || x.where.p === 'same' || x.where.p === 'hook' || x.where.p === 'ring' || x.where.p === 'last' || x.where.p === 'tch'));
    for (let k = out.length - 1; k >= a; k--) if (closes(out[k])) { a = k + 1; break; }
    while (a < out.length && !works(out[a]) && out[a].i !== 'skip') a++;
    // the chain that starts the round is not part of the list; one behind a stitch is
    return a;
  }

  /** "…, 2 sc in next st, around", "…, sk 1 st to end", "…, inc, 6 times": repeat words that stand alone. */
  private loneTail(end: number, out: Item[], cut: number, semi = cut): { start: number; item: Item } | undefined {
    const from = this.i;
    const c = this.c;
    if (!c || c.k === 'p' || !out.length) return undefined;
    // ("sc 2; inc; around": nothing behind the last semicolon)
    if (semi >= out.length) semi = cut;
    let start = this.listStart(out, semi);
    if (!out.slice(start).some(works)) return undefined;
    // "6 sc; inc, around": one stitch behind the semicolon is hardly the whole list
    const near = start, far = this.listStart(out, cut);
    if (semi > cut && out.slice(start).filter(works).length === 1 && out.slice(far, start).some(works)) start = far;
    let times: Times | undefined;
    if (isW(c, 'around', 'across', 'to', 'until', 'till', 'til', 'all') && this.isExtent()) times = { ext: this.extent()! };
    else if ((c.k === 'num' && isW(this.peek(), 'times', 'x') && !(this.peek(2)?.k === 'stitch')) || (isW(c, 'x') && this.peek()?.k === 'num') || isW(c, 'twice')) times = this.times(false);
    if (!times || (this.i < end && this.c && !(this.c.k === 'p' && !['(', '[', '*', '-', '–'].includes(this.c.v)) && !isW(this.c, 'and', 'then', 'join', 'turn', 'ending', 'end', 'fo'))) { this.i = from; return undefined; }
    const items = out.slice(start);
    const at = { ...items[0].at, end: this.t[this.i - 1].line === items[0].at.line ? this.t[this.i - 1].end : items[0].at.end };
    const item: Item = { i: 'rep', items, times, whole: true, ...(start < near ? { alt: [...out.slice(start, near), { i: 'rep' as const, items: out.slice(near), times, whole: true, at }] } : {}), at: { ...items[0].at, end: this.t[this.i - 1].line === items[0].at.line ? this.t[this.i - 1].end : items[0].at.end } };
    const e = this.ending(end); if (e) item.ending = e;
    return { start, item };
  }

  /** Words that are no instruction: up to the next separator. */
  private lost(end: number, out: Item[]): void {
    const from = this.i;
    const quiet = this.c && this.c.k !== 'p' && NOTE_START.has(this.c.v) && !isW(this.c, 'for', 'now');
    let depth = 0;
    while (this.i < end) {
      const c = this.c!;
      // "pull tight and ss to first dc"
      if (quiet && depth === 0 && this.i > from && isW(c, 'and') && ((this.peek()?.k === 'stitch' && this.peek()!.v === 'slst') || isW(this.peek(), 'join', 'fo'))) break;
      if (c.k === 'p') {
        if (c.v === '(' || c.v === '[') depth++;
        else if (c.v === ')' || c.v === ']') { if (depth === 0) break; depth--; } else if (depth === 0 && this.i > from && (c.v === ',' || c.v === ';' || c.v === '.' || c.v === '*' || c.v === '**')) break;
      }
      // "commence with 6 ch", "now for the petals ch 3": the instruction inside is still one
      if (depth === 0 && this.i > from && !quiet && ((c.k === 'num' && (this.peek()?.k === 'stitch' || (isW(this.peek(), 'ch') && !isW(this.peek(2), 'sp', 'lp')))) || (isW(c, 'ch') && this.peek()?.k === 'num' && !isW(this.peek(2), 'sp', 'lp') && !isW(this.t[this.i - 1], 'of', 'in', 'to')))) break;
      this.i++;
    }
    if (this.i === from) this.i++;
    const words = this.t.slice(from, this.i);
    // a sentence that is no instruction is kept whole: "Put the kettle on"
    let whole = from;
    while (whole > 0 && this.t[whole - 1].k === 'word' && FILL.has(this.t[whole - 1].v)) whole--;
    if (whole > 0 && !(this.t[whole - 1].k === 'p' && ['.', '!', '?'].includes(this.t[whole - 1].v))) whole = from;
    const text = this.text(whole, this.i);
    const noStitch = !words.some(stitchy) && !(words.some((x) => isW(x, 'st', 'sp', 'corner')) && words.some((x) => isW(x, 'each', 'next', 'same')) && !(words[0].k !== 'p' && ['mark', 'marking', 'move', 'pm', 'insert', 'place', 'sew', 'use'].includes(words[0].v)));
    const starts = words[0] && words[0].k !== 'p' && NOTE_START.has(words[0].v);
    // words that hang on a stitch without a comma say something about it: not a note
    const last = out[out.length - 1];
    const ownLine = from > 0 && this.t[from].line !== this.t[from - 1].line && noStitch && !words.some((x) => x.k === 'num' || isW(x, 'st', 'sp', 'ring', 'ch', 'corner', 'each', 'next', 'times', 'side'));
    if (from > 0 && this.t[from - 1].k !== 'p' && !ownLine && last && ['st', 'tog', 'inc', 'special', 'group', 'rep', 'ch', 'skip'].includes(last.i) && !starts && !isW(words[0], 'evenly', 'loosely', 'total', 'made')) { out.push({ i: 'unknown', text, at: this.span(from) }); return; }
    const prev = out[out.length - 1];
    if (prev && prev.i === 'note' && this.t[from - 1]?.v !== '.' && noStitch) { prev.text += `, ${text}`; return; }
    // "continue in pattern", "keep increasing as established": work to do that is not written out
    const goOn = isW(words[0], 'continue', 'keep', 'carry', 'continuing') && words.some((x) => /^(?:pattern|established|increas\w*|decreas\w*|inc|dec|way|manner|same|before)$/.test(x.v));
    const howLong = isW(words[0], 'for') && words.some((x, k) => x.k === 'num' && isW(words[k + 1], 'rnd', 'row', 'more'));
    const note = !goOn && !howLong && (noStitch || (starts && !words.some((w) => w.k === 'tog' || w.k === 'inc' || w.k === 'special') && !words.some((w, k) => w.k === 'stitch' && (words[k - 1]?.k === 'num' || words[k + 1]?.k === 'num' || isW(words[k + 1], 'in')))));
    // words nobody expects in the middle of a round: kept, and said
    const odd = note && !starts && from > 0 && whole === from && !(this.t[from - 1].k === 'p' && ['.', '!', '?', '('].includes(this.t[from - 1].v)) && !isW(words[0], 'evenly', 'loosely', 'total', 'made', 'in', 'on', 'with', 'from', 'of', 'by');
    out.push(note ? { i: 'note', text, ...(odd ? { odd: true as const } : {}), at: this.span(from) } : { i: 'unknown', text, at: this.span(from) });
  }

  // --- one instruction -----------------------------------------------------------------------

  /**
   * "double every 2nd st", "inc in every 3rd stitch", "2 sc in every 4th st", "decrease every 4th and 5th st": plain
   * stitches up to that one. "Decrease every 4th st" says one stitch of the two and is left alone.
   */
  private everyNth(): Item[] | undefined {
    const from = this.i, t = this.t;
    let j = from;
    const a = t[j], main = this.ctx.main ?? 'sc';
    let turn: Item | undefined, less = false, joined = false;
    if (a.k === 'num' && a.n === 1 && t[j + 1]?.k === 'inc') j++;
    if (t[j].k === 'inc') { less = t[j].v === 'dec'; turn = { i: 'inc', dir: t[j].v as 'inc' | 'dec', ...(t[j].base ? { base: t[j].base } : {}), at: this.span(from) }; j++; }
    else if (t[j].k === 'tog' && t[j].n === 2) { less = true; turn = { i: 'tog', st: t[j].v, legs: 2, at: this.span(from) }; j++; }
    else if (a.k === 'num' && a.n === 2 && t[j + 1]?.k === 'stitch' && t[j + 1].v === main && main === (t[j + 1].v === 'dc' ? 'dc' : 'sc') && !t[j + 1].post) { turn = { i: 'inc', dir: 'inc', base: t[j + 1].v, at: this.span(from) }; j += 2; }
    else if (isW(a, 'crochet', 'work', 'knit', 'take') || (a.k === 'stitch' && a.v === main && !a.post)) { less = joined = true; turn = { i: 'inc', dir: 'dec', at: this.span(from) }; j++; }
    // (the word "crochet" has been passed over)
    else if (isW(a, 'each') && j > 0 && isW(t[j - 1], 'crochet', 'work', 'knit', 'take')) { less = joined = true; turn = { i: 'inc', dir: 'dec', at: this.span(from) }; }
    if (!turn) return undefined;
    if (isW(t[j], 'in', 'on')) j++;
    if (isW(t[j], 'the')) j++;
    if (!isW(t[j], 'each')) return undefined;
    j++;
    let n: number | undefined, two: number | undefined;
    if (isW(t[j], 'other') && !less) { n = 2; j++; } else if (t[j]?.k === 'ord') { n = t[j].n!; j++; }
    if (n === undefined || n < 2 || n > 60) return undefined;
    if (isW(t[j], 'st')) j++;
    if (isW(t[j], 'and') && t[j + 1]?.k === 'ord') { two = t[j + 1].n!; j += 2; if (isW(t[j], 'st')) j++; }
    if (t[j]?.k === 'stitch' && t[j].v !== 'slst' && !(t[j + 1]?.k === 'num')) { j++; if (isW(t[j], 'st')) j++; }
    if (isW(t[j], 'tog')) { if (!less) return undefined; j++; } else if (joined) return undefined;
    // "every 3rd round" is another thing, and one number alone leaves open which two are taken together
    if (isW(t[j], 'rnd', 'row') || (less ? two !== n + 1 : two !== undefined)) return undefined;
    this.i = j;
    const plain = n - 1;
    const ext = this.extent() ?? {};
    return [{ i: 'rep', items: [{ i: 'st', st: main, where: { p: 'next', n: plain, unit: { u: 'any' } }, at: this.span(from) }, turn], times: { ext }, whole: true, nth: [n, ...(two !== undefined ? [two] : []), ...(turn.i === 'inc' && turn.base ? [2] : [])], at: this.span(from) }];
  }

  private item(end: number, before: Item[]): Item[] | undefined {
    const from = this.i;
    while (this.c && this.c.k !== 'p' && FILL.has(this.c.v) && this.c.k === 'word' && this.i + 1 < end) this.i++;
    const c = this.c;
    if (!c || this.i >= end) return undefined;
    const at = (): Span => this.span(from);
    if (c.k === 'p') {
      if (c.v === '*' || c.v === '**') return this.star(end, before);
      if (c.v === '(' || c.v === '[') return this.bracket(end, before);
      return undefined;
    }
    const w = c.v;
    const nth = this.everyNth();
    if (nth) return nth;

    // "6 times (1 dc, 3 ch) into the ring"
    if (c.k === 'num' && isW(this.peek(), 'times') && (isP(this.peek(2), '(') || isP(this.peek(2), '['))) {
      const n = c.n!;
      this.i += 2;
      const got = this.bracket(end, before);
      const g = got?.length === 1 ? got[0] : undefined;
      if (g && g.i === 'group') {
        const items: Item[] = g.where?.p === 'ring' || !g.where ? g.items.map((x) => ((x.i === 'st' || x.i === 'tog' || x.i === 'special' || x.i === 'group') && !x.where && g.where ? { ...x, where: { ...g.where } } as Item : x)) : [g];
        return [{ i: 'rep', items, times: { n }, at: at() }];
      }
      this.i = from;
    }

    // "Working back down the chain: sl st in 2nd ch from hook, …": says how, not what
    if (isW(this.t[from], 'work', 'working', 'back', 'going', 'go', 'now')) {
      let k = from; while (k < end && k < from + 9 && this.t[k].k !== 'p') k++;
      const lead = this.t.slice(from, k);
      if (k < end && (isP(this.t[k], ':') || isP(this.t[k], ',')) && lead.some((x) => isW(x, 'ch', 'begch')) && lead.some((x) => isW(x, 'back', 'down', 'along', 'up')) && !lead.some((x) => x.k === 'num' || x.k === 'ord' || x.k === 'stitch' || isW(x, 'side', 'each', 'other', 'opposite', 'next', 'bottom'))) { this.i = k + 1; return []; }
    }

    // "a shell of 5 dc in next st", "a cluster of (dc, ch 1, dc)": what it is made of is said
    if (c.k === 'special' && isW(this.peek(), 'of') && this.peek(2) && (this.peek(2)!.k === 'num' || isP(this.peek(2), '(')) && (c.v === 'shell' || c.v === 'vst')) {
      this.i += 2;
      const got = this.item(end, before);
      if (got && got.length === 1 && (got[0].i === 'st' || got[0].i === 'group')) { got[0].at = at(); return got; }
      this.i = from; while (this.c !== c) this.i++;
    }

    // the magic ring
    if (w === 'mr' || (w === 'mc' && !this.ctx.colour(this.t, this.i)) || (w === 'magic')) {
      this.i++;
      // "MR 6", "MC 6 (6)"
      if (this.c?.k === 'num' && this.c.n! > 1 && this.c.n! < 60 && (!this.peek() || (this.peek()!.k === 'p' && !['-', '–', '*'].includes(this.peek()!.v)))) { const ring = at(), n = this.c.n!; this.i++; return [{ i: 'mr', at: ring }, { i: 'st', st: this.ctx.main ?? 'sc', n, where: { p: 'ring' }, at: at() }]; }
      return [{ i: 'mr', at: at() }];
    }
    if (w === 'form' || w === 'beg' || w === 'create') {
      const j = this.findAhead('mr', end, 4);
      if (j !== undefined && this.t.slice(this.i + 1, j).every((x) => isW(x, 'with', 'a', 'the', 'by', 'making', 'make', 'work', 'in', 'your', 'by', 'off', 'to'))) { this.i = j + 1; return [{ i: 'mr', at: at() }]; }
      if (w === 'beg' && this.i + 1 < end) {
        // "starting in 2nd ch from hook, …": where the next stitches begin
        const save = this.i;
        this.i++;
        const wh = this.where();
        if (wh && wh.p === 'hook' && (!this.c || isP(this.c, ',') || isP(this.c, ':'))) return [{ i: 'from', n: wh.n, at: at() }];
        this.i = save + 1;
        return this.item(end, before);
      }
    }

    // "24 dtr in ring, with 1 chain between each"
    if (w === 'with') {
      const a = this.peek(), b = this.peek(2);
      const n = a?.k === 'num' && isW(b, 'ch') ? a.n : isW(a, 'ch') && b?.k === 'num' ? b.n : undefined;
      const prev = before[before.length - 1];
      if (n !== undefined && isW(this.peek(3), 'between') && prev && prev.i === 'st' && (prev.where?.p === 'ring' ? (prev.n ?? 0) > 1 : prev.where?.p === 'each' && prev.n === undefined)) {
        this.i += 4; this.eat('each', 'them', 'every'); this.eat('st', 'one', 'dc', 'tr', 'sc'); if (this.c?.k === 'stitch') this.i++;
        before.pop();
        const one: Item = prev.where!.p === 'ring' ? { ...prev, n: undefined } : { ...prev, where: { p: 'next', n: 1, unit: (prev.where as { unit: Unit }).unit } };
        return [{ i: 'rep', items: [one, { i: 'ch', n, at: at() }], times: prev.where!.p === 'ring' ? { n: prev.n! } : { ext: {} }, at: prev.at }];
      }
    }

    // turning
    if (w === 'turn') { this.i++; this.eat('work'); if (isW(this.c, 'your', 'the') && isW(this.peek(), 'work')) this.i += 2; return [{ i: 'turn', at: at() }]; }
    if (w === "don't" && isW(this.peek(), 'turn')) { this.i += 2; return [{ i: 'stay', at: at() }]; }
    if (w === 'without' && isW(this.peek(), 'turning', 'turn')) { this.i += 2; return [{ i: 'stay', at: at() }]; }
    if ((w === "don't" || w === 'omit' || w === 'sk') && before.some((x) => x.i === 'rep')) {
      // "do not make the last sl st in the last repeat", "omit last ch 3 on last rep"
      let k = this.i; while (k < end && !isP(this.t[k], '.') && !isP(this.t[k], ';')) k++;
      const words = this.t.slice(this.i, k);
      if (words.some((x) => isW(x, 'last', 'final')) && words.some((x) => isW(x, 'rep', 'petal'))) { this.i = k; return [{ i: 'cut', at: at() }]; }
    }
    if (w === "don't" && isW(this.peek(), 'join')) { this.i += 2; this.eat('rnd'); return [{ i: 'note', text: this.text(from, this.i), at: at() }]; }

    // fastening off
    if (w === 'fo') {
      this.i++;
      const tail = this.i;
      // "and weave in ends", "leaving a long tail": part of the same thing
      while (this.i < end && !(this.c!.k === 'p' && ['.', ';', '*', '('].includes(this.c!.v)) && !stitchy(this.c!) && !this.ctx.colour(this.t, this.i)) this.i++;
      // "fasten off yellow."
      const hue = this.i < end ? this.ctx.colour(this.t, this.i) : undefined;
      if (hue && (this.i + hue.len >= end || this.t[this.i + hue.len].k === 'p')) this.i += hue.len;
      const items: Item[] = [{ i: 'fo', at: this.span(from) }];
      const words = this.t.slice(tail, this.i).filter((x) => x.k !== 'p');
      if (words.some((x) => /tail|cm|inch|sew/.test(x.v))) items.push({ i: 'note', text: this.text(from, this.i), at: this.span(from) });
      return items;
    }

    // colours: "with color A", "change to white", "join B with sl st in any ch-2 sp"
    const col = this.colourPhrase(end);
    if (col) return col;
    this.i = from; while (this.c && this.c.k === 'word' && FILL.has(this.c.v) && this.i + 1 < end) this.i++;

    if (w === 'join' || w === 'close') return this.join(from, end);

    // loops for what follows: "BLO: …", "in back loops only, …", "working through front loops only"
    const loop = this.loopPhrase(end);
    if (loop) return loop;

    // working along the other side of the chain
    if (isW(c, 'working', 'work', 'on', 'along', 'rotate', 'turning', 'in', 'to', 'continue', 'continuing', 'now', 'next')) {
      const save = this.i;
      const j = this.findAhead('side', end, 7);
      // "work along the bottom of the chain", "in the bottom loops of the foundation chain"
      if (j === undefined) {
        const k = this.findAhead('bottom', end, 7);
        if (k !== undefined && isW(this.t[k + 1], 'lp', 'loops', 'edge', 'of')) {
          let e = k + 1; while (e < end && this.t[e].k !== 'p' && !isW(this.t[e], 'ch', 'begch')) e++;
          if (isW(this.t[e], 'ch', 'begch') && this.t[e + 1]?.k !== 'num') { this.i = e + 1; this.eat('now'); return [{ i: 'otherside', at: at() }]; }
        }
      }
      if (j !== undefined && this.t.slice(this.i, j).some((x) => isW(x, 'other', 'opposite', 'bottom', 'back', 'second'))) {
        this.i = j + 1;
        if (this.eat('of')) { this.eatThe(); if (isW(this.c, 'foundation', 'beg')) this.i++; if (!this.eat('ch', 'begch', 'foundation')) { this.i = save; } }
        if (this.i !== save) { this.eat('now'); return [{ i: 'otherside', at: at() }]; }
      }
      this.i = save;
    }

    if (w === 'sk') return this.skip(from);

    // "repeat Rnd 3", "as Rnd 3", "same as Row 2"
    const like = this.like(from, end);
    if (like) return like;

    if (w === 'rep') return this.loneRepeat(from, end, before);
    // "and keep going like that all the way round", "continue in this way to the end"
    if (isW(c, 'keep', 'continue', 'carry', 'continuing') && before.some((x) => x.i === 'st' || x.i === 'tog' || x.i === 'inc' || x.i === 'group')) {
      const save = this.i;
      this.i++;
      let guard = 0;
      while (this.c && this.c.k !== 'p' && !this.isExtent() && guard++ < 8 && !stitchy(this.c)) this.i++;
      if (this.isExtent()) { this.i--; return this.loneRepeat(from, end, before); }
      this.i = save;
    }

    // "making last dc in top of turning ch"
    if (isW(c, 'making', 'working', 'work', 'make', 'placing', 'with', 'putting', 'place') || w === 'last') {
      const save = this.i;
      if (w !== 'last') this.i++;
      this.eatThe();
      if (this.eat('last')) {
        if (this.c?.k === 'num') this.i++;
        if (this.c?.k === 'stitch' || isW(this.c, 'st')) {
          this.i++;
          while (isW(this.c, 'goes', 'go', 'going', 'is', 'worked', 'work', 'made', 'should', 'be', 'will', 'falls', 'being')) this.i++;
          const wh = this.where();
          if (wh) return [{ i: 'lastin', where: wh, at: at() }];
        }
      }
      this.i = save;
    }
    if (isW(c, 'ending', 'end') && isW(this.peek(), 'with', 'in')) {
      this.i += 2;
      if (isW(this.t[this.i - 1], 'in')) this.i--;
      const inner = this.item(end, []);
      if (inner) {
        const last = before[before.length - 1];
        if (last && last.i === 'rep') { last.ending = [...(last.ending ?? []), ...inner]; return []; }
        const one = inner[0];
        // "dc around, end with a sl st": that is the join
        if (inner.length === 1 && ((one.i === 'st' && one.st === 'slst' && !one.where && (one.n ?? 1) === 1) || one.i === 'join')) return [{ i: 'join', sure: true, at: this.span(from) }];
        // "dc in each st across, ending with 2 dc in last st": the last one gets that instead
        if (inner.length === 1 && last && last.i === 'st' && last.where?.p === 'each' && !last.where.ext.last && 'where' in one && one.where?.p === 'last' && (one.i === 'group' || one.i === 'tog' || one.i === 'inc' || (one.i === 'st' && (one.st !== last.st || (one.n ?? 1) !== (last.n ?? 1))))) {
          last.where = { ...last.where, ext: { last: { n: one.where.n, unit: { u: 'st' } } } };
          return [one];
        }
        if (one && 'where' in one && one.where) return [{ i: 'lastin', where: one.where, at: at() }];
      }
      this.i = from; return undefined;
    }

    // "sc in each st around, working 3 sc in each corner", "with 2 sc in every ch-1 sp"
    if (isW(c, 'with', 'working', 'placing', 'putting', 'making', 'but') && this.peek() && (this.peek()!.k === 'num' || this.peek()!.k === 'stitch' || this.peek()!.k === 'inc' || isP(this.peek(), '(')) && this.i + 1 < end) {
      this.i++;
      const got = this.item(end, before);
      if (got) return got;
      this.i--;
    }

    // "work the following into a magic ring: …"
    if (isW(c, 'next') && isW(this.peek(), 'in') && this.t.slice(this.i, end).some((x) => isP(x, ':'))) { this.i++; const got = this.item(end, before); if (got) return got; this.i--; }
    // the place first: "in next ch-2 sp work (3 dc, ch 2, 3 dc)", "in the ring: ch 3, 2 dc"
    if (isW(c, 'in', 'on') || (isW(c, 'each', 'next') && before.length > 0)) {
      const save = this.i;
      const wh = isW(c, 'in', 'on') ? this.where() : this.whereAfter();
      // "(skipped chs count as dc) and in each ch across": the stitch before it, in another place
      if (wh && (!this.c || (this.c.k === 'p' && this.c.v !== '(' && this.c.v !== '[' && this.c.v !== ':'))) {
        const prev = before[before.length - 1];
        if (prev && (prev.i === 'st' || prev.i === 'tog' || prev.i === 'inc' || prev.i === 'special') && prev.where) { const { skipped: _s, ...again } = prev as typeof prev & { skipped?: Counts }; void _s; return [{ ...again, where: wh, at: at() } as Item]; }
      }
      if (wh) {
        if (wh.p === 'ring' && wh.make) {
          const rest: Item[] = [{ i: 'mr', at: at() }];
          return rest;
        }
        while (isP(this.c, ',') || isP(this.c, ':') || (this.c && this.c.k === 'word' && FILL.has(this.c.v))) this.i++;
        const explicit = isP(this.t[this.i - 1], ':') || isW(this.t[this.i - 1], 'work', 'make', 'place', 'put', 'do');
        if (isP(this.c, '(') || isP(this.c, '[')) {
          const close = this.closing(this.i, end);
          if (close !== undefined) {
            const a = this.i;
            this.i = a + 1;
            const items = this.seq(close);
            this.i = close + 1;
            const times = this.times(false);
            const g: Item = { i: 'group', items, where: wh, at: at() };
            return times ? [{ i: 'rep', items: [g], times, at: at() }] : [g];
          }
        }
        if (this.i < end) {
          const colon = isP(this.t[this.i - 1], ':');
          if (colon && wh.p !== 'ring') {
            let e = this.i, d = 0;
            while (e < end && !(d === 0 && this.t[e].k === 'p' && ['.', ';', '*', '**', '|', ':'].includes(this.t[e].v))) { if (this.t[e].k === 'p') { if (this.t[e].v === '(' || this.t[e].v === '[') d++; if (this.t[e].v === ')' || this.t[e].v === ']') d--; } e++; }
            const s2 = this.i;
            if (this.t.slice(s2, e).filter((x) => isP(x, ',')).length >= 2) {
              const all = this.seq(e).map((x): Item => (x.i === 'join' && !x.where ? { i: 'st', st: 'slst', at: x.at } : x));
              const plain = (x: Item) => x.i === 'ch' || x.i === 'note' || ((x.i === 'st' || x.i === 'tog' || x.i === 'special') && !x.where);
              if (all.length > 2 && all.every(plain)) return [{ i: 'group', items: all, where: wh, at: at() }];
              this.i = s2;
            }
          }
          const got = this.item(end, before);
          // "into each 3-ch loop: 1 dc, 1 htr, 3 tr, 1 htr, 1 dc." — all of them go there
          if (colon && got && got.length === 1 && got[0].i === 'st' && !got[0].where && isP(this.c, ',')) {
            const items = [...got];
            while (this.i < end && isP(this.c, ',')) {
              const s2 = this.i; this.i++;
              const more = this.item(end, items);
              if (!more || !more.every((x) => (x.i === 'st' && x.st !== 'slst' && !x.where) || x.i === 'ch' || (x.i === 'special' && !x.where))) { this.i = s2; break; }
              items.push(...more);
            }
            if (items.length > 1) return [{ i: 'group', items, where: wh, at: at() }];
          }
          if (got && got.length === 1 && (got[0].i === 'st' || got[0].i === 'tog' || got[0].i === 'inc' || got[0].i === 'special' || got[0].i === 'group') && got[0].where === undefined) { got[0].where = wh; got[0].at = at(); return got; }
          if (got && got.length && (wh.p === 'same' || wh.p === 'ring' || wh.p === 'next') && explicit) {
            // "in same sp: ch 3, 2 dc, ch 2, 3 dc" — everything up to the full stop goes there
            const items = [...got];
            while (this.i < end && isP(this.c, ',')) { this.i++; const s2 = this.i; const more = this.item(end, items); if (!more || more.some((x) => 'where' in x && x.where) || more.some((x) => x.i === 'join' || x.i === 'rep' || x.i === 'turn')) { this.i = s2 - 1; break; } items.push(...more); }
            return [{ i: 'group', items, where: wh, at: at() }];
          }
        }
      }
      this.i = save;
    }

    const st = this.stitch(from, end);
    // "ch 32, sc in 2nd ch": counted from the hook
    const f0 = st?.[0], b0 = before[before.length - 1];
    if (f0 && f0.i === 'st' && f0.st !== 'slst' && f0.where?.p === 'tch' && (f0.where.ord ?? 0) >= 2 && b0?.i === 'ch' && !b0.counts && b0.n > f0.where.ord! + 1 && before.every((x) => x.i === 'ch' || x.i === 'color' || x.i === 'note')) f0.where = { p: 'hook', n: f0.where.ord! };
    if (st) return st;
    this.i = from;
    return undefined;
  }

  private findAhead(v: string, end: number, within: number): number | undefined {
    for (let k = this.i; k < Math.min(end, this.i + within + 1); k++) { if (this.t[k].k === 'p') return undefined; if (this.t[k].v === v) return k; }
    return undefined;
  }

  /** The matching closer of the bracket at `a`. */
  private closing(a: number, end: number): number | undefined {
    const open = this.t[a].v, close = open === '(' ? ')' : ']';
    let d = 0;
    for (let k = a; k < end; k++) {
      if (this.t[k].k !== 'p') continue;
      if (this.t[k].v === open) d++;
      else if (this.t[k].v === close && --d === 0) return k;
    }
    return undefined;
  }

  // --- stars and brackets --------------------------------------------------------------------

  private star(end: number, before: Item[]): Item[] | undefined {
    const from = this.i;
    const mark = this.c!.v;
    // find the end of the starred part: another star, or "repeat from *"
    let depth = 0;
    let j = from + 1;
    let how: 'star' | 'rep' | undefined;
    for (; j < end; j++) {
      const t = this.t[j];
      if (t.k === 'p') {
        if (t.v === '(' || t.v === '[') depth++;
        else if (t.v === ')' || t.v === ']') depth--;
        else if (t.v === mark && depth <= 0) { how = 'star'; break; }
      } else if (t.v === 'rep' && depth <= 0) {
        // "repeat from *", "repeat between *s", "repeat instructions from *" — or a plain "repeat 5 times"
        let k = j + 1;
        while (k < end && this.t[k].k !== 'p' && isW(this.t[k], 'from', 'between', 'the', 'instructions', 'pattern', 'to', 'st', 'steps', 'sequence', 'first', 'section', 'in', 'beg')) k++;
        if (this.t[k]?.k === 'p' && this.t[k].v === mark) { how = 'rep'; break; }
        if (!this.t.slice(j, end).some((x) => x.k === 'p' && x.v === mark)) { how = 'rep'; break; }
      }
    }
    if (!how) {
      // never closed: the star may be a footnote mark, or the repeat is told in words further on
      this.i = from + 1;
      const items = this.seq(end);
      if (!items.length) return [];
      // "*dc in next st, 2 dc in next st around": the words at the end close it, and the star says that it is the list
      const r = items[0];
      if (r.i === 'rep' && r.whole) { const { alt: _a, ...rep } = r; void _a; return [rep as Item, ...items.slice(1)]; }
      return [{ i: 'unknown', text: this.text(from, end), at: this.span(from) }];
    }
    this.i = from + 1;
    const items = this.seq(j);
    this.i = j;
    let times: Times | undefined;
    if (how === 'star') {
      this.i++;
      const save = this.i;
      while (isP(this.c, ',') || isP(this.c, ';') || isP(this.c, '.') || isP(this.c, '-') || isP(this.c, '–') || isP(this.c, ':')) this.i++;
      if (isW(this.c, 'and') && isW(this.peek(), 'rep')) this.i++;
      if (isW(this.c, 'rep')) { times = this.repeatTail(mark); } else { this.i = save; times = this.times(false); if (!times) { this.i = save; } }
    } else times = this.repeatTail(mark);
    const at = this.span(from);
    if (!times) return items.length ? [{ i: 'rep', items, times: { open: true }, at }] : undefined;
    const r: Item = { i: 'rep', items, times, at };
    const ending = this.ending(end);
    if (ending) r.ending = ending;
    void before;
    return [r];
  }

  /** `rep [from *] [to *] …`, the hook standing on "rep". */
  private repeatTail(mark: string): Times {
    this.i++; // rep
    const start = this.i;
    const said = (t: Times): Times => (t.open && this.t.slice(start, this.i).some((x) => isW(x, 'from')) ? { ...t, from: true } : t);
    let guard = 0;
    while (this.c && guard++ < 12) {
      if (this.c.k === 'p' && (this.c.v === mark || this.c.v === '*' || this.c.v === '**')) { this.i++; if (isW(this.c, 's')) this.i++; continue; }
      if (isW(this.c, 'from', 'between', 'the', 'instructions', 'pattern', 'steps', 'sequence', 'section', 'this', 'first', 'asterisk', 'asterisks', 'star', 'stars', 'a', 'beg')) { this.i++; continue; }
      if (isW(this.c, 'to', 'and', 'until') && this.peek()?.k === 'p' && (this.peek()!.v === '*' || this.peek()!.v === '**')) { this.i += 2; continue; }
      break;
    }
    if (isP(this.c, ',')) { const s = this.i; this.i++; const t = this.times(true); if (t) return said(t); this.i = s; }
    return said(this.times(true) ?? { ext: {} });
  }

  /** ", ending with …", ", ending last repeat with …" after a repeat. */
  private ending(end: number): Item[] | undefined {
    const save = this.i;
    while (isP(this.c, ',') || isP(this.c, ';') || isW(this.c, 'and')) this.i++;
    if (isW(this.c, 'ending', 'end') && this.i < end) {
      this.i++;
      while (isW(this.c, 'last', 'final', 'the', 'rep', 'row', 'rnd', 'with', 'by')) this.i++;
      if (isW(this.c, 'in')) {
        // "ending in last st with a sc" is rare; "ending in the last st" says nothing new
        const w = this.where();
        if (w) return [];
      }
      const got = this.item(end, []);
      if (got) return got;
    }
    this.i = save;
    return undefined;
  }

  /** How often: "x 6", "6 times", "6x", "around", "to last 3 sts", "twice more". `rep`: the word repeat stood before it. */
  private times(rep: boolean): Times | undefined {
    const save = this.i;
    while (isW(this.c, 'for', 'a', 'total', 'of', 'the', 'pattern', 'this', 'it', 'all', 'until', 'work', 'way', 'exactly', 'another', 'in') && !this.isExtent()) {
      if (isW(this.c, 'total', 'a') || isW(this.c, 'for')) { /* "a total of 6 times" */ }
      if (isW(this.c, 'another')) {
        this.i++;
        if (this.c?.k === 'num') { const n = this.c.n!; this.i++; this.eat('times'); return { n, more: true }; }
        this.i = save; return undefined;
      }
      this.i++;
    }
    const totalBefore = this.t.slice(save, this.i).some((x) => isW(x, 'total'));
    const c = this.c;
    if (!c) { this.i = save; return undefined; }
    const more = (n: number): Times => {
      this.eat('times');
      if (this.eat('more')) { this.eat('times'); return { n, more: true }; }
      if (isW(this.c, 'in') && isW(this.peek(), 'total', 'all')) { this.i += 2; return { n }; }
      if (this.eat('total', 'altogether')) return { n };
      if (isP(this.c, '(') && isW(this.peek(), 'total')) { /* "3 more times (total = 4)" is read by the caller */ }
      if (totalBefore) return { n };
      return rep ? { n, open: true } : { n };
    };
    if (isP(c, '*') && !rep && this.peek()?.k === 'num' && !isW(this.peek(2), 'dc', 'sc')) { this.i++; const n = this.c!.n!; this.i++; return more(n); }
    if (isW(c, 'x') && this.peek()?.k === 'num') { this.i++; const n = this.c!.n!; this.i++; return more(n); }
    if (c.k === 'num' && isW(this.peek(), 'x', 'times')) { this.i += 2; const n = c.n!; if (isW(this.c, 'more')) { this.i++; this.eat('times'); return { n, more: true }; } return more(n); }
    if (c.k === 'num' && isW(this.peek(), 'more') && isW(this.peek(2), 'times', 'x')) { this.i += 3; return { n: c.n!, more: true }; }
    if (c.k === 'num' && isW(this.peek(), 'more') && rep) { this.i += 2; return { n: c.n!, more: true }; }
    if (isW(c, 'twice', 'thrice', 'once')) {
      this.i++;
      const n = c.v === 'once' ? 1 : c.v === 'twice' ? 2 : 3;
      if (this.eat('more')) return { n, more: true };
      return c.v === 'once' ? { n: 1, more: true } : rep ? { n, open: true } : { n };
    }
    if (rep && c.k === 'num' && (isP(this.peek(), '.') || isP(this.peek(), ',') || !this.peek())) { this.i++; return { n: c.n!, open: true }; }
    const ext = this.extent();
    if (ext) return { ext };
    this.i = save;
    return undefined;
  }

  private isExtentAt(k: number): boolean { const s = this.i; this.i += k; const e = this.isExtent(); this.i = s; return e; }
  private isExtent(): boolean { const s = this.i; const e = this.extent(); this.i = s; return !!e; }

  /** around, across, to end, all the way around, to the last 3 sts, until 2 sts remain */
  private extent(): Extent | undefined {
    const from = this.i;
    let got = false;
    let last: Extent['last'];
    let upto: Unit | undefined;
    for (let guard = 0; guard < 6; guard++) {
      const s = this.i;
      if (isW(this.c, 'in') && isW(this.peek(), 'each') && got) break;
      // "inc all", "1 sc 1 inc all"
      if (isW(this.c, 'all') && !got && (!this.peek() || (this.peek()!.k === 'p' && ['.', ',', ';'].includes(this.peek()!.v)))) { this.i++; got = true; break; }
      if (this.eat('all')) { if (isW(this.c, 'the') && isW(this.peek(), 'way')) this.i += 2; if (isW(this.c, 'around', 'across', 'rnd', 'along', 'round')) { this.i++; got = true; continue; } this.i = s; break; }
      if (isW(this.c, 'the') && isW(this.peek(), 'way')) { this.i += 2; continue; }
      if (this.i > 0 && isW(this.c, 'after', 'thereafter', 'afterwards') && (!this.peek() || this.peek()!.k === 'p' || (isW(this.peek(), 'that', 'this', 'it') && (!this.peek(2) || this.peek(2)!.k === 'p')))) { this.i += isW(this.peek(), 'that', 'this', 'it') ? 2 : 1; got = true; continue; } // "in every ch after that"
      if (isW(this.c, 'along', 'across') && isW(this.peek(), 'the') && isW(this.peek(2), 'top')) { this.i += 3; this.eat('edge', 'side', 'row'); this.eat('only'); got = true; continue; }
      if (this.eat('around', 'across')) { got = true; if (isW(this.c, 'the', 'this', 'entire', 'whole', 'outer', 'outside', 'edge', 'edges')) { while (isW(this.c, 'the', 'this', 'entire', 'whole', 'outer', 'outside', 'of')) this.i++; this.eat('rnd', 'row', 'ring', 'circle', 'work', 'piece', 'ch', 'square', 'blanket', 'edge', 'edges', 'motif', 'shape', 'hat', 'rectangle', 'scarf', 'potholder', 'cloth', 'dishcloth', 'coaster', 'side', 'sides'); } else if (isW(this.c, 'row', 'rnd') && !this.numberFollows()) this.i++; continue; }
      if (isW(this.c, 'in', 'of', 'for', 'along') && (isW(this.peek(), 'rnd', 'row') || (isW(this.peek(), 'the', 'this') && isW(this.peek(2), 'rnd', 'row')))) { this.i += isW(this.peek(), 'the', 'this') ? 3 : 2; got = true; continue; }
      // "down the side", "along the edge"
      if (isW(this.c, 'down', 'up', 'along', 'on')) {
        let k = 1; while (k < 4 && isW(this.peek(k), 'the', 'this', 'each', 'next', 'first', 'other', 'opposite', 'same', 'long', 'short', 'bottom')) k++;
        if (isW(this.peek(k), 'side', 'edge') && k > 1) { this.i += k + 1; got = true; continue; }
      }
      if (isW(this.c, 'to', 'until', 'till', 'up', 'before', 'til')) {
        this.i++; this.eat('to'); this.eatThe();
        if (this.eat('end')) { if (this.eat('of')) { this.eatThe(); this.eat('rnd', 'row', 'ch'); } got = true; continue; }
        if (isW(this.c, 'you') && isW(this.peek(), 'reach')) { this.i += 2; this.eatThe(); }
        if (this.eat('last', 'final')) { const n = this.c?.k === 'num' ? this.t[this.i++].n! : 1; const u = this.unit() ?? { u: 'any' }; last = { n, unit: u }; got = true; continue; }
        if (this.c?.k === 'num') { const n = this.c.n!; this.i++; let u = this.unit(); const are = this.eat('are', 'is', 'st'); if (!u && (are || isW(this.c, 'rem', 'left'))) u = { u: 'any' }; if (u && isW(this.c, 'rem', 'left', 'before')) { this.i++; last = { n, unit: u }; got = true; continue; } this.i = s; break; }
        this.eat('next');
        if (isW(this.c, 'corner', 'ch', 'sp')) { const u = this.unit(); if (u && (u.u === 'corner' || u.u === 'sp')) { delete u.tookNumber; upto = u; got = true; continue; } }
        this.i = s; break;
      }
      break;
    }
    if (!got) { this.i = from; return undefined; }
    return last ? { last } : upto ? { upto } : {};
  }
  private numberFollows(): boolean { return this.peek()?.k === 'num'; }

  private bracket(end: number, before: Item[]): Item[] | undefined {
    const from = this.i;
    const close = this.closing(from, end);
    if (close === undefined) { this.i++; return []; }
    const inner = this.t.slice(from + 1, close);
    const prev = before[before.length - 1];
    // "dc (US sc)", "(single crochet for Americans)": the other language
    if (inner.length <= 7 && inner.some((x) => /^(?:us|usa|uk|american|americans|america|british|britain|aus)$/i.test(x.raw)) && inner.some((x) => x.k === 'stitch')) { this.i = close + 1; return []; }
    // "(counts as dc)", "(does not count as a st)", "(= 1 dc)"
    // "3 ch, tr2tog in same st (counts as first Cl)": the chain is the first leg of it
    if (prev && prev.i === 'tog' && before[before.length - 2]?.i === 'ch' && inner.some((x) => isW(x, 'counts', 'count')) && inner.some((x) => x.k === 'special')) {
      (before[before.length - 2] as Extract<Item, { i: 'ch' }>).counts = { leg: true }; this.i = close + 1; return [];
    }
    const counts = readCounts(inner);
    if (counts) {
      if (prev && (prev.i === 'st' || prev.i === 'group') && prev.where?.p === 'hook') { prev.skipped = counts; this.i = close + 1; return []; }
      if (prev && prev.i === 'ch') prev.counts = counts;
      else if (prev && prev.i === 'rep' && prev.items.length) { /* said about a chain inside */ }
      this.i = close + 1;
      if (prev && prev.i === 'ch') return [];
      const c = inner.findIndex((x) => isW(x, 'ch', 'tch', 'begch'));
      const n = c < 0 ? undefined : inner[c + 1]?.k === 'num' ? inner[c + 1].n : inner[c - 1]?.k === 'num' ? inner[c - 1].n : undefined;
      return c < 0 ? [{ i: 'note', text: this.text(from, close + 1), at: this.span(from, close + 1) }] : [{ i: 'told', ...(n !== undefined ? { n } : {}), counts, at: this.span(from, close + 1) }];
    }
    // "(total = 4)", "(6 times total)" after a repeat
    if (prev && prev.i === 'rep' && prev.times.n !== undefined && inner.some((x) => isW(x, 'total'))) {
      const n = inner.find((x) => x.k === 'num')?.n;
      if (n !== undefined) { prev.times = { n }; this.i = close + 1; return []; }
    }
    // "ch 3, sl st in last sc made (picot)": the name of what was just made
    if (inner.length === 1 && inner[0].k === 'special' && prev && prev.i === 'st' && prev.st === 'slst') { this.i = close + 1; return []; }
    // "(corner made)", "(picot made)", "(RS)", "(first petal made)"
    if (inner.some((x) => isW(x, 'made', 'completed', 'complete')) || (inner.length === 1 && isW(inner[0], 'corner', 'petal', 'point')) || inner.every((x) => x.k !== 'p' && isW(x, 'rs', 'ws', 'right', 'wrong', 'side'))) { this.i = close + 1; return []; }
    if (!inner.some(stitchy) && !inner.some((x) => isW(x, 'turn', 'fo'))) {
      // "(12)" in the middle, "(mark this stitch)"
      this.i = close + 1;
      return inner.length ? [{ i: 'note', text: this.text(from + 1, close), at: this.span(from, close + 1) }] : [];
    }
    this.i = from + 1;
    const items = this.seq(close);
    this.i = close + 1;
    const save = this.i;
    this.eat('all');
    const loop = isW(this.c, 'in') && isW(this.peek(), 'blo', 'flo') ? (this.peek()!.v as Loop) : undefined;
    const where = this.where();
    if (where && !(where.p === 'ring' && where.make)) {
      const wheres = this.moreWheres(where);
      const gs: Item[] = wheres.map((w) => ({ i: 'group', items, where: w, ...(loop ? { loop } : {}), at: this.span(from) }));
      const times = this.times(false);
      return times ? [{ i: 'rep', items: gs, times, at: this.span(from) }] : gs;
    }
    this.i = save;
    const s2 = this.i;
    while (isP(this.c, ',') || isP(this.c, ';')) this.i++;
    if (isW(this.c, 'rep')) {
      const times = this.repeatTail('*');
      const r: Item = { i: 'rep', items, times, at: this.span(from) };
      const ending = this.ending(end); if (ending) r.ending = ending;
      return [r];
    }
    this.i = s2;
    const times = this.times(false);
    if (times) { this.ringBehind(items); const r: Item = { i: 'rep', items, times, at: this.span(from) }; const ending = this.ending(end); if (ending) r.ending = ending; return [r]; }
    this.i = s2;
    return [{ i: 'group', items, at: this.span(from) }];
  }

  /** "[dc, ch 2] 5 times into magic ring": the ring is the place of every stitch in it. */
  private ringBehind(items: Item[]): void {
    const save = this.i;
    const w = isW(this.c, 'in') ? this.where() : undefined;
    if (w?.p !== 'ring') { this.i = save; return; }
    for (const x of items) if ((x.i === 'st' || x.i === 'tog' || x.i === 'special' || x.i === 'group') && !x.where) x.where = { ...w };
  }

  // --- smaller phrases -----------------------------------------------------------------------

  private colourPhrase(end: number): Item[] | undefined {
    const from = this.i;
    const lead = isW(this.c, 'with', 'using', 'use', 'in', 'change', 'switch', 'changing', 'join', 'color', 'attach', 'add', 'to', 'pick');
    if (!lead) return undefined;
    const joining = isW(this.c, 'join', 'attach', 'add');
    while (isW(this.c, 'with', 'using', 'use', 'in', 'change', 'switch', 'changing', 'join', 'attach', 'add', 'to', 'the', 'new', 'pick', 'up', 'yarn', 'color')) {
      const col = this.ctx.colour(this.t, this.i);
      if (col) break;
      this.i++;
    }
    const col = this.i < end ? this.ctx.colour(this.t, this.i) : undefined;
    if (!col) {
      // "Join new colour in any corner", "Join yarn with sl st in …": the slip stitch counts, the colour is not named
      const words = this.t.slice(from, this.i);
      if (joining && words.some((x) => isW(x, 'yarn', 'color', 'new'))) {
        const st = this.joinPlace(end);
        return [{ i: 'note', text: this.text(from, this.i), at: this.span(from) }, ...st];
      }
      this.i = from; return undefined;
    }
    this.i += col.len;
    this.eat('yarn', 'thread', 'cotton', 'wool');
    const out: Item[] = [{ i: 'color', key: col.key, at: this.span(from) }];
    // "with pink join in any st"
    const then = !joining && isW(this.c, 'join', 'attach') && isW(this.peek(), 'in', 'to', 'with', 'into') ? this.i++ : undefined;
    if (joining || then !== undefined) { const at = this.joinPlace(end); if (!at.length && then !== undefined) this.i = then; out.push(...at); }
    return out;
  }

  /** After "join B": "with a sl st in any ch-2 space". */
  private joinPlace(end: number): Item[] {
    const from = this.i;
    if (isP(this.c, ',')) return [];
    this.eat('with', 'by'); this.eatThe();
    const st = this.c?.k === 'stitch' && this.c.v === 'slst';
    const other = this.c?.k === 'stitch' && this.c.v !== 'slst';
    if (other) { this.i = from; if (this.eat('with')) return []; return []; }
    if (st) this.i++;
    if (this.i < end) {
      this.eat('to');
      const w = this.where(true);
      if (w) return [{ i: 'st', st: 'slst', where: w, at: this.span(from) }];
    }
    this.i = st ? this.i : from;
    return [];
  }

  private join(from: number, end: number): Item[] | undefined {
    const c = this.c!;
    this.i++;
    this.eatThe();
    this.eat('rnd', 'work'); this.eat('and');
    if (c.v === 'close' && !isW(this.c, 'with') && !(this.c?.k === 'stitch')) {
      if (isW(this.c, 'ring')) { this.i++; return [{ i: 'close', at: this.span(from) }]; }
      if (this.i >= end || !this.c || isP(this.c, '.')) return [{ i: 'join', sure: true, hole: true, at: this.span(from) }];
      if (this.c && this.c.k !== 'p' && !isW(this.c, 'in', 'to')) { this.i = from; return undefined; }
    }
    this.eat('with', 'by', 'using'); this.eatThe();
    if (this.c?.k === 'num' && this.c.n === 1) this.i++;
    if (this.c?.k === 'stitch' && this.c.v === 'slst') this.i++;
    this.eat('to'); this.eatThe();
    // "close into a ring with a slip stitch"
    const how = () => { if (isW(this.c, 'with', 'by', 'using')) { const s = this.i; this.i++; this.eat('working', 'making'); this.eatThe(); if (this.c?.k === 'num' && this.c.n === 1) this.i++; if (this.c?.k === 'stitch' && this.c.v === 'slst') this.i++; else this.i = s; } };
    if (this.ringWords(end)) { how(); return [{ i: 'close', at: this.span(from) }]; }
    const w = this.where(true);
    if (w && this.ringWords(end)) return [{ i: 'close', at: this.span(from) }];
    if (isW(this.c, 'as') && isW(this.peek(), 'before', 'usual', 'established')) this.i += 2;
    if (w) how();
    return [{ i: 'join', sure: true, ...(w ? { where: w } : {}), at: this.span(from) }];
  }

  /** "to form a ring", "to make ring", "(ring)", "into a ring", "forming a ring" */
  private ringWords(end: number): boolean {
    const save = this.i;
    if (isP(this.c, '(') && isW(this.peek(), 'ring') && isP(this.peek(2), ')')) { this.i += 3; return true; }
    if (isP(this.c, ',')) this.i++;
    let form = false;
    while (this.i < end && isW(this.c, 'to', 'form', 'forming', 'make', 'making', 'in', 'a', 'the', 'and', 'create', 'creating', 'complete', 'beg', 'as')) { if (isW(this.c, 'form', 'forming', 'make', 'making', 'create', 'creating', 'in', 'complete')) form = true; this.i++; }
    if (form && isW(this.c, 'ring', 'circle', 'lp') && !(this.t.slice(save, this.i).every((x) => x.k === 'p' || isW(x, 'in', 'the')))) { this.i++; return true; }
    if (form && isW(this.t[save], 'to') && isW(this.t[save + 1], 'form') && (!this.c || this.c.k === 'p')) return true;
    this.i = save;
    return false;
  }

  private loopPhrase(end: number): Item[] | undefined {
    const from = this.i;
    while (isW(this.c, 'working', 'work', 'in', 'only', 'the', 'worked', 'through', 'crochet', 'crocheting')) this.i++;
    const c = this.c;
    if (!isW(c, 'blo', 'flo', 'bl', 'fl') || this.i >= end) { this.i = from; return undefined; }
    const loop: Loop = c!.v[0] === 'b' ? 'blo' : 'flo';
    this.i++; this.eat('only');
    if (isP(this.c, '(') && isW(this.peek(), 'blo', 'flo') && isP(this.peek(2), ')')) this.i += 3;
    if (this.eat('of')) { // "in back loops of each st: sc"? the usual order is "sc in back loops of"
      this.i--;
    }
    // "BLO sc in each st": the next instruction only when it follows at once; else for the round
    return [{ i: 'loops', loop, at: this.span(from) }];
  }

  private skip(from: number): Item[] {
    this.i++;
    this.eatThe();
    let first = false;
    if (this.eat('next', 'last', 'final')) { /* */ } else if (this.c?.k === 'ord' && this.c.n === 1) { first = true; this.i++; }
    this.eatThe();
    let n = 1;
    if (this.c?.k === 'num' && !(isW(this.peek(), 'ch') && this.peek()!.tight && isW(this.peek(2), 'sp', 'lp'))) { n = this.c.n!; this.i++; }
    this.eat('next');
    const unit = this.unit() ?? { u: 'any' };
    this.eatOf();
    const out: Item[] = [{ i: 'skip', n, unit, ...(first ? { first: true } : {}), at: this.span(from) }];
    // "skip first dc and ch-2 space", "sk 2 dc and next ch-1 sp"
    if (isW(this.c, 'and')) {
      const s = this.i; this.i++; this.eatThe(); this.eat('next', 'following');
      let m = 1;
      if (this.c?.k === 'num' && !(isW(this.peek(), 'ch') && this.peek()!.tight)) { m = this.c.n!; this.i++; }
      const u = this.unit();
      if (u && u.u === 'sp') out.push({ i: 'skip', n: m, unit: u, at: this.span(s) }); else this.i = s;
    }
    return out;
  }

  private like(from: number, end: number): Item[] | undefined {
    const save = this.i;
    while (isW(this.c, 'work', 'as', 'same', 'like', 'rep', 'for', 'in', 'following', 'the', 'exactly', 'instructions', 'of', 'to')) this.i++;
    if (this.i > save && this.i < end && isW(this.c, 'rnd', 'row', 'r') && this.t.slice(save, this.i).some((x) => isW(x, 'as', 'same', 'like', 'rep'))) {
      const kind = this.c!.v === 'row' ? 'row' : this.c!.v === 'rnd' ? 'round' : undefined;
      this.i++;
      if (this.c?.k === 'num') {
        const a = this.c.n!; this.i++;
        let b = a;
        if ((isP(this.c, '-') || isP(this.c, '–') || isW(this.c, 'to', 'and', 'through')) && (this.peek()?.k === 'num' || (isW(this.peek(), 'rnd', 'row', 'r') && this.peek(2)?.k === 'num'))) {
          this.i++; if (this.c?.k !== 'num') this.i++;
          b = this.c!.n!; this.i++;
        }
        return [{ i: 'like', kind, from: a, to: b, at: this.span(from) }];
      }
    }
    this.i = save;
    return undefined;
  }

  /** "Repeat around", "repeat 5 more times" with no star: everything since the start of the round. */
  private loneRepeat(from: number, end: number, before: Item[]): Item[] | undefined {
    this.i++;
    let guard = 0;
    while (isW(this.c, 'from', 'this', 'the', 'pattern', 'these', 'sequence', 'instructions', 'steps', 'beg', 'st', 'until') && !this.isExtent() && guard++ < 6) this.i++;
    const starred = isP(this.c, '*') || isP(this.c, '**');
    if (starred) { this.i++; }
    let times = this.times(true);
    // "…, miss 1 loop, repeat."
    if (!times && !starred && (!this.c || isP(this.c, '.')) && this.i === from + 1) times = { ext: {} };
    if (!times && !starred) { this.i = from; return undefined; }
    // what it repeats: a starred part that is already closed, else the instructions so far
    const t = times ?? { ext: {} };
    const last = before[before.length - 1];
    if (last && last.i === 'rep' && last.times.open && last.times.n === undefined) { last.times = t; const e = this.ending(end); if (e) last.ending = e; return []; }
    let a = 0;
    while (a < before.length && ['ch', 'mr', 'close', 'color', 'turn', 'loops', 'note'].includes(before[a].i)) a++;
    // "ch 3, dc in same st, dc in next, 2 dc in next, repeat around": the start of the round is not repeated
    const b = this.listStart(before, 0);
    if (b > a && before.slice(b).some(works)) a = b;
    if (a >= before.length) { this.i = from; return undefined; }
    const items = before.splice(a);
    const r: Item = { i: 'rep', items, times: t, whole: true, at: items[0].at };
    const e = this.ending(end); if (e) r.ending = e;
    return [r];
  }

  // --- a stitch with its place -----------------------------------------------------------------

  private stitch(from: number, end: number): Item[] | undefined {
    let c = this.c!;
    let n: number | undefined;
    if (c.k === 'num') {
      n = c.n!; this.i++;
      this.eat('x', 'times'); this.eat('more'); 
      if (isP(this.c, ':')) return undefined;
      c = this.c!;
      if (!c || this.i >= end) return undefined;
      // "2 in each st": the stitch is not named
      if (isW(c, 'in') && isW(this.peek(), 'each', 'next', 'the', 'same')) return undefined;
    }
    // chains: ch 3, 3 ch, chain 3
    if (isW(c, 'ch')) {
      const tight = c.tight;
      void tight;
      this.i++;
      if (n === undefined) { if (this.c?.k === 'num') { n = this.c.n!; this.i++; } else if (this.c && this.c.k !== 'p' && !isW(this.c, 'and', 'turn', 'then', 'join')) { const of = isW(this.c, 'of'); if (isW(this.c, 'a', 'of', 'loosely')) { this.i++; } if (of && (this.t[this.i] as Tok | undefined)?.k === 'num' && isW(this.peek(), 'st', 'ch')) this.t[this.i + 1] = { ...this.t[this.i + 1], k: 'p', v: ',' }; if (this.t[this.i]?.k === 'num') { n = this.t[this.i].n!; this.i++; } else return undefined; } else n = 1; }
      this.eat('loosely');
      if (isW(this.c, 'st') && (!this.peek() || this.peek()!.k === 'p')) this.i++; // "chain 16 stitches"
      // "ch 20 + 1 for turning"
      if (this.c?.raw === '+' && this.peek()?.k === 'num' && !isW(this.peek(2), 'st') && this.peek(2)?.k !== 'stitch') { n += this.peek()!.n!; this.i += 2; if (this.eat('for')) { this.eatThe(); this.eat('tch'); this.eat('turning', 'turn'); this.eat('ch'); } else this.eat('tch'); }
      const it: Item = { i: 'ch', n, at: this.span(from) };
      this.chainNote(it, end);
      it.at = this.span(from);
      return [it];
    }
    if (c.k === 'word' && c.v === 'mr') { this.i++; if (isW(this.c, 'of', 'with') && this.peek()?.k === 'num') this.i++; return [{ i: 'mr', at: this.span(from) }]; }
    if (c.k !== 'stitch' && c.k !== 'tog' && c.k !== 'inc' && c.k !== 'special') return undefined;
    this.i++;
    // "work 6 sc": the count after the name: "sc 6"
    if (n === undefined && this.c?.k === 'num' && (!isW(this.peek(), 'times', 'x', 'more') || (isW(this.peek(), 'x') && this.peek(2)?.k === 'num'))) { n = this.c.n!; this.i++; }
    if (isW(this.c, 'st') && (c.k === 'stitch' || c.k === 'inc')) this.i++; // "12 single crochet stitches"
    this.eat('loosely');
    // "(3 loops)" and other small print is read as a note by the caller
    let loop: Loop | undefined;
    const takeLoop = () => {
      const s = this.i;
      if (isW(this.c, 'in', 'through')) { this.i++; this.eatThe(); }
      if (isW(this.c, 'blo', 'flo', 'bl', 'fl')) {
        loop = this.c!.v[0] === 'b' ? 'blo' : 'flo'; this.i++; this.eat('only');
        if (isP(this.c, '(') && isW(this.peek(), 'blo', 'flo') && isP(this.peek(2), ')')) this.i += 3;
        if (this.eat('of')) this.eatThe();
        return true;
      }
      this.i = s; return false;
    };
    const looped = takeLoop();
    const evenly = this.eat('evenly') || (this.c?.k === 'word' && this.c.v === 'evenly') || undefined;
    if (c.k === 'stitch' && c.v === 'slst') {
      const j = this.slst(from, end, n, loop);
      if (j) return j;
    }
    // where
    let where: Where | undefined;
    // "6 sc mr"
    if (isW(this.c, 'mr') && (!this.peek() || this.peek()!.k === 'p')) { this.i++; return [this.make(c, n, { p: 'ring', make: true }, loop, this.span(from))]; }
    if (looped && !isW(this.c, 'in', 'on', 'around') && isW(this.c, 'next', 'each', 'same', 'st', 'all', 'last')) where = this.whereAfter();
    // "sc to last st, inc": up to it, not into it
    else if (!(isW(this.c, 'to') && c.v !== 'slst' && (isW(this.peek(), 'last') || (isW(this.peek(), 'the') && isW(this.peek(2), 'last'))) && this.isExtent())) where = this.where();
    if (!where) {
      const ext = this.extent();
      if (ext) { where = { p: 'each', unit: { u: 'any' }, ext }; if (!evenly) this.tail = { bare: this.make(c, n, undefined, loop, this.span(from)), times: { ext } }; }
      else if (isW(this.c, 'each') || (isW(this.c, 'next') && c.k !== 'inc') || (isW(this.c, 'over') && isW(this.peek(), 'next', 'the'))) { if (this.eat('over')) this.eatThe(); where = this.whereAfter(); }
    }
    if (evenly && where?.p === 'each' && n !== undefined) { /* "inc 6 sts evenly around" */ }
    if (where && !loop) { const s = this.i; if (takeLoop()) { /* "dc in next st blo" */ } else this.i = s; }
    const wheres: (Where | undefined)[] = where ? this.moreWheres(where) : [undefined];
    const ev = evenly || this.eat('evenly', 'spaced') ? true : undefined;
    if (ev) { this.eat('spaced', 'spread'); const e2 = this.extent(); if (e2 && !wheres[0]) wheres[0] = { p: 'each', unit: { u: 'any' }, ext: e2 }; }
    const out: Item[] = wheres.map((w, k) => this.make(c, n, w, loop, k === 0 ? this.span(from) : this.span(from), ev));
    // "inc x6", "dc2tog twice", "sc in next st 6 times"
    const times = this.times(false);
    if (times) {
      const one = out.length === 1 ? out[0] : undefined;
      if (one && !ev) this.tail = { bare: { ...one }, times };
      if (one && times.n !== undefined && !times.more && !('where' in one && one.where) && (one.i === 'tog' || one.i === 'inc' || one.i === 'st' || one.i === 'special') && one.n === undefined) { one.n = times.n; return out; }
      return [{ i: 'rep', items: out, times, at: this.span(from) }];
    }
    return out;
  }

  private make(c: Tok, n: number | undefined, where: Where | undefined, loop: Loop | undefined, at: Span, evenly?: boolean): Item {
    if (where?.p === 'next' && where.run) { where = { p: 'next', n: n ?? 1, unit: where.unit }; n = undefined; }
    const x = { ...(n !== undefined ? { n } : {}), ...(where ? { where } : {}), ...(loop ? { loop } : {}), at };
    if (c.k === 'tog') return { i: 'tog', st: c.v, legs: c.n!, ...x };
    if (c.k === 'inc') return { i: 'inc', dir: c.v as 'inc' | 'dec', ...(c.base ? { base: c.base } : {}), ...x, ...(evenly ? { evenly } : {}) };
    if (c.k === 'special') return { i: 'special', name: c.v, ...(c.legs ? { legs: c.legs } : {}), ...(c.base ? { base: c.base } : {}), ...x };
    return { i: 'st', st: c.v, ...(c.post ? { post: c.post } : {}), ...x, ...(evenly ? { evenly } : {}) };
  }

  /** A slip stitch that closes a ring or a round, or an ordinary one. */
  private slst(from: number, end: number, n: number | undefined, loop: Loop | undefined): Item[] | undefined {
    if (n !== undefined && n > 1) return undefined;
    const save = this.i;
    this.eat('to'); this.eatThe();
    if (this.eat('join', 'close')) {
      this.eat('rnd'); this.eat('with'); this.eat('to');
      if (this.ringWords(end)) return [{ i: 'close', at: this.span(from) }];
      const w = this.where(true);
      if (w && this.ringWords(end)) return [{ i: 'close', at: this.span(from) }];
      return [{ i: 'join', sure: true, ...(w ? { where: w } : {}), at: this.span(from) }];
    }
    this.i = save;
    if (this.ringWords(end)) return [{ i: 'close', at: this.span(from) }];
    this.i = save;
    // ("over to the corner space": into it; how many stitches are slipped over on the way is not said)
    const far = isW(this.c, 'across', 'along') && isW(this.peek(), 'to');
    if (far || (isW(this.c, 'over') && isW(this.peek(), 'to'))) this.i++;
    let w = this.where(true) ?? undefined;
    if (far && w?.p === 'first') w = { p: 'next', n: 1, unit: w.unit };
    if (w && this.ringWords(end)) return [{ i: 'close', at: this.span(from) }];
    if (w && (isW(this.c, 'to') && isW(this.peek(), 'join', 'close'))) { this.i += 2; if (this.ringWords(end)) return [{ i: 'close', at: this.span(from) }]; return [{ i: 'join', sure: true, where: w, at: this.span(from) }]; }
    if (!w && (this.i >= end || (this.c!.k === 'p' && !isP(this.c, '(')))) return [{ i: 'join', sure: false, at: this.span(from) }];
    if (!w) { this.i = save; return undefined; }
    const ws = this.moreWheres(w);
    if (ws.length === 1 && (w.p === 'first' || w.p === 'tch' || w.p === 'same') && !loop) return [{ i: 'join', sure: false, where: w, at: this.span(from) }];
    const times = this.times(false);
    const out: Item[] = ws.map((x) => ({ i: 'st', st: 'slst', where: x, ...(loop ? { loop } : {}), ...(far ? { far: true as const } : {}), at: this.span(from) }));
    return times ? [{ i: 'rep', items: out, times, at: this.span(from) }] : out;
  }

  /** What a chain says about itself: "(counts as dc)", ", counts as first dc,", "to count as". */
  private chainNote(it: Extract<Item, { i: 'ch' }>, end: number): void {
    const save = this.i;
    if (isP(this.c, '(') || isP(this.c, '[')) {
      const close = this.closing(this.i, end);
      if (close === undefined) return;
      const counts = readCounts(this.t.slice(this.i + 1, close));
      if (counts) { it.counts = counts; this.i = close + 1; }
      return;
    }
    if (isP(this.c, ',') || isP(this.c, '–') || isP(this.c, '-')) this.i++;
    if (isW(this.c, 'this', 'which', 'to', 'it', 'as', 'counts', 'count', 'counting', 'for', "don't", 'will')) {
      const a = this.i;
      let b = a;
      while (b < end && !(this.t[b].k === 'p' && [',', ';', '.', '(', '*'].includes(this.t[b].v))) b++;
      const words = this.t.slice(a, b);
      if (words.some((x) => isW(x, 'counts', 'count', 'counting', 'counted')) || (isW(words[0], 'as', 'for') && words.length <= 5 && words.some((x) => x.k === 'ord' && x.n === 1) && words.some((x) => x.k === 'stitch'))) {
        const counts = readCounts(words);
        if (counts) { it.counts = counts; this.i = b; return; }
      }
    }
    this.i = save;
  }

  // --- places ----------------------------------------------------------------------------------

  /** in/into/on/around + a place. `bare`: the preposition may be missing ("sl st to top of ch 3"). */
  private where(bare = false): Where | undefined {
    const save = this.i;
    if (isW(this.c, 'between')) { const got = this.whereAfter(); if (got) return got; }
    if (isW(this.c, 'in', 'on', 'around', 'over', 'at', 'to', 'across', 'under') || (isW(this.c, 'all') && isW(this.peek(), 'in'))) {
      this.eat('all');
      const w = this.t[this.i].v;
      this.i++;
      if (w === 'around' || w === 'over') { if (isW(this.c, 'post', 'the') && (isW(this.c, 'post') || isW(this.peek(), 'post'))) { while (isW(this.c, 'the', 'post', 'of')) this.i++; } }
      if (w === 'in' && this.eat('and')) { /* "in and around" */ this.eat('around'); }
      const got = this.whereAfter();
      if (got) {
        if ((w === 'around' || w === 'across') && got.p !== 'next' && got.p !== 'last' && got.p !== 'each' && got.p !== 'ring' && got.p !== 'same' && got.p !== 'first') { this.i = save; return undefined; }
        return got;
      }
      this.i = save;
      return undefined;
    }
    if (bare) { const got = this.whereAfter(); if (got) return got; }
    this.i = save;
    return undefined;
  }

  /** "and in each ch-3 sp around", "and next 2 sts" after a place. */
  private moreWheres(first: Where): Where[] {
    const out = [first];
    for (let guard = 0; guard < 4; guard++) {
      const save = this.i;
      if (!this.eat('and')) break;
      this.eat('then'); this.eat('also');
      // "sc in 2nd ch from hook and across"
      if (first.p === 'hook' && isW(this.c, 'across', 'to', 'around')) { const ext = this.extent(); if (ext) { out.push({ p: 'each', unit: { u: 'any' }, ext }); continue; } }
      const prep = isW(this.c, 'in', 'on');
      const spaceNext = (isW(this.c, 'ch') && ((this.peek()?.k === 'num' && isW(this.peek(2), 'sp', 'lp')) || isW(this.peek(), 'sp', 'lp'))) || (this.c?.k === 'num' && isW(this.peek(), 'ch') && isW(this.peek(2), 'sp', 'lp'));
      if (spaceNext) { const u = this.unit(); if (u && u.u === 'sp') { delete (u as { tookNumber?: true }).tookNumber; out.push({ p: 'next', n: 1, unit: u }); continue; } this.i = save; break; }
      if (!prep && !isW(this.c, 'each', 'next', 'last') && !(isW(this.c, 'the') && isW(this.peek(), 'next', 'last', 'same'))) { this.i = save; break; }
      const w = prep ? this.where() : this.whereAfter();
      if (!w) { this.i = save; break; }
      if (isW(this.c, 'work') || (isP(this.c, ':'))) { this.i = save; break; }
      out.push(w);
    }
    return out;
  }

  /** The place itself, after the preposition. */
  private whereAfter(): Where | undefined {
    const save = this.i;
    this.eatThe();
    const fail = (): undefined => { this.i = save; return undefined; };
    const c = this.c;
    if (!c || c.k === 'p') return fail();
    // "into the 7 chain": the loop they make
    if (this.i > save && c.k === 'num' && isW(this.peek(), 'ch') && isW(this.t[save], 'the') && !isW(this.t[save - 1], 'of', 'over')) { this.i += 2; this.eat('st'); this.eat('sp', 'lp'); const w: Where = { p: 'next', n: 1, unit: { u: 'sp', len: c.n! } }; this.eatOf(); return w; }
    const done = (w: Where): Where => { const ref = this.eatOf(); if (ref !== undefined && (w.p === 'next' || w.p === 'each')) w.ref = ref; return w; };
    // "sc in 10", "inc in 1 around"
    if (c.k === 'num' && c.n! >= 1 && (!this.peek() || (this.peek()!.k === 'p' && [',', '.', ';', ')', ']', '*'].includes(this.peek()!.v)) || isW(this.peek(), 'around', 'across', 'rep', 'until', 'to', 'x', 'all', 'and', 'then') || (this.peek()?.k === 'num' && isW(this.peek(2), 'times')))) { this.i++; return { p: 'next', n: c.n!, unit: { u: 'any' } }; }
    // "sc in 7 sts": the next seven
    if (c.k === 'num' && c.n! > 1 && isW(this.peek(), 'st') && !isW(this.peek(2), 'below', 'tog')) { const n = c.n!; this.i += 2; return { p: 'next', n, unit: { u: 'st' } }; }
    // "into 1 loop", "into one stitch": the next one; "into successive loops": one after the other
    if (c.k === 'num' && c.n === 1 && isW(this.peek(), 'lp', 'st') && !this.isExtentAt(2)) { this.i += 2; return { p: 'next', n: 1, unit: this.t[this.i - 1].v === 'lp' ? { u: 'sp', loop: true } : { u: 'st' } }; }
    if (isW(c, 'successive', 'consecutive', 'following') && isW(this.peek(), 'lp', 'st')) { this.i += 2; return { p: 'next', n: 1, unit: this.t[this.i - 1].v === 'lp' ? { u: 'sp', loop: true } : { u: 'st' }, run: true }; }
    // back loop of …
    if (isW(c, 'mr') || (isW(c, 'mc') && !this.ctx.colour(this.t, this.i))) { this.i++; return { p: 'ring', make: true }; }
    if (isW(c, 'ring', 'circle')) { this.i++; return { p: 'ring' }; }
    if (isW(c, 'center') && isW(this.peek(), 'of') && (isW(this.peek(2), 'ring', 'circle') || (isW(this.peek(2), 'the') && isW(this.peek(3), 'ring', 'circle')))) { this.i += isW(this.peek(2), 'the') ? 4 : 3; return { p: 'ring' }; }
    if (isW(c, 'base', 'bottom', 'foot') && isW(this.peek(), 'of')) { this.i += 2; this.eatThe(); this.eat('same'); this.eat('beg'); this.eatThe(); if (this.eat('ch', 'begch', 'tch')) { if (this.c?.k === 'num') this.i++; return { p: 'same' }; } return fail(); }
    if (isW(c, 'st') && isW(this.peek(), 'at') && this.t.slice(this.i, this.i + 5).some((x) => isW(x, 'base'))) { while (!isW(this.c, 'base')) this.i++; return this.whereAfter(); }
    if (isW(c, 'join') && isW(this.peek(), 'st')) { this.i += 2; return { p: 'same' }; }
    if (isW(c, 'same')) {
      this.i++;
      const u = this.unit();
      if (!u) { if (this.eat('place', 'spot', 'one', 'location')) { /* */ } }
      if (isW(this.c, 'as', 'where')) {
        this.i++; this.eatThe();
        this.eat('beg', 'prev', 'last');
        const one = this.c?.k === 'ord' && this.c.n === 1;
        if (this.c?.k === 'ord') this.i++;
        // "2 sc in same ch as first st", at the end of a round: back where it began
        if (one && (isW(this.c, 'st') || (this.c?.k === 'stitch' && this.c.v !== 'slst'))) { this.i++; this.eat('st'); return { p: 'same', first: true }; }
        if (this.c?.k === 'stitch') this.i++;
        else if (this.eat('join', 'ch', 'begch', 'tch', 'base', 'before')) { if (this.t[this.i]?.k === 'num') this.i++; if (isW(this.c, 'st')) this.i++; if (isW(this.c, 'with')) { this.i++; this.eatThe(); if (this.t[this.i]?.k === 'stitch') this.i++; } }
      }
      return { p: 'same' };
    }
    // "sc in the remaining chains"
    if (isW(c, 'rem') && isW(this.peek(), 'st', 'ch', 'sp', 'lp') && !(this.peek(2) && isW(this.peek(2), 'sp', 'lp'))) { this.i++; const u = this.unit(); if (u) return done({ p: 'each', unit: u, ext: this.extent() ?? {} }); }
    if (isW(c, 'it')) { this.i++; return { p: 'same' }; }
    if (isW(c, 'any', 'anywhere')) { this.i++; const u = this.unit() ?? { u: 'any' }; return done({ p: 'next', n: 1, unit: u }); }
    if (isW(c, 'top', 'tops')) {
      this.i++; if (!this.eat('of')) return fail();
      this.eatThe();
      if (this.c?.k === 'ord' && this.c.n === 1) { this.i++; if (isW(this.c, 'ch', 'begch')) { this.chainName(); return { p: 'tch' }; } const u = this.unit(); return { p: 'first', n: 1, unit: u ?? { u: 'any' } }; }
      if (this.chainName()) return { p: 'tch' };
      const nx = this.eat('next'), ls = this.eat('last');
      const u = this.unit();
      if (u) return done(ls ? { p: 'last', n: 1, unit: u } : nx ? { p: 'next', n: 1, unit: u } : { p: 'first', n: 1, unit: u });
      return fail();
    }
    if (isW(c, 'tch', 'begch')) { this.i++; if (this.c?.k === 'num') this.i++; return { p: 'tch' }; }
    if (isW(c, 'beg')) {
      this.i++;
      if (isW(this.c, 'ch')) { this.chainName(); return { p: 'tch' }; }
      const u = this.unit(); if (u) return { p: 'first', n: 1, unit: u };
      return fail();
    }
    if (c.k === 'ord') {
      const n = c.n!;
      this.i++;
      // "2nd ch from hook", "third of 7ch", "3rd ch of beg ch-5", "3rd dc of next shell"
      const save2 = this.i;
      if (isW(this.c, 'ch')) {
        this.i++; this.eat('st');
        if (this.eat('from')) { this.eatThe(); if (this.eat('hook')) return { p: 'hook', n }; return fail(); }
        if (isW(this.c, 'of', 'in')) { this.i++; this.eatThe(); if (this.chainName()) return { p: 'tch', ord: n }; this.eat('next', 'each', 'first'); { const u = this.unit(); if (u && u.u === 'sp') return done({ p: 'next', n: 1, unit: { u: 'sp', ...(u.len ? { len: u.len } : {}), nth: n } }); } return fail(); } else if (this.c?.k !== 'num') return n === 1 ? { p: 'first', n: 1, unit: { u: 'ch' } } : { p: 'tch', ord: n };
        this.i = save2;
      }
      if (this.eat('of')) { this.eatThe(); if (this.chainName()) return { p: 'tch', ord: n }; if (this.c?.k === 'num' && isW(this.peek(), 'ch')) { this.i += 2; return { p: 'tch', ord: n }; } return fail(); }
      const cnt = n === 1 && this.c?.k === 'num' && !(isW(this.peek(), 'ch') && this.peek()!.tight && isW(this.peek(2), 'sp', 'lp', 'corner')) ? this.t[this.i++].n! : 1;
      const u = this.unit();
      if (u) {
        if (isW(this.c, 'of')) {
          const s3 = this.i; this.i++; this.eatThe(); this.eat('next', 'each');
          if (this.c?.k === 'special') { const nm = this.c.v; this.i++; return done({ p: 'next', n: 1, unit: { u: 'special', name: nm, part: n } }); }
          this.i = s3;
        }
        if (n === 1 && u.u === 'ch' && isW(this.c, 'of', 'in')) {
          const s4 = this.i; this.i++; this.eatThe(); this.eat('next', 'first', 'same');
          const u2 = this.unit();
          if (u2 && u2.u === 'sp') return { p: 'next', n: cnt, unit: { u: 'ch' } };
          this.i = s4;
        }
        if (n === 1) return done({ p: 'first', n: cnt, unit: u });
        if ((u.u === 'st' || u.u === 'sp') && (!this.c || this.c.k === 'p' || isW(this.c, 'and'))) return { p: 'next', n: 1, unit: u, ord: n };
        return fail();
      }
      if (n === 1) { if (isW(this.c, 'of') ) return fail(); return { p: 'first', n: cnt, unit: { u: 'any' } }; }
      return fail();
    }
    if (isW(c, 'last', 'final')) {
      this.i++;
      const n = this.c?.k === 'num' ? this.t[this.i++].n! : 1;
      const u = this.unit() ?? { u: 'any' as const };
      if (isW(this.c, 'made', 'worked', 'just')) { while (isW(this.c, 'made', 'worked', 'just')) this.i++; return { p: 'made' }; }
      return done({ p: 'last', n, unit: u });
    }
    if (isW(c, 'each')) {
      this.i++;
      this.eat('one'); if (this.eat('of')) this.eatThe(); this.eatThe();
      if (isW(this.c, 'last', 'final') && this.peek()?.k === 'num') { this.i++; const n = this.t[this.i++].n!; return done({ p: 'last', n, unit: this.unit() ?? { u: 'any' } }); }
      const nx = this.eat('next');
      if (!nx && this.c?.k === 'ord' && this.c.n === 1) this.i++;
      this.eat('rem');
      if (this.c?.k === 'num' && !(isW(this.peek(), 'ch') && isW(this.peek(2), 'sp', 'lp', 'corner') && (!nx || this.peek()!.tight))) { const n = this.c.n!; this.i++; const u = this.unit(); if (!u && !nx) return fail(); return done({ p: 'next', n, unit: u ?? { u: 'any' }, each: true }); }
      if (nx) { const u = this.unit(); return done({ p: 'next', n: 1, unit: u ?? { u: 'any' } }); }
      let u: Unit = this.unit() ?? { u: 'any' };
      // "each st and ch-1 sp", "each dc and each ch"
      const s3 = this.i;
      if (this.eat('and')) {
        this.eat('in'); this.eat('each');
        const s4 = this.i;
        const u2 = this.unit();
        if (u2 && (u2.u === 'sp' || u2.u === 'ch') && u.u === 'st' && !this.itemFollows()) u = u2.u === 'ch' ? { u: 'both', perCh: true } : { u: 'both', ...(u2.len ? { len: u2.len } : {}) };
        else { this.i = s3; void s4; }
      }
      // "in each space between groups around"
      if (u.u === 'sp' && isW(this.c, 'between')) { const g = this.whereAfter(); if (g?.p === 'between') { g.each = true; this.extent(); return g; } }
      const ref = this.eatOf();
      const ext = this.extent() ?? {};
      const ref2 = this.eatOf();
      const r = ref ?? ref2;
      return { p: 'each', unit: u, ext, ...(r !== undefined ? { ref: r } : {}) };
    }
    if (isW(c, 'all')) { this.i++; const n = this.c?.k === 'num' ? this.t[this.i++].n : undefined; void n; const u = this.unit(); if (!u) return fail(); return { p: 'each', unit: u, ext: this.extent() ?? {} }; }
    if (isW(c, 'next')) {
      this.i++;
      const n = this.c?.k === 'num' && !isW(this.peek(), 'times') ? this.t[this.i++].n! : undefined;
      // "next ch-2 sp" / "next 2 ch-2 sps" / "next 3 ch"
      const u = this.unit(n);
      if (u && 'tookNumber' in u) { const { tookNumber: _t, ...rest } = u as Unit & { tookNumber: true }; void _t; return done({ p: 'next', n: 1, unit: rest as Unit }); }
      return done({ p: 'next', n: n ?? 1, unit: u ?? { u: 'any' } });
    }
    if (isW(c, 'between', 'sp') || (isW(c, 'center') && isW(this.peek(), 'of'))) {
      if (isW(c, 'between') || isW(this.peek(), 'between')) {
        this.i++; this.eat('between');
        // up to the next separator: "between next 2 sts", "between the V's", "between 3-dc groups"
        const every = this.eat('each', 'every');
        const a = this.i;
        while (this.c && this.c.k !== 'p') { if (isW(this.c, 'and') && this.t[this.i + 1] && (this.t[this.i + 1].k === 'num' || this.t[this.i + 1].k === 'stitch')) break; if (isW(this.c, 'around', 'across')) break; this.i++; }
        return { p: 'between', name: this.text(a, this.i), ...(every ? { each: true as const } : {}) };
      }
    }
    if (isW(c, 'center')) {
      this.i++;
      const u = this.unit();
      const s3 = this.i;
      if (this.eat('of')) { this.eatThe(); this.eat('next', 'each'); if (this.t[this.i]?.k === 'ord') this.i++; if (this.c?.k === 'special') { const nm = this.c.v; this.i++; return done({ p: 'next', n: 1, unit: { u: 'special', name: nm, part: 'center' } }); } const u3 = this.unit(); if (this.c?.k === 'ord') this.i++; const u4 = u3 ?? this.unit(); if (u4 && u4.u === 'sp') return done({ p: 'next', n: 1, unit: { u: 'sp', ...(u4.len ? { len: u4.len } : {}), mid: true } }); this.i = s3; }
      if (u) return done({ p: 'next', n: 1, unit: u });
      return fail();
    }
    if (isW(c, 'corner')) { const u = this.unit()!; return done({ p: 'next', n: 1, unit: u, bare: true }); }
    // "in dc", "in ch-2 sp", "in 2ch sp", "in ch-1 sp of next V-st", "in st"
    const u = this.unit();
    if (u) {
      if ('tookNumber' in u) delete (u as { tookNumber?: true }).tookNumber;
      if (isW(this.c, 'of') || isW(this.c, 'in')) {
        const s3 = this.i; this.i++; this.eatThe();
        const each = this.eat('each'); if (!each) this.eat('next');
        if (this.c?.k === 'special') {
          const nm = this.c.v; this.i++;
          const unit: Unit = { u: 'special', name: nm, part: u.u === 'sp' ? 'sp' : 'center', ...(u.u === 'sp' && u.len ? { len: u.len } : {}) };
          return each ? { p: 'each', unit, ext: this.extent() ?? {} } : done({ p: 'next', n: 1, unit });
        }
        this.i = s3;
      }
      if (u.u === 'sp' && isW(this.t[save], 'ring')) return { p: 'ring' };
      if (isW(this.c, 'just', 'made') || (isW(this.c, 'you') && isW(this.peek(), 'just'))) { while (isW(this.c, 'just', 'made', 'worked', 'you', 'completed')) this.i++; return { p: 'made' }; }
      const ext = this.extent();
      if (ext && u.u !== 'sp') return { p: 'each', unit: u, ext };
      return done({ p: 'next', n: 1, unit: u, bare: true });
    }
    return fail();
  }

  /** Is the next word the start of an instruction ("sc in …") rather than the rest of a place? */
  private itemFollows(): boolean { return isW(this.c, 'in') || this.c?.k === 'stitch'; }

  /** "beg ch-3", "ch 3", "turning ch", "3ch", "beginning ch", "first ch-3", "ch". */
  private chainName(): boolean {
    const save = this.i;
    const sp = () => isW(this.t[this.i], 'sp', 'lp', 'corner');
    this.eat('beg', 'turning', 'prev', 'initial'); if (this.c?.k === 'ord' && this.t[this.i].n === 1) this.i++;
    if (this.t[this.i]?.k === 'num' && isW(this.peek(), 'ch')) { this.i += 2; if (sp()) { this.i = save; return false; } return true; }
    if (this.eat('tch', 'begch')) { if (this.t[this.i]?.k === 'num') this.i++; return true; }
    if (this.eat('ch')) { if (this.t[this.i]?.k === 'num') this.i++; this.eat('st'); if (sp()) { this.i = save; return false; } return true; }
    this.i = save;
    return false;
  }

  /** "of previous round", "of ring", "from previous row", "of Rnd 2", "below" → the round named, if any. */
  private eatOf(): number | undefined {
    const save = this.i;
    // "in last round", "in the previous row"
    if (isW(this.c, 'in')) { const k = isW(this.peek(), 'the') ? 2 : 1; if (isW(this.peek(k), 'last', 'prev', 'preceding', 'previous') && isW(this.peek(k + 1), 'rnd', 'row')) { this.i += k + 2; return undefined; } }
    if (this.eat('of', 'from', 'on')) {
      this.eatThe();
      const prev = this.eat('prev', 'last');
      if (isW(this.c, 'rnd', 'row')) { this.i++; if (this.c?.k === 'num') { const n = this.c.n!; this.i++; return n; } return undefined; }
      if (prev) { this.i = save; return undefined; }
      if (isW(this.c, 'ring', 'circle', 'foundation')) { this.i++; this.eat('ch'); return undefined; }
      if (this.c?.k === 'ord' && isW(this.peek(), 'rnd', 'row')) { const n = this.c.n!; this.i += 2; return n; }
      this.i = save;
    }
    if (isW(this.c, 'below')) this.i++;
    return undefined;
  }

  /** The name of what is worked into. `n`: a number already read before it ("next 2 ch sp" may be one ch-2 sp). */
  private unit(n?: number): (Unit & { tookNumber?: true }) | undefined {
    const c = this.c;
    if (!c || c.k === 'p') return undefined;
    if (isW(c, 'corner')) { this.i++; if (this.eat('ch')) { if (this.c?.k === 'num') this.i++; } this.eat('sp', 'st', 'lp'); if (this.t[this.i]?.k === 'stitch' && (!this.peek() || this.peek()!.k === 'p')) this.i++; return { u: 'corner' }; }
    if (isW(c, 'st')) { this.i++; return { u: 'st' }; }
    if (isW(c, 'sp', 'lp')) { this.i++; return c.v === 'lp' ? { u: 'sp', loop: true } : /^gaps?$/i.test(c.raw) ? { u: 'sp', gap: true } : { u: 'sp' }; }
    if (isW(c, 'v') || isW(c, "v's")) { this.i++; return { u: 'special', name: 'vst' }; }
    if (isW(c, 'row') && isW(this.peek(), 'end', 'ends')) { this.i += 2; return { u: 'row' }; }
    if (isW(c, 'end', 'ends') && isW(this.peek(), 'of') && isW(this.peek(2), 'row')) { this.i += 3; return { u: 'row' }; }
    if (isW(c, 'ch')) {
      const save = this.i;
      this.i++;
      this.eat('st');
      if (this.c?.k === 'num') {
        const len = this.c.n!; this.i++;
        this.eat('corner');
        if (this.eat('sp', 'lp')) { return { u: 'sp', len }; }
        if (isW(this.c, 'st') || !this.t[this.i] || this.t[this.i].k === 'p' || !isW(this.c, 'and')) { // "next ch-3": the space it makes
          return { u: 'sp', len };
        }
        this.i = save + 1;
      }
      this.eat('corner');
      if (this.eat('sp', 'lp')) return { u: 'sp', ...(n !== undefined && n > 0 && this.t[this.i - 2]?.tight && this.t[save].tight ? { len: n, tookNumber: true as const } : {}) };
      return { u: 'ch' };
    }
    // 2ch sp, 3-ch loop, 2 ch corner space
    if (c.k === 'num' && isW(this.peek(), 'ch')) {
      const s2 = this.i;
      const len = c.n!; this.i += 2;
      this.eat('corner');
      if (this.eat('sp', 'lp')) return { u: 'sp', len };
      this.i = s2;
      return undefined;
    }
    if (c.k === 'stitch') { this.i++; if (isW(this.c, 'st') && !isW(this.peek(), 'in')) this.i++; return { u: 'st', name: c.v }; }
    if (c.k === 'special') {
      this.i++;
      if (this.eat('sp')) return { u: 'special', name: c.v, part: 'sp' };
      return { u: 'special', name: c.v };
    }
    if (c.k === 'inc') { this.i++; this.eat('st'); return { u: 'st' }; }
    return undefined;
  }
}

/** "counts as dc", "counts as first dc and ch-2 sp here and throughout", "= 1 dc", "does not count as a stitch" */
export function readCounts(t: Tok[]): Counts | undefined {
  const w = t.filter((x) => x.k !== 'p');
  if (!w.length) return undefined;
  const eq = isP(t[0], '=');
  const said = w.some((x) => isW(x, 'counts', 'count', 'counted', 'counting'));
  // "ch 2 (not a stitch)"
  if (!said && !eq && w.length <= 4 && isW(w[0], 'not') && isW(w[w.length - 1], 'st')) return { no: true };
  // "ch 3 (first dc)", "ch 4 (first dc + ch 1)", "ch 3 for first dc"
  if (!said && !eq && isW(w[0], 'for', 'as') && w.length > 1) return readCounts(t.slice(t.indexOf(w[1])));
  if (!said && !eq && w[0].k === 'ord' && w[0].n === 1 && w[1]?.k === 'stitch' && STITCHES.has(w[1].v) && w.length <= 5 && w.slice(2).every((x) => isW(x, 'ch', 'and', 'plus', '+') || x.k === 'num')) {
    const c = w.findIndex((x) => isW(x, 'ch'));
    return { as: w[1].v, ...(c > 0 ? { ch: w[c + 1]?.n ?? w[c - 1]?.n ?? 1 } : {}) };
  }
  if (!said && !eq) return undefined;
  if (w.some((x) => isW(x, "don't", 'not', 'never', 'nor', 'no'))) return { no: true };
  const from = eq ? 0 : w.findIndex((x) => isW(x, 'counts', 'count', 'counted', 'counting')) + 1;
  const rest = w.slice(from);
  const out: Counts = {};
  for (let i = 0; i < rest.length; i++) {
    const x = rest[i];
    if (x.k === 'stitch' && STITCHES.has(x.v) && !out.as) out.as = x.v;
    else if (isW(x, 'ch') && out.ch === undefined) {
      if (rest[i + 1]?.k === 'num') { out.ch = rest[i + 1].n; i++; } else if (rest[i - 1]?.k === 'num') out.ch = rest[i - 1].n;
      else out.ch = 1;
    } else if (isW(x, 'st') && !out.as) out.as = '?';
  }
  if (!out.as) return said && rest.length === 0 ? { as: '?' } : rest.some((x) => x.k === 'num') || said ? { as: '?', ...(out.ch ? { ch: out.ch } : {}) } : undefined;
  return out;
}
