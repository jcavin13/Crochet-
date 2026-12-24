/**
 * Patterns in several sizes: "Sizes: S (M, L)" and then "Ch 60 (66, 72)". One size is read; which one
 * is asked. Works on the sorted words before anything else reads them.
 */
import type { CleanLine } from './clean';
import type { Sorted } from './lines';
import type { Answers, Question } from './types';
import { isP, type Tok } from './words';

/** `12 (14, 16)` at word `i`: the numbers and how many words they take. */
function numbersAt(t: Tok[], i: number): { all: Tok[]; len: number } | undefined {
  if (t[i]?.k !== 'num' || !(isP(t[i + 1], '(') || isP(t[i + 1], '['))) return undefined;
  const all = [t[i]];
  let k = i + 2;
  for (;;) {
    if (t[k]?.k !== 'num') return undefined;
    all.push(t[k]); k++;
    if (isP(t[k], ',') || isP(t[k], ';') || isP(t[k], '/') || isP(t[k], '-')) { k++; continue; }
    if (isP(t[k], ')') || isP(t[k], ']')) return { all, len: k + 1 - i };
    return undefined;
  }
}

export function takeSize(s: Sorted, lines: CleanLine[], answers: Answers): Question | undefined {
  // names: "Sizes: S (M, L)", "Size: child (adult)", "Sizes S, M, L"
  let names: string[] | undefined;
  let line = 0;
  for (const l of lines) {
    const m = /^\W*(?:finished\s+)?sizes?\b\s*(?:available|given|are|in pattern)?\s*[:–-]?\s*(.+)$/i.exec(l.text);
    if (!m) continue;
    const b = /^([^()[\]]{1,24}?)\s*[([]([^)\]]+)[)\]]/.exec(m[1]);
    const list = b ? [b[1], ...b[2].split(/[,;/|]/)] : m[1].split(/[,/|]/);
    const clean = list.map((x) => x.replace(/[.:]+$/, '').trim()).filter(Boolean);
    if (clean.length > 1 && clean.length <= 9 && clean.every((x) => x.length <= 28)) { names = clean; line = l.line; break; }
  }
  // how the numbers stand in the rounds
  const seen = new Map<number, number>();
  let first = 0;
  const each = (f: (t: Tok[], set: (t: Tok[]) => void) => void) => { for (const p of s.parts) for (const b of p.blocks) if (b.t !== 'note') f(b.toks, (t) => { b.toks = t; }); };
  each((t) => { for (let i = 0; i < t.length; i++) { const n = numbersAt(t, i); if (n && t[i - 1]?.v !== 'x') { seen.set(n.all.length, (seen.get(n.all.length) ?? 0) + 1); first ||= t[i].line; } } });
  let count = names?.length;
  if (count === undefined || !seen.get(count)) {
    const best = [...seen].sort((a, b) => b[1] - a[1])[0];
    // without a word about sizes it takes more than one such place, and more than one other number
    if (best && best[0] >= 3 && best[1] >= 2) { if (names && names.length !== best[0]) names = undefined; count = best[0]; } else if (!names) return undefined;
  }
  if (!count) return undefined;
  const labelled = s.parts.some((p) => p.blocks.some((b) => b.t === 'round' && b.label.paren.length > 0 && b.label.paren.filter((x) => x.k === 'num').length === count! - 1 && b.label.paren.every((x) => x.k === 'num' || x.k === 'p')));
  if (!seen.get(count) && !labelled) return undefined;
  const given = answers.size !== undefined ? parseInt(answers.size, 10) : NaN;
  const at = given >= 0 && given < count ? given : 0;
  each((t, set) => {
    const out: Tok[] = [];
    for (let i = 0; i < t.length; i++) {
      const n = numbersAt(t, i);
      if (n && n.all.length === count) { out.push({ ...n.all[at], tight: t[i].tight }); i += n.len - 1; } else out.push(t[i]);
    }
    set(out);
  });
  // "Rnds 5-12 (14, 16):"
  for (const p of s.parts) for (const b of p.blocks) if (b.t === 'round') {
    const n = b.label.paren.filter((x) => x.k === 'num');
    if (n.length === count - 1 && b.label.paren.every((x) => x.k === 'num' || x.k === 'p') && n.every((x) => x.n! > b.label.to)) { if (at > 0) b.label.to = n[at - 1].n!; b.label.paren = []; }
  }
  const options = Array.from({ length: count }, (_, i) => ({ id: String(i), label: names?.[i] ?? `The ${['first', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh', 'eighth', 'ninth'][i]} size` }));
  return {
    id: 'size', kind: 'size', at: { line: line || first || 1, start: 0, end: 0 }, quote: '', ask: 'Which size shall be read?', options, taken: String(at),
    why: answers.size !== undefined ? 'your answer' : 'the first size is taken for now', answered: answers.size !== undefined,
  };
}
