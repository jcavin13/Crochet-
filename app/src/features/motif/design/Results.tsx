/** What one square comes to: its picture, the written pattern, the chart, how it joins, its yarn, the saved ones, and the sheets to print. */
import { Suspense, lazy, useEffect, useMemo, useState, type ReactNode } from 'react';
import { PatternPanel, readText } from '@/app/PatternToRead';
import { useDesignText, usePageTerms } from '@/app/pageTerms';
import { chartToSvg, DEFAULT_COLORS, yarnColorsOf } from '@/core/chart';
import type { Pattern } from '@/core/graph';
import { LAYERS, SIDES_OF, fillerFor, partialMotif, partsFor, presetById, type DesignResult, type MotifColor, type MotifDesign, type Part } from '@/core/motif';
import type { ParamSet } from '@/core/params';
import { ChartSheet } from '@/features/chart/ChartSheet';
import { ChartView, getChartLayout } from '@/features/chart/ChartView';
import { copyText } from '@/features/designer/DoilyDesigner';
import type { DesignYarn } from '@/features/designer/yarn';
import { SymmetryPanel } from '@/features/symmetry/SymmetryPanel';
import { YarnPanel } from '@/features/yarn/YarnPanel';
import { useCopy, type Terms } from '@/store';
import { Badge, Button, Icon, IconButton, ShapeBadge, Slider, Toggle } from '@/ui';
import type { SavedMotifs } from '../useMotifs';
import { MotifArt, Peek } from './MotifArt';
import { TryJoin } from './TryJoin';
import { across, cm, edgeWords, lying, many, pct, shapeName, sizeWords } from './words';

const SimView = lazy(() => import('@/features/sim/SimView').then((m) => ({ default: m.SimView })));

export type MotifTab = 'change' | 'pattern' | 'chart' | 'join' | 'yarn' | 'saved';
const NOT_WRITTEN = 'This design could not be written out as a pattern, so there is no chart of it.';

/* ---- the piece ---- */
/** The chart as a still picture, whole, in its colours. */
function StillChart({ pattern, params, label }: { pattern: Pattern; params: ParamSet; label: string }) {
  const src = useMemo(() => { const yarn = yarnColorsOf(pattern); return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(chartToSvg(getChartLayout(pattern, params), { legend: false, showLabels: false, showFlatness: false, scale: 12, colors: DEFAULT_COLORS, ...(yarn ? { yarn } : {}) }))}`; }, [pattern, params]);
  return <img className="mo-still" src={src} alt={label} />;
}
export function Picture({ view, design, palette, params }: { view: 'art' | 'chart'; design: DesignResult; palette: MotifColor[]; params: ParamSet }) {
  return (
    <div className="mo-stage" data-view={view}>
      {view === 'art' ? <MotifArt design={design} palette={palette} size="100%" title={`${design.title}, drawn from its rounds`} />
        : design.pattern ? <StillChart pattern={design.pattern} params={params} label={`Chart of ${design.title}`} /> : <p className="ds-small">{NOT_WRITTEN}</p>}
    </div>
  );
}

/* ---- the pattern ---- */
const LETTERS = 'The letter after the number of a round is its colour. It stays until the next letter.';
const colourNames = (d: DesignResult) => d.colors.map((c) => (d.colors.length > 1 ? `${c.name} (${c.key})` : c.name)).join(', ');
/** What has to be known before the first round. */
export const BeforeYouStart = ({ design, params }: { design: DesignResult; params: ParamSet }) => (<>
  <p><strong>Estimated:</strong> {sizeWords(design)} in {params.label}. The size comes from usual stitch sizes; yours may differ, so make one and measure it before you make many.</p>
  <p>Colours: {colourNames(design)}.{design.colors.length > 1 && ` ${LETTERS}`}</p>
</>);

/** Short words of these patterns that the shared list does not have. */
export const words = (terms: Terms): [string, string][] => { const uk = terms === 'UK', dc = uk ? 'tr' : 'dc'; return [
  ['pc', `popcorn: 5 ${dc} in the same place (or as many as it says), then the first and the last joined so that they stand out`],
  ['cl', `cluster: 3 ${dc} in the same place (or as many as it says), closed together at the top`],
  [uk ? 'rdc' : 'rsc', `reverse ${uk ? 'double' : 'single'} crochet (crab stitch): the same stitch, worked backwards`],
]; };

export interface Shown { design: DesignResult; /** in the terms chosen */ text: string; terms: Terms; params: ParamSet; yarn: DesignYarn }
export function Written({ design, text, terms, params, yarn, presetId, ready, problems }: Shown & { presetId?: string; ready: boolean; problems: number }) {
  const copy = useCopy(), w = edgeWords(design), preset = presetId ? presetById(presetId) : undefined;
  return (
    <PatternPanel text={text} ready={ready} checked="Checked: every round counts out" terms={terms} termsPage="motifs" onCopy={() => copyText(text)} words={words(terms)}
      draft={problems ? { badge: many(problems, 'problem'), note: 'The pattern has a problem: its rounds do not add up. Another number for one of them, or another round, may do better.' } : { badge: 'Working it out…', note: 'This is not yet the pattern of your settings: the new one is being worked out.' }}
      threads={design.colors.map((c) => ({ mark: c.key, name: c.name, hex: c.hex }))}
      needs={{ now: `${yarn.value}, ${cm(across(design))}`, body: (
        <dl className="ds-facts">
          <dt>Size</dt><dd><strong>{sizeWords(design)}</strong>, estimated, not measured. {w.size}</dd>
          <dt>Edge</dt><dd>{copy(w.edge)}</dd>
          <dt>Yarn</dt><dd>{params.label}. {yarn.value} ({yarn.hint}), without spare yarn. How much of each colour is under “Yarn”.</dd>
          <dt>Work</dt><dd>{many(design.rounds?.length ?? 0, 'round')}, {design.stitches.toLocaleString('en')} stitches</dd>
          {preset && <><dt>Design</dt><dd>{copy(preset.blurb)}</dd></>}
        </dl>
      ) }}
      safety={design.colors.length > 1 && <p className="ds-small">{LETTERS}</p>} />
  );
}

/* ---- the chart ---- */
export function Chart({ design, params, at, onAt, onRound }: { design: DesignResult; params: ParamSet; /** drawn up to this round, from 0 */ at: number; onAt: (i: number) => void; /** to the settings of a round */ onRound: (i: number) => void }) {
  const copy = useCopy(), n = SIDES_OF[design.shape], rounds = design.rounds ?? [], total = rounds.length, r = rounds[at], [sim, setSim] = useState(false), flat = rounds.filter((x) => x.class === 'flat' && !x.loose).length;
  if (!design.pattern) return <p className="ds-small">{NOT_WRITTEN}</p>;
  return (<>
    {total > 1 && <Slider label="Build it up" min={1} max={total} value={at + 1} onChange={(v) => onAt(v - 1)} format={(v) => `round ${v} of ${total}`} hint={r && `${copy(LAYERS[r.kind as keyof typeof LAYERS]?.label ?? r.kind)}, ${cm(r.acrossMm)} across`} />}
    <div className="mo-chart"><ChartView pattern={design.pattern} params={params} showFlatness uptoRound={at < total - 1 ? at : undefined} onRoundClick={onAt} /></div>
    <section className="mo-stack" aria-label="How each round lies">
      <h3 className="ds-h2">How each round lies</h3>
      <p className="ds-small">{flat} of {total} rounds lie flat. {n ? `The centre is judged as a circle, the rounds from the corners on as a ${shapeName(design.shape)}.` : 'Every round is judged as a circle.'} Tap a round to change it.</p>
      <div className="mo-tablebox"><table className="dz-table">
        <thead><tr><th scope="col">Rnd</th><th scope="col">Round</th><th scope="col">Shape</th><th scope="col" className="dz-num-col" title="How far the round's length is from what lies flat: + too long (ruffles), − too short (cups)">Off flat</th><th scope="col" className="dz-num-col">Across</th></tr></thead>
        <tbody>
          {rounds.map((x) => { const own = x.source >= 0 && !x.auto; return (
            <tr key={x.index} className={own ? 'dz-row-pick' : undefined} onClick={own ? () => onRound(x.source) : undefined}>
              <td>{x.index + 1}</td>
              <td><span className="dz-motif">{own ? <button type="button" className="dz-link mo-plain">{copy(LAYERS[x.kind as keyof typeof LAYERS]?.label ?? x.kind)}</button> : copy(LAYERS[x.kind as keyof typeof LAYERS]?.label ?? x.kind)}{x.auto ? <Badge tone="outline">added</Badge> : null}</span><span className="dz-motif__sum">{x.stitches} sts</span></td>
              <td>{x.class === 'n/a' ? '–' : x.loose ? <ShapeBadge shape="flat" qualifier="loose-loops" /> : <ShapeBadge shape={x.class} />}</td>
              <td className="dz-num-col">{pct(x.e)}</td>
              <td className="dz-num-col">{cm(x.acrossMm)}</td>
            </tr>
          ); })}
        </tbody>
      </table></div>
    </section>
    <SymmetryPanel pattern={design.pattern} compact onSelectRound={onAt} />
    <Toggle label="3D view (roughly how it would fall, not a verdict)" checked={sim} onChange={setSim} />
    {sim && <Suspense fallback={<p className="ds-small">Loading the 3D view…</p>}><div className="mo-sim"><SimView pattern={design.pattern} params={params} controls /></div></Suspense>}
  </>);
}

/* ---- several of them ---- */
export function Join({ design, palette, params, onUse, back }: { design: DesignResult; palette: MotifColor[]; params: ParamSet; onUse: () => void; /** a layout waits for it */ back?: () => void }) {
  const copy = useCopy(), n = SIDES_OF[design.shape], w = edgeWords(design);
  const filler = useMemo(() => (design.shape === 'octagon' ? (() => { try { return fillerFor(design, params); } catch { return null; } })() : null), [design, params]);
  const note = n === 4 ? 'Squares lie edge to edge.' : n === 6 ? 'Hexagons lie in columns, each a half further.' : n === 3 ? 'Triangles lie point up, point down.'
    : n === 8 ? (filler ? `Octagons leave square gaps. The small square (${filler.edge.stitchesPerSide} stitches a side, ${filler.target.exact ? 'matched stitch for stitch' : 'the nearest there is'}) fills them.` : 'Octagons leave square gaps: they need a small square between.')
      : n === 5 ? 'Pentagons do not fill a flat piece. Twelve make a ball, or other shapes go between.' : 'Circles touch at points and leave gaps. Join them where they touch.';
  return (<>
    <div className="mo-peekbox"><Peek design={design} palette={palette} filler={filler} fillerPalette={palette} /></div>
    <p className="ds-small">{note} {copy(w.edge)}</p>
    <div className="mo-btns">
      {back ? <Button variant="primary" icon="chevron-left" onClick={back}>Back to the layout</Button> : <Button variant="primary" icon="grid" onClick={onUse}>Use in a layout</Button>}
    </div>
    <TryJoin design={design} params={params} />
    <Halves design={design} params={params} palette={palette} />
  </>);
}

/** Half and quarter motifs, made a moment after the tab is opened (50 to 300 ms each). */
function Halves({ design, params, palette }: { design: DesignResult; params: ParamSet; palette: MotifColor[] }) {
  const parts = partsFor(design.shape), [made, setMade] = useState<{ part: Part; d: DesignResult | null }[] | null>(null);
  useEffect(() => {
    setMade(null);
    if (!parts.length) return undefined;
    const t = setTimeout(() => setMade(parts.map((p) => { try { return { part: p, d: partialMotif(design, p, params) }; } catch { return { part: p, d: null }; } })), 250);
    return () => clearTimeout(t);
  }, [design, params]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!parts.length) return null;
  return (
    <section className="mo-stack" aria-label="Half and quarter motifs">
      <h3 className="ds-h2">Halves and quarters</h3>
      <p className="ds-small">Worked in rows, to make the edges of a layout straight.</p>
      {!made && <p className="ds-small" role="status">Working out the rows…</p>}
      {made?.map(({ part, d }) => {
        if (!d) return <p key={part} className="ds-small">There is no {part} of this design.</p>;
        const full = d.edge.parts?.filter((p) => p.kind === 'full') ?? [], cuts = d.edge.parts?.filter((p) => p.kind === 'cut') ?? [];
        return (
          <div key={part} className="mo-part">
            <div className="mo-part__head">
              <MotifArt design={d} palette={palette} size={112} className="mo-part__art" title={`${d.title}: the straight cut edge with its row ends, the full sides, chevrons for the row direction`} />
              <div className="mo-part__text">
                <strong>{d.title}</strong>
                <span className="small">{many(full.length, 'full side')} of {[...new Set(full.map((p) => p.stitches))].join(' / ')} stitches (the whole one has {design.edge.stitchesPerSide}), {many(cuts.length, 'straight cut edge')} of {cuts.map((c) => `${c.stitches} row ends`).join(' and ')}</span>
                <span className="small muted">Worked to and fro in {d.bands.length} rows from the middle of the cut edge, in the same colours.</span>
              </div>
            </div>
            {d.warnings.filter((w) => !w.startsWith('Rows are not judged')).length > 0 && <NoteList list={d.warnings.filter((w) => !w.startsWith('Rows are not judged'))} />}
            {d.warnings.some((w) => w.startsWith('Rows are not judged')) && <p className="ds-small">How rows lie is not checked. The full sides have the stitches of the whole one, round by round.</p>}
            <PartText text={d.text} rows={d.bands.length} name={d.title} />
          </div>
        );
      })}
    </section>
  );
}
function PartText({ text, rows, name }: { text: string; rows: number; name: string }) {
  const shown = useDesignText(text, usePageTerms('motifs')), r = readText(shown);
  return (
    <details className="ptr-fold"><summary><b>The pattern</b> <span>{rows} rows</span></summary><div className="ptr-fold__body mo-stack">
      <Button size="sm" icon="copy" className="mo-left" aria-label={`Copy the pattern: ${name}`} onClick={() => copyText(shown)}>Copy</Button>
      <div className="ptr">{r.parts.flatMap((p) => p.steps).map((s, k) => <p key={k} className={s.kind === 'note' ? 'ptr-note' : 'ptr-rnd'}>{s.label && <b>{s.label}{s.thread ? ` (${s.thread})` : ''}</b>} {s.text}{s.count && <> <span className="ptr-count">{s.count}</span></>}</p>)}</div>
    </div></details>
  );
}

/* ---- yarn ---- */
export const Yarn = ({ design, params }: { design: DesignResult; params: ParamSet }) => (design.pattern
  ? <><p className="ds-small">For one of them. How much a whole blanket takes is under “Yarn” in “Squares laid out”.</p>
    <YarnPanel pattern={design.pattern} params={params} defaultOpen title={null} options={{ colorOfRound: (k) => design.bands[k]?.colorKey ?? 'A' }} colorLabels={Object.fromEntries(design.colors.map((c) => [c.key, { label: `${c.key} ${c.name}`, css: c.hex }]))} /></>
  : <p className="ds-small">There is no yarn estimate without a pattern.</p>);

/* ---- the saved ones ---- */
export function Saved({ saved, current, onOpen, onAnother }: { saved: SavedMotifs; /** the one that is being changed */ current?: string; onOpen: (m: MotifDesign) => void; /** keep the one on the page beside the saved one it came from */ onAnother?: () => void }) {
  const copy = useCopy(), { motifs, ready, save, remove } = saved;
  if (!ready) return <p className="ds-small" role="status">Looking for them…</p>;
  return (<>
    <h3 className="ds-h2">My motifs</h3>
    <p className="ds-small">{motifs.length ? 'Tap one to go on with it. They can be laid out too, under “Squares laid out”.' : 'Nothing here yet. “Save” keeps the one on this page here, to change it later or to lay it out, and its pattern in My patterns.'}</p>
    {motifs.length > 0 && <ul className="mo-mine">
      {motifs.map((m) => (
        <li key={m.id} className="mo-mine__item" data-current={m.id === current}>
          <button type="button" className="mo-mine__open" aria-current={m.id === current || undefined} onClick={() => onOpen(m)}>
            <MotifArt design={m} size={56} hints={false} />
            <span><strong>{m.title}</strong><span className="small muted">{sizeWords(m)}, {copy(`${m.edge.stitchesPerSide} sts ${m.edge.sides ? 'a side' : 'round'}`)}{m.id === current && ' · on this page'}</span></span>
          </button>
          <IconButton icon="copy" label={`Duplicate ${m.title}`} onClick={() => void save({ ...m, id: undefined, title: `${m.title} (copy)` })} />
          <IconButton icon="trash" label={`Delete ${m.title}`} onClick={() => void remove(m.id!)} />
        </li>
      ))}
    </ul>}
    {current && onAnother && <><Button icon="plus" className="mo-left" onClick={onAnother}>Save as another one</Button><p className="ds-small">“Save” writes your changes over the one marked above.</p></>}
  </>);
}

/* ---- notes ---- */
export function NoteList({ list }: { list: readonly ReactNode[] }) {
  const copy = useCopy();
  return <ul className="dz-warn">{list.map((w, i) => <li key={i}><Icon name="alert" size={16} /> <span>{typeof w === 'string' ? copy(w) : w}</span></li>)}</ul>;
}

/* ---- on paper ---- */
export function PrintSheet({ design, text, terms, params, yarn, palette }: Shown & { palette: MotifColor[] }) {
  const copy = useCopy(), r = readText(text), title = /^title: (.*)$/m.exec(text)?.[1] ?? design.title, several = design.colors.length > 1, how = lying(design), w = edgeWords(design);
  return (
    <div className="mo-paper"><style>{'@page { margin: 14mm; }'}</style>
      <div className="mo-paper__top"><div className="mo-paper__pic"><MotifArt design={design} palette={palette} size="100%" title={title} /></div>
        <div><h1>{title}</h1>
          <p><strong>{how.bad ? '' : `${how.words}, `}{sizeWords(design)}, {many(design.rounds?.length ?? 0, 'round')}.</strong> {copy(w.edge)}</p>
          <p>{params.label}. {yarn.value}, without spare yarn. Size and yarn are estimates from usual stitch sizes: make one and measure it.</p>
          <table><thead><tr><th>Colour</th><th>Yarn for one</th></tr></thead><tbody>{design.colors.map((c) => <tr key={c.key}><td><i style={{ background: c.hex }} /> {several && <b>{c.key}</b>} {c.name}</td><td>about {(design.yarnByColor[c.key] ?? 0).toFixed(1)} m</td></tr>)}</tbody></table>
          <p>Written in {terms} terms.{several && ` ${LETTERS}`}</p></div></div>
      {r.before.map((t) => <p key={t} className="mo-paper__note">{t}</p>)}
      {r.parts.map((p, i) => <section key={i}>{p.lead.map((t) => <p key={t} className="mo-paper__note">{t}</p>)}{p.name && <h2>{p.name}</h2>}
        {p.steps.map((s, k) => (s.kind === 'round' ? <p key={k} className="mo-paper__rnd"><strong>{s.label}{several && s.thread ? ` (${s.thread})` : ''}:</strong> {s.text}{s.count && ` ${s.count}`}</p> : <p key={k} className="mo-paper__note">{s.text}</p>))}</section>)}
      {r.after.map((s, k) => <p key={k}>{s.text}</p>)}
      {design.warnings.length > 0 && <section><h2>Good to know</h2>{design.warnings.map((x, i) => <p key={i}>{copy(x)}</p>)}</section>}
    </div>
  );
}
export const ChartPaper = ({ design, params, terms, title }: { design: DesignResult; params: ParamSet; terms: Terms; title: string }) => (design.pattern
  ? <><style>{'@page { margin: 14mm; }'}</style><ChartSheet className="mo-paper" pattern={design.pattern} params={params} terms={terms} title={title} colours={design.colors.length > 1} note={`Begin in the middle. ${sizeWords(design)}. ${design.colors.length > 1 ? 'Colours' : 'Colour'}: ${colourNames(design)}.`} /></> : null);
