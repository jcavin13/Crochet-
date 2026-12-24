// The Design tab: everything one can make, in pictures, in groups by what it is (app/makes.ts). The order is that of the menu.
import type { CSSProperties } from 'react';
import { Page, PageHeader } from '@/ui';
import { NEW_WORDS } from '@/app/DesignerHeader';
import { Find } from '@/app/Find';
import { MAKES } from '@/app/makes';
import { DESIGNERS } from '@/app/nav';
import { NewDot } from '@/app/NewBadge';
import { MakeCards } from './MakeCards';
import './gallery.css';

export default function DesignHub() {
  return (
    <Page className="hub">
      <PageHeader title="Design" description="Pick what you want to make. You get a written pattern, checked round by round, that you can change, chart and count." />
      <Find />
      <div className="hub-groups">
        {MAKES.map((g) => (
          <section key={g.title} className="hub-group" data-many={g.items.length > 4 || undefined} style={{ '--n': g.items.length } as CSSProperties}>
            <h2 className="hub-group__title">{g.title}</h2>
            <MakeCards items={g.items} say />
          </section>
        ))}
      </div>
      {DESIGNERS.some((d) => d.isNew) && <p className="hub-new"><NewDot /> {NEW_WORDS}</p>}
    </Page>
  );
}
