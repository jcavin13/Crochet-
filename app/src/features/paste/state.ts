// What the page keeps between visits (on this device only): the pasted words and the answers.
import type { Answers, PasteResult } from '@/core/paste';

export const STATE_KEY = 'paste:work';
export interface PasteState { text: string; answers: Answers; /** the pattern these words came with, when they were opened from one */ from?: string }
export const EMPTY: PasteState = { text: '', answers: {} };
/** Longest text the page reads: a long book of patterns is not one pattern. */
export const MAX_CHARS = 60_000;

export function cleanState(x: unknown): PasteState {
  if (!x || typeof x !== 'object') return EMPTY;
  const s = x as Partial<PasteState>;
  const answers: Answers = {};
  if (s.answers && typeof s.answers === 'object') for (const [k, v] of Object.entries(s.answers)) if (typeof v === 'string') answers[k] = v;
  return { text: typeof s.text === 'string' ? s.text.slice(0, MAX_CHARS) : '', answers, ...(typeof s.from === 'string' ? { from: s.from } : {}) };
}

/** Answers point at places in the text; when the words change, only those about the whole pattern stay. */
export function keepAnswers(a: Answers): Answers {
  return Object.fromEntries(Object.entries(a).filter(([k]) => k === 'terms' || k === 'size' || /^(?:chain|skipped|stitch):/.test(k)));
}

export const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/** "11 of 12 rounds read, 2 questions" */
export function summary(r: PasteResult): { read: string; open: number } {
  const rows = /^Rows? /m.test(r.text), rounds = /^Rnds? /m.test(r.text);
  const what = rows && !rounds ? ['row', 'rows'] : rows && rounds ? ['line of instructions', 'rounds and rows'] : ['round', 'rounds'];
  return { read: r.total === 0 ? 'No rounds found yet' : r.read === r.total ? (r.total === 1 ? `The one ${what[0]} is read` : r.total === 2 ? `Both ${what[1]} read` : `All ${r.total} ${what[1]} read`) : `${r.read} of ${r.total} ${what[1]} read`, open: r.questions.filter((q) => !q.answered).length };
}

/**
 * How far the pattern itself confirms the reading. `none`: it gives no number at all, so nothing does; `some`: a few
 * rounds rest on the reading alone; `all`: every round has its number.
 */
export function checked(r: PasteResult): { kind: 'none' | 'some' | 'all'; lead: string; text: string } | undefined {
  const { yes, no, open } = r.checks, n = yes + no + open;
  if (!n) return undefined;
  const rows = /^Rows? /m.test(r.text), rounds = /^Rnds? /m.test(r.text);
  const [one, many] = rows && !rounds ? ['row', 'rows'] : rows ? ['line', 'lines'] : ['round', 'rounds'];
  const other = no ? ` In ${plural(no, one, many)} the pattern gives another number than its stitches make; that is marked below. A slip in the pattern or in the reading: look there first.` : '';
  if (yes + no === 0) return { kind: 'none', lead: 'This pattern gives no stitch counts.', text: `So nothing confirms the reading: the numbers below are what the app makes of the words. Compare ${n === 1 ? `the ${one}` : `each ${one}`} with the paper before you start.` };
  if (open > 0) return { kind: 'some', lead: `${open === 1 ? `1 ${one} has` : `${open} ${many} have`} no number to check against.`, text: `Compare ${open === 1 ? 'it' : 'those'} with the paper. The ones with a tick have the same number in the pattern.${other}` };
  return { kind: 'all', lead: no ? '' : n === 1 ? `The pattern gives the same number.` : `The pattern gives the same number for ${n === 2 ? 'both' : `all ${n}`} ${many}.`, text: other.trim() };
}

/** Two readings, one taken without a question: `sure` by a number of the pattern, or for the reason given. */
export function settled(r: PasteResult): { by: 'number' | 'reason'; ask: string; taken: string; why?: string; lines: number[] }[] {
  const out = new Map<string, { by: 'number' | 'reason'; ask: string; taken: string; why?: string; lines: number[] }>();
  for (const m of r.remarks) {
    const x = m.kind === 'settled' && !/^Read as (?:US|UK)/.test(m.text) ? /^(.*?\?) (.*)$/.exec(m.text) : null;
    if (!x) continue;
    const number = / The numbers in the pattern fit only this way\.$/;
    const by = number.test(x[2]) ? 'number' : 'reason';
    let taken = x[2].replace(number, ''), why: string | undefined;
    if (by === 'reason') { const y = /^(.*?\.) ([A-Z].*)$/.exec(taken); if (y) { taken = y[1]; why = y[2]; } }
    // the same thing in many rounds is said once
    if (/^What is repeated here/.test(x[1])) {
      const whole = /^\(.*\), /.test(taken);
      taken = whole ? 'The whole list, not only its last stitch.' : 'Only the last stitch; what stands before it is worked once.';
      if (why) why = whole ? (/ like the /.test(why) ? 'It comes out even and goes on as the rounds before did.' : 'It comes out even.') : 'The whole list would not come out even, or not go on as the rows before did.';
    }
    const key = `${by}|${x[1]}|${taken}|${why ?? ''}`;
    const e = out.get(key);
    if (e) e.lines.push(m.line); else out.set(key, { by, ask: x[1], taken, ...(why ? { why } : {}), lines: [m.line] });
  }
  return [...out.values()];
}

/** One line of the new text, taken apart for showing. */
export interface ReadLine { n: number; kind: 'round' | 'part' | 'make' | 'note' | 'head' | 'end'; label: string; text: string; count: string }

export function readLines(text: string): Map<number, ReadLine> {
  const out = new Map<number, ReadLine>();
  const yarn = new Map([...(/^colors: (.*)$/m.exec(text)?.[1] ?? '').matchAll(/([A-Z][A-Z0-9]*) ([^;#]*?)\s*(?:#[0-9a-f]+)?(?:;|$)/gi)].map((m) => [m[1], m[2].trim() || `colour ${m[1]}`]));
  text.split('\n').forEach((l, i) => {
    const n = i + 1;
    let m: RegExpExecArray | null;
    if ((m = /^((?:Rnds?|Rows?) [\d-]+(?: \((?:even|odd)\))?|Foundation)(?: \(([A-Z][A-Z0-9]*)\))?: (.*)$/.exec(l))) {
      let body = m[3], count = '';
      const fo = / Fasten off\.$/.test(body);
      if (fo) body = body.replace(/ Fasten off\.$/, '');
      const c = /\. \(([^()]*)\)$/.exec(body);
      if (c) { count = c[1]; body = body.slice(0, c.index); }
      out.set(n, { n, kind: 'round', label: `${m[1]}${m[2] ? ` in ${yarn.get(m[2]) ?? `colour ${m[2]}`}` : ''}`, text: `${body.replace(/\.$/, '')}.${fo ? ' Fasten off.' : ''}`, count });
    } else if ((m = /^piece (.+):$/.exec(l))) out.set(n, { n, kind: 'part', label: '', text: m[1], count: '' });
    else if ((m = /^make (?:(\d+) )?(.+): .+\.$/.exec(l))) out.set(n, { n, kind: 'make', label: '', text: m[1] ? `make ${m[1]}` : '', count: '' });
    else if ((m = /^# ?(.*)$/.exec(l))) out.set(n, { n, kind: 'note', label: '', text: m[1], count: '' });
    else if (/^Fasten off\.$/.test(l)) out.set(n, { n, kind: 'end', label: '', text: l, count: '' });
    else if ((m = /^(\w+): (.*)$/.exec(l))) out.set(n, { n, kind: 'head', label: m[1], text: m[2], count: '' });
  });
  return out;
}

/** "12" → "12 stitches"; "12 dc, 12 ch-1 sps" stays. */
export const countWords = (c: string) => (/^\d+$/.test(c) ? plural(parseInt(c, 10), 'stitch', 'stitches') : c.replace(/\bsps\b/g, 'spaces').replace(/\bsp\b/g, 'space'));

/** Lines of the original that became the same lines of the reading stand together. */
export interface Row { lines: PasteResult['lines']; to: number[]; status: PasteResult['lines'][number]['status']; why?: string; questions: string[] }
export function ledger(r: PasteResult): Row[] {
  const out: Row[] = [];
  let gap = false;
  for (const l of r.lines) {
    if (l.status === 'blank') { gap = true; continue; }
    const p = out[out.length - 1];
    // (a round that runs on in the next line, whatever else stands in the first)
    const same = p && p.status === l.status && l.to.some((t) => p.to.includes(t)) && !gap;
    // what was left out, line after line for the same reason, is one row
    const quiet = p && p.status === 'left out' && l.status === 'left out' && !gap && (p.why === l.why || !p.why);
    if (same || quiet) { p.lines.push(l); p.to = [...new Set([...p.to, ...l.to])].sort((a, b) => a - b); p.questions.push(...l.questions); if (l.why && !p.why) p.why = l.why; } else out.push({ lines: [l], to: l.to, status: l.status, ...(l.why ? { why: l.why } : {}), questions: [...l.questions] });
    gap = false;
  }
  return out;
}

/** The rounds that lines of the original became: "Rnd 4", "Rnds 4, 6 and 9"; a line that became none is named by its number. */
export function placeWords(r: PasteResult, ns: number[]): string {
  const out = readLines(r.text), names: string[] = [];
  for (const n of [...new Set(ns)].sort((a, b) => a - b)) {
    const to = r.lines.find((l) => l.line === n)?.to ?? [];
    const x = to.map((t) => out.get(t)).find((l) => l?.kind === 'round');
    const w = x ? x.label.replace(/ in .*$/, '') : `line ${n}`;
    if (!names.includes(w)) names.push(w);
  }
  if (names.length > 4) return `${names[0]} and ${names.length - 1} more`;
  return names.length < 2 ? names[0] ?? '' : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
}
