// Doily designer: a layer-by-layer builder with suggestions, visible automatic sizing, undo/redo,
// a build-up scrubber on the chart, symmetry analysis and a blocking template.
import { WrittenText } from '@/app/WrittenText';
import { Fragment, useCallback, useDeferredValue, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Badge, Button, Card, Icon, IconButton, Input, Menu, Page, SegmentedControl, ShapeBadge, Slider, SplitPane, Toggle, toast,
} from '@/ui';
import { patternHref } from '@/app';
import { useLibrary, useCopy } from '@/store';
import { toastWhenSaved } from '@/app/savedToast';
import type { SavedSettings } from '@/store/types';
import { ChartView } from '@/features/chart/ChartView';
import { SymmetryPanel } from '@/features/symmetry/SymmetryPanel';
import { PRESETS, MOTIFS, ROUNDS_MAX, ROUNDS_MIN, compatibleOrders, type GenerateResult, type Height, type TargetShape } from '@/core/generate';
import { doilyTemplateSvg } from '@/core/generate/snowflake';
import { paramsFile } from '@/core/params';
import { historyOf, record, redo, sync, undo, type History } from './history';
import { LayerBuilder, RoundShapeBadge, paramSummary, pct } from './LayerBuilder';
import { SuggestionsPanel } from './Suggestions';
import { TemplateCard } from './TemplateCard';
import { RedoIcon, UndoIcon } from './icons';
import { YarnPanel } from '@/features/yarn/YarnPanel';
import { useDesignYarn } from './yarn';
import { afterPick, clampSym, doilySettings, initialState, ovalPick, presetPick, resolveUnlocked, shareCode, sizeCmOf, sizeSetsRounds, toLayers, type DesignerState, type Layer } from './state';
import { DesignError } from './guard';
import { isQuick, makeDoily, sizeMiss } from './make';
import { Working, useMade } from './useMade';
import { FrozenNote, SeedNote, copyShareLink, savedDesign } from './contract';
import { useFrozenText } from '@/app/frozen/frozen';
import doilyTexts from '@/app/frozen/texts/doily';
import type { GeneratorCall } from '@/app/frozen/key';
import type { FrozenEntry } from '@/app/frozen/manifest';
import { AFTER, AfterSource, VintagePresets, VintageRandom, notifyLater, useCatalogue, useVintageEntry } from './vintage';
import { DOILY_RECIPES } from '@/core/generate/mandala/recipes';
import { ROUND_RECIPES } from '@/core/generate/mandala/recipes5';
import { OFFERED_DOILY_RECIPES } from '@/core/generate/mandala/recipes4';
import { OVAL_PRESETS } from '@/core/generate/oval';
import { CATALOGUE3_PRESETS } from '@/core/generate/vintage/catalogue3-presets';
import { OvalCard } from './OvalCard';
import { DesignerHeader, QuickButton } from './Header';
import { GrowthPicker, MirrorToggle, OrderPicker } from './ZoneControls';
import { TermsNote } from '@/app/TermsNote';

/** Orders the doily designer offers as chips (7, 9 and 11 follow, marked unusual). */
const DOILY_USUAL = [4, 5, 6, 8, 10, 12, 16];

const HEIGHTS: Height[] = ['sc', 'hdc', 'dc', 'tr'];
type Design = Pick<DesignerState, 'symmetry' | 'rounds'>;
const designOf = (s: DesignerState): Design => ({ symmetry: s.symmetry, rounds: s.rounds });
/** Under the rounds sliders: what they count, and a miss when no design came out in the range. */
function roundsHint(s: DesignerState, made?: number): string {
  const { roundsMin: lo, roundsMax: hi } = s.random;
  if (made !== undefined && (made < lo || made > hi)) return `No design tried came out flat with ${lo === hi ? lo : `${lo} to ${hi}`} rounds: this one has ${made}.`;
  return 'Counted as the finished pattern numbers them.';
}
const cm = (mm: number) => `${(mm / 10).toFixed(1)} cm`;

/**
 * Save the text a designer shows to My patterns (once per text) and return its id. The text is the
 * pattern from then on (seed contract, decision 65); the generator call is kept beside it only so
 * the design can be regenerated on request.
 */
export function saveDesignText(text: string, source?: DesignSource): string {
  const lib = useLibrary.getState();
  const existing = Object.values(lib.records).find((r) => r.origin === 'designer' && r.text === text);
  if (existing) return existing.id;
  return lib.create({ text, origin: 'designer', design: savedDesign(source?.call, source?.entry, source?.settings) }).id;
}

/** What made a designer's text: the generator call, the frozen preset it is, the page settings that drew it. */
export type DesignSource = { call?: GeneratorCall; entry?: FrozenEntry; settings?: SavedSettings };

/** Save / open-in helpers shared by the designers. `source`: the generator call that made `text`. */
export function useSaveOpen(text: string, source?: DesignSource) {
  const navigate = useNavigate();
  const saved = useRef<{ text: string; id: string } | null>(null);
  const ensureSaved = () => {
    const lib = useLibrary.getState();
    if (saved.current?.text === text && lib.records[saved.current.id]) return saved.current.id;
    const id = saveDesignText(text, source);
    saved.current = { text, id };
    return id;
  };
  const save = () => {
    const again = saved.current?.text === text || Object.values(useLibrary.getState().records).some((r) => r.origin === 'designer' && r.text === text);
    const id = ensureSaved();
    void toastWhenSaved(id, again ? 'Already in My patterns' : 'Saved to My patterns', { action: { label: 'Open', onClick: () => navigate(patternHref('editor', id)) } });
  };
  const open = (feature: string) => navigate(patternHref(feature, ensureSaved()));
  const actions = (
    <>
      <Button variant="primary" icon="library" onClick={save} title="Save to my patterns"><span className="ui-wide-only">Save to my patterns</span><span className="ui-narrow-only">Save</span></Button>
      <Menu
        label="Open in…"
        trigger={<Button icon="more" aria-label="Open in…" title="Open in…"><span className="ui-wide-only">Open in…</span></Button>}
        items={[
          { label: 'Editor', icon: 'edit', onSelect: () => open('editor') },
          { label: 'Chart', icon: 'chart', onSelect: () => open('chart') },
          { label: '3D view', icon: 'cube', onSelect: () => open('sim') },
          { label: 'Counter', icon: 'counter', onSelect: () => open('counter') },
          'separator',
          { label: 'Copy share link', icon: 'copy', onSelect: () => copyShareLink(text) },
        ]}
      />
    </>
  );
  return { save, open, actions };
}

export function copyText(text: string) {
  navigator.clipboard.writeText(text).then(() => toast('Notation copied'), () => toast('Copy failed — select the text and copy it by hand', { tone: 'error' }));
}

export function DoilyDesigner({ state, setState, kindSwitch }: { state: DesignerState; setState: (s: DesignerState) => void; kindSwitch: ReactNode }) {
  const copy = useCopy();
  const [pane, setPane] = useState('design');
  const [selected, setSelected] = useState<number | null>(null);
  const [addOpen, setAddOpen] = useState(false);
  const [scrub, setScrub] = useState<number | null>(null);
  const [hist, setHist] = useState<History<Design>>(() => historyOf(designOf(state)));
  const stateRef = useRef(state);
  stateRef.current = state;

  const patch = (p: Partial<DesignerState>) => setState({ ...state, ...p });
  const patchRandom = (p: Partial<DesignerState['random']>) => patch({ random: { ...state.random, ...p } });
  /** A preset picked: its layers recorded for undo, the rest of the page set with them. */
  const pick = ({ symmetry, rounds, ...extra }: ReturnType<typeof presetPick>) => commit({ symmetry, rounds }, extra);
  /** A design change (symmetry or layers): recorded for undo. */
  const commit = useCallback((d: Partial<Design>, extra: Partial<DesignerState> = {}) => {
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

  const cat = useCatalogue();
  const deferred = useDeferredValue(state);
  // small designs are made during render, the rest in a worker (a 40 cm doily takes most of a minute);
  // a design the generator cannot make shows a notice and the last design that worked, instead of
  // crashing the page on every visit (the state is saved)
  const usesCat = deferred.mode === 'random' && (!!deferred.random.vintage || !!deferred.random.like);
  const made = useMade({ kind: 'doily', state: deferred, catalogue: !!cat }, JSON.stringify([deferred, usesCat && !!cat]), isQuick(deferred), () => makeDoily(initialState));
  const { spec, result, params, plan, call, strays } = made.value;
  // a preset opens from its frozen text (data/presets), anything else from the generator
  const shown = useFrozenText(call, result.text, doilyTexts);
  // entry points from the Vintage collection and the Techniques view (?after=, ?like=, ?add=…)
  const applyEntry = useCallback((c: { state?: Partial<DesignerState>; layers?: Layer[]; append?: Layer[]; message?: string }) => {
    const s = stateRef.current;
    const rounds = c.layers ?? (c.append ? [...s.rounds, ...c.append] : undefined);
    const { symmetry, ...extra } = c.state ?? {};
    // a design loaded whole (after a vintage piece, a technique) carries only the engine it names
    commit({ ...(rounds ? { rounds } : {}), ...(symmetry ? { symmetry } : {}) }, c.layers ? { engine: undefined, oval: undefined, drawHeights: undefined, ...extra } : extra);
    if (c.append) setSelected(s.rounds.length + c.append.length - 1);
    notifyLater(c.message);
  }, [commit]);
  useVintageEntry(cat, applyEntry);
  const stale = deferred !== state || made.pending;
  const { actions } = useSaveOpen(shown.text, { call, entry: shown.latest ? undefined : shown.entry, settings: made.standIn ? undefined : doilySettings(made.value.state) });
  const yarn = useDesignYarn(result.pattern, params);

  const setLayers = (rounds: Layer[]) => commit({ rounds }, { presetId: undefined });
  const selRound = selected !== null ? result.rounds.find((r) => r.source === selected && !r.auto) : undefined;
  const upto = scrub ?? (selRound ? selRound.number - 1 : undefined);
  const highlight = selRound && result.pattern ? result.pattern.graph.rounds[selRound.number - 1]?.first : undefined;

  const toGuided = () => {
    commit({ symmetry: spec.symmetry, rounds: toLayers(spec) }, { mode: 'guided', presetId: undefined, ...(spec.mirror !== undefined ? { mirror: spec.mirror } : {}), engine: spec.engine, oval: undefined, drawHeights: spec.style?.heights });
    toast('Opened in the layer builder — every round can be changed.');
  };

  const summary = (
    <div className="dz-summary" aria-live="polite">
      {!made.standIn && (
        <>
          <OverallBadge result={result} />
          <span>{result.stats.rounds} rnds</span>
          <span title="Estimated from typical stitch sizes, not measured">≈ {cm(result.stats.diameterMm)}{state.targetCm && !stale && !made.stopped ? ` of ${state.targetCm} cm` : ''}</span>
        </>
      )}
      {stale && <Badge>designing…</Badge>}
    </div>
  );

  const seedPicks = state.mode === 'random' && (state.random.anySymmetry || !!state.random.vintage || !!state.random.like);
  const n = seedPicks ? spec.symmetry : clampSym(state.symmetry);
  const orders = compatibleOrders(n);
  const lockedCount = state.rounds.filter((r) => r.locked).length;

  const controls = (
    <div className="dz-controls">
      {made.error && (
        <DesignError
          message={made.error}
          onNewSeed={state.mode === 'random' ? () => patch({ random: { ...state.random, seed: state.random.seed + 1 } }) : undefined}
          onUndo={hist.past.length ? doUndo : undefined}
          onStartOver={() => { setHist(historyOf(designOf(initialState))); setState({ ...initialState, kind: state.kind }); }}
        />
      )}
      <Working made={made} what="doily" />
      {!made.standIn && <FrozenNote chosen={shown} />}
      {state.mode !== 'guided' && (
        <Button size="sm" variant="ghost" icon="chevron-left" className="dz-back" onClick={() => patch({ mode: 'guided' })}>
          {state.mode === 'random' ? 'Back to my layers' : 'Back to building'}
        </Button>
      )}

      <Card className="dz-card">
        <div className="dz-sym">
          <div>
            <div className="dz-label">Repeats around</div>
            <div className="small muted">{seedPicks ? `${n}-fold, chosen by the variation${state.random.vintage || state.random.like ? ' from the vintage pieces' : ''}` : `${n}-fold symmetry: every round is ${n} identical repeats`}</div>
          </div>
          <div className="dz-stepper" role="group" aria-label="Symmetry order">
            <IconButton icon="chevron-left" label="Fewer repeats" disabled={state.symmetry <= 3} onClick={() => commit({ symmetry: clampSym(state.symmetry - 1) })} />
            <output className="dz-stepper__val" aria-live="polite">{n}</output>
            <IconButton icon="chevron-right" label="More repeats" disabled={state.symmetry >= 24} onClick={() => commit({ symmetry: clampSym(state.symmetry + 1) })} />
          </div>
        </div>
        {!seedPicks && <OrderPicker usual={DOILY_USUAL} value={n} onPick={(o) => commit({ symmetry: o })} />}
        {!(state.mode === 'guided' && state.oval) && !state.random.vintage && !state.random.like && (
          <MirrorToggle mirror={state.mode === 'random' ? spec.mirror : state.mirror} n={n} onChange={(v) => patch({ mirror: v })} />
        )}
        {state.mode === 'guided' && (orders.divisors.length > 0 || orders.multiples.length > 0) && (
          <div className="dz-orders">
            <span className="small muted">Keeps the design's character:</span>
            {[...orders.divisors, ...orders.multiples].map((o) => (
              <button key={o} type="button" className="dz-toggle" onClick={() => commit({ symmetry: o })} title={o < n ? `${o} bigger repeats` : `${o} smaller repeats`}>{o}</button>
            ))}
            <span className="small muted dz-orders__note">
              Changing it works out every unlocked layer again for the new count{lockedCount ? `; the ${lockedCount} locked layer${lockedCount > 1 ? 's keep their' : ' keeps its'} numbers per repeat, so stitch totals scale` : ''}.
              To go from {n} to {2 * n} points part-way out, open a layer and use “double the repeats”.
            </span>
          </div>
        )}
      </Card>

      {state.mode === 'guided' && state.oval && (
        <OvalCard oval={state.oval} onChange={(oval) => patch({ oval, presetId: undefined })} onRound={() => patch({ oval: undefined, presetId: undefined })} />
      )}

      {state.mode === 'guided' && !state.oval && (
        <Card className="dz-card">
          <div className="dz-card__head">
            <span className="dz-label">Layers</span>
            <span className="small muted">centre out · tap one for its numbers</span>
            <span className="spacer" />
            <div className="dz-undo" role="group" aria-label="History">
              <button type="button" className="dz-iconbtn" onClick={doUndo} disabled={!hist.past.length} aria-label="Undo" title="Undo (Ctrl+Z)"><UndoIcon /></button>
              <button type="button" className="dz-iconbtn" onClick={doRedo} disabled={!hist.future.length} aria-label="Redo" title="Redo (Ctrl+Shift+Z)"><RedoIcon /></button>
            </div>
          </div>
          <LayerBuilder
            layers={state.rounds} spec={spec} plan={plan} result={result} params={params} yarnPerRound={yarn.perRound} yarnUnits={yarn.units}
            selected={selected} onSelect={(i) => { setSelected(i); setScrub(null); }}
            onChange={(rounds) => setLayers(rounds)} onAdd={() => setAddOpen(true)}
          />
          <div className="dz-resolve">
            <Button size="sm" icon="auto" onClick={() => setLayers(resolveUnlocked(state.rounds))} disabled={!state.rounds.some((r) => !r.locked && (Object.keys(r.params ?? {}).length > 0))}>
              Work out the unlocked layers again
            </Button>
            <span className="small muted">{lockedCount ? `${lockedCount} locked` : 'Lock a layer to keep its numbers.'}</span>
          </div>
          <SuggestionsPanel
            spec={spec} params={params} targetCm={state.targetCm} open={addOpen}
            onAdd={(layers) => { setLayers([...state.rounds, ...layers]); setSelected(state.rounds.length + layers.length - 1); }}
            onClose={() => setAddOpen(false)}
          />
        </Card>
      )}

      {state.mode === 'random' && (
        <Card className="dz-card stack">
          <div className="dz-seed">
            <label className="dz-label" htmlFor="dz-seed">Variation</label>
            <Input id="dz-seed" inputMode="numeric" value={String(state.random.seed)} onChange={(e) => { const v = parseInt(e.target.value.replace(/\D/g, ''), 10); patchRandom({ seed: Number.isFinite(v) ? v : 0 }); }} />
            <Button variant="primary" icon="sparkle" aria-busy={stale} onClick={() => patchRandom({ seed: Math.floor(Math.random() * 1_000_000), version: 9 })}>Another one</Button>
          </div>
          <SeedNote seed={state.random.seed} />
          {!state.random.vintage && !state.random.like && (
            <GrowthPicker value={state.random.growth} onChange={(growth) => patchRandom({ growth })} />
          )}
          <p className="small muted dz-share">Design code (this version of the app only; to keep the design, save it or copy its share link): <code>{shareCode(state, spec)}</code></p>
          <VintageRandom cat={cat} state={state} patch={patchRandom} />
          {state.random.like
            ? <p className="small muted" data-rounds-by-piece>Rounds: “more like this” follows the vintage piece's own layers, so it has about as many rounds as the piece.</p>
            : sizeSetsRounds(state)
            ? <p className="small muted" data-rounds-by-size>Rounds: the target size ({sizeCmOf(state)} cm) decides how many. Set the size to “no target” to choose a range.</p>
            : (
              <>
                <Slider label="Fewest rounds" min={ROUNDS_MIN} max={ROUNDS_MAX} value={state.random.roundsMin} onChange={(v) => patchRandom({ roundsMin: v, roundsMax: Math.max(v, state.random.roundsMax) })} />
                <Slider label="Most rounds" min={ROUNDS_MIN} max={ROUNDS_MAX} value={state.random.roundsMax} onChange={(v) => patchRandom({ roundsMax: v, roundsMin: Math.min(v, state.random.roundsMin) })}
                  hint={roundsHint(state, stale || made.stopped ? undefined : result.stats.rounds)} />
              </>
            )}
          <Toggle label="Let the variation choose the symmetry" checked={state.random.anySymmetry} onChange={(v) => patchRandom({ anySymmetry: v })} />
          {!made.standIn && <div className="dz-picked" data-stale={stale}>
            <div className="dz-label">{stale || made.stopped ? 'The design before' : 'This design'}</div>
            <ol className="dz-mini">
              {result.rounds.map((r) => <li key={r.number}><span>{MOTIFS[r.motif].label}</span><RoundShapeBadge r={r} /></li>)}
            </ol>
            <Button variant="primary" icon="edit" disabled={stale || made.stopped} onClick={toGuided}>Edit layer by layer</Button>
          </div>}
        </Card>
      )}

      {state.mode === 'presets' && (
        <div className="dz-presets">
          {PRESETS.map((p) => (
            <button
              key={p.id} type="button" className="dz-preset" aria-pressed={state.presetId === p.id}
              onClick={() => pick(presetPick(p, 'classic', state))}
            >
              <span className="dz-preset__name">{p.label}</span>
              <span className="dz-preset__meta">{p.spec.symmetry}-fold · {p.spec.rounds.length} rounds</span>
              <span className="dz-preset__blurb">{copy(p.blurb)}</span>
            </button>
          ))}
          <p className="dz-presets__group">Recipes after traditional round ornament and the lace books</p>
          {DOILY_RECIPES.map((p) => (
            <button
              key={p.id} type="button" className="dz-preset" aria-pressed={state.presetId === p.id}
              onClick={() => pick(presetPick(p, 'recipe', state))}
            >
              <span className="dz-preset__name">{p.label}</span>
              <span className="dz-preset__meta">{p.spec.symmetry}-fold{p.spec.mirror === false ? ' · rotation only' : ''} · {p.spec.rounds.length} layers · recipe {p.recipe.n}{p.recipe.fit === 'adapted' ? ', adapted' : ''}</span>
              <span className="dz-preset__blurb">{copy(p.blurb)}</span>
            </button>
          ))}
          <p className="dz-presets__group">The same recipes, symmetry checked: every round placed about the mirror lines, or declared rotation only where the stitches turn one way</p>
          {OFFERED_DOILY_RECIPES.map((p) => (
            <button
              key={p.id} type="button" className="dz-preset" aria-pressed={state.presetId === p.id}
              onClick={() => pick(presetPick(p, 'recipe', state))}
            >
              <span className="dz-preset__name">{p.label}</span>
              <span className="dz-preset__meta">{p.spec.symmetry}-fold{p.spec.mirror === false ? ' · rotation only' : ' · mirror-symmetric'} · {p.spec.rounds.length} layers · recipe {p.recipe.n}{p.recipe.fit === 'adapted' ? ', adapted' : ''}</span>
              <span className="dz-preset__blurb">{copy(p.blurb)}</span>
            </button>
          ))}
          <p className="dz-presets__group">Round catalogue: lily fans, star lattice, insertion columns, gathered spikes</p>
          {CATALOGUE3_PRESETS.map((p) => (
            <button
              key={p.id} type="button" className="dz-preset" aria-pressed={state.presetId === p.id}
              onClick={() => pick(presetPick(p, 'recipe', state))}
            >
              <span className="dz-preset__name">{p.label}</span>
              <span className="dz-preset__meta">{p.spec.symmetry}-fold · mirror-symmetric · {p.spec.rounds.length} layers · {MOTIFS[p.layer].label}</span>
              <span className="dz-preset__blurb">{copy(p.blurb)}</span>
            </button>
          ))}
          <p className="dz-presets__group">Ovals: a foundation chain worked round both sides, the increases at the ends</p>
          {OVAL_PRESETS.map((p) => (
            <button
              key={p.id} type="button" className="dz-preset" aria-pressed={state.presetId === p.id}
              onClick={() => patch(ovalPick(p))}
            >
              <span className="dz-preset__name">{p.label}</span>
              <span className="dz-preset__meta">oval · {p.oval.rounds.length + 1} rounds · {p.oval.length} sts of straight side</span>
              <span className="dz-preset__blurb">{copy(p.blurb)}</span>
            </button>
          ))}
          <p className="dz-presets__group">Vintage rounds: growth and figures from the old pattern books</p>
          {ROUND_RECIPES.map((p) => (
            <button
              key={p.id} type="button" className="dz-preset" aria-pressed={state.presetId === p.id}
              onClick={() => pick(presetPick(p, 'recipe', state))}
            >
              <span className="dz-preset__name">{p.label}</span>
              <span className="dz-preset__meta">{p.spec.symmetry}-fold{p.spec.mirror === false ? ' · rotation only' : ''} · {p.spec.rounds.length} layers · {p.recipe.shows}</span>
              <span className="dz-preset__blurb">{copy(p.blurb)}</span>
            </button>
          ))}
          <p className="small muted">Picking a preset loads it into <button type="button" className="dz-link tap-text" onClick={() => patch({ mode: 'guided' })}>Build</button>, where every round can be changed.</p>
          <VintagePresets
            cat={cat} presetId={state.presetId}
            onPick={(p) => pick(afterPick(p.id, p.recon))}
          />
        </div>
      )}

      <Card className="dz-card stack">
        <div className="dz-label">Size &amp; yarn</div>
        <Slider
          label="Target size" min={0} max={60} step={1} value={state.targetCm}
          format={(v) => (v ? `about ${v} cm in ${params.label.split(',')[0].toLowerCase()}` : 'no target')}
          hint={state.targetCm ? `${stale ? '' : `Now about ${cm(result.stats.diameterMm)} across (estimated). ${sizeSetsRounds(state) && state.mode === 'random' && !made.stopped ? sizeMiss(result.stats.diameterMm / 10, state.targetCm) : ''}`}Suggestions and “Surprise me” keep to it.` : 'Suggestions and “Surprise me” will keep to it.'}
          onChange={(v) => patch({ targetCm: v })}
        />
        <label className="ui-field">
          <span className="ui-field__label"><span>Yarn and hook</span></span>
          <select className="ui-select" value={state.paramsId} onChange={(e) => patch({ paramsId: e.target.value })}>
            {paramsFile.sets.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}
          </select>
        </label>
        <SegmentedControl<'US' | 'UK'> label="Pattern written in" value={state.terms} onChange={(terms) => patch({ terms })} options={[{ value: 'US', label: 'US terms' }, { value: 'UK', label: 'UK terms' }]} />
        <label className="ui-field">
          <span className="ui-field__label"><span>Title</span></span>
          <Input value={state.title} placeholder={result.text.match(/^title: (.*)$/m)?.[1] ?? ''} onChange={(e) => patch({ title: e.target.value })} />
        </label>
      </Card>

      <Card className="dz-card stack">
        <div className="dz-label">Shape</div>
        <SegmentedControl<TargetShape>
          label="Target shape" value={state.target.shape} onChange={(shape) => patch({ target: { ...state.target, shape } })}
          options={[{ value: 'flat', label: 'Flat' }, { value: 'ruffle', label: 'Ruffled edge' }, { value: 'bowl', label: 'Bowl' }]}
        />
        {state.target.shape !== 'flat' && (
          <>
            <Slider label="Rounds off flat" min={1} max={4} value={state.target.rounds ?? 2} onChange={(v) => patch({ target: { ...state.target, rounds: v } })} format={(v) => `last ${v}`} />
            <Slider label={state.target.shape === 'ruffle' ? 'How much over' : 'How much under'} min={0.05} max={0.4} step={0.05} value={state.target.amount ?? 0.15} onChange={(v) => patch({ target: { ...state.target, amount: v } })} format={(v) => `${Math.round(v * 100)}% past flat`} />
          </>
        )}
        <Slider label="Texture" min={0} max={1} step={0.05} value={state.lacy} onChange={(v) => patch({ lacy: v })} format={(v) => (v < 0.34 ? 'solid' : v > 0.66 ? 'lacy' : 'balanced')} hint={state.mode === 'random' && !state.random.vintage && !state.random.like
          ? 'Solid: more closed rounds. Lacy: more nets, rays and trellis, fewer closed rounds.'
          : 'Here the layers are already chosen, so this only decides close calls: longer chains when lacy. In “Surprise me” it also decides how many rounds are open.'} />
        <div className="ui-field">
          <span className="ui-field__label"><span>Stitch heights</span></span>
          <div className="row" role="group" aria-label="Stitch heights the designer may use">
            {HEIGHTS.map((h) => {
              const on = state.heights.includes(h);
              return (
                <button key={h} type="button" className="dz-toggle" aria-pressed={on}
                  onClick={() => { const next = on ? state.heights.filter((x) => x !== h) : HEIGHTS.filter((x) => x === h || state.heights.includes(x)); if (next.length) patch({ heights: next, drawHeights: undefined }); }}>
                  {copy(h)}
                </button>
              );
            })}
          </div>
          {!stale && !made.stopped && strays && <p className="dz-warn dz-strays" role="status">{strays}</p>}
          {state.heights.length < HEIGHTS.length && (
            <span className="ui-field__hint">
              {state.mode === 'random' && !state.random.vintage && !state.random.like
                ? copy('The whole design keeps to these. ')
                : 'The layers here are already chosen, so a round that cannot be worked in these keeps its own stitches, and is named here. '}
              {copy('Chain loops are still held by sc; popcorns, bobbles and clusters count as dc, puffs as hdc, anything taller than tr as tr.')}
            </span>
          )}
        </div>
      </Card>

      <div className="dz-jump">
        {summary}
        <Button variant="primary" onClick={() => { setPane('result'); window.scrollTo({ top: 0 }); }}>Chart <Icon name="chevron-right" size={18} /></Button>
      </div>
    </div>
  );

  const total = result.rounds.length;
  const shownUpto = upto ?? total - 1;
  const results = made.standIn ? <div className="dz-results"><Working made={made} what="doily" /></div> : (
    <div className="dz-results" data-stale={stale}>
      <Working made={made} what="doily" />
      <div className="dz-stats" aria-label="Pattern statistics">
        <Stat k="Rounds" v={String(result.stats.rounds)} />
        <Stat k="Stitches" v={result.stats.stitches.toLocaleString()} />
        <Stat k="Across (est.)" v={cm(result.stats.diameterMm)} hint={`estimated, not measured · ${state.targetCm ? `target ${state.targetCm} cm · ` : ''}${params.label}`} />
        <Stat k="Yarn" v={yarn.value} hint={yarn.hint} />
      </div>

      {state.mode !== 'random' && state.presetId?.startsWith(AFTER) && <AfterSource cat={cat} id={state.presetId} made={result.pattern} />}

      <Card flush className="dz-chart">
        {result.pattern
          ? <ChartView pattern={result.pattern} params={params} showFlatness uptoRound={upto} highlightNode={highlight} onRoundClick={(r) => { const g = result.rounds[r]; if (g && !g.auto) setSelected(g.source); setScrub(null); }} />
          : <p className="dz-pad">This design could not be written out as a pattern; see the warnings below.</p>}
        <div className="dz-scrub">
          <Slider
            label="Build-up" min={1} max={Math.max(1, total)} value={shownUpto + 1}
            format={(v) => `round ${v} of ${total}${result.rounds[v - 1] ? ` · ${MOTIFS[result.rounds[v - 1].motif].label} · ${cm(2 * result.rounds[v - 1].r)}` : ''}`}
            onChange={(v) => setScrub(v - 1 >= total - 1 ? null : v - 1)}
          />
        </div>
      </Card>

      {result.pattern && (
        <Card className="dz-card dz-yarn">
          <YarnPanel pattern={result.pattern} params={params} compact />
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
        <FlatTable result={result} onPick={(i) => { const g = result.rounds[i]; if (!g.auto) setSelected(g.source); setScrub(null); }} />
      </Card>

      <Card className="dz-card">
        <div className="dz-card__head">
          <span className="dz-label">Written pattern</span>
          <span className="small muted">read-only here · {result.diagnostics.length ? `${result.diagnostics.length} problems` : 'checked: no problems'}</span>
          <span className="spacer" />
          <Button size="sm" icon="copy" onClick={() => copyText(shown.text)}>Copy</Button>
        </div>
        <TermsNote text={shown.text} />
        <WrittenText className="dz-code" ariaLabel="The written pattern" text={shown.text} />
      </Card>

      <details className="dz-card ui-card dz-details">
        <summary className="dz-label">Blocking template</summary>
        <TemplateCard svg={doilyTemplateSvg(result, result.text.match(/^title: (.*)$/m)?.[1] ?? 'Doily')} title={result.text.match(/^title: (.*)$/m)?.[1] ?? 'doily'}
          note="Rings at every round's radius and a line through each repeat. Print at 100 %; the bar must measure 5 cm." />
      </details>
    </div>
  );

  return (
    <Page wide className="dz-page">
      <DesignerHeader
        title="Doily designer"
        actions={!made.standIn && actions}
        kind={kindSwitch}
        tools={<>
          <QuickButton icon="grid" pressed={state.mode === 'presets'} onClick={() => { patch({ mode: state.mode === 'presets' ? 'guided' : 'presets' }); setPane('design'); }}>Presets</QuickButton>
          <QuickButton icon="sparkle" pressed={state.mode === 'random'} title="A new design: a random variation"
            onClick={() => { patch({ mode: 'random', random: { ...state.random, seed: Math.floor(Math.random() * 1_000_000), version: 9 } }); setPane('design'); }}>Surprise me</QuickButton>
        </>}
        how={<>
          <p>Build a doily layer by layer from the centre out: pick a kind of round for each layer, or take one of the suggestions for what fits next. For every round the designer works out the chain lengths, stitch counts and increases so that it should lie flat, and shows the alternatives it considered.</p>
          <p><strong>Presets</strong> start from a finished design; <strong>Surprise me</strong> makes a new one from a random variation number (a variation is the same only in this version of the app: save the pattern to keep it). Either can then be changed layer by layer.</p>
          <p>Sizes come from typical stitch sizes for the yarn you choose, so they are estimates, not measurements. The result is an ordinary written pattern you can save, edit, chart and count.</p>
        </>}
      />
      <SplitPane
        label="Designer" className="dz-split" columns="minmax(340px, 460px) minmax(0, 1fr)" active={pane} onActiveChange={setPane}
        panes={[
          { id: 'design', label: 'Layers', content: controls },
          { id: 'result', label: 'Chart & pattern', content: results },
        ]}
      />
    </Page>
  );
}

/**
 * The whole design's shape, as sure as its least sure round: "flat after blocking" when any round
 * is flat only once blocked, "flat (loose loops)" when any is flat only through chain slack.
 */
export function OverallBadge({ result }: { result: GenerateResult }) {
  const shape = overallShape(result);
  if (shape !== 'flat') return <ShapeBadge shape={shape}>{shape === 'cup' ? 'Cups' : 'Ruffles'}</ShapeBadge>;
  if (result.rounds.some((r) => r.class === 'flat' && r.afterBlocking)) return <ShapeBadge shape="flat" qualifier="after-blocking" />;
  if (result.rounds.some((r) => r.class === 'flat' && r.slackOnly)) return <ShapeBadge shape="flat" qualifier="loose-loops" />;
  return <ShapeBadge shape="flat">Lies flat</ShapeBadge>;
}

export function overallShape(r: GenerateResult): 'flat' | 'cup' | 'ruffle' {
  const bad = r.rounds.filter((x) => x.class === 'cup' || x.class === 'ruffle');
  if (!bad.length) return 'flat';
  return bad[bad.length - 1].class as 'cup' | 'ruffle';
}

export function FlatTable({ result, onPick, colors }: { result: GenerateResult; onPick: (i: number) => void; colors?: (string | undefined)[] }) {
  const copy = useCopy();
  const [showAll, setShowAll] = useState(false);
  const rows = showAll || result.rounds.length <= 12 ? result.rounds : result.rounds.slice(-8);
  return (
    <>
      <table className="dz-table">
        <thead><tr><th scope="col">Rnd</th><th scope="col">Motif</th><th scope="col">Shape</th><th scope="col" className="dz-num-col" title="How far the round's length is from what lies flat: + too long (ruffles), − too short (cups)">Off flat</th><th scope="col" className="dz-num-col">Across</th></tr></thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.number} onClick={() => onPick(r.number - 1)} className="dz-row-pick">
              <td>{colors?.[r.number - 1] && <i className="dz-dot" style={{ background: colors[r.number - 1] }} aria-hidden="true" />}{r.number}</td>
              <td>
                <span className="dz-motif">{MOTIFS[r.motif].label}{r.auto ? <Badge tone="outline">added</Badge> : null}</span>
                <span className="dz-motif__sum">{copy(paramSummary(r))}</span>
              </td>
              <td>{r.class === 'n/a' ? '—' : r.afterBlocking ? <ShapeBadge shape="flat" qualifier="after-blocking" /> : r.slackOnly ? <ShapeBadge shape="flat" qualifier="loose-loops" /> : <ShapeBadge shape={r.class} />}{r.aim !== 'flat' && <span className="dz-aim">aimed: {r.aim === 'cup' ? 'cup' : 'ruffle'}</span>}</td>
              <td className="dz-num-col" title={`flat window ${pct(r.eMin)} … ${pct(r.eMax)}`}>{pct(r.e)}</td>
              <td className="dz-num-col">{cm(2 * r.r)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {result.rounds.length > 12 && (
        <Button size="sm" variant="ghost" onClick={() => setShowAll(!showAll)}>{showAll ? 'Show the outer rounds only' : `Show all ${result.rounds.length} rounds`}</Button>
      )}
    </>
  );
}

export function Stat({ k, v, hint }: { k: string; v: string; hint?: string }) {
  return (
    <div className="dz-stat" title={hint}>
      <span className="dz-stat__k">{k}</span>
      {/* a narrow tile breaks a long value only after a "·" ("≈ 9.2 m ·" / "1.6 g") */}
      <span className="dz-stat__v">{v.split(' · ').map((part, i, all) => <Fragment key={i}>{i > 0 && ' '}<span className="dz-stat__part">{part}{i < all.length - 1 ? ' ·' : ''}</span></Fragment>)}</span>
      {hint && <span className="dz-stat__h">{hint}</span>}
    </div>
  );
}
