/** Twelve variations at a time: small changes to a design, or fresh ones. They are drawn in a worker, only while the group is open. */
import { useEffect, useState } from 'react';
import { TIP_LABEL, type SnowflakeSpec } from '@/core/generate/snowflake';
import { Button } from '@/ui';
import { SeedNote } from '../contract';
import type { SnowThumb, SnowWish } from '../make';
import type { SnowState } from '../state';
import { runJob, usePool } from '../useMade';
import { SnowPreview } from './SnowPreview';
import { cm } from './words';

function useGallery(seed: number, count: number, base: SnowflakeSpec | undefined, wish: SnowWish, paramsId: string, on: boolean): SnowThumb[] | null {
  const key = on ? JSON.stringify([seed, count, base, wish, paramsId]) : '';
  const [st, setSt] = useState<{ key: string; items: SnowThumb[] } | null>(null);
  const pool = usePool();
  useEffect(() => {
    if (!on || st?.key === key) return undefined;
    let stop: (() => void) | undefined;
    const t = setTimeout(() => {
      stop = runJob(pool, { kind: 'gallery', seed, count, ...(base ? { base } : {}), wish, paramsId }, {
        done: (items) => setSt({ key, items }),
        error: (m) => console.error('[snowflake] the variations failed', m),
      }).stop;
    }, 150);
    return () => { clearTimeout(t); stop?.(); };
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps
  return st?.key === key ? st.items : null;
}

export function Ideas({ state, patch, wish, seen, open: first }: { state: SnowState; patch: (p: Partial<SnowState>) => void; wish: SnowWish; /** its tab is open */ seen: boolean; /** asked for by the address */ open: boolean }) {
  const [open, setOpen] = useState(first), [count, setCount] = useState(12);
  const items = useGallery(state.gallerySeed, count, state.base, wish, state.paramsId, open && seen);
  return (
    <details className="ds-fold sf-ideas" open={open} onToggle={(e) => { if (e.target === e.currentTarget) setOpen(e.currentTarget.open); }}>
      <summary><h3>Variations</h3><span className="ds-fold__now">like this one, or fresh ideas</span></summary>
      <div className="ds-fold__body">
        <p className="ds-small">{state.base ? 'Small changes to the design you picked.' : 'Fresh ideas, in the style and size set under Surprise me.'} Tap one to open it.</p>
        <div className="sf-line">
          <Button size="sm" icon="sparkle" onClick={() => patch({ base: state.spec, gallerySeed: state.gallerySeed + 1 })}>More like this one</Button>
          <Button size="sm" onClick={() => patch({ base: undefined, gallerySeed: state.gallerySeed + 1 })}>Fresh ideas</Button>
        </div>
        {!items ? <p className="ds-small" role="status">{open && `Designing ${count} snowflakes…`}</p> : (
          <ul className="sf-gallery">
            {items.map((g, i) => (
              <li key={i}>
                <button type="button" className="sf-gallery__item" aria-pressed={g.spec === state.spec} onClick={() => patch({ spec: g.spec })} aria-label={`Open variation ${i + 1}: ${g.spec.points} points, ${TIP_LABEL[g.spec.arm.tip].toLowerCase()}`}>
                  <SnowPreview shape={g.shape} size="100%" />
                  <span className="sf-gallery__cap">{TIP_LABEL[g.spec.arm.tip]}{g.spec.arm.branches ? `, ${g.spec.arm.branches} pair${g.spec.arm.branches > 1 ? 's' : ''} of branches` : ''}, {cm(g.shape.acrossMm)}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
        {count < 24 && items && <Button size="sm" className="sf-left" onClick={() => setCount(24)}>Show 12 more</Button>}
        <SeedNote seed={state.gallerySeed} what="Ideas set" />
      </div>
    </details>
  );
}
