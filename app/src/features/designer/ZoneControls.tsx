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
          title={`${o} repeats are unusual in traditional round ornament`} aria-label={`${o} (unusual)`}>{o}</button>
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
          ? 'Every round looks the same in a mirror. Turn it off for wings, flames and swirls that lean one way.'
          : `The ${n} repeats turn round the middle without mirroring: rounds that lean one way are offered, and the pattern says that it is meant so.`}
      </span>
    </div>
  );
}

/**
 * Growth style of the doily and mandala "Surprise me": the seed's choice, the
 * doubling style (one ×2 or ×1.5 step), or vintage growth (docs/design_principles.md P1, P2: the count
 * held, the chains lengthening, one late ×3 – ×6 re-cut onto a solid band before a fine net).
 */
export type GrowthStyle = 'double' | 'vintage';
const GROWTH_WORDS: Record<GrowthStyle, string> = {
  double: 'Doubling: one count change by ×2 or ×1.5 part-way out.',
  vintage: 'Vintage growth: the count held from the centre, the chains growing longer, one late re-cut by ×3 – ×6 onto a solid round, then a fine net to the edge.',
};
export function GrowthPicker({ value, onChange }: { value: GrowthStyle | undefined; onChange: (v: GrowthStyle | undefined) => void }) {
  const opts: { v: GrowthStyle | undefined; label: string }[] = [{ v: undefined, label: 'Variation chooses' }, { v: 'double', label: 'Doubling' }, { v: 'vintage', label: 'Vintage growth' }];
  return (
    <div className="stack zc-growth">
      <div className="dz-orders zc-orders" role="group" aria-label="Growth">
        <span className="small muted">Growth:</span>
        {opts.map((o) => <button key={o.label} type="button" className="dz-toggle" aria-pressed={value === o.v} onClick={() => onChange(o.v)}>{o.label}</button>)}
      </div>
      <p className="small muted dz-share">{value ? GROWTH_WORDS[value] : 'The variation chooses: vintage growth about two times in three, otherwise doubling.'}</p>
    </div>
  );
}
