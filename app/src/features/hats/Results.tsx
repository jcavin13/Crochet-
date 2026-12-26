/** What the hat comes to: its drawing and size, the written pattern, chart, 3D, yarn, and the heads it fits. */
import { lazy, Suspense, useState, type ReactNode, type RefObject } from 'react';
import { WrittenText } from '@/app/WrittenText';
import { TermsSwitch } from '@/app/pageTerms';
import { TermsNote } from '@/app/TermsNote';
import type { useCompiled } from '@/app';
import { brimRound, onHeads, type BrimKind, type HatPlan } from '@/core/hat';
import { paramSetById } from '@/core/params';
import { ChartView } from '@/features/chart/ChartView';
import { copyText } from '@/features/designer/DoilyDesigner';
import type { Terms } from '@/store';
import { YarnPanel } from '@/features/yarn/YarnPanel';
import { Badge, Button, Icon, Tabs } from '@/ui';
import { HatPicture } from './HatPicture';
import { length, type Units } from './state';

/** What the 3D view does not show of an edge, or takes for granted. Every round of a brim is kept round there: whether it
 * ripples or droops is a matter of weight and stiffness (docs/audit/2026-12-23-hat-brims/). */
const BRIM_3D = 'The brim is drawn even all round, as wide as its stitches make it. How far yours droops or ripples depends on the weight and firmness of your yarn, which are not measured.';
const EDGE_3D: Partial<Record<BrimKind, string>> = {
  folded: 'The rib is shown at its full depth, not folded up.', rolled: 'The edge is shown before it is rolled up.',
  bucket: BRIM_3D, sun: BRIM_3D,
};
/** Straight down is assumed (docs/audit/2026-12-23-hat-flaps/). */
const FLAPS_3D = 'The earflaps are shown hanging straight down. In life their sides may curl in or out.', TIES_3D = 'The ties are left out.';
/** Degrees round the hat from which it is first seen, so that both flaps show (0 is its right side, 95 its front). */
const FLAPS_TURN = 60;
const FilledOut = lazy(() => import('./FilledOut'));

export type ResultTab = 'pattern' | 'chart' | '3d' | 'yarn' | 'heads';

/** "1.2 % smaller", or null within half a percent */
export const offWords = (pct: number, less: string, more: string) => (Math.abs(pct) < 0.5 ? null : `${Math.abs(pct).toFixed(1).replace(/\.0$/, '')} % ${pct < 0 ? less : more}`);

export function HatCard({ plan, units, onShow, onNotes }: { plan: HatPlan; units: Units; onShow: (tab: ResultTab) => void; onNotes: () => void }) {
  const f = plan.finished, n = plan.warnings.length;
  return (
    <section className="ui-card ht-hat" aria-label="The hat">
      <HatPicture plan={plan} className="ht-hat__pic" label={`Side drawing of ${plan.design.title}`} />
      <div className="ht-hat__text">
        <p className="ht-hat__name">{plan.design.title}</p>
        <p className="ht-hat__size" aria-live="polite"><strong><span>{length(f.circumferenceCm, units)} around,</span> <span>{length(f.lengthCm, units)} long</span></strong></p>
        <p className="ht-hat__for">For a {length(plan.headCm, units)} head. {plan.stitches} stitches.{plan.flaps && ` Flaps ${length(plan.flaps.widthCm, units)} by ${length(plan.flaps.depthCm, units)}.`}</p>
        <div className="ht-btns">
          <Button size="sm" onClick={() => onShow('pattern')}>Pattern</Button>
          <Button size="sm" icon="cube" aria-label="Show in 3D" onClick={() => onShow('3d')}>3D</Button>
          {n > 0 && <button type="button" className="ht-check" onClick={onNotes}><Icon name="alert" size={16} /> {n === 1 ? '1 note' : `${n} notes`}</button>}
        </div>
      </div>
    </section>
  );
}

/** What the stitches do to the size: always the figures, in yellow what is more than a little off. */
export function SizeNotes({ plan, units, at }: { plan: HatPlan; units: Units; at?: RefObject<HTMLDivElement | null> }) {
  const f = plan.finished, t = plan.target;
  const round = offWords(plan.off.circumferencePct, 'smaller', 'bigger'), long = offWords(plan.off.lengthPct, 'shorter', 'longer');
  return (
    <div ref={at} className="ht-notes">
      {plan.warnings.length > 0 && <ul className="dz-warn" role="status">{plan.warnings.map((w) => <li key={w}><Icon name="alert" size={16} /> <span>{w}</span></li>)}</ul>}
      <p className="ht-note">
        Planned: {length(t.circumferenceCm, units)} around, {length(t.lengthCm, units)} long. {round || long
          ? <>The hat comes out {[round, long].filter(Boolean).join(' and ')} than planned, because {round && long ? 'it has whole rounds and a stitch count that comes out even' : round ? 'its stitch count has to come out even' : 'it has whole rounds'}.</>
          : <>The hat comes out within half a percent of that.</>} Sizes are measured flat, before the hat stretches.
      </p>
    </div>
  );
}

export function Results({ plan, text, terms, units, tab, onTab, compiled, title, onTitle, open }: {
  plan: HatPlan; /** in the terms chosen */ text: string; terms: Terms; units: Units; tab: ResultTab; onTab: (t: ResultTab) => void; compiled: ReturnType<typeof useCompiled>;
  title: string; onTitle: (t: string) => void; open: (feature: string) => void;
}) {
  const [seen3d, setSeen3d] = useState(false);
  const { pattern, pending } = compiled, problems = compiled.diagnostics.filter((d) => d.severity !== 'info').length;
  const d = plan.design, wait = <p className="ht-wait small muted" role="status">{problems ? 'The pattern has a problem, so there is nothing to draw.' : 'Working it out…'}</p>;
  const show3d = tab === '3d' || seen3d;
  const panel = (id: ResultTab, content: ReactNode) => <div role="tabpanel" aria-label={TAB_WORDS[id]} hidden={tab !== id} className="ht-panel">{content}</div>;
  return (
    <section className="ui-card ht-results" aria-label="Pattern and yarn">
      <Tabs<ResultTab> label="Pattern and yarn" value={tab} onChange={(t) => { if (t === '3d') setSeen3d(true); onTab(t); }} tabs={(Object.keys(TAB_WORDS) as ResultTab[]).map((id) => ({ id, label: TAB_WORDS[id] }))} />
      {panel('pattern', <>
        <label className="ui-field"><span className="ui-field__label">Name of the hat</span>
          <input className="ui-input" value={title} onChange={(e) => onTitle(e.target.value)} /></label>
        <div className="ht-btns">
          {pending ? <Badge tone="outline">Checking…</Badge> : problems ? <Badge tone="error" dot>{problems} problem{problems > 1 ? 's' : ''}</Badge> : <Badge tone="ok" dot>Checked: every round counts out</Badge>}
          <span className="spacer" />
          <TermsSwitch page="hats" value={terms} />
          <Button size="sm" icon="copy" onClick={() => copyText(text)}>Copy</Button>
        </div>
        <TermsNote text={text} />
        <WrittenText className="dz-code ht-code" ariaLabel="The written pattern" text={text} />
        <div className="ht-btns">
          <Button variant="primary" icon="counter" onClick={() => open('counter')}>Crochet it with the counter</Button>
          <Button icon="edit" onClick={() => open('editor')}>Open in the editor</Button>
        </div>
        {!paramSetById(plan.params.id) && <p className="ht-note">Opened elsewhere in the app, this pattern is drawn and measured with the usual worsted sizes, not with {plan.measured ? 'your gauge' : 'those of this yarn'}. The stitches stay the same; the sizes and yarn shown here are the right ones.</p>}
      </>)}
      {panel('chart', tab === 'chart' && (pattern ? <>
        <div className="ht-chart"><ChartView pattern={pattern} params={plan.params} /></div>
        <p className="ht-note">Seen from the top, laid flat: the sides stand up in the real hat, so their rounds are drawn too wide.{plan.flaps && ' The flaps are pieces of their own, beside it: choose one to see its stitches.'}</p>
      </> : wait))}
      {panel('3d', show3d && (pattern
        ? <Suspense fallback={<p className="ht-wait small muted" role="status">Loading the 3D view…</p>}>
            <FilledOut key={plan.text} pattern={pattern} params={plan.params} brim={brimRound(plan)} turn={plan.flaps ? FLAPS_TURN : undefined} note={plan.flaps ? `${FLAPS_3D}${plan.flaps.ties ? ` ${TIES_3D}` : ''}` : EDGE_3D[d.brim]} />
          </Suspense>
        : wait))}
      {panel('yarn', tab === 'yarn' && (pattern
        ? <YarnPanel pattern={pattern} params={plan.params} defaultOpen title={null} colorLabels={Object.fromEntries(d.colors.map((c) => [c.key, { label: c.name, css: c.hex }]))} />
        : wait))}
      {panel('heads', tab === 'heads' && <Heads plan={plan} units={units} />)}
    </section>
  );
}
const TAB_WORDS: Readonly<Record<ResultTab, string>> = { pattern: 'Pattern', chart: 'Chart', '3d': '3D', yarn: 'Yarn', heads: 'Heads' };

/** How this hat, at the size it comes out, sits on each named head. */
function Heads({ plan, units }: { plan: HatPlan; units: Units }) {
  const d = plan.design;
  return <>
    <p className="ht-note">This hat is {length(plan.finished.circumferenceCm, units)} around. On other heads:</p>
    <table className="dz-table ht-heads">
      <thead><tr><th scope="col">Head</th><th scope="col">Around</th><th scope="col">The hat is</th><th scope="col">Fit</th></tr></thead>
      <tbody>
        {onHeads(plan.finished.circumferenceCm, d.brim).map(({ size, easePct, fit }) => {
          const e = Math.round(easePct), good = fit === 'comfortable' || fit === 'snug';
          return (
            <tr key={size.id} data-good={good || undefined} aria-current={d.headCm === undefined && d.size === size.id ? 'true' : undefined}>
              <th scope="row">{size.label}</th><td>{length(size.headCm, units)}</td>
              <td>{e === 0 ? 'the same size' : `${Math.abs(e)} % ${e > 0 ? 'smaller' : 'larger'}`}</td><td>{fit}</td>
            </tr>
          );
        })}
      </tbody>
    </table>
    <p className="ht-note">Read from the sizes alone. How far your fabric stretches is not measured. To make the hat for another head, change the size: the look stays the same.</p>
  </>;
}
