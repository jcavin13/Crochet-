/** The premade grids to start from, as small pictures drawn from the grids themselves; before them an empty one to paint on. */
import { memo, useMemo, useState } from 'react';
import { DesignRow, type DesignCard, type DesignFilter } from '@/app/DesignerShell';
import { PIXEL_EXAMPLES, type CellValue, type GridShape, type PixelExampleSpec, type PixelGrid } from '@/core/pixel';
import { useCopy } from '@/store';

/** What stands out in a grid without colours: a filled block, or a stitch that is raised. */
const DARK = 'var(--ink-2)', LIGHT = 'var(--surface-2)', RAISED: Partial<Record<string, number>> = { bp: 0.35, blo: 0.35, flo: 0.35, short: 0.35, fp: 0.75, tall: 0.75, bobble: 1, popcorn: 1, puff: 1 };
function paint(c: CellValue, hex: Map<string, string>): { fill: string; opacity?: number } {
  if (c.kind === 'color') return { fill: hex.get(c.key) ?? LIGHT };
  if (c.kind === 'filet') return { fill: c.filled ? DARK : LIGHT };
  const r = RAISED[c.stitch] ?? 0;
  return r ? { fill: DARK, opacity: r } : { fill: LIGHT };
}
const n1 = (v: number) => v.toFixed(2);

/** One grid, small: a shape for each paint, so that a row of many stays light. */
export function GridThumb({ grid }: { grid: PixelGrid }) {
  const body = useMemo(() => {
    const hex = new Map(grid.palette.map((p) => [p.key, p.hex])), shapes = new Map<string, { fill: string; opacity?: number; d: string }>();
    const add = (c: CellValue, d: string) => { const a = paint(c, hex), k = `${a.fill}${a.opacity ?? ''}`, was = shapes.get(k); if (was) was.d += d; else shapes.set(k, { ...a, d }); };
    if (grid.shape === 'rect') {
      grid.cells.forEach((row, r) => {
        let from = 0;
        for (let c = 1; c <= row.length; c++) {
          if (c < row.length && JSON.stringify(row[c]) === JSON.stringify(row[from])) continue;
          add(row[from], `M${from} ${grid.height - 1 - r}h${c - from + 0.02}v1.02H${from}z`); from = c;
        }
      });
      return { box: `0 0 ${grid.width} ${grid.height}`, shapes: [...shapes.values()] };
    }
    const R = grid.rings, at = (r: number, a: number) => `${n1(r * Math.sin(a))} ${n1(-r * Math.cos(a))}`;
    grid.cells.forEach((ring, i) => ring.forEach((c, k) => {
      const t0 = (2 * Math.PI * k) / ring.length, t1 = (2 * Math.PI * (k + 1)) / ring.length + 0.01, wide = t1 - t0 > Math.PI ? 1 : 0;
      add(c, `M${at(i + 1.02, t0)}A${i + 1.02} ${i + 1.02} 0 ${wide} 1 ${at(i + 1.02, t1)}L${at(i, t1)}${i ? `A${i} ${i} 0 ${wide} 0 ${at(i, t0)}` : ''}Z`);
    }));
    return { box: `${-R} ${-R} ${2 * R} ${2 * R}`, shapes: [...shapes.values()] };
  }, [grid]);
  return <svg viewBox={body.box} className="px-thumb" shapeRendering={grid.shape === 'rect' ? 'crispEdges' : undefined} aria-hidden="true">{body.shapes.map((s, i) => <path key={i} fill={s.fill} fillOpacity={s.opacity} d={s.d} />)}</svg>;
}

const Empty = ({ round }: { round: boolean }) => (
  <svg viewBox="0 0 60 60" className="px-thumb px-thumb--empty" aria-hidden="true">
    {round ? <><circle cx="30" cy="30" r="22" /><circle cx="30" cy="30" r="14.7" /><circle cx="30" cy="30" r="7.3" /><path d="M30 8v14.7M30 37.3V52M8 30h14.7M37.3 30H52M14.4 14.4l10.4 10.4M35.2 35.2l10.4 10.4M45.6 14.4L35.2 24.8M24.8 35.2L14.4 45.6" /></>
      : <path d="M10 10h40v40H10zM10 20h40M10 30h40M10 40h40M20 10v40M30 10v40M40 10v40" />}
  </svg>
);

export const EMPTY = 'empty';
const isRound = (e: PixelExampleSpec) => e.technique.startsWith('round'), byId = new Map(PIXEL_EXAMPLES.map((e) => [e.id, e]));
let built: Map<string, PixelGrid> | undefined;
/** Every premade picture, made once. */
export const startGrids = () => (built ??= new Map(PIXEL_EXAMPLES.map((e) => [e.id, e.build()])));

const FILTERS: Record<GridShape, DesignFilter> = {
  rect: { value: 'rect', label: 'Flat', say: 'Worked in rows, to and fro.', has: (id) => id !== EMPTY && !isRound(byId.get(id)!) },
  round: { value: 'round', label: 'Round', say: 'Worked in rounds, from the centre out.', has: (id) => id !== EMPTY && isRound(byId.get(id)!) },
};
const ALL: DesignFilter = { value: 'all', label: 'All', say: 'Flat ones and round ones.', has: () => true };

/** Those of the shape that is open come first; each opens in its own shape. */
export const Designs = memo(function Designs({ shape, now, onPick, onEmpty }: { shape: GridShape; now?: string; onPick: (e: PixelExampleSpec) => void; onEmpty: () => void }) {
  const copy = useCopy(), other = shape === 'rect' ? 'round' : 'rect', [grids] = useState(startGrids);
  const designs = useMemo<DesignCard[]>(() => [
    { id: EMPTY, label: 'Empty grid', sub: 'Paint your own', title: 'An empty grid of the size and the kind you have, to paint on', picture: <Empty round={shape === 'round'} /> },
    ...[...PIXEL_EXAMPLES].sort((a, b) => Number(isRound(a) === (shape === 'rect')) - Number(isRound(b) === (shape === 'rect'))).map((e) => (
      { id: e.id, label: e.title, sub: copy(e.matrixCell), title: copy(e.summary.replace(/(\w)-fold\b/g, '$1')), picture: <GridThumb grid={grids.get(e.id)!} /> })),
  ], [shape, copy, grids]);
  return <DesignRow designs={designs} now={now} filters={[{ ...FILTERS[shape], has: (id) => id === EMPTY || FILTERS[shape].has(id) }, FILTERS[other], ALL]} onPick={(id) => { const e = byId.get(id); if (e) onPick(e); else onEmpty(); }} />;
});
