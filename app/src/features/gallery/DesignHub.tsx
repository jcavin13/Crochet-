// The Design tab: one page that leads to every designer. Round lace (doily, snowflake, mandala) is
// one designer with three kinds, so it is one entry here with the three kinds as quick choices.
import { Link } from 'react-router-dom';
import { Icon, Page, PageHeader } from '@/ui';
import { LACE_KINDS, navByKey } from '@/app/nav';
import { LabelWithNew } from '@/app/NewBadge';
import './gallery.css';

const GROUPS: { title: string; keys: string[] }[] = [
  { title: 'In the round', keys: ['lace', 'balls'] },
  { title: 'To wear', keys: ['shawls', 'hats'] },
  { title: 'Motifs and blankets', keys: ['motifs', 'blanket'] },
  { title: 'Picture grids', keys: ['pixel'] },
  { title: 'Edges', keys: ['edging'] },
  { title: 'Stuffed shapes', keys: ['amigurumi', 'animals'] },
];

export default function DesignHub() {
  return (
    <Page className="hub">
      <PageHeader title="Design" description="Make a new pattern from a few choices. Every design is checked round by round and ends as an ordinary written pattern you can save, edit, chart and count." />
      {GROUPS.map((g) => (
        <section key={g.title} className="hub-group">
          <h2 className="hub-group__title">{g.title}</h2>
          <div className="hub-list">
            {g.keys.map((k) => {
              const d = navByKey[k];
              return (
                <div key={k} className="hub-card">
                  <Link to={d.path} className="hub-card__main">
                    <span className="gal-make__icon"><Icon name={d.icon} size={24} /></span>
                    <span className="hub-card__text">
                      <span className="hub-card__name"><LabelWithNew label={d.label} isNew={d.isNew} /></span>
                      <span className="hub-card__blurb">{d.blurb}</span>
                    </span>
                    <Icon name="chevron-right" className="hub-card__chev" />
                  </Link>
                  {d.key === 'lace' && (
                    <div className="hub-kinds" role="group" aria-label="Round lace: what to design">
                      {LACE_KINDS.map((x) => (
                        <Link key={x.kind} to={`/designer?kind=${x.kind}`} className="hub-kind">
                          <strong>{x.label}</strong>
                          <span>{x.blurb}</span>
                        </Link>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      ))}
    </Page>
  );
}
