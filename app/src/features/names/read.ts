/** The written pattern taken apart for the page (app/PatternToRead.tsx): the arm in small steps, a letter each, stands before the last round. */
import { readText, type ReadStep, type ReadText } from '@/app/PatternToRead';

const step = (s: ReadStep): ReadStep => {
  if (s.kind !== 'note') return s;
  const m = /^ {2}([^:]+): (.*)$/.exec(s.text);
  return m ? { kind: 'round', label: m[1], text: m[2] } : /^(First|Second) arm$/.test(s.text) ? { kind: 'line', text: s.text } : s;
};
export function readNamed(text: string): ReadText {
  const r = readText(text);
  return { ...r, parts: r.parts.map((p) => ({ ...p, steps: p.steps.map(step) })) };
}
