/** What the mandala comes to: the picture, the written pattern, the chart, the yarn, how it lies, and the sheets to print. */
import { useMemo, useState, type ReactNode } from 'react';
import { PatternPanel, readText } from '@/app/PatternToRead';
import { chartToSvg, DEFAULT_COLORS, type ChartLayout } from '@/core/chart';
import { MOTIFS } from '@/core/generate';
import type { MandalaResult } from '@/core/generate/mandala';
import type { Pattern } from '@/core/graph';
import type { ParamSet } from '@/core/params';
import { formatLength, formatMass } from '@/core/yarn';
import { ChartSheet } from '@/features/chart/ChartSheet';
import { ChartView, getChartLayout } from '@/features/chart/ChartView';
import { SymmetryPanel } from '@/features/symmetry/SymmetryPanel';
import { YarnPanel } from '@/features/yarn/YarnPanel';
import { useCopy, type Terms } from '@/store';
import { Button, Icon, SegmentedControl, Slider } from '@/ui';
import { FlatTable, copyText } from '../DoilyDesigner';
import type { DesignYarn } from '../yarn';
import type { MandalaDesign } from './designs';
import { byRound, roundsIn, runsOf, type Coloured } from './live';
import { RingPreview, ringScale, type RingRound } from './RingPreview';
import { careWords, cm, inShort, many, notesOf } from './words';
import type { MandalaState } from './state';

export type MandalaTab = 'change' | 'pattern' | 'chart' | 'yarn' | 'flat';
export type View = 'rings' | 'chart';
export const Wait = () => <p className="ds-small" role="status">Working it out…</p>;
const NOT_WRITTEN = 'This design could not be written out as a pattern, so there is no chart of it.';

/* ---- the piece ---- */
/** The chart as a still picture, whole, in the colours of the settings. The stitches are laid out once: other colours only paint them anew. */
export function StillChart({ pattern, params, colours, label }: { pattern: Pattern; params: ParamSet; colours: Coloured; label: string }) {
  const layout = useMemo<ChartLayout>(() => getChartLayout(pattern, params), [pattern, params]), dress = `${colours.keys.join()} ${colours.hexes.join()}`;
  const src = useMemo(() => {
    const at = pattern.graph.nodes, yarn = new Set(colours.keys).size > 1 ? { colorOf: (id: number) => colours.keys[at[id]?.round ?? -1], palette: colours.palette.map((c) => ({ key: c.key, name: c.name, hex: c.hex })) } : undefined;
    return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(chartToSvg(layout, { legend: false, showLabels: false, showFlatness: false, scale: 12, colors: DEFAULT_COLORS, ...(yarn ? { yarn } : {}) }))}`;
  }, [layout, pattern, dress]); // eslint-disable-line react-hooks/exhaustive-deps
  return <img className="mz-still" src={src} alt={label} />;
}
export function Picture({ view, rings, mark, pattern, params, colours, name }: { view: View; rings: RingRound[]; /** rounds that are being changed */ mark?: readonly [number, number]; pattern?: Pattern; params: ParamSet; colours: Coloured; name: string }) {
  return (
    <div className="mz-stage" data-view={view}>
      {view === 'rings' ? <RingPreview rounds={rings} mark={mark} label={`${name}, its rounds in their colours`} />
        : pattern ? <StillChart pattern={pattern} params={params} colours={colours} label={`Chart of ${name}`} /> : <p className="ds-small">{NOT_WRITTEN}</p>}
    </div>
  );
}

/* ---- the pattern ---- */
/** The letters mean nothing until somebody has said so. */
const Letters = ({ colours }: { colours: Coloured }) => (new Set(colours.keys).size > 1 ? <p className="ds-small">The letter after the number of a round is its colour. It stays until the next letter.</p> : null);
/** What has to be known before the first round. */
export const BeforeYouStart = ({ result, params }: { result: MandalaResult; params: ParamSet }) => (<>
  <p><strong>Estimated:</strong> {cm(result.stats.diameterMm)} across in {params.label}. The size comes from usual stitch sizes; yours may differ, so make a swatch if it matters.</p>
  {result.used.length > 1 && <p>Colours: {result.used.map((c) => `${c.name} (${c.key})`).join(', ')}. The letter after the number of a round is its colour. It stays until the next letter.</p>}
  {careWords(result) && <p>{careWords(result)}. The tab “Flatness” says which.</p>}
</>);

export function Written({ result, text, terms, params, yarn, colours, design, now, earlier, problems, bowl }: { result: MandalaResult; /** in the terms chosen */ text: string; terms: Terms; params: ParamSet; yarn: DesignYarn; colours: Coloured; design?: MandalaDesign; now: boolean; /** stopped, or cannot be made: this is one from before */ earlier: boolean; problems: number; bowl: boolean }) {
  const copy = useCopy();
  return (
    <PatternPanel text={text} ready={now} checked="Checked: every round counts out" terms={terms} termsPage="mandala" onCopy={() => copyText(text)}
      draft={problems ? { badge: many(problems, 'problem'), note: 'The pattern has a problem: its rounds do not add up. Another number of repeats, or another round, may do better.' } : earlier ? { badge: 'An earlier design', note: 'This is not the pattern of your settings: that one has not been made.' } : { badge: 'Working it out…', note: 'This is not yet the pattern of your settings: the new one is being worked out.' }}
      threads={result.used.map((c) => ({ mark: c.key, name: c.name, hex: c.hex }))}
      needs={{ now: `${yarn.value}, ${cm(result.stats.diameterMm)}`, body: (
        <dl className="ds-facts">
          <dt>Size</dt><dd><strong>{inShort(result, bowl).join('')}</strong>. Estimated, not measured.</dd>
          <dt>Yarn</dt><dd>{params.label}. {yarn.value} ({yarn.hint}), without spare yarn. How much of each colour is under “Yarn”.</dd>
          <dt>Work</dt><dd>{many(result.stats.rounds, 'round')}, {result.stats.stitches.toLocaleString()} stitches</dd>
          {design && <><dt>Design</dt><dd>{copy(design.preset.blurb)}{design.recipe && ` (${design.recipe})`}</dd></>}
        </dl>
      ) }}
      safety={<Letters colours={colours} />} />
  );
}

/* ---- the chart ---- */
/** The large chart to move about in, or the rings, built up round by round. */
export function Chart({ result, pattern, params, rings, colours, at, onAt, highlight, onRound, onChange }: {
  result: MandalaResult; pattern?: Pattern; params: ParamSet; rings: RingRound[]; colours: Coloured;
  /** drawn up to this round, from 0 */ at: number; onAt: (i: number) => void; highlight?: number; /** a round tapped on the chart */ onRound: (i: number) => void;
  /** to the settings of the round it is drawn up to */ onChange?: () => void;
}) {
  const copy = useCopy(), [view, setView] = useState<View>('chart'), total = result.rounds.length, r = result.rounds[at];
  // (the colours of the settings on the chart too, as on the picture)
  const yarn = useMemo(() => (pattern && new Set(colours.keys).size > 1 ? { colorOf: (id: number) => colours.keys[pattern.graph.nodes[id]?.round ?? -1], palette: colours.palette.filter((c) => colours.keys.includes(c.key)) } : undefined), [pattern, colours]);
  return (<>
    <SegmentedControl<View> label="What to build up" className="mz-left" value={view} onChange={setView} options={[{ value: 'chart', label: 'Chart' }, { value: 'rings', label: 'Colour rings' }]} />
    <Slider label="Build-up" min={1} max={Math.max(1, total)} value={at + 1} onChange={(v) => onAt(v - 1)}
      format={(v) => `round ${v} of ${total}`} hint={r && `${copy(MOTIFS[r.motif].label)}, ${cm(2 * r.r)} across`} />
    {view === 'rings' ? <div className="mz-stage mz-stage--tall"><RingPreview rounds={rings} upto={at} label={`The rings up to round ${at + 1}`} /></div>
      : pattern ? <div className="mz-chart"><ChartView pattern={pattern} params={params} showFlatness={false} yarn={yarn} uptoRound={at} highlightNode={highlight} onRoundClick={onRound} /></div>
        : <p className="ds-small">{NOT_WRITTEN}</p>}
    {r && onChange && <Button size="sm" icon="edit" className="mz-left" onClick={onChange}>Change round {at + 1}</Button>}
    <p className="ds-small">{runsOf(colours.keys).length > 1 ? `${byRound(colours.keys, colours.palette)}.` : ''}</p>
  </>);
}

/* ---- yarn ---- */
export function Yarn({ result, pattern, params, yarn, colours }: { result: MandalaResult; pattern?: Pattern; params: ParamSet; yarn: DesignYarn; colours: Coloured }) {
  const labels = useMemo(() => Object.fromEntries(result.used.map((c) => [c.key, { label: `${c.key} · ${c.name}`, css: c.hex }])), [result]);
  return (<>
    <section className="mz-stack" aria-label="Yarn for each colour">
      <h3 className="ds-h2">For each colour</h3>
      <ul className="mz-bycolor">
        {result.byColor.map((c) => (
          <li key={c.key}>
            <i style={{ background: c.hex }} aria-hidden="true" />
            <span className="mz-bycolor__name">{c.key} · {c.name}</span>
            <span className="mz-bycolor__rnds small muted">{c.rounds.length === 1 ? 'round' : 'rounds'} {roundsIn(colours.keys, c.key)}</span>
            <span className="mz-bycolor__m">{formatLength(c.meters, yarn.units)}</span>
            <span className="mz-bycolor__g small muted">{formatMass(c.grams, yarn.units)}</span>
          </li>
        ))}
      </ul>
      <p className="ds-small">Estimated, not measured, without spare yarn. Below it is counted with some to spare, in balls.</p>
    </section>
    {pattern && <YarnPanel pattern={pattern} params={params} defaultOpen title={null} colorLabels={labels} />}
  </>);
}

/* ---- how it lies ---- */
export function Flat({ result, pattern, colours, mode, onRound, onBuildUp }: { result: MandalaResult; pattern?: Pattern; colours: Coloured; mode: MandalaState['mode']; /** a row of the table */ onRound: (i: number) => void; /** a round of the repeats */ onBuildUp: (i: number) => void }) {
  const copy = useCopy(), { trouble, know } = notesOf(result, mode), all = [...trouble, ...know];
  return (<>
    {all.length > 0 && <ul className="dz-warn">{all.map((w, i) => <li key={i}><Icon name={i < trouble.length ? 'alert' : 'info'} size={16} /> <span>{copy(w)}</span></li>)}</ul>}
    <div className="mz-table"><FlatTable result={result} colors={colours.hexes} onPick={onRound} /></div>
    {pattern && <SymmetryPanel pattern={pattern} compact onSelectRound={onBuildUp} />}
  </>);
}

/** Under the picture: what is wrong, whole; what is only good to know, in one line that leads to it. */
export function Notes({ result, mode, onMore }: { result: MandalaResult; mode: MandalaState['mode']; onMore: () => void }) {
  const copy = useCopy(), { trouble, know } = notesOf(result, mode), care = careWords(result);
  if (!trouble.length && !know.length) return null;
  return (<>
    {trouble.length > 0 && <ul className="dz-warn" role="status">{trouble.map((w, i) => <li key={i}><Icon name="alert" size={16} /> <span>{copy(w)}</span></li>)}</ul>}
    {know.length > 0 && <p className="mz-know"><Icon name="info" size={16} /> <span>{care ? `${care}.` : `${many(know.length, 'note')} on its rounds.`} <button type="button" className="ds-link tap-text" onClick={onMore}>See which</button></span></p>}
  </>);
}

/* ---- on paper ---- */
/** The rings with the letter of the colour on every ring where it changes, so that the colours can be told apart in black and white. */
export function LetteredRings({ rings, colours, className }: { rings: RingRound[]; colours: Coloured; className?: string }) {
  const k = ringScale(rings), runs = runsOf(colours.keys);
  // (each letter a little further round than the one before it, so that those of thin rings do not touch)
  const marks: ReactNode = runs.map((run, j) => {
    const r0 = run.from === 1 ? 0 : rings[run.from - 2]?.r ?? 0, r = j === 0 ? 0 : (k * (r0 + (rings[run.to - 1]?.r ?? r0))) / 2, a = ((-90 + j * 32) * Math.PI) / 180;
    return <g key={run.from} transform={`translate(${(r * Math.cos(a)).toFixed(2)} ${(r * Math.sin(a)).toFixed(2)})`}><circle r={2.1} fill="#fff" stroke="#000" strokeWidth={0.25} /><text textAnchor="middle" dy={1.15} fontSize={3.2} fontWeight={700} fill="#000">{run.key}</text></g>;
  });
  return <div className={className}><RingPreview rounds={rings} label="The rings, with the letter of each colour">{runs.length > 1 && marks}</RingPreview></div>;
}

export function PrintSheet({ result, text, terms, params, yarn, colours, rings, bowl }: { result: MandalaResult; /** in the terms chosen */ text: string; terms: Terms; params: ParamSet; yarn: DesignYarn; colours: Coloured; rings: RingRound[]; bowl: boolean }) {
  const r = readText(text), title = /^title: (.*)$/m.exec(text)?.[1] ?? 'Mandala', several = result.used.length > 1, care = careWords(result);
  return (
    <div className="mz-sheet"><style>{'@page { margin: 14mm; }'}</style>
      <div className="mz-sheet__top"><LetteredRings rings={rings} colours={colours} className="mz-sheet__pic" />
        <div><h1>{title}</h1>
          <p><strong>{inShort(result, bowl).join('')}.</strong> {params.label}. {yarn.value}, without spare yarn.</p>
          <p><strong>Estimated.</strong> Size and yarn are worked out from usual stitch sizes.{care && ` ${care}.`}</p>
          <table><thead><tr><th>Colour</th><th>Rounds</th><th>Yarn</th></tr></thead><tbody>
            {result.byColor.slice().sort((a, b) => a.key.localeCompare(b.key)).map((c) => <tr key={c.key}><td>{several && <b>{c.key}</b>} {c.name}</td><td>{roundsIn(colours.keys, c.key)}</td><td>{formatLength(c.meters, yarn.units)}, {formatMass(c.grams, yarn.units)}</td></tr>)}
          </tbody></table>
          <p>Written in {terms} terms.{several && ' The letter after the number of a round is its colour. It stays until the next letter.'}</p></div></div>
      {r.before.map((t) => <p key={t} className="mz-sheet__note">{t}</p>)}
      {r.parts.map((p, i) => <section key={i}>{p.lead.map((t) => <p key={t} className="mz-sheet__note">{t}</p>)}{p.name && <h2>{p.name}</h2>}
        {p.steps.map((s, k) => (s.kind === 'round' ? <p key={k} className="mz-sheet__rnd"><strong>{s.label}{several && s.thread ? ` (${s.thread})` : ''}:</strong> {s.text}{s.count && ` ${s.count}`}</p> : <p key={k} className="mz-sheet__note">{s.text}</p>))}</section>)}
      {r.after.length > 0 && <section><h2>When the crochet is done</h2>{r.after.map((s, k) => <p key={k}>{s.text}</p>)}</section>}
    </div>
  );
}
export const ChartPaper = ({ result, pattern, params, terms, colours, title }: { result: MandalaResult; pattern: Pattern; params: ParamSet; terms: Terms; colours: Coloured; title: string }) => (
  <><style>{'@page { margin: 14mm; }'}</style><ChartSheet className="mz-sheet" pattern={pattern} params={params} terms={terms} title={title} colours={result.used.length > 1} note={result.used.length > 1 ? `${byRound(colours.keys, colours.palette)}.` : `All in ${result.used[0]?.name ?? 'one colour'}.`} /></>
);
