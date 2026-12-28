/** The choices of the doily designer, as groups that show their present answer: repeats, rounds, size and yarn, shape, stitches, name, Surprise me. */
import { useState } from 'react';
import { Fold, Folds } from '@/app/DesignerShell';
import { compatibleOrders, ROUNDS_MAX, ROUNDS_MIN, type Height, type TargetShape } from '@/core/generate';
import type { Catalogue } from '@/core/mine/catalogue';
import { paramsFile } from '@/core/params';
import { useCopy } from '@/store';
import { Button, IconButton, Input, SegmentedControl, Slider, Toggle } from '@/ui';
import { SeedNote } from './contract';
import { LayerBuilder } from './LayerBuilder';
import type { DoilyMade } from './make';
import { OvalCard } from './OvalCard';
import { clampSym, resolveUnlocked, shareCode, sizeCmOf, sizeSetsRounds, type DesignerState, type Layer } from './state';
import { SuggestionsPanel } from './Suggestions';
import { VintageRandom } from './vintage';
import type { DesignYarn } from './yarn';
import { GrowthPicker, MirrorToggle, OrderPicker } from './ZoneControls';

/** Numbers of repeats offered as chips (7, 9 and 11 follow, marked unusual). */
const DOILY_USUAL = [4, 5, 6, 8, 10, 12, 16];
const HEIGHTS: Height[] = ['sc', 'hdc', 'dc', 'tr'];
const cm = (mm: number) => `${(mm / 10).toFixed(1)} cm`;
const SHAPE: Readonly<Record<string, string>> = { flat: 'flat', ruffle: 'ruffled edge', bowl: 'bowl' };
const texture = (v: number) => (v < 0.34 ? 'solid' : v > 0.66 ? 'lacy' : 'balanced');

export interface DoilyControlsProps {
  state: DesignerState; patch: (p: Partial<DesignerState>) => void;
  made: DoilyMade;
  /** the design shown is not the one asked for: it is still being made, was stopped, or could not be made */
  behind: boolean; pending: boolean;
  /** rounds as they are edited; a design drawn by Surprise me becomes the person's own rounds with the first change */
  layers: Layer[]; setLayers: (l: Layer[]) => void;
  selected: number | null; onSelect: (i: number | null) => void;
  yarn: DesignYarn; cat: Catalogue | null; title: string;
}

export function DoilyControls({ state, patch, made, behind, pending, layers, setLayers, selected, onSelect, yarn, cat, title }: DoilyControlsProps) {
  const copy = useCopy(), [addOpen, setAddOpen] = useState(false), { spec, plan, result, params } = made;
  const random = state.mode === 'random', r = state.random, vintage = random && (!!r.vintage || !!r.like), drawsRepeats = random && (r.anySymmetry || vintage), oval = random ? undefined : state.oval;
  const patchRandom = (p: Partial<DesignerState['random']>) => patch({ random: { ...r, ...p } });
  const n = drawsRepeats ? spec.symmetry : clampSym(state.symmetry), orders = compatibleOrders(n), locked = random ? 0 : state.rounds.filter((x) => x.locked).length;
  // (a number chosen by hand is no longer drawn; and a design with other repeats is no longer the premade one)
  const repeats = (o: number) => patch({ symmetry: clampSym(o), ...(random ? (r.anySymmetry ? { random: { ...r, anySymmetry: false } } : {}) : { presetId: undefined }) });
  const yarnName = params.label.split(',')[0], shape = state.target, off = HEIGHTS.filter((h) => !state.heights.includes(h));

  return (
    <Folds>
      {!oval && <Fold title="Repeats around" now={`${n}`} open>
        <div className="dl-repeats">
          <p className="ds-small">{vintage ? 'Chosen by the variation, from the old pieces.' : drawsRepeats ? 'Chosen by the variation. Change it, and it stays as you set it.' : `Every round is the same ${n} times over.`}</p>
          <div className="dz-stepper" role="group" aria-label="Repeats around">
            <IconButton icon="chevron-left" label="Fewer repeats" disabled={vintage || n <= 3} onClick={() => repeats(n - 1)} />
            <output className="dz-stepper__val" aria-live="polite">{n}</output>
            <IconButton icon="chevron-right" label="More repeats" disabled={vintage || n >= 24} onClick={() => repeats(n + 1)} />
          </div>
        </div>
        {!drawsRepeats && <OrderPicker usual={DOILY_USUAL} value={n} onPick={repeats} />}
        {!vintage && <MirrorToggle mirror={random ? spec.mirror : state.mirror} n={n} onChange={(v) => patch({ mirror: v })} />}
        {!random && (orders.divisors.length > 0 || orders.multiples.length > 0) && (
          <div className="dz-orders">
            <span className="small muted">Keeps the design’s character:</span>
            {[...orders.divisors, ...orders.multiples].map((o) => <button key={o} type="button" className="dz-toggle" onClick={() => repeats(o)} title={o < n ? `${o} bigger repeats` : `${o} smaller repeats`}>{o}</button>)}
            <span className="small muted dz-orders__note">
              Another number works the rounds out again{locked ? `; the ${locked} locked round${locked > 1 ? 's keep their' : ' keeps its'} numbers in every repeat` : ''}.
              To go from {n} to {2 * n} part-way out, open a round and use “double the repeats”.
            </span>
          </div>
        )}
      </Fold>}

      {oval ? (
        <Fold title="Oval" now={`${oval.rounds.length + 1} rounds`} open>
          <OvalCard oval={oval} onChange={(o) => patch({ oval: o, presetId: undefined })} onRound={() => patch({ oval: undefined, presetId: undefined })} />
        </Fold>
      ) : (
        <Fold title="Rounds" now={`${result.stats.rounds}`} open>
          <p className="ds-small">{random && behind ? 'These are the rounds of the doily before.' : `From the middle out. Tap one for its numbers.${random ? ' Change one, and this variation becomes your own doily.' : ''}`}</p>
          <fieldset className="dl-rounds" disabled={random && behind}>
            <LayerBuilder lines waiting={pending} layers={layers} spec={spec} plan={plan} result={result} params={params} yarnPerRound={yarn.perRound} yarnUnits={yarn.units}
              selected={selected} onSelect={onSelect} onChange={setLayers} onAdd={() => setAddOpen(true)} />
            <SuggestionsPanel spec={spec} params={params} targetCm={state.targetCm} open={addOpen} onClose={() => setAddOpen(false)}
              onAdd={(more) => { setLayers([...layers, ...more]); onSelect(layers.length + more.length - 1); }} />
            <div className="dz-resolve">
              <Button size="sm" icon="auto" onClick={() => setLayers(resolveUnlocked(layers))} disabled={!layers.some((x) => !x.locked && Object.keys(x.params ?? {}).length > 0)}>Work out the unlocked rounds again</Button>
              <span className="small muted">{locked ? `${locked} locked` : 'Lock a round to keep its numbers.'}</span>
            </div>
          </fieldset>
        </Fold>
      )}

      <Fold title="Size and yarn" now={`${state.targetCm ? `about ${state.targetCm} cm` : cm(result.stats.diameterMm)}, ${yarnName}`}>
        <Slider label="Size wanted" min={0} max={60} step={1} value={state.targetCm}
          format={(v) => (v ? `about ${v} cm in ${yarnName.toLowerCase()}` : 'any size')}
          hint={`${behind ? '' : `This one is about ${cm(result.stats.diameterMm)} across (estimated). `}${random && !vintage ? 'Surprise me makes its rounds fit the size.' : 'The size is for Surprise me and for the rounds it suggests to you. It does not change rounds that are chosen already.'}`}
          onChange={(v) => patch({ targetCm: v })} />
        <label className="ui-field">
          <span className="ui-field__label"><span>Yarn and hook</span></span>
          <select className="ui-select" value={state.paramsId} onChange={(e) => patch({ paramsId: e.target.value })}>{paramsFile.sets.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}</select>
        </label>
      </Fold>

      {!oval && <Fold title="Shape" now={shape.shape === 'flat' ? 'flat' : `${SHAPE[shape.shape] ?? shape.shape}, last ${shape.rounds ?? 2} rounds`}>
        <SegmentedControl<TargetShape> label="Shape" value={shape.shape} onChange={(s) => patch({ target: { ...shape, shape: s } })}
          options={[{ value: 'flat', label: 'Flat' }, { value: 'ruffle', label: 'Ruffled edge' }, { value: 'bowl', label: 'Bowl' }]} />
        {shape.shape !== 'flat' && <>
          <Slider label="Rounds off flat" min={1} max={4} value={shape.rounds ?? 2} onChange={(v) => patch({ target: { ...shape, rounds: v } })} format={(v) => `last ${v}`} />
          <Slider label={shape.shape === 'ruffle' ? 'How much over' : 'How much under'} min={0.05} max={0.4} step={0.05} value={shape.amount ?? 0.15} onChange={(v) => patch({ target: { ...shape, amount: v } })} format={(v) => `${Math.round(v * 100)}% past flat`} />
        </>}
      </Fold>}

      {!oval && <Fold title="Stitches" now={copy(`${texture(state.lacy)}, ${off.length ? state.heights.join(', ') : 'all heights'}`)}>
        <Slider label="Texture" min={0} max={1} step={0.05} value={state.lacy} onChange={(v) => patch({ lacy: v })} format={texture}
          hint={random && !vintage ? 'Solid: more closed rounds. Lacy: more nets, rays and trellis, fewer closed rounds.' : 'The rounds are already chosen here, so this only decides close calls: longer chains when lacy. For Surprise me it also decides how many rounds are open.'} />
        <div className="ui-field">
          <span className="ui-field__label"><span>Stitch heights</span></span>
          <div className="row" role="group" aria-label="Stitch heights the designer may use">
            {HEIGHTS.map((h) => {
              const on = state.heights.includes(h);
              return <button key={h} type="button" className="dz-toggle" aria-pressed={on}
                onClick={() => { const next = on ? state.heights.filter((x) => x !== h) : HEIGHTS.filter((x) => x === h || state.heights.includes(x)); if (next.length) patch({ heights: next, drawHeights: undefined }); }}>{copy(h)}</button>;
            })}
          </div>
          {off.length > 0 && <span className="ui-field__hint">
            {random && !vintage ? 'The whole design keeps to these. ' : 'The rounds here are already chosen, so one that cannot be worked in these keeps its own stitches, and is named under the picture. '}
            {copy('Chain loops are still held by sc; popcorns, bobbles and clusters count as dc, puffs as hdc, anything taller than tr as tr.')}
          </span>}
        </div>
      </Fold>}

      <Fold title="Name" now={title}>
        <label className="ui-field"><span className="ui-field__label"><span>Name of the doily</span></span><Input value={state.title} placeholder={title} onChange={(e) => patch({ title: e.target.value })} /></label>
      </Fold>

      <Fold title="Surprise me" now={random ? `variation ${r.seed}` : r.like ? 'more like an old piece' : r.vintage ? 'as in the old books' : sizeSetsRounds(state) ? `rounds for ${sizeCmOf(state)} cm` : `${r.roundsMin} to ${r.roundsMax} rounds`}>
        <p className="ds-small">It draws new rounds at every press, and Undo goes back to the doily before. It keeps your yarn{vintage || r.vintage || r.like ? '. Repeats and rounds come from the old pieces' : `, size, shape and stitches${r.anySymmetry ? '' : ', and the repeats around'}`}.</p>
        {random && <>
          <label className="ui-field"><span className="ui-field__label"><span>Number of this variation</span></span>
            <Input inputMode="numeric" value={String(r.seed)} onChange={(e) => { const v = parseInt(e.target.value.replace(/\D/g, ''), 10); patchRandom({ seed: Number.isFinite(v) ? v : 0 }); }} /></label>
          <SeedNote seed={r.seed} />
          {!behind && <p className="ds-small dl-code">Design code, for this version of the app only: <code>{shareCode(state, spec)}</code>. To keep the design, save it or copy its share link.</p>}
        </>}
        {!r.vintage && !r.like && <GrowthPicker value={r.growth} onChange={(growth) => patchRandom({ growth })} />}
        {r.like ? <p className="ds-small" data-rounds-by-piece>Rounds: “more like this” follows the vintage piece’s own rounds, so it has about as many as the piece.</p>
          : sizeSetsRounds(state) ? <p className="ds-small" data-rounds-by-size>Rounds: the size wanted ({sizeCmOf(state)} cm) decides how many. Set the size to “any size” to choose a range.</p>
            : <>
              <Slider label="Fewest rounds" min={ROUNDS_MIN} max={ROUNDS_MAX} value={r.roundsMin} onChange={(v) => patchRandom({ roundsMin: v, roundsMax: Math.max(v, r.roundsMax) })} />
              <Slider label="Most rounds" min={ROUNDS_MIN} max={ROUNDS_MAX} value={r.roundsMax} onChange={(v) => patchRandom({ roundsMax: v, roundsMin: Math.min(v, r.roundsMin) })} hint="Counted as the finished pattern numbers them." />
            </>}
        {!r.vintage && !r.like && <Toggle label="Let it choose the number of repeats too" checked={r.anySymmetry} onChange={(v) => patchRandom({ anySymmetry: v })} />}
        <VintageRandom cat={cat} state={state} patch={patchRandom} />
      </Fold>
    </Folds>
  );
}
