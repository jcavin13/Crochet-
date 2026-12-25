/** The hat designer (#/hats): a hat worked from the crown down, drawn at once and written out round by round. */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useCompiled } from '@/app';
import { DesignerHeader, START_WORDS } from '@/app/DesignerHeader';
import { useDesignText, usePageTerms } from '@/app/pageTerms';
import { HAT_STYLES, planHat, type HatPlan, type StyleId } from '@/core/hat';
import { SeedNote } from '@/features/designer/contract';
import { useSaveOpen } from '@/features/designer/DoilyDesigner';
import { DesignError, guarded } from '@/features/designer/guard';
import { historyOf, record, redo, undo, type History } from '@/features/designer/history';
import { Page } from '@/ui';
import { Controls } from './Controls';
import { HatPicture } from './HatPicture';
import { HatCard, Results, SizeNotes, type ResultTab } from './Results';
import { cleanTitle, designOf, edit, initialHatsState, surprise, withStyle, type HatsState } from './state';

/** Changes of one control within this time are one step for Undo (dragging a slider, typing a name). */
const TOGETHER_MS = 900;
const WIDE = '(min-width: 1000px)';

function useWide(): boolean {
  const [wide, setWide] = useState(() => typeof window !== 'undefined' && !!window.matchMedia?.(WIDE).matches);
  useEffect(() => {
    const m = window.matchMedia?.(WIDE);
    if (!m) return;
    const on = () => setWide(m.matches);
    on(); m.addEventListener('change', on);
    return () => m.removeEventListener('change', on);
  }, []);
  return wide;
}

let styles: { id: StyleId; label: string; blurb: string; plan: HatPlan }[] | undefined;
const stylePlans = () => (styles ??= HAT_STYLES.map((s) => ({ id: s.id, label: s.label, blurb: s.blurb, plan: planHat(s.design) })));

export function HatDesigner({ state, setState, start, onStarted }: { state: HatsState; setState: (s: HatsState) => void; /** a design to start from, asked for by a link */ start?: StyleId; onStarted?: () => void }) {
  const wide = useWide(), [tab, setTab] = useState<ResultTab>('pattern');
  const [hist, setHist] = useState<History<HatsState>>(() => historyOf(state)), histRef = useRef(hist);
  histRef.current = hist;
  const last = useRef<{ key?: string; at: number }>({ at: 0 });
  const go = useCallback((h: History<HatsState>) => { histRef.current = h; setHist(h); setState(h.present); }, [setState]);
  const commit = useCallback((next: HatsState, key?: string) => {
    const h = histRef.current, now = Date.now(), same = key !== undefined && key === last.current.key && now - last.current.at < TOGETHER_MS;
    last.current = { key, at: now };
    go(same && h.past.length ? { ...h, present: next, future: [] } : record(h, next));
  }, [go]);
  const back = useCallback(() => { last.current = { at: 0 }; go(undo(histRef.current)); }, [go]);
  const again = useCallback(() => { last.current = { at: 0 }; go(redo(histRef.current)); }, [go]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null, k = e.key.toLowerCase();
      if (!(e.ctrlKey || e.metaKey) || e.altKey || (k !== 'z' && k !== 'y')) return;
      // a text field undoes its own typing
      if (t?.closest?.('textarea, input:not([type=range]):not([type=color])')) return;
      e.preventDefault();
      if (k === 'y' || e.shiftKey) again(); else back();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [back, again]);

  const asked = useRef<StyleId | undefined>(undefined);
  useEffect(() => {
    if (!start) { asked.current = undefined; return; }
    if (asked.current === start) return;
    asked.current = start; commit(withStyle(state, start)); onStarted?.();
  }, [start]); // eslint-disable-line react-hooks/exhaustive-deps

  const good = useRef<HatPlan | null>(null);
  const made = useMemo(() => guarded(() => planHat(designOf(state)), () => good.current ?? planHat(designOf(initialHatsState()))), [state]);
  useEffect(() => { if (!made.error) good.current = made.value; }, [made]);
  const plan = made.value;
  const compiled = useCompiled(plan.text, 200);
  const terms = usePageTerms('hats'), text = useDesignText(plan.text, terms), { actions, open } = useSaveOpen(text);
  const results = useRef<HTMLDivElement>(null), notes = useRef<HTMLDivElement>(null);
  const show = (el: HTMLElement | null) => el?.scrollIntoView({ block: 'start', behavior: window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });

  const hat = <HatCard plan={plan} units={state.units} onShow={(t) => { setTab(t); show(results.current); }} onNotes={() => show(notes.current)} />;
  const error = made.error && <DesignError message={made.error} onUndo={hist.past.length ? back : undefined} onStartOver={() => commit(initialHatsState())} />;
  const controls = <Controls state={state} plan={plan} commit={commit} />;
  const size = <SizeNotes at={notes} plan={plan} units={state.units} />;
  const outcome = (
    <div ref={results} className="ht-outcome">
      <Results plan={plan} text={text} terms={terms} units={state.units} tab={tab} onTab={setTab} compiled={compiled} open={open} title={state.design.title}
        onTitle={(t) => commit({ ...edit(state, { title: cleanTitle(t) }) }, 'title')} />
    </div>
  );
  return (
    <Page wide className="dz-page ht-page">
      <DesignerHeader page="hats" actions={actions}
        surprise={{ onClick: () => commit(surprise(state, Math.floor(Math.random() * 1_000_000))) }}
        history={{ undo: hist.past.length ? back : undefined, redo: hist.future.length ? again : undefined }}
        how={<>
          <p>Choose who the hat is for, or start from a design. The hat is worked from the crown down: a flat circle, then sides without increases, then the brim. The number of stitches comes from the head, the fit and the gauge.</p>
          <p>Every pattern is checked round by round. Surprise me keeps the size, yarn and gauge that you have chosen yourself and draws the rest.</p>
          <p>Sizes come from a usual gauge until you enter your own, so make a swatch first.</p>
        </>}>
        {state.seed !== undefined && <SeedNote seed={state.seed} className="ht-seed" />}
      </DesignerHeader>
      <h2 id="ht-start" className="ht-h2 ht-start">{START_WORDS}</h2>
      <div className="ht-styles" role="group" aria-labelledby="ht-start">
        {stylePlans().map((s) => (
          <button key={s.id} type="button" className="ht-style" title={s.blurb} onClick={() => commit(withStyle(state, s.id))}>
            <HatPicture plan={s.plan} className="ht-style__pic" /><span>{s.label}</span>
          </button>
        ))}
      </div>
      {wide
        ? <div className="ht-main ht-main--wide"><div className="ht-controls">{controls}</div><div className="ht-side">{error}{hat}{size}{outcome}</div></div>
        : <div className="ht-main"><div className="ht-work">{hat}{error}{size}<div className="ht-controls">{controls}</div></div>{outcome}</div>}
    </Page>
  );
}
