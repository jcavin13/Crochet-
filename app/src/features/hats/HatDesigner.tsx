/** The hat designer (#/hats): a hat worked from the crown down, drawn at once and written out round by round. */
import { useCallback, useEffect, useMemo, useRef, useState, type MouseEvent } from 'react';
import { useCompiled } from '@/app';
import { DesignerShell, elsewhere, TAB_WORDS } from '@/app/DesignerShell';
import { useDesignText, usePageTerms } from '@/app/pageTerms';
import { planHat, type HatPlan, type StyleId } from '@/core/hat';
import { useSaveOpen } from '@/features/designer/DoilyDesigner';
import { guarded } from '@/features/designer/guard';
import { historyOf, record, redo, undo, type History } from '@/features/designer/history';
import { GrowButton } from '@/features/film/GrowButton';
import { Button, Icon } from '@/ui';
import { careOf } from './Care';
import { Controls, HeadSize } from './Controls';
import { HatPicture } from './HatPicture';
import { BeforeYouStart, Chart, forHead, Heads, In3D, inShort, SizeNotes, Wait, Written, Yarn, type HatTab } from './Results';
import { ChartPaper, Paper, PrintSheet } from './Sheets';
import { Designs, Kept } from './Start';
import { cleanTitle, designOf, edit, initialHatsState, styleShown, surprise, withStyle, type HatsState } from './state';

/** Changes of one control within this time are one step for Undo (dragging a slider, typing a name). */
const TOGETHER_MS = 900;

export function HatDesigner({ state, setState, start, onStarted, tab: first = 'change' }: { state: HatsState; setState: (s: HatsState) => void; /** a design to start from, asked for by a link */ start?: StyleId; onStarted?: () => void; /** the tab to begin with */ tab?: HatTab }) {
  const [tab, setTab] = useState<HatTab>(first), [paper, setPaper] = useState<'pattern' | 'chart' | null>(null);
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
  const plan = made.value, bad = !!made.error;
  const { pattern, pending, diagnostics } = useCompiled(plan.text, 200), problems = diagnostics.filter((d) => d.severity !== 'info').length;
  const terms = usePageTerms('hats'), text = useDesignText(plan.text, terms), { save, open } = useSaveOpen(text);
  const now = useRef(state); now.current = state;
  const pick = useCallback((id: StyleId) => commit(withStyle(now.current, id)), [commit]);
  const care = careOf(plan), notes = plan.warnings.length, draw = (panel: () => React.ReactNode) => (pattern ? panel() : <Wait problems={problems} />);
  // the 3D view has a tab of its own; on a phone that lies further down than the picture
  const show3d = (e: MouseEvent<HTMLElement>) => {
    const work = e.currentTarget.closest('.ds-main')?.querySelector('.ds-work'); setTab('3d');
    if (work && work.getBoundingClientRect().top > window.innerHeight / 2) requestAnimationFrame(() => work.scrollIntoView({ block: 'start', behavior: window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }));
  };

  return (
    <DesignerShell<HatTab> page="hats" className="ht-page hat-page" ready={!bad && !problems}
      onCrochet={() => open('counter')} first={{ key: `hat-${care?.key ?? 'any'}`, body: <BeforeYouStart plan={plan} terms={terms} /> }}
      print={[{ label: 'The pattern', onSelect: () => setPaper('pattern') }, ...(pattern && !pending ? [{ label: 'The chart', onSelect: () => setPaper('chart') }] : [])]} onSave={save} more={elsewhere(open, text)}
      piece={{ label: 'The hat', name: plan.design.title, /* (where there are notes to lead to, or beside the little picture, there is room for the size alone) */ line: bad ? 'New settings' : <>{inShort(plan, state.units)}{!notes && <span className="ht-forhead">{forHead(plan, state.units)}</span>}</>,
        picture: <div className="ht-stage"><HatPicture plan={plan} label={`Side drawing of ${plan.design.title}`} /></div>,
        corner: <><Button size="sm" icon="cube" aria-label="Show in 3D" onClick={show3d}>3D</Button>{pattern && <GrowButton size="sm" className="ds-grow" pattern={pattern} params={plan.params} title={plan.design.title} />}</>,
        bad: bad ? 'cannot be made' : notes ? `${notes} note${notes > 1 ? 's' : ''}` : undefined }}
      surprise={{ onClick: () => commit(surprise(state, Math.floor(Math.random() * 1_000_000))) }}
      history={{ undo: hist.past.length ? back : undefined, redo: hist.future.length ? again : undefined }}
      safety={care && { short: care.short, whole: <p>{care.whole}</p> }}
      notes={<>
        {bad && <div className="ht-bad" role="alert">
          <p><Icon name="alert" size={16} /> <span><strong>This hat cannot be made.</strong> {made.error}</span></p>
          <p>The picture and the pattern are of the last hat that could. Your settings are kept, so you can change them.</p>
          <div className="ht-btns">{hist.past.length > 0 && <Button size="sm" onClick={back}>Undo the last change</Button>}<Button size="sm" onClick={() => commit(initialHatsState())}>Start over</Button></div>
        </div>}
        {!bad && <div className="ht-quick"><HeadSize state={state} plan={plan} commit={commit} /></div>}
        {!bad && <SizeNotes plan={plan} />}
      </>}
      designs={<Designs now={styleShown(state)} onPick={pick} />}
      tab={tab} onTab={setTab} tabs={[
        { id: 'change', label: TAB_WORDS.change, panel: <Controls state={state} plan={plan} commit={commit} onTitle={(t) => commit(edit(state, { title: cleanTitle(t) }), 'title')} surprise={<Kept state={state} onState={commit} />} /> },
        { id: 'pattern', label: TAB_WORDS.pattern, panel: <Written plan={plan} text={text} terms={terms} units={state.units} problems={problems} pending={pending} bad={bad} /> },
        { id: 'chart', label: TAB_WORDS.chart, panel: tab === 'chart' && draw(() => <Chart plan={plan} pattern={pattern!} />) },
        { id: '3d', label: '3D', panel: <In3D plan={plan} pattern={pattern} pending={pending} seen={tab === '3d'} problems={problems} /> },
        { id: 'yarn', label: 'Yarn', panel: tab === 'yarn' && draw(() => <Yarn plan={plan} pattern={pattern!} />) },
        { id: 'heads', label: 'Heads', panel: tab === 'heads' && <Heads plan={plan} units={state.units} /> },
      ]}
      how={<>
        <p>Choose who the hat is for, or start from a design. The hat is worked from the crown down: a flat circle, then sides without increases, then the brim. The number of stitches comes from the head, the fit and the gauge.</p>
        <p>Every pattern is checked round by round. Surprise me keeps the size, yarn and gauge that you have chosen yourself and draws the rest.</p>
        <p>The picture is a drawing from the side. It shows a rib folded up and an edge rolled up, which the 3D view cannot. The 3D view shows the hat filled out, from all round.</p>
        <p>Sizes come from a usual gauge until you enter your own, so make a swatch first.</p>
      </>}>
      {paper && <Paper onDone={() => setPaper(null)}>{paper === 'pattern' ? <PrintSheet plan={plan} text={text} units={state.units} terms={terms} /> : pattern && <ChartPaper plan={plan} pattern={pattern} terms={terms} />}</Paper>}
    </DesignerShell>
  );
}
