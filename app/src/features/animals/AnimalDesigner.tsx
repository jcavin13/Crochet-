/** The animal page (#/animals): pick an animal, change it, see it stuffed in 3D beside the choices, and leave with the pattern. */
import { lazy, Suspense, useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import type { GeneratorCall } from '@/app/frozen/key';
import { navByKey } from '@/app/nav';
import { LabelWithNew } from '@/app/NewBadge';
import { animalInTerms, needsOf, type Species } from '@/core/animal';
import { SeedNote } from '@/features/designer/contract';
import { useSaveOpen } from '@/features/designer/DoilyDesigner';
import { DesignerHeader, QuickButton } from '@/features/designer/Header';
import { historyOf, record, redo, undo, type History } from '@/features/designer/history';
import { RedoIcon, UndoIcon } from '@/features/designer/icons';
import { Button, Icon, Page } from '@/ui';
import { Controls } from './Controls';
import { pictureOf } from './pictures';
import { Results, type ResultTab } from './Results';
import { Start, SurpriseBar, type Lucky } from './Start';
import { change, cleanTitle, designOf, keepOf, length, pick, surprised, type AnimalsState } from './state';
import { markOf, useAnimal, useSurprise, type Shown } from './useAnimal';
import { TOO_MANY } from './work';
import { stands } from './words';

const AnimalView = lazy(() => import('./AnimalView'));

/** Changes of one control within this time are one step for Undo (dragging a slider, typing a name). */
const TOGETHER_MS = 900;
/** The sign that something is being worked out comes only when it takes longer than this. */
const QUIET_MS = 250, LONG_MS = 5000;
/** One press of a turning button (degrees). */
const TURN = 45;

/** What a saved animal keeps beside its text. (No version of the designer yet: that begins with the release, core/animal/random.ts.) */
export const callOf = (s: AnimalsState): GeneratorCall => ({ generator: 'animal', input: { design: designOf(s), terms: s.terms } });

export function AnimalDesigner({ state, setState }: { state: AnimalsState; setState: (s: AnimalsState) => void }) {
  const [hist, setHist] = useState<History<AnimalsState>>(() => historyOf(state)), histRef = useRef(hist); histRef.current = hist;
  const last = useRef<{ key?: string; at: number }>({ at: 0 });
  const go = useCallback((h: History<AnimalsState>) => { histRef.current = h; setHist(h); setState(h.present); }, [setState]);
  const commit = useCallback((next: AnimalsState, key?: string) => {
    const h = histRef.current, now = Date.now(), same = key !== undefined && key === last.current.key && now - last.current.at < TOGETHER_MS;
    last.current = { key, at: now };
    // (the first animal of all: there is nothing before it to go back to)
    if (!h.present.begun && next.begun) { go(historyOf(next)); return; }
    go(same && h.past.length ? { ...h, present: next, future: [] } : record(h, next));
  }, [go]);
  // which of the two views is open is no change of the animal
  const look = useCallback((view: AnimalsState['view']) => { const h = histRef.current; go({ ...h, present: { ...h.present, view } }); }, [go]);
  const step = useCallback((f: typeof undo) => { last.current = { at: 0 }; const h = f(histRef.current); if (h !== histRef.current) go({ ...h, present: { ...h.present, view: 'make' } }); }, [go]);
  const back = useCallback(() => step(undo), [step]), again = useCallback(() => step(redo), [step]);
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

  const design = useMemo(() => designOf(state), [state]), shown = useAnimal(design), next = useSurprise(useMemo(() => keepOf(state), [state]), state.view === 'make' && !shown.drawing, shown.shop);
  // "Surprise me": what was on the page before each press, so that there is a way back however often it is pressed
  const [trail, setTrail] = useState<AnimalsState[]>([]);
  const lucky: Lucky = {
    onNext: () => { const s = next(); if (state.view === 'make') setTrail((t) => [...t.slice(-19), state]); commit(surprised(state, s.seed, s.design)); },
    ...(trail.length ? { onBack: () => { const p = trail[trail.length - 1]; setTrail(trail.slice(0, -1)); commit(p); } } : {}),
  };
  return <AnimalPage state={state} commit={commit} look={look} shown={shown} lucky={lucky} undo={hist.past.length ? back : undefined} redo={hist.future.length ? again : undefined} />;
}

/** The page for what is known so far, without work of its own, so that it can be looked at in any state (page.test.tsx). */
export function AnimalPage({ state, commit, look, shown, lucky, undo: onUndo, redo: onRedo }: { state: AnimalsState; commit: (s: AnimalsState, key?: string) => void; look: (view: AnimalsState['view']) => void; shown: Shown; lucky: Lucky; undo?: () => void; redo?: () => void }) {
  const [tab, setTab] = useState<ResultTab>('pattern'), { made } = shown, top = useRef<HTMLDivElement>(null), stage = useRef<HTMLDivElement>(null), results = useRef<HTMLDivElement>(null), view = useRef(state.view);
  const text = useMemo(() => (made ? animalInTerms(made.plan.text, state.terms) : ''), [made, state.terms]), paper = useDeferredValue(useMemo(() => (made ? { made, text } : null), [made, text])), call = useMemo(() => callOf(state), [state]), { actions, open } = useSaveOpen(text, { call }), ready = shown.current && !!made;
  // (the same functions from one drawing of the page to the next, so that the pattern below is left alone)
  const now = useRef({ state, open, commit }); now.current = { state, open, commit };
  const onTitle = useCallback((t: string) => now.current.commit(change(now.current.state, { title: cleanTitle(t) }), 'title'), []), onTerms = useCallback((terms: 'US' | 'UK') => now.current.commit({ ...now.current.state, terms }), []), onOpen = useCallback((f: string) => now.current.open(f), []);
  const show = (el: HTMLElement | null) => el?.scrollIntoView({ block: 'start', behavior: window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  const { label, isNew } = navByKey.animals, title = <LabelWithNew label={label} isNew={isNew} />;
  const how = <>
    <p>Pick an animal. Every part is worked in rounds, stuffed and sewn on; the page works out the rounds for the height and yarn you choose, and where each part goes.</p>
    <p>What you see in 3D is this pattern: every stitch of every part, stuffed firmly and set where the pattern says. The shape is worked out, not measured, so yours may lean or curve a little differently.</p>
    <p>Sizes come from usual stitch sizes until you enter your own gauge.</p>
  </>;
  // from the sixteen to the one that was picked: back to the top of the page
  useEffect(() => { if (state.view !== view.current) { view.current = state.view; top.current?.scrollIntoView?.({ block: 'start' }); } }, [state.view]);
  const choose = (s: Species) => { commit(pick(state, s)); };

  if (state.view === 'start') return (
    <Page wide className="dz-page ht-page an-page">
      <div ref={top} className="an-top" />
      <DesignerHeader title={title} actions={null} kind={null} how={how} />
      <Start now={state.begun ? state.design.species : undefined} onPick={choose} onSurprise={lucky.onNext} onBack={state.begun ? () => look('make') : undefined} />
    </Page>
  );
  return (
    <Page wide className="dz-page ht-page an-page">
      <div ref={top} className="an-top" />
      <DesignerHeader title={title} kind={null} actions={<fieldset className="an-actions" disabled={!ready} aria-label="Save and open">{actions}</fieldset>} how={how}
        tools={<>
          <QuickButton icon="grid" onClick={() => look('start')}>Another animal</QuickButton>
          <div className="dz-undo" role="group" aria-label="Undo and redo">
            <button type="button" className="dz-iconbtn" aria-label="Undo" title="Undo" disabled={!onUndo} onClick={onUndo}><UndoIcon /></button>
            <button type="button" className="dz-iconbtn" aria-label="Redo" title="Redo" disabled={!onRedo} onClick={onRedo}><RedoIcon /></button>
          </div>
          <SurpriseBar state={state} lucky={lucky} onState={commit} />
        </>} />
      <div className="an-main">
        <div className="an-show" ref={stage}><Stage state={state} shown={shown} /></div>
        <Controls state={state} plan={shown.current ? made?.plan ?? null : null} commit={commit} />
        <div className="an-about-place"><About state={state} shown={shown} ready={ready} onUndo={onUndo} onPattern={(t) => { setTab(t); show(results.current); }} /></div>
      </div>
      <div ref={results} className="an-outcome">
        {paper && <Results made={paper.made} text={paper.text} ready={ready && paper.made === made} title={state.design.title} onTitle={onTitle} terms={state.terms} onTerms={onTerms} units={state.units} tab={tab} onTab={setTab} open={onOpen} picture={shown.drawing ? null : stage} />}
      </div>
    </Page>
  );
}

/** The animal in 3D. The last one stays until the next is there. */
function Stage({ state, shown }: { state: AnimalsState; shown: Shown }) {
  const { made, drawn, drawing, error } = shown, [seen, setSeen] = useState<string | null>(null), [reset, setReset] = useState(0), [spin, setSpin] = useState(0), [wait, setWait] = useState<'no' | 'short' | 'long'>('no');
  const large = shown.current && !!made && made.plan.stitches > TOO_MANY, behind = !error && !large && (drawing || (!!drawn && seen !== drawn.key));
  useEffect(() => { if (!behind) { setWait('no'); return; } const a = setTimeout(() => setWait('short'), QUIET_MS), b = setTimeout(() => setWait('long'), LONG_MS); return () => { clearTimeout(a); clearTimeout(b); }; }, [behind]);
  const d = state.design, pic = pictureOf(d.species);
  return (
    <figure className="an-figure">
      <div className="an-stage" data-state={error ? 'error' : large ? 'large' : behind ? 'busy' : 'ready'} data-mark={drawn && seen === drawn.key ? markOf(drawn) : undefined} role="group" aria-label={`Your ${d.title.trim().toLowerCase() || 'animal'} in 3D. Drag to turn it.`}>
        {/* until the first one is there: the animal as it comes */}
        {!seen && pic && <img src={pic} alt="" className="an-stage__first" />}
        {drawn && <Suspense fallback={null}><AnimalView made={drawn} colours={d.colours} reset={reset} spin={spin} onDrawn={setSeen} /></Suspense>}
        {wait !== 'no' && <p className="an-stage__busy" role="status"><span className="sim-busy__spin" aria-hidden="true" /> {wait === 'long' ? 'A large animal takes a little longer…' : 'Working it out…'}</p>}
        {large && <p className="an-stage__busy">Too many stitches to draw here. The pattern below is complete.</p>}
        {seen && <>
          <button type="button" className="an-round an-reset" aria-label="Look from the front again" title="Look from the front again" onClick={() => setReset((n) => n + 1)}><Icon name="cube" size={18} /></button>
          <button type="button" className="an-round an-turn an-turn--left" aria-label="Turn it to the left" title="Turn it to the left" onClick={() => setSpin((n) => n - TURN)}><Icon name="turn-left" size={24} /></button>
          <button type="button" className="an-round an-turn an-turn--right" aria-label="Turn it to the right" title="Turn it to the right" onClick={() => setSpin((n) => n + TURN)}><Icon name="turn-right" size={24} /></button>
        </>}
      </div>
    </figure>
  );
}

/** What it is, in a few words, and the way to the pattern. */
function About({ state, shown, ready, onUndo, onPattern }: { state: AnimalsState; shown: Shown; ready: boolean; onUndo?: () => void; onPattern: (t: ResultTab) => void }) {
  const { made, error } = shown, plan = made?.plan, u = state.units, d = state.design, how = stands(d), needs = useMemo(() => (plan ? needsOf(plan) : null), [plan]);
  // what found no room on the face: any slider can bring that about, so it is said under the picture
  const crowded = plan ? plan.notes.filter((n) => n.by === 'extras' && / no room for /.test(n.why)) : [];
  return (
    <section className="ui-card an-about" aria-label="Your animal in short" aria-busy={!ready || undefined}>
      <p className="ht-hat__name">{d.title.trim() || 'Your animal'}</p>
      {error ? <div className="an-error" role="alert"><p><Icon name="alert" size={16} /> <span><strong>This one cannot be made.</strong> {error}</span></p>{onUndo && <Button size="sm" onClick={onUndo}>Undo the last change</Button>}</div>
        : <p className="an-about__line" aria-live="polite">{plan ? <><strong>About {length(plan.heightCm, u)} tall</strong>{how && `, ${how}`}. {plan.makes.length} parts, {plan.stitches.toLocaleString('en')} stitches, {needs!.stuffingG} g of stuffing.</> : 'Working it out…'}</p>}
      {ready && crowded.length > 0 && <div className="an-said"><Icon name="info" size={16} /><ul>{crowded.map((n) => <li key={n.why}>{n.why}</li>)}</ul></div>}
      <p className="ht-note" role="status">{shown.unchanged && !error ? 'That change is smaller than one stitch or round, so the pattern stays the same.' : <>Estimated from {plan?.measured ? 'your gauge' : 'usual stitch sizes'}. Drag the picture to turn it, pinch or scroll to come closer.</>}</p>
      <div className="ht-btns"><Button variant="primary" size="sm" icon="pattern" onClick={() => onPattern('pattern')}>See the pattern</Button><Button size="sm" icon="library" onClick={() => onPattern('needs')}>What you need</Button></div>
      {state.seed !== undefined && <SeedNote seed={state.seed} what="Surprise" className="an-seed" />}
    </section>
  );
}
