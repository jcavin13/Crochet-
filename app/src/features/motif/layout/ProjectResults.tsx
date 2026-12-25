// The planner's results built on the compiled project (core/motif/layout compiled.ts): the
// verified badge (joins checked, or the errors — each tappable to its motifs), stitches and yarn
// per colour / definition / seams / border from the compiled graph, the real pattern (definitions,
// how each motif joins, seams, border, the full notation) with copy / download / print, the chart
// and 3D of the assembled project (or a patch, labelled), save and open in the other tools.
import { lazy, Suspense, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { patternHref } from '@/app';
import { TermsSwitch, useDesignText, usePageTerms, usePageWords } from '@/app/pageTerms';
import { TermsNote } from '@/app/TermsNote';
import { useLibrary } from '@/store';
import { toastWhenSaved } from '@/app/savedToast';
import { checkBadge, numberRanges, type LayoutPlan } from '@/core/motif/layout';
import type { ParamSet } from '@/core/params';
import { formatLength, resolveYarn, yarnAmount, type YarnEstimate } from '@/core/yarn';
import { ChartView } from '@/features/chart/ChartView';
import { YarnPanel } from '@/features/yarn/YarnPanel';
import { Badge, Button, Card, Icon, Menu, SegmentedControl, Toggle, toast } from '@/ui';
import type { CheckState, WireCheck } from './projectCheck';

const SimView = lazy(() => import('@/features/sim/SimView').then((m) => ({ default: m.SimView })));

/** Over this many nodes the stitch-by-stitch counter (it compiles on this device) is not offered. */
const COUNTER_MAX = 20000;

const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'motif-project';

function download(name: string, text: string) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text], { type: 'text/plain' }));
  a.download = name;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
}

/** Save the project text to My patterns (once per text) and return its id. */
function useSaveProject(check: WireCheck | undefined, text: string) {
  const navigate = useNavigate();
  const ensure = () => {
    const lib = useLibrary.getState();
    const existing = Object.values(lib.records).find((r) => r.origin === 'designer' && r.text === text);
    return existing ? existing.id : lib.create({ text, origin: 'designer' }).id;
  };
  const ok = !!check && check.status === 'ok';
  const tooBig = !check?.totals || check.scaled || check.totals.nodes > COUNTER_MAX;
  return {
    ok, tooBig,
    save: () => { if (!ok) return; const id = ensure(); void toastWhenSaved(id, 'Saved to My patterns', { action: { label: 'Open', onClick: () => navigate(patternHref('editor', id)) } }); },
    open: (where: 'editor' | 'chart' | 'sim' | 'counter') => {
      if (!ok) return;
      if (where === 'counter' && tooBig) { toast('This project is too big for the stitch-by-stitch counter (it compiles the whole project on this device) — open the Editor, or count one motif.', { ms: 6000 }); return; }
      navigate(patternHref(where, ensure()));
    },
  };
}

/** The verified badge and the list of what is wrong (tappable to the motifs). */
export function CheckBanner({ state, plan, onSlots }: { state: CheckState; plan: LayoutPlan; onSlots?: (slots: number[]) => void }) {
  const c = state.check;
  if (!c) return <p className="small muted ml-check" role="status">{state.error ? `Could not check the joins: ${state.error}` : 'Checking the joins…'}<span className="ml-check__bar" aria-hidden="true" /></p>;
  const b = checkBadge(c as never);
  const words = c.emit.fallbacks;
  const name = (s?: number) => (s === undefined ? '' : c.emit.names[s] ?? `slot ${s}`);
  return (
    <div className="ml-check" data-stale={state.pending || undefined}>
      <div className="ml-check__head">
        <Badge tone={b.tone === 'ok' ? 'ok' : b.tone === 'error' ? 'error' : 'warning'}><Icon name={b.tone === 'ok' ? 'check' : 'alert'} size={14} /> {b.tone === 'ok' ? 'Verified' : b.tone === 'error' ? 'Does not compile' : 'Partly checked'}</Badge>
        <span className="ml-check__text">{b.text}</span>
        {state.pending && <span className="small muted">updating…</span>}
      </div>
      {c.mismatches.length > 0 && (
        <ul className="ml-check__list">
          {c.mismatches.slice(0, 3).map((m, i) => (
            <li key={i}>
              <button type="button" className="ml-check__err" onClick={() => onSlots?.([m.a, m.b].filter((x): x is number => x !== undefined))}>
                <Icon name="alert" size={14} /> <b>{[name(m.a), name(m.b)].filter(Boolean).join(' + ')}</b> <span>{m.message.replace(/^[^:]*: /, '')}</span>
              </button>
            </li>
          ))}
          {c.mismatches.length > 3 && <li className="small muted">… and {c.mismatches.length - 3} more like these (step 2, Motifs, has the fix).</li>}
        </ul>
      )}
      {c.status === 'error' && <ul className="ml-check__list">{c.errors.slice(0, 4).map((d, i) => <li key={i} className="small">{d.piece ? <b>{d.piece}: </b> : null}{d.message}</li>)}</ul>}
      {words.length > 0 && (
        <ul className="ml-check__list ml-check__words">
          {words.map((f, i) => (
            <li key={i}>
              <button type="button" className="ml-check__err is-words" onClick={() => onSlots?.(f.slots)}>
                <Badge tone="outline">not checked</Badge> <b>{f.what}</b> <span>{f.why}</span>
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
      ry.status === 'nominal' ? 'Estimated, not measured — weigh a swatch to measure it.' : 'Calibrated with your swatch.',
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
    <Card className="ml-card">
      <div className="ml-card__head"><span className="ml-label">Checked numbers</span><span className="small muted">{c.scaled ? `scaled exactly from patches (${c.ms.total.toFixed(0)} ms)` : `whole project compiled (${c.ms.total.toFixed(0)} ms)`}</span></div>
      <div className="ml-stats">
        <div className="ml-stat"><span className="ml-stat__k">Stitches and chains</span><span className="ml-stat__v">{(t.nodes * copies).toLocaleString('en')}</span><span className="ml-stat__h">{(t.stitches * copies).toLocaleString('en')} without chains and sl sts</span></div>
        <div className="ml-stat"><span className="ml-stat__k">Join stitches</span><span className="ml-stat__v">{(t.joinStitches * copies).toLocaleString('en')}</span><span className="ml-stat__h">{t.joins} joins{t.seams ? `, ${t.seams} seams` : ''}</span></div>
        <div className="ml-stat"><span className="ml-stat__k">Yarn</span><span className="ml-stat__v">{formatLength(est.net.meters)}</span><span className="ml-stat__h">net, before allowance</span></div>
      </div>
      <ul className="ml-defs">
        {Object.entries(t.byDef).map(([d, v]) => <li key={d}><b>{v.count * copies} ×</b> {d} <span className="muted">— {formatLength(v.meters * copies)}</span></li>)}
        {t.meters.seams > 0 && <li><b>{t.seams * copies}</b> seams <span className="muted">— {formatLength(t.meters.seams * copies)}</span></li>}
        {t.meters.border > 0 && <li>Border, {c.border.lines.length} round{c.border.lines.length === 1 ? '' : 's'} <span className="muted">— {formatLength(t.meters.border * copies)}</span></li>}
      </ul>
      <YarnPanel estimate={est} params={params} title="Yarn per colour (checked)" colorLabels={labels} />
    </Card>
  );
}

/** The real pattern: definitions, how each motif joins, seams, border, the full notation. */
export function PatternCard({ state, plan, onLatest }: { state: CheckState; plan: LayoutPlan; /** set when the latest planner writes this project differently from the kept text */ onLatest?: () => void }) {
  const c = state.check;
  const terms = usePageTerms('motifs'), words = usePageWords('motifs'), text = useDesignText(c?.text ?? '', terms), act = useSaveProject(c, text);
  if (!c || c.status === 'empty') return null;
  const ok = c.status === 'ok';
  const defsText = text.split(/\n(?=make |assembly:|border|seam|#)/)[0].split('\n').filter((l) => !/^(title|terms|params|colors|join|source):/.test(l)).join('\n').trim();
  const seams = c.emit.joins.filter((j) => j.kind === 'seam');
  const seamLines = text.split('\n').filter((l) => /^# Seam line/.test(l));
  const copy = () => navigator.clipboard.writeText(text).then(() => toast('Pattern copied'), () => toast('Copy failed', { tone: 'error' }));
  return (
    <Card className="ml-card ml-pattern">
      <div className="ml-card__head">
        <span className="ml-label">Pattern</span>
        <span className="small muted">{ok ? 'real notation — compiles with 0 errors' : 'does not compile yet: fix the joins above'}</span>
      </div>
      {!ok && <p className="small ml-warn"><Icon name="alert" size={14} /> The project is not written out until it compiles: fix the joins in step 2 (Motifs) — re-solve a motif, or turn easing on.</p>}
      {ok && onLatest && <p className="small ml-warn" role="status"><Icon name="info" size={14} /> This is the pattern as this project was first written. The latest planner writes it a little differently. <Button size="sm" onClick={onLatest}>Use the latest planner's version</Button></p>}
      {ok && <>
      <TermsNote text={text} />
      <div className="row ml-pattern__actions">
        <TermsSwitch page="motifs" value={terms} />
        <Button size="sm" icon="copy" onClick={copy}>Copy</Button>
        <Button size="sm" icon="download" onClick={() => download(`${slug(plan.spec.name)}.cro`, text)}>.cro</Button>
        <Button size="sm" onClick={() => { const w = window.open('', '_blank'); if (w) { w.document.write(`<pre style="white-space:pre-wrap;font:12px/1.5 ui-monospace,monospace">${text.replace(/&/g, '&amp;').replace(/</g, '&lt;')}</pre>`); w.document.close(); w.print(); } }}>Print</Button>
        <Button size="sm" variant="primary" icon="library" disabled={!act.ok} onClick={act.save}>Save to my patterns</Button>
        <Menu label="Open in" trigger={<Button size="sm" icon="more" disabled={!act.ok}>Open in…</Button>} items={[
          { label: 'Editor', icon: 'edit', onSelect: () => act.open('editor') },
          { label: 'Chart', icon: 'chart', onSelect: () => act.open('chart') },
          { label: '3D view', icon: 'cube', onSelect: () => act.open('sim') },
          { label: act.tooBig ? 'Counter (too big)' : 'Counter', icon: 'counter', onSelect: () => act.open('counter') },
        ]} />
      </div>
      <details className="ml-pattern__sec" open>
        <summary>Motif{c.emit.defs.length > 1 ? 's' : ''} ({c.emit.defs.length} definition{c.emit.defs.length === 1 ? '' : 's'})</summary>
        <pre className="ml-code">{defsText}</pre>
      </details>
      {c.guide.length > 0 && (
        <details className="ml-pattern__sec" open>
          <summary>How each motif joins</summary>
          <ol className="ml-guide">
            {c.guide.map((g, i) => (
              <li key={i}>
                <b>{g.label}.</b> <span className="muted small">{g.names}</span>
                {g.text && <p className="small ml-guide__rnd"><span className="muted">As worked by {g.example}: </span>{words(g.text)}</p>}
              </li>
            ))}
          </ol>
        </details>
      )}
      {seams.length > 0 && (
        <details className="ml-pattern__sec">
          <summary>Seams ({seams.length}, {seamLines.length} long line{seamLines.length === 1 ? '' : 's'}: {words(seams[0].method ?? '')})</summary>
          <pre className="ml-code">{text.split('\n').filter((l) => /^(seam|# Seam)/.test(l)).join('\n')}</pre>
        </details>
      )}
      {(c.border.lines.length > 0 || c.border.words.length > 0) && (
        <details className="ml-pattern__sec" open>
          <summary>Border {c.border.compiled ? <Badge tone="ok">compiled</Badge> : <Badge tone="outline">in words — not checked</Badge>}</summary>
          {c.border.compiled && <pre className="ml-code">{words(c.border.lines.join('\n'))}</pre>}
          {!c.border.compiled && c.border.why && <p className="small muted">Not compiled: {c.border.why}.</p>}
          {c.border.words.map((w, i) => <p key={i} className="small">{words(w)}</p>)}
          {c.border.fit && <BorderFitList fit={c.border.fit} />}
        </details>
      )}
      <details className="ml-pattern__sec">
        <summary>Full notation ({text.split('\n').length} lines)</summary>
        <pre className="ml-code ml-code--full">{text}</pre>
      </details>
      </>}
    </Card>
  );
}

function BorderFitList({ fit }: { fit: NonNullable<WireCheck['border']['fit']> }) {
  const bad = fit.runs.filter((r) => r.class !== 'ok');
  const corners = fit.corners.filter((x) => Math.abs(x.stitches - x.need) > 1 && x.kind === 'corner');
  if (!bad.length && !corners.length) return <p className="small ml-ok"><Icon name="check" size={14} /> The first border round lies flat: {fit.runs.length} straight runs fit, {fit.corners.length} corners by the corner rule.</p>;
  return <ul className="small ml-warn">{[...bad.map((r) => r.message), ...corners.map((x) => x.message)].slice(0, 5).map((m, i) => <li key={i}><Icon name="alert" size={14} /> {m}</li>)}</ul>;
}

/** Chart and 3D of the assembled project (or the view patch), behind toggles. */
export function ProjectViews({ state, params, plan }: { state: CheckState; params: ParamSet; plan: LayoutPlan }) {
  const [show, setShow] = useState<{ chart: boolean; sim: boolean }>({ chart: false, sim: false });
  const [rest, setRest] = useState<'blocked' | 'table'>('blocked');
  const c = state.check;
  if (!c?.view) return null;
  const nums = (c.viewSlots ?? []).map((s) => Number(/\d+/.exec(c.emit.names[s] ?? '')?.[0] ?? 0)).filter(Boolean);
  const what = c.viewPatch ? `patch: motifs ${numberRanges(nums)} (${nums.length} of ${c.emit.order.length})${c.view.graph.pieces?.some((p) => p.role === 'border') ? ' with the border corner' : ''}` : 'the whole project';
  return (
    <Card className="ml-card ml-views">
      <div className="ml-card__head">
        <span className="ml-label">Assembled</span>
        <Badge tone={c.viewPatch ? 'info' : 'ok'}>{c.viewPatch ? 'patch' : 'whole'}</Badge>
        <span className="spacer" />
        <Toggle label="Chart" checked={show.chart} onChange={(v) => setShow((s) => ({ ...s, chart: v }))} />
        <Toggle label="3D" checked={show.sim} onChange={(v) => setShow((s) => ({ ...s, sim: v }))} />
      </div>
      <p className="small muted">The compiled project — {what}: {c.view.graph.nodes.length.toLocaleString('en')} stitches with their real join stitches{c.border.compiled ? ' and border' : ''}. {plan.spec.join.method === 'jayg' ? 'Join-as-you-go slip stitches work into the finished motifs.' : ''}</p>
      {show.chart && <div className="ml-chartbox"><ChartView pattern={c.view} params={params} showFlatness={false} /></div>}
      {show.sim && (
        <>
          <SegmentedControl<'blocked' | 'table'> label="3D" value={rest} onChange={setRest} options={[{ value: 'blocked', label: 'Blocked' }, { value: 'table', label: 'Resting on a table' }]} />
          <div className="ml-simbox"><Suspense fallback={<p className="small muted">Loading the 3D view…</p>}><SimView key={rest} pattern={c.view} params={params} blocked={rest === 'blocked'} {...(rest === 'table' ? { table: true } : {})} controls /></Suspense></div>
        </>
      )}
    </Card>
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
