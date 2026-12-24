/** What the animal comes to: the written pattern, the list of what is needed, its chart, and the page to print. */
import { memo, useMemo, useState, type ReactNode, type RefObject } from 'react';
import { TermsNote } from '@/app/TermsNote';
import { needsOf, ROLE_KEY, ROLES, type Needs } from '@/core/animal';
import { paramSetById } from '@/core/params';
import { estimateYarn } from '@/core/yarn';
import { ChartView } from '@/features/chart/ChartView';
import { copyText } from '@/features/designer/DoilyDesigner';
import { Paper } from '@/features/designer/Paper';
import { YarnPanel } from '@/features/yarn/YarnPanel';
import { Badge, Button, Icon, SegmentedControl, Tabs } from '@/ui';
import { ReadPattern } from './ReadPattern';
import { length, type Units } from './state';
import type { Made } from './work';
import { SAFETY, stands, STITCHED } from './words';

export type ResultTab = 'pattern' | 'needs' | 'chart';
const TAB_WORDS: Readonly<Record<ResultTab, string>> = { pattern: 'Pattern', needs: 'What you need', chart: 'Chart' };
export const inksOf = (made: Made) => new Map(ROLES.map((r) => [ROLE_KEY[r], made.plan.design.colours[r]]));

/** (Not drawn anew while only the choices above it change.) */
export const Results = memo(function Results({ made, text, ready, title, onTitle, terms, onTerms, units, tab, onTab, open, picture }: {
  made: Made; /** in the terms chosen */ text: string; /** this is the animal chosen, checked */ ready: boolean; title: string; onTitle: (t: string) => void; terms: 'US' | 'UK'; onTerms: (t: 'US' | 'UK') => void;
  units: Units; tab: ResultTab; onTab: (t: ResultTab) => void; open: (feature: string) => void; /** the 3D view, for the picture on paper; null while it shows the animal before */ picture: RefObject<HTMLElement | null> | null;
}) {
  const [chart, setChart] = useState(false), [paper, setPaper] = useState<string | null>(null), { plan } = made, inks = useMemo(() => inksOf(made), [made]), needs = useMemo(() => needsOf(plan), [plan]);
  const panel = (id: ResultTab, content: ReactNode) => <div role="tabpanel" aria-label={TAB_WORDS[id]} hidden={tab !== id} className="ht-panel">{content}</div>;
  const print = () => setPaper(picture?.current?.querySelector('canvas')?.toDataURL('image/png') ?? '');
  return (
    <section className="ui-card ht-results an-results" aria-label="Pattern" aria-busy={!ready || undefined}>
      <Tabs<ResultTab> label="Pattern" value={tab} onChange={(t) => { if (t === 'chart') setChart(true); onTab(t); }} tabs={(Object.keys(TAB_WORDS) as ResultTab[]).map((id) => ({ id, label: TAB_WORDS[id] }))} />
      {panel('pattern', <>
        <div className="an-row an-row--end">
          <label className="ui-field an-name"><span className="ui-field__label">Name</span><input className="ui-input" value={title} onChange={(e) => onTitle(e.target.value)} /></label>
          <SegmentedControl<'US' | 'UK'> label="Pattern written in" value={terms} onChange={onTerms} options={[{ value: 'US', label: 'US terms' }, { value: 'UK', label: 'UK terms' }]} />
        </div>
        <div className="ht-btns">
          <Button variant="primary" icon="counter" disabled={!ready} onClick={() => open('counter')}>Crochet it with the counter</Button>
          <Button icon="pattern" disabled={!ready} onClick={print}>Print</Button>
          <Button icon="copy" disabled={!ready} onClick={() => copyText(text)}>Copy</Button>
          <Button icon="edit" disabled={!ready} onClick={() => open('editor')}>Open in the editor</Button>
          <Button icon="cube" disabled={!ready} onClick={() => open('sim')}>Open in 3D</Button>
        </div>
        <p className="ht-btns">{!ready ? <Badge tone="outline">Working it out…</Badge> : made.problems.length ? <Badge tone="error" dot>{made.problems[0]}</Badge> : <Badge tone="ok" dot>Checked: rounds count out, parts fit</Badge>}</p>
        <TermsNote text={text} />
        <EyesWarning needs={needs} />
        <ReadPattern text={text} inks={inks} />
        {!paramSetById(plan.params.id) && <p className="ht-note">Opened elsewhere in the app, this pattern is drawn and measured with the usual worsted sizes, not with {plan.measured ? 'your gauge' : 'those of this yarn'}. The stitches stay the same; the sizes and yarn shown here are the right ones.</p>}
      </>)}
      {panel('needs', tab === 'needs' && <>
        <NeedsList made={made} needs={needs} />
        <EyesWarning needs={needs} />
        <h3 className="ht-h2">Yarn, colour by colour</h3>
        <YarnPanel pattern={made.pattern} params={plan.params} defaultOpen title={null} colorLabels={Object.fromEntries([...inks].map(([k, c]) => [k, { label: c.name, css: c.hex }]))} />
      </>)}
      {panel('chart', chart && tab === 'chart' && <>
        <div className="ht-chart"><ChartView pattern={made.pattern} params={plan.params} /></div>
        <p className="ht-note">Every part laid out flat, side by side. Where a part gets narrower again, those rounds are drawn next to it. Choose one part to see its stitches.</p>
      </>)}
      {paper !== null && <Paper mark="an-printing" onDone={() => setPaper(null)}><PrintSheet made={made} text={text} needs={needs} units={units} terms={terms} picture={paper} /></Paper>}
    </section>
  );
});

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
