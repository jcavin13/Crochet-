/**
 * The mandala designer (#/designer?kind=mandala): the doily engine worked dense, textured rounds with a colour for every round, in heavier
 * yarn and larger sizes. The piece is its rings in their colours, or its chart; a colour that is chosen shows on it at once.
 */
import { useCallback, useDeferredValue, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { DesignerShell, elsewhere, TAB_WORDS } from '@/app/DesignerShell';
import { useFrozenText } from '@/app/frozen/frozen';
import type { GeneratorCall } from '@/app/frozen/key';
import mandalaTexts from '@/app/frozen/texts/mandala';
import { useDesignText, usePageTerms } from '@/app/pageTerms';
import { useUndo } from '@/app/useUndo';
import { useCopy } from '@/store';
import { Button, Icon, SegmentedControl, toast } from '@/ui';
import { FrozenNote } from '../contract';
import { useSaveOpen } from '../DoilyDesigner';
import { isQuick, makeMandala, ringsOf } from '../make';
import { Paper } from '../Paper';
import { useMade } from '../useMade';
import { useDesignYarn } from '../yarn';
import { Controls } from './Controls';
import { designById, nameForDraw, type MandalaDesign } from './designs';
import { colouredNow, stitchKey } from './live';
import { BeforeYouStart, Chart, ChartPaper, Flat, Notes, Picture, PrintSheet, Wait, Written, Yarn, type MandalaTab, type View } from './Results';
import { Designs, LuckyFold } from './Start';
import { initialMandala, mandalaParams, mandalaPresetPick, mandalaSettings, toMandalaLayers, type MandalaState } from './state';
import { inShort, liesHow, many } from './words';
import './mandala.css';

export const MANDALA_INTRO = 'A mandala here is a doily worked dense: textured rounds (ridges, crunch, moss, popcorns, front-post ribs, one-round petals) with a colour per round, in DK or worsted cotton, 20–60 cm across. Every round is sized so that it should lie flat.';
export const MANDALA_LIMITS = 'Not offered here yet: overlay and spike stitches and layered petals, which are worked down into earlier rounds. Patterns can be written with them (in the Editor); this designer does not make them yet.';

export default function MandalaDesigner({ state, setState: store, kindSwitch, tab: first = 'change' }: { state: MandalaState; setState: (s: MandalaState) => void; kindSwitch: ReactNode; /** the tab to begin with */ tab?: MandalaTab }) {
  // every change on the page is a step for Undo, "Surprise me" and a premade design too
  const { set: setState, undo, redo } = useUndo(state, store), copy = useCopy();
  const [tab, setTab] = useState<MandalaTab>(first), [view, setView] = useState<View>('rings'), [paper, setPaper] = useState<'pattern' | 'chart' | null>(null), noPaper = useCallback(() => setPaper(null), []);
  const [selected, setSelected] = useState<number | null>(null), [adding, setAdding] = useState(false), roundsRef = useRef<HTMLDivElement>(null);
  /** how far the chart is built up, from 0; Infinity: whole, also when rounds are added */
  const [upTo, setUpTo] = useState<number | null>(null);
  const now = useRef(state); now.current = state;
  const patch = useCallback((p: Partial<MandalaState>) => setState({ ...now.current, ...p }), [setState]);

  const late = useDeferredValue(state), terms = usePageTerms('mandala', state.terms);
  // (the designer writes US terms, whatever the page shows: the same design, the same frozen text)
  const deferred = useMemo<MandalaState>(() => (late.terms === 'US' ? late : { ...late, terms: 'US' }), [late]);
  const made = useMade({ kind: 'mandala', state: deferred }, JSON.stringify(deferred), isQuick(deferred), () => makeMandala(initialMandala));
  const { spec, result } = made.value, { pattern } = result, params = useMemo(() => mandalaParams(made.value.state), [made.value.state.paramsId]); // eslint-disable-line react-hooks/exhaustive-deps
  const problems = result.diagnostics.filter((d) => d.severity !== 'info').length, shows = !made.standIn && !made.stopped && !made.error;
  // the design of the settings, and nothing else, is crocheted, printed and saved
  const ready = shows && late === state && !made.pending && !!pattern && !problems, settled = shows && !made.pending && late === state;

  const call = useMemo<GeneratorCall>(() => ({ generator: 'mandala', input: { spec, params } }), [spec, params]);
  // a preset opens from its frozen text (data/presets), anything else from the generator
  const shown = useFrozenText(call, result.text, mandalaTexts), text = useDesignText(shown.text, terms), title = /^title: (.*)$/m.exec(text)?.[1] ?? 'Mandala';
  // a "surprise me" draw keeps the settings that drew it (only when the shown spec is that draw)
  const { save, open } = useSaveOpen(text, { call, entry: shown.latest ? undefined : shown.entry, settings: made.standIn ? undefined : mandalaSettings(made.value.state) });
  const yarn = useDesignYarn(pattern, params);

  const painted = colouredNow(state, made.value), dress = JSON.stringify([painted.keys, painted.palette]);
  const colours = useMemo(() => painted, [dress]); // eslint-disable-line react-hooks/exhaustive-deps
  const rings = useMemo(() => ringsOf(result.rounds, colours.hexes), [result, colours]);
  const random = state.mode === 'random', bowl = made.value.state.target.shape === 'bowl', lies = liesHow(result, bowl), sameStitches = stitchKey(state) === stitchKey(made.value.state);
  const secs = useSeconds(made.pending), [short, rounds] = inShort(result, bowl);

  const chosen = !random && selected !== null ? result.rounds.filter((r) => r.source === selected && !r.auto) : [], last = result.rounds.length - 1;
  const at = Math.max(0, Math.min(last, upTo ?? (chosen.length ? chosen[0].number - 1 : last)));
  const mark = chosen.length && tab === 'change' ? ([chosen[0].number - 1, chosen[chosen.length - 1].number - 1] as const) : undefined;
  const select = (i: number | null) => { setSelected(i); setUpTo(null); };
  /** To the settings of a round, wherever on the page it was tapped; a draw has none, so it is shown on the chart. */
  const toRound = (i: number) => {
    const r = result.rounds[i]; if (!r) return;
    if (random || r.auto) { setUpTo(i); setTab('chart'); return; }
    select(r.source); setTab('change');
    requestAnimationFrame(() => {
      const box = roundsRef.current, fold = box?.closest('details'); if (!box || !fold) return;
      fold.open = true; const line = box.querySelectorAll<HTMLElement>('.dz-round')[r.source];
      const name = line?.querySelector<HTMLElement>('.dz-round__main'); name?.scrollIntoView({ block: 'start' }); name?.focus({ preventScroll: true });
    });
  };

  const onPick = useCallback((d: MandalaDesign) => { setSelected(null); setUpTo(null); setAdding(false); patch({ ...mandalaPresetPick(d.preset), mode: 'guided' }); }, [patch]);
  const onNext = () => { setSelected(null); setUpTo(null); setAdding(false); setState({ ...now.current, mode: 'random', title: nameForDraw(now.current.title), seed: Math.floor(Math.random() * 1_000_000), surprise: 6 }, true); };
  const onEdit = () => {
    patch({ symmetry: spec.symmetry, rounds: toMandalaLayers(spec), mode: 'guided', presetId: undefined, ...(spec.mirror !== undefined ? { mirror: spec.mirror } : {}), engine: spec.engine });
    toast('Now every round can be changed.');
  };
  const wait = made.standIn && !made.stopped;

  return (
    <DesignerShell<MandalaTab> page="mandala" className="mz-page" kinds={kindSwitch} ready={ready}
      onCrochet={() => open('counter')} first={{ key: 'mandala', body: <BeforeYouStart result={result} params={params} /> }}
      print={[{ label: 'The pattern', onSelect: () => setPaper('pattern') }, { label: 'The chart', onSelect: () => setPaper('chart') }]} onSave={save} more={elsewhere(open, text)}
      piece={{ label: 'The mandala', name: title, line: made.error ? 'New settings' : made.stopped ? 'An earlier design' : /* (the size of the one before says nothing by now) */ made.pending && secs >= 1 ? '' : <>{short}<span className="mz-rounds">{rounds}</span></>,
        picture: wait ? <div className="mz-stage"><span className="mz-wait" /></div> : <Picture view={view} rings={rings} mark={mark} pattern={pattern} params={params} colours={colours} name={title} />,
        corner: <SegmentedControl<View> label="Picture" value={view} onChange={setView} options={[{ value: 'rings', label: 'Rings' }, { value: 'chart', label: 'Chart' }]} />,
        busy: made.pending ? { words: sameStitches && !wait ? 'Writing the pattern…' : secs >= 1 || wait ? 'Making your mandala…' : 'Working it out…', alone: wait, ...(secs >= 1 ? { stop: made.stop, stopLabel: 'Stop making this mandala' } : {}) } : undefined,
        bad: made.error ? 'cannot be made' : made.stopped ? 'stopped' : problems ? 'has a problem' : lies.bad }}
      surprise={{ onClick: onNext, busy: random && made.pending && !sameStitches }} history={{ undo, redo }}
      notes={<>
        {made.error && <div className="dz-error" role="alert">
          <p><Icon name="alert" size={16} /> <strong>This design could not be made. Try another variation.</strong></p>
          <p className="ds-small">The picture and the pattern are of the last design that worked. Your settings are kept, so you can change them.</p>
          <p className="small muted dz-error__msg">{made.error}</p>
          <div className="dz-error__actions">
            {random && <Button size="sm" variant="primary" onClick={() => patch({ seed: state.seed + 1 })}>Another variation</Button>}
            {undo && <Button size="sm" onClick={undo}>Undo the last change</Button>}
            <Button size="sm" onClick={() => setState(initialMandala)}>Start over</Button>
          </div>
        </div>}
        {made.stopped && <div className="mz-stopped" role="status"><p><strong>Stopped.</strong> Your settings are kept. What you see is an earlier design.</p><Button size="sm" onClick={made.again}>Make it now</Button></div>}
        {made.pending && secs >= 4 && <p className="mz-know"><Icon name="info" size={16} /> <span>A large one can take a minute or more. You can keep using the page. {[made.work?.draw ? many(made.work.draw, 'design tried', 'designs tried') : '', made.work?.plans ? many(made.work.plans, 'layout worked out', 'layouts worked out') : '', `${secs} s`].filter(Boolean).join(', ')}.</span></p>}
        {settled && <><FrozenNote chosen={shown} /><Notes result={result} mode={state.mode} onMore={() => setTab('flat')} /></>}
      </>}
      designs={<Designs now={random ? undefined : state.presetId} onPick={onPick} />}
      tab={tab} onTab={setTab} tabs={[
        { id: 'change', label: TAB_WORDS.change, panel: <Controls state={state} patch={patch} made={made.value} standIn={made.standIn} now={settled} colours={colours} params={params} yarn={yarn}
          selected={selected} onSelect={select} adding={adding} onAdding={setAdding} roundsRef={roundsRef} onEdit={onEdit} title={title} surprise={<LuckyFold state={state} patch={patch} onNext={onNext} />} /> },
        { id: 'pattern', label: TAB_WORDS.pattern, panel: wait ? <Wait /> : <Written result={result} text={text} terms={terms} params={params} yarn={yarn} colours={colours} design={random ? undefined : designById(made.value.state.presetId)} now={ready} earlier={made.stopped || !!made.error} problems={problems} bowl={bowl} /> },
        { id: 'chart', label: TAB_WORDS.chart, panel: tab === 'chart' && (wait ? <Wait /> : <Chart result={result} pattern={pattern} params={params} rings={rings} colours={colours} at={at} onAt={(i) => setUpTo(i >= last ? Infinity : i)}
          highlight={chosen.length && upTo === null ? pattern?.graph.rounds[chosen[0].number - 1]?.first : undefined} onRound={(i) => { const r = result.rounds[i]; if (!random && r && !r.auto) { setSelected(r.source); setUpTo(null); } else setUpTo(i); }} onChange={random || result.rounds[at]?.auto || (at === last && !chosen.length) ? undefined : () => toRound(at)} />) },
        { id: 'yarn', label: 'Yarn', panel: tab === 'yarn' && (wait ? <Wait /> : <Yarn result={result} pattern={pattern} params={params} yarn={yarn} colours={colours} />) },
        { id: 'flat', label: 'Flatness', panel: tab === 'flat' && (wait ? <Wait /> : <Flat result={result} pattern={pattern} colours={colours} mode={state.mode} onRound={toRound} onBuildUp={(i) => { setUpTo(i); setTab('chart'); }} />) },
      ]}
      how={<>
        <p>{copy(MANDALA_INTRO)}</p>
        <p>Start from a design, let Surprise me draw one, or build it round by round. The letters of the colours are written into the pattern, so the chart, the counter and the yarn amounts follow them.</p>
        <p>Sizes and yarn amounts are estimated from typical stitch sizes, not measured. The chart draws every stitch as its sign; the rings show the colours and the texture.</p>
        <p>{MANDALA_LIMITS}</p>
      </>}>
      {paper && <Paper mark="mz-printing" onDone={noPaper}>{paper === 'pattern' ? <PrintSheet result={result} text={text} terms={terms} params={params} yarn={yarn} colours={colours} rings={rings} bowl={bowl} />
        : pattern && <ChartPaper result={result} pattern={pattern} params={params} terms={terms} colours={colours} title={title} />}</Paper>}
    </DesignerShell>
  );
}

/** Whole seconds since `on` began. */
function useSeconds(on: boolean): number {
  const [secs, setSecs] = useState(0);
  useEffect(() => {
    if (!on) return undefined;
    setSecs(0); const from = Date.now(), t = setInterval(() => setSecs(Math.round((Date.now() - from) / 1000)), 1000);
    return () => { clearInterval(t); setSecs(0); };
  }, [on]);
  return on ? secs : 0;
}
