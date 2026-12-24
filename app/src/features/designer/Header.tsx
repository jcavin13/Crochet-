// What to make on the round-lace page: the three kinds, in view (the header itself is app/DesignerHeader.tsx).
import { SegmentedControl } from '@/ui';
import { LACE_KINDS, type LaceKind } from '@/app/nav';

export function KindPicker({ value, onChange }: { value: LaceKind; onChange: (k: LaceKind) => void }) {
  return <SegmentedControl<LaceKind> className="dz-kindpick" label="What to design" value={value} onChange={onChange} options={LACE_KINDS.map((k) => ({ value: k.kind, label: k.label, title: k.blurb }))} />;
}
/** The line under the title: what this kind is. */
export const kindLine = (k: LaceKind): string => LACE_KINDS.find((x) => x.kind === k)!.blurb;
