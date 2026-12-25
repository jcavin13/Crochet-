/** A pattern of the village to read, on the page and on paper: every piece under its name, its rounds and rows, then how it goes together. */
import { useMemo } from 'react';
import { inksOf } from './build';

interface Step { note?: boolean; label?: string; ink?: string; text: string }
interface Part { name: string; make: number; steps: Step[] }
export interface Read { notes?: string; before: string[]; parts: Part[]; after: { note: boolean; text: string }[] }
export function readText(text: string): Read {
  const all = text.split('\n'), blank = all.findIndex((l) => !l.trim()), out: Read = { notes: all.slice(0, blank < 0 ? all.length : blank).find((l) => l.startsWith('notes: '))?.slice(7), before: [], parts: [], after: [] }, made = new Map<string, number>(); let at = 0;
  for (const l of all.slice(blank + 1)) {
    const piece = /^piece (.+):$/.exec(l), make = /^make (?:\d+ )?(.+): (.+?)\.?$/.exec(l), row = /^((?:Rnds?|Rows?) [\d-]+|Foundation)(?: \(([A-Z])\))?: (.*)$/.exec(l), note = /^#\s?(.*)$/.exec(l);
    if (piece) { at = 1; out.parts.push({ name: piece[1], make: 0, steps: [] }); } else if (make) { at = 2; made.set(make[2], (made.get(make[2]) ?? 0) + 1); }
    else if (row) { if (!out.parts.length) { at = 1; out.parts.push({ name: 'Pattern', make: 1, steps: [] }); } out.parts[out.parts.length - 1].steps.push({ label: row[1], text: row[3], ...(row[2] ? { ink: row[2] } : {}) }); }
    else if (note) { if (at === 0) out.before.push(note[1]); else if (at === 1) out.parts[out.parts.length - 1].steps.push({ note: true, text: note[1] }); else out.after.push({ note: true, text: note[1] }); }
    else if (l.trim()) { if (at === 1) out.parts[out.parts.length - 1].steps.push({ text: l }); else out.after.push({ note: false, text: l }); }
  }
  for (const p of out.parts) p.make = Math.max(1, made.get(p.name) ?? 1);
  return out;
}
export function Reading({ text }: { text: string }) {
  const r = useMemo(() => readText(text), [text]), inks = useMemo(() => inksOf(text), [text]);
  const ink = (k?: string) => k && inks[k] && <> <span className="an-ink"><i style={{ background: inks[k].hex }} aria-hidden="true" /> {inks[k].name}</span></>;
  return (
    <div className="an-read">
      {r.notes && <p>{r.notes}</p>}{r.before.map((t) => <p key={t}>{t}</p>)}
      <div className="an-read__parts">{r.parts.map((p) => (
        <section key={p.name} className="an-read__part" aria-label={p.name}>
          <h3>{p.name}{p.make > 1 && <span className="an-read__make">make {p.make}</span>}</h3>
          {p.steps.map((s, k) => (s.note ? <p key={k} className="an-read__note">{s.text}</p> : <p key={k} className="an-read__rnd">{s.label && <><b>{s.label}</b>{ink(s.ink)}: </>}<span>{s.text}</span></p>))}
        </section>))}</div>
      {r.after.length > 0 && <section className="an-read__part an-read__sew" aria-label="Putting it together"><h3>Putting it together</h3>
        {r.after.filter((s) => s.text !== 'Putting it together').map((s, k) => (s.note ? <p key={k} className="an-read__say">{s.text}</p> : <p key={k} className="an-read__place">{s.text}</p>))}</section>}
    </div>
  );
}
