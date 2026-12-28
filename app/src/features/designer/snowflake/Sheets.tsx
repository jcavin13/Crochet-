/** What is printed: the pattern as a leaflet, and the chart. (The template prints itself at its true size: ../TemplateCard.) */
import type { ReactNode } from 'react';
import { readText } from '@/app/PatternToRead';
import type { ParamSet } from '@/core/params';
import { ChartSheet } from '@/features/chart/ChartSheet';
import type { Terms } from '@/store';
import { Paper } from '../Paper';
import type { Made } from './Controls';
import { Finishing } from './Results';
import { SnowPreview } from './SnowPreview';
import { cm } from './words';

export const OnPaper = ({ children, onDone }: { children: ReactNode; onDone: () => void }) => <Paper mark="sf-printing" onDone={onDone}><div className="sf-sheet"><style>{'@page { margin: 14mm; }'}</style>{children}</div></Paper>;

export function PatternSheet({ res, params, text, terms, title, thread }: { res: Made; params: ParamSet; /** in the terms chosen */ text: string; terms: Terms; title: string; thread: string }) {
  const r = readText(text);
  return (<>
    <div className="sf-sheet__top"><SnowPreview shape={res.shape} size="100%" className="sf-sheet__pic" />
      <div><h1>{title}</h1>
        <p><strong>{cm(res.stats.diameterMm)} from point to point when pinned out.</strong> {res.stats.rounds} rounds. {params.label}, {thread} of thread.</p>
        <p>Size and thread are estimated, not measured: your hand decides.</p>
        <p>Written in {terms} terms.</p></div></div>
    {r.before.map((t) => <p key={t} className="sf-sheet__note">{t}</p>)}
    <h2>The rounds</h2>
    {r.parts.flatMap((p) => p.steps).map((s, k) => <p key={k} className={s.kind === 'note' ? 'sf-sheet__note' : undefined}>{s.label && <strong>{s.label}: </strong>}{s.text}{s.count && ` ${s.count}`}</p>)}
    <h2>When the crochet is done</h2><Finishing text={text} />
  </>);
}
export const ChartPaper = ({ res, params, terms, title }: { res: Made; params: ParamSet; terms: Terms; title: string }) => (res.pattern
  ? <ChartSheet pattern={res.pattern} params={params} terms={terms} title={title} note={`${cm(res.stats.diameterMm)} from point to point when pinned out.`} /> : null);
