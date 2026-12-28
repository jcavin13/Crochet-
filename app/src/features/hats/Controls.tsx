/** The choices of the hat designer: who it is for, yarn and stitch, shape, colours, stripes and textures. */
import { useMemo, type ReactNode } from 'react';
import { Fold, Folds } from '@/app/DesignerShell';
import {
  FLAP_DEEP, FLAP_WIDE, HEAD_SIZES, TEXTURE_ROWS, easeFor, flapsBarred, headSize, hatYarns, isSetOn, planHat, tiesAllowed, usualLength,
  type BrimKind, type CrownKind, type Fit, type FlapDesign, type HatDesign, type HatPlan, type HatStitch, type SizeId, type TextureBand, type TextureKind,
} from '@/core/hat';
import { gaugeFromParams } from '@/core/amigurumi';
import { NumField } from '@/features/yarn/fields';
import { useCopy } from '@/store';
import { Button, IconButton, SegmentedControl, Select, Slider, Toggle } from '@/ui';
import { HatPicture } from './HatPicture';
import { Planned } from './Results';
import { Picks, Stepper, Swatches, whyNot } from './parts';
import {
  LONG, MAX_BANDS, MAX_COLORS, MAX_STRIPES, addColor, addStripe, cleanName, edit, flapsWith, fromUnits, gaugeDraft, gaugeKey, length, refusal, removeColor, toUnits, type GaugeDraft, type HatsState,
} from './state';

export interface ControlsProps {
  state: HatsState;
  /** What is shown now; the last hat that worked when the choices cannot be made. */
  plan: HatPlan;
  /** `key`: changes under one key that follow one another quickly are undone together. */
  commit: (next: HatsState, key?: string) => void;
}

const FIT_WORDS: Readonly<Record<Fit, string>> = { snug: 'Snug', regular: 'Regular', slouchy: 'Slouchy' };
export const BRIM_WORDS: Readonly<Record<BrimKind, string>> = { plain: 'Plain edge', rib: 'Rib', folded: 'Folded rib', rolled: 'Rolled', bucket: 'Bucket', sun: 'Wide sun' };
const CROWNS: { value: CrownKind; label: string; blurb: string }[] = [
  { value: 'round', label: 'Round', blurb: 'Increases stand in other places every round, so no corners show.' },
  { value: 'star', label: 'Star', blurb: 'Increases stand above one another and make straight lines from the middle.' },
  { value: 'spiral', label: 'Spiral', blurb: 'Increases move on by one stitch a round, so their lines turn.' },
];
export const TEXTURE_WORDS: Readonly<Record<TextureKind, string>> = { bobbles: 'Bobbles', puffs: 'Puffs', lines: 'Raised lines', ribs: 'Ribbed band', basket: 'Basket weave' };
const place = (v: number) => (v < 0.04 ? 'under the crown' : v > 0.96 ? 'above the brim' : `${Math.round(100 * v)} % down`);
const rounds = (n: number) => `${n} round${n === 1 ? '' : 's'}`;

/** The groups in the order a hat is thought of; each shows its present answer when it is closed. */
export function Controls({ onTitle, surprise, ...p }: ControlsProps & { onTitle: (t: string) => void; /** what "Surprise me" keeps, as its own group */ surprise?: ReactNode }) {
  const { state, plan } = p, d = state.design, u = state.units, copy = useCopy(), size = headSize(d.size);
  const flaps = flapsBarred(d.brim) ? 'not on this edge' : !d.flaps ? 'none' : `${plan.flaps ? `${length(plan.flaps.widthCm, u)} by ${length(plan.flaps.depthCm, u)}` : 'yes'}${d.flaps.ties ? ', with ties' : ''}`;
  const stripes = d.repeat ? ', striped all over' : d.stripes?.length ? `, ${d.stripes.length} stripe${d.stripes.length > 1 ? 's' : ''}` : '';
  return (
    <Folds>
      <Fold title="Size" now={d.headCm === undefined ? `${size.label}, ${length(size.headCm, u)}` : `${length(d.headCm, u)} head`} open><ForWhom {...p} /></Fold>
      <Fold title="Fit and length" now={`${fitWord(d)}, ${state.long === 1 ? 'usual length' : length(usualLength(d) * state.long, u)}`}><FitLength {...p} /></Fold>
      <Fold title="Yarn and stitch" now={`${(hatYarns().find((y) => y.id === d.yarnId) ?? hatYarns()[0]).label.replace(/ \(CYC \d\)/, '')}, ${copy(d.stitch)}, ${plan.measured ? 'your gauge' : 'usual gauge'}`}><YarnStitch {...p} /></Fold>
      <Fold title="Shape" now={`${CROWNS.find((c) => c.value === d.crown)!.label} crown, ${BRIM_NOW[d.brim]}`}><Shape {...p} /></Fold>
      <Fold title="Earflaps" now={flaps}><Flaps {...p} /></Fold>
      <Fold title="Colours" now={`${d.colors.map((c) => c.name).join(', ')}${stripes}`}><Colours {...p} /></Fold>
      <Fold title="Texture" now={d.textures?.length ? d.textures.map((t) => TEXTURE_WORDS[t.kind].toLowerCase()).join(' and ') : 'none'}><Textures {...p} /></Fold>
      <Fold title="Name" now={d.title}><label className="ui-field"><span className="ui-field__label">Name of the hat</span><input className="ui-input" value={d.title} onChange={(e) => onTitle(e.target.value)} /></label></Fold>
      {surprise}
    </Folds>
  );
}
const BRIM_NOW: Readonly<Record<BrimKind, string>> = { plain: 'plain edge', rib: 'rib', folded: 'folded rib', rolled: 'rolled edge', bucket: 'bucket brim', sun: 'wide sun brim' };
/** A hat with a brim is not slouchy but roomy. */
const fitLabel = (fit: Fit, d: HatDesign) => (isSetOn(d.brim) && fit === 'slouchy' ? 'Roomy' : FIT_WORDS[fit]);
const fitWord = (d: HatDesign) => (d.easePct === undefined ? fitLabel(d.fit, d) : `${d.easePct === 0 ? 'as large as the head' : `${Math.abs(d.easePct)} % ${d.easePct > 0 ? 'smaller' : 'larger'} than the head`}`);

/** Whose head: among the settings, and on a phone under the picture as well. */
export function HeadSize({ state, plan, commit }: ControlsProps) {
  const d = state.design, u = state.units, own = d.headCm !== undefined, headCm = plan.headCm;
  const mine = (patch: Partial<HatDesign>) => commit({ ...edit(state, patch), mine: { ...state.mine, size: true } });
  return (
    <Select label="Size" value={own ? 'own' : d.size} onChange={(e) => (e.target.value === 'own' ? mine({ headCm }) : mine({ size: e.target.value as SizeId, headCm: undefined }))}>
      {HEAD_SIZES.map((s) => <option key={s.id} value={s.id}>{`${s.label}, ${length(s.headCm, u)}`}</option>)}
      <option value="own">My own measurement</option>
    </Select>
  );
}
function ForWhom({ state, plan, commit }: ControlsProps) {
  const d = state.design, u = state.units, own = d.headCm !== undefined, headCm = plan.headCm;
  const mine = (patch: Partial<HatDesign>, key?: string) => commit({ ...edit(state, patch), mine: { ...state.mine, size: true } }, key);
  return (
    <>
      <HeadSize state={state} plan={plan} commit={commit} />
      <div className="ht-two">
        {own && <NumField label="Head, measured above the ears" unit={u} step={0.5} value={toUnits(d.headCm!, u)}
          onChange={(v) => { if (v !== undefined && fromUnits(v, u) >= 15 && fromUnits(v, u) <= 80) mine({ headCm: Math.round(fromUnits(v, u) * 100) / 100 }, 'head'); }} hint={`Between ${length(15, u)} and ${length(80, u)}`} />}
        <div className="ui-field"><span className="ui-field__label">Units</span>
          <SegmentedControl className="ht-left" label="Units" value={u} onChange={(units) => commit({ ...state, units })} options={[{ value: 'cm', label: 'cm' }, { value: 'in', label: 'inches' }]} /></div>
      </div>
      {(headCm < 46.5) && <p className="ht-note">For a baby: no ties, cords, buttons or pompoms that can come off, and take the hat off for sleep.</p>}
      <Planned plan={plan} units={u} />
    </>
  );
}

function FitLength({ state, plan, commit }: ControlsProps) {
  const d = state.design, u = state.units, set = isSetOn(d.brim), ease = d.easePct ?? easeFor(d.fit, d.brim), by = (Math.abs(ease) * plan.headCm) / 100, usual = usualLength(d);
  return (
    <>
      <div className="ui-field"><span className="ui-field__label">Fit</span>
        <SegmentedControl<Fit> className="ht-seg" label="Fit" value={d.fit} onChange={(fit) => commit(edit(state, { fit, easePct: undefined }))}
          options={(['snug', 'regular', 'slouchy'] as const).map((value) => ({ value, label: fitLabel(value, d) }))} /></div>
      <Slider label="Ease" min={-10} max={20} value={ease} onChange={(v) => commit(edit(state, { easePct: v === easeFor(d.fit, d.brim) ? undefined : v }), 'ease')}
        format={(v) => (v === 0 ? 'the same' : `${Math.abs(v)} % ${v > 0 ? 'smaller' : 'larger'}, ${length(by, u)}`)}
        hint={set ? 'The hat against the head. A hat with a brim is set on the head, so it is about as large as the head.' : 'The hat against the head. A hat that is pulled on is made smaller and holds by its stretch.'} />
      <Slider label={set ? 'From crown to brim' : 'From crown to edge'} min={LONG.min} max={LONG.max} step={0.01} value={state.long} aria-valuetext={length(usual * state.long, u)}
        onChange={(long) => commit({ ...state, long, seed: undefined }, 'long')} format={(v) => length(usual * v, u)} hint={state.long === 1 ? 'The usual length for this size.' : undefined} />
      {state.long !== 1 && <Button size="sm" variant="ghost" className="ht-left" onClick={() => commit({ ...state, long: 1, seed: undefined })}>Back to the usual length</Button>}
    </>
  );
}

function YarnStitch({ state, plan, commit }: ControlsProps) {
  const copy = useCopy(), d = state.design, g = gaugeDraft(state), yarns = hatYarns();
  const typical = gaugeFromParams(yarns.find((y) => y.id === d.yarnId) ?? yarns[0], d.stitch);
  const gauge = (patch: Partial<GaugeDraft>, key: string) => {
    const next: GaugeDraft = Object.fromEntries(Object.entries({ ...g, ...patch }).filter(([, v]) => v));
    commit({ ...state, gauges: { ...state.gauges, [gaugeKey(d)]: next }, seed: undefined }, key);
  };
  const half = !!g.stitches !== !!g.rows, st = copy(d.stitch);
  return (
    <>
      <Select label="Yarn and hook" value={d.yarnId} onChange={(e) => commit({ ...edit(state, { yarnId: e.target.value }), mine: { ...state.mine, yarn: true } })}>
        {yarns.map((y) => <option key={y.id} value={y.id}>{y.label}</option>)}
      </Select>
      <div className="ui-field"><span className="ui-field__label">Stitch</span>
        <SegmentedControl<HatStitch> className="ht-seg" label="Stitch" value={d.stitch} onChange={(stitch) => commit(edit(state, { stitch }))}
          options={[{ value: 'sc', label: copy('sc'), title: 'Firm and dense' }, { value: 'hdc', label: copy('hdc'), title: 'Soft, a little faster' }, { value: 'dc', label: copy('dc'), title: 'Quick and open' }]} /></div>
      <fieldset className="ht-gauge">
        <legend>Your gauge in {st}, in 10 cm (4 in)</legend>
        <div className="ht-two">
          <NumField label="Stitches" step={0.5} value={g.stitches} placeholder={typical.stitches.toFixed(1)} onChange={(v) => gauge({ stitches: inRange(v, 2, 80) }, 'gs')} />
          <NumField label="Rounds" step={0.5} value={g.rows} placeholder={typical.rows.toFixed(1)} onChange={(v) => gauge({ rows: inRange(v, 1, 90) }, 'gr')} />
          {plan.measured && <NumField label="Hook" unit="mm" step={0.25} value={g.hookMm} placeholder={String(plan.params.hook_mm)} onChange={(v) => gauge({ hookMm: inRange(v, 0.6, 25) }, 'gh')} />}
        </div>
        <p className="ht-note" aria-live="polite">{plan.measured ? <><strong>Your gauge is used.</strong> It holds for this yarn and for {st} only.</>
          : half ? <>Enter both numbers to use your gauge. Until then the usual one is taken.</>
            : <><strong>Estimated. Make a swatch.</strong> The usual gauge for this yarn is {typical.stitches.toFixed(1)} stitches and {typical.rows.toFixed(1)} rounds. Yours may differ, and the hat with it.</>}</p>
      </fieldset>
    </>
  );
}
const inRange = (v: number | undefined, lo: number, hi: number) => (v !== undefined && v >= lo && v <= hi ? v : undefined);

function Shape({ state, plan, commit }: ControlsProps) {
  const d = state.design, shown = plan.design, ribbed = d.brim === 'rib' || d.brim === 'folded';
  const brims = useMemo(() => (Object.keys(BRIM_WORDS) as BrimKind[]).map((value) => {
    let picture: HatPlan | null = null;
    // the brim alone is the choice here, so the pictures leave the rest of the hat plain
    try { picture = planHat({ ...shown, brim: value, fit: value === 'bucket' || value === 'sun' ? 'regular' : shown.fit, crown: 'round', easePct: undefined, lengthCm: undefined, textures: undefined, stripes: undefined, repeat: undefined, flaps: undefined }); } catch { /* no picture */ }
    return { value, label: <>{picture && <HatPicture plan={picture} className="ht-brim__pic" />}<span>{BRIM_WORDS[value]}</span></>, name: BRIM_WORDS[value], className: 'ht-brim', why: value === d.brim ? null : refusal(shown, { brim: value }) };
  }), [shown, d.brim]);
  const depth = plan.finished.brimCm;
  return (
    <>
      <div className="ui-field"><span className="ui-field__label">Crown</span>
        <SegmentedControl<CrownKind> className="ht-seg" label="Crown" value={d.crown} onChange={(crown) => commit(edit(state, { crown }))} options={CROWNS} />
        <span className="ui-field__hint">{CROWNS.find((c) => c.value === d.crown)!.blurb}</span></div>
      <div className="ui-field"><span className="ui-field__label">Brim</span>
        <Picks<BrimKind> label="Brim" className="ht-brims" value={d.brim} options={brims} onChange={(brim) => commit(edit(state, { brim, easePct: undefined }))} /></div>
      {ribbed && <div className="ui-field"><span className="ui-field__label">Rib</span>
        <SegmentedControl className="ht-seg" label="Rib" value={String(d.rib ?? 1) as '1' | '2'} onChange={(v) => commit(edit(state, { rib: v === '2' ? 2 : 1 }))} options={[{ value: '1', label: '1 front, 1 back' }, { value: '2', label: '2 front, 2 back' }]} /></div>}
      {d.brim !== 'plain' && <Slider label={d.brim === 'folded' ? 'Depth once folded' : d.brim === 'rolled' ? 'Depth of the roll' : 'Depth of the brim'} min={0.5} max={1.7} step={0.05} value={d.brimDepth ?? 1} aria-valuetext={length(depth, state.units)}
        onChange={(v) => commit(edit(state, { brimDepth: v === 1 ? undefined : v }), 'depth')} format={() => length(depth, state.units)} />}
      {ribbed && <p className="ht-note">A rib draws in and stretches. How much is not measured here, so try the hat on as you go.</p>}
    </>
  );
}

const VIEWS = [['front', 'Front'], ['side', 'Side'], ['back', 'Back']] as const;

function Flaps({ state, plan, commit }: ControlsProps) {
  const d = state.design, u = state.units, barred = flapsBarred(d.brim), f = barred ? undefined : d.flaps, F = plan.flaps;
  const set = (patch: Partial<FlapDesign>, key?: string) => commit(edit(state, { flaps: flapsWith(f!, patch) }), key);
  const size = (cm: number | undefined) => (cm === undefined ? '' : length(cm, u));
  return (
    <>
      <Toggle label="Add earflaps" checked={!!f} disabled={!!barred} onChange={(on) => commit(edit(state, { flaps: on ? {} : undefined }))} />
      {barred && <p className="ht-note">{barred}</p>}
      {f && <>
        {F && <div className="ht-views">{VIEWS.map(([view, label]) => <figure key={view}><HatPicture plan={plan} view={view} label={`The hat with its flaps, ${label.toLowerCase()}`} /><figcaption>{label}</figcaption></figure>)}</div>}
        <Slider label="Width of a flap" min={FLAP_WIDE.min} max={FLAP_WIDE.max} step={0.05} value={f.width ?? 1} aria-valuetext={size(F?.widthCm)} onChange={(width) => set({ width }, 'fw')} format={() => size(F?.widthCm)} />
        <Slider label="Depth of a flap" min={FLAP_DEEP.min} max={FLAP_DEEP.max} step={0.05} value={f.depth ?? 1} aria-valuetext={size(F?.depthCm)} onChange={(depth) => set({ depth }, 'fd')} format={() => size(F?.depthCm)} />
        {d.colors.length > 1 && <Swatches label="Colour of the flaps" colors={d.colors} value={f.color} none="As the edge" onChange={(color) => set({ color })} />}
        {tiesAllowed(d) ? <>
          <Toggle label="Ties" checked={!!f.ties} onChange={(ties) => set({ ties })} />
          <p className="ht-note">For people of 14 and over only: a cord at the neck can strangle a child.{f.ties && ' The drawing shows the ties shorter than they are.'}</p>
        </> : <p className="ht-note">No ties in this size: a cord at the neck can strangle a child.</p>}
        <p className="ht-note">{F && `The flaps are ${size(F.backCm)} apart at the back and ${size(F.frontCm)} at the front, so that they lie over the ears. `}The hat itself is a little shorter, because the flaps cover the ears.</p>
      </>}
    </>
  );
}

function Colours({ state, commit }: ControlsProps) {
  const d = state.design, set = (patch: Partial<HatDesign>, key?: string) => commit(edit(state, patch), key);
  const mode = d.repeat ? 'repeat' : d.stripes?.length ? 'stripes' : 'none', [first, second] = d.colors;
  const color = (k: number, patch: Partial<HatDesign['colors'][number]>, key: string) => set({ colors: d.colors.map((c, i) => (i === k ? { ...c, ...patch } : c)) }, key);
  const choose = (m: typeof mode) => {
    const colors = d.colors.length > 1 ? d.colors : addColor(d).colors!, n = d.stitch === 'sc' ? 2 : 1, more = colors === d.colors ? {} : { colors };
    if (m === 'none') set({ stripes: undefined, repeat: undefined });
    else if (m === 'stripes') set({ ...more, ...addStripe({ ...d, colors, stripes: undefined }) });
    else set({ ...more, stripes: undefined, repeat: { colors: colors.map((c) => c.key), rounds: colors.map((_, i) => (i ? n : 2 * n)), from: 'sides' } });
  };
  const stripe = (k: number, patch: Partial<NonNullable<HatDesign['stripes']>[number]>, key?: string) => set({ stripes: d.stripes!.map((s, i) => (i === k ? { ...s, ...patch } : s)) }, key);
  const rep = d.repeat;
  return (
    <>
      <ul className="ht-colors">
        {d.colors.map((c, k) => (
          <li key={c.key}>
            <input type="color" value={c.hex} aria-label={`Colour ${c.key}: ${c.name}`} onChange={(e) => color(k, { hex: e.target.value.toLowerCase() }, `hex${k}`)} />
            <input className="ui-input" value={c.name} aria-label={`Name of colour ${c.key}`} onChange={(e) => color(k, { name: cleanName(e.target.value) }, `name${k}`)} onBlur={() => { if (!c.name.trim()) color(k, { name: `Colour ${c.key}` }, `name${k}`); }} />
            <IconButton icon="trash" label={`Remove ${c.name}`} disabled={d.colors.length < 2} onClick={() => set(removeColor(d, c.key))} />
          </li>
        ))}
      </ul>
      <Button size="sm" icon="plus" className="ht-left" disabled={d.colors.length >= MAX_COLORS} onClick={() => set(addColor(d))}>Add a colour</Button>
      {second && <Swatches label={d.brim === 'plain' ? 'Colour of the edge' : 'Colour of the brim'} colors={d.colors} value={d.brimColor ?? first.key} onChange={(k) => set({ brimColor: k === first.key ? undefined : k })} />}

      <div className="ui-field"><span className="ui-field__label">Stripes</span>
        <SegmentedControl<typeof mode> className="ht-seg" label="Stripes" value={mode} onChange={choose} options={[{ value: 'none', label: 'None' }, { value: 'stripes', label: 'A few' }, { value: 'repeat', label: 'All over' }]} /></div>
      {mode === 'stripes' && <>
        <ol className="ht-rows">
          {d.stripes!.map((s, k) => (
            <li key={k} className="ht-row" aria-label={`Stripe ${k + 1}`}>
              <div className="ht-row__head"><strong>Stripe {k + 1}</strong><IconButton icon="trash" label={`Remove stripe ${k + 1}`} onClick={() => set({ stripes: d.stripes!.length > 1 ? d.stripes!.filter((_, i) => i !== k) : undefined })} /></div>
              <Swatches label={`Colour of stripe ${k + 1}`} colors={d.colors} value={s.color} onChange={(c) => stripe(k, { color: c ?? first.key })} />
              <Stepper label="Rounds" value={s.rounds} min={1} max={20} onChange={(n) => stripe(k, { rounds: n }, `sr${k}`)} />
              <Slider label="Place on the sides" min={0} max={1} step={0.02} value={s.at} aria-valuetext={place(s.at)} format={place} onChange={(at) => stripe(k, { at }, `sp${k}`)} />
            </li>
          ))}
        </ol>
        <Button size="sm" icon="plus" className="ht-left" disabled={d.stripes!.length >= MAX_STRIPES} onClick={() => set(addStripe(d))}>Add a stripe</Button>
      </>}
      {rep && <>
        <SegmentedControl className="ht-seg" label="Stripes begin" value={rep.from} onChange={(from) => set({ repeat: { ...rep, from } })} options={[{ value: 'sides', label: 'Below the crown' }, { value: 'crown', label: 'From the top' }]} />
        <ol className="ht-rows">
          {rep.colors.map((c, k) => {
            const put = (patch: { color?: string; rounds?: number }) => set({ repeat: { ...rep, colors: rep.colors.map((x, i) => (i === k ? patch.color ?? x : x)), rounds: rep.colors.map((_, i) => (i === k ? patch.rounds ?? rep.rounds[i] : rep.rounds[i])) } });
            return (
              <li key={k} className="ht-row" aria-label={`Stripe ${k + 1} of the repeat`}>
                <Swatches label={`Stripe ${k + 1}`} colors={d.colors} value={c} onChange={(v) => put({ color: v ?? first.key })} />
                <Stepper label="Rounds" value={rep.rounds[k] ?? 1} min={1} max={12} onChange={(n) => put({ rounds: n })} />
              </li>
            );
          })}
        </ol>
        <div className="ht-btns">
          <Button size="sm" icon="plus" disabled={rep.colors.length >= 6} onClick={() => set({ repeat: { ...rep, colors: [...rep.colors, d.colors[rep.colors.length % d.colors.length].key], rounds: [...rep.rounds, d.stitch === 'sc' ? 2 : 1] } })}>Add a stripe</Button>
          <Button size="sm" disabled={rep.colors.length <= 2} onClick={() => set({ repeat: { ...rep, colors: rep.colors.slice(0, -1), rounds: rep.rounds.slice(0, -1) } })}>Remove the last</Button>
        </div>
      </>}
    </>
  );
}

const NEW_BAND: Readonly<Record<TextureKind, number>> = { bobbles: 2, puffs: 2, lines: 5, ribs: 5, basket: 2 };
const ROWS_WORDS: Readonly<Record<TextureKind, (n: number) => string>> = {
  bobbles: (n) => `${n} row${n === 1 ? '' : 's'}`, puffs: (n) => `${n} row${n === 1 ? '' : 's'}`, lines: rounds, ribs: rounds, basket: (n) => `${n} rows of blocks`,
};

function Textures({ state, plan, commit }: ControlsProps) {
  const d = state.design, bands = d.textures ?? [], shown = plan.design;
  const put = (next: TextureBand[], key?: string) => commit(edit(state, { textures: next.length ? next : undefined }), key);
  const free = useMemo(() => {
    const list = shown.textures ?? [];
    return Array.from({ length: MAX_BANDS }, (_, k) => (Object.keys(TEXTURE_WORDS) as TextureKind[]).map((kind) => {
      const band: TextureBand = { kind, at: k ? 0.75 : 0.35, rows: TEXTURE_ROWS[kind][0] };
      return { kind, why: k > list.length ? null : refusal(shown, { textures: k < list.length ? list.map((b, i) => (i === k ? band : b)) : [...list, band] }) };
    }));
  }, [shown]);
  return (
    <>
      {Array.from({ length: Math.min(MAX_BANDS, bands.length + 1) }, (_, k) => {
        const b = bands[k], change = (patch: Partial<TextureBand>, key?: string) => put(bands.map((x, i) => (i === k ? { ...x, ...patch } : x)), key);
        const barred = free[k].filter((x) => x.why);
        return (
          <div key={k} className="ht-row">
            <Select label={k ? 'Second band' : bands.length ? 'First band' : 'Band of texture'} value={b?.kind ?? ''}
              hint={barred.length === free[k].length ? barred[0].why : barred.length ? whyNot(barred.map((x) => ({ name: TEXTURE_WORDS[x.kind], why: x.why! }))) : undefined}
              onChange={(e) => {
                const kind = e.target.value as TextureKind | '';
                if (!kind) put(bands.filter((_, i) => i !== k));
                else if (b) change({ kind, rows: NEW_BAND[kind], ...(kind === 'bobbles' || kind === 'puffs' ? {} : { close: undefined }) });
                else put([...bands, { kind, at: k ? (bands[0].at > 0.5 ? 0.2 : 0.8) : 0.5, rows: NEW_BAND[kind] }]);
              }}>
              <option value="">None</option>
              {free[k].map(({ kind, why }) => <option key={kind} value={kind} disabled={!!why && kind !== b?.kind}>{TEXTURE_WORDS[kind]}</option>)}
            </Select>
            {b && <>
              <Stepper label="Depth" value={b.rows} min={TEXTURE_ROWS[b.kind][0]} max={TEXTURE_ROWS[b.kind][1]} unit={ROWS_WORDS[b.kind]} onChange={(rows) => change({ rows }, `tr${k}`)} />
              {(b.kind === 'bobbles' || b.kind === 'puffs') && <div className="ui-field"><span className="ui-field__label">Spacing</span>
                <SegmentedControl className="ht-seg" label="Spacing" value={b.close ? 'close' : 'apart'} onChange={(v) => change({ close: v === 'close' ? true : undefined })} options={[{ value: 'apart', label: 'Usual' }, { value: 'close', label: 'Close together' }]} /></div>}
              <Slider label="Place on the sides" min={0} max={1} step={0.02} value={b.at} aria-valuetext={place(b.at)} format={place} onChange={(at) => change({ at }, `tp${k}`)} />
              {d.colors.length > 1 && <Swatches label={`Colour of the ${TEXTURE_WORDS[b.kind].toLowerCase()}`} colors={d.colors} value={b.color} none="As the hat" onChange={(color) => change({ color })} />}
            </>}
          </div>
        );
      })}
    </>
  );
}
