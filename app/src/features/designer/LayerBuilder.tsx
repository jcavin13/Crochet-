// The layer builder: the stack of rounds is the main object. Each layer shows a thumbnail of its
// repeat, the motif, the numbers the solver chose in plain words, its flatness and the running
// diameter. The selected layer opens its automatic-sizing panel: per parameter an Auto toggle, the
// value chosen and the runner-up values with their flatness ("ch 4 → −6 % · ch 5 → +1 % ✓"), a
// one-tap fix when an override breaks flatness, the stitch budget a flat next round needs, and
// "double the repeats from here".
import { useMemo, useState, type ReactNode } from 'react';
import { Badge, Button, IconButton, Select, ShapeBadge } from '@/ui';
import {
  CATALOGUE_ORDER, CATALOGUE3_LAYERS, MOTIFS, MOTIF_ORDER, VINTAGE_ORDER, ZONE_GROUPS, explainRound, fixesFor, flatBudget, halveEntries, plainSentence, regroupEntries, MAX_REPEATS,
  type GenerateResult, type GeneratedRound, type MotifId, type ParamValue, type Plan,
} from '@/core/generate';
import type { ParamSet } from '@/core/params';
import { formatLength, type YarnUnits } from '@/core/yarn';
import type { DoilySpec } from '@/core/generate';
import { RoundGlyph } from './Thumbs';
import {
  duplicateLayer, insertLayer, lockLayer, moveLayer, removeLayer, unlockLayer, type Layer,
} from './state';
import { LockIcon } from './icons';
import { creditLine } from './vintage';
import { useCopy } from '@/store';
import { plainFlatness } from '@/core/flatness';

export const pct = (x: number) => (Math.round(Math.abs(x) * 100) === 0 ? '±0 %' : `${x >= 0 ? '+' : '−'}${Math.round(Math.abs(x) * 100)} %`);
const cm = (mm: number) => `${(mm / 10).toFixed(1)} cm`;
const REASON = { spaces: 'needs chain spaces', stitches: 'needs stitches', fit: 'did not fit the round below' } as const;

const fmt = (m: MotifId, key: string, v: ParamValue) => {
  const def = MOTIFS[m].params.find((d) => d.key === key);
  return def?.format ? def.format(v) : String(v);
};

/**
 * A round's description with its own post stitch: the front-post ribs blurb is written with
 * `fpdc`, but the round may use fptr (app pass, item 4). Display only; the generator is unchanged.
 */
export function layerBlurb(motif: MotifId, chosen?: Record<string, ParamValue>): string {
  const b = MOTIFS[motif].blurb;
  const post = chosen?.post;
  if (typeof post !== 'string' || !MOTIFS[motif].params.some((d) => d.key === 'post')) return b;
  return b.replace(/\b(fp|bp)(sc|hdc|dc|tr|dtr)\b/g, (_, side: string) => `${side}${post}`);
}

/** Short human summary of the parameters a round ended up with (used by the results table). */
export function paramSummary(r: Pick<GeneratedRound, 'motif' | 'params' | 'repeats'>): string {
  return plainSentence(r.motif, r.params, r.repeats ?? 1);
}

/** A round's shape badge, hedged when the round is only flat after blocking or on loose loops. */
export function RoundShapeBadge({ r }: { r: Pick<GeneratedRound, 'class' | 'afterBlocking' | 'slackOnly'> }) {
  if (r.class === 'n/a') return null;
  if (r.afterBlocking) return <ShapeBadge shape="flat" qualifier="after-blocking" />;
  if (r.slackOnly) return <ShapeBadge shape="flat" qualifier="loose-loops" />;
  return <ShapeBadge shape={r.class} />;
}

/** A round that cups or ruffles although it was not meant to. */
const offFlat = (r?: Pick<GeneratedRound, 'class' | 'aim'>): boolean => !!r && (r.class === 'cup' || r.class === 'ruffle') && r.aim !== r.class;

export interface LayerBuilderProps {
  layers: Layer[];
  spec: DoilySpec;
  plan: Plan;
  result: GenerateResult;
  params: ParamSet;
  selected: number | null;
  onSelect: (i: number | null) => void;
  onChange: (layers: Layer[], label: string) => void;
  /** Open the "add a round" panel. */
  onAdd: () => void;
  /** Net yarn per graph round, metres (core/yarn, the user's yarn): "this round ≈ 1.2 m". */
  yarnPerRound?: number[];
  yarnUnits?: YarnUnits;
  /** Rounds offered in a layer's round menu (default: the doily motifs). */
  order?: MotifId[];
  /** Round inserted by "insert a round after this one" (default: a chain-loop mesh). */
  insertMotif?: MotifId;
  /**
   * Colour of a generated round (mandala mode): shown as the round's number disc, prominently;
   * with `swatchPicker` the disc is a button that opens the picker under the layer.
   */
  roundColor?: (round: GeneratedRound) => { hex: string; ink: string; name: string } | undefined;
  swatchPicker?: (layer: number, close: () => void) => ReactNode;
  /** Every round is one line (name, trouble if there is any, width); what it is made of opens with its numbers. */
  lines?: boolean;
  /** The design asked for is still being made: a round that is not in `result` yet is on its way. */
  waiting?: boolean;
}

function NumDisc({ r, color, onClick, open, label }: { r?: GeneratedRound; color?: { hex: string; ink: string; name: string }; onClick?: () => void; open?: boolean; label?: string }) {
  const style = color ? { background: color.hex, color: color.ink } : undefined;
  if (onClick) {
    return (
      <button type="button" className="dz-num dz-num--swatch" style={style} onClick={onClick} aria-expanded={open}
        aria-label={`${label ?? 'Round'} colour: ${color?.name ?? 'none'} — change`} title={color ? `${color.name} — tap to change` : undefined}>
        {r?.number ?? '–'}
      </button>
    );
  }
  return <span className="dz-num" data-colored={!!color} style={style} aria-hidden="true" title={color?.name}>{r?.number ?? '–'}</span>;
}

export function LayerBuilder({ layers, spec, plan, result, params, selected, onSelect, onChange, onAdd, yarnPerRound, yarnUnits = 'metric', order, insertMotif, roundColor, swatchPicker, lines, waiting }: LayerBuilderProps) {
  const copy = useCopy();
  const [picking, setPicking] = useState<number | null>(null);
  const made = (i: number) => result.rounds.filter((r) => r.source === i);
  /** yarn of a layer: its main round and the rounds added for it */
  const layerYarn = (outs: GeneratedRound[]) => {
    if (!yarnPerRound?.length || !outs.length) return undefined;
    let m = 0;
    for (const r of outs) m += yarnPerRound[r.number - 1] ?? 0;
    return m > 0 ? m : undefined;
  };
  return (
    <div className="dz-stack" data-lines={lines || undefined}>
      <ol className="dz-rounds" aria-label="Rounds, from the centre out">
        {layers.map((ly, i) => {
          const outs = made(i);
          const main = outs.find((r) => !r.auto);
          const autos = outs.filter((r) => r.auto);
          const isOpen = selected === i;
          const anyAuto = main ? MOTIFS[ly.motif].params.some((d) => d.key in main.params && !(d.key in (ly.params ?? {}))) : false;
          const flags = main && (
            <>
              {ly.locked && !lines && <Badge tone="outline"><LockIcon size={12} /> locked</Badge>}
              {main.doubled && <Badge tone="info">×2 repeats</Badge>}
              {main.span && main.span > 1 && <Badge tone="info">{outs.filter((r) => !r.auto).length} rounds</Badge>}
              {MOTIFS[ly.motif].credit && <Badge tone="outline" title={`After ${MOTIFS[ly.motif].credit!.book}, ${MOTIFS[ly.motif].credit!.year}`}>{MOTIFS[ly.motif].credit!.year}</Badge>}
              {MOTIFS[ly.motif].zone && <Badge tone="outline" title={MOTIFS[ly.motif].after}>{MOTIFS[ly.motif].zone}</Badge>}
              {main.regroupedFrom && <Badge tone="info">{main.regroupedFrom} → {main.repeats} repeats</Badge>}
            </>
          );
          const sum = main ? <>{copy(plainSentence(main.motif, main.params, main.repeats))}{anyAuto ? <span className="dz-why"> — chosen to lie flat</span> : <span className="dz-why"> — your numbers</span>}</> : waiting ? 'being worked out…' : 'could not be placed';
          const yarn = layerYarn(outs), off = outs.find((r) => !r.auto && offFlat(r));
          const name = `Round ${main?.number ?? i + 1}: ${MOTIFS[ly.motif].label}`;
          return (
            <li key={i} className="dz-round" data-open={isOpen} data-locked={!!ly.locked}>
              {autos.map((a) => (
                <div key={a.number} className="dz-auto" title="Added automatically so the next motif has something to work into">
                  <NumDisc r={a} color={roundColor?.(a)} />
                  {!lines && <RoundGlyph entries={a.entries} repeats={a.repeats} tone={a.class === 'flat' ? 'flat' : 'off'} size={44} />}
                  <span>{MOTIFS[a.motif].label} <span className="muted">— added: {MOTIFS[ly.motif].label.toLowerCase()} {REASON[a.autoReason ?? 'spaces']}</span></span>
                  {!lines ? <RoundShapeBadge r={a} /> : offFlat(a) && <RoundShapeBadge r={a} />}
                </div>
              ))}
              <div className="dz-round__row">
                <NumDisc r={main} color={main ? roundColor?.(main) : undefined} open={picking === i} label={`Round ${main?.number ?? i + 1}`}
                  onClick={swatchPicker ? () => setPicking(picking === i ? null : i) : undefined} />
                <button type="button" className="dz-round__main" onClick={() => onSelect(isOpen ? null : i)} aria-expanded={isOpen} aria-label={!lines ? name : `${name}, ${main ? `${cm(2 * main.r)} across` : waiting ? 'being worked out' : 'could not be placed'}${off ? `, ${off.class === 'cup' ? 'cups' : 'ruffles'}` : ''}${ly.locked ? ', locked' : ''}`}>
                  {lines ? (
                    <>
                      <span className="dz-round__name">{copy(MOTIFS[ly.motif].label)}</span>
                      {ly.locked && <span className="dz-round__lock"><LockIcon size={14} /></span>}
                      {off && <RoundShapeBadge r={off} />}
                      <span className="dz-round__dia">{main ? cm(2 * main.r) : sum}</span>
                    </>
                  ) : (
                    <>
                      {main && <RoundGlyph entries={(outs.filter((r) => !r.auto).pop() ?? main).entries} repeats={main.repeats} tone={main.class === 'flat' && !main.slackOnly ? 'flat' : 'off'} />}
                      <span className="dz-round__text">
                        <span className="dz-round__top">
                          <span className="dz-round__name">{copy(MOTIFS[ly.motif].label)}</span>
                          {main && <RoundShapeBadge r={main} />}
                          {flags}
                        </span>
                        <span className="dz-round__sum">{sum}</span>
                      </span>
                      {main && (
                        <span className="dz-round__side">
                          <span className="dz-round__dia" title="Running diameter after this round">{cm(2 * main.r)}</span>
                          {yarn !== undefined && <span className="dz-round__yarn small muted" title="Yarn for this round (and any round added for it), your yarn">this round ≈ {formatLength(yarn, yarnUnits)}</span>}
                        </span>
                      )}
                    </>
                  )}
                </button>
              </div>
              {picking === i && swatchPicker && <div className="dz-swatchpick">{swatchPicker(i, () => setPicking(null))}</div>}
              {lines && isOpen && !main && !waiting && (
                <div className="dz-params">
                  <p className="dz-blurb">There is no way to work this round here, so the pattern leaves it out. Another round before it, or other repeats, may make room for it.</p>
                  <Button size="sm" icon="trash" className="dz-addbtn" onClick={() => { onChange(removeLayer(layers, i), 'remove round'); onSelect(null); }}>Remove this round</Button>
                </div>
              )}
              {isOpen && main && (
                <LayerDetail
                  head={lines && (
                    <div className="dz-round__about">
                      <RoundGlyph entries={(outs.filter((r) => !r.auto).pop() ?? main).entries} repeats={main.repeats} tone={main.class === 'flat' && !main.slackOnly ? 'flat' : 'off'} />
                      <div><p>{sum}</p><p className="dz-round__top"><RoundShapeBadge r={main} />{flags}{yarn !== undefined && <span className="dz-round__yarn small muted">this round ≈ {formatLength(yarn, yarnUnits)}</span>}</p></div>
                    </div>
                  )}
                  i={i} layers={layers} spec={spec} plan={plan} result={result} main={main} params={params} onChange={onChange} onSelect={onSelect}
                  order={order} insertMotif={insertMotif}
                />
              )}
            </li>
          );
        })}
      </ol>
      <Button variant="primary" icon="plus" className="dz-addbtn" onClick={onAdd}>{layers.length ? 'Add a round' : 'Start with a centre'}</Button>
    </div>
  );
}

/** A mandala layer's hand-tapped colour survives edits of its numbers and round. */
const keepColor = (ly: Layer): { color?: string } => {
  const c = (ly as Layer & { color?: string }).color;
  return c ? { color: c } : {};
};

function LayerDetail({
  head, i, layers, spec, plan, result, main, params, onChange, onSelect, order = MOTIF_ORDER, insertMotif = 'mesh',
}: { /** what the closed line does not say */ head?: ReactNode; i: number; layers: Layer[]; spec: DoilySpec; plan: Plan; result: GenerateResult; main: GeneratedRound; params: ParamSet; onChange: LayerBuilderProps['onChange']; onSelect: LayerBuilderProps['onSelect']; order?: MotifId[]; insertMotif?: MotifId }) {
  const copy = useCopy();
  const ly = layers[i];
  const m = MOTIFS[ly.motif];
  const planIndex = main.number - 1;
  const ex = useMemo(() => explainRound(spec, params, planIndex, plan), [spec, params, planIndex, plan]);
  const fixes = useMemo(() => fixesFor(spec, params, planIndex, plan), [spec, params, planIndex, plan]);
  const budget = flatBudget(main.r, main.repeats, params);
  const prev = result.rounds[planIndex - 1];
  const canDouble = !!ly.double || (!!prev && i > 0 && !!halveEntries(prev.entries));
  // the order rules of the zone grammar: from here the repeats rise ×1.5 or ×2 (or a coarser count returns)
  const below = main.regroupedFrom ?? main.repeats / (ly.double ? 2 : 1);
  const regroupTo = prev && i > 0 && !ly.double
    ? [below * 1.5, below * 2, below / 2].filter((t) => Number.isInteger(t) && t >= 3 && t <= MAX_REPEATS && (t === ly.regroup || !!regroupEntries(prev.entries, below, t)))
    : [];
  const leaning = (id: MotifId) => !!MOTIFS[id].leans && spec.mirror !== false;
  const set = (next: Layer, label: string) => onChange(layers.map((r, j) => (j === i ? next : r)), label);
  const setParam = (key: string, v: ParamValue | undefined) => {
    const p = { ...(ly.params ?? {}) };
    if (v === undefined) delete p[key]; else p[key] = v;
    set({ ...ly, params: p }, v === undefined ? `${key} back on auto` : `set ${key}`);
  };
  return (
    <div className="dz-params">
      {head}
      <p className="dz-blurb">{copy(layerBlurb(ly.motif, main.params).replace(/`/g, ''))}</p>
      {creditLine(ly.motif)}
      {m.zone && <p className="dz-zone">Zone: {m.zone.toLowerCase()} — {m.after}{m.leans && spec.mirror !== false ? ' · leans one way: turn mirror symmetry off to use it as designed' : ''}</p>}
      <div className="dz-detail__tools" role="group" aria-label={`Round ${main.number} tools`}>
        <IconButton icon="chevron-left" className="dz-up" label="Move inwards" disabled={i < 2} onClick={() => { onChange(moveLayer(layers, i, -1), 'move round'); onSelect(i - 1); }} />
        <IconButton icon="chevron-right" className="dz-down" label="Move outwards" disabled={i < 1 || i >= layers.length - 1} onClick={() => { onChange(moveLayer(layers, i, 1), 'move round'); onSelect(i + 1); }} />
        <IconButton icon="copy" label="Duplicate this round" disabled={i < 1} onClick={() => { onChange(duplicateLayer(layers, i), 'duplicate round'); onSelect(i + 1); }} />
        <IconButton icon="plus" label={`Insert a ${MOTIFS[insertMotif].label.toLowerCase()} after this one`} onClick={() => { onChange(insertLayer(layers, i + 1, [{ motif: insertMotif }]), 'insert round'); onSelect(i + 1); }} />
        <button
          type="button" className="dz-lock" aria-pressed={!!ly.locked}
          onClick={() => onChange(ly.locked ? unlockLayer(layers, i) : lockLayer(layers, i, main.params), ly.locked ? 'unlock' : 'lock')}
          title="A locked layer keeps its numbers when the other layers are worked out again or changed"
        >
          <LockIcon size={16} open={!ly.locked} /> {ly.locked ? 'Locked' : 'Lock numbers'}
        </button>
        <span className="spacer" />
        <IconButton icon="trash" label="Remove this round" disabled={i === 0 && layers.length > 1} onClick={() => { onChange(removeLayer(layers, i), 'remove round'); onSelect(null); }} />
      </div>
      {i === 0 && (ly.motif === 'centre' || ly.motif === 'hub') && (
        <Select label="Centre" value={ly.motif} onChange={(e) => set({ ...keepColor(ly), motif: e.target.value as MotifId, locked: false }, 'change centre')}>
          <option value="centre">{MOTIFS.centre.label} (into a ring)</option>
          <option value="hub">{MOTIFS.hub.label} — a zone: disc, ring with picots, ring in ring, rosette, parts, whorl</option>
        </Select>
      )}
      {i > 0 && (
        <Select label={order === MOTIF_ORDER ? 'Kind of round' : 'Round'} value={ly.motif} onChange={(e) => set({ ...keepColor(ly), motif: e.target.value as MotifId, locked: false, ...(ly.regroup ? { regroup: ly.regroup } : {}) }, 'change motif')}>
          {order === MOTIF_ORDER ? (
            <>
              <optgroup label="Kinds of round">{order.filter((id) => id !== 'centre').map((id) => <option key={id} value={id}>{copy(MOTIFS[id].label)}</option>)}</optgroup>
              <optgroup label="Vintage techniques (from old pattern books)">{[...VINTAGE_ORDER, ...CATALOGUE_ORDER, ...CATALOGUE3_LAYERS].map((id) => <option key={id} value={id}>{copy(MOTIFS[id].label)} — after {MOTIFS[id].credit!.book.replace(/^The /, '').split(/[:(]/)[0].trim()}</option>)}</optgroup>
            </>
          ) : <optgroup label="Mandala rounds">{order.filter((id) => id !== 'centre').map((id) => <option key={id} value={id}>{copy(MOTIFS[id].label)}</option>)}</optgroup>}
          {ZONE_GROUPS.map((g) => (
            <optgroup key={g.zone} label={`Zone · ${g.zone}`}>
              {g.motifs.filter((id) => id !== 'centre' && id !== 'hub').map((id) => (
                <option key={id} value={id} disabled={leaning(id as MotifId) && ly.motif !== id}>
                  {copy(MOTIFS[id as MotifId].label)}{MOTIFS[id as MotifId].after ? ` — ${MOTIFS[id as MotifId].after}` : ''}{leaning(id as MotifId) ? ' (mirror off only)' : ''}
                </option>
              ))}
            </optgroup>
          ))}
        </Select>
      )}

      <div className="dz-sizing" aria-label="Automatic sizing">
        <div className="dz-sizing__head">
          <span className="dz-label">Numbers</span>
          <span className="small muted">Auto: the app picks the number that lies flattest. Tap another one to use it.</span>
        </div>
        {ex?.params.map((p) => {
          const def = m.params.find((d) => d.key === p.key)!;
          const fixed = ly.params?.[p.key];
          return (
            <div key={p.key} className="dz-param" data-auto={p.auto}>
              <div className="dz-param__head">
                <span className="dz-param__label">{p.label}</span>
                <label className="dz-auto-toggle">
                  <input type="checkbox" checked={p.auto} disabled={ly.locked} onChange={(e) => setParam(p.key, e.target.checked ? undefined : p.chosen)} />
                  <span>Auto</span>
                </label>
                {!p.auto && (
                  <select className="ui-select dz-param__sel" aria-label={p.label} value={String(fixed ?? p.chosen)} disabled={ly.locked}
                    onChange={(e) => setParam(p.key, typeof def.values[0] === 'number' ? Number(e.target.value) : e.target.value)}>
                    {def.values.map((v) => <option key={String(v)} value={String(v)}>{copy(fmt(ly.motif, p.key, v))}</option>)}
                  </select>
                )}
              </div>
              <div className="dz-alts" role="list" aria-label={`${p.label}: alternatives and their flatness`}>
                {p.alts.map((a) => (
                  <button
                    key={String(a.value)} type="button" role="listitem" className="dz-alt" data-chosen={a.chosen} data-cls={a.cls} data-loose={a.loose}
                    disabled={ly.locked || a.chosen}
                    title={a.cls === 'flat' ? (a.loose ? 'flat only with loose / taut loops' : 'lies flat') : a.cls === 'cup' ? 'would cup' : 'would ruffle'}
                    onClick={() => setParam(p.key, a.value)}
                  >
                    <span>{copy(a.label)}</span> <span className="dz-alt__e">→ {pct(a.e)}</span>{a.chosen && <span aria-label="chosen"> ✓</span>}
                  </button>
                ))}
              </div>
            </div>
          );
        })}
        {fixes.length > 0 && (
          <div className="dz-fixes" role="group" aria-label="Fixes">
            <span className="small">{plainFlatness(main.message)}</span>
            {fixes.map((f) => (
              <Button key={f.key} size="sm" variant="primary" onClick={() => {
                if (f.value === 'auto') set({ ...keepColor(ly), motif: ly.motif, ...(ly.double ? { double: true } : {}) }, 'fix');
                else setParam(f.key, f.value);
              }}>{f.text} ({pct(f.e)})</Button>
            ))}
          </div>
        )}
        {!fixes.length && <p className="dz-msg small muted">{plainFlatness(main.message)} Estimated excess {pct(main.e)} (from typical stitch sizes).</p>}
        <p className="dz-budget small"><strong>Next round:</strong> {budget.text}</p>
      </div>

      {i > 0 && (regroupTo.length > 0 || ly.regroup !== undefined) && (
        <label className="dz-regroup ui-field">
          <span className="ui-field__label"><span>Repeats from this round</span></span>
          <select className="ui-select" value={String(ly.regroup ?? '')} disabled={ly.locked}
            onChange={(e) => { const v = Number(e.target.value); const { regroup: _r, ...rest } = ly; set(v ? { ...rest, regroup: v } : rest, 'regroup repeats'); }}>
            <option value="">keep {below}</option>
            {regroupTo.map((t) => <option key={t} value={t}>{below} → {t} ({t === below * 1.5 ? '×1.5' : t === below * 2 ? '×2' : 'fewer again'})</option>)}
          </select>
          <span className="small muted">From a round on there may be twice as many repeats, or one and a half times as many, or fewer again. Offered where the round below can be divided that way.</span>
        </label>
      )}
      {i > 0 && (
        <label className="dz-double" data-disabled={!canDouble}>
          <input type="checkbox" checked={!!ly.double} disabled={!canDouble} onChange={(e) => set({ ...ly, double: e.target.checked || undefined }, 'double repeats')} />
          <span>
            <strong>Double the repeats from this round outward</strong> ({main.repeats / (ly.double ? 2 : 1)} → {(main.repeats / (ly.double ? 2 : 1)) * 2})
            <span className="small muted"> {canDouble
              ? 'Each repeat of the round below is split in two; every later round is worked twice as often, with stitch counts kept consistent.'
              : 'Needs the round below to have 2, 4… identical groups per repeat (set its groups per repeat to 2 first).'}</span>
          </span>
        </label>
      )}
      {Object.keys(ly.params ?? {}).length > 0 && !ly.locked && (
        <Button size="sm" variant="ghost" onClick={() => set({ ...keepColor(ly), motif: ly.motif, ...(ly.double ? { double: true } : {}) }, 'reset to auto')}>Put every number back on auto</Button>
      )}
    </div>
  );
}
