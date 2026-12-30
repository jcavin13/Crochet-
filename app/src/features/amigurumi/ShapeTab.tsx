// A shape of one's own: the outline → a round-by-round amigurumi pattern. This file owns the design (stored under 'amigurumi:shape'),
// works it out, and puts it into the shared page: the piece as the counts make it, its settings, its pattern.
import { Suspense, lazy, useCallback, useDeferredValue, useEffect, useMemo, useRef, useState, type MouseEvent } from 'react';
import { Badge, Button, Icon, SegmentedControl, Select, Slider, Toggle, toast } from '@/ui';
import { useCompiled, useStitchParams } from '@/app';
import { elsewhere, Fold, Folds, TAB_WORDS } from '@/app/DesignerShell';
import { PatternPanel } from '@/app/PatternToRead';
import { useUndo } from '@/app/useUndo';
import { useDesignText, usePageTerms, usePageWords } from '@/app/pageTerms';
import { useFrozenText } from '@/app/frozen/frozen';
import amigurumiTexts from '@/app/frozen/texts/amigurumi';
import type { GeneratorCall } from '@/app/frozen/key';
import { copyText, useSaveOpen } from '@/features/designer/DoilyDesigner';
import { FrozenNote } from '@/features/designer/contract';
import { Paper } from '@/features/designer/Paper';
import { ChartView } from '@/features/chart/ChartView';
import type { SimViewProps } from '@/features/sim/SimView';
import { YarnPanel } from '@/features/yarn/YarnPanel';
import { usePersistentState } from '@/store';
import {
  AXIS_MM, amigurumiGauge, endStyles, presetById, realiseAt, revolve, scaleProfile, profileBounds, startCountFor,
  type EndStyle, type Profile, type ProfilePoint, type RevolveResult,
} from '@/core/amigurumi';
import { paramSetById, paramsFile } from '@/core/params';
import { WholeAnimal, type AmiShell, type AmiTab } from '.';
import { CalibrationCard } from './CalibrationCard';
import { LathePreview } from './LathePreview';
import { DRAFT0, LoopsCard, type LoopDraft } from './LoopsCard';
import { Outline } from './Outline';
import { cm, Rounds } from './Rounds';
import { BeforeYouStart, CHART_NOTE, ChartPaper, Facts, GoodToKnow, PrintSheet, WORDS } from './Sheets';
import { Starts } from './Starts';
import { DEFAULT_CORNER_DEG, GAUGE0, INITIAL, REPAIRED_NOTICE, sanitizeShapeState, fromPreset, gaugeKey, gaugeSpecFor, remapAnchors, revolveOptionsOf, shapeCall, shapeTitle, type ShapeState } from './shapeState';

export { SphereNote } from './Rounds';

const SimView = lazy(() => import('@/features/sim/SimView')) as React.LazyExoticComponent<(p: SimViewProps) => React.ReactNode>;

/** The groups of settings, by their names on the page. */
const OUTLINE = 'Outline', SIZE = 'Size, stitch and yarn', FOLDS = 'Folds, skirts and texture', SPREAD = 'Increases and decreases', GAUGE = 'Your gauge';

/** The page with what is stored: a damaged state is checked before use and falls back to defaults, with a notice (A6). */
export function ShapeTab({ shell }: { shell: AmiShell }) {
  const [stored, setStored, hydrated] = usePersistentState<ShapeState>('amigurumi:shape', INITIAL);
  const checked = useMemo(() => sanitizeShapeState(stored), [stored]);
  useEffect(() => {
    if (!hydrated || !checked.repaired) return;
    setStored(checked.state);
    toast(REPAIRED_NOTICE, { ms: 9000 });
  }, [hydrated, checked]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!hydrated) return <div className="shell-loading" role="progressbar" aria-label="Loading"><span /></div>;
  return <ShapeDesigner shell={shell} state={checked.state} setState={setStored} />;
}

export function ShapeDesigner({ shell, state: st, setState, tab: first = 'change' }: { shell: AmiShell; state: ShapeState; setState: (s: ShapeState) => void; /** the tab to begin with */ tab?: AmiTab }) {
  const terms = usePageTerms('amigurumi'), say = usePageWords('amigurumi');
  const [tab, setTab] = useState<AmiTab>(first), [paper, setPaper] = useState<'pattern' | 'chart' | null>(null), noPaper = useCallback(() => setPaper(null), []);
  const { set: put, undo, redo } = useUndo(st, setState), latest = useRef(st); latest.current = st;
  const setSt = useCallback((fn: (s: ShapeState) => ShapeState) => { latest.current = fn(latest.current); put(latest.current); }, [put]);
  const set = (patch: Partial<ShapeState>) => setSt((s) => ({ ...s, ...patch }));

  /* ---- yarn and gauge ---- */
  const { selectedId: appParamsId } = useStitchParams();
  const appParams = paramSetById(appParamsId) ?? paramsFile.sets[0];
  const baseParams = (st.paramsId && paramSetById(st.paramsId)) || appParams;
  const gIn = st.gauge ?? GAUGE0;
  const nominalGauge = useMemo(() => amigurumiGauge(baseParams, st.stitch, { mode: 'nominal' }), [baseParams, st.stitch]);
  // numbers count as a measurement only if typed for this stitch and yarn (audit 2026-12-08)
  const gKey = gaugeKey(st.stitch, baseParams.id);
  const gStatus = useMemo(() => gaugeSpecFor(gIn, gKey), [gIn, gKey]);
  const gauge = useMemo(() => amigurumiGauge(baseParams, st.stitch, gStatus.spec), [baseParams, st.stitch, gStatus]);
  const params = gauge.params;

  /* ---- the shape ---- */
  const [sel, setSel] = useState<number | null>(null), [hl, setHl] = useState<number | null>(null), [draft, setDraft] = useState<LoopDraft>(DRAFT0);
  const pts = useDeferredValue(st.points), preset = presetById(st.preset), title = shapeTitle(st, pts);
  const { result: made, call } = useMemo<{ result: RevolveResult | null; call: GeneratorCall }>(() => {
    const options = revolveOptionsOf(st, params, title, pts);
    try { return { result: revolve(options), call: shapeCall(options) }; } catch { return { result: null, call: shapeCall(options) }; }
  }, [pts, st.smooth, st.ends, params, st.stitch, st.stagger, st.crisp, st.repeat, st.loops, st.loopHeight, st.cornerDeg, st.decrease, title]); // eslint-disable-line react-hooks/exhaustive-deps
  // an outline that cannot be worked leaves the last shape that could in the picture, and says so
  const good = useRef<RevolveResult | null>(null);
  if (made) good.current = made;
  const bad = !made, result = made ?? good.current;
  // a preset opens from its frozen text (data/presets), anything else from the generator
  const shown = useFrozenText(call, made?.text ?? '', amigurumiTexts);
  const text = useDesignText(shown.text, terms), { save, open } = useSaveOpen(text, { call, entry: shown.latest ? undefined : shown.entry });
  const compiled = useCompiled(shown.text, 200), problems = bad ? 0 : compiled.diagnostics.filter((d) => d.severity !== 'info').length;

  const profile: Profile = { points: st.points, smooth: st.smooth, ends: st.ends }, tipStyles = endStyles(profile);
  const onAxis = (p?: ProfilePoint) => !!p && p.r <= AXIS_MM;
  // an end gets a tip control where the generator closes it (on the axis, or a stitch or two off it)
  const tipAt = (which: 'start' | 'end') => (made ? made.tips[which] !== null : onAxis(which === 'start' ? st.points[0] : st.points[st.points.length - 1]));
  // the same counts if the true height ÷ width is 10 % lower / higher than assumed
  const bands = useMemo(() => {
    if (!made) return null;
    const lo = realiseAt(made, made.w, made.h * 0.9), hi = realiseAt(made, made.w, made.h * 1.1);
    const H = (p: { z: number }[]) => Math.max(...p.map((q) => q.z)) - Math.min(...p.map((q) => q.z));
    return { lo, hi, heights: { low: H(lo), high: H(hi) } };
  }, [made]);
  const b = profileBounds(st.points), heightMm = b.zMax - b.zMin;

  // loop rounds placed on control points stay on the same points when one is added or removed
  const updatePoints = (points: ProfilePoint[]) => setSt((s) => ({ ...s, points, custom: true, loops: remapAnchors(s.loops, s.points, points, s.smooth, s.ends) }));
  const addPoint = () => {
    // after the selected point, or in the middle of the longest span
    const P = st.points;
    let i = sel ?? -1;
    if (i < 0 || i >= P.length - 1) {
      let best = 0, len = -1;
      for (let j = 0; j + 1 < P.length; j++) { const l = Math.hypot(P[j + 1].r - P[j].r, P[j + 1].z - P[j].z); if (l > len) { len = l; best = j; } }
      i = best;
    }
    const a = P[i], c = P[i + 1];
    const mid = { r: +((a.r + c.r) / 2).toFixed(1), z: +((a.z + c.z) / 2).toFixed(1) };
    updatePoints([...P.slice(0, i + 1), mid, ...P.slice(i + 1)]);
    setSel(i + 1);
  };
  // (the same function from one drawing of the page to the next: the row of shapes is drawn again only when another one is chosen)
  const startFrom = useCallback((id: string) => { setSt((s) => ({ ...s, ...fromPreset(id), loops: undefined })); setSel(null); }, [setSt]);
  // undone or redone: the point that was chosen may be gone
  useEffect(() => { setSel((s) => (s !== null && s >= st.points.length ? null : s)); }, [st.points.length]);

  /* ---- from one place on the page to another ---- */
  const folds = useRef<HTMLDivElement>(null);
  const goTo = (name: string, inside?: string) => {
    setTab('change');
    requestAnimationFrame(() => {
      const fold = [...(folds.current?.querySelectorAll<HTMLDetailsElement>('details.ds-fold') ?? [])].find((d) => d.querySelector('h3')?.textContent === name); if (!fold) return;
      fold.open = true; const part = inside ? fold.querySelector<HTMLDetailsElement>(inside) : null; if (part) part.open = true;
      const head = (part ?? fold).querySelector('summary'); head?.scrollIntoView({ block: 'start' }); head?.focus({ preventScroll: true });
    });
  };
  const pickRounds = (from: number, to: number) => { setDraft((d) => ({ ...d, from: Math.max(2, from), to: Math.max(2, to), use: to > from ? 'texture' : d.use })); goTo(FOLDS, '.ami-byround'); };
  // the 3D view has a tab of its own; on a phone that lies further down than the picture
  const show3d = (e: MouseEvent<HTMLElement>) => {
    const work = e.currentTarget.closest('.ds-main')?.querySelector('.ds-work'); setTab('3d');
    if (work && work.getBoundingClientRect().top > window.innerHeight / 2) requestAnimationFrame(() => work.scrollIntoView({ block: 'start', behavior: window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }));
  };

  const wrong = made?.warnings.filter((w) => w.severity === 'warning') ?? [];
  // what is said under the piece waits while a point is held: on a phone it stands above the outline, which must not move from under the finger
  const [held, setHeld] = useState(false), said = useRef(wrong); if (!held) said.current = wrong;
  const marks = st.loops ?? [], corners = made?.rounds.some((r) => r.loopUse === 'corner');
  const ready = !bad && !problems, asPreset = !st.custom && preset, sizeLine = result ? `${cm(result.dims.heightMm)} tall, ${cm(result.dims.diameterMm)} wide` : '';
  const wait = <p className="ds-small" role="status">{problems ? 'The pattern has a problem, so there is nothing to draw.' : bad ? 'This outline cannot be worked in rounds, so there is nothing to draw.' : 'Working it out…'}</p>;
  const facts = result && { result, params, stitch: st.stitch, measured: gauge.measured, title };

  const change = (
    <div ref={folds}><Folds>
      <Fold title={OUTLINE} now={asPreset ? preset.label : `your own, ${st.points.length} points`} open>
        <Outline points={st.points} smooth={st.smooth} ends={st.ends} snap={st.snap} result={made} selected={sel} onSelect={setSel} onHold={setHeld} onPoints={updatePoints} onAdd={addPoint}
          onSmooth={(v) => set({ smooth: v, custom: true })} onSnap={(v) => set({ snap: v })}
          tips={{ start: tipAt('start') ? tipStyles.start : undefined, end: tipAt('end') ? tipStyles.end : undefined }} onTip={(which, v) => set({ ends: { ...st.ends, [which]: v }, custom: true })}
          onFold={() => goTo(FOLDS)} from={st.custom ? preset?.label : undefined} onReset={() => startFrom(st.preset)}
          highlight={hl} bands={gIn.band && bands ? [bands.lo, bands.hi] : undefined} />
      </Fold>
      <Fold title={SIZE} now={`${cm(heightMm)}, ${say(st.stitch)}, ${baseParams.label}`}>
        <Slider label="Height" value={Math.round(heightMm)} min={15} max={300} step={1} onChange={(mm) => setSt((s) => ({ ...s, points: scaleProfile({ points: s.points }, mm).points }))} format={(v) => cm(v)} hint="The whole shape grows or shrinks with it." />
        <div className="ui-field">
          <span className="ui-field__label">Stitch</span>
          <SegmentedControl label="Stitch" value={st.stitch} onChange={(v) => set({ stitch: v })} options={[{ value: 'sc', label: say('sc') }, { value: 'hdc', label: say('hdc') }, { value: 'dc', label: say('dc') }]} />
        </div>
        <Select label="Yarn and hook" value={st.paramsId} onChange={(e) => set({ paramsId: e.target.value })}
          hint={`One ${say(st.stitch)} is ${params.stitches[st.stitch].width.toFixed(1)} × ${params.stitches[st.stitch].height.toFixed(1)} mm ${gauge.measured ? '(your gauge)' : '(estimated, not measured)'}.`}>
          <option value="">As in Settings ({appParams.label})</option>
          {paramsFile.sets.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
        </Select>
      </Fold>
      <Fold title={FOLDS} now={marks.length ? `${marks.length} place${marks.length > 1 ? 's' : ''}` : corners ? 'sharp corners fold' : 'none'}>
        <LoopsCard result={made} points={st.points} selected={sel} onSelect={setSel} marks={marks} onMarks={(m) => set({ loops: m.length ? m : undefined })}
          draft={draft} onDraft={setDraft} loopHeight={st.loopHeight ?? 1} onLoopHeight={(v) => set({ loopHeight: v === 1 ? undefined : v })}
          crisp={st.crisp} onCrisp={(v) => set({ crisp: v })} cornerDeg={st.cornerDeg ?? DEFAULT_CORNER_DEG}
          onCornerDeg={(v) => set({ cornerDeg: v === DEFAULT_CORNER_DEG ? undefined : v })} onHover={setHl} onOutline={() => goTo(OUTLINE)} />
      </Fold>
      <Fold title={SPREAD} now={[st.stagger ? 'spread out' : 'one above the other', st.repeat && 'the same all round', st.stitch === 'sc' && st.decrease === 'invdec' && 'invisible decreases'].filter(Boolean).join(', ')}>
        <div className="ami-choice"><Toggle label="Spread them out from round to round" checked={st.stagger} onChange={(v) => set({ stagger: v })} />
          <p className="ds-small">Each round’s increases and decreases stand between those of the round before. If they stood one above the other in every round, the piece would grow corners: the hexagon look of a textbook ball. Turn it off where you want that.</p></div>
        <div className="ami-choice"><Toggle label="The same part all round" checked={st.repeat} onChange={(v) => set({ repeat: v })} />
          <p className="ds-small">Every count is a multiple of {result ? startCountFor(params, st.stitch) : 6}, so a round is one part worked again and again.</p></div>
        {st.stitch === 'sc' && <div className="ami-choice"><Toggle label="Invisible decreases (invdec)" checked={st.decrease === 'invdec'} onChange={(v) => set({ decrease: v ? 'invdec' : undefined })} />
          <p className="ds-small">Worked through the front loops of the next two stitches only, which hides the decrease on the outside. The counts stay the same. Rounds worked in one loop keep the plain decrease.</p></div>}
      </Fold>
      <Fold title={GAUGE} now={gStatus.status.kind === 'measured' && gauge.measured ? 'measured' : 'usual for this yarn, not measured'}>
        <CalibrationCard inputs={gIn} onChange={(patch) => set({ gauge: { ...gIn, ...patch } })} gauge={gauge} nominal={nominalGauge}
          stitch={st.stitch} result={made} band={bands?.heights ?? null} gaugeKey={gKey} status={gStatus.status} />
      </Fold>
    </Folds></div>
  );

  return shell({
    ready, onCrochet: () => open('counter'), onSave: save, more: elsewhere(open, text),
    first: facts ? { key: `ami-${gauge.measured}-${result.closedEnd}`, body: <BeforeYouStart {...facts} /> } : undefined,
    print: [{ label: 'The pattern', onSelect: () => setPaper('pattern') }, ...(compiled.pattern && !compiled.pending ? [{ label: 'The chart', onSelect: () => setPaper('chart') }] : [])],
    piece: {
      label: 'The piece', name: title, line: bad ? 'The shape before' : <>{sizeLine}<span className="ami-count">, {result!.rounds.length} round{result!.rounds.length > 1 && 's'}</span></>,
      picture: <div className="ami-stage">{result && <LathePreview result={result} kinds={tab === 'rounds'} lit={hl} label={`${title} as its stitch counts make it: ${sizeLine}.`} />}</div>,
      corner: <Button size="sm" icon="cube" aria-label="Show in 3D" onClick={show3d}>3D</Button>,
      bad: bad ? 'cannot be worked' : wrong.length ? `${wrong.length} to check` : undefined,
    },
    history: { undo, redo },
    notes: <>
      {bad && <div className="ami-bad" role="alert"><p><Icon name="alert" size={16} /> <span><strong>This outline cannot be turned into rounds.</strong> Try moving the points. {result && 'The picture is of the last shape that could.'}</span></p>
        {undo && <Button size="sm" onClick={undo}>Undo the last change</Button>}</div>}
      {said.current.length > 0 && <ul className="ami-bad" role="status">{said.current.map((w, i) => <li key={i}><Icon name="alert" size={16} /> <span>{say(w.message)}</span></li>)}</ul>}
      <FrozenNote chosen={shown} />
    </>,
    designs: <div className="ami-start"><Starts now={asPreset ? st.preset : undefined} onPick={startFrom} /><WholeAnimal /></div>,
    tab, onTab: (t) => { setHl(null); setTab(t); }, tabs: [
      { id: 'change', label: TAB_WORDS.change, panel: change },
      { id: 'pattern', label: TAB_WORDS.pattern, panel: tab === 'pattern' && (bad || !facts ? wait : (
        <PatternPanel text={text} ready={ready} checked={compiled.pending ? 'Checking…' : 'Checked: every round counts out'} draft={{ badge: `${problems} problem${problems > 1 ? 's' : ''}`, note: `The pattern has a problem: ${compiled.diagnostics.find((d) => d.severity !== 'info')?.message ?? 'its rounds do not add up'}` }}
          terms={terms} termsPage="amigurumi" onCopy={() => copyText(text)} needs={{ now: sizeLine, body: <Facts {...facts} /> }} safety={<GoodToKnow result={result} />} words={WORDS} />)) },
      { id: 'chart', label: TAB_WORDS.chart, panel: tab === 'chart' && (compiled.pattern && !bad ? <><div className="ami-chart"><ChartView pattern={compiled.pattern} params={params} /></div><p className="ds-small">{CHART_NOTE}</p></> : wait) },
      { id: '3d', label: '3D', panel: tab === '3d' && (compiled.pattern && !bad ? <InSpace pattern={compiled.pattern} params={params} parts={result!.parts.map((p) => p.name.toLowerCase())} /> : wait) },
      { id: 'rounds', label: 'Rounds', panel: tab === 'rounds' && (made ? <Rounds result={made} sphere={st.preset === 'sphere' && !st.custom} onHover={setHl} onPick={pickRounds} /> : wait) },
      { id: 'yarn', label: 'Yarn', panel: tab === 'yarn' && (!made ? wait : compiled.pattern && !compiled.pending
        ? <YarnPanel pattern={compiled.pattern} params={params} defaultOpen title={null} />
        : <YarnPanel counts={{ [st.stitch]: made.totalStitches, ...(made.start.kind === 'chain' ? { ch: made.start.count, 'sl st': 1 } : {}) }} params={params} defaultOpen title={null} />) },
    ],
    children: paper && facts && ready && <Paper mark="ami-printing" onDone={noPaper}>{paper === 'pattern' ? <PrintSheet {...facts} text={text} terms={terms} /> : compiled.pattern && <ChartPaper params={params} title={title} pattern={compiled.pattern} terms={terms} />}</Paper>,
  });
}

/** The pattern worked out stitch by stitch: only while it is looked at, because a large piece takes a while. */
function InSpace({ pattern, params, parts }: { pattern: NonNullable<ReturnType<typeof useCompiled>['pattern']>; params: SimViewProps['params']; parts: string[] }) {
  return (<>
    <div className="ami-sim"><Suspense fallback={<p className="ds-small" role="status">Loading the 3D view…</p>}><SimView pattern={pattern} params={params} controls /></Suspense></div>
    <p className="ds-small"><strong>Free is without stuffing</strong>: a closed piece goes slack like an empty bag, often a flattened dome or bell, and not into the shape you drew. <strong>Stuffed</strong> fills it and estimates the shape of the toy: how much your fabric stretches has not been measured. It knows no weight, and a large piece takes a while.</p>
    {parts.length > 0 && <p className="ds-small"><Badge tone="info">Note</Badge> <strong>The {parts.join(' and ')} is shown as a separate piece, not attached to the body.</strong> The pattern says that it is worked into the free loops of the body, but this view does not join it there yet. Rounds in back or front loops are not shown as folds either.</p>}
  </>);
}
