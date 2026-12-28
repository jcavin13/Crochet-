/** The premade mandalas under the picture, and what "Surprise me" draws with: its number, its variations, its choices. */
import { memo, useEffect, useRef, useState, type RefObject } from 'react';
import { DesignRow, Fold, type DesignFilter } from '@/app/DesignerShell';
import { Button, Input, Toggle } from '@/ui';
import { useCopy } from '@/store';
import { SeedNote } from '../contract';
import { perform, ringThumb, type Job, type RingThumb } from '../make';
import { canWork, usePool } from '../useMade';
import { GrowthPicker } from '../ZoneControls';
import { MANDALA_DESIGNS, designById, nameForOwn, type DesignGroup, type MandalaDesign } from './designs';
import { pictureOf } from './pictures';
import { RingPreview } from './RingPreview';
import { SURPRISE_ORDERS, mandalaParams, surpriseCm, surpriseConstraints, variationHolds, variationSeeds, type MandalaState } from './state';

const inGroup = (g: DesignGroup) => (id: string) => designById(id)?.group === g;
export const FILTERS: readonly DesignFilter[] = [
  { value: 'all', label: 'All', say: 'Each one can be changed round by round, in any colours.', has: () => true },
  { value: 'dense', label: 'Dense', say: 'Ridges, crunch, moss, popcorns and petals, a new colour every round or two.', has: inGroup('dense') },
  { value: 'ornament', label: 'After old ornament', say: 'Recipes after traditional round ornament: petals, wedges, stars and open nets.', has: inGroup('ornament') },
  { value: 'checked', label: 'Symmetry checked', say: 'The same recipes with every round placed about the mirror lines, or turned one way where the stitches do.', has: inGroup('checked') },
];
/** (Drawn on the page only where there is no picture yet.) */
const drawn = (d: MandalaDesign) => { try { return <RingPreview rounds={ringThumb(d.preset.id, d.preset.spec, mandalaParams(d.preset)).rings} detail={false} />; } catch { return null; } };

export const Designs = memo(function Designs({ now, onPick }: { now?: string; onPick: (d: MandalaDesign) => void }) {
  const copy = useCopy();
  return <DesignRow now={now} filters={FILTERS} onPick={(id) => { const d = designById(id); if (d) onPick(d); }} designs={MANDALA_DESIGNS.map((d) => {
    const src = pictureOf(d.preset.id);
    return { id: d.preset.id, label: d.label, sub: d.facts, title: copy(d.preset.blurb), picture: src ? <img src={src} alt="" width={240} height={240} loading="lazy" decoding="async" /> : drawn(d) };
  })} />;
});

type Thumbs = { key: string; items: RingThumb[] };
/** Previews of the variations, one after another in a worker of their own, and only while they are looked at: at a large size each is seconds of work. */
function useVariationThumbs(key: string, on: boolean, jobs: () => Extract<Job, { kind: 'thumb' }>[]) {
  const [st, setSt] = useState<Thumbs | null>(null);
  const pool = usePool(), have = st?.key === key ? st.items : null;
  useEffect(() => {
    if (!on) return undefined;
    let cancelled = false, stop: (() => void) | undefined;
    const items: RingThumb[] = have?.slice() ?? [];
    const todo = jobs().filter((j) => !items.some((t) => t.id === String(j.seed)));
    let onPage = !canWork();
    const step = () => {
      const job = cancelled ? undefined : todo.shift();
      if (!job) return;
      const got = (t?: RingThumb) => { if (cancelled) return; if (t) { items.push(t); setSt({ key, items: items.slice() }); } setTimeout(step, 0); };
      const here = () => { try { got(perform(job)); } catch { got(); } };
      if (onPage) here();
      else stop = pool().start(job, { done: got, error: () => got(), broken: () => { onPage = true; here(); } }).stop;
    };
    const t = setTimeout(step, 200);
    return () => { cancelled = true; clearTimeout(t); stop?.(); };
  }, [key, on]); // eslint-disable-line react-hooks/exhaustive-deps
  return have;
}
/** Whether the group this stands in is open. */
function useInOpenFold(ref: RefObject<HTMLElement | null>): boolean {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const fold = ref.current?.closest('details'); if (!fold) return undefined;
    const look = () => setOpen(fold.open); look(); fold.addEventListener('toggle', look);
    return () => fold.removeEventListener('toggle', look);
  }, [ref]);
  return open;
}

export function LuckyFold({ state, patch, onNext }: { state: MandalaState; patch: (p: Partial<MandalaState>) => void; /** another one, as with the button on the picture */ onNext: () => void }) {
  const random = state.mode === 'random', at = useRef<HTMLDivElement>(null), open = useInOpenFold(at);
  // The six variations hang off a base seed that stays put while one of them is picked, so tapping a
  // variation does not swap the whole row for six new ones. A seed from anywhere else starts a new row.
  const [base, setBase] = useState(state.seed);
  if (!variationHolds(base, state.seed)) setBase(state.seed);
  const seeds = variationSeeds(variationHolds(base, state.seed) ? base : state.seed);
  const key = JSON.stringify([seeds, state.anySymmetry ? 0 : state.symmetry, state.targetCm, state.paramsId, state.palette, state.colorPlan, state.mirror, state.growth ?? '']);
  const thumbs = useVariationThumbs(key, random && open, () => seeds.map((seed) => (
    { kind: 'thumb', seed, constraints: { ...surpriseConstraints(state), sizeCm: surpriseCm(state), params: mandalaParams(state) }, dress: { palette: state.palette, colorPlan: state.colorPlan } }
  )));
  return (
    <Fold title="Surprise me" now={random ? `variation ${state.seed}` : 'new rounds at every press'}>
      <div ref={at} className="mz-stack">
        <p className="ds-small">New rounds at every press. Your colours, size and yarn stay{state.anySymmetry ? '' : `, and so do the ${state.symmetry} repeats`}. Undo goes back to the one before.</p>
        {random && <>
          <div className="mz-number">
            <label className="ui-field__label" htmlFor="mz-seed">Variation</label>
            <Input id="mz-seed" inputMode="numeric" value={String(state.seed)} onChange={(e) => { const v = parseInt(e.target.value.replace(/\D/g, ''), 10); patch({ seed: Number.isFinite(v) ? v : 0 }); }} />
            <Button icon="sparkle" onClick={onNext}>Try another</Button>
          </div>
          <SeedNote seed={state.seed} />
          <div className="ui-field">
            <span className="ui-field__label">Six more like it</span>
            <ul className="mz-vars" aria-label="Variations: tap one to use it">
              {seeds.map((seed) => {
                const t = thumbs?.find((x) => x.id === String(seed));
                return (
                  <li key={seed}>
                    <button type="button" className={`mz-var${seed === state.seed ? ' mz-var--on' : ''}`} aria-pressed={seed === state.seed} onClick={() => patch({ seed })} aria-label={`Use variation ${seed}`}>
                      {t ? <RingPreview rounds={t.rings} size={96} detail={false} /> : <span className="mz-var__wait" />}
                      <span className="small muted">{t ? `${t.cm.toFixed(0)} cm, ${t.rounds} rounds` : `variation ${seed}`}</span>
                    </button>
                  </li>
                );
              })}
            </ul>
            {state.seed !== base && variationHolds(base, state.seed) && <Button variant="ghost" className="mz-left" onClick={() => patch({ seed: base })}>Back to variation {base}</Button>}
          </div>
        </>}
        <GrowthPicker value={state.growth} onChange={(growth) => patch({ growth })} />
        <Toggle label={`Let it choose the repeats too (${SURPRISE_ORDERS.join(', ').replace(/, (\d+)$/, ' or $1')})`} checked={state.anySymmetry} onChange={(v) => patch({ anySymmetry: v })} />
        <details className="mz-more"><summary>What it draws</summary><p className="ds-small">Zones after traditional round ornament: a centre, then one or two rings of petals, then open and solid zones taking turns (rays, wedges, trellis; plain, patterned and station bands), the open ones finer towards the edge, the repeats doubling (or growing by half) once, then an edge. One colour has its accent on one band or the hub, unless you pick another way of colouring. It adds rounds until it reaches the size you asked for.</p></details>
        {random && <Button className="mz-left" icon="chevron-left" onClick={() => patch({ mode: 'guided', title: nameForOwn(state.title, state.presetId) })}>Back to my own rounds</Button>}
      </div>
    </Fold>
  );
}
