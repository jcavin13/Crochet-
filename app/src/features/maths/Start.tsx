/** All the pieces to start from, in their groups. */
import { NAMES, type PieceId } from '@/core/maths';
import { Button, Icon } from '@/ui';
import { pictureOf } from './pictures';
import { GROUPS } from './words';

export function Start({ now, onPick, onBack }: { now?: PieceId; onPick: (p: PieceId) => void; onBack?: () => void }) {
  return (
    <div className="ms-start">
      {onBack && <Button onClick={onBack}><Icon name="chevron-left" size={16} /> Back to your {NAMES[now!].name}</Button>}
      {GROUPS.map((g, k) => (
        <section key={g.title} className="ms-group" aria-labelledby={`ms-g${k}`}>
          <h2 id={`ms-g${k}`} className="ht-h2">{g.title}</h2>
          <p className="an-start__say">{g.say}</p>
          <ul className="an-cards">{g.pieces.map((p) => { const pic = pictureOf(p); return (
            <li key={p}><button type="button" className="an-card" data-id={p} aria-current={now === p ? 'true' : undefined} onClick={() => onPick(p)}>
              <span className="an-card__pic">{pic && <img src={pic} alt="" width={260} height={260} loading={k > 1 ? 'lazy' : undefined} decoding="async" />}</span>
              <span className="an-card__name">{NAMES[p].name}</span>
            </button></li>); })}</ul>
        </section>
      ))}
    </div>
  );
}
