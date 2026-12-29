/** How a blanket begins: the three ways of making one, the designs under the picture, and "Surprise me" with its number. */
import { memo } from 'react';
import { DesignRow, Fold, type Kind } from '@/app/DesignerShell';
import { Button, NumberField } from '@/ui';
import { randomBlanket, type BlanketSpec } from '@/core/blanket';
import { seedWords } from '@/features/designer/contract';
import type { Demo } from './demos';
import { FILTERS, labelOf, STARTS, wayOf } from './designs';
import { ownSize } from './motifSize';
import { pictureOf } from './pictures';

type Way = BlanketSpec['construction'];
const pic = (inside: string) => `data:image/svg+xml;charset=utf-8,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 36 36"><rect width="36" height="36" fill="#e9dfcc"/>${inside}</svg>`)}`;
const bars = [6, 14, 22, 30].map((y, i) => `<rect y="${y - 2}" width="36" height="4" fill="${i % 2 ? '#588157' : '#c97b5a'}"/>`).join('');
const nest = [['#588157', 12], ['#e9dfcc', 9], ['#c97b5a', 6], ['#e9dfcc', 3]].map(([c, r]) => `<rect x="${18 - +r}" y="${18 - +r}" width="${2 * +r}" height="${2 * +r}" fill="${c}"/>`).join('');
const grid = [[9, 9], [19, 9], [9, 19], [19, 19]].map(([x, y], i) => `<rect x="${x}" y="${y}" width="8" height="8" fill="${i % 3 ? '#588157' : '#c97b5a'}"/><rect x="${x + 2.5}" y="${y + 2.5}" width="3" height="3" fill="#e9dfcc"/>`).join('');
/** The three ways of making a blanket. */
export const WAYS: readonly (Kind & { key: Way })[] = [{ key: 'rect', label: 'In rows', pic: pic(bars) }, { key: 'round', label: 'In the round', pic: pic(nest) }, { key: 'motif', label: 'From squares', pic: pic(grid) }];
export const wayWord = (w: Way) => WAYS.find((x) => x.key === w)!.label;

const WAY_WORDS = { rows: 'In rows, with a border', corner: 'Corner to corner, with a border', round: 'In the round, from the centre', squares: 'From squares, joined' } as const;
const Bands = ({ spec }: { spec: BlanketSpec }) => <span className="bk-bands">{spec.palette.map((c) => <i key={c.key} style={{ background: c.hex }} />)}</span>;
export const CARDS = STARTS.map((d) => {
  const src = pictureOf(d.id);
  return { id: d.id, label: labelOf(d), sub: WAY_WORDS[wayOf(d.spec)], title: d.name, picture: src ? <img src={src} alt="" width={240} height={240} loading="lazy" decoding="async" /> : <Bands spec={d.spec} /> };
});
export const Designs = memo(function Designs({ now, onPick }: { now?: string; onPick: (d: Demo) => void }) {
  return <DesignRow now={now} filters={FILTERS} designs={CARDS} onPick={(id) => { const d = STARTS.find((x) => x.id === id); if (d) onPick(d); }} />;
});

/** The blanket that a number draws, made in one way; one from squares has the size that its squares make. */
export function drawn(seed: number, construction: Way): BlanketSpec { const s = randomBlanket(seed, { construction }); return s.construction === 'motif' ? ownSize(s) : s; }

export function LuckyFold({ seed, way, on, onDraw, onNext }: { seed: number; way: Way; /** the blanket shown is the one this number draws */ on: boolean; onDraw: (seed: number) => void; /** another one, as with the button on the picture */ onNext: () => void }) {
  const what = way === 'rect' ? 'size, stitch, colours, stripes and border' : way === 'round' ? 'size, shape, colours and stripes' : 'size, kind of square, colours and the way they are laid';
  return (
    <Fold title="Surprise me" now={on ? `variation ${seed}` : `a new one, ${wayWord(way).toLowerCase()}`}>
      <p className="ds-small">Another {what} at every press. It keeps to “{wayWord(way)}”, as you have chosen above the picture. Undo goes back to the one before.</p>
      <div className="bk-number">
        <label className="ui-field"><span className="ui-field__label"><span>Variation</span></span><NumberField integer min={0} max={999_999_999} value={seed} onChange={(v) => v !== undefined && onDraw(v)} /></label>
        <Button icon="sparkle" onClick={onNext}>Try another</Button>
      </div>
      <p className="small muted" data-seed-note>{on ? seedWords(seed) : 'Write a number to see the blanket it draws. The same number draws the same blanket in this version of the app; save the pattern to keep it.'}</p>
    </Fold>
  );
}
