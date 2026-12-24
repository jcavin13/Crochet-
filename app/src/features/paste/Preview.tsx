// The live little picture beside the reading: the chart, or the piece in 3D. A piece that is stuffed
// says more in 3D than as a chart, so it starts there.
import { Suspense, lazy, useMemo, useState } from 'react';
import type { Pattern } from '@/core/graph';
import { paramsFor, simConfig } from '@/core/params';
import { analyzeFlatness } from '@/core/flatness';
import { buildNetwork, closedParts } from '@/core/sim';
import { SegmentedControl } from '@/ui';
import { ChartView, chartCannotDraw, useChartLayout, MAX_CHART_NODES } from '@/features/chart/ChartView';
import { flatIntended } from '@/features/sim/explain';
import { STUFF0 } from '@/features/sim/stuffed';

const SimView = lazy(() => import('@/features/sim/SimView').then((m) => ({ default: m.SimView })));
type Look = 'chart' | '3d';

export function Preview({ pattern, title, partial, parts }: { pattern: Pattern; title: string; /** some rounds are not read */ partial: boolean; parts: number }) {
  const [picked, setPicked] = useState<Look | null>(null);
  const small = pattern.graph.nodes.length <= MAX_CHART_NODES;
  const closes = useMemo(() => {
    if (!small || partial) return false;
    try { return closedParts(buildNetwork(pattern.graph, paramsFor(pattern), simConfig)).ok; } catch { return false; }
  }, [pattern, small, partial]);
  // a piece meant to lie flat is shown pinned out, as the 3D page does
  const flat = useMemo(() => {
    if (closes) return false;
    try { const p = paramsFor(pattern); return flatIntended(pattern.graph, analyzeFlatness(pattern.graph, p, { rule: 'v0.4.4' }), p.id); } catch { return false; }
  }, [pattern, closes]);
  const [leftOut, setLeftOut] = useState<string[]>([]);
  const look = picked ?? (closes ? '3d' : 'chart');
  return (
    <>
      <div className="pa-look">
        <SegmentedControl<Look> label="Show" value={look} onChange={setPicked} options={[{ value: 'chart', label: 'Chart' }, { value: '3d', label: '3D' }]} />
        {parts > 1 && <span className="muted small">{parts} parts</span>}
      </div>
      <div className="pa-chart">
        {look === 'chart' ? <Chart pattern={pattern} title={title} small={small} />
          : <Suspense fallback={<p className="muted small pa-chart__none">Loading the 3D view…</p>}><SimView pattern={pattern} params={paramsFor(pattern)} onStatus={(s) => setLeftOut((v) => (v.join() === (s.stuffed?.leftOut ?? []).join() ? v : s.stuffed?.leftOut ?? []))} {...(closes ? { stuff: STUFF0 } : { blocked: flat, showPins: false })} /></Suspense>}
      </div>
      <p className="muted small pa-look__say">{partial ? 'Only what was read so far.' : look === '3d' ? (closes ? `Stuffed, as the stitch counts shape it: an estimate.${leftOut.length ? ` Not shown: ${leftOut.map((n) => n.toLowerCase()).join(', ')}.` : ''}` : flat ? 'Pinned out flat: an estimate.' : 'As the stitch counts shape it: an estimate.') : ''}</p>
    </>
  );
}

function Chart({ pattern, title, small }: { pattern: Pattern; title: string; small: boolean }) {
  return small ? <DrawnChart pattern={pattern} title={title} /> : <ChartView pattern={pattern} ariaLabel={`Chart of ${title}`} />;
}
function DrawnChart({ pattern, title }: { pattern: Pattern; title: string }) {
  const layout = useChartLayout(pattern);
  const cannot = useMemo(() => chartCannotDraw(layout, undefined, pattern.graph) !== undefined, [layout, pattern]);
  if (cannot) return <p className="muted small pa-chart__none">This piece is not flat enough to be drawn as a chart. Look at it in 3D; the written pattern and its counts are not affected.</p>;
  return <ChartView pattern={pattern} layout={layout} showFlatness={false} hideViewControls ariaLabel={`Chart of ${title}`} />;
}
