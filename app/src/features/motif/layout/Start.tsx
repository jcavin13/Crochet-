/** The premade layouts under the picture, one's own motif first, and what "Surprise me" does. */
import { memo, type ReactNode } from 'react';
import { DesignRow, Fold, type DesignFilter } from '@/app/DesignerShell';
import { PROJECT_TEMPLATES } from '@/core/motif/layout';
import type { MotifDesign } from '@/core/motif/types';
import { SeedNote } from '@/features/designer/contract';
import { Button } from '@/ui';
import { pictureOf } from '../pictures';
import { MotifGlyph } from './MotifGlyph';
import { TilingIcon } from './TilingIcon';

export const MINE = 'mine';
const has = (...ids: string[]) => (id: string) => ids.includes(id);
export const FILTERS: readonly DesignFilter[] = [
  { value: 'all', label: 'All', say: 'Each one keeps your colours, and your own motif where its shape fits. Everything can be changed after.', has: () => true },
  { value: 'blankets', label: 'Blankets and rugs', say: 'Large ones, joined and with a border.', has: has('baby', 'throw', 'hex-throw', 'oct-throw', 'hex-rug') },
  { value: 'scarves', label: 'Scarves and runners', say: 'Long and narrow.', has: has('scarf', 'scarf-2', 'runner') },
  { value: 'small', label: 'Small things', say: 'Done in some evenings.', has: has('cushion', 'tote', 'coasters', 'bunting') },
];

export const Designs = memo(function Designs({ now, own, onPick }: { now?: string; /** the motif of the other page */ own?: MotifDesign; onPick: (id: string) => void }) {
  return <DesignRow now={now} filters={FILTERS} onPick={onPick} designs={[
    ...(own ? [{ id: MINE, label: 'Your own', sub: own.title, title: `Start from “${own.title}”, the one under “One square”`, picture: <MotifGlyph design={own} size={92} /> }] : []),
    ...PROJECT_TEMPLATES.map((t) => { const src = pictureOf(`layout-${t.id}`); return { id: t.id, label: t.name, sub: t.motifCm, title: t.blurb, picture: src ? <img src={src} alt="" width={240} height={240} loading="lazy" decoding="async" /> : <TilingIcon id={t.tiling} size={64} /> }; }),
  ]} />;
});

export const LuckyFold = ({ seed, onNext, children }: { seed: number; onNext: () => void; children?: ReactNode }) => (
  <Fold title="Surprise me" now={`variation ${seed}`}>
    <p className="ds-small">Another way to lay your motifs, other colours and other places for them, at every press. A finished size that you have set stays, and so do the way of joining and the border’s stitches. Undo goes back to the one before.</p>
    <Button icon="sparkle" className="mo-left" onClick={onNext}>Try another</Button>
    <SeedNote seed={seed} />
    {children}
  </Fold>
);
