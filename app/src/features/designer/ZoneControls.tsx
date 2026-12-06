// Controls of the zone grammar shared by the doily and the mandala designers: the order picker
// (usual orders, and 7, 9 and 11 marked "unusual") and the mirror-symmetry switch that offers the
// leaning zones (one-way wings, flames, ramps, a whorl) when it is off.
import { Toggle } from '@/ui';

/** Orders the round ornament of the notes rarely uses: offered, marked. */
export const UNUSUAL_ORDERS = [7, 9, 11] as const;

export function OrderPicker({ usual, value, onPick, label = 'Usual:' }: { usual: readonly number[]; value: number; onPick: (n: number) => void; label?: string }) {
  return (
    <div className="dz-orders zc-orders" role="group" aria-label="Order">
      <span className="small muted">{label}</span>
      {usual.map((o) => <button key={o} type="button" className="dz-toggle" aria-pressed={o === value} onClick={() => onPick(o)}>{o}</button>)}
      <span className="small muted zc-unusual">unusual:</span>
      {UNUSUAL_ORDERS.map((o) => (
        <button key={o} type="button" className="dz-toggle zc-unusual-btn" data-unusual="true" aria-pressed={o === value} onClick={() => onPick(o)}
          title={`${o}-fold is unusual in traditional round ornament`} aria-label={`${o} (unusual)`}>{o}</button>
      ))}
    </div>
  );
}

/**
 * Mirror symmetry on (D<n>): every zone reads the same both ways. Off (C<n>, rotation only): the
 * leaning zones are offered and the pattern declares `symmetry: C<n>`, so the symmetry check reports
 * it as intended. Undefined (a design from before the zone grammar) shows as on.
 */
export function MirrorToggle({ mirror, n, onChange }: { mirror: boolean | undefined; n: number; onChange: (v: boolean) => void }) {
  const on = mirror !== false;
  return (
    <div className="zc-mirror">
      <Toggle label="Mirror symmetry" checked={on} onChange={onChange} />
      <span className="small muted">
        {on
          ? `D${n}: every zone reads the same both ways. Turn off for leaning wings, one-way flames, ramps and a whorl.`
          : `C${n}, rotation only by design: leaning zones are offered, and the symmetry check reports C${n} as intended.`}
      </span>
    </div>
  );
}
