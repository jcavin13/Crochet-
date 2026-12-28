/** The snowflake designer (#/designer?kind=snowflake): points, rounds and arms; drawn at once as it should pin out, with a template to pin it on. */
import { useCallback, useDeferredValue, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useSearchParams } from 'react-router-dom';
import { DesignerShell, elsewhere, TAB_WORDS } from '@/app/DesignerShell';
import { useFrozenText } from '@/app/frozen/frozen';
import type { GeneratorCall } from '@/app/frozen/key';
import snowflakeTexts from '@/app/frozen/texts/snowflake';
import { useDesignText, usePageTerms } from '@/app/pageTerms';
import { useUndo } from '@/app/useUndo';
import { generateSnowflake, type SnowflakeSpec } from '@/core/generate/snowflake';
import type { SimStatus } from '@/features/sim/SimView';
import { Button, Icon, toast } from '@/ui';
import { FrozenNote } from '../contract';
import { useSaveOpen } from '../DoilyDesigner';
import { guarded } from '../guard';
import type { SnowWish } from '../make';
import { initialSnow, type SnowState } from '../state';
import { printSvg } from '../TemplateCard';
import { runJob, usePool } from '../useMade';
import { useDesignYarn } from '../yarn';
import { Controls, type Made } from './Controls';
import { DESIGNS, designShown } from './faces';
import { Ideas } from './Ideas';
import { snowParams } from './params';
import { Chart, Check, In3D, simCheck, Template, templateOf, Written } from './Results';
import { ChartPaper, OnPaper, PatternSheet } from './Sheets';
import { SnowPreview } from './SnowPreview';
import { Designs, Lucky } from './Start';
import { cm } from './words';
import './snowflake.css';

type Tab = 'change' | 'pattern' | 'chart' | 'template' | '3d';
/** `view` in the address: a tab. (Links from before the page had tabs say "preview" and "gallery": both are under Change it now.) */
const TABS: readonly Tab[] = ['change', 'pattern', 'chart', 'template', '3d'];

export default function SnowflakeDesigner({ state, setState: store, kindSwitch }: { state: SnowState; setState: (s: SnowState) => void; kindSwitch: ReactNode }) {
  const { set: setState, undo, redo } = useUndo(state, store), now = useRef(state); now.current = state;
  const [search, setSearch] = useSearchParams(), view = search.get('view'), tab: Tab = TABS.find((t) => t === view) ?? 'change', [ideas] = useState(view === 'gallery');
  const setTab = (t: Tab) => { const n = new URLSearchParams(search); if (t === 'change') n.delete('view'); else n.set('view', t); setSearch(n, { replace: true }); };
  // the pattern is written out once it has been asked for, and then stays (with what was opened in it)
  const read = useRef(false); if (tab === 'pattern') read.current = true;
  const [paper, setPaper] = useState<'pattern' | 'chart' | null>(null), printed = useCallback(() => setPaper(null), []);
  const { spec } = state;
  const patch = (p: Partial<SnowState>) => setState({ ...state, ...p });
  const setSpec = (s: Partial<SnowflakeSpec>) => patch({ spec: { ...state.spec, ...s, seed: undefined } });

  const late = useDeferredValue(state), terms = usePageTerms('snowflake', spec.terms), stale = late !== state;
  // (the designer writes US terms, whatever the page shows: the same design, the same frozen text)
  const deferred = useMemo<SnowState>(() => (late.spec.terms === 'UK' ? { ...late, spec: { ...late.spec, terms: undefined } } : late), [late]);
  const params = useMemo(() => snowParams(deferred.paramsId), [deferred.paramsId]);
  // a design the generator cannot make shows a notice and the last design that worked, instead of crashing the page on every visit (the state is saved)
  const good = useRef<Made | null>(null);
  const made = useMemo(() => guarded<Made>(() => generateSnowflake(deferred.spec, params), () => good.current ?? generateSnowflake(initialSnow.spec, params)), [deferred.spec, params]);
  useEffect(() => { if (!made.error) good.current = made.value; }, [made]);
  const res = made.value, bad = !!made.error, title = res.text.match(/^title: (.*)$/m)?.[1] ?? 'Snowflake', thread = useDesignYarn(res.pattern, params).value;
  const call = useMemo<GeneratorCall>(() => ({ generator: 'snowflake', input: { spec: deferred.spec, params } }), [deferred.spec, params]);
  // a preset opens from its frozen text (data/presets), anything else from the generator
  const shown = useFrozenText(call, res.text, snowflakeTexts), text = useDesignText(shown.text, terms);
  const { save, open } = useSaveOpen(text, { call, entry: shown.latest ? undefined : shown.entry });

  // a variation is drawn in the worker; tapping again or changing a setting replaces it
  const wish: SnowWish = { bold: state.bold, spiky: state.spiky, ornate: state.ornate, sizeCm: [Math.max(3, state.sizeCm - 1), state.sizeCm + 1], points: spec.points, version: 2 };
  const pool = usePool(), drawing = useRef<{ stop: () => void } | null>(null);
  // the number being drawn (the box shows it at once, so a number can be typed)
  const [wanted, setWanted] = useState<number | null>(null), isDrawing = wanted !== null;
  const stopDrawing = () => { drawing.current?.stop(); drawing.current = null; setWanted(null); };
  useEffect(() => stopDrawing, [state]); // eslint-disable-line react-hooks/exhaustive-deps
  const surprise = (seed = Math.floor(Math.random() * 1_000_000)) => {
    drawing.current?.stop();
    setWanted(seed);
    drawing.current = runJob(pool, { kind: 'snowflake', seed, wish, paramsId: state.paramsId }, {
      done: (s) => { drawing.current = null; setWanted(null); setState({ ...state, seed, spec: s }, true); },
      error: (m) => {
        console.error('[snowflake] surprise failed', m);
        drawing.current = null; setWanted(null);
        toast('That variation could not make a snowflake. Try again.', { tone: 'error' });
      },
    });
  };
  const pick = useCallback((id: string) => setState({ ...now.current, spec: DESIGNS.find((d) => d.id === id)!.spec }), [setState]);

  // the 3D view has a say in the check, once it has pinned this very piece out
  const [blocked, setBlocked] = useState(true), [status, setStatus] = useState<SimStatus | null>(null);
  useEffect(() => { setStatus(null); }, [res]);
  const sim = simCheck(status, blocked), fine = res.check.ok && (!sim || sim.ok) && !res.warnings.length;

  return (
    <DesignerShell<Tab> page="snowflake" className="sf-page" kinds={kindSwitch} ready={!bad && !!res.pattern}
      onCrochet={() => open('counter')} onSave={save} more={elsewhere(open, text)}
      print={[{ label: 'The pinning template, true size', onSelect: () => printSvg(templateOf(res, title), title) }, { label: 'The pattern', onSelect: () => setPaper('pattern') }, { label: 'The chart', onSelect: () => setPaper('chart') }]}
      piece={{ label: 'The snowflake', name: title, line: `${res.stats.rounds} rounds, about ${cm(res.stats.diameterMm)} across`,
        picture: <div className="sf-stage" data-stale={stale || undefined} data-low={[5, 7, 9, 10, 11, 12].includes(res.spec.points) || undefined}><SnowPreview shape={res.shape} size="100%" pins outline label={`${title}, as it should look when pinned out`} /></div>,
        busy: isDrawing ? { words: 'Drawing a snowflake…', alone: true, stop: stopDrawing, stopLabel: 'Stop drawing and keep this snowflake' } : undefined,
        bad: bad ? 'cannot be made' : fine ? undefined : 'needs a look' }}
      surprise={{ onClick: () => surprise(), busy: isDrawing }} history={{ undo, redo }}
      notes={<>
        {bad && <div className="sf-bad" role="alert">
          <p><Icon name="alert" size={16} /> <span><strong>This snowflake cannot be made.</strong> The picture and the pattern are of the last one that could. Your settings are kept, so you can change them.</span></p>
          <p className="ds-small">{made.error}</p>
          <div className="sf-line"><Button size="sm" onClick={() => surprise()}>Another variation</Button>{undo && <Button size="sm" onClick={undo}>Undo the last change</Button>}<Button size="sm" onClick={() => setState(initialSnow)}>Start over</Button></div>
        </div>}
        <FrozenNote chosen={shown} />
        <Check res={res} sim={sim} />
      </>}
      designs={<Designs now={designShown(spec)} onPick={pick} />}
      tab={tab} onTab={setTab} tabs={[
        { id: 'change', label: TAB_WORDS.change, panel: <Controls state={state} res={res} patch={patch} setSpec={setSpec} title={title}>
          <Lucky state={state} patch={patch} wanted={wanted} onNumber={surprise} />
          <Ideas state={state} patch={patch} wish={wish} seen={tab === 'change'} open={ideas} />
        </Controls> },
        { id: 'pattern', label: TAB_WORDS.pattern, panel: read.current && <Written res={res} params={params} text={text} terms={terms} thread={thread} bad={bad} onTemplate={() => setTab('template')} /> },
        { id: 'chart', label: TAB_WORDS.chart, panel: tab === 'chart' && <Chart res={res} params={params} /> },
        { id: 'template', label: 'Template', panel: tab === 'template' && <Template res={res} title={title} /> },
        { id: '3d', label: '3D', panel: tab === '3d' && <In3D res={res} params={params} blocked={blocked} onBlocked={setBlocked} status={status} onStatus={setStatus} sim={sim} /> },
      ]}
      how={<>
        <p>Small pointed lace motifs in crochet thread: a flat centre and body, then arms with picot, trefoil or bobble tips and side branches.</p>
        <p>The centre and body are sized so that they should lie flat. The arms are pointed, so they are judged instead by the shape they should take when they are pinned out. The picture shows that shape, and the template is there to print and pin to.</p>
        <p>The 3D tab works out how the thread settles: pinned out, or as it comes off the hook. Surprise me draws a random variation in the style you set.</p>
        <p>Sizes are estimated from typical stitch sizes, not measured.</p>
      </>}>
      {paper && <OnPaper onDone={printed}>{paper === 'pattern' ? <PatternSheet res={res} params={params} text={text} terms={terms} title={title} thread={thread} /> : <ChartPaper res={res} params={params} terms={terms} title={title} />}</OnPaper>}
    </DesignerShell>
  );
}
