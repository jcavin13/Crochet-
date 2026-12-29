/** The settings of one square: every group shows its present answer when it is closed. */
import { useState, type ReactNode, type RefObject } from 'react';
import { Fold, Folds } from '@/app/DesignerShell';
import {
  COLOR_PLANS, LAYERS, MOTIF_PALETTES, MOTIF_PRESETS, MOTIF_SHAPES, SIDES_OF, compatibleRepeats, designMotif, matchEdge,
  type DesignResult, type MotifColor, type MotifDesign, type MotifLayer, type MotifSpec,
} from '@/core/motif';
import { paramsFile, type ParamSet } from '@/core/params';
import { useCopy } from '@/store';
import { Button, IconButton, Input, toast } from '@/ui';
import { AddRounds, LayerList } from './Rounds';
import { ShapeGlyph } from './MotifArt';
import { bakeTarget, changeShape, insertLayer, type MotifUiState } from './state';
import { SHAPE_LABEL, cm, edgeWords, many, sideWords, sizeWords } from './words';

export interface ControlsProps {
  state: MotifUiState; design: DesignResult; params: ParamSet; palette: MotifColor[]; saved: MotifDesign[];
  /** a change of the design */ commit: (next: MotifSpec, extra?: Partial<MotifUiState>) => void; /** another yarn */ onYarn: (id: string) => void;
  selected: number | null; onSelect: (i: number | null) => void; /** around the list of rounds */ roundsRef: RefObject<HTMLDivElement | null>;
  surprise: ReactNode;
}

export function Controls(p: ControlsProps) {
  const { state, design, params, palette, commit } = p, { spec } = state, copy = useCopy(), last = spec.layers[spec.layers.length - 1];
  const setLayers = (layers: MotifLayer[]) => commit({ ...spec, layers }), note = state.targetNote && !state.returnTo ? <p className="mo-note small" role="status">{copy(state.targetNote)}</p> : null;
  const solved = (next: MotifSpec, said: string) => commit(next, { targetNote: said || undefined });
  return (
    <Folds>
      <Fold title="Shape" now={SHAPE_LABEL[spec.shape]} open><Shape spec={spec} design={design} onShape={(next) => { commit(next); p.onSelect(null); }} commit={commit} /></Fold>
      <Fold title="Colours" now={<span className="mo-dots">{palette.map((c) => <i key={c.key} style={{ background: c.hex }} />)}<span>{COLOR_PLANS.find((x) => x.kind === (spec.colorPlan?.kind ?? 'each'))?.name}</span></span>} open><Colours spec={spec} design={design} onChange={(next) => commit(next)} /></Fold>
      <Fold title="Rounds" now={`${design.rounds?.length ?? 0}, from the centre out`}>
        <div ref={p.roundsRef} className="mo-stack">
          <p className="ds-small">Tap a round for its stitch and its numbers, its dot for a colour of its own.</p>
          <LayerList design={design} spec={spec} params={params} palette={palette} selected={p.selected} onSelect={p.onSelect} onLayers={setLayers} />
          <AddRounds spec={spec} params={params} onAdd={(s) => { setLayers(insertLayer(spec.layers, s.at, s.add)); p.onSelect(s.at + s.add.length - 1); }} />
        </div>
      </Fold>
      <Fold title="Size" now={`${sizeWords(design)}, ${copy(sideWords(design))}`}><Size {...p} onApply={solved} />{note}</Fold>
      <Fold title="Edge" now={last && LAYERS[last.kind].stage === 'edge' ? copy(LAYERS[last.kind].label) : 'no edge round'}><Edge {...p} onApply={solved} />{note}</Fold>
      <Fold title="Yarn and hook" now={paramsFile.sets.find((x) => x.id === state.paramsId)?.label}>
        <label className="ui-field"><span className="ui-field__label"><span>Yarn and hook</span></span>
          <select className="ui-select" value={state.paramsId} onChange={(e) => p.onYarn(e.target.value)}>{paramsFile.sets.map((x) => <option key={x.id} value={x.id}>{x.label}</option>)}</select></label>
        <p className="ds-small">Every size follows from it: the same rounds come out larger in a thicker yarn.</p>
      </Fold>
      {p.surprise}
    </Folds>
  );
}

function Shape({ spec, design, onShape, commit }: { spec: MotifSpec; design: DesignResult; onShape: (next: MotifSpec) => void; commit: ControlsProps['commit'] }) {
  const n = SIDES_OF[spec.shape], { m } = design.extras.plan;
  return (<>
    <div className="mo-shapes" role="group" aria-label="Shape">
      {MOTIF_SHAPES.map((sh) => <button key={sh} type="button" aria-pressed={spec.shape === sh} className="mo-shape" onClick={() => { if (sh !== spec.shape) onShape(changeShape(spec, sh)); }}><ShapeGlyph shape={sh} /><span>{SHAPE_LABEL[sh]}</span></button>)}
    </div>
    <p className="ds-small">Another shape keeps the rounds that fit it, and works them out again for its corners.</p>
    {n > 0 && <div className="mo-repeats" role="group" aria-label="Repeats round the centre">
      <span className="ds-small">Repeats round the centre</span>
      {compatibleRepeats(n, spec.repeats ?? 8).slice(0, 5).sort((a, b) => a - b).map((x) => <button key={x} type="button" className="ds-chip" aria-pressed={m === x} onClick={() => commit({ ...spec, repeats: x })}>{x}</button>)}
      <span className="ds-small">in steps of {n}, so that every side gets the same</span>
    </div>}
  </>);
}

function Colours({ spec, design, onChange }: { spec: MotifSpec; design: DesignResult; onChange: (s: MotifSpec) => void }) {
  const copy = useCopy(), palette = spec.palette?.length ? spec.palette : MOTIF_PALETTES[0].colors.slice(0, 4), plan = spec.colorPlan?.kind ?? 'each', chosen = COLOR_PLANS.find((x) => x.kind === plan);
  const setPal = (p: MotifColor[]) => onChange({ ...spec, palette: p.map((c, i) => ({ ...c, key: 'ABCDEFGH'[i] })) });
  const cut = (all: MotifColor[]) => all.slice(0, Math.max(2, Math.min(palette.length, all.length))), hexes = palette.map((c) => c.hex).join();
  return (<>
    <div className="ui-field"><span className="ui-field__label">Ready palettes</span>
      <ul className="mo-ready" aria-label="Ready palettes">
        {MOTIF_PALETTES.map((p) => <li key={p.id}><button type="button" className="mo-ready__btn" aria-pressed={cut(p.colors).map((c) => c.hex).join() === hexes} onClick={() => setPal(cut(p.colors))}>
          <span className="mo-ready__bar" aria-hidden="true">{p.colors.map((c) => <i key={c.key} style={{ background: c.hex }} />)}</span><span className="mo-ready__name">{p.name}</span></button></li>)}
      </ul></div>
    <div className="ui-field"><span className="ui-field__label">Which round gets which</span>
      <div className="mo-chips" role="group" aria-label="Which round gets which colour">
        {/* (chosen again, "Random" draws again) */}
        {COLOR_PLANS.map((x) => <button key={x.kind} type="button" className="ds-chip" aria-pressed={plan === x.kind} title={copy(x.blurb)}
          onClick={() => onChange({ ...spec, colorPlan: { kind: x.kind, seed: x.kind === 'random' ? Math.floor(Math.random() * 1e6) : spec.colorPlan?.seed }, layers: spec.layers.map((l) => ({ ...l, color: undefined })) })}>{x.name}</button>)}
      </div>
      <p className="ds-small">{copy(chosen?.blurb ?? '')}{plan === 'random' && ' Press it again for another draw.'}</p></div>
    <div className="ui-field"><span className="ui-field__label">Your colours, by their letters in the pattern</span>
      <div className="mo-palette">
        {palette.map((c, i) => (
          <span key={c.key} className="mo-swatch">
            <input type="color" aria-label={`Colour ${c.key}`} value={c.hex} onChange={(e) => setPal(palette.map((x, j) => (j === i ? { ...x, hex: e.target.value } : x)))} />
            <span className="mo-swatch__key">{c.key}</span>
            <input className="ui-input mo-swatch__name" aria-label={`Name of colour ${c.key}`} value={c.name} onChange={(e) => setPal(palette.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)))} />
            {palette.length > 1 && <IconButton icon="close" label={`Remove colour ${c.key}`} onClick={() => setPal(palette.filter((_x, j) => j !== i))} />}
          </span>
        ))}
        {palette.length < 8 && <Button size="sm" icon="plus" className="mo-left" onClick={() => setPal([...palette, { key: 'X', name: 'New', hex: '#888888' }])}>Add a colour</Button>}
      </div></div>
    <p className="ds-small">Yarn for one: {Object.entries(design.yarnByColor).map(([k, m]) => `${k} ≈ ${m.toFixed(1)} m`).join(' · ')}. To give one round a colour of its own, tap its dot under “Rounds”.</p>
  </>);
}

type Apply = (s: MotifSpec, note: string) => void;
function useSolve(state: MotifUiState, design: DesignResult, params: ParamSet, onApply: Apply) {
  const [busy, setBusy] = useState(false);
  const solve = (target: { acrossMm?: number; stitchesPerSide?: number; sideMm?: number }, why: string) => {
    setBusy(true);
    setTimeout(() => {
      try {
        const m = matchEdge({ ...design, spec: state.spec }, target, params);
        onApply(bakeTarget(state.spec, m), `${why}: ${m.target.message}`);
      } catch (e) { toast(`This could not be worked out: ${(e as Error).message}`, { tone: 'error' }); }
      setBusy(false);
    }, 10);
  };
  return { busy, solve };
}

/** A size, or so many stitches along a side. */
function Size({ state, design, params, onApply }: ControlsProps & { onApply: Apply }) {
  const n = SIDES_OF[state.spec.shape], [acrossCm, setAcross] = useState(''), [sps, setSps] = useState(''), { busy, solve } = useSolve(state, design, params, onApply), size = Number(acrossCm.replace(',', '.'));
  return (<>
    <p className="ds-small">{edgeWords(design).size} Type the size you want{n > 0 ? ', or the stitches along a side' : ''}: the rounds are worked out again in this yarn to come as near as they can.</p>
    <form className="mo-target" onSubmit={(e) => { e.preventDefault(); if (!busy && (size || Number(sps))) solve({ ...(size ? { acrossMm: size * 10 } : {}), ...(Number(sps) ? { stitchesPerSide: Number(sps) } : {}) }, 'Size'); }}>
      <label className="ui-field"><span className="ui-field__label"><span>Across (cm)</span></span>
        <Input inputMode="decimal" placeholder={(2 * design.edge.apothemMm / 10).toFixed(1)} value={acrossCm} onChange={(e) => setAcross(e.target.value)} /></label>
      {n > 0 && <label className="ui-field"><span className="ui-field__label"><span>Stitches per side</span></span>
        <Input inputMode="numeric" placeholder={String(design.edge.stitchesPerSide)} value={sps} onChange={(e) => setSps(e.target.value.replace(/\D/g, ''))} /></label>}
      <Button type="submit" variant="primary" disabled={busy || (!size && !Number(sps))}>{busy ? 'Working it out…' : 'Work it out'}</Button>
    </form>
    <p className="ds-small">To make it bigger by one round at a time, use “Add a round” under “Rounds”.</p>
  </>);
}

/** The last round, and an edge that matches another motif's stitch for stitch. */
function Edge({ state, design, params, saved, onApply }: ControlsProps & { onApply: Apply }) {
  const copy = useCopy(), { spec } = state, n = SIDES_OF[spec.shape], [match, setMatch] = useState(''), { busy, solve } = useSolve(state, design, params, onApply), last = spec.layers[spec.layers.length - 1], edged = last && LAYERS[last.kind].stage === 'edge', w = edgeWords(design);
  const kinds = (['edge', 'edge-granny', 'edge-picot', 'edge-shell'] as const).filter((k) => (n ? LAYERS[k].polygon && (!LAYERS[k].sides || LAYERS[k].sides!.includes(n)) : LAYERS[k].circle));
  // (a last round of another kind, chosen under "Rounds", is named too)
  const other = edged && !(kinds as readonly string[]).includes(last.kind) ? last.kind : undefined;
  const others = [...saved.filter((m) => m.id !== state.editingId).map((m) => ({ id: m.id!, label: `${m.title} (mine)`, d: m as MotifDesign | undefined, spec: undefined as MotifSpec | undefined })), ...MOTIF_PRESETS.map((p) => ({ id: `preset:${p.id}`, label: p.label, d: undefined as MotifDesign | undefined, spec: p.spec as MotifSpec | undefined }))];
  return (<>
    <p className="ds-small">{copy(w.edge)}</p>
    <label className="ui-field"><span className="ui-field__label"><span>Edge round</span></span>
      <select className="ui-select" value={edged ? last.kind : ''} onChange={(e) => {
        const k = e.target.value as MotifLayer['kind'], layers = edged ? [...spec.layers.slice(0, -1), ...(k ? [{ kind: k, color: last.color }] : [])] : [...spec.layers, ...(k ? [{ kind: k }] : [])];
        onApply({ ...spec, layers }, '');
      }}>
        <option value="">No edge round</option>
        {other && <option value={other}>{LAYERS[other].label}</option>}
        {kinds.map((k) => <option key={k} value={k}>{LAYERS[k].label}{LAYERS[k].joinable ? ' (best for joining)' : ' (for looks)'}</option>)}
      </select></label>
    {n > 0 && <div className="mo-target">
      <label className="ui-field mo-grow"><span className="ui-field__label"><span>Match another motif</span></span>
        <select className="ui-select" value={match} onChange={(e) => setMatch(e.target.value)}>
          <option value="">Choose one…</option>
          {others.map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}
        </select></label>
      <Button disabled={!match || busy} onClick={() => {
        const o = others.find((x) => x.id === match)!, to = o.d ?? designMotif(o.spec!, params);
        solve({ stitchesPerSide: to.edge.stitchesPerSide, sideMm: to.edge.sideMm }, `Matched to ${to.title} (${to.edge.stitchesPerSide} per side)`);
      }}>{busy ? 'Working it out…' : 'Match its edge'}</Button>
    </div>}
  </>);
}
export const roundsWord = (d: DesignResult) => many(d.rounds?.length ?? 0, 'round');
export { cm };
