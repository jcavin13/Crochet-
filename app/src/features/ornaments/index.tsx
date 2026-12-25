// The lace shapes (#/ornaments/tree, bell, egg, icicle, angel, lantern): one page with the lace balls, which keep their own address (#/balls).
// #/ornaments alone leads to the shape that was looked at last. ?saved=<id> opens a design saved from here in My patterns again, ?design=<id> one
// of the designs.
import { useCallback, useEffect, useMemo, useRef } from 'react';
import { Navigate, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useInPageTerms } from '@/app/pageTerms';
import { formStyle, SHAPES, type Shape } from '@/core/form';
import '@/features/balls/balls.css';
import '@/features/designer/designer.css';
import '@/features/hats/hats.css';
import '@/features/sim/sim.css';
import { useLibrary, usePersistentState } from '@/store';
import { toast } from '@/ui';
import { FormDesigner } from './FormDesigner';
import { pathOf, ShapeBar, useLastShape } from './ShapeBar';
import { cleanOrnaments, initialOrnaments, ORNAMENTS_KEY, savedShape, shapeOf, styleState, type OrnamentsState, type ShapeState } from './state';
import './ornaments.css';

const INITIAL = initialOrnaments();
const Loading = () => <div className="shell-loading" role="progressbar" aria-label="Loading"><span /></div>;

export default function OrnamentsPage() {
  const { shape: name } = useParams(), [params] = useSearchParams(), [last, , ready] = useLastShape(), shape = SHAPES.find((s) => s === name);
  if (shape) return <OneShape shape={shape} />;
  if (params.get('saved')) return <OneShape shape="tree" />;
  return ready ? <Navigate to={pathOf(last === 'ball' || SHAPES.includes(last) ? last : 'ball')} replace /> : <Loading />;
}

function OneShape({ shape }: { shape: Shape }) {
  const [raw, setRaw, hydrated] = usePersistentState<OrnamentsState>(ORNAMENTS_KEY, INITIAL), [params, setParams] = useSearchParams(), navigate = useNavigate(), id = params.get('saved'), wanted = params.get('design');
  const records = useLibrary((s) => s.records), library = useLibrary((s) => s.hydrated);
  // what comes from storage is read with care; what this page made itself is taken as it is (a name half typed)
  const ours = useRef(new WeakSet<OrnamentsState>()), state = useInPageTerms('ornaments', useMemo(() => (raw === INITIAL || ours.current.has(raw) ? raw : cleanOrnaments(raw)), [raw]));
  const setState = useCallback((s: OrnamentsState) => { ours.current.add(s); setRaw(s); }, [setRaw]), latest = useRef(state); latest.current = state;
  const one = useMemo(() => shapeOf(state, shape), [state, shape]), setOne = useCallback((s: ShapeState) => setState({ ...latest.current, of: { ...latest.current.of, [s.design.shape]: s } }), [setState]);
  useEffect(() => {
    if (!hydrated || !library || !id) return;
    const s = savedShape(records[id]?.design, latest.current);
    if (s) setState(s.state); else toast('This saved pattern was not made on this page.', { tone: 'error' });
    navigate(pathOf(s?.shape ?? shape), { replace: true });
  }, [hydrated, library, id, records, navigate, setState, shape]);
  // what was on the page before a design was opened from elsewhere: Undo goes back to it
  const before = useRef<ShapeState | undefined>(undefined), opened = useRef<string | null>(null);
  useEffect(() => {
    if (!wanted) opened.current = null;
    // (once for each link: the state changes before the address does, and this runs again)
    if (!hydrated || !wanted || opened.current === wanted) return;
    opened.current = wanted;
    const s = formStyle(wanted);
    if (s?.design.shape === shape) { before.current = shapeOf(latest.current, shape); setOne(styleState(s)); } else toast('There is no design of that name here.', { tone: 'error' });
    const next = new URLSearchParams(params); next.delete('design'); setParams(next, { replace: true });
  }, [hydrated, wanted, params, setParams, setOne, shape]);
  if (!hydrated || id || wanted) return <Loading />;
  return <FormDesigner key={shape} state={one} setState={setOne} before={before.current?.design.shape === shape ? before.current : undefined} top={<ShapeBar now={shape} />}
    units={state.units} onUnits={(units) => setState({ ...latest.current, units })} terms={state.terms} />;
}
