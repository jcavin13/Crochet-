/** The written pattern, its chart, the pinning plan with the steps of blocking, the yarn, and the pages to print. */
import { Fragment, useMemo, useState, type ReactNode } from 'react';
import { splitHeader } from '@/app/PatternAbout';
import { TermsNote } from '@/app/TermsNote';
import { WrittenText } from '@/app/WrittenText';
import { chartToSvg, layoutChart } from '@/core/chart';
import { blockingSteps, type ShawlSheet } from '@/core/shawl';
import { Paper } from '@/features/balls/Results';
import { ChartView } from '@/features/chart/ChartView';
import { ChartLegend } from '@/features/chart/Legend';
import { copyText } from '@/features/designer/DoilyDesigner';
import { YarnPanel } from '@/features/yarn/YarnPanel';
import { Badge, Button, SegmentedControl, Tabs } from '@/ui';
import { ShawlPicture } from './ShawlPicture';
import { Plan, rowWords, yarnWords } from './Stage';
import type { Terms, Units } from './state';
import type { Known } from './useShawl';
import { across, colorRoles, SHAPE_WORDS, yarnLine } from './words';

export type ResultTab = 'pattern' | 'chart' | 'plan' | 'yarn';
const WORDS: Readonly<Record<ResultTab, string>> = { pattern: 'Pattern', chart: 'Chart', plan: 'Pinning plan', yarn: 'Yarn' };
/** The colours by their letters in the pattern, as the yarn panel takes them. */
const labels = (s: ShawlSheet) => Object.fromEntries(s.design.colors.map((c, k) => ['ABC'[k], { label: c.name, css: c.hex }]));

export function Results({ one, text, now, title, onTitle, terms, onTerms, units, tab, onTab, open }: {
  one: Known; /** in the terms chosen */ text: string; /** it is the shawl asked for */ now: boolean;
  title: string; onTitle: (t: string) => void; terms: Terms; onTerms: (t: Terms) => void; units: Units; tab: ResultTab; onTab: (t: ResultTab) => void; open: (feature: string) => void;
}) {
  const s = one.sheet, [chart, setChart] = useState(tab === 'chart'), [paper, setPaper] = useState<'all' | 'plan' | null>(null);
  const panel = (id: ResultTab, content: ReactNode) => <div role="tabpanel" aria-label={WORDS[id]} hidden={tab !== id} className="ht-panel">{content}</div>;
  return (
    <section className="ui-card ht-results" aria-label="Pattern, chart, pinning plan and yarn">
      <Tabs<ResultTab> label="Pattern, chart, pinning plan and yarn" value={tab} onChange={(t) => { if (t === 'chart') setChart(true); onTab(t); }} tabs={(Object.keys(WORDS) as ResultTab[]).map((id) => ({ id, label: WORDS[id] }))} />
      {panel('pattern', <>
        <label className="ui-field"><span className="ui-field__label">Name of the shawl</span><input className="ui-input" value={title} onChange={(e) => onTitle(e.target.value)} /></label>
        <div className="ht-btns">
          {now ? <Badge tone="ok" dot>Checked: every row counts out</Badge> : <Badge tone="outline">Counting the rows…</Badge>}
          <span className="spacer" />
          <SegmentedControl<Terms> label="Pattern written in" value={terms} onChange={onTerms} options={[{ value: 'US', label: 'US terms' }, { value: 'UK', label: 'UK terms' }]} />
        </div>
        <TermsNote text={text} />
        <Written text={text} colors={s.design.colors.length} />
        <Steps sheet={s} />
        <div className="ht-btns">
          <Button variant="primary" icon="counter" disabled={!now} onClick={() => open('counter')}>Crochet it with the counter</Button>
          <Button icon="pattern" disabled={!now} onClick={() => setPaper('all')}>Print</Button>
          <Button icon="copy" disabled={!now} onClick={() => copyText(text)}>Copy</Button>
          <Button icon="edit" disabled={!now} onClick={() => open('editor')}>Open in the editor</Button>
        </div>
      </>)}
      {panel('chart', chart && <>
        <div className="ht-chart"><ChartView pattern={one.pattern} params={one.params} /></div>
        <p className="ht-note">Begin in the middle at the top. Rows run to and fro below one another: rows with an odd number are the right side.</p>
      </>)}
      {panel('plan', tab === 'plan' && <>
        <Plan sheet={s} className="sh-plan" />
        <div className="ht-btns"><Button variant="primary" icon="pattern" disabled={!now} onClick={() => setPaper('plan')}>Print the pinning plan</Button></div>
        <Steps sheet={s} />
      </>)}
      {panel('yarn', tab === 'yarn' && <YarnPanel pattern={one.pattern} params={one.params} defaultOpen title={null} colorLabels={labels(s)} />)}
      {paper === 'all' && <Paper onDone={() => setPaper(null)}><PrintSheet one={one} text={text} units={units} terms={terms} /></Paper>}
      {paper === 'plan' && <Paper onDone={() => setPaper(null)}><div className="lb-sheet"><style>{'@page { margin: 14mm; }'}</style><h1>{s.design.title}: pinning plan</h1><Plan sheet={s} className="sh-paper__plan" /><Steps sheet={s} /></div></Paper>}
    </section>
  );
}

/** "Rows 25-48 (B)" and what is done in them; with one yarn its letter says nothing. */
export function rowOf(line: string, colors = 2): { name: string; words: string } | null { const m = /^(Rows? [\d-]+)( \([A-Z]\))?: (.*)$/.exec(line); return m && { name: `${m[1]}${colors > 1 ? m[2] ?? '' : ''}`, words: m[3] }; }

/** The pattern the way a leaflet has it: what to know first, then a line for every row. Copy and Save take the text as it is written. */
function Written({ text, colors }: { text: string; colors: number }) {
  const { header, body } = splitHeader(text), notes = header.split('\n').filter((l) => l.startsWith('# ')).map((l) => l.slice(2)), rows = body.split('\n'), end = rows.indexOf('# Blocking');
  return (<>
    <WrittenText className="dz-code ht-code" ariaLabel="The written pattern" text={header.split('\n').filter((l) => !l.startsWith('#')).join('\n')} headerOnly />
    <section className="lb-making"><h3 className="ht-h2">Before you begin</h3>{notes.map((n) => <p key={n}>{n}</p>)}</section>
    <div className="sh-rows" role="group" aria-label="The written pattern" tabIndex={0}>
      {rows.slice(0, end < 0 ? undefined : end).filter((l) => l.trim()).map((l, k) => { const row = rowOf(l, colors); return row ? <p key={k}><strong>{row.name}</strong> {row.words}</p> : l === '# Border' ? <h3 key={k} className="ht-h2">Border</h3> : <p key={k} className="sh-rows__note">{l.replace(/^# /, '')}</p>; })}
    </div>
  </>);
}

/** Washing and pinning out, as steps; the same words stand at the end of the written pattern. */
function Steps({ sheet }: { sheet: ShawlSheet }) {
  return (
    <section className="lb-making">
      <h3 className="ht-h2">Blocking</h3>
      <ol>{blockingSteps(sheet).map((t) => <li key={t}>{t}</li>)}</ol>
      <p>The measures are estimates. If the shawl wants to be a little larger or smaller, let it, and keep its shape: both wings alike.</p>
    </section>
  );
}

/** A row on a sheet of A4 or Letter laid sideways has to be at least this high, mm, for its signs to be read. */
const READABLE = 2.6, SHEET = 260;
/** Whether the chart can be read on one sheet: the height of a row there. */
export const chartFits = (s: ShawlSheet): boolean => (SHEET * (s.size.depth + s.size.rise)) / s.size.span / s.rows >= READABLE;

/** The pattern as a leaflet: the picture and the size, the rows, the pinning plan with the steps of blocking, and the chart where it can be read. */
export function PrintSheet({ one, text, units, terms }: { one: Known; text: string; units: Units; terms: Terms }) {
  const s = one.sheet, d = s.design, lines = text.split('\n'), body = lines.slice(lines.findIndex((x) => x.trim() === '') + 1), roles = colorRoles(d);
  // the steps of blocking follow as a list
  const end = body.findIndex((l) => l === '# Blocking'), fits = chartFits(s), layout = useMemo(() => (fits ? layoutChart(one.pattern.graph, one.params) : null), [fits, one.pattern, one.params]), chart = useMemo(() => (layout ? chartToSvg(layout, { mono: true, terms, title: '', legend: false }) : ''), [layout, terms]);
  return (
    <div className="lb-sheet sh-paper"><style>{'@page { margin: 14mm; }'}</style>
      <div className="sh-paper__top"><ShawlPicture sketch={one.sketch} colors={d.colors} className="sh-paper__pic" />
        <div><h1>{d.title}</h1>
          <p><strong>{SHAPE_WORDS[d.shape].label}, {across(s.size.span, s.size.depth, units)}</strong> pinned out. {rowWords(s)}.</p>
          <p>{yarnLine(d.yarn)}. {yarnWords(s)}, a tenth to spare. {d.colors.map((c, k) => (d.colors.length > 1 ? `(${'ABC'[k]}) ${c.name}: ${roles[k].toLowerCase()}` : c.name)).join('; ')}.</p>
          <p><strong>Estimated.</strong> Size and yarn are worked out from usual stitch sizes. Crochet a swatch, pin it out and measure it before you begin.</p>
          <p>Written in {terms} terms.</p></div></div>
      {body.slice(0, end < 0 ? undefined : end).filter((l) => l.trim()).map((l, k) => {
        const row = rowOf(l, d.colors.length);
        return <Fragment key={k}>{row ? <p className="lb-sheet__rnd"><strong>{row.name}:</strong> {row.words}</p> : l === '# Border' ? <h2>Border</h2> : <p className="lb-sheet__note">{l.replace(/^# /, '')}</p>}</Fragment>;
      })}
      <section className="sh-paper__block"><h2>Pinning plan</h2><Plan sheet={s} className="sh-paper__plan" /><Steps sheet={s} /></section>
      {layout ? <section className="sh-paper__chart"><h2>Chart</h2><p>Begin in the middle at the top. Rows run to and fro below one another; odd rows are the right side.</p><div dangerouslySetInnerHTML={{ __html: chart }} /><ChartLegend layout={layout} terms={terms} /></section>
        : <p className="lb-sheet__note">The chart has {s.rows} rows and could not be read on one sheet: look at it in the app, where it can be drawn larger.</p>}
    </div>
  );
}
