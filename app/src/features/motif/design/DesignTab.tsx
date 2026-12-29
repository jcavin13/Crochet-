// One square (or hexagon, triangle, octagon, circle), round by round and with colours, in the shared page (app/DesignerShell): the piece is
// the square drawn as fabric, or its chart; under it the premade ones; then its settings, the pattern, the chart, how it joins, yarn, the saved ones.
import { useCallback, useMemo, useRef, useState, type ReactNode } from 'react';
import { DesignerShell, elsewhere, TAB_WORDS } from '@/app/DesignerShell';
import { NOT_SAVED, toastWhenStateSaved } from '@/app/savedToast';
import type { FrozenChoice } from '@/app/frozen/frozen';
import type { GeneratorCall } from '@/app/frozen/key';
import { useUndo } from '@/app/useUndo';
import { randomMotif, type DesignResult, type MotifSpec } from '@/core/motif';
import type { ParamSet } from '@/core/params';
import { FrozenNote } from '@/features/designer/contract';
import { saveDesignText, useSaveOpen } from '@/features/designer/DoilyDesigner';
import { Paper } from '@/features/designer/Paper';
import { useDesignYarn } from '@/features/designer/yarn';
import { MY_MOTIFS_KEY, useCopy, useLibrary, type Terms } from '@/store';
import { Button, Icon, SegmentedControl, toast } from '@/ui';
import { useMotifs } from '../useMotifs';
import { Controls } from './Controls';
import { colouredNow } from './live';
import { BeforeYouStart, Chart, ChartPaper, Join, NoteList, Picture, PrintSheet, Saved, Written, Yarn, type MotifTab } from './Results';
import { Designs, LuckyFold } from './Start';
import { cleanSpec, initialState, type MotifUiState } from './state';
import { lying, many, shapeName, sideWords, sizeWords } from './words';

export interface DesignTabProps {
  /** one square, or squares laid out */ kinds: ReactNode; how: ReactNode;
  state: MotifUiState;
  setState: (s: MotifUiState | ((p: MotifUiState) => MotifUiState)) => void;
  design: DesignResult; /** it could not be made: `design` is another one */ failed?: string;
  /** its pattern in the terms of the page */
  text: string; terms: Terms;
  /** the generator call that made the design (kept with a saved pattern) */
  call?: GeneratorCall;
  /** the frozen-preset choice for the text shown (app/frozen) */
  frozen?: FrozenChoice;
  /** what is shown is not yet the design of the settings */ stale: boolean;
  params: ParamSet;
  onUseInLayout: () => void;
  /** after an edit asked for by the layout: save and return there */
  onBackToLayout: () => void;
  /** the tab to begin with */ tab?: MotifTab;
}
/** What is not a change of the design: which picture is looked at, and what it was saved as. */
const quiet = (a: MotifUiState, b: MotifUiState) => { const bare = (s: MotifUiState) => JSON.stringify([s.spec, s.paramsId, s.presetId]); return bare(a) === bare(b); };

export function DesignTab({ kinds, how, state, setState, design, failed, text, terms, call, frozen, stale, params, onUseInLayout, onBackToLayout, tab: first = 'change' }: DesignTabProps) {
  const { set, undo, redo } = useUndo<MotifUiState>(state, setState, quiet), copy = useCopy(), now = useRef(state); now.current = state;
  const [tab, setTab] = useState<MotifTab>(first), [selected, setSelected] = useState<number | null>(null), [upTo, setUpTo] = useState<number | null>(null), roundsRef = useRef<HTMLDivElement>(null);
  const [paper, setPaper] = useState<'pattern' | 'chart' | null>(null), noPaper = useCallback(() => setPaper(null), []);
  const { spec } = state;

  /** A change of the design; `alone`: a step of its own for Undo, however quickly it follows. */
  const commit = useCallback((next: MotifSpec, extra: Partial<MotifUiState> = {}, alone = false) => set({ ...now.current, presetId: undefined, targetNote: undefined, ...extra, spec: cleanSpec(next) ?? next }, alone), [set]);
  const fresh = () => { setSelected(null); setUpTo(null); };
  const draw = (seed = Math.floor(Math.random() * 1_000_000)) => { commit(randomMotif(seed, { shape: spec.shape, rounds: [4, 7], version: 6, params }), { seed }, true); fresh(); };

  const painted = colouredNow(spec, design), dress = JSON.stringify([painted.bands.map((b) => b.colorKey), painted.palette]);
  const art = useMemo<DesignResult>(() => ({ ...design, bands: painted.bands }), [design, dress]), palette = useMemo(() => painted.palette, [dress]); // eslint-disable-line react-hooks/exhaustive-deps
  const problems = design.extras.diagnostics.length, ready = !stale && !failed && !!design.pattern && !problems, lies = lying(design), rounds = design.rounds?.length ?? 0;
  const yarn = useDesignYarn(design.pattern, params), title = /^title: (.*)$/m.exec(text)?.[1] ?? design.title;

  const saved = useMotifs(), source = { call, entry: frozen?.latest ? undefined : frozen?.entry }, { open } = useSaveOpen(text, source);
  /** Kept twice: in My motifs, to be changed and laid out, and its pattern in My patterns. */
  const save = async (another = false) => {
    const id = another ? undefined : state.editingId, before = id ? saved.motifs.find((m) => m.id === id) : undefined, rec = await saved.save({ ...design, id, spec });
    setState((s) => ({ ...s, editingId: rec.id }));
    const lib = useLibrary.getState();
    if (!Object.values(lib.records).some((r) => r.origin === 'designer' && r.text === text)) saveDesignText(text, source);
    if (!(await useLibrary.getState().flush())) { toast(NOT_SAVED, { tone: 'error', ms: 8000 }); return; }
    // what was written over can be had back beside the new one
    const both = before && before.text !== design.text ? { ms: 8000, action: { label: 'Keep both', onClick: () => { void saved.save(before); void saved.save({ ...design, id: undefined, spec }).then((r) => setState((s) => ({ ...s, editingId: r.id }))); } } } : undefined;
    void toastWhenStateSaved(MY_MOTIFS_KEY, before ? `“${design.title}” updated in My motifs. Its pattern is in My patterns` : 'Saved to My motifs, and its pattern to My patterns', both);
  };
  /** To the settings of a round, wherever on the page it was tapped. */
  const toRound = (source: number) => {
    setSelected(source); setTab('change');
    requestAnimationFrame(() => {
      const box = roundsRef.current, fold = box?.closest('details'); if (!box || !fold) return;
      fold.open = true; const name = box.querySelectorAll<HTMLElement>('.dz-round')[source]?.querySelector<HTMLElement>('.dz-round__main'); name?.scrollIntoView({ block: 'start' }); name?.focus({ preventScroll: true });
    });
  };
  const back = state.returnTo ? onBackToLayout : undefined;

  return (
    <DesignerShell<MotifTab> page="motifs" className="mo-page" kinds={kinds} how={how} ready={ready}
      onCrochet={() => open('counter')} first={{ key: 'motifs', body: <BeforeYouStart design={design} params={params} /> }}
      print={[{ label: 'The pattern', onSelect: () => setPaper('pattern') }, { label: 'The chart', onSelect: () => setPaper('chart') }]} onSave={() => void save()}
      more={[...elsewhere(open, text), 'separator', ...(back ? [{ label: 'Back to the layout', icon: 'grid' as const, onSelect: back }] : [{ label: 'Use in a layout', icon: 'grid' as const, onSelect: onUseInLayout }])]}
      piece={{ label: `The ${shapeName(design.shape)}`, name: title, picture: <Picture view={state.view} design={art} palette={palette} params={params} />,
        corner: <SegmentedControl<'art' | 'chart'> label="Picture" value={state.view} onChange={(view) => setState((s) => ({ ...s, view }))} options={[{ value: 'art', label: 'Colours' }, { value: 'chart', label: 'Chart' }]} />,
        line: <>{lies.bad ? '' : `${lies.words}, `}{sizeWords(design)}<span className="mo-rounds-word">, {many(rounds, 'round')}, {copy(sideWords(design))}</span></>,
        bad: failed ? 'cannot be made' : problems ? 'has a problem' : lies.bad ? 'does not lie flat' : undefined }}
      surprise={{ onClick: () => draw() }} history={{ undo, redo }}
      notes={<>
        {state.returnTo && <div className="mo-back" role="status">
          <Icon name="grid" size={18} />
          <span className="small">You are changing it for the layout <b>“{state.returnTo.project}”</b>. {state.targetNote ? copy(state.targetNote) : 'When you go back, the layout uses the changed one.'}</span>
          <Button size="sm" variant="primary" icon="chevron-left" onClick={onBackToLayout}>Back to the layout</Button>
        </div>}
        {failed && <div className="dz-error" role="alert">
          <p><Icon name="alert" size={16} /> <strong>This design could not be made.</strong> The picture and the pattern are of the classic granny square. Your settings are kept.</p>
          <p className="small muted dz-error__msg">{failed}</p>
          <div className="dz-error__actions">{undo && <Button size="sm" onClick={undo}>Undo the last change</Button>}<Button size="sm" onClick={() => { commit(initialState.spec, { presetId: initialState.presetId }, true); fresh(); }}>Start over</Button></div>
        </div>}
        {frozen && <FrozenNote chosen={frozen} />}
        {!failed && design.warnings.length > 0 && <NoteList list={design.warnings} />}
      </>}
      designs={<Designs now={state.presetId} onPick={(p) => { commit(p.spec, { presetId: p.id, editingId: undefined }, true); fresh(); }} />}
      tab={tab} onTab={setTab} tabs={[
        { id: 'change', label: TAB_WORDS.change, panel: <Controls state={state} design={design} params={params} palette={palette} saved={saved.motifs} commit={commit} onYarn={(paramsId) => set({ ...now.current, paramsId })} selected={selected} onSelect={setSelected} roundsRef={roundsRef}
          surprise={<LuckyFold shape={spec.shape} seed={state.seed} drawn={spec.seed === state.seed} onDraw={draw} />} /> },
        { id: 'pattern', label: TAB_WORDS.pattern, panel: tab === 'pattern' && <Written design={design} text={text} terms={terms} params={params} yarn={yarn} presetId={state.presetId} ready={ready} problems={stale ? 0 : problems} /> },
        { id: 'chart', label: TAB_WORDS.chart, panel: tab === 'chart' && <Chart design={design} params={params} at={Math.max(0, Math.min(rounds - 1, upTo ?? rounds - 1))} onAt={(i) => setUpTo(i >= rounds - 1 ? null : i)} onRound={toRound} /> },
        { id: 'join', label: 'Join', panel: tab === 'join' && <Join design={art} palette={palette} params={params} onUse={onUseInLayout} back={back} /> },
        { id: 'yarn', label: 'Yarn', panel: tab === 'yarn' && <Yarn design={design} params={params} /> },
        { id: 'saved', label: 'Saved', panel: tab === 'saved' && <Saved saved={saved} current={state.editingId} onAnother={ready ? () => void save(true) : undefined} onOpen={(m) => {
          const s = cleanSpec(m.spec);
          if (!s) { toast('This one was kept without its design, so it cannot be changed here.', { tone: 'error' }); return; }
          commit(s, { editingId: m.id, presetId: undefined }, true); fresh(); setTab('change'); window.scrollTo({ top: 0 });
        }} /> },
      ]}>
      {paper && <Paper mark="mo-printing" onDone={noPaper}>{paper === 'pattern' ? <PrintSheet design={art} text={text} terms={terms} params={params} yarn={yarn} palette={palette} /> : <ChartPaper design={design} params={params} terms={terms} title={title} />}</Paper>}
    </DesignerShell>
  );
}
