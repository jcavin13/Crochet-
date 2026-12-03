// Little diagrams of each tiling (its real geometry at a tiny size).
import { memo, useMemo } from 'react';
import { buildPieces, finishPieces, type TilingId } from '@/core/motif/layout';

const SMALL: Record<TilingId, { cols: number; rows: number; shape?: 'square' | 'triangle' | 'hexagon' | 'circle' }> = {
  'square-grid': { cols: 3, rows: 3 }, 'square-diamond': { cols: 2, rows: 2 }, 'square-brick': { cols: 3, rows: 3 },
  'hex-pointy': { cols: 3, rows: 3 }, 'hex-flat': { cols: 3, rows: 3 }, 'triangle-grid': { cols: 3, rows: 3 },
  'oct-square': { cols: 2, rows: 2 }, trihex: { cols: 2, rows: 2 }, rhombitrihex: { cols: 2, rows: 2 },
  'circle-square': { cols: 3, rows: 3 }, 'circle-hex': { cols: 3, rows: 3 }, strip: { cols: 5, rows: 1 },
  bunting: { cols: 4, rows: 1, shape: 'triangle' }, ring: { cols: 5, rows: 1, shape: 'hexagon' }, rows: { cols: 3, rows: 3 },
};

export const TilingIcon = memo(function TilingIcon({ id, size = 44 }: { id: TilingId; size?: number }) {
  const data = useMemo(() => {
    const c = SMALL[id];
    const pieces = finishPieces(buildPieces(id, { s: 10, shape: c.shape ?? 'square', region: { kind: 'rect', cols: c.cols, rows: c.rows }, opts: { straighten: true, fillers: true, gapMm: 4, rowDefs: [{ count: 3, offset: 0 }, { count: 2, offset: 1 }, { count: 3, offset: 0 }] } }));
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const p of pieces) {
      const ps = p.poly.length ? p.poly : [[p.cx - p.size, p.cy - p.size], [p.cx + p.size, p.cy + p.size]];
      for (const [x, y] of ps) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
    }
    const m = Math.max(x1 - x0, y1 - y0) * 0.06;
    return { pieces, vb: `${x0 - m} ${y0 - m} ${x1 - x0 + 2 * m} ${y1 - y0 + 2 * m}`, main: pieces[0]?.kind };
  }, [id]);
  return (
    <svg className="ml-tiling-icon" width={size} height={size} viewBox={data.vb} aria-hidden="true">
      {data.pieces.map((p, i) => {
        const cls = p.part !== 'full' ? 'is-part' : p.kind === data.main ? 'is-main' : 'is-filler';
        return p.poly.length
          ? <polygon key={i} className={cls} points={p.poly.map((q) => q.join(',')).join(' ')} />
          : <circle key={i} className={cls} cx={p.cx} cy={p.cy} r={p.size} />;
      })}
      {id === 'bunting' && <line className="ml-tiling-icon__cord" x1={data.pieces[0]?.cx - 8} x2={(data.pieces.at(-1)?.cx ?? 0) + 8} y1={0} y2={0} />}
    </svg>
  );
});
