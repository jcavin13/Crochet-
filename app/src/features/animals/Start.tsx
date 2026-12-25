/** The sixteen animals to start from, and what goes with "Surprise me". */
import { LOOKS, SPECIES, type Species } from '@/core/animal';
import { Button, Icon } from '@/ui';
import { pictureOf } from './pictures';
import { KEEPS, keeping, type AnimalsState, type Keep } from './state';

export function Start({ now, onPick, onBack }: { /** the animal that is being made, if there is one */ now?: Species; onPick: (s: Species) => void; onBack?: () => void }) {
  return (
    <section className="an-start" aria-labelledby="an-start">
      <div className="an-start__head">
        <h2 id="an-start" className="ht-h2">Which animal?</h2>
        {onBack && <Button onClick={onBack}><Icon name="chevron-left" size={16} /> Back to your {LOOKS[now!].title.toLowerCase()}</Button>}
      </div>
      <p className="an-start__say">Pick one to start with. You can then change its size, ears, tail, colours and more, and see it in 3D as you go.</p>
      <ul className="an-cards">
        {SPECIES.map((s) => { const pic = pictureOf(s); return (
          <li key={s}><button type="button" className="an-card" data-id={s} aria-current={now === s ? 'true' : undefined} onClick={() => onPick(s)}>
            <span className="an-card__pic">{pic && <img src={pic} alt="" width={260} height={260} decoding="async" />}</span>
            <span className="an-card__name">{LOOKS[s].title}</span>
          </button></li>); })}
      </ul>
    </section>
  );
}

const KEEP_WORDS: Readonly<Record<Keep, string>> = { animal: 'the animal', size: 'the size', colours: 'the colours' };
export interface Lucky { onNext: () => void; onBack?: () => void }

/** What "Surprise me" leaves alone, and the way back. */
export function SurpriseBar({ state, lucky, onState }: { state: AnimalsState; lucky: Lucky; onState: (s: AnimalsState) => void }) {
  return (
    <div className="an-lucky" data-fresh={(state.seed === undefined && !lucky.onBack && !KEEPS.some((k) => state.keep[k])) || undefined} role="group" aria-label="Surprise me">
      <span className="an-lucky__keep" role="group" aria-label="What Surprise me keeps"><span>Surprise me keeps:</span>
        {KEEPS.map((k) => <button key={k} type="button" className="an-chip" aria-pressed={!!state.keep[k]} onClick={() => onState(keeping(state, k, !state.keep[k]))}>{KEEP_WORDS[k]}</button>)}
      </span>
      {lucky.onBack && <Button onClick={lucky.onBack} aria-label="Back to the animal before"><Icon name="chevron-left" size={16} /> The one before</Button>}
    </div>
  );
}
