/**
 * A mathematical piece in the 3D view of the pattern pages, shown as on its own page. It is known again from the pattern alone, by its `source:`
 * line and by its stitches; one that somebody has changed is shown like any other pattern.
 */
import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { PatternPicker } from '@/app';
import type { Graph, Pattern } from '@/core/graph';
import { factsOf, NAMES, planMaths, readSource, type MathDesign } from '@/core/maths';
import { compilePattern } from '@/core/notation';
import '@/features/animals/animals.css';
import { Card, Page, PageHeader } from '@/ui';
import './maths.css';
import MathsView from './MathsView';
import { sizeWords } from './state';
import { useMaths } from './useMaths';

const known = new WeakMap<Graph, MathDesign | null>();
const stitches = (g: Graph) => g.nodes.map((n) => `${n.type}${n.into.map((a) => ('node' in a ? `${a.node}${a.part ?? ''}` : `s${a.space}`)).join('+')}`).join(' ');
/** The design a pattern was made from, if its stitches are still the same. */
export function mathsOf(p: Pick<Pattern, 'meta' | 'graph'>): MathDesign | null {
  const had = known.get(p.graph); if (had !== undefined) return had;
  const d = readSource(p.meta.source, p.meta.params); let out: MathDesign | null = null;
  if (d) { const own = compilePattern(planMaths(d).text).pattern; if (own && stitches(own.graph) === stitches(p.graph)) out = d; }
  known.set(p.graph, out); return out;
}
export function MathsInSim({ id, title, pattern, design }: { id: string; title: string; pattern: Pattern; design: MathDesign }) {
  const { drawn, error, drawing } = useMaths(design), a = NAMES[design.piece], n = drawn?.shape?.numbers, facts = n ? factsOf(design, n) : [];
  // (in the yarns the pattern names now)
  const made = useMemo(() => drawn && { ...drawn, plan: { ...drawn.plan, yarns: drawn.plan.yarns.map((y) => ({ ...y, hex: pattern.meta.palette?.find((c) => c.key === y.key)?.hex ?? y.hex })) } }, [drawn, pattern.meta.palette]);
  return (
    <Page wide className="sim-page">
      <PageHeader title={title} actions={<PatternPicker value={id} />} />
      <div className="sim-layout">
        <div className="sim-main"><div className="an-stage ms-insim" data-state={drawing ? 'busy' : 'ready'} role="group" aria-label={`${title} in 3D. Drag to turn it.`}>{made ? <MathsView made={made} /> : <p className="an-stage__busy" role="status">{error ?? 'Working out the shape…'}</p>}</div>
          <p className="sim-mode-note small muted">{a.picture}</p></div>
        <aside className="sim-side"><Card>
          <h2 className="ui-card__title">{a.name}</h2><p className="small">{a.say}</p>
          {n && <p className="small"><strong>About {sizeWords(n.size, 'cm')}</strong></p>}
          <dl className="ms-facts">{facts.map((f) => <div key={f.label}><dt>{f.label}</dt><dd><b>{f.value}</b></dd></div>)}</dl>
          <p className="small"><Link to={`/maths?piece=${design.piece}`}>Make another in Maths in yarn</Link></p>
        </Card></aside>
      </div>
    </Page>
  );
}
