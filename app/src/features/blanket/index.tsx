// Blanket design studio (#/blanket): rectangles in rows with borders, blankets worked in the round,
// and motif blankets (planner). The design itself runs in a Web Worker (useDesign).
// #/blanket?demo=<id> loads one of the example designs (demos.ts); ?made=rect|round|motif chooses the way of making it, as step 1 does.
import { useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import { usePersistentState } from '@/store';
import { initialState, migrateState, type BlanketState } from './state';
import { Studio } from './Studio';
import { changeMotifs } from './motifSize';
import { DEMO_BY_ID } from './demos';
import './blanket.css';

export default function BlanketPage() {
  const [raw, setRaw, hydrated] = usePersistentState<BlanketState>('blanket:state', initialState);
  const [params, setParams] = useSearchParams();
  const demo = params.get('demo');
  useEffect(() => {
    if (!hydrated || !demo) return;
    const d = DEMO_BY_ID[demo];
    if (d) setRaw({ ...migrateState(raw), spec: d.spec, step: d.step ?? 0 });
    const next = new URLSearchParams(params);
    next.delete('demo');
    setParams(next, { replace: true });
  }, [hydrated, demo]); // eslint-disable-line react-hooks/exhaustive-deps
  const made = params.get('made');
  useEffect(() => {
    if (!hydrated || !made) return;
    const s = migrateState(raw);
    if (made === 'rect' || made === 'round' || made === 'motif') setRaw({ ...s, spec: changeMotifs(s.spec, { construction: made }), step: 0 });
    const next = new URLSearchParams(params);
    next.delete('made');
    setParams(next, { replace: true });
  }, [hydrated, made]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!hydrated || made || (demo && DEMO_BY_ID[demo])) return <div className="shell-loading" role="progressbar" aria-label="Loading"><span /></div>;
  return <Studio state={migrateState(raw)} setState={setRaw} />;
}
