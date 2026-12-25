/**
 * The reader: sorted lines → rounds as loose trees → rounds in the app's notation, one after the
 * other on the stitches of the round below. Every open wording is tried both ways; a reading that
 * does not compile, leaves stitches over or misses the written count falls behind. What is still
 * open at the end is asked.
 */
import type { Graph } from '../graph/types';
import { compilePattern } from '../notation';
import { cleanText } from './clean';
import { colourAt } from './colours';
import { unusedNumbers, unusedStitch } from './audit';
import { flow, inRing } from './flow';
import { takeSize } from './sizes';
import { agrees, madeIn, parseCount, takeCount, thingsMissing, uneven, writeCount, type Count } from './count';
import { type Facts, gatherFacts, named, unalias } from './facts';
import { type Block, type Label, makeOf, type Part, sortLines } from './lines';
import { Phrases } from './phrase';
import { signature } from './same';
import { PASTED_SOURCE } from './source';
import type { Item } from './tree';
import { has, walkItems } from './tree';
import type { Answers, LineReport, PasteOptions, PasteResult, RowCount, Place, Question, Remark } from './types';
import { isP, isW, join, stitchy, type Tok } from './words';
import { belowOf, type Pick, Writer, type Written, type WriteContext } from './write';


/** One line of instructions: a round, a run of equal rounds, or the start of a piece. */
interface Work {
  id: number;
  items: Item[];
  count?: Count;
  /** round numbers as written; empty for instructions without a number */
  from: number;
  to: number;
  kind: 'round' | 'row' | 'start';
  lines: number[];
  toks: Tok[];
  /** written words, for the comment when it cannot be read */
  said: string;
  at: Place;
  /** the colour named on the label of a round that is "as Row 2" */
  hue?: Item;
  /** notes that stand before it */
  before: { text: string; line: number; more?: number[] }[];
  /** the count of the round this one repeats: it holds here only as long as the number stays the same */
  echo?: Count;
  /** "repeat Row 3 until you have 10 sts": repeats of `size` rows, as many as that takes */
  goal?: { id: number; n: number; size: number; k: number; line: number };
  /** the same with the count at its end read as work, when it may be either */
  other?: { items: Item[]; count?: Count };
  /** numbers in the words that nothing was made of */
  unused?: string;
  /** cannot be placed: why */
  bad?: string;
}

/** A round to write: one number of a work, or a repeat of it further on. */
interface Row { work: Work; no: number; last: boolean; extra?: { line: number } }

interface RowOut {
  row: Row;
  no: number;
  kind: 'Rnd' | 'Row' | 'Foundation';
  text: string;
  count: string;
  /** stitches it makes */
  made: number;
  /** does the pattern itself say how many? yes: the same number; no: another one */
  check?: 'yes' | 'no';
  colour?: string;
  fasten: boolean;
  notes: string[];
  /** said behind "fasten off": they stand after it */
  after?: string[];
  /** instructions without a number that were written into this round: "Make a magic ring." */
  also?: Work[];
}

interface State {
  i: number;
  out: RowOut[];
  picks: Map<string, { pick: Pick; option: string; row: number }>;
  evidence: number;
  /** the part of it that comes from numbers printed in the pattern */
  counts: number;
  prior: number;
  remarks: Remark[];
  lostNotes: Map<number, string>;
  graph?: Graph;
  /** the colour said between two rounds */
  nextColour?: string;
  /** the foundation chain waits to be written into the first row */
  sig: string;
  dead?: { row: number; why: string; at?: Place };
}

interface PartRead { part: Part; name: string; rows: RowOut[]; works: Work[]; stopped?: { work: Work; why: string }; state?: State; tail: { text: string; line: number; more?: number[] }[]; kind: 'Rnd' | 'Row' }

const WIDTH = 16;
const TOO_BIG = 'From here on the piece is bigger than the app can hold';
const LEAD = new Set(['foundation', 'ring', 'row', 'rnd', 'base', 'beg', 'to', 'setup', 'set', 'up', 'ch', 'finish', 'end', 'off', 'the', 'border', 'edging', 'edge', 'trim', 'brim', 'center', 'last', 'final', 'first', 'next', 'now', 'pattern', 'instructions', 'color']);

export function readPattern(raw: string, opts: PasteOptions = {}): PasteResult {
  const answers = opts.answers ?? {};
  const lines = cleanText(raw);
  const sorted = sortLines(lines);
  const size = takeSize(sorted, lines, answers);
  const facts = gatherFacts(lines, sorted);
  if (answers.terms === 'US' || answers.terms === 'UK') facts.terms = { ...facts.terms, terms: answers.terms };

  const reader = new Reader(facts, answers);
  if (size) reader.questions.set('size', size);
  const parts: PartRead[] = [];
  const mk = makeOf(sorted.title) ?? (Number(/\((?:x|×)\s*(\d+)\)/i.exec(sorted.title)?.[1]) || undefined);
  if (mk && sorted.parts.length === 1 && sorted.parts[0].make === 1) sorted.parts[0].make = Math.max(1, Math.min(50, mk));
  for (const p of sorted.parts) {
    const prev = parts[parts.length - 1];
    if (!p.blocks.some((b) => b.t !== 'note')) { if (prev) prev.tail.push(...p.blocks.map((b) => (b as Extract<Block, { t: 'note' }>)).map((b) => ({ text: b.text, line: b.line, ...(b.more ? { more: b.more } : {}) }))); continue; }
    if (p.onward && prev) { if (prev.stopped) reader.waitFor(prev, p); else reader.goOn(prev, p); continue; }
    parts.push(reader.part(p, sorted.title));
  }
  return assemble(raw, lines, sorted, facts, parts, reader, answers);
}

/** "– 27 dc, counting the skipped chains", "(25 sts including the turning ch)": the words behind a number are about the number. */
function countingIn(t: Tok[]): Tok[] {
  const i = t.findIndex((x, k) => k > 1 && x.k === 'word' && /^(?:counting|including|incl)$/i.test(x.raw) && t.slice(Math.max(0, k - 5), k).some((y) => y.k === 'num'));
  if (i < 0) return t;
  let e = i + 1;
  while (e < t.length && t[e].k !== 'p') e++;
  if (e - i > 9 || !t.slice(i, e).some((x) => isW(x, 'ch', 'tch', 'begch', 'st')) || (e < t.length && !['.', ')', ']', ','].includes(t[e].v))) return t;
  const a = isP(t[i - 1], ',') ? i - 1 : i;
  return [...t.slice(0, a), ...t.slice(e)];
}

class Reader {
  readonly questions = new Map<string, Question>();
  readonly remarks: Remark[] = [];
  readonly lineWhy = new Map<number, { status: LineReport['status']; why?: string }>();
  private ids = 0;

  constructor(private f: Facts, private answers: Answers) {}

  // --- words into works ------------------------------------------------------------------------

  private items(t: Tok[]): Item[] {
    const f = this.f;
    let words = named(join(unalias(t, f)), f);
    // "1 single crochet into the 1st chain" beside long stitches: the old British name of the slip stitch
    if (f.terms.terms === 'UK') words = words.map((x) => { if (x.k !== 'stitch' || x.v !== 'sc') return x; if (!this.remarks.some((r) => /old British/.test(r.text))) this.remarks.push({ line: x.line, kind: 'reworded', text: `“${x.raw}” is read as a slip stitch, its name in old British patterns.` }); return { ...x, v: 'slst' }; });
    return Phrases.read(words, { colour: (w, i) => colourAt(f.palette, w, i), main: this.main ?? (f.terms.terms === 'UK' ? 'dc' : 'sc') });
  }

  private said(t: Tok[]): string { return t.map((x, i) => (i && !(x.tight && t[i - 1].line === x.line) ? ' ' : '') + x.raw).join(''); }

  private work(plain: Tok[], label: Label | undefined, lines: number[]): Work {
    const toks = countingIn(unalias(plain, this.f));
    let count: Count | undefined;
    let t = toks;
    const fromLabel = label ? parseCount(label.paren) : undefined;
    // "Foundation:", "To begin:", "Border:" in front of the instructions
    let lead: string | undefined;
    let coloured: Item[] = [];
    if (!label) { const c = t.findIndex((x) => isP(x, ':')); if (c > 0 && c <= 10 && !join(t.slice(0, c)).some((x, k, a) => stitchy(x) && !(isW(x, 'ch') && a[k + 1]?.k !== 'num' && a[k - 1]?.k !== 'num'))) { const pre = this.items(t.slice(0, c)).filter((x) => x.i === 'color'); const hue = this.onlyColour(t.slice(0, c)); if (pre.length) coloured = pre; else if (hue) coloured = [{ i: 'color', key: hue, at: { line: t[0].line, start: t[0].start, end: t[c - 1].line === t[0].line ? t[c - 1].end : t[0].end } }]; else if (!t.slice(0, c).every((x) => x.k === 'word' && LEAD.has(x.v))) lead = this.said(t.slice(0, c)); t = t.slice(c + 1); } }
    const plainToks = t;
    const got = takeCount(join(t));
    if (got.count) { count = got.count; t = got.toks; } else if (fromLabel) count = fromLabel;
    let items = this.items(t).filter((x) => { if (x.i !== 'told') return true; this.f.chains.push({ ...(x.n !== undefined ? { n: x.n } : {}), counts: x.counts, line: x.at.line }); return false; });
    // "Rnds 5-9: sc": in every stitch
    if (label) {
      const does = items.filter((x) => !['note', 'color', 'turn', 'stay', 'ch', 'join', 'fo', 'loops'].includes(x.i));
      const one = does[0];
      if (does.length === 1 && one.i === 'st' && one.st !== 'slst' && one.n === undefined && !one.where) one.where = { p: 'each', unit: { u: 'any' }, ext: {} };
    }
    const lostNumbers = unusedNumbers(named(join(t), this.f), items);
    const lostStitch = unusedStitch(named(join(t), this.f), items);
    if (coloured.length) items = [...coloured, ...items];
    if (lead) items = [{ i: 'note', text: lead, at: { line: lines[0], start: 0, end: 0 } }, ...items];
    for (const x of items) if (x.i === 'ch' && x.counts && !x.counts.ch && !this.f.chains.some((c) => c.n === x.n)) { const c = x.counts; this.f.chains.push({ n: x.n, counts: c, line: x.at.line + 1, said: true }); }
    if (label?.paren.length && !fromLabel) {
      for (let i = 0; i < label.paren.length; i++) { const c = colourAt(this.f.palette, label.paren, i); if (c) { items = [{ i: 'color', key: c.key, at: label.at }, ...items]; break; } }
    }
    // "Ch 3, 11 dc into a magic ring": the ring comes first
    const makes = (x: Item): boolean => ('where' in x && x.where?.p === 'ring' && !!x.where.make) || (x.i === 'rep' && x.items.some(makes));
    const k0 = items.findIndex((x) => x.i !== 'ch' && x.i !== 'color' && x.i !== 'note' && x.i !== 'loops');
    if (k0 > 0 && makes(items[k0]) && items.slice(0, k0).some((x) => x.i === 'ch')) { const c0 = items.findIndex((x) => x.i === 'ch'); items = [...items.slice(0, c0), { i: 'mr', at: items[k0].at }, ...items.slice(c0)]; }
    // "Rows 1-2: Ch 41, sc in 2nd ch … across. Ch 1, turn, sc across.": two rows told in one line, not one row worked twice
    const told2 = !!label && label.to > label.from && has(items, (x) => 'where' in x && x.where?.p === 'hook') && items.some((x) => x.i === 'ch' && x.n > 5);
    let other: Work['other'];
    if (got.weak) { const more = this.items(join(plainToks)).filter((x) => x.i !== 'told'); if (more.length > items.length) other = { items: [...coloured, ...more], ...(fromLabel ? { count: fromLabel } : {}) }; }
    const first = toks[0];
    const at: Place = label?.at ?? (first ? { line: first.line, start: first.start, end: toks.filter((x) => x.line === first.line).at(-1)!.end } : { line: lines[0] ?? 1, start: 0, end: 0 });
    return {
      id: this.ids++, items, ...(count ? { count } : {}), ...(other ? { other } : {}), from: label ? label.from : 0, to: label ? label.to : 0,
      kind: label ? (label.kind ?? 'round') : 'start', lines: [...lines], toks, ...(lostNumbers.length || lostStitch ? { unused: lostNumbers.length ? `The number ${lostNumbers.join(' and ')}` : `“${lostStitch}”` } : {}), said: this.said(toks), at, before: [],
      ...(told2 ? { bad: 'Several rows are told together here; give each a line of its own' } : {}),
    };
  }

  /** The works of a part, in order, with the notes between them. */
  private works(p: Part, carry: Work[] = []): { works: Work[]; tail: { text: string; line: number; more?: number[] }[]; kind: 'Rnd' | 'Row' } {
    const works: Work[] = [];
    let notes: { text: string; line: number; more?: number[] }[] = [];
    let every: Work | undefined;
    const add = (w: Work) => {
      w.before = notes; notes = []; works.push(w);
      // "Change to black." on a line of its own: for the round that follows
      if (this.nextColour) { if (!w.items.some((x) => x.i === 'color')) w.items = [{ i: 'color', key: this.nextColour.key, at: { ...w.at } }, ...w.items]; this.nextColour = undefined; }
    };
    this.nextColour = undefined;
    const lastNo = () => { for (let k = works.length - 1; k >= 0; k--) if (works[k].kind !== 'start') return works[k].to; return carry.length ? carry[carry.length - 1].to : 0; };
    if (p.head.length) { const c = this.headColour(p.head); if (c) notes.push(); if (c) this.pendingColour = c; }
    for (const b of p.blocks.flatMap((x) => this.repeatBehind(x))) {
      if (b.t === 'note') {
        const late = works[works.length - 1];
        if (late && /^(?:fasten|finish|cut)/i.test(b.text)) { /* handled as words */ }
        notes.push({ text: b.text, line: b.line, ...(b.more ? { more: b.more } : {}) }); continue;
      }
      if (b.t === 'free') { this.free(b, works, add, notes, [...carry, ...works], lastNo, !!p.blocks.slice(p.blocks.indexOf(b) + 1).length && p.blocks.slice(p.blocks.indexOf(b) + 1).some((x) => x.t === 'round')); continue; }
      const L = b.label;
      if (L.every) { every = this.work(b.toks, L, b.lines); every.from = L.from; every.to = L.to; continue; }
      const nos = L.list ?? undefined;
      // "Row 3: repeat Row 2 until it measures 60 cm": a label in front of what is said for all the rows to come
      if (L.from === L.to && !nos && works.some((x) => x.kind !== 'start') && b.toks.some((x) => isW(x, 'until', 'till', 'til')) && this.repeatOf(join(b.toks), lastNo()) && lastNo() === L.from - 1) { this.free({ t: 'free', toks: b.toks, lines: b.lines }, works, add, notes, [...carry, ...works], lastNo); continue; }
      const w = this.work(b.toks, L, b.lines);
      // "Row 2 and all even rows: …" fills the gaps
      if (nos) { for (const n of nos) add({ ...w, id: this.ids++, from: n, to: n, before: [] }); works.sort((a, c) => (a.kind === 'start' || c.kind === 'start' ? 0 : a.from - c.from)); } else add(w);
    }
    if (every) {
      const most = Math.max(every.to, ...works.map((w) => w.to));
      for (let n = every.from; n <= most; n += 2) if (!works.some((w) => w.kind !== 'start' && w.from <= n && n <= w.to)) works.push({ ...every, from: n, to: n, before: [], lines: every.lines });
      const start = works.filter((w) => w.kind === 'start'), rest = works.filter((w) => w.kind !== 'start').sort((a, c) => a.from - c.from);
      works.splice(0, works.length, ...start, ...rest);
    }
    return { works: this.link(works, carry), tail: notes, kind: this.kindOf(works, p, carry) };
  }
  private pendingColour: { key: string; line: number } | undefined;
  private nextColour: { key: string; line: number } | undefined;

  /** "Yellow:", "Light blue yarn:": nothing but the name of a colour */
  private onlyColour(t: Tok[]): string | undefined {
    const c = colourAt(this.f.palette, t, 0);
    return c && t.slice(c.len).every((x) => isW(x, 'yarn', 'color')) ? c.key : undefined;
  }

  /** "Row 2: ch 3, turn, dc across. Repeat row 2 until 150 cm.": two instructions in one line */
  private repeatBehind(b: Block): Block[] {
    if (b.t !== 'round') return [b];
    for (let k = 2; k < b.toks.length - 1; k++) {
      const x = b.toks[k], p = b.toks[k - 1];
      if (!/^(?:rep|repeat|continue)$/i.test(x.raw) || !(isP(p, '.') || isP(p, ';') || p.line !== x.line)) continue;
      const rest = b.toks.slice(k);
      if (rest.some((y) => isP(y, '*')) || !join(rest).some((y) => isW(y, 'until', 'till', 'til', 'times', 'more', 'for', 'x', 'twice', 'to'))) continue;
      if (!join(b.toks.slice(0, k)).some((y) => y.k === 'stitch' || y.k === 'inc' || y.k === 'tog' || y.k === 'special') || !this.repeatOf(join(rest), b.label.to)) continue;
      const lines = (t: Tok[]) => [...new Set(t.map((y) => y.line))];
      const own = b.toks.slice(0, k);
      return [{ ...b, toks: own, lines: [...new Set([b.lines[0], ...lines(own)])] }, { t: 'free', toks: rest, lines: lines(rest) }];
    }
    return [b];
  }

  private headColour(t: Tok[]): { key: string; line: number } | undefined {
    for (let i = 0; i < t.length; i++) { const c = colourAt(this.f.palette, t, i); if (c) return { key: c.key, line: t[i].line }; }
    return undefined;
  }

  /** Instructions without a number. */
  private free(b: Extract<Block, { t: 'free' }>, works: Work[], add: (w: Work) => void, notes: { text: string; line: number; more?: number[] }[], sofar: Work[], lastNo: () => number, /** numbered rounds follow */ ahead = false): void {
    const t = join(b.toks);
    const numbered = sofar.filter((w) => w.kind !== 'start');
    const list = this.roundsIn(b, this.countAfter(sofar));
    if (list) {
      let no = lastNo();
      for (const r of list.rounds) {
        const w = this.work(r.toks, undefined, r.lines), even = this.evenRounds(join(r.toks));
        const before = works[works.length - 1];
        if (even && before) {
          const st = this.mainOf(before.items), join0 = before.items.find((x) => x.i === 'join');
          w.items = [...w.items.filter((x) => x.i === 'color'), { i: 'st', st, where: { p: 'each', unit: { u: 'st' }, ext: {} }, at: w.at }, ...(join0 ? [join0] : []), ...w.items.filter((x) => x.i === 'fo')]; delete w.unused; delete w.other;
        }
        const n = r.times ?? even ?? 1;
        add({ ...w, kind: list.rows ? 'row' : 'round', from: no + 1, to: no + n }); no += n;
        if (r.after) this.free({ t: 'free', toks: r.after, lines: [...new Set(r.after.map((x) => x.line))] }, works, add, notes, [...sofar, ...works.filter((x) => !sofar.includes(x))], lastNo);
      }
      if (list.rest) this.free({ t: 'free', toks: list.rest, lines: [...new Set(list.rest.map((x) => x.line))] }, works, add, notes, [...sofar, ...works.filter((w) => !sofar.includes(w))], lastNo);
      return;
    }
    // "Repeat Rows 2 and 3 until …", "Rep Row 2 48 more times", "Repeat rows 3-4 six more times. (16 rows)"
    const like = this.repeatOf(t, numbered.reduce((m, w) => Math.max(m, w.to), 0));
    if (like && numbered.length) {
      const block = this.pick(numbered, like.from, like.to);
      if (block.length) {
        const n = lastNo();
        const size = like.to - like.from + 1;
        const done = numbered.reduce((m, w) => Math.max(m, w.to), 0);
        let rows: number | undefined;
        if (like.times !== undefined) rows = like.times * size;
        if (like.upto !== undefined) rows = Math.max(0, like.upto - done);
        const w0 = block[0];
        // "until you have 10 sts": worked out row by row
        if (rows === undefined && like.sts !== undefined) {
          const id = this.ids++, most = Math.min(400, 60 * size + like.sts);
          for (let k = 0; k < most; k++) {
            const src = block[k % size];
            const { count: _c, ...rest } = src; void _c;
            add({ ...rest, id: src.id, said: this.said(t), ...(src.count ?? src.echo ? { echo: src.count ?? src.echo } : {}), from: n + 1 + k, to: n + 1 + k, lines: [...b.lines], before: [], goal: { id, n: like.sts, size, k, line: b.lines[0] } });
          }
          return;
        }
        if (rows === undefined) {
          const q = this.howMany(b, t, like, done, size, w0);
          rows = q;
        }
        for (let k = 0, no = n + 1; k < rows; no++, k++) {
          const src = block[k % block.length];
          const run = size === 1 ? rows : 1;
          const { count: said, ...bare } = src;
          const w: Work = { ...bare, id: src.id, ...(said ?? src.echo ? { echo: said ?? src.echo } : {}), from: no, to: no + run - 1, lines: k < size ? [...b.lines] : [], before: [] };
          if (k >= size) w.lines = [...b.lines];
          add(w); no += run - 1; k += run - 1;
        }
        if (like.note) notes.push({ text: like.note, line: b.lines[0] });
        return;
      }
    }
    // "Work even for 5 rounds"
    const even = this.evenRounds(t);
    // (behind rounds that have no number either: they are in the order of the text)
    const loose = !numbered.length ? sofar.filter((w) => w.items.some((x) => ['st', 'inc', 'tog', 'rep'].includes(x.i))).at(-1) : undefined;
    if (even && loose) {
      const w = this.work(b.toks, undefined, b.lines), join0 = loose.items.find((x) => x.i === 'join');
      const items: Item[] = [{ i: 'st', st: this.mainOf(loose.items), where: { p: 'each', unit: { u: 'st' }, ext: {} }, at: w.at }, ...(join0 ? [join0] : [])];
      for (let k = 0; k < even; k++) add({ ...w, id: this.ids++, kind: 'start', items, lines: [...b.lines] });
      return;
    }
    if (even && numbered.length) {
      const n = lastNo();
      const last = numbered[numbered.length - 1];
      const st = this.mainOf(last.items);
      const at = last.at;
      const items: Item[] = [{ i: 'st', st, where: { p: 'each', unit: { u: 'st' }, ext: {} }, at: { line: b.lines[0], start: t[0].start, end: t[0].end } }];
      const lead = last.items.find((x) => x.i === 'ch'), join0 = last.items.find((x) => x.i === 'join');
      if (last.kind === 'row' || join0) { if (lead) items.unshift(lead); if (join0) items.push(join0); }
      const w = this.work(b.toks, undefined, b.lines);
      add({ ...w, items, kind: last.kind, from: n + 1, to: n + even, at: { ...at, line: b.lines[0] } });
      return;
    }
    // "Sc around for 2 rounds", "sc in each st for the next 4 rows": as many of them
    let times = 1;
    const some = this.roundsOf(t);
    if (some && some.n >= 1 && some.n <= 400) { b = { ...b, toks: some.toks }; times = some.n; }
    const f = some ? -1 : t.findIndex((x, k) => isW(x, 'for') && t.slice(k + 1, k + 5).some((y, q, a) => y.k === 'num' && (isW(a[q + 1], 'rnd', 'row') || (isW(a[q + 1], 'more') && isW(t[k + 1 + q + 2], 'rnd', 'row')))));
    if (f > 0 && t.slice(0, f).some((x) => x.k === 'stitch' || x.k === 'inc' || x.k === 'tog')) {
      const e = t.findIndex((x, k) => k > f && isW(x, 'rnd', 'row'));
      const n = t.slice(f, e).find((x) => x.k === 'num')!.n!;
      if (n >= 1 && n <= 400) { const a = t[f], z = t[e]; const at = (x: Tok) => (x.line - 1) * 1e5 + x.start; b = { ...b, toks: b.toks.filter((x) => at(x) < at(a) || at(x) > at(z)) }; times = n; }
    }
    const w = this.work(b.toks, undefined, b.lines);
    const many = numbered.length ? undefined : this.multiple(b);
    if (many) { w.items = [{ i: 'ch', n: many, at: w.items[0]?.at ?? { line: b.lines[0], start: 0, end: 0 } }]; delete w.unused; delete w.count; delete w.other; }
    const real = w.items.filter((x) => x.i !== 'note');
    const prev = works[works.length - 1] ?? undefined;
    if (!real.length) { notes.push({ text: w.said, line: b.lines[0] }); this.lineWhy.set(b.lines[0], { status: 'note', why: 'kept as a note' }); return; }
    // "Use sc2tog or an invisible decrease, whatever you like best." before the first round: said to the reader. It must not hold up the rounds
    if (!prev && ahead && real.some((x) => x.i === 'unknown') && !real.some((x) => ['ch', 'mr', 'close', 'join'].includes(x.i) || ('where' in x && !!x.where))) {
      notes.push({ text: w.said, line: b.lines[0] });
      for (const l of b.lines) this.lineWhy.set(l, { status: 'not understood', why: 'No instruction was found in it; it is kept as a comment' });
      return;
    }
    // the start of a piece, or what is done at the end of its last round
    if (prev && prev.kind !== 'start') {
      if (real.every((x) => x.i === 'stay')) { notes.push({ text: w.said, line: b.lines[0] }); this.lineWhy.set(b.lines[0], { status: 'note', why: 'kept as a note' }); return; }
      const only = real.every((x) => x.i === 'fo' || x.i === 'turn' || x.i === 'join' || x.i === 'color' || x.i === 'stay' || (x.i === 'st' && x.st === 'slst') || (x.i === 'ch' && real.some((y) => y.i === 'turn')));
      if (only || real.every((x) => x.i === 'unknown')) {
        if (real.some((x) => x.i === 'unknown')) { notes.push({ text: w.said, line: b.lines[0] }); this.lineWhy.set(b.lines[0], { status: 'not understood', why: 'not understood; kept as a comment' }); return; }
        const c = real.find((x) => x.i === 'color');
        if (c && real.length === 1) { this.nextColour = { key: (c as Extract<Item, { i: 'color' }>).key, line: b.lines[0] }; prev.lines.push(...b.lines); return; }
        // "Rnds 2-10: … / Sl st in next st and fasten off.": that is done once, at the end of the last one
        if (prev.to > prev.from && (real.some((x) => x.i !== 'fo' && x.i !== 'color') || w.items.some((x) => x.i === 'note'))) {
          const last: Work = { ...prev, id: this.ids++, from: prev.to, items: [...prev.items, ...w.items], lines: [...b.lines], before: [] };
          prev.to--; delete prev.other; works.push(last); return;
        }
        prev.items = [...prev.items, ...w.items]; prev.lines.push(...b.lines); return;
      }
      // a round without a number after the numbered ones
      add({ ...w, kind: prev.kind, from: prev.to + 1, to: prev.to + times });
      return;
    }
    // (the rounds of a piece without any numbers)
    if (times > 1 && prev) { for (let k = 0; k < times; k++) add({ ...w, id: this.ids++, lines: [...b.lines] }); return; }
    add(w);
  }

  /** "Ch a multiple of 6 + 1": how many is for the person to say; a sample given in the text is taken. */
  private multiple(b: Extract<Block, { t: 'free' }>): number | undefined {
    const text = this.said(b.toks);
    const m = /\bmultiples?\s+of\s+(\d+)(?:\s*(?:sts?|stitches|chs?|chains?)\b)?((?:[\s,(]*(?:\+|plus|and|add)\s*\d+)*)/i.exec(text);
    if (!m || !/\bch(?:s|ains?)?\b/i.test(text)) return undefined;
    // "Ch 101 (multiple of 4 + 1)": the number is there
    if (/\bch(?:ain)?s?\s*\d+|\b\d+\s*ch(?:ain)?s?\b/i.test(text.slice(0, m.index))) return undefined;
    const by = parseInt(m[1], 10), rest = [...m[2].matchAll(/\d+/g)].reduce((a, x) => a + parseInt(x[0], 10), 0);
    if (by < 2 || by > 200) return undefined;
    const fits = (n: number) => n > rest && (n - rest) % by === 0;
    const line = b.lines[0], id = `chains:${line}`;
    const s = /(?:sample|example|swatch|shown|e\.g\.?|for instance|such as)[^.;]*?\b(?:ch(?:ain)?s?\s*(\d+)|(\d+)(?:\s*ch(?:ain)?s?)?)/i.exec(text.slice(m.index + m[0].length));
    const given = this.answers[id] !== undefined && /^\d+$/.test(this.answers[id]) ? parseInt(this.answers[id], 10) : undefined;
    const said = s ? parseInt(s[1] ?? s[2], 10) : undefined;
    const usual = said ?? by * Math.max(4, Math.ceil(24 / by)) + rest;
    const n = given ?? usual;
    const at: Place = { line, start: b.toks[0].start, end: b.toks.filter((x) => x.line === line).at(-1)!.end };
    this.questions.set(id, {
      id, kind: 'start', at, quote: text, ask: `How many chains to begin with? A multiple of ${by}${rest ? ` + ${rest}` : ''}.`,
      options: [{ id: String(usual), label: `${usual} chains` }], taken: String(n), number: { min: by + rest, max: 1000, unit: 'chains' }, answered: given !== undefined,
      why: said !== undefined ? 'that is the sample in the pattern' : `that makes ${(usual - rest) / by} repeats, enough to see how it looks`,
    });
    if (!fits(n)) this.remarks.push({ line, kind: 'count', text: `${n} chains are not a multiple of ${by}${rest ? ` + ${rest}` : ''}.` });
    return n;
  }

  private mainOf(items: Item[]): string {
    let st: string | undefined;
    walkItems(items, (x) => { if (!st && x.i === 'st' && x.st !== 'slst') st = x.st; });
    return st ?? (this.f.terms.terms === 'UK' ? 'dc' : 'sc');
  }

  private pick(ws: Work[], a: number, b: number): Work[] {
    const out: Work[] = [];
    for (let n = a; n <= b; n++) { const w = [...ws].reverse().find((x) => x.from <= n && n <= x.to); if (!w) return []; out.push(w); }
    return out;
  }

  /** "repeat rnds 2-3 five more times | until … | to end" */
  private repeatOf(t: Tok[], done = 0): { from: number; to: number; times?: number; upto?: number; sts?: number; note?: string; say?: Tok[] } | undefined {
    let i = 0;
    while (i < t.length && (t[i].k === 'p' || isW(t[i], 'then', 'now', 'continue', 'to', 'for', 'work', 'keep', 'pattern', 'in', 'this', 'way', 'going', 'on', 'like', 'as', 'established', 'manner', 'working', 'by', 'and', 'just'))) i++;
    // "Continue row 2 for 14 rows"
    const going = i > 0 && t.slice(0, i).some((x) => isW(x, 'continue', 'keep')) && isW(t[i], 'row', 'rnd') && t[i + 1]?.k === 'num' && t.slice(i + 2).some((x) => isW(x, 'for', 'until', 'till', 'times', 'more'));
    if (!isW(t[i], 'rep') && !going) return undefined;
    if (!going) i++;
    const lead = i;
    while (isW(t[i], 'the', 'last', 'these', 'this', 'that', 'previous', 'pattern', 'of', 'for')) i++;
    let from: number | undefined, to: number | undefined;
    const back = t.slice(lead, i).some((x) => isW(x, 'last', 'these', 'this', 'that', 'previous', 'pattern'));
    if (t[i]?.k === 'ord' && isW(t[i + 1], 'rnd', 'row') && t[i].n! <= done) { from = to = t[i].n!; i += 2; } // "the second row"
    else if (back && done > 0 && isW(t[i], 'rnd', 'row') && (t[i + 1]?.k !== 'num' || isW(t[i + 2], 'times', 'more', 'x'))) { from = to = done; i++; } // "the last row", "the pattern row"
    else if (back && done > 0 && t[i]?.k === 'num' && isW(t[i + 1], 'rnd', 'row') && t[i].n! <= done && t[i].n! >= 1) { from = done - t[i].n! + 1; to = done; i += 2; } // "the last 2 rows"
    else if (isW(t[i], 'rnd', 'row', 'r')) {
      i++;
      if (t[i]?.k !== 'num') return undefined;
      from = t[i].n!; to = from; i++;
      while ((isP(t[i], '-') || isP(t[i], '–') || isP(t[i], ',') || isW(t[i], 'and', 'to', 'through')) && (t[i + 1]?.k === 'num' || (isW(t[i + 1], 'rnd', 'row', 'r') && t[i + 2]?.k === 'num'))) { i++; if (t[i].k !== 'num') i++; if (t[i].n! <= to) break; to = t[i].n!; i++; }
    } else return undefined;
    const rest = t.slice(i);
    const words = rest.filter((x) => x.k !== 'p');
    const more = words.findIndex((x) => isW(x, 'times', 'x'));
    let times: number | undefined, upto: number | undefined;
    const num = words.find((x, k) => x.k === 'num' && (isW(words[k + 1], 'more', 'times', 'x') || isW(words[k - 1], 'x')));
    if (num && more >= 0) times = num.n!; else if (words.some((x) => isW(x, 'twice'))) times = 2; else if (words.some((x) => isW(x, 'once'))) times = 1;
    // "for 48 more rows", "until you have 60 rows", "until row 40"
    const rowsN = words.findIndex((x, k) => x.k === 'num' && isW(words[k + 1], 'row', 'rnd'));
    const toRow = words.findIndex((x, k) => isW(x, 'row', 'rnd') && words[k + 1]?.k === 'num');
    if (times === undefined && rowsN >= 0 && !words.some((x) => isW(x, 'mine', 'my', 'i', 'was', 'about', 'approx'))) { const n = words[rowsN].n!; if (words.slice(0, rowsN).some((x) => isW(x, 'more', 'for', 'another', 'next')) || isW(words[rowsN + 1], 'more')) times = n; else upto = n; }
    if (times === undefined && upto === undefined && toRow >= 0 && words.slice(0, toRow).some((x) => isW(x, 'until', 'to', 'through', 'till'))) upto = words[toRow + 1].n!;
    // "(16 rows)" behind it says how many there are then
    // "until you have 10 sts", "until 6 sts remain"
    let sts: number | undefined;
    if (times === undefined && upto === undefined && words.some((x) => isW(x, 'until', 'till', 'til'))) { const k = words.findIndex((x, i2) => x.k === 'num' && (isW(words[i2 + 1], 'st') || (words[i2 + 1]?.k === 'stitch' && words[i2 + 1].v !== 'slst') || (isW(words[i2 + 1], 'rem', 'left') && !isW(words[i2 + 2], 'row', 'rnd')))); if (k >= 0 && !words.some((x) => isW(x, 'cm', 'inch', 'inches', 'measures'))) sts = words[k].n!; }
    return { from, to, ...(times !== undefined ? { times } : {}), ...(upto !== undefined ? { upto } : {}), ...(sts !== undefined ? { sts } : {}), say: rest };
  }

  /**
   * Rounds told one after the other without a number: "Magic ring of 6 sc. Increase in every stitch. *1 sc, 1 inc* to
   * the end." or a line for each of them. A line, or a sentence, is a round when it uses up exactly the round below
   * (`below` stitches, as far as that is known), or says "around"; two that only do so together are one broken line.
   * `rest`: from "repeat row 2 until …" on. Undefined when that cannot be told of every line.
   */
  private roundsIn(b: Extract<Block, { t: 'free' }>, known: number | undefined): { rounds: { toks: Tok[]; lines: number[]; times?: number; after?: Tok[] }[]; rows: boolean; rest?: Tok[] } | undefined {
    const segs: Tok[][] = [[]];
    let deep = 0;
    b.toks.forEach((x, k) => {
      const last = b.toks[k - 1];
      if (last && x.line !== last.line && deep === 0 && !(last.k === 'p' && [',', '*', '(', '['].includes(last.v)) && segs[segs.length - 1].length) segs.push([]);
      segs[segs.length - 1].push(x);
      if (x.k !== 'p') return;
      if (x.v === '(' || x.v === '[') deep++; else if (x.v === ')' || x.v === ']') deep = Math.max(0, deep - 1);
      else if (x.v === '.' && deep === 0) segs.push([]);
    });
    if (segs.filter((s) => s.some((x) => x.k !== 'p')).length < 2) return undefined;
    const whole = (its: Item[]): boolean => {
      const first = its.findIndex((x) => x.i === 'mr' || x.i === 'close');
      if (first >= 0) return its.slice(first + 1).some((x) => x.i === 'st' || x.i === 'rep' || x.i === 'group') || its.some((x) => 'where' in x && x.where?.p === 'ring');
      return its.some((x) => ('where' in x && !!x.where && ((x.where.p === 'each' && !x.where.ext.last) || (x.where.p === 'ring' && !!x.where.make))) || (x.i === 'rep' && (!!x.times.ext || !!x.times.open || (x.times.n ?? 0) >= 3)));
    };
    const idle = (its: Item[]) => its.every((x) => ['join', 'turn', 'fo', 'stay', 'note'].includes(x.i) || (x.i === 'st' && x.st === 'slst') || (x.i === 'ch' && its.some((y) => y.i === 'turn')));
    /** the words of one of them, without "Next round:" */
    const bare = (s: Tok[]) => {
      const j = join(s);
      while (j.length && (isW(j[0], 'next', 'then', 'now', 'rnd', 'round', 'one', 'work') || isP(j[0], ':') || isP(j[0], ','))) { if (this.evenRounds(j) || j[0].k === 'num') break; j.shift(); }
      return j;
    };
    const out: { toks: Tok[]; items: Item[]; times?: number; /** done once, when the last of them is worked */ after?: Tok[]; many?: boolean }[] = [];
    let ahead: Tok[] = [], below = known, rest: Tok[] | undefined, unclear: { s: Tok[]; first: Tok[] } | undefined;
    for (let q = 0; q < segs.length; q++) {
      const s = segs[q], j0 = join(s);
      // "One round sc in the back loops only", "2 rounds of sc"
      const some = this.roundsOf(j0);
      if (some) { out.push({ toks: [...ahead, ...some.toks], items: this.items(some.toks), times: some.n, many: true }); ahead = []; continue; }
      const j = bare(s);
      if (!j.length) continue;
      if (out.length && this.repeatOf(j, 999)) { rest = segs.slice(q).flat(); break; }
      const toks = s.filter((x) => (x.line - 1) * 1e5 + x.start >= (j[0].line - 1) * 1e5 + j[0].start);
      const items = this.work(toks, undefined, []).items.filter((x) => x.i !== 'told');
      const real = items.filter((x) => x.i !== 'note');
      if (this.evenRounds(j)) { out.push({ toks: [...ahead, ...toks], items, many: true }); ahead = []; continue; }
      const p = out[out.length - 1];
      if (idle(real)) { if (p?.many) (p.after ??= []).push(...toks); else if (p) p.toks.push(...toks); else ahead.push(...toks); continue; }
      if (real.every((x) => ['ch', 'mr', 'color', 'close', 'join'].includes(x.i))) { ahead.push(...toks); continue; }
      const ring = real.some((x) => x.i === 'mr' || x.i === 'close' || ('where' in x && x.where?.p === 'ring')) || (!p && join(ahead).some((x) => isW(x, 'mr')));
      const f = !ring && below !== undefined ? flow(real, below) : undefined;
      // (a chain of two or more at the start may be the first stitch)
      const up = real[0].i === 'ch' && real[0].n > 1 ? 1 : 0;
      const full = f && (f.all || f.uses === below || (up > 0 && f.uses === below! - 1));
      if (f && !full && f.uses < below!) {
        // a round over two lines: only together do they come round
        let sum = f.uses, made = f.makes, e = q;
        while (sum < below! && e + 1 < segs.length) {
          const g = flow(this.work(segs[e + 1], undefined, []).items, below! - sum);
          if (!g || (g.uses === 0 && g.makes === 0)) break;
          e++; sum += g.uses; made += g.makes;
        }
        if (sum === below) { const all = segs.slice(q, e + 1).flat(); out.push({ toks: [...ahead, ...all], items: this.work(all, undefined, []).items }); ahead = []; below = made; q = e; continue; }
      }
      if (!f && !whole(real) && !(ring && real.some((x) => x.i === 'st'))) return undefined;
      // into a ring go as many as one likes: "MR, 6 sc" and "6 sc" could be twelve in the ring
      if (f && full && f.plain && !f.all && out.length === 1 && !unclear && inRing(out[0].items) !== undefined) unclear = { s: toks, first: out[0].toks };
      out.push({ toks: [...ahead, ...toks], items }); ahead = [];
      below = ring ? inRing([{ i: 'mr', at: items[0].at }, ...real.filter((x) => x.i !== 'mr' && x.i !== 'close' && !(x.i === 'ch' && real.some((y) => y.i === 'close')))]) : f ? f.makes + (up && f.uses === below! - 1 ? 1 : 0) : undefined;
    }
    const rows = has(out[0]?.items ?? [], (x) => 'where' in x && x.where?.p === 'hook');
    const starts = rows || known !== undefined || has(out[0]?.items ?? [], (x) => x.i === 'mr' || x.i === 'close' || ('where' in x && x.where?.p === 'ring')) || (out[0]?.toks.some((x) => /^(?:mr|magic|circle|ring)$/i.test(x.raw)) ?? false);
    if ((out.length < 2 && !(rest && out.length)) || ahead.length || !starts) return undefined;
    if (unclear) {
      const at = { line: unclear.s[0].line, start: unclear.s[0].start, end: unclear.s[unclear.s.length - 1].line === unclear.s[0].line ? unclear.s[unclear.s.length - 1].end : unclear.s[0].end };
      const id = `lines:${at.line}`, given = this.answers[id];
      this.questions.set(id, {
        id, kind: 'start', at, quote: this.said(unclear.s), ask: 'Is each of these lines a round of its own?',
        options: [{ id: 'each', label: 'Yes, every line is a round' }, { id: 'one', label: `No, “${this.said(unclear.first)}” and “${this.said(unclear.s)}” are one round` }],
        taken: given === 'one' ? 'one' : 'each', why: given ? 'your answer' : 'every line uses up exactly the round before it', answered: given !== undefined,
      });
      if (given === 'one') { out[0].toks.push(...out[1].toks); out.splice(1, 1); }
    }
    return { rounds: out.map((x) => ({ toks: x.toks, lines: [...new Set(x.toks.map((y) => y.line))], ...(x.times ? { times: x.times } : {}), ...(x.after ? { after: x.after } : {}) })), rows, ...(rest ? { rest } : {}) };
  }

  /** The stitches of the last round written so far, when plain arithmetic can tell. */
  private countAfter(works: Work[]): number | undefined {
    let n: number | undefined;
    for (const w of works) {
      const said = w.count?.parts.length === 1 && w.count.parts[0].unit === 'st' ? w.count.parts[0].n : undefined;
      if (said !== undefined) { n = said; continue; }
      if (w.items.some((x) => x.i === 'mr' || x.i === 'close' || ('where' in x && x.where?.p === 'ring'))) { n = inRing(w.items.some((x) => x.i === 'mr' || x.i === 'close') ? w.items : [{ i: 'mr', at: w.at }, ...w.items]); continue; }
      if (!w.items.some((x) => ['st', 'inc', 'tog', 'rep', 'group', 'special'].includes(x.i))) continue;
      for (let k = w.from; k <= Math.max(w.from, w.to) && n !== undefined; k++) { const f = flow(w.items, n); n = f && (f.all || f.uses === n) ? f.makes : undefined; if (f?.plain) break; }
    }
    return n;
  }

  /** "2 rounds of sc", "One round sc in the back loops only": the words for one of them, and how many */
  private roundsOf(j: Tok[]): { toks: Tok[]; n: number } | undefined {
    const of = j[0]?.k === 'num' && isW(j[1], 'rnd', 'row') ? (isW(j[2], 'of') ? 3 : 2) : 0;
    if (!of || j[of]?.k !== 'stitch' || this.evenRounds(j)) return undefined;
    const z = j[j.length - 1], stop = z.k === 'p' ? j.slice(0, -1) : j;
    return { n: j[0].n!, toks: [...stop.slice(of), ...(stop.some((x) => isW(x, 'around', 'each')) ? [] : [{ ...stop[stop.length - 1], k: 'word' as const, v: 'around', raw: 'around', tight: false }])] };
  }

  private evenRounds(t: Tok[]): number | undefined {
    if (!t.some((x) => isW(x, 'even', 'straight', 'plain')) || t.some((x) => x.k === 'inc' || x.k === 'tog')) return undefined;
    const i = t.findIndex((x, k) => x.k === 'num' && (isW(t[k + 1], 'rnd', 'row') || isW(t[k + 1], 'more')));
    return i >= 0 ? t[i].n : undefined;
  }

  /** "until it measures 60 inches": how many rows is that? Asked, with a number worked out from the size. */
  private howMany(b: Extract<Block, { t: 'free' }>, t: Tok[], like: { from: number; to: number; say?: Tok[] }, done: number, size: number, w: Work): number {
    const text = this.said(b.toks);
    const line = b.lines[0];
    const id = `rows:${line}`;
    const say = (like.say ?? []).map((x) => x.raw).join(' ');
    const mine = /(\d+)\s*(?:rows|rounds|rnds)/i.exec(say);
    const len = /(\d+(?:\.\d+)?)\s*(cm|in(?:ch(?:es)?)?\b|["”]|ft|feet|m\b|metres?|meters?|yards?)/i.exec(text);
    let guess = 20, why = 'nothing in the text says how long it is; 20 is only a start';
    const st = this.mainOf(w.items);
    if (mine) { guess = parseInt(mine[1], 10); why = `the pattern mentions ${mine[1]} rows`; } else if (len) {
      const u = len[2].toLowerCase();
      const cm = parseFloat(len[1]) * (u === 'cm' ? 1 : /^m/.test(u) ? 100 : /^f/.test(u) ? 30.48 : /^y/.test(u) ? 91.44 : 2.54);
      const per = this.f.rowsPerCm ?? 10 / rowHeight(st, this.f);
      guess = Math.max(done + size, Math.round(cm * per));
      why = this.f.rowsPerCm ? `${len[0].trim()} at the gauge given` : `about ${len[0].trim()} at the usual height of a row of ${st}; an estimate, not a measurement`;
    }
    // whole repeats, and the end the pattern asks for ("ending with a Row 2")
    const endW = /end(?:ing)?\s+(?:with|on|after)\s+(?:a\s+)?(?:row|rnd|round)\s+(\d+)/i.exec(text);
    let total = Math.min(1000, Math.max(done, guess));
    if (size > 1) { const want = endW ? parseInt(endW[1], 10) - like.from : size - 1; const off = ((total - done - 1 - want) % size + size) % size; total += off ? size - off : 0; }
    const given = this.answers[id];
    const n = given !== undefined && /^\d+$/.test(given) ? Math.max(done, Math.min(2000, parseInt(given, 10))) : total;
    const place: Place = { line, start: b.toks[0].start, end: b.toks.filter((x) => x.line === line).at(-1)!.end };
    const what = w.kind === 'row' ? 'rows' : 'rounds';
    const opts = [...new Set([total, total * 2 <= 1000 ? undefined : undefined])].filter((x): x is number => x !== undefined);
    this.questions.set(id, {
      id, kind: 'rows', at: place, quote: text, ask: `How many ${what} shall it have in all?`,
      options: opts.map((o) => ({ id: String(o), label: `${o} ${what}` })), taken: String(n), why, number: { min: done, max: 1000, unit: what }, answered: given !== undefined,
    });
    return Math.max(0, n - done);
  }

  /** `like` items ("Rnds 8-12: as round 7") are replaced by what they point to; chains said at the end of a row move to the next. */
  private link(works: Work[], carry: Work[]): Work[] {
    const numbered = [...carry, ...works].filter((w) => w.kind !== 'start');
    for (const w of works) {
      // "Row 3 (B): as Row 2"
      const hue = w.items[0]?.i === 'color' && w.items[1]?.i === 'like' ? w.items[0] : undefined;
      if (hue) { w.hue = hue; w.items = w.items.slice(1); }
      if (w.items.length && w.items[0].i === 'like') {
        const L = w.items[0];
        const src = numbered.filter((x) => x !== w && !(x.items[0]?.i === 'like' && x.items[0] === L));
        const block = this.pick(src.filter((x) => x.from < w.from || w.kind === 'start'), L.from, L.to);
        if (!block.length) { w.bad = `Round ${L.from} is not there to repeat`; continue; }
        if (block.length === 1) { w.items = [...block[0].items.filter((x) => x.i !== 'fo'), ...w.items.slice(1).filter((x) => x.i !== 'unknown')]; if (w.items.slice(1).some((x) => x.i === 'unknown') || has(w.items, (x) => x.i === 'unknown')) { /* stays */ } }
      }
    }
    for (const w of works) if (w.hue && w.items[0]?.i !== 'like') w.items = [w.hue, ...w.items.filter((x) => x.i !== 'color')];
    // "Rows 4-9: Repeat Rows 2 and 3": one work for each row
    const out: Work[] = [];
    for (const w of works) {
      const L = w.items[0];
      if (L && L.i === 'like' && L.to > L.from && !w.bad) {
        const block = this.pick([...carry, ...out].filter((x) => x.kind !== 'start'), L.from, L.to);
        if (!block.length) { w.bad = 'the rounds it repeats are not there'; out.push(w); continue; }
        for (let n = w.from, k = 0; n <= w.to; n++, k++) { const s = block[k % block.length]; out.push({ ...s, from: n, to: n, lines: w.lines, count: n === w.to ? w.count ?? undefined : undefined, before: k ? [] : w.before, at: w.at }); }
        continue;
      }
      out.push(w);
    }
    return out;
  }

  /** Worked round and round, or to and fro? The label alone does not always say. */
  private kindOf(works: Work[], p: Part, carry: Work[]): 'Rnd' | 'Row' {
    void carry;
    let row = 0, round = 0;
    const plain = works.filter((w) => w.kind !== 'start');
    // a long chain that is not joined is the edge of something flat
    const ring = works.some((w) => has(w.items, (x) => x.i === 'mr' || x.i === 'close' || x.i === 'join' || ('where' in x && x.where?.p === 'ring')));
    const edge = !ring && works.some((w) => w.items.some((x) => x.i === 'ch' && x.n > 6));
    for (const w of works) {
      const t = w.toks;
      if (has(w.items, (x) => x.i === 'mr' || x.i === 'close' || ('where' in x && x.where?.p === 'ring'))) round += 4;
      if (w.items.some((x) => x.i === 'join')) round += 2;
      // "2 sc in each around" is said of a round, whatever its label is; "around next st" and "around the four sides" are not
      if (t.some((x, k) => isW(x, 'around') && !isW(t[k + 1], 'next', 'the', 'post', 'st', 'all', 'each', 'both', 'same') && t[k + 1]?.k !== 'stitch' && t[k + 1]?.k !== 'num')) round += edge || t.some((x) => isW(x, 'turn', 'across')) ? 1 : 2;
      if (t.some((x) => isW(x, 'turn'))) row += 1.5;
      if (t.some((x) => isW(x, 'across'))) row += 1;
      if (t.some((x, k) => isW(x, 'top') && isW(t[k - 1], 'the') && isW(t[k - 2], 'along', 'across'))) row += 3;
      if (w.kind === 'row') row += 1.5; else if (w.kind === 'round' && p.blocks.some((b) => b.t === 'round' && b.label.kind === 'round')) round += 1.5;
    }
    if (round === row && plain.length) return plain.some((w) => w.kind === 'row') || works.some((w) => w.kind === 'start' && w.items.some((x) => x.i === 'ch')) ? 'Row' : 'Rnd';
    return round > row ? 'Rnd' : 'Row';
  }

  // --- rounds, one on the other -------------------------------------------------------------------

  part(p: Part, title: string): PartRead {
    // the stitch most of it is worked in
    const tally = new Map<string, number>();
    for (const b of p.blocks) if (b.t !== 'note') for (const x of join(unalias(b.toks, this.f))) if (x.k === 'stitch' && x.v !== 'slst') tally.set(x.v, (tally.get(x.v) ?? 0) + 1);
    this.main = [...tally].sort((a, b) => b[1] - a[1])[0]?.[0];
    const { works, tail, kind } = this.works(p);
    const name = p.name || title || 'Pattern';
    const read: PartRead = { part: p, name, rows: [], works, tail, kind };
    this.run(read, works, kind, undefined);
    return read;
  }

  /** A border worked on the part before it. */
  goOn(prev: PartRead, p: Part): void {
    const got = this.works(p, prev.works), { works, tail } = got;
    // petals round a piece in rounds are a round, though nobody says the word
    const kind = got.kind === 'Row' && prev.kind === 'Rnd' && !p.blocks.some((b) => b.t === 'round' && b.label.kind === 'row') ? 'Rnd' : got.kind;
    const base = prev.rows.length;
    const label = kind === prev.kind;
    const last = prev.rows.filter((r) => r.kind !== 'Foundation').length ? Math.max(...prev.rows.map((r) => (r.kind === 'Foundation' ? 0 : r.no))) : 0;
    if (!this.onlyColour(p.head)) works[0]?.before.unshift({ text: p.name, line: p.line ?? 0 });
    // its own numbers start again; the notation counts on
    const shift = label ? last : 0;
    if (shift) for (const w of works) if (w.kind !== 'start') { w.from += shift; w.to += shift; }
    if (shift) this.remarks.push({ line: works[0]?.at.line ?? 1, kind: 'reworded', text: `“${p.name}” goes on where the rounds before it end, so its first round is number ${shift + 1} here.` });
    // the piece is not finished yet
    for (const r of prev.rows) r.fasten = false;
    prev.works.push(...works); prev.tail.push(...tail);
    this.run(prev, works, kind, prev.state);
    void base;
  }

  /** A border for a piece that could not be read to its end waits with the rest of it. */
  waitFor(prev: PartRead, p: Part): void {
    const { works, tail } = this.works(p, prev.works);
    works[0]?.before.unshift({ text: p.name, line: p.line ?? 0 });
    prev.works.push(...works); prev.tail.push(...tail);
  }

  private rowsOf(works: Work[]): Row[] {
    const rows: Row[] = [];
    let last = 0;
    // (behind "repeat until you have 21 sts" the numbers go on where the count led to)
    let counted = false;
    for (const w of works) {
      if (w.kind === 'start') continue;
      if (w.goal) { counted = true; continue; }
      // a number missing in between
      if (last && w.from > last + 1 && counted) counted = false;
      else if (last && w.from > last + 1) this.remarks.push({ line: w.at.line, kind: 'count', text: `${w.from - last === 2 ? `Round ${last + 1} is` : `Rounds ${last + 1} to ${w.from - 1} are`} missing in the text; check that nothing got lost.` });
      last = w.to;
    }
    for (const w of works) {
      if (w.kind === 'start') { rows.push({ work: w, no: 0, last: true }); continue; }
      for (let n = w.from; n <= w.to && rows.length < 3000; n++) rows.push({ work: w, no: n, last: n === w.to });
    }
    return rows;
  }

  private run(read: PartRead, works: Work[], kind: 'Rnd' | 'Row', from: State | undefined): void {
    // "Rnd 1: ch 24, join, ch 1, sc in each ch around": the big ring is a foundation of its own
    const i0 = works.findIndex((w) => has(w.items, (x) => x.i === 'close' || x.i === 'join'));
    if (i0 >= 0 && this.tubeAhead(works)) {
      const w = works[i0], k = w.items.findIndex((x) => x.i === 'close' || x.i === 'join');
      if (w.items.slice(0, k).every((x) => x.i === 'ch' || x.i === 'color' || x.i === 'note') && w.items.slice(k + 1).some((x) => x.i !== 'note')) {
        // (the other reading of the same words is cut at the same place)
        const { other, ...one } = w, c = other ? other.items.findIndex((x) => x.i === 'close' || x.i === 'join') : -1;
        works.splice(i0, 1, { ...one, id: this.ids++, kind: 'start', items: w.items.slice(0, k + 1), count: undefined }, { ...one, items: w.items.slice(k + 1), before: [], ...(other && c >= 0 ? { other: { ...other, items: other.items.slice(c + 1) } } : {}) });
      }
    }
    this.trailingChains(works);
    if (this.pendingColour && works.length) { const w = works[0]; if (!w.items.some((x) => x.i === 'color')) w.items = [{ i: 'color', key: this.pendingColour.key, at: { ...w.at } }, ...w.items]; this.pendingColour = undefined; }
    const rows = this.rowsOf(works);
    const tube = this.tubeAhead(works);
    let states: State[] = [from ? { ...from, i: 0, out: [...from.out], picks: new Map(from.picks), remarks: [...from.remarks], lostNotes: new Map(from.lostNotes) } : { i: 0, out: [], picks: new Map(), evidence: 0, counts: 0, prior: 0, remarks: [], lostNotes: new Map(), sig: '' }];
    const done: State[] = [];
    let stop: { work: Work; why: string; states: State[] } | undefined;
    for (let i = 0; i < rows.length; i++) {
      const row = rows[i];
      const here = states.filter((s) => s.i === i);
      const later = states.filter((s) => s.i > i);
      if (!here.length) continue;
      const next: State[] = [];
      let why = '';
      let worst: { why: string } | undefined;
      let full = false;
      for (const s of here) {
        const got = this.step(s, rows, i, kind, tube);
        if (got.why?.startsWith(TOO_BIG)) { full = true; why = got.why; break; }
        for (const g of got.states) { const w2 = this.reach(g, rows, i); if (w2) { why ||= w2; } else next.push(g); }
        if (got.why && !why) { why = got.why; worst = { why }; }
      }
      void worst;
      if (full) { stop = { work: row.work, why, states: [...here, ...later] }; break; }
      if (!next.length && !later.length) { stop = { work: row.work, why: why || 'not understood', states: here }; break; }
      states = this.prune([...next, ...later], i);
      done.length = 0;
    }
    const pool = stop ? stop.states : states;
    const best = this.settle(pool);
    read.state = best;
    read.rows = best ? best.out : [];
    read.kind = kind;
    if (stop) read.stopped = { work: stop.work, why: stop.why };
    if (best) this.remarks.push(...best.remarks);
  }

  /** A chain said at the end of a row ("ch 1, turn") opens the next one. */
  private trailingChains(works: Work[]): void {
    let carry: Item | undefined;
    for (const w of works) {
      const real = w.items;
      let open: Item | undefined;
      // find a last chain that has only turn, notes and colours round it
      let k = real.length - 1;
      while (k >= 0 && ['turn', 'note', 'stay', 'color', 'fo'].includes(real[k].i)) k--;
      const c = real[k];
      const turned = real.slice(k + 1).some((x) => x.i === 'turn') || real[k - 1]?.i === 'turn';
      if (c && c.i === 'ch' && k > 0 && (turned || real[k - 1]?.i === 'join') && w.kind !== 'start') { open = c; w.items = [...real.slice(0, k), ...real.slice(k + 1)]; }
      const own = w.items.findIndex((x) => !['turn', 'note', 'color', 'loops', 'stay'].includes(x.i));
      const has0 = own >= 0 && w.items[own].i === 'ch';
      const inRange = w.to > w.from && open;
      const first = carry ?? undefined;
      if ((first || inRange) && !has0) {
        const ch = (first ?? open)!;
        w.items = [{ ...ch }, ...w.items];
      } else if (first && has0 && first.i === 'ch') {
        const mine = w.items[own] as Extract<Item, { i: 'ch' }>;
        if (!mine.counts && first.counts) mine.counts = first.counts;
      }
      carry = open;
    }
  }

  /** "Ch 24, join" and then "dc in each ch around": the ring is worked chain by chain. */
  private tubeAhead(works: Work[]): boolean {
    let i = works.findIndex((w) => has(w.items, (x) => x.i === 'close' || x.i === 'join'));
    if (i < 0) return false;
    const chain = works[i].items.find((x) => x.i === 'ch');
    if (!chain || chain.i !== 'ch') return false;
    const behind = works[i].items.slice(works[i].items.findIndex((x) => x.i === 'close' || x.i === 'join') + 1);
    const look = (its: Item[]): boolean | undefined => {
      let r: boolean | undefined;
      walkItems(its, (x) => {
        if (r !== undefined || !('where' in x) || (x.i === 'st' && x.st === 'slst') || x.i === 'join') return;
        const w = x.where;
        if (!w) return;
        if (w.p === 'ring' || (w.p === 'next' && w.bare && w.unit.u === 'sp' && w.unit.loop && w.unit.len === undefined)) r = false; // "14 dc in loop"
        else if ((w.p === 'each' || w.p === 'next' || w.p === 'first') && (w.unit.u === 'ch' || w.unit.u === 'st' || w.unit.u === 'any')) r = true;
      });
      return r;
    };
    const own = look(behind);
    if (own !== undefined) return own;
    for (i++; i < works.length; i++) { const r = look(works[i].items); if (r !== undefined) return r; }
    return false;
  }

  /** All readings of one round on one state. */
  private step(s: State, rows: Row[], i: number, kind: 'Rnd' | 'Row', tube: boolean): { states: State[]; why?: string } {
    const w = rows[i].work;
    if (s.graph && s.graph.nodes.length > 47_000) return { states: [], why: `${TOO_BIG} (50,000 stitches)` };
    const usual = this.stepWith(s, rows, i, kind, tube, w);
    if (!w.other || usual.states.some((x) => x.evidence <= s.evidence + 0.5)) return usual;
    // ". 2 sc." at the end was taken for a count; perhaps it is work
    const odd = this.stepWith(s, rows, i, kind, tube, { ...w, items: w.other.items, count: w.other.count });
    const best = Math.min(Infinity, ...usual.states.map((x) => x.evidence));
    const better = odd.states.filter((x) => x.evidence < best - 0.01);
    return better.length ? { states: better } : usual;
  }

  /** by how much the last round that grew or shrank did so */
  private lastChange(s: State): number | undefined {
    const m = s.out.filter((r) => r.kind !== 'Foundation').map((r) => r.made);
    for (let k = m.length - 1; k > 0; k--) if (m[k] !== m[k - 1]) return m[k] - m[k - 1];
    return undefined;
  }

  private stepWith(s: State, rows: Row[], i: number, kind: 'Rnd' | 'Row', tube: boolean, w: Work): { states: State[]; why?: string } {
    const row = { ...rows[i], work: w };
    if (w.bad) return { states: [], why: w.bad };
    const isRow = kind === 'Row' && w.kind !== 'start' ? true : kind === 'Row';
    const turned = w.items.some((x) => x.i === 'turn') && !isRow && (w.items.findIndex((x) => x.i === 'turn') <= 2) && !w.items.slice(0, w.items.findIndex((x) => x.i === 'turn')).some((x) => x.i === 'st' && x.st !== 'slst');
    const prevTurn = !isRow && s.out.length > 0 && / turn$/.test(s.out[s.out.length - 1].text);
    const below = belowOf(s.graph, { row: isRow, turned: turned || prevTurn, tube, back: has(w.items, (x) => x.i === 'st' && x.st === 'rsc') });
    const ahead = s.out[s.out.length - 1];
    if (!s.graph && ahead?.text === 'mr') { below.ring = true; below.label = 'Foundation'; }
    const forced = new Map<string, string>();
    for (const [k, v] of s.picks) forced.set(k, v.option);
    const seen = new Map<string, State>();
    const queue: Map<string, string>[] = [new Map()];
    const tried = new Set<string>();
    let why: string | undefined;
    let runs = 0;
    while (queue.length && runs < 40) {
      const asg = queue.shift()!;
      const sigA = [...asg].map(([k, v]) => `${k}=${v}`).join('|');
      if (tried.has(sigA)) continue;
      tried.add(sigA); runs++;
      const used: { pick: Pick; option: string; fresh: boolean }[] = [];
      const delta = this.lastChange(s);
      const ctx: WriteContext = {
        terms: this.f.terms.terms, row: isRow, below, defs: this.f.defs,
        ...(this.f.incBase ? { incBase: this.f.incBase } : {}), ...(this.f.decBase ? { decBase: this.f.decBase } : {}),
        ...(this.main ? { main: this.main } : {}),
        ...(w.kind !== 'start' && !/\bunworked|\bleav(?:e|ing)\b|\bremaining\b|\bonly\b/i.test(w.said) ? { once: true } : {}),
        ...(delta !== undefined ? { delta } : {}),
        ...(w.count ? { want: { ...(w.count.parts.some((p) => p.unit === 'st' || (p.unit !== 'sp' && p.unit !== 'other')) ? { stitches: w.count.parts.find((p) => p.unit === 'st')?.n ?? w.count.parts.filter((p) => p.unit !== 'sp' && p.unit !== 'other').reduce((a, p) => a + p.n, 0) } : {}), ...(w.count.parts.some((p) => p.unit === 'sp') ? { spaces: w.count.parts.filter((p) => p.unit === 'sp').reduce((a, p) => a + p.n, 0) } : {}) } } : {}),
        stated: (n) => { const here = w.at.line; const ok = (x: { line?: number }) => x.line === undefined || x.line <= here; /* what was said last holds */ const newest = (v: typeof this.f.chains) => v.reduce<(typeof v)[number] | undefined>((a, x) => (!a || (x.line ?? -1) >= (a.line ?? -1) ? x : a), undefined); const c = newest(this.f.chains.filter((x) => x.n === n && ok(x))) ?? newest(this.f.chains.filter((x) => x.n === undefined && ok(x))); return c ? { ...c.counts, ...(c.said ? { said: true } : {}) } : undefined; },
        pick: (p) => {
          const old = used.find((u) => u.pick.key === p.key); if (old) return old.option;
          const answer = this.answers[p.key];
          const given = answer !== undefined && p.options.some((o) => o.id === answer) ? answer : undefined;
          const before = forced.get(p.key);
          // how the same words were read in the rounds before, or what was answered there
          if (p.like) { this.likes.set(p.key, p.like); const h = this.habit(s, p.like); const k = h ? p.options.findIndex((x) => x.id === h.option) : -1; if (k >= 0 && k !== p.prefer) p = { ...p, prefer: k, why: h!.answered ? 'as you said for the same words before' : 'the same words were read this way before' }; }
          const o = given ?? before ?? asg.get(p.key) ?? p.options[p.prefer].id;
          used.push({ pick: p, option: o, fresh: given === undefined && before === undefined });
          return o;
        },
      };
      const wr = new Writer(ctx);
      const out = wr.write(w.items);
      // every other way of the choices made here
      used.forEach((u, k) => {
        if (!u.fresh || asg.has(u.pick.key)) return;
        for (const o of u.pick.options) {
          if (o.id === u.option) continue;
          const m = new Map<string, string>();
          for (let q = 0; q < k; q++) if (used[q].fresh) m.set(used[q].pick.key, used[q].option);
          for (const [a, b] of asg) m.set(a, b);
          m.set(u.pick.key, o.id);
          queue.push(m);
        }
        const m = new Map(asg); m.set(u.pick.key, u.option); tried.add([...m].map(([a, b]) => `${a}=${b}`).join('|'));
      });
      const st = this.judge(s, rows, i, kind, out, used, isRow, row);
      if ('why' in st) { why ??= st.why; continue; }
      const key = `${[...st.picks].filter(([k]) => !/:\d+:\d+$/.test(k)).map(([k, v]) => `${k}=${v.option}`).join('|')}#${st.sig}`;
      const old = seen.get(key);
      if (!old || st.evidence + st.prior < old.evidence + old.prior) seen.set(key, st);
    }
    // an unusual reading of one place is only kept when it fits better than the usual one
    let all = [...seen.values()];
    const odd = (x: State) => [...x.picks].some(([k, v]) => v.row === i && v.pick.sure && /:\d+:\d+$/.test(k) && v.option !== v.pick.options[v.pick.prefer].id);
    const plain = Math.min(Infinity, ...all.filter((x) => !odd(x)).map((x) => x.evidence));
    all = all.filter((x) => !odd(x) || x.evidence < plain - 0.01);
    return { states: all, ...(why ? { why } : {}) };
  }
  private main: string | undefined;

  private judge(s: State, rows: Row[], i: number, kind: 'Rnd' | 'Row', out: Written, used: { pick: Pick; option: string; fresh: boolean }[], isRow: boolean, row: Row): State | { why: string } {
    const w = row.work;
    if (out.problems.length) return { why: out.problems[0] };
    const lost = out.lost;
    if (!out.text && !lost.length) {
      // nothing to work: a colour, a note
      if (out.notes.length || out.colour || out.fasten) {
        const st = this.clone(s, i + 1);
        if (out.colour) st.nextColour = out.colour;
        if (st.out.length && out.fasten) { st.out[st.out.length - 1] = { ...st.out[st.out.length - 1], fasten: true }; }
        return st;
      }
      return { why: 'there is no instruction in it' };
    }
    if (!out.text) return { why: `“${lost[0].text}” was not understood` };
    const st = this.clone(s, i + 1);
    const prev = st.out[st.out.length - 1];
    const start = w.kind === 'start';
    // the start: a foundation, or already a round of its own
    const onlyChain = start && !has(w.items, (x) => (x.i === 'st' && x.st !== 'slst') || x.i === 'inc' || x.i === 'tog' || x.i === 'special' || x.i === 'rep') && !has(w.items, (x) => x.i === 'st' && x.where?.p === 'hook');
    if (start && out.text === 'mr') { st.out = [...st.out, this.rowOut(row, 0, 'Foundation', out, '')]; st.sig = 'mr'; return st; }
    let no = row.no;
    let label: RowOut['kind'] = kind;
    if (start && onlyChain && !st.out.some((r) => r.kind !== 'Foundation')) label = 'Foundation';
    else if (start) { no = (prev && prev.kind !== 'Foundation' ? prev.no : 0) + 1; }
    const real = st.out.filter((r) => r.kind !== 'Foundation');
    if (label !== 'Foundation') {
      const lastSame = [...real].reverse().find((r) => r.kind === label);
      const want = lastSame ? lastSame.no + 1 : 1;
      if (no !== want) no = want;
    }
    let text = out.text;
    let base = st.out;
    // the magic ring, or the chain the first row is worked back on, goes into the first round
    if (prev && prev.kind === 'Foundation' && label !== 'Foundation' && (prev.text === 'mr' || out.merge)) {
      if (prev.text === 'mr' && /^mr\b/.test(text)) text = text.replace(/^mr,?\s*/, '');
      text = `${prev.text}, ${text}`;
      if (prev.colour && !out.colour) out = { ...out, colour: prev.colour };
      out = { ...out, notes: [...prev.notes.map((n) => ({ text: n, at: w.at })), ...out.notes] };
      base = base.slice(0, -1);
    }
    const ro = this.rowOut(row, no, label, out, text);
    if (base !== st.out && prev) ro.also = [prev.row.work, ...(prev.also ?? [])];
    if (st.nextColour && !ro.colour) ro.colour = st.nextColour;
    st.nextColour = undefined;
    const terms = this.f.terms.terms;
    const head = this.header(terms);
    const body = [...base, ro].map((r) => this.line(r, false)).join('\n');
    const res = compilePattern(`${head}\n${body}`);
    const errors = res.diagnostics.filter((d) => d.severity === 'error');
    if (errors.length || !res.pattern) return { why: this.plain(errors[0]?.message ?? 'it does not fit the round below') };
    const g = res.pattern.graph;
    const r = g.rounds.length - 1;
    const line = head.split('\n').length + base.length + 1;
    // (worked in the gaps between stitches, the stitches themselves are never "worked")
    const gaps = /\bbetween\b/.test(ro.text) || /^(?:sl st|ss) in next (?:\d+ )?(?:ch-\d+ )?sps?, ch \d/.test(ro.text) || onlySpaces(g, r);
    // "leave last st unworked"
    const leaves = /\bleav(?:e|ing)\b[^.;*]*\bunworked\b|\bunworked\b[^.;*]*\bleft\b/i.test(w.said);
    const unworked = !leaves && res.diagnostics.some((d) => d.code === 'W_UNWORKED' && d.line >= line && !(gaps && /: [12] stitch(?:es)? /.test(d.message)));
    const doubts = res.diagnostics.filter((d) => d.severity === 'warning' && d.line >= line && !['W_UNWORKED', 'W_PIECE_UNJOINED'].includes(d.code)).length;
    const m = madeIn(g, r);
    // stitches with nothing to go into: an edging for a piece that is not in the text
    if (m.stitches === 0 && has(w.items, (x) => x.i === 'st' && x.st !== 'slst' && x.where?.p !== 'hook')) return { why: 'the piece it is worked on is not in this text' };
    st.graph = g;
    st.sig = signature(g);
    st.evidence += out.doubt + (unworked ? 6 : 0) + doubts + /* "ch 3, 5 dc in next sp, *6 dc in next sp* x3": the parts of a round are mostly alike */ (!isRow && out.turns && uneven(g, r, out.turns) ? 2.5 : 0);
    for (const u of used) if (!st.picks.has(u.pick.key)) { st.picks.set(u.pick.key, { pick: u.pick, option: u.option, row: i }); if (u.option !== u.pick.options[u.pick.prefer].id) st.prior += u.pick.sure ? 2 : 0.5; }
    // the count
    let agree: ReturnType<typeof agrees> | undefined;
    // "Rows 3-5: … (8, 10, 12)": one for each
    const list = w.count && w.to > w.from && w.count.parts.length === w.to - w.from + 1 && w.count.parts.every((p) => p.unit === w.count!.parts[0].unit);
    if (w.count && (row.last || list || !out.counted)) {
      agree = agrees(list ? { ...w.count, parts: [w.count.parts[row.no - w.from]] } : w.count, m, terms);
      if (agree === 'no' && !row.last && !list) agree = undefined;
    }
    ro.made = m.stitches;
    if (agree) ro.check = agree === 'no' ? 'no' : 'yes';
    else if (w.echo && ['yes', 'loose'].includes(agrees(w.echo, m, terms))) ro.check = 'yes'; // the same round again, with the same number
    if (agree === 'no') { st.counts += 10; st.evidence += 10; st.remarks.push({ line: w.count!.line, kind: 'count', text: `Worked as written this ${isRow ? 'row' : 'round'} makes ${sayMade(m)}; the pattern says ${w.count!.text}.` }); ro.notes.push(`The pattern says ${w.count!.text} here; worked as written it makes ${sayMade(m)}.`); }
    if (agree === 'open' && w.count) {
      const miss = thingsMissing(w.count, m, ro.text);
      if (miss) { const say = `The pattern speaks of ${miss.n} ${miss.name}; the reading does not make that many.`; st.evidence += 6; st.counts += 6; ro.check = 'no'; st.remarks.push({ line: w.count.line, kind: 'count', text: say }); ro.notes.push(say); }
    }
    if (agree === 'loose') { st.evidence += 1.5; st.counts += 1.5; }
    ro.count = writeCount(agree === 'yes' && !list ? w.count : undefined, m, terms);
    // the space slipped into at the start, and left empty while all the others are worked
    const idle = slippedOnly(g, r);
    if (idle) { st.evidence += 4; const t = 'The space slipped into at the start gets no stitches of its own; every other one does.'; st.remarks.push({ line: w.at.line, kind: 'count', text: t }); ro.notes.push(t); }
    if (lost.length) {
      if (agree !== 'yes') return { why: `“${lost[0].text}” was not understood` };
      for (const l of lost) { st.remarks.push({ line: l.at.line, kind: 'filled in', text: `“${l.text}” was not understood and is left out. The count agrees without it.` }); st.lostNotes.set(l.at.line, l.text); ro.notes.push(`Not understood: “${l.text}”`); }
      st.evidence += 3;
    }
    if (w.unused && !st.remarks.some((x) => x.line === w.at.line && /was not used/.test(x.text))) { const t = `${w.unused} in this ${isRow ? 'row' : 'round'} was not used: compare the words with the reading.`; st.remarks.push({ line: w.at.line, kind: 'count', text: t }); ro.notes.push(t); }
    for (const t of out.passed) { st.remarks.push({ line: w.at.line, kind: 'count', text: t }); ro.notes.push(t); }
    for (const n of out.notes) if (n.odd && !st.remarks.some((x) => x.line === n.at.line && x.text.includes(n.text))) st.remarks.push({ line: n.at.line, kind: 'filled in', text: `“${n.text}” names no stitch the reader knows; it is kept as a note and not worked.` });
    for (const t of out.remarks) if (!st.remarks.some((x) => x.line === w.at.line && x.text === t)) st.remarks.push({ line: w.at.line, kind: 'filled in', text: t });
    if (unworked) { const d = res.diagnostics.find((x) => x.code === 'W_UNWORKED' && x.line >= line)!; const q = /(\d+) (stitch(?:es)?|foundation|chain spaces?|chains?)/.exec(d.message); st.remarks.push({ line: w.at.line, kind: 'count', text: q ? `Worked as written this ${isRow ? 'row' : 'round'} leaves ${q[1]} ${q[2] === 'foundation' ? 'chains' : q[2]} of the one below unworked.` : 'Worked as written this leaves stitches of the round below unworked.' }); }
    st.out = [...base, ro];
    // a run of the same rounds is written at one go
    this.runOn(st, rows, kind, head);
    return st;
  }

  private rowOut(row: Row, no: number, kind: RowOut['kind'], out: Written, text: string): RowOut {
    return { row, no, kind, text: text || out.text, count: '', made: 0, ...(out.colour ? { colour: out.colour } : {}), fasten: out.fasten, notes: out.notes.filter((n) => !n.after).map((n) => n.text), ...(out.notes.some((n) => n.after) ? { after: out.notes.filter((n) => n.after).map((n) => n.text) } : {}) };
  }

  /** Rounds that come again and again with the same text: checked once, together. */
  private runOn(st: State, rows: Row[], kind: 'Rnd' | 'Row', head: string): void {
    const i = st.i;
    for (let L = 1; L <= 8; L++) {
      if (i < 2 * L || i >= rows.length || st.out.length < 2 * L) continue;
      const tail = st.out.slice(-2 * L);
      if (tail.some((r) => r.kind !== kind)) continue;
      if (!Array.from({ length: L }, (_, k) => k).every((k) => tail[k].text === tail[k + L].text && tail[k].count === tail[k + L].count && (tail[k + L].row.work.id === rows[i - L + k].work.id))) continue;
      let j = i;
      while (j < rows.length && rows[j].work.id === rows[j - L].work.id && !rows[j].work.before.length && (rows[j].work.items === rows[j - L].work.items)) j++;
      if (j - i < 2) continue;
      // (no more than the app can hold: 50,000 stitches)
      const g0 = st.graph, last = g0?.rounds[g0.rounds.length - 1];
      if (g0 && last && last.first >= 0) { const per = Math.max(1, last.last - last.first + 1); j = Math.min(j, i + Math.max(0, Math.floor((48_000 - g0.nodes.length) / per))); }
      if (j - i < 2) continue;
      const more: RowOut[] = [];
      for (let k = i; k < j; k++) { const src = tail[L + ((k - i) % L)]; more.push({ ...src, row: rows[k], no: st.out[st.out.length - 1].no + 1 + (k - i), notes: [], ...(src.colour ? {} : {}) }); }
      const res = compilePattern(`${head}\n${[...st.out, ...more].map((r) => this.line(r, false)).join('\n')}`);
      if (!res.pattern || res.diagnostics.some((d) => d.code === 'W_UNWORKED' && d.line > head.split('\n').length + st.out.length)) continue;
      const wantCount = rows[j - 1].work.count;
      if (wantCount && agrees(wantCount, madeIn(res.pattern.graph, res.pattern.graph.rounds.length - 1), this.f.terms.terms) === 'no') continue;
      st.out = [...st.out, ...more];
      st.graph = res.pattern.graph; st.sig = signature(st.graph); st.i = j;
      return;
    }
  }

  private clone(s: State, i: number): State { return { ...s, i, out: [...s.out], picks: new Map(s.picks), remarks: [...s.remarks], lostNotes: new Map(s.lostNotes) }; }

  private plain(m: string): string { return m.replace(/^(?:Rnd|Row|Foundation)[^:]*:\s*/, '').replace(/ — expected.*$/, '').replace(/\s*—.*$/, ''); }

  header(terms: string): string { return `title: x\n${terms === 'UK' ? 'terms: UK\n' : ''}${this.f.palette.entries.length ? `colors: ${this.f.palette.header()}\n` : ''}notation: 2`; }

  line(r: RowOut, withCount = true): string {
    const text = r.text;
    const label = r.kind === 'Foundation' ? 'Foundation' : `${r.kind} ${r.no}`;
    return `${label}${r.colour ? ` (${r.colour})` : ''}: ${text}.${withCount && r.count ? ` ${r.count}` : ''}${r.fasten && withCount ? ' Fasten off.' : ''}`;
  }

  // --- choosing -----------------------------------------------------------------------------------

  /** "Repeat Row 3 until you have 10 sts": is it reached? Then the rest of the repeats is left out. Says why when it never will be. */
  private reach(s: State, rows: Row[], i: number): string | undefined {
    const goal = rows[i].work.goal;
    if (!goal || (goal.k + 1) % goal.size !== 0) return undefined;
    // (rows that came out alike were written at one go)
    const last = s.out[s.out.length - 1], before = s.out[s.out.length - 1 - goal.size];
    if (!last || !before) return undefined;
    const past = (last.made > goal.n) !== (before.made > goal.n) && last.made !== goal.n && before.made !== goal.n;
    if (last.made === goal.n || past) {
      let j = i + 1; while (j < rows.length && rows[j].work.goal?.id === goal.id) j++;
      s.i = j;
      if (past) {
        const t = `Repeated like this there are ${before.made} and then ${last.made} stitches, never ${goal.n}; it stops at ${last.made} here.`;
        s.remarks.push({ line: goal.line, kind: 'count', text: t }); last.notes = [...last.notes, t]; last.check = 'no';
        return undefined;
      }
      const all = s.out.filter((r) => r.kind === last.kind).length, what = last.kind === 'Row' ? 'rows' : 'rounds';
      s.remarks.push({ line: goal.line, kind: 'settled', text: `How many ${what} until there ${goal.n === 1 ? 'is 1 stitch' : `are ${goal.n} stitches`}? ${goal.k + 1} more, ${all} in all.` });
      last.check = 'yes';
      return undefined;
    }
    return Math.abs(last.made - goal.n) < Math.abs(before.made - goal.n) ? undefined : `Repeated like this it does not come to ${goal.n} stitches`;
  }

  private prune(states: State[], i: number): State[] {
    const min = Math.min(...states.map((s) => s.evidence));
    let keep = states.filter((s) => s.evidence <= min + 9);
    // a reading that goes because of a printed number: that is how it was settled
    const first = this.bestOf(keep);
    if (first) for (const s of states) if (s.evidence > min + 9 && s.counts - first.counts >= 5) for (const [k, v] of s.picks) if (first.picks.has(k) && first.picks.get(k)!.option !== v.option) this.byCount.add(k);
    // a choice in one place that three rounds have not settled is asked; it need not be carried on
    const keys = new Set<string>();
    for (const s of keep) for (const [k, v] of s.picks) if (/:\d+:\d+$/.test(k) && v.row <= i - 3) keys.add(k);
    for (const k of keys) {
      const best = this.bestOf(keep.filter((s) => s.picks.has(k)));
      if (!best) continue;
      const o = best.picks.get(k)!.option;
      const rival = keep.filter((s) => s.picks.has(k) && s.picks.get(k)!.option !== o && s.evidence <= best.evidence + 0.05);
      this.decide(best, k, rival, keep);
      keep = keep.filter((s) => !s.picks.has(k) || s.picks.get(k)!.option === o);
    }
    keep.sort((a, b) => a.evidence + a.prior - (b.evidence + b.prior));
    return keep.slice(0, WIDTH);
  }

  private bestOf(states: State[]): State | undefined { return [...states].sort((a, b) => a.evidence + a.prior - (b.evidence + b.prior))[0]; }

  /** The reading taken, and the questions that stay. */
  private settle(states: State[]): State | undefined {
    const best = this.bestOf(states);
    if (!best) return undefined;
    for (const [k, v] of best.picks) {
      if (this.answers[k] !== undefined) { this.ask(v.pick, v.option, true); continue; }
      const rivals = states.filter((s) => s !== best && s.picks.get(k) && s.picks.get(k)!.option !== v.option && s.sig !== best.sig);
      this.decide(best, k, rivals.filter((s) => s.evidence <= best.evidence + 0.05), states);
    }
    return best;
  }

  /** settled by a number printed in the pattern */
  private byCount = new Set<string>();

  /** Is a choice settled, and by what? If not, it is asked. */
  private decide(best: State, k: string, open: State[], all: State[]): void {
    const { pick, option } = best.picks.get(k)!;
    if (all.some((s) => s !== best && s.picks.get(k) && s.picks.get(k)!.option !== option && s.counts - best.counts >= 5)) this.byCount.add(k);
    if (pick.clear === undefined) {
      if (open.length ? !pick.sure : pick.sure && option !== pick.options[pick.prefer].id && !this.byCount.has(k)) this.ask(pick, option, false);
      else if (!open.length) this.tell(best, k);
      return;
    }
    // the pattern's own number, of this round or of a later one that rests on it
    const row = best.out.find((r) => r.row.work.lines.includes(pick.at.line) && r.check);
    if (this.byCount.has(k) || row?.check === 'yes') { this.byCount.add(k); this.tell(best, k); return; }
    if (pick.clear && option === pick.options[pick.prefer].id) this.tell(best, k); else this.ask(pick, option, false);
  }

  private likes = new Map<string, string>();
  private habit(s: State, like: string): { option: string; answered: boolean } | undefined {
    for (const [k, v] of Object.entries(this.answers)) if (this.likes.get(k) === like) return { option: v, answered: true };
    for (const [, v] of s.picks) if (v.pick.like === like) return { option: v.option, answered: false };
    return undefined;
  }

  private ask(p: Pick, taken: string, answered: boolean): void {
    if (this.questions.has(p.key) && !answered) return;
    // the same words were asked about, or answered, in another place
    if (p.like && !answered && (Object.keys(this.answers).some((k) => this.likes.get(k) === p.like) || [...this.questions.values()].some((q) => q.id !== p.key && this.likes.get(q.id) === p.like && q.taken === taken))) return;
    const usual = p.options[p.prefer].id === taken;
    this.questions.set(p.key, {
      id: p.key, kind: p.kind, at: p.at, quote: '', ask: p.ask, options: p.options, taken,
      why: answered ? 'your answer' : usual ? p.why : 'the rounds around it fit better with this one', answered,
    });
  }

  /** Two readings were possible and the pattern itself decided: say so once. */
  private tell(s: State, key: string): void {
    const v = s.picks.get(key);
    if (!v || this.told.has(key)) return;
    const usual = v.pick.options[v.pick.prefer].id === v.option;
    if (v.pick.sure && usual) return;
    this.told.add(key);
    const o = v.pick.options.find((x) => x.id === v.option)!;
    s.remarks.push({ line: v.pick.at.line, kind: 'settled', text: `${v.pick.ask} ${o.label}. ${this.byCount.has(key) ? 'The numbers in the pattern fit only this way.' : usual && v.pick.because ? v.pick.because : 'The other way does not fit the rounds around it.'}` });
  }
  private told = new Set<string>();
}

function rowHeight(st: string, f: Facts): number {
  const k = f.params?.startsWith('thread') ? 2.28 / 6.175 : f.params?.startsWith('finger') ? 3.42 / 6.175 : f.params?.startsWith('dk') ? 4.75 / 6.175 : 1;
  const us = f.terms.terms === 'UK' ? ({ dc: 'sc', htr: 'hdc', tr: 'dc', dtr: 'tr' } as Record<string, string>)[st] ?? 'sc' : st;
  return ({ sc: 6.175, hdc: 8.45, dc: 12.35, tr: 18.2 } as Record<string, number>)[us]! * k || 6.175;
}

/** A round of lace worked into spaces alone: the stitches between them are never worked, and nobody says so. */
function onlySpaces(g: Graph, r: number): boolean {
  const R = g.rounds[r]; if (!R || R.first < 0) return false;
  let n = 0;
  for (let i = R.first; i <= R.last; i++) for (const a of g.nodes[i].into) { if ('space' in a) n++; else if (a.node < R.first && g.nodes[i].type !== 'slst') return false; }
  return n > 0;
}

/** Does the round slip into a space of the round below and then work into every other one but that? */
function slippedOnly(g: Graph, r: number): boolean {
  const R = g.rounds[r];
  if (!R || R.first < 0) return false;
  const worked = new Set<number>(); const slipped = new Set<number>();
  for (let i = R.first; i <= R.last; i++) for (const a of g.nodes[i].into) if ('space' in a) (g.nodes[i].type === 'slst' ? slipped : worked).add(a.space);
  const only = [...slipped].filter((s) => !worked.has(s));
  if (only.length !== 1 || worked.size < 2) return false;
  const of = g.spaces[only[0]];
  const like = g.spaces.map((s, i) => ({ s, i })).filter(({ s, i }) => s.round === of.round && s.kind === of.kind && s.chains.length === of.chains.length && i !== only[0]);
  return like.length >= 2 && like.every(({ i }) => worked.has(i));
}

const sayMade = (m: ReturnType<typeof madeIn>): string => (m.stitches ? `${m.stitches} stitch${m.stitches === 1 ? '' : 'es'}` : `${m.allSpaces} chain space${m.allSpaces === 1 ? '' : 's'}`);

// ---------------------------------------------------------------------------------------------------
// The new text
// ---------------------------------------------------------------------------------------------------

function assemble(raw: string, lines: ReturnType<typeof cleanText>, sorted: ReturnType<typeof sortLines>, facts: Facts, parts: PartRead[], reader: Reader, answers: Answers): PasteResult {
  const title = (sorted.title || parts.find((p) => p.part.name)?.part.name || 'Pasted pattern').replace(/[#\n]/g, ' ').trim();
  const many = parts.length > 1 || parts.some((p) => p.part.make > 1);
  const names = uniqueNames(parts, title);
  const out: { text: string; from: number[] }[] = [];
  const put = (text: string, from: number[] = []) => out.push({ text, from });
  put(`title: ${title}`, sorted.titleLine ? [sorted.titleLine] : []);
  put(`terms: ${facts.terms.terms}`);
  if (facts.hook) put(`hook: ${facts.hook}`);
  if (facts.params) put(`params: ${facts.params}`);
  put(`source: ${PASTED_SOURCE}`);
  if (facts.palette.entries.length) put(`colors: ${facts.palette.header()}`);
  put('notation: 2');

  // a line that holds several rounds shows the worst of them
  const worse: Record<string, number> = { note: 0, 'left out': 0, read: 1, waiting: 2, 'not understood': 3 };
  const status = new (class extends Map<number, { status: LineReport['status']; why?: string }> {
    override set(k: number, v: { status: LineReport['status']; why?: string }): this { const o = this.get(k); return o && worse[o.status] >= worse[v.status] ? this : super.set(k, v); }
  })();
  const comment = (t: string) => `# ${t.replace(/\s+/g, ' ').replace(/#/g, '').trim()}`;
  let read = 0, total = 0;
  const readWorks = new Set<Work>();
  const counts: RowCount[] = [];
  const checks = { yes: 0, no: 0, open: 0 };
  // "Fasten off" between two rounds of a piece is a change of yarn: only the last round ends it
  for (const p of parts) p.rows.forEach((r, i) => { if (r.fasten && i < p.rows.length - 1) { r.fasten = false; const nx = p.rows[i + 1]; if (nx.row.work !== r.row.work) nx.notes = ['Fasten off the yarn before this round.', ...nx.notes]; } });
  // a colour is said where it changes, not again in every round
  for (const p of parts) { let now: string | undefined; const [f, g] = p.rows; if (f?.kind === 'Foundation' && f.colour === undefined && g?.colour !== undefined) f.colour = g.colour; for (const r of p.rows) { if (r.colour !== undefined && r.colour === now) delete r.colour; else if (r.colour !== undefined) now = r.colour; for (const m of r.text.matchAll(/\bchange to ([A-Z][A-Z0-9]*)/g)) now = m[1]; } }
  parts.forEach((p, k) => {
    put('');
    const good = p.rows.some((r) => r.kind !== 'Foundation') || (p.rows.length > 0 && p.rows.every((r) => r.text !== 'mr'));
    if (many && good) put(`piece ${names[k]}:`, p.part.line ? [p.part.line] : []);
    else if (p.part.line && (many || p.part.name)) put(comment(p.part.name), [p.part.line]);
    const said = new Set<number>();
    const before = (w: Work) => { for (const n of w.before) if (!said.has(n.line)) { said.add(n.line); put(comment(n.text), n.line ? [n.line, ...(n.more ?? [])] : []); if (n.line && !status.has(n.line)) status.set(n.line, { status: 'note', why: 'kept as a note' }); } };
    if (good) {
      for (const g of compress(p.rows, reader)) {
        for (const r of g.rows) before(r.row.work);
        const notes = new Set(g.rows.flatMap((r) => r.notes));
        const ln = [...new Set(g.rows.flatMap((r) => [...r.row.work.lines, ...(r.also ?? []).flatMap((w) => w.lines)]))].sort((a, b) => a - b);
        for (const n of notes) put(comment(n), []);
        put(g.text, ln);
        const z = g.rows[g.rows.length - 1];
        if (z.kind !== 'Foundation' && z.count) counts.push({ line: out.length, count: z.count.replace(/^\(|\)$/g, ''), check: g.rows.some((r) => r.check === 'no') ? 'no' : z.check === 'yes' ? 'yes' : 'open' });
        for (const n of new Set(g.rows.flatMap((r) => r.after ?? []))) put(comment(n), []);
        for (const r of g.rows) { readWorks.add(r.row.work); for (const w of r.also ?? []) readWorks.add(w); }
      }
    }
    const seenWork = new Set<string>();
    let blocked = false;
    for (const w of p.works) {
      const key = w.lines.join(',') + w.said;
      const first = !seenWork.has(key);
      seenWork.add(key);
      const worked = has(w.items, (x) => !['note', 'color', 'fo', 'turn', 'stay', 'loops', 'told', 'cut'].includes(x.i));
      const halt = p.stopped?.work;
      const ok = halt !== w && !(w.goal && halt?.goal?.id === w.goal.id) && [...readWorks].some((x) => x === w || (x.lines === w.lines && x.said === w.said)) || (p.stopped === undefined && !worked && (w.kind === 'start' || has(w.items, (x) => ['fo', 'join', 'turn', 'color', 'stay'].includes(x.i))));
      const isRound = w.kind !== 'start' || has(w.items, (x) => (x.i === 'st' && x.st !== 'slst') || x.i === 'inc' || x.i === 'tog' || x.i === 'special');
      if (isRound && first) {
        total++;
        if (ok) {
          read++;
          const mine = p.rows.filter((r) => r.kind !== 'Foundation' && [r.row.work, ...(r.also ?? [])].some((x) => x === w || (x.lines.join() === w.lines.join() && x.said === w.said)));
          if (mine.length) checks[mine.some((r) => r.check === 'no') ? 'no' : mine.some((r) => r.check === 'yes') ? 'yes' : 'open']++;
        }
      }
      if (ok) { for (const l of w.lines) status.set(l, { status: 'read' }); continue; }
      if (!first) continue;
      before(w);
      if (!p.stopped) {
        // it fell out between the others: that must be seen
        put(comment(`Not read: ${w.kind === 'start' ? '' : `${p.kind} ${w.from}: `}${w.said}`), w.lines);
        for (const l of w.lines) status.set(l, { status: 'not understood', why: 'It has no place among the rounds' });
        continue;
      }
      if (p.stopped && !blocked) {
        blocked = true;
        put(comment(`Not read: ${w.kind === 'start' ? '' : `${p.kind} ${w.from}${w.to > w.from ? `-${w.to}` : ''}: `}${w.said}`), w.lines);
        for (const l of w.lines) status.set(l, { status: 'not understood', why: cap(p.stopped.why) });
        if (w.kind === 'start' && !isRound) total++;
      } else {
        put(comment(`Waiting: ${w.kind === 'start' ? '' : `${p.kind} ${w.from}${w.to > w.from ? `-${w.to}` : ''}: `}${w.said}`), w.lines);
        for (const l of w.lines) status.set(l, { status: 'waiting', why: `waits for ${p.stopped!.work.kind === 'start' ? 'the start' : `${p.kind === 'Row' ? 'row' : 'round'} ${p.stopped!.work.from}`}` });
      }
    }
    for (const n of p.tail) { put(comment(n.text), [n.line, ...(n.more ?? [])]); if (!status.has(n.line)) status.set(n.line, { status: 'note', why: 'kept as a note' }); }
  });
  if (many) {
    const good = parts.map((p, k) => ({ p, k })).filter(({ p }) => p.rows.length > 0);
    if (good.length) { put(''); for (const { p, k } of good) put(p.part.make > 1 ? `make ${p.part.make} ${names[k]}: ${names[k]}.` : `make ${names[k]}: ${names[k]}.`, p.part.line ? [p.part.line] : []); }
  }
  // more rows than the app can hold
  for (const p of parts) if (p.stopped?.why.startsWith(TOO_BIG)) reader.remarks.push({ line: p.stopped.work.lines[0], kind: 'count', text: `${p.stopped.why}. ${p.rows.at(-1)?.no ?? 0} ${p.kind === 'Row' ? 'rows' : 'rounds'} are shown.` });
  // "Repeat Rows 2 and 3 to the length you like": does the piece keep its width?
  for (const q of reader.questions.values()) if (q.kind === 'rows') for (const p of parts) {
    const n = p.rows.filter((r) => r.row.work.lines.includes(q.at.line)).map((r) => parseInt(/\d+/.exec(r.count)?.[0] ?? '', 10));
    const from = p.rows.filter((r) => r.kind !== 'Foundation').map((r) => parseInt(/\d+/.exec(r.count)?.[0] ?? '', 10));
    if (n.length < 6 || n.some(Number.isNaN)) continue;
    const a = from[1] ?? n[0], z = n[n.length - 1];
    if (Math.abs(z - a) > 2 && Math.abs(z - a) * 6 > a) reader.remarks.push({ line: q.at.line, kind: 'count', text: `Repeated like this, the rows go from ${a} to ${z} stitches. If the piece keeps its width, look at how the rows begin and end.` });
  }
  let text = out.map((o) => o.text).join('\n') + '\n';
  let res = compilePattern(text);
  const ok = !!res.pattern && res.pattern.graph.nodes.length > 0;
  if (!ok) { /* the lines stay; the page says that nothing could be opened yet */ }
  void res;

  // --- line by line ---
  const byLine = new Map<number, number[]>();
  out.forEach((o, i) => { for (const f of o.from) byLine.set(f, [...(byLine.get(f) ?? []), i + 1]); });
  const questions = [...reader.questions.values()];
  if (!facts.terms.sure || answers.terms) {
    questions.unshift({
      id: 'terms', kind: 'terms', at: { line: firstStitchLine(parts) ?? 1, start: 0, end: 0 }, quote: '', ask: 'Are the stitch names US or UK?',
      options: [{ id: 'US', label: 'US terms', detail: 'dc has one yarn over; sc is the short stitch' }, { id: 'UK', label: 'UK terms', detail: 'dc is the short stitch; tr has one yarn over' }],
      taken: facts.terms.terms, why: answers.terms ? 'your answer' : facts.terms.why, answered: answers.terms !== undefined,
    });
  } else reader.remarks.unshift({ line: firstStitchLine(parts) ?? 1, kind: 'settled', text: `Read as ${facts.terms.terms} terms: ${facts.terms.why}.` });
  questions.sort((a, b) => (a.id === 'terms' ? -1 : b.id === 'terms' ? 1 : a.at.line - b.at.line || a.at.start - b.at.start));
  for (const q of questions) if (!q.quote) { const l = lines[q.at.line - 1]; q.quote = q.id === 'terms' ? '' : l ? l.raw.slice(q.at.start, q.at.end).trim() || l.text : ''; }

  const report: LineReport[] = lines.map((l) => {
    const st = status.get(l.line) ?? reader.lineWhy.get(l.line);
    const why = sorted.why.get(l.line);
    const base = { line: l.line, text: l.raw, to: byLine.get(l.line) ?? [], questions: questions.filter((q) => q.at.line === l.line && q.id !== 'terms').map((q) => q.id) };
    if (st) return { ...base, status: st.status, ...(st.why ? { why: st.why } : base.to.length ? {} : { why: 'read together with the lines after it' }) };
    if (!l.raw.trim()) return { ...base, status: 'blank' };
    if (why === 'the title' || why === 'the name of a part') return { ...base, status: 'read', why };
    if (why && /note$|kept/.test(why)) return { ...base, status: 'note', why };
    return { ...base, status: 'left out', why: why ?? 'nothing to work in it' };
  });

  const remarks = dedupe(reader.remarks).sort((a, b) => a.line - b.line);
  return {
    text, ok, title, terms: facts.terms.terms, lines: report, questions, remarks, read, total, counts, checks,
    parts: many ? names.filter((_, k) => parts[k].rows.length > 0) : [],
  };
}

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

function dedupe(r: Remark[]): Remark[] { const seen = new Set<string>(); return r.filter((x) => { const k = `${x.line}|${x.text}`; if (seen.has(k)) return false; seen.add(k); return true; }); }

function firstStitchLine(parts: PartRead[]): number | undefined { for (const p of parts) for (const w of p.works) if (w.toks.some((t) => t.k === 'stitch' && t.v !== 'slst')) return w.toks.find((t) => t.k === 'stitch' && t.v !== 'slst')!.line; return undefined; }

function uniqueNames(parts: PartRead[], title: string): string[] {
  const used = new Set<string>();
  return parts.map((p, k) => {
    let n = (p.part.name || (k === 0 ? 'Main part' : `Part ${k + 1}`)).toLowerCase().replace(/[^\p{L}\p{N} '-]/gu, ' ').replace(/(\p{L})(\p{N})/gu, '$1 $2').replace(/(\p{N})(\p{L})/gu, '$1 $2').replace(/\s+/g, ' ').trim();
    n = n.charAt(0).toUpperCase() + n.slice(1);
    if (!n || !/^\p{L}/u.test(n)) n = `Part ${k + 1}`;
    if (/^(?:border|seam|assembly|make|piece)\b/i.test(n)) n = `The ${n.toLowerCase()}`;
    let m = n; for (let q = 2; used.has(m.toLowerCase()); q++) m = `${n} ${q}`;
    used.add(m.toLowerCase());
    void title;
    return m;
  });
}

/** Equal rounds in a row as "Rnds 5-9:", two that take turns as "Rows 2-40 (even):". */
function compress(rows: RowOut[], reader: Reader): { text: string; rows: RowOut[] }[] {
  const out: { text: string; rows: RowOut[] }[] = [];
  const same = (a: RowOut, b: RowOut) => a.kind === b.kind && a.kind !== 'Foundation' && a.text === b.text && a.count === b.count && !b.notes.length && !a.after?.length;
  const plainNext = (a: RowOut, b: RowOut) => same(a, b) && !a.fasten && (b.colour ?? undefined) === undefined && !b.row.work.before.length;
  for (let i = 0; i < rows.length;) {
    // a, b, a, b, …
    if (i + 3 < rows.length && !same(rows[i], rows[i + 1]) && rows[i].kind === rows[i + 1].kind && rows[i].kind !== 'Foundation') {
      let j = i + 2;
      while (j < rows.length && same(rows[j - 2], rows[j]) && !rows[j].colour && !rows[j - 1].fasten && !rows[j].row.work.before.length) j++;
      if (j - i >= 4 && !rows[i + 1].colour && !rows[i + 1].notes.length) {
        const n = j - i;
        const A = rows.filter((_, k) => k >= i && k < j && (k - i) % 2 === 0), B = rows.filter((_, k) => k >= i && k < j && (k - i) % 2 === 1);
        const line = (g: RowOut[]) => reader.line({ ...g[0], fasten: false }).replace(/^(\S+) (\d+)/, (_m, w: string, a: string) => `${w}s ${a}-${g[g.length - 1].no} (${g[0].no % 2 ? 'odd' : 'even'})`);
        const last = rows[j - 1].fasten;
        // the label that holds the last row stands last, so that "Fasten off." ends it
        const pair = n % 2 === 0 ? [A, B] : [B, A];
        out.push({ text: line(pair[0]), rows: pair[0] }, { text: line(pair[1]), rows: pair[1] });
        if (last) out.push({ text: 'Fasten off.', rows: [rows[j - 1]] });
        i = j; continue;
      }
    }
    let j = i + 1;
    while (j < rows.length && plainNext(rows[j - 1], rows[j])) j++;
    const g = rows.slice(i, j);
    if (g.length === 1) out.push({ text: reader.line(g[0]), rows: g });
    else {
      const last = g[g.length - 1].fasten;
      out.push({ text: reader.line({ ...g[0], fasten: false }).replace(/^(\S+) (\d+)/, (_m, w: string, a: string) => `${w}s ${a}-${g[g.length - 1].no}`), rows: g });
      if (last) out.push({ text: 'Fasten off.', rows: [g[g.length - 1]] });
    }
    i = j;
  }
  return out;
}
