/** The pattern to read and to work from: every part under its name, its notes and its rounds. The same on the page and on paper. */
import { useMemo } from 'react';
import type { Yarn } from '@/core/maths';

export interface Step { kind: 'note' | 'round'; text: string; label?: string; colour?: string }
export interface Part { name: string; make: string[]; steps: Step[] }
/** The written text taken apart: only what this page writes. */
export function readMaths(text: string): Part[] {
  const lines = text.split('\n'), parts: Part[] = [];
  for (const l of lines.slice(lines.findIndex((v) => v.trim() === '') + 1)) {
    const piece = /^piece (.+):$/.exec(l), make = /^make (.+): (.+)\.$/.exec(l), round = /^(Foundation|(?:Rnds?|Rows?) [\d-]+)(?: \(([A-F])\))?: (.*)$/.exec(l), note = /^# (.*)$/.exec(l);
    if (piece) parts.push({ name: piece[1], make: [], steps: [] });
    else if (make) parts.find((p) => p.name === make[2])?.make.push(make[1]);
    else if (round || note) { if (!parts.length) parts.push({ name: '', make: [], steps: [] }); parts[parts.length - 1].steps.push(round ? { kind: 'round', label: round[1] === 'Foundation' ? 'Start' : round[1], text: round[3], ...(round[2] ? { colour: round[2] } : {}) } : { kind: 'note', text: note![1] }); }
  }
  return parts;
}
const WORDS: [RegExp, string, (uk: boolean) => string][] = [
  [/\bmr\b/, 'mr', () => 'magic ring: a loop you can pull shut'], [/\bsc\b/, 'sc', () => 'single crochet'], [/\bhdc\b/, 'hdc', () => 'half double crochet'],
  [/\binc\b/, 'inc', (uk) => `increase: 2 ${uk ? 'dc' : 'sc'} in the same stitch`], [/\bdec\b/, 'dec', (uk) => `decrease: 2 ${uk ? 'dc' : 'sc'} worked together`], [/2tog \(/, '2tog (…, …)', () => 'one stitch with a leg in each of the two places: it joins them'],
  [/other side of/, 'other side', () => 'the empty side of the chain, that no stitch is worked into yet'], [/corresponding/, 'corresponding', () => 'the stitch that lies opposite: from one to the next you go backwards'], [/\bsk\b|\bmiss\b/, 'sk', () => 'skip'], [/\*/, '*…* x6', () => 'work what stands between the stars 6 times'], [/\(\d+\)/, '(18)', () => 'the stitches in the round when it is done'],
];
export function shortWords(text: string): [string, string][] {
  const uk = /^terms: UK$/m.test(text), body = text.split('\n').filter((l) => /^(Foundation|Rnds?|Rows?)\b/.test(l)).join(' ');
  return WORDS.filter(([r, a]) => r.test(body) && !(uk && a === 'sc')).map(([, a, b]) => (uk && a === 'sk' ? ['miss', 'leave out'] : [a, b(uk)])).concat(uk && /\bdc\b/.test(body) ? [['dc', 'double crochet']] : []) as [string, string][];
}
export function ReadMaths({ text, yarns }: { text: string; yarns: readonly Yarn[] }) {
  const parts = useMemo(() => readMaths(text), [text]), words = useMemo(() => shortWords(text), [text]);
  const ink = (k: string) => { const c = yarns.find((y) => y.key === k); return c && <span className="an-ink"><i style={{ background: c.hex }} aria-hidden="true" /> {c.name}</span>; };
  // "change to B" says a colour by its name as well
  const say = (t: string) => t.replace(/change to ([A-F])\b/g, (m, k: string) => { const c = yarns.find((y) => y.key === k); return c ? `change to ${c.name}` : m; });
  return (
    <div className="an-read">
      <dl className="an-read__words" aria-label="Short words">{words.map(([a, b]) => <div key={a}><dt>{a}</dt><dd>{b}</dd></div>)}</dl>
      <div className="an-read__parts ms-parts" data-one={parts.length === 1 || undefined}>{parts.map((p, i) => (
        <section key={p.name || i} className="an-read__part" aria-label={p.name || 'The piece'}>
          {p.name && <h3>{p.name}{p.make.length > 1 && <span className="an-read__make">make {p.make.length}</span>}</h3>}
          {p.steps.map((s, k) => (s.kind === 'round' ? <p key={k} className="an-read__rnd"><b>{s.label}</b>{s.colour && <> {ink(s.colour)}</>}: <span>{say(s.text)}</span></p> : <p key={k} className="an-read__note">{s.text}</p>))}
        </section>))}</div>
    </div>
  );
}
