/** The choices of the page, in a crocheter's words: size, filling and border, yarn, colours. Everything offered is read from the core's data. */
import { useState, type ReactNode } from 'react';
import { Fold, Folds } from '@/app/DesignerShell';
import { BORDERS, FORMS, IDEAS, MOST_COLORS, SHAPES, SIZES, YARNS, type Border, type Idea, type ShawlColor, type Size, type YarnId } from '@/core/shawl';
import { contrast } from '@/features/balls/words';
import { Picks } from '@/features/hats/parts';
import { Button, SegmentedControl, Slider } from '@/ui';
import { change, type ShawlsState, type Units } from './state';
import { another, BORDER_WORDS, both, colorRoles, COLORS, IDEA_BLURB, ideaWord, SHAPE_WORDS, SIZE_WORDS, sizeSpan, variants, yarnLine, YARN_WORDS } from './words';

export interface ControlsProps {
  state: ShawlsState; units: Units;
  /** `key`: changes under one key that follow one another quickly are undone together. */
  commit: (next: ShawlsState, key?: string) => void;
  onUnits: (u: Units) => void;
  /** The widths it can be made in, cm; empty while they are worked out. */
  steps: readonly number[];
  /** The width of the shawl on the page, cm, while it is the one asked for. */
  width?: number;
}
/** The groups; each shows its present answer when it is closed. */
export function Controls({ onTitle, surprise, ...p }: ControlsProps & { onTitle: (t: string) => void; /** what "Surprise me" keeps, as its own group */ surprise?: ReactNode }) {
  const { state, units, width } = p, d = state.design, colors = d.colors.slice(0, MOST_COLORS[d.idea]), form = variants(d)[d.form]?.toLowerCase();
  return (
    <Folds>
      <Fold title="Size" now={`${both(width ?? d.cm ?? sizeSpan(d.shape, d.size), units)} wide`} open><SizeOf {...p} /></Fold>
      <Fold title="Lace and border" now={`${ideaWord(d.idea)}${form && form !== ideaWord(d.idea).toLowerCase() ? `, ${form}` : ''}; ${BORDER_WORDS[d.border].toLowerCase()}`}><Look {...p} /></Fold>
      <Fold title="Yarn and hook" now={yarnLine(d.yarn)}><Yarn {...p} /></Fold>
      <Fold title={colors.length > 1 ? 'Colours' : 'Colour'} now={colors.map((c) => c.name).join(', ')}><Colors {...p} /></Fold>
      <Fold title="Name" now={d.title}><label className="ui-field"><span className="ui-field__label">Name of the shawl</span><input className="ui-input" value={d.title} onChange={(e) => onTitle(e.target.value)} /></label></Fold>
      {surprise}
    </Folds>
  );
}

export const nearest = (steps: readonly number[], cm: number): number => steps.reduce((b, x, k) => (Math.abs(x - cm) < Math.abs(steps[b] - cm) ? k : b), 0);
function SizeOf({ state, units, commit, onUnits, steps, width }: ControlsProps) {
  const d = state.design, asked = d.cm ?? sizeSpan(d.shape, d.size), at = steps.length ? nearest(steps, d.cm ?? width ?? asked) : 0, bent = d.shape === 'crescent';
  // (the width there is, once it is known: the trial on the board may find it a little wider or narrower than the step says)
  const shows = (k: number) => both((k === at ? width : undefined) ?? steps[k] ?? asked, units);
  return (
    <>
      <div className="ui-field"><span className="ui-field__label">From tip to tip, pinned out</span>
        <Picks<Size | ''> label="Size" className="sh-sizes" value={d.cm === undefined ? d.size : ''} onChange={(size) => { if (size) commit(change(state, { size })); }}
          options={SIZES.map((value) => ({ value, name: `${SIZE_WORDS[value]}, about ${both(sizeSpan(d.shape, value), units)}`, className: 'sh-size', label: <><strong>{SIZE_WORDS[value]}</strong><span>about {both(sizeSpan(d.shape, value), units)}</span></> }))} /></div>
      {/* (there from the start, grey until the widths are known, so that nothing below it moves) */}
      <Slider label="Or another width" disabled={steps.length < 2} min={0} max={Math.max(1, steps.length - 1)} step={1} value={at} aria-valuetext={shows(at)} onChange={(k) => commit(change(state, { cm: steps[k] }), 'cm')} format={shows}
        hint={bent ? 'A crescent comes out within a few centimetres of this: its rows have to end with a whole border.' : 'One step is as many rows as it takes until border and pattern come out whole again.'} />
      <p className="ht-note"><strong>An estimate:</strong> make a swatch of the first rows, pin it out and measure. If yours is larger, stop a few rows earlier.</p>
      <div className="ui-field"><span className="ui-field__label">Units</span>
        <SegmentedControl className="ht-left" label="Units" value={units} onChange={onUnits} options={[{ value: 'cm', label: 'cm' }, { value: 'in', label: 'inches' }]} /></div>
    </>
  );
}

const only = (i: Idea): string => { const s = SHAPES.filter((x) => FORMS[i][x]); return `Only as a ${s.map((x) => SHAPE_WORDS[x].label.toLowerCase()).join(' or a ')}.`; };
function Look({ state, commit }: ControlsProps) {
  const d = state.design, forms = variants(d);
  return (
    <>
      <div className="ui-field"><span className="ui-field__label">Filling</span>
        <Picks<Idea> label="Filling" className="lb-chips" value={d.idea} onChange={(idea) => commit(change(state, { idea, form: 0 }))} options={IDEAS.map((value) => ({ value, label: ideaWord(value), name: ideaWord(value), className: 'lb-chip', why: FORMS[value][d.shape] ? null : only(value) }))} />
        <span className="ui-field__hint">{IDEA_BLURB[d.idea]}.</span></div>
      {forms.length > 1 && <div className="ui-field"><span className="ui-field__label">Variant</span>
        <Picks<string> label="Variant" className="lb-chips" value={String(d.form)} onChange={(v) => commit(change(state, { form: Number(v) }))} options={forms.map((label, k) => ({ value: String(k), label, name: label, className: 'lb-chip' }))} /></div>}
      <div className="ui-field"><span className="ui-field__label">Border</span>
        <Picks<Border> label="Border" className="lb-chips" value={d.border} onChange={(border) => commit(change(state, { border }))} options={BORDERS.map((value) => ({ value, label: BORDER_WORDS[value], name: BORDER_WORDS[value], className: 'lb-chip' }))} />
        <span className="ui-field__hint">Each point, fan or loop gets a pin when the shawl is blocked.</span></div>
    </>
  );
}

function Yarn({ state, commit }: ControlsProps) {
  const d = state.design;
  return (
    <>
      <Picks<YarnId> label="Yarn and hook" className="sh-yarns" value={d.yarn} onChange={(yarn) => commit(change(state, { yarn }))}
        options={YARNS.map(({ id }) => ({ value: id, name: `${YARN_WORDS[id].label}, ${YARN_WORDS[id].hook}`, className: 'sh-size', label: <><strong>{YARN_WORDS[id].label}</strong><span>{YARN_WORDS[id].hook}</span></> }))} />
      <p className="ui-field__hint sh-hint">{YARN_WORDS[d.yarn].hint}. The hook is large for the yarn: that is what makes it lace.</p>
    </>
  );
}

function Colors({ state, commit }: ControlsProps) {
  const d = state.design, most = MOST_COLORS[d.idea], colors = d.colors.slice(0, most), roles = colorRoles({ idea: d.idea, colors }), set = (next: ShawlColor[], key?: string) => commit(change(state, { colors: next }), key);
  return (
    <>
      {colors.map((c, k) => <OneColor key={k} label={roles[k]} value={c} last={k === colors.length - 1 && k > 0} onChange={(x, key) => set(colors.map((o, i) => (i === k ? x : o)), key && `${key}-${k}`)} onRemove={() => set(colors.slice(0, k))} />)}
      <div className="ht-btns">
        {colors.length < most && <Button size="sm" icon="plus" onClick={() => set([...colors, another(colors)])}>{most > 2 || d.idea === 'bands' ? (colors.length > 1 ? 'A third colour' : 'Stripes in two colours') : 'Another colour for the border'}</Button>}
        {colors.length > 1 && <Button size="sm" onClick={() => set([...colors.slice(1), colors[0]])}>{colors.length > 2 ? 'Move them round' : 'Swap them'}</Button>}
      </div>
    </>
  );
}
function OneColor({ label, value: c, last, onChange, onRemove }: { label: string; value: ShawlColor; last: boolean; onChange: (c: ShawlColor, key?: string) => void; onRemove: () => void }) {
  const known = COLORS.find((x) => x.hex === c.hex), [open, setOpen] = useState(false), ink = (hex: string) => (contrast(hex, '#ffffff') > 3 ? '#ffffff' : '#1a1410');
  return (
    <div className="ui-field"><span className="ui-field__label"><span>{label}</span><span className="ht-colname">{c.name}</span></span>
      <Picks<string> label={label} className="ht-swatches sh-swatches" value={known ? c.hex : 'own'} onChange={(hex) => { const x = COLORS.find((q) => q.hex === hex); if (x) onChange(x); }}
        options={[...COLORS.map((x) => ({ value: x.hex, label: <span aria-hidden="true">{x.hex === c.hex ? '✓' : ''}</span>, name: x.name, className: 'ht-swatch', style: { background: x.hex, color: ink(x.hex) } })), ...(known ? [] : [{ value: 'own', label: <span aria-hidden="true">✓</span>, name: `${c.name}, chosen now`, className: 'ht-swatch', style: { background: c.hex, color: ink(c.hex) } }])]} />
      <div className="ht-btns">
        <button type="button" className="lb-more" aria-expanded={open} onClick={() => setOpen(!open)}>Your own colour</button>
        {last && <Button size="sm" variant="ghost" onClick={onRemove}>Without it</Button>}
      </div>
      {open && <div className="lb-own">
        <input type="color" aria-label={`${label}: your own`} value={c.hex} onChange={(e) => onChange({ name: known ? 'My colour' : c.name, hex: e.target.value }, 'c')} />
        <input className="ui-input" aria-label={`Name of the colour: ${label.toLowerCase()}`} value={c.name} onChange={(e) => onChange({ ...c, name: e.target.value.replace(/[^\p{L}\p{N} '’-]/gu, '').replace(/\s+/g, ' ').slice(0, 24) }, 'n')} />
      </div>}
    </div>
  );
}
