// Mandala designer: the doily engine in mandala mode — dense textured rounds, a colour per round,
// heavier yarn, larger sizes. Layer builder (with each round's colour on its number disc),
// suggestions, automatic sizing, undo/redo, palette + colour planners + recolour, bigger /
// smaller, seeded "surprise me" with variations, presets, colour-ring preview, chart in colour,
// yarn per colour, symmetry, save / open.
import { useCallback, useDeferredValue, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import {
  Badge, Button, Card, Icon, IconButton, Input, Page, PageHeader, SegmentedControl, ShapeBadge, Slider, SplitPane, Toggle, toast,
} from '@/ui';
import { ChartView } from '@/features/chart/ChartView';
import { SymmetryPanel } from '@/features/symmetry/SymmetryPanel';
import { YarnPanel } from '@/features/yarn/YarnPanel';
import { yarnColorsOf } from '@/core/chart';
import { formatLength, formatMass } from '@/core/yarn';
import { MOTIFS, type GeneratedRound } from '@/core/generate';
import {
  MANDALA_ORDER, MANDALA_PRESETS, biggerMandala, engineSpec, isLight, planMandala, randomMandala, recolourPlan, roundColorsOf, smallerMandala,
  type MandalaColor, type MandalaColorPlan, type MandalaSpec,
} from '@/core/generate/mandala';
import { paramsFile } from '@/core/params';
import { historyOf, record, redo, sync, undo, type History } from '../history';
import { LayerBuilder, RoundShapeBadge } from '../LayerBuilder';
import { SuggestionsPanel } from '../Suggestions';
import { FlatTable, OverallBadge, Stat, copyText, useSaveOpen } from '../DoilyDesigner';
import { DesignerHeader, QuickButton } from '../Header';
import { FrozenNote, SeedNote } from '../contract';
import { useFrozenText } from '@/app/frozen/frozen';
import mandalaTexts from '@/app/frozen/texts/mandala';
import type { GeneratorCall } from '@/app/frozen/key';
import { RedoIcon, UndoIcon } from '../icons';
import { useDesignYarn } from '../yarn';
import { resolveUnlocked } from '../state';
import {
  MANDALA_ORDERS, MANDALA_USUAL, V3_ZONE_ORDERS, ZONE_ORDERS, computeMandala, initialMandala, mandalaPresetPick, surpriseConstraints, layersSpec, mandalaParams, surpriseSpec, toMandalaLayers, variationHolds, variationSeeds, type MandalaLayer, type MandalaState,
} from './state';
import { MANDALA_RECIPES } from '@/core/generate/mandala/recipes';
import { OFFERED_MANDALA_RECIPES } from '@/core/generate/mandala/recipes4';
import { GrowthPicker, MirrorToggle, OrderPicker } from '../ZoneControls';
import { DesignError, guarded, type Guarded } from '../guard';
import { ColorStrip, RingPreview, type RingRound } from './RingPreview';
import { PaletteEditor, PlanPicker, SwatchPicker } from './Colours';
import './mandala.css';

type Design = Pick<MandalaState, 'symmetry' | 'rounds' | 'palette' | 'colorPlan' | 'paletteId'>;
const designOf = (s: MandalaState): Design => ({ symmetry: s.symmetry, rounds: s.rounds, palette: s.palette, colorPlan: s.colorPlan, paletteId: s.paletteId });
const cm = (mm: number) => `${(mm / 10).toFixed(1)} cm`;
const INK = (hex: string) => (isLight(hex) ? '#1d1a16' : '#fffaf2');

export const MANDALA_INTRO = 'A mandala here is a doily worked dense: textured rounds (ridges, crunch, moss, popcorns, front-post ribs, one-round petals) with a colour per round, in DK or worsted cotton, 20–60 cm across. Every round is sized so that it should lie flat.';
export const MANDALA_LIMITS = 'Not offered here yet: overlay and spike stitches and layered petals, which are worked down into earlier rounds. Patterns can be written with them (in the Editor); this designer does not make them yet.';

/** Planned rounds → ring preview rounds in their colours. */
function ringsOf(rounds: Pick<GeneratedRound, 'entries' | 'repeats' | 'rho' | 'r'>[], hexes: string[]): RingRound[] {
  return rounds.map((r, i) => ({ entries: r.entries, reps: r.repeats, rho: r.rho, r: r.r, hex: hexes[i] ?? '#999999' }));
}

/** Ring previews of several specs, computed off the click path (planning only, no compile). */
function useRingThumbs(key: string, specs: () => { id: string; spec: MandalaSpec }[], params: ReturnType<typeof mandalaParams>, on: boolean) {
  const [st, setSt] = useState<{ key: string; items: { id: string; rings: RingRound[]; cm: number; rounds: number }[] } | null>(null);
  useEffect(() => {
    if (!on || st?.key === key) return;
    let cancelled = false;
    const items: { id: string; rings: RingRound[]; cm: number; rounds: number }[] = [];
    const list = specs();
    let i = 0;
    const step = () => {
      if (cancelled) return;
      if (i >= list.length) { setSt({ key, items: items.slice() }); return; }
      const { id, spec } = list[i++];
      try {
        const plan = planMandala(spec, params, { backtrack: false });
        const colors = planColorsHex(spec, plan.planned.map((p) => p.source));
        items.push({ id, rings: ringsOf(plan.planned.map((p) => ({ entries: p.entries, repeats: p.reps, rho: p.pred.rho, r: p.pred.r })), colors), cm: (2 * (plan.planned[plan.planned.length - 1]?.pred.r ?? 0)) / 10, rounds: plan.planned.length });
      } catch { /* skip */ }
      setSt({ key: `${key}:partial`, items: items.slice() });
      setTimeout(step, 0);
    };
    const t = setTimeout(step, 40);
    return () => { cancelled = true; clearTimeout(t); };
  }, [key, on]); // eslint-disable-line react-hooks/exhaustive-deps
  return st?.key.startsWith(key) ? st.items : null;
}

function planColorsHex(spec: MandalaSpec, sources: number[]): string[] {
  const keys = roundColorsOf(spec.colorPlan, sources, spec.rounds, spec.palette);
  return keys.map((k) => spec.palette.find((c) => c.key === k)?.hex ?? '#999999');
}

type MandalaMade = { spec: MandalaSpec } & ReturnType<typeof computeMandala>;
const makeMandala = (spec: MandalaSpec, params: Parameters<typeof computeMandala>[1]): MandalaMade => ({ spec, ...computeMandala(spec, params) });

export default function MandalaDesigner({ state, setState, kindSwitch }: { state: MandalaState; setState: (s: MandalaState) => void; kindSwitch: ReactNode }) {
  const [pane, setPane] = useState('design');
  const [selected, setSelected] = useState<number | null>(null);
  const [addOpen, setAddOpen] = useState(false);
  const [scrub, setScrub] = useState<number | null>(null);
  const [view, setView] = useState<'rings' | 'chart'>('rings');
  const [hist, setHist] = useState<History<Design>>(() => historyOf(designOf(state)));
  const stateRef = useRef(state);
  stateRef.current = state;

  const patch = (p: Partial<MandalaState>) => setState({ ...state, ...p });
  const commit = useCallback((d: Partial<Design>, extra: Partial<MandalaState> = {}) => {
    const s = stateRef.current;
    const next = { ...designOf(s), ...d };
    setHist((h) => record(sync(h, designOf(s)), next));
    setState({ ...s, ...extra, ...next });
  }, [setState]);
  const doUndo = useCallback(() => setHist((h) => { const u = undo(h); if (u !== h) setState({ ...stateRef.current, ...u.present }); return u; }), [setState]);
  const doRedo = useCallback(() => setHist((h) => { const u = redo(h); if (u !== h) setState({ ...stateRef.current, ...u.present }); return u; }), [setState]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable)) return;
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); if (e.shiftKey) doRedo(); else doUndo(); }
      else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') { e.preventDefault(); doRedo(); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [doUndo, doRedo]);

  const deferred = useDeferredValue(state);
  const params = useMemo(() => mandalaParams(deferred), [deferred.paramsId]); // eslint-disable-line react-hooks/exhaustive-deps
  // the surprise draw depends only on the seed, the size, the yarn and the symmetry
  const surpriseKey = JSON.stringify([deferred.seed, deferred.anySymmetry ? 0 : deferred.symmetry, deferred.targetCm, deferred.paramsId, deferred.target, deferred.terms, deferred.surprise, (deferred.surprise ?? 1) >= 2 ? deferred.mirror : 0, (deferred.surprise ?? 1) >= 3 ? deferred.growth ?? "" : ""]);
  // the generator runs during render: a design it cannot make shows a notice in the designer and the
  // last design that worked, instead of crashing the page on every visit (the state is saved)
  const drawnG = useMemo(() => (deferred.mode === 'random' ? guarded<MandalaSpec | null>(() => surpriseSpec(deferred), () => null) : { value: null }), [surpriseKey, deferred.mode]); // eslint-disable-line react-hooks/exhaustive-deps
  const drawn = drawnG.value;
  const asked: MandalaSpec = useMemo(() => (drawn
    ? { ...drawn, palette: deferred.palette, colorPlan: deferred.colorPlan, title: deferred.title || undefined, terms: deferred.terms }
    : layersSpec(deferred)), [drawn, deferred]);
  const lastGood = useRef<MandalaMade | null>(null);
  const made = useMemo((): Guarded<MandalaMade> => {
    const fallback = () => lastGood.current ?? makeMandala(layersSpec(initialMandala), params);
    if (drawnG.error) return { value: fallback(), error: drawnG.error };
    return guarded(() => makeMandala(asked, params), fallback);
  }, [drawnG, asked, params]);
  useEffect(() => { if (!made.error) lastGood.current = made.value; }, [made]);
  const { spec, result, plan } = made.value;
  const eSpec = useMemo(() => engineSpec(spec), [spec]);
  const stale = deferred !== state;
  const call = useMemo<GeneratorCall>(() => ({ generator: 'mandala', input: { spec, params } }), [spec, params]);
  // a preset opens from its frozen text (data/presets), anything else from the generator
  const shown = useFrozenText(call, result.text, mandalaTexts);
  const { actions } = useSaveOpen(shown.text, { call, entry: shown.latest ? undefined : shown.entry });
  const yarn = useDesignYarn(result.pattern, params);
  const yarnColors = useMemo(() => (result.pattern ? yarnColorsOf(result.pattern) : undefined), [result.pattern]);

  const hexOf = (key: string) => spec.palette.find((c) => c.key === key)?.hex ?? '#999999';
  const hexes = result.colors.map(hexOf);
  const rings = useMemo(() => ringsOf(result.rounds, hexes), [result, hexes.join()]); // eslint-disable-line react-hooks/exhaustive-deps
  const colorLabels = useMemo(() => Object.fromEntries(spec.palette.map((c) => [c.key, { label: `${c.key} · ${c.name}`, css: c.hex }])), [spec.palette]);

  const setLayers = (rounds: MandalaLayer[]) => commit({ rounds }, { presetId: undefined });
  const selRound = selected !== null ? result.rounds.find((r) => r.source === selected && !r.auto) : undefined;
  const upto = scrub ?? (selRound ? selRound.number - 1 : undefined);
  const highlight = selRound && result.pattern ? result.pattern.graph.rounds[selRound.number - 1]?.first : undefined;

  const toGuided = () => {
    commit({ symmetry: spec.symmetry, rounds: toMandalaLayers(spec) }, { mode: 'guided', presetId: undefined, ...(spec.mirror !== undefined ? { mirror: spec.mirror } : {}), engine: spec.engine });
    toast('Opened in the layer builder — every round can be changed.');
  };
  const recolour = () => {
    const seed = Math.floor(Math.random() * 1_000_000);
    const { plan: cp, rotate } = recolourPlan(seed, state.palette.length);
    const pal = state.palette.map((c, i, all) => ({ ...all[(i + rotate) % all.length], key: c.key }));
    commit({ colorPlan: cp, palette: pal, rounds: state.rounds.map(({ color: _c, ...r }) => r) });
    toast('Recoloured: same stitches, a new colour plan. Undo to go back.');
  };
  const resize = (dir: 1 | -1) => {
    const base = layersSpec(state);
    const next = dir > 0 ? biggerMandala(base, state.rounds.length * 31 + state.symmetry) : smallerMandala(base);
    if (next.rounds.length === state.rounds.length) { toast('Nothing left to take off: the centre, one round and the edging stay.'); return; }
    setLayers(next.rounds as MandalaLayer[]);
  };

  const summary = (
    <div className="dz-summary" aria-live="polite">
      <OverallBadge result={result} />
      <span>{result.stats.rounds} rnds</span>
      <span title="Estimated from typical stitch sizes, not measured">≈ {cm(result.stats.diameterMm)}{state.targetCm ? ` of ${state.targetCm} cm` : ''}</span>
      <span>{result.used.length} colour{result.used.length === 1 ? '' : 's'}</span>
      {stale && <Badge>updating…</Badge>}
    </div>
  );

  const n = state.symmetry;
  const lockedCount = state.rounds.filter((r) => r.locked).length;
  const colourOfRound = (r: GeneratedRound) => {
    const key = result.colors[r.number - 1];
    const c = spec.palette.find((p) => p.key === key);
    return c ? { hex: c.hex, ink: INK(c.hex), name: `${c.key} · ${c.name}` } : undefined;
  };

  const colourCard = (
    <Card className="dz-card stack mz-colours">
      <div className="dz-card__head">
        <span className="dz-label">Colours</span>
        <span className="small muted">a colour per round</span>
        <span className="spacer" />
        <Button size="sm" icon="sparkle" onClick={recolour}>Recolour</Button>
      </div>
      <ColorStrip hexes={hexes} names={result.colors.map((k) => spec.palette.find((c) => c.key === k)?.name ?? k)} />
      <div className="dz-label mz-sub">Colour plan</div>
      <PlanPicker plan={state.colorPlan} keys={state.palette.length} onChange={(colorPlan: MandalaColorPlan) => commit({ colorPlan })} />
      <div className="dz-label mz-sub">Palette</div>
      <PaletteEditor palette={state.palette} paletteId={state.paletteId}
        onChange={(palette: MandalaColor[], paletteId?: string) => {
          const keys = new Set(palette.map((c) => c.key));
          commit({ palette, paletteId, rounds: state.rounds.map((r) => (r.color && !keys.has(r.color) ? (({ color: _c, ...x }) => x)(r) : r)) });
        }} />
      <p className="small muted mz-p">Tap a round's number in the layer list to give that round its own colour. Colour changes are written into the pattern (<code>Rnd 3 (B):</code>), so the chart, the counter and the yarn estimate follow them.</p>
    </Card>
  );

  const controls = (
    <div className="dz-controls">
      {made.error && (
        <DesignError
          message={made.error}
          onNewSeed={state.mode === 'random' ? () => patch({ seed: state.seed + 1 }) : undefined}
          onUndo={hist.past.length ? doUndo : undefined}
          onStartOver={() => { setHist(historyOf(designOf(initialMandala))); setState(initialMandala); }}
        />
      )}
      <FrozenNote chosen={shown} />
      {state.mode !== 'guided' && (
        <Button size="sm" variant="ghost" icon="chevron-left" className="dz-back" onClick={() => patch({ mode: 'guided' })}>
          {state.mode === 'random' ? 'Back to my rounds' : 'Back to building'}
        </Button>
      )}

      <Card className="dz-card">
        <div className="dz-sym">
          <div>
            <div className="dz-label">Repeats around</div>
            <div className="small muted">{state.mode === 'random' && state.anySymmetry ? 'chosen by the variation' : `${n}-fold: every round is ${n} identical repeats`}</div>
          </div>
          <div className="dz-stepper" role="group" aria-label="Symmetry order">
            <IconButton icon="chevron-left" label="Fewer repeats" disabled={n <= 3} onClick={() => commit({ symmetry: Math.max(3, n - 1) })} />
            <output className="dz-stepper__val" aria-live="polite">{n}</output>
            <IconButton icon="chevron-right" label="More repeats" disabled={n >= 24} onClick={() => commit({ symmetry: Math.min(24, n + 1) })} />
          </div>
        </div>
        <OrderPicker usual={MANDALA_USUAL} value={n} label="Usual for mandalas:" onPick={(o) => commit({ symmetry: o })} />
        <p className="small muted dz-orders__note">To go from {n} to {2 * n}{n === 8 || n === 10 ? ` (or ${1.5 * n})` : ''} part-way out, open a plain round and change the repeats from there.</p>
        {!(state.mode === 'random' && state.surprise !== 2) && (
          <MirrorToggle mirror={state.mode === 'random' ? spec.mirror : state.mirror} n={n} onChange={(v) => patch({ mirror: v })} />
        )}
      </Card>

      {state.mode === 'guided' && (
        <Card className="dz-card">
          <div className="dz-card__head">
            <span className="dz-label">Rounds</span>
            <span className="small muted">centre out · tap a number for its colour</span>
            <span className="spacer" />
            <div className="dz-undo" role="group" aria-label="History">
              <button type="button" className="dz-iconbtn" onClick={doUndo} disabled={!hist.past.length} aria-label="Undo" title="Undo (Ctrl+Z)"><UndoIcon /></button>
              <button type="button" className="dz-iconbtn" onClick={doRedo} disabled={!hist.future.length} aria-label="Redo" title="Redo (Ctrl+Shift+Z)"><RedoIcon /></button>
            </div>
          </div>
          <LayerBuilder
            layers={state.rounds} spec={eSpec} plan={plan} result={result} params={params} yarnPerRound={yarn.perRound} yarnUnits={yarn.units}
            selected={selected} onSelect={(i) => { setSelected(i); setScrub(null); }}
            onChange={(rounds) => setLayers(rounds as MandalaLayer[])} onAdd={() => setAddOpen(true)}
            order={MANDALA_ORDER} insertMotif="solid" roundColor={colourOfRound}
            swatchPicker={(i, close) => (
              <SwatchPicker palette={state.palette} value={state.rounds[i]?.color} onClose={close}
                onPick={(key) => setLayers(state.rounds.map((r, j) => (j === i ? (key ? { ...r, color: key } : (({ color: _c, ...x }) => x)(r)) : r)))} />
            )}
          />
          <div className="dz-resolve">
            <Button size="sm" icon="plus" onClick={() => resize(1)}>Make it bigger</Button>
            <Button size="sm" onClick={() => resize(-1)}>Make it smaller</Button>
            <Button size="sm" icon="sparkle" onClick={recolour}>Recolour</Button>
            <Button size="sm" icon="auto" onClick={() => setLayers(resolveUnlocked(state.rounds) as MandalaLayer[])} disabled={!state.rounds.some((r) => !r.locked && Object.keys(r.params ?? {}).length > 0)}>
              Re-solve unlocked
            </Button>
            <span className="small muted">{lockedCount ? `${lockedCount} locked` : 'Bigger / smaller add or take off a band and keep the edging.'}</span>
          </div>
          <SuggestionsPanel
            spec={eSpec} params={params} targetCm={state.targetCm} open={addOpen}
            onAdd={(layers) => { setLayers([...state.rounds, ...layers]); setSelected(state.rounds.length + layers.length - 1); }}
            onClose={() => setAddOpen(false)}
          />
        </Card>
      )}

      {state.mode === 'random' && <SurpriseCard state={state} patch={patch} result={result} params={params} toGuided={toGuided} />}

      {state.mode === 'presets' && (
        <PresetList state={state} params={params} onPick={(p) => {
          const { symmetry, rounds, palette, colorPlan, paletteId, ...extra } = mandalaPresetPick(p);
          commit({ symmetry, rounds, palette, colorPlan, paletteId }, extra);
        }} toBuild={() => patch({ mode: 'guided' })} />
      )}

      {colourCard}

      <Card className="dz-card stack">
        <div className="dz-label">Size &amp; yarn</div>
        <Slider
          label="Target size" min={10} max={60} step={1} value={state.targetCm || 30}
          format={(v) => `about ${v} cm across`}
          hint={state.mode === 'random' ? 'Surprise me adds rounds until it reaches this size.' : `Now ${cm(result.stats.diameterMm)}. Use “Make it bigger / smaller” to get there.`}
          onChange={(v) => patch({ targetCm: v })}
        />
        <label className="ui-field">
          <span className="ui-field__label"><span>Yarn and hook</span></span>
          <select className="ui-select" value={state.paramsId} onChange={(e) => patch({ paramsId: e.target.value })}>
            {paramsFile.sets.map((p) => <option key={p.id} value={p.id}>{p.label}{/worsted|dk/i.test(p.id) ? '' : ' (finer than usual for a mandala)'}</option>)}
          </select>
        </label>
        <SegmentedControl<'flat' | 'bowl'>
          label="Shape" value={state.target.shape === 'bowl' ? 'bowl' : 'flat'}
          onChange={(s) => patch({ target: s === 'bowl' ? { shape: 'bowl', rounds: 3, amount: 0.25 } : { shape: 'flat' } })}
          options={[{ value: 'flat', label: 'Flat mandala' }, { value: 'bowl', label: 'Bowl / basket' }]}
        />
        {state.target.shape === 'bowl' && <p className="small muted mz-p">A flat base whose last three rounds stop increasing, so the sides rise into a bowl (the same target shape as the doily designer's bowl).</p>}
        <SegmentedControl<'US' | 'UK'> label="Terms" value={state.terms} onChange={(terms) => patch({ terms })} options={[{ value: 'US', label: 'US terms' }, { value: 'UK', label: 'UK terms' }]} />
        <label className="ui-field">
          <span className="ui-field__label"><span>Title</span></span>
          <Input value={state.title} placeholder={result.text.match(/^title: (.*)$/m)?.[1] ?? ''} onChange={(e) => patch({ title: e.target.value })} />
        </label>
      </Card>

      <div className="dz-jump">
        {summary}
        <Button variant="primary" onClick={() => { setPane('result'); window.scrollTo({ top: 0 }); }}>Preview <Icon name="chevron-right" size={18} /></Button>
      </div>
    </div>
  );

  const total = result.rounds.length;
  const shownUpto = upto ?? total - 1;
  const results = (
    <div className="dz-results" data-stale={stale}>
      <div className="dz-stats" aria-label="Pattern statistics">
        <Stat k="Rounds" v={String(result.stats.rounds)} />
        <Stat k="Stitches" v={result.stats.stitches.toLocaleString()} />
        <Stat k="Across (est.)" v={cm(result.stats.diameterMm)} hint={`estimated, not measured · target ${state.targetCm || 30} cm · ${params.label}`} />
        <Stat k="Yarn" v={yarn.value} hint={yarn.hint} />
      </div>

      <Card flush className="mz-hero">
        <div className="mz-hero__bar">
          <SegmentedControl<'rings' | 'chart'> label="Preview" value={view} onChange={setView}
            options={[{ value: 'rings', label: 'Colour rings' }, { value: 'chart', label: 'Chart' }]} />
          <span className="small muted">{result.symmetry ? `${result.symmetry.group} · ` : ''}{result.used.length} colours</span>
        </div>
        {view === 'rings' ? (
          <div className="mz-hero__rings">
            <RingPreview rounds={rings} size={360} upto={upto} label={`Colour preview of ${result.text.match(/^title: (.*)$/m)?.[1] ?? 'the mandala'}`} />
          </div>
        ) : result.pattern ? (
          <div className="mz-hero__chart">
            <ChartView pattern={result.pattern} params={params} showFlatness={false} yarn={yarnColors} uptoRound={upto} highlightNode={highlight}
              onRoundClick={(r) => { const g = result.rounds[r]; if (g && !g.auto) setSelected(g.source); setScrub(null); }} />
          </div>
        ) : <p className="dz-pad">This design could not be written out as a pattern; see the warnings below.</p>}
        <div className="dz-scrub">
          <Slider
            label="Build-up" min={1} max={Math.max(1, total)} value={shownUpto + 1}
            format={(v) => `round ${v} of ${total}${result.rounds[v - 1] ? ` · ${MOTIFS[result.rounds[v - 1].motif].label} · ${cm(2 * result.rounds[v - 1].r)}` : ''}`}
            onChange={(v) => setScrub(v - 1 >= total - 1 ? null : v - 1)}
          />
        </div>
      </Card>

      <Card className="dz-card">
        <div className="dz-card__head"><span className="dz-label">Yarn per colour</span><span className="small muted">estimated, not measured, without spare yarn; the panel below adds the allowance and balls</span></div>
        <ul className="mz-bycolor">
          {result.byColor.map((c) => (
            <li key={c.key}>
              <i style={{ background: c.hex }} aria-hidden="true" />
              <span className="mz-bycolor__name">{c.key} · {c.name}</span>
              <span className="mz-bycolor__rnds small muted">{c.rounds.length} rnd{c.rounds.length === 1 ? '' : 's'}</span>
              <span className="mz-bycolor__m">{formatLength(c.meters, yarn.units)}</span>
              <span className="mz-bycolor__g small muted">{formatMass(c.grams, yarn.units)}</span>
            </li>
          ))}
        </ul>
      </Card>

      {result.pattern && (
        <Card className="dz-card dz-yarn">
          <YarnPanel pattern={result.pattern} params={params} compact colorLabels={colorLabels} />
        </Card>
      )}

      {result.pattern && (
        <Card className="dz-card">
          <SymmetryPanel pattern={result.pattern} compact onSelectRound={(r) => setScrub(r)} />
        </Card>
      )}

      <Card className="dz-card">
        <div className="dz-card__head">
          <span className="dz-label">Flatness</span>
          {summary}
        </div>
        {result.warnings.length > 0 && (
          <ul className="dz-warn">
            {result.warnings.map((w, i) => <li key={i}><Icon name="alert" size={16} /> <span>{w}</span></li>)}
          </ul>
        )}
        <FlatTable result={result} colors={hexes} onPick={(i) => { const g = result.rounds[i]; if (!g.auto) setSelected(g.source); setScrub(null); }} />
        {result.looseLoops > 0 && <p className="small muted">{result.looseLoops} round{result.looseLoops > 1 ? 's lie' : ' lies'} flat only with loose loops (chain slack).</p>}
      </Card>

      <Card className="dz-card">
        <div className="dz-card__head">
          <span className="dz-label">Written pattern</span>
          <span className="small muted">read-only here · {result.diagnostics.length ? `${result.diagnostics.length} problems` : 'checked: no problems'}</span>
          <span className="spacer" />
          <Button size="sm" icon="copy" onClick={() => copyText(shown.text)}>Copy</Button>
        </div>
        <pre className="dz-code" tabIndex={0} aria-label="The written pattern">{shown.text}</pre>
      </Card>
    </div>
  );

  return (
    <Page wide className="dz-page mz-page">
      <DesignerHeader
        title="Mandala designer"
        actions={actions}
        kind={kindSwitch}
        tools={<>
          <QuickButton icon="grid" pressed={state.mode === 'presets'} onClick={() => { patch({ mode: state.mode === 'presets' ? 'guided' : 'presets' }); setPane('design'); }}>Presets</QuickButton>
          <QuickButton icon="sparkle" pressed={state.mode === 'random'} title="A new mandala from a random seed"
            onClick={() => { patch({ mode: 'random', seed: Math.floor(Math.random() * 1_000_000), surprise: 5 }); setPane('design'); }}>Surprise me</QuickButton>
        </>}
        how={<>
          <p>{MANDALA_INTRO}</p>
          <p>Build it round by round, start from a preset, or let Surprise me make one. Colour changes are written into the pattern, so the chart, the counter and the yarn amounts follow them. Sizes and yarn amounts are estimated from typical stitch sizes, not measured.</p>
          <p className="muted">{MANDALA_LIMITS}</p>
        </>}
      />
      <SplitPane
        label="Designer" className="dz-split" columns="minmax(340px, 460px) minmax(0, 1fr)" active={pane} onActiveChange={setPane}
        panes={[
          { id: 'design', label: 'Rounds & colours', content: controls },
          { id: 'result', label: 'Preview & pattern', content: results },
        ]}
      />
    </Page>
  );
}

function SurpriseCard({ state, patch, result, params, toGuided }: {
  state: MandalaState; patch: (p: Partial<MandalaState>) => void; result: ReturnType<typeof computeMandala>['result'];
  params: ReturnType<typeof mandalaParams>; toGuided: () => void;
}) {
  // The six variations hang off a base seed that stays put while one of them is picked, so tapping a
  // variation does not swap the whole row for six new ones. A seed from anywhere else starts a new row.
  const [base, setBase] = useState(state.seed);
  if (!variationHolds(base, state.seed)) setBase(state.seed);
  const seeds = variationSeeds(variationHolds(base, state.seed) ? base : state.seed);
  const v2 = (state.surprise ?? 1) >= 2;
  const v3 = (state.surprise ?? 1) >= 3;
  const v4 = (state.surprise ?? 1) >= 4;
  const key = JSON.stringify([seeds, state.anySymmetry ? 0 : state.symmetry, state.targetCm, state.paramsId, state.palette, state.colorPlan, state.surprise, v2 ? state.mirror : 0, v3 ? state.growth ?? '' : '']);
  const thumbs = useRingThumbs(key, () => seeds.map((seed) => {
    const spec = randomMandala(seed, { ...surpriseConstraints(state), sizeCm: state.targetCm || 30, params, colorPlan: state.colorPlan }, { raw: true });
    return { id: String(seed), spec: { ...spec, palette: state.palette, colorPlan: state.colorPlan } };
  }), params, true);
  return (
    <Card className="dz-card stack">
      <div className="dz-seed">
        <label className="dz-label" htmlFor="mz-seed">Variation</label>
        <Input id="mz-seed" inputMode="numeric" value={String(state.seed)} onChange={(e) => { const v = parseInt(e.target.value.replace(/\D/g, ''), 10); patch({ seed: Number.isFinite(v) ? v : 0 }); }} />
        <Button variant="primary" icon="sparkle" onClick={() => patch({ seed: Math.floor(Math.random() * 1_000_000), surprise: 5 })}>Another one</Button>
      </div>
      <SeedNote seed={state.seed} />
      <SegmentedControl<'4' | '3' | '2' | '1'> label="Surprise style" value={v4 ? '4' : v3 ? '3' : v2 ? '2' : '1'} onChange={(g) => patch({ surprise: g === '4' ? 5 : g === '3' ? 3 : g === '2' ? 2 : 1 })}
        options={[{ value: '4', label: 'Zones' }, { value: '3', label: 'Zones II' }, { value: '2', label: 'Zones I' }, { value: '1', label: 'Bands' }]} />
      <p className="small muted mz-p">Earlier styles are still offered in this version of the app. A variation is the same only in this version: save the pattern to keep it.</p>
      {v3 && <GrowthPicker value={state.growth} onChange={(growth) => patch({ growth })} />}
      <Toggle label={`Let the variation choose the symmetry (${(v3 ? V3_ZONE_ORDERS : v2 ? ZONE_ORDERS : MANDALA_ORDERS).join(', ').replace(/, (\d+)$/, ' or $1')})`} checked={state.anySymmetry} onChange={(v) => patch({ anySymmetry: v })} />
      <p className="small muted mz-p">{v2
        ? 'Zones after traditional round ornament: a centre → one or two rings of petals → open and solid zones taking turns (rays, wedges, trellis; plain, patterned and station bands), the open ones finer towards the edge, the repeats doubling (or growing by half) once → an edge. One colour with the accent on one band or the hub, unless you pick a colour plan.'
        : 'Centre → textured bands between plain or ridge rounds → a petal or shell band → ribs or clusters → edging, with as many bands as the target size needs; never two heavy textures side by side.'}</p>
      <div className="dz-label">Variations</div>
      <ul className="mz-vars" aria-label="Variations: tap one to use it">
        {seeds.map((seed) => {
          const t = thumbs?.find((x) => x.id === String(seed));
          return (
            <li key={seed}>
              <button type="button" className={`mz-var${seed === state.seed ? ' mz-var--on' : ''}`} aria-pressed={seed === state.seed} onClick={() => patch({ seed })} aria-label={`Use variation ${seed}`}>
                {t ? <RingPreview rounds={t.rings} size={96} detail={false} /> : <span className="mz-var__wait" />}
                <span className="small muted">{t ? `${t.cm.toFixed(0)} cm · ${t.rounds} rnds` : `variation ${seed}`}</span>
              </button>
            </li>
          );
        })}
      </ul>
      {state.seed !== base && variationHolds(base, state.seed) && (
        <Button variant="ghost" onClick={() => patch({ seed: base })}>Back to variation {base}</Button>
      )}
      <div className="dz-picked">
        <div className="dz-label">This design (variation {state.seed}, this version of the app)</div>
        <ol className="dz-mini mz-mini">
          {result.rounds.map((r) => (
            <li key={r.number}><i className="dz-dot" style={{ background: result.used.find((c) => c.key === result.colors[r.number - 1])?.hex }} aria-hidden="true" /><span>{MOTIFS[r.motif].label}</span>{r.class !== 'flat' && <RoundShapeBadge r={r} />}</li>
          ))}
        </ol>
        <Button variant="primary" icon="edit" onClick={toGuided}>Edit round by round</Button>
      </div>
    </Card>
  );
}

function PresetList({ state, params, onPick, toBuild }: { state: MandalaState; params: ReturnType<typeof mandalaParams>; onPick: (p: (typeof MANDALA_PRESETS)[number]) => void; toBuild: () => void }) {
  const all = [...MANDALA_PRESETS, ...MANDALA_RECIPES, ...OFFERED_MANDALA_RECIPES];
  const thumbs = useRingThumbs(`presets:${params.id}`, () => all.map((p) => ({ id: p.id, spec: p.spec })), params, true);
  return (
    <div className="dz-presets mz-presets">
      {all.map((p, i) => {
        const t = thumbs?.find((x) => x.id === p.id);
        const recipe = 'recipe' in p ? (p as (typeof MANDALA_RECIPES)[number]).recipe : undefined;
        const head = i === MANDALA_PRESETS.length ? <p key="recipes" className="dz-presets__group">Recipes after traditional round ornament</p>
          : i === MANDALA_PRESETS.length + MANDALA_RECIPES.length ? <p key="checked" className="dz-presets__group">The same recipes, symmetry checked: every round placed about the mirror lines, or declared rotation only where the stitches turn one way</p> : null;
        return [head, (
          <button key={p.id} type="button" className="dz-preset mz-preset" aria-pressed={state.presetId === p.id} onClick={() => onPick(p)}>
            <span className="mz-preset__thumb">{t ? <RingPreview rounds={t.rings} size={84} detail={false} /> : <span className="mz-var__wait" />}</span>
            <span className="mz-preset__text">
              <span className="dz-preset__name">{p.label}</span>
              <span className="dz-preset__meta">{p.spec.symmetry}-fold{p.spec.mirror === false ? ' · rotation only' : ''} · {p.spec.rounds.length} {recipe ? 'layers' : 'rounds'} · about {p.sizeCm} cm · {/dk/.test(p.paramsId) ? 'DK' : 'worsted'}{recipe ? ` · recipe ${recipe.n}${recipe.fit === 'adapted' ? ', adapted' : ''}` : ''}</span>
              <span className="dz-preset__blurb">{p.blurb}</span>
            </span>
          </button>
        )];
      })}
      <p className="small muted">Picking a preset loads it into <button type="button" className="dz-link" onClick={toBuild}>Build</button>, where every round and colour can be changed.</p>
    </div>
  );
}

