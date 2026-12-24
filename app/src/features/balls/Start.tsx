/** The designs to start from, as cards with a filter; and "Surprise me", which keeps what the person has settled. */
import { useEffect, useState, type ReactNode, type Ref } from 'react';
import { BALL_STYLES, type BallStyle } from '@/core/ball';
import { SeedNote } from '@/features/designer/contract';
import { Button, Icon } from '@/ui';
import { BallPicture } from './BallPicture';
import { pictureOf } from './pictures';
import { SETTLED, settle, styleShown, type BallsState, type Settled } from './state';
import { useSketches } from './useBall';
import { balloonOf, filters, ideaWord, oneUnit, passes, WAY_WORDS, type Filter } from './words';

const NO_PICTURE = BALL_STYLES.filter((s) => !pictureOf(s.id));

export function Cards({ state, onPick, idle }: { state: BallsState; onPick: (s: BallStyle) => void; idle: boolean }) {
  const [filter, setFilter] = useState<Filter>('all'), [all, setAll] = useState(false), drawn = useSketches(NO_PICTURE, idle), of = filters(BALL_STYLES), shown = BALL_STYLES.filter((s) => passes(filter, s)), now = state.seed === undefined ? styleShown(state.design) : undefined;
  return (
    <section className="lb-start" aria-labelledby="lb-start">
      <div className="lb-start__head"><h2 id="lb-start" className="ht-h2">Start from a design</h2>
        <div className="lb-filter" role="group" aria-label="Which designs">
          {of.map((f) => <button key={f.value} type="button" className="lb-chip" aria-pressed={filter === f.value} onClick={() => setFilter(f.value)}>{f.label} <span className="lb-chip__n">{f.n}</span></button>)}
        </div></div>
      <ul className="lb-cards" data-all={all || undefined}>
        {shown.map((s) => { const pic = pictureOf(s.id), sketch = drawn.get(s.id); return (
          <li key={s.id}><button type="button" className="lb-card" data-id={s.id} aria-pressed={now === s.id} title={s.blurb} onClick={() => onPick(s)}>
            <span className="lb-card__pic" style={pic ? undefined : { background: 'var(--surface-2)' }}>{pic ? <img src={pic} alt="" width={240} height={240} loading="lazy" decoding="async" /> : sketch ? <BallPicture plan={sketch} balloon={balloonOf(s)} /> : null}</span>
            <span className="lb-card__name">{s.label}</span><span className="lb-card__way">{WAY_WORDS[s.design.construction].label}</span>
          </button></li>); })}
      </ul>
      <button type="button" className="lb-more" aria-expanded={all} onClick={() => setAll(!all)}>{all ? 'Show them in one row' : `Show all ${shown.length} at once`}</button>
    </section>
  );
}

const keptWord = (s: BallsState, k: Settled): string => {
  const d = s.design;
  switch (k) {
    case 'diameterCm': return oneUnit(d.diameterCm, s.units);
    case 'construction': return WAY_WORDS[d.construction].label;
    case 'idea': return ideaWord(d.idea);
    case 'order': return `${d.order} ${d.construction === 'spiral' ? 'loops' : 'repeats'}`;
    case 'threadId': return 'the thread';
    default: return d[k]?.name ?? '';
  }
};
export interface Lucky { onNext: () => void; onBack?: () => void; /** one is being looked for */ busy: boolean; /** drafts tried for it so far */ tried?: number; onStop?: () => void }
/** What is going on while somebody waits. */
export const looking = (tried = 0): string => `Looking for a ball that lies well${tried ? `: ${tried} ${tried === 1 ? 'draft' : 'drafts'} tried on a balloon so far` : ''}…`;

/** The big button, what it keeps, and the way back. */
export function SurpriseBar({ state, lucky, onState, bar, children }: { state: BallsState; lucky: Lucky; onState: (s: BallsState) => void; bar?: Ref<HTMLElement>; children?: ReactNode }) {
  return <SurpriseStrip lucky={lucky} bar={bar} seed={state.seed} kept={SETTLED.filter((k) => state.mine[k]).map((k) => ({ key: k, word: keptWord(state, k), let: () => onState(settle(state, k, false)) }))}>{children}</SurpriseStrip>;
}
/** The words that are different from one thing to another. */
export interface LuckyWords { /** 'A new ball at every press.' */ fresh: string; looking: (tried?: number) => string; stop: string; before: string }
const BALL_LUCK: LuckyWords = { fresh: 'A new ball at every press.', looking, stop: 'Stop looking and keep this ball', before: 'Back to the ball before' };
/** The same for anything that can be drawn: `kept` is what the person has settled, each with a way to let it go. */
export function SurpriseStrip({ lucky, seed, kept, words = BALL_LUCK, bar, children }: { lucky: Lucky; /** the bar itself, for `useInSight` */ bar?: Ref<HTMLElement>; seed?: number; kept: { key: string; word: string; let: () => void }[]; words?: LuckyWords; children?: ReactNode }) {
  return (
    <section className="lb-lucky" aria-label="Surprise me" ref={bar}>
      <SurpriseButtons lucky={lucky} big words={words} />
      <div className="lb-lucky__row">
        {/* (one line for the other in the same place, so that nothing below moves when the first one is drawn) */}
        {lucky.busy ? <p className="lb-lucky__what" role="status">{words.looking(lucky.tried)}</p> : seed !== undefined ? <SeedNote seed={seed} className="lb-lucky__what" /> : <p className="lb-lucky__what">{kept.length ? 'Draws everything but what you have chosen yourself:' : `${words.fresh} Whatever you choose yourself below is kept.`}</p>}
        {children}
      </div>
      {kept.length > 0 && <ul className="lb-kept" aria-label="Kept by Surprise me">{seed !== undefined && <li aria-hidden="true" className="lb-kept__word">Kept:</li>}{kept.map((k) => <li key={k.key}><button type="button" className="lb-chip" aria-label={`${k.word}: kept. Let Surprise me change it`} onClick={k.let}>{k.word} <span aria-hidden="true">×</span></button></li>)}</ul>}
    </section>
  );
}
/** Whether something is in sight on the page; where the browser does not tell, no. */
export function useInSight(): [Ref<HTMLElement>, boolean] {
  const [el, setEl] = useState<HTMLElement | null>(null), [seen, setSeen] = useState(false);
  useEffect(() => {
    if (!el || typeof IntersectionObserver === 'undefined') return;
    const o = new IntersectionObserver((es) => setSeen(es[es.length - 1].isIntersecting), { threshold: 0.8 }); o.observe(el); return () => o.disconnect();
  }, [el]);
  return [setEl, seen];
}
/** The same two buttons beside the picture, for when the bar has been scrolled away: on a wide screen they are not there while it is in sight (balls.css). */
export const SurpriseAgain = ({ seen, ...p }: { lucky: Lucky; words?: LuckyWords; seen: boolean }) => <div className="lb-again" data-bar={seen ? 'seen' : undefined}><SurpriseButtons {...p} /></div>;
export function SurpriseButtons({ lucky, big, words = BALL_LUCK }: { lucky: Lucky; big?: boolean; words?: LuckyWords }) {
  return (
    <div className="lb-lucky__btns">
      <Button variant={big ? 'primary' : 'default'} icon="sparkle" size={big ? undefined : 'sm'} aria-busy={lucky.busy || undefined} onClick={lucky.onNext}>{lucky.busy ? 'Drawing one…' : 'Surprise me'}</Button>
      {/* (in the place of the way back, not of "Surprise me": a second press there does no harm) */}
      {lucky.busy && lucky.onStop
        ? <Button size={big ? undefined : 'sm'} onClick={lucky.onStop} aria-label={words.stop}>Stop</Button>
        : <Button size={big ? undefined : 'sm'} disabled={!lucky.onBack} onClick={lucky.onBack} aria-label={words.before}><Icon name="chevron-left" size={16} /> {big ? 'The one before' : 'Before'}</Button>}
    </div>
  );
}
