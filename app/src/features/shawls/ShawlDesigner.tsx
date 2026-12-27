/** The designer of lace shawls (#/shawls): a shape, a filling, a border and a yarn, drawn at once, pinned out in 3D, and written out. */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { DesignerShell, elsewhere, KeptFold, TAB_WORDS } from '@/app/DesignerShell';
import { readText } from '@/app/PatternToRead';
import type { GeneratorCall } from '@/app/frozen/key';
import { inTerms, SHAPES, SHAWL_GENERATOR_VERSION, type ShawlDesign } from '@/core/shawl';
import { Paper } from '@/features/balls/Results';
import { SeedNote } from '@/features/designer/contract';
import { useSaveOpen } from '@/features/designer/DoilyDesigner';
import { historyOf, record, redo, undo, type History } from '@/features/designer/history';
import { toast } from '@/ui';
import { Controls } from './Controls';
import { Chart, PlanPaper, PlanTab, PrintSheet, Written, Yarns, type ShawlTab } from './Results';
import { Corner, Line, Notes, Stage, useStage } from './Stage';
import { Designs, keptOf, ShapeBar, type Lucky } from './Start';
import { cleanTitle, designOf, GENERATOR, keepOf, surprised, withStyle, type ShawlsState } from './state';
import { useShawl, useSurprises, type Near, type Shown } from './useShawl';
import { SHAPE_WORDS } from './words';

/** Changes of one control within this time are one step for Undo (dragging a slider, typing a name). */
const TOGETHER_MS = 900;

/** What a saved pattern keeps beside its text: the design with its number, and the version of the designer that made it. */
export const callOf = (s: ShawlsState): GeneratorCall => ({ generator: GENERATOR, input: { design: designOf(s), terms: s.terms, version: SHAWL_GENERATOR_VERSION } });

export function ShawlDesigner({ state, setState, before }: { state: ShawlsState; setState: (s: ShawlsState) => void; /** the page before this design was opened, for Undo */ before?: ShawlsState }) {
  const [hist, setHist] = useState<History<ShawlsState>>(() => (before ? record(historyOf(before), state) : historyOf(state))), histRef = useRef(hist); histRef.current = hist;
  const last = useRef<{ key?: string; at: number }>({ at: 0 });
  const go = useCallback((h: History<ShawlsState>) => { histRef.current = h; setHist(h); setState(h.present); }, [setState]);
  const commit = useCallback((next: ShawlsState, key?: string) => {
    const h = histRef.current, now = Date.now(), same = key !== undefined && key === last.current.key && now - last.current.at < TOGETHER_MS;
    last.current = { key, at: now };
    go(same && h.past.length ? { ...h, present: next, future: [] } : record(h, next));
  }, [go]);
  // (units are how it is told, not what it is: Undo leaves them alone)
  const tell = useCallback((p: Pick<ShawlsState, 'units'>) => { const h = histRef.current, all = (s: ShawlsState) => ({ ...s, ...p }); go({ past: h.past.map(all), present: all(h.present), future: h.future.map(all) }); }, [go]);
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
  // "Surprise me": one step for Undo, like any other change. (The next one is only counted and drawn, which is quick: it need not wait for the board.)
  const { next, stop, calm } = useSurprises(keep, it.now);
  const [drawing, setDrawing] = useState(false), pressed = useRef(false), now = useRef(state); now.current = state;
  const onNext = useCallback(async () => {
    if (pressed.current) return;
    pressed.current = true; setDrawing(true);
    const got = await next(); pressed.current = false; setDrawing(false);
    if (got === 'stopped') return;
    if (got === 'none') { toast('No shawl could be made with these choices. Let one of the kept ones go.', { tone: 'error' }); return; }
    commit(surprised(now.current, got.seed, got.plan.sheet.design));
  }, [next, commit]);
  return <ShawlPage state={state} commit={commit} tell={tell} it={it} idle={it.now && calm} lucky={{ onNext: () => void onNext(), busy: drawing, onStop: stop }}
    undo={hist.past.length ? back : undefined} redo={hist.future.length ? again : undefined} />;
}

export interface ShawlPageProps {
  state: ShawlsState; commit: (s: ShawlsState, key?: string) => void; tell: (p: Pick<ShawlsState, 'units'>) => void;
  it: Shown & { near?: Near; stop: () => void; again: () => void; steps: readonly number[] }; idle: boolean; lucky: Lucky; undo?: () => void; redo?: () => void; /** the tab to begin with */ tab?: ShawlTab;
}
/** The page for what is known so far. Without work of its own, so that it can be looked at in any state (page.test.tsx). */
export function ShawlPage({ state, commit, tell, it, idle, lucky, undo: onUndo, redo: onRedo, tab: first = 'change' }: ShawlPageProps) {
  const [tab, setTab] = useState<ShawlTab>(first), [charted, setCharted] = useState(first === 'chart'), [paper, setPaper] = useState<'all' | 'plan' | null>(null), design = useMemo(() => designOf(state), [state]), { one } = it, { units, terms } = state, at = useStage(it), done = useCallback(() => setPaper(null), []);
  const text = useMemo(() => (one ? inTerms(one.sheet.text, terms) : ''), [one, terms]), call = useMemo(() => callOf(state), [state]), { save, open } = useSaveOpen(text, { call });
  const pick = (t: ShawlTab) => { if (t === 'chart') setCharted(true); setTab(t); };
  const wait = <p className="ds-small" role="status">Working it out…</p>;
  return (
    <DesignerShell<ShawlTab> page="shawls" kind={SHAPE_WORDS[design.shape].label.toLowerCase()} className="ht-page lb-page sh-page" kinds={<ShapeBar state={state} commit={commit} />} ready={it.now}
      onCrochet={() => open('counter')} first={{ key: 'shawl', title: 'Before the first row', body: text && readText(text).before.map((t) => <p key={t}>{t}</p>) }}
      print={[{ label: 'The whole pattern', onSelect: () => setPaper('all') }, { label: 'The pinning plan', onSelect: () => setPaper('plan') }]} onSave={save} more={elsewhere(open, text)}
      piece={{ label: 'The shawl', name: design.title, line: <Line shown={it} units={units} at={at} onAgain={it.again} />,
        picture: <Stage shown={it} design={design} units={units} at={at} />, corner: <Corner shown={it} design={design} at={at} />,
        busy: lucky.busy ? { words: 'Drawing a shawl…', alone: true, stop: lucky.onStop, stopLabel: 'Stop drawing and keep this shawl' } : at.words ? { words: at.words, ...(at.pinning ? { stop: it.stop, stopLabel: 'Stop pinning it out' } : {}) } : undefined,
        bad: it.error ? 'cannot be made' : it.now && it.near !== undefined ? 'does not lie flat' : undefined }}
      surprise={{ onClick: lucky.onNext, busy: lucky.busy }} history={{ undo: onUndo, redo: onRedo }}
      notes={<Notes shown={it} near={it.near} design={design} units={units} onTake={(d) => commit(takeNear(state, d))} onUndo={onUndo} />}
      designs={<Designs state={state} onPick={(s) => commit(withStyle(state, s))} idle={idle} />}
      tab={tab} onTab={pick} tabs={[
        { id: 'change', label: TAB_WORDS.change, panel: <Controls state={state} commit={commit} units={units} onUnits={(u) => tell({ units: u })} steps={it.steps} width={it.now ? one?.sheet.size.span : undefined} onTitle={(t) => commit({ ...state, design: { ...state.design, title: cleanTitle(t) } }, 'title')}
          surprise={<KeptFold kept={keptOf(state, commit)} seed={state.seed !== undefined && <SeedNote seed={state.seed} />} />} /> },
        { id: 'pattern', label: TAB_WORDS.pattern, panel: one ? <Written one={one} shown={it} text={text} terms={terms} units={units} /> : wait },
        { id: 'chart', label: TAB_WORDS.chart, panel: charted && (one ? <Chart one={one} /> : wait) },
        { id: 'plan', label: 'Pinning plan', panel: tab === 'plan' && (one ? <PlanTab one={one} shown={it} onPrint={() => setPaper('plan')} /> : wait) },
        { id: 'yarn', label: 'Yarn', panel: tab === 'yarn' && (one ? <Yarns one={one} /> : wait) },
      ]}
      how={<>
        <p>{SHAPES.map((k) => `${SHAPE_WORDS[k].label}: ${SHAPE_WORDS[k].blurb.toLowerCase()}.`).join(' ')}</p>
        <p>Every shawl begins with a few stitches at the neck, in the middle of the long edge, and grows downwards in rows. Each row is a little longer than the last, so you can stop when the yarn runs out: work the border then.</p>
        <p>A lace shawl comes off the hook small and crumpled. It is washed, drawn out on a mat and pinned while it dries. The picture is a quick drawing at first. Then it shows the shawl pinned out, held by a wire along the top edge and a pin in every point, and tells whether it lies flat. Drag it to turn it.</p>
        <p>Surprise me keeps what you have chosen yourself and draws the rest. Sizes and yarn come from usual stitch sizes, so they are estimates: make a swatch and pin it out.</p>
      </>}>
      {paper && one && <Paper onDone={done}>{paper === 'all' ? <PrintSheet one={one} text={text} units={units} terms={terms} /> : <PlanPaper sheet={one.sheet} />}</Paper>}
    </DesignerShell>
  );
}
/** The design that was offered in place of this one: only what differs is taken, and none of it counts as the person's own choice. */
export function takeNear(s: ShawlsState, d: ShawlDesign): ShawlsState {
  const { seed: _s, ...rest } = s, { cm: _c, ...now } = s.design;
  return { ...rest, design: { ...now, ...(d.cm === undefined ? {} : { cm: d.cm }), border: d.border, form: d.form } };
}
