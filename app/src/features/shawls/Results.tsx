/** The written pattern, its chart, the pinning plan with the steps of blocking, the yarn, and the pages to print. */
import { Fragment, useMemo } from 'react';
import { PatternPanel, readText } from '@/app/PatternToRead';
import { chartToSvg, layoutChart } from '@/core/chart';
import { blockingSteps, type ShawlSheet } from '@/core/shawl';
import { ChartView } from '@/features/chart/ChartView';
import { ChartLegend } from '@/features/chart/Legend';
import { copyText } from '@/features/designer/DoilyDesigner';
import { YarnPanel } from '@/features/yarn/YarnPanel';
import { Button } from '@/ui';
import { ShawlPicture } from './ShawlPicture';
import { Facts, Plan, PlanOnPage, rowWords, Verdict, yarnWords } from './Stage';
import type { Terms, Units } from './state';
import type { Known, Shown } from './useShawl';
import { across, colorRoles, SHAPE_WORDS, yarnLine } from './words';

export type ShawlTab = 'change' | 'pattern' | 'chart' | 'plan' | 'yarn';
/** The colours by their letters in the pattern, as the yarn panel takes them. */
const labels = (s: ShawlSheet) => Object.fromEntries(s.design.colors.map((c, k) => ['ABC'[k], { label: c.name, css: c.hex }]));

/** The text with its two parts named, for the page: the shawl, and "# Border" as the head of the last rows. Copy, Save and print take it as it is written. */
export const inParts = (text: string): string => text.replace(/^Row 1\b/m, 'piece The shawl:\nRow 1').replace(/^# Border$/m, 'piece The border:');
/** The written pattern, with what it takes above it and the steps of blocking below. */
export function Written({ one, shown, text, terms, units }: { one: Known; shown: Shown; /** in the terms chosen */ text: string; terms: Terms; units: Units }) {
  const s = one.sheet, parts = useMemo(() => inParts(text), [text]);
  return <PatternPanel text={parts} ready={shown.now} checked="Checked: every row counts out" draft={{ badge: 'Counting the rows…', note: 'This is still the shawl before. The new one is being worked out.' }} terms={terms} termsPage="shawls" onCopy={() => copyText(text)}
    needs={{ now: yarnWords(s), body: <Facts shown={shown} units={units} /> }} threads={s.design.colors.map((c, k) => ({ mark: 'ABC'[k], ...c }))}
    finishing={<Steps sheet={s} before={readText(text).after.map((x) => x.text).filter((t, k, all) => k < all.indexOf('Blocking'))} />} />;
}
export const Chart = ({ one }: { one: Known }) => <><div className="ht-chart"><ChartView pattern={one.pattern} params={one.params} /></div><p className="ds-small">Begin in the middle at the top. Rows run to and fro below one another: rows with an odd number are the right side.</p></>;
export const PlanTab = ({ one, shown, onPrint }: { one: Known; shown: Shown; onPrint: () => void }) => (<>
  <p className="ds-small"><Verdict shown={shown} /></p>
  <PlanOnPage sheet={one.sheet} />
  <Button icon="pattern" className="ht-left" disabled={!shown.now} onClick={onPrint}>Print the pinning plan</Button>
  <Steps sheet={one.sheet} />
</>);
export const Yarns = ({ one }: { one: Known }) => <YarnPanel pattern={one.pattern} params={one.params} defaultOpen title={null} colorLabels={labels(one.sheet)} />;
export const PlanPaper = ({ sheet: s }: { sheet: ShawlSheet }) => <div className="lb-sheet"><style>{'@page { margin: 14mm; }'}</style><h1>{s.design.title}: pinning plan</h1><Plan sheet={s} className="sh-paper__plan" /><Steps sheet={s} /></div>;

/** "Rows 25-48 (B)" and what is done in them; with one yarn its letter says nothing. */
export function rowOf(line: string, colors = 2): { name: string; words: string } | null { const m = /^(Rows? [\d-]+)( \([A-Z]\))?: (.*)$/.exec(line); return m && { name: `${m[1]}${colors > 1 ? m[2] ?? '' : ''}`, words: m[3] }; }

/** Washing and pinning out, as steps; the same words stand at the end of the written pattern. */
function Steps({ sheet, before = [] }: { sheet: ShawlSheet; /** what is said after the last row */ before?: readonly string[] }) {
  return (
    <section className="lb-making">
      {before.map((t) => <p key={t}>{t}</p>)}
      <h3>Blocking</h3>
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
