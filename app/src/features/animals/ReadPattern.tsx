/**
 * The pattern to read and to work from, on the page and on paper: every part under its name with how many to make, its rounds, then the
 * sewing up, step by step. The words stand first; the exact places, as the app reads them, small below.
 */
import { Fragment, useMemo } from 'react';
import type { ReadStep, ReadText } from '@/app/PatternToRead';

export interface Step { kind: 'note' | 'round' | 'place'; text: string; label?: string; colour?: string }
export interface Part { name: string; make: number; steps: Step[] }
export interface Read { before: string[]; parts: Part[]; sewing: Step[] }

/** The written text taken apart. Only for texts of the animal designer: every line is one of the kinds it writes. */
export function readPattern(text: string): Read {
  const lines = text.split('\n'), first = lines.findIndex((l) => l.trim() === ''), out: Read = { before: [], parts: [], sewing: [] }, count = new Map<string, number>();
  let at: 'before' | 'part' | 'sewing' = 'before';
  for (const l of lines.slice(first + 1)) {
    const piece = /^piece (.+):$/.exec(l), make = /^make (.+): (.+)\.$/.exec(l), round = /^(Rnds? [\d-]+)(?: \(([A-Z])\))?: (.*)$/.exec(l), note = /^# (.*)$/.exec(l);
    if (piece) { at = 'part'; out.parts.push({ name: piece[1], make: 0, steps: [] }); }
    else if (make) { at = 'sewing'; count.set(make[2], (count.get(make[2]) ?? 0) + 1); }
    else if (round) out.parts[out.parts.length - 1].steps.push({ kind: 'round', label: round[1], text: round[3], ...(round[2] ? { colour: round[2] } : {}) });
    else if (note) { if (at === 'before') out.before.push(note[1]); else if (at === 'part') out.parts[out.parts.length - 1].steps.push({ kind: 'note', text: note[1] }); else out.sewing.push({ kind: 'note', text: note[1] }); }
    else if (l.trim()) out.sewing.push({ kind: 'place', text: l });
  }
  for (const p of out.parts) p.make = count.get(p.name) ?? 1;
  return out;
}

/** The same for the shared page of the designers (app/PatternToRead.tsx): a note after the last round of a part stays with that part. */
export function readParts(text: string): ReadText {
  const { before, parts } = readPattern(text);
  return { before, after: [], parts: parts.map((p) => ({ name: p.name, make: p.make, lead: [], steps: p.steps.map((s): ReadStep => {
    if (s.kind !== 'round') return { kind: 'note', text: s.text };
    const count = /^(.*\S) (\([^()]*\))$/.exec(s.text);
    return { kind: 'round', label: s.label, text: count ? count[1] : s.text, ...(count ? { count: count[2] } : {}), ...(s.colour ? { thread: s.colour } : {}) };
  }) })) };
}

/** The short words of these patterns, those that occur in this one. */
export function shortWords(text: string): [string, string][] {
  const uk = /^terms: UK$/m.test(text), rounds = text.split('\n').filter((l) => /^Rnds? /.test(l)).join(' '), st = uk ? 'dc' : 'sc', name = uk ? 'double crochet' : 'single crochet';
  const all: [string, string, RegExp][] = [
    ['mr', 'magic ring: a loop you can pull shut', /\bmr\b/], [st, name, new RegExp(`\\b${st}\\b`)], ['inc', `increase: 2 ${st} in the same stitch`, /\binc\b/], ['dec', `decrease: 2 ${st} worked together`, /\bdec\b/],
    ['bobble', `5 ${uk ? 'tr' : 'dc'} closed together in one stitch`, /\bbobble\b/], ['*…* x6', 'work what stands between the stars 6 times', /\*/], ['(18)', 'the stitches in the round when it is done', /\(\d+\)/],
  ];
  return all.filter(([, , r]) => r.test(rounds)).map(([a, b]) => [a, b]);
}

export function ReadPattern({ text, inks }: { text: string; inks: ReadonlyMap<string, { name: string; hex: string }> }) {
  const r = useMemo(() => readPattern(text), [text]), words = useMemo(() => shortWords(text), [text]);
  const ink = (k: string) => { const c = inks.get(k); return c && <span className="an-ink"><i style={{ background: c.hex }} aria-hidden="true" /> {c.name}</span>; };
  return (
    <div className="an-read">
      {r.before.map((t) => <p key={t}>{t}</p>)}
      <dl className="an-read__words" aria-label="Short words">{words.map(([a, b]) => <div key={a}><dt>{a}</dt><dd>{b}</dd></div>)}</dl>
      <div className="an-read__parts">{r.parts.map((p) => (
        <section key={p.name} className="an-read__part" aria-label={p.name}>
          <h3>{p.name}{p.make > 1 && <span className="an-read__make">make {p.make}</span>}</h3>
          {p.steps.map((s, k) => (s.kind === 'round'
            ? <p key={k} className="an-read__rnd"><b>{s.label}</b>{s.colour && <> {ink(s.colour)}</>}: <span>{s.text}</span></p>
            : <p key={k} className="an-read__note">{s.text}</p>))}
        </section>
      ))}</div>
      <Sewing steps={r.sewing} />
    </div>
  );
}
/** The sewing up, step by step. */
export const Sewing = ({ steps }: { steps: readonly Step[] }) => (
  <section className="an-read__part an-read__sew" aria-label="Sewing up">
    <h3>Sewing up</h3>
    {steps.map((s, k) => <Fragment key={k}>{s.kind === 'note' ? <p className="an-read__say">{lead(s.text)}</p> : <p className="an-read__place">{s.text}</p>}</Fragment>)}
  </section>
);
/** "Ears: sew …" with its first word in bold. */
function lead(t: string) { const m = /^([A-Z][^:.]{2,28}): (.*)$/.exec(t.replace(/^Sewing up\. /, '')); return m ? <><b>{m[1]}:</b> {m[2]}</> : t.replace(/^Sewing up\. /, ''); }
