// The Design tab: shape, premade designs and "surprise me" (their buttons are in the page's header); the layer builder (rounds centre outward with
// thumbnails, plain-words numbers, flatness, colour, running size; add / insert / duplicate /
// remove / reorder / lock; undo / redo; the corner-group alternatives with one-tap fixes; "add a
// round" suggestions and "the next 3 rounds"); size & edge (target across, stitches per side,
// match another motif); colours; the live preview (drawn motif or symbol chart) with a 3 × 3 peek;
// results (flatness, symmetry, yarn per colour, pattern, half / quarter motifs, 3D); save / open.
import { WrittenText } from '@/app/WrittenText';
import { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Badge, Button, Card, Dialog, Icon, IconButton, Input, SegmentedControl, ShapeBadge, SplitPane, Toggle, toast } from '@/ui';
import { useLibrary, useCopy, MY_MOTIFS_KEY, type Terms } from '@/store';
import { NOT_SAVED, toastWhenStateSaved } from '@/app/savedToast';
import { paramsFile, type ParamSet } from '@/core/params';
import {
  COLOR_PLANS, LAYERS, LAYER_ORDER, MOTIF_PALETTES, MOTIF_PRESETS, MOTIF_SHAPES, SIDES_OF, compatibleRepeats, designMotif, explainLayer, fillerFor,
  fixesFor, matchEdge, partialMotif, partsFor, randomMotif, roundWords, suggestNextLayer, suggestNextRounds,
  type ColorPlanKind, type DesignResult, type LayerSuggestion, type MotifColor, type MotifDesign, type MotifLayer, type MotifShapeKind, type MotifSpec, type Part,
} from '@/core/motif';
import { ChartView } from '@/features/chart/ChartView';
import { SymmetryPanel } from '@/features/symmetry/SymmetryPanel';
import { YarnPanel } from '@/features/yarn/YarnPanel';
import { useSaveOpen, copyText, saveDesignText } from '@/features/designer/DoilyDesigner';
import { FrozenNote } from '@/features/designer/contract';
import type { GeneratorCall } from '@/app/frozen/key';
import type { FrozenChoice } from '@/app/frozen/frozen';
import { historyOf, record, redo, sync, undo, type History } from '@/features/designer/history';
import { LockIcon } from '@/features/designer/icons';
import { START_WORDS } from '@/app/DesignerHeader';
import type { MotifHeadButtons } from '..';
import { useMotifs } from '../useMotifs';
import { TryJoin } from './TryJoin';
import { CornerThumb, MotifArt, Peek, ShapeGlyph } from './MotifArt';
import { TermsSwitch, useDesignText, usePageTerms } from '@/app/pageTerms';
import { TermsNote } from '@/app/TermsNote';
import { plainFlatness } from '@/core/flatness';
import {
  bakeTarget, changeShape, cleanSpec, duplicateLayer, insertLayer, lockLayer, moveLayer, removeLayer, setLayerColor, setLayerParam, unlockLayer, type MotifUiState,
} from './state';

const SimView = lazy(() => import('@/features/sim/SimView').then((m) => ({ default: m.SimView })));

const cm = (mm: number) => `${(mm / 10).toFixed(1)} cm`;
const pct = (x: number) => (Math.round(Math.abs(x) * 100) === 0 ? '±0 %' : `${x >= 0 ? '+' : '−'}${Math.round(Math.abs(x) * 100)} %`);
const SHAPE_LABEL: Record<MotifShapeKind, string> = { triangle: 'Triangle', square: 'Square', pentagon: 'Pentagon', hexagon: 'Hexagon', octagon: 'Octagon', circle: 'Circle' };

const tidy = (s: MotifSpec) => JSON.stringify(cleanSpec(s));

export interface DesignTabProps {
  /** the page's header, with this tab's buttons on it */
  head: (b: MotifHeadButtons) => ReactNode;
  state: MotifUiState;
  setState: (s: MotifUiState | ((p: MotifUiState) => MotifUiState)) => void;
  hydrated: boolean;
  design: DesignResult;
  /** its pattern in the terms of the page */
  text: string; terms: Terms;
  /** the generator call that made the design (kept with a saved pattern) */
  call?: GeneratorCall;
  /** the frozen-preset choice for the text shown (app/frozen) */
  frozen?: FrozenChoice;
  stale: boolean;
  params: ParamSet;
  onUseInLayout: () => void;
  /** after an edit asked for by the Layout tab: save and return there */
  onBackToLayout: () => void;
}

export function DesignTab({ head, state, setState, design, text, terms, call, frozen, stale, params, onUseInLayout, onBackToLayout }: DesignTabProps) {
  const copy = useCopy();
  const [pane, setPane] = useState('design');
  const [selected, setSelected] = useState<number | null>(null);
  const [hist, setHist] = useState<History<MotifSpec>>(() => historyOf(state.spec));
  const stateRef = useRef(state);
  stateRef.current = state;
  const spec = state.spec;
  const n = SIDES_OF[spec.shape];
  const palette = spec.palette?.length ? spec.palette : design.colors;

  /** A design change: recorded for undo. */
  const commit = useCallback((next: MotifSpec, extra: Partial<MotifUiState> = {}) => {
    const s = stateRef.current;
    // (what comes back from the page's state has been tidied: that is no change of the design, and must not become a step of its own)
    setHist((h) => record(tidy(h.present) === tidy(s.spec) ? h : sync(h, s.spec), next));
    setState({ ...s, presetId: undefined, targetNote: undefined, ...extra, spec: next });
  }, [setState]);
  const setLayers = (layers: MotifLayer[]) => commit({ ...spec, layers });
  const doUndo = useCallback(() => setHist((h) => { const u = undo(h); if (u !== h) setState({ ...stateRef.current, spec: u.present }); return u; }), [setState]);
  const doRedo = useCallback(() => setHist((h) => { const u = redo(h); if (u !== h) setState({ ...stateRef.current, spec: u.present }); return u; }), [setState]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT')) return;
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); if (e.shiftKey) doRedo(); else doUndo(); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [doUndo, doRedo]);

  const plan = design.extras.plan;
  const saved = useMotifs();
  const source = { call, entry: frozen?.latest ? undefined : frozen?.entry };
  const { open } = useSaveOpen(text, source);
  const saveMotif = async () => {
    const rec = await saved.save({ ...design, id: state.editingId, spec });
    setState((s) => ({ ...s, editingId: rec.id }));
    const lib = useLibrary.getState();
    if (!Object.values(lib.records).some((r) => r.origin === 'designer' && r.text === text)) saveDesignText(text, source);
    if (!(await useLibrary.getState().flush())) { toast(NOT_SAVED, { tone: 'error', ms: 8000 }); return; }
    void toastWhenStateSaved(MY_MOTIFS_KEY, state.editingId ? 'Updated in My motifs (and saved to My patterns)' : 'Saved to My motifs (and to My patterns)');
  };

  const flatCount = design.rounds?.filter((r) => r.class === 'flat' && !r.loose).length ?? 0;
  const allFlat = design.flat;
  const across = 2 * design.edge.apothemMm;

  const flatShape = allFlat ? 'flat' : design.rounds?.some((r) => r.class === 'cup') ? 'cup' : 'ruffle';
  const summary = (
    <div className="dz-summary" aria-live="polite">
      <ShapeBadge shape={flatShape}>{allFlat ? 'Lies flat' : 'Not flat'}</ShapeBadge>
      <span>{design.rounds?.length ?? 0} rnds</span>
      <span>{cm(across)} across</span>
      {stale && <Badge>updating…</Badge>}
    </div>
  );
  const [sheet, setSheet] = useState<'shape' | 'presets' | null>(null);
  const toPreview = () => { setPane('result'); window.scrollTo({ top: 0 }); };
  const surprise = () => {
    const seed = Math.floor(Math.random() * 1_000_000);
    commit(randomMotif(seed, { shape: spec.shape, rounds: [4, 7], version: 6, params }), { seed });
    setSelected(null);
  };
  const backBanner = state.returnTo && (
    <div className="mo-back" role="status">
      <Icon name="grid" size={18} />
      <span className="small">Editing for the layout <b>“{state.returnTo.project}”</b>{state.targetNote ? <> — {state.targetNote}</> : '. Change what you need, then go back: the layout uses the updated motif.'}</span>
      <Button size="sm" variant="primary" icon="chevron-left" onClick={onBackToLayout}>Back to layout</Button>
    </div>
  );

  const controls = (
    <div className="dz-controls mo-controls">
      {backBanner}
      {frozen && <FrozenNote chosen={frozen} />}
      {/* phones: a compact, sticky preview of the motif above the rounds */}
      <div className="mo-mini" role="group" aria-label="Current motif">
        <button type="button" className="mo-mini__art" onClick={toPreview} aria-label="Show the preview">
          <MotifArt design={design} palette={palette} size={56} />
        </button>
        <span className="mo-mini__text">
          <strong className="mo-mini__title">{design.title}</strong>
          <span className="mo-mini__meta"><ShapeBadge shape={flatShape}>{allFlat ? 'flat' : 'not flat'}</ShapeBadge><span>{cm(across)}</span><span className="muted">{design.edge.sides ? `${design.edge.stitchesPerSide} ${copy(design.edge.stitch)}/side` : `${design.edge.stitchesPerSide} sts`}</span>{stale && <span className="muted">…</span>}</span>
        </span>
        <Button size="sm" variant="primary" onClick={toPreview}>Preview</Button>
      </div>

      {/* the shape, and yarn and hook: every size follows from them, so they have a line at the top (M7) */}
      <div className="mo-yarnrow">
        <button type="button" className="mo-head__btn" onClick={() => setSheet('shape')} aria-haspopup="dialog" aria-label={`Shape: ${SHAPE_LABEL[spec.shape]}. Change it`}>
          <ShapeGlyph shape={spec.shape} size={22} /><span>{SHAPE_LABEL[spec.shape]}</span><span aria-hidden="true" className="mo-head__caret">▾</span>
        </button>
        <label className="mo-yarnrow__label" htmlFor="mo-yarn"><Icon name="hook" size={18} /><span className="mo-wide">Yarn &amp; hook</span><span className="visually-hidden">Yarn and hook</span></label>
        <select id="mo-yarn" className="ui-select mo-yarnrow__select" value={state.paramsId} onChange={(e) => setState((s) => ({ ...s, paramsId: e.target.value }))}>
          {paramsFile.sets.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}
        </select>
      </div>

      <Card className="dz-card mo-rounds-card">
        <div className="dz-card__head">
          <span className="dz-label">Rounds</span>
          <span className="small muted mo-rounds-hint">centre out · tap a round for its settings</span>
        </div>
        <LayerList design={design} spec={spec} params={params} palette={palette} selected={selected} onSelect={setSelected} onLayers={setLayers} />
        <AddRounds spec={spec} params={params} onAdd={(s) => { setLayers(insertLayer(spec.layers, s.at, s.add)); setSelected(s.at + s.add.length - 1); }} />
      </Card>

      <Fold id="size" title="Size" sub={`${cm(across)} across${n ? ` · ${design.edge.stitchesPerSide} ${copy(design.edge.stitch)} per side` : ''}`}>
        <SizeYarn state={state} design={design} saved={saved.motifs} params={params} onApply={(next, note) => commit(next, { targetNote: note || undefined })} />
      </Fold>

      <Fold id="edge" title="Edge" sub={(() => { const l = spec.layers[spec.layers.length - 1]; return l && LAYERS[l.kind].stage === 'edge' ? LAYERS[l.kind].label : 'no edge round'; })()}>
        <EdgeCard state={state} design={design} params={params} saved={saved.motifs} onApply={(next, note) => commit(next, { targetNote: note || undefined })} />
      </Fold>

      <Fold id="colours" title="Colours" sub={<span className="mo-fold__dots">{palette.map((c) => <i key={c.key} style={{ background: c.hex }} />)}<span>{COLOR_PLANS.find((p) => p.kind === (spec.colorPlan?.kind ?? 'each'))?.name}</span></span>}>
        <Colours spec={spec} design={design} onChange={(next) => commit(next)} />
      </Fold>

    </div>
  );

  const results = (
    <div className="dz-results" data-stale={stale}>
      {backBanner}
      <Card className="dz-card mo-hero">
        <div className="dz-card__head">
          <span className="dz-label">{design.title}</span>
          {summary}
          <span className="spacer" />
          <SegmentedControl<'art' | 'chart'> label="Preview" value={state.view} onChange={(view) => setState((s) => ({ ...s, view }))} options={[{ value: 'art', label: 'Colours' }, { value: 'chart', label: 'Chart' }]} />
        </div>
        {state.view === 'art'
          ? <div className="mo-hero__art"><MotifArt design={design} palette={palette} size="100%" title={`${design.title}, drawn from its rounds`} /></div>
          : design.pattern ? <div className="mo-hero__chart"><ChartView pattern={design.pattern} params={params} showFlatness /></div> : <p className="dz-pad">The pattern did not compile.</p>}
        <EdgeReadout design={design} />
      </Card>

      <PeekCard design={design} palette={palette} params={params} />

      <div className="mo-actions">
        <Button variant="primary" icon="library" onClick={() => void saveMotif()}>{state.editingId ? 'Update in my motifs' : 'Save to my motifs'}</Button>
        {state.returnTo
          ? <Button icon="grid" onClick={onBackToLayout}>Back to layout</Button>
          : <Button icon="grid" onClick={() => onUseInLayout()}>Use in a layout →</Button>}
        <Button size="sm" icon="edit" onClick={() => open('editor')}>Editor</Button>
        <Button size="sm" icon="chart" onClick={() => open('chart')}>Chart</Button>
        <Button size="sm" icon="cube" onClick={() => open('sim')}>3D</Button>
        <Button size="sm" icon="counter" onClick={() => open('counter')}>Counter</Button>
      </div>

      <TryJoin design={design} params={params} />

      <Card className="dz-card">
        <div className="dz-card__head"><span className="dz-label">Flatness</span><span className="small muted">{flatCount} of {design.rounds?.length ?? 0} rounds lie flat · {n ? `the centre judged as a circle, then as a ${SHAPE_LABEL[spec.shape].toLowerCase()} from the corners on` : 'every round judged as a circle'}</span></div>
        {design.warnings.length > 0 && <ul className="dz-warn">{design.warnings.map((w, i) => <li key={i}><Icon name="alert" size={16} /> <span>{w}</span></li>)}</ul>}
        <table className="dz-table">
          <thead><tr><th scope="col">Rnd</th><th scope="col">Round</th><th scope="col">Shape</th><th scope="col" className="dz-num-col" title="How far the round's length is from what lies flat: + too long (ruffles), − too short (cups)">Off flat</th><th scope="col" className="dz-num-col">Across</th></tr></thead>
          <tbody>
            {design.rounds?.map((r) => (
              <tr key={r.index} className="dz-row-pick" onClick={() => { if (r.source >= 0 && !r.auto) { setSelected(r.source); setPane('design'); } }}>
                <td>{r.index + 1}</td>
                <td><span className="dz-motif">{LAYERS[r.kind as keyof typeof LAYERS]?.label ?? r.kind}{r.auto ? <Badge tone="outline">added</Badge> : null}</span><span className="dz-motif__sum">{r.shape === 'polygon' ? 'judged at the corners' : 'judged as a circle'} · {r.stitches} sts</span></td>
                <td>{r.class === 'n/a' ? '—' : r.loose ? <ShapeBadge shape="flat" qualifier="loose-loops" /> : <ShapeBadge shape={r.class} />}</td>
                <td className="dz-num-col">{pct(r.e)}</td>
                <td className="dz-num-col">{cm(r.acrossMm)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>

      {design.pattern && <Card className="dz-card"><SymmetryPanel pattern={design.pattern} compact /></Card>}

      {design.pattern && (
        <Card className="dz-card dz-yarn">
          <YarnPanel pattern={design.pattern} params={params} compact defaultOpen title="Yarn for one motif"
            options={{ colorOfRound: (k) => design.bands[k]?.colorKey ?? 'A' }}
            colorLabels={Object.fromEntries(design.colors.map((c) => [c.key, { label: `${c.key} ${c.name}`, css: c.hex }]))} />
        </Card>
      )}

      <Card className="dz-card">
        <div className="dz-card__head">
          <span className="dz-label">Pattern</span>
          <span className="small muted">{design.extras.diagnostics.length ? `${design.extras.diagnostics.length} problems` : 'checked: 0 errors, 0 warnings'}</span>
          <span className="spacer" />
          <TermsSwitch page="motifs" value={terms} />
          <Button size="sm" icon="copy" onClick={() => copyText(text)}>Copy</Button>
          <Button size="sm" icon="download" onClick={() => printText(design.title, text)}>Print</Button>
        </div>
        <TermsNote text={text} />
        <WrittenText className="dz-code" ariaLabel="Generated notation" text={text} />
      </Card>

      <PartsCard design={design} params={params} palette={palette} />

      <SimCard design={design} params={params} />

      <MyMotifs current={state.editingId} onOpen={(m) => {
        const s = cleanSpec(m.spec);
        if (!s) { toast('This motif has no design data to re-open.', { tone: 'error' }); return; }
        commit(s, { editingId: m.id, presetId: undefined });
        setSelected(null);
        setPane('design');
      }} />
    </div>
  );

  return (
    <>
      {head({
        start: { onClick: () => setSheet('presets') },
        surprise: { onClick: surprise, title: `A new ${SHAPE_LABEL[spec.shape].toLowerCase()} from a random variation (this version of the app: save it to keep it), every round still worked out to lie flat` },
        history: { undo: hist.past.length ? doUndo : undefined, redo: hist.future.length ? doRedo : undefined },
      })}
      <SplitPane
        label="Motif designer" className="dz-split mo-split" columns="minmax(340px, 480px) minmax(0, 1fr)" active={pane} onActiveChange={setPane}
        panes={[{ id: 'design', label: 'Rounds', content: controls }, { id: 'result', label: 'Preview & pattern', content: results }]}
      />
      <Dialog open={sheet === 'shape'} onClose={() => setSheet(null)} title="Shape" sheet className="mo-sheet">
        <div className="mo-shapes" role="radiogroup" aria-label="Shape">
          {MOTIF_SHAPES.map((sh) => (
            <button key={sh} type="button" role="radio" aria-checked={spec.shape === sh} className="mo-shape" onClick={() => { if (sh !== spec.shape) { commit(changeShape(spec, sh)); setSelected(null); } setSheet(null); }}>
              <ShapeGlyph shape={sh} />
              <span>{SHAPE_LABEL[sh]}</span>
            </button>
          ))}
        </div>
        {n > 0 && (
          <div className="mo-repeats small">
            <span className="muted">Centre repeats</span>
            {compatibleRepeats(n, spec.repeats ?? 8).slice(0, 5).sort((a, b) => a - b).map((m) => (
              <button key={m} type="button" className="dz-toggle" aria-pressed={plan.m === m} onClick={() => commit({ ...spec, repeats: m })}>{m}</button>
            ))}
            <span className="muted">a multiple of {n}, so the centre shares out over the sides</span>
          </div>
        )}
        <p className="small muted">Changing the shape keeps your rounds where they fit and re-solves them for the new corners.</p>
      </Dialog>
      <Dialog open={sheet === 'presets'} onClose={() => setSheet(null)} title={START_WORDS} sheet className="mo-sheet">
        <PresetGallery open={sheet === 'presets'} current={state.presetId} params={params} onPick={(id) => { const p = MOTIF_PRESETS.find((x) => x.id === id)!; commit(p.spec, { presetId: id, editingId: undefined }); setSelected(null); setSheet(null); }} />
      </Dialog>
    </>
  );
}

function printText(title: string, text: string) {
  const w = window.open('', '_blank');
  if (!w) { toast('Allow pop-ups to print', { tone: 'error' }); return; }
  w.document.write(`<title>${title.replace(/</g, '&lt;')}</title><pre style="white-space:pre-wrap;font:12pt/1.45 ui-monospace,monospace">${text.replace(/&/g, '&amp;').replace(/</g, '&lt;')}</pre>`);
  w.document.close();
  w.print();
}

/* ------------------------------------------------------------------ folding sections */

const foldOpen: Record<string, boolean> = {};
/**
 * A card that folds to one line (its title and the current value) — closed by default on phones so
 * the rounds stay near the top, open on wide screens. The choice is kept while the page is open.
 */
function Fold({ id, title, sub, children }: { id: string; title: string; sub?: ReactNode; children: ReactNode }) {
  const [open, setOpen] = useState(() => foldOpen[id] ?? (typeof window !== 'undefined' && window.innerWidth >= 900));
  return (
    <details className="ui-card dz-card mo-fold" open={open} onToggle={(e) => { const o = (e.currentTarget as HTMLDetailsElement).open; foldOpen[id] = o; if (o !== open) setOpen(o); }}>
      <summary className="mo-fold__head">
        <span className="mo-fold__title">{title}</span>
        {sub && <span className="mo-fold__sub">{sub}</span>}
        <Icon name="chevron-right" size={18} className="mo-fold__chev" />
      </summary>
      <div className="mo-fold__body">{children}</div>
    </details>
  );
}

/* ------------------------------------------------------------------ presets */

const presetCache = new Map<string, MotifDesign>();
function PresetGallery({ open, current, params, onPick }: { open: boolean; current?: string; params: ParamSet; onPick: (id: string) => void }) {
  const copy = useCopy();
  const [, force] = useState(0);
  // thumbnails are made one at a time once the sheet is open
  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    const todo = MOTIF_PRESETS.filter((p) => !presetCache.has(`${p.id}|${params.id}`));
    const step = () => {
      if (cancelled || !todo.length) return;
      const p = todo.shift()!;
      try { presetCache.set(`${p.id}|${params.id}`, designMotif(p.spec, params)); } catch { /* skip */ }
      force((x) => x + 1);
      setTimeout(step, 0);
    };
    const t = setTimeout(step, 30);
    return () => { cancelled = true; clearTimeout(t); };
  }, [open, params]);
  return (
    <div className="mo-presets">
      {MOTIF_PRESETS.map((p) => {
        const d = presetCache.get(`${p.id}|${params.id}`);
        return (
          <button key={p.id} type="button" className="mo-preset" aria-pressed={current === p.id} onClick={() => onPick(p.id)} title={copy(p.blurb)}>
            <span className="mo-preset__art">{d ? <MotifArt design={d} size={64} /> : <ShapeGlyph shape={p.spec.shape} size={40} />}</span>
            <span className="mo-preset__name">{p.label}</span>
          </button>
        );
      })}
    </div>
  );
}

/* ------------------------------------------------------------------ layers */

function LayerList({ design, spec, params, palette, selected, onSelect, onLayers }: {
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
                <span>{LAYERS[a.kind as keyof typeof LAYERS]?.label} <span className="muted">— added: {a.autoReason}</span></span>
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
                    {main && <span className="mo-round__cm">{cm(main.acrossMm)}</span>}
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
      <button type="button" className="mo-dot" style={{ background: color?.hex ?? 'transparent' }} aria-label={`Colour: ${color ? `${color.key} ${color.name}` : 'from the plan'} — change`} onClick={() => setOpen(!open)} />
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
      <div className="dz-sizing" aria-label="Automatic sizing">
        <div className="dz-sizing__head">
          <span className="dz-label">Numbers <span className="small muted">({ex?.rule})</span></span>
          <span className="small muted">Auto = the solver picks what lies flattest with the usual stitches. Tap an alternative to use it.</span>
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

function AddRounds({ spec, params, onAdd }: { spec: MotifSpec; params: ParamSet; onAdd: (s: LayerSuggestion) => void }) {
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
      {!sugs && <p className="small muted">Solving the candidates…</p>}
      {sugs && (
        <>
          <ul className="mo-sugs">
            {sugs.one.map((s) => (
              <li key={s.id}><button type="button" className="mo-sug" onClick={() => onAdd(s)}>
                {preview(s)}
                <span className="mo-sug__text"><span className="mo-sug__name">{s.label} {s.flat ? <ShapeBadge shape="flat" /> : <ShapeBadge shape="ruffle">not flat</ShapeBadge>}</span><span className="small muted">{s.reason}</span></span>
              </button></li>
            ))}
          </ul>
          <div className="dz-label mo-sub">Suggest the next 3 rounds</div>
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

/* ------------------------------------------------------------------ size & edge */

function EdgeReadout({ design }: { design: MotifDesign }) {
  const copy = useCopy();
  const e = design.edge;
  if (!e.sides) return <p className="mo-edge"><strong>Edge:</strong> {e.stitchesPerSide} {e.stitch} round, {cm(2 * e.apothemMm)} across.</p>;
  const corner = e.cornerKind === 'ch-sp' ? `ch-${e.cornerChains} corners` : e.cornerKind === 'stitch' ? 'stitch corners' : 'no marked corners';
  return (
    <p className="mo-edge">
      <strong>Edge:</strong> {e.stitchesPerSide} {copy(e.stitch)} per side, {corner}, side {cm(e.sideMm)}{e.hasChainSpaces ? ` (with ${e.spacesPerSide} chain spaces per side)` : ''} — joins with any motif that has {e.stitchesPerSide} stitches per side.
      <span className="muted"> {cm(2 * e.apothemMm)} flat to flat, {cm(2 * e.circumradiusMm)} corner to corner.</span>
    </p>
  );
}

function useSolve(state: MotifUiState, design: DesignResult, params: ParamSet, onApply: (s: MotifSpec, note: string) => void) {
  const [busy, setBusy] = useState(false);
  const solve = (target: { acrossMm?: number; stitchesPerSide?: number; sideMm?: number }, why: string) => {
    setBusy(true);
    setTimeout(() => {
      try {
        const m = matchEdge({ ...design, spec: state.spec }, target, params);
        onApply(bakeTarget(state.spec, m), `${why}: ${m.target.message}`);
      } catch (e) { toast(`Could not solve: ${(e as Error).message}`, { tone: 'error' }); }
      setBusy(false);
    }, 10);
  };
  return { busy, solve };
}

/** Size: a target size or stitch count (the yarn and hook are chosen at the top of the tab). */
function SizeYarn({ state, design, params, onApply }: { state: MotifUiState; design: DesignResult; saved: MotifDesign[]; params: ParamSet; onApply: (s: MotifSpec, note: string) => void }) {
  const n = SIDES_OF[state.spec.shape];
  const [acrossCm, setAcross] = useState('');
  const [sps, setSps] = useState('');
  const { busy, solve } = useSolve(state, design, params, onApply);
  return (
    <div className="stack">
      <p className="small muted mo-p">Type a size across or a stitch count per side and Solve: the rounds are re-solved for this yarn and hook to match.</p>
      <div className="mo-target">
        <label className="ui-field"><span className="ui-field__label"><span>Across (cm)</span></span>
          <Input inputMode="decimal" placeholder={(2 * design.edge.apothemMm / 10).toFixed(1)} value={acrossCm} onChange={(e) => setAcross(e.target.value)} /></label>
        {n > 0 && <label className="ui-field"><span className="ui-field__label"><span>Stitches per side</span></span>
          <Input inputMode="numeric" placeholder={String(design.edge.stitchesPerSide)} value={sps} onChange={(e) => setSps(e.target.value.replace(/\D/g, ''))} /></label>}
        <Button variant="primary" disabled={busy || (!Number(acrossCm) && !Number(sps))} onClick={() => solve({ ...(Number(acrossCm) ? { acrossMm: Number(acrossCm) * 10 } : {}), ...(Number(sps) ? { stitchesPerSide: Number(sps) } : {}) }, 'Size')}>{busy ? 'Solving…' : 'Solve'}</Button>
      </div>
      {state.targetNote && !state.returnTo && <p className="mo-note small">{state.targetNote}</p>}
    </div>
  );
}

/** Edge: the last round, and matching another motif's edge stitch for stitch. */
function EdgeCard({ state, design, params, saved, onApply }: { state: MotifUiState; design: DesignResult; params: ParamSet; saved: MotifDesign[]; onApply: (s: MotifSpec, note: string) => void }) {
  const spec = state.spec;
  const n = SIDES_OF[spec.shape];
  const [match, setMatch] = useState('');
  const { busy, solve } = useSolve(state, design, params, onApply);
  const last = spec.layers[spec.layers.length - 1];
  const edgeKinds = (['edge', 'edge-granny', 'edge-picot', 'edge-shell'] as const).filter((k) => (n ? LAYERS[k].polygon && (!LAYERS[k].sides || LAYERS[k].sides!.includes(n)) : LAYERS[k].circle));
  const others = [...saved.filter((m) => m.id !== state.editingId).map((m) => ({ id: m.id!, label: `${m.title} (mine)`, d: m })), ...MOTIF_PRESETS.map((p) => ({ id: `preset:${p.id}`, label: p.label, d: undefined as MotifDesign | undefined, spec: p.spec }))];
  return (
    <div className="stack">
      <label className="ui-field"><span className="ui-field__label"><span>Edge round</span></span>
        <select className="ui-select" value={last && LAYERS[last.kind].stage === 'edge' ? last.kind : ''} onChange={(e) => {
          const k = e.target.value as MotifLayer['kind'];
          const layers = last && LAYERS[last.kind].stage === 'edge' ? [...spec.layers.slice(0, -1), ...(k ? [{ kind: k, color: last.color }] : [])] : [...spec.layers, ...(k ? [{ kind: k }] : [])];
          onApply({ ...spec, layers }, '');
        }}>
          <option value="">No edge round</option>
          {edgeKinds.map((k) => <option key={k} value={k}>{LAYERS[k].label}{LAYERS[k].joinable ? ' — best for joining' : ' — decorative'}</option>)}
        </select></label>
      {n > 0 && (
        <div className="mo-target">
          <label className="ui-field mo-grow"><span className="ui-field__label"><span>Match another motif</span></span>
            <select className="ui-select" value={match} onChange={(e) => setMatch(e.target.value)}>
              <option value="">Choose a motif…</option>
              {others.map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}
            </select></label>
          <Button disabled={!match || busy} onClick={() => {
            const o = others.find((x) => x.id === match)!;
            const other = o.d ?? designMotif((o as { spec: MotifSpec }).spec, params);
            solve({ stitchesPerSide: other.edge.stitchesPerSide, sideMm: other.edge.sideMm }, `Matched to ${other.title} (${other.edge.stitchesPerSide} per side)`);
          }}>{busy ? 'Solving…' : 'Match edge'}</Button>
        </div>
      )}
      <EdgeReadout design={design} />
    </div>
  );
}

/* ------------------------------------------------------------------ colours */

function Colours({ spec, design, onChange }: { spec: MotifSpec; design: DesignResult; onChange: (s: MotifSpec) => void }) {
  const palette = spec.palette?.length ? spec.palette : MOTIF_PALETTES[0].colors.slice(0, 4);
  const setPal = (p: MotifColor[]) => onChange({ ...spec, palette: p.map((c, i) => ({ ...c, key: 'ABCDEFGH'[i] })) });
  return (
    <div className="stack">
      <div className="mo-palette">
        {palette.map((c, i) => (
          <span key={c.key} className="mo-swatch">
            <input type="color" aria-label={`Colour ${c.key}`} value={c.hex} onChange={(e) => setPal(palette.map((x, j) => (j === i ? { ...x, hex: e.target.value } : x)))} />
            <span className="mo-swatch__key">{c.key}</span>
            <input className="ui-input mo-swatch__name" aria-label={`Name of colour ${c.key}`} value={c.name} onChange={(e) => setPal(palette.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)))} />
            {palette.length > 1 && <IconButton icon="close" label={`Remove colour ${c.key}`} onClick={() => setPal(palette.filter((_x, j) => j !== i))} />}
          </span>
        ))}
        {palette.length < 8 && <Button size="sm" icon="plus" onClick={() => setPal([...palette, { key: 'X', name: 'New', hex: '#888888' }])}>Colour</Button>}
      </div>
      <div className="mo-palettes" role="group" aria-label="Palettes">
        {MOTIF_PALETTES.map((p) => (
          <button key={p.id} type="button" className="mo-palette-btn" title={p.name} aria-label={`Palette ${p.name}`} onClick={() => setPal(p.colors.slice(0, Math.max(2, Math.min(palette.length, p.colors.length))))}>
            {p.colors.map((c) => <span key={c.key} style={{ background: c.hex }} />)}
          </button>
        ))}
      </div>
      <SegmentedControl<ColorPlanKind> className="mo-plans" label="Colour plan" value={spec.colorPlan?.kind ?? 'each'}
        onChange={(kind) => onChange({ ...spec, colorPlan: { kind, seed: kind === 'random' ? Math.floor(Math.random() * 1e6) : spec.colorPlan?.seed }, layers: spec.layers.map((l) => ({ ...l, color: undefined })) })}
        options={COLOR_PLANS.map((p) => ({ value: p.kind, label: p.name, title: p.blurb }))} />
      <div className="mo-yarn small muted">{Object.entries(design.yarnByColor).map(([k, m]) => `${k} ≈ ${m.toFixed(1)} m`).join(' · ')} per motif</div>
    </div>
  );
}

/* ------------------------------------------------------------------ peek, parts, sim, my motifs */

function PeekCard({ design, palette, params }: { design: DesignResult; palette: MotifColor[]; params: ParamSet }) {
  const n = SIDES_OF[design.shape];
  const filler = useMemo(() => (design.shape === 'octagon' ? (() => { try { return fillerFor(design, params); } catch { return null; } })() : null), [design, params]);
  const note = n === 4 ? 'Squares tile edge to edge.' : n === 6 ? 'Hexagons tile in offset columns.' : n === 3 ? 'Triangles tile point up, point down.'
    : n === 8 ? (filler ? `Octagons leave square gaps: the small square (${filler.edge.stitchesPerSide} sts per side, ${filler.target.exact ? 'matched stitch for stitch' : 'closest'}) fills them.` : 'Octagons leave square gaps: they need a small square filler.')
      : n === 5 ? 'Pentagons do not tile flat — they make balls (12 of them) or need other shapes between.' : 'Circles touch at points and leave gaps; join where they touch.';
  return (
    <Card className="dz-card mo-peekcard">
      <div className="dz-card__head"><span className="dz-label">3 × 3 peek</span><span className="small muted">{note}</span></div>
      <Peek design={design} palette={palette} filler={filler} fillerPalette={palette} />
    </Card>
  );
}

function PartsCard({ design, params, palette }: { design: DesignResult; params: ParamSet; palette: MotifColor[] }) {
  const parts = partsFor(design.shape);
  const [made, setMade] = useState<{ part: Part; d: DesignResult | null }[] | null>(null);
  // made in the background a moment after the design settles (≈ 50–300 ms each)
  useEffect(() => {
    setMade(null);
    if (!parts.length) return;
    const t = setTimeout(() => setMade(parts.map((p) => { try { return { part: p, d: partialMotif(design, p, params) }; } catch { return { part: p, d: null }; } })), 250);
    return () => clearTimeout(t);
  }, [design, params]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!parts.length) return null;
  return (
    <Card className="dz-card stack">
      <div className="dz-card__head">
        <span className="dz-label">Half and quarter motifs</span>
        <span className="small muted">worked in rows, to straighten the edges of a layout</span>
      </div>
      {!made && <p className="small muted">Working out the rows…</p>}
      {made?.map(({ part, d }) => {
        if (!d) return <p key={part} className="small muted">No {part} motif for this design.</p>;
        const full = d.edge.parts?.filter((p) => p.kind === 'full') ?? [];
        const cuts = d.edge.parts?.filter((p) => p.kind === 'cut') ?? [];
        return (
          <div key={part} className="mo-part">
            <div className="mo-part__head">
              <MotifArt design={d} palette={palette} size={112} className="mo-part__art" title={`${d.title}: the straight cut edge with its row ends, the full sides, chevrons for the row direction`} />
              <div className="mo-part__text">
                <strong>{d.title}</strong>
                <span className="small">{full.length} full side{full.length === 1 ? '' : 's'} of {[...new Set(full.map((p) => p.stitches))].join(' / ')} sts (the whole motif has {design.edge.stitchesPerSide}) · {cuts.length} straight cut edge{cuts.length === 1 ? '' : 's'} of {cuts.map((c) => `${c.stitches} row ends`).join(' and ')}</span>
                <span className="small muted">Worked back and forth in {d.bands.length} rows from the middle of the cut edge, in the whole motif's colours.</span>
              </div>
            </div>
            {d.warnings.length > 0 && <ul className="dz-warn">{d.warnings.map((w, i) => <li key={i}><Icon name="alert" size={16} /> <span>{w}</span></li>)}</ul>}
            <details className="mo-part__pattern">
              <summary>▸ Pattern ({d.bands.length} rows)</summary>
              <PartText text={d.text} />
            </details>
          </div>
        );
      })}
    </Card>
  );
}

function SimCard({ design, params }: { design: DesignResult; params: ParamSet }) {
  const [on, setOn] = useState(false);
  return (
    <Card className="dz-card stack">
      <Toggle label="3D view (approximate physics — a tendency, not a verdict)" checked={on} onChange={setOn} />
      {on && design.pattern && <Suspense fallback={<p className="small muted">Loading the 3D view…</p>}><div className="mo-sim"><SimView pattern={design.pattern} params={params} controls /></div></Suspense>}
    </Card>
  );
}

function MyMotifs({ current, onOpen }: { current?: string; onOpen: (m: MotifDesign) => void }): ReactNode {
  const { motifs, ready, save, remove } = useMotifs();
  if (!ready) return null;
  return (
    <Card className="dz-card stack">
      <div className="dz-label">My motifs</div>
      {!motifs.length && <p className="small muted">Saved motifs appear here — and in the Layout tab's motif tray.</p>}
      <ul className="mo-mine">
        {motifs.map((m) => (
          <li key={m.id} className="mo-mine__item" data-current={m.id === current}>
            <button type="button" className="mo-mine__open" onClick={() => onOpen(m)}>
              <MotifArt design={m} size={56} />
              <span><strong>{m.title}</strong><span className="small muted"> · {m.edge.stitchesPerSide} sts per side · {cm(2 * m.edge.apothemMm)}</span></span>
            </button>
            <IconButton icon="copy" label="Duplicate" onClick={() => void save({ ...m, id: undefined, title: `${m.title} (copy)` })} />
            <IconButton icon="trash" label="Delete" onClick={() => void remove(m.id!)} />
          </li>
        ))}
      </ul>
    </Card>
  );
}

function PartText({ text }: { text: string }) {
  const shown = useDesignText(text, usePageTerms('motifs'));
  return <><pre className="dz-code">{shown}</pre><Button size="sm" icon="copy" onClick={() => copyText(shown)}>Copy</Button></>;
}
