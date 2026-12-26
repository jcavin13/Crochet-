// The animal page (#/animals). #/animals?animal=<name> starts with that animal, #/animals?saved=<id> opens one saved from it in My patterns again.
import { useCallback, useEffect, useMemo, useRef } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useInPageTerms } from '@/app/pageTerms';
import { SPECIES, type Species } from '@/core/animal';
import { useLibrary, usePersistentState } from '@/store';
import { toast } from '@/ui';
import '@/features/designer/designer.css';
import '@/features/hats/hats.css';
import '@/features/sim/sim.css';
import { AnimalDesigner } from './AnimalDesigner';
import { STATE_KEY, cleanAnimalsState, initialAnimalsState, pick, savedAnimal, type AnimalsState } from './state';
import './animals.css';

const INITIAL = initialAnimalsState();

export default function AnimalsPage() {
  const [raw, setRaw, hydrated] = usePersistentState<AnimalsState>(STATE_KEY, INITIAL), [params, setParams] = useSearchParams(), id = params.get('saved'), wanted = params.get('animal');
  const records = useLibrary((s) => s.records), library = useLibrary((s) => s.hydrated);
  // what comes from storage is read with care; what this page made itself is taken as it is (a name half typed)
  const ours = useRef(new WeakSet<AnimalsState>());
  const state = useInPageTerms('animals', useMemo(() => (raw === INITIAL || ours.current.has(raw) ? raw : cleanAnimalsState(raw)), [raw]));
  const setState = useCallback((s: AnimalsState) => { ours.current.add(s); setRaw(s); }, [setRaw]);
  // (once for each link: the state changes before the address does, and this runs again)
  const done = useRef<string | null>(null);
  // the animal that was being made before a link opened another one: Undo goes back to it
  const before = useRef<AnimalsState | undefined>(undefined);
  useEffect(() => {
    const link = id ? `saved ${id}` : wanted ? `animal ${wanted}` : null;
    if (!link) done.current = null;
    if (!hydrated || !link || done.current === link || (id && !library)) return;
    done.current = link;
    const s = id ? savedAnimal(records[id]?.design, state) : SPECIES.includes(wanted as Species) ? pick(state, wanted as Species) : null;
    if (s) { before.current = state.begun ? state : undefined; setState(s); } else toast(id ? 'This saved pattern was not made with the animal designer.' : 'There is no animal of that name here.', { tone: 'error' });
    const next = new URLSearchParams(params); next.delete('saved'); next.delete('animal'); setParams(next, { replace: true });
  }, [hydrated, library, id, wanted, records, params, setParams, setState, state]);
  if (!hydrated || id || wanted) return <div className="shell-loading" role="progressbar" aria-label="Loading"><span /></div>;
  return <AnimalDesigner state={state} setState={setState} before={before.current} />;
}
