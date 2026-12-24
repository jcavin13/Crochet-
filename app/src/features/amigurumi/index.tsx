// Amigurumi page: shapes of revolution → patterns (Shape tab) and gauge maths (Gauge tab).
// The active tab is in the URL (#/amigurumi?tab=gauge) so it can be linked.
import { Link, useSearchParams } from 'react-router-dom';
import { navByKey } from '@/app/nav';
import { Icon, Page, PageHeader, Tabs } from '@/ui';
import { ShapeTab } from './ShapeTab';
import { GaugeTab } from './GaugeTab';
import './amigurumi.css';

type Tab = 'shape' | 'gauge';

export default function AmigurumiPage() {
  const [search, setSearch] = useSearchParams();
  const tab: Tab = search.get('tab') === 'gauge' ? 'gauge' : 'shape';
  return (
    <Page wide>
      <PageHeader
        kicker="Amigurumi & sizing"
        title={tab === 'shape' ? 'Round shape' : 'Gauge calculator'}
        description={tab === 'shape'
          ? 'Draw half the outline of a round shape; get stitch counts per round for your yarn and hook, with increases spread evenly.'
          : 'Your gauge and a measurement in; stitches, rows and ready-to-work patterns out.'}
      />
      {tab === 'shape' && <p className="ami-whole"><Icon name={navByKey.animals.icon} size={18} /> <span>Want a whole animal, with a pattern for every part and where to sew it on? <Link to={navByKey.animals.path}>{navByKey.animals.label}</Link></span></p>}
      <Tabs<Tab>
        label="Amigurumi tools"
        className="ami-tabs"
        value={tab}
        onChange={(t) => setSearch(t === 'shape' ? {} : { tab: t }, { replace: true })}
        tabs={[{ id: 'shape', label: 'Shape' }, { id: 'gauge', label: 'Gauge calculator' }]}
      />
      <div className="ami-body" role="tabpanel">{tab === 'shape' ? <ShapeTab /> : <GaugeTab />}</div>
    </Page>
  );
}
