/** The designer of the lace shapes (#/ornaments/…): lace in fine cotton for a cone, a bell, an egg or a jar, drawn at once, tried on its form, and written out. */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { GeneratorCall } from '@/app/frozen/key';
import { DesignerShell, elsewhere, KeptFold, TAB_WORDS } from '@/app/DesignerShell';
import { readText } from '@/app/PatternToRead';
import { inTerms } from '@/core/ball/text';
import { FORM_GENERATOR_VERSION, type FormDesign, type FormPlan, type FormStyle, type Shape } from '@/core/form';
import { Paper } from '@/features/balls/Results';
import type { Lucky } from '@/features/balls/Start';
import { SeedNote } from '@/features/designer/contract';
import { useSaveOpen } from '@/features/designer/DoilyDesigner';
import { historyOf, record, redo, undo, type History } from '@/features/designer/history';
import { GrowButton } from '@/features/film/GrowButton';
import { inked } from '@/features/film/inked';
import { formLabel } from '@/features/sim/onForm';
import { Button, toast } from '@/ui';
import { Controls } from './Controls';
import { Chart, ChartPaper, FormPaper, PrintSheet, sheetWords, TheForm, Threads, Written, type FormTab } from './Results';
import { inksOf, inShort, Notes, Safety, safetyOf, safetyShort, Stage, useStage } from './Stage';
import { Designs } from './Start';
import { change, cleanTitle, designOf, GENERATOR, keepOf, SETTLED, settle, surprised, withStyle, type Settled, type ShapeState, type Terms, type Units } from './state';
import { useBarred, useForm, useSurprises, type Near, type Shown } from './useForm';
import { aThing, EDGE_WORDS, ideaWord, ITS_FORM, long, THING } from './words';

/** Changes of one control within this time are one step for Undo (dragging a slider, typing a name). */
const TOGETHER_MS = 900;

/** What a saved pattern keeps beside its text: the design with its number, and the version of the designer that made it. */
export const callOf = (s: ShapeState, terms: Terms): GeneratorCall => ({ generator: GENERATOR, input: { design: designOf(s), terms, version: FORM_GENERATOR_VERSION, paint: s.paint } });

const looking = (shape: Shape, n = 0) => `Looking for ${aThing(shape)} that lies well${n ? `: ${n} ${n === 1 ? 'draft' : 'drafts'} tried on ${shape === 'lantern' ? 'a jar' : 'a form'} so far` : ''}…`;
const keptWord = (d: FormDesign, k: Settled, units: Units): string => {
  switch (k) {
    case 'size': return d.shape === 'lantern' ? `${long(d.size.around!, units)} round` : d.shape === 'bell' ? `${long(d.size.ball!, units)} ball` : `${long(d.size.high!, units)} ${d.shape === 'egg' || d.shape === 'icicle' ? 'long' : 'high'}`;
    case 'idea': return ideaWord(d.idea);
    case 'order': return `${d.order} repeats`;
    case 'edge': return `edge: ${EDGE_WORDS[d.edge].toLowerCase()}`;
    case 'threadId': return 'the thread';
    default: return d[k]?.name ?? '';
  }
};

export interface FormDesignerProps { state: ShapeState; setState: (s: ShapeState) => void; units: Units; onUnits: (u: Units) => void; terms: Terms; onTerms: (t: Terms) => void; /** the choice of shape */ top: React.ReactNode; /** the page before this design was opened, for Undo */ before?: ShapeState }
export function FormDesigner({ state, setState, before, ...rest }: FormDesignerProps) {
  const [hist, setHist] = useState<History<ShapeState>>(() => (before ? record(historyOf(before), state) : historyOf(state))), histRef = useRef(hist); histRef.current = hist;
  const last = useRef<{ key?: string; at: number }>({ at: 0 });
  const go = useCallback((h: History<ShapeState>) => { histRef.current = h; setHist(h); setState(h.present); }, [setState]);
  const commit = useCallback((next: ShapeState, key?: string) => {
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

  const design = useMemo(() => designOf(state), [state]), it = useForm(design), settled = !it.busy && it.near !== 'looking', keep = useMemo(() => keepOf(state), [state]);
  const { next, stop, tried, calm } = useSurprises(keep, settled), barred = useBarred(design, settled && calm);

  // "Surprise me": one step for Undo, like any other change
  const [drawing, setDrawing] = useState(false), pressed = useRef(false), now = useRef(state); now.current = state;
  const onNext = useCallback(async () => {
    if (pressed.current) return;
    pressed.current = true; setDrawing(true);
    const got = await next(); pressed.current = false; setDrawing(false);
    if (got === 'stopped') return;
    if (got === 'none') { toast('Nothing could be drawn with these choices. Let one of the kept ones go.', { tone: 'error' }); return; }
    commit(surprised(now.current, got.seed, got.plan.design));
  }, [next, commit]);

  return <FormPage {...rest} state={state} commit={commit} it={it} barred={barred} idle={settled && calm} lucky={{ onNext: () => void onNext(), busy: drawing, tried, onStop: stop }}
    undo={hist.past.length ? back : undefined} redo={hist.future.length ? again : undefined} />;
}

/** What of the nearest design is different: the rest is not the person's choice. */
export const whatChanges = (a: FormDesign, b: FormDesign): Partial<FormDesign> => ({
  ...(JSON.stringify(a.size) === JSON.stringify(b.size) ? {} : { size: b.size }), ...(a.order === b.order ? {} : { order: b.order }), ...((a.form ?? 0) === (b.form ?? 0) ? {} : { form: b.form ?? 0 }), ...(a.edge === b.edge ? {} : { edge: b.edge }), ...((a.flare ?? 0) === (b.flare ?? 0) ? {} : { flare: b.flare ?? 0 }),
});

/** The design that was offered in place of this one, just as it was worked out: its size may lie between the steps of the sliders. */
export function takeNear(s: ShapeState, d: FormDesign): ShapeState {
  const t = change(s, whatChanges(s.design, d)), { form: _f, flare: _l, ...rest } = t.design;
  return { ...t, design: { ...rest, size: d.size, order: d.order, edge: d.edge, ...(d.form ? { form: d.form } : {}), ...(d.flare ? { flare: d.flare } : {}) } };
}

export interface FormPageProps extends Omit<FormDesignerProps, 'setState' | 'before'> {
  commit: (s: ShapeState, key?: string) => void; it: Shown & { near: Near | undefined; stop?: () => void; resume?: () => void }; barred: (d: FormDesign) => boolean; idle: boolean; lucky: Lucky; undo?: () => void; redo?: () => void; /** the tab to begin with */ tab?: FormTab;
}
const HOW: Readonly<Record<Shape, string>> = {
  tree: 'The lace is crocheted from the tip down, wetted with starch or fabric stiffener, drawn over a paper cone and pinned. When it is dry the cone is taken out below.',
  bell: 'The lace is crocheted from the top down, wetted with starch or fabric stiffener and dried on a ball that is pushed up into a paper cone. When it is dry it is lifted off.',
  egg: 'Each half is crocheted from its end to the middle, stiffened on its own end of an egg, and drawn off over it. A ribbon ties the two together, so the egg opens.',
  icicle: 'The lace is crocheted from the tip up, wetted with starch or fabric stiffener and dried on a slim paper cone, which is drawn out at the wide end.',
  angel: 'Head and skirt are one piece, crocheted from the top down, with a ball in the head. The skirt is stiffened on a paper cone; the wings and the halo dry flat and are sewn on.',
  lantern: 'A sleeve, crocheted from the top edge down and stiffened on the jar itself. It is drawn off when it is dry, so that the jar can be washed.',
};
/** The page for what is known so far. Without work of its own, so that it can be looked at in any state (page.test.tsx). */
export function FormPage({ state, commit, it, barred, idle, lucky, units, onUnits, terms, onTerms, top, tab: first = 'change', undo: onUndo, redo: onRedo }: FormPageProps) {
  const [tab, setTab] = useState<FormTab>(first), [charted, setCharted] = useState(first === 'chart'), [paper, setPaper] = useState<'pattern' | 'chart' | 'form' | null>(null), [bare, setBare] = useState(false);
  const design = useMemo(() => designOf(state), [state]), { shape } = design, thing = THING[shape], plan = it.plan, final = it.stage === 'tried' && !it.busy, jar = shape === 'lantern';
  // the last one that has been on its form: its picture stays until the next is ready
  const kept = useRef<FormPlan | null>(null); if (final && plan) kept.current = plan;
  const tried = final ? plan : kept.current, at = useStage(it, tried, design);
  const text = useMemo(() => (plan ? inTerms(plan.text, terms) : ''), [plan, terms]);
  const call = useMemo(() => callOf(state, terms), [state, terms]), { save, open } = useSaveOpen(text, { call });
  const pick = (t: FormTab) => { if (t === 'chart') setCharted(true); setTab(t); }, sheets = plan && final ? sheetWords(plan) : null, wait = <p className="ds-small" role="status">Working it out…</p>;
  return (
    <DesignerShell<FormTab> page="balls" kind={thing} className="ht-page lb-page or-page" kinds={top} ready={final}
      onCrochet={() => open('counter')} first={{ key: shape, body: <>{text && readText(text).before.map((t) => <p key={t}>{t}</p>)}<Safety shape={shape} /></> }}
      print={[{ label: 'The pattern', onSelect: () => setPaper('pattern') }, { label: 'The chart', onSelect: () => setPaper('chart') }, ...(sheets ? [{ label: `${sheets}, at true size`, onSelect: () => setPaper('form') }] : [])]} onSave={save} more={elsewhere(open, text)}
      piece={{ label: `The ${thing}`, name: design.title, line: inShort(plan, it.stage === 'tried', units),
        picture: <Stage shown={it} tried={tried} design={design} paint={state.paint} units={units} bare={bare} at={at} />,
        corner: at.laid && !at.behind && <GrowButton size="sm" className="ds-grow" pattern={inked(at.laid.pattern, inksOf(design))} params={at.laid.params} title={design.title} />,
        busy: lucky.busy ? { words: looking(shape, lucky.tried), alone: true, stop: lucky.onStop, stopLabel: `Stop looking and keep this ${thing}` } : at.words ? { words: at.words, ...(it.busy && it.stop ? { stop: it.stop, stopLabel: 'Stop working it out' } : {}) } : undefined,
        bad: it.error ? 'cannot be made' : it.stopped && !final ? 'stopped' : final && it.near !== undefined ? 'lies badly' : undefined }}
      surprise={{ onClick: lucky.onNext, busy: lucky.busy }} history={{ undo: onUndo, redo: onRedo }}
      safety={{ short: safetyShort(shape), whole: <p>{safetyOf(shape)}</p> }}
      notes={<><Notes shown={it} near={it.near} design={design} units={units} onTake={(d) => commit(takeNear(state, d))} onStop={it.stop} onResume={it.resume} />{it.error && onUndo && <Button size="sm" onClick={onUndo}>Undo the last change</Button>}</>}
      designs={<Designs state={state} onPick={(s: FormStyle) => commit(withStyle(state, s))} idle={idle} />}
      tab={tab} onTab={pick} tabs={[
        { id: 'change', label: TAB_WORDS.change, panel: <Controls state={state} commit={commit} barred={barred} units={units} onUnits={onUnits} bare={bare} onBare={setBare} onTitle={(t) => commit({ ...state, design: { ...state.design, title: cleanTitle(t) } }, 'title')}
          surprise={<KeptFold seed={state.seed !== undefined && <SeedNote seed={state.seed} />} kept={SETTLED.filter((k) => state.mine[k] && (k !== 'second' || design.second)).map((k) => ({ key: k, word: keptWord(state.design, k, units), let: () => commit(settle(state, k, false)) }))} />} /> },
        { id: 'pattern', label: TAB_WORDS.pattern, panel: plan ? <Written plan={plan} shown={it} text={text} final={final} terms={terms} onTerms={onTerms} units={units} /> : wait },
        { id: 'chart', label: TAB_WORDS.chart, panel: charted && (plan ? <Chart plan={plan} final={final} /> : wait) },
        { id: 'form', label: jar ? 'The jar' : 'The form', panel: tab === 'form' && (plan ? <TheForm plan={plan} final={final} units={units} /> : wait) },
        { id: 'thread', label: 'Thread', panel: tab === 'thread' && (plan ? <Threads plan={plan} laid={at.laid} /> : wait) },
      ]}
      how={<>
        <p>{HOW[shape]}</p>
        <p>Every round is made as wide as the {jar ? 'jar' : 'form'} is there. Each design is tried on its {ITS_FORM[shape]} before the pattern is ready: that shows whether it fits, and which rounds would lie too tight or too full.</p>
        <p>The picture: {formLabel(jar)} Drag it to turn it.</p>
        <p>Surprise me keeps what you have chosen yourself and draws the rest. Sizes come from usual stitch sizes, so they are estimates.</p>
      </>}>
      {paper && plan && <Paper onDone={() => setPaper(null)}>{paper === 'pattern' ? <PrintSheet plan={plan} text={text} units={units} paint={state.paint} terms={terms} /> : paper === 'chart' ? <ChartPaper plan={plan} terms={terms} /> : <FormPaper plan={plan} units={units} />}</Paper>}
    </DesignerShell>
  );
}
