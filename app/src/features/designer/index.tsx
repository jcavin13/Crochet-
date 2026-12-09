// Round lace designer page: Doily | Snowflake | Mandala. They share the layer idea, the checks and the
// save / open flow; the mandala mode is the doily designer with dense rounds and a colour per round.
import { lazy, Suspense, useEffect, useMemo } from 'react';
import { useSearchParams } from 'react-router-dom';
import { KindPicker } from './Header';
import { usePersistentState } from '@/store';
import { DoilyDesigner } from './DoilyDesigner';
import { initialSnow, initialState, migrateSnow, migrateState, type DesignerState, type Kind, type SnowState } from './state';
import { initialMandala, migrateMandala, type MandalaState } from './mandala/state';
import './designer.css';

const SnowflakeDesigner = lazy(() => import('./snowflake/SnowflakeDesigner'));
const MandalaDesigner = lazy(() => import('./mandala/MandalaDesigner'));

const Loading = () => <div className="shell-loading" role="progressbar" aria-label="Loading"><span /></div>;

export default function DesignerPage() {
  const [raw, setState, hydrated] = usePersistentState<DesignerState>('designer:state', initialState);
  const [rawSnow, setSnow, snowHydrated] = usePersistentState<SnowState>('designer:snowflake', initialSnow);
  const [rawMandala, setMandala, mandalaHydrated] = usePersistentState<MandalaState>('designer:mandala', initialMandala);
  const [params, setParams] = useSearchParams();
  const state = useMemo(() => migrateState(raw), [raw]);
  const snow = useMemo(() => migrateSnow(rawSnow), [rawSnow]);
  const mandala = useMemo(() => migrateMandala(rawMandala), [rawMandala]);
  const urlKind = params.get('kind');
  const named = urlKind === 'snowflake' || urlKind === 'doily' || urlKind === 'mandala';
  // #/designer without ?kind= opens the kind you used last; name it in the address so the page
  // title, the back button and a shared link all say which designer this is
  // (only on a bare #/designer: links that carry other parameters are left to the designer to read)
  const bare = !named && [...params.keys()].length === 0;
  useEffect(() => {
    if (hydrated && bare) setParams(new URLSearchParams({ kind: state.kind }), { replace: true });
  }, [hydrated, bare, setParams, state.kind]);
  if (!hydrated || !snowHydrated || !mandalaHydrated) return <Loading />;
  const kind: Kind = named ? (urlKind as Kind) : state.kind;
  const setKind = (k: Kind) => {
    setState({ ...state, kind: k });
    const next = new URLSearchParams(params);
    next.set('kind', k);
    next.delete('view');
    setParams(next, { replace: true });
  };
  const kindSwitch = <KindPicker value={kind} onChange={setKind} />;
  if (kind === 'mandala') {
    return (
      <Suspense fallback={<Loading />}>
        <MandalaDesigner state={mandala} setState={setMandala} kindSwitch={kindSwitch} />
      </Suspense>
    );
  }
  if (kind === 'snowflake') {
    return (
      <Suspense fallback={<Loading />}>
        <SnowflakeDesigner state={snow} setState={setSnow} kindSwitch={kindSwitch} />
      </Suspense>
    );
  }
  return <DoilyDesigner state={state} setState={setState} kindSwitch={kindSwitch} />;
}
