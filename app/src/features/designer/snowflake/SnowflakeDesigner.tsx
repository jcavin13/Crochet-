// Snowflake designer: point count, centre / body / arm layers with thumbnails, the arm editor,
// style sliders, seed + "surprise me", a gallery of variations ("more like this"), the snowflake
// check (body flat · valley web · arm clearance · blocked shape), symmetry, the blocking template,
// notation, and save / open in Editor, Chart, 3D, Counter.
import { WrittenText } from '@/app/WrittenText';
import { useDeferredValue, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  Badge, Button, Card, Dialog, Icon, IconButton, Input, Page, SegmentedControl, ShapeBadge, Slider, SplitPane, Toggle, toast,
} from '@/ui';
import { ChartView } from '@/features/chart/ChartView';
import { SimView, type SimStatus } from '@/features/sim/SimView';
import { SymmetryPanel } from '@/features/symmetry/SymmetryPanel';
import { paramsFile } from '@/core/params';
import { snowParams } from './params';
import { PIN_OVERSTRETCH } from '@/core/sim';
import {
  generateSnowflake, snowflakePins, armSentence, snowflakeTemplateSvg,
  SNOWFLAKE_PRESETS, SNOWFLAKE_BRANCH_PRESETS, CENTRE_LABEL, BODY_LABEL, TIP_LABEL, MINOR_LABEL, CENTRE_BLURB, BODY_BLURB,
  type SnowflakeSpec, type SnowCentreStyle, type SnowBodyMotif, type TipStyle, type MinorStyle, type ValleyDepth,
} from '@/core/generate/snowflake';
import { RoundGlyph } from '../Thumbs';
import { Stat, copyText, useSaveOpen } from '../DoilyDesigner';
import { DesignerHeader, START_WORDS } from '@/app/DesignerHeader';
import { useUndo } from '@/app/useUndo';
import { kindLine } from '../Header';
import { MiniPic, useNarrow } from '../MiniChart';
import { FrozenNote, SeedNote } from '../contract';
import { useFrozenText } from '@/app/frozen/frozen';
import snowflakeTexts from '@/app/frozen/texts/snowflake';
import type { GeneratorCall } from '@/app/frozen/key';
import { TemplateCard } from '../TemplateCard';
import { YarnPanel } from '@/features/yarn/YarnPanel';
import { useDesignYarn } from '../yarn';
import { initialSnow, type SnowState } from '../state';
import { DesignError, guarded } from '../guard';
import type { SnowThumb, SnowWish } from '../make';
import { Working, runJob, usePool } from '../useMade';
import { SnowPreview } from './SnowPreview';
import './snowflake.css';
import { useCopy } from '@/store';
import { TermsSwitch, useDesignText, usePageTerms } from '@/app/pageTerms';
import { TermsNote } from '@/app/TermsNote';

type View = 'preview' | 'gallery' | 'chart' | '3d' | 'template';
const VIEW_OPTIONS: { id: View; label: string }[] = [
  { id: 'preview', label: 'Preview' }, { id: 'gallery', label: 'Variations' }, { id: 'chart', label: 'Chart' }, { id: '3d', label: '3D' }, { id: 'template', label: 'Blocking template' },
];
const VIEWS: View[] = ['preview', 'gallery', 'chart', '3d', 'template'];
const cm = (mm: number) => `${(mm / 10).toFixed(1)} cm`;
const pct = (x: number) => (Math.round(Math.abs(x) * 100) === 0 ? '±0 %' : `${x >= 0 ? '+' : '−'}${Math.round(Math.abs(x) * 100)} %`);

const paramsOf = snowParams;

function Chips<T extends string>({ value, options, onChange, label }: { value: T; options: { value: T; label: string; title?: string }[]; onChange: (v: T) => void; label: string }) {
  return (
    <div className="sf-chips" role="radiogroup" aria-label={label}>
      {options.map((o) => (
        <button key={o.value} type="button" role="radio" aria-checked={o.value === value} className="dz-toggle" title={o.title} onClick={() => onChange(o.value)}>{o.label}</button>
      ))}
    </div>
  );
}

/** Gallery thumbnails, made in a worker of their own. */
function useGallery(seed: number, count: number, base: SnowflakeSpec | undefined, wish: SnowWish, paramsId: string, on: boolean): SnowThumb[] | null {
  const key = on ? JSON.stringify([seed, count, base, wish, paramsId]) : '';
  const [st, setSt] = useState<{ key: string; items: SnowThumb[] } | null>(null);
  const pool = usePool();
  useEffect(() => {
    if (!on || st?.key === key) return undefined;
    let stop: (() => void) | undefined;
    const t = setTimeout(() => {
      stop = runJob(pool, { kind: 'gallery', seed, count, ...(base ? { base } : {}), wish, paramsId }, {
        done: (items) => setSt({ key, items }),
        error: (m) => console.error('[snowflake] the variations failed', m),
      }).stop;
    }, 150);
    return () => { clearTimeout(t); stop?.(); };
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps
  return st?.key === key ? st.items : null;
}

export default function SnowflakeDesigner({ state, setState: store, kindSwitch }: { state: SnowState; setState: (s: SnowState) => void; kindSwitch: ReactNode }) {
  const copy = useCopy();
  const { set: setState, undo, redo } = useUndo(state, store);
  const [search, setSearch] = useSearchParams();
  const view: View = VIEWS.includes(search.get('view') as View) ? (search.get('view') as View) : 'preview';
  const setView = (v: View) => { const n = new URLSearchParams(search); n.set('view', v); setSearch(n, { replace: true }); };
  const narrow = useNarrow();
  const [pane, setPane] = useState(search.get('view') ? 'result' : 'design');
  const [blocked, setBlocked] = useState(true);
  const [onTable, setOnTable] = useState(true);
  const [simStatus, setSimStatus] = useState<SimStatus | null>(null);
  const [galleryCount, setGalleryCount] = useState(12);
  const [presetsOpen, setPresetsOpen] = useState(false);

  const patch = (p: Partial<SnowState>) => setState({ ...state, ...p });
  const setSpec = (s: Partial<SnowflakeSpec>) => patch({ spec: { ...state.spec, ...s, seed: undefined } });
  const spec = state.spec;

  const late = useDeferredValue(state), terms = usePageTerms('snowflake', spec.terms);
  // (the designer writes US terms, whatever the page shows: the same design, the same frozen text)
  const deferred = useMemo<SnowState>(() => (late.spec.terms === 'UK' ? { ...late, spec: { ...late.spec, terms: undefined } } : late), [late]);
  const params = useMemo(() => paramsOf(deferred.paramsId), [deferred.paramsId]);
  // a design the generator cannot make shows a notice and the last design that worked, instead of
  // crashing the page on every visit (the state is saved)
  const lastGood = useRef<ReturnType<typeof generateSnowflake> | null>(null);
  const made = useMemo(() => guarded(() => generateSnowflake(deferred.spec, params), () => lastGood.current ?? generateSnowflake(initialSnow.spec, params)), [deferred.spec, params]);
  useEffect(() => { if (!made.error) lastGood.current = made.value; }, [made]);
  const res = made.value;
  const thread = useDesignYarn(res.pattern, params);
  const stale = late !== state;
  const call = useMemo<GeneratorCall>(() => ({ generator: 'snowflake', input: { spec: deferred.spec, params } }), [deferred.spec, params]);
  // a preset opens from its frozen text (data/presets), anything else from the generator
  const shown = useFrozenText(call, res.text, snowflakeTexts), text = useDesignText(shown.text, terms);
  const { actions } = useSaveOpen(text, { call, entry: shown.latest ? undefined : shown.entry });
  const constraints = { bold: state.bold, spiky: state.spiky, ornate: state.ornate, sizeCm: [Math.max(3, state.sizeCm - 1), state.sizeCm + 1] as [number, number], points: spec.points, version: 2 as const };
  const gallery = useGallery(state.gallerySeed, galleryCount, state.base, constraints, state.paramsId, view === 'gallery');
  const title = res.text.match(/^title: (.*)$/m)?.[1] ?? 'Snowflake';

  // a variation is drawn in the worker; tapping again or changing a setting replaces it
  const pool = usePool();
  const drawing = useRef<{ stop: () => void } | null>(null);
  // the seed being drawn (the box shows it at once, so a number can be typed)
  const [wanted, setWanted] = useState<number | null>(null);
  const isDrawing = wanted !== null;
  const stopDrawing = () => { drawing.current?.stop(); drawing.current = null; setWanted(null); };
  useEffect(() => stopDrawing, [state]); // eslint-disable-line react-hooks/exhaustive-deps
  const surprise = (seed = Math.floor(Math.random() * 1_000_000)) => {
    drawing.current?.stop();
    setWanted(seed);
    drawing.current = runJob(pool, { kind: 'snowflake', seed, wish: constraints, paramsId: state.paramsId }, {
      done: (s) => { drawing.current = null; setWanted(null); setState({ ...state, seed, spec: s }, true); },
      error: (m) => {
        console.error('[snowflake] surprise failed', m);
        drawing.current = null; setWanted(null);
        toast('That variation could not make a snowflake. Try again.', { tone: 'error' });
      },
    });
  };

  const pins = useMemo(() => snowflakePins(res), [res]);
  const [showTemplate, setShowTemplate] = useState(true);
  // the template drawn under the blocked piece: bridges, arms, branches and a small cross per pin
  const templateSegs = useMemo(() => {
    const sh = res.shape;
    const out: number[][] = [];
    for (const w of sh.web) out.push([w.a.x, w.a.y, w.pin.x, w.pin.y], [w.pin.x, w.pin.y, w.b.x, w.b.y]);
    for (const a of sh.arms) for (const sg of [...a.spine, ...a.branches]) out.push([sg.a.x, sg.a.y, sg.b.x, sg.b.y]);
    const c = Math.max(0.6, sh.tipR * 0.02);
    for (const p of sh.pins) out.push([p.p.x - c, p.p.y, p.p.x + c, p.p.y], [p.p.x, p.p.y - c, p.p.x, p.p.y + c]);
    return out;
  }, [res]);
  useEffect(() => { setSimStatus(null); }, [res]);
  const sh = res.shape;
  const check = res.check;
  // second opinion from the 3D view (once it has pinned the piece out): does the template ask for
  // more than the thread gives?
  const simBlock = simStatus?.phase === 'ready' && blocked ? simStatus.block : undefined;
  const simItem = simBlock?.pinStretch ? (() => {
    const st = simBlock.pinStretch;
    const pc = (x: number) => `${Math.round(x * 100)} %`;
    const parts = `arms ${pc(st.spines)}, chain loops ${pc(st.chains)}, body ${pc(st.body)}`;
    const over = Math.max(st.spines, st.chains, st.body) > PIN_OVERSTRETCH;
    return over
      ? { ok: false, text: `3D check: ${simBlock.message.replace(/\.$/, '')} (largest stretch: ${parts}) — this design does not block cleanly to the template; pin a little inside the marks, or lengthen the valley bridges.` }
      : { ok: true, text: `3D check agrees: pinned to the template, nothing stretches more than ${pc(Math.max(st.spines, st.chains, st.body))} (${parts}).` };
  })() : null;
  // the check and the 3D view agree by construction: once the 3D view has pinned the piece out, its
  // verdict is part of the check (a green check above a red "3D" badge was a bug)
  const checkOk = check.ok && (!simItem || simItem.ok);
  const bodyCount = spec.body.length;

  const layers = (
    <ol className="dz-rounds sf-layers" aria-label="Snowflake rounds, from the centre out">
      {res.rounds.map((r, i) => {
        const p = res.planned[i];
        const isArms = r.kind === 'arms';
        const isFrame = r.kind === 'frame';
        const bi = i - 1;
        if (isFrame) {
          return (
            <li key={i} className="dz-round" data-open="false">
              <div className="dz-round__row sf-layer">
                <span className="dz-num" aria-hidden="true">{r.number}</span>
                <RoundGlyph entries={p.entries} repeats={spec.points} tone="flat" />
                <span className="dz-round__text">
                  <span className="dz-round__top">
                    <span className="dz-round__name">Tips joined</span>
                    <Badge tone="info">pinned with the tips</Badge>
                  </span>
                  <span className="dz-round__sum">sc in each tip picot, ch {String(r.params.ch)} between</span>
                </span>
                <span className="dz-round__dia">{cm(2 * r.radiusMm)}</span>
              </div>
            </li>
          );
        }
        // a deferred (stale) result can have more body rounds than the spec just set: skip them
        if (r.kind === 'body' && !spec.body[bi]) return null;
        return (
          <li key={i} className="dz-round" data-open="false">
            <div className="dz-round__row sf-layer">
              <span className="dz-num" aria-hidden="true">{r.number}</span>
              {isArms ? <SnowPreview shape={sh} size={52} /> : <RoundGlyph entries={p.entries} repeats={spec.points} tone={r.class === 'flat' ? 'flat' : 'off'} />}
              <span className="dz-round__text">
                <span className="dz-round__top">
                  <span className="dz-round__name">{isArms ? `Arms: ${TIP_LABEL[spec.arm.tip].toLowerCase()}` : r.kind === 'centre' ? `Centre: ${CENTRE_LABEL[spec.centre.style].toLowerCase()}` : BODY_LABEL[spec.body[bi].motif]}</span>
                  {isArms ? <Badge tone="info">pointed — judged by blocking</Badge> : r.class === 'flat' || r.class === 'cup' || r.class === 'ruffle' ? <ShapeBadge shape={r.class} /> : <Badge tone="outline">not checked</Badge>}
                </span>
                <span className="dz-round__sum">
                  {copy(isArms ? armSentence(res.spec, { anchors: [], bridges: sh.bridges.map((b) => ({ from: 0, to: 0, chains: b.chains })) }) : describeParams(r.params))}
                  {!isArms && <span className="dz-why"> — chosen to lie flat ({pct(r.e)})</span>}
                </span>
              </span>
              <span className="dz-round__dia">{cm(2 * r.radiusMm)}</span>
              {r.kind === 'body' && (
                <span className="sf-layer__tools">
                  <IconButton icon="chevron-left" className="dz-up" label="Move inwards" disabled={bi < 1} onClick={() => { const b = spec.body.slice(); [b[bi - 1], b[bi]] = [b[bi], b[bi - 1]]; setSpec({ body: b }); }} />
                  <IconButton icon="trash" label={`Remove body round ${bi + 1}`} onClick={() => setSpec({ body: spec.body.filter((_, j) => j !== bi) })} />
                </span>
              )}
            </div>
            {r.kind === 'centre' && (
              <div className="sf-layer__edit">
                <Chips<SnowCentreStyle> label="Centre" value={spec.centre.style} onChange={(style) => setSpec({ centre: { style } })}
                  options={(Object.keys(CENTRE_LABEL) as SnowCentreStyle[]).map((k) => ({ value: k, label: CENTRE_LABEL[k], title: CENTRE_BLURB[k] }))} />
              </div>
            )}
            {r.kind === 'body' && (
              <div className="sf-layer__edit">
                <Chips<SnowBodyMotif> label={`Body round ${bi + 1}`} value={spec.body[bi].motif} onChange={(motif) => setSpec({ body: spec.body.map((b, j) => (j === bi ? { motif } : b)) })}
                  options={(Object.keys(BODY_LABEL) as SnowBodyMotif[]).map((k) => ({ value: k, label: BODY_LABEL[k], title: BODY_BLURB[k] }))} />
                {spec.body[bi].motif === 'corners' && (
                  <Chips<string> label="Sides" value={String(spec.body[bi].params?.side ?? 'auto')}
                    onChange={(side) => setSpec({ body: spec.body.map((b, j) => (j === bi ? { motif: b.motif, ...(side === 'auto' ? {} : { params: { side } }) } : b)) })}
                    options={[{ value: 'auto', label: 'sides: auto' }, { value: 'chain', label: 'chain sides' }, { value: 'shell', label: 'shell sides' }, { value: 'solid', label: 'solid dc sides' }]} />
                )}
              </div>
            )}
          </li>
        );
      })}
    </ol>
  );

  const controls = (
    <div className="dz-controls">
      {made.error && (
        <DesignError
          message={made.error}
          onNewSeed={() => surprise()}
          onUndo={undo}
          onStartOver={() => setState(initialSnow)}
        />
      )}
      <Working made={{ pending: isDrawing, stopped: false, stop: stopDrawing, again: () => {} }} what="snowflake" />
      <FrozenNote chosen={shown} />
      <Card className="dz-card">
        <div className="dz-sym">
          <div>
            <div className="dz-label">Points</div>
            <div className="small muted">{spec.points === 6 ? 'six, like real ice crystals' : `${spec.points}-pointed star`}</div>
          </div>
          <div className="dz-stepper" role="group" aria-label="Number of points">
            <IconButton icon="chevron-left" label="Fewer points" disabled={spec.points <= 3} onClick={() => setSpec({ points: spec.points - 1 })} />
            <output className="dz-stepper__val" aria-live="polite">{spec.points}</output>
            <IconButton icon="chevron-right" label="More points" disabled={spec.points >= 12} onClick={() => setSpec({ points: spec.points + 1 })} />
          </div>
        </div>
        <div className="dz-orders">
          {[5, 6, 8, 12].map((n) => <button key={n} type="button" className="dz-toggle" aria-pressed={spec.points === n} onClick={() => setSpec({ points: n })}>{n}</button>)}
        </div>
      </Card>

      <Card className="dz-card">
        <div className="dz-card__head">
          <span className="dz-label">Rounds</span>
          <span className="small muted">centre and body lie flat; the arms are pinned out</span>
        </div>
        {layers}
        <Button size="sm" icon="plus" disabled={bodyCount >= 5} onClick={() => setSpec({ body: [...spec.body, { motif: spec.body.length % 2 ? 'corners' : 'hexagon' }] })}>Add a body round</Button>
      </Card>

      <Card className="dz-card stack">
        <div className="dz-label">Arms</div>
        <Chips<TipStyle> label="Tip" value={spec.arm.tip} onChange={(tip) => setSpec({ arm: { ...spec.arm, tip } })}
          options={(['picot', 'trefoil', 'crown', 'spike', 'straight', 'bobble', 'loop', 'cluster'] as TipStyle[]).map((t) => ({ value: t, label: TIP_LABEL[t] }))} />
        <Slider label="Arm length" min={3} max={24} value={spec.arm.length} format={(v) => `ch ${v}`} onChange={(v) => setSpec({ arm: { ...spec.arm, length: v } })} />
        <Slider label="Branch pairs" min={0} max={3} value={spec.arm.branches} format={(v) => (v ? `${v} pair${v > 1 ? 's' : ''} of side ${spec.arm.branchForm === 'chain' ? 'branches' : 'picots'}` : 'none')} disabled={spec.arm.tip === 'loop'} onChange={(v) => setSpec({ arm: { ...spec.arm, branches: v } })} />
        <SegmentedControl<'picot' | 'chain'> label="Side branches" value={spec.arm.branchForm ?? 'picot'} onChange={(f) => setSpec({ arm: { ...spec.arm, branchForm: f === 'chain' ? 'chain' : undefined } })}
          options={[{ value: 'picot', label: 'Picots' }, { value: 'chain', label: 'Real branches' }]} />
        {spec.arm.branchForm === 'chain' && (
          <Slider label="Branch length" min={2} max={8} value={spec.arm.branchLen ?? Math.min(6, Math.max(2, Math.round(spec.arm.length / 3)))} format={(v) => `ch ${v + 1}, ${v} sc back`}
            hint="Each branch is worked back from the hook, then the arm goes on down its spine."
            onChange={(v) => setSpec({ arm: { ...spec.arm, branchLen: v } })} />
        )}
        <Slider label="Picot size" min={3} max={6} value={spec.arm.picot} format={(v) => `ch-${v}`} onChange={(v) => setSpec({ arm: { ...spec.arm, picot: v } })} />
        <div className="sf-row">
          <SegmentedControl<'slst' | 'sc'> label="Back down the spine" value={spec.arm.back} onChange={(back) => setSpec({ arm: { ...spec.arm, back } })}
            options={[{ value: 'slst', label: copy('sl st (fine)') }, { value: 'sc', label: copy('sc (bold)') }]} />
          <Toggle label="Graded branches" checked={!!spec.arm.graded} disabled={spec.arm.branches < 2} onChange={(v) => setSpec({ arm: { ...spec.arm, graded: v } })} />
        </div>
        <Toggle label="Join the tips with an outer round" checked={!!spec.outer} disabled={spec.arm.tip === 'bobble'}
          onChange={(v) => setSpec({ outer: v ? {} : undefined })} />
        <div className="dz-label">Minor points between the arms</div>
        <Chips<MinorStyle> label="Minor points" value={spec.minor.style} onChange={(style) => setSpec({ minor: { ...spec.minor, style } })}
          options={(['none', 'picot', 'spike', 'trefoil'] as MinorStyle[]).map((m) => ({ value: m, label: MINOR_LABEL[m] }))} />
        {spec.minor.style !== 'none' && spec.minor.style !== 'picot' && (
          <Slider label="Minor arm length" min={2} max={12} value={spec.minor.length} format={(v) => `ch ${v}`} onChange={(v) => setSpec({ minor: { ...spec.minor, length: v } })} />
        )}
        <div className="dz-label">Valleys</div>
        <SegmentedControl<ValleyDepth> label="Valley depth" value={spec.valley.depth} onChange={(depth) => setSpec({ valley: { ...spec.valley, depth, chains: undefined } })}
          options={[{ value: 'deep', label: 'Deep' }, { value: 'medium', label: 'Medium' }, { value: 'shallow', label: 'Shallow' }]} />
        <Toggle label={copy('Anchor the bridge with an sc in the valley')} checked={spec.valley.anchor} onChange={(anchor) => setSpec({ valley: { ...spec.valley, anchor } })} />
        <Slider label="Bridge chains" min={0} max={20} value={spec.valley.chains ?? 0}
          format={(v) => (v ? `ch ${v}` : `auto (ch ${[...new Set(sh.bridges.map((b) => b.chains))].join('/')})`)}
          hint="Auto sizes each bridge from the gap it spans and the depth."
          onChange={(v) => setSpec({ valley: { ...spec.valley, chains: v || undefined } })} />
      </Card>

      <Card className="dz-card stack">
        <div className="dz-card__head"><span className="dz-label">What “Surprise me” draws</span><span className="small muted">style and size, for the variations too</span></div>
        <Slider label="Delicate ↔ bold" min={0} max={1} step={0.05} value={state.bold} format={(v) => (v < 0.34 ? 'delicate' : v > 0.66 ? 'bold' : 'balanced')} onChange={(v) => patch({ bold: v })} />
        <Slider label="Rounded ↔ spiky" min={0} max={1} step={0.05} value={state.spiky} format={(v) => (v < 0.34 ? 'rounded' : v > 0.66 ? 'spiky' : 'balanced')} onChange={(v) => patch({ spiky: v })} />
        <Slider label="Plain ↔ ornate" min={0} max={1} step={0.05} value={state.ornate} format={(v) => (v < 0.34 ? 'plain' : v > 0.66 ? 'ornate' : 'balanced')} onChange={(v) => patch({ ornate: v })} />
        <Slider label="Size across the points" min={4} max={14} value={state.sizeCm} format={(v) => `about ${v} cm`} onChange={(v) => patch({ sizeCm: v })} />
        <div className="dz-seed">
          <label className="dz-label" htmlFor="sf-seed">Variation</label>
          <Input id="sf-seed" inputMode="numeric" value={String(wanted ?? state.seed)} onChange={(e) => { const v = parseInt(e.target.value.replace(/\D/g, ''), 10); if (Number.isFinite(v)) surprise(v); }} />
          <Button variant="primary" icon="sparkle" onClick={() => surprise()}>Surprise me</Button>
        </div>
        <SeedNote seed={state.seed} />
      </Card>

      <Card className="dz-card stack">
        <div className="dz-label">Thread</div>
        <label className="ui-field">
          <span className="ui-field__label"><span>Thread and hook</span></span>
          <select className="ui-select" value={state.paramsId} onChange={(e) => patch({ paramsId: e.target.value })}>
            {paramsFile.sets.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}
          </select>
        </label>
        <TermsSwitch page="snowflake" value={terms} />
        <label className="ui-field">
          <span className="ui-field__label"><span>Title</span></span>
          <Input value={spec.title ?? ''} placeholder={title} onChange={(e) => patch({ spec: { ...spec, title: e.target.value || undefined } })} />
        </label>
      </Card>

      <div className="dz-jump">
        {narrow && <MiniPic><SnowPreview shape={sh} size="100%" /></MiniPic>}
        <span className="dz-summary">{checkOk ? <Badge tone="ok" title="Predicted from the pattern, not measured">should block crisply</Badge> : <Badge tone="warning">needs a look</Badge>}<span title="Estimated, not measured">≈ {cm(sh.acrossMm)} across</span></span>
        <Button variant="primary" onClick={() => { setPane('result'); window.scrollTo({ top: 0 }); }}>Snowflake <Icon name="chevron-right" size={18} /></Button>
      </div>
    </div>
  );

  const checkCard = (
    <Card className="dz-card sf-check" data-ok={checkOk}>
      <div className="dz-card__head">
        <span className="dz-label">Snowflake check</span>
        {checkOk ? <Badge tone="ok" dot>should block to a crisp star</Badge> : <Badge tone="warning" dot>needs a look</Badge>}
        {simItem && !simItem.ok && <Badge tone="warning" dot>3D view disagrees</Badge>}
        {(stale || isDrawing) && <Badge>updating…</Badge>}
      </div>
      <p className="sf-check__sum">{check.ok && simItem && !simItem.ok ? `Check: ${simItem.text}` : check.summary}</p>
      <ul className="sf-check__items">
        {check.items.map((it) => (
          <li key={it.id} data-ok={it.ok}><Icon name={it.ok ? 'check' : 'alert'} size={16} /><span>{it.text}</span></li>
        ))}
        {simItem && <li key="sim" data-ok={simItem.ok}><Icon name={simItem.ok ? 'check' : 'alert'} size={16} /><span>{simItem.text}</span></li>}
      </ul>
      <p className="small muted">
        Judging a round as a flat circle only fits the centre and body. The arm round is pointed: it is judged by the predicted pinned-out shape
        (chains at rest length, picots pinned to points, branches at about 50°). An estimate: the 3D view pins the simulated piece to these marks as a second opinion.
      </p>
    </Card>
  );

  const results = (
    <div className="dz-results" data-stale={stale || isDrawing}>
      <Working made={{ pending: isDrawing, stopped: false, stop: stopDrawing, again: () => {} }} what="snowflake" />
      <div className="dz-stats" aria-label="Snowflake statistics">
        <Stat k="Rounds" v={String(res.stats.rounds)} />
        <Stat k="Stitches" v={res.stats.stitches.toLocaleString()} />
        <Stat k="Across (est.)" v={cm(res.stats.diameterMm)} hint={`point to point, blocked; estimated, not measured · ${params.label}`} />
        <Stat k="Thread" v={thread.value} hint={thread.hint} />
      </div>
      <label className="dz-view-pick">
        <span className="dz-label">Show</span>
        <select className="ui-select" value={view} onChange={(e) => setView(e.target.value as View)} aria-label="Show">
          {VIEW_OPTIONS.map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}
        </select>
      </label>
      {view === 'preview' && (
        <Card flush className="sf-stage">
          <SnowPreview shape={sh} size="100%" pins outline label={`Predicted blocked shape of the ${title}`} />
          <div className="sf-stage__legend small muted">
            Predicted pinned-out shape · tips {cm(sh.tipR)} from the centre · valleys {cm(sh.valleyR)} · red dots are pin points
          </div>
        </Card>
      )}
      {view === 'gallery' && (
        <Card className="dz-card">
          <div className="dz-card__head">
            <span className="dz-label">{state.base ? 'More like this' : 'Variations'}</span>
            <span className="small muted">{state.base ? 'small changes to the design you picked' : 'fresh ideas from your style sliders'} · tap one to open it</span>
            <span className="spacer" />
            <Button size="sm" icon="sparkle" onClick={() => patch({ base: spec, gallerySeed: state.gallerySeed + 1 })}>More like this one</Button>
            <Button size="sm" onClick={() => patch({ base: undefined, gallerySeed: state.gallerySeed + 1 })}>Fresh ideas</Button>
          </div>
          <SeedNote seed={state.gallerySeed} what="Ideas set" />
          {!gallery ? <p className="small muted" role="status">Designing {galleryCount} snowflakes…</p> : (
            <ul className="sf-gallery">
              {gallery.map((g, i) => (
                <li key={i}>
                  <button type="button" className="sf-gallery__item" onClick={() => { patch({ spec: g.spec }); setView('preview'); }} aria-label={`Open variation ${i + 1}: ${g.spec.points} points, ${TIP_LABEL[g.spec.arm.tip].toLowerCase()}`}>
                    <SnowPreview shape={g.shape} size="100%" />
                    <span className="sf-gallery__cap">{g.spec.points} pts · {TIP_LABEL[g.spec.arm.tip].toLowerCase()}{g.spec.arm.branches ? ` · ${g.spec.arm.branches} br` : ''} · {cm(g.shape.acrossMm)}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
          {galleryCount < 24 && gallery && <Button size="sm" variant="ghost" onClick={() => setGalleryCount(24)}>Show 12 more</Button>}
        </Card>
      )}
      {view === 'chart' && (
        <Card flush className="dz-chart">
          {res.pattern ? <ChartView pattern={res.pattern} params={params} showFlatness={false} /> : <p className="dz-pad">This design could not be written out as a pattern.</p>}
          <p className="small muted dz-pad">Symbol chart: on a narrow screen one arm is shown enlarged; work it ×{res.spec.points}. Switch to Whole to see the full snowflake.</p>
        </Card>
      )}
      {view === '3d' && res.pattern && (
        <Card flush className="sf-sim">
          <div className="sf-sim__bar">
            <SegmentedControl<'relaxed' | 'blocked'> label="Physics state" value={blocked ? 'blocked' : 'relaxed'} onChange={(v) => setBlocked(v === 'blocked')}
              options={[{ value: 'blocked', label: 'Blocked (pinned)' }, { value: 'relaxed', label: 'Before blocking' }]} />
            {blocked
              ? <Toggle label="Show template" checked={showTemplate} onChange={setShowTemplate} />
              : <Toggle label="Resting on a table" checked={onTable} onChange={setOnTable} />}
          </div>
          <SimView pattern={res.pattern} params={params} blocked={blocked} table={onTable} pins={pins} overlay={showTemplate ? templateSegs : undefined} style={{ height: 420 }} onStatus={setSimStatus} />
          <p className="sf-sim__cap small muted" data-testid="sf-sim-caption">
            {blocked
              ? <>Pinned out on the blocking template: tips, branch tips and valleys held at the template’s {pins.length} pin marks, the rest of the thread settles flat between them.{showTemplate ? ' The template is drawn faintly underneath.' : ''}{simBlock ? ` ${simBlock.message}` : ''}</>
              : onTable
                ? <>Before blocking: the finished piece unpinned, resting on a table — arms lie roughly where they want to, valley chains hang loose.</>
                : <>Before blocking, free in space (no table): the spring model has almost no stiffness against bending, so the body of thin lace crumples here even though it lies flat in reality — use “Resting on a table” for the real look.</>}
            {' '}Approximate spring physics.
          </p>
        </Card>
      )}
      {view === 'template' && (
        <Card className="dz-card">
          <TemplateCard svg={snowflakeTemplateSvg({ ...res, title: `${title} — blocking template` })} title={title} />
        </Card>
      )}
      {checkCard}
      {res.pattern && <Card className="dz-card dz-yarn"><YarnPanel pattern={res.pattern} params={params} compact title="Thread" /></Card>}
      {res.pattern && <Card className="dz-card"><SymmetryPanel pattern={res.pattern} compact /></Card>}
      <Card className="dz-card">
        <div className="dz-card__head">
          <span className="dz-label">Rounds</span>
        </div>
        <table className="dz-table">
          <thead><tr><th scope="col">Rnd</th><th scope="col">Round</th><th scope="col">Judged by</th><th scope="col" className="dz-num-col">Sts</th></tr></thead>
          <tbody>
            {res.rounds.map((r) => (
              <tr key={r.number}>
                <td>{r.number}</td>
                <td><span className="dz-motif">{r.name}</span><span className="dz-motif__sum">{r.kind === 'arms' || r.kind === 'frame' ? `tips at ${cm(r.radiusMm)}` : `${cm(2 * r.radiusMm)} across`}</span></td>
                <td>{r.class === 'pointed' ? <Badge tone="info">pointed round — judged by blocking</Badge> : r.class === 'n/a' ? <Badge tone="outline">not checked</Badge> : <><ShapeBadge shape={r.class} /> <span className="small muted">{pct(r.e)}</span></>}</td>
                <td className="dz-num-col">{r.stitches}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {res.warnings.length > 0 && <ul className="dz-warn">{res.warnings.map((w, i) => <li key={i}><Icon name="alert" size={16} /> <span>{w}</span></li>)}</ul>}
      </Card>
      <Card className="dz-card">
        <div className="dz-card__head">
          <span className="dz-label">Written pattern</span>
          <span className="small muted">{res.diagnostics.length ? `${res.diagnostics.length} problems` : 'checked: no problems'}</span>
          <span className="spacer" />
          <Button size="sm" icon="copy" onClick={() => copyText(text)}>Copy</Button>
        </div>
        <TermsNote text={text} />
        <WrittenText className="dz-code" ariaLabel="The written pattern" text={text} />
      </Card>
    </div>
  );

  return (
    <Page wide className="dz-page sf-page">
      <DesignerHeader
        page="lace" kind="snowflake" line={kindLine('snowflake')} picker={kindSwitch}
        actions={actions}
        start={{ onClick: () => setPresetsOpen(true) }}
        surprise={{ busy: isDrawing, title: 'A new snowflake: a random variation, in the style set under “What Surprise me draws”', onClick: () => surprise() }}
        history={{ undo, redo }}
        how={<>
          <p>Small pointed lace motifs in crochet thread: a flat centre and body, then arms with picot, trefoil or bobble tips and side branches.</p>
          <p>The centre and body are sized so that they should lie flat. The arms are pointed, so they are judged instead by the shape they should take when pinned out to block, with a template to print and pin to. Sizes are estimated from typical stitch sizes, not measured.</p>
        </>}
      />
      <Dialog open={presetsOpen} onClose={() => setPresetsOpen(false)} title={START_WORDS} sheet>
        <div className="dz-presets">
          {[...SNOWFLAKE_PRESETS, ...SNOWFLAKE_BRANCH_PRESETS].map((p) => (
            <button key={p.id} type="button" className="dz-preset" onClick={() => { patch({ spec: p.spec }); setPresetsOpen(false); setPane('design'); }}>
              <span className="dz-preset__name">{p.label}</span>
              <span className="dz-preset__meta">{p.spec.points} points</span>
              <span className="dz-preset__blurb">{copy(p.blurb)}</span>
            </button>
          ))}
        </div>
      </Dialog>
      <SplitPane
        label="Snowflake designer" className="dz-split" columns="minmax(340px, 440px) minmax(0, 1fr)" active={pane} onActiveChange={setPane}
        panes={[
          { id: 'design', label: 'Design', content: controls },
          { id: 'result', label: 'Snowflake', content: results },
        ]}
      />
    </Page>
  );
}

function describeParams(p: Record<string, unknown>): string {
  const parts: string[] = [];
  if (p.st) parts.push(String(p.st));
  if (p.per) parts.push(`${p.per} per point`);
  if (p.size) parts.push(`${p.size} dc each side of the corner`);
  if (p.corner) parts.push(`ch-${p.corner} corner`);
  if (p.gap) parts.push(`ch ${p.gap} inside`);
  if (p.side) parts.push(`${p.side} sides`);
  if (p.minorForm) parts.push(p.minorForm === 'v' ? 'V at the minor points' : 'sc at the minor points');
  if (p.fill) parts.push(`${p.fill} dc per side loop`);
  if (p.inc) parts.push(`${p.inc} inc`);
  if (p.ch) parts.push(`ch ${p.ch} loops`);
  if (p.ringCh) parts.push(`ch-${p.ringCh} ring`);
  return parts.join(' · ');
}
