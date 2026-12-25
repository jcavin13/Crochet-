// The lace shawl designer (#/shawls). ?saved=<id> opens a shawl saved from here in My patterns again, ?design=<id> one of the designs.
import { useCallback, useEffect, useMemo, useRef } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useInPageTerms } from '@/app/pageTerms';
import '@/features/balls/balls.css';
import '@/features/designer/designer.css';
import '@/features/hats/hats.css';
import '@/features/ornaments/ornaments.css';
import '@/features/sim/sim.css';
import { useLibrary, usePersistentState } from '@/store';
import { toast } from '@/ui';
import { ShawlDesigner } from './ShawlDesigner';
import './shawls.css';
import { cleanShawls, initialShawls, savedState, SHAWLS_KEY, styleOf, withStyle, type ShawlsState } from './state';

const INITIAL = initialShawls();

export default function ShawlsPage() {
  const [raw, setRaw, hydrated] = usePersistentState<ShawlsState>(SHAWLS_KEY, INITIAL), [params, setParams] = useSearchParams(), navigate = useNavigate(), id = params.get('saved'), wanted = params.get('design');
  const records = useLibrary((s) => s.records), library = useLibrary((s) => s.hydrated);
  // what comes from storage is read with care; what this page made itself is taken as it is (a name half typed)
  const ours = useRef(new WeakSet<ShawlsState>()), state = useInPageTerms('shawls', useMemo(() => (raw === INITIAL || ours.current.has(raw) ? raw : cleanShawls(raw)), [raw]));
  const setState = useCallback((s: ShawlsState) => { ours.current.add(s); setRaw(s); }, [setRaw]), latest = useRef(state); latest.current = state;
  // what was on the page before a design was opened from elsewhere: Undo goes back to it
  const before = useRef<ShawlsState | undefined>(undefined), opened = useRef<string | null>(null);
  useEffect(() => {
    if (!hydrated || !library || !id) return;
    const s = savedState(records[id]?.design, latest.current);
    if (s) { before.current = latest.current; setState(s); } else toast('This saved pattern was not made on this page.', { tone: 'error' });
    navigate('/shawls', { replace: true });
  }, [hydrated, library, id, records, navigate, setState]);
  useEffect(() => {
    if (!wanted) opened.current = null;
    // (once for each link: the state changes before the address does, and this runs again)
    if (!hydrated || !wanted || opened.current === wanted) return;
    opened.current = wanted;
    const s = styleOf(wanted);
    if (s) { before.current = latest.current; setState(withStyle({ ...latest.current, mine: {} }, s)); } else toast('There is no design of that name here.', { tone: 'error' });
    const next = new URLSearchParams(params); next.delete('design'); setParams(next, { replace: true });
  }, [hydrated, wanted, params, setParams, setState]);
  if (!hydrated || id || wanted) return <div className="shell-loading" role="progressbar" aria-label="Loading"><span /></div>;
  return <ShawlDesigner state={state} setState={setState} before={before.current} />;
}
