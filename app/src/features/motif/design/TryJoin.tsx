// "Try how it joins": the current motif, four copies, joined with the chosen method — emitted as a
// real project (core/motif/layout emit.ts), compiled, and shown in the chart with its join
// stitches. The quickest way to see whether an edge joins well (or which sides do not match).
import { useMemo, useState } from 'react';
import { usePageWords } from '@/app/pageTerms';
import { checkBadge, checkProject, DEFAULT_SPEC, planLayout, type JoinMethodId, type LayoutSpec, type TilingId } from '@/core/motif/layout';
import type { MotifDesign } from '@/core/motif/types';
import type { ParamSet } from '@/core/params';
import { ChartView } from '@/features/chart/ChartView';
import { Badge, Button, Icon, IconButton, SegmentedControl } from '@/ui';
import { plainly } from '../layout/words';

const TRY: Partial<Record<MotifDesign['shape'], { tiling: TilingId; cols: number; rows: number; what: string }>> = {
  square: { tiling: 'square-grid', cols: 2, rows: 2, what: '2 × 2 squares' },
  hexagon: { tiling: 'hex-pointy', cols: 2, rows: 2, what: '4 hexagons in a honeycomb' },
  triangle: { tiling: 'triangle-grid', cols: 2, rows: 1, what: '3 triangles in a row' },
  octagon: { tiling: 'strip', cols: 2, rows: 2, what: '2 × 2 octagons' },
  circle: { tiling: 'circle-square', cols: 2, rows: 2, what: '2 × 2 circles, joined at touch points' },
};

type Method = Extract<JoinMethodId, 'jayg' | 'sc-ridge' | 'slst' | 'whip-blo'>;

export function TryJoin({ design, params }: { design: MotifDesign; params: ParamSet }) {
  const [open, setOpen] = useState(false), words = usePageWords('motifs');
  const [method, setMethod] = useState<Method>('jayg');
  const t = TRY[design.shape];
  const result = useMemo(() => {
    if (!open || !t) return undefined;
    const d = { ...design, id: 'try' } as MotifDesign;
    const spec: LayoutSpec = {
      ...DEFAULT_SPEC, name: `${design.title} — join test`, tiling: t.tiling, region: { kind: 'rect', cols: t.cols, rows: t.rows }, options: {},
      kinds: { [t.tiling === 'circle-square' ? 'C' : 'A']: { designs: [{ id: 'try', weight: 1, colorways: [] }], blocks: 'checkerboard' } },
      join: { method: t.tiling === 'circle-square' ? 'jayg' : method, color: design.bands.at(-1)?.colorKey ?? 'A' }, border: { enabled: false, rounds: [] },
      palette: design.colors, placement: { rule: 'random', seed: 1 },
    };
    try {
      const plan = planLayout(spec, [d], params);
      return checkProject(plan, { params, mode: 'full', noFlatness: true });
    } catch (e) { return { error: (e as Error).message } as const; }
  }, [open, t, design, method, params]);
  if (!t) return null;
  if (!open) return <Button size="sm" icon="grid" className="mo-left" onClick={() => setOpen(true)}>Try how it joins</Button>;
  const c = result && 'status' in result ? result : undefined;
  const b = c ? checkBadge(c) : undefined;
  return (
    <section className="mo-tryjoin" aria-label="Try how it joins">
      <div className="mo-tryjoin__head">
        <h3 className="ds-h2">Try how it joins</h3>
        <IconButton icon="close" label="Close the join test" onClick={() => setOpen(false)} />
      </div>
      <p className="ds-small">{t.what}, with the stitches that join them.</p>
      {design.shape !== 'circle' && (
        <SegmentedControl<Method> label="Join" className="mo-seg" value={method} onChange={setMethod}
          options={[{ value: 'jayg', label: 'As you go' }, { value: 'sc-ridge', label: 'sc seam' }, { value: 'slst', label: 'sl st seam' }, { value: 'whip-blo', label: 'Whip stitch' }]} />
      )}
      {result && 'error' in result && <p className="small ml-warn">It could not be tried: {result.error}</p>}
      {b && <p className={`mo-tryjoin__badge is-${b.tone}`}><Badge tone={b.tone === 'ok' ? 'ok' : b.tone === 'error' ? 'error' : 'warning'}><Icon name={b.tone === 'ok' ? 'check' : 'alert'} size={14} /> {b.tone === 'ok' ? 'joins' : 'does not join'}</Badge> {plainly(b.text)}</p>}
      {c?.mismatches.slice(0, 2).map((m, i) => <p key={i} className="small mo-tryjoin__err">{plainly(m.message.replace(/^[^:]*: /, ''))}</p>)}
      {c?.view && <div className="mo-tryjoin__chart"><ChartView pattern={c.view} params={params} showFlatness={false} /></div>}
      {c?.status === 'ok' && c.guide.find((g) => g.text) && (
        <details className="small">
          <summary>The joining round, as worked by {c.guide.find((g) => g.text)!.example}</summary>
          <p className="mo-tryjoin__rnd">{words(c.guide.filter((g) => g.text).at(-1)!.text!)}</p>
        </details>
      )}
    </section>
  );
}
