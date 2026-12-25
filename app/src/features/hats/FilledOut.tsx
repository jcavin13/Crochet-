/**
 * The hat in 3D, filled out: the app's Stuffed view (core/sim/stuff.ts) with the lower edge treated as sewn on, a dark
 * inside, and words that fit a hat. A brim that stands out hangs on the band, outside the filling (core/sim/brim.ts). SimView's own label speaks of stuffing and is hidden by hats.css.
 */
import type { Pattern } from '@/core/graph';
import type { ParamSet } from '@/core/params';
import { SimView } from '@/features/sim/SimView';
import { GrowButton } from '@/features/film/GrowButton';
import type { StuffChoice } from '@/features/sim/stuffed';

const FILLED: StuffChoice = { firm: 'light', sewn: true };
const stay = () => {};

export default function FilledOut({ pattern, params, brim, turn, note }: { pattern: Pattern; params: ParamSet; /** the first round of a brim that stands out (`brimRound`) */ brim?: number; /** degrees round the hat from which it is first seen */ turn?: number; /** what else to know about this hat's edge */ note?: string }) {
  return (
    <figure className="ht-3d">
      <div className="ht-3d__stage"><SimView pattern={pattern} params={params} stuff={FILLED} onStuff={stay} brim={brim} turn={turn} inside="dark" /></div>
      <figcaption className="ht-note">
        The hat filled out evenly, as an estimate. <strong>Not measured: how much your fabric stretches.</strong>{note && ` ${note}`} Drag to turn.
      </figcaption>
      <GrowButton size="sm" className="film-beside" pattern={pattern} params={params} />
    </figure>
  );
}
