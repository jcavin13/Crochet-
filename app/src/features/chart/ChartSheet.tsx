/** A chart on a sheet of paper, with its key, for the designers' Print. Goes into a `Paper` (or whatever puts a sheet on the page alone). */
import { useMemo } from 'react';
import { chartToSvg, DEFAULT_COLORS, layoutChart, yarnColorsOf } from '@/core/chart';
import type { Pattern } from '@/core/graph';
import type { ParamSet } from '@/core/params';

export function ChartSheet({ pattern, params, title, note, terms, colours, className }: { pattern: Pattern; params: ParamSet; title: string; note?: string; terms: 'US' | 'UK'; /** more than one thread: the symbols keep their colours */ colours?: boolean; className?: string }) {
  const svg = useMemo(() => chartToSvg(layoutChart(pattern.graph, params), { showFlatness: false, terms, ...(colours ? { yarn: yarnColorsOf(pattern), colors: { ...DEFAULT_COLORS, bg: '#ffffff', band: '#ffffff' } } : { mono: true }) }), [pattern, params, terms, colours]);
  return <div className={className}><h1>{title}</h1>{note && <p>{note}</p>}<div className="chart-sheet" role="img" aria-label={`The chart of ${title}`} dangerouslySetInnerHTML={{ __html: svg }} /></div>;
}
