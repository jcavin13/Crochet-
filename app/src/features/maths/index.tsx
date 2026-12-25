// Mathematical pieces (#/maths). ?piece=<name> starts with that piece, ?saved=<id> opens one saved from here in My patterns again.
import { useCallback, useEffect, useMemo, useRef } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useInPageTerms } from '@/app/pageTerms';
import { PIECES, type PieceId } from '@/core/maths';
import { useLibrary, usePersistentState } from '@/store';
import { toast } from '@/ui';
import '@/features/designer/designer.css';
import '@/features/hats/hats.css';
import '@/features/sim/sim.css';
import '@/features/animals/animals.css';
import { MathsDesigner } from './MathsDesigner';
import { cleanMaths, initialMaths, pick, savedMaths, STATE_KEY, type MathsState } from './state';
import './maths.css';

const INITIAL = initialMaths();
export default function MathsPage() {
  const [raw, setRaw, hydrated] = usePersistentState<MathsState>(STATE_KEY, INITIAL), [params, setParams] = useSearchParams(), id = params.get('saved'), wanted = params.get('piece');
  const records = useLibrary((s) => s.records), library = useLibrary((s) => s.hydrated), ours = useRef(new WeakSet<MathsState>());
  // what comes from storage is read with care; what this page made itself is taken as it is
  const state = useInPageTerms('maths', useMemo(() => (raw === INITIAL || ours.current.has(raw) ? raw : cleanMaths(raw)), [raw]));
  const setState = useCallback((s: MathsState) => { ours.current.add(s); setRaw(s); }, [setRaw]), done = useRef<string | null>(null);
  useEffect(() => {
    const link = id ? `saved ${id}` : wanted ? `piece ${wanted}` : null;
    if (!link) done.current = null;
    if (!hydrated || !link || done.current === link || (id && !library)) return;
    done.current = link;
    const s = id ? savedMaths(records[id]?.design, state) : PIECES.includes(wanted as PieceId) ? pick(state, wanted as PieceId) : null;
    if (s) setState(s); else toast(id ? 'This saved pattern was not made on this page.' : 'There is no piece of that name here.', { tone: 'error' });
    const next = new URLSearchParams(params); next.delete('saved'); next.delete('piece'); setParams(next, { replace: true });
  }, [hydrated, library, id, wanted, records, params, setParams, setState, state]);
  if (!hydrated || id || wanted) return <div className="shell-loading" role="progressbar" aria-label="Loading"><span /></div>;
  return <MathsDesigner state={state} setState={setState} />;
}
