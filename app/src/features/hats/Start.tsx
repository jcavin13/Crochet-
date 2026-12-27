/** The designs to start from, and what "Surprise me" keeps. */
import { memo } from 'react';
import { DesignRow, Fold, KeptFold, type DesignFilter } from '@/app/DesignerShell';
import { HAT_STYLES, headSize, isSetOn, planHat, type HatPlan, type StyleId } from '@/core/hat';
import { SeedNote } from '@/features/designer/contract';
import { HatPicture } from './HatPicture';
import { designOf, length, letGo, type HatsState } from './state';

let styles: Record<StyleId, HatPlan> | undefined;
const stylePlans = () => (styles ??= Object.fromEntries(HAT_STYLES.map((s) => [s.id, planHat(s.design)])) as Record<StyleId, HatPlan>);
const brimmed = (id: string) => isSetOn(HAT_STYLES.find((s) => s.id === id)!.design.brim);
export const FILTERS: readonly DesignFilter[] = [
  { value: 'all', label: 'All', say: 'Each one can be made for any head, in any yarn here.', has: () => true },
  { value: 'pulled', label: 'Pulled on', say: 'Made smaller than the head: they hold by their stretch.', has: (id) => !brimmed(id) },
  { value: 'brim', label: 'With a brim', say: 'Set on the head, with a brim that stands out.', has: brimmed },
];
/** (Drawn anew only for another design: the seven pictures have nothing to do with a slider that is dragged.) */
export const Designs = memo(function Designs({ now, onPick }: { now?: StyleId; onPick: (id: StyleId) => void }) {
  const plans = stylePlans();
  return <DesignRow now={now} filters={FILTERS} onPick={(id) => onPick(id as StyleId)} designs={HAT_STYLES.map((s) => ({ id: s.id, label: s.label, sub: s.blurb, title: s.blurb, picture: <HatPicture plan={plans[s.id]} className="ht-mini" /> }))} />;
});

/** What "Surprise me" keeps (`keepOf`): size and yarn once they have been chosen, and a gauge of one's own with its yarn and stitch. */
export function Kept({ state, onState }: { state: HatsState; onState: (s: HatsState) => void }) {
  const d = state.design, own = !!designOf(state).gauge, seed = state.seed !== undefined && <SeedNote seed={state.seed} />;
  const kept = [
    ...(state.mine.size ? [{ key: 'size', word: d.headCm === undefined ? headSize(d.size).label : `${length(d.headCm, state.units)} head`, let: () => onState(letGo(state, 'size')) }] : []),
    ...(state.mine.yarn && !own ? [{ key: 'yarn', word: 'the yarn', let: () => onState(letGo(state, 'yarn')) }] : []),
  ];
  if (!own) return <KeptFold kept={kept} seed={seed} />;
  // a gauge is measured: it is not let go with a tap, but taken out where it was typed in
  return (
    <Fold title="Surprise me" now={`keeps ${[...kept.map((k) => k.word), 'your gauge'].join(', ')}`}>
      <p className="ds-small">It draws everything but what you have chosen yourself. Your gauge is kept, with the yarn and the stitch it was measured in: empty it under “Yarn and stitch” to let them go.</p>
      {kept.length > 0 && <ul className="ds-kept" aria-label="Kept by Surprise me">{kept.map((k) => <li key={k.key}><button type="button" className="ds-chip" aria-label={`${k.word}: kept. Let Surprise me change it`} onClick={k.let}>{k.word} <span aria-hidden="true">×</span></button></li>)}</ul>}
      {seed}
    </Fold>
  );
}
