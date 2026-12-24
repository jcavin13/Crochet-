/**
 * A pattern text written out again in US or UK terms, with all its notes. The printer knows only the pattern (the AST), not its `#` comments;
 * here every comment goes back where it was, word for word:
 *
 *  - a comment line before the round (or header, piece, seam …) it stood before, after the last one if it stood there;
 *  - a comment at the end of a line at the end of that line;
 *  - a comment inside a round that is written over several lines between the same two steps: the round is broken there again.
 *
 * Empty lines round a comment stay. A text without comments comes out exactly as the printer writes it.
 */
import type { Terms } from '../graph/types';
import type { PatternAst } from './ast';
import { stripComment } from './lexer';
import { parse } from './parser';
import { partsOf, print, roundPieces, type Part } from './printer';

export interface RewriteOptions {
  terms: Terms;
  /** the pattern read from `text`, where the caller has it already or has changed something in it */
  ast?: PatternAst;
  /** for texts the app writes itself: what to do with the words of a comment (its stitch names in the other terms). Default: nothing. */
  words?: (comment: string) => string;
}

interface Note { line: number; /** a line of its own */ own: boolean; /** as written, with the space before the `#` */ text: string }

export function rewrite(text: string, { terms, ast = parse(text).ast, words = (c) => c }: RewriteOptions): string {
  const canonical = print(ast, { terms }), lines = text.split(/\r\n|\r|\n/), notes: Note[] = [];
  lines.forEach((raw, k) => {
    const code = stripComment(raw);
    if (code.length < raw.length) notes.push({ line: k + 1, own: code.trim() === '', text: raw.slice(code.trimEnd().length) });
  });
  if (!notes.length) return canonical;
  for (const n of notes) { const at = n.text.indexOf('#'); n.text = n.text.slice(0, at) + words(n.text.slice(at)); }
  // a round broken at its notes has to read as it did; if it ever does not, its notes go on lines of their own before it
  const out = weave(ast, terms, lines, notes, true), read = (t: string) => print(parse(t).ast, { terms });
  return read(out) === read(canonical) ? out : weave(ast, terms, lines, notes, false);
}

function weave(ast: PatternAst, terms: Terms, lines: readonly string[], notes: readonly Note[], inside: boolean): string {
  const { heads, body } = partsOf(ast, terms), start = Math.min(...body.map((p) => p.from ?? Infinity)), out: string[] = [];
  const blank = (line: number) => (lines[line - 1] ?? '').trim() === '', gapBefore = () => { if (out.length && out[out.length - 1] !== '') out.push(''); };
  // (a header written after the rounds is printed at the top: what stands round it there belongs to the rounds)
  const inOrder: Part[] = []; for (const p of [...heads.filter((h) => h.from !== undefined && h.from < start), ...body]) if (p.from !== undefined && p.from > (inOrder[inOrder.length - 1]?.from ?? 0)) inOrder.push(p);
  const of = (n: Note) => [...heads, ...body].find((p) => p.from !== undefined && n.line >= p.from && n.line <= p.to!);
  const own = new Map<Part, Note[]>(), before = new Map<Part | 'end', Note[]>();
  for (const n of notes) {
    const p = of(n);
    if (p) own.set(p, [...(own.get(p) ?? []), n]);
    else { const next = inOrder.find((q) => q.from! > n.line) ?? 'end'; before.set(next, [...(before.get(next) ?? []), n.own ? n : { ...n, own: true, text: n.text.trimStart() }]); }
  }
  /** Notes on lines of their own, with the empty lines there were between, before and after them. */
  const block = (group: readonly Note[], gap: boolean) => {
    const first = group[0].line, last = group[group.length - 1].line, above = first > 1 && blank(first - 1), below = last < lines.length && blank(last + 1) && lines.slice(last).some((l) => l.trim());
    if (above || (gap && !below)) gapBefore();
    group.forEach((n, k) => { if (k && blank(n.line - 1)) gapBefore(); out.push(n.text); });
    if (below) out.push('');
  };
  // what stands above everything stays above everything, whatever line the printer puts first
  const top = inOrder.length ? before.get(inOrder[0]) : undefined;
  if (top) { block(top, false); before.delete(inOrder[0]); }
  const put = (p: Part, gap: boolean) => {
    const group = before.get(p);
    if (group) block(group, gap); else if (gap) gapBefore();
    out.push(...withNotes(p, terms, own.get(p) ?? [], inside));
  };
  for (const h of heads) put(h, false);
  body.forEach((p, k) => put(p, k === 0 ? heads.length > 0 : !!p.gap));
  if (!body.length && heads.length) out.push('');
  const rest = before.get('end');
  if (rest) block(rest, false);
  return out.join('\n').replace(/\n+$/, '') + (body.length || rest ? '\n' : '\n\n');
}

/** A line of the pattern with the comments that stood on it, and those between its steps. */
function withNotes(p: Part, terms: Terms, notes: readonly Note[], inside: boolean): string[] {
  if (!notes.length) return [p.text];
  const r = p.round, last = r ? r.span.endLine : p.to!, alone = (n: Note) => (n.own ? n.text : n.text.trimStart());
  const [main, fasten] = r?.fastenAfter ? [p.text.slice(0, p.text.lastIndexOf('\n')), p.text.slice(p.text.lastIndexOf('\n') + 1)] : [p.text, undefined];
  const within = notes.filter((n) => n.line < last), tail = notes.find((n) => n.line === last)?.text ?? '';
  const later = notes.filter((n) => n.line > last), foot = fasten === undefined ? [] : [...later.filter((n) => n.line < r!.fastenAfter!.line).map(alone), fasten + (later.find((n) => n.line === r!.fastenAfter!.line)?.text ?? '')];
  if (!within.length) return [main + tail, ...foot];
  if (!r || !inside) return [...within.map(alone), main + tail, ...foot];
  const { label, steps, count } = roundPieces(r, terms), cuts = new Map<number, Note[]>();
  for (const n of within) { const k = r.items.filter((i) => i.span.line <= n.line).length; cuts.set(k, [...(cuts.get(k) ?? []), n]); }
  const out: string[] = []; let line = label;
  const cut = (k: number) => {
    const here = cuts.get(k); if (!here) return false;
    const [a, ...more] = here, on = !a.own;
    out.push(line + (on ? a.text : ''), ...(on ? more : here).map(alone)); line = ' '; return true;
  };
  cut(0);
  steps.forEach((s, k) => { line += ` ${s}${k < steps.length - 1 ? ',' : '.'}`; cut(k + 1); });
  if (count) line += ` ${count}`;
  if (line.trim() || tail) out.push(line.trim() ? line + tail : tail.trimStart());
  return [...out, ...foot];
}
