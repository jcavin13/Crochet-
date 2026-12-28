/** The settings of a snowflake: its points, its rounds from the middle outwards, the arms and what stands between them, thread and name. */
import { useRef, type KeyboardEvent, type ReactNode } from 'react';
import { Fold, Folds } from '@/app/DesignerShell';
import {
  armSentence, BODY_BLURB, BODY_LABEL, CENTRE_BLURB, CENTRE_LABEL, MINOR_LABEL, TIP_LABEL,
  type generateSnowflake, type MinorStyle, type SnowBodyMotif, type SnowCentreStyle, type SnowflakeSpec, type TipStyle, type ValleyDepth,
} from '@/core/generate/snowflake';
import { paramsFile } from '@/core/params';
import { useCopy } from '@/store';
import { Button, Icon, IconButton, Input, SegmentedControl, Select, ShapeBadge, Slider, Toggle } from '@/ui';
import type { SnowState } from '../state';
import { RoundGlyph } from '../Thumbs';
import { SnowPreview } from './SnowPreview';
import { cm, describeParams, pct } from './words';

export type Made = ReturnType<typeof generateSnowflake>;
type SetSpec = (s: Partial<SnowflakeSpec>) => void;

/** One choice out of a few, as buttons: one tab stop, the arrow keys move and choose (WAI-ARIA radio group). */
function Chips<T extends string>({ value, options, onChange, label }: { value: T; options: { value: T; label: string; title?: string }[]; onChange: (v: T) => void; label: string }) {
  const refs = useRef<(HTMLButtonElement | null)[]>([]), current = Math.max(0, options.findIndex((o) => o.value === value));
  const onKey = (e: KeyboardEvent, i: number) => {
    const d = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 0; if (!d) return;
    e.preventDefault(); const j = (i + d + options.length) % options.length; onChange(options[j].value); refs.current[j]?.focus();
  };
  return (
    <div className="sf-chips" role="radiogroup" aria-label={label}>
      {options.map((o, i) => <button key={o.value} ref={(el) => { refs.current[i] = el; }} type="button" role="radio" className="ds-chip" aria-checked={o.value === value} tabIndex={i === current ? 0 : -1} title={o.title} onClick={() => onChange(o.value)} onKeyDown={(e) => onKey(e, i)}>{o.label}</button>)}
    </div>
  );
}
const Named = ({ name, children }: { name: string; children: ReactNode }) => <div className="ui-field"><span className="ui-field__label"><span>{name}</span></span>{children}</div>;

const TIPS: readonly TipStyle[] = ['picot', 'trefoil', 'crown', 'spike', 'straight', 'bobble', 'loop', 'cluster'];
const MINORS: readonly MinorStyle[] = ['none', 'picot', 'spike', 'trefoil'];
const pairs = (n: number) => `${n} pair${n > 1 ? 's' : ''}`;

export interface ControlsProps {
  state: SnowState;
  /** what is shown now: a moment behind the settings, or the last one that could be made */
  res: Made;
  patch: (p: Partial<SnowState>) => void; setSpec: SetSpec;
  /** the title it has without one of one's own */ title: string;
  /** "Surprise me" and the variations, as groups of their own */ children?: ReactNode;
}
export function Controls({ state, res, patch, setSpec, title, children }: ControlsProps) {
  const { spec } = state, { arm, minor, valley } = spec, copy = useCopy(), chains = [...new Set(res.shape.bridges.map((b) => b.chains))].join('/');
  const setArm = (p: Partial<SnowflakeSpec['arm']>) => setSpec({ arm: { ...arm, ...p } });
  const thread = paramsFile.sets.find((p) => p.id === state.paramsId)?.label ?? '';
  return (
    <Folds>
      <Fold title="Points" now={spec.points} open>
        <div className="sf-line sf-line--apart">
          <div className="sf-stepper" role="group" aria-label="Number of points">
            <IconButton icon="chevron-left" label="Fewer points" disabled={spec.points <= 3} onClick={() => setSpec({ points: spec.points - 1 })} />
            <output aria-live="polite">{spec.points}</output>
            <IconButton icon="chevron-right" label="More points" disabled={spec.points >= 12} onClick={() => setSpec({ points: spec.points + 1 })} />
          </div>
          <div className="sf-chips">{[5, 6, 8, 12].map((n) => <button key={n} type="button" className="ds-chip" aria-pressed={spec.points === n} aria-label={`${n} points`} onClick={() => setSpec({ points: n })}>{n}</button>)}</div>
        </div>
        <p className="ds-small">{spec.points === 6 ? 'Six, like real ice crystals.' : `A star with ${spec.points} points.`}</p>
      </Fold>
      <Fold title="Rounds" now={spec.body.length ? `centre, ${spec.body.length} round${spec.body.length > 1 ? 's' : ''} of body, arms` : 'centre and arms'} open>
        <p className="ds-small">From the middle outwards. Centre and body lie flat; the arms are pinned out. Tap a round to change it.</p>
        <Rounds res={res} spec={spec} setSpec={setSpec} />
        <Button size="sm" icon="plus" className="sf-left" disabled={spec.body.length >= 5} onClick={() => setSpec({ body: [...spec.body, { motif: spec.body.length % 2 ? 'corners' : 'hexagon' }] })}>Add a body round</Button>
      </Fold>
      <Fold title="Arms" now={`${TIP_LABEL[arm.tip].toLowerCase()}, ch ${arm.length}${arm.branches && arm.tip !== 'loop' ? `, ${pairs(arm.branches)} of side ${arm.branchForm === 'chain' ? 'branches' : 'picots'}` : ''}`}>
        <Named name="Tip"><Chips<TipStyle> label="Tip" value={arm.tip} onChange={(tip) => setArm({ tip })} options={TIPS.map((t) => ({ value: t, label: TIP_LABEL[t] }))} /></Named>
        <Slider label="Arm length" min={3} max={24} value={arm.length} format={(v) => `ch ${v}`} onChange={(v) => setArm({ length: v })} />
        <Slider label="Branch pairs" min={0} max={3} value={arm.branches} format={(v) => (v ? `${pairs(v)} of side ${arm.branchForm === 'chain' ? 'branches' : 'picots'}` : 'none')} disabled={arm.tip === 'loop'} onChange={(v) => setArm({ branches: v })} />
        <Named name="Side branches"><SegmentedControl<'picot' | 'chain'> className="sf-left" label="Side branches" value={arm.branchForm ?? 'picot'} onChange={(f) => setArm({ branchForm: f === 'chain' ? 'chain' : undefined })}
          options={[{ value: 'picot', label: 'Picots' }, { value: 'chain', label: 'Real branches' }]} /></Named>
        {arm.branchForm === 'chain' && (
          <Slider label="Branch length" min={2} max={8} value={arm.branchLen ?? Math.min(6, Math.max(2, Math.round(arm.length / 3)))} format={(v) => copy(`ch ${v + 1}, ${v} sc back`)}
            hint="Each branch is worked back from the hook, then the arm goes on down its spine." onChange={(v) => setArm({ branchLen: v })} />
        )}
        <Slider label="Picot size" min={3} max={6} value={arm.picot} format={(v) => `ch-${v}`} onChange={(v) => setArm({ picot: v })} />
        <Named name="Back down the spine"><SegmentedControl<'slst' | 'sc'> className="sf-left" label="Back down the spine" value={arm.back} onChange={(back) => setArm({ back })}
          options={[{ value: 'slst', label: copy('sl st (fine)') }, { value: 'sc', label: copy('sc (bold)') }]} /></Named>
        <Toggle label="Graded branches" checked={!!arm.graded} disabled={arm.branches < 2} onChange={(v) => setArm({ graded: v })} />
        <Toggle label="Join the tips with an outer round" checked={!!spec.outer} disabled={arm.tip === 'bobble'} onChange={(v) => setSpec({ outer: v ? {} : undefined })} />
      </Fold>
      <Fold title="Small points" now={minor.style === 'none' ? 'none' : `${MINOR_LABEL[minor.style].toLowerCase()} between the arms`}>
        <Named name="Between the arms"><Chips<MinorStyle> label="Small points between the arms" value={minor.style} onChange={(style) => setSpec({ minor: { ...minor, style } })} options={MINORS.map((m) => ({ value: m, label: MINOR_LABEL[m] }))} /></Named>
        {minor.style !== 'none' && minor.style !== 'picot' && <Slider label="Length of the small points" min={2} max={12} value={minor.length} format={(v) => `ch ${v}`} onChange={(v) => setSpec({ minor: { ...minor, length: v } })} />}
      </Fold>
      <Fold title="Valleys" now={`${valley.depth}, ch ${chains || valley.chains || 0}`}>
        <p className="ds-small">The chains that bridge the gap from one arm to the next.</p>
        <Named name="Depth"><SegmentedControl<ValleyDepth> className="sf-left" label="Valley depth" value={valley.depth} onChange={(depth) => setSpec({ valley: { ...valley, depth, chains: undefined } })}
          options={[{ value: 'deep', label: 'Deep' }, { value: 'medium', label: 'Medium' }, { value: 'shallow', label: 'Shallow' }]} /></Named>
        <Toggle label={copy('Anchor the bridge with an sc in the valley')} checked={valley.anchor} onChange={(anchor) => setSpec({ valley: { ...valley, anchor } })} />
        <Slider label="Bridge chains" min={0} max={20} value={valley.chains ?? 0} format={(v) => (v ? `ch ${v}` : `auto (ch ${chains})`)} hint="Auto sizes each bridge from the gap it spans and the depth." onChange={(v) => setSpec({ valley: { ...valley, chains: v || undefined } })} />
      </Fold>
      <Fold title="Thread" now={thread}>
        <Select label="Thread and hook" value={state.paramsId} onChange={(e) => patch({ paramsId: e.target.value })}>{paramsFile.sets.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}</Select>
      </Fold>
      <Fold title="Name" now={title}><label className="ui-field"><span className="ui-field__label">Name of the snowflake</span><Input value={spec.title ?? ''} placeholder={title} onChange={(e) => patch({ spec: { ...spec, title: e.target.value || undefined } })} /></label></Fold>
      {children}
    </Folds>
  );
}

/** Every round in one line; its numbers and choices open on a tap. */
function Rounds({ res, spec, setSpec }: { res: Made; spec: SnowflakeSpec; setSpec: SetSpec }) {
  const copy = useCopy(), body = (b: SnowflakeSpec['body']) => setSpec({ body: b });
  return (
    <ol className="sf-rounds" aria-label="Snowflake rounds, from the centre out">
      {res.rounds.map((r, i) => {
        const b = i - 1, p = res.planned[i], arms = r.kind === 'arms', frame = r.kind === 'frame';
        // the design that is shown can be a moment behind, with more body rounds than are set now
        if (r.kind === 'body' && !spec.body[b]) return null;
        const bent = r.class === 'cup' || r.class === 'ruffle' ? r.class : null;
        const name = arms ? `Arms: ${TIP_LABEL[spec.arm.tip].toLowerCase()}` : frame ? 'Tips joined' : r.kind === 'centre' ? `Centre: ${copy(CENTRE_LABEL[spec.centre.style]).toLowerCase()}` : BODY_LABEL[spec.body[b].motif];
        return (
          <li key={i}><details className="sf-round" data-kind={r.kind}>
            <summary>
              <span className="sf-round__n">{r.number}</span>
              {arms ? <SnowPreview shape={res.shape} size={40} className="sf-round__pic" /> : <RoundGlyph entries={p.entries} repeats={spec.points} tone={arms || frame || r.class === 'flat' ? 'flat' : 'off'} size={48} />}
              <span className="sf-round__name">{name}{bent && <> <ShapeBadge shape={bent} /></>}</span>
              <span className="sf-round__size">{cm(2 * r.radiusMm)}</span>
            </summary>
            <div className="sf-round__body">
              {frame ? <p className="ds-small">{copy('sc')} in each tip picot, ch {String(r.params.ch)} between. Pinned with the tips. Take it away under Arms.</p>
                : arms ? <p className="ds-small">{copy(armSentence(res.spec, { anchors: [], bridges: res.shape.bridges.map((x) => ({ from: 0, to: 0, chains: x.chains })) }))}. Pointed, so it is judged by how it pins out. Change it under Arms.</p>
                : <p className="ds-small">{copy(describeParams(r.params))}. {bent ? 'Worked out to lie flat, but it does not' : r.class === 'flat' ? 'Chosen to lie flat' : 'Not checked'} ({pct(r.e)}).</p>}
              {r.kind === 'centre' && <Chips<SnowCentreStyle> label="Centre" value={spec.centre.style} onChange={(style) => setSpec({ centre: { style } })}
                options={(Object.keys(CENTRE_LABEL) as SnowCentreStyle[]).map((k) => ({ value: k, label: copy(CENTRE_LABEL[k]), title: copy(CENTRE_BLURB[k]) }))} />}
              {r.kind === 'body' && <>
                <Chips<SnowBodyMotif> label={`Body round ${b + 1}`} value={spec.body[b].motif} onChange={(motif) => body(spec.body.map((x, j) => (j === b ? { motif } : x)))}
                  options={(Object.keys(BODY_LABEL) as SnowBodyMotif[]).map((k) => ({ value: k, label: BODY_LABEL[k], title: copy(BODY_BLURB[k]) }))} />
                {spec.body[b].motif === 'corners' && <Chips<string> label="Sides" value={String(spec.body[b].params?.side ?? 'auto')}
                  onChange={(side) => body(spec.body.map((x, j) => (j === b ? { motif: x.motif, ...(side === 'auto' ? {} : { params: { side } }) } : x)))}
                  options={[{ value: 'auto', label: 'Sides: auto' }, { value: 'chain', label: 'Chain sides' }, { value: 'shell', label: 'Shell sides' }, { value: 'solid', label: copy('Solid dc sides') }]} />}
                <div className="sf-line">
                  <Button size="sm" disabled={b < 1} onClick={() => { const x = spec.body.slice(); [x[b - 1], x[b]] = [x[b], x[b - 1]]; body(x); }}>Move inwards</Button>
                  <Button size="sm" aria-label={`Remove body round ${b + 1}`} onClick={() => body(spec.body.filter((_, j) => j !== b))}><Icon name="trash" size={16} />Remove</Button>
                </div>
              </>}
            </div>
          </details></li>
        );
      })}
    </ol>
  );
}
