/** The written pattern with the starching steps, its chart, the thread, and the page to print. */
import { useEffect, useMemo, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { PatternPanel } from '@/app/PatternToRead';
import { chartText, makingUp, type BallPlan } from '@/core/ball';
import { compilePattern, copyIn } from '@/core/notation';
import { ChartSheet } from '@/features/chart/ChartSheet';
import { ChartView } from '@/features/chart/ChartView';
import { copyText } from '@/features/designer/DoilyDesigner';
import { YarnPanel } from '@/features/yarn/YarnPanel';
import { BallPicture } from './BallPicture';
import type { Laid } from './OnBall';
import { Facts, thread, Warning } from './Stage';
import type { Units } from './state';
import { inksOf } from './threads';
import type { Shown } from './useBall';
import { across, oneUnit } from './words';

export type BallTab = 'change' | 'pattern' | 'chart' | 'thread';
const Wait = () => <p className="ds-small" role="status">Working it out…</p>;

const chartNote = (p: BallPlan) => (p.design.construction === 'halves' ? 'One half, seen from its middle and laid flat. The other is the same, but its last round is joined to this one loop by loop. On the ball the rounds near the join are narrower than drawn.' : 'Seen from the first end, laid flat. On the ball the outer rounds get narrower again and close at the other end.');
export function Chart({ plan, final }: { plan: BallPlan; final: boolean }) {
  const drawn = useMemo(() => (final ? compilePattern(chartText(plan)).pattern ?? null : null), [final, plan.rounds]); // eslint-disable-line react-hooks/exhaustive-deps
  return drawn ? <><div className="ht-chart"><ChartView pattern={drawn} params={plan.params} /></div><p className="ds-small">{chartNote(plan)}</p></> : <Wait />;
}
/** The chart on paper. */
export function ChartPaper({ plan, terms }: { plan: BallPlan; terms: 'US' | 'UK' }) {
  const p = useMemo(() => compilePattern(chartText(plan)).pattern, [plan]);
  return p ? <ChartSheet className="lb-sheet" pattern={p} params={plan.params} terms={terms} title={plan.design.title} note={chartNote(plan)} colours={!!plan.design.second} /> : null;
}
export const Threads = ({ plan, laid }: { plan: BallPlan; laid: Laid | null }) => (laid ? <YarnPanel pattern={laid.pattern} params={laid.params} defaultOpen title={null} colorLabels={Object.fromEntries(inksOf(plan.design).map((i) => [i.mark, { label: i.color.name, css: i.color.hex }]))} /> : <Wait />);

/** The written pattern, with what it takes above it and what comes after the crochet below. */
export function Written({ plan, shown, text, final, terms, onTerms, units }: { plan: BallPlan; shown: Shown; /** in the terms chosen */ text: string; /** tried on its balloon: this is the pattern */ final: boolean; terms: 'US' | 'UK'; onTerms: (t: 'US' | 'UK') => void; units: Units }) {
  return <PatternPanel text={text} ready={final} checked="Checked: every round counts out" draft={{ badge: 'Being tried on its balloon…', note: 'This is a first draft: the stitches may still change until the ball has been tried on.' }} terms={terms} onTerms={onTerms} onCopy={() => copyText(text)}
    needs={{ now: `about ${Math.ceil(plan.threadM)}\u00a0m of thread, estimated`, body: <Facts shown={shown} units={units} /> }} safety={<Warning />} threads={inksOf(plan.design).map((i) => ({ mark: i.mark, ...i.color }))} finishing={<Making plan={plan} terms={terms} />} />;
}

/** Closing, hanging and starching, as steps, in place of the notes at the end of the written pattern, which say the same. */
export function Making({ plan, terms }: { plan: BallPlan; terms: 'US' | 'UK' }) {
  const m = useMemo(() => makingUp(plan), [plan]);
  return (
    <section className="lb-making">
      <h3>When the crochet is done</h3>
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
