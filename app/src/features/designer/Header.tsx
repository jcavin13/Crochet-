// What to make on the round-lace page: the three kinds, in view, on all three pages the same.
import { KindRow } from '@/app/DesignerShell';
import { LACE_KINDS, navByKey, type LaceKind } from '@/app/nav';

const PAGE: Readonly<Record<LaceKind, string>> = { doily: 'lace', mandala: 'mandala', snowflake: 'snowflake' };
/** In the order of the menu. */
const ORDER: readonly LaceKind[] = ['doily', 'mandala', 'snowflake'];

export function KindPicker({ value, onChange }: { value: LaceKind; onChange: (k: LaceKind) => void }) {
  return <KindRow label="What to design" now={value} onPick={(k) => onChange(k as LaceKind)} items={ORDER.map((k) => ({ key: k, label: LACE_KINDS.find((x) => x.kind === k)!.label, icon: navByKey[PAGE[k]].icon }))} />;
}
/** The line under the title: what this kind is. */
export const kindLine = (k: LaceKind): string => LACE_KINDS.find((x) => x.kind === k)!.blurb;
