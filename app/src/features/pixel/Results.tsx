/** What the picture comes to: the pattern to read, the chart, the rows to tick off, what to look out for, and what is printed. */
import { useMemo, type ReactNode } from 'react';
import { PIXEL_IS_NEW, ROUND_PIXEL_UNTRIED_NOTE } from '@/app/newFeatures';
import { PatternPanel } from '@/app/PatternToRead';
import { plainFlatness, type FlatnessReport } from '@/core/flatness';
import { copyIn } from '@/core/notation';
import type { ParamSet } from '@/core/params';
import { effectiveYarnHandling, PIXEL_CHART_PRINT, pixelChartToSvg, serializeGrid, type PixelCheckReport, type PixelGrid, type RowGuideEntry } from '@/core/pixel';
import { useCopy, type Terms } from '@/store';
import { downloadFile } from '@/store/io';
import { Badge, Button, Icon, ShapeBadge, toast } from '@/ui';
import { StillGrid } from './GridCanvas';
import { asMosaic, MOSAIC_GUIDE } from './mosaicEdit';
import { readPixel } from './read';

/**
 * The terms line over the row-by-row guide and the chart: both quote the pattern's stitches, so
 * they use the pattern's own terms (features/README.md "Stitch terms": a screen showing both says
 * which terms each uses).
 */
export function pixelTermsLabel(patternTerms: Terms, appTerms: Terms): string {
  const own = `Stitch names in ${patternTerms} terms, as the pattern is written`;
  return patternTerms === appTerms ? `${own}.` : `${own} · the app’s own notes use ${appTerms} terms (Settings).`;
}

export interface Shown {
  grid: PixelGrid; params: ParamSet; text: string; terms: Terms; termsLabel: string; title: string; /** "11.7 × 11.1 cm" */ size: string; stitches: number; rows: number; checks: PixelCheckReport; flatness?: FlatnessReport; /** lines of the pattern that do not add up */ errors: number;
}
export type ChartOptions = NonNullable<Parameters<typeof pixelChartToSvg>[1]>;

const fileOf = (title: string | undefined, other: string) => (title ?? other).toLowerCase().replace(/[^a-z0-9]+/g, '-');
export const rowsWord = (g: PixelGrid, n = 2) => (g.shape === 'rect' ? (n === 1 ? 'row' : 'rows') : n === 1 ? 'round' : 'rounds');

/* ---- under the picture ---- */
/** What is to be looked out for: one line, the whole on request. */
export function LookOut({ shown: { checks, errors }, seam }: { shown: Shown; seam?: ReactNode }) {
  const copy = useCopy(), warnings = checks.warnings.filter((w) => w.severity === 'warning'), n = warnings.length + (errors ? 1 : 0);
  if (!n) return null;
  return (
    <details className="ds-safety">
      <summary><Icon name="alert" size={17} /> <span>{n} thing{n === 1 ? '' : 's'} to look at before you begin. <span className="ds-more">More</span></span></summary>
      <ul className="px-look">{errors > 0 && <li>{errors} line{errors === 1 ? '' : 's'} of the pattern do not add up.</li>}{warnings.map((w, i) => <li key={`${w.code}-${i}`}>{copy(w.message)}</li>)}</ul>
      {warnings.some((w) => w.code === 'SEAM_CUTS_MOTIF') && seam}
    </details>
  );
}

/** How flat a round piece should lie, round by round. */
export function Flatness({ flatness }: { flatness: FlatnessReport }) {
  const copy = useCopy();
  if (!flatness.applicable) return null;
  return (
    <div className="px-flat">
      <p><strong>Flatness check:</strong> <ShapeBadge shape={flatness.worst ? (flatness.worst.class === 'cup' ? 'cup' : 'ruffle') : 'flat'}
        qualifier={!flatness.worst && flatness.rounds.some((r) => r.afterBlocking) ? 'after-blocking' : !flatness.worst && flatness.rounds.some((r) => r.slackOnly) ? 'loose-loops' : undefined} /></p>
      <ul>{flatness.rounds.map((r) => <li key={r.round}>{copy(plainFlatness(r.message))}</li>)}</ul>
    </div>
  );
}

/* ---- the pattern ---- */
export function Written({ shown, seam }: { shown: Shown; seam?: ReactNode }) {
  const { grid, text, terms, errors, checks } = shown, read = useMemo(() => readPixel(text), [text]), several = grid.palette.length > 1 && /^colors:/m.test(text);
  const copyAll = () => void navigator.clipboard.writeText(text).then(() => toast('Pattern copied'), () => toast('Could not copy pattern', { tone: 'error' }));
  const warnings = checks.warnings.length;
  return (
    <PatternPanel text={text} read={read} ready={!errors} checked="Checked: every stitch counts out" draft={{ badge: `${errors} to look at`, note: 'Some lines of this pattern do not add up. Another size or way of making it may do better.' }}
      terms={terms} termsPage="pixel" onCopy={copyAll} threads={several ? grid.palette.map((c) => ({ mark: c.key, name: c.name, hex: c.hex })) : []}
      needs={{ now: `${shown.size}, ${shown.stitches.toLocaleString('en')} stitches`, body: <Facts shown={shown} /> }}
      safety={<details className="ptr-fold" open={warnings > 0}><summary><b>Checks</b> <span>{warnings ? `${warnings} to know` : 'nothing to look out for'}</span></summary><div className="ptr-fold__body px-checks"><Checks shown={shown} />{seam}</div></details>}>
      <div className="px-row"><Button size="sm" icon="download" onClick={() => downloadFile({ name: `${fileOf(grid.title, 'pixel-pattern')}.cro`, content: `${text}\n`, mime: 'text/plain;charset=utf-8' })}>Download pattern</Button></div>
    </PatternPanel>
  );
}

function Facts({ shown: { grid, params, size, stitches, rows, checks: { metrics: m } } }: { shown: Shown }) {
  return (
    <dl className="ds-facts">
      <dt>Size</dt><dd><strong>{size}</strong> (est., not measured)</dd>
      <dt>Work</dt><dd>{rows} {rowsWord(grid, rows)}, {stitches.toLocaleString('en')} stitches</dd>
      <dt>Yarn</dt><dd>{params.label}{grid.mode === 'color' && `. ${grid.palette.map((c) => `${c.key} ${c.name}`).join(', ')}`}</dd>
      <dt>Length</dt><dd>Yarn estimate (est., not measured — total ≈ {m.totalYarnMeters.toFixed(0)} m / {m.totalYarnYards.toFixed(0)} yd, {m.yarnIncludesAllowance ? 'spare included' : 'without spare'}). Per colour, with balls and cost: under Yarn.</dd>
    </dl>
  );
}

function Checks({ shown: { grid, checks, errors, flatness } }: { shown: Shown }) {
  const copy = useCopy(), mosaic = asMosaic(grid), m = checks.metrics;
  const facts: [string, ReactNode][] = [
    ...(grid.mode === 'color' ? [
      [`Most colours in one ${rowsWord(grid, 1)}`, m.maxColorsPerRow],
      ...(effectiveYarnHandling(grid) === 'floated' ? [['Longest float', `${m.longestFloat} stitches`]] : []),
      [mosaic ? (mosaic.fringe ? 'Yarn ends, two in every row (left as a fringe)' : 'Yarn ends to weave in, two in every row') : 'Yarn ends to weave in (est.)', m.estimatedEnds],
    ] as [string, ReactNode][] : []),
    ['Lone single stitches', m.isolatedCells],
    ...(grid.shape === 'round' && m.seamMotifRings > 0 ? [['Join seam runs through the picture', `${m.seamMotifRings} round${m.seamMotifRings === 1 ? '' : 's'}`] as [string, ReactNode]] : []),
    ['Pattern status', errors ? `${errors} to look at` : 'Good to crochet'],
  ];
  return (<>
    <dl className="ds-facts">{facts.map(([a, b]) => <div key={a} className="px-fact"><dt>{a}</dt><dd>{b}</dd></div>)}</dl>
    {checks.warnings.length > 0
      ? <ul className="px-warns">{checks.warnings.map((w, i) => <li key={`${w.code}-${i}`}><Badge tone={w.severity === 'warning' ? 'warning' : 'info'}>{w.severity === 'warning' ? 'Warning' : 'Note'}</Badge> <span>{copy(w.message)}</span></li>)}</ul>
      : <p className="ds-small">No craft warnings for this grid.</p>}
    {flatness && <Flatness flatness={flatness} />}
  </>);
}

/* ---- the chart ---- */
export function ChartTab({ shown: { grid, termsLabel }, svg, options }: { shown: Shown; svg: string; options: ChartOptions }) {
  return (<>
    <div className="px-row">
      <Button size="sm" icon="download" onClick={() => downloadFile({ name: `${fileOf(grid.title, 'pixel-chart')}.svg`, content: pixelChartToSvg(grid, { ...options, colors: PIXEL_CHART_PRINT }), mime: 'image/svg+xml' })}>Download chart</Button>
      <Button size="sm" variant="ghost" icon="download" onClick={() => downloadFile({ name: `${fileOf(grid.title, 'pixel-grid')}.grid.json`, content: serializeGrid(grid), mime: 'application/json' })}>Save grid copy</Button>
    </div>
    <div className="px-chart-box" dangerouslySetInnerHTML={{ __html: svg }} />
    <p className="ds-small terms-note" data-terms-label="chart">{termsLabel}</p>
  </>);
}

/* ---- row by row ---- */
export function RowsTab({ shown: { grid, terms, termsLabel }, guide, done, onTick, onReset }: { shown: Shown; guide: readonly RowGuideEntry[]; done: ReadonlySet<number>; onTick: (row: number) => void; onReset: () => void }) {
  const mosaic = asMosaic(grid);
  return (<>
    <div className="px-guide__head"><h2 className="ds-h2">Row-by-row guide</h2><Badge tone="neutral">{guide.length} {rowsWord(grid)}</Badge>{done.size > 0 && <Button size="sm" variant="ghost" onClick={onReset}>Reset ticks</Button>}</div>
    <p className="ds-small">Tap a {rowsWord(grid, 1)} to cross it off as you crochet. Arrows are as seen on the chart (the right side):{' '}
      {grid.shape === 'round' ? '↺ counter-clockwise, ↻ clockwise (turned rounds).'
        : grid.mode === 'color' && grid.c2c ? 'Row 1 starts in the bottom-left corner.'
          : mosaic ? `every row starts at stitch 1, at the right edge, and is worked with the right side facing. ${copyIn(MOSAIC_GUIDE, terms)}`
            : 'RS rows run ← from the right edge, WS rows →.'}</p>
    <ul className="px-guide-list" aria-label="Row-by-row counting guide">
      {guide.map((e) => (
        <li key={e.rowNumber}><button type="button" className={`px-guide-row${mosaic ? ' px-guide-row--long' : ''}`} aria-pressed={done.has(e.rowNumber)} onClick={() => onTick(e.rowNumber)}>
          <span className="px-guide-row__label">{e.label}</span><span className="px-guide-row__dir">{e.direction}</span><span className="px-guide-row__runs">{e.runs}</span><span className="px-guide-row__total">{e.totalLabel}</span>
        </button></li>
      ))}
    </ul>
    <p className="ds-small terms-note" data-terms-label="guide">{termsLabel}</p>
  </>);
}

/* ---- before the first stitch, and on paper ---- */
export function BeforeYouStart({ shown: { grid, params, size } }: { shown: Shown }) {
  return (<>
    <p><strong>About {size}.</strong> That is an estimate from the usual size of the stitches in {params.label}. Yours may differ: make a small swatch first if the size matters.</p>
    {grid.shape === 'round' ? PIXEL_IS_NEW && <p>{ROUND_PIXEL_UNTRIED_NOTE}</p> : grid.mode === 'color' && grid.palette.length > 1 && <p>Row 1 is the right side. The new colour comes in with the last loop of the stitch before it.</p>}
  </>);
}

export function PrintSheet({ shown }: { shown: Shown }) {
  const { grid, params, text, terms, title, size, stitches, rows, checks } = shown, r = useMemo(() => readPixel(text), [text]), of = (k?: string) => grid.palette.find((c) => c.key === k), warnings = checks.warnings.filter((w) => w.severity === 'warning');
  return (
    <div className="px-sheet"><style>{'@page { margin: 14mm; }'}</style>
      <div className="px-sheet__top"><div className="px-sheet__pic"><StillGrid grid={grid} params={params} trueAspect label={title} /></div>
        <div><h1>{title}</h1>
          <p><strong>About {size}</strong>, {rows} {rowsWord(grid, rows)}, {stitches.toLocaleString('en')} stitches. The size is an estimate, not measured.</p>
          <p>{params.label}.</p>
          {grid.mode === 'color' && <ul className="px-sheet__yarns">{grid.palette.map((c) => <li key={c.key}><i style={{ background: c.hex }} /> <b>{c.key}</b> {c.name}</li>)}</ul>}
          <p>Written in {terms} terms.</p></div></div>
      {grid.shape === 'round' && PIXEL_IS_NEW && <p>{ROUND_PIXEL_UNTRIED_NOTE}</p>}
      {warnings.map((w, i) => <p key={i}>{copyIn(w.message, terms)}</p>)}
      {r.before.map((t) => <p key={t} className="px-sheet__note">{t}</p>)}
      {r.parts.map((p, i) => <section key={i}><h2>{p.name}</h2>{p.steps.map((s, k) => (s.kind === 'round'
        ? <p key={k} className="px-sheet__rnd"><strong>{s.label}{s.thread && ` (${s.thread}${of(s.thread) ? ` ${of(s.thread)!.name}` : ''})`}:</strong> {s.text}{s.count && ` ${s.count}`}</p>
        : <p key={k} className={s.kind === 'note' ? 'px-sheet__note' : undefined}>{s.text}</p>))}</section>)}
      {r.after.map((s, k) => <p key={k}>{s.text}</p>)}
    </div>
  );
}
export function ChartPaper({ shown: { grid, title, size, termsLabel }, options }: { shown: Shown; options: ChartOptions }) {
  const svg = useMemo(() => pixelChartToSvg(grid, { ...options, colors: PIXEL_CHART_PRINT }), [grid, options]);
  return <div className="px-sheet"><style>{'@page { margin: 14mm; }'}</style><h1>{title}</h1><p>About {size}. {termsLabel}</p><div className="px-sheet__chart" role="img" aria-label={`The chart of ${title}`} dangerouslySetInnerHTML={{ __html: svg }} /></div>;
}
