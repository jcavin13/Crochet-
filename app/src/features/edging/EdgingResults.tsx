/** What the edging comes to: the notes on it, the written pattern, the chart with the check of every row, the 3D view, and the sheets to print. */
import { lazy, Suspense, useState } from 'react';
import { PatternPanel, readText, type ReadStep, type ReadText } from '@/app/PatternToRead';
import type { EdgingResult } from '@/core/edging';
import type { Pattern } from '@/core/graph';
import type { ParamSet } from '@/core/params';
import { ChartSheet } from '@/features/chart/ChartSheet';
import { ChartView } from '@/features/chart/ChartView';
import { copyText } from '@/features/designer/DoilyDesigner';
import { formatLength, type DesignYarn } from '@/features/designer/yarn';
import type { Terms } from '@/store';
import { Badge, Button, Icon, SegmentedControl, ShapeBadge } from '@/ui';
import { cm, count, isWhole, lying, notesOf, pct, titleOf } from './swatch';

const SimView = lazy(() => import('@/features/sim/SimView').then((m) => ({ default: m.SimView })));
type Copy = (s: string) => string;
export interface Shown { result: EdgingResult; params: ParamSet; text: string; terms: Terms; yarn: DesignYarn; copy: Copy }

/** "3 rows · 11.8 × 1.1 cm": it has to fit beside the little picture too; which is which stands under "What it takes" */
export const sizeLine = ({ stats: s }: EdgingResult): string => `${count(s.rows, 'row')} · ${(s.lengthMm / 10).toFixed(1)} × ${cm(s.depthMm)}`;
/** What a repeat is called where the length is chosen. */
const repeats = (n: number, { crosswise, kind }: EdgingResult['spec']) => count(n, crosswise && kind === 'edging' ? 'shape' : 'repeat');
/** What the few repeats of the picture and of the chart are a part of; nothing, if they are all there is. */
export function partOf(swatch: EdgingResult, result: EdgingResult): string | undefined {
  const s = swatch.stats, w = result.stats;
  if (isWhole(swatch, result)) return undefined;
  return s.sides ? 'A small frame, to show the corners' : `${s.repeats} of ${repeats(w.repeats, result.spec)}`;
}

/* ---- what there is to know ---- */
/** So many of them stand under the picture without being asked for. */
const IN_SIGHT = 2;
/** What the check of the notation says is no fault of the edging: it stands with the others, on request. */
const isGrave = (w: string) => !w.startsWith('Compiler ') || w.startsWith('Compiler error');
export function Warnings({ list, copy, onRows }: { list: readonly string[]; copy: Copy; /** to the check of every row */ onRows?: () => void }) {
  const seen = list.filter(isGrave).slice(0, IN_SIGHT), rest = list.filter((w) => !seen.includes(w));
  return (<>
    {seen.length > 0 && <NoteList list={seen} copy={copy} />}
    {rest.length > 0 && <details className="eg-more">
      <summary><Icon name="alert" size={17} /> <span>{rest.length === 1 ? (seen.length ? 'One more note' : 'A note') : `${rest.length} ${seen.length ? 'more ' : ''}notes`} on this pattern <span className="ds-more">Read</span></span></summary>
      <NoteList list={rest} copy={copy} />
    </details>}
    {seen.length > 0 && onRows && <p className="ds-small"><button type="button" className="dz-link tap-text" onClick={onRows}>See every row and its length</button></p>}
  </>);
}
export const NoteList = ({ list, copy }: { list: readonly string[]; copy: Copy }) => <ul className="dz-warn">{list.map((w, i) => <li key={i}><Icon name="alert" size={16} /> <span>{copy(w)}</span></li>)}</ul>;

/** What a premade design is, and what else to know about this edging: one line, the whole of it on request. */
export function About({ blurb, notes, copy }: { blurb?: string; notes: readonly string[]; copy: Copy }) {
  const all = [...(blurb ? [blurb] : []), ...notes].map(copy); if (!all.length) return null;
  return <details className="eg-about"><summary><span>{all[0]}</span> <span className="ds-more">More</span></summary>{all.map((t) => <p key={t}>{t}</p>)}</details>;
}

/* ---- the pattern ---- */
/** "Rows 3-21 (odd): …", as a crosswise edging has them, is a row like the others. */
const eachOther = (s: ReadStep): ReadStep => {
  const m = s.kind === 'line' ? /^(Rows [\d-]+ \((?:odd|even)\)): (.*?)(?: (\([^()]*\)))?$/.exec(s.text) : null;
  return m ? { kind: 'round', label: m[1], text: m[2], ...(m[3] ? { count: m[3] } : {}) } : s;
};
/** The text to be read, its rows under their own name. */
export const rowsText = (text: string): ReadText => { const r = readText(text); return { ...r, parts: r.parts.map((p, i) => ({ ...p, ...(i === 0 && p.name === undefined ? { name: 'The rows', make: 1 } : {}), steps: p.steps.map(eachOther) })) }; };
/** Short words of the edgings that the shared list does not have. */
export const words = (terms: Terms): [string, string][] => { const uk = terms === 'UK', dc = uk ? 'tr' : 'dc', reverse = uk ? 'rdc' : 'rsc'; return [
  ['pc', `popcorn: 5 ${dc} in the same place (or as many as it says), then the first and the last joined so that they stand out`],
  ['cl', `cluster: 3 ${dc} in the same place (or as many as it says), closed together at the top`],
  [reverse, `reverse ${uk ? 'double' : 'single'} crochet (crab stitch): the same stitch, worked backwards`],
  ['roll', 'roll stitch (bullion): the yarn wound round the hook as often as it says, then drawn through all the loops at once'],
  ['knot', 'knot stitch (Solomon’s knot): a loop drawn out long and closed with a small stitch'],
]; };

function Facts({ result, params, yarn }: Shown) {
  const s = result.stats, how = lying(result);
  return (<>
    <dl className="ds-facts">
      <dt>Length</dt><dd><strong>{cm(s.lengthMm)}</strong> (estimated), on a chain of {s.chains}</dd>
      <dt>Depth</dt><dd>{cm(s.depthMm)}, {count(s.rows, 'row')}</dd>
      <dt>Repeat</dt><dd>{s.repeatWidth} {result.spec.crosswise ? 'rows' : 'stitches'}, {cm(s.repeatMm)}; {repeats(s.repeats, result.spec)}</dd>
      <dt>Yarn and hook</dt><dd>{params.label}</dd>
      <dt>Yarn needed</dt><dd>{yarn.value} ({yarn.hint}){s.yarnPerRepeatM > 0 && `, ${formatLength(s.yarnPerRepeatM, yarn.units)} for a repeat`}</dd>
      <dt>It lies</dt><dd>{how.bad ? `not flat: it ${how.words}` : 'flat'}</dd>
    </dl>
    <p className="ds-small">Sizes come from usual stitch sizes for this yarn. Make a swatch if the length matters.</p>
  </>);
}
/** Every row explained, folded: the rows themselves stand above. */
const InWords = ({ result, copy }: Pick<Shown, 'result' | 'copy'>) => (result.rows.length ? <details className="ptr-fold eg-words"><summary><b>Row by row</b> <span>what each row does</span></summary>
  <ol className="ptr-fold__body eg-explain">{result.rows.map((r) => <li key={r.number}>{copy(r.explain)}</li>)}</ol></details> : null);

export function Written({ ready, waiting, ...s }: Shown & { ready: boolean; waiting: boolean }) {
  const { result, text, copy } = s, n = result.diagnostics.length;
  return (
    <PatternPanel text={text} read={rowsText(text)} words={words(s.terms)} ready={ready} checked={n ? `Checked, with ${count(n, 'note')}` : 'Checked: every row counts out'}
      draft={waiting ? { badge: 'Working it out…', note: 'This is still the edging before.' } : { badge: 'The edging before', note: 'This is an earlier edging, not the one with your present settings.' }}
      terms={s.terms} termsPage="edging" onCopy={() => copyText(text)}
      needs={{ now: `${cm(result.stats.lengthMm)}, ${s.yarn.value}`, body: <Facts {...s} /> }}
      safety={result.notes.length > 0 && <div className="eg-notes">{result.notes.map((x) => <p key={x}>{copy(x)}</p>)}</div>}>
      <InWords result={result} copy={copy} />
    </PatternPanel>
  );
}

/* ---- the chart ---- */
/** More rows than this are shown on request (a crosswise edging has two for every shape). */
const MANY = 14;
function RowCheck({ result, copy }: Pick<Shown, 'result' | 'copy'>) {
  const [all, setAll] = useState(false), { rows } = result, off = rows.filter((r) => r.class !== 'flat'), shown = all || rows.length <= MANY ? rows : [...rows.slice(0, 8), ...rows.slice(8).filter((r) => r.class !== 'flat').slice(0, 6)];
  return (
    <section className="eg-part" aria-label="Whether every row keeps the length" id="eg-check">
      <h3>Whether every row keeps the length</h3>
      <p className="ds-small">{off.length ? `${count(off.length, 'row')} of ${rows.length} ${off.length === 1 ? 'does' : 'do'} not.` : 'They all do.'} Each row against the strip’s length (a chain that bridges a skipped stitch counts as one). Within ±10 % it keeps the length; a scalloped free edge may be longer, because the fullness goes into its scallops.</p>
      <div className="eg-table"><table className="dz-table">
        <thead><tr><th scope="col">Row</th><th scope="col">What it is</th><th scope="col">Shape</th><th scope="col" className="dz-num-col">Length</th></tr></thead>
        <tbody>{shown.map((r) => (
          <tr key={r.number}><td>{r.number}</td><td><span className="dz-motif">{copy(r.summary)}{r.auto ? <Badge tone="outline">added</Badge> : null}</span></td>
            <td><ShapeBadge shape={r.class}>{r.class === 'flat' ? 'flat' : r.class === 'ruffle' ? 'waves' : 'pulls in'}</ShapeBadge></td><td className="dz-num-col">{r.number === 1 ? 'base' : pct(r.e)}</td></tr>
        ))}</tbody>
      </table></div>
      {rows.length > MANY && <Button size="sm" variant="ghost" onClick={() => setAll(!all)}>{all ? 'Show fewer rows' : `Show all ${rows.length} rows`}</Button>}
    </section>
  );
}
/** Under the chart of a few repeats: what it is, and what the pattern works. */
function caption(swatch: EdgingResult, { spec, stats: w }: EdgingResult): string {
  const s = swatch.stats, n = repeats(s.repeats, spec);
  if (spec.crosswise) return `Chart of ${n} (${s.rows} rows across a band of ${s.foundation} sts); the pattern works ${w.sides ? `${w.sides[0]} × ${w.sides[1]} a side, the corners turned in short rows` : w.repeats}.`;
  if (s.sides) return `Chart of a small frame (${s.sides[0]} × ${s.sides[1]} repeats a side, each row turned at the four mitred corners); the pattern works ${w.sides?.[0]} × ${w.sides?.[1]}.`;
  return `Chart of ${n} (${s.foundation} sts); the pattern works ${w.repeats}.`;
}
export function ChartTab({ result, swatch, pattern, params, copy, whole, onWhole }: Pick<Shown, 'result' | 'params' | 'copy'> & { swatch: EdgingResult; /** the whole edging */ pattern?: Pattern; whole: boolean; onWhole: (on: boolean) => void }) {
  const part = partOf(swatch, result) !== undefined, full = (whole || !part) && !!pattern, drawn = full ? pattern : swatch.pattern;
  return (<>
    {!drawn ? <p className="ds-small">This design could not be written out as a pattern; see the notes under the picture.</p> : <>
      {part && <SegmentedControl<'few' | 'whole'> label="How much of it" value={whole ? 'whole' : 'few'} onChange={(v) => onWhole(v === 'whole')} options={[{ value: 'few', label: swatch.stats.sides ? 'A small frame' : 'A few repeats' }, { value: 'whole', label: result.stats.sides ? 'The whole frame' : 'The whole length' }]} />}
      <div className="eg-chart"><ChartView key={full ? 'whole' : 'few'} pattern={drawn} params={params} /></div>
      <p className="ds-small">{full ? `Chart of the whole ${result.spec.kind}: ${repeats(result.stats.repeats, result.spec)}, ${cm(result.stats.lengthMm)}.${part ? ' Zoom in to see the stitches.' : ''}` : caption(swatch, result)}{result.spec.crosswise && ' It is drawn upright, as it is worked: the straight side is at one side of the chart.'}</p>
    </>}
    {result.rows.length > 0 && <RowCheck result={result} copy={copy} />}
  </>);
}

export function In3D({ swatch, params }: { swatch: EdgingResult; params: ParamSet }) {
  if (!swatch.pattern) return <p className="ds-small">There is no 3D view of this design: its pattern could not be written.</p>;
  return (<>
    <p className="ds-small">{swatch.stats.sides ? 'The small frame of the chart' : repeats(swatch.stats.repeats, swatch.spec)}, blocked: pinned out flat from the chart. It is an estimate, not a photograph.</p>
    <div className="eg-sim"><Suspense fallback={<p className="ds-small">Loading the 3D view…</p>}><SimView pattern={swatch.pattern} params={params} blocked controls /></Suspense></div>
  </>);
}

/* ---- before one begins, and on paper ---- */
export function BeforeYouStart({ result, params, copy }: Pick<Shown, 'result' | 'params' | 'copy'>) {
  const s = result.stats, how = lying(result);
  return (<>
    <p>{s.sides ? 'The strip round the cloth is about' : 'About'} {cm(s.lengthMm)} long and {cm(s.depthMm)} deep in {params.label}. That is an estimate from usual stitch sizes: make a swatch if the length matters.</p>
    {how.bad ? <p><strong>It does not lie flat: it {how.words}.</strong></p> : <p>It lies flat.</p>}
    {result.warnings.some(isGrave) && <NoteList list={result.warnings.filter(isGrave)} copy={copy} />}
    {notesOf(result).map((n) => <p key={n}>{copy(n)}</p>)}
  </>);
}
export function PatternSheet({ picture, part, ...s }: Shown & { picture: string; part?: string }) {
  const { result, text, copy } = s, r = rowsText(text), how = lying(result), w = result.stats;
  return (
    <div className="eg-sheet"><style>{'@page { margin: 14mm; }'}</style>
      <h1>{titleOf(text)}</h1>
      <p><strong>{w.sides ? 'The strip round the cloth is about' : 'About'} {cm(w.lengthMm)} long and {cm(w.depthMm)} deep, {count(w.rows, 'row')}, {repeats(w.repeats, result.spec)}.</strong> {how.bad ? `It ${how.words}: see the notes.` : 'It lies flat.'}</p>
      <p>{s.params.label}. Yarn: {s.yarn.value}. Size and yarn are estimates from usual stitch sizes: make a swatch. Written in {s.terms} terms.</p>
      {picture && <figure><img src={picture} alt="" />{part && <figcaption>{part}</figcaption>}</figure>}
      {notesOf(result).map((n) => <p key={n} className="eg-sheet__note">{copy(n)}</p>)}
      {r.before.map((t) => <p key={t} className="eg-sheet__note">{t}</p>)}
      {r.parts.map((p, i) => <section key={i}><h2>{p.name ?? 'The rows'}</h2>
        {p.lead.map((t) => <p key={t} className="eg-sheet__note">{t}</p>)}
        {p.steps.map((x, k) => <p key={k} className={x.kind === 'note' ? 'eg-sheet__note' : 'eg-sheet__row'}>{x.kind === 'round' && <strong>{x.label}: </strong>}{x.text}{x.count && ` ${x.count}`}</p>)}
      </section>)}
      {r.after.map((x, k) => <p key={k}>{x.text}</p>)}
      {result.warnings.length > 0 && <section><h2>Notes</h2><ul>{result.warnings.map((x, i) => <li key={i}>{copy(x)}</li>)}</ul></section>}
    </div>
  );
}
export function ChartPaper({ result, swatch, params, text, terms }: Pick<Shown, 'result' | 'params' | 'text' | 'terms'> & { swatch: EdgingResult }) {
  if (!swatch.pattern) return null;
  return <div className="eg-sheet"><style>{'@page { margin: 14mm; }'}</style><ChartSheet pattern={swatch.pattern} params={params} terms={terms} title={titleOf(text) ?? 'Edging'} note={`${partOf(swatch, result) ? `${caption(swatch, result)} ` : ''}About ${cm(result.stats.lengthMm)} long and ${cm(result.stats.depthMm)} deep.`} /></div>;
}
