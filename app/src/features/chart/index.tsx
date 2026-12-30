import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { NoPatternYet } from '@/app/NoPatternYet';
import { PatternPicker, patternHref, useCurrentPattern, useStitchParams } from '@/app';
import { TILES_NOTE, analyzeFlatness, plainFlatness, verdictLabel } from '@/core/flatness';
import type { ParamSet } from '@/core/params';
import { assemblyPoses, joinSpots, seamKey, yarnColorsOf, type AssemblyView, type ScGlyph, type SeamFit, type SymbolSet } from '@/core/chart';
import { analyzeSymmetry } from '@/core/symmetry';
import { usePersistentState, useSettings, useCopy } from '@/store';
import {
  Badge, Button, Card, EmptyState, Icon, Page, PageHeader, SegmentedControl, ShapeBadge, Slider, Toggle, buttonClass, toast,
} from '@/ui';
import { ChartTooBig, ChartView, MAX_CHART_NODES, chartCannotDraw, chartFaultNote, preferWedge, useChartLayout, useChartWedge, wedgeLabel, type ChartViewMode } from './ChartView';
import { ChartLegend } from './Legend';
import { chartFileTitle, downloadChartPng, downloadChartSvg } from './export';
import { SymmetryPanel, useSymmetry } from '@/features/symmetry/SymmetryPanel';
import { swatchFromQuery } from './swatch';
import './chart.css';
import { chartStepLabel } from './stepLabel';

type Prefs = { flatness: boolean; labels: boolean; set: SymbolSet; sc: ScGlyph; print: boolean; symmetry: boolean; colors: boolean; order: boolean; behind: boolean };
const DEFAULT_PREFS: Prefs = { flatness: true, labels: true, set: 'cyc', sc: 'x', print: false, symmetry: false, colors: true, order: false, behind: true };

export default function ChartPage() {
  const [query] = useSearchParams();
  const blanket = query.get('blanket');
  if (blanket) return <BlanketSwatchPage query={query} />;
  return <PatternChartPage />;
}

/**
 * `#/chart?blanket=rect:dc:sc,shell` — the swatch of a blanket-studio design (body in rows with its
 * border, or a piece worked in the round) on the chart page, without saving it (see swatch.ts).
 */
function BlanketSwatchPage({ query }: { query: URLSearchParams }) {
  const sw = useMemo(() => swatchFromQuery(query), [query]);
  if (!sw) {
    return (
      <Page>
        <EmptyState title="Unknown blanket swatch" actions={<Link className={buttonClass()} to="/blanket">Open the blanket studio</Link>}>
          The link does not describe a blanket the studio can make.
        </EmptyState>
      </Page>
    );
  }
  return <ChartScreen key={query.toString()} id="" pattern={sw.pattern} title={sw.title} fixedParams={sw.params} />;
}

function PatternChartPage() {
  const cur = useCurrentPattern();
  const params = useParams();
  const navigate = useNavigate();
  useEffect(() => {
    if (!params.id && cur.chosen && cur.id && cur.status === 'ready') navigate(patternHref('chart', cur.id), { replace: true });
  }, [params.id, cur.id, cur.chosen, cur.status, navigate]);

  if (!cur.chosen) return <NoPatternYet />;
  if (cur.status === 'loading') return <div className="shell-loading" role="progressbar" aria-label="Loading"><span /></div>;
  if (cur.status === 'missing' || !cur.record) {
    return (
      <Page>
        <EmptyState title="Pattern not found" actions={<Link className={buttonClass()} to="/library">My patterns</Link>}>
          It may have been deleted, or it lives in another browser.
        </EmptyState>
      </Page>
    );
  }
  if (!cur.pattern) {
    return (
      <Page wide className="ch-page">
        <PageHeader title={cur.record.title} actions={<PatternPicker value={cur.id} />} />
        <EmptyState
          title={cur.pending ? 'Checking the pattern…' : 'This pattern has errors'}
          actions={<Link className={buttonClass('primary')} to={patternHref('editor', cur.id!)}>Fix it in the Editor</Link>}
        >
          {cur.pending ? 'One moment.' : 'The chart is drawn from the checked pattern. Fix the errors in the Editor first.'}
        </EmptyState>
      </Page>
    );
  }
  if (cur.pattern.graph.nodes.length > MAX_CHART_NODES) {
    return (
      <Page wide className="ch-page">
        <PageHeader title={cur.record.title} actions={<PatternPicker value={cur.id} />} />
        <ChartTooBig nodes={cur.pattern.graph.nodes.length} />
      </Page>
    );
  }
  return <ChartScreen key={cur.id} id={cur.id!} pattern={cur.pattern} title={cur.record.title} />;
}

/** `?piece=N` (Pieces panel → Chart) or `?view=join` opens the assembled chart on that view. */
function initialAssemblyView(query: URLSearchParams): AssemblyView {
  const p = query.get('piece');
  if (p !== null && /^\d+$/.test(p)) return { kind: 'piece', piece: Number(p) };
  return { kind: 'all' };
}

function ChartScreen({ id, pattern, title, fixedParams }: {
  /** '' for a pattern that is not in the library (a blanket swatch): no Editor / Counter links. */
  id: string; pattern: NonNullable<ReturnType<typeof useCurrentPattern>['pattern']>; title: string; fixedParams?: ParamSet;
}) {
  const copy = useCopy();
  const { selected } = useStitchParams(pattern);
  const params = fixedParams ?? (selected as unknown as ParamSet);
  const layout = useChartLayout(pattern, params);
  const project = layout.project;
  const [query] = useSearchParams();
  const [aView, setAView] = useState<AssemblyView>(() => initialAssemblyView(query));
  useEffect(() => { setAView(initialAssemblyView(query)); }, [query]);
  const flat = useMemo(() => analyzeFlatness(pattern.graph, params, { rule: 'v0.4.4' }), [pattern.graph, params]);
  const terms = useSettings((s) => s.terms);
  const setSettings = useSettings((s) => s.set);
  const [stored, setPrefs] = usePersistentState<Prefs>('chart:prefs', DEFAULT_PREFS);
  const prefs = { ...DEFAULT_PREFS, ...stored };
  const set = (patch: Partial<Prefs>) => setPrefs((p) => ({ ...DEFAULT_PREFS, ...p, ...patch }));
  const rounds = pattern.graph.rounds;
  const [upto, setUpto] = useState(rounds.length - 1);
  useEffect(() => { setUpto(rounds.length - 1); }, [rounds.length]);
  const showFlat = prefs.flatness && !prefs.print;
  const symSingle = useSymmetry(project ? undefined : pattern);
  // a project: the arrangement's symmetry from the chart's own placement (axes drawn on it)
  const symProject = useMemo(() => (project ? analyzeSymmetry(pattern.graph, { poses: assemblyPoses(layout) }) : undefined), [project, pattern.graph, layout]);
  const sym = symProject ?? symSingle;
  const seamFit = useMemo<SeamFit | undefined>(() => (flat.joinFit ? new Map(flat.joinFit.map((j) => [seamKey(j.a.piece, j.a.side, j.b.piece, j.b.side), j.verdict])) : undefined), [flat]);
  const [emphasis, setEmphasis] = useState<number[]>([]);
  useEffect(() => { setEmphasis([]); }, [pattern]);
  // whole piece or one repeat wedge (one arm of a snowflake, the corner of a border): starts on it
  // for pointed pieces and bordered swatches on narrow screens
  const wedge = useChartWedge(pattern, layout);
  const [view, setView] = useState<ChartViewMode>(() => (typeof window !== 'undefined' && preferWedge(layout, window.innerWidth) ? 'arm' : 'all'));
  // a layered piece: the tier shown (0 = all), carried into the export
  const [tier, setTier] = useState(0);
  useEffect(() => { setTier(0); }, [layout]);
  const armView = view === 'arm' && !!wedge && !tier;
  const showSym = prefs.symmetry && !prefs.print && layout.mode === 'radial' && !!sym?.applicable && !armView;
  const spots = useMemo(() => (project ? joinSpots(layout) : []), [project, layout]);
  // yarn colours (notation.md 3.10): on by default when the pattern has any
  const yarnAll = useMemo(() => yarnColorsOf(pattern), [pattern]);
  const yarn = yarnAll && prefs.colors && !prefs.print ? yarnAll : undefined;
  // layers behind (rounds worked behind, tiers of leaves or petals behind the one in front)
  const hasBehind = useMemo(() => layout.nodes.some((n) => n.behind), [layout]);
  const showBehind = prefs.behind || !hasBehind;
  const svgOpts = {
    behind: showBehind,
    symbols: { set: prefs.set, sc: prefs.sc }, showFlatness: showFlat, showLabels: prefs.labels, uptoRound: upto,
    title, terms, mono: prefs.print, wedge: armView ? wedge : null, yarn, ...(tier ? { tier } : {}),
    ...(project ? { assembly: { view: aView, fit: seamFit, showOrder: prefs.order } } : {}),
  };
  const roundLabel = (v: number) => {
    const R = rounds[v];
    const P = R && pattern.graph.pieces?.[R.piece ?? -1];
    return P ? `${P.name}, ${R.label}` : R?.label ?? '';
  };
  const stepLabel = (v: number) => chartStepLabel(rounds, v);
  // a piece worked in rows: no flatness band (unless it has a border), no symmetry, no one-repeat
  // view — those switches cannot apply, so they are not offered (issue A4)
  const rowsPiece = layout.mode !== 'radial' && !project;
  const armWord = wedge?.kind === 'arm' ? 'one arm' : wedge?.kind === 'corner' ? 'the corner detail' : 'one repeat';
  const border = layout.rounds.some((r) => r.border);
  // a piece the chart cannot draw faithfully (issue C-vine-leaf): a notice instead of the drawing,
  // and no export or print of it until it is shown anyway
  const [drawAnyway, setDrawAnyway] = useState(false);
  useEffect(() => { setDrawAnyway(false); }, [layout]);
  const cannot = chartCannotDraw(layout, upto, pattern.graph) !== undefined;
  const faultNote = cannot ? '' : chartFaultNote(layout, pattern.graph, upto);
  const hidden = cannot && !drawAnyway;

  const exportSvg = () => { downloadChartSvg(layout, svgOpts, chartFileTitle(title, pattern.meta.source)); toast('Chart downloaded as SVG'); };
  const exportPng = () => {
    downloadChartPng(layout, svgOpts, chartFileTitle(title, pattern.meta.source)).then(() => toast('Chart downloaded as PNG'), (e: Error) => toast(e.message, { tone: 'error' }));
  };
  const print = () => {
    if (!prefs.print) set({ print: true });
    setTimeout(() => window.print(), 120);
  };

  // rounds with arms (snowflake spines, pointed loops) are judged by blocking, not by the circle rule
  const pointed = useMemo(() => new Set(layout.rounds.filter((r) => r.pointed).map((r) => r.index)), [layout]);
  const worst = flat.worst && pointed.has(flat.worst.round)
    ? (() => {
      const dev = (r: typeof flat.rounds[number]) => (r.class === 'cup' ? -r.eMax : r.class === 'ruffle' ? r.eMin : 0);
      return flat.rounds.filter((r) => !pointed.has(r.round) && (r.class === 'cup' || r.class === 'ruffle')).sort((a, b) => dev(b) - dev(a))[0] ?? null;
    })()
    : flat.worst;
  const loose = flat.rounds.filter((r) => r.slackOnly && !pointed.has(r.round));
  const looseList = loose.length > 4 ? `${loose.slice(0, 3).map((r) => r.label).join(', ')} and ${loose.length - 3} more rounds` : loose.map((r) => r.label).join(', ');
  const nodeCount = useMemo(() => {
    const R = rounds[upto];
    return R && R.last >= 0 ? R.last + 1 : pattern.graph.nodes.length;
  }, [rounds, upto, pattern.graph.nodes.length]);

  return (
    <Page wide className={`ch-page${prefs.print ? ' is-print' : ''}`}>
      <PageHeader
        title={title}
        actions={id ? (
          <div className="row">
            <Link className={buttonClass('default', 'sm')} to={patternHref('counter', id)}><Icon name="counter" size={18} />Counter</Link>
            <Button size="sm" icon="pattern" onClick={print} disabled={hidden}>Print the chart</Button>
          </div>
        ) : (
          <div className="row">
            <Link className={buttonClass('default', 'sm')} to="/blanket">Blanket studio</Link>
          </div>
        )}
      />
      <div className="ch-layout">
        <div className="ch-main">
          <div className="ch-toolbar">
            {id ? <PatternPicker value={id} /> : <span className="muted small">Blanket swatch — not saved</span>}
            <div className="ch-slider">
              <Slider
                label="Show up to"
                value={upto}
                min={0}
                max={Math.max(0, rounds.length - 1)}
                onChange={setUpto}
                format={(v) => (project ? `${roundLabel(v)} (${v + 1} of ${rounds.length})` : stepLabel(v))}
              />
            </div>
          </div>
          <div className="ch-print-area">
            <Card className="ch-stage">
              <ChartView
                pattern={pattern}
                params={params}
                layout={layout}
                showFlatness={showFlat}
                showLabels={prefs.labels}
                uptoRound={upto}
                symbolSet={prefs.set}
                scGlyph={prefs.sc}
                terms={terms}
                symmetryOverlay={showSym ? sym : null}
                emphasisNodes={prefs.print ? undefined : emphasis}
                view={view}
                onViewChange={setView}
                tier={tier}
                onTierChange={setTier}
                yarn={yarn}
                assemblyView={aView}
                onAssemblyViewChange={setAView}
                showOrder={prefs.order}
                seamFit={seamFit}
                showBehind={showBehind}
                drawAnyway={drawAnyway}
                onDrawAnywayChange={setDrawAnyway}
              />
            </Card>
            {!hidden && <p className="muted small" style={{ margin: 'var(--s-2) 0 0' }}>
              {nodeCount} stitches and chains shown · drag to pan, pinch or scroll to zoom, double-tap to reset · tap a symbol for what it is
              {project ? ' · zoom in for the symbols; tap a piece or a join stitch for its own view' : ''}
            </p>}
            {faultNote && <p className="ch-faultnote small" role="note">{faultNote}</p>}
            {project && project.problems.length > 0 && (
              <ul className="ch-problems small" aria-label="Placement notes">
                {project.problems.map((m, i) => <li key={i}>{m}</li>)}
              </ul>
            )}
            {showSym && sym && (
              <p className="ch-symkey small" aria-label="Symmetry overlay key">
                <span className="ch-symkey__wedge" aria-hidden="true" /> one repeat (the unit worked {sym.order}×)
                {sym.mirror && <><span className="ch-symkey__axis" aria-hidden="true" /> mirror axes</>}
                {emphasis.length > 0 && <><span className="ch-symkey__emph" aria-hidden="true" /> breaks the repeat <button type="button" className="ch-linkbtn tap-text" onClick={() => setEmphasis([])}>clear</button></>}
              </p>
            )}
          </div>
        </div>

        <aside className="ch-side">
          <Card>
            <h2>Display</h2>
            <div className="ch-toggles">
              {!(rowsPiece && !border) && <Toggle label="Flatness band" checked={prefs.flatness} onChange={(v) => set({ flatness: v })} disabled={(layout.mode !== 'radial' && !border) || prefs.print} />}
              <Toggle label={rowsPiece ? "Row numbers" : "Round numbers"} checked={prefs.labels} onChange={(v) => set({ labels: v })} />
              <Toggle label="Colours" checked={!!yarnAll && prefs.colors} onChange={(v) => set({ colors: v })} disabled={!yarnAll || prefs.print} />
              <Toggle label="Layers behind" checked={hasBehind && prefs.behind} onChange={(v) => set({ behind: v })} disabled={!hasBehind} />
              {!rowsPiece && <Toggle label="Symmetry" checked={prefs.symmetry} onChange={(v) => set({ symmetry: v })} disabled={layout.mode !== 'radial' || prefs.print || !sym?.applicable} />}
              {project && <Toggle label="Assembly order numbers" checked={prefs.order} onChange={(v) => set({ order: v })} />}
              {!project && !(rowsPiece && !wedge) && <Toggle
                label={wedge?.kind === 'corner' ? 'Corner detail' : wedge?.kind === 'arm' ? `One arm (×${wedge.order})` : wedge ? `One repeat (×${wedge.order})` : 'One repeat'}
                checked={armView}
                onChange={(v) => setView(v ? 'arm' : 'all')}
                disabled={!wedge}
              />}
              <Toggle label="Print-friendly" checked={prefs.print} onChange={(v) => set({ print: v })} />
            </div>
            <div className="ch-segs">
              <SegmentedControl
                label="Symbol set"
                value={prefs.set}
                onChange={(v) => set({ set: v })}
                options={[
                  { value: 'cyc', label: 'Standard', title: 'The symbols of the Craft Yarn Council (CYC), as in most English-language charts' },
                  { value: 'jis', label: 'Japanese style', title: 'Japanese-style chart symbols (after the JIS conventions), as in Japanese pattern books' },
                ]}
              />
              {prefs.set === 'jis' && (
                <p className="muted small" style={{ margin: 0 }}>
                  These follow the symbols common in Japanese pattern books. They have not been checked against
                  the Japanese standard itself (JIS), so a symbol may differ from your book.
                </p>
              )}
              <SegmentedControl
                label={copy('Single crochet drawn as')}
                value={prefs.sc}
                onChange={(v) => set({ sc: v })}
                options={[{ value: 'x', label: '×', title: copy('sc drawn as × (most charts)') }, { value: 'plus', label: '+', title: copy('sc drawn as + (some charts, often Japanese)') }]}
              />
              <SegmentedControl
                label="Stitch names"
                value={terms}
                onChange={(v) => setSettings({ terms: v })}
                options={[{ value: 'US', label: 'US terms', title: 'US names (sc, dc…) — the setting used across the app' }, { value: 'UK', label: 'UK terms', title: 'UK names (dc, tr…) — the setting used across the app' }]}
              />
            </div>
          </Card>
          {project && (
            <Card>
              <h2>Pieces</h2>
              <ul className="ch-pieces">
                <li><button type="button" aria-pressed={aView.kind === 'all'} onClick={() => setAView({ kind: 'all' })}>Whole assembly</button></li>
                {project.pieces.filter((P) => P.role !== 'piece' ? false : true).map((P) => (
                  <li key={P.id}>
                    <button type="button" aria-pressed={aView.kind === 'piece' && aView.piece === P.id} onClick={() => setAView({ kind: 'piece', piece: P.id })}>
                      {P.name}{P.def && P.def !== P.name ? <span className="muted"> · {P.def}</span> : null}
                    </button>
                  </li>
                ))}
              </ul>
              {spots.length > 0 && (
                <>
                  <h3 className="ch-subh">Join details</h3>
                  <ul className="ch-pieces">
                    {spots.slice(0, 12).map((sp, i) => (
                      <li key={i}><button type="button" aria-pressed={aView.kind === 'join' && Math.hypot(aView.at.x - sp.at.x, aView.at.y - sp.at.y) < 0.01} onClick={() => setAView({ kind: 'join', at: sp.at, label: sp.label })}>{sp.label}</button></li>
                    ))}
                  </ul>
                </>
              )}
              {flat.joinFit && flat.joinFit.length > 0 && (
                <>
                  <h3 className="ch-subh">Join fit (drawn on the seam lines)</h3>
                  <ul className="ch-report">
                    {flat.joinFit.map((j, i) => (
                      <li key={i}><Badge tone={j.verdict === 'fit' ? 'ok' : j.verdict === 'ease' ? 'warning' : 'error'}>{j.verdict}</Badge><span>{j.message}</span></li>
                    ))}
                  </ul>
                </>
              )}
            </Card>
          )}
          {!rowsPiece && <Card className="ch-symcard">
            <h2>Symmetry</h2>
            <SymmetryPanel
              pattern={pattern}
              report={sym}
              onSelectRound={(r) => setUpto(r)}
              onSelectNodes={(nodes) => { setEmphasis(nodes); setUpto(rounds.length - 1); if (!prefs.symmetry) set({ symmetry: true }); }}
            />
          </Card>}
          <Card>
            <h2>Legend</h2>
            <p className="muted small" style={{ margin: '0 0 var(--s-2)' }} data-terms-note>
              Stitch names in {terms} terms{(pattern.meta.terms === 'UK' ? 'UK' : 'US') !== terms ? ` · the pattern is written in ${pattern.meta.terms === 'UK' ? 'UK' : 'US'} terms` : ''}
            </p>
            <ChartLegend layout={layout} terms={terms} symbolSet={prefs.set} scGlyph={prefs.sc} upto={upto} showFlatness={showFlat} yarn={yarn} />
          </Card>
          {!(rowsPiece && !border && !flat.applicable) && <Card>
            <h2>Flatness by round</h2>
            {!flat.applicable ? (
              <p className="muted small" style={{ margin: 0 }}>
                {flat.rule.name === 'tiles' ? TILES_NOTE : 'Worked in rows — the flatness check applies to pieces worked in the round and to borders worked round rows.'}
              </p>
            ) : (
              <>
                <p className="ch-worst">
                  {worst
                    ? <><ShapeBadge shape={worst.class as 'cup' | 'ruffle'} /> <strong>Worst: {plainFlatness(worst.message)}</strong></>
                    : loose.length
                      ? <><ShapeBadge shape="flat" qualifier="loose-loops" /> Every round has the stitch count to lie flat, but {looseList} only if {loose.length === 1 ? 'its' : 'their'} chain loops sag or stretch to take up the difference (hatched in the band).</>
                      : pointed.size
                        ? <><ShapeBadge shape="flat" /> The rounds before the arms lie flat; the pointed {pointed.size === 1 ? 'round is' : 'rounds are'} judged by blocking.</>
                        : <><ShapeBadge shape="flat" /> Every round lies flat.</>}
                </p>
                {worst && loose.length > 0 && (
                  <p className="muted small" style={{ margin: '0 0 var(--s-2)' }}>
                    Also flat only with loose loops: {looseList}.
                  </p>
                )}
                {(flat.polygon || border) && (
                  <p className="muted small" style={{ margin: '0 0 var(--s-2)' }}>
                    {flat.polygon
                      ? <>Cornered piece: from {rounds[flat.polygon.from]?.label} on, each round is judged against a flat {flat.polygon.stadium ? 'rectangle' : ({ 3: 'triangle', 4: 'square', 5: 'pentagon', 6: 'hexagon', 8: 'octagon' } as Record<number, string>)[flat.polygon.n] ?? `${flat.polygon.n}-gon`} (the corners carry the increases), not a circle.</>
                      : <>The rows are not judged (no centre). The border rounds (R1, R2…) are: each side by whether it has enough stitches for the edge, each corner by whether it adds enough to turn flat.</>}
                  </p>
                )}
                <ul className="ch-report">
                  {flat.rounds.filter((r, i) => r.shape !== 'rows' || !border || i === 0).map((r) => (
                    <li key={r.round} className={worst && worst.round === r.round ? 'is-worst' : undefined}>
                      <button type="button" onClick={() => setUpto(r.round)} aria-label={`Show up to ${r.label}`}>
                        {pointed.has(r.round) ? <Badge tone="outline">Pointed</Badge>
                          : r.class === 'n/a' ? <Badge tone="outline">not judged</Badge>
                          : r.class === 'flat' && verdictLabel(r) !== 'flat' ? <ShapeBadge shape="flat" qualifier={verdictLabel(r).includes('loose') ? 'loose-loops' : 'after-blocking'}>{verdictLabel(r)}</ShapeBadge>
                          : <ShapeBadge shape={r.class} />}
                        <span>{pointed.has(r.round) ? `${r.label}: pointed round — judged by blocking: its arms are stiffened and pinned out to the dashed star (tips and valleys), not laid on a circle.` : border && r.shape === 'rows' ? 'Foundation and rows: worked in rows — not judged (no centre).' : plainFlatness(r.message)}</span>
                      </button>
                    </li>
                  ))}
                </ul>
                <p className="muted small" style={{ margin: 'var(--s-2) 0 0' }}>
                  Worked out from the stitch counts (rounds treated as circles, so cornered motifs read slightly “over”). Tap a round to show the chart up to it.
                </p>
              </>
            )}
          </Card>}
          <Card>
            <h2>Export</h2>
            <div className="ch-export">
              <Button size="sm" icon="download" onClick={exportSvg} disabled={hidden}>SVG</Button>
              <Button size="sm" icon="download" onClick={exportPng} disabled={hidden}>PNG</Button>
              <Button size="sm" onClick={print} disabled={hidden}>Print…</Button>
            </div>
            <p className="muted small" style={{ margin: 'var(--s-2) 0 0' }}>
              {hidden
                ? <>This piece can&apos;t be charted yet, so there is no drawing to export. Show the drawing anyway to export it as it is drawn.</>
                : project
                ? <>Exports the view shown — {aView.kind === 'all' ? 'the whole assembly' : aView.kind === 'piece' ? `${project.pieces[aView.piece]?.name} with its joins` : 'the join detail'} — with its legend. </>
                : armView
                ? wedge!.kind === 'corner'
                  ? <>Exports the corner detail enlarged (all four corners are worked alike), with its legend. Switch to Whole to export the whole piece.</>
                  : <>Exports {armWord} of {wedge!.order} enlarged (“work it ×{wedge!.order}”), with its legend. Switch to Whole to export the whole piece.</>
                : <>Exports the chart as shown (up to {rounds[upto]?.label}), with its legend{wedge ? <> — switch on {armWord} to export it enlarged</> : null}.</>}
              {' '}Symbols after the Craft Yarn Council chart conventions.
            </p>
          </Card>
        </aside>
      </div>
    </Page>
  );
}
