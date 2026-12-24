/** The choices of the lace ball page: how it is made, the idea, size, thread and balloon. Everything offered is read from the ideas' data. */
import type { ReactNode } from 'react';
import { ballThreads, CONSTRUCTIONS, formsOf, ideasOf, leastOf, mostOf, ordersOf, PICOTS, SIZES, SIZE_STEP, withChoice, type BallDesign, type Construction, type Idea } from '@/core/ball';
import { Picks } from '@/features/hats/parts';
import { Button, SegmentedControl, Select, Slider, Toggle } from '@/ui';
import { change, cleanName, type BallsState } from './state';
import { THREADS, type ThreadChoice } from './threads';
import { across, BALLOONS, contrast, ideaWord, THREAD_COLORS, WAY_WORDS } from './words';

export interface ControlsProps {
  state: BallsState;
  /** `key`: changes under one key that follow one another quickly are undone together. */
  commit: (next: BallsState, key?: string) => void;
  /** This choice cannot be made in this size (found out while the page is idle). */
  barred: (d: BallDesign) => boolean;
}
const NOT_HERE = 'Not in this size.';

function Section({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return <section className="ui-card ht-card" aria-labelledby={`lb-${id}`}><h2 id={`lb-${id}`} className="ht-h2">{title}</h2>{children}</section>;
}

export function Controls(p: ControlsProps) { return <><Look {...p} /><Size {...p} /><Thread {...p} /><BalloonColor {...p} /></>; }

function Look({ state, commit, barred }: ControlsProps) {
  const d = state.design, forms = formsOf(d.idea), orders = ordersOf(d.idea, d.construction), spiral = d.construction === 'spiral', elsewhere = CONSTRUCTIONS.filter((c) => c !== d.construction);
  const why = (patch: Partial<BallDesign>, mine: boolean) => (!mine && barred(withChoice(d, patch)) ? NOT_HERE : null);
  const more = new Set(elsewhere.flatMap((c) => ideasOf(c)).filter((i) => !ideasOf(d.construction).includes(i))).size;
  return (
    <Section id="look" title="How it looks">
      <div className="ui-field"><span className="ui-field__label">Made as</span>
        <SegmentedControl<Construction> className="ht-seg" label="Made as" value={d.construction} onChange={(construction) => commit(change(state, { construction }))} options={CONSTRUCTIONS.map((value) => ({ value, label: WAY_WORDS[value].label, title: WAY_WORDS[value].blurb }))} />
        <span className="ui-field__hint">{WAY_WORDS[d.construction].blurb}</span></div>
      <div className="ui-field"><span className="ui-field__label">Idea</span>
        <Picks<Idea> label="Idea" className="lb-chips" value={d.idea} onChange={(idea) => commit(change(state, { idea }))} options={ideasOf(d.construction).map((value) => ({ value, label: ideaWord(value), name: ideaWord(value), className: 'lb-chip', why: why({ idea: value }, value === d.idea) }))} />
        {more > 0 && <span className="ui-field__hint">{more} more {more === 1 ? 'idea is' : 'ideas are'} made another way: change “Made as” to see {more === 1 ? 'it' : 'them'}.</span>}</div>
      {forms.length > 1 && <div className="ui-field"><span className="ui-field__label">Variant</span>
        <Picks<string> label="Variant" className="lb-chips" value={String(d.form ?? 0)} onChange={(v) => commit(change(state, { form: Number(v) }))} options={forms.map((label, k) => ({ value: String(k), label, name: label, className: 'lb-chip', why: why({ form: k }, k === (d.form ?? 0)) }))} /></div>}
      <div className="ui-field"><span className="ui-field__label">{spiral ? 'Loops in a turn' : 'Repeats round the ball'}</span>
        <Picks<string> label={spiral ? 'Loops in a turn' : 'Repeats round the ball'} className="lb-chips" value={String(d.order)} onChange={(v) => commit(change(state, { order: Number(v) }))} options={orders.map((n) => ({ value: String(n), label: n, name: String(n), className: 'lb-chip lb-chip--n', why: why({ order: n }, n === d.order) }))} />
        <span className="ui-field__hint">{spiral ? 'More loops make a finer net.' : 'Fewer repeats are larger and easier to see; more make the pattern finer.'}</span></div>
      {PICOTS.includes(d.idea) && <Toggle label="Little picots in the net" checked={!!d.picots} onChange={(on) => commit(change(state, { picots: on }))} />}
    </Section>
  );
}

function Size({ state, commit }: ControlsProps) {
  const d = state.design, least = leastOf(d.idea, d.threadId), most = mostOf(d.idea, d.threadId), any = leastOf('star', d.threadId);
  return (
    <Section id="size" title="Size">
      <Slider label="Across" min={least} max={most} step={SIZE_STEP} value={d.diameterCm} aria-valuetext={across(d.diameterCm, state.units)} onChange={(diameterCm) => commit(change(state, { diameterCm }), 'size')} format={(v) => across(v, state.units)}
        hint={least > any ? `${ideaWord(d.idea)}: at least ${across(least, state.units)}, or there is no room for them.` : most < SIZES.most ? `${ideaWord(d.idea)}: up to ${across(most, state.units)}.` : least > SIZES.least ? `With this thread a ball needs at least ${across(least, state.units)}.` : 'A Christmas tree ball is usually 6 to 10 cm (2.4 to 4 in).'} />
      <div className="ui-field"><span className="ui-field__label">Units</span>
        <SegmentedControl className="ht-left" label="Units" value={state.units} onChange={(units) => commit({ ...state, units })} options={[{ value: 'cm', label: 'cm' }, { value: 'in', label: 'inches' }]} /></div>
    </Section>
  );
}

function Thread({ state, commit }: ControlsProps) {
  const d = state.design, threads = ballThreads();
  return (
    <Section id="thread" title="Thread">
      {threads.length > 1 && <Select label="Thread and hook" value={d.threadId} onChange={(e) => commit(change(state, { threadId: e.target.value }))}>{threads.map((t) => <option key={t.id} value={t.id}>{t.label}</option>)}</Select>}
      {THREADS.filter((t) => !t.ideas || t.ideas.includes(d.idea)).map((t) => <ThreadColor key={t.key} state={state} commit={commit} thread={t} />)}
    </Section>
  );
}

/** The colour of one thread; a second one can be added and taken away. */
function ThreadColor({ state, commit, thread: { key, label, ideas } }: Pick<ControlsProps, 'state' | 'commit'> & { thread: ThreadChoice }) {
  const d = state.design, c = d[key], set = (x: BallDesign['color'] | undefined, k?: string) => commit(change(state, { [key]: x }), k);
  // (the one that stands out most from the colours there are)
  if (!c) return <Button size="sm" icon="plus" className="ht-left" onClick={() => set(THREAD_COLORS.reduce((a, b) => (contrast(b.hex, d.color.hex) > contrast(a.hex, d.color.hex) ? b : a)))}>Add: {label.toLowerCase()}</Button>;
  const own = !THREAD_COLORS.some((x) => x.hex === c.hex), ink = (hex: string) => (contrast(hex, '#ffffff') > 3 ? '#ffffff' : '#1a1410');
  return (
    <div className="ui-field"><span className="ui-field__label"><span>{label}</span><span className="ht-colname">{c.name}</span></span>
      <Picks<string> label={label} className="ht-swatches" value={own ? 'own' : c.hex} onChange={(hex) => { const x = THREAD_COLORS.find((q) => q.hex === hex); if (x) set(x); }}
        options={[...THREAD_COLORS.map((x) => ({ value: x.hex, label: <span aria-hidden="true">{x.hex === c.hex ? '✓' : ''}</span>, name: x.name, className: 'ht-swatch', style: { background: x.hex, color: ink(x.hex) } })), ...(own ? [{ value: 'own', label: <span aria-hidden="true">✓</span>, name: `${c.name}, your own`, className: 'ht-swatch', style: { background: c.hex, color: ink(c.hex) } }] : [])]} />
      <div className="lb-own">
        <input type="color" aria-label={`${label}: another`} value={c.hex} onChange={(e) => set({ name: own ? c.name : 'My colour', hex: e.target.value }, `c-${key}`)} />
        <input className="ui-input" aria-label={`Name of the ${label.toLowerCase()}`} value={c.name} onChange={(e) => set({ ...c, name: cleanName(e.target.value) }, `n-${key}`)} />
      </div>
      {ideas && <Button size="sm" variant="ghost" className="ht-left" onClick={() => set(undefined)}>Without it</Button>}
    </div>
  );
}

function BalloonColor({ state, commit }: ControlsProps) {
  return (
    <Section id="balloon" title="Balloon">
      <div className="ui-field"><span className="ui-field__label"><span>Colour in the picture</span><span className="ht-colname">{BALLOONS.find((b) => b.hex === state.balloon)?.name}</span></span>
        <Picks<string> label="Colour of the balloon" className="ht-swatches" value={state.balloon} onChange={(balloon) => commit({ ...state, balloon })}
          options={BALLOONS.map((b) => ({ value: b.hex, label: <span aria-hidden="true">{b.hex === state.balloon ? '✓' : ''}</span>, name: b.name, className: 'ht-swatch', style: { background: b.hex, color: contrast(b.hex, '#ffffff') > 3 ? '#ffffff' : '#1a1410' } }))} />
        <span className="ui-field__hint">For the picture only. The balloon is taken out when the lace is dry.</span></div>
    </Section>
  );
}
