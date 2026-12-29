/** The premade squares under the picture, and what "Surprise me" draws: its number and what it keeps. */
import { memo } from 'react';
import { DesignRow, Fold, type DesignFilter } from '@/app/DesignerShell';
import { MOTIF_PRESETS, presetById, type MotifPreset, type MotifShapeKind } from '@/core/motif';
import { SeedNote } from '@/features/designer/contract';
import { useCopy } from '@/store';
import { Button, Input } from '@/ui';
import { pictureOf } from '../pictures';
import { ShapeGlyph } from './MotifArt';
import { SHAPE_LABEL, many, shapeName } from './words';

const has = (...shapes: MotifShapeKind[]) => (id: string) => shapes.includes(presetById(id)!.spec.shape);
export const FILTERS: readonly DesignFilter[] = [
  { value: 'all', label: 'All', say: 'Each one can be changed round by round, in any colours and any yarn.', has: () => true },
  { value: 'square', label: 'Squares', say: 'They lie side by side in a grid.', has: has('square') },
  { value: 'hexagon', label: 'Hexagons', say: 'They fit together as a honeycomb.', has: has('hexagon') },
  { value: 'triangle', label: 'Triangles', say: 'Point up, point down by turns; or on a cord as bunting.', has: has('triangle') },
  { value: 'octagon', label: 'Octagons', say: 'They leave square gaps between them, for a small square.', has: has('octagon') },
  { value: 'circle', label: 'Circles', say: 'Coasters, or joined where they touch.', has: has('circle') },
];
const CARDS = MOTIF_PRESETS.map((p) => ({ p, src: pictureOf(p.id), sub: `${SHAPE_LABEL[p.spec.shape]}, ${many(p.spec.layers.length, 'round')}` }));

export const Designs = memo(function Designs({ now, onPick }: { now?: string; onPick: (p: MotifPreset) => void }) {
  const copy = useCopy();
  return <DesignRow now={now} filters={FILTERS} onPick={(id) => { const p = presetById(id); if (p) onPick(p); }}
    designs={CARDS.map(({ p, src, sub }) => ({ id: p.id, label: p.label, sub, title: copy(p.blurb), picture: src ? <img src={src} alt="" width={240} height={240} loading="lazy" decoding="async" /> : <ShapeGlyph shape={p.spec.shape} size={64} /> }))} />;
});

export function LuckyFold({ shape, seed, drawn, onDraw }: { shape: MotifShapeKind; seed: number; /** what is shown came from that number */ drawn: boolean; onDraw: (seed?: number) => void }) {
  const what = shapeName(shape);
  return (
    <Fold title="Surprise me" now={drawn ? `variation ${seed}` : `a new ${what} at every press`}>
      <p className="ds-small">A new {what} at every press, with 4 to 7 rounds, every one worked out to lie flat. The shape and the yarn stay as they are. Undo goes back to the one before.</p>
      <div className="mo-number">
        <label className="ui-field__label" htmlFor="mo-seed">Variation</label>
        <Input id="mo-seed" inputMode="numeric" value={String(seed)} onChange={(e) => { const v = parseInt(e.target.value.replace(/\D/g, ''), 10); onDraw(Number.isFinite(v) ? Math.min(v, 999_999_999) : 0); }} />
        <Button icon="sparkle" onClick={() => onDraw()}>Try another</Button>
      </div>
      {drawn && <SeedNote seed={seed} />}
    </Fold>
  );
}
