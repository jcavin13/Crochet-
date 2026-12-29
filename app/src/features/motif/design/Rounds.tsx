// The rounds of one square: each a line that opens on a tap (its stitch, its numbers with what each does to how it lies, tools and lock),
// a colour of its own on the dot, and "Add a round" with what fits next.
import { useEffect, useMemo, useState } from 'react';
import { plainFlatness } from '@/core/flatness';
import type { ParamSet } from '@/core/params';
import {
  LAYERS, LAYER_ORDER, SIDES_OF, explainLayer, fixesFor, roundWords, suggestNextLayer, suggestNextRounds,
  type DesignResult, type LayerSuggestion, type MotifColor, type MotifLayer, type MotifSpec,
} from '@/core/motif';
import { LockIcon } from '@/features/designer/icons';
import { useCopy } from '@/store';
import { Badge, Button, IconButton, ShapeBadge } from '@/ui';
import { CornerThumb, MotifArt } from './MotifArt';
import { duplicateLayer, insertLayer, lockLayer, moveLayer, removeLayer, setLayerColor, setLayerParam, unlockLayer } from './state';
import { cm, pct } from './words';

export function LayerList({ design, spec, params, palette, selected, onSelect, onLayers }: {
  design: DesignResult; spec: MotifSpec; params: ParamSet; palette: MotifColor[]; selected: number | null; onSelect: (i: number | null) => void; onLayers: (l: MotifLayer[]) => void;
}) {
  const copy = useCopy();
  const plan = design.extras.plan;
  const rounds = design.rounds ?? [];
  return (
    <ol className="dz-rounds mo-rounds" aria-label="Rounds, from the centre out">
      {spec.layers.map((ly, i) => {
        const outs = rounds.filter((r) => r.source === i);
        const main = outs.find((r) => !r.auto);
        const autos = outs.filter((r) => r.auto);
        const isOpen = selected === i;
        const info = LAYERS[ly.kind];
        const pr = main ? plan.rounds[main.index] : undefined;
        const color = palette.find((c) => c.key === (main?.colorKey ?? ly.color));
        return (
          <li key={i} className="dz-round" data-open={isOpen} data-locked={!!ly.locked}>
            {autos.map((a) => (
              <div key={a.index} className="dz-auto" title="Added automatically">
                <span className="dz-num">{a.index + 1}</span>
                <CornerThumb design={design} palette={palette} upto={a.index} size={40} />
                <span>{LAYERS[a.kind as keyof typeof LAYERS]?.label} <span className="muted">: added, {a.autoReason}</span></span>
                <ShapeBadge shape={a.class === 'n/a' ? 'flat' : a.class} />
              </div>
            ))}
            <div className="dz-round__row">
              <span className="dz-num" aria-hidden="true">{main ? main.index + 1 : '–'}</span>
              <button type="button" className="dz-round__main" onClick={() => onSelect(isOpen ? null : i)} aria-expanded={isOpen} aria-label={`Round ${main ? main.index + 1 : i + 1}: ${info.label}`}>
                {main && <CornerThumb design={design} palette={palette} upto={main.index} />}
                <span className="dz-round__text">
                  <span className="dz-round__top">
                    <span className="dz-round__name">{info.label}</span>
                    {main && (main.loose ? <ShapeBadge shape="flat" qualifier="loose-loops" /> : <ShapeBadge shape={main.class === 'n/a' ? 'flat' : main.class} />)}
                    {ly.locked && <Badge tone="outline"><LockIcon size={12} /> locked</Badge>}
                  </span>
                  <span className="dz-round__sum">{pr ? copy(roundWords(pr, plan)) : 'could not be placed'}</span>
                </span>
                {main && <span className="dz-round__side"><span className="dz-round__dia" title="Across after this round">{cm(main.acrossMm)}</span></span>}
              </button>
              <ColorDot color={color} palette={palette} onPick={(k) => onLayers(setLayerColor(spec.layers, i, k))} />
            </div>
            {isOpen && main && pr && <LayerDetail i={i} spec={spec} params={params} design={design} roundIndex={main.index} onLayers={onLayers} onSelect={onSelect} />}
          </li>
        );
      })}
    </ol>
  );
}

function ColorDot({ color, palette, onPick }: { color?: MotifColor; palette: MotifColor[]; onPick: (key: string | undefined) => void }) {
  const [open, setOpen] = useState(false);
  return (
    <span className="mo-dot-wrap">
      <button type="button" className="mo-dot" style={{ background: color?.hex ?? 'transparent' }} aria-label={`Colour: ${color ? `${color.key} ${color.name}` : 'from the plan'}. Change it`} onClick={() => setOpen(!open)} />
      {open && (
        <span className="mo-dot-menu" role="menu">
          {palette.map((c) => <button key={c.key} type="button" role="menuitem" className="mo-dot" style={{ background: c.hex }} aria-label={`${c.key} ${c.name}`} title={`${c.key} ${c.name}`} onClick={() => { onPick(c.key); setOpen(false); }} />)}
          <button type="button" role="menuitem" className="mo-dot mo-dot--plan" aria-label="From the colour plan" title="From the colour plan" onClick={() => { onPick(undefined); setOpen(false); }}>↺</button>
        </span>
      )}
    </span>
  );
}

function LayerDetail({ i, spec, params, design, roundIndex, onLayers, onSelect }: {
  i: number; spec: MotifSpec; params: ParamSet; design: DesignResult; roundIndex: number; onLayers: (l: MotifLayer[]) => void; onSelect: (i: number | null) => void;
}) {
  const copy = useCopy();
  const plan = design.extras.plan;
  const ly = spec.layers[i];
  const info = LAYERS[ly.kind];
  const ex = useMemo(() => explainLayer(spec, params, roundIndex, plan), [spec, params, roundIndex, plan]);
  const fixes = useMemo(() => fixesFor(spec, params, roundIndex, plan), [spec, params, roundIndex, plan]);
  const r = design.rounds?.[roundIndex];
  const n = SIDES_OF[spec.shape];
  const kinds = LAYER_ORDER.filter((k) => (n ? LAYERS[k].polygon && LAYERS[k].stage === info.stage && (!LAYERS[k].sides || LAYERS[k].sides!.includes(n)) : LAYERS[k].circle && (LAYERS[k].stage === info.stage || LAYERS[k].stage === 'centre')));
  const set = (key: string, v: number | string | undefined) => onLayers(setLayerParam(spec.layers, i, key, v));
  return (
    <div className="dz-params">
      <p className="dz-blurb">{copy(info.blurb.replace(/`/g, ""))}{info.sides && n && !info.sides.includes(n) ? ` It grows too fast for a ${n}-sided motif and will ruffle.` : ''}</p>
      <div className="dz-detail__tools" role="group" aria-label="Round tools">
        <IconButton icon="chevron-left" className="dz-up" label="Move inwards" disabled={i < 1} onClick={() => { onLayers(moveLayer(spec.layers, i, -1)); onSelect(i - 1); }} />
        <IconButton icon="chevron-right" className="dz-down" label="Move outwards" disabled={i >= spec.layers.length - 1} onClick={() => { onLayers(moveLayer(spec.layers, i, 1)); onSelect(i + 1); }} />
        <IconButton icon="copy" label="Duplicate this round" onClick={() => { onLayers(duplicateLayer(spec.layers, i)); onSelect(i + 1); }} />
        <IconButton icon="plus" label="Insert a solid round after this one" onClick={() => { onLayers(insertLayer(spec.layers, i + 1, [{ kind: n && info.stage !== 'centre' ? 'solid' : 'band' }])); onSelect(i + 1); }} />
        <button type="button" className="dz-lock" aria-pressed={!!ly.locked} onClick={() => onLayers(ly.locked ? unlockLayer(spec.layers, i) : lockLayer(spec.layers, i, plan.rounds[roundIndex].params))} title="Keep these numbers when other rounds change">
          <LockIcon size={16} open={!ly.locked} /> {ly.locked ? 'Locked' : 'Lock numbers'}
        </button>
        <span className="spacer" />
        <IconButton icon="trash" label="Remove this round" disabled={spec.layers.length < 2} onClick={() => { onLayers(removeLayer(spec.layers, i)); onSelect(null); }} />
      </div>
      <label className="ui-field">
        <span className="ui-field__label"><span>Round</span></span>
        <select className="ui-select" value={ly.kind} onChange={(e) => onLayers(spec.layers.map((l, j) => (j === i ? { kind: e.target.value as MotifLayer['kind'], color: l.color } : l)))}>
          {kinds.map((k) => <option key={k} value={k}>{LAYERS[k].label}</option>)}
        </select>
      </label>
      <div className="dz-sizing" aria-label="Its numbers">
        <div className="dz-sizing__head">
          <span className="dz-label">Numbers <span className="small muted">({ex?.rule})</span></span>
          <span className="small muted">On Auto the app picks what lies flattest with the usual stitches. Tap another number to use it.</span>
        </div>
        {ex?.params.map((p) => (
          <div key={p.key} className="dz-param" data-auto={p.auto}>
            <div className="dz-param__head">
              <span className="dz-param__label">{p.label}</span>
              <label className="dz-auto-toggle">
                <input type="checkbox" checked={p.auto} disabled={ly.locked} onChange={(e) => set(p.key, e.target.checked ? undefined : p.chosen)} />
                <span>Auto</span>
              </label>
            </div>
            <div className="dz-alts" role="list" aria-label={`${p.label}: alternatives and their flatness`}>
              {p.alts.map((a) => (
                <button key={String(a.value)} type="button" role="listitem" className="dz-alt" data-chosen={a.chosen} data-cls={a.cls} data-loose={a.loose} disabled={ly.locked || a.chosen}
                  title={a.cls === 'flat' ? (a.loose ? 'flat only with loose loops' : 'lies flat') : a.cls === 'cup' ? 'would cup' : 'would ruffle'} onClick={() => set(p.key, a.value)}>
                  <span>{a.label}</span> <span className="dz-alt__e">→ {pct(a.e)}</span>{a.chosen && <span aria-label="chosen"> ✓</span>}
                </button>
              ))}
            </div>
          </div>
        ))}
        {fixes.length > 0 && (
          <div className="dz-fixes" role="group" aria-label="Fixes">
            <span className="small">{plainFlatness(r?.message ?? '')}</span>
            {fixes.map((f) => <Button key={f.key} size="sm" variant="primary" onClick={() => (f.value === 'auto' ? onLayers(spec.layers.map((l, j) => (j === i ? { kind: l.kind, color: l.color } : l))) : set(f.key, f.value))}>{f.text}</Button>)}
          </div>
        )}
        {!fixes.length && <p className="dz-msg small muted">{plainFlatness(r?.message ?? '')}</p>}
      </div>
      {Object.keys(ly.params ?? {}).length > 0 && !ly.locked && <Button size="sm" variant="ghost" onClick={() => onLayers(spec.layers.map((l, j) => (j === i ? { kind: l.kind, color: l.color } : l)))}>Put every number back on auto</Button>}
    </div>
  );
}

export function AddRounds({ spec, params, onAdd }: { spec: MotifSpec; params: ParamSet; onAdd: (s: LayerSuggestion) => void }) {
  const [open, setOpen] = useState(false);
  const [sugs, setSugs] = useState<{ one: LayerSuggestion[]; three: LayerSuggestion[] } | null>(null);
  useEffect(() => {
    if (!open) return;
    setSugs(null);
    const t = setTimeout(() => setSugs({ one: suggestNextLayer(spec, params, { limit: 6 }), three: suggestNextRounds(spec, params) }), 20);
    return () => clearTimeout(t);
  }, [open, spec, params]);
  if (!open) return <Button variant="primary" icon="plus" className="dz-addbtn" onClick={() => setOpen(true)}>Add a round</Button>;
  const shape = spec.shape;
  const preview = (s: LayerSuggestion) => {
    const d = { shape, bands: s.plan.rounds.map((r, i) => ({ round: i, label: '', colorKey: 'A', rInner: i ? (s.plan.rounds[i - 1].pred.apothem ?? s.plan.rounds[i - 1].pred.rho) : 0, rOuter: r.pred.apothem ?? r.pred.rho, outline: r.poly ? 'polygon' as const : 'circle' as const, texture: LAYERS[r.kind].texture })), colors: [] };
    const first = s.plan.rounds.findIndex((r) => r.source === s.at);
    const pal: MotifColor[] = [{ key: 'A', name: '', hex: '#d9d4c7' }];
    return <MotifArt design={{ ...d, edge: { sides: 0, stitchesPerSide: 0, cornerKind: 'none', stitch: 'sc', sideMm: 0, apothemMm: 0, circumradiusMm: 0 }, bands: d.bands.map((b, i) => ({ ...b, colorKey: i >= first && first >= 0 ? 'B' : 'A' })) }} palette={[...pal, { key: 'B', name: '', hex: '#c97b5a' }]} size={56} hints={false} />;
  };
  return (
    <div className="mo-add">
      <div className="dz-card__head"><span className="dz-label">Add a round</span><span className="spacer" /><IconButton icon="close" label="Close" onClick={() => setOpen(false)} /></div>
      {!sugs && <p className="small muted">Trying what fits…</p>}
      {sugs && (
        <>
          <ul className="mo-sugs">
            {sugs.one.map((s) => (
              <li key={s.id}><button type="button" className="mo-sug" onClick={() => onAdd(s)}>
                {preview(s)}
                <span className="mo-sug__text"><span className="mo-sug__name">{s.label} {s.flat ? null : <ShapeBadge shape="ruffle">not flat</ShapeBadge>}</span><span className="small muted">{s.reason}</span></span>
              </button></li>
            ))}
          </ul>
          <div className="dz-label mo-sub">Or the next 3 rounds together</div>
          <ul className="mo-sugs">
            {sugs.three.map((s) => (
              <li key={s.id}><button type="button" className="mo-sug" onClick={() => onAdd(s)}>
                {preview(s)}
                <span className="mo-sug__text"><span className="mo-sug__name">{s.label}: {s.add.map((a) => LAYERS[a.kind].label.toLowerCase()).join(' → ')}</span><span className="small muted">{s.reason}</span></span>
              </button></li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}
