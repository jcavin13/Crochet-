// Edging & insertion designer: a strip worked lengthwise in rows — heading, body rows, a finishing
// row — with the repeat solved so every row divides evenly and keeps the strip's length.
import { WrittenText } from '@/app/WrittenText';
import { lazy, Suspense, useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import { Badge, Button, Card, Icon, IconButton, Input, Page, SegmentedControl, ShapeBadge, Slider, SplitPane } from '@/ui';
import { paramsFile, type ParamSet } from '@/core/params';
import {
  BODY_ORDER, CROSS_BANDS, CROSS_SHAPES, DEFAULT_CROSSWISE, EDGE_ORDER, EDGING_PRESET_GALLERY, GEN_LATEST, HEADINGS, LAYERS, bandWidth, generateEdging, planRows, solveRepeat,
  type CrosswiseParams, type EdgingResult, type EdgingSpec, type HeadingKind, type Layer, type LayerKind, type LayerParams, type LengthSpec,
} from '@/core/edging';
import { ChartView } from '@/features/chart/ChartView';
import { useSaveOpen, copyText, Stat } from '@/features/designer/DoilyDesigner';
import { useDesignYarn } from '@/features/designer/yarn';
import { formatLength } from '@/core/yarn';
import { DesignerHeader, START_WORDS } from '@/app/DesignerHeader';
import { listOnly, useUndo } from '@/app/useUndo';
import { initialState, paramsOf, surprise, type EdgingUiState } from './state';
import { DesignError, guarded } from '@/features/designer/guard';
import { MiniChart } from '@/features/designer/MiniChart';
import { FrozenNote, SeedNote } from '@/features/designer/contract';
import { useFrozenText } from '@/app/frozen/frozen';
import edgingTexts from '@/app/frozen/texts/edging';
import type { GeneratorCall } from '@/app/frozen/key';
import { useCopy } from '@/store';
import { TermsSwitch, useDesignText, usePageTerms } from '@/app/pageTerms';
import { TermsNote } from '@/app/TermsNote';

const SimView = lazy(() => import('@/features/sim/SimView').then((m) => ({ default: m.SimView })));

const cm = (mm: number) => `${(mm / 10).toFixed(1)} cm`;
const pct = (e: number) => `${e >= 0 ? '+' : '−'}${Math.abs(Math.round(e * 100))} %`;

/** The parameters a layer offers in the builder, with their values. */
const PARAM_UI: { key: keyof LayerParams; label: string; values: (kind: LayerKind, p: LayerParams) => (string | number)[] }[] = [
  { key: 'motif', label: 'Motif', values: (k) => (k === 'filet' ? ['diamond', 'checks', 'blocks'] : []) },
  { key: 'cluster', label: 'Cluster', values: (k) => (k === 'clusters' ? ['puff', 'cl'] : []) },
  { key: 'st', label: 'Stitch', values: (k, p) => (k === 'trefoil' ? ['dc', 'tr'] : valuesOf(k, p, 'st')) },
  { key: 'ring', label: 'Ring cover', values: (k) => (k === 'rings' || k === 'ring-band' ? ['sc', 'clover'] : []) },
  { key: 'size', label: 'Size', values: (k, p) => valuesOf(k, p, 'size') },
  { key: 'meshes', label: 'Meshes', values: (k, p) => valuesOf(k, p, 'meshes') },
  { key: 'gap', label: 'Chains between', values: (k, p) => (k === 'clusters' ? [1, 2] : valuesOf(k, p, 'gap')) },
  { key: 'every', label: 'Every', values: (k, p) => valuesOf(k, p, 'every') },
  { key: 'ch', label: 'Loop chains', values: (k) => (k === 'fringe' ? [6, 8, 10] : []) },
];
function valuesOf(kind: LayerKind, p: LayerParams, key: keyof LayerParams): (string | number)[] {
  const { [key]: _drop, ...rest } = p;
  const vals = LAYERS[kind].options(rest).map((o) => o[key] as string | number | undefined).filter((v): v is string | number => v !== undefined);
  return [...new Set(vals)];
}
const valueLabel = (key: keyof LayerParams, v: string | number) =>
  key === 'ring' ? (v === 'clover' ? 'clover (dc, picots)' : '10 sc')
  : key === 'cluster' ? (v === 'cl' ? '3-dc cluster' : 'puff')
    : key === 'size' ? `${v}`
      : key === 'every' ? `${v} sts` : String(v);

function LayerParamsEditor({ layer, chosen, onChange }: { layer: Layer; chosen?: LayerParams; onChange: (p: LayerParams) => void }) {
  const p = layer.params ?? {};
  const fields = PARAM_UI.map((f) => ({ ...f, vals: f.values(layer.kind, p) })).filter((f) => f.vals.length > 1);
  if (!fields.length) return null;
  return (
    <div className="eg-params">
      {fields.map((f) => (
        <label key={f.key} className="eg-param">
          <span className="eg-param__k">{f.label}</span>
          <select
            className="ui-select eg-param__sel" value={p[f.key] === undefined ? '' : String(p[f.key])}
            onChange={(e) => {
              const v = e.target.value;
              const next: LayerParams = { ...p };
              if (v === '') delete next[f.key];
              else (next as Record<string, unknown>)[f.key] = typeof f.vals[0] === 'number' ? Number(v) : v;
              onChange(next);
            }}
          >
            <option value="">auto{chosen?.[f.key] !== undefined ? ` (${valueLabel(f.key, chosen[f.key] as string | number)})` : ''}</option>
            {f.vals.map((v) => <option key={String(v)} value={String(v)}>{valueLabel(f.key, v)}</option>)}
          </select>
        </label>
      ))}
    </div>
  );
}

function CrosswiseEditor({ c, insertion, onChange }: { c: CrosswiseParams; insertion: boolean; onChange: (c: CrosswiseParams) => void }) {
  const copy = useCopy();
  const sh = c.shape ?? 'fan';
  const loop = sh === 'fan' || sh === 'graduated' || sh === 'picot-point';
  return (
    <Card className="dz-card stack">
      <div className="dz-card__head"><span className="dz-label">Crosswise</span><span className="small muted">{insertion ? 'rows across the band, both sides straight' : 'short rows across; a shape every two rows'}</span></div>
      <div className="eg-field">
        <span className="dz-label">Band</span>
        <div className="row" role="group" aria-label="Band">
          {CROSS_BANDS.map((b) => (
            <button key={b.id} type="button" className="dz-toggle" aria-pressed={c.band === b.id} onClick={() => onChange({ ...c, band: b.id, size: b.id === 'solid' ? 5 : 2 })}>{b.label}</button>
          ))}
        </div>
      </div>
      <Slider label={c.band === 'solid' ? 'Band (dc across)' : c.band === 'mesh' ? 'Band (meshes across)' : 'Band (V-stitches across)'} min={c.band === 'solid' ? 3 : 1} max={c.band === 'solid' ? 12 : 4} value={c.size} onChange={(v) => onChange({ ...c, size: v })} format={(v) => `${v} → ${bandWidth({ ...c, size: v })} sts`} />
      {!insertion && <>
        <div className="eg-field">
          <span className="dz-label">Shape</span>
          <div className="row" role="group" aria-label="Shape">
            {CROSS_SHAPES.map((x) => (
              <button key={x.id} type="button" className="dz-toggle" aria-pressed={sh === x.id} title={copy(x.blurb)} onClick={() => onChange({ ...c, shape: x.id === 'fan' ? undefined : x.id })}>{x.label}</button>
            ))}
          </div>
          <span className="small muted">{copy(CROSS_SHAPES.find((x) => x.id === sh)?.blurb ?? "")}</span>
        </div>
        <Slider label={sh === 'shell' ? 'Shell (dc)' : sh === 'fan' || sh === 'fan2' ? 'Fan (dc)' : 'Shape (stitches)'} min={5} max={11} value={c.fan} onChange={(v) => onChange({ ...c, fan: v })} format={(v) => (sh === 'fan' || sh === 'shell' || sh === 'fan2' ? `${v} dc` : `about ${v}`)} />
        {(loop || sh === 'fan2') && <Slider label="Loop (chains)" min={3} max={7} value={c.loop} onChange={(v) => onChange({ ...c, loop: v })} format={(v) => `ch ${v}`} />}
        {sh === 'fan' && <label className="ui-toggle">
          <input type="checkbox" role="switch" checked={!!c.picots} onChange={(e) => onChange({ ...c, picots: e.target.checked || undefined })} />
          <span className="ui-toggle__track" aria-hidden="true" />
          <span>Picots in the fans</span>
        </label>}
      </>}
    </Card>
  );
}

function LengthControls({ spec, result, setLength }: { spec: EdgingSpec; result: EdgingResult; setLength: (l: LengthSpec) => void }) {
  const L = spec.length;
  return (
    <>
      <SegmentedControl<LengthSpec['mode']>
        label="Length" value={L.mode}
        onChange={(mode) => setLength(mode === 'repeats' ? { mode, repeats: result.stats.repeats || 8 } : mode === 'cm' ? { mode, cm: Math.max(5, Math.round(result.stats.lengthMm / 10)) } : mode === 'frame' ? { mode, widthCm: 20, heightCm: 15 } : { mode, sideCm: 20 })}
        options={spec.crosswise ? [{ value: 'repeats', label: spec.kind === 'insertion' ? 'Repeats' : 'Shapes' }, { value: 'cm', label: 'Length (cm)' }, ...(spec.kind === 'edging' ? [{ value: 'frame' as const, label: 'Frame' }] : [])] : [{ value: 'repeats', label: 'Repeats' }, { value: 'cm', label: 'Length (cm)' }, { value: 'frame', label: 'Mitred frame' }, { value: 'square', label: 'Eased square' }]}
      />
      {L.mode === 'repeats' && <Slider label={spec.crosswise && spec.kind === 'edging' ? 'Shapes' : 'Repeats'} min={1} max={40} value={L.repeats} onChange={(v) => setLength({ mode: 'repeats', repeats: v })} format={(v) => (spec.crosswise ? `${v} · ${result.stats.rows} rows · ${cm(result.stats.lengthMm)}` : `${v} × ${result.stats.repeatWidth} sts · ${cm(result.stats.lengthMm)}`)} />}
      {L.mode === 'cm' && <Slider label="Length" min={5} max={120} value={L.cm} onChange={(v) => setLength({ mode: 'cm', cm: v })} format={(v) => `${v} cm → ${result.stats.repeats} repeats, ${cm(result.stats.lengthMm)}`} />}
      {L.mode === 'frame' && (
        <>
          <Slider label="Width (inner edge)" min={3} max={60} value={L.widthCm} onChange={(v) => setLength({ ...L, widthCm: v })} format={(v) => `${v} cm → ${result.stats.sides?.[0] ?? '–'} repeats`} />
          <Slider label="Height (inner edge)" min={3} max={60} value={L.heightCm} onChange={(v) => setLength({ ...L, heightCm: v })} format={(v) => `${v} cm → ${result.stats.sides?.[1] ?? '–'} repeats`} />
        </>
      )}
      {L.mode === 'square' && <Slider label="Side of the square" min={5} max={60} value={L.sideCm} onChange={(v) => setLength({ mode: 'square', sideCm: v })} format={(v) => `${v} cm · ${result.stats.perSide ?? '–'} repeats a side + 4 eased`} />}
    </>
  );
}

export function EdgingDesigner({ state, setState: store }: { state: EdgingUiState; setState: (s: EdgingUiState) => void }) {
  const { set: setState, undo, redo } = useUndo(state, store, listOnly);
  const copy = useCopy();
  const [pane, setPane] = useState('design');
  const [show3d, setShow3d] = useState(false);
  const late = useDeferredValue(state), terms = usePageTerms('edging', state.spec.terms);
  // (the designer writes US terms, whatever the page shows: the same design, the same frozen text)
  const deferred = useMemo<EdgingUiState>(() => (late.spec.terms === 'UK' ? { ...late, spec: { ...late.spec, terms: undefined } } : late), [late]);
  const params: ParamSet = useMemo(() => paramsOf(deferred.paramsId), [deferred.paramsId]);
  // a design the generator cannot make shows a notice and the last design that worked, instead of
  // crashing the page on every visit (the state is saved)
  const lastGood = useRef<{ spec: EdgingSpec; result: ReturnType<typeof generateEdging> } | null>(null);
  const made = useMemo(() => guarded(
    () => ({ spec: deferred.spec, result: generateEdging(deferred.spec, params) }),
    () => lastGood.current ?? { spec: initialState.spec, result: generateEdging(initialState.spec, params) },
  ), [deferred.spec, params]);
  useEffect(() => { if (!made.error) lastGood.current = made.value; }, [made]);
  const result = made.value.result;
  const shownSpec = made.value.spec;
  // the chart and the 3D view show a short swatch (a long strip drawn whole is a thin line at phone width)
  const swatchReps = shownSpec.crosswise ? Math.min(result.stats.repeats || 1, 4) : Math.min(result.stats.repeats || 1, Math.max(2, Math.ceil(24 / Math.max(1, result.stats.repeatWidth))));
  // a frame's swatch is a small frame (three repeats by two), so the sides dominate and the corners still show
  const swatchLength: LengthSpec = shownSpec.length.mode === 'frame' && !shownSpec.crosswise && result.stats.repeatMm
    ? { mode: 'frame', widthCm: (3 * result.stats.repeatMm) / 10, heightCm: (2 * result.stats.repeatMm) / 10 }
    : { mode: 'repeats', repeats: swatchReps };
  const swatchKey = JSON.stringify(swatchLength);
  const swatch = useMemo(() => generateEdging({ ...shownSpec, length: swatchLength }, params, { yarnPerRepeat: false }), [shownSpec, params, swatchKey]);
  const stale = late !== state;
  const call = useMemo<GeneratorCall>(() => ({ generator: 'edging', input: { spec: shownSpec, params } }), [shownSpec, params]);
  // a preset opens from its frozen text (data/presets), anything else from the generator
  const shown = useFrozenText(call, result.text, edgingTexts), text = useDesignText(shown.text, terms);
  const { actions, open } = useSaveOpen(text, { call, entry: shown.latest ? undefined : shown.entry });
  const yarn = useDesignYarn(result.pattern, params);
  const spec = state.spec;

  // an edit (anything but the title) is a new design: it is written by the latest
  // generator; a saved design opens as it was made (spec.gen) until it is changed
  const setSpec = (p: Partial<EdgingSpec>, extra: Partial<EdgingUiState> = {}) => setState({
    ...state, ...extra, spec: { ...spec, ...p, ...(Object.keys(p).some((k) => k !== 'title') ? { gen: GEN_LATEST } : {}) },
  });
  const build = (p: Partial<EdgingSpec>) => setSpec(p, { presetId: undefined });
  const setBody = (body: Layer[]) => build({ body });
  // what the solver picked for each layer (shown on the "auto" choices)
  const chosen = useMemo(() => {
    const { layers, rows } = planRows(spec);
    try { return solveRepeat(spec.heading, layers, rows.map((r) => r.layer), spec.kind === 'insertion').layers.map((l) => l.params); } catch { return []; }
  }, [spec]);

  const bad = result.rows.filter((r) => r.class !== 'flat');
  const shape = bad.length ? bad[bad.length - 1].class : 'flat';
  const summary = (
    <div className="dz-summary" aria-live="polite">
      <ShapeBadge shape={shape}>{shape === 'flat' ? 'Lies flat' : shape === 'ruffle' ? 'Waves' : 'Pulls in'}</ShapeBadge>
      <span>{result.stats.rows} rows</span>
      <span>{cm(result.stats.lengthMm)} × {cm(result.stats.depthMm)}</span>
      {stale && <Badge>updating…</Badge>}
    </div>
  );

  const controls = (
    <div className="dz-controls">
      {made.error && (
        <DesignError
          message={made.error}
          onNewSeed={state.mode === 'random' ? () => setState(surprise(state, state.seed + 1)) : undefined}
          onUndo={undo}
          onStartOver={() => setState(initialState)}
        />
      )}
      <FrozenNote chosen={shown} />
      {state.mode !== 'build' && (
        <Button size="sm" variant="ghost" icon="chevron-left" className="dz-back" onClick={() => setState({ ...state, mode: 'build' })}>Back to my rows</Button>
      )}

      {state.mode === 'presets' && (
        <div className="dz-presets">
          <h2 className="dz-presets__title">{START_WORDS}</h2>
          {EDGING_PRESET_GALLERY.map((p) => (
            <button
              key={p.id} type="button" className="dz-preset" aria-pressed={state.presetId === p.id}
              onClick={() => setState({ ...state, presetId: p.id, spec: { ...p.spec, ...(spec.terms ? { terms: spec.terms } : {}) } })}
            >
              <span className="dz-preset__name">{p.label}</span>
              <span className="dz-preset__meta">{p.spec.kind === 'edging' ? 'Edging' : 'Insertion'} · {p.spec.body.length + 1 + (p.spec.edge ? 1 : 0)} layers</span>
              <span className="dz-preset__blurb">{copy(p.blurb)}</span>
            </button>
          ))}
          <p className="small muted">Picking a design loads it into <button type="button" className="dz-link tap-text" onClick={() => setState({ ...state, mode: 'build' })}>Build</button>, where every row can be changed.</p>
        </div>
      )}

      {state.mode === 'random' && (
        <Card className="dz-card stack">
          <div className="dz-seed">
            <label className="dz-label" htmlFor="eg-seed">Variation</label>
            <Input id="eg-seed" inputMode="numeric" value={String(state.seed)} onChange={(e) => { const v = parseInt(e.target.value.replace(/\D/g, ''), 10); setState(surprise(state, Number.isFinite(v) ? v : 0)); }} />
            <Button variant="primary" icon="sparkle" onClick={() => setState(surprise(state, Math.floor(Math.random() * 1_000_000)))}>Surprise me</Button>
          </div>
          <SeedNote seed={state.seed} />
          <p className="small muted dz-share">A heading, one to three body rows and a finishing row, drawn from the variation number; every draw is solved to divide evenly and lie flat.</p>
          <ol className="dz-mini">
            {result.rows.map((r) => <li key={r.number}><span>{r.label} · {copy(r.summary)}</span><ShapeBadge shape={r.class} /></li>)}
          </ol>
          <Button variant="primary" icon="edit" onClick={() => setState({ ...state, mode: 'build' })}>Edit row by row</Button>
        </Card>
      )}

      {state.mode === 'build' && (
        <>
          <Card className="dz-card stack">
            <SegmentedControl<EdgingSpec['kind']>
              label="Kind" value={spec.kind} onChange={(kind) => build({ kind, ...(kind === 'edging' && !spec.edge ? { edge: { kind: 'scallops' } } : {}), ...(kind === 'insertion' && spec.length.mode === 'frame' ? { length: { mode: 'repeats', repeats: result.stats.repeats || 8 } } : {}) })}
              options={[{ value: 'edging', label: 'Edging' }, { value: 'insertion', label: 'Insertion' }]}
            />
            <p className="small muted">{spec.kind === 'edging' ? 'One straight side to sew on, one decorated free side.' : spec.crosswise ? 'Straight on both sides, to set between two pieces of fabric; worked across, both sides are row ends.' : 'Straight on both sides, to set between two pieces of fabric; the body rows are worked again in reverse.'}</p>
            {(
              <SegmentedControl<'length' | 'cross'>
                label="Worked" value={spec.crosswise ? 'cross' : 'length'}
                onChange={(d) => build({ crosswise: d === 'cross' ? { ...DEFAULT_CROSSWISE } : undefined })}
                options={[{ value: 'length', label: 'Lengthwise' }, { value: 'cross', label: 'Crosswise' }]}
              />
            )}
            {!spec.crosswise && <div className="eg-field">
              <span className="dz-label">Heading (Row 1)</span>
              <div className="row" role="group" aria-label="Heading">
                {HEADINGS.map((h) => (
                  <button key={h.id} type="button" className="dz-toggle" aria-pressed={spec.heading === h.id} title={copy(h.blurb)} onClick={() => build({ heading: h.id as HeadingKind })}>{h.label}</button>
                ))}
              </div>
            </div>}
          </Card>

          {spec.crosswise && <CrosswiseEditor c={spec.crosswise} insertion={spec.kind === 'insertion'} onChange={(crosswise) => build({ crosswise })} />}

          {!spec.crosswise && <>
          <Card className="dz-card">
            <div className="dz-card__head">
              <span className="dz-label">Body rows</span>
              <span className="small muted">from the heading out</span>
            </div>
            <ol className="eg-layers">
              {spec.body.map((l, i) => (
                <li key={i} className="eg-layer">
                  <div className="eg-layer__top">
                    <span className="dz-num">{i + 1}</span>
                    <select className="ui-select eg-layer__kind" aria-label={`Body row ${i + 1}`} value={l.kind}
                      onChange={(e) => setBody(spec.body.map((x, j) => (j === i ? { kind: e.target.value as LayerKind } : x)))}>
                      {BODY_ORDER.map((k) => <option key={k} value={k}>{LAYERS[k].label}</option>)}
                    </select>
                    <IconButton icon="chevron-left" label="Move toward the heading" disabled={i === 0} onClick={() => { const b = spec.body.slice(); [b[i - 1], b[i]] = [b[i], b[i - 1]]; setBody(b); }} />
                    <IconButton icon="chevron-right" label="Move outward" disabled={i === spec.body.length - 1} onClick={() => { const b = spec.body.slice(); [b[i + 1], b[i]] = [b[i], b[i + 1]]; setBody(b); }} />
                    <IconButton icon="close" label="Remove" onClick={() => setBody(spec.body.filter((_, j) => j !== i))} />
                  </div>
                  <LayerParamsEditor layer={l} chosen={chosen[i]} onChange={(p) => setBody(spec.body.map((x, j) => (j === i ? { ...x, params: p } : x)))} />
                  <p className="small muted eg-layer__blurb">{copy(LAYERS[l.kind].blurb)}</p>
                </li>
              ))}
            </ol>
            {spec.body.length < 6 && (
              <select className="ui-select eg-add" aria-label="Add a body row" value="" onChange={(e) => { if (e.target.value) setBody([...spec.body, { kind: e.target.value as LayerKind }]); }}>
                <option value="">+ Add a body row…</option>
                {BODY_ORDER.map((k) => <option key={k} value={k}>{LAYERS[k].label}</option>)}
              </select>
            )}
            {spec.kind === 'insertion' && spec.body.length > 1 && (
              <label className="ui-toggle eg-mirror">
                <input type="checkbox" role="switch" checked={spec.mirror !== false} onChange={(e) => build({ mirror: e.target.checked ? undefined : false })} />
                <span className="ui-toggle__track" aria-hidden="true" />
                <span>Mirror the body rows (symmetric insertion)</span>
              </label>
            )}
          </Card>

          {spec.kind === 'edging' && (
            <Card className="dz-card">
              <div className="dz-card__head"><span className="dz-label">Finishing row</span><span className="small muted">along the free side</span></div>
              <div className="eg-edges" role="group" aria-label="Finishing row">
                {EDGE_ORDER.map((k) => (
                  <button key={k} type="button" className="dz-toggle" aria-pressed={spec.edge?.kind === k} onClick={() => build({ edge: { kind: k } })}>{LAYERS[k].label}</button>
                ))}
              </div>
              {spec.edge && (
                <>
                  <LayerParamsEditor layer={spec.edge} chosen={chosen[spec.body.length]} onChange={(p) => build({ edge: { ...spec.edge!, params: p } })} />
                  <p className="small muted eg-layer__blurb">{copy(LAYERS[spec.edge.kind].blurb)}</p>
                </>
              )}
            </Card>
          )}
          </>}
        </>
      )}

      <Card className="dz-card stack">
        <div className="dz-label">Length &amp; yarn</div>
        <LengthControls spec={spec} result={result} setLength={(length) => setSpec({ length })} />
        <label className="ui-field">
          <span className="ui-field__label"><span>Yarn and hook</span></span>
          <select className="ui-select" value={state.paramsId} onChange={(e) => setState({ ...state, paramsId: e.target.value })}>
            {paramsFile.sets.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}
          </select>
        </label>
        <TermsSwitch page="edging" value={terms} />
        <label className="ui-field">
          <span className="ui-field__label"><span>Title</span></span>
          <Input value={spec.title ?? ''} placeholder={result.text.match(/^title: (.*)$/m)?.[1] ?? ''} onChange={(e) => setSpec({ title: e.target.value })} />
        </label>
      </Card>

      <div className="dz-jump">
        <MiniChart text={swatch.text} />
        {summary}
        <Button variant="primary" onClick={() => { setPane('result'); window.scrollTo({ top: 0 }); }}>Chart <Icon name="chevron-right" size={18} /></Button>
      </div>
    </div>
  );

  const perRepeat = result.stats.yarnPerRepeatM > 0 ? `${formatLength(result.stats.yarnPerRepeatM, yarn.units)} a repeat` : yarn.hint;
  const results = (
    <div className="dz-results" data-stale={stale}>
      <div className="dz-stats" aria-label="Pattern statistics">
        <Stat k="Repeat" v={`${result.stats.repeatWidth} sts`} hint={`${cm(result.stats.repeatMm)} · ${result.stats.repeats} repeats`} />
        <Stat k="Length" v={cm(result.stats.lengthMm)} hint={`ch ${result.stats.chains} foundation`} />
        <Stat k="Depth" v={cm(result.stats.depthMm)} hint={`${result.stats.rows} rows · ${params.label.split(',')[0]}`} />
        <Stat k="Yarn" v={yarn.value} hint={perRepeat} />
      </div>

      <Card flush className="dz-chart eg-chart">
        {swatch.pattern
          ? <ChartView pattern={swatch.pattern} params={params} />
          : <p className="dz-pad">The generated text did not compile — see the warnings below.</p>}
        <p className="small muted dz-pad eg-chart__cap">{spec.crosswise
          ? <>Chart of {swatch.stats.repeats} repeat{swatch.stats.repeats > 1 ? 's' : ''} ({swatch.stats.rows} rows across a band of {swatch.stats.foundation} sts); the pattern works {result.stats.sides ? `${result.stats.sides[0]} × ${result.stats.sides[1]} a side, the corners turned in short rows` : result.stats.repeats}.</>
          : swatch.stats.sides
            ? <>Chart of a small frame ({swatch.stats.sides[0]} × {swatch.stats.sides[1]} repeats a side, each row turned at the four mitred corners); the pattern works {result.stats.sides?.[0]} × {result.stats.sides?.[1]}.</>
            : <>Chart of {swatchReps} repeat{swatchReps > 1 ? 's' : ''} ({swatch.stats.foundation} sts); the pattern works {result.stats.repeats}.</>}</p>
      </Card>

      {(result.warnings.length > 0 || result.notes.length > 0) && (
        <Card className="dz-card">
          {result.warnings.length > 0 && <ul className="dz-warn">{result.warnings.map((w, i) => <li key={i}><Icon name="alert" size={16} /> <span>{copy(w)}</span></li>)}</ul>}
          {result.notes.map((n, i) => <p key={i} className="small muted">{copy(n)}</p>)}
        </Card>
      )}

      <Card className="dz-card">
        <div className="dz-card__head"><span className="dz-label">Row check</span>{summary}</div>
        <p className="small muted">Each row against the strip's length (a chain bridging a skipped stitch counts as one). Within ±10 % it keeps the length; a scalloped free edge may be longer — the fullness goes into its scallops.</p>
        <table className="dz-table">
          <thead><tr><th scope="col">Row</th><th scope="col">Layer</th><th scope="col">Shape</th><th scope="col" className="dz-num-col">Length</th></tr></thead>
          <tbody>
            {result.rows.map((r) => (
              <tr key={r.number}>
                <td>{r.number}</td>
                <td><span className="dz-motif">{copy(r.summary)}{r.auto ? <Badge tone="outline">added</Badge> : null}</span></td>
                <td><ShapeBadge shape={r.class}>{r.class === 'flat' ? 'flat' : r.class === 'ruffle' ? 'waves' : 'pulls in'}</ShapeBadge></td>
                <td className="dz-num-col">{r.number === 1 ? 'base' : pct(r.e)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>

      <Card className="dz-card">
        <div className="dz-card__head">
          <span className="dz-label">Pattern</span>
          <span className="small muted">{result.diagnostics.length ? `${result.diagnostics.length} problems` : 'checked: 0 errors, 0 warnings'}</span>
          <span className="spacer" />
          <Button size="sm" icon="copy" onClick={() => copyText(text)}>Copy</Button>
        </div>
        <TermsNote text={text} />
        <WrittenText className="dz-code" ariaLabel="Generated notation" text={text} />
        <div className="row eg-handoff">
          <Button variant="primary" icon="counter" onClick={() => open('counter')}>Crochet it with the counter</Button>
          <Button icon="edit" onClick={() => open('editor')}>Open in the editor</Button>
        </div>
      </Card>

      <Card className="dz-card">
        <div className="dz-label">Row by row</div>
        <ol className="eg-explain">{result.rows.map((r) => <li key={r.number}>{copy(r.explain)}</li>)}</ol>
      </Card>

      <details className="dz-card ui-card dz-details" onToggle={(e) => setShow3d((e.target as HTMLDetailsElement).open)}>
        <summary className="dz-label">Blocked view (3D)</summary>
        <p className="small muted">The {swatchReps}-repeat swatch of the chart, pinned out flat from its chart layout.</p>
        {show3d && swatch.pattern && (
          <div className="eg-sim">
            <Suspense fallback={<p className="small muted">Loading the 3D view…</p>}>
              <SimView pattern={swatch.pattern} params={params} blocked controls />
            </Suspense>
          </div>
        )}
      </details>
    </div>
  );

  return (
    <Page wide className="dz-page eg-page">
      <DesignerHeader
        page="edging" kind={spec.kind === 'insertion' ? 'insertion' : undefined} actions={actions}
        start={{ pressed: state.mode === 'presets', onClick: () => { setState({ ...state, mode: state.mode === 'presets' ? 'build' : 'presets' }); setPane('design'); } }}
        surprise={{ pressed: state.mode === 'random', title: 'A new edging: a random variation', onClick: () => setState(surprise(state, Math.floor(Math.random() * 1_000_000)), true) }}
        history={{ undo, redo }}
        how={<>
          <p>An edging or an insertion is worked lengthwise: a heading row on the foundation chain, body rows, and a finishing row. The repeat is worked out so that every row divides evenly and keeps the length of the strip.</p>
          <p><strong>{START_WORDS}</strong> opens the premade ones; <strong>Surprise me</strong> draws a heading, one to three body rows and a finishing row. Either can then be changed row by row.</p>
        </>}
      />
      <SplitPane
        label="Edging designer" className="dz-split" columns="minmax(340px, 460px) minmax(0, 1fr)" active={pane} onActiveChange={setPane}
        panes={[
          { id: 'design', label: 'Rows', content: controls },
          { id: 'result', label: 'Chart & pattern', content: results },
        ]}
      />
    </Page>
  );
}
