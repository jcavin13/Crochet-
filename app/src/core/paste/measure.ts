/**
 * How well is a pasted text read? Used by the tests and by docs/audit/2026-12-24-paste.
 *
 *   right   the same stitches as the strict text it means (questions may still be open: the reading
 *           taken for now is the right one)
 *   asked   not the same, but an open question has an answer that gives it
 *   said    not the same, and the reader says where: a line not understood, a count that disagrees
 *   wrong   not the same, and nothing on the page says so — the number that has to be zero
 */
import { compilePattern } from '../notation';
import type { Graph } from '../graph/types';
import { readPattern } from './read';
import { samePattern, signature } from './same';
import type { Answers, PasteResult } from './types';

export type Outcome = 'right' | 'asked' | 'said' | 'wrong';
export interface Measured { outcome: Outcome; result: PasteResult; questions: number; answers?: Answers; first?: string }

const graphOf = (text: string): Graph | undefined => compilePattern(text).pattern?.graph;

export function measure(pasted: string, means: string, opts: { rows?: number; colours?: boolean } = {}): Measured {
  const want = graphOf(means);
  if (!want) throw new Error('the strict text of the test does not compile');
  const same = (r: PasteResult): boolean => { const g = r.ok ? graphOf(r.text) : undefined; return !!g && (opts.colours === false ? signature(g) === signature(want) : samePattern(g, want)); };
  const base: Answers = {};
  let r = readPattern(pasted);
  if (opts.rows !== undefined) for (let k = 0; k < 3; k++) { let more = false; for (const q of r.questions) if (q.kind === 'rows' && base[q.id] === undefined) { base[q.id] = String(opts.rows); more = true; } if (!more) break; r = readPattern(pasted, { answers: base }); }
  const open = r.questions.filter((q) => !q.answered);
  if (same(r)) return { outcome: 'right', result: r, questions: open.length };
  // does an answer give it?
  const seen = new Set<string>();
  const queue: Answers[] = [base];
  let runs = 0;
  while (queue.length && runs < 60) {
    const a = queue.shift()!;
    const key = JSON.stringify(Object.entries(a).sort());
    if (seen.has(key)) continue;
    seen.add(key); runs++;
    const x = readPattern(pasted, { answers: a });
    if (same(x)) return { outcome: 'asked', result: r, questions: open.length, answers: a };
    for (const q of x.questions) if (!q.answered && q.kind !== 'rows') for (const o of q.options) if (o.id !== q.taken) queue.push({ ...a, [q.id]: o.id });
  }
  const told = r.lines.some((l) => l.status === 'not understood' || l.status === 'waiting') || r.remarks.some((x) => x.kind === 'count' || /missing in the text|not understood/.test(x.text));
  return { outcome: told ? 'said' : 'wrong', result: r, questions: open.length };
}

/** Where two texts part: the first round whose stitches differ, as each of them writes it. */
export function parting(a: string, b: string): string {
  const x = compilePattern(a).pattern, y = compilePattern(b).pattern;
  if (!x || !y) return 'one of them does not compile';
  const A = signature(x.graph, { colours: true }).split(' '), B = signature(y.graph, { colours: true }).split(' ');
  let i = 0; while (i < A.length && i < B.length && A[i] === B[i]) i++;
  const label = (g: Graph, t: string, k: number) => { const n = g.nodes[Math.min(k, g.nodes.length - 1)]; const r = g.rounds[n?.round ?? 0]; return `${r.label}: ${t.split('\n')[(r.src?.line ?? 1) - 1]?.trim()}`; };
  const pre = A.slice(0, i).filter((s) => s === '|').length;
  return `stitch ${i - pre} (${A[i]} / ${B[i]})\n        ${label(x.graph, a, i - pre)}\n        ${label(y.graph, b, i - pre)}`;
}
