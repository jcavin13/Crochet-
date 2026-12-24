// The piece itself above the words: the chart, or the piece in 3D as far as it is made. A chart the
// app cannot draw truly is not shown while one works from it: it says so, and the words go on.
import { Suspense, lazy, useEffect, useMemo, useState } from 'react';
import type { Pattern } from '@/core/graph';
import { colorOf } from '@/core/graph';
import { yarnColorsOf, YARN_FALLBACK, type ChartLayout } from '@/core/chart';
import { paramsFor } from '@/core/params';
import type { Hand, Place, Range } from '@/core/along';
import { cannotDrawReason, chartCannotDraw, getChartLayout, getChartVerdict, MAX_CHART_NODES } from '@/features/chart/ChartView';
import { useSettings } from '@/store';
import { Button, Icon } from '@/ui';
import { AlongChart } from './AlongChart';
import type { AlongView } from '../persist';

const Along3D = lazy(() => import('./Along3D'));

/** The chart's layout, worked out after the words are on the screen. */
export function useLayoutSoon(pattern: Pattern, wanted: boolean): ChartLayout | null {
  const [got, setGot] = useState<{ g: object; l: ChartLayout } | null>(null);
  const can = wanted && pattern.graph.nodes.length <= MAX_CHART_NODES;
  useEffect(() => {
    if (!can) return;
    const t = setTimeout(() => setGot({ g: pattern.graph, l: getChartLayout(pattern, paramsFor(pattern)) }), 0);
    return () => clearTimeout(t);
  }, [can, pattern]);
  return can && got?.g === pattern.graph ? got.l : null;
}

/** Hex colour of every stitch's yarn (undefined: a pattern without colours), looked up once per stretch of colour. */
export function useYarnOf(pattern: Pattern): (id: number) => string | undefined {
  return useMemo(() => {
    const yarn = yarnColorsOf(pattern);
    if (!yarn) return () => undefined;
    const hex = new Map(yarn.palette.map((p) => [p.key, p.hex ?? YARN_FALLBACK]));
    const g = pattern.graph;
    return (id: number) => { const k = colorOf(g, id); return k === undefined ? undefined : hex.get(k); };
  }, [pattern]);
}

export interface PictureProps {
  pattern: Pattern; place: Place; hand: Hand; view: Exclude<AlongView, 'words'>;
  round: number;
  overview: boolean; onOverview: (v: boolean) => void;
  look?: ReadonlySet<number>; lookAt?: Range; picked?: number; onPick?: (id: number) => void;
  reduced: boolean; label: string;
  onWords: () => void; on3D: () => void;
  layout: ChartLayout | null;
  /** no stitch is being made (the end of a round): the picture stays at this one */
  seatFrom?: number;
}

export function Picture({ pattern, place, hand, view, round, overview, onOverview, look, lookAt, picked, onPick, reduced, label, onWords, on3D, layout, seatFrom }: PictureProps) {
  const graph = pattern.graph;
  const theme = useSettings((s) => s.theme);
  const [scheme, setScheme] = useState(0);
  useEffect(() => {
    const mq = window.matchMedia?.('(prefers-color-scheme: dark)'), on = () => setScheme((n) => n + 1);
    mq?.addEventListener?.('change', on);
    return () => mq?.removeEventListener?.('change', on);
  }, []);
  const yarnOf = useYarnOf(pattern);
  const [free, setFree] = useState(false), [follow, setFollow] = useState(0);
  const [anyway, setAnyway] = useState(false);
  const wrong = useMemo(() => (layout && view === 'chart' ? chartCannotDraw(layout, Math.min(round + 1, graph.rounds.length - 1), graph) : undefined), [layout, view, round, graph]);

  if (!graph.nodes.length) return <p className="al-wait">There is nothing to draw yet.</p>;
  if (view === '3d') {
    return (
      <Suspense fallback={<p className="al-wait" role="status">Getting the piece ready…</p>}>
        <Along3D pattern={pattern} place={place} seatFrom={seatFrom} hand={hand} overview={overview} yarnOf={yarnOf} reduced={reduced} label={label} onWords={onWords} onOverview={onOverview} />
      </Suspense>
    );
  }
  if (graph.nodes.length > MAX_CHART_NODES) {
    return <Cannot text={`This piece has ${graph.nodes.length.toLocaleString('en')} stitches and chains, too many to draw as a chart here.`} onWords={onWords} on3D={on3D} />;
  }
  if (!layout) return <p className="al-wait" role="status">Drawing the chart…</p>;
  if (wrong !== undefined && !anyway) {
    const why = cannotDrawReason(getChartVerdict(layout, graph), wrong), where = layout.rounds[wrong]?.label ?? '';
    return (
      <Cannot
        text={why === 'crowded' ? `In ${where} so many symbols would lie on top of each other that you could not follow the chart.` : `The app cannot draw ${where} of this piece truly yet, and a wrong chart would lead you astray.`}
        onWords={onWords} on3D={on3D} onAnyway={() => setAnyway(true)}
      />
    );
  }
  return (
    <>
      <AlongChart
        graph={graph} layout={layout} place={place} seatFrom={seatFrom} hand={hand} colorOf={yarnOf} overview={overview} look={look} lookAt={lookAt} picked={picked} onPick={onPick}
        reduced={reduced} theme={`${theme}${scheme}`} label={label} onFree={setFree} followKey={follow}
      />
      <div className="al-pic__tools">
        {free && <button type="button" className="al-chip" onClick={() => setFollow((n) => n + 1)}><Icon name="hook" size={16} /> Back to the work</button>}
        <button type="button" className="al-chip" aria-pressed={overview} aria-label="Whole piece" onClick={() => onOverview(!overview)}><Icon name={overview ? 'zoom-in' : 'zoom-out'} size={16} /> <span>{overview ? 'Close up' : 'Whole piece'}</span></button>
      </div>
      {!overview && !free && place.now && (
        <p className="al-key" aria-hidden="true"><span className="al-key__now">now</span>{place.into.length > 0 && <span className="al-key__in">hook goes in here</span>}</p>
      )}
    </>
  );
}

export function Cannot({ text, onWords, on3D, onAnyway }: { text: string; onWords: () => void; on3D?: () => void; onAnyway?: () => void }) {
  return (
    <div className="al-cannot" role="note">
      <p>{text} The words below are right: go by them.</p>
      <div className="al-cannot__acts">
        <Button size="sm" onClick={onWords}>Words only</Button>
        {on3D && <Button size="sm" onClick={on3D}>Show it in 3D</Button>}
        {onAnyway && <Button size="sm" variant="ghost" onClick={onAnyway}>Draw it anyway</Button>}
      </div>
    </div>
  );
}
