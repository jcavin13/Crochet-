/** What the hat comes to: its size, the written pattern, chart, 3D, yarn, and the heads it fits. */
import { lazy, Suspense, useRef } from 'react';
import { PatternPanel, type ReadStep } from '@/app/PatternToRead';
import type { Pattern } from '@/core/graph';
import { brimRound, onHeads, type BrimKind, type HatPlan } from '@/core/hat';
import { copyIn } from '@/core/notation';
import { paramSetById } from '@/core/params';
import { ChartView } from '@/features/chart/ChartView';
import { copyText } from '@/features/designer/DoilyDesigner';
import type { Terms } from '@/store';
import { YarnPanel } from '@/features/yarn/YarnPanel';
import { Icon } from '@/ui';
import { CareBox, careOf } from './Care';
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

export type HatTab = 'change' | 'pattern' | 'chart' | '3d' | 'yarn' | 'heads';

/* ---- size ---- */
/** "1.2 % smaller", or null within half a percent */
export const offWords = (pct: number, less: string, more: string) => (Math.abs(pct) < 0.5 ? null : `${Math.abs(pct).toFixed(1).replace(/\.0$/, '')} % ${pct < 0 ? less : more}`);
const off = (p: HatPlan) => [offWords(p.off.circumferencePct, 'smaller', 'bigger'), offWords(p.off.lengthPct, 'shorter', 'longer')] as const;
/** The same in short, for right under the picture and on paper. */
export function comesOut(p: HatPlan): string {
  const by = off(p).filter(Boolean).join(' and ');
  return `Measured flat, before it stretches${by ? `: ${by} than planned` : ''}.`;
}
/** "52 cm around, 22.4 cm long, for a 56 cm head": under the picture. */
export const inShort = (p: HatPlan, units: Units) => `${length(p.finished.circumferenceCm, units)} around, ${length(p.finished.lengthCm, units)} long`;
export const forHead = (p: HatPlan, units: Units) => `, for a ${length(p.headCm, units)} head`;

/** What is more than a little off, in yellow; and always how the size is to be read. */
export const SizeNotes = ({ plan }: { plan: HatPlan }) => (<>
  {plan.warnings.length > 0 && <ul className="dz-warn" role="status">{plan.warnings.map((w) => <li key={w}><Icon name="alert" size={16} /> <span>{w}</span></li>)}</ul>}
  <p className="ds-small">{comesOut(plan)}</p>
</>);

/** What the stitches do to the size: always the figures. */
export function Planned({ plan, units }: { plan: HatPlan; units: Units }) {
  const t = plan.target, [round, long] = off(plan);
  return (
    <p className="ht-note">
      Planned: {length(t.circumferenceCm, units)} around, {length(t.lengthCm, units)} long. {round || long
        ? <>The hat comes out {[round, long].filter(Boolean).join(' and ')} than planned, because {round && long ? 'it has whole rounds and a stitch count that comes out even' : round ? 'its stitch count has to come out even' : 'it has whole rounds'}.</>
        : <>The hat comes out within half a percent of that.</>} Sizes are measured flat, before the hat stretches.
    </p>
  );
}

/* ---- the pattern ---- */
/** The pattern as it is read. (`shape:` under the name of a piece is a sign for the app, like the lines at the top.) */
export const toRead = (text: string) => text.replace(/^(piece .+:\n)shape: \w+\n/gm, '$1');
export const ReadLine = ({ step: s, many }: { step: ReadStep; many: boolean }) => (s.kind === 'round' ? <p className="ht-sheet__rnd"><strong>{s.label}{many && s.thread ? ` (${s.thread})` : ''}:</strong> {s.text}{s.count && ` ${s.count}`}</p> : <p className="ht-sheet__note">{s.text}</p>);

const r1 = (n: number) => String(Math.round(n * 10) / 10);
/** "15.4 stitches and 11.8 rounds in 10 cm (4 in) of hdc" */
export const gaugeLine = (p: HatPlan, terms: Terms) => `${r1(p.gauge.stitches)} stitches and ${r1(p.gauge.rows)} rounds in 10 cm (4 in) of ${copyIn(p.design.stitch, terms)}`;

/** What has to be known before the first round: what the hat is not for, that its size is an estimate, and how the rounds go. The last stands in the `notes:` line of the text too. */
export const howRounds = (p: HatPlan) => (p.joined ? 'Joined rounds, right side facing you; the chain at the start of a round is not a stitch.' : 'Worked in a spiral, right side facing you; mark the first stitch of each round.');
export function BeforeYouStart({ plan, terms }: { plan: HatPlan; terms: Terms }) {
  const care = careOf(plan);
  return (<>
    {care && <CareBox care={care} />}
    {plan.measured ? <p><strong>Your gauge:</strong> {gaugeLine(plan, terms)}.</p> : <p><strong>Estimated. Make a swatch.</strong> The usual gauge for this yarn is {gaugeLine(plan, terms)}. Yours may differ, and the hat with it.</p>}
    <p>{howRounds(plan)}</p>
  </>);
}

function Facts({ plan, terms, units }: { plan: HatPlan; terms: Terms; units: Units }) {
  const d = plan.design, f = plan.finished;
  return (<>
    <dl className="ds-facts">
      <dt>Size</dt><dd><strong>{length(f.circumferenceCm, units)} around, {length(f.lengthCm, units)} long</strong>, for a {length(plan.headCm, units)} head</dd>
      {plan.flaps && <><dt>Flaps</dt><dd>{length(plan.flaps.widthCm, units)} by {length(plan.flaps.depthCm, units)}</dd></>}
      <dt>Yarn</dt><dd>{plan.params.label}. {d.colors.map((c) => c.name).join(', ')}. How much of it is under “Yarn”.</dd>
      <dt>Gauge</dt><dd>{gaugeLine(plan, terms)}</dd>
      <dt>Work</dt><dd>{plan.stitches} stitches round the band</dd>
    </dl>
    <Planned plan={plan} units={units} />
  </>);
}

export function Written({ plan, text, terms, units, problems, pending, bad }: { plan: HatPlan; /** in the terms chosen */ text: string; terms: Terms; units: Units; problems: number; pending: boolean; /** these settings cannot be made: this is the hat before them */ bad: boolean }) {
  const d = plan.design;
  return (
    <PatternPanel text={toRead(text)} ready={!problems && !bad} checked={pending ? 'Checking…' : 'Checked: every round counts out'}
      draft={bad ? { badge: 'The hat before', note: 'These settings cannot be made. This is the pattern of the last hat that could.' } : { badge: `${problems} problem${problems > 1 ? 's' : ''}`, note: 'The pattern has a problem: its rounds do not add up. Another size or stitch may do better.' }}
      terms={terms} termsPage="hats" onCopy={() => copyText(text)} threads={d.colors.map((c) => ({ mark: c.key, name: c.name, hex: c.hex }))}
      needs={{ now: inShort(plan, units), body: <Facts plan={plan} terms={terms} units={units} /> }}
      safety={<div className="ht-before"><BeforeYouStart plan={plan} terms={terms} /></div>}>
      {!paramSetById(plan.params.id) && <p className="ds-small">Opened elsewhere in the app, this pattern is drawn and measured with the usual worsted sizes, not with {plan.measured ? 'your gauge' : 'those of this yarn'}. The stitches stay the same; the sizes and yarn shown here are the right ones.</p>}
    </PatternPanel>
  );
}

/* ---- chart, 3D, yarn, heads ---- */
export const Wait = ({ problems }: { problems: number }) => <p className="ds-small" role="status">{problems ? 'The pattern has a problem, so there is nothing to draw.' : 'Working it out…'}</p>;
export const chartNote = (p: HatPlan) => `Seen from the top, laid flat: the sides stand up in the real hat, so their rounds are drawn too wide.${p.flaps ? ' The flaps are pieces of their own, beside it.' : ''}`;
export const Chart = ({ plan, pattern }: { plan: HatPlan; pattern: Pattern }) => <><div className="ht-chart"><ChartView pattern={pattern} params={plan.params} /></div><p className="ds-small">{chartNote(plan)}{plan.flaps && ' Choose one to see its stitches.'}</p></>;

/**
 * The hat filled out. It is worked out only while it is looked at: behind another tab the last one stays as it is, so that it takes no time from a
 * setting that is changed, and is there at once if nothing was.
 */
export function In3D({ plan, pattern, pending, seen, problems }: { plan: HatPlan; pattern: Pattern | undefined; pending: boolean; /** its tab is open */ seen: boolean; problems: number }) {
  const last = useRef<{ plan: HatPlan; pattern: Pattern } | null>(null);
  if (seen && !pending) last.current = pattern ? { plan, pattern } : null;
  const at = last.current; if (!at) return seen ? <Wait problems={problems} /> : null;
  const { flaps, design } = at.plan;
  return (
    <Suspense fallback={/* (as high as the view, so that it can be scrolled to at once) */ <div className="ht-3d__stage"><p className="ds-small" role="status">Loading the 3D view…</p></div>}>
      <FilledOut key={at.plan.text} pattern={at.pattern} params={at.plan.params} brim={brimRound(at.plan)} turn={flaps ? FLAPS_TURN : undefined} note={flaps ? `${FLAPS_3D}${flaps.ties ? ` ${TIES_3D}` : ''}` : EDGE_3D[design.brim]} />
    </Suspense>
  );
}

export const Yarn = ({ plan, pattern }: { plan: HatPlan; pattern: Pattern }) => <YarnPanel pattern={pattern} params={plan.params} defaultOpen title={null} colorLabels={Object.fromEntries(plan.design.colors.map((c) => [c.key, { label: c.name, css: c.hex }]))} />;

/** How this hat, at the size it comes out, sits on each named head. */
export function Heads({ plan, units }: { plan: HatPlan; units: Units }) {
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
