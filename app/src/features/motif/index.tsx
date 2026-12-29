// Granny squares (#/motifs): one square, or squares laid out (?tab=layout), each in the shared page (app/DesignerShell). This file owns the
// working design (persisted, versioned), generates it, and hands it to both; the layout can send a motif back to be changed, with a
// request to work its edge out again so that it joins its neighbours.
import { useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { KindRow } from '@/app/DesignerShell';
import { useDesignText, usePageTerms } from '@/app/pageTerms';
import { Page, toast } from '@/ui';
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
import { pictureOf } from './pictures';
import '@/features/designer/designer.css';
import './design/motif.css';

type Tab = 'design' | 'layout';

export function useMotifDesign(state: MotifUiState): { design: DesignResult; /** why it could not be made: `design` is the classic granny square then */ failed?: string; stale: boolean; params: ReturnType<typeof paramSetById> & object; call: GeneratorCall } {
  const deferred = useDeferredValue(state);
  const params = useMemo(() => paramSetById(deferred.paramsId) ?? paramSetById(paramsFile.default_set) ?? paramsFile.sets[0], [deferred.paramsId]);
  // (the designer writes US terms, whatever the page shows: a motif goes into My motifs and into layouts as it is)
  const asked = useMemo(() => (deferred.spec.terms === 'UK' ? { ...deferred.spec, terms: undefined } : deferred.spec), [deferred.spec]);
  const { design, call, failed } = useMemo((): { design: DesignResult; call: GeneratorCall; failed?: string } => {
    // the call that made the design shown (what a frozen preset is looked up by)
    const callOf = (spec: MotifUiState['spec']): GeneratorCall => ({ generator: 'motif', input: { spec, params } });
    try { return { design: designMotif(asked, params), call: callOf(asked) }; } catch (e) {
      console.warn('[motif] design failed', e);
      return { design: designMotif(initialState.spec, params), call: callOf(initialState.spec), failed: (e as Error).message };
    }
  }, [asked, params]);
  return { design, failed, stale: deferred.spec !== state.spec || deferred.paramsId !== state.paramsId, params, call };
}

export default function MotifPage() {
  const [sp, setSp] = useSearchParams();
  const tab: Tab = sp.get('tab') === 'layout' ? 'layout' : 'design';
  const setTab = useCallback((t: Tab) => {
    setSp((p) => { const q = new URLSearchParams(p); if (t === 'design') q.delete('tab'); else q.set('tab', t); return q; });
    window.scrollTo({ top: 0 });
  }, [setSp]);
  const [raw, setRaw, hydrated] = usePersistentState<unknown>(STATE_KEY, initialState);
  // (the design is made anew only when it is another one: not when the picture is changed or it is saved)
  const last = useRef<MotifUiState['spec'] | undefined>(undefined);
  const state = useMemo(() => { const s = migrateState(raw); if (last.current && JSON.stringify(last.current) === JSON.stringify(s.spec)) s.spec = last.current; else last.current = s.spec; return s; }, [raw]);
  const setState = useCallback((s: MotifUiState | ((p: MotifUiState) => MotifUiState)) => setRaw((p: unknown) => (typeof s === 'function' ? s(migrateState(p)) : s)), [setRaw]);
  const { design: liveDesign, failed, stale, params, call } = useMotifDesign(state);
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
  const terms = usePageTerms('motifs', state.spec.terms), text = useDesignText(design.text, terms);

  const saved = useMotifs();
  /** "Use in a layout →": the motif is saved first (a project refers to saved motifs by id), then the Layout tab puts it in the first slot kind it fits. */
  const [useReq, setUseReq] = useState<{ id: string; n: number } | undefined>();
  const onUseInLayout = useCallback(async () => {
    let id = state.editingId;
    if (!id) {
      const rec = await saved.save({ ...design, spec: state.spec });
      id = rec.id!;
      setState((s) => ({ ...s, editingId: id }));
      void toastWhenStateSaved(MY_MOTIFS_KEY, `Saved “${design.title}” to My motifs, so that the layout can keep it`);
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
      toast(`“${d.title}” is a sample and stays as it is. This is the ${preset.label.toLowerCase()}, to make one like it.`);
    }
    if (req) {
      try {
        const P = paramSetById(d.paramsId) ?? params;
        const m = matchEdge({ ...design, spec } as MotifDesign, { stitchesPerSide: req.stitchesPerSide, sideMm: req.matchSideMm }, P);
        spec = bakeTarget(spec, m);
        note = `Worked out again with ${req.stitchesPerSide} stitches along a side, to join ${req.matchTo}: ${m.target.message}`;
      } catch (e) { note = `Its edge could not be worked out again: ${(e as Error).message}`; }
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
      toast(`“${design.title}” updated in My motifs. The layout uses it as it is now`);
    }
    setState((s) => ({ ...s, returnTo: undefined }));
    setTab('layout');
  }, [state.editingId, state.spec, design, saved, setState, setTab]);

  if (sp.get('sheet') === 'textures') return <Page wide className="mo-page"><TextureSheet /></Page>;

  const kinds = <KindRow label="One square, or squares laid out" now={tab} items={[
    { key: 'design', label: 'One square', to: '/motifs', pic: pictureOf('classic-granny') }, { key: 'layout', label: 'Squares laid out', to: '/motifs?tab=layout', pic: pictureOf('layout-cushion') },
  ]} />;
  const how = <>
    <p><strong>One square</strong> is made round by round: a granny square, a hexagon, a triangle, an octagon or a circle, every round worked out to lie flat. <strong>Squares laid out</strong> puts them together into a blanket, a scarf or bunting, with the joins, the border and the yarn for all of it.</p>
    <p>“Use in a layout” takes the square on the page along. In a layout, tap a square and “Change this one” to work on it, then go back.</p>
    <p>Sizes come from usual stitch sizes for the yarn you choose, so they are estimates, not measurements.</p>
  </>;
  return tab === 'design'
    ? <DesignTab kinds={kinds} how={how} state={state} setState={setState} design={design} failed={failed} text={text} terms={terms} call={call} frozen={shown} stale={stale || !hydrated} params={params} onUseInLayout={() => void onUseInLayout()} onBackToLayout={() => void onBackToLayout()} />
    : <LayoutTab kinds={kinds} how={how} current={current} onEditMotif={onEditMotif} useRequest={useReq} onUsed={() => setUseReq(undefined)} />;
}
