/** The choices of the page: the size the way a maker has it, the idea, edge, repeats, thread, and the form's colour in the picture. Everything offered is read from the core's data. */
import type { ReactNode } from 'react';
import { Fold, Folds } from '@/app/DesignerShell';
import type { BallColor } from '@/core/ball/types';
import { edgesFor, formThreads, ideasFor, leastIn, MEASURES, ordersFor, takesSecond, VARIANTS, withForm, type Edge, type FormDesign, type FormIdea } from '@/core/form';
import { contrast, secondFor, THREAD_COLORS } from '@/features/balls/words';
import { Picks } from '@/features/hats/parts';
import { Button, SegmentedControl, Select, Slider, Toggle } from '@/ui';
import { change, type ShapeState, type Units } from './state';
import { both, EDGE_WORDS, ideaWord, long, PAINTS, THING } from './words';

export interface ControlsProps {
  state: ShapeState; units: Units;
  /** `key`: changes under one key that follow one another quickly are undone together. */
  commit: (next: ShapeState, key?: string) => void;
  onUnits: (u: Units) => void;
  /** This choice cannot be made in this size (found out while the page is idle). */
  barred: (d: FormDesign) => boolean;
}
const NOT_HERE = 'Not in this size.';

/** The groups, the shortest first; each shows its present answer when it is closed. */
export function Controls({ onTitle, bare, onBare, surprise, ...p }: ControlsProps & { onTitle: (t: string) => void; /** the lace is shown without its form */ bare: boolean; onBare: (on: boolean) => void; surprise?: ReactNode }) {
  const { state, units } = p, d = state.design, jar = d.shape === 'lantern';
  return (
    <Folds>
      <Fold title="Size" now={MEASURES[d.shape].map((m) => long(d.size[m.key]!, units)).join(' × ')} open><Size {...p} /></Fold>
      <Fold title="Lace" now={`${ideaWord(d.idea)}, ${d.order} times round`}><Look {...p} /></Fold>
      {edgesFor(d).length > 1 && <Fold title="Edge" now={EDGE_WORDS[d.edge]}><Edging {...p} /></Fold>}
      <Fold title="Thread and hook" now={formThreads().find((t) => t.id === d.threadId)?.label}><Thread {...p} /></Fold>
      <Fold title="Colours" now={colours(state)}>
        <ThreadColor state={state} commit={p.commit} which="color" label="Thread colour" />
        {(takesSecond(d) || d.idea === 'web') && <ThreadColor state={state} commit={p.commit} which="second" label={d.shape === 'angel' ? 'Colour of the halo' : 'Second colour'} />}
        <Paint {...p} /><Toggle label={jar ? 'Show the jar in the picture' : 'Show the form in the picture'} checked={!bare} onChange={(on) => onBare(!on)} />
      </Fold>
      <Fold title="Name" now={d.title}><label className="ui-field"><span className="ui-field__label">Name of the {THING[d.shape]}</span><input className="ui-input" value={d.title} onChange={(e) => onTitle(e.target.value)} /></label></Fold>
      {surprise}
    </Folds>
  );
}
/** "White, dark green form" */
function colours({ design: d, paint }: ShapeState): string {
  const on = PAINTS.find((b) => b.hex === paint)?.name.toLowerCase();
  return `${[d.color.name, ...(takesSecond(d) && d.second ? [d.second.name] : [])].join(' and ')}${on ? `, ${on} ${d.shape === 'lantern' ? 'jar' : 'form'}` : ''}`;
}

/** What follows from the measures asked for. */
function follows(d: FormDesign, units: Units): string | null {
  const z = d.size, l = (v: number) => long(v, units);
  switch (d.shape) {
    case 'bell': return `The bell round it: ${l(z.high!)} high and ${l(z.wide!)} wide, without its edge.`;
    case 'egg': return `${l(z.wide!)} across.`;
    case 'angel': return `The skirt is ${l(z.wide!)} wide at its foot, the ball in the head ${l(z.ball!)} across.`;
    default: return null;
  }
}
function Size({ state, units, commit, onUnits }: ControlsProps) {
  const d = state.design, more = follows(d, units);
  return (
    <>
      {MEASURES[d.shape].map((m) => (
        <Slider key={m.key} label={m.label} min={leastIn(m, d.threadId)} max={m.most} step={m.step} value={Math.round(d.size[m.key]!)} aria-valuetext={both(d.size[m.key]!, units)} onChange={(v) => commit(change(state, { size: { ...d.size, [m.key]: v } }), `size-${m.key}`)} format={(v) => both(v, units)} hint={m.hint} />
      ))}
      {more && <p className="ui-field__hint or-follows">{more}</p>}
      <div className="ui-field"><span className="ui-field__label">Units</span>
        <SegmentedControl className="ht-left" label="Units" value={units} onChange={onUnits} options={[{ value: 'cm', label: 'cm' }, { value: 'in', label: 'inches' }]} /></div>
    </>
  );
}

function Look({ state, commit, barred }: ControlsProps) {
  const d = state.design, forms = VARIANTS[d.idea] ?? [], orders = ordersFor(d.shape, d.idea, d), why = (patch: Partial<FormDesign>, mine: boolean) => (!mine && barred(withForm(d, patch)) ? NOT_HERE : null);
  return (
    <>
      <div className="ui-field"><span className="ui-field__label">Idea</span>
        <Picks<FormIdea> label="Idea" className="lb-chips" value={d.idea} onChange={(idea) => commit(change(state, { idea }))} options={ideasFor(d.shape).map((value) => ({ value, label: ideaWord(value), name: ideaWord(value), className: 'lb-chip', why: why({ idea: value }, value === d.idea) }))} /></div>
      {forms.length > 1 && <div className="ui-field"><span className="ui-field__label">Variant</span>
        <Picks<string> label="Variant" className="lb-chips" value={String(d.form ?? 0)} onChange={(v) => commit(change(state, { form: Number(v) }))} options={forms.map((label, k) => ({ value: String(k), label, name: label, className: 'lb-chip', why: why({ form: k }, k === (d.form ?? 0)) }))} /></div>}
      {orders.length > 1 && <div className="ui-field"><span className="ui-field__label">Repeats round the {d.shape === 'lantern' ? 'jar' : THING[d.shape]}</span>
        <Picks<string> label="Repeats" className="lb-chips" value={String(d.order)} onChange={(v) => commit(change(state, { order: Number(v) }))} options={orders.map((n) => ({ value: String(n), label: n, name: String(n), className: 'lb-chip lb-chip--n', why: why({ order: n }, n === d.order) }))} />
        <span className="ui-field__hint">Fewer repeats are larger and easier to see; more make the pattern finer.</span></div>}
    </>
  );
}

function Edging({ state, commit, barred }: ControlsProps) {
  const d = state.design, why = (edge: Edge) => (edge !== d.edge && barred(withForm(d, { edge })) ? NOT_HERE : null);
  return (
    <>
      <Picks<Edge> label="Edge" className="lb-chips" value={d.edge} onChange={(edge) => commit(change(state, { edge }))} options={edgesFor(d).map((value) => ({ value, label: EDGE_WORDS[value], name: EDGE_WORDS[value], className: 'lb-chip', why: why(value) }))} />
      {d.shape === 'bell' && d.edge !== 'plain' && d.edge !== 'fans' && <Toggle label="A wide lip" checked={!!d.flare} onChange={(on) => commit(change(state, { flare: on ? 1 : 0 }))} />}
    </>
  );
}

/** Colours to choose from besides one's own: those of the balls, and four for spring. */
export const COLORS: readonly BallColor[] = [...THREAD_COLORS, { name: 'Primrose', hex: '#ecd98a' }, { name: 'Blush', hex: '#e8b9b4' }, { name: 'Lilac', hex: '#c3b1d8' }, { name: 'Mint', hex: '#b5d3c0' }];
function Thread({ state, commit }: ControlsProps) {
  return <Select label="Thread and hook" value={state.design.threadId} onChange={(e) => commit(change(state, { threadId: e.target.value }))}>{formThreads().map((t) => <option key={t.id} value={t.id}>{t.label}</option>)}</Select>;
}
function ThreadColor({ state, commit, which, label }: Pick<ControlsProps, 'state' | 'commit'> & { which: 'color' | 'second'; label: string }) {
  const d = state.design, c = which === 'second' && !takesSecond(d) ? undefined : d[which], set = (x: BallColor | undefined, k?: string) => commit(change(state, { [which]: x }), k), low = `${label[0].toLowerCase()}${label.slice(1)}`;
  if (!c) return <Button size="sm" icon="plus" className="ht-left" onClick={() => set(d.shape === 'angel' ? THREAD_COLORS.find((x) => x.name === 'Old gold') : secondFor(d.color.hex))}>{d.shape === 'angel' ? 'Another colour for the halo' : `Add a ${low}`}</Button>;
  const own = !COLORS.some((x) => x.hex === c.hex), ink = (hex: string) => (contrast(hex, '#ffffff') > 3 ? '#ffffff' : '#1a1410');
  return (
    <div className="ui-field"><span className="ui-field__label"><span>{label}</span><span className="ht-colname">{c.name}</span></span>
      <Picks<string> label={label} className="ht-swatches" value={own ? 'own' : c.hex} onChange={(hex) => { const x = COLORS.find((q) => q.hex === hex); if (x) set(x); }}
        options={[...COLORS.map((x) => ({ value: x.hex, label: <span aria-hidden="true">{x.hex === c.hex ? '✓' : ''}</span>, name: x.name, className: 'ht-swatch', style: { background: x.hex, color: ink(x.hex) } })), ...(own ? [{ value: 'own', label: <span aria-hidden="true">✓</span>, name: `${c.name}, your own`, className: 'ht-swatch', style: { background: c.hex, color: ink(c.hex) } }] : [])]} />
      <div className="lb-own">
        <input type="color" aria-label={`${label}: another`} value={c.hex} onChange={(e) => set({ name: own ? c.name : 'My colour', hex: e.target.value }, `c-${which}`)} />
        <input className="ui-input" aria-label={`Name of the ${low}`} value={c.name} onChange={(e) => set({ ...c, name: e.target.value.replace(/[^\p{L}\p{N} '’-]/gu, '').replace(/\s+/g, ' ').slice(0, 24) }, `n-${which}`)} />
      </div>
      {which === 'second' && <Button size="sm" variant="ghost" className="ht-left" onClick={() => set(undefined)}>{d.shape === 'angel' ? 'The same as the angel' : 'One colour only'}</Button>}
    </div>
  );
}

function Paint({ state, commit }: ControlsProps) {
  const jar = state.design.shape === 'lantern';
  return (
      <div className="ui-field"><span className="ui-field__label"><span>{jar ? 'Jar' : 'Form'} in the picture</span><span className="ht-colname">{PAINTS.find((b) => b.hex === state.paint)?.name}</span></span>
        <Picks<string> label={jar ? 'Colour of the jar' : 'Colour of the form'} className="ht-swatches" value={state.paint} onChange={(paint) => commit({ ...state, paint })}
          options={PAINTS.map((b) => ({ value: b.hex, label: <span aria-hidden="true">{b.hex === state.paint ? '✓' : ''}</span>, name: b.name, className: 'ht-swatch', style: { background: b.hex, color: contrast(b.hex, '#ffffff') > 3 ? '#ffffff' : '#1a1410' } }))} />
        <span className="ui-field__hint">{jar ? 'For the picture only.' : 'For the picture only: the form is taken out when the lace is dry.'}</span></div>
  );
}
