/** The cord or ring that stitches are worked over (notation.md 3.17), as a line along their base. */
import { memo, useMemo } from 'react';
import { cordRuns, type ChartLayout, type ChartNode } from '@/core/chart';

export const CordLines = memo(function CordLines({ layout, upto, level, only, cut, showBehind = true }: {
  layout: ChartLayout; upto: number;
  /** Per node, the part of the piece a view shows (2 = in full): the line is drawn under stitches at least `only`. */
  level?: Uint8Array; only?: number;
  /** Row counter: the line is drawn faintly under stitches after this one. */
  cut?: number;
  showBehind?: boolean;
}) {
  const parts = useMemo(() => {
    const shown = (n: ChartNode) => (showBehind || !n.behind) && (!level || (level[n.id] ?? 0) >= (only ?? 1));
    if (cut === undefined) return [{ cls: '', runs: cordRuns(layout, upto, shown) }];
    return [
      { cls: '', runs: cordRuns(layout, upto, (n) => n.id <= cut && shown(n)) },
      { cls: 'ch-dim', runs: cordRuns(layout, upto, (n) => n.id > cut && shown(n)) },
    ];
  }, [layout, upto, level, only, cut, showBehind]);
  if (!parts.some((p) => p.runs.length)) return null;
  return (
    <g aria-hidden="true">
      {parts.map((p) => p.runs.length > 0 && (
        <g key={p.cls} className={p.cls || undefined}>
          {p.runs.map((r, i) => <path key={i} className={`ch-over ch-over--${r.kind}${r.behind ? ' ch-behind' : ''}`} d={r.d} />)}
        </g>
      ))}
    </g>
  );
});
