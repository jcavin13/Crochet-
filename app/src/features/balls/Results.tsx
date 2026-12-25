/** The written pattern with the starching steps, its chart, the thread, and the page to print. */
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { WrittenText } from '@/app/WrittenText';
import { TermsNote } from '@/app/TermsNote';
import { chartText, makingUp, type BallPlan } from '@/core/ball';
import { compilePattern, copyIn } from '@/core/notation';
import { ChartView } from '@/features/chart/ChartView';
import { copyText } from '@/features/designer/DoilyDesigner';
import { YarnPanel } from '@/features/yarn/YarnPanel';
import { Badge, Button, SegmentedControl, Tabs } from '@/ui';
import { BallPicture } from './BallPicture';
import type { Laid } from './OnBall';
import { thread, Warning } from './Stage';
import type { Units } from './state';
import { inksOf } from './threads';
import { across, oneUnit } from './words';

export type ResultTab = 'pattern' | 'chart' | 'thread';
const TAB_WORDS: Readonly<Record<ResultTab, string>> = { pattern: 'Pattern', chart: 'Chart', thread: 'Thread' };

export function Results({ plan, text, final, laid, title, onTitle, terms, onTerms, units, balloon, tab, onTab, open }: {
  plan: BallPlan; /** in the terms chosen */ text: string; /** tried on its balloon: this is the pattern */ final: boolean; laid: Laid | null;
  title: string; onTitle: (t: string) => void; terms: 'US' | 'UK'; onTerms: (t: 'US' | 'UK') => void; units: Units; balloon: string; tab: ResultTab; onTab: (t: ResultTab) => void; open: (feature: string) => void;
}) {
  const [chart, setChart] = useState(false), [paper, setPaper] = useState(false), drawn = useMemo(() => (chart && laid && final ? compilePattern(chartText(plan)).pattern ?? null : null), [chart, laid, final, plan.rounds]), wait = <p className="ht-wait small muted" role="status">Working it out…</p>;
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
        <Before text={text} />
        <WrittenText className="dz-code ht-code" ariaLabel="The written pattern" text={text} />
        <Making plan={plan} terms={terms} />
        <div className="ht-btns">
          <Button variant="primary" icon="counter" disabled={!final} onClick={() => open('counter')}>Crochet it with the counter</Button>
          <Button icon="pattern" disabled={!final} onClick={() => setPaper(true)}>Print</Button>
          <Button icon="copy" disabled={!final} onClick={() => copyText(text)}>Copy</Button>
          <Button icon="edit" disabled={!final} onClick={() => open('editor')}>Open in the editor</Button>
        </div>
      </>)}
      {panel('chart', chart && (drawn ? <>
        <div className="ht-chart"><ChartView pattern={drawn} params={plan.params} /></div>
        <p className="ht-note">{plan.design.construction === 'halves' ? 'One half, seen from its middle and laid flat. The other is the same, but its last round is joined to this one loop by loop. On the ball the rounds near the join are narrower than drawn.' : 'Seen from the first end, laid flat. On the ball the outer rounds get narrower again and close at the other end.'}</p>
      </> : wait))}
      {panel('thread', tab === 'thread' && (laid ? <YarnPanel pattern={laid.pattern} params={laid.params} defaultOpen title={null} colorLabels={Object.fromEntries(inksOf(plan.design).map((i) => [i.mark, { label: i.color.name, css: i.color.hex }]))} /> : wait))}
      {paper && <Paper onDone={() => setPaper(false)}><PrintSheet plan={plan} text={text} units={units} balloon={balloon} terms={terms} /></Paper>}
    </section>
  );
}

/** What the pattern says before its first round: which side faces you, how two threads are carried, that a spiral is not joined. (The written text folds it away with the header.) */
export function Before({ text }: { text: string }) {
  const lines = text.split('\n'), notes = lines.slice(0, lines.findIndex((l) => /^(Rnd |piece )/.test(l))).filter((l) => l.startsWith('# '));
  return notes.length ? <section className="lb-making"><h3 className="ht-h2">Before you start</h3>{notes.map((n) => <p key={n}>{n.slice(2)}</p>)}</section> : null;
}

/** Closing, hanging and starching, as steps; the same words stand at the end of the written pattern. */
function Making({ plan, terms }: { plan: BallPlan; terms: 'US' | 'UK' }) {
  const m = useMemo(() => makingUp(plan), [plan]);
  return (
    <section className="lb-making">
      <h3 className="ht-h2">When the crochet is done</h3>
      <p>{m.close}</p><p>{copyIn(m.loop, terms)}</p>
      <h4>Stiffening it on the balloon</h4>
      <ol>{m.stiffen.map((s) => <li key={s}>{s}</li>)}</ol>
    </section>
  );
}

/** Puts a sheet on the page alone, prints it, and takes it away again. */
export function Paper({ children, onDone }: { children: ReactNode; onDone: () => void }) {
  useEffect(() => {
    document.body.classList.add('lb-printing');
    const done = () => onDone(); window.addEventListener('afterprint', done);
    // (the picture is there with the next frame)
    const t = setTimeout(() => window.print(), 60);
    return () => { clearTimeout(t); window.removeEventListener('afterprint', done); document.body.classList.remove('lb-printing'); };
  }, [onDone]);
  return createPortal(children, document.body);
}

/** The pattern as a leaflet: the picture and the size, the balloon warning, the rounds, and what comes after them. */
export function PrintSheet({ plan, text, units, balloon, terms }: { plan: BallPlan; text: string; units: Units; balloon: string; terms: 'US' | 'UK' }) {
  // (which thread a round is worked with matters only where there are two)
  const inks = inksOf(plan.design), b = plan.balloon, all = text.split('\n'), body = all.slice(all.findIndex((x) => x.trim() === '') + 1);
  // the notes after the last round are the steps that follow as a list
  let end = body.length; while (end && !/^Rnd /.test(body[end - 1])) end--;
  return (
    <div className="lb-sheet">
      <div className="lb-sheet__top"><BallPicture plan={plan} balloon={balloon} className="lb-sheet__pic" />
        <div><h1>{plan.design.title}</h1>
          <p><strong>{across(plan.finishedCm, units)} across.</strong> Blow the balloon up to that size.{b ? ` The lace is taut from ${oneUnit(b.fromCm, units)}${b.toCm ? `; do not go beyond ${oneUnit(b.toCm, units)}` : ''}.` : ''}</p>
          <p>{plan.params.label}. {inks.map((i) => (inks.length > 1 ? `(${i.mark}) ${i.color.name}` : i.color.name)).join(' and ')}. {thread(plan)}, some to spare.</p>
          <p><strong>Estimated.</strong> Size and thread are worked out from usual stitch sizes. How far your thread stretches is not measured.</p>
          <p>Written in {terms} terms.</p></div></div>
      <Warning />
      {body.slice(0, end).filter((l) => l.trim() && !l.startsWith('make ')).map((l, k) => {
        const piece = /^piece (.+):$/.exec(l), rnd = /^(Rnd \d+)( \([A-Z]\))?: (.*)$/.exec(l);
        return piece ? <h2 key={k}>{piece[1]}</h2> : rnd ? <p key={k} className="lb-sheet__rnd"><strong>{rnd[1]}{inks.length > 1 ? rnd[2] : ''}:</strong> {rnd[3]}</p> : <p key={k} className="lb-sheet__note">{l.replace(/^# /, '')}</p>;
      })}
      <Making plan={plan} terms={terms} />
    </div>
  );
}
