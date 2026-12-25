/**
 * A mathematical piece in the 3D view of the pattern pages, shown as on its own page. It is known again from the pattern alone, by its `source:`
 * line and by its stitches; one that somebody has changed is shown like any other pattern.
 */
import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { PatternPicker } from '@/app';
import type { Pattern } from '@/core/graph';
import { factsOf, NAMES, type MathDesign } from '@/core/maths';
import { GrowButton } from '@/features/film/GrowButton';
import '@/features/animals/animals.css';
import { Card, Page, PageHeader } from '@/ui';
import './maths.css';
import MathsView from './MathsView';
import { sizeWords } from './state';
import { seenFrom } from './words';
import { useMaths } from './useMaths';

export { mathsOf } from './known';
export function MathsInSim({ id, title, pattern, design }: { id: string; title: string; pattern: Pattern; design: MathDesign }) {
  const { drawn, error, drawing } = useMaths(design), a = NAMES[design.piece], n = drawn?.shape?.numbers, facts = n ? factsOf(design, n) : [];
  // (in the yarns the pattern names now)
  const made = useMemo(() => drawn && { ...drawn, plan: { ...drawn.plan, yarns: drawn.plan.yarns.map((y) => ({ ...y, hex: pattern.meta.palette?.find((c) => c.key === y.key)?.hex ?? y.hex })) } }, [drawn, pattern.meta.palette]);
  return (
    <Page wide className="sim-page">
      <PageHeader title={title} actions={<PatternPicker value={id} />} />
      <div className="sim-layout">
        <div className="sim-main"><div className="an-stage ms-insim" data-state={drawing ? 'busy' : 'ready'} role="group" aria-label={`${title} in 3D. Drag to turn it.`}>{made ? <MathsView made={made} /> : <p className="an-stage__busy" role="status">{error ?? 'Working out the shape…'}</p>}</div>
          {drawn?.shape && !drawing && <GrowButton pattern={pattern} title={title} badge solved={{ kind: 'free', axis: drawn.shape.up, seen: seenFrom(design.piece), positions: drawn.shape.positions, network: drawn.shape.network }} />}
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
