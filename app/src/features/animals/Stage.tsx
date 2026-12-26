/** The animal in 3D, and what is said about the picture. One scene for as long as the page is open. */
import { lazy, Suspense, useEffect, useRef, useState, type PointerEvent, type RefObject } from 'react';
import { Icon } from '@/ui';
import { pictureOf } from './pictures';
import type { AnimalsState } from './state';
import { markOf, type Shown } from './useAnimal';
import { TOO_MANY } from './work';

const AnimalView = lazy(() => import('./AnimalView'));

/** The sign that something is being worked out comes only when it takes longer than this. */
const QUIET_MS = 250, LONG_MS = 5000;
/** One press of a turning button (degrees). */
const TURN = 45;

/** What the picture shows: the animal chosen, or still the one before. */
export function useStage(shown: Shown) {
  const { made, drawn, drawing, error } = shown, [seen, setSeen] = useState<string | null>(null), [wait, setWait] = useState<'no' | 'short' | 'long'>('no');
  const large = shown.current && !!made && made.plan.stitches > TOO_MANY, behind = !error && !large && (drawing || (!!drawn && seen !== drawn.key));
  useEffect(() => { if (!behind) { setWait('no'); return; } const a = setTimeout(() => setWait('short'), QUIET_MS), b = setTimeout(() => setWait('long'), LONG_MS); return () => { clearTimeout(a); clearTimeout(b); }; }, [behind]);
  return {
    seen, setSeen, large, behind,
    /** the picture is of this animal, so it can go on paper with its pattern */
    right: !behind && !large && !error && !!drawn && seen === drawn.key,
    /** while something is worked on: what it is */
    words: wait === 'no' ? undefined : wait === 'long' ? 'A large animal takes a little longer…' : 'Working it out…',
  };
}

/** Where a finger that moves up or down scrolls the page (designerShell.css), the animal does not tilt with its first few pixels: it moves only once the finger goes sideways. */
function useSideways() {
  const from = useRef<{ x: number; y: number } | null>(null);
  return {
    onPointerDownCapture: (e: PointerEvent) => { from.current = e.pointerType === 'touch' && e.isPrimary && getComputedStyle(e.target as Element).touchAction === 'pan-y' ? { x: e.clientX, y: e.clientY } : null; },
    onPointerMoveCapture: (e: PointerEvent) => { const a = from.current; if (!a || !e.isPrimary) return; if (Math.abs(e.clientX - a.x) > Math.max(4, Math.abs(e.clientY - a.y))) from.current = null; else e.stopPropagation(); },
  };
}

/** The picture. It fills the place it is given. The last animal stays until the next is there. */
export function Stage({ state, shown, at, frame }: { state: AnimalsState; shown: Shown; at: ReturnType<typeof useStage>; /** for the picture on paper */ frame?: RefObject<HTMLDivElement | null> }) {
  const { drawn, error } = shown, { seen, setSeen, large, behind } = at, [reset, setReset] = useState(0), [spin, setSpin] = useState(0), d = state.design, pic = pictureOf(d.species), finger = useSideways();
  return (
    <div ref={frame} {...finger} className="an-stage" data-state={error ? 'error' : large ? 'large' : behind ? 'busy' : 'ready'} data-mark={drawn && seen === drawn.key ? markOf(drawn) : undefined} role="group" aria-label={`Your ${d.title.trim().toLowerCase() || 'animal'} in 3D. Drag to turn it.`}>
      {/* until the first one is there: the animal as it comes */}
      {!seen && pic && <img src={pic} alt="" className="an-stage__first" />}
      {drawn && <Suspense fallback={null}><AnimalView made={drawn} colours={d.colours} reset={reset} spin={spin} onDrawn={setSeen} /></Suspense>}
      {large && <p className="an-stage__large">Too many stitches to draw here. The pattern is complete.</p>}
      {seen && <>
        <button type="button" className="an-round an-reset" aria-label="Look from the front again" title="Look from the front again" onClick={() => setReset((n) => n + 1)}><Icon name="cube" size={18} /></button>
        <button type="button" className="an-round an-turn an-turn--left" aria-label="Turn it to the left" title="Turn it to the left" onClick={() => setSpin((n) => n - TURN)}><Icon name="turn-left" size={24} /></button>
        <button type="button" className="an-round an-turn an-turn--right" aria-label="Turn it to the right" title="Turn it to the right" onClick={() => setSpin((n) => n + TURN)}><Icon name="turn-right" size={24} /></button>
      </>}
    </div>
  );
}
