/** What is printed: the pattern as a leaflet, and the chart. */
import { useEffect, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { readText } from '@/app/PatternToRead';
import type { Pattern } from '@/core/graph';
import type { HatPlan } from '@/core/hat';
import { ChartSheet } from '@/features/chart/ChartSheet';
import type { Terms } from '@/store';
import { HatPicture } from './HatPicture';
import { BeforeYouStart, chartNote, comesOut, ReadLine, toRead } from './Results';
import { length, type Units } from './state';

/** Puts a sheet on the page alone, prints it, and takes it away again. */
export function Paper({ children, onDone }: { children: ReactNode; onDone: () => void }) {
  useEffect(() => {
    document.body.classList.add('ht-printing');
    const done = () => onDone(); window.addEventListener('afterprint', done);
    // (the picture is there with the next frame)
    const t = setTimeout(() => window.print(), 60);
    return () => { clearTimeout(t); window.removeEventListener('afterprint', done); document.body.classList.remove('ht-printing'); };
  }, [onDone]);
  return createPortal(<div className="ht-sheet"><style>{'@page { margin: 14mm; }'}</style>{children}</div>, document.body);
}

export function PrintSheet({ plan, text, units, terms }: { plan: HatPlan; /** in the terms chosen */ text: string; units: Units; terms: Terms }) {
  const d = plan.design, f = plan.finished, r = readText(toRead(text)), many = d.colors.length > 1;
  return (<>
    <div className="ht-sheet__top"><HatPicture plan={plan} className="ht-sheet__pic" />
      <div><h1>{d.title}</h1>
        <p><strong>{length(f.circumferenceCm, units)} around, {length(f.lengthCm, units)} long, for a {length(plan.headCm, units)} head.</strong>{plan.flaps && ` Flaps ${length(plan.flaps.widthCm, units)} by ${length(plan.flaps.depthCm, units)}.`} {comesOut(plan)}</p>
        <p>{plan.params.label}. {d.colors.map((c) => (many ? `(${c.key}) ${c.name}` : c.name)).join(', ')}.</p>
        <p>Written in {terms} terms.</p></div></div>
    <BeforeYouStart plan={plan} terms={terms} />
    {r.before.map((t) => <p key={t} className="ht-sheet__note">{t}</p>)}
    {r.parts.map((p, i) => <section key={i}>
      {p.lead.map((t) => <p key={t} className="ht-sheet__note">{t}</p>)}{p.name && <h2>{p.name}</h2>}
      {p.steps.map((s, k) => <ReadLine key={k} step={s} many={many} />)}
    </section>)}
    <section><h2>When the crochet is done</h2>{r.after.map((s, k) => <p key={k}>{s.text}</p>)}</section>
  </>);
}

export const ChartPaper = ({ plan, pattern, terms }: { plan: HatPlan; pattern: Pattern; terms: Terms }) => <ChartSheet pattern={pattern} params={plan.params} terms={terms} title={plan.design.title} note={chartNote(plan)} colours={plan.design.colors.length > 1} />;
