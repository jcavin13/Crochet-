// Shape tab: profile → round-by-round amigurumi pattern.
import { Suspense, lazy, useCallback, useDeferredValue, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Badge, Button, Card, Dialog, SegmentedControl, Select, Slider, SplitPane, Toggle, toast } from '@/ui';
import { useCompiled, useStitchParams } from '@/app';
import { START_WORDS } from '@/app/DesignerHeader';
import { useUndo } from '@/app/useUndo';
import { useSaveOpen } from '@/features/designer/DoilyDesigner';
import type { AmiHeadButtons } from '.';
import { usePersistentState, useCopy } from '@/store';
import {
  AXIS_MM, PRESETS, amigurumiGauge, classifyRounds, endStyles, presetById, realiseAt, revolve, sampleProfile, scaleProfile, profileBounds, startCountFor,
  type EndStyle, type Profile, type ProfilePoint, type RevolveResult,
} from '@/core/amigurumi';
import { paramSetById, paramsFile } from '@/core/params';
import type { SimViewProps } from '@/features/sim/SimView';
import { KIND_COLOR, ProfileEditor } from './ProfileEditor';
import { LathePreview } from './LathePreview';
import { PatternOutput } from './PatternOutput';
import { FrozenNote } from '@/features/designer/contract';
import { useDesignText, usePageTerms, usePageWords } from '@/app/pageTerms';
import { useFrozenText } from '@/app/frozen/frozen';
import amigurumiTexts from '@/app/frozen/texts/amigurumi';
import type { GeneratorCall } from '@/app/frozen/key';
import { YarnPanel } from '@/features/yarn/YarnPanel';
import { CalibrationCard } from './CalibrationCard';
import { ScheduleCard } from './ScheduleCard';
import { DRAFT0, LoopsCard, type LoopDraft } from './LoopsCard';
import { DEFAULT_CORNER_DEG, GAUGE0, INITIAL, REPAIRED_NOTICE, sanitizeShapeState, fromPreset, gaugeKey, gaugeSpecFor, remapAnchors, revolveOptionsOf, shapeCall, shapeTitle, type ShapeState } from './shapeState';

const SimView = lazy(() => import('@/features/sim/SimView')) as React.LazyExoticComponent<(p: SimViewProps) => React.ReactNode>;

const cm = (mm: number, d = 1) => `${(mm / 10).toFixed(d)} cm`;

export function ShapeTab({ head }: { /** the page's header, with this tab's buttons on it */ head: (b: AmiHeadButtons) => ReactNode }) {
  const copy = useCopy();
  const [stored, setStored, hydrated] = usePersistentState<ShapeState>('amigurumi:shape', INITIAL);
  // a saved state is checked before use: a damaged one falls back to defaults, with a notice (A6)
  const checked = useMemo(() => sanitizeShapeState(stored), [stored]);
  const st = checked.state;
  const { set: put, undo, redo } = useUndo(st, setStored), latest = useRef(st); latest.current = st;
  const setSt = useCallback((fn: (s: ShapeState) => ShapeState) => { latest.current = fn(latest.current); put(latest.current); }, [put]);
  const [starts, setStarts] = useState(false);
  useEffect(() => {
    if (!hydrated || !checked.repaired) return;
    setStored(checked.state);
    toast(REPAIRED_NOTICE, { ms: 9000 });
  }, [hydrated, checked]); // eslint-disable-line react-hooks/exhaustive-deps
  const set = (patch: Partial<ShapeState>) => setSt((s) => ({ ...s, ...patch }));
  const { selectedId: appParamsId } = useStitchParams();
  const appParams = paramSetById(appParamsId) ?? paramsFile.sets[0];
  const sets = paramsFile.sets;
  const baseParams = (st.paramsId && paramSetById(st.paramsId)) || appParams;
  const gIn = st.gauge ?? GAUGE0;
  const nominalGauge = useMemo(() => amigurumiGauge(baseParams, st.stitch, { mode: 'nominal' }), [baseParams, st.stitch]);
  // numbers count as a measurement only if typed for this stitch and yarn (audit 2026-12-08)
  const gKey = gaugeKey(st.stitch, baseParams.id);
  const gStatus = useMemo(() => gaugeSpecFor(gIn, gKey), [gIn, gKey]);
  const gauge = useMemo(() => amigurumiGauge(baseParams, st.stitch, gStatus.spec), [baseParams, st.stitch, gStatus]);
  const params = gauge.params;
  const profile: Profile = { points: st.points, smooth: st.smooth, ends: st.ends };
  const tipStyles = endStyles(profile);
  const onAxis = (p?: ProfilePoint) => !!p && p.r <= AXIS_MM;
  const setTip = (which: 'start' | 'end', v: EndStyle) => set({ ends: { ...st.ends, [which]: v }, custom: true });
  const [sel, setSel] = useState<number | null>(null);
  const [hl, setHl] = useState<number | null>(null);
  const [simOn, setSimOn] = useState(false);
  const [draft, setDraft] = useState<LoopDraft>(DRAFT0);
  const pickRounds = (from: number, to: number) => setDraft((d) => ({ ...d, from: Math.max(2, from), to: Math.max(2, to), use: to > from ? 'texture' : d.use }));

  const pts = useDeferredValue(st.points);
  const preset = presetById(st.preset);
  const title = shapeTitle(st, pts);
  const { result, call } = useMemo<{ result: RevolveResult | null; call: GeneratorCall }>(() => {
    const options = revolveOptionsOf(st, params, title, pts);
    try {
      return { result: revolve(options), call: shapeCall(options) };
    } catch {
      return { result: null, call: shapeCall(options) };
    }
  }, [pts, st.smooth, st.ends, params, st.stitch, st.stagger, st.crisp, st.repeat, st.loops, st.loopHeight, st.cornerDeg, st.decrease, title]); // eslint-disable-line react-hooks/exhaustive-deps
  // a preset opens from its frozen text (data/presets), anything else from the generator
  const shown = useFrozenText(call, result?.text ?? '', amigurumiTexts);
  // an end gets a tip control where the generator closes it (on the axis, or a stitch or two off it)
  const tipAt = (which: 'start' | 'end') => (result ? result.tips[which] !== null : onAxis(which === 'start' ? st.points[0] : st.points[st.points.length - 1]));
  // the same counts if the true height ÷ width is 10 % lower / higher than assumed
  const bands = useMemo(() => {
    if (!result) return null;
    const lo = realiseAt(result, result.w, result.h * 0.9), hi = realiseAt(result, result.w, result.h * 1.1);
    const H = (p: { z: number }[]) => Math.max(...p.map((q) => q.z)) - Math.min(...p.map((q) => q.z));
    return { lo, hi, heights: { low: H(lo), high: H(hi) } };
  }, [result]);

  const b = profileBounds(st.points);
  const heightMm = b.zMax - b.zMin;
  const setHeight = (mm: number) => set({ points: scaleProfile({ points: st.points }, mm).points });

  const selPt = sel !== null ? st.points[sel] : undefined;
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

  const text = useDesignText(shown.text, usePageTerms('amigurumi'));
  const { actions } = useSaveOpen(text, { call, entry: shown.latest ? undefined : shown.entry });
  const startFrom = (id: string) => { set({ ...fromPreset(id), loops: undefined }); setSel(null); setStarts(false); };

  const shapePane = (
    <div className="stack">
      <Card className="ami-controls">
        <div className="ami-controls__grid">
          <div className="ui-field">
            <span className="ui-field__label"><span>Shape</span></span>
            <span className="ami-shapename">{st.custom ? 'Your own' : preset?.label}</span>
            <span className="ui-field__hint">{preset && !st.custom ? copy(preset.description) : `Drawn by hand. “${START_WORDS}” has the ready ones.`}</span>
          </div>
          <Slider label="Height" value={Math.round(heightMm)} min={15} max={300} step={1} onChange={setHeight} format={(v) => cm(v)} />
          <div className="ui-field">
            <span className="ui-field__label">Stitch</span>
            <SegmentedControl label="Stitch" value={st.stitch} onChange={(v) => set({ stitch: v })}
              options={[{ value: 'sc', label: copy('sc') }, { value: 'hdc', label: copy('hdc') }, { value: 'dc', label: copy('dc') }]} />
          </div>
          <Select label="Yarn and hook" value={st.paramsId} onChange={(e) => set({ paramsId: e.target.value })}
            hint={`${copy(st.stitch)} ${params.stitches[st.stitch].width.toFixed(1)} × ${params.stitches[st.stitch].height.toFixed(1)} mm${gauge.measured ? ' (your gauge)' : ' (estimated, not measured)'}`}>
            <option value="">App setting ({appParams.label})</option>
            {sets.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
          </Select>
        </div>
      </Card>

      <Card flush className="ami-editor-card">
        <div className="ami-editor-bar">
          <Button size="sm" icon="plus" onClick={addPoint}>Add point</Button>
          <Button size="sm" icon="trash" disabled={sel === null || st.points.length <= 2}
            onClick={() => { updatePoints(st.points.filter((_, j) => j !== sel)); setSel(null); }}>Remove</Button>
          <Button size="sm" disabled={!selPt || !st.smooth}
            onClick={() => sel !== null && updatePoints(st.points.map((p, j) => (j === sel ? { ...p, corner: !p.corner } : p)))}>
            {selPt?.corner ? 'Make smooth' : 'Make corner'}
          </Button>
          <span className="spacer" />
          <Toggle label="Snap" checked={st.snap} onChange={(v) => set({ snap: v })} />
          <Toggle label="Smooth" checked={st.smooth} onChange={(v) => set({ smooth: v, custom: true })} />
          {st.custom && <Button size="sm" variant="ghost" onClick={() => { set({ ...fromPreset(st.preset), loops: undefined }); setSel(null); }}>Reset</Button>}
        </div>
        <ProfileEditor points={st.points} smooth={st.smooth} ends={st.ends} onChange={updatePoints} result={result ?? undefined}
          snap={st.snap} selected={sel} onSelect={setSel} highlightRound={hl}
          bands={gIn.band && bands ? [bands.lo, bands.hi] : undefined} />
        {(tipAt('start') || tipAt('end')) && (
          <div className="ami-tips">
            {(['start', 'end'] as const).map((which) => {
              if (!tipAt(which)) return null;
              return (
                <div key={which} className="ami-tips__row">
                  <span className="small">{which === 'start' ? 'Tip where you start (Rnd 1)' : 'Tip where you finish'}</span>
                  <SegmentedControl<EndStyle> label={which === 'start' ? 'Start tip' : 'End tip'} value={tipStyles[which]} onChange={(v) => setTip(which, v)}
                    options={[{ value: 'pointed', label: 'Pointed', title: 'A cone tip: the outline leaves the axis at an angle' }, { value: 'rounded', label: 'Rounded', title: 'A pole: the outline meets the axis square, like a ball' }]} />
                </div>
              );
            })}
          </div>
        )}
        <div className="ami-legend small">
          <span><i className="ami-swatch ami-swatch--target" /> drawn</span>
          <span><i className="ami-swatch ami-swatch--real" /> what the counts make</span>
          {gIn.band && <span><i className="ami-swatch ami-swatch--band" /> ±10 % h/w</span>}
          <span><i className="ami-dot" style={{ background: KIND_COLOR.inc }} /> inc</span>
          <span><i className="ami-dot" style={{ background: KIND_COLOR.dec }} /> dec</span>
          <span><i className="ami-dot" style={{ background: KIND_COLOR.even }} /> even</span>
          {result?.rounds.some((r) => r.fold) && <span><i className="ami-swatch ami-swatch--fold" /> edge fold</span>}
          {result?.rounds.some((r) => r.loopUse === 'ridge' || r.loopUse === 'texture') && <span><i className="ami-swatch ami-swatch--ridge" /> loops left free / texture</span>}
          {!!result?.parts.length && <span><i className="ami-swatch ami-swatch--band" /> {result.parts.map((p) => p.name.toLowerCase()).join(', ')}</span>}
        </div>
        <p className="small muted ami-editor-help">Drag the points. Tap the curve to add a point; select one to remove it or make it a corner (arrow keys nudge it). The dashed line is the axis the profile is turned around.</p>
      </Card>

      <LoopsCard result={result} points={st.points} selected={sel} onSelect={setSel} marks={st.loops ?? []} onMarks={(m) => set({ loops: m.length ? m : undefined })}
        draft={draft} onDraft={setDraft} loopHeight={st.loopHeight ?? 1} onLoopHeight={(v) => set({ loopHeight: v === 1 ? undefined : v })}
        crisp={st.crisp} onCrisp={(v) => set({ crisp: v })} cornerDeg={st.cornerDeg ?? DEFAULT_CORNER_DEG}
        onCornerDeg={(v) => set({ cornerDeg: v === DEFAULT_CORNER_DEG ? undefined : v })} onHover={setHl} />

      <CalibrationCard inputs={gIn} onChange={(patch) => set({ gauge: { ...gIn, ...patch } })} gauge={gauge} nominal={nominalGauge}
        stitch={st.stitch} result={result} band={bands?.heights ?? null} gaugeKey={gKey} status={gStatus.status} />

      <Card>
        <div className="stack">
          <Toggle label="Stagger increases between rounds" checked={st.stagger} onChange={(v) => set({ stagger: v })} />
          <p className="small muted ami-explain">
            Increases (and decreases) are spaced evenly around each round. If every round put them in the same
            places they would stack into columns and the piece would grow corners — the hexagon look of a
            textbook ball. With staggering on, each round's increases are placed midway between the previous
            round's (as near as the stitches allow, keeping clear of the round before too). Turn it off to
            stack them deliberately, e.g. for a hexagonal or pointed look.
          </p>
          <Toggle label={`Symmetric repeats (counts in multiples of ${result ? startCountFor(params, st.stitch) : 6})`} checked={st.repeat} onChange={(v) => set({ repeat: v })} />
          {st.stitch === 'sc' && (
            <>
              <Toggle label="Write decreases as invisible decreases (invdec)" checked={st.decrease === 'invdec'} onChange={(v) => set({ decrease: v ? 'invdec' : undefined })} />
              <p className="small muted ami-explain">
                An invisible decrease is worked through the front loops of the next two stitches only; it hides the
                decrease on the outside. Same stitch counts. Rounds worked in one loop keep the plain decrease.
              </p>
            </>
          )}
        </div>
      </Card>
    </div>
  );

  const compiled = useCompiled(result?.text ?? '', 400);

  const patternPane = result ? (
    <div className="stack">
      <Card>
        <div className="ami-preview">
          <LathePreview result={result} />
          <dl className="ami-stats">
            <div><dt>Rounds</dt><dd>{result.rounds.length}</dd></div>
            <div><dt>Stitches</dt><dd>{result.totalStitches}</dd></div>
            <div><dt>Height</dt><dd>{cm(result.dims.heightMm)} <span className="muted">/ {cm(result.targetDims.heightMm)} drawn</span></dd></div>
            <div><dt>Widest</dt><dd>{cm(result.dims.diameterMm)} <span className="muted">/ {cm(result.targetDims.diameterMm)} drawn</span></dd></div>
            <div><dt>Start</dt><dd>{result.start.kind === 'ring' ? `magic ring, ${result.start.count}` : `chain ring of ${result.start.count}`}</dd></div>
          </dl>
        </div>
        <CountStrip result={result} onHover={setHl} />
      </Card>

      <ScheduleCard result={result} onHover={setHl} onPick={pickRounds} />


      <Card className="ami-yarn">
        {compiled.pattern && !compiled.pending
          ? <YarnPanel pattern={compiled.pattern} params={params} compact />
          : <YarnPanel counts={{ [st.stitch]: result.totalStitches, ...(result.start.kind === 'chain' ? { ch: result.start.count, 'sl st': 1 } : {}) }} params={params} compact />}
      </Card>

      {result.warnings.length > 0 && (
        <Card className="ami-warnings">
          <ul>
            {result.warnings.map((w, i) => (
              <li key={i}><Badge tone={w.severity === 'warning' ? 'warning' : 'info'}>{w.severity === 'warning' ? 'Check' : 'Note'}</Badge> <span>{w.message}</span></li>
            ))}
          </ul>
        </Card>
      )}

      {st.preset === 'sphere' && !st.custom && <SphereNote result={result} />}

      <Card>
        <h2 className="ui-card__title">Pattern</h2>
        <PatternOutput text={shown.text} maxHeight={360} source={{ call, entry: shown.latest ? undefined : shown.entry }} />
        <FrozenNote chosen={shown} />
      </Card>

      <Card>
        <div className="row">
          <h2 className="ui-card__title" style={{ margin: 0 }}>Physics preview</h2>
          <span className="spacer" />
          <Toggle label="Simulate" checked={simOn} onChange={setSimOn} />
        </div>
        <p className="small muted">
          The spring simulation of the compiled pattern. <strong>Free is without stuffing</strong>: a closed piece relaxes like an empty bag
          (often a flattened dome or bell), not into the drawn profile. <strong>Stuffed</strong> fills it and estimates the shape of the
          toy: how much your fabric stretches has not been measured. It has no gravity or self-collision, and can be slow on large pieces.
          {!!result.parts.length && <> <strong>The {result.parts.map((p) => p.name.toLowerCase()).join(' and ')} is shown as a separate piece, not attached to the body</strong>: the pattern says it is worked into the body's free loops, but this 3D view does not join it there yet. Back- and front-loop rounds are not modelled as folds there either.</>}
        </p>
        {simOn && (compiled.pattern
          ? <Suspense fallback={<p className="small muted">Loading the 3D view…</p>}>
              <div className="ami-sim"><SimView pattern={compiled.pattern} params={params} controls /></div>
            </Suspense>
          : <p className="small muted">Compiling…</p>)}
      </Card>

      <RoundTable result={result} onHover={setHl} />
    </div>
  ) : <Card><p>This profile cannot be turned into rounds. Try moving the points.</p></Card>;

  return (
    <>
      {head({ start: { onClick: () => setStarts(true) }, history: { undo, redo }, actions })}
      <div className="ami-body" role="tabpanel">
        <SplitPane label="Shape view" columns="minmax(0, 1.05fr) minmax(0, 1fr)"
          panes={[{ id: 'shape', label: 'Profile', content: shapePane }, { id: 'pattern', label: `Pattern${result ? ` (${result.rounds.length} rnds)` : ''}`, content: patternPane }]} />
      </div>
      <Dialog open={starts} onClose={() => setStarts(false)} title={START_WORDS} sheet>
        <ul className="ami-starts">
          {PRESETS.map((p) => (
            <li key={p.id}><button type="button" className="ami-start" aria-pressed={!st.custom && st.preset === p.id} onClick={() => startFrom(p.id)}>
              <Outline profile={p.profile} />
              <span><b>{p.label}</b><span className="small muted">{copy(p.description)}</span></span>
            </button></li>
          ))}
        </ul>
      </Dialog>
    </>
  );
}

/** The outline of a shape, both halves, as it stands. */
function Outline({ profile }: { profile: Profile }) {
  const { d, box } = useMemo(() => {
    const pts = sampleProfile(profile, 12).pts, all = [...pts.map((p) => [p.r, -p.z]), ...[...pts].reverse().map((p) => [-p.r, -p.z])];
    const xs = all.map((p) => p[0]), ys = all.map((p) => p[1]), w = Math.max(...xs) - Math.min(...xs), h = Math.max(...ys) - Math.min(...ys), side = Math.max(w, h) * 1.12;
    return { d: `M${all.map((p) => `${p[0].toFixed(1)} ${p[1].toFixed(1)}`).join('L')}Z`, box: `${-side / 2} ${Math.min(...ys) - (side - h) / 2} ${side} ${side}` };
  }, [profile]);
  return <svg className="ami-start__pic" viewBox={box} aria-hidden="true"><path d={d} fill="var(--accent-soft)" stroke="var(--accent)" strokeWidth="2" vectorEffect="non-scaling-stroke" /></svg>;
}

function CountStrip({ result, onHover }: { result: RevolveResult; onHover: (n: number | null) => void }) {
  const max = Math.max(...result.rounds.map((r) => r.count));
  return (
    <div className="ami-strip" role="img" aria-label={`Stitches per round: ${result.rounds.map((r) => r.count).join(', ')}`}>
      {result.rounds.map((r) => (
        <div key={r.n} className="ami-strip__col" onPointerEnter={() => onHover(r.n)} onPointerLeave={() => onHover(null)} title={`Rnd ${r.n}: ${r.count} sts${r.n > 1 ? ` (${r.change > 0 ? '+' : ''}${r.change})` : ''}`}>
          <div className="ami-strip__bar" style={{ height: `${(100 * r.count) / max}%`, background: KIND_COLOR[r.kind] }} data-blo={r.blo || undefined} />
        </div>
      ))}
      <div className="ami-strip__axis small muted"><span>Rnd 1</span><span>max {max}</span><span>Rnd {result.rounds.length}</span></div>
    </div>
  );
}

function RoundTable({ result, onHover }: { result: RevolveResult; onHover: (n: number | null) => void }) {
  const words = usePageWords('amigurumi');
  return (
    <Card flush>
      <details className="ami-table">
        <summary>Round by round: target vs. realised</summary>
        <div className="ami-table__scroll">
          <table>
            <thead><tr><th>Rnd</th><th>Sts</th><th>±</th><th title="2πr/w before rounding">Target</th><th title="Distance of the realised shape from the drawing">Off</th><th>Instructions</th></tr></thead>
            <tbody>
              {result.rounds.map((r) => (
                <tr key={r.n} onPointerEnter={() => onHover(r.n)} onPointerLeave={() => onHover(null)}>
                  <td>{r.n}</td>
                  <td><b>{r.count}</b></td>
                  <td style={{ color: KIND_COLOR[r.kind] }}>{r.n === 1 ? '—' : r.change > 0 ? `+${r.change}` : r.change}</td>
                  <td>{r.exact.toFixed(1)}{r.clamped ? ' ⚠' : ''}</td>
                  <td>{(r.distance).toFixed(1)} mm</td>
                  <td className="mono">{words(r.text)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </Card>
  );
}

const TEXTBOOK = [6, 12, 18, 24, 30, 30, 30, 30, 30, 30, 24, 18, 12, 6];

export function SphereNote({ result }: { result: RevolveResult }) {
  const copy = useCopy();
  const counts = result.rounds.map((r) => r.count);
  const max = Math.max(...counts);
  const words = (secs: ReturnType<typeof classifyRounds>) => secs.slice(1).map((s) => `${s.title} (Rnds ${s.from}–${s.to})`).join(' → ');
  const tb = classifyRounds(TEXTBOOK.map((c, i) => ({ n: i + 1, count: c, change: i ? c - TEXTBOOK[i - 1] : c })), 6);
  // the comparison is "same size" only when this sphere's equator really is the textbook's 30 sts
  const same = max === 30 && result.stitch === 'sc';
  return (
    <Card className="ami-note">
      <h2 className="ui-card__title">Compared with the textbook ball</h2>
      <p className="small">
        Textbook ball (the {copy('Sc')} sphere example): <span className="mono">6, 12, 18, 24, 30 ×6, 24, 18, 12, 6</span> — 14 rounds of {copy('sc')}, 300 sts, 30 at the equator.<br />
        This sphere: <span className="mono">{counts.join(', ')}</span> — {counts.length} rounds of {copy(result.stitch)}, {result.totalStitches} sts, {max} at the equator.
      </p>
      <p className="small">
        In shape words — textbook: {words(tb)}. This sphere: {words(result.sections)}.
      </p>
      <p className="small muted">
        The textbook ball grows at the flat-disc rate (+6 a round) to its equator, works even, and closes the same way:
        a flat disc, a short tube and a flat disc that stuffing pushes round. A true sphere widens like a sine —
        fast at the poles, slowing towards the equator — so its counts creep up to the equator instead.{' '}
        {same
          ? 'This one reaches the same 30: same size, about the same stitches; the true one needs less stuffing pressure to look round.'
          : `This one reaches ${max} ${copy(result.stitch)}, not 30 ${copy('sc')}, so it is a different size${result.stitch === 'sc' ? '' : ' and stitch'} from the textbook ball; compare the shape words, not the numbers.`}
        {' '}Turn on symmetric repeats and turn off staggering to get counts in{' '}{result.stitch === 'sc' ? 'sixes' : 'multiples of the start count'} and textbook-style rounds.
      </p>
    </Card>
  );
}
