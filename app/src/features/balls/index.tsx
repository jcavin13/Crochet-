// The lace ball designer (#/balls). #/balls?saved=<id> opens a ball saved from it in My patterns again, #/balls?design=<id> one of the
// designs (the cards on Home).
import { useCallback, useEffect, useMemo, useRef } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useInPageTerms } from '@/app/pageTerms';
import { useLibrary, usePersistentState } from '@/store';
import { toast } from '@/ui';
import '@/features/designer/designer.css';
import '@/features/hats/hats.css';
import '@/features/sim/sim.css';
import { BallDesigner } from './BallDesigner';
import { STATE_KEY, cleanBallsState, initialBallsState, openDesign, savedBall, type BallsState } from './state';
import './balls.css';

const INITIAL = initialBallsState();

export default function BallsPage() {
  const [raw, setRaw, hydrated] = usePersistentState<BallsState>(STATE_KEY, INITIAL), [params, setParams] = useSearchParams(), id = params.get('saved'), wanted = params.get('design');
  const records = useLibrary((s) => s.records), library = useLibrary((s) => s.hydrated);
  // what comes from storage is read with care; what this page made itself is taken as it is (a name half typed)
  const ours = useRef(new WeakSet<BallsState>());
  const state = useInPageTerms('balls', useMemo(() => (raw === INITIAL || ours.current.has(raw) ? raw : cleanBallsState(raw)), [raw]));
  const setState = useCallback((s: BallsState) => { ours.current.add(s); setRaw(s); }, [setRaw]);
  useEffect(() => {
    if (!hydrated || !library || !id) return;
    const s = savedBall(records[id]?.design, state);
    if (s) setState(s); else toast('This saved pattern was not made with the lace ball designer.', { tone: 'error' });
    const next = new URLSearchParams(params); next.delete('saved'); setParams(next, { replace: true });
  }, [hydrated, library, id, records, params, setParams, setState, state]);
  // what was on the page before a design was opened from elsewhere: Undo goes back to it
  const before = useRef<BallsState | undefined>(undefined), opened = useRef<string | null>(null);
  useEffect(() => {
    if (!wanted) opened.current = null;
    // (once for each link: the state changes before the address does, and this runs again)
    if (!hydrated || !wanted || opened.current === wanted) return;
    opened.current = wanted;
    const s = openDesign(wanted, state);
    if (s) { before.current = state; setState(s); } else toast('There is no lace ball design of that name.', { tone: 'error' });
    const next = new URLSearchParams(params); next.delete('design'); setParams(next, { replace: true });
  }, [hydrated, wanted, params, setParams, setState, state]);
  if (!hydrated || id || wanted) return <div className="shell-loading" role="progressbar" aria-label="Loading"><span /></div>;
  return <BallDesigner state={state} setState={setState} before={before.current} />;
}
