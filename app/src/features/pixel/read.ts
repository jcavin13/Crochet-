/** The written pattern of a picture, taken apart to be read: rows or rounds, with what is said of a row standing right before it. */
import { readText, type ReadStep, type ReadText } from '@/app/PatternToRead';

/** "Rows 9-11 (odd): …": two kinds of row that take turns. The shared reader knows "Rows 9-11: …" alone. */
const TURNS = /^((?:Rows?|Rnds?) [\d-]+ \((?:odd|even)\)): (.*)$/;
const counted = (text: string) => { const m = /^(.*[^\s]) (\([^()]*\))$/.exec(text); return m ? { text: m[1], count: m[2] } : { text }; };

export function readPixel(text: string): ReadText {
  const r = readText(text), first = r.parts[0];
  if (!first) return r;
  const head = text.split(/\n\s*\n/)[0], rows = /^(?:Foundation|Rows? )/m.test(text), notes = /^notes: (.*)$/m.exec(head)?.[1];
  const steps: ReadStep[] = [];
  // what is said of the first row ("Row 1 tiles: …") belongs to it, not to the whole
  const own = r.before.filter((t) => /^(?:Row|Rnd) 1\b/.test(t));
  for (const s of [...own.map((t): ReadStep => ({ kind: 'note', text: t })), ...first.steps]) {
    const turns = s.kind === 'line' && TURNS.exec(s.text), last = steps[steps.length - 1];
    if (turns) steps.push({ kind: 'round', label: turns[1], ...counted(turns[2]) });
    // a row that goes on in the next line
    else if (s.kind === 'line' && /^\s/.test(s.text) && last?.kind === 'round') steps[steps.length - 1] = { ...last, ...counted(`${last.text}${last.count ? ` ${last.count}` : ''} ${s.text.trim()}`) };
    else steps.push(s);
  }
  return { ...r, before: [...(notes ? [notes] : []), ...r.before.filter((t) => !own.includes(t))], parts: [{ ...first, name: rows ? 'The rows' : 'The rounds', steps }, ...r.parts.slice(1)] };
}
