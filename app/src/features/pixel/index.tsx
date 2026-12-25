// Pixel grid pattern editor (#/pixel): tapestry, C2C, filet, and relief on rect & round grids.
// Supports #/pixel?saved=<id> to reopen a saved pixel grid from My patterns (E5), and #/pixel?shape=round (or flat) to open
// the page on that shape, as the Flat / Round switch does: both pictures are kept.
import { useEffect, useMemo } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useInPageTerms } from '@/app/pageTerms';
import { useLibrary, usePersistentState } from '@/store';
import { toast } from '@/ui';
import { PixelEditor } from './PixelEditor';
import { switchShape } from './shapeSwitch';
import { initialPixelState, migratePixelState, resolveParams, restoreSavedPixelState, type PixelEditorState } from './state';
import './pixel.css';

const INITIAL_STATE = initialPixelState();

export default function PixelPage() {
  const [raw, setRaw, hydrated] = usePersistentState<PixelEditorState>('pixel:state', INITIAL_STATE);
  const shown = useInPageTerms('pixel', useMemo(() => migratePixelState(raw), [raw]));
  const libHydrated = useLibrary((s) => s.hydrated);
  const records = useLibrary((s) => s.records);
  const [params, setParams] = useSearchParams();
  const savedId = params.get('saved');

  useEffect(() => {
    if (!hydrated || !libHydrated || !savedId) return;
    const rec = records[savedId];
    const restored = restoreSavedPixelState(rec);
    if (restored) {
      setRaw(restored);
      toast(`Reopened “${rec.title}”`);
    } else if (rec) {
      toast('This saved pattern does not have an editable pixel grid.', { tone: 'error' });
    }
    const next = new URLSearchParams(params);
    next.delete('saved');
    setParams(next, { replace: true });
  }, [hydrated, libHydrated, savedId, records, setRaw, params, setParams]);

  const wanted = params.get('shape');
  useEffect(() => {
    if (!hydrated || !wanted) return;
    const state = migratePixelState(raw), shape = wanted === 'round' ? 'round' as const : 'rect' as const;
    if (state.grid.shape !== shape) {
      const { grid, shapePair, earlierPictures } = switchShape(state, shape, resolveParams(state.paramsId));
      setRaw({ ...state, grid, shapePair, earlierPictures });
    }
    const next = new URLSearchParams(params);
    next.delete('shape');
    setParams(next, { replace: true });
  }, [hydrated, wanted]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!hydrated || wanted || (savedId && !libHydrated)) {
    return (
      <div className="shell-loading" role="progressbar" aria-label="Loading">
        <span />
      </div>
    );
  }
  return <PixelEditor state={shown} setState={setRaw} />;
}
