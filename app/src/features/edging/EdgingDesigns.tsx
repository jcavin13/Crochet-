/** The premade edgings and insertions: one row of cards; what they are is the filter behind "All". */
import { memo, useMemo } from 'react';
import { DesignRow, type DesignCard, type DesignFilter } from '@/app/DesignerShell';
import { EDGING_PRESET_GALLERY, type EdgingPreset } from '@/core/edging';
import { CardChart } from './EdgingPicture';
import { initialState, paramsOf } from './state';

const isFrame = (p: EdgingPreset) => p.spec.length.mode === 'frame', byId = new Map(EDGING_PRESET_GALLERY.map((p) => [p.id, p]));
const layers = (p: EdgingPreset) => p.spec.body.length + 1 + (p.spec.edge ? 1 : 0);
/** "Edging, 3 layers"; one of short rows is not made of layers. */
export const inShort = (p: EdgingPreset): string => `${p.spec.kind === 'edging' ? 'Edging' : 'Insertion'}${isFrame(p) ? ', frame' : ''}, ${p.spec.crosswise ? 'crosswise' : `${layers(p)} layers`}`;
const group = (value: string, label: string, say: string, has: (p: EdgingPreset) => boolean): DesignFilter => ({ value, label, say, has: (id) => has(byId.get(id)!) });
export const FILTERS: readonly DesignFilter[] = [
  group('all', 'All', 'Pick one, then change its length and every row of it. Yarn and hook stay as you have them.', () => true),
  group('edging', 'Edgings', 'One straight side to sew on, one side with a pattern.', (p) => p.spec.kind === 'edging' && !isFrame(p)),
  group('insertion', 'Insertions', 'Straight on both sides, to set between two pieces of cloth.', (p) => p.spec.kind === 'insertion' && !isFrame(p)),
  group('frame', 'Frames', 'Worked to go round a cloth, with corners.', isFrame),
  group('cross', 'Crosswise', 'Short rows across, so that it grows until it is long enough.', (p) => !!p.spec.crosswise),
];
export const Designs = memo(function Designs({ now, onPick, copy }: { now?: string; onPick: (p: EdgingPreset) => void; copy: (s: string) => string }) {
  // (drawn in the yarn the page begins with: another one changes the proportions hardly at all)
  const cards = useMemo(() => EDGING_PRESET_GALLERY.map((p): DesignCard => ({ id: p.id, label: p.label, sub: inShort(p), title: copy(p.blurb), picture: <CardChart id={p.id} spec={p.spec} params={paramsOf(initialState.paramsId)} /> })), [copy]);
  return <DesignRow designs={cards} now={now} onPick={(id) => onPick(byId.get(id)!)} filters={FILTERS} />;
});
