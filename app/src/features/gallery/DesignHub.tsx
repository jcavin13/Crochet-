// The Design tab: everything one can make, in pictures, in groups by what it is (app/makes.ts). The order is that of the menu.
import type { CSSProperties } from 'react';
import { Page, PageHeader } from '@/ui';
import { NEW_WORDS } from '@/app/DesignerHeader';
import { Find } from '@/app/Find';
import { MAKES, type MakeGroup } from '@/app/makes';
import { DESIGNERS } from '@/app/nav';
import { MakeCards } from './MakeCards';
import './gallery.css';

/** The groups on shelves: as many beside each other as come to no more than eight cards, so that every shelf is full on a wide screen. */
export function shelves(groups: readonly MakeGroup[], most = 8): { n: number; groups: MakeGroup[] }[] {
  const out: { n: number; groups: MakeGroup[] }[] = [];
  for (const g of groups) { const last = out[out.length - 1]; if (last && last.n + g.items.length <= most) { last.groups.push(g); last.n += g.items.length; } else out.push({ n: g.items.length, groups: [g] }); }
  return out;
}

export default function DesignHub() {
  return (
    <Page className="hub">
      <PageHeader title="Design" description="Pick what you want to make. You get a written pattern, checked round by round, that you can change, chart and count." />
      <Find />
      {shelves(MAKES).map((s) => (
        <div key={s.groups[0].title} className="hub-shelf" style={{ '--of': s.n } as CSSProperties}>
          {s.groups.map((g) => (
            <section key={g.title} className="hub-group" data-few={g.items.length < 3 || undefined} data-many={g.items.length > 4 || undefined} style={{ '--n': g.items.length } as CSSProperties}>
              <h2 className="hub-group__title">{g.title}</h2>
              <MakeCards items={g.items} say />
            </section>
          ))}
        </div>
      ))}
      {DESIGNERS.some((d) => d.isNew) && <p className="hub-new">{NEW_WORDS}</p>}
    </Page>
  );
}
