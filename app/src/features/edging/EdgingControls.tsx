/** The choices of the edging designer, as groups that show their present answer: length, rows (or the band and its shapes), the way it is worked, yarn, name, Surprise me. */
import type { ReactNode } from 'react';
import { Fold, Folds } from '@/app/DesignerShell';
import {
  BODY_ORDER, CROSS_BANDS, CROSS_SHAPES, DEFAULT_CROSSWISE, EDGE_ORDER, HEADINGS, LAYERS, bandWidth,
  type CrosswiseParams, type EdgingResult, type EdgingRow, type EdgingSpec, type Layer, type LayerKind, type LayerParams, type LengthSpec,
} from '@/core/edging';
import { paramsFile } from '@/core/params';
import { SeedNote } from '@/features/designer/contract';
import { Button, Input, SegmentedControl, ShapeBadge, Slider, Toggle } from '@/ui';
import type { EdgingUiState } from './state';
import { cm, count, numbers, rowsByLayer } from './swatch';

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
    : key === 'every' ? `${v} sts` : String(v);

type Copy = (s: string) => string;
function LayerParamsEditor({ layer, chosen, onChange, copy }: { layer: Layer; chosen?: LayerParams; onChange: (p: LayerParams) => void; copy: Copy }) {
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
            <option value="">auto{chosen?.[f.key] !== undefined ? ` (${copy(valueLabel(f.key, chosen[f.key] as string | number))})` : ''}</option>
            {f.vals.map((v) => <option key={String(v)} value={String(v)}>{copy(valueLabel(f.key, v))}</option>)}
          </select>
        </label>
      ))}
    </div>
  );
}

/** Buttons of which one is chosen, over as many lines as they need. */
export function Choice<T extends string>({ label, value, options, onPick }: { label: string; value?: T; options: readonly { value: T; label: string; title?: string }[]; onPick: (v: T) => void }) {
  return <div className="eg-choice" role="group" aria-label={label}>{options.map((o) => <button key={o.value} type="button" className="dz-toggle" aria-pressed={value === o.value} title={o.title} onClick={() => onPick(o.value)}>{o.label}</button>)}</div>;
}

function CrosswiseEditor({ c, insertion, onChange, copy }: { c: CrosswiseParams; insertion: boolean; onChange: (c: CrosswiseParams) => void; copy: Copy }) {
  const sh = c.shape ?? 'fan', loop = sh === 'fan' || sh === 'graduated' || sh === 'picot-point';
  return (<>
    <p className="ds-small">{insertion ? 'Rows across the band, both sides straight.' : 'Short rows across the band, with a shape at the free side every two rows.'}</p>
    <div className="ui-field">
      <span className="ui-field__label"><span>Band</span></span>
      <Choice label="Band" value={c.band} options={CROSS_BANDS.map((b) => ({ value: b.id, label: copy(b.label) }))} onPick={(id) => onChange({ ...c, band: id, size: id === 'solid' ? 5 : 2 })} />
    </div>
    <Slider label={copy(c.band === 'solid' ? 'Band (dc across)' : c.band === 'mesh' ? 'Band (meshes across)' : 'Band (V-stitches across)')} min={c.band === 'solid' ? 3 : 1} max={c.band === 'solid' ? 12 : 4} value={c.size} onChange={(v) => onChange({ ...c, size: v })} format={(v) => `${v} → ${bandWidth({ ...c, size: v })} sts`} />
    {!insertion && <>
      <div className="ui-field">
        <span className="ui-field__label"><span>Shape</span></span>
        <Choice label="Shape" value={sh} options={CROSS_SHAPES.map((x) => ({ value: x.id, label: x.label, title: copy(x.blurb) }))} onPick={(id) => onChange({ ...c, shape: id === 'fan' ? undefined : id })} />
        <span className="ui-field__hint">{copy(CROSS_SHAPES.find((x) => x.id === sh)?.blurb ?? '')}</span>
      </div>
      <Slider label={copy(sh === 'shell' ? 'Shell (dc)' : sh === 'fan' || sh === 'fan2' ? 'Fan (dc)' : 'Shape (stitches)')} min={5} max={11} value={c.fan} onChange={(v) => onChange({ ...c, fan: v })} format={(v) => (sh === 'fan' || sh === 'shell' || sh === 'fan2' ? copy(`${v} dc`) : `about ${v}`)} />
      {(loop || sh === 'fan2') && <Slider label="Loop (chains)" min={3} max={7} value={c.loop} onChange={(v) => onChange({ ...c, loop: v })} format={(v) => `ch ${v}`} />}
      {sh === 'fan' && <Toggle label="Picots in the fans" checked={!!c.picots} onChange={(on) => onChange({ ...c, picots: on || undefined })} />}
    </>}
  </>);
}

/** What each way of giving the length means. The corners are what one cannot see from the word. */
const SAYS: Record<LengthSpec['mode'], string> = {
  repeats: 'The same, worked so many times.', cm: 'As many whole repeats as come nearest to it.',
  frame: 'Goes round a cloth of this size: every side whole repeats, the corners turned.', square: 'A straight strip, eased round a square cloth.',
};
function LengthControls({ spec, result, setLength }: { spec: EdgingSpec; result: EdgingResult; setLength: (l: LengthSpec) => void }) {
  const L = spec.length, s = result.stats, shapes = spec.crosswise && spec.kind === 'edging', corners = result.notes.find((n) => n.startsWith('Corners are turned only'));
  const options: { value: LengthSpec['mode']; label: string }[] = [{ value: 'repeats', label: shapes ? 'Shapes' : 'Repeats' }, { value: 'cm', label: 'Length in cm' },
    ...(!spec.crosswise || shapes ? [{ value: 'frame' as const, label: 'Frame with corners' }] : []), ...(!spec.crosswise ? [{ value: 'square' as const, label: 'Eased round a square' }] : [])];
  return (<>
    <Choice label="Length" value={L.mode} options={options}
      onPick={(mode) => setLength(mode === 'repeats' ? { mode, repeats: s.repeats || 8 } : mode === 'cm' ? { mode, cm: Math.max(5, Math.round(s.lengthMm / 10)) } : mode === 'frame' ? { mode, widthCm: 20, heightCm: 15 } : { mode, sideCm: 20 })} />
    {L.mode === 'repeats' && <Slider label={shapes ? 'Shapes' : 'Repeats'} min={1} max={40} value={L.repeats} onChange={(v) => setLength({ mode: 'repeats', repeats: v })} format={(v) => (spec.crosswise ? `${v} · ${s.rows} rows · ${cm(s.lengthMm)}` : `${v} × ${s.repeatWidth} sts · ${cm(s.lengthMm)}`)} />}
    {L.mode === 'cm' && <Slider label="Length" min={5} max={120} value={L.cm} onChange={(v) => setLength({ mode: 'cm', cm: v })} format={(v) => `${v} cm → ${count(s.repeats, 'repeat')}, ${cm(s.lengthMm)}`} />}
    {L.mode === 'frame' && <>
      <Slider label="Width (inner edge)" min={3} max={60} value={L.widthCm} onChange={(v) => setLength({ ...L, widthCm: v })} format={(v) => `${v} cm → ${s.sides?.[0] ?? '–'} repeats`} />
      <Slider label="Height (inner edge)" min={3} max={60} value={L.heightCm} onChange={(v) => setLength({ ...L, heightCm: v })} format={(v) => `${v} cm → ${s.sides?.[1] ?? '–'} repeats`} />
    </>}
    {L.mode === 'square' && <Slider label="Side of the square" min={5} max={60} value={L.sideCm} onChange={(v) => setLength({ mode: 'square', sideCm: v })} format={(v) => `${v} cm · ${s.perSide ?? '–'} repeats a side + 4 eased`} />}
    <p className="ds-small">{corners ?? SAYS[L.mode]}</p>
  </>);
}
const lengthNow = ({ length: L }: EdgingSpec, { stats: s, spec }: EdgingResult): string =>
  (L.mode === 'frame' ? `round ${L.widthCm} × ${L.heightCm} cm` : L.mode === 'square' ? `round a square of ${L.sideCm} cm` : `${cm(s.lengthMm)}, ${count(s.repeats, spec.crosswise && spec.kind === 'edging' ? 'shape' : 'repeat')}`);

/** Which line of the rows is open: Row 1, a body row by its place, or the last one. */
export type OpenRow = 'heading' | 'edge' | number | null;

/** One line of the rows; what it is made of opens with it. */
function Line({ no, name, side, off, open, onOpen, children }: { no: string; name: ReactNode; /** what it is for */ side?: string; /** the row that does not keep the length */ off?: EdgingRow; open: boolean; onOpen: () => void; children: ReactNode }) {
  return (
    <li className="eg-row" data-open={open}>
      <button type="button" className="eg-row__line" aria-expanded={open} onClick={onOpen}>
        <span className="eg-row__no"><span className="visually-hidden">Row </span>{no || '–'}</span><span className="eg-row__name">{name}</span>
        {off && <ShapeBadge shape={off.class}>{off.class === 'ruffle' ? 'waves' : 'pulls in'}</ShapeBadge>}
        {side && <span className="eg-row__side">{side}</span>}
      </button>
      {open && <div className="eg-row__in">{children}</div>}
    </li>
  );
}
/** A row that comes by itself. */
const Info = ({ no, children }: { no: string; children: ReactNode }) => <li className="eg-row eg-row--info"><span className="eg-row__no"><span className="visually-hidden">Row </span>{no}</span><span className="eg-row__name">{children}</span></li>;
/** (short words of stitches stay as they are written everywhere: "dc row") */
export const cap = (s: string) => (/^[^aeiou\s]+(?=[\s-]|$)/.test(s) ? s : s.charAt(0).toUpperCase() + s.slice(1));
const offOf = (rows: readonly EdgingRow[]) => rows.find((r) => r.class !== 'flat');
/** What a row does, without "Row 3 —" before it: the line says that. */
const explained = (r?: EdgingRow) => (r ? cap(r.explain.replace(/^Rows? [\d-]+ — /, '')) : undefined);

function Rows({ spec, result, chosen, build, open, onOpen, copy, drawn }: Pick<EdgingControlsProps, 'result' | 'chosen' | 'build' | 'open' | 'onOpen' | 'copy'> & { spec: EdgingSpec; drawn: boolean }) {
  // (for a moment after a change the rows are still those of the design before)
  const at = rowsByLayer(result), body = spec.body, setBody = (b: Layer[]) => build({ body: b }), swap = (i: number, j: number) => { const b = body.slice(); [b[i], b[j]] = [b[j], b[i]]; setBody(b); onOpen(j); };
  const toggle = (k: OpenRow) => onOpen(open === k ? null : k), mirrored = spec.kind === 'insertion' && spec.mirror !== false && body.length > 1, again = at.body.flatMap((l) => l.again).sort((a, b) => a.number - b.number);
  const added = (rows: readonly EdgingRow[]) => rows.map((r) => <Info key={r.number} no={`${r.number}`}>{cap(copy(r.summary))} <span className="eg-row__why">added: the next row needs stitches to stand on</span></Info>);
  const head = HEADINGS.find((h) => h.id === spec.heading)!, off = result.rows.filter((r) => r.class !== 'flat');
  return (<>
    <p className="ds-small">From the side you sew on, outwards. Tap a row to change it.{drawn && ' Change one, and this variation becomes your own edging.'} {off.length ? 'A row that is marked does not keep the length of the strip.' : 'Every row keeps the length of the strip.'}</p>
    <ol className="eg-rows" aria-label="Rows, from the side you sew on">
      <Line no="1" name={cap(copy(at.heading?.summary ?? `${head.label} heading`))} side="sewn on" off={at.heading && offOf([at.heading])} open={open === 'heading'} onOpen={() => toggle('heading')}>
        <Choice label="Heading" value={spec.heading} options={HEADINGS.map((h) => ({ value: h.id, label: copy(h.label), title: copy(h.blurb) }))} onPick={(id) => build({ heading: id })} />
        <p className="ds-small">{copy(head.blurb)}</p>
      </Line>
      {body.map((l, i) => {
        const mine = at.body[i], row = mine?.rows[0], fits = row && row.layer === l.kind;
        return [
          ...(mine ? added(mine.added) : []),
          <Line key={`b${i}`} no={numbers(mine?.rows ?? [])} name={fits ? cap(copy(row.summary)) : LAYERS[l.kind].label} off={offOf(mine?.rows ?? [])} open={open === i} onOpen={() => toggle(i)}>
            <label className="ui-field"><span className="ui-field__label"><span>Kind of row</span></span>
              <select className="ui-select" value={l.kind} onChange={(e) => setBody(body.map((x, j) => (j === i ? { kind: e.target.value as LayerKind } : x)))}>{BODY_ORDER.map((k) => <option key={k} value={k}>{LAYERS[k].label}</option>)}</select></label>
            <LayerParamsEditor layer={l} chosen={chosen[i]} copy={copy} onChange={(p) => setBody(body.map((x, j) => (j === i ? { ...x, params: p } : x)))} />
            <p className="ds-small">{copy(LAYERS[l.kind].blurb)}</p>
            {fits && <p className="ds-small">{copy(explained(row)!)}</p>}
            <div className="eg-btns">
              <Button size="sm" className="eg-up" icon="chevron-down" disabled={i === 0} onClick={() => swap(i, i - 1)}>Towards Row 1</Button>
              <Button size="sm" icon="chevron-down" disabled={i === body.length - 1} onClick={() => swap(i, i + 1)}>Outwards</Button>
              <Button size="sm" icon="trash" onClick={() => { setBody(body.filter((_, j) => j !== i)); onOpen(null); }}>Remove</Button>
            </div>
          </Line>,
        ];
      })}
      {mirrored && again.length > 0 && <Info no={numbers(again)}>The same rows again, in reverse</Info>}
      {spec.kind === 'edging' ? <>
        {added(at.last.added)}
        <Line no={numbers(at.last.rows)} name={!spec.edge ? 'No finishing row yet' : at.last.rows[0]?.layer === spec.edge.kind ? cap(copy(at.last.rows[at.last.rows.length - 1].summary)) : LAYERS[spec.edge.kind].label} side="finish" off={offOf(at.last.rows)} open={open === 'edge'} onOpen={() => toggle('edge')}>
          <Choice label="Finishing row" value={spec.edge?.kind} options={EDGE_ORDER.map((k) => ({ value: k, label: LAYERS[k].label }))} onPick={(kind) => build({ edge: { kind: kind as LayerKind } })} />
          {spec.edge && <>
            <LayerParamsEditor layer={spec.edge} chosen={chosen[body.length]} copy={copy} onChange={(p) => build({ edge: { ...spec.edge!, params: p } })} />
            <p className="ds-small">{copy(LAYERS[spec.edge.kind].blurb)}</p>
            {at.last.rows[0]?.layer === spec.edge.kind && <p className="ds-small">{copy(explained(at.last.rows[at.last.rows.length - 1])!)}</p>}
          </>}
        </Line>
      </> : at.last.rows.length > 0 && <>{added(at.last.added)}<Info no={numbers(at.last.rows)}>{cap(copy(at.last.rows[0].summary))} <span className="eg-row__why">to end as it began</span></Info></>}
    </ol>
    {body.length < 6 && (
      <select className="ui-select eg-add" aria-label="Add a body row" value="" onChange={(e) => { if (e.target.value) { setBody([...body, { kind: e.target.value as LayerKind }]); onOpen(body.length); } }}>
        <option value="">+ Add a row…</option>
        {BODY_ORDER.map((k) => <option key={k} value={k}>{LAYERS[k].label}</option>)}
      </select>
    )}
    {spec.kind === 'insertion' && body.length > 1 && <Toggle label="Work the rows again in reverse, so that both sides are alike" checked={spec.mirror !== false} onChange={(on) => build({ mirror: on ? undefined : false })} />}
  </>);
}

export interface EdgingControlsProps {
  state: EdgingUiState;
  /** what is shown */ result: EdgingResult; title: string;
  /** what the solver took for each layer, for the "auto" choices */ chosen: readonly LayerParams[];
  /** another design: no longer the premade one, nor the variation */ build: (p: Partial<EdgingSpec>) => void;
  /** the same design, longer or with another name */ setSpec: (p: Partial<EdgingSpec>) => void;
  onYarn: (id: string) => void; onSeed: (n: number) => void;
  open: OpenRow; onOpen: (r: OpenRow) => void;
  copy: Copy;
}
export function EdgingControls({ state, result, title, chosen, build, setSpec, onYarn, onSeed, open, onOpen, copy }: EdgingControlsProps) {
  const { spec } = state, random = state.mode === 'random', insertion = spec.kind === 'insertion', across = spec.crosswise, yarn = paramsFile.sets.find((p) => p.id === state.paramsId)?.label.split(',')[0];
  return (
    <Folds>
      <Fold title="Length" now={lengthNow(spec, result)} open><LengthControls spec={spec} result={result} setLength={(length) => setSpec({ length })} /></Fold>
      {across
        ? <Fold title={insertion ? 'Band' : 'Band and shapes'} now={copy(CROSS_BANDS.find((b) => b.id === across.band)!.label)} open><CrosswiseEditor c={across} insertion={insertion} copy={copy} onChange={(crosswise) => build({ crosswise })} /></Fold>
        : <Fold title="Rows" now={`${result.stats.rows}`} open><Rows spec={spec} result={result} chosen={chosen} build={build} open={open} onOpen={onOpen} copy={copy} drawn={random} /></Fold>}
      <Fold title="Worked" now={across ? 'across, in short rows' : 'along the edge, in long rows'}>
        <SegmentedControl<'length' | 'cross'> label="Worked" value={across ? 'cross' : 'length'} onChange={(d) => { onOpen(null); build({ crosswise: d === 'cross' ? { ...DEFAULT_CROSSWISE } : undefined }); }}
          options={[{ value: 'length', label: 'Lengthwise' }, { value: 'cross', label: 'Crosswise' }]} />
        <p className="ds-small">{across ? 'Short rows across the strip: it grows until it is long enough. Lengthwise has a few long rows, as long as the whole edge.' : 'A few long rows, as long as the whole edge. Crosswise has short rows across the strip: it grows until it is long enough.'}</p>
        <p className="ds-small">{!insertion ? 'An edging has one straight side to sew on and one decorated free side.' : across ? 'An insertion is straight on both sides, to set between two pieces of fabric; worked across, both sides are row ends.' : 'An insertion is straight on both sides, to set between two pieces of fabric; the body rows are worked again in reverse.'}</p>
      </Fold>
      <Fold title="Yarn and hook" now={yarn}>
        <label className="ui-field"><span className="ui-field__label"><span>Yarn and hook</span></span>
          <select className="ui-select" value={state.paramsId} onChange={(e) => onYarn(e.target.value)}>{paramsFile.sets.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}</select>
          <span className="ui-field__hint">Another yarn changes the size. How much it takes is under “Pattern”.</span></label>
      </Fold>
      <Fold title="Name" now={title}>
        <label className="ui-field"><span className="ui-field__label"><span>Name of the {insertion ? 'insertion' : 'edging'}</span></span><Input value={spec.title ?? ''} placeholder={title} onChange={(e) => setSpec({ title: e.target.value })} /></label>
      </Fold>
      <Fold title="Surprise me" now={random ? `variation ${state.seed}` : 'a new one at every press'}>
        <p className="ds-small">It draws an edging or an insertion of two to five kinds of row, and its length, so that every row divides evenly and lies flat. Your yarn is kept, and Undo goes back to the one before.</p>
        {random && <>
          <label className="ui-field"><span className="ui-field__label"><span>Number of this variation</span></span>
            <Input inputMode="numeric" value={String(state.seed)} onChange={(e) => { const v = parseInt(e.target.value.replace(/\D/g, ''), 10); onSeed(Number.isFinite(v) ? v : 0); }} /></label>
          <SeedNote seed={state.seed} />
        </>}
      </Fold>
    </Folds>
  );
}
