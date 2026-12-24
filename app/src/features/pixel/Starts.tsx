/** The premade grids to start from, as small pictures drawn from the grids themselves: flat ones and round ones apart. */
import { useMemo, useState } from 'react';
import { START_WORDS } from '@/app/DesignerHeader';
import { PIXEL_EXAMPLES, type CellValue, type GridShape, type PixelExampleSpec, type PixelGrid } from '@/core/pixel';
import { useCopy } from '@/store';
import { Dialog, SegmentedControl } from '@/ui';

/** What stands out in a grid without colours: a filled block, or a stitch that is raised. */
const DARK = 'var(--ink-2)', LIGHT = 'var(--surface-2)', RAISED: Partial<Record<string, number>> = { bp: 0.35, blo: 0.35, flo: 0.35, short: 0.35, fp: 0.75, tall: 0.75, bobble: 1, popcorn: 1, puff: 1 };
function paint(c: CellValue, hex: Map<string, string>): { fill: string; opacity?: number } {
  if (c.kind === 'color') return { fill: hex.get(c.key) ?? LIGHT };
  if (c.kind === 'filet') return { fill: c.filled ? DARK : LIGHT };
  const r = RAISED[c.stitch] ?? 0;
  return r ? { fill: DARK, opacity: r } : { fill: LIGHT };
}
const n1 = (v: number) => v.toFixed(2);

/** One grid, small. Cells side by side with the same paint are one shape, so a large picture stays light. */
export function GridThumb({ grid }: { grid: PixelGrid }) {
  const body = useMemo(() => {
    const hex = new Map(grid.palette.map((p) => [p.key, p.hex]));
    if (grid.shape === 'rect') {
      return { box: `0 0 ${grid.width} ${grid.height}`, shapes: grid.cells.flatMap((row, r) => {
        const out = []; let from = 0;
        for (let c = 1; c <= row.length; c++) {
          const a = paint(row[from], hex);
          if (c < row.length && JSON.stringify(paint(row[c], hex)) === JSON.stringify(a)) continue;
          out.push(<rect key={`${r}-${from}`} x={from} y={grid.height - 1 - r} width={c - from + 0.02} height={1.02} fill={a.fill} fillOpacity={a.opacity} />); from = c;
        }
        return out;
      }) };
    }
    const R = grid.rings, at = (r: number, a: number) => `${n1(r * Math.sin(a))} ${n1(-r * Math.cos(a))}`;
    return { box: `${-R} ${-R} ${2 * R} ${2 * R}`, shapes: grid.cells.flatMap((ring, i) => ring.map((c, k) => {
      const a = paint(c, hex), t0 = (2 * Math.PI * k) / ring.length, t1 = (2 * Math.PI * (k + 1)) / ring.length + 0.01, wide = t1 - t0 > Math.PI ? 1 : 0;
      return <path key={`${i}-${k}`} fill={a.fill} fillOpacity={a.opacity} d={`M${at(i + 1.02, t0)}A${i + 1.02} ${i + 1.02} 0 ${wide} 1 ${at(i + 1.02, t1)}L${at(i, t1)}${i ? `A${i} ${i} 0 ${wide} 0 ${at(i, t0)}` : ''}Z`} />;
    })) };
  }, [grid]);
  return <svg viewBox={body.box} className="px-start__pic" shapeRendering={grid.shape === 'rect' ? 'crispEdges' : undefined} aria-hidden="true">{body.shapes}</svg>;
}

const isRound = (e: PixelExampleSpec) => e.technique.startsWith('round');

export function StartsDialog({ open, onClose, shape, onPick }: { open: boolean; onClose: () => void; /** the shape that is open on the page */ shape: GridShape; onPick: (e: PixelExampleSpec) => void }) {
  return <Dialog open={open} onClose={onClose} title={START_WORDS} sheet className="px-starts">{open && <Starts shape={shape} onPick={onPick} />}</Dialog>;
}

function Starts({ shape, onPick }: { shape: GridShape; onPick: (e: PixelExampleSpec) => void }) {
  const copy = useCopy(), [show, setShow] = useState(shape), shown = PIXEL_EXAMPLES.filter((e) => isRound(e) === (show === 'round'));
  return (
    <>
      <SegmentedControl<GridShape> label="Shape of the piece" value={show} onChange={setShow} options={[{ value: 'rect', label: 'Flat' }, { value: 'round', label: 'Round' }]} />
      <ul className="px-starts__list">
        {shown.map((e) => (
          <li key={e.id}><button type="button" className="px-start" title={copy(e.summary)} onClick={() => onPick(e)}>
            <GridThumb grid={e.build()} />
            <span className="px-start__name">{e.title}</span><span className="px-start__how">{copy(e.matrixCell.replace(/^(Flat|Round) /, ''))}</span>
          </button></li>
        ))}
      </ul>
    </>
  );
}
