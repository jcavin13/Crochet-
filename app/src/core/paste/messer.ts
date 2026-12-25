/**
 * The messer: takes a text in the app's strict notation and writes it the way people do — one voice
 * per text, drawn by a seed. Only for measuring the reader (docs/audit/2026-12-24-paste and the
 * tests): what the reader makes of the result must be the same stitches, or a question.
 */
import { parse } from '../notation';
import type { CountAnn, CountsAs, Item, Place, RoundAst, StitchItem, Target, Unit } from '../notation/ast';
import { nameOf } from '../notation/vocab';
import type { Terms } from '../graph/types';

type Rnd = () => number;
export function random(seed: number): Rnd { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

/** A feature of the strict notation that has no usual loose wording: the text is left out of the measurement. */
export class NoLooseWords extends Error {}

const FULL: Record<string, string> = { sc: 'single crochet', hdc: 'half double crochet', dc: 'double crochet', tr: 'treble crochet', dtr: 'double treble crochet', htr: 'half treble crochet', 'sl st': 'slip stitch', ss: 'slip stitch', trtr: 'triple treble crochet' };
const WORDS = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve'];

interface Voice {
  terms: Terms; full: boolean; upper: boolean; label: number; chain: number; into: string; the: boolean; one: boolean; st: string; group: number; rep: number; count: number;
  told: 'each' | 'once' | 'never'; join: number; and: boolean; skip: number; space: number; dash: string; numbers: boolean; sep: string; broken: number; junk: boolean; saysTerms: boolean; ring: number; around: string; cap: boolean; each: number;
}

function voice(r: Rnd): Voice {
  const pick = <T,>(...x: T[]): T => x[Math.floor(r() * x.length)];
  const uk = r() < 0.22;
  const full = r() < 0.12;
  return {
    terms: uk ? 'UK' : 'US', full, upper: !full && r() < 0.06, label: Math.floor(r() * 11), chain: uk ? pick(0, 1, 3, 3, 4) : pick(0, 0, 0, 1, 2, 4), into: pick('in', 'in', 'into'), the: r() < 0.25, one: r() < 0.25, st: pick('st', 'st', 'st', 'stitch', ''),
    group: pick(0, 0, 0, 1, 2), rep: Math.floor(r() * 9), count: Math.floor(r() * 9), told: pick('each', 'each', 'once', 'once', 'never'), join: Math.floor(r() * 7), and: r() < 0.3, skip: uk ? 2 : pick(0, 0, 1, 3), space: uk ? pick(0, 2) : pick(0, 0, 1), dash: pick(': ', ' - ', ' – ', '. ', ': '),
    numbers: full && r() < 0.5, sep: pick(', ', ', ', '; ', ', '), broken: r() < 0.12 ? 50 + Math.floor(r() * 25) : 0, junk: r() < 0.4, saysTerms: r() < 0.55, ring: Math.floor(r() * 6), around: pick('around', 'around', 'to end', 'all the way around'), cap: r() < 0.6, each: Math.floor(r() * 4),
  };
}

export interface Messed { text: string; terms: Terms }

/** bare: no counts at all, and plain lists said without a star: "sc 2, inc around" */
export function mess(strict: string, seed: number, how: { bare?: boolean } = {}): Messed {
  const r = random(seed);
  const v = voice(r);
  if (how.bare) v.count = 0;
  const { ast } = parse(strict);
  if (ast.project) throw new NoLooseWords('a project');
  const m = new Messer(v, r, ast.rounds, how.bare);
  const lines: string[] = [];
  const title = ast.headers.find((h) => h.key === 'title')?.value.replace(/[:=]/g, ' ') ?? 'A pattern';
  lines.push(title);
  if (v.junk) lines.push('', 'Materials: some yarn and a hook that suits it', 'Skill level: easy');
  if (v.saysTerms) lines.push('', v.terms === 'UK' ? 'Written in UK terms.' : pick(r, 'US terms are used.', 'Written in US terms', 'Terms: US'));
  if (ast.palette?.length) lines.push('', ...ast.palette.map((c) => `Color ${c.key} = ${c.name}`));
  lines.push('');
  lines.push(...m.all());
  const text = lines.join('\n');
  return { text, terms: v.terms };
}
function pick<T>(r: Rnd, ...x: T[]): T { return x[Math.floor(r() * x.length)]; }

class Messer {
  private said = new Set<string>();
  /** inside brackets that are worked into one place */
  private inside = false;
  /** starting chains that mean the same all through the text may be told once */
  private steady = new Set<number>();
  constructor(private v: Voice, private r: Rnd, private rounds: RoundAst[], private bare = false) {
    const seen = new Map<number, string>();
    const odd = new Set<number>();
    const look = (items: Item[]) => { for (const i of items) { if (i.kind === 'chain') { const s = JSON.stringify(i.countsAs ?? null); if (seen.has(i.n) && seen.get(i.n) !== s) odd.add(i.n); seen.set(i.n, s); } else if (i.kind === 'group' || i.kind === 'repeat') look(i.items); } };
    for (const R of rounds) { const first = R.items.findIndex((i) => i.kind === 'stitch' && i.target?.place.kind !== 'fromHook'); look(R.items.slice(0, first < 0 ? undefined : first).filter((i, k, a) => i.kind === 'chain' && a[k + 1]?.kind !== 'ringJoin')); }
    for (const n of seen.keys()) if (!odd.has(n)) this.steady.add(n);
  }

  all(): string[] {
    const { v } = this;
    const out: string[] = [];
    let prev: { body: string; kind: string; to: number } | undefined;
    for (const R of this.rounds) {
      if (R.label.parity) throw new NoLooseWords('odd and even rows');
      if (R.label.over) throw new NoLooseWords('worked over a cord');
      const fo = R.items.some((i) => i.kind === 'fasten') || !!R.fastenAfter;
      const items = R.items.filter((i) => i.kind !== 'fasten');
      let body = this.items(items, true, R);
      if (v.cap && body) body = body[0].toUpperCase() + body.slice(1);
      const count = this.count(R.count);
      const colour = R.label.color ? ` (${pick(this.r, `Color ${R.label.color.key}`, R.label.color.key)})` : '';
      if (R.label.kind === 'foundation') { out.push(`${pick(this.r, '', '', 'Foundation: ')}${body}.`.replace(/\.\.$/, '.')); if (R.label.color) throw new NoLooseWords('a coloured foundation'); prev = undefined; continue; }
      const same = prev && prev.body === body && prev.kind === R.label.kind && !colour && this.r() < 0.4;
      if (same) body = `Repeat ${R.label.kind === 'row' ? 'row' : 'round'} ${prev!.to}`;
      else prev = { body, kind: R.label.kind, to: R.label.to };
      let line = `${this.label(R, colour)}${body}`;
      line = `${line.replace(/[.,;]\s*$/, '')}${count.startsWith(' -') || count.startsWith(' –') || count.startsWith(' =') ? '' : '.'}${count}`;
      if (this.r() < 0.05) out.push(pick(this.r, 'Move the marker up as you go.', 'Take a break here if you like.'));
      out.push(line);
      if (fo) out.push(pick(this.r, 'Fasten off.', 'Fasten off and weave in ends.', 'FO', 'Cut yarn, leaving a tail to weave in.'));
    }
    if (!v.broken) return out;
    return out.flatMap((l) => this.wrap(l, v.broken));
  }

  private wrap(l: string, n: number): string[] {
    const out: string[] = [];
    let s = l;
    while (s.length > n) { const k = s.lastIndexOf(' ', n); if (k < 20) break; out.push(s.slice(0, k)); s = s.slice(k + 1); }
    out.push(s);
    return out;
  }

  private label(R: RoundAst, colour: string): string {
    const { v } = this;
    const row = R.label.kind === 'row';
    const a = R.label.from, b = R.label.to;
    const ord = (n: number) => `${n}${n % 100 >= 11 && n % 100 <= 13 ? 'th' : n % 10 === 1 ? 'st' : n % 10 === 2 ? 'nd' : n % 10 === 3 ? 'rd' : 'th'}`;
    const span = (w: string, ws: string) => (b > a ? `${ws} ${a}${pick(this.r, '-', '–', ' to ', '-')}${b}` : `${w} ${a}`);
    let s: string;
    switch (v.label) {
      case 0: case 1: s = span(row ? 'Row' : 'Rnd', row ? 'Rows' : 'Rnds'); break;
      case 2: case 3: s = span(row ? 'Row' : 'Round', row ? 'Rows' : 'Rounds'); break;
      case 4: s = row ? span('Row', 'Rows') : b > a ? `R${a}-R${b}` : `R${a}`; break;
      case 5: s = row ? span('ROW', 'ROWS') : span('ROUND', 'ROUNDS'); break;
      case 6: s = b > a ? span(row ? 'Row' : 'Round', row ? 'Rows' : 'Rounds') : `${ord(a)} ${row ? 'row' : 'round'}`; break;
      case 7: s = row ? span('Row', 'Rows') : b > a ? `Rnds ${a}-${b}` : `Rnd. ${a}`; break;
      default: s = span(row ? 'Row' : 'Rnd', row ? 'Rows' : 'Rnds');
    }
    return `${s}${colour}${v.dash}`;
  }

  // --- words ---------------------------------------------------------------------------------------

  private name(t: string): string {
    const n = nameOf(t as never, this.v.terms);
    if (this.v.full) return FULL[n] ?? n;
    return this.v.upper ? n.toUpperCase() : n;
  }
  private num(n: number): string { return this.v.numbers && n <= 12 ? WORDS[n] : String(n); }
  private sts(n: number): string { const w = this.v.st === 'stitch' ? (n === 1 ? 'stitch' : 'stitches') : n === 1 ? 'st' : 'sts'; return w; }

  private chain(n: number): string {
    if (this.v.full) return `chain ${this.num(n)}`;
    switch (this.v.chain) { case 1: return `ch${n}`; case 2: return `ch-${n}`; case 3: return `${n}ch`; case 4: return `${n} ch`; default: return `ch ${n}`; }
  }

  private space(chains: number | undefined, n = 1): string {
    const s = n > 1 ? 's' : '';
    if (chains === undefined) return `${pick(this.r, 'ch-sp', 'space', 'ch sp')}${s}`;
    switch (this.v.space) { case 1: return `ch ${chains} ${pick(this.r, 'space', 'sp')}${s}`; case 2: return `${chains}ch-sp${s}`; default: return `ch-${chains} ${pick(this.r, 'sp', 'sp', 'space')}${s}`; }
  }

  private items(items: Item[], top: boolean, R?: RoundAst): string {
    const { v } = this;
    const out: string[] = [];
    for (let i = 0; i < items.length; i++) {
      const it = items[i], nx = items[i + 1];
      // "ch 3 (counts as dc), (2 dc, ch 2, 3 dc) in same sp" → "(ch 3, 2 dc, ch 2, 3 dc) in same sp"
      if (it.kind === 'chain' && it.countsAs?.kind === 'counts' && !it.countsAs.extraCh && nx?.kind === 'group' && nx.target?.place.kind === 'same' && !nx.times && this.r() < 0.6 && v.told !== 'each') {
        const inner = this.placed(nx.items);
        out.push(`(${this.chain(it.n)}, ${inner}) ${this.target(nx.target)}`); this.remember(it.n, it.countsAs); i++; continue;
      }
      // sc in 2nd ch from hook, sc in each ch across → "… and in each ch across"
      if (it.kind === 'stitch' && it.target?.place.kind === 'fromHook' && nx?.kind === 'stitch' && nx.target?.place.kind === 'each' && nx.target.place.unit.kind === 'ch' && !nx.count && !it.count && JSON.stringify(nx.spec) === JSON.stringify(it.spec) && this.r() < 0.7) {
        out.push(`${this.item(it, top, items, i, R)} and ${pick(this.r, 'in each ch across', 'each ch across', 'in each ch to end', 'every ch across')}`); i++; continue;
      }
      const s = this.item(it, top, items, i, R);
      if (s) out.push(s);
    }
    let s = '';
    out.forEach((x, i) => { s += (i === 0 ? '' : i === out.length - 1 && v.and && !/[*(]/.test(x) ? ' and ' : v.sep) + x; });
    return s;
  }

  private placed(items: Item[]): string { const was = this.inside; this.inside = true; try { return this.items(items, false); } finally { this.inside = was; } }

  private remember(n: number, c: CountsAs): void { this.said.add(`${n}:${JSON.stringify(c)}`); }

  private counts(n: number, c: CountsAs | undefined, before: string): string {
    if (!c) return '';
    const key = `${n}:${JSON.stringify(c)}`;
    if ((this.v.told === 'never' && this.steady.has(n)) || (this.v.told === 'once' && this.steady.has(n) && this.said.has(key))) return '';
    this.said.add(key);
    const through = this.v.told === 'once' && this.steady.has(n) ? pick(this.r, ' here and throughout', ' throughout', ' now and throughout', '') : '';
    if (c.kind === 'notCount') return ` (${pick(this.r, 'does not count as a stitch', 'does not count as st', 'not counted as a st'.replace('not counted', 'does not count'))}${through})`;
    if (c.kind === 'leg') throw new NoLooseWords('a chain that counts as a leg');
    if (c.space) throw new NoLooseWords('a chain that is also a space');
    const w = this.name(c.type);
    void before;
    if (c.extraCh) return ` (${pick(this.r, `counts as ${w}, ${this.chain(c.extraCh)}`, `counts as first ${w} and ${this.chain(c.extraCh)}`, `counts as ${w} + ${this.chain(c.extraCh)}`)}${through})`;
    return ` (${pick(this.r, `counts as ${w}`, `counts as first ${w}`, `counts as a ${w}`, `counts as 1 ${w}`)}${through})`;
  }

  private unit(u: Unit, n = 1): string {
    switch (u.kind) {
      case 'st': case 'any': return this.v.st === '' ? (n > 1 ? 'sts' : 'st') : this.sts(n);
      case 'stname': return u.type === 'cl' ? 'cl' : u.type === 'puff' ? 'puff' : u.type === 'popcorn' ? 'popcorn' : this.name(u.type);
      case 'space': return this.space(u.chains, n);
      case 'ch': return n > 1 ? 'chs' : 'ch';
      case 'corner': return 'corner';
      case 'rowEnd': return n > 1 ? 'row ends' : 'row end';
      default: throw new NoLooseWords(`worked into a ${u.kind}`);
    }
  }

  private place(p: Place, name?: string): string {
    const the = this.v.the && this.r() < 0.7 ? 'the ' : '';
    switch (p.kind) {
      case 'ring': return `${the}ring`;
      case 'same': if (p.asFirstSlst) throw new NoLooseWords('same st as first sl st'); return `${the}same ${this.unit(p.unit)}${p.asJoin ? ' as join' : ''}`;
      case 'first': return `${the}first ${this.unit(p.unit)}`;
      case 'topOf': return p.what === 'tch' ? 'top of turning ch' : 'top of beg ch';
      case 'next': {
        const n = p.n ?? 1;
        if (p.corresponding) throw new NoLooseWords('corresponding places');
        if (n === 1) { if ((p.unit.kind === 'st' || p.unit.kind === 'any') && this.v.st === '' && this.r() < 0.5) return `${the}next`; return `${the}next ${this.unit(p.unit)}`; }
        if ((p.unit.kind === 'st' || p.unit.kind === 'any') && this.v.st === '' && this.r() < 0.5) return `${the}next ${this.num(n)}`;
        if (this.v.each === 1) return `each of ${the}next ${this.num(n)} ${this.unit(p.unit, n)}`;
        return `${the}next ${this.num(n)} ${this.unit(p.unit, n)}`;
      }
      case 'each': {
        if (p.n !== undefined) return `each of ${the}next ${this.num(p.n)} ${this.unit(p.unit, p.n)}`;
        const e = p.extent === 'corner' ? 'across to corner' : p.extent === 'around' ? pick(this.r, 'around', 'around', 'around', '') : p.extent === 'across' ? pick(this.r, 'across', 'across', 'to end') : p.extent === 'end' ? 'to end' : '';
        return `${pick(this.r, 'each', 'each', 'every')} ${this.unit(p.unit)}${e ? ` ${e}` : ''}`;
      }
      case 'fromHook': {
        const o = ['', 'first', 'second', 'third', 'fourth', 'fifth', 'sixth'];
        const s = `${the}${this.v.full && p.ordinal <= 6 ? o[p.ordinal] : `${p.ordinal}${p.ordinal === 2 ? 'nd' : p.ordinal === 3 ? 'rd' : 'th'}`} ch${this.v.full ? 'ain' : ''} from hook`;
        if (!p.skipped) return s;
        if (p.skipped.space || p.skipped.extraCh || !p.skipped.type) throw new NoLooseWords('skipped chains that form a space');
        return this.v.told === 'never' ? s : `${s} (skipped ${this.v.full ? 'chains' : 'chs'} count as ${pick(this.r, '', 'first ', 'a ')}${this.name(p.skipped.type)})`;
      }
      default: void name; throw new NoLooseWords(`the place “${p.kind}”`);
    }
  }

  private target(t: Target): string {
    if (t.round || t.of || t.chain !== undefined || t.other || t.around) throw new NoLooseWords('a place in another round');
    const loop = t.loop ? `${pick(this.r, t.loop === 'blo' ? 'back loop of ' : 'front loop of ', t.loop === 'blo' ? 'blo of ' : 'flo of ')}` : '';
    const prep = t.prep === 'around' ? 'around' : t.prep === 'over' ? 'over' : t.prep === 'between' ? 'between' : this.v.into;
    return `${prep} ${loop}${this.place(t.place)}`;
  }

  private stitch(it: StitchItem): string {
    const s = it.spec;
    let n = it.count ?? 1;
    if (it.legs) throw new NoLooseWords('a list of legs');
    if (it.times !== undefined) n *= it.times;
    if (it.loop && !it.target) { const L = it.loop; return `${this.stitch({ ...it, loop: undefined, target: { prep: 'in', loop: L, place: { kind: 'next', n: it.count ?? 1, unit: { kind: 'st' } }, span: it.span }, count: undefined })}`; }
    const T = it.target ? ` ${this.target(it.loop ? { ...it.target, loop: it.loop } : it.target)}` : '';
    const one = this.v.one && !this.v.full ? '1 ' : '';
    const shy = !it.target;
    switch (s.kind) {
      case 'basic': {
        const w = `${s.post ?? ''}${this.name(s.type)}`;
        if (s.post && this.v.full) throw new NoLooseWords('post stitches in full words');
        if (shy && s.type !== 'slst') { if (n === 1) return `${one}${w}`; if (this.inside) return `${this.num(n)} ${w}`; return pick(this.r, `${this.num(n)} ${w}`, `${this.num(n)} ${w}`, `${w} ${this.num(n)}`, `${w} ${this.v.into} ${this.v.the ? 'the ' : ''}next ${this.num(n)} ${this.sts(n)}`); }
        if (shy) return `${w} in next ${n === 1 ? this.sts(1) : `${n} ${this.sts(n)}`}`;
        return `${n > 1 ? `${this.num(n)} ` : one}${w}${T.replace(s.post ? / (?:in|into) / : /$^/, ' around ')}`;
      }
      case 'inc': {
        if (s.base !== 'sc') return `${this.num(2)} ${this.name(s.base)} ${this.v.into} ${n === 1 ? 'next st' : `each of next ${n} sts`}`;
        if (shy && this.inside) return n === 1 ? 'inc' : `${n} inc`;
        if (shy) return n === 1 ? pick(this.r, 'inc', 'inc', '1 inc', `${this.num(2)} ${this.name('sc')} ${this.v.into} next ${this.sts(1)}`) : pick(this.r, `${n} inc`, `inc x${n}`, `inc ${n} times`, `inc in next ${n} sts`);
        return `inc${T}`;
      }
      case 'tog': {
        const w = s.alias || (s.base === 'sc' && s.n === 2 && this.r() < 0.5) ? pick(this.r, 'dec', 'dec', 'invdec') : `${s.post ?? ''}${nameOf(s.base, this.v.terms)}${s.n}tog`;
        if (s.post) throw new NoLooseWords('post decreases');
        if (shy) return n === 1 ? w : pick(this.r, `${n} ${w}`, `${w} ${n} times`, `${w} x${n}`);
        return `${w}${T}`;
      }
      case 'cluster': return `${n > 1 ? `${n} ` : ''}${s.alias === 'bobble' ? 'bobble' : `${s.n}-${nameOf(s.base, this.v.terms)} ${pick(this.r, 'cl', 'cluster')}`}${T}`;
      case 'puff': return `${n > 1 ? `${n} ` : ''}${s.explicit ? `${s.loops}-loop puff` : pick(this.r, 'puff', 'puff st')}${T}`;
      case 'popcorn': return `${n > 1 ? `${n} ` : ''}${s.explicit ? `${s.legs}-${nameOf(s.base, this.v.terms)} pc` : pick(this.r, 'pc', 'popcorn')}${T}`;
      case 'picot': return s.chains === 3 ? pick(this.r, 'picot', 'picot', `${this.chain(3)}, ${this.name('slst')} in 3rd ch from hook`) : `ch-${s.chains} picot`;
      case 'rsc': return `${n > 1 ? `${n} ` : ''}${pick(this.r, 'reverse sc', 'crab st')}${T}`;
      case 'shell': return `${s.n} ${this.name(s.base)}${T || ' in next st'}`;
      case 'v': return `(${this.name('dc')}, ${this.chain(1)}, ${this.name('dc')})${T || ' in next st'}`;
      default: throw new NoLooseWords(`the ${s.kind} stitch`);
    }
  }

  private item(it: Item, top: boolean, all: Item[], i: number, R?: RoundAst): string {
    const { v } = this;
    switch (it.kind) {
      case 'chain': {
        if (it.loop) return this.chain(it.n);
        return `${this.chain(it.n)}${this.counts(it.n, it.countsAs, '')}`;
      }
      case 'stitch': return this.stitch(it);
      case 'skip': {
        if (it.round || it.other || it.corresponding) throw new NoLooseWords('a skip in another round');
        const w = v.full ? 'skip' : v.terms === 'UK' ? 'miss' : v.skip === 1 ? 'skip' : 'sk';
        const u = it.unit.kind === 'any' ? this.sts(it.n) : this.unit(it.unit, it.n);
        return it.n === 1 ? `${w} ${pick(this.r, 'next', 'next', '1')} ${u}` : `${w} ${pick(this.r, 'next ', '')}${this.num(it.n)} ${u}`;
      }
      case 'ring': if (it.padding) throw new NoLooseWords('a padding ring'); return ['magic ring', 'MR', 'make a magic ring', 'magic circle', 'mr', 'magic loop'][v.ring];
      case 'ringJoin': if (it.fromHook) throw new NoLooseWords('a ring closed on itself'); return pick(this.r, `join with ${this.name('slst')} to form a ring`, 'join to form ring', `${this.name('slst')} in first ch to form ring`, `${this.name('slst')} to form a ring`);
      case 'join': {
        if (it.drop) throw new NoLooseWords('a dropped loop');
        const ss = this.name('slst');
        if (it.target && !(it.target.place.kind === 'first' && it.target.place.unit.kind === 'st') && it.target.place.kind !== 'topOf') return `join with ${ss} ${this.target(it.target)}`;
        const open = R?.items.find((x) => x.kind === 'chain' || x.kind === 'stitch');
        const ch = open?.kind === 'chain' && open.countsAs?.kind === 'counts' ? open : undefined;
        switch (v.join) {
          case 0: return 'join';
          case 1: return `join with ${ss}`;
          case 2: return `${ss} to join`;
          case 3: return ch ? `join with ${ss} to top of ${this.chain(ch.countsAs?.kind === 'counts' && ch.countsAs.extraCh ? ch.n : ch.n)}`.replace(/top of (.*)$/, (_m, c: string) => (ch.countsAs?.kind === 'counts' && ch.countsAs.extraCh ? `${ch.n - ch.countsAs.extraCh}${ch.n - ch.countsAs.extraCh === 3 ? 'rd' : ch.n - ch.countsAs.extraCh === 2 ? 'nd' : 'th'} ch of beg ${c}` : `top of ${c}`)) : `join with ${ss} in first st`;
          case 4: return ch && !(ch.countsAs?.kind === 'counts' && ch.countsAs.extraCh) ? `${ss} to top of beg ch` : `${ss} in first st`;
          case 5: return `join with a ${ss}`;
          default: return 'join';
        }
      }
      case 'turn': return 'turn';
      case 'noTurn': return 'do not turn';
      case 'otherSide': return pick(this.r, 'working along the other side of the chain', 'working on opposite side of ch');
      case 'color': return pick(this.r, `change to ${it.key}`, `change to color ${it.key}`);
      case 'group': {
        const inner = it.target ? this.placed(it.items) : this.items(it.items, false);
        const flat = it.items.length === 1 && it.items[0].kind === 'stitch' && !it.items[0].target;
        if (it.target) {
          const T = this.target(it.target);
          const g = flat ? inner : v.group === 1 ? `[${inner}]` : `(${inner})`;
          const s = !it.times && !flat && v.group === 2 && /^(?:in|into) /.test(T) && top ? `${T} work ${g}` : `${g} ${T}`;
          return it.times ? this.repeat(s, it.times.kind === 'n' ? it.times.n : undefined, true, all, i) : s;
        }
        if (it.times) return this.repeat(inner, it.times.kind === 'n' ? it.times.n : undefined, true, all, i);
        return inner;
      }
      case 'repeat': return this.repeat(this.items(it.items, false), it.times.kind === 'n' ? it.times.n : undefined, !top, all, i);
      default: throw new NoLooseWords(it.kind);
    }
  }

  /** `n` undefined: around. */
  private repeat(body: string, n: number | undefined, inner: boolean, all: Item[], i: number): string {
    const { v } = this;
    const atEnd = all.slice(i + 1).every((x) => x.kind === 'join' || x.kind === 'fasten' || x.kind === 'turn');
    // "sc 2, inc around"
    if (this.bare && !inner && atEnd && i === all.findIndex((x) => x.kind !== 'chain') && !/[*([]|\bch\b|\bsk/.test(body) && /\b(?:inc|dec|invdec|tog)\b|\dtog\b/.test(body)) {
      const e = v.around === 'to end' ? 'to end' : v.around;
      return pick(this.r, `${body} ${e}`, `${body} ${e}`, `${body}, ${e}`, `${body}, rep ${e}`, `${body}, repeat`, `${body} around`);
    }
    if (inner || /\*/.test(body)) {
      if (n === undefined) return `(${body}) around`;
      return pick(this.r, `[${body}] ${n} times`, `(${body}) ${n} times`, `(${body}) x${n}`);
    }
    if (n === undefined || (atEnd && this.r() < 0.35 && n > 1 && !(this.bare && / ring\b/.test(body)))) return pick(this.r, `*${body}; repeat from * ${v.around}`, `*${body}* ${v.around === 'to end' ? 'to end' : 'around'}`, `*${body}, rep from * ${v.around}`);
    switch (v.rep) {
      case 0: case 1: return `*${body}* ${n} times`;
      case 2: return `*${body}; rep from * ${n - 1} more time${n === 2 ? '' : 's'}`;
      case 3: return `*${body}* x${n}`;
      case 4: return `(${body}) x ${n}`;
      case 5: return `[${body}] ${n} times`;
      case 6: return `*${body}, repeat from * ${n - 1} more times`;
      case 7: return `*${body}* repeat ${n} times`;
      default: return `*${body}; repeat from * ${this.r() < 0.5 ? n : n - 1} times`;
    }
  }

  private count(c: CountAnn | undefined): string {
    if (!c || this.v.count === 0) return '';
    const parts = c.parts.map((p) => {
      switch (p.unit.kind) {
        case 'st': return { n: p.n, w: '' };
        case 'type': if (p.unit.tog || p.unit.post || p.unit.chains) return undefined; if (p.unit.type === 'puff' || p.unit.type === 'popcorn' || p.unit.type === 'picot' || p.unit.type === 'ch' || p.unit.type === 'rsc') return { n: p.n, w: p.unit.type === 'popcorn' ? 'popcorns' : `${p.unit.type}s` }; return { n: p.n, w: this.name(p.unit.type) };
        case 'spaces': return { n: p.n, w: this.space(p.unit.chains, p.n) };
        case 'cl': return { n: p.n, w: 'cl' };
        default: return undefined;
      }
    });
    if (parts.some((p) => !p)) return '';
    const s = parts.map((p) => `${p!.n}${p!.w ? ` ${p!.w}` : ''}`).join(', ');
    const bare = parts.length === 1 && !parts[0]!.w;
    switch (this.v.count) {
      case 1: case 2: return ` (${s}${bare && this.r() < 0.4 ? ' sts' : ''})`;
      case 3: return ` [${s}]`;
      case 4: return bare ? ` - ${s} sts` : ` (${s})`;
      case 5: return bare ? ` – ${s}` : ` – ${s}`;
      case 6: return bare ? ` (${s} sts)` : ` (${s})`;
      default: return ` (${s})`;
    }
  }
}
