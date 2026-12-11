// Pixel grid pattern editor (#/pixel): tapestry, C2C, filet, and relief on rect & round grids.
// Supports #/pixel?saved=<id> to reopen a saved pixel grid from My patterns (E5).
import { useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useLibrary, usePersistentState } from '@/store';
import { toast } from '@/ui';
import { PixelEditor } from './PixelEditor';
import { initialPixelState, migratePixelState, restoreSavedPixelState, type PixelEditorState } from './state';
import './pixel.css';

const INITIAL_STATE = initialPixelState();

export default function PixelPage() {
  const [raw, setRaw, hydrated] = usePersistentState<PixelEditorState>('pixel:state', INITIAL_STATE);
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

  if (!hydrated || (savedId && !libHydrated)) {
    return (
      <div className="shell-loading" role="progressbar" aria-label="Loading">
        <span />
      </div>
    );
  }
  return <PixelEditor state={migratePixelState(raw)} setState={setRaw} />;
}
