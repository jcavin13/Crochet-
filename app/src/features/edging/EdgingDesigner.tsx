/** The edging designer (#/edging): a strip worked lengthwise in rows (a heading, body rows, a finishing row), or crosswise in short rows, with the repeat worked out so that every row divides evenly and keeps the strip's length. */
import { useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import { compilePattern } from '@/app/coreApi';
import { DesignerShell, elsewhere, KindRow, TAB_WORDS } from '@/app/DesignerShell';
import { useFrozenText } from '@/app/frozen/frozen';
import type { GeneratorCall } from '@/app/frozen/key';
import edgingTexts from '@/app/frozen/texts/edging';
import { useDesignText, usePageTerms, usePageWords } from '@/app/pageTerms';
import { listOnly, useUndo } from '@/app/useUndo';
import { GEN_LATEST, edgingPresetById, generateEdging, planRows, solveRepeat, type EdgingKind, type EdgingPreset, type EdgingSpec } from '@/core/edging';
import type { ParamSet } from '@/core/params';
import { FrozenNote } from '@/features/designer/contract';
import { useSaveOpen } from '@/features/designer/DoilyDesigner';
import { DesignError, guarded } from '@/features/designer/guard';
import { Paper } from '@/features/designer/Paper';
import { useDesignYarn } from '@/features/designer/yarn';
import { useWaiting } from '@/features/designer/useMade';
import { EdgingControls, type OpenRow } from './EdgingControls';
import { Designs } from './EdgingDesigns';
import { EdgingPicture, printPicture } from './EdgingPicture';
import { About, BeforeYouStart, ChartPaper, ChartTab, In3D, partOf, PatternSheet, sizeLine, Warnings, Written } from './EdgingResults';
import { initialState, paramsOf, surprise, type EdgingUiState } from './state';
import { lying, notesOf, rowsByLayer, swatchOf, titleOf } from './swatch';

/** What to make, each with a small drawing: the side one sews on is straight. */
const pic = (d: string) => `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 36 36" fill="none" stroke="#b5573f" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="${d}"/></svg>`)}`;
const KINDS = [
  { key: 'edging', label: 'Edging', pic: pic('M6 25h24M6 20h24M6 20a4 5.5 0 0 1 8 0a4 5.5 0 0 1 8 0a4 5.5 0 0 1 8 0') },
  { key: 'insertion', label: 'Insertion', pic: pic('M6 11h24M6 25h24M6 25l4-14l4 14l4-14l4 14l4-14l4 14') },
] as const;

export type EdgingTab = 'change' | 'pattern' | 'chart' | 'sim';
export function EdgingDesigner({ state, setState: store, tab: first = 'change' }: { state: EdgingUiState; setState: (s: EdgingUiState) => void; /** the tab to begin with */ tab?: EdgingTab }) {
  // every change on the page is a step for Undo, "Surprise me" and a premade design too
  const { set: setState, undo, redo } = useUndo(state, store, listOnly);
  const [tab, setTab] = useState<EdgingTab>(first), [paper, setPaper] = useState<'pattern' | 'chart' | null>(null), printed = useCallback(() => setPaper(null), []);
  const [open, setOpen] = useState<OpenRow>(null), [whole, setWhole] = useState(false);
  const stateRef = useRef(state); stateRef.current = state;
  const copy = usePageWords('edging'), late = useDeferredValue(state), terms = usePageTerms('edging', state.spec.terms), random = state.mode === 'random';
  // (the designer writes US terms, whatever the page shows: the same design, the same frozen text)
  const deferred = useMemo<EdgingUiState>(() => (late.spec.terms === 'UK' ? { ...late, spec: { ...late.spec, terms: undefined } } : late), [late]);
  const params: ParamSet = useMemo(() => paramsOf(deferred.paramsId), [deferred.paramsId]);
  // a design the generator cannot make shows a notice and the last design that worked, instead of
  // crashing the page on every visit (the state is saved)
  const lastGood = useRef<{ spec: EdgingSpec; result: ReturnType<typeof generateEdging> } | null>(null);
  const made = useMemo(() => guarded(
    () => ({ spec: deferred.spec, result: generateEdging(deferred.spec, params) }),
    () => lastGood.current ?? { spec: initialState.spec, result: generateEdging(initialState.spec, params) },
  ), [deferred.spec, params]);
  useEffect(() => { if (!made.error) lastGood.current = made.value; }, [made]);
  const { result, spec: shownSpec } = made.value, swatch = useMemo(() => swatchOf(shownSpec, result.stats, params), [shownSpec, result.stats, params]);
  const call = useMemo<GeneratorCall>(() => ({ generator: 'edging', input: { spec: shownSpec, params } }), [shownSpec, params]);
  // a preset opens from its frozen text (data/presets), anything else from the generator
  const shown = useFrozenText(call, result.text, edgingTexts), text = useDesignText(shown.text, terms), title = titleOf(text) ?? 'Your edging';
  // (yarn and chart are those of the text that is shown, also where today's designer would write it a little differently)
  const pattern = useMemo(() => (shown.differs && !shown.latest ? compilePattern(shown.text).pattern : undefined) ?? result.pattern, [shown.differs, shown.latest, shown.text, result.pattern]);
  const { save, open: openIn } = useSaveOpen(text, { call, entry: shown.latest ? undefined : shown.entry }), yarn = useDesignYarn(pattern, params);
  /** the pattern of a change is worked out on the page, in a few hundredths of a second: longer only for a long strip on a slow phone */
  const waiting = useWaiting(late !== state) !== undefined, ready = !made.error && !waiting && !!pattern && !!text;

  // an edit (anything but the title) is a new design: it is written by the latest
  // generator; a saved design opens as it was made (spec.gen) until it is changed
  const setSpec = (p: Partial<EdgingSpec>, extra: Partial<EdgingUiState> = {}) => setState({
    ...state, ...extra, spec: { ...state.spec, ...p, ...(Object.keys(p).some((k) => k !== 'title') ? { gen: GEN_LATEST } : {}) },
  });
  const build = (p: Partial<EdgingSpec>) => setSpec(p, { presetId: undefined, mode: 'build' });
  /** Another design in the place of this one: no row of it is open. */
  const load = useCallback((s: EdgingUiState) => { setOpen(null); setState(s, true); }, [setState]);
  const pickDesign = useCallback((p: EdgingPreset) => { const s = stateRef.current; load({ ...s, mode: 'presets', presetId: p.id, spec: { ...p.spec, ...(s.spec.terms ? { terms: s.spec.terms } : {}) } }); }, [load]);
  const pickKind = (kind: string) => {
    const { spec } = state; if (kind === spec.kind) return;
    setOpen(null);
    build({ kind: kind as EdgingKind, ...(kind === 'edging' && !spec.edge ? { edge: { kind: 'scallops' } } : {}), ...(kind === 'insertion' && spec.length.mode === 'frame' ? { length: { mode: 'repeats', repeats: result.stats.repeats || 8 } } : {}) });
  };
  // what the solver picked for each layer (shown on the "auto" choices)
  const chosen = useMemo(() => {
    const { layers, rows } = planRows(state.spec);
    try { return solveRepeat(state.spec.heading, layers, rows.map((r) => r.layer), state.spec.kind === 'insertion').layers.map((l) => l.params); } catch { return []; }
  }, [state.spec]);

  /** the rows that are being looked at among the settings, tinted in the picture */
  const looked = useMemo(() => {
    if (open === null || tab !== 'change' || shownSpec.crosswise) return undefined;
    const at = rowsByLayer(result), rows = open === 'heading' ? (at.heading ? [at.heading] : []) : open === 'edge' ? at.last.rows : [...(at.body[open]?.rows ?? []), ...(at.body[open]?.again ?? []).filter((r) => !r.auto)];
    return rows.map((r) => r.number);
  }, [open, tab, shownSpec, result]);
  const how = lying(result), part = partOf(swatch, result), preset = random || !state.presetId ? undefined : edgingPresetById(state.presetId);
  const toRows = () => { setTab('chart'); requestAnimationFrame(() => requestAnimationFrame(() => document.getElementById('eg-check')?.scrollIntoView({ block: 'start' }))); };

  return (
    <DesignerShell<EdgingTab> page="edging" className="eg-page" ready={ready}
      kinds={<KindRow label="What to make" items={KINDS} now={state.spec.kind} onPick={pickKind} />}
      onCrochet={() => openIn('counter')} first={{ key: how.bad || result.notes.length ? `edging: ${title}` : 'edging', title: 'Before the first row', body: <BeforeYouStart result={result} params={params} copy={copy} /> }}
      print={[{ label: 'The pattern', onSelect: () => setPaper('pattern') }, { label: 'The chart', onSelect: () => setPaper('chart') }]}
      onSave={save} more={elsewhere(openIn, text)}
      piece={{ label: shownSpec.kind === 'insertion' ? 'The insertion' : 'The edging', name: title, line: made.error ? 'The edging before' : how.bad || !pattern ? sizeLine(result) : `${how.words} · ${sizeLine(result)}`,
        picture: <div className="eg-stage" data-old={!!made.error || undefined}><EdgingPicture swatch={swatch} params={params} rows={looked} label={`Chart of ${title}${part ? `: ${part.charAt(0).toLowerCase()}${part.slice(1)}` : ''}`} /></div>,
        corner: part && <span className="eg-stage__part">{part}</span>,
        busy: waiting ? { words: 'working it out…' } : undefined,
        bad: made.error ? 'cannot be made' : !pattern ? 'cannot be written' : how.bad ? how.words : undefined }}
      surprise={{ onClick: () => load(surprise(state, Math.floor(Math.random() * 1_000_000))) }}
      history={{ undo, redo }}
      notes={<>
        {made.error && <DesignError message={made.error} says="The picture and the pattern are of the last edging that worked. Your settings are kept, so you can change them."
          onNewSeed={random ? () => load(surprise(state, state.seed + 1)) : undefined} onUndo={undo} onStartOver={() => load(initialState)} />}
        <FrozenNote chosen={shown} />
        {!made.error && <Warnings list={result.warnings} copy={copy} onRows={result.rows.length ? toRows : undefined} />}
        {!made.error && <About blurb={preset?.blurb} notes={notesOf(result)} copy={copy} />}
      </>}
      designs={<Designs now={random ? undefined : state.presetId} onPick={pickDesign} copy={copy} />}
      tab={tab} onTab={setTab} tabs={[
        { id: 'change', label: TAB_WORDS.change, panel: <EdgingControls state={state} result={result} title={title} chosen={chosen} build={build} setSpec={setSpec} open={open} onOpen={setOpen} copy={copy}
          onYarn={(paramsId) => setState({ ...state, paramsId })} onSeed={(n) => { setOpen(null); setState(surprise(state, n)); }} /> },
        { id: 'pattern', label: TAB_WORDS.pattern, panel: tab === 'pattern' && <Written result={result} params={params} text={text} terms={terms} yarn={yarn} copy={copy} ready={ready} waiting={waiting} /> },
        { id: 'chart', label: TAB_WORDS.chart, panel: tab === 'chart' && <ChartTab result={result} swatch={swatch} pattern={pattern} params={params} copy={copy} whole={whole} onWhole={setWhole} /> },
        { id: 'sim', label: '3D view', panel: tab === 'sim' && <In3D swatch={swatch} params={params} /> },
      ]}
      how={<>
        <p>An edging has one straight side to sew on; an insertion is straight on both sides, to set between two pieces of cloth. Start from a design, press Surprise me, or change any row yourself.</p>
        <p>Lengthwise, a strip is worked in a few long rows: a heading row on the foundation chain, body rows, and a finishing row. The repeat is worked out so that every row divides evenly and keeps the length of the strip. Crosswise, short rows go across the strip, and it grows until it is long enough.</p>
        <p>The picture is the chart of a few repeats, so that the stitches can be made out. The whole length is under “Chart”.</p>
        <p>Surprise me draws a heading, one to three body rows and a finishing row. The number of a variation gives the same edging only in this version of the app, so save the pattern to keep it.</p>
        <p>Sizes come from usual stitch sizes for the yarn you choose, so they are estimates, not measurements.</p>
      </>}>
      {paper && <Paper mark="eg-printing" onDone={printed}>{paper === 'chart' ? <ChartPaper result={result} swatch={swatch} params={params} text={text} terms={terms} />
        : <PatternSheet picture={printPicture(swatch, params)} part={part} result={result} params={params} text={text} terms={terms} yarn={yarn} copy={copy} />}</Paper>}
    </DesignerShell>
  );
}
