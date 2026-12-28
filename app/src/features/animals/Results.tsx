/** What the animal comes to: the written pattern, the list of what is needed, its chart, and the page to print. */
import { memo, useMemo } from 'react';
import { PatternPanel } from '@/app/PatternToRead';
import { needsOf, ROLE_KEY, ROLES, type Needs } from '@/core/animal';
import { paramSetById } from '@/core/params';
import { estimateYarn } from '@/core/yarn';
import { ChartView } from '@/features/chart/ChartView';
import { copyText } from '@/features/designer/DoilyDesigner';
import { YarnPanel } from '@/features/yarn/YarnPanel';
import { Icon } from '@/ui';
import { readParts, readPattern, ReadPattern, Sewing } from './ReadPattern';
import { length, type Units } from './state';
import type { Made } from './work';
import { SAFETY, stands, STITCHED } from './words';

export type AnimalTab = 'change' | 'pattern' | 'chart' | 'needs';
export const inksOf = (made: Made) => new Map(ROLES.map((r) => [ROLE_KEY[r], made.plan.design.colours[r]]));

/** The written pattern. (Not drawn anew while only the choices change.) */
export const Written = memo(function Written({ made, text, ready, failed, terms, units }: { made: Made; /** in the terms chosen */ text: string; /** this is the animal chosen, checked */ ready: boolean; /** the animal chosen cannot be made */ failed?: boolean; terms: 'US' | 'UK'; units: Units }) {
  const { plan } = made, needs = useMemo(() => needsOf(plan), [plan]), read = useMemo(() => readParts(text), [text]), sewing = useMemo(() => readPattern(text).sewing, [text]), threads = useMemo(() => [...inksOf(made)].map(([mark, c]) => ({ mark, ...c })), [made]), wrong = made.problems[0];
  return (
    <PatternPanel text={text} read={read} ready={ready && !wrong} checked="Checked: rounds count out, parts fit" terms={terms} termsPage="animals" onCopy={() => copyText(text)}
      draft={wrong ? { badge: wrong, note: 'The check of the written pattern found this. Change the animal a little.' } : failed ? { badge: 'The animal before', note: 'The one you chose cannot be made, so this is still the pattern of the animal before.' } : { badge: 'Working it out…', note: 'What you see here is the animal before. The new one follows in a moment.' }}
      needs={{ now: `${needs.hookMm} mm hook, about ${needs.stuffingG}\u00a0g of stuffing`, body: <><Facts made={made} units={units} /><NeedsList made={made} needs={needs} /></> }} safety={<EyesWarning needs={needs} />} threads={threads} finishing={<Sewing steps={sewing} />}>
      {!paramSetById(plan.params.id) && <p className="ds-small">Opened elsewhere in the app, this pattern is drawn and measured with the usual worsted sizes, not with {plan.measured ? 'your gauge' : 'those of this yarn'}. The stitches stay the same; the sizes and yarn shown here are the right ones.</p>}
    </PatternPanel>
  );
});

/** What it takes: the list, and the yarn colour by colour. */
export function NeedsTab({ made, units }: { made: Made; units: Units }) {
  const needs = useMemo(() => needsOf(made.plan), [made.plan]);
  return <>
    <h3 className="ds-h2">What you need</h3>
    <Facts made={made} units={units} />
    <NeedsList made={made} needs={needs} />
    <EyesWarning needs={needs} />
    <h3 className="ds-h2">Yarn, colour by colour</h3>
    <YarnPanel pattern={made.pattern} params={made.plan.params} defaultOpen title={null} colorLabels={Object.fromEntries([...inksOf(made)].map(([k, c]) => [k, { label: c.name, css: c.hex }]))} />
  </>;
}
/** Every part, laid out flat. */
export const Chart = ({ made }: { made: Made }) => <>
  <div className="ht-chart"><ChartView pattern={made.pattern} params={made.plan.params} /></div>
  <p className="ds-small">Every part laid out flat, side by side. Where a part gets narrower again, those rounds are drawn next to it. Choose one part to see its stitches.</p>
</>;

/** Size, parts and stitches, and what the numbers rest on. */
function Facts({ made, units }: { made: Made; units: Units }) {
  const { plan } = made, how = stands(plan.design);
  return <div>
    <dl className="ds-facts">
      <dt>Size</dt><dd><strong>About {length(plan.heightCm, units)} tall</strong>{how && `, ${how}`}, to the top of the head</dd>
      <dt>Work</dt><dd>{plan.makes.length} parts, {plan.stitches.toLocaleString('en')} stitches</dd>
    </dl>
    <p className="ds-small"><strong>Estimated</strong> from {plan.measured ? 'your gauge' : 'usual stitch sizes. Enter your own gauge under Yarn and hook'}.</p>
  </div>;
}

export function EyesWarning({ needs }: { needs: Needs }) {
  if (!needs.eyes) return null;
  return <p className={`an-warn${needs.eyes.stitched ? ' an-warn--ok' : ''}`}><Icon name={needs.eyes.stitched ? 'check' : 'alert'} size={18} /> <span>{needs.eyes.stitched ? STITCHED : SAFETY}</span></p>;
}

/** Yarn by colour, hook, eyes, stuffing, needles. The same on the page and on paper. */
export function NeedsList({ made, needs }: { made: Made; needs: Needs }) {
  const { plan } = made, inks = inksOf(made), y = useMemo(() => estimateYarn(made.pattern, plan.params), [made.pattern, plan.params]), by = Object.entries(y.byColor ?? {}).filter(([, a]) => a.meters > 0.05);
  // (a little more than the bare estimate: ends, and what is unravelled)
  const more = y.net.meters > 0 ? y.total.meters / y.net.meters : 1, len = (m: number) => { const v = Math.max(1, Math.ceil(m * more)); return `${v}\u00a0m (${Math.ceil(v * 1.0936)}\u00a0yd)`; }, g = (x?: number) => (x ? `, ${Math.max(1, Math.ceil(x * more))}\u00a0g` : '');
  return (
    <ul className="an-needs">
      {by.map(([k, a]) => { const c = inks.get(k); return <li key={k}><span className="an-ink"><i style={{ background: c?.hex }} aria-hidden="true" /></span><span><b>{c?.name ?? k}</b>, {len(a.meters)}{g(a.grams)}</span></li>; })}
      {needs.thread && !by.some(([k]) => k === ROLE_KEY.thread) && <li><span className="an-ink"><i style={{ background: plan.design.colours.thread.hex }} aria-hidden="true" /></span><span><b>{needs.thread}</b>, a few metres of the same yarn or embroidery thread for {needs.eyes?.stitched ? 'the eyes, nose and mouth' : 'the face'}</span></li>}
      <li><Icon name="hook" size={18} /><span>{plan.params.label.replace(/,.*$/, '')} yarn, <b>{needs.hookMm} mm hook</b>, or a smaller one if you crochet loosely</span></li>
      {needs.eyes && <li><Icon name="search" size={18} /><span>{needs.eyes.stitched ? <><b>Stitched eyes</b>, {needs.eyes.mm} mm across</> : <><b>{needs.eyes.count} safety eyes, {needs.eyes.mm} mm</b>, with their washers</>}</span></li>}
      <li><Icon name="ami" size={18} /><span><b>About {needs.stuffingG} g of toy stuffing</b>, more if you stuff very firmly</span></li>
      <li><Icon name="edit" size={18} /><span>A yarn needle, pins, a stitch marker and scissors</span></li>
    </ul>
  );
}

/** The pattern as a leaflet. */
export function PrintSheet({ made, text, needs, units, terms, picture }: { made: Made; text: string; needs: Needs; units: Units; terms: 'US' | 'UK'; /** a data address, empty for none */ picture: string }) {
  const { plan } = made, d = plan.design, how = stands(d);
  return (
    <div className="an-sheet">
      <div className="an-sheet__top">{picture && <img src={picture} alt="" className="an-sheet__pic" />}
        <div><h1>{d.title}</h1>
          <p><strong>About {length(plan.heightCm, units)} tall</strong>{how ? `, ${how}` : ''}, to the top of the head. {plan.makes.length} parts, {plan.stitches} stitches.</p>
          <NeedsList made={made} needs={needs} />
          <p>Size, yarn and stuffing are estimates{plan.measured ? ' from your gauge' : ' from usual stitch sizes: make a swatch'}. Written in {terms} terms.</p></div></div>
      <EyesWarning needs={needs} />
      <ReadPattern text={text} inks={inksOf(made)} />
    </div>
  );
}
