/** Picture cards of what one can make (app/makes.ts), on Home and on the Design page. */
import { Link } from 'react-router-dom';
import type { Make } from '@/app/makes';
import { navByKey } from '@/app/nav';
import { LabelWithNew } from '@/app/NewBadge';
import { Icon } from '@/ui';
import { pictureFor } from './pictures';

export function MakeCards({ items, say, dot }: { items: readonly Make[]; /** with the few words of each */ say?: boolean; /** small cards: a new part has a dot in place of the word */ dot?: boolean }) {
  return (
    <ul className="makes">
      {items.map((m) => { const pic = pictureFor(m.pic), d = navByKey[m.designer]; return (
        <li key={m.to}><Link to={m.to} className="make">
          <span className="make__pic">{pic ? <img src={pic} alt="" width={240} height={240} loading="lazy" decoding="async" /> : <Icon name={d.icon} size={44} />}</span>
          <span className="make__name"><LabelWithNew label={m.label} isNew={d.isNew} dot={dot} /></span>
          {say && <span className="make__say">{m.say}</span>}
        </Link></li>); })}
    </ul>
  );
}
