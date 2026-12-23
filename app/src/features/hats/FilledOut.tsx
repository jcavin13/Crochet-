/**
 * The hat in 3D, filled out: the app's Stuffed view (core/sim/stuff.ts) with the lower edge treated as sewn on, under
 * words that fit a hat. A thin wrapper: SimView writes a label about stuffing and explains a refusal with a mushroom,
 * so the label is hidden by hats.css and a refusal is found here first (docs/hats/plan.md lists the props wanted).
 */
import { useMemo } from 'react';
import type { Pattern } from '@/core/graph';
import type { ParamSet } from '@/core/params';
import { buildNetwork, closedParts, type OpenReason } from '@/core/sim';
import { SimView } from '@/features/sim/SimView';
import type { StuffChoice } from '@/features/sim/stuffed';

const FILLED: StuffChoice = { firm: 'light', sewn: true };
const stay = () => {};

export function cannotFill(reason: OpenReason): string {
  return reason === 'ring'
    ? 'This brim is wide and flat. The filled-out view would puff it up, so it is not shown. A narrower brim or a shorter stitch works. The drawing shows the hat as it is made.'
    : 'This hat cannot be shown filled out. The drawing shows it as it is made.';
}

export default function FilledOut({ pattern, params, unfolded }: { pattern: Pattern; params: ParamSet; /** what the hat has that this view shows flat */ unfolded?: string }) {
  const parts = useMemo(() => closedParts(buildNetwork(pattern, params), true), [pattern, params]);
  if (!parts.ok) return <p className="ht-3d__no" role="note">{cannotFill(parts.reason)}</p>;
  return (
    <figure className="ht-3d">
      <div className="ht-3d__stage"><SimView pattern={pattern} params={params} stuff={FILLED} onStuff={stay} /></div>
      <figcaption className="ht-note">
        The hat with a light, even filling, as an estimate. <strong>Not measured: how much your fabric stretches.</strong>
        {unfolded && ` ${unfolded}`} The filling can show between open stitches; inside a real hat it is dark. Drag to turn.
      </figcaption>
    </figure>
  );
}
