// The hat designer (#/hats).
import { useCallback, useMemo, useRef } from 'react';
import { usePersistentState } from '@/store';
import '@/features/designer/designer.css';
import { HatDesigner } from './HatDesigner';
import { STATE_KEY, cleanHatsState, initialHatsState, type HatsState } from './state';
import './hats.css';

const INITIAL = initialHatsState();

export default function HatsPage() {
  const [raw, setRaw, hydrated] = usePersistentState<HatsState>(STATE_KEY, INITIAL);
  // what comes from storage is read with care; what this page made itself is taken as it is (a name half typed)
  const ours = useRef(new WeakSet<HatsState>());
  const state = useMemo(() => (raw === INITIAL || ours.current.has(raw) ? raw : cleanHatsState(raw)), [raw]);
  const setState = useCallback((s: HatsState) => { ours.current.add(s); setRaw(s); }, [setRaw]);
  if (!hydrated) return <div className="shell-loading" role="progressbar" aria-label="Loading"><span /></div>;
  return <HatDesigner state={state} setState={setState} />;
}
