/** The shawl pinned out, in yarn: the app's own Blocked view, drawn from the result the page has worked out already (trial.ts). */
import { useEffect, useMemo, useState } from 'react';
import type { Pattern } from '@/core/graph';
import type { Measures, ShawlColor } from '@/core/shawl';
import { SimView } from '@/features/sim/SimView';
import { Icon } from '@/ui';
import type { Known } from './useShawl';

/** The stage is this much wider than high (shawls.css). */
export const ASPECT = 16 / 9;
/** How near the camera stands, times the usual, so that the shawl fills the stage: the usual distance shows a ball round the whole piece. */
export function nearness({ span, depth, rise }: Measures): number {
  const w = span, h = depth + rise, ball = Math.sqrt(w * w + h * h) / 2;
  return Math.min(1, (1.12 * Math.max(h, w / ASPECT)) / (2.17 * ball));
}

export default function OnBoard({ one, colors, pins, onDrawn }: { one: Known; colors: readonly ShawlColor[]; pins: boolean; onDrawn: (frame: Known['frame']) => void }) {
  const [reset, setReset] = useState(0);
  // (the colours come from the page: another colour does not mean working the shawl out again)
  const pattern = useMemo<Pattern>(() => ({ ...one.pattern, meta: { ...one.pattern.meta, palette: (one.pattern.meta.palette ?? []).map((p, k) => ({ ...p, ...colors[k] })) } }), [one.pattern, JSON.stringify(colors)]); // eslint-disable-line react-hooks/exhaustive-deps
  const [ready, setReady] = useState(false), near = nearness(one.sheet.size), frame = one.frame;
  // (the yarn is drawn a moment after the places are there)
  useEffect(() => { if (!ready) return; const t = setTimeout(() => onDrawn(frame), 300); return () => clearTimeout(t); }, [ready, frame, onDrawn]);
  return (
    <div className="lb-3d">
      <SimView pattern={pattern} params={one.params} blocked look="yarn" solved={frame} distance={near} showPins={pins} resetViewKey={reset} onStatus={(s) => { if (s.block?.flat) setReady(true); }} />
      <button type="button" className="lb-reset" aria-label="Reset the view" title="Reset the view" onClick={() => setReset((n) => n + 1)}><Icon name="cube" size={18} /></button>
    </div>
  );
}
