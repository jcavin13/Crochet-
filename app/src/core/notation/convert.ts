/**
 * Notation versions (notation.md 1, 3.3): `toNotation2(text)` rewrites a notation-1 file (no
 * `notation:` header) as notation 2 with the SAME compiled graph and diagnostics.
 *
 * Notation 2 reads `next st` after a join as the stitch after the join stitch: the hook sits on the
 * join stitch, `same st` is that stitch, and the round goes round to the join stitch last. A
 * notation-1 round worked onto a joined round whose first target taken is the join stitch itself
 * (`sc in next st`, `sl st in next 2 sts`, `sc in each st around`, `*sc, ch 3, sk next st* x8`)
 * therefore says so with `same st` in notation 2 — the only rewrite needed:
 *
 *   sc in next st, …            → sc in same st, …
 *   sl st in next 2 sts, …      → sl st in same st, sl st in next st, …
 *   sc in each st around        → sc in same st, sc in each st around
 *   *sc in next st, ch 3* x8    → sc in same st, ch 3, *sc in next st, ch 3* x7
 *   6 sc                        → sc in same st, 5 sc
 *   turn, dc in same st, …      → turn, dc in next st, …  (a turned round: notation 1's "same st"
 *                                 with nothing used was the next stitch; notation 2's is the join stitch)
 *
 * Rounds that open with `same st`, with a counting chain (`ch 3 (counts as dc)` stands on the join
 * stitch in both versions), into a chain space, or that are not worked onto a joined round are left
 * as they are. Everything else in the file — headers, comments, other rounds, the wording of the
 * rest of a rewritten round — is kept byte for byte; the header `notation: 2` is added after the
 * last header line (or replaces `notation: 1`).
 *
 * The result is checked: the rewritten text is compiled and must give the same graph (ignoring
 * source positions) and the same diagnostics (code, severity, message, round) as the original.
 * When it does not — a case the rewrite cannot express — `ok` is false and `text` is the input.
 */
import { compile, type HookEvent } from '../graph/compile';
import type { Diagnostic } from '../graph/types';
import type { Terms } from '../graph/types';
import type { GroupItem, Item, PatternAst, Place, RepeatItem, RoundAst, SkipItem, Span, StitchItem, Target } from './ast';
import { parse } from './parser';
import { print } from './printer';
import { skipWord } from './vocab';
import { shapeWarning } from '../flatness/corners';

export interface Notation2Result {
  /** the notation-2 text (the input unchanged when `ok` is false or it was notation 2 already) */
  text: string;
  /** the text was converted (or already notation 2) and compiles exactly as before */
  ok: boolean;
  /** the input already declared `notation: 2` */
  already?: boolean;
  /** labels of the rounds whose wording changed ("Rnd 3", "Motif, Rnd 2") */
  changed: string[];
  /** why the file could not be converted (when `ok` is false) */
  problems: string[];
}

export interface Notation2Options {
  /**
   * Compile the result and compare it with the original (default true). Generators that are
   * covered by tests turn it off for speed.
   */
  verify?: boolean;
}

/** Does this text declare notation 2? (a cheap header check; the parser is the authority) */
export function isNotation2(text: string): boolean {
  return /^\s*notation\s*:\s*2\s*(#.*)?$/im.test(text);
}

class Lines {
  starts: number[] = [0];
  constructor(public text: string) {
    for (let i = 0; i < text.length; i++) if (text.charCodeAt(i) === 10) this.starts.push(i + 1);
  }
  at(line: number, col: number): number { return (this.starts[line - 1] ?? this.text.length) + col - 1; }
  from(s: Span): number { return this.at(s.line, s.col); }
  to(s: Span): number { return this.at(s.endLine, s.endCol); }
  slice(s: Span): string { return this.text.slice(this.from(s), this.to(s)); }
}

const DUMMY: Span = { line: 1, col: 1, endLine: 1, endCol: 1 };

/** Print items in a dialect ("sc in same st, sc in next st"). */
function printItems(items: Item[], terms: Terms): string {
  const round: RoundAst = { label: { kind: 'round', word: 'Rnd', from: 1, to: 1, range: false, span: DUMMY }, items, span: DUMMY };
  const lines = print({ headers: [], terms, rounds: [round] }, { terms }).trim().split('\n');
  return lines[lines.length - 1].replace(/^Rnd 1: /, '').replace(/\.$/, '');
}

class Unsupported extends Error {}

/** The place `same <unit>` for a `next` / `each` place of that unit. */
function samePlace(p: Place): Place {
  if (p.kind !== 'next' && p.kind !== 'each') throw new Unsupported(`"${p.kind}" place`);
  const u = p.unit;
  if (u.kind === 'space' || u.kind === 'ch' || u.kind === 'rowEnd' || u.kind === 'innerCorner' || u.kind === 'join' || u.kind === 'picot') {
    throw new Unsupported(`a ${u.kind} place takes the join stitch`);
  }
  // `same corner` is not a form: the join stitch taken as a corner is `same st`
  return { kind: 'same', unit: u.kind === 'corner' || u.kind === 'all' ? { kind: 'st' } : u };
}

/** The rest of a `next n` / `each of next n` place after its first target (undefined: none left). */
function restPlace(p: Place): Place | undefined {
  if (p.kind === 'next') {
    const n = (p.n ?? 1) - 1;
    return n > 0 ? { kind: 'next', n: n === 1 ? undefined : n, unit: p.unit } : undefined;
  }
  if (p.kind === 'each') {
    if (p.n === undefined) return p; // `each st around`: the rest of the round
    const n = p.n - 1;
    return n > 1 ? { ...p, n } : n === 1 ? { kind: 'next', unit: p.unit } : undefined;
  }
  return undefined;
}

const withPlace = (t: Target, place: Place): Target => ({ ...t, place });

/**
 * Rewrites one round so that the join stitch, taken first in notation 1 by the innermost item of
 * `path`, is taken with `same st` in notation 2. Returns the replacement text of `path[0]`.
 */
class Rewriter {
  constructor(private L: Lines, private terms: Terms, private ev: HookEvent) {}

  /** Replacement text for path[d] (an item of the original AST). */
  item(d: number): string {
    const it = this.ev.path[d];
    const last = d === this.ev.path.length - 1;
    switch (it.kind) {
      case 'repeat': return this.repeat(it, d);
      case 'group': return this.group(it, d, last);
      case 'stitch': if (last) return this.stitch(it); break;
      case 'skip': if (last) return this.skip(it); break;
      default: break;
    }
    throw new Unsupported(`the join stitch is taken by "${this.L.slice(it.span)}"`);
  }

  /** Text of the items list with path[d] replaced (an empty replacement takes its separator with it). */
  within(outer: Span, d: number): string {
    const child = this.ev.path[d];
    const L = this.L;
    const rep = this.item(d);
    let tail = L.text.slice(L.to(child.span), L.to(outer));
    if (rep === '') {
      tail = tail.replace(/^\s*[,;.]\s*/, '');
      if (!tail.trim()) throw new Unsupported('a repeat of nothing but the skip');
    }
    return L.text.slice(L.from(outer), L.from(child.span)) + rep + tail;
  }

  /**
   * `sk next st` (or `sk next N sts`) first: notation 1 skipped the join stitch. In notation 2 the
   * hook sits on it and the round goes round from the stitch after it: one stitch fewer to skip,
   * and the join stitch is left at the end of the round, where nothing works it.
   */
  skip(it: SkipItem): string {
    if (it.round || it.other || (it.unit.kind !== 'st' && it.unit.kind !== 'stname')) throw new Unsupported(`"${this.L.slice(it.span)}"`);
    if (it.n <= 1) return '';
    // textual, in the writer's own words: `sk next 2 sts` → `sk next st`, `miss 3` → `miss 2`
    const orig = this.L.slice(it.span);
    const m = /^(.*?)(\d+)(\s*)(.*)$/s.exec(orig);
    if (!m || Number(m[2]) !== it.n) return printItems([{ ...it, n: it.n - 1 }], this.terms);
    const k = it.n - 1;
    if (k === 1 && /next\s+$/i.test(m[1])) return `${m[1]}${m[4].replace(/^(sts|stitches)\b/i, (u) => (u.toLowerCase() === 'sts' ? 'st' : 'stitch'))}`;
    return `${m[1]}${k}${m[3]}${k === 1 ? m[4].replace(/^(sts|stitches)\b/i, (u) => (u.toLowerCase() === 'sts' ? 'st' : 'stitch')) : m[4]}`;
  }

  /** `*A* xN` → `A', *A* x(N−1)` (A' takes the join stitch with `same st`). */
  repeat(it: RepeatItem, d: number): string {
    const L = this.L;
    const body = it.items;
    if (!body.length) throw new Unsupported('an empty repeat');
    const bodySpan: Span = { line: body[0].span.line, col: body[0].span.col, endLine: body[body.length - 1].span.endLine, endCol: body[body.length - 1].span.endCol };
    const first = this.within(bodySpan, d + 1);
    const orig = L.slice(it.span);
    if (it.times.kind !== 'n') return `${first}, ${orig}`;
    const n = it.times.n - 1;
    if (n === 0) return first;
    if (n === 1) return `${first}, ${L.slice(bodySpan)}`;
    let rest: string | undefined;
    if (it.form === 'star') {
      rest = orig.replace(/([x×]\s*)(\d+)(\s*)$/, (_m, a, _b, c) => `${a}${n}${c}`);
      if (rest === orig) rest = orig.replace(/(\d+)(\s+times\s*)$/i, (_m, _b, c) => `${n}${c}`);
    } else {
      // rep from * N more times (total N+1) / N times more / N times (total N)
      rest = orig.replace(/(\d+)(\s+more\s+times\s*|\s+times\s+more\s*)$/i, (_m, b, c) => `${Number(b) - 1}${c}`);
      if (rest === orig) rest = orig.replace(/(\d+)(\s+times\s*)$/i, (_m, b, c) => `${Number(b) - 1}${c}`);
      if (/\b0\s+(more\s+times|times\s+more)\s*$/i.test(rest)) rest = undefined;
    }
    if (rest === undefined || rest === orig) rest = printItems([{ ...it, times: { kind: 'n', n }, form: 'star' } as RepeatItem], this.terms);
    return `${first}, ${rest}`;
  }

  group(it: GroupItem, d: number, last: boolean): string {
    const L = this.L;
    const orig = L.slice(it.span);
    let first: string;
    if (last) {
      // the group's own place takes the join stitch: `(sc, ch 2, sc) in next st` → `… in same st`
      if (!it.target) throw new Unsupported('a group without a place');
      const p = it.target.place;
      if (p.kind !== 'next' || (p.n ?? 1) !== 1) throw new Unsupported(`a group "${p.kind}" place`);
      const t = withPlace(it.target, samePlace(p));
      first = printItems([{ ...it, target: t, times: undefined }], this.terms);
    } else {
      const inner = it.items;
      const span: Span = { line: inner[0].span.line, col: inner[0].span.col, endLine: inner[inner.length - 1].span.endLine, endCol: inner[inner.length - 1].span.endCol };
      const close = it.bracket === '(' ? ')' : ']';
      // the group up to its closing bracket, with the inner item rewritten (its place and times kept)
      const head = L.text.slice(L.from(it.span), L.from(span)) + this.within(span, d + 1);
      const tail = L.text.slice(L.to(span), L.to(it.span));
      const k = tail.indexOf(close);
      // a bracket without a place only repeats: its peeled copy needs no brackets
      first = it.target || !it.times ? head + tail.slice(0, k + 1) + (it.target ? ` ${L.slice(it.target.span)}` : '') : this.within(span, d + 1);
    }
    if (!it.times) return first;
    if (it.times.kind !== 'n') return `${first}, ${orig}`;
    const n = it.times.n - 1;
    if (n === 0) return first;
    if (n === 1 && !it.target) return `${first}, ${L.slice({ line: it.items[0].span.line, col: it.items[0].span.col, endLine: it.items[it.items.length - 1].span.endLine, endCol: it.items[it.items.length - 1].span.endCol })}`;
    const rest = orig.replace(/([x×]\s*)(\d+)(\s*)$/, (_m, a, _b, c) => `${a}${n}${c}`).replace(/(\d+)(\s+times\s*)$/i, (_m, _b, c) => `${n}${c}`);
    return `${first}, ${rest === orig ? printItems([{ ...it, times: { kind: 'n', n } }], this.terms) : rest}`;
  }

  /** The stitch item whose first slot was the join stitch. */
  stitch(it: StitchItem): string {
    const terms = this.terms;
    const out: Item[] = [];
    const times = it.times ?? 1;
    const one: StitchItem = { ...it, times: undefined };
    const spec = it.spec;
    if (it.legs) {
      const li = this.ev.leg ?? 0;
      if (li !== 0) throw new Unsupported('a later leg takes the join stitch');
      const l = it.legs[0];
      if (l.kind !== 'leg') throw new Unsupported('a leg list that starts with a skip');
      const p = l.target.place;
      const rest = l.n > 1 && p.kind === 'next' && (p.n ?? 1) === l.n ? restPlace(p) : undefined;
      const legs = [{ ...l, n: rest ? 1 : l.n, target: withPlace(l.target, samePlace(p)) }, ...(rest ? [{ ...l, n: l.n - 1, target: withPlace(l.target, rest) }] : []), ...it.legs.slice(1)];
      out.push({ ...one, count: 1, legs });
      if ((it.count ?? 1) > 1) out.push({ ...one, count: (it.count ?? 1) - 1 });
    } else if (it.target && it.target.place.kind === 'between') {
      // `between 3rd and 4th sc` passed the join stitch as its first: one fewer to pass in notation 2
      const p = it.target.place;
      if (p.form === 'same') throw new Unsupported('"between same st and next st"');
      const n = p.n - 1;
      // `between next 2 sts` at the join stitch: the gap after the hook's stitch
      out.push({ ...one, target: withPlace(it.target, n === 0 ? { ...p, n: 1, form: 'same' } : n === 1 ? { ...p, n, form: 'next' } : { ...p, n }) });
    } else if (it.target) {
      const p = it.target.place;
      out.push({ ...one, target: withPlace(it.target, samePlace(p)) });
      // an `each … across to corner` that took only the join stitch (a corner right after it)
      const rest = p.kind === 'each' && p.n === undefined && this.ev.slots === 1 ? undefined : restPlace(p);
      if (rest) out.push({ ...one, target: withPlace(it.target, rest) });
    } else {
      // no place: the next stitch(es) — `5 sc`, `inc`, `dc3tog`, `cl`
      const count = it.count ?? 1;
      const same: Target = { prep: 'in', place: { kind: 'same', unit: { kind: 'st' } }, span: DUMMY };
      if (spec.kind === 'tog') {
        const legs = [
          { kind: 'leg' as const, n: 1, target: same, span: DUMMY },
          { kind: 'leg' as const, n: spec.n - 1, target: { prep: 'in' as const, place: { kind: 'next' as const, n: spec.n - 1 === 1 ? undefined : spec.n - 1, unit: { kind: 'st' as const } }, span: DUMMY }, span: DUMMY },
        ];
        out.push({ ...one, count: undefined, legs });
        if (count > 1) out.push({ ...one, count: count - 1 });
      } else if (spec.kind === 'basic' || spec.kind === 'rsc') {
        out.push({ ...one, count: undefined, target: same });
        if (count > 1) out.push({ ...one, count: count - 1 });
      } else {
        // inc, cluster, puff, popcorn, shell, v-st: one place each
        out.push({ ...one, count: undefined, target: same });
        if (count > 1) out.push({ ...one, count: count - 1 });
      }
    }
    if (times > 1) out.push({ ...it, times: times - 1 === 1 ? undefined : times - 1 });
    return printItems(out, terms);
  }
}

/** The turned round's `same st` taken as the next stitch in notation 1 → `next st` in notation 2. */
function sameToNext(L: Lines, terms: Terms, ev: HookEvent): string {
  const it = ev.path[ev.path.length - 1];
  const fix = (t: Target | undefined): Target => {
    if (!t || t.place.kind !== 'same') throw new Unsupported('no "same" place');
    return { ...t, place: { kind: 'next', unit: t.place.unit } };
  };
  let repl: Item;
  if (it.kind === 'stitch') {
    if (it.legs) {
      const li = ev.leg ?? 0;
      repl = { ...it, legs: it.legs.map((l, i) => (i === li && l.kind === 'leg' ? { ...l, target: fix(l.target) } : l)) };
    } else repl = { ...it, target: fix(it.target) };
  } else if (it.kind === 'group') repl = { ...it, target: fix(it.target) };
  else throw new Unsupported(`"${L.slice(it.span)}"`);
  if (ev.path.length !== 1) throw new Unsupported('"same st" inside a repeat');
  return printItems([repl], terms);
}

/** Graph and diagnostics, positions left out (they move with the header line and the rewording). */
/** Every round of a file, in file order (a project's pieces and border included). */
const allRounds = (ast: PatternAst): RoundAst[] =>
  [...ast.rounds, ...(ast.project?.sections ?? []).flatMap((s) => (s.kind === 'piece' || s.kind === 'border' ? s.rounds : []))];

interface Analysis {
  ast: PatternAst;
  /** the graph without source positions and the sorted diagnostics: equal fingerprints, same pattern */
  fp: string;
  /** diagnostics (positions left out) of each AST round, by its index in file order */
  byRound: Map<number, string[]>;
}

/**
 * One compile of a text, for the converter. It runs in probe mode (hook events into `events`), which
 * also lifts the node cap (`graph` false leaves the graph out of the fingerprint: diagnostics only): a generated king-size blanket is legitimate text and its border rounds
 * lie past the cap.
 */
function analyse(text: string, events: HookEvent[] = [], graph = true): Analysis {
  const p = parse(text);
  const c = compile(p.ast, { hookProbe: events });
  const diags = [...p.diagnostics, ...c.diagnostics];
  const err = diags.some((d) => d.severity === 'error');
  const g = !graph ? '-' : err || !c.pattern ? 'none' : JSON.stringify(c.pattern.graph, (k, v) => (k === 'src' ? undefined : v));
  if (!err && c.pattern?.graph.shape && shapeWarning(c.pattern.graph, { stars: true, seam: true })) diags.push({ severity: 'warning', code: 'W_SHAPE', message: shapeWarning(c.pattern.graph, { stars: true, seam: true })!, line: 0, col: 0, endLine: 0, endCol: 0 });
  const ds = diags.map((d: Diagnostic) => `${d.severity} ${d.code} ${d.round ?? ''} ${d.piece ?? ''} ${d.message}`).sort();
  const rounds = allRounds(p.ast);
  const byRound = new Map<number, string[]>();
  for (const d of diags) {
    const i = rounds.findIndex((r) => r.span.line <= d.line && d.line <= r.span.endLine);
    const k = byRound.get(i) ?? [];
    k.push(`${d.severity} ${d.code} ${d.message}`);
    byRound.set(i, k);
  }
  for (const k of byRound.values()) k.sort();
  return { ast: p.ast, fp: `${g}\n${ds.join('\n')}`, byRound };
}

/** Where `notation: 2` goes: after the last header line before the first round (or replacing `notation: 1`). */
function withHeader(text: string, ast: PatternAst): string {
  const L = new Lines(text);
  const v1 = ast.headers.find((h) => h.key === 'notation');
  if (v1) {
    const line = text.slice(L.at(v1.span.line, 1), L.at(v1.span.line + 1, 1));
    const fixed = line.replace(/(notation\s*:\s*)1/i, '$12');
    return text.slice(0, L.at(v1.span.line, 1)) + fixed + text.slice(L.at(v1.span.line + 1, 1));
  }
  const firstRound = Math.min(
    ...ast.rounds.map((r) => r.span.line),
    ...(ast.project?.sections ?? []).map((s) => ('span' in s ? s.span.line : Infinity)),
    Infinity,
  );
  const before = ast.headers.filter((h) => h.span.line < firstRound);
  const lines = text.split('\n');
  let at: number;
  if (before.length) at = Math.max(...before.map((h) => h.span.line)); // insert after this line (1-based → index)
  else {
    at = 0;
    while (at < lines.length && /^\s*(#.*)?$/.test(lines[at]) && at + 1 < firstRound) at++;
  }
  lines.splice(at, 0, 'notation: 2');
  return lines.join('\n');
}

/** Label of a round for messages. */
const labelOf = (r: RoundAst) => (r.label.kind === 'foundation' ? 'Foundation' : `${r.label.word} ${r.label.from}${r.label.range && r.label.to !== r.label.from ? `-${r.label.to}` : ''}`);

/**
 * Convert a notation-1 text to notation 2 with an identical compiled graph (see the file comment).
 * Pure: never touches anything but its input.
 */
export function toNotation2(text: string, opts: Notation2Options = {}): Notation2Result {
  const head = parse(text).ast;
  if (head.version === 2) return { text, ok: true, already: true, changed: [], problems: [] };
  const events: HookEvent[] = [];
  const verify = opts.verify !== false;
  const before = analyse(text, events, verify);
  const ast = before.ast;
  const L = new Lines(text);
  const terms = ast.terms;
  // the first event of each round (a range label or a piece made several times compiles a round more than once)
  const byRound = new Map<RoundAst, HookEvent>();
  const seen = new Map<RoundAst, Set<string>>();
  const sig = (e: HookEvent) => `${e.kind}|${e.turned}|${e.jFirst}|${!!e.consumedJ}|${!!e.passedJ}|${!!e.asJoin}|${e.leg ?? ''}|${e.path.map((x) => `${x.span.line}:${x.span.col}`).join('/')}`;
  for (const e of events) {
    if (!byRound.has(e.round)) byRound.set(e.round, e);
    const s = seen.get(e.round) ?? new Set();
    s.add(sig(e));
    seen.set(e.round, s);
  }
  const edits: { from: number; to: number; insert: string }[] = [];
  const changed = new Set<string>();
  const problems: string[] = [];
  // rounds whose first use passes over (or skips) the join stitch: in notation 2 it waits at the end
  // of the round; whether it must be skipped there (`sk next st` before the join) is decided below
  const tails: RoundAst[] = [];
  for (const [r, ev] of byRound) {
    if ((seen.get(r)?.size ?? 0) > 1) { problems.push(`${labelOf(r)}: its repeats meet the join stitch differently`); continue; }
    let insert: string | undefined;
    try {
      if (ev.kind === 'same') {
        if (ev.turned && !ev.asJoin) insert = sameToNext(L, terms, ev);
        else if (!ev.turned && !ev.jFirst && !ev.asJoin) throw new Unsupported('"same st" where the round below was not joined into its first stitch');
      } else if (ev.kind === 'tch') {
        if (ev.turned || !ev.jFirst) throw new Unsupported('a counting chain at the start of a turned round stands on the stitch before the join in notation 1');
      } else if (!ev.turned) {
        if (!ev.jFirst) throw new Unsupported('the round below was joined into a stitch other than its first');
        const inner = ev.path[ev.path.length - 1];
        if (ev.consumedJ) {
          insert = new Rewriter(L, terms, ev).item(0);
          if (inner.kind === 'skip' || (inner.kind === 'stitch' && inner.target?.place.kind === 'between' && inner.target.place.n > 1)) tails.push(r);
        } else if (ev.passedJ) tails.push(r);
      }
    } catch (e) {
      if (!(e instanceof Unsupported)) throw e;
      problems.push(`${labelOf(r)}: ${e.message}`);
      continue;
    }
    if (insert === undefined) continue;
    const top = ev.path[0];
    let to = L.to(top.span);
    if (insert === '') to += (/^\s*[,;.]\s*/.exec(text.slice(to))?.[0].length ?? 0);
    edits.push({ from: L.from(top.span), to, insert });
    changed.add(labelOf(r));
  }
  if (problems.length) return { text, ok: false, changed: [], problems };
  const build = (withTail: Set<RoundAst>): string => {
    const all = edits.slice();
    for (const r of withTail) {
      const items = r.items.filter((x) => x.kind !== 'fasten');
      const last = items[items.length - 1];
      if (!last) continue;
      // the round's own skip word if it uses one (`sk` in a UK file, `miss` in a US one), else the terms'
      const word = /\b(sk|skip|miss)\b/i.exec(L.slice(r.span))?.[1] ?? skipWord(terms);
      const sk = `${word} next st`;
      // the closing join: `join`, or a slip stitch into the round's first stitch / top of the beginning chain
      const closing = last.kind === 'join' || (last.kind === 'stitch' && last.spec.kind === 'basic' && last.spec.type === 'slst' && !!last.target && (last.target.place.kind === 'first' || last.target.place.kind === 'topOf'));
      if (closing) {
        // a skip of stitches right before the join takes one more (`sk next st, sk next st` reads badly)
        const at = L.from(last.span);
        const m = /\b(sk|skip|miss)\s+(?:next\s+)?(?:(\d+)\s+)?(sts?|stitch(?:es)?)\s*[,;.]\s*$/i.exec(text.slice(Math.max(0, at - 40), at));
        if (m) {
          const from = at - m[0].length;
          all.push({ from, to: at, insert: `${m[1]} next ${Number(m[2] ?? 1) + 1} sts, ` });
        } else all.push({ from: at, to: at, insert: `${sk}, ` });
      }
      else all.push({ from: L.to(last.span), to: L.to(last.span), insert: `, ${sk}` });
    }
    let out = text;
    for (const e of all.sort((a, b) => b.from - a.from || b.to - a.to)) out = out.slice(0, e.from) + e.insert + out.slice(e.to);
    return withHeader(out, parse(out).ast);
  };
  let out = build(new Set());
  if (opts.verify !== false || tails.length) {
    let after = analyse(out, [], verify);
    if (after.fp !== before.fp && tails.length) {
      // the join stitch left at the end: skip it there in the rounds whose diagnostics now differ
      const mine = allRounds(ast);
      const need = new Set(tails.filter((r) => {
        const i = mine.indexOf(r);
        return (before.byRound.get(i) ?? []).join('\n') !== (after.byRound.get(i) ?? []).join('\n');
      }));
      if (need.size) {
        out = build(need);
        for (const r of need) changed.add(labelOf(r));
        if (opts.verify !== false) after = analyse(out);
      }
    }
    if (opts.verify !== false && after.fp !== before.fp) {
      return { text, ok: false, changed: [], problems: ['the rewritten pattern does not compile to the same stitches — convert it by hand'] };
    }
  }
  return { text: out, ok: true, changed: [...changed], problems: [] };
}

/**
 * For generators that write a notation-1 text line by line: the text in notation 2 (the header
 * added, the rounds that take the join stitch first reworded — the graph is the same, notation.md
 * 3.3) and a map from each line of the input to its line in the output. Falls back to the input
 * unchanged if it cannot be converted (it then stays a valid notation-1 file).
 */
export function generatedNotation2(text: string): { text: string; line: (s: string) => string } {
  const r = toNotation2(text, { verify: false });
  const a = text.split('\n'), b = r.text.split('\n');
  if (!r.ok || r.already || b.length !== a.length + 1) return { text: r.ok ? r.text : text, line: (s) => s };
  const h = b.findIndex((l, i) => l !== a[i]);
  const at = new Map<string, number>();
  a.forEach((l, i) => { if (!at.has(l)) at.set(l, i); });
  return { text: r.text, line: (s) => { const i = at.get(s); return i === undefined ? s : b[i < h ? i : i + 1]; } };
}
