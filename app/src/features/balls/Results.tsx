/** The written pattern with the starching steps, its chart, the thread, and the page to print. */
import { useMemo, useState, type ReactNode } from 'react';
import { WrittenText } from '@/app/WrittenText';
import { TermsNote } from '@/app/TermsNote';
import { makingUp, type BallPlan } from '@/core/ball';
import { useCopy } from '@/store';
import { ChartView } from '@/features/chart/ChartView';
import { copyText } from '@/features/designer/DoilyDesigner';
import { YarnPanel } from '@/features/yarn/YarnPanel';
import { Badge, Button, SegmentedControl, Tabs } from '@/ui';
import { BallPicture } from './BallPicture';
import type { Laid } from './OnBall';
import { Warning } from './Stage';
import type { Units } from './state';
import { across, oneUnit } from './words';

export type ResultTab = 'pattern' | 'chart' | 'thread';
const TAB_WORDS: Readonly<Record<ResultTab, string>> = { pattern: 'Pattern', chart: 'Chart', thread: 'Thread' };

export function printBall() {
  document.body.classList.add('lb-printing');
  window.print();
  setTimeout(() => document.body.classList.remove('lb-printing'), 500);
}

export function Results({ plan, text, final, laid, title, onTitle, terms, onTerms, units, balloon, tab, onTab, open }: {
  plan: BallPlan; /** in the terms chosen */ text: string; /** tried on its balloon: this is the pattern */ final: boolean; laid: Laid | null;
  title: string; onTitle: (t: string) => void; terms: 'US' | 'UK'; onTerms: (t: 'US' | 'UK') => void; units: Units; balloon: string; tab: ResultTab; onTab: (t: ResultTab) => void; open: (feature: string) => void;
}) {
  const [chart, setChart] = useState(false), wait = <p className="ht-wait small muted" role="status">Working it out…</p>;
  const panel = (id: ResultTab, content: ReactNode) => <div role="tabpanel" aria-label={TAB_WORDS[id]} hidden={tab !== id} className="ht-panel">{content}</div>;
  return (
    <section className="ui-card ht-results" aria-label="Pattern and thread">
      <Tabs<ResultTab> label="Pattern and thread" value={tab} onChange={(t) => { if (t === 'chart') setChart(true); onTab(t); }} tabs={(Object.keys(TAB_WORDS) as ResultTab[]).map((id) => ({ id, label: TAB_WORDS[id] }))} />
      {panel('pattern', <>
        <label className="ui-field"><span className="ui-field__label">Name of the ball</span><input className="ui-input" value={title} onChange={(e) => onTitle(e.target.value)} /></label>
        <div className="ht-btns">
          {final ? <Badge tone="ok" dot>Checked: every round counts out</Badge> : <Badge tone="outline">Being tried on its balloon…</Badge>}
          <span className="spacer" />
          <SegmentedControl<'US' | 'UK'> label="Pattern written in" value={terms} onChange={onTerms} options={[{ value: 'US', label: 'US terms' }, { value: 'UK', label: 'UK terms' }]} />
        </div>
        {!final && <p className="ht-note">This is a first draft: the stitches may still change until the ball has been tried on.</p>}
        <TermsNote text={text} />
        <Warning />
        <WrittenText className="dz-code ht-code" ariaLabel="The written pattern" text={text} />
        <Making plan={plan} />
        <div className="ht-btns">
          <Button variant="primary" icon="counter" disabled={!final} onClick={() => open('counter')}>Crochet it with the counter</Button>
          <Button icon="pattern" disabled={!final} onClick={printBall}>Print</Button>
          <Button icon="copy" disabled={!final} onClick={() => copyText(text)}>Copy</Button>
          <Button icon="edit" disabled={!final} onClick={() => open('editor')}>Open in the editor</Button>
        </div>
      </>)}
      {panel('chart', chart && (laid ? <>
        <div className="ht-chart"><ChartView pattern={laid.pattern} params={laid.params} /></div>
        <p className="ht-note">{plan.design.construction === 'halves' ? 'Each half seen from its middle, laid flat. On the ball the rounds near the join are narrower than drawn.' : 'Seen from the first end, laid flat. On the ball the outer rounds get narrower again and close at the other end.'}</p>
      </> : wait))}
      {panel('thread', tab === 'thread' && (laid ? <YarnPanel pattern={laid.pattern} params={laid.params} defaultOpen title={null} colorLabels={{ A: { label: plan.design.color.name, css: plan.design.color.hex } }} /> : wait))}
      <PrintSheet plan={plan} text={text} units={units} balloon={balloon} />
    </section>
  );
}

/** Closing, hanging and starching, as steps; the same words stand at the end of the written pattern. */
function Making({ plan }: { plan: BallPlan }) {
  const m = useMemo(() => makingUp(plan), [plan]), copy = useCopy();
  return (
    <section className="lb-making" aria-labelledby="lb-making">
      <h3 id="lb-making" className="ht-h2">When the crochet is done</h3>
      <p>{m.close}</p><p>{copy(m.loop)}</p>
      <h4>Stiffening it on the balloon</h4>
      <ol>{m.stiffen.map((s) => <li key={s}>{s}</li>)}</ol>
    </section>
  );
}

/** What is printed: seen on paper only. */
function PrintSheet({ plan, text, units, balloon }: { plan: BallPlan; text: string; units: Units; balloon: string }) {
  const b = plan.balloon, body = text.split('\n').filter((l, k, all) => k > all.findIndex((x) => x.trim() === '')).join('\n');
  return (
    <div className="lb-sheet" aria-hidden="true">
      <div className="lb-sheet__top"><BallPicture plan={plan} balloon={balloon} className="lb-sheet__pic" />
        <div><h1>{plan.design.title}</h1>
          <p><strong>{across(plan.finishedCm, units)} across.</strong> Blow the balloon up to that size.{b ? ` The lace is taut from ${oneUnit(b.fromCm, units)}${b.toCm ? `; do not go beyond ${oneUnit(b.toCm, units)}` : ''}.` : ''}</p>
          <p>{plan.params.label}. {plan.design.color.name}. About {Math.ceil(plan.threadM)} m of thread. Estimated: sizes and thread are worked out from usual stitch sizes.</p>
          <p>{text.includes('\nterms: UK') ? 'UK terms.' : 'US terms.'}</p></div></div>
      <Warning />
      <pre>{body}</pre>
    </div>
  );
}
