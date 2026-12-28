/** What the snowflake comes to: whether it pins out well, the written pattern, the chart, the template to pin it on, and the 3D view. */
import { lazy, Suspense, useMemo, useState } from 'react';
import { PatternPanel } from '@/app/PatternToRead';
import { snowflakePins, snowflakeTemplateSvg } from '@/core/generate/snowflake';
import type { ParamSet } from '@/core/params';
import { PIN_OVERSTRETCH } from '@/core/sim';
import { ChartView } from '@/features/chart/ChartView';
import type { SimStatus } from '@/features/sim/SimView';
import { SymmetryPanel } from '@/features/symmetry/SymmetryPanel';
import { YarnPanel } from '@/features/yarn/YarnPanel';
import type { Terms } from '@/store';
import { Badge, Button, Icon, SegmentedControl, ShapeBadge, Toggle } from '@/ui';
import { copyText } from '../DoilyDesigner';
import { TemplateCard } from '../TemplateCard';
import type { Made } from './Controls';
import { cm, pct } from './words';

const SimView = lazy(() => import('@/features/sim/SimView'));

/* ---- does it pin out well? ---- */
export interface CheckItem { id: string; ok: boolean; text: string }

/** The second opinion of the 3D view, once it has pinned the piece out: does the template ask for more than the thread gives? */
export function simCheck(status: SimStatus | null, blocked: boolean): CheckItem | null {
  const block = status?.phase === 'ready' && blocked ? status.block : undefined, st = block?.pinStretch;
  if (!block || !st) return null;
  const pc = (x: number) => `${Math.round(x * 100)} %`, most = Math.max(st.spines, st.chains, st.body);
  const parts = `arms ${pc(st.spines)}, chain loops ${pc(st.chains)}, body ${pc(st.body)}`;
  return most > PIN_OVERSTRETCH
    ? { id: 'sim', ok: false, text: `3D check: ${block.message.replace(/\.$/, '')} (largest stretch: ${parts}). This design does not pin out cleanly to the template: pin a little inside the marks, or lengthen the valley bridges.` }
    : { id: 'sim', ok: true, text: `3D check agrees: pinned to the template, nothing stretches more than ${pc(most)} (${parts}).` };
}

const Item = ({ it }: { it: CheckItem }) => <li data-ok={it.ok}><Icon name={it.ok ? 'check' : 'alert'} size={16} /><span>{it.text}</span></li>;

/** What is wrong, in yellow and in full; and always the whole check, behind its one line. */
export function Check({ res, sim }: { res: Made; sim: CheckItem | null }) {
  const items = [...res.check.items, ...(sim ? [sim] : [])], bad = items.filter((i) => !i.ok), sh = res.shape;
  return (<>
    {(bad.length > 0 || res.warnings.length > 0) && <ul className="dz-warn" role="status">{[...bad.map((i) => i.text), ...res.warnings].map((w) => <li key={w}><Icon name="alert" size={16} /> <span>{w}</span></li>)}</ul>}
    <details className="sf-check" data-ok={!bad.length}>
      <summary><Icon name={bad.length ? 'alert' : 'check'} size={17} /> <span>{bad.length ? 'It may not pin out to a crisp star.' : 'Should pin out to a crisp star.'} <span className="ds-more">More</span></span></summary>
      <ul className="sf-check__items">{items.map((it) => <Item key={it.id} it={it} />)}</ul>
      <p>The picture is the shape it should take when it is pinned out: tips {cm(sh.tipR)} from the centre, valleys {cm(sh.valleyR)}. The red dots are the pins.</p>
      <p>Centre and body are checked as flat circles. The arms are pointed, so they are judged by the shape they should take when pinned out: chains at their length at rest, picots pinned to points, branches at about 50°. This is an estimate, not a measurement. The 3D tab pins the piece to the same marks, as a second opinion.</p>
    </details>
  </>);
}

/* ---- the pattern ---- */
/** The line about pinning out, from the head of the pattern: it belongs after the last round. */
export function finishing(text: string): string {
  const notes = /^notes: (.*)$/m.exec(text)?.[1] ?? '';
  return /^Stiffen and pin out.*?\(about [^)]*\)\./.exec(notes)?.[0] ?? notes;
}
export const Finishing = ({ text }: { text: string }) => <><p>{finishing(text)}</p><p>Print the template at 100 %, lay it on foam board with cling film over it, and pin through the marks. Take the snowflake off when it is dry.</p></>;

export function Written({ res, params, text, terms, thread, bad, onTemplate }: { res: Made; params: ParamSet; /** in the terms chosen */ text: string; terms: Terms; /** "≈ 4.4 m · 0.8 g" */ thread: string; /** these settings cannot be made: this is the one before them */ bad: boolean; onTemplate: () => void }) {
  const n = res.diagnostics.length;
  return (
    <PatternPanel text={text} ready={!bad && !n} checked="Checked: no problems" draft={bad ? { badge: 'The snowflake before', note: 'These settings cannot be made. This is the pattern of the last snowflake that could.' } : { badge: `${n} problem${n > 1 ? 's' : ''}`, note: 'The pattern has a problem. It is told under the picture.' }}
      terms={terms} termsPage="snowflake" onCopy={() => copyText(text)}
      needs={{ now: `${thread} of thread, ${cm(res.stats.diameterMm)} across`, body: <>
        <dl className="ds-facts">
          <dt>Size</dt><dd><strong>{cm(res.stats.diameterMm)}</strong> from point to point, pinned out. Estimated, not measured.</dd>
          <dt>Thread</dt><dd>{params.label}</dd>
          <dt>Work</dt><dd>{res.stats.rounds} rounds, {res.stats.stitches.toLocaleString()} stitches</dd>
        </dl>
        {res.pattern && <YarnPanel pattern={res.pattern} params={params} compact title="How much thread" />}
      </> }}
      finishing={<section aria-label="When the crochet is done" className="sf-done"><h3>When the crochet is done</h3><Finishing text={text} /><Button size="sm" onClick={onTemplate}>To the pinning template</Button></section>}>
      <details className="ptr-fold"><summary><b>Round by round</b> <span>stitches, size and what each is judged by</span></summary><div className="ptr-fold__body"><Table res={res} /></div></details>
    </PatternPanel>
  );
}
function Table({ res }: { res: Made }) {
  return (
    <table className="dz-table">
      <thead><tr><th scope="col">Rnd</th><th scope="col">Round</th><th scope="col">Judged by</th><th scope="col" className="dz-num-col">Sts</th></tr></thead>
      <tbody>{res.rounds.map((r) => (
        <tr key={r.number}>
          <td>{r.number}</td>
          <td><strong>{r.name}</strong><br /><span className="small muted">{r.kind === 'arms' || r.kind === 'frame' ? `tips at ${cm(r.radiusMm)}` : `${cm(2 * r.radiusMm)} across`}</span></td>
          <td>{r.class === 'pointed' ? <Badge tone="info">how it pins out</Badge> : r.class === 'n/a' ? <Badge tone="outline">not checked</Badge> : <><ShapeBadge shape={r.class} /> <span className="small muted">{pct(r.e)}</span></>}</td>
          <td className="dz-num-col">{r.stitches}</td>
        </tr>
      ))}</tbody>
    </table>
  );
}

/* ---- chart and template ---- */
export function Chart({ res, params }: { res: Made; params: ParamSet }) {
  if (!res.pattern) return <p className="ds-small">This design could not be written out as a pattern.</p>;
  return (<>
    <div className="sf-chart"><ChartView pattern={res.pattern} params={params} showFlatness={false} /></div>
    <p className="ds-small">On a narrow screen one arm is shown enlarged; work it {res.spec.points} times. Choose Whole to see the full snowflake.</p>
    <SymmetryPanel pattern={res.pattern} compact />
  </>);
}
export const templateOf = (res: Made, title: string) => snowflakeTemplateSvg({ ...res, title: `${title} — blocking template` });
export const Template = ({ res, title }: { res: Made; title: string }) => <TemplateCard svg={templateOf(res, title)} title={title} />;

/* ---- 3D ---- */
/** The template drawn under the piece: bridges, arms, branches and a small cross for every pin. */
function templateLines(res: Made): number[][] {
  const sh = res.shape, out: number[][] = [], c = Math.max(0.6, sh.tipR * 0.02);
  for (const w of sh.web) out.push([w.a.x, w.a.y, w.pin.x, w.pin.y], [w.pin.x, w.pin.y, w.b.x, w.b.y]);
  for (const a of sh.arms) for (const s of [...a.spine, ...a.branches]) out.push([s.a.x, s.a.y, s.b.x, s.b.y]);
  for (const p of sh.pins) out.push([p.p.x - c, p.p.y, p.p.x + c, p.p.y], [p.p.x, p.p.y - c, p.p.x, p.p.y + c]);
  return out;
}

/** Worked out while its tab is open, and only then (the page puts it up for that long). */
export function In3D({ res, params, blocked, onBlocked, status, onStatus, sim }: { res: Made; params: ParamSet; blocked: boolean; onBlocked: (b: boolean) => void; status: SimStatus | null; onStatus: (s: SimStatus) => void; sim: CheckItem | null }) {
  const [under, setUnder] = useState(true), [table, setTable] = useState(true);
  const pins = useMemo(() => snowflakePins(res), [res]), lines = useMemo(() => templateLines(res), [res]);
  if (!res.pattern) return <p className="ds-small">This design could not be written out as a pattern.</p>;
  const message = status?.phase === 'ready' && blocked ? status.block?.message : undefined;
  return (
    <div className="sf-sim">
      <div className="sf-line">
        <SegmentedControl<'relaxed' | 'blocked'> label="Pinned out or not" value={blocked ? 'blocked' : 'relaxed'} onChange={(v) => onBlocked(v === 'blocked')} options={[{ value: 'blocked', label: 'Pinned out' }, { value: 'relaxed', label: 'As it comes off the hook' }]} />
        {blocked ? <Toggle label="Show the template" checked={under} onChange={setUnder} /> : <Toggle label="Resting on a table" checked={table} onChange={setTable} />}
      </div>
      <div className="sf-sim__stage"><Suspense fallback={<p className="ds-small" role="status">Loading the 3D view…</p>}>
        <SimView pattern={res.pattern} params={params} blocked={blocked} table={table} pins={pins} overlay={under ? lines : undefined} onStatus={onStatus} />
      </Suspense></div>
      <p className="ds-small" data-testid="sf-sim-caption">
        {blocked
          ? <>Pinned out on the template: tips, branch tips and valleys are held at its {pins.length} pin marks, and the rest of the thread settles flat between them.{under ? ' The template is drawn faintly underneath.' : ''}{message ? ` ${message}` : ''}</>
          : table
            ? <>Before it is pinned out: the finished piece resting on a table. The arms lie roughly where they want to, and the chains in the valleys hang loose.</>
            : <>Before it is pinned out, free in space, with no table. The springs of this view hardly resist bending, so the body of thin lace crumples here although it lies flat in reality. Choose “Resting on a table” for the real look.</>}
        {' '}An approximation with springs.
      </p>
      {sim && <ul className="sf-check__items"><Item it={sim} /></ul>}
    </div>
  );
}
