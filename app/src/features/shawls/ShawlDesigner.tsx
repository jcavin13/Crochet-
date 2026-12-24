/** The designer of lace shawls (#/shawls): a shape, a filling, a border and a yarn, drawn at once, pinned out in 3D, and written out. */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { GeneratorCall } from '@/app/frozen/key';
import { LabelWithNew } from '@/app/NewBadge';
import { SHAWLS_ARE_NEW } from '@/app/newFeatures';
import { inTerms, SHAWL_GENERATOR_VERSION, type ShawlDesign } from '@/core/shawl';
import { SurpriseAgain, SurpriseStrip, useInSight, type Lucky, type LuckyWords } from '@/features/balls/Start';
import { useSaveOpen } from '@/features/designer/DoilyDesigner';
import { DesignerHeader } from '@/features/designer/Header';
import { historyOf, record, redo, undo, type History } from '@/features/designer/history';
import { RedoIcon, UndoIcon } from '@/features/designer/icons';
import { Button, Page, toast } from '@/ui';
import { Controls } from './Controls';
import { Results, type ResultTab } from './Results';
import { ShawlPicture } from './ShawlPicture';
import { Facts, Notes, Stage } from './Stage';
import { Cards, ShapeBar } from './Start';
import { cleanTitle, designOf, GENERATOR, keepOf, SETTLED, settle, surprised, withStyle, type Settled, type ShawlsState } from './state';
import { useShawl, useSurprises, type Near, type Shown } from './useShawl';
import { across, BORDER_WORDS, ideaWord, long, SHAPE_WORDS, SIZE_WORDS, YARN_WORDS } from './words';

/** Changes of one control within this time are one step for Undo (dragging a slider, typing a name). */
const TOGETHER_MS = 900;

/** What a saved pattern keeps beside its text: the design with its number, and the version of the designer that made it. */
export const callOf = (s: ShawlsState): GeneratorCall => ({ generator: GENERATOR, input: { design: designOf(s), terms: s.terms, version: SHAWL_GENERATOR_VERSION } });

const LUCK: LuckyWords = { fresh: 'A new shawl at every press.', stop: 'Stop drawing and keep this shawl', before: 'Back to the shawl before', looking: () => 'Drawing a shawl…' };
const keptWord = ({ design: d, units }: ShawlsState, k: Settled): string => {
  switch (k) {
    case 'shape': return SHAPE_WORDS[d.shape].label;
    case 'idea': return ideaWord(d.idea);
    case 'border': return `border: ${BORDER_WORDS[d.border].toLowerCase()}`;
    case 'size': return d.cm === undefined ? SIZE_WORDS[d.size].split(',')[0] : `${long(d.cm, units)} wide`;
    case 'yarn': return YARN_WORDS[d.yarn].label;
    default: return d.colors.map((c) => c.name).join(' and ');
  }
};

export function ShawlDesigner({ state, setState, before }: { state: ShawlsState; setState: (s: ShawlsState) => void; /** the page before this design was opened, for Undo */ before?: ShawlsState }) {
  const [hist, setHist] = useState<History<ShawlsState>>(() => (before ? record(historyOf(before), state) : historyOf(state))), histRef = useRef(hist); histRef.current = hist;
  const last = useRef<{ key?: string; at: number }>({ at: 0 });
  const go = useCallback((h: History<ShawlsState>) => { histRef.current = h; setHist(h); setState(h.present); }, [setState]);
  const commit = useCallback((next: ShawlsState, key?: string) => {
    const h = histRef.current, now = Date.now(), same = key !== undefined && key === last.current.key && now - last.current.at < TOGETHER_MS;
    last.current = { key, at: now };
    go(same && h.past.length ? { ...h, present: next, future: [] } : record(h, next));
  }, [go]);
  // (units and terms are how it is told, not what it is: Undo leaves them alone)
  const tell = useCallback((p: Partial<Pick<ShawlsState, 'units' | 'terms'>>) => { const h = histRef.current, all = (s: ShawlsState) => ({ ...s, ...p }); go({ past: h.past.map(all), present: all(h.present), future: h.future.map(all) }); }, [go]);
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

  const design = useMemo(() => designOf(state), [state]), it = useShawl(design), keep = useMemo(() => keepOf(state), [state]);
  // (the next surprise is only counted and drawn, which is quick: it need not wait for the board)
  const { next, stop, tried, calm } = useSurprises(keep, it.now);
  const [trail, setTrail] = useState<ShawlsState[]>([]), [drawing, setDrawing] = useState(false), pressed = useRef(false), now = useRef(state); now.current = state;
  const onNext = useCallback(async () => {
    if (pressed.current) return;
    pressed.current = true; setDrawing(true);
    const got = await next(); pressed.current = false; setDrawing(false);
    if (got === 'stopped') return;
    if (got === 'none') { toast('No shawl could be made with these choices. Let one of the kept ones go.', { tone: 'error' }); return; }
    setTrail((t) => [...t.slice(-19), now.current]); commit(surprised(now.current, got.seed, got.plan.sheet.design));
  }, [next, commit]);
  const onBack = trail.length ? () => { const p = trail[trail.length - 1]; setTrail(trail.slice(0, -1)); commit({ ...p, units: state.units, terms: state.terms }); } : undefined;

  return <ShawlPage state={state} commit={commit} tell={tell} it={it} idle={it.now && calm} lucky={{ onNext: () => void onNext(), onBack, busy: drawing, tried, onStop: stop }}
    undo={hist.past.length ? back : undefined} redo={hist.future.length ? again : undefined} />;
}

export interface ShawlPageProps {
  state: ShawlsState; commit: (s: ShawlsState, key?: string) => void; tell: (p: Partial<Pick<ShawlsState, 'units' | 'terms'>>) => void;
  it: Shown & { near?: Near; stop: () => void; again: () => void; steps: readonly number[] }; idle: boolean; lucky: Lucky; undo?: () => void; redo?: () => void; /** the tab to begin with */ tab?: ResultTab;
}
/** The page for what is known so far. Without work of its own, so that it can be looked at in any state (page.test.tsx). */
export function ShawlPage({ state, commit, tell, it, idle, lucky, undo: onUndo, redo: onRedo, tab: first = 'pattern' }: ShawlPageProps) {
  const [tab, setTab] = useState<ResultTab>(first), design = useMemo(() => designOf(state), [state]), { one } = it, { units, terms } = state, sheet = it.now ? one?.sheet : undefined;
  const text = useMemo(() => (one ? inTerms(one.sheet.text, terms) : ''), [one, terms]), call = useMemo(() => callOf(state), [state]), { actions, open } = useSaveOpen(text, { call });
  const [bar, seen] = useInSight(), results = useRef<HTMLDivElement>(null), stage = useRef<HTMLDivElement>(null);
  const show = (el: HTMLElement | null) => el?.scrollIntoView({ block: 'start', behavior: window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  const v = sheet?.verdict?.verdict;
  return (
    <Page wide className="dz-page ht-page lb-page sh-page">
      <DesignerHeader title={<LabelWithNew label="Lace shawls" isNew={SHAWLS_ARE_NEW} />} kind={null}
        actions={<fieldset className="lb-actions" disabled={!it.now} aria-label="Save and open">{actions}</fieldset>}
        how={<>
          <p>Every shawl begins with a few stitches at the neck, in the middle of the long edge, and grows downwards in rows. Each row is a little longer than the last, so you can stop when the yarn runs out: work the border then.</p>
          <p>A lace shawl comes off the hook small and crumpled. It is washed, drawn out on a mat and pinned while it dries. The picture shows it like that, held by a wire along the top edge and a pin in every point, and tells whether it lies flat.</p>
          <p>Surprise me keeps what you have chosen yourself and draws the rest. Sizes and yarn come from usual stitch sizes, so they are estimates: make a swatch and pin it out.</p>
        </>} />
      <ShapeBar state={state} commit={commit} />
      <SurpriseStrip bar={bar} lucky={lucky} seed={state.seed} words={LUCK} kept={SETTLED.filter((k) => state.mine[k]).map((k) => ({ key: k, word: keptWord(state, k), let: () => commit(settle(state, k, false)) }))}>
        <div className="dz-undo" role="group" aria-label="Undo and redo">
          <button type="button" className="dz-iconbtn" aria-label="Undo" title="Undo" disabled={!onUndo} onClick={onUndo}><UndoIcon /></button>
          <button type="button" className="dz-iconbtn" aria-label="Redo" title="Redo" disabled={!onRedo} onClick={onRedo}><RedoIcon /></button>
        </div>
      </SurpriseStrip>
      <Cards state={state} onPick={(s) => commit(withStyle(state, s))} idle={idle} />
      <div className="lb-main">
        <div className="lb-show" ref={stage}>
          <Stage shown={it} design={design} units={units} onStop={it.stop} onAgain={it.again} />
          <div className="ui-card lb-about">
            <p className="ht-hat__name">{design.title}</p>
            <Facts shown={it} units={units}><SurpriseAgain lucky={lucky} words={LUCK} seen={seen} /></Facts>
            <Notes shown={it} near={it.near} design={design} units={units} onTake={(d) => commit(takeNear(state, d))} onUndo={onUndo} />
          </div>
        </div>
        <div className="lb-mini ui-card" aria-label="The shawl in short" role="group">
          <span className="lb-mini__pic sh-mini">{one && <ShawlPicture sketch={one.sketch} colors={one.sheet.design.colors} />}</span>
          <span className="lb-mini__text"><strong>{sheet ? across(sheet.size.span, sheet.size.depth, units, false) : '…'}</strong><span>{it.error ? 'Cannot be made' : !sheet ? 'Working…' : !v ? `${sheet.rows} rows` : v === 'blocks flat' ? 'Lies flat' : v === 'firm pinning' ? 'Firm pinning' : v === 'not judged' ? `${sheet.rows} rows` : 'Not flat'}</span></span>
          <Button size="sm" onClick={() => show(stage.current)}>Picture</Button><Button size="sm" onClick={() => { setTab('pattern'); show(results.current); }}>Pattern</Button>
        </div>
        <div className="lb-controls"><Controls state={state} commit={commit} units={units} onUnits={(u) => tell({ units: u })} steps={it.steps} width={sheet?.size.span} /></div>
        <div ref={results} className="lb-outcome">
          {one && <Results one={one} text={text} now={it.now} title={state.design.title} onTitle={(t) => commit({ ...state, design: { ...state.design, title: cleanTitle(t) } }, 'title')} terms={terms} onTerms={(t) => tell({ terms: t })} units={units} tab={tab} onTab={setTab} open={open} />}
        </div>
      </div>
    </Page>
  );
}
/** The design that was offered in place of this one: only what differs is taken, and none of it counts as the person's own choice. */
export function takeNear(s: ShawlsState, d: ShawlDesign): ShawlsState {
  const { seed: _s, ...rest } = s, { cm: _c, ...now } = s.design;
  return { ...rest, design: { ...now, ...(d.cm === undefined ? {} : { cm: d.cm }), border: d.border, form: d.form } };
}
