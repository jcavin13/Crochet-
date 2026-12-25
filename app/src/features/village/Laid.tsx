/** The 3D page of a village pattern: the piece on its card form, by day and with its windows lit; the usual views stay one button away. */
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { PatternPicker } from '@/app';
import { colorOf, type Pattern } from '@/core/graph';
import { laidOut } from '@/core/village';
import { GrowButton } from '@/features/film/GrowButton';
import { webglAvailable } from '@/features/sim/SimView';
import { Button, Icon, Page, PageHeader, SegmentedControl } from '@/ui';
import { Stage } from './stage';
import { LED, sizeWords } from './words';
import '@/features/animals/animals.css';
import './village.css';

export default function Laid({ id, pattern, title, children }: { id: string; pattern: Pattern; title: string; children: ReactNode }) {
  const laid = useMemo(() => laidOut(pattern), [pattern]), [usual, setUsual] = useState(false), [evening, setEvening] = useState(false), canvas = useRef<HTMLCanvasElement>(null), box = useRef<HTMLDivElement>(null), stage = useRef<Stage | null>(null), show = !!laid && !usual && webglAvailable();
  useEffect(() => {
    if (!show || !laid) return;
    const s = new Stage(canvas.current!, { touch: matchMedia('(pointer: coarse)').matches, still: matchMedia('(prefers-reduced-motion: reduce)').matches }), g = pattern.graph;
    stage.current = s;
    s.add('piece', { key: 'piece', plan: laid.plan, problems: [], network: laid.network, positions: laid.positions, inks: g.nodes.map((n) => colorOf(g, n.id) ?? null), glows: laid.glows, filling: [], details: [], stitches: g.nodes.length, yarn: [], ms: 0 }, Object.fromEntries((pattern.meta.palette ?? []).map((c) => [c.key, c.hex ?? '#cbb894'])));
    const fit = () => { const r = box.current?.getBoundingClientRect(); if (r) s.size(r.width, r.height); }; fit(); s.stand([{ id: 'piece', model: 'piece', x: 0, z: 0, turn: 0 }]); s.look();
    const o = new ResizeObserver(fit); o.observe(box.current!);
    return () => { o.disconnect(); s.dispose(); stage.current = null; };
  }, [show, laid, pattern]);
  useEffect(() => { stage.current?.time(evening); }, [evening, show]);
  if (!show || !laid) return <>{children}</>;
  return (
    <Page wide className="sim-page">
      <PageHeader title={title} actions={<PatternPicker value={id} />} />
      <div className="vi-laid">
        <div ref={box} className="vi-scene" data-evening={evening || undefined} role="group" aria-label={`${title} in 3D. Drag to turn it.`}><canvas ref={canvas} className="vi-scene__3d" />
          <button type="button" className="an-round an-reset" aria-label="Look from the front again" title="Look from the front again" onClick={() => stage.current?.look()}><Icon name="cube" size={18} /></button></div>
        <div className="vi-bar"><SegmentedControl<'day' | 'evening'> label="Time of day" value={evening ? 'evening' : 'day'} onChange={(t) => setEvening(t === 'evening')} options={[{ value: 'day', label: 'Day' }, { value: 'evening', label: 'Evening' }]} /><GrowButton size="sm" pattern={pattern} title={title} badge /><Button size="sm" onClick={() => setUsual(true)}>The usual 3D views</Button></div>
        <p>{sizeWords(laid.plan.design, laid.plan.size)}, {pattern.graph.nodes.length.toLocaleString('en')} stitches. It is shown as it lies on its form, every stitch where the pattern puts it. Sizes are estimates from usual stitch sizes.</p>
        <p className="ht-note">{(laid.plan.design.what === 'house' || laid.plan.design.what === 'lamp') && `${LED} `}Without its form the lace is soft: the usual views show it like that. <Link to="/village">To the tiny village</Link></p>
      </div>
    </Page>
  );
}
