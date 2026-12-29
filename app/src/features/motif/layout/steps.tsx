// The settings of a layout, each the inside of a group on its page: the size, how the motifs lie, which motifs go where (and whether their
// edges fit), the colours (palette, colourways, where each goes, by hand), the joining, the border, motifs left out.
import { useMemo, useState, type ReactNode } from 'react';
import { usePageWords } from '@/app/pageTerms';
import { BLANKET_SIZES, NEAR, PALETTES } from '@/core/blanket';
import { SIDES_OF, type MotifColor, type MotifDesign } from '@/core/motif/types';
import {
  acrossDown, BORDER_BY_KIND, BORDER_ROUNDS, COLORWAY_GENS, JOIN_METHODS, TILINGS, TILING_BY_ID, adoptDesignColors,
  designKeys, generateColorways, isSample, nextKey, resolveColors, suggestLayouts,
  type BlockRule, type BorderRoundKind, type ColorwayGen, type ColorwayGenKind, type KindAssign, type LayoutPlan, type LayoutSpec,
  type PlacementRule, type ProjectColorway, type Region, type TilingId,
} from '@/core/motif/layout';
import { Badge, Button, Icon, IconButton, Input, NumberField, SegmentedControl, Slider, Toggle } from '@/ui';
import { inUnits, missWords } from '@/features/shared/sizeWords';
import { betterMotifCm, planSentence, planSize } from './sizeWords';
import { MotifGlyph } from './MotifGlyph';
import type { CheckState } from './projectCheck';
import { TilingIcon } from './TilingIcon';
import { SeedNote } from '@/features/designer/contract';
import { PLACEMENTS, fmt, plainly } from './words';

export type Commit = (next: LayoutSpec | ((prev: LayoutSpec) => LayoutSpec)) => void;
export type Tool = 'inspect' | 'paint' | 'mask';
export type Overlays = { order: boolean; arrows: boolean; seams: boolean };
export interface Brush { design?: string; colorway?: string }
export interface MotifEditRequest { matchSideMm: number; stitchesPerSide: number; matchTo: string; reason: string }

export function Chips<T extends string | number>({ value, options, onChange, label, className }: { value: T; options: { value: T; label: ReactNode; title?: string }[]; onChange: (v: T) => void; label: string; className?: string }) {
  return (
    <div className={`ml-chips ${className ?? ''}`} role="group" aria-label={label}>
      {options.map((o) => <button key={String(o.value)} type="button" className="ml-chip" aria-pressed={o.value === value} title={o.title} onClick={() => onChange(o.value)}>{o.label}</button>)}
    </div>
  );
}

export function FieldLabel({ children, aside }: { children: ReactNode; aside?: ReactNode }) {
  return <span className="ui-field__label"><span>{children}</span>{aside}</span>;
}

export function ColorSelect({ palette, value, onChange, label }: { palette: MotifColor[]; value: string; onChange: (k: string) => void; label: string }) {
  const c = palette.find((p) => p.key === value);
  return (
    <select className="ui-select ml-colsel" aria-label={label} value={value} onChange={(e) => onChange(e.target.value)} style={{ borderLeft: `14px solid ${c?.hex ?? '#ccc'}` }}>
      {palette.map((p) => <option key={p.key} value={p.key}>{p.key} · {p.name}</option>)}
      {!c && <option value={value}>{value}</option>}
    </select>
  );
}

/* ------------------------------------------------------------------ helpers */

/** Switch tiling, carrying the main motif over when its shape fits. */
export function switchTiling(spec: LayoutSpec, id: TilingId, designs: MotifDesign[]): LayoutSpec {
  const t = TILING_BY_ID[id];
  const oldMain = TILING_BY_ID[spec.tiling].kinds.find((k) => k.role === 'main')!;
  const main = t.kinds.find((k) => k.role === 'main')!;
  const prev = spec.kinds[oldMain.id];
  const kinds: LayoutSpec['kinds'] = {};
  const fits = (a?: KindAssign, shape?: string) => a?.designs.every((u) => { const d = designs.find((x) => x.id === u.id); return !d || shape === 'any' || d.shape === shape; });
  if (prev && fits(prev, main.shape)) kinds[main.id] = prev;
  for (const k of t.kinds) if (k.id !== main.id && spec.kinds[k.id] && fits(spec.kinds[k.id], k.shape)) kinds[k.id] = spec.kinds[k.id];
  let region: Region = spec.region;
  if ((region.kind === 'hex' || region.kind === 'diamond') && !t.regions.includes(region.kind)) region = { kind: 'rect', cols: region.n * 2, rows: region.n * 2 };
  if (id === 'bunting') region = { kind: 'rect', cols: region.kind === 'rect' ? Math.max(4, region.cols) : 10, rows: 1 };
  if (id === 'strip' && region.kind === 'rect' && region.rows > 3) region = { kind: 'rect', cols: Math.max(region.cols, 10), rows: 1 };
  const join = id === 'bunting' ? { ...spec.join, method: 'cord' as const } : spec.join.method === 'cord' ? { ...spec.join, method: 'sc-ridge' as const } : spec.join;
  return { ...spec, tiling: id, kinds, region, options: { straighten: t.straightenDefault, gapMm: id === 'bunting' ? 40 : undefined }, mask: [], paint: {}, join, border: id === 'bunting' ? { ...spec.border, enabled: false } : spec.border };
}

/* ------------------------------------------------------------------ the size */

export function SizeStep({ spec, commit, plan }: { spec: LayoutSpec; commit: Commit; plan: LayoutPlan }) {
  const t = plan.tiling, edit = (p: Partial<LayoutSpec>) => commit((s) => ({ ...s, ...p })), { units } = spec, rk = spec.region.kind;
  const fromU = (v: number) => (units === 'cm' ? v : v * 2.54);
  const wish = spec.region as { kind: 'size'; widthCm: number; heightCm: number }; // read only where the region is a size
  const sized = planSize(plan), far = !!sized.wish && sized.off > NEAR;
  const better = useMemo(() => (far ? betterMotifCm(plan, NEAR) : undefined), [plan, far]);
  // the flat-top honeycomb is laid out turned a quarter: its `cols` lie one under another
  const [acrossKey, downKey] = t.id === 'hex-flat' ? (['rows', 'cols'] as const) : (['cols', 'rows'] as const);
  const setRegionKind = (k: Region['kind']) => {
    if (k === rk) return;
    const r = plan.region;
    if (k === 'rect') edit({ region: r.kind === 'rect' ? r : { kind: 'rect', cols: 2 * r.n, rows: 2 * r.n } });
    else if (k === 'size') edit({ region: { kind: 'size', widthCm: Math.round(plan.size.widthMm / 10), heightCm: Math.round(plan.size.heightMm / 10) } });
    else edit({ region: { kind: k, n: 3 } });
  };
  return (
    <div className="ml-stack">
      {t.regions.length > 1 && (
        <SegmentedControl<Region['kind']> label="Set by" className="ml-seg" value={rk} onChange={setRegionKind}
          options={t.regions.map((k) => ({ value: k, label: k === 'rect' ? 'How many' : k === 'size' ? 'Finished size' : k === 'hex' ? 'Hexagon' : 'Diamond' }))} />
      )}
      {spec.region.kind === 'rect' && (
        <div className="ml-two">
          <Stepper label={t.id === 'bunting' ? 'Pennants' : 'Across'} min={1} max={t.id === 'bunting' ? 30 : 40} value={spec.region[acrossKey]} onChange={(n) => edit({ region: { ...(spec.region as { kind: 'rect'; cols: number; rows: number }), [acrossKey]: n } })} />
          {t.id !== 'bunting' && t.id !== 'rows' && <Stepper label="Down" min={1} max={40} value={spec.region[downKey]} onChange={(n) => edit({ region: { ...(spec.region as { kind: 'rect'; cols: number; rows: number }), [downKey]: n } })} />}
        </div>
      )}
      {(spec.region.kind === 'hex' || spec.region.kind === 'diamond') && (
        <Stepper label={spec.region.kind === 'hex' ? 'Rings round the centre' : 'Motifs per side'} min={1} max={12} value={spec.region.n} onChange={(n) => edit({ region: { kind: (spec.region as { kind: 'hex' | 'diamond' }).kind, n } })} />
      )}
      {t.id === 'rows' && <RowsEditor spec={spec} edit={edit} />}
      {spec.region.kind === 'size' && (<>
        <div className="ml-sizes" role="group" aria-label="Usual sizes">
          {BLANKET_SIZES.slice(0, 7).map((s) => (
            <button key={s.id} type="button" className="ml-size" aria-pressed={spec.region.kind === 'size' && spec.region.widthCm === s.widthCm && spec.region.heightCm === s.heightCm} title={s.note}
              onClick={() => edit({ region: { kind: 'size', widthCm: s.widthCm, heightCm: s.heightCm } })}>
              <span className="ml-size__name">{s.name}</span>
              <span className="ml-size__dim">{units === 'cm' ? `${s.widthCm} × ${s.heightCm}` : `${s.widthIn} × ${s.heightIn}″`}</span>
            </button>
          ))}
        </div>
        <div className="ml-dims">
          {(['widthCm', 'heightCm'] as const).map((k) => (
            <label key={k} className="ui-field"><FieldLabel>{k === 'widthCm' ? 'Width' : 'Length'} ({units})</FieldLabel>
              <NumberField value={wish[k] / (units === 'cm' ? 1 : 2.54)} unit={units} min={units === 'cm' ? 5 : 2} max={units === 'cm' ? 400 : 157}
                onChange={(v) => v && edit({ region: { ...wish, [k]: fromU(v) } })} />
            </label>
          ))}
        </div>
      </>)}
      <div className="ml-achieved" aria-live="polite">
        <span>Finished</span>
        <b>{fmt(plan.size.widthMm, units, 1)} × {fmt(plan.size.heightMm, units, 1)}</b>
        <span className="muted">
          {plan.region.kind === 'rect' ? acrossDown(t.id, plan.region).join(' × ') : `${plan.region.kind === 'hex' ? 'hexagon' : 'diamond'} of ${plan.region.n}`} · {plan.totals.pieces} pieces
          {plan.size.borderMm ? ` · with ${fmt(plan.size.borderMm, units, 1)} of border` : ''}
        </span>
        <span>{planSentence(plan, units)}</span>
        {far && <span>That is {missWords(sized.now, sized.wish!, units, NEAR)} than you asked for: whole motifs of this size come no nearer.{better ? ` Motifs of about ${inUnits(better.cm, units, 1)} ${units} would, ${better.across} across and ${better.down} down: set the size of the motif under “One square”.` : ''}</span>}
      </div>
      <Slider label="The same again" min={1} max={4} value={spec.copies} onChange={(copies) => edit({ copies })} format={(v) => (v === 1 ? 'one piece' : `${v} pieces`)} hint="Two make the front and back of a cushion." />
      <div className="ml-btns">
        <span className="ds-small">Sizes shown in</span>
        <SegmentedControl<'cm' | 'in'> label="Units" value={units} onChange={(u) => edit({ units: u })} options={[{ value: 'cm', label: 'cm' }, { value: 'in', label: 'inches' }]} />
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ how they lie */

export function TilingStep({ spec, commit, plan, designs }: { spec: LayoutSpec; commit: Commit; plan: LayoutPlan; designs: MotifDesign[] }) {
  const t = plan.tiling, edit = (p: Partial<LayoutSpec>) => commit((s) => ({ ...s, ...p }));
  const sug = useMemo(() => suggestLayouts(designs.filter((d) => d.part !== 'half' && d.part !== 'quarter'), spec.region.kind === 'size' ? { widthCm: spec.region.widthCm, heightCm: spec.region.heightCm } : {}).slice(0, 6), [designs, spec.region]);
  return (
    <div className="ml-stack">
      <div className="ml-tilings" role="group" aria-label="How they lie">
        {TILINGS.map((x) => (
          <button key={x.id} type="button" aria-pressed={x.id === spec.tiling} className="ml-tiling" title={x.blurb} onClick={() => commit((s) => switchTiling(s, x.id, designs))}>
            <TilingIcon id={x.id} />
            <span className="ml-tiling__name">{x.name}</span>
          </button>
        ))}
      </div>
      <p className="ds-small">{t.blurb} {t.joinNote}</p>
      {t.straighten && <Toggle label={t.straighten} checked={!!(spec.options.straighten ?? t.straightenDefault)} onChange={(straighten) => edit({ options: { ...spec.options, straighten }, mask: [] })} />}
      {t.fillersOption && <Toggle label={t.fillersOption} checked={!!spec.options.fillers} onChange={(fillers) => edit({ options: { ...spec.options, fillers } })} />}
      {t.family === 'circle' && <Toggle label="Join at picots (picot-edged circles and fillers, joined as you go)" checked={spec.options.fillerJoins === 'picots'} onChange={(on) => { const { fillerJoins: _f, ...rest } = spec.options; edit({ options: on ? { ...rest, fillerJoins: 'picots' } : rest }); }} />}
      {t.id === 'bunting' && <Slider label="Gap between pennants" min={0} max={150} step={5} value={spec.options.gapMm ?? 40} onChange={(gapMm) => edit({ options: { ...spec.options, gapMm } })} format={(v) => fmt(v, spec.units, 1)} />}
      {sug.length > 0 && (
        <details className="ptr-fold">
          <summary><b>What suits your motifs</b> <span>{sug.length} ways</span></summary>
          <div className="ptr-fold__body ml-sugg">
            {sug.map((x) => (
              <button key={x.id} type="button" className="ml-sugg__item" onClick={() => commit((s) => ({ ...s, tiling: x.tiling, region: x.region, options: x.options, kinds: x.kinds, mask: [], paint: {}, template: undefined }))}>
                <TilingIcon id={x.tiling} size={34} />
                <span><b>{x.name}</b><span className="small muted"> {plainly(x.why)}</span></span>
              </button>
            ))}
          </div>
        </details>
      )}
    </div>
  );
}

/** Motifs that are left out: a shaped throw, a hole, steps. */
export function OutStep({ spec, commit, tool, setTool }: { spec: LayoutSpec; commit: Commit; tool: Tool; setTool: (t: Tool) => void }) {
  return (
    <div className="ml-stack">
      <p className="ds-small">For a shaped throw, a hole or steps: press the button, then tap motifs on the picture to leave them out. Tap again to bring one back.</p>
      <div className="ml-btns">
        <Button size="sm" icon="grid" variant={tool === 'mask' ? 'primary' : 'default'} onClick={() => setTool(tool === 'mask' ? 'inspect' : 'mask')}>{tool === 'mask' ? 'Done' : 'Choose them on the picture'}</Button>
        {spec.mask.length > 0 && <Button size="sm" variant="ghost" onClick={() => commit((s) => ({ ...s, mask: [] }))}>Bring all {spec.mask.length} back</Button>}
      </div>
    </div>
  );
}

function RowsEditor({ spec, edit }: { spec: LayoutSpec; edit: (p: Partial<LayoutSpec>) => void }) {
  const rows = spec.options.rowDefs?.length ? spec.options.rowDefs : [{ count: 5, offset: 0 }, { count: 4, offset: 1 }, { count: 5, offset: 0 }];
  const set = (r: typeof rows) => edit({ options: { ...spec.options, rowDefs: r } });
  return (
    <div className="ui-field">
      <FieldLabel aside={<Button size="sm" variant="ghost" icon="plus" onClick={() => set([...rows, { ...rows[rows.length - 1] }])}>Row</Button>}>Rows: how many, and shifted by how many halves</FieldLabel>
      <ol className="ml-rows">
        {rows.map((r, i) => (
          <li key={i}>
            <span className="ml-rows__n">{i + 1}</span>
            <NumberField type="number" integer min={1} max={40} aria-label={`Motifs in row ${i + 1}`} value={r.count} onChange={(v) => v && set(rows.map((x, j) => (j === i ? { ...x, count: v } : x)))} />
            <NumberField type="number" integer min={0} max={20} aria-label={`Shift of row ${i + 1}`} value={r.offset} onChange={(v) => v !== undefined && set(rows.map((x, j) => (j === i ? { ...x, offset: v } : x)))} />
            {rows.length > 1 && <IconButton icon="close" label={`Remove row ${i + 1}`} onClick={() => set(rows.filter((_, j) => j !== i))} />}
          </li>
        ))}
      </ol>
    </div>
  );
}

/* ------------------------------------------------------------------ which motifs */

export interface TrayItem { design: MotifDesign; source: 'current' | 'saved' | 'sample' | 'kept' }

export function MotifsStep({ spec, commit, plan, tray, onEditMotif, check, onSlots }: { spec: LayoutSpec; commit: Commit; plan: LayoutPlan; tray: TrayItem[]; onEditMotif?: (d: MotifDesign, req?: MotifEditRequest) => void; check?: CheckState; onSlots?: (slots: number[]) => void }) {
  const kinds = plan.kinds;
  const [active, setActive] = useState<string>(plan.mainKind);
  const activeDef = kinds.find((k) => k.id === active) ?? kinds[0];
  const want = activeDef?.shape === 'any' ? undefined : activeDef?.shape;
  const assignOf = (k: string): KindAssign | undefined => spec.kinds[k] ?? (k.includes('/') ? undefined : plan.spec.kinds[k]);
  // what the plan actually used (defaults included)
  const used = (k: string) => {
    const a = assignOf(k);
    if (a?.designs.some((u) => plan.designs[u.id])) return a;
    const id = plan.slots.find((s) => s.kind === k && !s.off && plan.placements[s.id]?.design)?.id;
    const d = id !== undefined ? plan.placements[id]!.design : undefined;
    return d ? { designs: [{ id: d, weight: 1, colorways: [] }], blocks: 'checkerboard' as BlockRule } : undefined;
  };
  const setKind = (k: string, a: KindAssign | undefined) => commit((s) => {
    const next = { ...s.kinds };
    if (a && a.designs.length) next[k] = a; else delete next[k];
    return { ...s, kinds: next, paint: {} };
  });
  const add = (d: MotifDesign) => {
    if (!activeDef || !d.id) return;
    const isPart = activeDef.role === 'part';
    const cur = used(activeDef.id);
    let pal = spec.palette;
    const adopt = adoptDesignColors(pal, d);
    if (adopt.palette.length !== pal.length) { pal = adopt.palette; commit((s) => ({ ...s, palette: pal })); }
    const entry = { id: d.id, weight: 1, colorways: [] as ProjectColorway[] };
    if (isPart || !cur || cur.designs.some((u) => u.id === d.id)) setKind(activeDef.id, { designs: [entry], blocks: 'checkerboard' });
    else setKind(activeDef.id, { ...cur, designs: [...cur.designs.filter((u) => plan.designs[u.id]), entry] });
  };
  const replaceIn = (k: string, from: string, to: string) => {
    const a = used(k);
    if (a) setKind(k, { ...a, designs: a.designs.map((u) => (u.id === from ? { ...u, id: to, colorways: [] } : u)) });
  };
  return (
    <div className="ml-stack">
      <div className="ml-tray" role="list" aria-label="Motifs">
        {tray.map(({ design: d, source }) => {
          const fits = !want || d.shape === want;
          const partFits = activeDef?.role === 'part' ? d.part === activeDef.part : d.part !== 'half' && d.part !== 'quarter';
          return (
            <div key={d.id} role="listitem" className="ml-tray__item" data-dim={!fits || !partFits || undefined}>
              <button type="button" className="ml-tray__btn" onClick={() => add(d)} disabled={!fits || !partFits} title={fits ? `Use for ${activeDef?.label.toLowerCase()}` : `Not a ${want}`}>
                <MotifGlyph design={d} size={56} />
                <span className="ml-tray__title">{plainly(d.title)}</span>
                <span className="ml-tray__meta">{(2 * d.edge.apothemMm / 10).toFixed(1)} cm · {d.shape}</span>
                {source === 'sample' && <Badge tone="outline">sample</Badge>}
                {source === 'current' && <Badge tone="accent">yours, now</Badge>}
                {source === 'kept' && <Badge tone="warning">deleted, kept here</Badge>}
              </button>
              {source !== 'sample' && source !== 'kept' && onEditMotif && <button type="button" className="ml-tray__edit" onClick={() => onEditMotif(d)} aria-label={`Change ${d.title}`}>Change it</button>}
              {source === 'kept' && onEditMotif && <button type="button" className="ml-tray__edit" onClick={() => onEditMotif({ ...d, id: undefined })} title="This motif was deleted from My motifs; the layout kept a copy. Open it to save it again.">Restore</button>}
            </div>
          );
        })}
      </div>
      <p className="ds-small">Tap a motif to put it into the place that is marked below. Tap more than one, and they take turns. The one you are working on and your saved ones come first, then samples.</p>
      <div className="ml-kinds">
        {kinds.filter((k) => k.count > 0 || k.role !== 'part').map((k) => {
          const a = used(k.id);
          const isPart = k.role === 'part';
          const explicit = !!spec.kinds[k.id];
          return (
            <div key={k.id} className="ml-kind" data-active={k.id === activeDef?.id || undefined} onClick={() => setActive(k.id)}>
              <div className="ml-kind__head">
                <span className="ml-kind__radio" aria-hidden="true" />
                <button type="button" className="ml-kind__name" aria-pressed={k.id === activeDef?.id} onClick={() => setActive(k.id)}>{k.label}</button>
                <span className="small muted">{k.count} × {k.shape === 'any' ? plan.shape : k.shape}{isPart ? ` part` : ''}</span>
              </div>
              {isPart && !explicit ? (
                <p className="small muted ml-p">Cut from {plainly(plan.designs[used(k.partOf!)?.designs[0]?.id ?? '']?.title ?? 'the main motif')}, reckoned as {Math.round((plan.slots.find((s) => s.kind === k.id)?.fraction ?? 0.5) * 100)} % of it. {tray.some((t) => t.design.part === k.part) ? 'Or tap a half motif above.' : 'How to work a half in rows is under “One square”, “Join”.'}</p>
              ) : (
                <ul className="ml-kind__designs">
                  {(a?.designs ?? []).map((u) => {
                    const d = plan.designs[u.id];
                    if (!d) return null;
                    return (
                      <li key={u.id}>
                        <MotifGlyph design={d} size={30} />
                        <span className="ml-kind__title">{plainly(d.title)}</span>
                        {a!.designs.length > 1 && a!.blocks === 'random' && <input type="range" className="ml-weight" min={1} max={5} value={u.weight} aria-label={`Weight of ${d.title}`} onChange={(e) => setKind(k.id, { ...a!, designs: a!.designs.map((x) => (x.id === u.id ? { ...x, weight: +e.target.value } : x)) })} />}
                        {(a!.designs.length > 1 || explicit) && <IconButton icon="close" label={`Remove ${d.title}`} onClick={(e) => { e.stopPropagation(); setKind(k.id, { ...a!, designs: a!.designs.filter((x) => x.id !== u.id) }); }} />}
                      </li>
                    );
                  })}
                  {!a && <li className="small muted">No motif yet: tap one above.</li>}
                </ul>
              )}
              {a && a.designs.length > 1 && (
                <div className="ml-kind__blocks" onClick={(e) => e.stopPropagation()}>
                  <Chips<BlockRule> label="Blocks" value={a.blocks} onChange={(blocks) => setKind(k.id, { ...a, blocks })}
                    options={[{ value: 'checkerboard', label: 'Checkerboard' }, { value: 'alternate', label: 'Alternate' }, { value: 'rows', label: 'Rows' }, { value: 'columns', label: 'Columns' }, { value: 'medallion', label: 'Centre medallion' }, { value: 'random', label: 'Random' }]} />
                  {a.blocks === 'medallion' && <Slider label="Medallion size" min={1} max={8} value={a.medallion ?? 1} onChange={(m) => setKind(k.id, { ...a, medallion: m })} format={(v) => `${v} ring${v === 1 ? '' : 's'}`} />}
                </div>
              )}
            </div>
          );
        })}
      </div>
      <CompatList plan={plan} tray={tray} onEditMotif={onEditMotif} replace={(from, to) => { for (const k of Object.keys(spec.kinds).concat(plan.kinds.map((x) => x.id))) replaceIn(k, from, to); }} />
      {check && <CompiledCompat plan={plan} spec={spec} commit={commit} check={check} onEditMotif={onEditMotif} onSlots={onSlots} />}
    </div>
  );
}

/**
 * The compiled check of the joins (core/project): a side that does not offer the same join points
 * as its neighbour is a compile error (E_JOIN_MISMATCH) — shown as a verdict with the re-solve fix,
 * and "easing" (≤ 10 %) as an explicit, labelled choice.
 */
function CompiledCompat({ plan, spec, commit, check, onEditMotif, onSlots }: { plan: LayoutPlan; spec: LayoutSpec; commit: Commit; check: CheckState; onEditMotif?: (d: MotifDesign, req?: MotifEditRequest) => void; onSlots?: (slots: number[]) => void }) {
  const c = check.check;
  const easing = !!spec.join.easing;
  const setEasing = (v: boolean) => commit((s) => ({ ...s, join: { ...s.join, easing: v || undefined } }));
  if (!c) return <p className="ds-small">{check.error ? `The joins could not be checked: ${check.error}` : 'Checking the joins stitch for stitch…'}</p>;
  // one row per pair of designs
  const rows = new Map<string, { a?: string; b?: string; slots: number[]; message: string; n: number }>();
  for (const m of c.mismatches) {
    const k = [m.designA, m.designB].sort().join('|');
    const r = rows.get(k) ?? rows.set(k, { a: m.designA, b: m.designB, slots: [], message: m.message, n: 0 }).get(k)!;
    r.n++;
    for (const s of [m.a, m.b]) if (s !== undefined && !r.slots.includes(s)) r.slots.push(s);
  }
  return (
    <div className="ml-compat" aria-label="Joins checked stitch for stitch">
      <span className="ml-label">Joins checked stitch for stitch</span>
      {c.status === 'ok' && <div className="ml-compat__row is-ok"><Badge tone="ok">they fit</Badge><span className="small">Every side has as many stitches to join as its neighbour{easing ? ' (up to 10 % eased in)' : ''}: {c.emit.joins.filter((j) => j.kind !== 'words').length} joins checked.</span></div>}
      {[...rows.values()].map((r, i) => {
        const A = plan.designs[r.a ?? ''], B = plan.designs[r.b ?? ''];
        // re-solve the second design to the first one's stitches per side (the compiler's own fix)
        const fixOf = (X?: MotifDesign, Y?: MotifDesign) => (X && Y && X.id !== Y.id ? { design: Y, to: X } : undefined);
        // change the design that can be changed (a sample is fixed)
        const fix = [fixOf(A, B), fixOf(B, A)].find((f) => f && !isSample(f.design)) ?? fixOf(A, B);
        const want = /re-solve [^,]*? to (\d+)/.exec(r.message);
        return (
          <div key={i} className="ml-compat__row is-mismatch">
            <Badge tone="error">sides differ</Badge>
            <div className="ml-compat__body">
              <button type="button" className="ml-check__err" onClick={() => onSlots?.(r.slots)}><span className="small">{plainly(r.message.replace(/^[^:]*: /, ''))}</span></button>
              <span className="small muted">{r.n} join{r.n === 1 ? '' : 's'} like this. There is no pattern for the whole until they match.</span>
              <div className="row ml-compat__fix">
                {fix && onEditMotif && !isSample(fix.design) && (
                  <Button size="sm" variant="primary" icon="edit" onClick={() => onEditMotif(fix.design, { matchSideMm: fix.to.edge.sideMm, stitchesPerSide: fix.to.edge.stitchesPerSide, matchTo: fix.to.id!, reason: `the join needs ${want?.[1] ?? fix.to.edge.stitchesPerSide} stitches a side` })}>Work {plainly(fix.design.title)} out again with {fix.to.edge.stitchesPerSide} stitches a side</Button>
                )}
                {fix && isSample(fix.design) && <span className="small muted">Samples stay as they are: make a {fix.design.shape} with {fix.to.edge.stitchesPerSide} stitches a side under “One square”.</span>}
              </div>
            </div>
          </div>
        );
      })}
      {(c.status === 'mismatch' || easing) && (
        <label className="ml-easing">
          <Toggle label="Ease the difference in (up to 10 %)" checked={easing} onChange={setEasing} />
          <span className="small muted">Where the sides differ by no more than 10 %, some stitches of the shorter one take two of the longer. The seam is then not stitch for stitch.</span>
        </label>
      )}
    </div>
  );
}

function CompatList({ plan, tray, onEditMotif, replace }: { plan: LayoutPlan; tray: TrayItem[]; onEditMotif?: (d: MotifDesign, req?: MotifEditRequest) => void; replace: (from: string, to: string) => void }) {
  const c = plan.compat;
  if (!c.pairs.length && !c.shapes.length) return <p className="ds-small"><Icon name="check" size={14} /> One motif throughout, so every seam matches.</p>;
  return (
    <div className="ml-compat" aria-label="Do the edges fit?">
      <span className="ml-label">Do the edges fit?</span>
      {c.shapes.map((s) => <div key={s.kind + s.design} className="ml-compat__row is-shape"><Badge tone="error">wrong shape</Badge><span className="small">{plainly(s.message)}</span></div>)}
      {c.pairs.map((p) => {
        const B = plan.designs[p.fix?.design ?? ''];
        const alt = p.fix && B ? tray.map((t) => t.design).filter((d) => d.shape === B.shape && d.id !== B.id && d.part !== 'half' && d.part !== 'quarter').sort((x, y) => Math.abs(x.edge.sideMm - p.fix!.sideMm) - Math.abs(y.edge.sideMm - p.fix!.sideMm))[0] : undefined;
        const altOk = alt && Math.abs(alt.edge.sideMm - p.fix!.sideMm) / p.fix!.sideMm <= 0.04;
        return (
          <div key={p.a + p.b} className={`ml-compat__row is-${p.verdict}`}>
            <Badge tone={p.verdict === 'ok' ? 'ok' : p.verdict === 'points' ? 'info' : p.verdict === 'ease' ? 'warning' : 'error'}>{p.verdict === 'ok' ? 'fits' : p.verdict === 'points' ? 'touch points' : p.verdict === 'ease' ? 'ease in' : 'puckers'}</Badge>
            <div className="ml-compat__body">
              <span className="small">{plainly(p.message)} <span className="muted">({p.seams} seam{p.seams === 1 ? '' : 's'})</span></span>
              {p.notes.map((n, i) => <span key={i} className="small muted">{n}</span>)}
              {p.fix && B && (
                <div className="row ml-compat__fix">
                  {!isSample(B) && onEditMotif && (
                    <Button size="sm" variant="primary" icon="edit" onClick={() => onEditMotif(B, { matchSideMm: p.fix!.sideMm, stitchesPerSide: p.fix!.stitchesPerSide, matchTo: p.fix!.matchTo, reason: p.fix!.label })}>{plainly(p.fix.label)}</Button>
                  )}
                  {altOk && <Button size="sm" onClick={() => replace(B.id!, alt!.id!)}>Use {plainly(alt!.title)} instead</Button>}
                  {isSample(B) && !altOk && <span className="small muted">Samples stay as they are: make a {B.shape} with {p.fix.stitchesPerSide} stitches a side ({(p.fix.sideMm / 10).toFixed(1)} cm) under “One square”.</span>}
                </div>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}

/* ------------------------------------------------------------------ colours */

/** The motifs of a plan, each with the place it is for; also those the plan chose where nothing was chosen. */
function motifsInUse(plan: LayoutPlan): { kind: string; design: MotifDesign }[] {
  const out: { kind: string; design: MotifDesign }[] = [];
  for (const [k, a] of Object.entries(plan.spec.kinds)) for (const u of a.designs) if (plan.designs[u.id] && !out.some((x) => x.design.id === u.id)) out.push({ kind: k, design: plan.designs[u.id] });
  for (const s of plan.slots) { const d = plan.placements[s.id]?.design; if (d && plan.designs[d] && !out.some((x) => x.design.id === d)) out.push({ kind: s.base, design: plan.designs[d] }); }
  return out;
}
/** Motifs that have the colours they were designed in get some out of the colours of the layout. */
export function inItsColours(s: LayoutSpec, plan: LayoutPlan): LayoutSpec {
  const kinds = { ...s.kinds };
  for (const { kind, design } of motifsInUse(plan)) {
    const cur = kinds[kind] ?? { designs: [{ id: design.id!, weight: 1, colorways: [] }], blocks: 'checkerboard' as BlockRule };
    kinds[kind] = { ...cur, designs: cur.designs.map((u) => (u.id === design.id && !u.colorways.length ? { ...u, colorways: generateColorways(design, s.palette, { kind: 'rotate', count: 4, seed: 1, outer: s.join.color }) } : u)) };
  }
  return { ...s, kinds, paint: {} };
}

export function ColoursStep({ spec, commit, plan }: { spec: LayoutSpec; commit: Commit; plan: LayoutPlan }) {
  const asDesigned = motifsInUse(plan).some(({ kind, design }) => !spec.kinds[kind]?.designs.find((u) => u.id === design.id)?.colorways.length);
  const pal = spec.palette, setPalette = (palette: MotifColor[]) => commit((s) => ({ ...s, palette }));
  return (
    <div className="ml-stack">
      <div className="ui-field">
        <FieldLabel>Ready palettes</FieldLabel>
        <ul className="mo-ready" aria-label="Ready palettes">
          {PALETTES.map((p) => <li key={p.id}><button type="button" className="mo-ready__btn" aria-pressed={p.colors.map((c) => c.hex).join() === pal.map((c) => c.hex).join()} onClick={() => setPalette(p.colors.map((c, i) => ({ key: 'ABCDEFGHIJKL'[i], name: c.name, hex: c.hex })))}>
            <span className="mo-ready__bar" aria-hidden="true">{p.colors.map((c) => <i key={c.hex} style={{ background: c.hex }} />)}</span><span className="mo-ready__name">{p.name}</span></button></li>)}
        </ul>
      </div>
      {asDesigned && <div className="ml-note"><span className="small">The motifs still have the colours they were designed in; these are for the joins and the border.</span><Button size="sm" variant="primary" onClick={() => commit((x) => inItsColours(x, plan))}>Use them in the motifs too</Button></div>}
      <div className="ui-field">
        <FieldLabel>Your colours</FieldLabel>
        <ul className="ml-palette">
          {pal.map((c, i) => (
            <li key={c.key} className="ml-swatch">
              <span className="ml-swatch__key">{c.key}</span>
              <input type="color" aria-label={`Colour ${c.key}`} value={c.hex} onChange={(e) => setPalette(pal.map((p, j) => (j === i ? { ...p, hex: e.target.value } : p)))} />
              <Input aria-label={`Name of colour ${c.key}`} value={c.name} onChange={(e) => setPalette(pal.map((p, j) => (j === i ? { ...p, name: e.target.value } : p)))} />
              {pal.length > 1 && <IconButton icon="close" label={`Remove colour ${c.key}`} onClick={() => setPalette(pal.filter((_, j) => j !== i))} />}
            </li>
          ))}
        </ul>
        {pal.length < 16 && <Button size="sm" icon="plus" className="mo-left" onClick={() => setPalette([...pal, { key: nextKey(pal), name: 'New colour', hex: '#b8a9c9' }])}>Add a colour</Button>}
      </div>
      <p className="ds-small">Which round of a motif gets which of them is under “Colourways”.</p>
    </div>
  );
}

/** Each motif in several sets of colours. */
export function ColourwaysStep({ spec, commit, plan, brush, setBrush }: { spec: LayoutSpec; commit: Commit; plan: LayoutPlan; brush: Brush; setBrush: (b: Brush) => void }) {
  const inUse = useMemo(() => motifsInUse(plan), [plan]);
  return (
    <div className="ml-stack">
      <p className="ds-small">The same motif in several sets of your colours. Tap one to choose the colour of each round.</p>
      {inUse.map(({ kind, design }) => <ColorwayEditor key={design.id} kind={kind} design={design} spec={spec} commit={commit} plan={plan} brush={brush} setBrush={setBrush} />)}
    </div>
  );
}

/** Which colourway goes where: by a rule, or by hand. */
export function PlacesStep({ spec, commit, plan, brush, tool, setTool }: { spec: LayoutSpec; commit: Commit; plan: LayoutPlan; brush: Brush; tool: Tool; setTool: (t: Tool) => void }) {
  const edit = (p: Partial<LayoutSpec>) => commit((s) => ({ ...s, ...p })), painted = Object.keys(spec.paint).length;
  return (
    <div className="ml-stack">
      <div className="ui-field">
        <FieldLabel aside={<Button size="sm" variant="ghost" icon="sparkle" onClick={() => edit({ placement: { ...spec.placement, seed: spec.placement.seed + 1 } })}>Shuffle</Button>}>By a rule</FieldLabel>
        <Chips<PlacementRule> label="Where each colourway goes" value={spec.placement.rule} onChange={(rule) => edit({ placement: { ...spec.placement, rule } })} options={PLACEMENTS} />
        {spec.placement.rule.startsWith('gradient') && <Toggle label="Mix them where two meet" checked={spec.placement.dither !== false} onChange={(dither) => edit({ placement: { ...spec.placement, dither } })} />}
        <p className="ds-small">{plan.alike.length ? `${plan.alike.length} neighbouring pair${plan.alike.length === 1 ? '' : 's'} alike.` : spec.placement.rule === 'no-adjacent' ? 'No two neighbours alike.' : ''}</p>
        <SeedNote seed={spec.placement.seed} what="Variation" />
      </div>
      <div className="ml-note">
        <span className="small">By hand: choose a colourway{brush.colorway ? ` (${brushName(plan, brush)})` : ''}, then tap motifs on the picture{painted ? `. ${painted} done so` : ''}.</span>
        <Button size="sm" icon="edit" variant={tool === 'paint' ? 'primary' : 'default'} onClick={() => setTool(tool === 'paint' ? 'inspect' : 'paint')}>{tool === 'paint' ? 'Done' : 'Colour by hand'}</Button>
        {painted > 0 && <Button size="sm" variant="ghost" onClick={() => edit({ paint: {} })}>Take all {painted} away</Button>}
      </div>
    </div>
  );
}

function brushName(plan: LayoutPlan, b: Brush): string {
  const u = Object.values(plan.spec.kinds).flatMap((a) => a.designs).find((x) => x.id === b.design);
  return u?.colorways.find((c) => c.id === b.colorway)?.name ?? b.colorway ?? '';
}

function ColorwayEditor({ kind, design, spec, commit, plan, brush, setBrush }: { kind: string; design: MotifDesign; spec: LayoutSpec; commit: Commit; plan: LayoutPlan; brush: Brush; setBrush: (b: Brush) => void }) {
  const a = spec.kinds[kind];
  const use = a?.designs.find((u) => u.id === design.id) ?? { id: design.id!, weight: 1, colorways: [] };
  const [gen, setGen] = useState<ColorwayGen>({ kind: 'rotate', count: 4, seed: 1, outer: spec.join.color });
  const [open, setOpen] = useState<string | undefined>();
  const keys = designKeys(design);
  const setCws = (colorways: ProjectColorway[]) => commit((s) => {
    const cur = s.kinds[kind] ?? { designs: [use], blocks: 'checkerboard' as BlockRule };
    const designs = cur.designs.some((u) => u.id === design.id) ? cur.designs.map((u) => (u.id === design.id ? { ...u, colorways } : u)) : [...cur.designs, { ...use, colorways }];
    return { ...s, kinds: { ...s.kinds, [kind]: { ...cur, designs } }, paint: {} };
  });
  const generate = (g: ColorwayGen) => { setGen(g); setCws(generateColorways(design, spec.palette, g)); };
  const cws = use.colorways;
  const counts = new Map(plan.totals.rows.filter((r) => r.design === design.id).map((r) => [r.colorway ?? 'design', r.count]));
  return (
    <div className="ml-cwed">
      <div className="ml-cwed__head">
        <MotifGlyph design={design} size={34} />
        <span className="ml-cwed__title">{plainly(design.title)}</span>
        <span className="small muted">{keys.length} colour{keys.length === 1 ? '' : 's'}, centre out</span>
      </div>
      <div className="ml-cws" role="list">
        {(cws.length ? cws : [undefined]).map((cw) => {
          const colors = resolveColors(design, cw, spec.palette);
          const id = cw?.id ?? 'design';
          return (
            <button key={id} type="button" role="listitem" className="ml-cw" aria-pressed={brush.design === design.id && brush.colorway === cw?.id}
              onClick={() => { setBrush({ design: design.id, colorway: cw?.id }); setOpen(open === id ? undefined : id); }}>
              <MotifGlyph design={design} colors={colors} size={44} />
              <span className="ml-cw__name">{cw?.name.replace('Colourway ', '#') ?? 'As designed'}</span>
              <span className="ml-cw__n">×{counts.get(id) ?? 0}</span>
            </button>
          );
        })}
      </div>
      {open && cws.find((c) => c.id === open) && (
        <div className="ml-cwmap">
          {keys.map((k) => {
            const cw = cws.find((c) => c.id === open)!;
            return (
              <label key={k} className="ml-cwmap__row">
                <span className="small">{design.bands.filter((b) => b.colorKey === k).map((b) => b.label).join(', ') || k}</span>
                <ColorSelect palette={spec.palette} value={cw.map[k] ?? ''} label={`Colour of ${k}`} onChange={(v) => setCws(cws.map((c) => (c.id === open ? { ...c, map: { ...c.map, [k]: v } } : c)))} />
              </label>
            );
          })}
          <Button size="sm" variant="ghost" icon="trash" onClick={() => { setCws(cws.filter((c) => c.id !== open)); setOpen(undefined); }}>Remove this colourway</Button>
        </div>
      )}
      <div className="ml-gen">
        <Chips<ColorwayGenKind> label="Colourway generator" value={gen.kind} onChange={(kind) => generate({ ...gen, kind })} options={COLORWAY_GENS.map((g) => ({ value: g.kind, label: g.name, title: g.blurb }))} />
        <div className="ml-gen__row">
          <Slider label="Colourways" min={1} max={12} value={gen.count} onChange={(count) => generate({ ...gen, count })} />
          <label className="ui-field">
            <FieldLabel>Last round</FieldLabel>
            <select className="ui-select" value={gen.outer ?? ''} onChange={(e) => generate({ ...gen, outer: e.target.value || undefined })}>
              <option value="">varies</option>
              {spec.palette.map((p) => <option key={p.key} value={p.key}>always {p.name}</option>)}
            </select>
          </label>
        </div>
        <div className="row">
          <Button size="sm" variant="primary" icon="sparkle" onClick={() => generate({ ...gen, seed: gen.seed + 1 })}>{cws.length ? 'New colourways' : 'Make colourways'}</Button>
          {cws.length > 0 && <Button size="sm" variant="ghost" onClick={() => setCws([])}>As designed</Button>}
        </div>
      </div>
    </div>
  );
}

/**
 * A count with − / + buttons (and a slider for big jumps): a 1–40 slider alone is too coarse to
 * hit "3" with a thumb on a phone.
 */
function Stepper({ label, value, min, max, onChange }: { label: string; value: number; min: number; max: number; onChange: (v: number) => void }) {
  const set = (v: number) => onChange(Math.max(min, Math.min(max, Math.round(v))));
  return (
    <div className="ml-stepper">
      <div className="ml-stepper__row">
        <span className="ml-stepper__label">{label}</span>
        <button type="button" className="ui-btn ml-stepper__btn" aria-label={`${label}: one fewer`} disabled={value <= min} onClick={() => set(value - 1)}>−</button>
        <span className="ml-stepper__value" aria-live="polite">{value}</span>
        <button type="button" className="ui-btn ml-stepper__btn" aria-label={`${label}: one more`} disabled={value >= max} onClick={() => set(value + 1)}>+</button>
      </div>
      <input type="range" className="ui-slider" aria-label={label} min={min} max={max} value={value} style={{ '--pct': `${((value - min) / (max - min)) * 100}%` } as React.CSSProperties} onChange={(e) => set(Number(e.target.value))} />
    </div>
  );
}

/* ------------------------------------------------------------------ joining */

export function JoiningStep({ spec, commit, plan, overlay, setOverlay, onRead }: { spec: LayoutSpec; commit: Commit; plan: LayoutPlan; overlay: Overlays; setOverlay: (o: Partial<Overlays>) => void; /** to how it is done */ onRead: () => void }) {
  const j = plan.joining, words = usePageWords('motifs'), edit = (p: Partial<LayoutSpec>) => commit((s) => ({ ...s, ...p }));
  const methods = JOIN_METHODS.filter((m) => (plan.tiling.id === 'bunting' ? m.kind === 'cord' || m.kind === 'none' : m.kind !== 'cord'));
  return (
    <div className="ml-stack">
      <Chips label="How they are joined" value={spec.join.method} onChange={(method) => edit({ join: { ...spec.join, method } })} options={methods.map((m) => ({ value: m.id, label: words(m.name), title: words(m.blurb) }))} />
      <p className="ds-small">{words(j.method.blurb)} It looks: {words(j.method.look)}.</p>
      <label className="ui-field ml-joincol"><FieldLabel>Colour of the joins</FieldLabel><ColorSelect palette={spec.palette} value={spec.join.color} label="Colour of the joins" onChange={(color) => edit({ join: { ...spec.join, color } })} /></label>
      {j.method.kind !== 'none' && (
        <dl className="ds-facts">
          <dt>Seams</dt><dd>{j.seams}{j.seamLines ? ` in ${j.seamLines} long line${j.seamLines === 1 ? '' : 's'}` : ''}, {(j.seamMm / 1000).toFixed(1)} m in all</dd>
          {j.pointJoins > 0 && <><dt>Touch points</dt><dd>{j.pointJoins}</dd></>}
          <dt>Yarn for them</dt><dd>about {Math.round(j.cost.meters * plan.spec.copies)} m{j.method.kind === 'sewn' ? ` (${j.method.lengthFactor} × the length of the seams, and tails)` : j.cost.stitches ? ` (${(j.cost.stitches * plan.spec.copies).toLocaleString('en')} stitches)` : ''}</dd>
        </dl>
      )}
      <div className="ml-overlays">
        <Toggle label="Number the motifs in order" checked={overlay.order} onChange={(order) => setOverlay({ order })} />
        {j.assembly.kind === 'jayg' && <Toggle label="Show which sides join (arrows)" checked={overlay.arrows} onChange={(arrows) => setOverlay({ arrows })} />}
        <Toggle label="Show the seams" checked={overlay.seams} onChange={(seams) => setOverlay({ seams })} />
      </div>
      <Button size="sm" icon="pattern" className="mo-left" onClick={onRead}>How to join them</Button>
    </div>
  );
}

/* ------------------------------------------------------------------ border */

export function BorderStep({ spec, commit, plan }: { spec: LayoutSpec; commit: Commit; plan: LayoutPlan }) {
  const b = spec.border, words = usePageWords('motifs');
  const set = (p: Partial<LayoutSpec['border']>) => commit((s) => ({ ...s, border: { ...s.border, ...p } }));
  const rounds = b.rounds;
  return (
    <div className="ml-stack">
      <Toggle label="Work a border round the joined piece" checked={b.enabled} onChange={(enabled) => set({ enabled, rounds: rounds.length ? rounds : [{ kind: 'sc', color: spec.join.color }] })} />
      {b.enabled && (
        <>
          <ol className="ml-layers">
            {rounds.map((r, i) => (
              <li key={i} className="ml-layer">
                <span className="ml-layer__num">{i + 1}</span>
                <select className="ui-select" aria-label={`Stitch of border round ${i + 1}`} value={r.kind} onChange={(e) => set({ rounds: rounds.map((x, j) => (j === i ? { ...x, kind: e.target.value as BorderRoundKind } : x)) })}>
                  {BORDER_ROUNDS.map((d) => <option key={d.kind} value={d.kind}>{words(d.name)}</option>)}
                </select>
                <ColorSelect palette={spec.palette} value={r.color} label={`Colour of border round ${i + 1}`} onChange={(color) => set({ rounds: rounds.map((x, j) => (j === i ? { ...x, color } : x)) })} />
                <span className="small muted ml-layer__n">{plan.border.rounds[i]?.stitches ?? ''} sts</span>
                <IconButton icon="trash" label={`Remove border round ${i + 1}`} onClick={() => set({ rounds: rounds.filter((_, j) => j !== i) })} />
              </li>
            ))}
          </ol>
          <div className="ml-chips" role="group" aria-label="Add a round to the border">
            {BORDER_ROUNDS.map((d) => <button key={d.kind} type="button" className="ml-chip ml-chip--add" onClick={() => set({ rounds: [...rounds, { kind: d.kind, color: rounds.at(-1)?.color ?? spec.join.color }] })}>{words(d.name)}</button>)}
          </div>
          <p className="ds-small">{plan.border.rounds.length} round{plan.border.rounds.length === 1 ? '' : 's'}, {(plan.border.widthMm / 10).toFixed(1)} cm wide, about {Math.round(plan.border.meters * spec.copies)} m of yarn. How to work it is under “Pattern”.</p>
        </>
      )}
      {!b.enabled && <p className="ds-small">{BORDER_BY_KIND.sc.blurb} A border hides the zig-zag of a honeycomb and evens out the seams.</p>}
    </div>
  );
}

export const shapeWord = (d: MotifDesign) => (SIDES_OF[d.shape] ? d.shape : 'circle');
