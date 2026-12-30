// Amigurumi (#/amigurumi): a round shape from its outline, in the shared page of the designers (app/DesignerShell), or the gauge
// calculator (?tab=gauge, which other pages lead to), a plain page under the same title and the same choice.
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { DesignerShell, KindRow, type DesignerShellProps } from '@/app/DesignerShell';
import { NewBadge } from '@/app/NewBadge';
import { navByKey } from '@/app/nav';
import { Button, Dialog, Icon, Menu, Page } from '@/ui';
import { ShapeTab } from './ShapeTab';
import { GaugeTab } from './GaugeTab';
import './amigurumi.css';

/** The tabs of a shape. */
export type AmiTab = 'change' | 'pattern' | 'chart' | '3d' | 'rounds' | 'yarn';
/** What the shape puts into the shared page; its name, the choice of what to make and the explanation are the same for both. */
export type AmiShell = (p: Omit<DesignerShellProps<AmiTab>, 'page' | 'kinds' | 'how' | 'kind'>) => ReactNode;

const nav = navByKey.amigurumi;
const Kinds = ({ now }: { now: 'shape' | 'gauge' }) => <KindRow label="A shape, or the gauge calculator" now={now} items={[
  { key: 'shape', label: 'A shape', icon: 'ami', to: '/amigurumi' }, { key: 'gauge', label: 'Gauge calculator', icon: 'grid', to: '/amigurumi?tab=gauge' },
]} />;
const HOW = <>
  <p>Start from one of the shapes, or draw half the outline of your own. The page works out the stitch count of every round for your yarn and hook, with the increases spread evenly, and writes the pattern.</p>
  <p>The picture shows what the stitch counts make, not your drawing: rounds and stitches are whole, so the two differ a little.</p>
  <p>The gauge calculator turns your own gauge and a measurement into stitches and rows. Sizes come from usual stitch sizes until you enter your own.</p>
</>;

export const shell: AmiShell = (p) => <DesignerShell<AmiTab> page="amigurumi" {...p} className="ami-page" kinds={<Kinds now="shape" />} how={HOW} />;

export default function AmigurumiPage() {
  const [search] = useSearchParams(), gauge = search.get('tab') === 'gauge', was = useRef(gauge);
  // from one to the other: at the beginning of the page
  useEffect(() => { if (was.current !== gauge) { was.current = gauge; window.scrollTo({ top: 0 }); } }, [gauge]);
  return gauge ? <GaugePage /> : <ShapeTab shell={shell} />;
}

/** The way to a whole animal, under the shapes to start from. */
export const WholeAnimal = () => <p className="ami-whole"><Icon name={navByKey.animals.icon} size={18} /> <span>Want a whole animal, with a pattern for every part and where to sew it on? <Link to={navByKey.animals.path}>{navByKey.animals.label}</Link></span></p>;

function GaugePage() {
  const [how, setHow] = useState(false);
  return (
    <Page wide className="ds-page ami-page ami-page--gauge">
      <header className="ds-head">
        <h1 className="ds-title">{nav.label}{nav.isNew && <>{' '}<NewBadge /></>}</h1>
        <Menu label="More" items={[{ label: 'How this works', icon: 'help', onSelect: () => setHow(true) }]} trigger={<Button className="ds-dots" icon="more" aria-label="More" title="More" />} />
      </header>
      <Kinds now="gauge" />
      <p className="ami-lead">Your gauge and a measurement in; stitches, rows and a ready pattern out.</p>
      <GaugeTab />
      <Dialog open={how} onClose={() => setHow(false)} sheet title="How this works"><div className="ds-how"><p>{nav.blurb}</p>{HOW}</div></Dialog>
    </Page>
  );
}
