/** The lace ball designer (#/balls): an ornament ball in fine cotton, drawn at once, tried on its balloon, and written out. */
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { LabelWithNew } from '@/app/NewBadge';
import { BALLS_IS_NEW } from '@/app/newFeatures';
import { BALL_GENERATOR_VERSION, inTerms, type BallDesign, type BallPlan, type BallStyle } from '@/core/ball';
import type { GeneratorCall } from '@/app/frozen/key';
import { useSaveOpen } from '@/features/designer/DoilyDesigner';
import { DesignerHeader } from '@/features/designer/Header';
import { historyOf, record, redo, undo, type History } from '@/features/designer/history';
import { RedoIcon, UndoIcon } from '@/features/designer/icons';
import { ShapeBar } from '@/features/ornaments/ShapeBar';
import { Button, Page, toast } from '@/ui';
import { BallPicture } from './BallPicture';
import { Controls } from './Controls';
import { Results, type ResultTab } from './Results';
import { Facts, laidOf, Notes, Stage } from './Stage';
import { Cards, SurpriseAgain, SurpriseBar, useInSight, type Lucky } from './Start';
import { change, cleanTitle, designOf, keepOf, surprised, withStyle, type BallsState } from './state';
import { useBall, useBarred, useSurprises, type Near, type Shown } from './useBall';
import { oneUnit } from './words';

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

  // "Surprise me": what was on the page before each press, so that there is a way back however often it is pressed
  const [trail, setTrail] = useState<BallsState[]>([]), [drawing, setDrawing] = useState(false), pressed = useRef(false), now = useRef(state); now.current = state;
  const onNext = useCallback(async () => {
    if (pressed.current) return;
    pressed.current = true; setDrawing(true);
    const got = await next(); pressed.current = false; setDrawing(false);
    if (got === 'stopped') return;
    if (got === 'none') { toast('No ball could be drawn with these choices. Let one of the kept ones go.', { tone: 'error' }); return; }
    setTrail((t) => [...t.slice(-19), now.current]); commit(surprised(now.current, got.seed, got.plan.design));
  }, [next, commit]);
  const onBack = trail.length ? () => { const p = trail[trail.length - 1]; setTrail(trail.slice(0, -1)); commit(p); } : undefined;

  return <BallPage top={<ShapeBar now="ball" />} state={state} commit={commit} ball={ball} barred={barred} idle={settled && calm} lucky={{ onNext: () => void onNext(), onBack, busy: drawing, tried, onStop: stop }}
    undo={hist.past.length ? back : undefined} redo={hist.future.length ? again : undefined} />;
}

/** Size, repeats and variant of the nearest ball, those that are different: the rest is not the person's choice. */
export const whatChanges = (a: BallDesign, b: BallDesign): Partial<BallDesign> => ({ ...(a.diameterCm === b.diameterCm ? {} : { diameterCm: b.diameterCm }), ...(a.order === b.order ? {} : { order: b.order }), ...((a.form ?? 0) === (b.form ?? 0) ? {} : { form: b.form ?? 0 }) });

export interface BallPageProps {
  state: BallsState; commit: (s: BallsState, key?: string) => void; ball: Shown & { near: Near | undefined }; barred: (d: BallDesign) => boolean; idle: boolean; lucky: Lucky; undo?: () => void; redo?: () => void; /** the choice of shape: balls are one of them */ top?: ReactNode;
}
/** The page for what is known so far. Without work of its own, so that it can be looked at in any state (page.test.tsx). */
export function BallPage({ state, commit, ball, barred, idle, lucky, top, undo: onUndo, redo: onRedo }: BallPageProps) {
  const [tab, setTab] = useState<ResultTab>('pattern'), design = useMemo(() => designOf(state), [state]), plan = ball.plan, final = ball.stage === 'tried' && !ball.busy;
  // the last ball that has been on its balloon: its picture stays until the next is ready
  const kept = useRef<BallPlan | null>(null); if (final && plan) kept.current = plan;
  const tried = final ? plan : kept.current, laid = useMemo(() => (tried ? laidOf(tried) : null), [tried?.rounds, tried?.finishedCm]); // eslint-disable-line react-hooks/exhaustive-deps
  const text = useMemo(() => (plan ? inTerms(plan.text, state.terms) : ''), [plan, state.terms]);
  const call = useMemo(() => callOf(state), [state]), { actions, open } = useSaveOpen(text, { call });
  const [bar, seen] = useInSight(), results = useRef<HTMLDivElement>(null), stage = useRef<HTMLDivElement>(null);
  const show = (el: HTMLElement | null) => el?.scrollIntoView({ block: 'start', behavior: window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  const pick = (s: BallStyle) => commit(withStyle(state, s));
  return (
    <Page wide className="dz-page ht-page lb-page">
      <DesignerHeader title={<LabelWithNew label="Lace ornaments" isNew={BALLS_IS_NEW} />} kind={null}
        actions={<fieldset className="lb-actions" disabled={!final} aria-label="Save and open">{actions}</fieldset>}
        how={<>
          <p>A lace ball is an ornament in fine cotton. The lace is crocheted, wetted with starch or fabric stiffener and dried on a balloon. Then the balloon is let down and taken out.</p>
          <p>Every round is made as wide as the ball is there. Each ball is tried on its balloon before the pattern is ready: that gives the size to blow the balloon up to, and shows which rounds would lie too tight or too full.</p>
          <p>Surprise me keeps what you have chosen yourself and draws the rest. Sizes come from usual stitch sizes, so they are estimates.</p>
        </>} />
      {top}
      <SurpriseBar bar={bar} state={state} lucky={lucky} onState={commit}>
        <div className="dz-undo" role="group" aria-label="Undo and redo">
          <button type="button" className="dz-iconbtn" aria-label="Undo" title="Undo" disabled={!onUndo} onClick={onUndo}><UndoIcon /></button>
          <button type="button" className="dz-iconbtn" aria-label="Redo" title="Redo" disabled={!onRedo} onClick={onRedo}><RedoIcon /></button>
        </div>
      </SurpriseBar>
      <Cards state={state} onPick={pick} idle={idle} />
      <div className="lb-main">
        <div className="lb-show" ref={stage}>
          <Stage shown={ball} tried={tried} design={design} balloon={state.balloon} units={state.units} />
          <div className="ui-card lb-about">
            <p className="ht-hat__name">{design.title}</p>
            <Facts shown={ball} units={state.units}><SurpriseAgain lucky={lucky} seen={seen} /></Facts>
            <Notes shown={ball} near={ball.near} design={design} units={state.units} onTake={(d) => commit(change(state, whatChanges(state.design, d)))} />
            {ball.error && onUndo && <Button size="sm" onClick={onUndo}>Undo the last change</Button>}
          </div>
        </div>
        <div className="lb-mini ui-card" aria-label="The ball in short" role="group">
          <span className="lb-mini__pic">{plan && <BallPicture plan={plan} balloon={state.balloon} />}</span>
          <span className="lb-mini__text"><strong>{plan ? `${final ? '' : 'About '}${oneUnit(plan.finishedCm, state.units)}` : '…'}</strong><span>{ball.error ? 'Cannot be made' : !final ? 'Working…' : ball.near !== undefined ? 'Lies badly' : 'Lies well'}</span></span>
          <Button size="sm" onClick={() => show(stage.current)}>Ball</Button><Button size="sm" onClick={() => { setTab('pattern'); show(results.current); }}>Pattern</Button>
        </div>
        <div className="lb-controls"><Controls state={state} commit={commit} barred={barred} /></div>
        <div ref={results} className="lb-outcome">
          {plan && <Results plan={plan} text={text} final={final} laid={laid} title={state.design.title} onTitle={(t) => commit({ ...state, design: { ...state.design, title: cleanTitle(t) } }, 'title')} terms={state.terms} onTerms={(terms) => commit({ ...state, terms })} units={state.units} balloon={state.balloon} tab={tab} onTab={setTab} open={open} />}
        </div>
      </div>
    </Page>
  );
}
