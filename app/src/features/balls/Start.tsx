/** The designs to start from; and what goes with "Surprise me", which keeps what the person has settled. */
import { BALL_STYLES, type BallStyle } from '@/core/ball';
import { DesignRow, type DesignFilter } from '@/app/DesignerShell';
import { BallPicture } from './BallPicture';
import { pictureOf } from './pictures';
import { SETTLED, settle, styleShown, type BallsState, type Settled } from './state';
import { useSketches } from './useBall';
import { filterLine, WayGlyph } from './Ways';
import { balloonOf, filters, ideaWord, oneUnit, passes, WAY_WORDS } from './words';

const NO_PICTURE = BALL_STYLES.filter((s) => !pictureOf(s.id));
/** The filters over all the designs, each with what its word means. */
export const FILTERS: readonly DesignFilter[] = filters(BALL_STYLES).map((f) => ({ value: f.value, label: f.label, ...(f.value !== 'all' && f.value !== 'two' ? { icon: <WayGlyph way={f.value} size={20} /> } : {}), say: filterLine(f.value), has: (id) => passes(f.value, BALL_STYLES.find((s) => s.id === id)!) }));

export function Designs({ state, onPick, idle }: { state: BallsState; onPick: (s: BallStyle) => void; idle: boolean }) {
  const drawn = useSketches(NO_PICTURE, idle), now = state.seed === undefined ? styleShown(state.design) : undefined;
  return <DesignRow now={now} filters={FILTERS} onPick={(id) => onPick(BALL_STYLES.find((s) => s.id === id)!)} designs={BALL_STYLES.map((s) => { const pic = pictureOf(s.id), sketch = drawn.get(s.id); return {
    id: s.id, label: s.label, sub: WAY_WORDS[s.design.construction].label, title: s.blurb, picture: pic ? <img src={pic} alt="" width={240} height={240} loading="lazy" decoding="async" /> : sketch ? <BallPicture plan={sketch} balloon={balloonOf(s)} /> : null }; })} />;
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
export interface Lucky { onNext: () => void; /** one is being looked for */ busy: boolean; /** drafts tried for it so far */ tried?: number; onStop?: () => void }
/** What is going on while somebody waits. */
export const looking = (tried = 0): string => `Looking for a ball that lies well${tried ? `: ${tried} ${tried === 1 ? 'draft' : 'drafts'} tried on a balloon so far` : ''}…`;

/** What "Surprise me" keeps, each with a way to let it go. */
export const keptOf = (s: BallsState, onState: (s: BallsState) => void) => SETTLED.filter((k) => s.mine[k]).map((k) => ({ key: k, word: keptWord(s, k), let: () => onState(settle(s, k, false)) }));
