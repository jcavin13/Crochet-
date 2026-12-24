// The lace ball designer (#/balls). #/balls?saved=<id> opens a ball saved from it in My patterns again.
import { useCallback, useEffect, useMemo, useRef } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useLibrary, usePersistentState } from '@/store';
import { toast } from '@/ui';
import '@/features/designer/designer.css';
import '@/features/hats/hats.css';
import '@/features/sim/sim.css';
import { BallDesigner } from './BallDesigner';
import { STATE_KEY, cleanBallsState, initialBallsState, savedBall, type BallsState } from './state';
import './balls.css';

const INITIAL = initialBallsState();

export default function BallsPage() {
  const [raw, setRaw, hydrated] = usePersistentState<BallsState>(STATE_KEY, INITIAL), [params, setParams] = useSearchParams(), id = params.get('saved');
  const records = useLibrary((s) => s.records), library = useLibrary((s) => s.hydrated);
  // what comes from storage is read with care; what this page made itself is taken as it is (a name half typed)
  const ours = useRef(new WeakSet<BallsState>());
  const state = useMemo(() => (raw === INITIAL || ours.current.has(raw) ? raw : cleanBallsState(raw)), [raw]);
  const setState = useCallback((s: BallsState) => { ours.current.add(s); setRaw(s); }, [setRaw]);
  useEffect(() => {
    if (!hydrated || !library || !id) return;
    const s = savedBall(records[id]?.design, state);
    if (s) setState(s); else toast('This saved pattern was not made with the lace ball designer.', { tone: 'error' });
    const next = new URLSearchParams(params); next.delete('saved'); setParams(next, { replace: true });
  }, [hydrated, library, id, records, params, setParams, setState, state]);
  if (!hydrated || id) return <div className="shell-loading" role="progressbar" aria-label="Loading"><span /></div>;
  return <BallDesigner state={state} setState={setState} />;
}
