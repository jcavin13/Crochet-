// Amigurumi page: shapes of revolution → patterns (Shape tab) and gauge maths (Gauge tab).
// The active tab is in the URL (#/amigurumi?tab=gauge) so it can be linked.
import { Link, useSearchParams } from 'react-router-dom';
import { DesignerHeader, type DesignerHeaderProps } from '@/app/DesignerHeader';
import { navByKey } from '@/app/nav';
import { Icon, Page, Tabs } from '@/ui';
import { ShapeTab } from './ShapeTab';
import { GaugeTab } from './GaugeTab';
import './amigurumi.css';

type Tab = 'shape' | 'gauge';
/** What the open tab puts on the header's buttons. */
export type AmiHeadButtons = Pick<DesignerHeaderProps, 'kind' | 'start' | 'history' | 'actions'>;

export default function AmigurumiPage() {
  const [search, setSearch] = useSearchParams();
  const tab: Tab = search.get('tab') === 'gauge' ? 'gauge' : 'shape';
  const head = (buttons: AmiHeadButtons) => (
    <>
      <DesignerHeader page="amigurumi" {...buttons}
        line={tab === 'gauge' ? 'Your gauge and a measurement in; stitches, rows and a ready pattern out.' : undefined}
        how={<>
          <p>Draw half the outline of a round shape. The page works out the stitch count of every round for your yarn and hook, with the increases spread evenly, and writes the pattern.</p>
          <p>The gauge calculator turns your own gauge and a measurement into stitches and rows. Sizes come from usual stitch sizes until you enter your own.</p>
        </>} />
      {tab === 'shape' && <p className="ami-whole"><Icon name={navByKey.animals.icon} size={18} /> <span>Want a whole animal, with a pattern for every part and where to sew it on? <Link to={navByKey.animals.path}>{navByKey.animals.label}</Link></span></p>}
      <Tabs<Tab>
        label="Amigurumi tools"
        className="ami-tabs"
        value={tab}
        onChange={(t) => setSearch(t === 'shape' ? {} : { tab: t }, { replace: true })}
        tabs={[{ id: 'shape', label: 'Shape' }, { id: 'gauge', label: 'Gauge calculator' }]}
      />
    </>
  );
  return (
    <Page wide>
      {tab === 'shape' ? <ShapeTab head={head} /> : <>{head({})}<div className="ami-body" role="tabpanel"><GaugeTab /></div></>}
    </Page>
  );
}
