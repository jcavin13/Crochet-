// Name snowflakes (#/names). ?saved=<id> opens one saved from here in My patterns again. A name is never put into the address.
import { useCallback, useEffect, useMemo, useRef } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useInPageTerms } from '@/app/pageTerms';
import '@/features/balls/balls.css';
import '@/features/designer/designer.css';
import '@/features/designer/snowflake/snowflake.css';
import '@/features/hats/hats.css';
import '@/features/sim/sim.css';
import { useLibrary, usePersistentState } from '@/store';
import { toast } from '@/ui';
import { NamePage } from './NamePage';
import './names.css';
import { cleanNames, EXAMPLE, familyNames, initialNames, MOST_NAMES, NAMES_KEY, savedState, type NamesState } from './state';
import { useFamily, useName } from './useNames';

const INITIAL = initialNames();

export default function NamesRoute() {
  const [raw, setRaw, hydrated] = usePersistentState<NamesState>(NAMES_KEY, INITIAL), [params] = useSearchParams(), navigate = useNavigate(), id = params.get('saved');
  const records = useLibrary((s) => s.records), library = useLibrary((s) => s.hydrated);
  const ours = useRef(new WeakSet<NamesState>()), state = useInPageTerms('names', useMemo(() => (raw === INITIAL || ours.current.has(raw) ? raw : cleanNames(raw)), [raw])), latest = useRef(state); latest.current = state;
  const setState = useCallback((s: NamesState) => { ours.current.add(s); setRaw(s); }, [setRaw]);
  useEffect(() => {
    if (!hydrated || !library || !id) return;
    const s = savedState(records[id]?.design, latest.current);
    if (s) setState(s); else toast('This saved pattern was not made on this page.', { tone: 'error' });
    navigate('/names', { replace: true });
  }, [hydrated, library, id, records, navigate, setState]);
  if (!hydrated || id) return <div className="shell-loading" role="progressbar" aria-label="Loading"><span /></div>;
  return <Here state={state} setState={setState} />;
}

function Here({ state, setState }: { state: NamesState; setState: (s: NamesState) => void }) {
  const names = useMemo(() => familyNames(state.family).slice(0, MOST_NAMES), [state.family]);
  return <NamePage state={state} setState={setState} it={useName(state.name.trim() ? state.name : EXAMPLE, state)} family={useFamily(names)} />;
}
