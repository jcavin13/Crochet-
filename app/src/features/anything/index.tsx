// The page "From a drawing or a model" (#/anything). #/anything?shape=star starts with that shape, #/anything?model=cat with that model.
import { useCallback, useEffect, useMemo, useRef } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useInPageTerms } from '@/app/pageTerms';
import { modelOf, shapeOf } from '@/core/anything';
import { usePersistentState } from '@/store';
import '@/features/designer/designer.css';
import '@/features/hats/hats.css';
import '@/features/sim/sim.css';
import '@/features/animals/animals.css';
import { AnyDesigner } from './AnyDesigner';
import { cleanState, initialState, picked, STATE_KEY, tried, type AnyState } from './state';
import './anything.css';

const INITIAL = initialState();

export default function AnythingPage() {
  const [raw, setRaw, hydrated] = usePersistentState<AnyState>(STATE_KEY, INITIAL), [params, setParams] = useSearchParams(), shape = params.get('shape'), model = params.get('model');
  const ours = useRef(new WeakSet<AnyState>()), state = useInPageTerms('anything', useMemo(() => (raw === INITIAL || ours.current.has(raw) ? raw : cleanState(raw)), [raw])), setState = useCallback((s: AnyState) => { ours.current.add(s); setRaw(s); }, [setRaw]);
  // (once for each link: the state changes before the address does, and this runs again)
  const done = useRef<string | null>(null), link = shape ? `shape ${shape}` : model ? `model ${model}` : null;
  useEffect(() => {
    if (!link) done.current = null;
    if (!hydrated || !link || done.current === link) return;
    done.current = link;
    if (shape && shapeOf(shape)) setState(picked(state, shape)); else if (model && modelOf(model)) setState(tried(state, model));
    const next = new URLSearchParams(params); next.delete('shape'); next.delete('model'); setParams(next, { replace: true });
  }, [hydrated, link, shape, model, params, setParams, setState, state]);
  if (!hydrated || shape || model) return <div className="shell-loading" role="progressbar" aria-label="Loading"><span /></div>;
  return <AnyDesigner state={state} setState={setState} />;
}
