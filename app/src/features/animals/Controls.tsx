/** The choices of the animal page, in groups. Only what this animal can have is offered; what a choice leaves out is said beside it. */
import type { ReactNode } from 'react';
import { Fold, Folds } from '@/app/DesignerShell';
import { gaugeFromParams } from '@/core/amigurumi';
import { offersOf, refusal, ROLE_KEY, setsOf, settled, type AnimalDesign, type AnimalPlan, type Choice, type Extra, type Proportions, type Role } from '@/core/animal';
import { hatYarn, hatYarns } from '@/core/hat';
import { Picks } from '@/features/hats/parts';
import { NumField } from '@/features/yarn/fields';
import { useCopy } from '@/store';
import { Button, Icon, SegmentedControl, Select, Slider, Toggle } from '@/ui';
import { change, cleanName, designOf, gaugeDraft, gauged, heightsOf, length, PART, resize, setShown, type AnimalsState, type GaugeDraft } from './state';
import { ARM_WORDS, EAR_WORDS, EXTRA_WORDS, isLong, LEG_WORDS, limbsWord, MUZZLE_WORDS, nowOf, partWord, POSTURE_WORDS, SAFETY, share, STITCHED, TAIL_WORDS, usesOf } from './words';
import { keyOf } from './work';

export interface ControlsProps {
  state: AnimalsState;
  /** the animal on the page: the last one that came out, while another is worked out */
  plan: AnimalPlan | null;
  /** `key`: changes under one key that follow one another quickly are undone together. */
  commit: (next: AnimalsState, key?: string) => void;
}

/** The groups; each shows its present answer when it is closed. Only what this animal can have is offered. */
export function Controls({ onTitle, surprise, ...p }: ControlsProps & { onTitle: (t: string) => void; /** what "Surprise me" keeps, as its own group */ surprise?: ReactNode }) {
  const d = p.state.design, limbs = limbsWord(d);
  return (
    <Folds>
      <Fold title="Size" now={length(d.sizeCm, p.state.units)} open><Size {...p} /></Fold>
      <Fold title="Body" now={nowOf(d, 'body')}><Body {...p} /></Fold>
      <Fold title="Face" now={nowOf(d, 'face')}><Face {...p} /></Fold>
      {limbs && <Fold title={limbs} now={nowOf(d, 'limbs')}><Limbs {...p} /></Fold>}
      <Fold title="Extras" now={nowOf(d, 'extras')}><Extras {...p} /></Fold>
      <Fold title="Colours" now={setsOf(d.species).find((s) => s.id === setShown(d))?.label ?? (['main', 'light'] as const).map((r) => d.colours[r].name.trim() || 'My colour').join(', ')}><Colours {...p} /></Fold>
      <Fold title="Yarn and hook" now={`${hatYarn(d.yarnId)?.label ?? ''}${designOf(p.state).gauge ? ', your gauge' : ''}`}><Yarn {...p} /></Fold>
      <Fold title="Name" now={d.title}><label className="ui-field"><span className="ui-field__label">Name of the animal</span><input className="ui-input" value={d.title} onChange={(e) => onTitle(e.target.value)} /></label></Fold>
      {surprise}
    </Folds>
  );
}

/** What this choice leaves out, or changes, in plain words. */
function Said({ plan, by, design }: { plan: AnimalPlan | null; by: Choice; design: AnimalDesign }) {
  // (too few stitches, and no room on the face, are known only once the animal has been worked out)
  const first = settled(design).left.filter((n) => n.by === by), here = plan && (by === 'size' ? plan.design.sizeCm === design.sizeCm && plan.design.yarnId === design.yarnId : keyOf(plan.design) === keyOf(settled(design).design));
  const list = [...first, ...(here ? plan.notes.filter((n) => n.by === by && !first.some((f) => f.why === n.why)) : [])];
  return <div className="an-said" role="status">{list.length > 0 && <><Icon name="info" size={16} /><ul>{list.map((n) => <li key={n.why}>{n.why}</li>)}</ul></>}</div>;
}

/** One kind out of several, as chips; the ones that cannot be had now with the reason under them. */
function Kinds<T extends string>({ label, by, words, values, d, onChange }: { label: string; by: 'ears' | 'muzzle' | 'arms' | 'legs' | 'tail' | 'posture'; words: Readonly<Record<T, string>>; values: readonly T[]; d: AnimalDesign; onChange: (v: T) => void }) {
  if (values.length < 2) return null;
  return (
    <div className="ui-field"><span className="ui-field__label">{label}</span>
      <Picks<T> label={label} className="an-chips" value={d[by] as T} onChange={onChange} options={values.map((value) => ({ value, label: words[value], name: words[value], className: 'an-chip', why: value === d[by] ? null : refusal(d, by, value) }))} /></div>
  );
}
function PartSize({ part, state, commit }: { part: keyof Proportions } & Pick<ControlsProps, 'state' | 'commit'>) {
  const d = state.design;
  if (!offersOf(d).sizes.includes(part)) return null;
  const long = isLong(d, part), say = (v: number) => share(v, long);
  return <Slider label={`${partWord(d, part)}: how ${long ? 'long' : 'large'}`} min={PART.min} max={PART.max} step={PART.step} value={d.proportions[part]} aria-valuetext={say(d.proportions[part])} onChange={(v) => commit(resize(state, part, v), `p-${part}`)} format={say} />;
}
const set = (p: Pick<ControlsProps, 'state' | 'commit'>, patch: Partial<AnimalDesign>, key?: string) => p.commit(change(p.state, patch), key);

function Body(p: ControlsProps) {
  const d = p.state.design, o = offersOf(d);
  return <>
    <Kinds label="How it holds itself" by="posture" words={POSTURE_WORDS} values={o.postures} d={d} onChange={(posture) => set(p, { posture })} />
    <Said plan={p.plan} design={d} by="posture" />
    <PartSize part="head" {...p} /><PartSize part="body" {...p} />
    {o.onePiece && <div><Toggle label="Head and body in one piece" checked={!!d.onePiece && !refusal(d, 'onePiece', true)} disabled={!d.onePiece && !!refusal(d, 'onePiece', true)} onChange={(on) => set(p, { onePiece: on || undefined })} />
      <p className="ht-note">{(!d.onePiece && refusal(d, 'onePiece', true)) || (d.onePiece ? 'No seam at the neck, so the head cannot nod.' : 'The head is made by itself and sewn on: easier to stuff, and you can turn it a little.')}</p></div>}
  </>;
}

function Face(p: ControlsProps) {
  const d = p.state.design, o = offersOf(d);
  return <>
    <Kinds label="Ears" by="ears" words={EAR_WORDS} values={o.ears} d={d} onChange={(ears) => set(p, { ears })} />
    <Said plan={p.plan} design={d} by="ears" />
    <PartSize part="ears" {...p} />
    <Kinds label="Nose and mouth" by="muzzle" words={MUZZLE_WORDS} values={o.muzzles} d={d} onChange={(muzzle) => set(p, { muzzle })} />
    <Said plan={p.plan} design={d} by="muzzle" />
    <PartSize part="muzzle" {...p} />
    <div className="ui-field"><span className="ui-field__label">Eyes</span>
      <SegmentedControl<AnimalDesign['eyes']> className="ht-seg" label="Eyes" value={d.eyes} onChange={(eyes) => set(p, { eyes })} options={[{ value: 'safety', label: 'Safety eyes' }, { value: 'stitched', label: 'Stitched' }]} />
      <p className={`an-warn${d.eyes === 'safety' ? '' : ' an-warn--ok'}`}><Icon name={d.eyes === 'safety' ? 'alert' : 'check'} size={16} /> <span>{d.eyes === 'safety' ? SAFETY : STITCHED}</span></p></div>
    <PartSize part="eyes" {...p} />
  </>;
}

function Limbs(p: ControlsProps) {
  const d = p.state.design, o = offersOf(d);
  return <>
    <Kinds label={d.species === 'whale' ? 'Flippers' : 'Arms'} by="arms" words={d.species === 'whale' ? { ...ARM_WORDS, flippers: 'Two' } : ARM_WORDS} values={o.arms} d={d} onChange={(arms) => set(p, { arms })} />
    <PartSize part="arms" {...p} />
    <Kinds label="Legs" by="legs" words={LEG_WORDS} values={o.legs} d={d} onChange={(legs) => set(p, { legs })} />
    {o.feet && <div className="ui-field"><span className="ui-field__label">Feet</span>
      <SegmentedControl<'flat' | 'round'> className="ht-seg" label="Feet" value={d.feet ?? 'flat'} onChange={(feet) => set(p, { feet })} options={[{ value: 'flat', label: 'Flat, like a duck’s' }, { value: 'round', label: 'Round and stuffed' }]} /></div>}
    <PartSize part="legs" {...p} />
    <Kinds label="Tail" by="tail" words={TAIL_WORDS} values={o.tails} d={d} onChange={(tail) => set(p, { tail })} />
    <PartSize part="tail" {...p} />
  </>;
}

function Extras(p: ControlsProps) {
  const d = p.state.design, o = offersOf(d), flip = (x: Extra, on: boolean) => set(p, { extras: on ? [...d.extras, x] : d.extras.filter((y) => y !== x) });
  if (!o.extras.length) return <p className="ht-note">A turtle needs no extras. Its shell, head and legs can be changed under Body and under {limbsWord(d)}.</p>;
  const barred = o.extras.flatMap((x) => { const why = refusal(d, 'extras', x); return why ? [{ x, why }] : []; }), why = new Map(barred.map((b) => [b.x, b.why])), reasons = [...new Set(barred.map((b) => b.why))];
  return <>
    <div className="an-chips" role="group" aria-label="Extras">
      {o.extras.map((x) => <button key={x} type="button" className="an-chip" aria-pressed={d.extras.includes(x) && !why.has(x)} disabled={why.has(x)} title={why.get(x) ?? EXTRA_WORDS[x].blurb} onClick={() => flip(x, !d.extras.includes(x))}>{EXTRA_WORDS[x].label}</button>)}
    </div>
    {reasons.length > 0 && <ul className="an-why">{reasons.map((r) => <li key={r}><strong>{barred.filter((b) => b.why === r).map((b) => EXTRA_WORDS[b.x].label).join(', ')}:</strong> {r}</li>)}</ul>}
    {d.extras.includes('wings') && !why.has('wings') && <div className="ui-field"><span className="ui-field__label">Wings on the back</span>
      <SegmentedControl<'small' | 'large'> className="ht-seg" label="Wings on the back" value={d.wingSize ?? 'large'} onChange={(wingSize) => set(p, { wingSize })} options={[{ value: 'large', label: 'Large' }, { value: 'small', label: 'Small' }]} /></div>}
    <Said plan={p.plan} design={d} by="extras" />
  </>;
}

function Colours(p: ControlsProps) {
  const d = p.state.design, sets = setsOf(d.species), shown = setShown(d), uses = p.plan ? usesOf(p.plan) : [], one = (role: Role, c: { name: string; hex: string }, key: string) => set(p, { colours: { ...d.colours, [role]: c } }, key);
  return <>
    <div className="ui-field"><span className="ui-field__label">Colours that go together</span>
      <Picks<string> label="Colours that go together" className="an-sets" value={shown ?? ''} onChange={(id) => { const s = sets.find((x) => x.id === id); if (s) set(p, { colours: s.colours }); }}
        options={sets.map((s) => ({ value: s.id, name: s.label, className: 'an-set', label: <><span className="an-set__dots" aria-hidden="true">{(uses.length ? uses.map((u) => u.role) : (['main', 'light'] as const)).filter((r) => r !== 'thread' && r !== 'blush').map((r) => <i key={r} style={{ background: s.colours[r].hex }} />)}</span><span>{s.label}</span></> }))} /></div>
    <div className="ui-field"><span className="ui-field__label">Every yarn by itself</span>
      <ul className="an-yarns">
        {uses.map(({ role, what }) => (
          <li key={role}>
            <input type="color" aria-label={`Colour of ${what}`} value={d.colours[role].hex} onChange={(e) => one(role, { name: sets.some((s) => s.colours[role].name === d.colours[role].name) ? 'My colour' : d.colours[role].name, hex: e.target.value }, `c-${role}`)} />
            <span className="an-yarns__what"><span><b>{ROLE_KEY[role]}</b> {what}</span>
              <input className="ui-input" aria-label={`Name of the colour of ${what}`} value={d.colours[role].name} onChange={(e) => one(role, { ...d.colours[role], name: cleanName(e.target.value) }, `n-${role}`)} /></span>
          </li>
        ))}
      </ul></div>
  </>;
}

function Size({ state, plan, commit }: ControlsProps) {
  const d = state.design, u = state.units, { min, max } = heightsOf(d.species);
  return <>
    <Slider label="Height" min={min} max={max} step={0.5} value={d.sizeCm} aria-valuetext={length(d.sizeCm, u)} onChange={(sizeCm) => set({ state, commit }, { sizeCm }, 'size')} format={(v) => length(v, u)} hint="To the top of the head. Ears, horns and a raised tail come on top." />
    <Said plan={plan} design={d} by="size" />
    <SegmentedControl className="ht-left" label="Units" value={u} onChange={(units) => commit({ ...state, units })} options={[{ value: 'cm', label: 'cm' }, { value: 'in', label: 'inches' }]} />
  </>;
}

function Yarn({ state, commit }: ControlsProps) {
  const d = state.design, yarns = hatYarns(), g = gaugeDraft(state), typical = gaugeFromParams(yarns.find((y) => y.id === d.yarnId) ?? yarns[0], 'sc'), st = useCopy()('sc'), half = !!g.stitches !== !!g.rows;
  const gauge = (patch: GaugeDraft, key: string) => commit(gauged(state, patch), key), within = (v: number | undefined, lo: number, hi: number) => (v !== undefined && v >= lo && v <= hi ? v : undefined);
  return <>
    <Select label="Yarn and hook" value={d.yarnId} onChange={(e) => set({ state, commit }, { yarnId: e.target.value })}>{yarns.map((y) => <option key={y.id} value={y.id}>{y.label}</option>)}</Select>
    <p className="ht-note">Thicker yarn at the same height means fewer stitches: quicker, but a coarser face. Thinner yarn shows more. A toy is worked tightly, so take a smaller hook if the stuffing shows.</p>
    <details className="an-gauge" open={!!g.stitches || !!g.rows || undefined}>
      <summary>Use your own gauge</summary>
      <div className="ht-two">
        <NumField label="Stitches in 10 cm" step={0.5} value={g.stitches} placeholder={typical.stitches.toFixed(1)} onChange={(v) => gauge({ stitches: within(v, 4, 80) }, 'gs')} />
        <NumField label="Rounds in 10 cm" step={0.5} value={g.rows} placeholder={typical.rows.toFixed(1)} onChange={(v) => gauge({ rows: within(v, 4, 90) }, 'gr')} />
        {!!g.stitches && !!g.rows && <NumField label="Hook" unit="mm" step={0.25} value={g.hookMm} placeholder={String(yarns.find((y) => y.id === d.yarnId)?.hook_mm ?? '')} onChange={(v) => gauge({ hookMm: within(v, 0.6, 25) }, 'gh')} />}
      </div>
      <p className="ht-note" aria-live="polite">{g.stitches && g.rows ? <><strong>Your gauge is used.</strong> Measured in {st}, before stuffing.</> : half ? 'Enter both numbers to use your gauge. Until then the usual one is taken.' : <><strong>Estimated.</strong> Work a small piece in {st} with this yarn, tightly, and count 10 cm (4 in). Until then the usual gauge is taken.</>}</p>
      {(g.stitches || g.rows) && <Button size="sm" variant="ghost" className="ht-left" onClick={() => commit(gauged(state, { stitches: undefined, rows: undefined, hookMm: undefined }))}>Back to the usual gauge</Button>}
    </details>
  </>;
}
