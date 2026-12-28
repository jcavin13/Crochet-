/** The premade designs in a row, and what "Surprise me" draws. */
import { memo } from 'react';
import { DesignRow, Fold, type DesignFilter } from '@/app/DesignerShell';
import { useCopy } from '@/store';
import { Input, Slider } from '@/ui';
import { SeedNote } from '../contract';
import type { SnowState } from '../state';
import { DESIGNS, useFaces } from './faces';
import { SnowPreview } from './SnowPreview';

const of = (id: string) => DESIGNS.find((d) => d.id === id)!.spec;
export const FILTERS: readonly DesignFilter[] = [
  { value: 'all', label: 'All', say: 'Every round and every arm can be changed afterwards.', has: () => true },
  { value: 'small', label: 'Few rounds', say: 'Two or three rounds: good for a first one, or for many.', has: (id) => of(id).body.length < 2 && !of(id).outer },
  { value: 'branches', label: 'With side branches', say: 'Picots or little branches along the arms.', has: (id) => of(id).arm.branches > 0 },
];
/** (In words, where the blurb of the design quotes the pattern.) */
const SAY: Readonly<Record<string, string>> = { framed: 'Branched arms with picot tips, and a last round that joins the tips: a hexagon frame.' };

export const Designs = memo(function Designs({ now, onPick }: { now?: string; onPick: (id: string) => void }) {
  const faces = useFaces(), copy = useCopy();
  return <DesignRow now={now} filters={FILTERS} onPick={onPick} designs={DESIGNS.map((d) => {
    const face = faces.get(d.id), say = copy(SAY[d.id] ?? d.blurb);
    return { id: d.id, label: d.label, sub: `${d.spec.points} points. ${say}`, title: say, picture: face ? <SnowPreview shape={face} size="100%" className="sf-face" /> : null };
  })} />;
});

const between = (v: number, low: string, high: string) => (v < 0.34 ? low : v > 0.66 ? high : 'balanced');

/** Style, size and number of what "Surprise me" draws; the variations go by the same style and size. */
export function Lucky({ state, patch, wanted, onNumber }: { state: SnowState; patch: (p: Partial<SnowState>) => void; /** the number being drawn: the box shows it at once, so that one can be typed */ wanted: number | null; onNumber: (n: number) => void }) {
  return (
    <Fold title="Surprise me" now={`keeps ${state.spec.points} points, about ${state.sizeCm} cm`}>
      <p className="ds-small">A new snowflake at every press, with as many points as you have now and in the style and size set here. Undo goes back to the one before.</p>
      <Slider label="Delicate ↔ bold" min={0} max={1} step={0.05} value={state.bold} format={(v) => between(v, 'delicate', 'bold')} onChange={(v) => patch({ bold: v })} />
      <Slider label="Rounded ↔ spiky" min={0} max={1} step={0.05} value={state.spiky} format={(v) => between(v, 'rounded', 'spiky')} onChange={(v) => patch({ spiky: v })} />
      <Slider label="Plain ↔ ornate" min={0} max={1} step={0.05} value={state.ornate} format={(v) => between(v, 'plain', 'ornate')} onChange={(v) => patch({ ornate: v })} />
      <Slider label="Size across the points" min={4} max={14} value={state.sizeCm} format={(v) => `about ${v} cm`} onChange={(v) => patch({ sizeCm: v })} />
      <div className="sf-line">
        <label className="sf-word" htmlFor="sf-seed">Variation number</label>
        <Input id="sf-seed" className="sf-number" inputMode="numeric" value={String(wanted ?? state.seed)} onChange={(e) => { const v = parseInt(e.target.value.replace(/\D/g, ''), 10); if (Number.isFinite(v)) onNumber(v); }} />
      </div>
      <SeedNote seed={state.seed} />
    </Fold>
  );
}
