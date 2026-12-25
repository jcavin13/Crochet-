// Motif designer page (#/motifs): Design | Layout tabs (?tab=layout). The shell owns the working
// design (persisted, versioned), generates it, and hands it to both tabs; the Layout tab can send a
// motif back to the Design tab, with a request to re-solve its edge so it joins its neighbours.
import { useCallback, useDeferredValue, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { DesignerHeader, type DesignerHeaderProps } from '@/app/DesignerHeader';
import { useDesignText, usePageTerms } from '@/app/pageTerms';
import { Page, Tabs, toast } from '@/ui';
import { MY_MOTIFS_KEY, usePersistentState } from '@/store';
import { toastWhenStateSaved } from '@/app/savedToast';
import { paramSetById, paramsFile } from '@/core/params';
import { designMotif, matchEdge, MOTIF_PRESETS, type DesignResult, type MotifDesign } from '@/core/motif';
import { LayoutTab, type MotifEditRequest } from './layout/LayoutTab';
import { DesignTab } from './design/DesignTab';
import { STATE_KEY, bakeTarget, cleanSpec, initialState, migrateState, type MotifUiState } from './design/state';
import { useMotifs } from './useMotifs';
import type { GeneratorCall } from '@/app/frozen/key';
import { useFrozenText } from '@/app/frozen/frozen';
import motifTexts from '@/app/frozen/texts/motif';
import { compilePattern } from '@/core/notation';
import { TextureSheet } from './draw/TextureSheet';
import { useSaveOpen } from '@/features/designer/DoilyDesigner';
import '@/features/designer/designer.css';
import './design/motif.css';

type Tab = 'design' | 'layout';
export type MotifHeadButtons = Pick<DesignerHeaderProps, 'start' | 'surprise' | 'history'>;

export function useMotifDesign(state: MotifUiState): { design: DesignResult; stale: boolean; params: ReturnType<typeof paramSetById> & object; call: GeneratorCall } {
  const deferred = useDeferredValue(state);
  const params = useMemo(() => paramSetById(deferred.paramsId) ?? paramSetById(paramsFile.default_set) ?? paramsFile.sets[0], [deferred.paramsId]);
  // (the designer writes US terms, whatever the page shows: a motif goes into My motifs and into layouts as it is)
  const asked = useMemo(() => (deferred.spec.terms === 'UK' ? { ...deferred.spec, terms: undefined } : deferred.spec), [deferred.spec]);
  const { design, call } = useMemo(() => {
    // the call that made the design shown (what a frozen preset is looked up by)
    const callOf = (spec: MotifUiState['spec']): GeneratorCall => ({ generator: 'motif', input: { spec, params } });
    try { return { design: designMotif(asked, params), call: callOf(asked) }; } catch (e) {
      console.warn('[motif] design failed', e);
      const d = designMotif(initialState.spec, params);
      d.warnings.unshift(`This design could not be made (${(e as Error).message}); showing the classic granny square instead.`);
      return { design: d, call: callOf(initialState.spec) };
    }
  }, [asked, params]);
  return { design, stale: deferred !== state, params, call };
}

export default function MotifPage() {
  const [sp, setSp] = useSearchParams();
  const tab: Tab = sp.get('tab') === 'layout' ? 'layout' : 'design';
  const setTab = useCallback((t: Tab) => {
    setSp((p) => { const q = new URLSearchParams(p); if (t === 'design') q.delete('tab'); else q.set('tab', t); return q; });
    window.scrollTo({ top: 0 });
  }, [setSp]);
  const [raw, setRaw, hydrated] = usePersistentState<unknown>(STATE_KEY, initialState);
  const state = useMemo(() => migrateState(raw), [raw]);
  const setState = useCallback((s: MotifUiState | ((p: MotifUiState) => MotifUiState)) => setRaw((p: unknown) => (typeof s === 'function' ? s(migrateState(p)) : s)), [setRaw]);
  const { design: liveDesign, stale, params, call } = useMotifDesign(state);
  // a preset opens from its frozen text (data/presets), anything else from the generator; every
  // consumer below (preview, notation, My motifs, the layout) gets the text shown
  const shown = useFrozenText(call, liveDesign.text, motifTexts);
  const design = useMemo(() => (shown.text === liveDesign.text ? liveDesign : { ...liveDesign, text: shown.text, pattern: compilePattern(shown.text).pattern }), [liveDesign, shown.text]);
  // ?preset=<id> (links, screenshots) loads a preset; &view=chart shows the symbol chart
  useEffect(() => {
    if (!hydrated) return;
    const id = sp.get('preset'), view = sp.get('view');
    if (!id && !view) return;
    const p = id ? MOTIF_PRESETS.find((x) => x.id === id) : undefined;
    setState((s) => ({ ...s, ...(p ? { spec: p.spec, presetId: p.id, editingId: undefined, targetNote: undefined } : {}), ...(view === 'chart' || view === 'art' ? { view } : {}) }));
    setSp((q) => { const n = new URLSearchParams(q); n.delete('preset'); n.delete('view'); return n; }, { replace: true });
  }, [hydrated, sp, setSp, setState]);

  const current = useMemo<MotifDesign>(() => ({ ...design, id: state.editingId ?? 'current' }), [design, state.editingId]);
  // (D5) the same Save / "Open in…" header actions as the other designers, for the motif's pattern
  // (the same text and source the Design tab saves; "Save to my motifs" stays in Preview & pattern)
  const terms = usePageTerms('motifs', state.spec.terms), text = useDesignText(design.text, terms);
  const { actions } = useSaveOpen(text, { call, entry: shown.latest ? undefined : shown.entry });

  const saved = useMotifs();
  /** "Use in a layout →": the motif is saved first (a project refers to saved motifs by id), then the Layout tab puts it in the first slot kind it fits. */
  const [useReq, setUseReq] = useState<{ id: string; n: number } | undefined>();
  const onUseInLayout = useCallback(async () => {
    let id = state.editingId;
    if (!id) {
      const rec = await saved.save({ ...design, spec: state.spec });
      id = rec.id!;
      setState((s) => ({ ...s, editingId: id }));
      void toastWhenStateSaved(MY_MOTIFS_KEY, `Saved “${design.title}” to My motifs so the project can keep it`);
    }
    setUseReq({ id, n: Date.now() });
    setTab('layout');
  }, [state.editingId, state.spec, design, saved, setState, setTab]);

  const onEditMotif = useCallback((d: MotifDesign, req?: MotifEditRequest, project?: string) => {
    let spec = cleanSpec(d.spec);
    let note: string | undefined;
    if (!spec) {
      const preset = MOTIF_PRESETS.find((p) => p.spec.shape === d.shape) ?? MOTIF_PRESETS[0];
      spec = preset.spec;
      toast(`“${d.title}” is a sample, not a motif made here — opened the ${preset.label.toLowerCase()} instead.`);
    }
    if (req) {
      try {
        const P = paramSetById(d.paramsId) ?? params;
        const m = matchEdge({ ...design, spec } as MotifDesign, { stitchesPerSide: req.stitchesPerSide, sideMm: req.matchSideMm }, P);
        spec = bakeTarget(spec, m);
        note = `Re-solved to ${req.stitchesPerSide} stitches per side so it joins ${req.matchTo}${req.reason ? ` (${req.reason})` : ''}: ${m.target.message}`;
      } catch (e) { note = `Could not re-solve the edge: ${(e as Error).message}`; }
    }
    setState((s) => ({
      ...s, spec: spec!, presetId: undefined, editingId: d.id && !d.id.startsWith('sample') && d.id !== 'current' ? d.id : s.editingId, targetNote: note,
      paramsId: paramSetById(d.paramsId) ? d.paramsId : s.paramsId, returnTo: project ? { tab: 'layout', project } : undefined,
    }));
    setTab('design');
  }, [design, params, setState, setTab]);

  /** Back from a round trip: the edited motif is written to My motifs (the project refers to it there), then the Layout tab. */
  const onBackToLayout = useCallback(async () => {
    if (state.editingId) {
      await saved.save({ ...design, id: state.editingId, spec: state.spec });
      toast(`Updated “${design.title}” in My motifs — the layout uses the new edge`);
    }
    setState((s) => ({ ...s, returnTo: undefined }));
    setTab('layout');
  }, [state.editingId, state.spec, design, saved, setState, setTab]);

  if (sp.get('sheet') === 'textures') return <Page wide className="mo-page"><TextureSheet /></Page>;

  /** The shared header and the two tabs, with what the open tab puts on the buttons. */
  const head = (buttons: MotifHeadButtons) => (
    <>
      <DesignerHeader page="motifs" kind={tab === 'design' ? state.spec.shape : undefined} actions={tab === 'design' ? actions : undefined} {...buttons}
        how={<>
          <p>Design one motif — granny square, hexagon, triangle, octagon, circle — round by round, every round worked out to lie flat. Then lay copies out into a blanket, scarf or bunting: the Layout tab.</p>
          <p>Sizes come from typical stitch sizes for the yarn you choose, so they are estimates, not measurements.</p>
        </>} />
      <Tabs<Tab> className="mo-tabs" label="Motifs" value={tab} onChange={setTab} tabs={[{ id: 'design', label: 'Design' }, { id: 'layout', label: 'Layout' }]} />
    </>
  );
  return (
    <Page wide className="dz-page mo-page">
      {tab === 'design'
        ? <DesignTab head={head} state={state} setState={setState} hydrated={hydrated} design={design} text={text} terms={terms} call={call} frozen={shown} stale={stale} params={params} onUseInLayout={() => void onUseInLayout()} onBackToLayout={() => void onBackToLayout()} />
        : <LayoutTab head={head} current={current} onEditMotif={onEditMotif} useRequest={useReq} onUsed={() => setUseReq(undefined)} />}
    </Page>
  );
}
