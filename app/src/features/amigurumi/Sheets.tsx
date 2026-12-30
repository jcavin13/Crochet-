/** What goes with the written pattern: what it takes, what to know before the first round, the short words of this page, and the sheets to print. */
import { readText } from '@/app/PatternToRead';
import { usePageWords } from '@/app/pageTerms';
import { hookLabel, type AmiStitch, type RevolveResult } from '@/core/amigurumi';
import type { Pattern } from '@/core/graph';
import type { ParamSet } from '@/core/params';
import { ChartSheet } from '@/features/chart/ChartSheet';
import type { Terms } from '@/store';
import { LathePreview } from './LathePreview';
import { cm } from './Rounds';

export interface ShapeFacts { result: RevolveResult; params: ParamSet; stitch: AmiStitch; /** by the person's own gauge */ measured: boolean; title: string }

export const WORDS: readonly [string, string][] = [['invdec', 'invisible decrease: into the front loops of the next 2 stitches, closed together'], ['rsc', 'reverse single crochet: worked backwards, for a corded edge'], ['rdc', 'reverse double crochet: worked backwards, for a corded edge']];

const gaugeOf = ({ result: r, stitch }: ShapeFacts, say: (t: string) => string) => `one ${say(stitch)} is ${r.w.toFixed(1)} mm wide and ${r.h.toFixed(1)} mm tall`;

export function Facts(p: ShapeFacts) {
  const say = usePageWords('amigurumi'), { result: r, params } = p, off = (a: number, b: number) => (Math.abs(a - b) < 0.5 ? '' : ` (${cm(b)} drawn)`);
  return (
    <dl className="ds-facts">
      <dt>Size</dt><dd><strong>{cm(r.dims.heightMm)} tall</strong>{off(r.dims.heightMm, r.targetDims.heightMm)}, <strong>{cm(r.dims.diameterMm)} wide</strong>{off(r.dims.diameterMm, r.targetDims.diameterMm)}</dd>
      <dt>Yarn</dt><dd>{params.label}. How much of it is under “Yarn”.</dd>
      <dt>Gauge</dt><dd>{gaugeOf(p, say)}, {p.measured ? 'by your own gauge' : 'estimated, not measured'}</dd>
      <dt>Work</dt><dd>{r.rounds.length} rounds, {r.totalStitches} stitches</dd>
      <dt>Start</dt><dd>{r.start.kind === 'ring' ? `magic ring of ${r.start.count}` : `chain ring of ${r.start.count}`}</dd>
    </dl>
  );
}

/** What is no fault, but good to know while one works: folds, tips, how to stuff it. */
export function GoodToKnow({ result, only }: { result: RevolveResult; /** on the way to the counter: how to stuff it */ only?: 'stuffing' }) {
  const say = usePageWords('amigurumi'), notes = result.warnings.filter((w) => w.severity === 'info' && (!only || w.code === only));
  if (!notes.length) return null;
  return <section className="ami-know" aria-label="Good to know"><h3>Good to know</h3><ul>{notes.map((w, i) => <li key={i}>{say(w.message)}</li>)}</ul></section>;
}

export function BeforeYouStart(p: ShapeFacts) {
  const say = usePageWords('amigurumi');
  return (<>
    {p.measured ? <p><strong>By your own gauge:</strong> {gaugeOf(p, say)}.</p> : <p><strong>The size is an estimate.</strong> It takes for granted that {gaugeOf(p, say)}, with a {hookLabel(p.params.hook_mm)} hook. Yours may differ, and the piece with it.</p>}
    <p>Worked in a spiral: mark the first stitch of each round.</p>
    <GoodToKnow result={p.result} only="stuffing" />
  </>);
}

export const CHART_NOTE = 'Laid flat, as seen from where you start: in the finished piece the rounds stand up and close in, so the later ones are drawn too wide.';

export function PrintSheet({ text, terms, ...p }: ShapeFacts & { /** in the terms chosen */ text: string; terms: Terms }) {
  const r = readText(text);
  return (
    <div className="ami-sheet"><style>{'@page { margin: 14mm; }'}</style>
      <div className="ami-sheet__top"><LathePreview result={p.result} className="ami-sheet__pic" />
        <div><h1>{p.title}</h1><p><strong>{cm(p.result.dims.heightMm)} tall, {cm(p.result.dims.diameterMm)} wide.</strong> {p.result.rounds.length} rounds, {p.result.totalStitches} stitches.</p><p>{p.params.label}.</p><p>Written in {terms} terms.</p></div></div>
      <BeforeYouStart {...p} />
      {r.before.map((t) => <p key={t} className="ami-sheet__note">{t}</p>)}
      {r.parts.map((x, i) => <section key={i}>
        {x.lead.map((t) => <p key={t} className="ami-sheet__note">{t}</p>)}{x.name && <h2>{x.name}</h2>}
        {x.steps.map((s, k) => (s.kind === 'round' ? <p key={k} className="ami-sheet__rnd"><strong>{s.label}:</strong> {s.text}{s.count && ` ${s.count}`}</p> : <p key={k} className="ami-sheet__note">{s.text}</p>))}
      </section>)}
      {r.after.length > 0 && <section><h2>When the crochet is done</h2>{r.after.map((s, k) => <p key={k}>{s.kind === 'round' ? `${s.label}: ` : ''}{s.text}</p>)}</section>}
    </div>
  );
}
export const ChartPaper = ({ params, title, pattern, terms }: Pick<ShapeFacts, 'params' | 'title'> & { pattern: Pattern; terms: Terms }) => <div className="ami-sheet"><style>{'@page { margin: 14mm; }'}</style><ChartSheet pattern={pattern} params={params} terms={terms} title={title} note={CHART_NOTE} /></div>;
