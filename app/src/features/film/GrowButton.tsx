// "Watch it grow": the button that opens the time-lapse of a pattern, wherever the pattern is shown. The view itself is loaded with the
// first tap, so the button costs a page nothing.
import { Suspense, lazy, useState } from 'react';
import type { Pattern } from '@/core/graph';
import type { ParamSet } from '@/core/params';
import type { Network, ShownDetail } from '@/core/sim';
import { FILM_IS_NEW } from '@/app/newFeatures';
import { NewBadge } from '@/app/NewBadge';
import { Button, Dialog } from '@/ui';
import './film.css';

const Grow = lazy(() => import('./Grow'));

export interface GrowProps { pattern: Pattern; /** yarn and hook, where the page has its own */ params?: ParamSet; /** the name shown at the end of a film; default the pattern's own */ title?: string; /** the finished shape, where the page has worked it out already: nothing is solved again */ solved?: { kind: 'flat' | 'stuffed' | 'free'; /** what points up, where it is not the pattern's own way up */ axis?: [number, number, number]; /** from where it is best seen (degrees up, degrees round) */ seen?: [number, number]; positions: Float32Array; network?: Network; details?: ShownDetail[] } }

export function GrowButton({ size, className, badge, opened, waits, onClosed, ...p }: GrowProps & { size?: 'sm' | 'md'; className?: string; /** with the "New" mark */ badge?: boolean; /** opens by itself (a link to it) */ opened?: boolean; /** the page is still working the shape out */ waits?: boolean; onClosed?: () => void }) {
  const [open, setOpen] = useState(!!opened);
  const close = () => { setOpen(false); onClosed?.(); };
  if (p.pattern.graph.nodes.length < 4) return null;
  return (
    <>
      <Button size={size} className={className} icon="play" disabled={waits} title={waits ? 'As soon as its shape is worked out' : undefined} onClick={() => setOpen(true)}>Watch it grow{badge && FILM_IS_NEW && <> <NewBadge /></>}</Button>
      <Dialog open={open} onClose={close} className="film" title={<>{p.title ?? p.pattern.meta.title} {FILM_IS_NEW && <NewBadge />}</>}>
        <Suspense fallback={<p className="film-wait" role="status">One moment…</p>}><Grow {...p} /></Suspense>
      </Dialog>
    </>
  );
}
