/** The sixteen animals to start from, and what "Surprise me" leaves alone. */
import type { ReactNode } from 'react';
import { DesignRow, Fold, type DesignFilter } from '@/app/DesignerShell';
import { LOOKS, SPECIES, type Species } from '@/core/animal';
import { pictureOf } from './pictures';
import { KEEPS, keeping, type AnimalsState, type Keep } from './state';

/** Over all of them: there are too few to need filters, so this is only what to do with them (animals.css). */
export const FILTERS: readonly DesignFilter[] = [{ value: 'all', label: 'All', has: () => true, say: 'Pick one to start with. You can then change its size, ears, tail, colours and more, and see it in 3D as you go.' }];
export function Designs({ now, onPick }: { /** the animal that is being made; none for a cross of two */ now?: Species; onPick: (s: Species) => void }) {
  return <DesignRow now={now} filters={FILTERS} onPick={(id) => onPick(id as Species)} designs={SPECIES.map((s) => { const pic = pictureOf(s); return { id: s, label: LOOKS[s].title, picture: pic && <img src={pic} alt="" width={260} height={260} decoding="async" /> }; })} />;
}

const KEEP_WORDS: Readonly<Record<Keep, string>> = { animal: 'the animal', size: 'the size', colours: 'the colours' };
/** What "Surprise me" leaves alone, as its group among the settings. */
export function LuckyFold({ state, onState, seed }: { state: AnimalsState; onState: (s: AnimalsState) => void; /** the line about the number of the surprise */ seed?: ReactNode }) {
  const kept = KEEPS.filter((k) => state.keep[k]).map((k) => KEEP_WORDS[k]);
  return (
    <Fold title="Surprise me" now={kept.length ? `keeps ${kept.join(', ')}` : 'any animal, size and colours'}>
      <p className="ds-small">A new animal at every press, and Undo goes back to the one before. Your yarn and the kind of eyes always stay. Choose what else should:</p>
      <div className="an-chips" role="group" aria-label="What Surprise me keeps">
        {KEEPS.map((k) => <button key={k} type="button" className="an-chip" aria-pressed={!!state.keep[k]} onClick={() => onState(keeping(state, k, !state.keep[k]))}>{KEEP_WORDS[k]}</button>)}
      </div>
      {seed}
    </Fold>
  );
}
