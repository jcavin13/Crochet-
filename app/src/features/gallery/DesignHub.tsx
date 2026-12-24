// The Design tab: one page that leads to every designer, in the groups and the order of the menu (DESIGN_GROUPS in app/nav.ts).
// Round lace (doily, snowflake, mandala) is one designer with three kinds, so it is one entry here with the three as quick choices.
import type { CSSProperties } from 'react';
import { Link } from 'react-router-dom';
import { Icon, Page, PageHeader } from '@/ui';
import { NEW_WORDS } from '@/app/DesignerHeader';
import { Find } from '@/app/Find';
import { DESIGN_GROUPS, LACE_KINDS, navByKey } from '@/app/nav';
import { LabelWithNew, NewDot } from '@/app/NewBadge';
import './gallery.css';

export default function DesignHub() {
  const anyNew = DESIGN_GROUPS.some((g) => g.keys.some((k) => navByKey[k].isNew));
  return (
    <Page className="hub">
      <PageHeader title="Design" description="What do you want to make? Every design is checked round by round and ends as an ordinary written pattern you can save, change, chart and count." />
      <Find />
      <div className="hub-groups">
        {DESIGN_GROUPS.map((g) => (
          <section key={g.title} className="hub-group" style={{ '--n': g.keys.length } as CSSProperties}>
            <h2 className="hub-group__title">{g.title}</h2>
            <div className="hub-list">
              {g.keys.map((k) => {
                const d = navByKey[k];
                return (
                  <div key={k} className="hub-card">
                    <Link to={d.path} className="hub-card__main">
                      <span className="gal-make__icon"><Icon name={d.icon} size={24} /></span>
                      <span className="hub-card__text">
                        <span className="hub-card__name"><LabelWithNew label={d.label} isNew={d.isNew} dot /></span>
                        <span className="hub-card__blurb">{d.blurb}</span>
                      </span>
                      <Icon name="chevron-right" className="hub-card__chev" />
                    </Link>
                    {d.key === 'lace' && (
                      <div className="hub-kinds" role="group" aria-label="Round lace: what to design">
                        {LACE_KINDS.map((x) => <Link key={x.kind} to={`/designer?kind=${x.kind}`} className="hub-kind">{x.label}</Link>)}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </section>
        ))}
      </div>
      {anyNew && <p className="hub-new"><NewDot /> {NEW_WORDS}</p>}
    </Page>
  );
}
