/**
 * The hat in 3D, filled out: the app's Stuffed view (core/sim/stuff.ts) with the lower edge treated as sewn on, a dark
 * inside, and words that fit a hat. SimView's own label speaks of stuffing and is hidden by hats.css.
 */
import type { Pattern } from '@/core/graph';
import type { ParamSet } from '@/core/params';
import { SimView } from '@/features/sim/SimView';
import type { StuffChoice } from '@/features/sim/stuffed';

const FILLED: StuffChoice = { firm: 'light', sewn: true };
const stay = () => {};

export default function FilledOut({ pattern, params, note }: { pattern: Pattern; params: ParamSet; /** what else to know about this hat's edge */ note?: string }) {
  return (
    <figure className="ht-3d">
      <div className="ht-3d__stage"><SimView pattern={pattern} params={params} stuff={FILLED} onStuff={stay} inside="dark" /></div>
      <figcaption className="ht-note">
        The hat filled out evenly, as an estimate. <strong>Not measured: how much your fabric stretches.</strong>{note && ` ${note}`} Drag to turn.
      </figcaption>
    </figure>
  );
}
