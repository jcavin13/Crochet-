// The blanket studio: guided steps on the left (shape, size, body, colours, border), the blanket
// on the right (colour preview at scale, checks, yarn per colour, the written pattern, the swatch).
import { WrittenText } from '@/app/WrittenText';
import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Badge, Button, Card, Dialog, Icon, IconButton, Input, Menu, Page, NumberField, SegmentedControl, ShapeBadge, Slider, SplitPane, Toggle, buttonClass, toast,
} from '@/ui';
import { patternHref } from '@/app';
import { DesignerHeader, SaveOpen, START_WORDS } from '@/app/DesignerHeader';
import { useLibrary, useCopy, type Terms } from '@/store';
import { toastWhenSaved } from '@/app/savedToast';
import { ChartView } from '@/features/chart/ChartView';
import { YarnPanel } from '@/features/yarn/YarnPanel';
import { estimateYarnFromCounts, resolveYarn, yarnAmount, type YarnEstimate } from '@/core/yarn';
import {
  BLANKET_SIZES, BORDERS, BORDER_PRESETS, C2C_BORDER_KINDS, C2C_BORDER_WHY, C2C_COLOR_BY, C2C_ID, MOTIF_JOINS, MOTIF_LAYOUTS, PALETTES, ROUND_STYLES, ROUND_STYLE_BY_ID,
  MAX_MOTIFS, NEAR, ROW_END_RULES, SIZE_NOTE, STITCH_BY_ID, STITCH_PATTERNS, STRIPE_KINDS, KEYS, betterRounds, blanketParamSets, bordersFor, planStripes,
  randomBlanket, ruleText, surpriseStripes, type BlanketDesign, type BlanketSpec, type BorderKind, type CornerStyle, type StripePlan,
} from '@/core/blanket';
import {
  addLayer, applyBorderPreset, fmtLen, historyOf, moveLayer, record, redo, removeLayer, setPalette, sync, undo,
  type BlanketState, type History, type Units,
} from './state';
import { useDesign } from './useDesign';
import { patternText, sectionsIn, stitchCounts } from './withProject';
import { missWords } from '@/features/shared/sizeWords';
import { askSize, changeMotifs, motifSizeView, motifsMake, ownSize, sizeSentence } from './motifSize';
import { copyIn } from '@/core/notation';
import { MiniPic, useNarrow } from '@/features/designer/MiniChart';
import { FrozenNote, SeedNote, copyShareLink, savedDesign, seedWords } from '@/features/designer/contract';
import { useFrozenText, type FrozenChoice } from '@/app/frozen/frozen';
import blanketTexts from '@/app/frozen/texts/blanket';
import type { GeneratorCall } from '@/app/frozen/key';
import type { FrozenEntry } from '@/app/frozen/manifest';
import { DEMOS } from './demos';
import { BlanketPreview, borderWidened } from './Preview';
import { CornerCloseUp, StitchThumb } from './Thumbs';
import type { SimStatus } from '@/features/sim/SimView';
import type { RegionReport } from '@/core/sim';
import { TermsSwitch, useDesignText, usePageTerms } from '@/app/pageTerms';
import { TermsNote } from '@/app/TermsNote';
import { plainFlatness } from '@/core/flatness';

const SimView = lazy(() => import('@/features/sim/SimView').then((m) => ({ default: m.SimView })));

/**
 * Over this many nodes the stitch-by-stitch counter (which compiles the pattern on this device) is
 * not offered: the compiler's own cap. Measured 2026-12-05 on a phone viewport with the CPU slowed
 * 4× (dev build, issue B3): compiling 20 k / 35 k / 49 k nodes took 0.14 / 0.19 / 0.35 s; opening
 * the counter 1.9 / 2.7 / 1.3 s warm (3–5.6 s cold); a tap 0.43 / 0.53 / 0.45 s (0.17 s for a
 * small doily) — no worse at 49 k than at the old 20 k limit.
 */
const COUNTER_MAX = 50_000;

/** What can still be done with a blanket too big for the stitch-by-stitch counter. */
const TOO_BIG_TEXT = `Over ${COUNTER_MAX.toLocaleString('en')} stitches and chains, the stitch-by-stitch counter is not offered (it builds the whole pattern on this device). Size, counts, yarn and the written pattern stay exact; count rows and repeats with the tally counter, and use the swatch chart for the stitch pattern and the corners.`;

/** The designs to start from: the examples made for people (one of them tests how an edge fits). */
const STARTS = DEMOS.filter((d) => d.id !== 'edge-fit');
const MADE_AS: Record<BlanketSpec['construction'], string> = { rect: 'In rows, with a border', round: 'In the round, from the centre', motif: 'From squares or hexagons' };

export function Studio({ state, setState }: { state: BlanketState; setState: (s: BlanketState) => void }) {
  const spec = state.spec;
  const narrow = useNarrow();
  const [pane, setPane] = useState('design'), [starts, setStarts] = useState(false);
  const [hist, setHist] = useState<History<BlanketSpec>>(() => historyOf(spec));
  const stateRef = useRef(state);
  stateRef.current = state;
  const patch = (p: Partial<BlanketState>) => setState({ ...stateRef.current, ...p });
  const commit = useCallback((next: BlanketSpec) => {
    const s = stateRef.current;
    setHist((h) => record(sync(h, s.spec), next));
    setState({ ...s, spec: next });
  }, [setState]);
  const edit = (p: Partial<BlanketSpec>) => commit(changeMotifs(stateRef.current.spec, p));
  const doUndo = useCallback(() => setHist((h) => { const u = undo(h); if (u !== h) setState({ ...stateRef.current, spec: u.present }); return u; }), [setState]);
  const doRedo = useCallback(() => setHist((h) => { const u = redo(h); if (u !== h) setState({ ...stateRef.current, spec: u.present }); return u; }), [setState]);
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

  // (the designer writes US terms, whatever the page shows: the same design, the same frozen text)
  const terms = usePageTerms('blanket', spec.terms), asked = useMemo<BlanketSpec>(() => (spec.terms === 'UK' ? { ...spec, terms: 'US' } : spec), [spec]);
  const { design, pending, error } = useDesign(asked);
  const units = state.units;
  // an example opens from its frozen text (data/presets), anything else from the generator; only
  // once the design shown is the one asked for (the worker may still be on the previous spec)
  const call = useMemo<GeneratorCall>(() => ({ generator: 'blanket', input: { spec: asked } }), [asked]);
  const shown = useFrozenText(pending || !design ? undefined : call, patternText(design), blanketTexts), text = useDesignText(shown.text, terms);
  const { actions, openCounter } = useSaveOpen(design, text, pending ? undefined : { call, entry: shown.latest ? undefined : shown.entry });
  const c2c = spec.construction === 'rect' && spec.body.pattern === C2C_ID;

  const summary = design && (
    <div className="bk-summary" aria-live="polite">
      <b>{fmtLen(design.size.achieved.widthCm, units)} × {fmtLen(design.size.achieved.heightCm, units)}</b>
      <span>{stitchCounts(design).stitches.toLocaleString('en')} sts</span>
      {pending && <Badge>updating…</Badge>}
    </div>
  );

  const steps: { title: string; sub: string; body: ReactNode }[] = [
    { title: 'Shape & construction', sub: spec.construction === 'rect' ? 'Rectangle in rows + border' : spec.construction === 'round' ? `In the round: ${ROUND_STYLE_BY_ID[spec.round.style].name}` : 'From squares or hexagons', body: <ShapeStep spec={spec} edit={edit} /> },
    { title: 'Size, yarn & gauge', sub: design ? `${fmtLen(design.size.achieved.widthCm, units)} × ${fmtLen(design.size.achieved.heightCm, units)} finished` : '', body: <SizeStep state={state} spec={spec} edit={edit} patch={patch} design={design} /> },
    spec.construction === 'rect'
      ? { title: 'Body stitch', sub: c2c ? `Corner-to-corner${design?.c2c ? ` · ${design.c2c.W} × ${design.c2c.H} tiles` : ''}` : STITCH_BY_ID[spec.body.pattern]?.name ?? '', body: <BodyStep spec={spec} edit={edit} design={design} /> }
      : spec.construction === 'round'
        ? { title: 'Rounds', sub: `${design?.counts.rounds ?? '…'} rounds`, body: <RoundStep spec={spec} edit={edit} /> }
        : { title: 'Motifs & layout', sub: `${spec.motif.cols} × ${spec.motif.rows} ${spec.motif.style === 'hexagon' ? 'hexagons' : 'squares'}`, body: <MotifStep spec={spec} edit={edit} units={units} /> },
    { title: 'Colours', sub: `${spec.palette.length} colours · ${STRIPE_KINDS.find((k) => k.kind === spec.stripes.kind)?.name.toLowerCase()}`, body: <ColorStep spec={spec} edit={edit} design={design} seed={state.seed} setSeed={(seed) => patch({ seed })} /> },
  ];
  if (spec.construction === 'rect') steps.push({ title: 'Border', sub: spec.border.enabled ? `${spec.border.layers.length + 1} rounds` : 'none', body: <BorderStep spec={spec} edit={edit} design={design} /> });

  const controls = (
    <div className="bk-controls">
      {steps.map((s, i) => (
        <details key={s.title} className="bk-step ui-card" open={state.step === i || undefined} onToggle={(e) => { if ((e.target as HTMLDetailsElement).open && state.step !== i) patch({ step: i }); }}>
          <summary className="bk-step__head">
            <span className="bk-step__num">{i + 1}</span>
            <span className="bk-step__text"><span className="bk-step__title">{s.title}</span><span className="bk-step__sub">{s.sub}</span></span>
            <Icon name="chevron-right" className="bk-step__chev" />
          </summary>
          <div className="bk-step__body">{s.body}</div>
        </details>
      ))}
      <div className="bk-jump">
        {narrow && design && <MiniPic><BlanketPreview design={design} spec={spec} /></MiniPic>}
        {summary}
        <Button variant="primary" onClick={() => { setPane('result'); window.scrollTo({ top: 0 }); }}>Blanket <Icon name="chevron-right" size={18} /></Button>
      </div>
    </div>
  );

  const results = design ? (
    <Results design={design} spec={spec} state={state} patch={patch} edit={edit} pending={pending} openCounter={openCounter} frozen={shown} text={text} terms={terms} />
  ) : (
    <Card className="bk-card"><p className="muted">{error ? `Could not design this blanket: ${error}` : 'Designing…'}</p></Card>
  );

  return (
    <Page wide className="bk-page">
      <DesignerHeader
        page="blanket" actions={actions}
        start={{ onClick: () => setStarts(true) }}
        surprise={{ title: seedWords(state.seed + 1), onClick: () => { const made = randomBlanket(state.seed + 1, { construction: spec.construction }), next = made.construction === 'motif' ? ownSize(made) : made; patch({ seed: state.seed + 1, spec: next }); setHist((h) => record(h, next)); } }}
        history={{ undo: hist.past.length ? doUndo : undefined, redo: hist.future.length ? doRedo : undefined }}
        how={<>
          <p>Rectangles worked in rows with a fitted border, blankets worked in the round from the centre, and blankets from granny squares or hexagons: sized from your gauge, coloured stripe by stripe, with the whole pattern written out and checked.</p>
          <p>Go through the steps in any order. Surprise me keeps to the way of making it that you have chosen in step 1.</p>
        </>}
      />
      <Dialog open={starts} onClose={() => setStarts(false)} title={START_WORDS} sheet className="bk-starts">
        <ul className="bk-starts__list">
          {STARTS.map((d) => (
            <li key={d.id}><button type="button" className="bk-start" onClick={() => { commit(d.spec); setStarts(false); }}>
              <span className="bk-start__bands" aria-hidden="true">{d.spec.palette.map((c) => <i key={c.key} style={{ background: c.hex }} />)}</span>
              <span><b>{d.name}</b><span className="small muted">{MADE_AS[d.spec.construction]}</span></span>
            </button></li>
          ))}
        </ul>
      </Dialog>
      <SplitPane
        label="Blanket studio" className="bk-split" columns="minmax(340px, 460px) minmax(0, 1fr)" active={pane} onActiveChange={setPane}
        panes={[{ id: 'design', label: 'Design', content: controls }, { id: 'result', label: 'Blanket', content: results }]}
      />
    </Page>
  );
}

/* ------------------------------------------------------------------ save / open */


function useSaveOpen(design: BlanketDesign | undefined, text: string, source?: { call?: GeneratorCall; entry?: FrozenEntry }) {
  const navigate = useNavigate();
  const saved = useRef<{ text: string; id: string } | null>(null);
  const ensureSaved = () => {
    const lib = useLibrary.getState();
    if (saved.current?.text === text && lib.records[saved.current.id]) return saved.current.id;
    const existing = Object.values(lib.records).find((r) => r.origin === 'designer' && r.text === text);
    if (existing) { saved.current = { text, id: existing.id }; return existing.id; }
    const rec = lib.create({ text, origin: 'designer', design: savedDesign(source?.call, source?.entry) });
    saved.current = { text, id: rec.id };
    return rec.id;
  };
  const save = () => {
    if (!design) return;
    const id = ensureSaved();
    void toastWhenSaved(id, 'Saved to My patterns', { action: { label: 'Open', onClick: () => navigate(patternHref('editor', id)) } });
  };
  const tooBig = !design || (design.project?.status === 'ok' ? !!design.project.scaled || (design.project.totals?.nodes ?? 0) > COUNTER_MAX : design.compiled !== 'full' || design.counts.nodes > COUNTER_MAX);
  const openCounter = () => {
    if (!design) return;
    if (tooBig) {
      toast(TOO_BIG_TEXT, { action: { label: 'Tally', onClick: () => navigate('/counter/tally') }, ms: 8000 });
      return;
    }
    navigate(patternHref('counter', ensureSaved()));
  };
  const actions = <SaveOpen onSave={save} disabled={!design} items={[
    { label: 'Editor', icon: 'edit', onSelect: () => design && navigate(patternHref('editor', ensureSaved())) },
    { label: tooBig ? 'Counter (too big — tally instead)' : 'Counter', icon: 'counter', onSelect: openCounter },
    'separator',
    { label: 'Copy share link', icon: 'copy', onSelect: () => design && copyShareLink(text) },
  ]} />;
  return { actions, openCounter };
}

/* ------------------------------------------------------------------ steps */

type Edit = (p: Partial<BlanketSpec>) => void;

function Chips<T extends string | number>({ value, options, onChange, label }: { value: T; options: { value: T; label: ReactNode; title?: string }[]; onChange: (v: T) => void; label: string }) {
  return (
    <div className="bk-chips" role="group" aria-label={label}>
      {options.map((o) => <button key={String(o.value)} type="button" className="bk-toggle" aria-pressed={o.value === value} title={o.title} onClick={() => onChange(o.value)}>{o.label}</button>)}
    </div>
  );
}

function ShapeStep({ spec, edit }: { spec: BlanketSpec; edit: Edit }) {
  const copy = useCopy();
  return (
    <div className="stack">
      <SegmentedControl<BlanketSpec['construction']>
        label="Construction" className="bk-seg" value={spec.construction} onChange={(construction) => edit({ construction })}
        options={[{ value: 'rect', label: 'In rows' }, { value: 'round', label: 'In the round' }, { value: 'motif', label: 'From squares' }]}
      />
      {spec.construction === 'rect' && <p className="small muted bk-p">Worked in rows from a foundation chain, then a border in rounds: across the top, down the row ends, along the foundation chain and up the other side.</p>}
      {spec.construction === 'round' && (
        <div className="bk-styles">
          {ROUND_STYLES.map((s) => (
            <button key={s.id} type="button" className="bk-style" aria-pressed={spec.round.style === s.id}
              onClick={() => edit({ round: { ...spec.round, style: s.id, textures: s.defaultTextures } })}>
              <RoundIcon style={s.id} />
              <span className="bk-style__name">{s.name}</span>
            </button>
          ))}
          <p className="small muted bk-p">{copy(ROUND_STYLE_BY_ID[spec.round.style].blurb)}</p>
        </div>
      )}
      {spec.construction === 'motif' && <p className="small muted bk-p">A grid of squares or hexagons in several colourways, written as one project: every motif, its colourway and its joins (join as you go, sc seams or whip stitch) compiled and checked.</p>}
    </div>
  );
}

function RoundIcon({ style }: { style: string }) {
  const c = 'currentColor';
  const shape = (() => {
    switch (style) {
      case 'circle': case 'mandala': return <><circle cx="16" cy="16" r="13" /><circle cx="16" cy="16" r="8" /><circle cx="16" cy="16" r="3" /></>;
      case 'hexagon': return <><polygon points="16,3 27,9.5 27,22.5 16,29 5,22.5 5,9.5" /><polygon points="16,10 21,13 21,19 16,22 11,19 11,13" /></>;
      case 'octagon': return <><polygon points="11,3 21,3 29,11 29,21 21,29 11,29 3,21 3,11" /><polygon points="13.5,10 18.5,10 22,13.5 22,18.5 18.5,22 13.5,22 10,18.5 10,13.5" /></>;
      case 'circle-to-square': return <><rect x="3" y="3" width="26" height="26" rx="1" /><circle cx="16" cy="16" r="8" /></>;
      case 'rect-round': return <><rect x="2" y="7" width="28" height="18" rx="1" /><rect x="8" y="13" width="16" height="6" /></>;
      default: return <><rect x="3" y="3" width="26" height="26" rx="1" /><rect x="10" y="10" width="12" height="12" /></>;
    }
  })();
  return <svg className="bk-style__icon" viewBox="0 0 32 32" width="32" height="32" aria-hidden="true"><g fill="none" stroke={c} strokeWidth="1.6">{shape}</g></svg>;
}

/** Blankets are planned from 10 cm to 4 m a side. */
const SIDE_CM = { min: 10, max: 400 };

function SizeStep({ state, spec, edit, patch, design }: { state: BlanketState; spec: BlanketSpec; edit: Edit; patch: (p: Partial<BlanketState>) => void; design?: BlanketDesign }) {
  const units = state.units;
  const [note, setNote] = useState<string | undefined>();
  const squareOnly = spec.construction === 'round' && ROUND_STYLE_BY_ID[spec.round.style].squareOnly;
  const motifs = useMemo(() => (spec.construction === 'motif' ? motifSizeView(spec) : undefined), [spec]);
  // squares set by hand: the fields and the buttons tell the size the blanket has
  const size = motifs && !motifs.wish ? motifs.now : spec.size;
  const preset = motifs ? motifs.preset : spec.size.preset;
  const ask = (s: BlanketSpec['size']) => edit(motifs ? askSize(spec, s) : { size: s });
  const side = (label: string, cm: number, set: (cm: number) => void) => (
    <label className="ui-field"><span className="ui-field__label"><span>{label} ({units})</span></span>
      <NumberField value={units === 'cm' ? cm : cm / 2.54} unit={units} min={units === 'cm' ? SIDE_CM.min : 4} max={units === 'cm' ? SIDE_CM.max : 157} onNote={setNote}
        onChange={(v) => v && set(units === 'cm' ? v : v * 2.54)} />
    </label>
  );
  return (
    <div className="stack">
      <div className="bk-chips bk-sizes" role="group" aria-label="Size presets">
        {BLANKET_SIZES.map((s) => (
          <button key={s.id} type="button" className="bk-size" aria-pressed={preset === s.id} title={s.note}
            onClick={() => { setNote(undefined); ask({ preset: s.id, widthCm: s.widthCm, heightCm: s.heightCm }); }}>
            <span className="bk-size__name">{s.name}</span>
            <span className="bk-size__dim">{units === 'cm' ? `${s.widthCm}×${s.heightCm}` : `${s.widthIn}×${s.heightIn}″`}</span>
          </button>
        ))}
      </div>
      <div className="bk-dims">
        {side(squareOnly ? 'Across' : 'Width', size.widthCm, (cm) => ask({ widthCm: cm, heightCm: squareOnly ? cm : size.heightCm }))}
        {!squareOnly && side('Length', size.heightCm, (cm) => ask({ widthCm: size.widthCm, heightCm: cm }))}
        <SegmentedControl<Units> label="Units" value={units} onChange={(u) => { setNote(undefined); patch({ units: u }); }} options={[{ value: 'cm', label: 'cm' }, { value: 'in', label: 'in' }]} />
        {note && <span className="ui-field__hint" role="status">{note}</span>}
      </div>
      {motifs && <MotifSize spec={spec} edit={edit} units={units} finished />}
      <p className="small muted bk-p">{SIZE_NOTE}</p>
      <label className="ui-field">
        <span className="ui-field__label"><span>Yarn and hook</span></span>
        <select className="ui-select" value={spec.paramsId} onChange={(e) => edit({ paramsId: e.target.value })}>
          {blanketParamSets().map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}
        </select>
      </label>
      <Toggle label="Use my own gauge" checked={state.myGauge || !!spec.gauge} onChange={(v) => { patch({ myGauge: v }); if (!v) edit({ gauge: undefined }); }} />
      {(state.myGauge || spec.gauge) && (
        <div className="bk-gauge">
          <label className="ui-field"><span className="ui-field__label"><span>Stitches / 10 cm</span></span>
            <NumberField placeholder="e.g. 14" optional min={1} max={99} value={spec.gauge?.sts || undefined} onChange={(v) => edit({ gauge: { sts: v ?? 0, rows: spec.gauge?.rows ?? 0 } })} />
          </label>
          <label className="ui-field"><span className="ui-field__label"><span>Rows / 10 cm</span></span>
            <NumberField placeholder="e.g. 16" optional min={1} max={99} value={spec.gauge?.rows || undefined} onChange={(v) => edit({ gauge: { sts: spec.gauge?.sts ?? 0, rows: v ?? 0 } })} />
          </label>
          {!(spec.gauge?.sts && spec.gauge.rows) && <p className="small bk-p">Fill in both: until then the yarn's usual gauge is used.</p>}
          <p className="small muted bk-p">Measured over the {spec.construction === 'rect' && spec.body.pattern === C2C_ID ? 'dc of the tiles (sts and rows of dc; a tile is about 3 dc wide and one dc tall)' : spec.construction === 'rect' ? `body pattern (${STITCH_BY_ID[spec.body.pattern]?.name.toLowerCase()})` : 'main stitch'}, blocked. Not sure? <Link to="/amigurumi?tab=gauge">Gauge calculator</Link>.</p>
        </div>
      )}
      {design && !motifs && (
        <div className="bk-achieved">
          <span>Finished</span>
          <b>{fmtLen(design.size.achieved.widthCm, units, 1)} × {fmtLen(design.size.achieved.heightCm, units, 1)}</b>
          <span className="muted">target {fmtLen(design.size.target.widthCm, units)} × {fmtLen(squareOnly ? design.size.target.widthCm : design.size.target.heightCm, units)}</span>
          {design.size.body && <span className="muted">body {design.size.body.columns} {design.c2c ? 'tiles across' : 'sts'} × {design.size.body.rows} {design.c2c ? 'up' : 'rows'} · border {fmtLen(design.size.borderCm, units, 1)} each side</span>}
        </div>
      )}
    </div>
  );
}

/** What the squares come to, how far that is from the size asked for, and the change that helps. */
function MotifSize({ spec, edit, units, finished }: { spec: BlanketSpec; edit: Edit; units: Units; finished?: boolean }) {
  const v = useMemo(() => motifSizeView(spec), [spec]);
  const far = v.off > NEAR;
  const better = useMemo(() => (v.wish && far ? betterRounds(spec, v.wish) : undefined), [spec, v, far]);
  const noun = v.now.shape;
  return (
    <div className="bk-achieved" aria-live="polite">
      {finished && <><span>Finished</span><b>{fmtLen(v.now.widthCm, units)} × {fmtLen(v.now.heightCm, units)}</b></>}
      <span>{sizeSentence(v, units)}</span>
      {far && v.wish && <span className="bk-miss"><Icon name="alert" size={16} /> <span>That is {missWords(v.now, v.wish, units, NEAR)} than you asked for: whole {noun}s of this size come no nearer.</span></span>}
      {better && (
        <div className="bk-better">
          <span><b>{better.rounds} rounds</b> per {noun} instead of {spec.motif.rounds}: {motifsMake(better, units)}.</span>
          <Button size="sm" variant="primary" onClick={() => edit({ size: v.wish!, motif: { ...spec.motif, rounds: better.rounds, cols: better.cols, rows: better.rows } })}>Use this</Button>
        </div>
      )}
      {!finished && <span className="muted">{v.wish ? 'Across and Down follow the size asked for in step 2, until you move them yourself.' : 'Set by hand. Choose a size in step 2 to have them worked out.'}</span>}
    </div>
  );
}

function BodyStep({ spec, edit, design }: { spec: BlanketSpec; edit: Edit; design?: BlanketDesign }) {
  const copy = useCopy();
  const pat = STITCH_BY_ID[spec.body.pattern];
  const rows = design?.lines.filter((l) => l.label === 'Row') ?? [];
  const preview = rows.slice(0, 1 + (pat?.rowRepeat ?? 1));
  const isC2C = spec.body.pattern === C2C_ID;
  return (
    <div className="stack">
      <div className="bk-patterns" role="radiogroup" aria-label="Stitch pattern">
        {STITCH_PATTERNS.map((p) => (
          <button key={p.id} type="button" role="radio" aria-checked={p.id === spec.body.pattern} className="bk-pat" onClick={() => edit({ body: { pattern: p.id } })}>
            <StitchThumb kind={p.thumb} size={56} />
            <span className="bk-pat__name">{p.name}</span>
            <span className="bk-pat__meta">{'●'.repeat(p.difficulty)}{'○'.repeat(3 - p.difficulty)} · {p.drape}</span>
          </button>
        ))}
        <button type="button" role="radio" aria-checked={isC2C} className="bk-pat" onClick={() => edit({ body: { pattern: C2C_ID }, ...(isC2C ? {} : { border: { ...spec.border, layers: spec.border.layers.filter((l) => C2C_BORDER_KINDS.includes(l.kind)) } }) })}>
          <StitchThumb kind="c2c" size={56} />
          <span className="bk-pat__name">Corner-to-corner (C2C)</span>
          <span className="bk-pat__meta">●●○ · medium</span>
        </button>
      </div>
      {isC2C && <C2CInfo spec={spec} edit={edit} design={design} />}
      {pat && (
        <div className="bk-patinfo">
          <p className="bk-p">{copy(pat.blurb)}</p>
          <dl className="bk-dl">
            <dt>Multiple</dt><dd>{pat.multiple === 1 ? 'any number' : `${pat.multiple}${pat.plus ? ` + ${pat.plus}` : ''}`} sts</dd>
            <dt>Row repeat</dt><dd>{pat.rowRepeat === 1 ? 'every row the same' : `${pat.rowRepeat} rows`}</dd>
            <dt>Drape</dt><dd>{pat.drape}, {pat.texture}</dd>
            <dt>Yarn appetite</dt><dd>{pat.yarnFactor >= 1.2 ? 'hungry' : pat.yarnFactor <= 0.75 ? 'thrifty' : 'average'} (×{pat.yarnFactor.toFixed(2)} of plain {copy('sc')})</dd>
          </dl>
          <p className="small bk-note"><Icon name="info" size={16} /> {copy(pat.edge)}</p>
          {preview.length > 0 && (
            <div className="bk-repeat">
              <span className="small muted">Row repeat</span>
              {preview.map((l) => <code key={l.n} className="bk-code-line"><b>Row {l.n}{l.n > 1 && pat.rowRepeat > 1 ? ` (and every ${pat.rowRepeat === 2 ? (l.n % 2 ? 'odd' : 'even') : ''} row)` : l.n > 1 ? '+' : ''}:</b> {l.text}. {l.count}</code>)}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

/** The C2C body: tiles, tile size, how the rows go, and how the colours fall on the tiles. */
function C2CInfo({ spec, edit, design }: { spec: BlanketSpec; edit: Edit; design?: BlanketDesign }) {
  const c = design?.c2c;
  const colorBy = spec.c2c?.colorBy ?? 'diagonal';
  const rows = design?.lines.filter((l) => l.label === 'Row') ?? [];
  const m = c ? Math.min(c.W, c.H) : 0;
  const show = c ? [rows[0], rows[1], rows[m], rows[c.W + c.H - 2]].filter((l, i, a) => l && a.indexOf(l) === i) : [];
  return (
    <div className="bk-patinfo">
      <p className="bk-p">Square tiles of 3 dc and a ch 3, worked in diagonal rows from one corner to the opposite one: quick, thick, and the classic way to work a picture or graph (graphghan).</p>
      {c && (
        <dl className="bk-dl">
          <dt>Tiles</dt><dd>{c.W} across × {c.H} up = {(c.W * c.H).toLocaleString('en')} tiles</dd>
          <dt>Tile</dt><dd>about {(c.cellMm / 10).toFixed(1)} cm (3 dc wide, one dc tall)</dd>
          <dt>Rows</dt><dd>{c.rows} diagonal: {m - 1} increase{c.W !== c.H ? `, ${Math.abs(c.W - c.H)} straight-side` : ''}, {m - 1} decrease</dd>
        </dl>
      )}
      <div className="ui-field">
        <span className="ui-field__label"><span>Colours on the tiles</span></span>
        <Chips label="Colours on the tiles" value={colorBy} onChange={(v) => edit({ c2c: { colorBy: v } })} options={C2C_COLOR_BY.map((x) => ({ value: x.id, label: x.name, title: x.blurb }))} />
        <p className="small muted bk-p">{C2C_COLOR_BY.find((x) => x.id === colorBy)?.blurb} The stripe plan in Colours counts {colorBy === 'diagonal' ? 'diagonal rows' : colorBy === 'across' ? 'rows of tiles' : 'columns of tiles'}.</p>
      </div>
      {show.length > 0 && (
        <div className="bk-repeat">
          <span className="small muted">Rows (first, second, first straight or decrease row, last)</span>
          {show.map((l) => <code key={l.n} className="bk-code-line"><b>Row {l.n}:</b> {l.text}. {l.count}</code>)}
        </div>
      )}
      <p className="small bk-note"><Icon name="info" size={16} /> Compiled, charted (tile layout) and counted like any body; counts in brackets are tiles (ch-3 sps). Borders: plain rounds only (sc, hdc, dc, sc ridge, crab stitch).</p>
    </div>
  );
}

const TEX_NAME: Record<string, string> = { sc: 'sc', hdc: 'hdc', dc: 'dc', 'sc-blo': 'sc ridge', granny: 'granny' };

function RoundStep({ spec, edit }: { spec: BlanketSpec; edit: Edit }) {
  const st = ROUND_STYLE_BY_ID[spec.round.style];
  const tex = spec.round.textures.length ? spec.round.textures : st.defaultTextures;
  return (
    <div className="stack">
      <div className="ui-field">
        <span className="ui-field__label"><span>Texture rounds (repeating, centre out)</span></span>
        <div className="bk-texseq">
          {tex.map((t, i) => (
            <span key={i} className="bk-texchip">
              {TEX_NAME[t] ?? t}
              {tex.length > 1 && <button type="button" aria-label={`Remove round ${i + 1} of the cycle`} onClick={() => edit({ round: { ...spec.round, textures: tex.filter((_, j) => j !== i) } })}>×</button>}
            </span>
          ))}
        </div>
        <div className="bk-chips">
          {st.textures.map((t) => <button key={t} type="button" className="bk-chip" onClick={() => edit({ round: { ...spec.round, textures: [...tex, t].slice(-6) } })}>{TEX_NAME[t] ?? t}</button>)}
        </div>
      </div>
      {st.sides > 0 && st.id !== 'granny-square' && (
        <div className="ui-field">
          <span className="ui-field__label"><span>Corners</span></span>
          <Chips<CornerStyle> label="Corner style" value={spec.round.corner} onChange={(corner) => edit({ round: { ...spec.round, corner } })}
            options={[{ value: 'auto', label: 'Automatic' }, { value: 'solid', label: 'Solid (3 dc)' }, { value: 'chain', label: 'Chain space (2 dc, ch 2, 2 dc)' }]} />
          <p className="small muted bk-p">Corner groups follow the {st.sides === 4 ? 'square' : st.sides === 6 ? 'hexagon' : 'octagon'} rule: each round must add {st.sides === 4 ? '8' : st.sides === 6 ? '6.93' : '6.63'} × its height of edge, all of it at the corners.</p>
        </div>
      )}
      {st.id === 'mandala' && <><Toggle label="Lace edge (chain arcs + picot scallops)" checked={spec.round.lace ?? true} onChange={(lace) => edit({ round: { ...spec.round, lace } })} /><p className="small muted bk-p">For textured rounds (ridges, popcorns, ribs, petals) and a colour per round, use the <Link to="/designer?kind=mandala">mandala designer</Link>.</p></>}
    </div>
  );
}

/** How many across or down: a slider, and one more or fewer at its ends. */
function CountSlider({ label, what, value, onChange, hint }: { label: string; what: string; value: number; onChange: (v: number) => void; hint?: string }) {
  return (
    <div className="bk-count">
      <Slider label={label} min={1} max={MAX_MOTIFS} value={value} onChange={onChange} format={(v) => `${v} ${v === 1 ? what.replace(/s\b/, '') : what}`} hint={hint} />
      <div className="bk-count__one">
        <Button size="sm" aria-label={`${label}: one fewer`} disabled={value <= 1} onClick={() => onChange(value - 1)}>−</Button>
        <Button size="sm" aria-label={`${label}: one more`} disabled={value >= MAX_MOTIFS} onClick={() => onChange(value + 1)}>+</Button>
      </div>
    </div>
  );
}

function MotifStep({ spec, edit, units }: { spec: BlanketSpec; edit: Edit; units: Units }) {
  const m = spec.motif;
  const set = (p: Partial<typeof m>) => edit({ motif: { ...m, ...p } });
  const hex = m.style === 'hexagon';
  return (
    <div className="stack">
      <Link className="bk-sugg" to={`/motifs?tab=layout&w=${Math.round(spec.size.widthCm)}&h=${Math.round(spec.size.heightCm)}`}>
        <b>Plan a motif blanket in the Motif designer →</b> <span className="muted">any tiling (hexagons with half hexagons, octagons + squares, triangles…), several motifs and colourways, joining order and border.</span>
      </Link>
      <Chips label="Motif" value={m.style} onChange={(style) => set({ style })}
        options={[{ value: 'granny-square', label: 'Granny square' }, { value: 'solid-square', label: 'Solid square' }, { value: 'hexagon', label: 'Hexagon' }]} />
      <Slider label="Rounds per motif" min={2} max={12} value={m.rounds} onChange={(rounds) => set({ rounds })} />
      <CountSlider label="Across" what={hex ? 'hexagons in a row' : 'squares'} value={m.cols} onChange={(cols) => set({ cols })} hint={hex ? 'Every second row sits half a hexagon to the side.' : undefined} />
      <CountSlider label="Down" what={hex ? 'rows' : 'squares'} value={m.rows} onChange={(rows) => set({ rows })} />
      <MotifSize spec={spec} edit={edit} units={units} />
      <Slider label="Colourways" min={1} max={8} value={m.colorways} onChange={(colorways) => set({ colorways })} />
      <div className="ui-field"><span className="ui-field__label"><span>Layout</span></span>
        <Chips label="Layout" value={m.layout} onChange={(layout) => set({ layout })} options={MOTIF_LAYOUTS.map((l) => ({ value: l.id, label: l.name }))} />
      </div>
      {m.layout === 'random' && <>
        <Button size="sm" icon="sparkle" onClick={() => set({ seed: m.seed + 1 })}>Shuffle (variation {m.seed})</Button>
        <SeedNote seed={m.seed} />
      </>}
      <div className="ui-field"><span className="ui-field__label"><span>Joining</span></span>
        <Chips label="Join" value={m.join} onChange={(join) => set({ join })} options={MOTIF_JOINS.map((j) => ({ value: j.id, label: j.name }))} />
        <p className="small muted bk-p">{MOTIF_JOINS.find((j) => j.id === m.join)?.text}</p>
      </div>
    </div>
  );
}

function ColorStep({ spec, edit, design, seed, setSeed }: { spec: BlanketSpec; edit: Edit; design?: BlanketDesign; seed: number; setSeed: (n: number) => void }) {
  const keys = spec.palette.map((c) => c.key);
  const plan = spec.stripes;
  const setPlan = (p: StripePlan) => edit({ stripes: p });
  const c2cBy = spec.construction === 'rect' && spec.body.pattern === C2C_ID ? spec.c2c?.colorBy ?? 'diagonal' : undefined;
  const n = c2cBy && design?.c2c ? (c2cBy === 'diagonal' ? design.c2c.rows : c2cBy === 'across' ? design.c2c.H : design.c2c.W) : spec.construction === 'rect' ? design?.counts.rows ?? 120 : design?.counts.rounds ?? 30;
  const ideas = useMemo(() => [1, 2, 3, 4].map((k) => surpriseStripes(seed * 10 + k, keys.slice(0, Math.max(2, keys.length - 1)))), [seed, keys.join('')]);
  const word = c2cBy === 'diagonal' ? 'diagonal rows' : c2cBy === 'across' ? 'rows of tiles' : c2cBy === 'up' ? 'columns of tiles' : spec.construction === 'rect' ? 'rows' : 'rounds';
  const selected = 'colors' in plan && plan.colors ? plan.colors : keys;
  const toggleColor = (k: string) => {
    if (!('colors' in plan)) return;
    const cur = plan.colors && plan.colors.length ? plan.colors : keys;
    const next = cur.includes(k) ? cur.filter((x) => x !== k) : [...cur, k];
    if (next.length) setPlan({ ...plan, colors: next } as StripePlan);
  };
  return (
    <div className="stack">
      <div className="bk-palette-row">
        <label className="ui-field bk-grow"><span className="ui-field__label"><span>Palette</span></span>
          <select className="ui-select" value="" onChange={(e) => e.target.value && edit(setPalette(spec, e.target.value))}>
            <option value="">Load a palette…</option>
            {PALETTES.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
        </label>
      </div>
      <ul className="bk-palette">
        {spec.palette.map((c, i) => (
          <li key={c.key} className="bk-swatch">
            <span className="bk-swatch__key">{c.key}</span>
            <input type="color" aria-label={`Colour ${c.key}`} value={c.hex} onChange={(e) => edit({ palette: spec.palette.map((p, j) => (j === i ? { ...p, hex: e.target.value } : p)) })} />
            <Input aria-label={`Name of colour ${c.key}`} value={c.name} onChange={(e) => edit({ palette: spec.palette.map((p, j) => (j === i ? { ...p, name: e.target.value } : p)) })} />
            {spec.palette.length > 1 && <IconButton icon="close" label={`Remove colour ${c.key}`} onClick={() => edit({ palette: spec.palette.filter((_, j) => j !== i) })} />}
          </li>
        ))}
      </ul>
      {spec.palette.length < 12 && <Button size="sm" icon="plus" onClick={() => edit({ palette: [...spec.palette, { key: KEYS.find((k) => !keys.includes(k)) ?? 'Z', name: 'New colour', hex: '#b8a9c9' }] })}>Add a colour</Button>}
      {spec.construction !== 'motif' && (
        <>
          <div className="ui-field">
            <span className="ui-field__label"><span>{spec.construction === 'rect' ? 'Stripes' : 'Colour per round'}</span></span>
            <Chips label="Stripe plan" value={plan.kind} onChange={(kind) => setPlan(defaultPlan(kind, keys, seed))} options={STRIPE_KINDS.map((k) => ({ value: k.kind, label: k.name, title: k.blurb }))} />
          </div>
          {'colors' in plan && (
            <div className="bk-chips" role="group" aria-label="Colours in the plan">
              {keys.map((k) => {
                const c = spec.palette.find((p) => p.key === k)!;
                return <button key={k} type="button" className="bk-colchip" aria-pressed={selected.includes(k)} onClick={() => toggleColor(k)}><i style={{ background: c.hex }} />{k}</button>;
              })}
            </div>
          )}
          {plan.kind === 'even' && <Slider label="Stripe height" min={1} max={40} value={plan.rows} onChange={(rows) => setPlan({ ...plan, rows })} format={(v) => `${v} ${word}`} />}
          {plan.kind === 'fibonacci' && <Slider label="Unit" min={1} max={6} value={plan.unit} onChange={(unit) => setPlan({ ...plan, unit })} format={(v) => `${v} ${word}`} />}
          {plan.kind === 'random' && (
            <>
              <Slider label="Shortest stripe" min={1} max={20} value={plan.min} onChange={(min) => setPlan({ ...plan, min, max: Math.max(min, plan.max) })} format={(v) => `${v} ${word}`} />
              <Slider label="Longest stripe" min={1} max={40} value={plan.max} onChange={(max) => setPlan({ ...plan, max, min: Math.min(max, plan.min) })} format={(v) => `${v} ${word}`} />
              <Button size="sm" icon="sparkle" onClick={() => setPlan({ ...plan, seed: plan.seed + 1 })}>Reshuffle (variation {plan.seed})</Button>
              <SeedNote seed={plan.seed} />
            </>
          )}
          {plan.kind === 'custom' && (
            <label className="ui-field"><span className="ui-field__label"><span>Sequence (colour × {word}, repeated)</span></span>
              <Input value={plan.seq.map((x) => `${x.color}${x.rows}`).join(' ')} onChange={(e) => {
                const seq = e.target.value.trim().split(/[\s,]+/).map((t) => /^([A-Z])(\d+)$/i.exec(t)).filter(Boolean).map((m) => ({ color: m![1].toUpperCase(), rows: +m![2] }));
                if (seq.length) setPlan({ kind: 'custom', seq });
              }} placeholder="A4 B2 C1" />
            </label>
          )}
          <div className="ui-field">
            <span className="ui-field__label"><span>Stripe ideas</span><Button size="sm" variant="ghost" icon="sparkle" onClick={() => setSeed(seed + 1)}>More</Button></span>
            <div className="bk-ideas">
              {ideas.map((p, i) => (
                <button key={i} type="button" className="bk-idea" onClick={() => setPlan(p)} aria-label={`Use stripe idea ${i + 1}: ${p.kind}`}>
                  <StripeBar plan={p} n={Math.min(n, 80)} spec={spec} />
                  <span className="small">{STRIPE_KINDS.find((k) => k.kind === p.kind)?.name}</span>
                </button>
              ))}
            </div>
          </div>
        </>
      )}
      <p className="small bk-note"><Icon name="info" size={16} /> <span>Colour changes are part of the pattern: a <code>colors:</code> line, the colour on the row label (<code>Rows 13-18 (B):</code>){c2cBy && c2cBy !== 'diagonal' ? <> and <code>change to B</code> before a tile</> : null}; they drive the yarn per colour.</span></p>
    </div>
  );
}

function defaultPlan(kind: StripePlan['kind'], keys: string[], seed: number): StripePlan {
  switch (kind) {
    case 'solid': return { kind, color: keys[0] };
    case 'even': return { kind, rows: 8, colors: keys.slice(0, 3) };
    case 'fibonacci': return { kind, unit: 2, colors: keys.slice(0, 3) };
    case 'random': return { kind, seed, min: 2, max: 10, colors: keys.slice(0, 4) };
    case 'gradient': return { kind, colors: keys };
    case 'custom': return { kind, seq: keys.slice(0, 3).map((c, i) => ({ color: c, rows: [6, 2, 2][i] ?? 2 })) };
  }
}

function StripeBar({ plan, n, spec }: { plan: StripePlan; n: number; spec: BlanketSpec }) {
  const cs = planStripes(plan, n, spec.palette.map((c) => c.key));
  return (
    <svg className="bk-stripebar" viewBox={`0 0 ${n} 10`} preserveAspectRatio="none" aria-hidden="true">
      {cs.map((c, i) => <rect key={i} x={i} y={0} width={1.05} height={10} fill={spec.palette.find((p) => p.key === c)?.hex ?? '#ccc'} />)}
    </svg>
  );
}

const ROW_END_OPTIONS = ['auto', ...ROW_END_RULES.map((r) => `${r.num}/${r.den}`)];

function BorderStep({ spec, edit, design }: { spec: BlanketSpec; edit: Edit; design?: BlanketDesign }) {
  const b = spec.border;
  const keys = spec.palette.map((c) => c.key);
  const setBorder = (p: Partial<BlanketSpec['border']>) => edit({ border: { ...b, ...p } });
  const ideas = bordersFor(spec.body.pattern);
  // a C2C body takes plain rounds only (core/blanket/c2c.ts): the other kinds are shown disabled, with the reason
  const c2c = spec.body.pattern === C2C_ID;
  const okKind = (k: string) => !c2c || C2C_BORDER_KINDS.includes(k as BorderKind);
  const rowWord = (t: string) => (c2c ? t.replace(/row ends?/g, (m) => (m.endsWith('s') ? 'tile edges' : 'tile edge')) : t);
  const edges = design?.checks.edges ?? [];
  const badEdge = edges.find((e) => e.class !== 'ok');
  const badCorner = design?.checks.polygon.filter((p) => p.class !== 'flat' && !p.intended) ?? [];
  const colorSel = (value: string | undefined, onChange: (v: string) => void, label: string) => (
    <select className="ui-select bk-colsel" aria-label={label} value={value ?? keys[keys.length - 1]} onChange={(e) => onChange(e.target.value)}
      style={{ borderLeft: `14px solid ${spec.palette.find((p) => p.key === (value ?? keys[keys.length - 1]))?.hex ?? '#ccc'}` }}>
      {spec.palette.map((c) => <option key={c.key} value={c.key}>{c.key} · {c.name}</option>)}
    </select>
  );
  return (
    <div className="stack">
      <Toggle label="Work a border" checked={b.enabled} onChange={(enabled) => setBorder({ enabled })} />
      {b.enabled && (
        <>
          <div className="ui-field">
            <span className="ui-field__label"><span>Ready-made borders</span></span>
            <div className="bk-chips">
              {BORDER_PRESETS.map((p) => {
                const ok = p.layers.every(okKind);
                return <button key={p.id} type="button" className="bk-toggle" disabled={!ok} title={ok ? undefined : C2C_BORDER_WHY} onClick={() => edit(applyBorderPreset(spec, p.id))}>{p.name}</button>;
              })}
            </div>
            {c2c && <p className="small muted bk-p">{C2C_BORDER_WHY}</p>}
          </div>
          {ideas.length > 0 && (
            <div className="bk-suggest">
              <span className="small muted">Borders that suit {STITCH_BY_ID[spec.body.pattern]?.name.toLowerCase()}:</span>
              {ideas.map((x) => <button key={x.id} type="button" className="bk-sugg" onClick={() => edit(applyBorderPreset(spec, x.id))}><b>{x.name}</b> <span className="muted">{x.why}</span></button>)}
            </div>
          )}
          <ol className="bk-layers">
            <li className="bk-layer bk-layer--edge">
              <span className="bk-layer__num">1</span>
              <div className="bk-layer__main">
                <span className="bk-layer__name">Edge round (sc)</span>
                <span className="small muted">{c2c ? 'evens the stepped edge: sc along every tile edge, 3 sc at each corner' : 'evens the edge: sc across the top and bottom, sc in the row ends'}</span>
                <div className="bk-layer__opts">
                  {colorSel(b.edgeColor, (v) => setBorder({ edgeColor: v }), 'Colour of the edge round')}
                  <select className="ui-select" aria-label="Corners of the edge round" value={c2c ? 'sc3' : b.edgeCorner} disabled={c2c} title={c2c ? 'C2C: solid corners (3 sc)' : undefined} onChange={(e) => setBorder({ edgeCorner: e.target.value as 'sc3' | 'ch2' })}>
                    <option value="sc3">solid corners (3 sc)</option>
                    <option value="ch2">chain corners (sc, ch, sc)</option>
                  </select>
                  <select className="ui-select" aria-label="Stitches per row end" value={b.rowEnds === 'auto' ? 'auto' : `${b.rowEnds.num}/${b.rowEnds.den}`}
                    onChange={(e) => { const v = e.target.value; if (v === 'auto') setBorder({ rowEnds: 'auto' }); else { const [num, den] = v.split('/').map(Number); setBorder({ rowEnds: { num, den } }); } }}>
                    {ROW_END_OPTIONS.map((o) => <option key={o} value={o}>{rowWord(o === 'auto' ? 'row ends: fitted' : ruleText({ num: +o.split('/')[0], den: +o.split('/')[1] }))}</option>)}
                  </select>
                </div>
              </div>
            </li>
            {b.layers.map((l, i) => {
              const def = BORDERS.find((d) => d.kind === l.kind)!;
              return (
                <li key={i} className="bk-layer">
                  <span className="bk-layer__num">{i + 2}</span>
                  <div className="bk-layer__main">
                    <span className="bk-layer__name">{def.name}{def.ruffle && <Badge tone="warning">ruffles</Badge>}</span>
                    <span className="small muted">{def.blurb}</span>
                    <div className="bk-layer__opts">
                      {colorSel(l.color, (v) => setBorder({ layers: b.layers.map((x, j) => (j === i ? { ...x, color: v } : x)) }), `Colour of border round ${i + 2}`)}
                      {!def.final && def.kind !== 'mesh' && (
                        <select className="ui-select" aria-label={`Corners of border round ${i + 2}`} value={l.corner ?? 'auto'} onChange={(e) => setBorder({ layers: b.layers.map((x, j) => (j === i ? { ...x, corner: e.target.value as CornerStyle } : x)) })}>
                          <option value="auto">corners: automatic</option>
                          <option value="solid">corners: solid</option>
                          <option value="chain">corners: chain space</option>
                        </select>
                      )}
                    </div>
                  </div>
                  <div className="bk-layer__tools">
                    <IconButton icon="chevron-left" className="bk-up" label="Move up" disabled={i === 0 || l.kind === 'crab' || b.layers[i - 1].kind === 'crab'} onClick={() => setBorder({ layers: moveLayer(b.layers, i, -1) })} />
                    <IconButton icon="chevron-right" className="bk-down" label="Move down" disabled={i === b.layers.length - 1 || l.kind === 'crab' || b.layers[i + 1].kind === 'crab'} onClick={() => setBorder({ layers: moveLayer(b.layers, i, 1) })} />
                    <IconButton icon="trash" label="Remove this round" onClick={() => setBorder({ layers: removeLayer(b.layers, i) })} />
                  </div>
                </li>
              );
            })}
          </ol>
          <div className="bk-chips">
            {BORDERS.map((d) => <button key={d.kind} type="button" className="bk-chip" disabled={!okKind(d.kind)} title={okKind(d.kind) ? undefined : `Not on a C2C body. ${C2C_BORDER_WHY}`} onClick={() => setBorder({ layers: addLayer(b.layers, d.kind as BorderKind, keys[0]) })}>{d.name}</button>)}
          </div>
          {design && (
            <div className="bk-checks">
              <div className="bk-checks__row">
                <CornerCloseUp design={design} palette={spec.palette} size={190} />
                <ul className="bk-checklist">
                  {edges.map((e) => <li key={e.side} className={`is-${e.class}`}><Icon name={e.class === 'ok' ? 'check' : 'alert'} size={16} /> <span>{plainFlatness(e.message)}</span></li>)}
                  {design.checks.polygon.map((p) => <li key={p.label} className={`is-${p.class === 'flat' || p.intended ? 'ok' : 'off'}`}><Icon name={p.class === 'flat' || p.intended ? 'check' : 'alert'} size={16} /> <span>{plainFlatness(p.message)}</span></li>)}
                </ul>
              </div>
              {badEdge && <Button variant="primary" size="sm" icon="auto" onClick={() => setBorder({ rowEnds: 'auto' })}>Fix the sides: {badEdge.fix ?? 'fitted row ends'}</Button>}
              {badCorner.length > 0 && <Button size="sm" icon="auto" onClick={() => setBorder({ layers: b.layers.map((l) => ({ ...l, corner: 'auto' })) })}>Fix the corners (automatic corner groups)</Button>}
            </div>
          )}
        </>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ results */

function perColourEstimate(design: BlanketDesign): YarnEstimate | undefined {
  const t = design.project?.status === 'ok' ? design.project.totals : undefined;
  if (t) {
    // the compiled project: every motif stitch, join stitch and seam, through the colourways
    const ry = resolveYarn(design.params);
    const byColor = Object.fromEntries(Object.entries(t.byColor).map(([k, m]) => [k === 'main' ? design.motif?.joinColor ?? k : k, yarnAmount(m, ry)]));
    return {
      total: yarnAmount(t.meters.total * (1 + ry.allowance), ry), net: yarnAmount(t.meters.total, ry), perRound: [],
      byStitch: Object.fromEntries(Object.entries({ motifs: t.meters.motifs, seams: t.meters.seams }).filter(([, m]) => m > 0)),
      byColor, status: ry.status, yarn: ry, stitches: t.nodes,
      notes: [`From the compiled project: ${t.pieces} motifs${t.seams ? ` and ${t.seams} seams` : ' with their join stitches'}${design.project!.scaled ? ' (scaled exactly from a representative patch)' : ''}.`, `Allowance of ${Math.round(ry.allowance * 100)} % on top.`],
    };
  }
  try {
    const total = estimateYarnFromCounts(design.counts.keys, design.params);
    const byColor: Record<string, YarnEstimate['net']> = {};
    for (const [c, keys] of Object.entries(design.counts.byColor)) byColor[c] = estimateYarnFromCounts(keys, design.params).net;
    return { ...total, byColor };
  } catch {
    return undefined;
  }
}

function Results({ design, spec, state, patch, edit, pending, openCounter, frozen, text, terms }: {
  design: BlanketDesign; spec: BlanketSpec; state: BlanketState; patch: (p: Partial<BlanketState>) => void; edit: Edit; pending: boolean; openCounter: () => void;
  /** an example's frozen text, else the design's; `text`: the same in the page's terms, as it is saved and copied */
  frozen: FrozenChoice; text: string; terms: Terms;
}) {
  const units = state.units, copy = useCopy();
  const estimate = useMemo(() => perColourEstimate(design), [design]);
  // the 3D view's per-region verdict (body / sides / corners), read from its status (B4)
  const [sim, setSim] = useState<{ regions?: RegionReport; phase?: string; approx?: boolean } | undefined>();
  // "Check in 3D" asks the view for the relaxed (free) state, where the regions are judged; the
  // view's own Blocked / On a table / Free control still works
  const [relaxed, setRelaxed] = useState(false);
  const onSimStatus = useCallback((st: SimStatus) => {
    setSim((cur) => {
      const regions = st.regions ?? st.project?.border ?? undefined;
      const next = { regions, phase: st.phase, approx: st.converged === false || st.accuracy === 'fast' };
      return cur && cur.regions === next.regions && cur.phase === next.phase && cur.approx === next.approx ? cur : next;
    });
  }, []);
  useEffect(() => { setSim(undefined); }, [design]);
  const colorLabels = useMemo(() => Object.fromEntries(spec.palette.map((c) => [c.key, { label: `${c.key} · ${c.name}`, css: c.hex }])), [spec.palette]);
  const count = stitchCounts(design);
  const hours = count.timeMin / 60;
  const square = spec.construction === 'round' && ROUND_STYLE_BY_ID[spec.round.style].squareOnly;
  const wish = useMemo(() => (spec.construction === 'motif' ? motifSizeView(spec).wish : spec.size), [spec]);
  const shown = design.warnings.filter((w) => !w.startsWith('Pattern check'));
  const parts = useMemo(() => sectionsIn(design, terms), [design, terms]), sections = parts.filter((s) => s.kind !== 'header'), swatchText = useDesignText(design.swatchText, terms);
  const print = () => {
    document.body.classList.add('bk-printing');
    window.print();
    setTimeout(() => document.body.classList.remove('bk-printing'), 500);
  };
  return (
    <div className="bk-results" data-stale={pending}>
      <Card className="bk-hero">
        <BlanketPreview design={design} spec={spec} className="bk-hero__svg" />
        <div className="bk-hero__cap">
          <span><b>{fmtLen(design.size.achieved.widthCm, units, 1)} × {fmtLen(design.size.achieved.heightCm, units, 1)}</b> finished, drawn to scale{spec.construction === 'rect' && borderWidened(design) ? ' (border rounds drawn a little wider so you can see them)' : ''}</span>
          <span className="bk-legend">
            {spec.palette.filter((c) => design.counts.byColor[c.key]).map((c) => <span key={c.key}><i style={{ background: c.hex }} />{c.name}</span>)}
          </span>
        </div>
      </Card>

      <div className="bk-stats">
        <Stat k="Finished" v={`${fmtLen(design.size.achieved.widthCm, units)} × ${fmtLen(design.size.achieved.heightCm, units)}`} hint={wish && `${spec.construction === 'motif' ? 'nearest to' : 'target'} ${fmtLen(design.size.target.widthCm, units)} × ${fmtLen(square ? design.size.target.widthCm : design.size.target.heightCm, units)}`} />
        <Stat k="Stitches" v={count.stitches.toLocaleString('en')} hint={count.joins === undefined ? `${count.nodes.toLocaleString('en')} with chains & ${copy('sl sts')}` : `${count.nodes.toLocaleString('en')} with chains & ${copy('sl sts')}; ${count.joins.toLocaleString('en')} of these are the joins`} />
        <Stat k={spec.construction === 'rect' ? 'Rows + rounds' : spec.construction === 'motif' ? 'Motifs' : 'Rounds'} v={spec.construction === 'rect' ? `${design.counts.rows} + ${design.counts.rounds}` : spec.construction === 'motif' ? String(spec.motif.cols * spec.motif.rows) : String(design.counts.rounds)} />
        <Stat k="Time" v={hours < 1 ? `${Math.round(count.timeMin)} min` : `≈ ${hours < 10 ? hours.toFixed(1) : Math.round(hours)} h`} hint={`at ${spec.spm ?? 20} sts/min (a guess — set yours below)`} />
      </div>

      {(shown.length > 0 || design.checks.notes.length > 0) && (
        <Card className="bk-card">
          {shown.length > 0 && <ul className="bk-warn">{shown.map((w, i) => <li key={i}><Icon name="alert" size={16} /> <span>{copy(w)}</span></li>)}</ul>}
          <ul className="bk-notes">{design.checks.notes.map((n, i) => <li key={i}>{copy(plainFlatness(n))}</li>)}</ul>
        </Card>
      )}

      <RegionsCard sim={sim} on={state.showSim} onShow={() => { setRelaxed(true); patch({ showSim: true }); }} whole={!!design.project?.view && !design.project.viewPatch} />

      {design.motif && (
        <Card className="bk-card">
          <div className="bk-card__head"><span className="bk-label">Motif plan</span><span className="small muted">{design.motif.notes[0]}</span></div>
          <table className="bk-table">
            <thead><tr><th>Colourway</th><th>Rounds (centre out)</th><th className="bk-num-col">Motifs</th></tr></thead>
            <tbody>
              {design.motif.colorways.map((cw) => (
                <tr key={cw.index}>
                  <td>{cw.index + 1}</td>
                  <td><span className="bk-cw">{cw.rounds.map((k, i) => <i key={i} title={k} style={{ background: spec.palette.find((p) => p.key === k)?.hex }} />)}</span></td>
                  <td className="bk-num-col">{design.motif!.totals[cw.index]}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {design.project
            ? <MotifProjectNote project={design.project} terms={terms} />
            : <p className="small muted">{MOTIF_JOINS.find((j) => j.id === spec.motif.join)?.text}</p>}
          <Link className="bk-sugg" to={`/motifs?tab=layout&w=${Math.round(spec.size.widthCm)}&h=${Math.round(spec.size.heightCm)}`}><b>More in the Motif designer →</b> <span className="muted">other tilings, several motifs, a border round the blanket, the join fit per seam.</span></Link>
        </Card>
      )}

      <Card className="bk-card">
        <YarnPanel estimate={estimate} params={design.params} title="Yarn per colour" colorLabels={colorLabels} />
        <Slider label="My speed" min={5} max={60} value={spec.spm ?? 20} onChange={(spm) => edit({ spm })} format={(v) => `${v} stitches a minute`} hint="Used for the time estimate only." />
      </Card>

      <Card className="bk-card bk-print">
        <div className="bk-card__head">
          <span className="bk-label">Written pattern</span>
          <span className="small muted">{design.project?.status === 'ok' ? `the whole blanket as one project: ${count.nodes.toLocaleString('en')} stitches, chains and ${copy('sl sts')} with the joins, no errors${design.project.scaled ? ' (checked on exact patches)' : ''}` : design.compiled === 'full' ? `checked: ${design.counts.nodes.toLocaleString('en')} stitches and chains, no errors` : 'full text; checked on a swatch (too big to compile whole)'}</span>
          <span className="spacer" />
          <TermsSwitch page="blanket" value={terms} />
          <Button size="sm" icon="copy" onClick={() => navigator.clipboard.writeText(text).then(() => toast('Pattern copied'), () => toast('Copy failed', { tone: 'error' }))}>Copy</Button>
          <Button size="sm" onClick={print}>Print</Button>
        </div>
        {design.motif && <p className="bk-p"><b>Finished size, with the joins:</b> {motifsMake({ shape: design.motif.shape, rounds: design.motif.lines.length, cols: design.motif.grid[0].length, rows: design.motif.grid.length, acrossCm: design.motif.acrossMm / 10, ...design.size.achieved }, units)}.</p>}
        <FrozenNote chosen={frozen} />
        {frozen.text !== patternText(design) ? (
          <pre className="bk-code bk-code bk-project" tabIndex={0} aria-label="Example pattern as published">{text}</pre>
        ) : design.project?.status === 'ok' ? (
          <><TermsNote text={text} />
          <WrittenText className="bk-code bk-code bk-project" ariaLabel="Project pattern" text={text} /></>
        ) : <>
        <WrittenText className="bk-code bk-code" ariaLabel="Pattern header" text={parts[0]?.text ?? ''} headerOnly />
        {sections.map((s, i) => (
          <details key={i} className="bk-section" open={i < 2 || undefined}>
            <summary className="bk-label">{s.title}</summary>
            <pre className="bk-code bk-code" tabIndex={0}>{s.text}</pre>
          </details>
        ))}
        </>}
        <div className="row bk-open">
          <Button size="sm" icon="counter" onClick={openCounter}>Count it</Button>
          {design.compiled !== 'full' || design.counts.nodes > COUNTER_MAX
            ? <span className="small muted">{TOO_BIG_TEXT} <Link to="/counter/tally">Open the tally counter</Link>.</span>
            : <span className="small muted">Opens the stitch-by-stitch counter.</span>}
        </div>
      </Card>

      <Card className="bk-card">
        <div className="bk-card__head">
          <span className="bk-label">Swatch</span>
          <Badge tone="info">swatch — not the whole blanket</Badge>
          <span className="spacer" />
          <Toggle label="Chart" checked={state.showChart} onChange={(v) => patch({ showChart: v })} />
          <Toggle label="3D" checked={state.showSim} onChange={(v) => patch({ showSim: v })} />
        </div>
        <p className="small muted">{design.swatchNote} The chart and the 3D view are for checking structure on a small piece; colours are not shown there.</p>
        {design.project?.view && <p className="small"><Badge tone={design.project.viewPatch ? 'info' : 'ok'}>{design.project.viewPatch ? 'patch' : 'whole blanket'}</Badge> The chart and 3D show the motifs joined: {design.project.viewPatch ? 'the corner of the blanket (a patch of the compiled project)' : 'the whole compiled project'}.</p>}
        {(design.project?.view ?? design.swatch) && state.showChart && <div className="bk-chart"><ChartView pattern={design.project?.view ?? design.swatch!} params={design.params} showFlatness={spec.construction !== 'rect'} /></div>}
        {(design.project?.view ?? design.swatch) && state.showSim && (
          <div className="bk-sim"><Suspense fallback={<p className="small muted">Loading the 3D view…</p>}><SimView pattern={design.project?.view ?? design.swatch!} params={design.params} controls onStatus={onSimStatus} {...(relaxed ? { blocked: false } : {})} /></Suspense></div>
        )}
        {(state.showChart || state.showSim) && <pre className="bk-code bk-code bk-swatch-text">{swatchText}</pre>}
      </Card>
    </div>
  );
}

/** "+3", "−0.5", "±0" (no "−0.0"). */
const signed = (x: number, d: number) => { const t = Math.abs(x).toFixed(d); return Number(t) === 0 ? '±0' : `${x > 0 ? '+' : '−'}${t}`; };
const SIDE_WORD: Record<string, string> = { flat: 'flat', waves: 'waves', puckers: 'puckers' };
const CORNER_WORD: Record<string, string> = { flat: 'flat', cup: 'cups', ruffle: 'ruffles' };

/**
 * The 3D view's verdict per region — body, each side, each corner (core/sim regionShape, via the
 * SimView status) — listed in the results, not only as one line inside the 3D view (issue B4).
 */
function RegionsCard({ sim, on, onShow, whole }: { sim?: { regions?: RegionReport | null; phase?: string; approx?: boolean }; on: boolean; onShow: () => void; whole: boolean }) {
  const r = sim?.regions;
  const badge = (cls: string) => (cls === 'flat' ? 'flat' : cls === 'waves' || cls === 'ruffle' ? 'ruffle' : 'cup') as 'flat' | 'cup' | 'ruffle';
  return (
    <Card className="bk-card bk-regions">
      <div className="bk-card__head">
        <span className="bk-label">Shape in 3D, by region</span>
        {r && <ShapeBadge shape={r.overall === 'flat' ? 'flat' : 'ruffle'}>{r.overall === 'flat' ? 'lies flat' : 'not flat'}</ShapeBadge>}
        {r && sim?.approx && <Badge tone="outline">approximate</Badge>}
      </div>
      {!on && (
        <div className="bk-regions__cta">
          <p className="small muted bk-p">The 3D view relaxes the {whole ? 'blanket' : 'swatch'} and judges the body, each side and each corner on its own — a tendency, not a verdict.</p>
          <Button size="sm" icon="cube" onClick={onShow}>Check in 3D</Button>
        </div>
      )}
      {on && !r && (
        <div className="bk-regions__cta">
          <p className="small muted bk-p">{sim?.phase === 'ready' || sim?.phase === 'error' ? 'No per-region verdict for the state shown: the regions are judged on the relaxed piece (“Free” in the 3D view below); a piece without sides and corners has none.' : 'Solving the 3D view…'}</p>
          {sim?.phase === 'ready' && <Button size="sm" icon="cube" onClick={onShow}>Show it relaxed</Button>}
        </div>
      )}
      {r && (
        <ul className="bk-regions__list">
          <li><ShapeBadge shape={r.body.class === 'flat' ? 'flat' : 'cup'}>{r.body.class === 'flat' ? 'flat' : 'curls'}</ShapeBadge><span>{r.kind === 'rows' ? 'Body (the rows)' : 'Body'}</span></li>
          {r.sides.map((sd) => (
            <li key={`s${sd.index}`}><ShapeBadge shape={badge(sd.class)}>{SIDE_WORD[sd.class] ?? sd.class}</ShapeBadge><span>{sd.label}</span><span className="small muted">{signed(sd.excess * 100, 0)} % edge length</span></li>
          ))}
          {r.corners.map((c) => (
            <li key={`c${c.index}`}><ShapeBadge shape={badge(c.class)}>{CORNER_WORD[c.class] ?? c.class}</ShapeBadge><span>{c.label} corner</span><span className="small muted">{signed(c.perCorner, 1)} st</span></li>
          ))}
        </ul>
      )}
      {r && <p className="small muted bk-p">From the 3D view of the {whole ? 'whole blanket' : 'swatch'} (relaxed): a second model with its own sensitivity — the edge and corner checks in the Border step count stitches instead.</p>}
    </Card>
  );
}

/** A motif blanket's compiled project: the verified badge and how each motif joins. */
function MotifProjectNote({ project, terms }: { project: NonNullable<BlanketDesign['project']>; terms: Terms }) {
  return (
    <div className="bk-project-note">
      <p className="small"><Badge tone={project.tone === 'ok' ? 'ok' : project.tone === 'error' ? 'error' : 'warning'}>{project.tone === 'ok' ? 'Verified' : 'Check'}</Badge> {project.badge}</p>
      {project.errors.map((e, i) => <p key={i} className="small bk-warn">{e}</p>)}
      {project.words.length > 0 && (
        <div className="bk-written">
          <p className="small"><Badge tone="warning">Written instructions only</Badge> not charted or checked: these joins are in words, not in the compiled pattern, chart, counter or 3D view.</p>
          <ul className="small">{project.words.map((e, i) => <li key={`w${i}`}>{e}</li>)}</ul>
        </div>
      )}
      {project.guide.length > 0 && (
        <details className="small">
          <summary>How each motif joins</summary>
          <ol className="bk-guide">{project.guide.map((g, i) => <li key={i}><b>{g.label}</b> <span className="muted">({g.names})</span>{g.text && <p className="bk-guide__rnd">{copyIn(g.text, terms)}</p>}</li>)}</ol>
        </details>
      )}
    </div>
  );
}

export function Stat({ k, v, hint }: { k: string; v: string; hint?: string }) {
  return (
    <div className="bk-stat" title={hint}>
      <span className="bk-stat__k">{k}</span>
      <span className="bk-stat__v">{v}</span>
      {hint && <span className="bk-stat__h">{hint}</span>}
    </div>
  );
}

export { buttonClass };
