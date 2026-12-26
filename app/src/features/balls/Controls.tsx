/** The choices of the lace ball page: how it is made, the idea, size, thread and balloon. Everything offered is read from the ideas' data. */
import type { ReactNode } from 'react';
import { Fold, Folds } from '@/app/DesignerShell';
import { ballThreads, CONSTRUCTIONS, formsOf, ideasOf, leastOf, mostOf, ordersOf, PICOTS, SIZES, SIZE_STEP, withChoice, type BallDesign, type Idea } from '@/core/ball';
import { Picks } from '@/features/hats/parts';
import { Button, SegmentedControl, Select, Slider, Toggle } from '@/ui';
import { change, cleanName, type BallsState } from './state';
import { WayPicks } from './Ways';
import { takes, THREADS, type ThreadChoice } from './threads';
import { across, BALLOONS, contrast, ideaWord, secondFor, THREAD_COLORS, WAY_WORDS } from './words';

export interface ControlsProps {
  state: BallsState;
  /** `key`: changes under one key that follow one another quickly are undone together. */
  commit: (next: BallsState, key?: string) => void;
  /** This choice cannot be made in this size (found out while the page is idle). */
  barred: (d: BallDesign) => boolean;
}
const NOT_HERE = 'Not in this size.';

/** The groups, the shortest first; each shows its present answer when it is closed. */
export function Controls({ onTitle, surprise, ...p }: ControlsProps & { onTitle: (t: string) => void; /** what "Surprise me" keeps, as its own group */ surprise?: ReactNode }) {
  const { state } = p, d = state.design, spiral = d.construction === 'spiral';
  return (
    <Folds>
      <Fold title="Size" now={across(d.diameterCm, state.units)} open><Size {...p} /></Fold>
      <Fold title="Lace" now={`${ideaWord(d.idea)}, ${d.order} ${spiral ? 'loops in a turn' : 'times round'}`}><Look {...p} /></Fold>
      <Fold title="How it is made" now={WAY_WORDS[d.construction].label}><Way {...p} /></Fold>
      <Fold title="Thread and hook" now={ballThreads().find((t) => t.id === d.threadId)?.label}><Thread {...p} /></Fold>
      <Fold title="Colours" now={colours(state)}>{THREADS.filter((t) => takes(t, d.idea)).map((t) => <ThreadColor key={t.key} state={state} commit={p.commit} thread={t} />)}<BalloonColor {...p} /></Fold>
      <Fold title="Name" now={d.title}><label className="ui-field"><span className="ui-field__label">Name of the ball</span><input className="ui-input" value={d.title} onChange={(e) => onTitle(e.target.value)} /></label></Fold>
      {surprise}
    </Folds>
  );
}
/** "White, on a red balloon" */
function colours({ design: d, balloon }: BallsState): string {
  const on = BALLOONS.find((b) => b.hex === balloon)?.name.toLowerCase();
  return `${THREADS.flatMap((t) => (takes(t, d.idea) && d[t.key] ? [d[t.key]!.name] : [])).join(' and ')}${on ? `, ${on} balloon` : ''}`;
}

const Way = ({ state, commit }: ControlsProps) => <WayPicks value={state.design.construction} onChange={(construction) => commit(change(state, { construction }))} />;

function Look({ state, commit, barred }: ControlsProps) {
  const d = state.design, forms = formsOf(d.idea), orders = ordersOf(d.idea, d.construction), spiral = d.construction === 'spiral', elsewhere = CONSTRUCTIONS.filter((c) => c !== d.construction);
  const why = (patch: Partial<BallDesign>, mine: boolean) => (!mine && barred(withChoice(d, patch)) ? NOT_HERE : null);
  const more = new Set(elsewhere.flatMap((c) => ideasOf(c)).filter((i) => !ideasOf(d.construction).includes(i))).size;
  return (
    <>
      <div className="ui-field"><span className="ui-field__label">Idea</span>
        <Picks<Idea> label="Idea" className="lb-chips" value={d.idea} onChange={(idea) => commit(change(state, { idea }))} options={ideasOf(d.construction).map((value) => ({ value, label: ideaWord(value), name: ideaWord(value), className: 'lb-chip', why: why({ idea: value }, value === d.idea) }))} />
        {more > 0 && <span className="ui-field__hint">{more} more {more === 1 ? 'idea is' : 'ideas are'} made another way: change “How it is made” to see {more === 1 ? 'it' : 'them'}.</span>}</div>
      {forms.length > 1 && <div className="ui-field"><span className="ui-field__label">Variant</span>
        <Picks<string> label="Variant" className="lb-chips" value={String(d.form ?? 0)} onChange={(v) => commit(change(state, { form: Number(v) }))} options={forms.map((label, k) => ({ value: String(k), label, name: label, className: 'lb-chip', why: why({ form: k }, k === (d.form ?? 0)) }))} /></div>}
      <div className="ui-field"><span className="ui-field__label">{spiral ? 'Loops in a turn' : 'Repeats round the ball'}</span>
        <Picks<string> label={spiral ? 'Loops in a turn' : 'Repeats round the ball'} className="lb-chips" value={String(d.order)} onChange={(v) => commit(change(state, { order: Number(v) }))} options={orders.map((n) => ({ value: String(n), label: n, name: String(n), className: 'lb-chip lb-chip--n', why: why({ order: n }, n === d.order) }))} />
        <span className="ui-field__hint">{spiral ? 'More loops make a finer net.' : 'Fewer repeats are larger and easier to see; more make the pattern finer.'}</span></div>
      {PICOTS.includes(d.idea) && <Toggle label="Little picots in the net" checked={!!d.picots} onChange={(on) => commit(change(state, { picots: on }))} />}
    </>
  );
}

function Size({ state, commit }: ControlsProps) {
  const d = state.design, least = leastOf(d.idea, d.threadId), most = mostOf(d.idea, d.threadId), any = leastOf('star', d.threadId);
  return (
    <>
      <Slider label="Across" min={least} max={most} step={SIZE_STEP} value={d.diameterCm} aria-valuetext={across(d.diameterCm, state.units)} onChange={(diameterCm) => commit(change(state, { diameterCm }), 'size')} format={(v) => across(v, state.units)}
        hint={least > any ? `${ideaWord(d.idea)}: at least ${across(least, state.units)}, or there is no room for them.` : most < SIZES.most ? `${ideaWord(d.idea)}: up to ${across(most, state.units)}.` : least > SIZES.least ? `With this thread a ball needs at least ${across(least, state.units)}.` : 'A Christmas tree ball is usually 6 to 10 cm (2.4 to 4 in).'} />
      <div className="ui-field"><span className="ui-field__label">Units</span>
        <SegmentedControl className="ht-left" label="Units" value={state.units} onChange={(units) => commit({ ...state, units })} options={[{ value: 'cm', label: 'cm' }, { value: 'in', label: 'inches' }]} /></div>
    </>
  );
}

function Thread({ state, commit }: ControlsProps) {
  const d = state.design, threads = ballThreads();
  return <Select label="Thread and hook" value={d.threadId} onChange={(e) => commit(change(state, { threadId: e.target.value }))}>{threads.map((t) => <option key={t.id} value={t.id}>{t.label}</option>)}</Select>;
}

/** The colour of one thread; a second one can be added and taken away. */
function ThreadColor({ state, commit, thread: { key, label, ideas } }: Pick<ControlsProps, 'state' | 'commit'> & { thread: ThreadChoice }) {
  const d = state.design, c = d[key], set = (x: BallDesign['color'] | undefined, k?: string) => commit(change(state, { [key]: x }), k);
  if (!c) return <Button size="sm" icon="plus" className="ht-left" onClick={() => set(secondFor(d.color.hex))}>Add a {label.toLowerCase()}</Button>;
  const own = !THREAD_COLORS.some((x) => x.hex === c.hex), ink = (hex: string) => (contrast(hex, '#ffffff') > 3 ? '#ffffff' : '#1a1410');
  return (
    <div className="ui-field"><span className="ui-field__label"><span>{label}</span><span className="ht-colname">{c.name}</span></span>
      <Picks<string> label={label} className="ht-swatches" value={own ? 'own' : c.hex} onChange={(hex) => { const x = THREAD_COLORS.find((q) => q.hex === hex); if (x) set(x); }}
        options={[...THREAD_COLORS.map((x) => ({ value: x.hex, label: <span aria-hidden="true">{x.hex === c.hex ? '✓' : ''}</span>, name: x.name, className: 'ht-swatch', style: { background: x.hex, color: ink(x.hex) } })), ...(own ? [{ value: 'own', label: <span aria-hidden="true">✓</span>, name: `${c.name}, your own`, className: 'ht-swatch', style: { background: c.hex, color: ink(c.hex) } }] : [])]} />
      <div className="lb-own">
        <input type="color" aria-label={`${label}: another`} value={c.hex} onChange={(e) => set({ name: own ? c.name : 'My colour', hex: e.target.value }, `c-${key}`)} />
        <input className="ui-input" aria-label={`Name of the ${label.toLowerCase()}`} value={c.name} onChange={(e) => set({ ...c, name: cleanName(e.target.value) }, `n-${key}`)} />
      </div>
      {ideas && <Button size="sm" variant="ghost" className="ht-left" onClick={() => set(undefined)}>One colour only</Button>}
    </div>
  );
}

function BalloonColor({ state, commit }: ControlsProps) {
  return (
      <div className="ui-field"><span className="ui-field__label"><span>Balloon in the picture</span><span className="ht-colname">{BALLOONS.find((b) => b.hex === state.balloon)?.name}</span></span>
        <Picks<string> label="Colour of the balloon" className="ht-swatches" value={state.balloon} onChange={(balloon) => commit({ ...state, balloon })}
          options={BALLOONS.map((b) => ({ value: b.hex, label: <span aria-hidden="true">{b.hex === state.balloon ? '✓' : ''}</span>, name: b.name, className: 'ht-swatch', style: { background: b.hex, color: contrast(b.hex, '#ffffff') > 3 ? '#ffffff' : '#1a1410' } }))} />
        <span className="ui-field__hint">For the picture only. The balloon is taken out when the lace is dry.</span></div>
  );
}
