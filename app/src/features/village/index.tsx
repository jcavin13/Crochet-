// The tiny village (#/village). ?ready=<id> begins with one of the ready villages, ?number=<n> with that village of "Surprise me".
import { useCallback, useEffect, useMemo, useRef } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useInPageTerms } from '@/app/pageTerms';
import { randomVillage, READY } from '@/core/village';
import { usePersistentState } from '@/store';
import '@/features/designer/designer.css';
import '@/features/hats/hats.css';
import '@/features/sim/sim.css';
import '@/features/animals/animals.css';
import { cleanState, initialVillage, VILLAGE_KEY, type VillageState } from './state';
import { VillagePage } from './VillagePage';
import './village.css';

const INITIAL = initialVillage(READY[0].make());

export default function Village() {
  const [raw, setRaw, hydrated] = usePersistentState<VillageState>(VILLAGE_KEY, INITIAL), [params, setParams] = useSearchParams(), ready = params.get('ready'), number = params.get('number');
  // what comes from storage is read with care; what this page made itself is taken as it is
  const ours = useRef(new WeakSet<VillageState>()), state = useInPageTerms('village', useMemo(() => (raw === INITIAL || ours.current.has(raw) ? raw : cleanState(raw, INITIAL)), [raw]));
  const setState = useCallback((s: VillageState) => { ours.current.add(s); setRaw(s); }, [setRaw]);
  const wanted = ready ?? number, done = useRef<string | null>(null);
  useEffect(() => {
    if (!wanted) done.current = null;
    if (!hydrated || !wanted || done.current === wanted) return;
    done.current = wanted;
    const one = READY.find((r) => r.id === ready)?.make() ?? (number && /^\d{1,9}$/.test(number) ? randomVillage(+number) : null);
    if (one) setState({ ...state, view: 'make', begun: true, village: one, ...(params.get('at') === 'day' ? { evening: false } : params.get('at') === 'evening' ? { evening: true } : {}) });
    const next = new URLSearchParams(params); next.delete('ready'); next.delete('number'); next.delete('at'); setParams(next, { replace: true });
  }, [hydrated, wanted, ready, number, params, setParams, setState, state]);
  if (!hydrated || wanted) return <div className="shell-loading" role="progressbar" aria-label="Loading"><span /></div>;
  return <VillagePage state={state} setState={setState} />;
}
