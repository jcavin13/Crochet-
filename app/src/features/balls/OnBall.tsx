/**
 * The ball in the app's own "On a ball" view, in place of a picture. When the design changes, the ball before stays in sight until
 * the new one is settled and drawn: two views lie on top of each other for that moment, the new one unseen.
 */
import { useEffect, useMemo, useState } from 'react';
import type { Pattern } from '@/core/graph';
import type { ParamSet } from '@/core/params';
import { SimView, type SimStatus } from '@/features/sim/SimView';
import { Icon } from '@/ui';

export interface Laid { /** the same key: the same stitches, whatever their colour */ key: string; pattern: Pattern; params: ParamSet }

type Inks = { mark: string; color: { name: string; hex: string } }[];

/** What the lace lies on, as SimView takes it: a balloon, or the form of another shape. */
export interface Lying { view: { ball: true; balloon: string } | { form: true; formQuick: true; formColor: string | false }; settled: (s: SimStatus) => boolean }
export default function OnBall({ balloon, ...rest }: { laid: Laid; balloon: string; /** the threads, by their letters in the pattern */ inks: Inks; /** the ball with this key is drawn */ onSettled?: (key: string) => void }) {
  return <Layers {...rest} on={{ view: { ball: true, balloon }, settled: (s) => !!s.ball }} />;
}

export function Layers({ laid, on, inks, onSettled }: { laid: Laid; on: Lying; inks: Inks; onSettled?: (key: string) => void }) {
  const [shown, setShown] = useState<Laid | null>(null), [reset, setReset] = useState(0), [failed, setFailed] = useState<string | null>(null);
  const layers = shown && shown.key !== laid.key ? [shown, laid] : [laid];
  // (the yarn of a settled ball is drawn a moment after the solver has finished)
  const [ready, setReady] = useState<string | null>(null);
  useEffect(() => { if (ready !== laid.key || shown?.key === laid.key) return; const t = setTimeout(() => { setShown(laid); onSettled?.(laid.key); }, 350); return () => clearTimeout(t); }, [ready, laid, shown, onSettled]);
  const status = (key: string) => (s: SimStatus) => { if (on.settled(s)) setReady(key); if (s.phase === 'error') setFailed(key); };
  return (
    <div className="lb-3d" data-shown={shown?.key === laid.key ? 'this' : shown ? 'last' : 'none'}>
      {layers.map((l) => <Layer key={l.key} laid={l} view={on.view} inks={inks} hidden={l.key !== (shown?.key ?? laid.key)} reset={reset} onStatus={status(l.key)} />)}
      <button type="button" className="lb-reset" aria-label="Reset the view" title="Reset the view" onClick={() => setReset((n) => n + 1)}><Icon name="cube" size={18} /></button>
      {failed === laid.key && <p className="lb-3d__msg" role="status">The picture could not be drawn. The pattern and the sizes are not touched by this.</p>}
    </div>
  );
}

function Layer({ laid, view, inks, hidden, reset, onStatus }: { laid: Laid; view: Lying['view']; inks: Inks; hidden: boolean; reset: number; onStatus: (s: SimStatus) => void }) {
  // the threads' colours are taken from the page, so that another colour does not mean working the ball out again
  const pattern = useMemo<Pattern>(() => ({ ...laid.pattern, meta: { ...laid.pattern.meta, palette: (laid.pattern.meta.palette ?? []).map((p) => ({ ...p, ...inks.find((i) => i.mark === p.key)?.color })) } }), [laid.pattern, JSON.stringify(inks)]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div className="lb-3d__layer" data-hidden={hidden || undefined} aria-hidden={hidden || undefined} inert={hidden}>
      <SimView pattern={pattern} params={laid.params} {...view} resetViewKey={reset} onStatus={onStatus} />
    </div>
  );
}
