/** The lace ball designer (#/balls): an ornament ball in fine cotton, drawn at once, tried on its balloon, and written out. */
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { DesignerShell, elsewhere, KeptFold, TAB_WORDS } from '@/app/DesignerShell';
import { readText } from '@/app/PatternToRead';
import { BALL_GENERATOR_VERSION, BALLOON_WARNING, inTerms, type BallDesign, type BallPlan } from '@/core/ball';
import type { GeneratorCall } from '@/app/frozen/key';
import { SeedNote } from '@/features/designer/contract';
import { useSaveOpen } from '@/features/designer/DoilyDesigner';
import { historyOf, record, redo, undo, type History } from '@/features/designer/history';
import { GrowButton } from '@/features/film/GrowButton';
import { inked } from '@/features/film/inked';
import { ShapeBar } from '@/features/ornaments/ShapeBar';
import { BALL_LABEL } from '@/features/sim/onBall';
import { Button, toast } from '@/ui';
import { Controls } from './Controls';
import { Chart, ChartPaper, Paper, PrintSheet, Threads, Written, type BallTab } from './Results';
import { inShort, Notes, Stage, useStage, Warning, WARNING_SHORT } from './Stage';
import { Designs, keptOf, looking, type Lucky } from './Start';
import { change, cleanTitle, designOf, keepOf, surprised, withStyle, type BallsState } from './state';
import { inksOf } from './threads';
import { useBall, useBarred, useSurprises, type Near, type Shown } from './useBall';

/** Changes of one control within this time are one step for Undo (dragging a slider, typing a name). */
const TOGETHER_MS = 900;

/** What a saved ball keeps beside its text: the design with its number, and the version of the designer that made it. */
export const callOf = (s: BallsState): GeneratorCall => ({ generator: 'ball', input: { design: designOf(s), terms: s.terms, version: BALL_GENERATOR_VERSION, balloon: s.balloon } });

export function BallDesigner({ state, setState, before }: { state: BallsState; setState: (s: BallsState) => void; /** the page before this design was opened, for Undo */ before?: BallsState }) {
  const [hist, setHist] = useState<History<BallsState>>(() => (before ? record(historyOf(before), state) : historyOf(state))), histRef = useRef(hist); histRef.current = hist;
  const last = useRef<{ key?: string; at: number }>({ at: 0 });
  const go = useCallback((h: History<BallsState>) => { histRef.current = h; setHist(h); setState(h.present); }, [setState]);
  const commit = useCallback((next: BallsState, key?: string) => {
    const h = histRef.current, now = Date.now(), same = key !== undefined && key === last.current.key && now - last.current.at < TOGETHER_MS;
    last.current = { key, at: now };
    go(same && h.past.length ? { ...h, present: next, future: [] } : record(h, next));
  }, [go]);
  const back = useCallback(() => { last.current = { at: 0 }; go(undo(histRef.current)); }, [go]), again = useCallback(() => { last.current = { at: 0 }; go(redo(histRef.current)); }, [go]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null, k = e.key.toLowerCase();
      if (!(e.ctrlKey || e.metaKey) || e.altKey || (k !== 'z' && k !== 'y')) return;
      // a text field undoes its own typing
      if (t?.closest?.('textarea, input:not([type=range]):not([type=color]):not([type=checkbox])')) return;
      e.preventDefault(); if (k === 'y' || e.shiftKey) again(); else back();
    };
    window.addEventListener('keydown', onKey); return () => window.removeEventListener('keydown', onKey);
  }, [back, again]);

  const design = useMemo(() => designOf(state), [state]), ball = useBall(design);
  const settled = !ball.busy && ball.near !== 'looking', keep = useMemo(() => keepOf(state), [state]), { next, stop, tried, calm } = useSurprises(keep, settled), barred = useBarred(design, settled && calm);

  // "Surprise me": one step for Undo, like any other change
  const [drawing, setDrawing] = useState(false), pressed = useRef(false), now = useRef(state); now.current = state;
  const onNext = useCallback(async () => {
    if (pressed.current) return;
    pressed.current = true; setDrawing(true);
    const got = await next(); pressed.current = false; setDrawing(false);
    if (got === 'stopped') return;
    if (got === 'none') { toast('No ball could be drawn with these choices. Let one of the kept ones go.', { tone: 'error' }); return; }
    commit(surprised(now.current, got.seed, got.plan.design));
  }, [next, commit]);

  return <BallPage top={<ShapeBar now="ball" />} state={state} commit={commit} ball={ball} barred={barred} idle={settled && calm} lucky={{ onNext: () => void onNext(), busy: drawing, tried, onStop: stop }}
    undo={hist.past.length ? back : undefined} redo={hist.future.length ? again : undefined} />;
}

/** Size, repeats and variant of the nearest ball, those that are different: the rest is not the person's choice. */
export const whatChanges = (a: BallDesign, b: BallDesign): Partial<BallDesign> => ({ ...(a.diameterCm === b.diameterCm ? {} : { diameterCm: b.diameterCm }), ...(a.order === b.order ? {} : { order: b.order }), ...((a.form ?? 0) === (b.form ?? 0) ? {} : { form: b.form ?? 0 }) });

export interface BallPageProps {
  state: BallsState; commit: (s: BallsState, key?: string) => void; ball: Shown & { near: Near | undefined }; barred: (d: BallDesign) => boolean; idle: boolean; lucky: Lucky; undo?: () => void; redo?: () => void; /** the choice of shape: balls are one of them */ top?: ReactNode; /** the tab to begin with */ tab?: BallTab;
}
/** The page for what is known so far. Without work of its own, so that it can be looked at in any state (page.test.tsx). */
export function BallPage({ state, commit, ball, barred, idle, lucky, top, tab: first = 'change', undo: onUndo, redo: onRedo }: BallPageProps) {
  const [tab, setTab] = useState<BallTab>(first), [charted, setCharted] = useState(first === 'chart'), [paper, setPaper] = useState<'pattern' | 'chart' | null>(null), design = useMemo(() => designOf(state), [state]), plan = ball.plan, final = ball.stage === 'tried' && !ball.busy, { terms, units } = state;
  // the last ball that has been on its balloon: its picture stays until the next is ready
  const kept = useRef<BallPlan | null>(null); if (final && plan) kept.current = plan;
  const tried = final ? plan : kept.current, at = useStage(ball, tried, design);
  const text = useMemo(() => (plan ? inTerms(plan.text, terms) : ''), [plan, terms]);
  const call = useMemo(() => callOf(state), [state]), { save, open } = useSaveOpen(text, { call });
  const pick = (t: BallTab) => { if (t === 'chart') setCharted(true); setTab(t); };
  const wait = <p className="ds-small" role="status">Working it out…</p>;
  return (
    <DesignerShell<BallTab> page="balls" kind="ball" className="ht-page lb-page" kinds={top} ready={final}
      onCrochet={() => open('counter')} first={{ key: 'ball', body: <>{text && readText(text).before.map((t) => <p key={t}>{t}</p>)}<Warning /></> }}
      print={[{ label: 'The pattern', onSelect: () => setPaper('pattern') }, { label: 'The chart', onSelect: () => setPaper('chart') }]} onSave={save} more={elsewhere(open, text)}
      piece={{ label: 'The ball', name: design.title, line: inShort(plan, ball.stage === 'tried', units),
        picture: <Stage shown={ball} tried={tried} design={design} balloon={state.balloon} units={units} at={at} />,
        corner: at.laid && !at.behind && <GrowButton size="sm" className="ds-grow" pattern={inked(at.laid.pattern, inksOf(design))} params={at.laid.params} title={design.title} />,
        busy: lucky.busy ? { words: looking(lucky.tried), alone: true, stop: lucky.onStop, stopLabel: 'Stop looking and keep this ball' } : at.words ? { words: at.words } : undefined,
        bad: ball.error ? 'cannot be made' : final && ball.near !== undefined ? 'lies badly' : undefined }}
      surprise={{ onClick: lucky.onNext, busy: lucky.busy }} history={{ undo: onUndo, redo: onRedo }}
      safety={{ short: WARNING_SHORT, whole: <p>{BALLOON_WARNING}</p> }}
      notes={<><Notes shown={ball} near={ball.near} design={design} units={units} onTake={(d) => commit(change(state, whatChanges(state.design, d)))} />{ball.error && onUndo && <Button size="sm" onClick={onUndo}>Undo the last change</Button>}</>}
      designs={<Designs state={state} onPick={(s) => commit(withStyle(state, s))} idle={idle} />}
      tab={tab} onTab={pick} tabs={[
        { id: 'change', label: TAB_WORDS.change, panel: <Controls state={state} commit={commit} barred={barred} onTitle={(t) => commit({ ...state, design: { ...state.design, title: cleanTitle(t) } }, 'title')}
          surprise={<KeptFold kept={keptOf(state, commit)} seed={state.seed !== undefined && <SeedNote seed={state.seed} />} />} /> },
        { id: 'pattern', label: TAB_WORDS.pattern, panel: plan ? <Written plan={plan} shown={ball} text={text} final={final} terms={terms} onTerms={(t) => commit({ ...state, terms: t })} units={units} /> : wait },
        { id: 'chart', label: TAB_WORDS.chart, panel: charted && (plan ? <Chart plan={plan} final={final} /> : wait) },
        { id: 'thread', label: 'Thread', panel: tab === 'thread' && (plan ? <Threads plan={plan} laid={at.laid} /> : wait) },
      ]}
      how={<>
        <p>A lace ball is an ornament in fine cotton. The lace is crocheted, wetted with starch or fabric stiffener and dried on a balloon. Then the balloon is let down and taken out.</p>
        <p>Every round is made as wide as the ball is there. Each ball is tried on its balloon before the pattern is ready: that gives the size to blow the balloon up to, and shows which rounds would lie too tight or too full.</p>
        <p>The picture: {BALL_LABEL} Drag it to turn it.</p>
        <p>Surprise me keeps what you have chosen yourself and draws the rest. Sizes come from usual stitch sizes, so they are estimates.</p>
      </>}>
      {paper && plan && <Paper onDone={() => setPaper(null)}>{paper === 'pattern' ? <PrintSheet plan={plan} text={text} units={units} balloon={state.balloon} terms={terms} /> : <ChartPaper plan={plan} terms={terms} />}</Paper>}
    </DesignerShell>
  );
}
