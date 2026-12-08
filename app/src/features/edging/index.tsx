// Edging designer page (#/edging): an edging or insertion strip worked lengthwise in rows.
// ?preset=<id> loads a preset (links, screenshots); &pane=result opens the chart on phones.
import { useCallback, useEffect, useMemo } from 'react';
import { useSearchParams } from 'react-router-dom';
import { usePersistentState } from '@/store';
import { edgingPresetById } from '@/core/edging';
import { EdgingDesigner } from './EdgingDesigner';
import { STATE_KEY, initialState, migrateState, type EdgingUiState } from './state';
import '@/features/designer/designer.css';
import './edging.css';

export default function EdgingPage() {
  const [raw, setRaw, hydrated] = usePersistentState<unknown>(STATE_KEY, initialState);
  const state = useMemo(() => migrateState(raw), [raw]);
  const setState = useCallback((s: EdgingUiState) => setRaw(s), [setRaw]);
  const [sp, setSp] = useSearchParams();
  useEffect(() => {
    if (!hydrated) return;
    const id = sp.get('preset');
    if (!id) return;
    // hidden (replaced) ids still open, unchanged
    const p = edgingPresetById(id);
    if (p) setRaw((prev: unknown) => ({ ...migrateState(prev), mode: 'presets', presetId: p.id, spec: p.spec }));
    setSp((q) => { const n = new URLSearchParams(q); n.delete('preset'); return n; }, { replace: true });
  }, [hydrated, sp, setSp, setRaw]);
  if (!hydrated) return <div className="shell-loading" role="progressbar" aria-label="Loading"><span /></div>;
  return <EdgingDesigner state={state} setState={setState} />;
}
