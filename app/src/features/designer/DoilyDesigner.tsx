/** The doily designer (#/designer?kind=doily): a round piece of lace built round by round from the middle out, every round sized to lie flat. */
import { useCallback, useDeferredValue, useMemo, useRef, useState, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import { patternHref } from '@/app';
import { compilePattern } from '@/app/coreApi';
import { SaveOpen } from '@/app/DesignerHeader';
import { DesignerShell, elsewhere, TAB_WORDS } from '@/app/DesignerShell';
import { useFrozenText } from '@/app/frozen/frozen';
import type { GeneratorCall } from '@/app/frozen/key';
import type { FrozenEntry } from '@/app/frozen/manifest';
import doilyTexts from '@/app/frozen/texts/doily';
import { useDesignText, usePageTerms } from '@/app/pageTerms';
import { toastWhenSaved } from '@/app/savedToast';
import { listOnly, useUndo } from '@/app/useUndo';
import { doilyTemplateSvg } from '@/core/generate/snowflake';
import { YarnPanel } from '@/features/yarn/YarnPanel';
import { useLibrary } from '@/store';
import type { SavedSettings } from '@/store/types';
import { Button } from '@/ui';
import { copyShareLink, FrozenNote, savedDesign } from './contract';
import './doily.css';
import { DoilyControls } from './DoilyControls';
import { Designs, ownTitle, usePremade, type Premade } from './DoilyDesigns';
import { DoilyPicture, printPicture } from './DoilyPicture';
import { ChartPaper, ChartTab, cm, graveOf, LieNotes, lying, NoteList, PatternSheet, roundsOf, sizeLine, titleOf, Written } from './DoilyResults';
import { DesignError } from './guard';
import { isQuick, makeDoily, sizeMiss } from './make';
import { Paper } from './Paper';
import { doilySettings, initialState, madeOwn, sizeCmOf, sizeSetsRounds, type DesignerState, type Layer } from './state';
import { printSvg, TemplateCard } from './TemplateCard';
import { useMade, useWaiting } from './useMade';
import { AFTER, AfterSource, notifyLater, useCatalogue, useVintageEntry } from './vintage';
import { useDesignYarn } from './yarn';

// (what other pages take from here)
export { copyText, FlatTable, OverallBadge, overallShape, Stat } from './parts';

/**
 * Save the text a designer shows to My patterns (once per text) and return its id. The text is the
 * pattern from then on (seed contract, decision 65); the generator call is kept beside it only so
 * the design can be regenerated on request.
 */
export function saveDesignText(text: string, source?: DesignSource): string {
  const lib = useLibrary.getState();
  const existing = Object.values(lib.records).find((r) => r.origin === 'designer' && r.text === text);
  if (existing) return existing.id;
  return lib.create({ text, origin: 'designer', design: savedDesign(source?.call, source?.entry, source?.settings) }).id;
}

/** What made a designer's text: the generator call, the frozen preset it is, the page settings that drew it. */
export type DesignSource = { call?: GeneratorCall; entry?: FrozenEntry; settings?: SavedSettings };

/** Save / open-in helpers shared by the designers. `source`: the generator call that made `text`. */
export function useSaveOpen(text: string, source?: DesignSource) {
  const navigate = useNavigate();
  const saved = useRef<{ text: string; id: string } | null>(null);
  const ensureSaved = () => {
    const lib = useLibrary.getState();
    if (saved.current?.text === text && lib.records[saved.current.id]) return saved.current.id;
    const id = saveDesignText(text, source);
    saved.current = { text, id };
    return id;
  };
  const save = () => {
    const again = saved.current?.text === text || Object.values(useLibrary.getState().records).some((r) => r.origin === 'designer' && r.text === text);
    const id = ensureSaved();
    void toastWhenSaved(id, again ? 'Already in My patterns' : 'Saved to My patterns', { action: { label: 'Open', onClick: () => navigate(patternHref('editor', id)) } });
  };
  const open = (feature: string) => navigate(patternHref(feature, ensureSaved()));
  const actions = <SaveOpen onSave={save} items={[
    { label: 'Editor', icon: 'edit', onSelect: () => open('editor') },
    { label: 'Chart', icon: 'chart', onSelect: () => open('chart') },
    { label: '3D view', icon: 'cube', onSelect: () => open('sim') },
    { label: 'Counter', icon: 'counter', onSelect: () => open('counter') },
    'separator',
    { label: 'Copy share link', icon: 'copy', onSelect: () => copyShareLink(text) },
  ]} />;
  return { save, open, actions };
}

type DoilyTab = 'change' | 'pattern' | 'chart' | 'yarn' | 'blocking' | 'original';

/** What the design depends on: for rounds that are chosen, not what Surprise me would do next. */
const keyOf = (s: DesignerState, cat: boolean): string => JSON.stringify(s.mode === 'random' ? [s, cat && (!!s.random.vintage || !!s.random.like)] : [{ ...s, mode: '', random: 0 }]);
/** Under the picture, when no design came out with as many rounds as were asked for. */
function roundsMiss(s: DesignerState, made: number): string {
  if (s.mode !== 'random' || s.random.like || sizeSetsRounds(s)) return '';
  const { roundsMin: lo, roundsMax: hi } = s.random;
  return made < lo || made > hi ? `No design tried came out flat with ${lo === hi ? lo : `${lo} to ${hi}`} rounds: this one has ${made}.` : '';
}

export function DoilyDesigner({ state, setState: store, kindSwitch, tab: first = 'change' }: { state: DesignerState; setState: (s: DesignerState) => void; kindSwitch: ReactNode; /** the tab to begin with */ tab?: DoilyTab }) {
  // every change on the page is a step for Undo, "Surprise me" and a premade design too
  const { set: setState, undo, redo } = useUndo(state, store, listOnly);
  const [tab, setTab] = useState<DoilyTab>(first), [paper, setPaper] = useState<'pattern' | 'chart' | null>(null), printed = useCallback(() => setPaper(null), []);
  // the round that is open among the settings (its layer), and how far the chart is built up
  const [selected, setSelected] = useState<number | null>(null), [scrub, setScrub] = useState<number | null>(null);
  const stateRef = useRef(state); stateRef.current = state;
  const patch = useCallback((p: Partial<DesignerState>) => setState({ ...stateRef.current, ...p }), [setState]);
  /** Another design in the place of this one: no round of it is open. */
  const load = useCallback((p: Partial<DesignerState>, alone?: boolean) => { setSelected(null); setScrub(null); setState({ ...stateRef.current, ...p }, alone); }, [setState]);

  const cat = useCatalogue(), late = useDeferredValue(state), terms = usePageTerms('doily', state.terms);
  // (the designer writes US terms, whatever the page shows: the same design, the same frozen text)
  const deferred = useMemo<DesignerState>(() => (late.terms === 'US' ? late : { ...late, terms: 'US' }), [late]);
  // small designs are made during render, the rest in a worker (a 40 cm doily takes most of a minute); a design the generator cannot make
  // shows a notice and the last design that worked, instead of crashing the page on every visit (the state is saved)
  const made = useMade({ kind: 'doily', state: deferred, catalogue: !!cat }, keyOf(deferred, !!cat), isQuick(deferred), () => makeDoily(initialState));
  const { spec, result, params, call, strays } = made.value, random = state.mode === 'random';
  // a preset opens from its frozen text (data/presets), anything else from the generator
  const shown = useFrozenText(call, result.text, doilyTexts), text = useDesignText(shown.text, terms), title = titleOf(text);
  // (the drawing, the yarn and the chart are those of the text that is shown, also where today's designer would write it a little differently)
  const pattern = useMemo(() => (shown.differs && !shown.latest ? compilePattern(shown.text).pattern : undefined) ?? result.pattern, [shown.differs, shown.latest, shown.text, result.pattern]);
  /** what is shown is not what was asked for: nothing is crocheted, printed or saved from it by mistake */
  const behind = made.pending || made.stopped || !!made.error, ready = !behind && !!pattern && !result.diagnostics.length;
  const { save, open } = useSaveOpen(text, { call, entry: shown.latest ? undefined : shown.entry, settings: behind ? undefined : doilySettings(made.value.state) });
  const yarn = useDesignYarn(pattern, params), waiting = useWaiting(made.pending);

  // entry points from the Vintage collection and the Techniques view (?after=, ?like=, ?add=…)
  useVintageEntry(cat, useCallback((c: { state?: Partial<DesignerState>; layers?: Layer[]; append?: Layer[]; message?: string }) => {
    const s = stateRef.current, rounds = c.layers ?? (c.append ? [...s.rounds, ...c.append] : undefined);
    // a design loaded whole (after a vintage piece, a technique) carries only the engine it names
    // (a new design does not keep the name of the premade one before it)
    load({ ...(c.append ? { presetId: undefined } : { title: ownTitle(s) }), ...(c.layers ? { engine: undefined, drawHeights: undefined } : {}), ...(rounds ? { oval: undefined } : {}), ...c.state, ...(rounds ? { rounds } : {}) }, true);
    if (c.append) setSelected(s.rounds.length + c.append.length - 1);
    notifyLater(c.message);
  }, [load]));

  // the rounds that can be changed: the person's own, or those of the variation, which become the person's own with the first change
  const layers = random ? (spec.rounds as Layer[]) : state.rounds;
  const setLayers = (rounds: Layer[]) => patch(random ? madeOwn(spec, rounds) : { rounds, presetId: undefined });
  const opened = selected !== null ? result.rounds.find((r) => r.source === selected && !r.auto) : undefined;
  const highlight = opened && scrub === opened.number - 1 ? pattern?.graph.rounds[opened.number - 1]?.first : undefined;
  /** A round chosen in the chart or its table: the doily up to it; it is open among the settings too, unless it was only added in between. */
  const pickRound = (i: number) => { const g = result.rounds[i]; if (g && !g.auto) setSelected(g.source); setScrub(i); };
  const toRound = () => { setTab('change'); requestAnimationFrame(() => { const el = document.querySelector<HTMLElement>('.dl-rounds .dz-round[data-open="true"]'), fold = el?.closest('details'); if (fold) fold.open = true; el?.scrollIntoView({ block: 'center' }); }); };

  // (the same function from one drawing of the page to the next: the row of 119 cards is drawn again only when it changes)
  const pickDesign = useCallback((p: Premade) => load({ ...p.take(stateRef.current), mode: 'guided' }, true), [load]);
  const all = usePremade(cat), chosen = random ? undefined : all.find((p) => p.id === state.presetId), after = !random && !made.spare && !!state.presetId?.startsWith(AFTER);
  const now: DoilyTab = tab === 'original' && !after ? 'change' : tab;
  const how = lying(result), miss = behind ? [] : [random && sizeSetsRounds(state) ? sizeMiss(result.stats.diameterMm / 10, sizeCmOf(state)).trim() : '', roundsMiss(state, result.stats.rounds), strays ?? ''].filter(Boolean);
  const nothing = <p className="ds-small" role="status">{made.pending ? 'Working it out…' : 'There is no doily to show yet.'}</p>, template = () => doilyTemplateSvg(result, titleOf(result.text));

  return (
    <DesignerShell<DoilyTab> page="lace" className={after ? 'dl-page dl-page--six' : 'dl-page'} kinds={kindSwitch} ready={ready}
      onCrochet={() => open('counter')} first={{ key: result.warnings.length ? `doily: ${title}` : 'doily', body: <>
        <p>About {cm(result.stats.diameterMm)} across in {params.label}. That is an estimate from usual stitch sizes: make a swatch if the size matters.</p>
        {how.bad ? <p><strong>It does not lie flat: it {how.words}.</strong></p> : <p>{how.words}.</p>}
        {result.warnings.length > 0 && <NoteList list={result.warnings} />}</> }}
      print={[{ label: 'The pattern', onSelect: () => setPaper('pattern') }, { label: 'The chart', onSelect: () => setPaper('chart') }, { label: 'The blocking template, true size', onSelect: () => printSvg(template(), title) }]}
      onSave={save} more={elsewhere(open, text)}
      piece={{ label: 'The doily', name: made.spare ? 'Your doily' : title, line: made.spare ? 'Nothing to show yet' : made.error || made.stopped ? 'The doily before' : how.bad ? sizeLine(result) : `${how.words} · ${sizeLine(result)}`,
        picture: <div className="dl-stage" data-old={behind || undefined}>{made.spare ? nothing : pattern ? <DoilyPicture pattern={pattern} params={params} label={`Chart of ${title}, ${roundsOf(result.stats.rounds)}`} round={now === 'change' ? opened && opened.number - 1 : undefined} /> : null}</div>,
        busy: made.pending && (waiting !== undefined || made.spare) ? { alone: true, words: waitWords(waiting ?? 0), stop: made.stop, stopLabel: made.spare ? 'Stop making the doily' : 'Stop, and keep the doily before' } : undefined,
        bad: made.error ? 'cannot be made' : made.stopped ? 'stopped' : how.bad ? how.words : undefined }}
      surprise={{ busy: random && made.pending && waiting !== undefined, onClick: () => load({ mode: 'random', title: ownTitle(stateRef.current), random: { ...state.random, seed: Math.floor(Math.random() * 1_000_000), version: 9 } }, true) }}
      history={{ undo, redo }}
      notes={<>
        {made.error && <DesignError message={made.error} says={`${made.spare ? 'There is no earlier doily to show.' : 'The picture and the pattern are of the last doily that worked.'} Your settings are kept, so you can change them.`}
          onNewSeed={random ? () => patch({ random: { ...state.random, seed: state.random.seed + 1 } }) : undefined} onUndo={undo} onStartOver={() => load({ ...initialState, kind: state.kind })} />}
        {made.stopped && <div className="dz-working"><p role="status"><strong>Stopped.</strong> Your settings are kept{made.spare ? '' : '; what you see is the doily before'}.</p><Button onClick={made.again}>Make it now</Button></div>}
        {!made.spare && <FrozenNote chosen={shown} />}
        {miss.length > 0 && <ul className="dz-warn dz-strays" role="status">{miss.map((m) => <li key={m}>{m}</li>)}</ul>}
        {!behind && <LieNotes list={result.warnings} grave={graveOf(result)} />}
        {chosen && !behind && <details className="dl-about"><summary><span>{chosen.blurb}</span> <span className="ds-more">More</span></summary>
          <p>{chosen.blurb}</p>{after && <p><button type="button" className="dz-link tap-text" onClick={() => setTab('original')}>Compare it with the original</button></p>}</details>}
      </>}
      designs={<Designs all={all} now={random ? undefined : state.presetId} onPick={pickDesign} />}
      tab={now} onTab={setTab} tabs={[
        { id: 'change', label: TAB_WORDS.change, panel: <DoilyControls state={state} patch={patch} made={made.value} behind={behind} pending={made.pending} layers={layers} setLayers={setLayers} selected={selected} onSelect={setSelected} yarn={yarn} cat={cat} title={title} /> },
        { id: 'pattern', label: TAB_WORDS.pattern, panel: now === 'pattern' && (made.spare ? nothing : <Written result={result} params={params} text={text} terms={terms} yarn={yarn} repeats={call.generator === 'oval' ? undefined : spec.symmetry} ready={ready} waiting={made.pending} tried={made.work?.draw} />) },
        { id: 'chart', label: TAB_WORDS.chart, panel: now === 'chart' && (made.spare ? nothing : <ChartTab result={result} pattern={pattern} shift={call.generator === 'oval' ? 1 : 0} params={params} upto={scrub ?? undefined} onUpto={setScrub} highlight={highlight} onPick={pickRound} change={opened && scrub === opened.number - 1 ? { round: opened.number, go: toRound } : undefined} />) },
        { id: 'yarn', label: 'Yarn', panel: now === 'yarn' && (made.spare || !pattern ? nothing : <YarnPanel pattern={pattern} params={params} defaultOpen title={null} />) },
        { id: 'blocking', label: 'Blocking', panel: now === 'blocking' && (made.spare ? nothing : <TemplateCard svg={template()} title={title} disabled={!ready} note="To pin it out on: a ring at every round and a line through each repeat. Print it at 100 %; the bar must measure 5 cm." />) },
        ...(after ? [{ id: 'original' as const, label: 'Original', panel: now === 'original' && <AfterSource cat={cat} id={state.presetId!} made={pattern} /> }] : []),
      ]}
      how={<>
        <p>Start from a design, press Surprise me, or build a doily round by round from the middle out. Each round has a kind, and the app works out its chains, stitches and increases so that it should lie flat. Tap a round to see its numbers, what else would fit, and how flat each of them lies.</p>
        <p>“Add a round” tries every kind on your doily and shows those that fit, best first. A round you lock keeps its numbers when the others are worked out again.</p>
        <p>Surprise me makes a new doily from the number of a variation. The number gives the same doily only in this version of the app, so save the pattern to keep it. Change any of its rounds and it becomes your own.</p>
        <p>Sizes come from usual stitch sizes for the yarn you choose, so they are estimates, not measurements. What you get is an ordinary written pattern you can save, edit, chart and count.</p>
      </>}>
      {paper && !made.spare && <Paper mark="dl-printing" onDone={printed}>{paper === 'chart' ? <ChartPaper result={result} pattern={pattern} params={params} text={text} terms={terms} /> : <PatternSheet picture={pattern ? printPicture(pattern, params) : ''} result={result} params={params} text={text} terms={terms} yarn={yarn} />}</Paper>}
    </DesignerShell>
  );
}
/** While somebody waits: how long it has been, and that it may take a while. (Two lines beside the little picture on a phone.) */
export const waitWords = (secs: number): string => (secs < 3 ? `Making your doily…${secs ? ` ${secs} s` : ''}` : `Making it… ${secs} s. It can take a minute or more.`);
