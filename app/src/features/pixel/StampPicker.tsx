/**
 * Stamp tool of the pixel editor: pick a small picture or a border under the drawing, see it under
 * the pointer (or the finger), tap to put it down. The pictures and the arithmetic are in `stamps.ts`.
 */
import { useEffect, useMemo, useState } from 'react';
import type { ParamSet } from '@/core/params';
import { SegmentedControl, Select, Slider, Button } from '@/ui';
import type { PointPhase } from './GridCanvas';
import { asMosaic, settle } from './mosaicEdit';
import { PartIcon } from './PartIcon';
import { PartOutline } from './PartOutline';
import type { GridPoint } from './parts';
import type { CanvasTool, CommitGrid } from './SelectTool';
import { samePicture } from './shapeSwitch';
import {
  STAMPS,
  bordersFor,
  countsAround,
  picturesFor,
  placeBorder,
  stampAt,
  stampPart,
  stampRegions,
  type BorderStamp,
  type Stamp,
  type StampGroup,
  type StampLayout,
} from './stamps';
import type { PixelEditorState } from './state';

const GROUPS: { value: StampGroup; label: string }[] = [
  { value: 'hearts', label: 'Hearts' },
  { value: 'stars', label: 'Stars' },
  { value: 'flowers', label: 'Flowers' },
  { value: 'cats', label: 'Cats' },
  { value: 'borders', label: 'Borders' },
];

/** The pointer is on the grid, or so near its edge that a stamp pushed against it is meant. */
function nearGrid(state: PixelEditorState, at: GridPoint): boolean {
  const { grid } = state;
  if (at.shape === 'round') return grid.shape === 'round' && at.ring < grid.rings;
  return grid.shape === 'rect' && at.row > -1 && at.col > -1 && at.row < grid.height + 1 && at.col < grid.width + 1;
}

function borderOf(state: PixelEditorState, stamp: BorderStamp) {
  const { grid, note } = placeBorder(state, stamp);
  return { ...settle(grid), note };
}

export function useStampTool({ active, state, params, symmetryOn, commit }: {
  active: boolean;
  state: PixelEditorState;
  params: ParamSet;
  symmetryOn: boolean;
  commit: CommitGrid;
}): CanvasTool {
  const { grid } = state;
  const [group, setGroup] = useState<StampGroup>('hearts');
  const [picked, setPicked] = useState<Record<StampGroup, string>>({
    hearts: 'heart-7', stars: 'star-9', flowers: 'flower-9', cats: 'cat-face', borders: 'border-line',
  });
  const [flip, setFlip] = useState({ x: false, y: false });
  const [repeat, setRepeat] = useState(false);
  const [gap, setGap] = useState(2);
  const [count, setCount] = useState(6);
  const [point, setPoint] = useState<GridPoint | null>(null);

  const choices: readonly Stamp[] = group === 'borders' ? bordersFor(grid) : picturesFor(grid).filter((s) => s.group === group);
  const stamp = choices.find((s) => s.id === picked[group]) ?? choices[0];
  const isBorder = stamp?.group === 'borders';
  const round = grid.shape === 'round';

  const part = useMemo(
    () => (active && stamp && stamp.group !== 'borders' ? stampPart(stamp, state, params, flip) : null),
    [active, stamp, state, params, flip],
  );
  const counts = part && grid.shape === 'round' ? countsAround(grid, part.rows[0].length, part.rows.length) : [];
  const around = counts.includes(count) ? count : counts.filter((n) => n < count).pop() ?? counts[0];
  const repeating = repeat && (!round || counts.length > 0);
  const layout: StampLayout = !repeating ? { kind: 'one' } : round ? { kind: 'around', count: around } : { kind: 'across', gap };

  const border = active && stamp?.group === 'borders' ? borderOf(state, stamp) : null;
  const fits = !part || stampRegions(grid, part, null, layout).length > 0;
  const shown = part && point && nearGrid(state, point) ? stampAt(state, part, point, layout) : null;
  const regions = shown?.regions ?? [];
  const preview = border ? border.grid : regions.length ? shown?.grid : undefined;
  const bordered = !!border && samePicture(border.grid, grid);

  const put = (at: GridPoint | null) => {
    if (border) commitNew(border.grid, border.changed);
    else if (part) {
      const { grid: next, changed } = stampAt(state, part, at, layout);
      commitNew(next, changed);
    }
  };
  const commitNew = (next: typeof grid, changed: number) => { if (next !== grid && !samePicture(next, grid)) commit(next, undefined, { changed }); };

  useEffect(() => {
    if (!active) setPoint(null);
  }, [active]);

  const onPoint = (phase: PointPhase, at: GridPoint | null) => {
    if (phase === 'cancel' || phase === 'leave') setPoint(null);
    else if (phase === 'up') {
      if (at && nearGrid(state, at)) put(at);
      setPoint(null);
    } else setPoint(at);
  };

  const hint = border
    ? border.note ?? (bordered ? 'This border is on the grid.' : 'Shown on the grid to try. Tap the drawing or “Add this border” to keep it.')
    : !fits
      ? round ? 'This stamp does not fit on these rounds. Choose a smaller one, or add rounds.' : 'This stamp is bigger than the grid. Choose a smaller one, or make the grid bigger.'
      : `Tap the drawing to put it down${repeating ? (round ? `, ${around} evenly around` : ', repeated across the grid') : ''}.${symmetryOn ? ' Symmetry repeats stamps as it does paint.' : ''}`;

  return {
    onPoint,
    preview,
    overlay: regions.length > 0 && <PartOutline grid={grid} regions={regions} params={params} trueAspect={state.trueAspect} />,
    panel: (
      <div className="px-part-panel" role="group" aria-label="Stamps">
        <SegmentedControl<StampGroup> label="Kind of stamp" className="px-tools" value={group} onChange={setGroup} options={GROUPS} />
        <div className="px-stamps" role="group" aria-label="Stamp">
          {choices.map((s) => (
            <button
              key={s.id}
              type="button"
              className={`px-stamp${s === stamp ? ' px-stamp--active' : ''}`}
              aria-pressed={s === stamp}
              aria-label={s.group === 'borders' ? s.name : `${s.name}, ${s.rows[0].length} by ${s.rows.length}`}
              title={s.name}
              onClick={() => setPicked({ ...picked, [group]: s.id })}
            >
              <StampThumb stamp={s} />
              <span>{s.group === 'borders' ? s.name : `${s.rows[0].length} × ${s.rows.length}`}</span>
            </button>
          ))}
        </div>
        <p className="px-part-hint small muted" aria-live="polite">{hint}</p>
        {isBorder ? (
          <div className="px-actions-row">
            <Button icon="plus" disabled={bordered} onClick={() => put(null)}>Add this border</Button>
            {round && <span className="small muted">Other borders need the same stitch count in every round, so they are for flat grids.</span>}
            {asMosaic(grid) && <span className="small muted">These are the borders that mosaic can show. They use the second yarn.</span>}
          </div>
        ) : (
          <>
            <div className="px-part-btns px-part-btns--stamp">
              <button type="button" className="px-part-btn" aria-label="Flip left and right" title="Flip left and right" aria-pressed={flip.x} onClick={() => setFlip({ ...flip, x: !flip.x })}>
                <PartIcon name="flip-x" /><span>Flip ↔</span>
              </button>
              <button type="button" className="px-part-btn" aria-label={round ? 'Flip inside and outside' : 'Flip up and down'} title={round ? 'Flip inside and outside' : 'Flip up and down'} aria-pressed={flip.y} onClick={() => setFlip({ ...flip, y: !flip.y })}>
                <PartIcon name="flip-y" /><span>Flip ↕</span>
              </button>
              <button type="button" className="px-part-btn" disabled={!fits} onClick={() => put(null)}>
                <PartIcon name="all" /><span>{round ? 'Put at the top' : 'Put in the middle'}</span>
              </button>
            </div>
            <div className="px-actions-row">
              <SegmentedControl<'one' | 'many'>
                label="How many stamps"
                value={repeating ? 'many' : 'one'}
                onChange={(v) => setRepeat(v === 'many')}
                disabled={round && !counts.length}
                options={[{ value: 'one', label: 'One' }, { value: 'many', label: round ? 'Evenly around' : 'Repeat across' }]}
              />
              {repeating && round && (
                <Select aria-label="How many around" value={around} onChange={(e) => setCount(Number(e.target.value))}>
                  {counts.map((n) => <option key={n} value={n}>{n} around</option>)}
                </Select>
              )}
              {round && !counts.length && <span className="small muted">These rounds cannot hold several of this one evenly.</span>}
            </div>
            {repeating && !round && (
              <Slider label="Squares between stamps" min={0} max={10} value={gap} onChange={setGap} />
            )}
          </>
        )}
      </div>
    ),
  };
}

const THUMB_FILL: Record<string, string> = { '1': 'var(--ink)', '2': 'var(--accent)', '3': 'var(--ink-3)' };

function StampThumb({ stamp }: { stamp: Stamp }) {
  const rows = stamp.group === 'borders' ? borderRows(stamp.id) : stamp.rows;
  const w = rows[0].length;
  const h = rows.length;
  return (
    <svg className="px-stamp__art" viewBox={`0 0 ${w} ${h}`} width={36} height={36} aria-hidden="true" shapeRendering="crispEdges">
      {rows.flatMap((row, y) => [...row].map((m, x) => (THUMB_FILL[m] ? <rect key={`${x}-${y}`} x={x} y={y} width={1.02} height={1.02} fill={THUMB_FILL[m]} /> : null)))}
    </svg>
  );
}

/** A corner of the border, enough to see how it turns. */
function borderRows(id: string): string[] {
  const b = STAMPS.find((s) => s.id === id);
  if (b?.group !== 'borders') return [''];
  return Array.from({ length: 11 }, (_, y) => Array.from({ length: 11 }, (_, x) => (Math.min(x, y) < b.depth ? b.at(Math.max(x, y), Math.min(x, y)) : '.')).join(''));
}
