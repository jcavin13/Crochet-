/** The settings of the mandala page, colours first: every group shows its present answer when it is closed. */
import { useRef, type ReactNode, type RefObject } from 'react';
import { Fold, Folds } from '@/app/DesignerShell';
import { MOTIFS, type GeneratedRound } from '@/core/generate';
import { COLOR_PLANS, MANDALA_ORDER, MANDALA_PALETTES, biggerMandala, engineSpec, recolourPlan, smallerMandala, type MandalaColor } from '@/core/generate/mandala';
import { paramsFile, type ParamSet } from '@/core/params';
import { useCopy } from '@/store';
import { Badge, Button, IconButton, Input, SegmentedControl, Slider, toast } from '@/ui';
import { LayerBuilder, RoundShapeBadge } from '../LayerBuilder';
import { sizeMiss, type MandalaMade } from '../make';
import { resolveUnlocked } from '../state';
import { SuggestionsPanel } from '../Suggestions';
import type { DesignYarn } from '../yarn';
import { MirrorToggle, OrderPicker } from '../ZoneControls';
import { PaletteEditor, PlanPicker, ReadyPalettes, SwatchPicker } from './Colours';
import { inkOn } from './ink';
import type { Coloured } from './live';
import { ColorStrip } from './RingPreview';
import { MANDALA_USUAL, layersSpec, mandalaParams, minMandalaCm, surpriseCm, type MandalaLayer, type MandalaState } from './state';
import { cm, many, yarnLabel } from './words';

export interface ControlsProps {
  state: MandalaState;
  patch: (p: Partial<MandalaState>) => void;
  made: MandalaMade; /** nothing has been made yet */ standIn: boolean; /** what is made is the design of the settings */ now: boolean;
  colours: Coloured; params: ParamSet; yarn: DesignYarn;
  selected: number | null; onSelect: (i: number | null) => void; adding: boolean; onAdding: (on: boolean) => void;
  /** around the list of rounds: a round picked elsewhere is brought into sight there */ roundsRef: RefObject<HTMLDivElement | null>;
  onEdit: () => void; title: string; surprise: ReactNode;
}
const drop = ({ color: _c, ...r }: MandalaLayer): MandalaLayer => r;

export function Controls(p: ControlsProps) {
  const { state, patch, made: { result }, standIn } = p, random = state.mode === 'random', palette = MANDALA_PALETTES.find((x) => x.id === state.paletteId);
  const n = random && state.anySymmetry && !standIn ? p.made.spec.symmetry : state.symmetry, asked = random ? surpriseCm(state) : state.targetCm;
  return (
    <Folds>
      <Fold title="Colours" now={`${palette?.name ?? many(state.palette.length, 'colour')}, ${COLOR_PLANS.find((x) => x.kind === state.colorPlan.kind)?.name.toLowerCase() ?? ''}`} open><Colours {...p} /></Fold>
      <Fold title="Repeats around" now={n} open><Repeats {...p} n={n} /></Fold>
      <Fold title="Rounds" now={standIn ? '' : `${result.stats.rounds}, from the centre out`}><div ref={p.roundsRef} className="mz-stack"><Rounds {...p} /></div></Fold>
      <Fold title="Size" now={standIn ? `about ${asked} cm` : `${cm(result.stats.diameterMm)} across`}><Size {...p} asked={asked} /></Fold>
      <Fold title="Flat or bowl" now={state.target.shape === 'bowl' ? 'Bowl or basket' : 'Flat'}>
        <SegmentedControl<'flat' | 'bowl'> label="Shape" value={state.target.shape === 'bowl' ? 'bowl' : 'flat'} onChange={(s) => patch({ target: s === 'bowl' ? { shape: 'bowl', rounds: 3, amount: 0.25 } : { shape: 'flat' } })}
          options={[{ value: 'flat', label: 'Flat mandala' }, { value: 'bowl', label: 'Bowl or basket' }]} />
        {state.target.shape === 'bowl' && <p className="ds-small">A flat base whose last three rounds stop increasing, so the sides rise into a bowl. The picture shows it laid flat.</p>}
      </Fold>
      <Fold title="Yarn and hook" now={paramsFile.sets.find((x) => x.id === state.paramsId)?.label}>
        <label className="ui-field"><span className="ui-field__label"><span>Yarn and hook</span></span>
          <select className="ui-select" value={state.paramsId} onChange={(e) => patch({ paramsId: e.target.value })}>{paramsFile.sets.map((x) => <option key={x.id} value={x.id}>{yarnLabel(x)}</option>)}</select></label>
      </Fold>
      <Fold title="Name" now={state.title || p.title}>
        <label className="ui-field"><span className="ui-field__label"><span>Name of the mandala</span></span><Input value={state.title} placeholder={p.title} onChange={(e) => patch({ title: e.target.value })} /></label>
      </Fold>
      {p.surprise}
    </Folds>
  );
}

function Colours({ state, patch, colours, standIn }: ControlsProps) {
  const recolour = () => {
    const { plan, rotate } = recolourPlan(Math.floor(Math.random() * 1_000_000), state.palette.length);
    patch({ colorPlan: plan, palette: state.palette.map((c, i, all) => ({ ...all[(i + rotate) % all.length], key: c.key })), rounds: state.rounds.map(drop) });
    toast('Recoloured: same stitches, new colours. Undo to go back.');
  };
  const paint = (palette: MandalaColor[], paletteId?: string) => {
    const keys = new Set(palette.map((c) => c.key));
    patch({ palette, paletteId, rounds: state.rounds.map((r) => (r.color && !keys.has(r.color) ? drop(r) : r)) });
  };
  return (<>
    <div className="mz-strips">
      {standIn ? <span className="ds-small">Working it out…</span> : <ColorStrip hexes={colours.hexes} names={colours.keys.map((k) => colours.palette.find((c) => c.key === k)?.name ?? k)} />}
      <Button size="sm" icon="sparkle" onClick={recolour}>Recolour</Button>
    </div>
    <div className="ui-field"><span className="ui-field__label">Ready palettes</span><ReadyPalettes now={state.paletteId} onPick={paint} /></div>
    <div className="ui-field"><span className="ui-field__label">Which round gets which</span><PlanPicker plan={state.colorPlan} keys={state.palette.length} onChange={(colorPlan) => patch({ colorPlan })} /></div>
    <div className="ui-field"><span className="ui-field__label">Your colours, by their letters in the pattern</span><PaletteEditor palette={state.palette} onChange={paint} /></div>
    <p className="ds-small">{state.mode === 'random' ? 'Edit it round by round (under “Rounds”) to give one round a colour of its own.' : 'To give one round a colour of its own, tap its number under “Rounds”.'}</p>
  </>);
}

function Repeats({ state, patch, made, n }: ControlsProps & { n: number }) {
  const random = state.mode === 'random';
  // (set by hand, they are no longer left to the variation)
  const set = (symmetry: number) => patch({ symmetry, ...(random && state.anySymmetry ? { anySymmetry: false } : {}) });
  return (<>
    <div className="dz-sym">
      <p className="ds-small">{random && state.anySymmetry ? 'Chosen by the variation.' : `Every round is the same ${n} times round the centre.`}</p>
      <div className="dz-stepper" role="group" aria-label="Repeats around">
        <IconButton icon="chevron-left" label="Fewer repeats" disabled={n <= 3} onClick={() => set(Math.max(3, n - 1))} />
        <output className="dz-stepper__val" aria-live="polite">{n}</output>
        <IconButton icon="chevron-right" label="More repeats" disabled={n >= 24} onClick={() => set(Math.min(24, n + 1))} />
      </div>
    </div>
    <OrderPicker usual={MANDALA_USUAL} value={n} label="Usual for mandalas:" onPick={set} />
    <MirrorToggle mirror={random ? made.spec.mirror : state.mirror} n={n} onChange={(v) => patch({ mirror: v })} />
    <p className="ds-small">To go from {n} to {2 * n}{n === 8 || n === 10 ? ` (or ${1.5 * n})` : ''} part-way out, open a plain round under “Rounds” and change the repeats from there.</p>
  </>);
}

function Rounds({ state, patch, made, standIn, now, colours, params, yarn, selected, onSelect, adding, onAdding, onEdit }: ControlsProps) {
  const copy = useCopy(), { result, plan, spec } = made, setLayers = (rounds: MandalaLayer[]) => patch({ rounds, presetId: undefined });
  const colourOf = (r: GeneratedRound) => { const c = colours.palette.find((x) => x.key === colours.keys[r.number - 1]); return c && { hex: c.hex, ink: inkOn(c.hex), name: `${c.key} · ${c.name}` }; };
  const eSpec = useEngineSpec(made);
  if (standIn) return <p className="ds-small" role="status">Working it out…</p>;
  if (state.mode === 'random') {
    return (<>
      <ol className="mz-list" aria-label="Rounds, from the centre out">
        {result.rounds.map((r) => { const c = colourOf(r); return <li key={r.number}><i className="dz-num" data-colored="true" style={c && { background: c.hex, color: c.ink }} title={c?.name}>{r.number}</i><span className="mz-list__name">{copy(MOTIFS[r.motif].label)}</span><RoundShapeBadge r={r} /><span className="mz-list__cm">{cm(2 * r.r)}</span></li>; })}
      </ol>
      <Button variant="primary" icon="edit" className="mz-left" disabled={!now} onClick={onEdit}>Edit round by round</Button>
      <p className="ds-small">Then every round opens for its stitches, numbers and colour. The numbers are worked out again for that, so they may come out a little different. Undo goes back.</p>
    </>);
  }
  const locked = state.rounds.filter((r) => r.locked).length;
  return (<>
    <p className="ds-small">Tap a round for its stitches and numbers, its coloured number for a colour of its own.</p>
    <LayerBuilder
      layers={state.rounds} spec={eSpec} plan={plan} result={result} params={params} yarnPerRound={yarn.perRound} yarnUnits={yarn.units}
      selected={selected} onSelect={onSelect} onChange={(rounds) => setLayers(rounds as MandalaLayer[])} onAdd={() => onAdding(true)}
      order={MANDALA_ORDER} insertMotif="solid" roundColor={colourOf}
      swatchPicker={(i, close) => (
        <SwatchPicker palette={state.palette} value={state.rounds[i]?.color} onClose={close}
          onPick={(key) => setLayers(state.rounds.map((r, j) => (j === i ? (key ? { ...r, color: key } : drop(r)) : r)))} />
      )}
    />
    <SuggestionsPanel
      spec={eSpec} params={params} targetCm={state.targetCm} open={adding}
      onAdd={(layers) => { setLayers([...state.rounds, ...layers]); onSelect(state.rounds.length + layers.length - 1); }}
      onClose={() => onAdding(false)}
    />
    <div className="ui-field">
      <Button size="sm" icon="auto" className="mz-left" onClick={() => setLayers(resolveUnlocked(state.rounds) as MandalaLayer[])} disabled={!state.rounds.some((r) => !r.locked && Object.keys(r.params ?? {}).length > 0)}>Work out the unlocked rounds again</Button>
      <span className="ui-field__hint">{locked ? `${many(locked, 'round keeps its', 'rounds keep their')} numbers (locked).` : 'Lock a round to keep its numbers.'}</span>
    </div>
  </>);
}
/** The same object for the same design: the numbers of an open round hang on it. */
function useEngineSpec(made: MandalaMade) {
  const last = useRef<{ made: MandalaMade; spec: ReturnType<typeof engineSpec> } | null>(null);
  if (last.current?.made !== made) last.current = { made, spec: engineSpec(made.spec) };
  return last.current.spec;
}

function Size({ state, patch, made, standIn, now, asked }: ControlsProps & { asked: number }) {
  const random = state.mode === 'random', least = minMandalaCm(mandalaParams(state)), mm = made.result.stats.diameterMm;
  const resize = (dir: 1 | -1) => {
    const base = layersSpec(state), next = dir > 0 ? biggerMandala(base, state.rounds.length * 31 + state.symmetry) : smallerMandala(base);
    if (next.rounds.length === state.rounds.length) { toast('Nothing left to take off: the centre, one round and the edging stay.'); return; }
    patch({ rounds: next.rounds as MandalaLayer[], presetId: undefined });
  };
  return (<>
    {!random && <div className="ui-field">
      <div className="mz-btns"><Button icon="plus" onClick={() => resize(1)}>Make it bigger</Button><Button onClick={() => resize(-1)}>Make it smaller</Button></div>
      <span className="ui-field__hint">{standIn ? '' : `Now ${cm(mm)} across, estimated. `}They add or take off a band and keep the edging.</span>
    </div>}
    <Slider label={random ? 'Size' : 'Size you want'} min={random ? least : 10} max={60} step={1} value={random ? asked : state.targetCm || 30} format={(v) => `about ${v} cm across`}
      hint={random ? `${sizeMiss(now ? mm / 10 : undefined, asked)}Surprise me adds rounds until it reaches this size. In this yarn it starts at ${least} cm: a centre, petals and an edge need that much.` : 'The suggestions under “Add a round” keep to it. It does not change the rounds you have.'}
      onChange={(v) => patch({ targetCm: v })} />
  </>);
}
