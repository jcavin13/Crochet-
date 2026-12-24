/** The written pattern with what comes after the crochet, its chart, the form to print, the thread, and the pages to print. */
import { Fragment, useMemo, useState, type ReactNode } from 'react';
import { TermsNote } from '@/app/TermsNote';
import { WrittenText } from '@/app/WrittenText';
import { fitted, makingForm, makingUp, pieceText, sheetsOf, type FormPlan } from '@/core/form';
import { compilePattern, copyIn } from '@/core/notation';
import type { Laid } from '@/features/balls/OnBall';
import { Before, Paper } from '@/features/balls/Results';
import { ChartView } from '@/features/chart/ChartView';
import { copyText } from '@/features/designer/DoilyDesigner';
import { YarnPanel } from '@/features/yarn/YarnPanel';
import { Badge, Button, SegmentedControl, Tabs } from '@/ui';
import { FormPicture } from './FormPicture';
import { SheetPicture } from './FormSheets';
import { formLine, inksOf, Safety, safetyOf, thread } from './Stage';
import type { Terms, Units } from './state';
import { both, ITS_FORM, THING } from './words';

export type ResultTab = 'pattern' | 'chart' | 'form' | 'thread';

export function Results({ plan, text, final, laid, title, onTitle, terms, onTerms, units, paint, tab, onTab, open }: {
  plan: FormPlan; /** in the terms chosen */ text: string; /** tried on its form: this is the pattern */ final: boolean; laid: Laid | null;
  title: string; onTitle: (t: string) => void; terms: Terms; onTerms: (t: Terms) => void; units: Units; paint: string; tab: ResultTab; onTab: (t: ResultTab) => void; open: (feature: string) => void;
}) {
  const d = plan.design, thing = THING[d.shape], jar = d.shape === 'lantern', [chart, setChart] = useState(false), [paper, setPaper] = useState<'pattern' | 'form' | null>(null), [half, setHalf] = useState('0'), k = plan.pieces.length > 1 ? Number(half) : 0;
  const drawn = useMemo(() => (chart && final ? compilePattern(pieceText(plan, k)).pattern ?? null : null), [chart, final, plan.pieces, k]), sheets = useMemo(() => (final ? sheetsOf(plan) : []), [final, plan.pieces, d.title]); // eslint-disable-line react-hooks/exhaustive-deps
  const wait = <p className="ht-wait small muted" role="status">Working it out…</p>, words: Record<ResultTab, string> = { pattern: 'Pattern', chart: 'Chart', form: jar ? 'The jar' : 'The form', thread: 'Thread' };
  const panel = (id: ResultTab, content: ReactNode) => <div role="tabpanel" aria-label={words[id]} hidden={tab !== id} className="ht-panel">{content}</div>;
  return (
    <section className="ui-card ht-results" aria-label="Pattern, form and thread">
      <Tabs<ResultTab> label="Pattern, form and thread" value={tab} onChange={(t) => { if (t === 'chart') setChart(true); onTab(t); }} tabs={(Object.keys(words) as ResultTab[]).map((id) => ({ id, label: words[id] }))} />
      {panel('pattern', <>
        <label className="ui-field"><span className="ui-field__label">Name of the {thing}</span><input className="ui-input" value={title} onChange={(e) => onTitle(e.target.value)} /></label>
        <div className="ht-btns">
          {final ? <Badge tone="ok" dot>Checked: every round counts out</Badge> : <Badge tone="outline">Being tried on its {ITS_FORM[d.shape]}…</Badge>}
          <span className="spacer" />
          <SegmentedControl<Terms> label="Pattern written in" value={terms} onChange={onTerms} options={[{ value: 'US', label: 'US terms' }, { value: 'UK', label: 'UK terms' }]} />
        </div>
        {!final && <p className="ht-note">This is a first draft: the stitches may still change until it has been tried on.</p>}
        <TermsNote text={text} />
        <Safety shape={d.shape} />
        <Before text={text} />
        <WrittenText className="dz-code ht-code" ariaLabel="The written pattern" text={text} />
        <Making plan={plan} terms={terms} />
        <div className="ht-btns">
          <Button variant="primary" icon="counter" disabled={!final} onClick={() => open('counter')}>Crochet it with the counter</Button>
          <Button icon="pattern" disabled={!final} onClick={() => setPaper('pattern')}>Print</Button>
          <Button icon="copy" disabled={!final} onClick={() => copyText(text)}>Copy</Button>
          <Button icon="edit" disabled={!final} onClick={() => open('editor')}>Open in the editor</Button>
        </div>
      </>)}
      {panel('chart', chart && (drawn ? <>
        {plan.pieces.length > 1 && <SegmentedControl label="Which half" value={half} onChange={setHalf} options={plan.pieces.map((p, i) => ({ value: String(i), label: p.name ?? '' }))} />}
        <div className="ht-chart"><ChartView pattern={drawn} params={plan.params} /></div>
        <p className="ht-note">{chartNote(plan)}</p>
      </> : wait))}
      {panel('form', tab === 'form' && (final ? <TheForm plan={plan} sheets={sheets} units={units} onPrint={() => setPaper('form')} /> : wait))}
      {panel('thread', tab === 'thread' && (laid ? <YarnPanel pattern={laid.pattern} params={laid.params} defaultOpen title={null} colorLabels={Object.fromEntries(inksOf(d).map((i) => [i.mark, { label: i.color.name, css: i.color.hex }]))} /> : wait))}
      {paper === 'pattern' && <Paper onDone={() => setPaper(null)}><PrintSheet plan={plan} text={text} units={units} paint={paint} terms={terms} /></Paper>}
      {paper === 'form' && <Paper onDone={() => setPaper(null)}><FormPaper plan={plan} units={units} /></Paper>}
    </section>
  );
}
function chartNote(p: FormPlan): string {
  switch (p.design.shape) {
    case 'lantern': return 'Seen from the top edge, laid flat. On the jar every round is as wide as the first.';
    case 'egg': return 'Seen from its end, laid flat. On the egg the outer rounds are narrower than drawn.';
    case 'angel': return 'Head and skirt, seen from the top of the head and laid flat. Wings and halo are in the pattern only.';
    default: return `Seen from ${p.design.shape === 'bell' ? 'the top' : 'the tip'}, laid flat. On its form every round is much narrower than drawn.${p.pieces[0].rounds.some((r) => r.flounce) ? ' The flounces are left out: they hang over the rounds they are worked into.' : ''}`;
  }
}

/** How the form is made or measured, with the card to print. */
function TheForm({ plan, sheets, units, onPrint }: { plan: FormPlan; sheets: ReturnType<typeof sheetsOf>; units: Units; onPrint: () => void }) {
  const cards = sheets.filter((s) => s.kind === 'card').length, rings = sheets.length - cards, what = cards ? (rings ? 'The card and the ring' : 'The card') : 'The ring and the outline';
  return (<>
    <p>{formLine(plan, units)}</p>
    {sheets.length > 0 && <>
      <div className="ht-btns"><Button variant="primary" icon="pattern" onClick={onPrint}>Print {what.toLowerCase()} at true size</Button></div>
      <p className="ht-note">{sheets.length === 1 ? 'One sheet' : `${sheets.length} sheets`}, for A4 or Letter paper. In the print window choose 100 % (“actual size”), not “fit to page”, and lay a ruler on the two lines on the sheet before you cut.{cards > 1 ? ` The cone is made of ${cards} pieces, all alike: glue each under the next, so that the short lines on their edges meet.` : ''} Glue the sheet onto thin card, or print on card.</p>
      <ul className="or-sheets">{sheets.map((s, k) => <li key={k}><SheetPicture sheet={s} design={plan.design} units={units} /></li>)}</ul>
    </>}
    {makingForm(plan.design, plan).map((t) => <p key={t} className="ht-note">{t}</p>)}
  </>);
}
/** The sheets on paper, each on a page of its own, with margins that fit A4 and Letter alike. */
export function FormPaper({ plan, units }: { plan: FormPlan; units: Units }) {
  return <div className="lb-sheet or-paper"><style>{'@page { margin: 12mm; }'}</style>{sheetsOf(plan).map((s, k) => <SheetPicture key={k} className="or-paper__sheet" sheet={s} design={plan.design} units={units} />)}</div>;
}

/** The form, starching, drying and hanging, as steps; the same words stand at the end of the written pattern. */
function Making({ plan, terms }: { plan: FormPlan; terms: Terms }) {
  const m = useMemo(() => makingUp(plan.design, plan), [plan.design, plan.pieces]), said = safetyOf(plan.design.shape), jar = plan.design.shape === 'lantern';
  return (
    <section className="lb-making">
      <h3 className="ht-h2">When the crochet is done</h3>
      <p>{copyIn(m.finish, terms)}</p>
      {makingForm(plan.design, plan).map((t) => <p key={t}>{t}</p>)}
      <h4>Stiffening it {jar ? 'on the jar' : 'on the form'}</h4>
      <ol>{m.steps.map((s) => <li key={s}>{s}</li>)}</ol>
      {m.use.filter((u) => u !== said).map((u) => <p key={u}>{copyIn(u, terms)}</p>)}
    </section>
  );
}

/** The pattern as a leaflet: the picture and the size, what it is not for, the rounds, and what comes after them. */
export function PrintSheet({ plan, text, units, paint, terms }: { plan: FormPlan; text: string; units: Units; paint: string; terms: Terms }) {
  const d = plan.design, inks = inksOf(d), f = fitted(plan.pieces[0]), all = text.split('\n'), body = all.slice(all.findIndex((x) => x.trim() === '') + 1);
  // the notes after the last round are the steps that follow as a list
  let end = body.length; while (end && !/^(Rnds?|Row) /.test(body[end - 1])) end--;
  return (
    <div className="lb-sheet">
      <div className="lb-sheet__top"><FormPicture plan={plan} paint={paint} className="lb-sheet__pic" />
        <div><h1>{d.title}</h1>
          <p><strong>{f.kind === 'jar' ? `For a straight jar ${both(f.around!, units)} round.` : `${both(f.high!, units)} ${d.shape === 'egg' || d.shape === 'icicle' ? 'long' : 'high'}.`}</strong> {formLine(plan, units)}</p>
          <p>{plan.params.label}. {inks.map((i) => (inks.length > 1 ? `(${i.mark}) ${i.color.name}` : i.color.name)).join(' and ')}. {thread(plan)}, some to spare.</p>
          <p><strong>Estimated.</strong> Size and thread are worked out from usual stitch sizes. How far your thread stretches is not measured.</p>
          <p>Written in {terms} terms.</p></div></div>
      <Safety shape={d.shape} />
      {body.slice(0, end).filter((l) => l.trim() && !l.startsWith('make ')).map((l, k) => {
        const piece = /^piece (.+):$/.exec(l), rnd = /^((?:Rnds?|Row) [\d-]+)( \([A-Z]\))?: (.*)$/.exec(l);
        return <Fragment key={k}>{piece ? <h2>{piece[1]}</h2> : rnd ? <p className="lb-sheet__rnd"><strong>{rnd[1]}{inks.length > 1 ? rnd[2] : ''}:</strong> {rnd[3]}</p> : <p className="lb-sheet__note">{l.replace(/^# /, '')}</p>}</Fragment>;
      })}
      <Making plan={plan} terms={terms} />
    </div>
  );
}
