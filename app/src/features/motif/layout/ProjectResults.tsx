// What the checked project gives (core/motif/layout compiled.ts): whether every join fits (or what does not, each tappable to its motifs),
// stitches and yarn counted from the real stitches, the pattern to read (each motif, how many of each, how they join, seams, border, and the
// whole of it as it is written for the app), the chart and 3D of it put together (or of a part, and it says so), save and open elsewhere.
import { lazy, Suspense, useMemo, useState, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import { patternHref } from '@/app';
import { PatternPanel, readText, type ReadText } from '@/app/PatternToRead';
import { usePageTerms, usePageWords } from '@/app/pageTerms';
import { compressSteps } from '@/core/motif/layout/compressSteps';
import { saveDesignText } from '@/features/designer/DoilyDesigner';
import { words as shortWords } from '../design/Results';
import { toastWhenSaved } from '@/app/savedToast';
import { checkBadge, numberRanges, type LayoutPlan } from '@/core/motif/layout';
import type { ParamSet } from '@/core/params';
import { formatLength, resolveYarn, yarnAmount, type YarnEstimate } from '@/core/yarn';
import { ChartView } from '@/features/chart/ChartView';
import { YarnPanel } from '@/features/yarn/YarnPanel';
import { Badge, Button, Icon, SegmentedControl, toast } from '@/ui';
import { MotifGlyph } from './MotifGlyph';
import type { CheckState, WireCheck } from './projectCheck';
import { borderNotes, fmt, joinNotes, piecesOf, plainly, sizeOf } from './words';

const SimView = lazy(() => import('@/features/sim/SimView').then((m) => ({ default: m.SimView })));

/** Over this many nodes the stitch-by-stitch counter (it compiles on this device) is not offered. */
const COUNTER_MAX = 20000;
/** What the 3D view takes (core/sim PROJECT_MAX_NODES; not imported, or the solver would come along with the page). */
export const SIM_MAX = 4000;

export const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'motif-project';

export function download(name: string, text: string) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text], { type: 'text/plain' }));
  a.download = name;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
}

/** Save the text of the whole layout to My patterns (once per text), and open it elsewhere. The counter reckons it on this device: a large layout is counted one motif at a time. */
export function useSaveProject(check: WireCheck | undefined, text: string, /** the text of its main motif, in the terms of the page */ motif?: () => string) {
  const navigate = useNavigate(), ensure = () => saveDesignText(text), ok = !!check && check.status === 'ok';
  const tooBig = !check?.totals || check.scaled || check.totals.nodes > COUNTER_MAX;
  return {
    tooBig,
    save: () => { if (!ok) return; const id = ensure(); void toastWhenSaved(id, 'Saved to My patterns', { action: { label: 'Open', onClick: () => navigate(patternHref('editor', id)) } }); },
    open: (where: string) => {
      if (!ok) return;
      navigate(patternHref(where, where === 'counter' && tooBig && motif ? saveDesignText(motif()) : ensure()));
    },
  };
}

/** The verified badge and the list of what is wrong (tappable to the motifs). */
export function CheckBanner({ state, plan, onSlots }: { state: CheckState; plan: LayoutPlan; onSlots?: (slots: number[]) => void }) {
  const c = state.check;
  if (!c) return <p className="ds-small ml-check" role="status">{state.error ? `The joins could not be checked: ${state.error}` : 'Checking the joins…'}{!state.error && <span className="ml-check__bar" aria-hidden="true" />}</p>;
  const b = checkBadge(c as never);
  const words = c.emit.fallbacks;
  const name = (s?: number) => (s === undefined ? '' : c.emit.names[s] ?? `place ${s}`);
  return (
    <div className="ml-check" data-stale={state.pending || undefined}>
      <div className="ml-check__head">
        <Badge tone={b.tone === 'ok' ? 'ok' : b.tone === 'error' ? 'error' : 'warning'}><Icon name={b.tone === 'ok' ? 'check' : 'alert'} size={14} /> {b.tone === 'ok' ? 'Checked' : b.tone === 'error' ? 'Does not fit' : 'Partly checked'}</Badge>
        <span className="ml-check__text">{plainly(b.text)}</span>
        {state.pending && <span className="small muted">updating…</span>}
      </div>
      {c.mismatches.length > 0 && (
        <ul className="ml-check__list">
          {c.mismatches.slice(0, 3).map((m, i) => (
            <li key={i}>
              <button type="button" className="ml-check__err" onClick={() => onSlots?.([m.a, m.b].filter((x): x is number => x !== undefined))}>
                <Icon name="alert" size={14} /> <b>{[name(m.a), name(m.b)].filter(Boolean).join(' + ')}</b> <span>{plainly(m.message.replace(/^[^:]*: /, ''))}</span>
              </button>
            </li>
          ))}
          {c.mismatches.length > 3 && <li className="small muted">… and {c.mismatches.length - 3} more like these.</li>}
        </ul>
      )}
      {c.status === 'error' && <ul className="ml-check__list">{c.errors.slice(0, 4).map((d, i) => <li key={i} className="small">{d.piece ? <b>{d.piece}: </b> : null}{d.message}</li>)}</ul>}
      {words.length > 0 && (
        <ul className="ml-check__list ml-check__words">
          {words.map((f, i) => (
            <li key={i}>
              <button type="button" className="ml-check__err is-words" onClick={() => onSlots?.(f.slots)}>
                <Badge tone="outline">not checked</Badge> <b>{plainly(f.what)}</b> <span>{plainly(f.why)}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** A YarnEstimate (for YarnPanel) from the compiled totals; words-only joins added as the old estimate. */
export function yarnOfCheck(c: WireCheck, plan: LayoutPlan, params: ParamSet): YarnEstimate | undefined {
  const t = c.totals;
  if (!t) return undefined;
  const ry = resolveYarn(params);
  const copies = Math.max(1, plan.spec.copies || 1);
  const byColor: Record<string, number> = {};
  for (const [k, m] of Object.entries(t.byColor)) byColor[k === 'main' ? plan.spec.join.color : k] = (byColor[k === 'main' ? plan.spec.join.color : k] ?? 0) + m * copies;
  // joins left in words: the planner's estimate, pro rata
  const words = c.emit.joins.filter((j) => j.kind === 'words').length;
  const all = c.emit.joins.length || 1;
  const wordsM = words ? (plan.totals.meters.joins * words) / all : 0;
  if (wordsM) byColor[plan.spec.join.color] = (byColor[plan.spec.join.color] ?? 0) + wordsM;
  const borderWords = !c.border.compiled && plan.border.enabled ? plan.totals.meters.border : 0;
  if (borderWords) for (const [k, m] of Object.entries(plan.border.byColor)) byColor[k] = (byColor[k] ?? 0) + m * copies;
  const net = t.meters.total * copies + wordsM + borderWords;
  return {
    total: yarnAmount(net * (1 + ry.allowance), ry), net: yarnAmount(net, ry), perRound: [],
    byStitch: Object.fromEntries(Object.entries({ motifs: t.meters.motifs * copies, seams: t.meters.seams * copies, border: t.meters.border * copies + borderWords, 'joins in words': wordsM }).filter(([, m]) => m > 0)),
    byColor: Object.fromEntries(Object.entries(byColor).map(([k, m]) => [k, yarnAmount(m, ry)])),
    notes: [
      `From the compiled project: every stitch of the ${t.pieces} motifs, ${t.seams ? `${t.seams} seams` : 'the join stitches'}${c.border.compiled ? ' and the border' : ''}${c.scaled ? ' (scaled exactly from a representative patch)' : ''}, through each motif's colourway.`,
      wordsM ? `Joins in words (not compiled): ${formatLength(wordsM)} estimated as before.` : '',
      borderWords ? `Border in words (not compiled): ${formatLength(borderWords)} estimated as before.` : '',
      ry.status === 'nominal' ? 'Estimated, not measured. Weigh a swatch to measure it.' : 'Calibrated with your swatch.',
      `Allowance of ${Math.round(ry.allowance * 100)} % on top.`,
    ].filter(Boolean),
    status: ry.status, yarn: ry, stitches: t.nodes * copies,
  };
}

export function CheckedNumbers({ state, plan, params }: { state: CheckState; plan: LayoutPlan; params: ParamSet }) {
  const c = state.check;
  const est = useMemo(() => (c ? yarnOfCheck(c, plan, params) : undefined), [c, plan, params]);
  const labels = useMemo(() => Object.fromEntries(Object.values(plan.colors).map((x) => [x.key, { label: x.name, css: x.hex }])), [plan.colors]);
  if (!c?.totals || !est) return null;
  const t = c.totals;
  const copies = Math.max(1, plan.spec.copies || 1);
  return (
    <>
      <YarnPanel estimate={est} params={params} title="For each colour" colorLabels={labels} />
      <section className="ml-stack" aria-label="Where it goes">
        <h3 className="ds-h2">Where it goes</h3>
        <ul className="ml-defs">
          {Object.entries(t.byDef).map(([d, v]) => <li key={d}><b>{v.count * copies} ×</b> {plainly(d)} <span className="muted">{formatLength(v.meters * copies)}</span></li>)}
          {t.meters.seams > 0 && <li><b>{t.seams * copies}</b> seams <span className="muted">{formatLength(t.meters.seams * copies)}</span></li>}
          {t.meters.border > 0 && <li>Border, {c.border.lines.length} round{c.border.lines.length === 1 ? '' : 's'} <span className="muted">{formatLength(t.meters.border * copies)}</span></li>}
        </ul>
        <p className="ds-small">Counted from the real stitches{c.scaled ? ' of a part, and reckoned up to the whole' : ''}: {(t.nodes * copies).toLocaleString('en')} stitches and chains ({(t.stitches * copies).toLocaleString('en')} without chains and slip stitches), {(t.joinStitches * copies).toLocaleString('en')} of them in {t.joins} joins{t.seams ? `, ${t.seams} seams` : ''}.</p>
      </section>
    </>
  );
}

/* ---- the pattern ---- */
/** The motifs of the written pattern: one part for each, with how many there are of it, and their rounds as they are read. */
export function readMotifs(text: string): ReadText {
  const makes = [...text.matchAll(/^make [^:\n]+: (.+)$/gm)].map((m) => m[1]), r = readText(text.split(/\n(?=make |assembly:|border\b|seam\b|# Seam)/)[0]);
  // (each letter stands for another colour in each colourway, so it is only named, not shown)
  return { ...r, parts: r.parts.map((p) => ({ ...p, make: Math.max(1, makes.filter((m) => p.name !== undefined && new RegExp(`^${p.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}[.,]`).test(m)).length), steps: p.steps.filter((s) => !(s.kind === 'line' && /^shape(-from)?:/.test(s.text))).map((s) => (s.thread ? { ...s, label: `${s.label} (${s.thread})`, thread: undefined } : s)) })) };
}

/** How many of each, in which colours. */
export function HowMany({ plan }: { plan: LayoutPlan }) {
  return (
    <section aria-label="How many of each"><h3>How many of each</h3>
      <ul className="ml-many">{plan.totals.rows.map((r) => { const d = plan.designs[r.design], keys = [...new Set(d?.bands.map((b) => b.colorKey) ?? [])].sort(); return (
        <li key={r.id}>{d && <MotifGlyph design={d} colors={r.colors} size={44} />}<div><p><b>{r.count} ×</b> {plainly(r.designTitle)}{r.partLabel ? <>, <i>{r.partLabel.toLowerCase()}</i></> : ''}</p>
          <p className="ml-letters">{keys.map((k) => { const c = r.colors[k] ?? d?.colors.find((x) => x.key === k); return <span key={k}><i style={{ background: c?.hex }} aria-hidden="true" />{keys.length > 1 && <b>{k}</b>} {c?.name ?? k}</span>; })}</p></div></li>); })}</ul>
      {plan.spec.copies > 1 && <p className="ptr-note">For {plan.spec.copies} pieces alike.</p>}
      <p className="ptr-note">The letter after the number of a round is its colour in this list. It stays until the next letter.</p>
    </section>
  );
}

/** How they are joined, step by step, and the border: from the checked project where there is one, in words where not. */
export function MakingUp({ plan, check, onNumbers }: { plan: LayoutPlan; check?: WireCheck; /** shows the numbers on the picture */ onNumbers?: () => void }) {
  const words = usePageWords('motifs'), say = (t: string) => plainly(words(t)), [all, setAll] = useState(false), j = plan.joining, ok = check?.status === 'ok' ? check : undefined;
  const steps = j.assembly.steps, short = compressSteps(j.assembly.summary ?? steps), shorter = short.length < steps.length, notes = joinNotes(plan), border = ok ? ok.border : undefined;
  return (<>
    <section aria-label="Joining them"><h3>Joining them: {words(j.method.name).replace(' (JAYG)', '').toLowerCase()}</h3>
      {j.perSeam.map((s) => <p key={s.label} className="ptr-rnd"><b>{plainly(s.label)}</b> <span className="muted">({s.count} times)</span> {say(s.text)}</p>)}
      <h4>{j.assembly.kind === 'jayg' ? 'In this order' : j.assembly.kind === 'spiral' ? 'In this order: outward in a spiral' : j.assembly.kind === 'strips' ? 'In this order: strips first' : j.assembly.kind === 'rows-then-columns' ? 'In this order: rows first, then the long seams' : 'In this order'}</h4>
      <ol className="ml-steps">{(all ? steps : short).map((s, i) => <li key={i}>{plainly(s)}</li>)}</ol>
      {(shorter || onNumbers) && <div className="ml-btns">
        {shorter && <Button size="sm" variant="ghost" onClick={() => setAll(!all)}>{all ? 'The short way' : `Every step (${steps.length})`}</Button>}
        {onNumbers && <Button size="sm" variant="ghost" icon="grid" onClick={onNumbers}>Show the numbers on the picture</Button>}
      </div>}
      {ok ? ok.guide.some((g) => g.text) && <><h4>The last round where it joins</h4>
        <p className="ptr-note">“Work it as written” means the last round above.</p>
        {ok.guide.map((g, i) => <p key={i} className="ptr-rnd"><b>{plainly(g.label)}.</b> <span className="muted">{g.names}.</span>{g.text && <> As worked by {g.example}: {words(g.text)}</>}</p>)}</>
        : j.jaygRounds.length > 0 && <><h4>The last round where it joins</h4>{j.jaygRounds.map((r) => <p key={r.design + r.sides} className="ptr-rnd"><b>{plainly(r.title)}, {r.sides} joined side{r.sides > 1 ? 's' : ''}:</b> {words(r.text)}</p>)}</>}
      {notes.map((n, i) => <p key={i} className="ptr-note">{words(n)}</p>)}
      {ok && ok.emit.fallbacks.map((f, i) => <p key={i} className="ptr-note"><b>In words, not checked:</b> {plainly(f.what)}. {plainly(f.why).replace(/\.$/, '')}.</p>)}
    </section>
    {plan.border.enabled && <section aria-label="Border"><h3>Border</h3>
      {border?.compiled ? <>
        {border.lines.map((t, i) => <Line key={i} text={words(t)} />)}
        {border.words.map((t, i) => <p key={`w${i}`} className="ptr-line">{say(t)}</p>)}
        {border.fit && <BorderFitList fit={border.fit} />}
      </> : <>
        {(border?.words.length ? border.words : plan.border.text).map((t, i) => <Line key={i} text={say(t)} />)}
        <p className="ptr-note">In words, not checked{border?.why ? `: ${plainly(border.why)}` : ''}. The numbers of stitches are estimates.</p>
        {plan.border.corners.length > 0 && <p className="ptr-note">At the corners a round grows by {plan.border.corners.map((g) => `${g.perRound.join(', then ')} stitches at each of the ${g.count} ${g.turn > 0 ? 'outer' : 'inner'} ones (${Math.abs(g.turn)}°)`).join('; ')}, so that it lies flat.</p>}
      </>}
      {borderNotes(plan).map((n, i) => <p key={`n${i}`} className="ptr-note">{say(n)}</p>)}
    </section>}
  </>);
}
/** "Rnd 1 (dc, colour F): …" with its number in bold. */
const Line = ({ text }: { text: string }) => { const m = /^(Rnd \d+[^:]*): ([\s\S]*)$/.exec(text); return m ? <p className="ptr-rnd"><b>{m[1]}</b> {m[2]}</p> : <p className="ptr-line">{text}</p>; };

/** The Pattern tab of a layout. */
export function Written({ state, plan, text, ready, yarn, onLatest, onFix, onNumbers }: { state: CheckState; plan: LayoutPlan; /** in the terms of the page */ text: string; ready: boolean; yarn: string; /** set when the latest planner writes this project differently from the kept text */ onLatest?: () => void; /** to the motifs whose sides differ */ onFix: () => void; onNumbers?: () => void }) {
  const c = state.check, ok = c?.status === 'ok', terms = usePageTerms('motifs'), read = useMemo(() => readMotifs(ok ? text : ''), [ok, text]);
  const copy = () => { navigator.clipboard.writeText(text).then(() => toast('Pattern copied'), () => toast('It could not be copied', { tone: 'error' })); };
  const seams = c?.emit.joins.filter((x) => x.kind === 'seam') ?? [], lines = text.split('\n');
  const checked = !c || !ok ? '' : c.emit.fallbacks.length ? 'Checked, but for what is in words' : 'Checked: every join fits';
  const finishing: ReactNode = <><HowMany plan={plan} /><MakingUp plan={plan} check={c} onNumbers={onNumbers} /></>;
  return (
    <PatternPanel text={ok ? text : ''} read={read} words={shortWords(terms)} finishing={finishing} ready={ready} checked={checked} terms={terms} termsPage="motifs" onCopy={copy}
      draft={ok || !c ? { badge: 'Working it out…', note: state.error ? `The joins could not be checked: ${state.error}` : 'This is not yet the pattern of your settings: the joins are being checked.' } : { badge: 'The sides do not fit', note: 'There is no pattern for the whole until the sides that meet have as many stitches. What is below says what there is to make, and how.' }}
      needs={{ now: `${piecesOf(plan)}, ${yarn}`, body: (
        <dl className="ds-facts">
          <dt>Size</dt><dd><strong>{sizeOf(plan)}</strong>{plan.size.borderMm ? `, with ${fmt(plan.size.borderMm, plan.spec.units, 1)} of border` : ''}, joined and blocked. Estimated, not measured.</dd>
          <dt>Yarn</dt><dd>{yarn}, without spare yarn. How much of each colour is under “Yarn”.</dd>
          <dt>Work</dt><dd>{piecesOf(plan)}, {plan.joining.method.kind === 'none' ? 'not joined' : `${plan.joining.seams} seams`}{plan.border.enabled ? `, ${plan.border.rounds.length} round${plan.border.rounds.length === 1 ? '' : 's'} of border` : ''}. How long it takes is under “Make”.</dd>
        </dl>) }}
      safety={<>
        {c && !ok && c.status !== 'empty' && <Button size="sm" variant="primary" className="mo-left" onClick={onFix}>Show what does not fit</Button>}
        {ok && onLatest && <p className="ml-warn" role="status"><span><Icon name="info" size={14} /> This is the pattern as this layout was first written. The app writes it a little differently now.</span> <Button size="sm" onClick={onLatest}>Use the new one</Button></p>}
      </>}>
      {ok && <details className="ptr-fold"><summary><b>As the app writes it</b> <span>{lines.length} lines</span></summary><div className="ptr-fold__body ml-stack">
        <p className="ds-small">With every motif by its number, {seams.length ? `all ${seams.length} seams, ` : ''}what joins where, and its place. This is what “Copy” takes and what the counter reads.</p>
        <Button size="sm" icon="download" className="mo-left" onClick={() => download(`${slug(plan.spec.name)}.cro`, text)}>Download it (.cro)</Button>
        <pre className="ml-code ml-code--full" tabIndex={0} aria-label="The whole pattern as it is written">{text}</pre>
      </div></details>}
    </PatternPanel>
  );
}

function BorderFitList({ fit }: { fit: NonNullable<WireCheck['border']['fit']> }) {
  const bad = fit.runs.filter((r) => r.class !== 'ok');
  const corners = fit.corners.filter((x) => Math.abs(x.stitches - x.need) > 1 && x.kind === 'corner');
  if (!bad.length && !corners.length) return <p className="ptr-note"><Icon name="check" size={14} /> The first round of the border lies flat along {fit.runs.length} straight sides and round {fit.corners.length} corners.</p>;
  return <ul className="small ml-warn">{[...bad.map((r) => r.message), ...corners.map((x) => x.message)].slice(0, 5).map((m, i) => <li key={i}><Icon name="alert" size={14} /> {m}</li>)}</ul>;
}

/* ---- the chart ---- */
/** The stitches of the project put together (or of a part of a large one), as a chart and in 3D. */
export function ProjectViews({ state, params, plan }: { state: CheckState; params: ParamSet; plan: LayoutPlan }) {
  const [view, setView] = useState<'chart' | 'sim'>('chart'), c = state.check;
  if (!c?.view) return <p className="ds-small" role="status">{state.pending ? 'Checking the joins…' : 'There is a chart as soon as the sides fit.'}</p>;
  const nums = (c.viewSlots ?? []).map((s) => Number(/\d+/.exec(c.emit.names[s] ?? '')?.[0] ?? 0)).filter(Boolean);
  return (
    <section className="ml-stack" aria-label="Stitch by stitch">
      <h3 className="ds-h2">Stitch by stitch</h3>
      <p className="ds-small">{c.viewPatch ? `The whole is too large to draw. This is a part of it: motifs ${numberRanges(nums)} (${nums.length} of ${c.emit.order.length})${c.view.graph.pieces?.some((p) => p.role === 'border') ? ', with the corner of the border' : ''}` : 'All of it'}, {c.view.graph.nodes.length.toLocaleString('en')} stitches with those that join{c.border.compiled ? ' and the border' : ''}.</p>
      <SegmentedControl<'chart' | 'sim'> label="Show" className="mo-left" value={view} onChange={setView} options={[{ value: 'chart', label: 'Chart' }, { value: 'sim', label: '3D' }]} />
      {view === 'chart' ? <div className="ml-chartbox"><ChartView pattern={c.view} params={params} showFlatness={false} /></div>
        : c.view.graph.nodes.length > SIM_MAX ? <p className="ds-small">It has too many stitches for the 3D view, which goes up to {SIM_MAX.toLocaleString('en')}. Fewer motifs, across or down, can be seen there.</p>
          : <div className="ml-simbox"><Suspense fallback={<p className="ds-small">Loading the 3D view…</p>}><SimView pattern={c.view} params={params} blocked controls /></Suspense></div>}
      {plan.spec.join.method === 'jayg' && <p className="ds-small">The slip stitches that join as you go are worked into the finished motifs.</p>}
    </section>
  );
}

/** Join fit per joined pair (slots "a|b") for the preview: fit / ease / pucker; words-only joins dashed. */
export function fitMap(c?: WireCheck): Map<string, 'fit' | 'ease' | 'pucker' | 'words' | 'error'> | undefined {
  if (!c) return undefined;
  const m = new Map<string, 'fit' | 'ease' | 'pucker' | 'words' | 'error'>();
  const k = (a: number, b: number) => `${Math.min(a, b)}|${Math.max(a, b)}`;
  for (const j of c.emit.joins) m.set(k(j.a, j.b), j.kind === 'words' ? 'words' : 'fit');
  for (const f of c.joinFit) m.set(k(f.a, f.b), f.verdict);
  for (const x of c.mismatches) if (x.a !== undefined && x.b !== undefined) m.set(k(x.a, x.b), 'error');
  return m;
}
/** Only what is wrong or not sure: what is shown on the picture without being asked for. */
export const troubleOf = (m?: ReturnType<typeof fitMap>): ReturnType<typeof fitMap> => { const t = new Map([...(m ?? [])].filter(([, v]) => v === 'pucker' || v === 'error')); return t.size ? t : undefined; };
