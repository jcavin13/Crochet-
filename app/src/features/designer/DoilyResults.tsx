/** What the doily comes to: how it lies, the written pattern, the chart with its table of rounds, and the sheets to print. */
import { PatternPanel, readText } from '@/app/PatternToRead';
import { MOTIFS, type GenerateResult } from '@/core/generate';
import type { Pattern } from '@/core/graph';
import type { ParamSet } from '@/core/params';
import { ChartSheet } from '@/features/chart/ChartSheet';
import { ChartView } from '@/features/chart/ChartView';
import { SymmetryPanel } from '@/features/symmetry/SymmetryPanel';
import { useCopy, type Terms } from '@/store';
import { Button, Icon, Slider } from '@/ui';
import { copyText, FlatTable } from './parts';
import type { DesignYarn } from './yarn';

export const cm = (mm: number) => `${(mm / 10).toFixed(1)} cm`;
export const titleOf = (text: string): string => /^title: (.*)$/m.exec(text)?.[1] ?? 'Doily';

/** How the whole doily lies, as sure as its least sure round. `bad`: some round cups or ruffles that was not meant to; `missed`: none does, although it was asked for. */
export function lying(result: Pick<GenerateResult, 'rounds'>): { words: string; bad: boolean; missed: boolean } {
  return { ...lies(result), missed: result.rounds.some((r) => r.aim !== 'flat') && !result.rounds.some((r) => r.class === 'cup' || r.class === 'ruffle') };
}
function lies(result: Pick<GenerateResult, 'rounds'>): { words: string; bad: boolean } {
  const off = result.rounds.filter((r) => r.class === 'cup' || r.class === 'ruffle'), stray = off.filter((r) => r.aim !== r.class);
  if (stray.length) return { words: stray[stray.length - 1].class === 'cup' ? 'cups' : 'ruffles', bad: true };
  if (off.length) return { words: off[off.length - 1].class === 'cup' ? 'Stands up as a bowl' : 'Flat, with a ruffled edge', bad: false };
  if (result.rounds.some((r) => r.class === 'flat' && r.afterBlocking)) return { words: 'Lies flat after blocking', bad: false };
  if (result.rounds.some((r) => r.class === 'flat' && r.slackOnly)) return { words: 'Lies flat, with loose loops', bad: false };
  return { words: 'Lies flat', bad: false };
}
export const roundsOf = (n: number) => `${n} round${n === 1 ? '' : 's'}`;
export const sizeLine = (r: GenerateResult) => `${roundsOf(r.stats.rounds)} · about ${cm(r.stats.diameterMm)}`;

interface Shown { result: GenerateResult; params: ParamSet; text: string; terms: Terms; yarn: DesignYarn; repeats?: number }

/** Short words of the doilies that the shared list does not have. */
const words = (terms: Terms): [string, string][] => { const dc = terms === 'UK' ? 'tr' : 'dc', reverse = terms === 'UK' ? 'rdc' : 'rsc'; return [
  ['pc', `popcorn: 5 ${dc} in the same place (or as many as it says), then the first and the last joined so that they stand out`],
  ['cl', `cluster: 3 ${dc} in the same place (or as many as it says), closed together at the top`],
  [reverse, `reverse ${terms === 'UK' ? 'double' : 'single'} crochet (crab stitch): the same stitch, worked backwards`],
]; };

function Facts({ result, params, yarn, repeats }: Shown) {
  const how = lying(result);
  return (<>
    <dl className="ds-facts">
      <dt>Size</dt><dd><strong>About {cm(result.stats.diameterMm)} across</strong> (estimated, not measured)</dd>
      <dt>Rounds</dt><dd>{result.stats.rounds}, with {result.stats.stitches.toLocaleString()} stitches{repeats ? `, ${repeats} repeats around` : ''}</dd>
      <dt>Yarn and hook</dt><dd>{params.label}</dd>
      <dt>Yarn needed</dt><dd>{yarn.value} ({yarn.hint}). More about it is under “Yarn”.</dd>
      <dt>It lies</dt><dd>{how.bad ? `not flat: it ${how.words}` : how.words.replace(/^Lies /, '').toLowerCase()}</dd>
    </dl>
    <p className="ds-small">Sizes come from usual stitch sizes for this yarn. Make a swatch if the size matters.</p>
  </>);
}

export function Written({ ready, waiting, tried = 0, ...s }: Shown & { ready: boolean; waiting: boolean; /** designs tried so far for the next one */ tried?: number }) {
  const problems = s.result.diagnostics.length;
  return (
    <PatternPanel text={s.text} ready={ready} checked="Checked: every round counts out" words={words(s.terms)}
      draft={waiting ? { badge: 'Working it out…', note: `This is still the doily before. The new one is being worked out: a large one can take a minute or more.${tried > 1 ? ` ${tried} designs were tried so far.` : ''}` }
        : problems ? { badge: `${problems} problem${problems > 1 ? 's' : ''}`, note: 'The pattern has a problem: its rounds do not add up. Try another number for one of them.' }
          : { badge: 'The doily before', note: 'This is an earlier doily, not the one with your present settings.' }}
      terms={s.terms} termsPage="doily" onCopy={() => copyText(s.text)}
      needs={{ now: `about ${cm(s.result.stats.diameterMm)}, ${s.yarn.value}`, body: <Facts {...s} /> }} />
  );
}

export interface ChartTabProps {
  result: GenerateResult; params: ParamSet; /** what is drawn */ pattern?: Pattern;
  /** rounds of the pattern before the first of the design: the chain in the middle of an oval */ shift: number;
  /** the last round that is drawn, from 0 */ upto?: number; onUpto: (round: number) => void;
  /** the stitch that is marked */ highlight?: number;
  /** a round is chosen, from 0 */ onPick: (round: number) => void;
  /** leads to the round among the settings */ change?: { round: number; go: () => void };
}
export function ChartTab({ result, params, pattern, shift, upto, onUpto, highlight, onPick, change }: ChartTabProps) {
  const copy = useCopy(), total = result.rounds.length, last = Math.min(upto ?? total - 1, total - 1), at = result.rounds[last];
  const pick = (then: (round: number) => void) => (r: number) => then(Math.max(0, r - shift));
  if (!pattern) return <p className="ds-small">This design could not be written out as a pattern; see the notes under the picture.</p>;
  return (<>
    <div className="dl-chart">
      <ChartView pattern={pattern} params={params} showFlatness uptoRound={last < total - 1 ? last + shift : undefined} highlightNode={highlight} onRoundClick={pick(onPick)} />
    </div>
    {total > 0 && <Slider label="Build it up" min={1} max={total} value={last + 1} onChange={(v) => onUpto(v - 1)}
      format={(v) => `round ${v} of ${total}${at ? ` · ${copy(MOTIFS[at.motif].label)} · ${cm(2 * at.r)}` : ''}`} />}
    {(last < total - 1 || change) && <div className="dl-btns">
      {last < total - 1 && <Button size="sm" onClick={() => onUpto(total - 1)}>Show all rounds</Button>}
      {change && <Button size="sm" icon="edit" onClick={change.go}>Change round {change.round}</Button>}
    </div>}
    <section className="dl-part" aria-label="How each round lies">
      <h3>How each round lies</h3>
      <p className="ds-small">Tap a round to see the doily up to it.</p>
      <div className="dl-table"><FlatTable result={result} onPick={onPick} /></div>
    </section>
    <section className="dl-part" aria-label="Repeats and mirror lines">
      <h3>Repeats and mirror lines</h3>
      <SymmetryPanel pattern={pattern} compact onSelectRound={pick(onUpto)} />
    </section>
  </>);
}

/** The notes on rounds that cup or ruffle and were not meant to, or were meant to and do not. */
export function graveOf(result: Pick<GenerateResult, 'rounds' | 'warnings'>): string[] {
  const { missed } = lying(result), stray = new Set(result.rounds.filter((r) => (r.class === 'cup' || r.class === 'ruffle' ? r.aim !== r.class : missed && r.aim !== 'flat')).map((r) => `Rnd ${r.number} `));
  return result.warnings.filter((w) => stray.has(/^Rnd \d+ /.exec(w)?.[0] ?? ''));
}
/** So many of them stand under the picture without being asked for. */
const IN_SIGHT = 2;
/** What there is to know about how it lies: the grave ones in sight, the others on request. */
export function LieNotes({ list, grave }: { list: readonly string[]; grave: readonly string[] }) {
  const seen = grave.slice(0, IN_SIGHT), rest = list.filter((w) => !seen.includes(w));
  return (<>
    {seen.length > 0 && <NoteList list={seen} />}
    {rest.length > 0 && <details className="dl-lie">
      <summary><Icon name="alert" size={17} /> <span>{rest.length === 1 ? (seen.length ? 'One more note' : 'A note') : `${rest.length} ${seen.length ? 'more ' : ''}notes`} on how it lies <span className="ds-more">Read</span></span></summary>
      <NoteList list={rest} />
    </details>}
  </>);
}
export function NoteList({ list }: { list: readonly string[] }) {
  const copy = useCopy();
  return <ul className="dz-warn">{list.map((w, i) => <li key={i}><Icon name="alert" size={16} /> <span>{copy(w)}</span></li>)}</ul>;
}

/* ---- on paper ---- */
export function PatternSheet({ picture, ...s }: Shown & { picture: string }) {
  const r = readText(s.text), copy = useCopy(), title = titleOf(s.text), how = lying(s.result);
  return (
    <div className="dl-sheet"><style>{'@page { margin: 14mm; }'}</style>
      <div className="dl-sheet__top">{picture && <img src={picture} alt="" />}
        <div><h1>{title}</h1>
          <p><strong>About {cm(s.result.stats.diameterMm)} across, {roundsOf(s.result.stats.rounds)}.</strong> {how.bad ? `It ${how.words}: see the notes.` : `${how.words}.`}</p>
          <p>{s.params.label}. Yarn: {s.yarn.value}.</p>
          <p>Size and yarn are estimates from usual stitch sizes: make a swatch. Written in {s.terms} terms.</p></div></div>
      {r.before.map((t) => <p key={t} className="dl-sheet__note">{t}</p>)}
      {r.parts.map((p, i) => <section key={i}>
        {p.lead.map((t) => <p key={t} className="dl-sheet__note">{t}</p>)}{p.name && <h2>{p.name}</h2>}
        {p.steps.map((x, k) => <p key={k} className={x.kind === 'note' ? 'dl-sheet__note' : 'dl-sheet__rnd'}>{x.kind === 'round' && <strong>{x.label}: </strong>}{x.text}{x.count && ` ${x.count}`}</p>)}
      </section>)}
      {r.after.length > 0 && <section><h2>When the crochet is done</h2>{r.after.map((x, k) => <p key={k}>{x.text}</p>)}</section>}
      {s.result.warnings.length > 0 && <section><h2>How it lies</h2><ul>{s.result.warnings.map((w, i) => <li key={i}>{copy(w)}</li>)}</ul></section>}
    </div>
  );
}
export const ChartPaper = ({ result, pattern, params, text, terms }: Pick<Shown, 'result' | 'params' | 'text' | 'terms'> & { pattern?: Pattern }) => (pattern
  ? <div className="dl-sheet"><style>{'@page { margin: 14mm; }'}</style><ChartSheet pattern={pattern} params={params} terms={terms} title={titleOf(text)} note={`Begin in the middle. ${roundsOf(result.stats.rounds)}, about ${cm(result.stats.diameterMm)} across.`} /></div> : null);
