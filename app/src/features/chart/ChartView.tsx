/**
 * Radial symbol chart of a pattern (SVG). Other features embed the chart only through this
 * component and these props; the layout itself is the pure `layoutChart` in `@/core/chart`.
 *
 * Performance: the layout and every symbol's path data are memoised per pattern; symbols are drawn
 * as a few concatenated paths per chunk of ≤ 120 nodes, so moving `highlightNode` re-renders one or
 * two chunks. Pan / zoom writes the transform straight to the DOM (no React state per frame);
 * hit testing uses a grid index, so there are no per-node elements or listeners.
 */
import { memo, useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { Graph, Pattern, Terms } from '@/core/graph';
import { describeNode } from '@/core/graph';
import { paramsFor, type ParamSet } from '@/core/params';
import {
  bandPath, behindDashed, noteLines, NOTE_LH, roundBandPath, behindLoopPaths, boundsUpto, buildHitIndex, chartTiers, edgePath, glyph, hitTest, levelBounds, lodGlyph, hullPath, layoutChart, magicRingGlyph, scFeet, paddingRingGlyph, roundAt, symbolRoom, startMarkPath, symmetryWedge, tierLevels, wedgeNote,
  POINTED_NOTE, yarnHalos, c2cTileFills, chartVerdict, type AssemblyView, type ChartLayout, type ChartVerdict, type ScGlyph, type SeamFit, type SymbolSet, type WedgeView, type YarnColors,
} from '@/core/chart';
import { CordLines } from './CordLines';
import { ProjectChart } from './ProjectChart';
import { analyzeSymmetry, declaredSymmetry, type SymmetryReport } from '@/core/symmetry';
import { useSettings } from '@/store/settings';
import { Button } from '@/ui';
import './chart.css';
import { plainFlatness } from '@/core/flatness';

export interface ChartViewProps {
  pattern: Pattern;
  /** Parameter set used for layout proportions and the flatness band. Default: paramsFor(pattern). */
  params?: ParamSet;
  /** Draw the per-round flat / cup / ruffle colour band. Default true. */
  showFlatness?: boolean;
  /** Draw only rounds 0..uptoRound (index into graph.rounds). Default: all. */
  uptoRound?: number;
  /** Node to emphasise (the counter's current stitch). Nodes before it are drawn as done when `dimAfter` is set. */
  highlightNode?: number;
  /** Fade nodes after highlightNode (work not yet done). */
  dimAfter?: boolean;
  onNodeClick?: (nodeId: number) => void;
  className?: string;
  style?: React.CSSProperties;
  // ---- optional additions (chart feature) ----
  /** Round number labels at the start of each round. Default true. */
  showLabels?: boolean;
  /** 'cyc' (default) or 'jis' symbol conventions. */
  symbolSet?: SymbolSet;
  /** Single crochet drawn as '×' (default) or '+'. */
  scGlyph?: ScGlyph;
  /** Terms for tooltips. Default: the app setting. */
  terms?: Terms;
  /** A precomputed layout (must be of this pattern); saves recomputing it. */
  layout?: ChartLayout;
  /** Called when a round band (not a symbol) is tapped. */
  onRoundClick?: (round: number) => void;
  /** Accessible name. Default: "Symbol chart of <title>". */
  ariaLabel?: string;
  /**
   * Symmetry overlay (radial charts): the n sector lines, ONE repeat wedge shaded (the unit that is
   * repeated), and mirror axes as dashed lines when the piece is dihedral. From `analyzeSymmetry`.
   */
  symmetryOverlay?: SymmetryReport | null;
  /** Nodes to emphasise with a ring (e.g. the stitches that break a repeat). */
  emphasisNodes?: number[];
  /**
   * 'all': the whole piece; 'arm': one repeat wedge enlarged (one arm of a snowflake, one repeat
   * of a doily, one side and corner of a polygon), "×n" noted, the rest ghosted — or, for a body in
   * rows with a border round it, the corner detail (one corner, the first rows, every border
   * round). Controlled when given; otherwise the view keeps its own state, starting on 'arm' for
   * pointed pieces (snowflakes) and for bordered swatches of some size on narrow screens.
   */
  view?: ChartViewMode;
  onViewChange?: (v: ChartViewMode) => void;
  /**
   * A layered piece (core/chart tiers.ts): the tier shown, 1-based, the tier in front ghosted;
   * 0 = every tier. Controlled when given (with onTierChange); otherwise the view keeps its own.
   */
  tier?: number;
  onTierChange?: (tier: number) => void;
  /** Hide the Whole / One arm buttons. Default false. */
  hideViewControls?: boolean;
  /**
   * Draw the layers behind (rounds worked behind the last one, tiers of leaves or petals behind
   * the tier in front, notation.md 3.13). Default true; false shows the front layer alone.
   */
  showBehind?: boolean;
  /** Yarn colours (`yarnColorsOf(pattern)`): each symbol on a soft halo of the colour it is worked in. */
  yarn?: YarnColors | null;
  // ---- multi-piece patterns (ProjectChart.tsx): the assembled chart
  /** Whole assembly, one piece, or a join detail. Controlled when given. */
  assemblyView?: AssemblyView;
  onAssemblyViewChange?: (v: AssemblyView) => void;
  /** Assembly order numbers on the pieces. */
  showOrder?: boolean;
  /** Join fit per joined side pair: seam lines coloured fit / ease / pucker. */
  seamFit?: SeamFit;
  /** The "you are here" mini map in the one-piece view. Default true. */
  miniMap?: boolean;
  /**
   * A piece the chart cannot draw faithfully (core/chart faithful.ts, issue C-vine-leaf) shows a
   * notice instead of the drawing, with a "Show the drawing anyway" button. True draws it anyway.
   * Controlled when given (with onDrawAnywayChange); otherwise the view keeps its own state.
   */
  drawAnyway?: boolean;
  onDrawAnywayChange?: (v: boolean) => void;
}

export type ChartViewMode = 'all' | 'arm';

/** Symbols are drawn at least this many screen pixels per chart unit (one sc wide), room permitting. */
const MIN_PX_PER_UNIT = 22;
/** Below this many screen pixels per chart unit a crowded chart (≥ LOD_NODES) is drawn in plain strokes until zoomed in. */
const LOD_PX = 9;
const LOD_NODES = 700;
/**
 * Round numbers are drawn 0.42 chart units tall (chart.css). Below this many screen pixels they
 * cannot be read (about 3 px on a big chart on a phone, issue A6): they are left out until the
 * chart is zoomed in far enough, and a tap on a stitch names its round. Display only: the layout
 * and the SVG export are unchanged.
 */
export const LABEL_UNITS = 0.42;
export const MIN_LABEL_PX = 8;
/** Are round numbers legible at this many screen pixels per chart unit? */
export const labelsLegible = (pxPerUnit: number) => !(pxPerUnit > 0) || LABEL_UNITS * pxPerUnit >= MIN_LABEL_PX;
/** On screens narrower than this a pointed chart opens on one arm, a bordered piece on its corner. */
const NARROW_PX = 600;
/** A bordered piece of at least this many stitches opens on its corner detail on a narrow screen. */
const CORNER_FIRST_NODES = 150;
/**
 * Above this many stitches the chart is not drawn; a message says so. The same cap as the
 * compiler's and the row counter's (50 000): a 50 k-stitch blanket lays out in about 0.2 s and a
 * 48 k-stitch circle in about 0.5 s (measured), and a chart that big opens in its low-detail mode.
 */
export const MAX_CHART_NODES = 50_000;

/** Short name of the one-repeat view of a chart (button and toggle labels). */
export function wedgeLabel(w: Pick<WedgeView, 'kind' | 'order'>): string {
  return w.kind === 'corner' ? 'Corner detail' : `${w.kind === 'arm' ? 'One arm' : 'One repeat'} ×${w.order}`;
}

/** Should this chart open on its arm / corner view (narrow screen)? */
export function preferWedge(layout: ChartLayout, width: number): boolean {
  if (!(width > 0 && width < NARROW_PX)) return false;
  if (layout.rounds.some((r) => r.pointed)) return true;
  return layout.shape?.kind === 'border' && layout.nodes.length >= CORNER_FIRST_NODES;
}

const symCache = new WeakMap<object, SymmetryReport | null>();
/** Memoised symmetry analysis of a pattern's graph (for the one-repeat view). */
export function chartSymmetry(pattern: Pattern): SymmetryReport | null {
  if (symCache.has(pattern.graph)) return symCache.get(pattern.graph)!;
  let r: SymmetryReport | null = null;
  try { r = analyzeSymmetry(pattern.graph, { intended: declaredSymmetry(pattern.meta) }); } catch { r = null; }
  symCache.set(pattern.graph, r);
  return r;
}

/**
 * The one-repeat wedge of a chart: centred on an arm (pointed pieces) or on the symmetry frame's
 * first repeat; null when the piece has no rotational symmetry (the view then stays whole).
 */
export function chartWedge(layout: ChartLayout, sym: SymmetryReport | null | undefined): WedgeView | null {
  return symmetryWedge(layout, sym);
}

export function useChartWedge(pattern: Pattern, layout: ChartLayout): WedgeView | null {
  return useMemo(() => chartWedge(layout, chartSymmetry(pattern)), [pattern, layout]);
}

const CHUNK = 120;
const layoutCache = new WeakMap<object, Map<string, ChartLayout>>();

/** Memoised layout for a pattern + parameter set (shared by every view of the same graph). */
export function getChartLayout(pattern: Pattern, params: ParamSet): ChartLayout {
  let m = layoutCache.get(pattern.graph);
  if (!m) { m = new Map(); layoutCache.set(pattern.graph, m); }
  let l = m.get(params.id);
  if (!l) { l = layoutChart(pattern.graph, params); m.set(params.id, l); }
  return l;
}

export function useChartLayout(pattern: Pattern, params?: ParamSet): ChartLayout {
  const p = params ?? paramsFor(pattern);
  return useMemo(() => getChartLayout(pattern, p), [pattern, p]);
}

type Tip = { x: number; y: number; title: string; lines: string[]; pinned: boolean };
type View = { k: number; x: number; y: number };

const verdictCache = new WeakMap<ChartLayout, { graph?: Graph; v: ChartVerdict }>();
/** Memoised `chartVerdict` of a layout: is it drawn as a faithful chart (of `graph`, when given)? */
export function getChartVerdict(layout: ChartLayout, graph?: Graph): ChartVerdict {
  const c = verdictCache.get(layout);
  if (c && c.graph === graph) return c.v;
  const v = chartVerdict(layout, graph);
  verdictCache.set(layout, { graph, v });
  return v;
}

/**
 * The first round, up to `uptoRound` (all when undefined), that the chart cannot draw faithfully;
 * undefined when every round shown is drawn faithfully.
 */
export function chartCannotDraw(layout: ChartLayout, uptoRound?: number, graph?: Graph): number | undefined {
  return getChartVerdict(layout, graph).unusable.find((r) => uptoRound === undefined || r <= uptoRound);
}

/** Why a round is not shown as a chart: its stitches in the wrong places, too crowded to read, or stitches missing or wrong. */
export type CannotDrawReason = 'tangled' | 'crowded' | 'wrong';
export function cannotDrawReason(v: ChartVerdict, round: number): CannotDrawReason {
  if (v.failing.some((t) => t.round === round)) return 'tangled';
  return v.faults.filter((f) => f.round === round).every((f) => f.kind === 'crowded' || f.kind === 'overlap') ? 'crowded' : 'wrong';
}

/** One line on the few stitches a chart that is shown draws wrong or one on the other; '' when there are none. */
export function chartFaultNote(layout: ChartLayout, graph: Graph, uptoRound?: number): string {
  const fs = getChartVerdict(layout, graph).faults.filter((f) => uptoRound === undefined || f.round <= uptoRound);
  if (!fs.length) return '';
  const names = [...new Set(fs.map((f) => layout.rounds[f.round]?.label ?? `round ${f.round + 1}`))];
  const where = names.length > 3 ? `${names.slice(0, 3).join(', ')} and ${names.length - 3} more` : names.join(', ');
  const n = new Set(fs.flatMap((f) => f.nodes)).size;
  const how = fs.every((f) => f.kind === 'overlap' || f.kind === 'crowded') ? 'on top of a neighbour' : 'on top of a neighbour or out of place';
  return `${n === 1 ? 'One stitch is' : `${n} stitches are`} drawn ${how} (${where}). Go by the written pattern there.`;
}

/** The chart, or — for a pattern too big to chart here — a message instead (the page stays responsive). */
export function ChartView(props: ChartViewProps) {
  const n = props.pattern.graph.nodes.length;
  if (!props.layout && n > MAX_CHART_NODES) return <ChartTooBig nodes={n} className={props.className} style={props.style} />;
  return <FaithfulGate {...props} />;
}

/** A piece the chart cannot draw faithfully: the notice, or the drawing when asked for anyway. */
function FaithfulGate(props: ChartViewProps) {
  const params = props.params ?? paramsFor(props.pattern);
  const computed = useChartLayout(props.pattern, params);
  const layout = props.layout ?? computed;
  const graph = props.pattern.graph;
  const round = useMemo(() => chartCannotDraw(layout, props.uptoRound, graph), [layout, props.uptoRound, graph]);
  const [own, setOwn] = useState(false);
  const anyway = props.drawAnyway ?? own;
  const setAnyway = (v: boolean) => { if (props.drawAnyway === undefined) setOwn(v); props.onDrawAnywayChange?.(v); };
  const label = round === undefined ? '' : layout.rounds[round]?.label ?? `round ${round + 1}`;
  const reason = round === undefined ? 'tangled' : cannotDrawReason(getChartVerdict(layout, graph), round);
  if (round !== undefined && !anyway) {
    return <ChartCannotDrawNotice reason={reason} roundLabel={label} onShow={() => setAnyway(true)} className={props.className} style={props.style} />;
  }
  const chart = props.pattern.graph.pieces?.length ? <ProjectChartHost {...props} /> : <ChartViewInner {...props} />;
  if (round === undefined) return chart;
  return (
    <>
      <p className="ch-anyway small" role="note">
        Drawing shown anyway: {reason === 'crowded' ? `in ${label}, symbols lie on top of each other` : `from ${label} on, stitches are not in their real places`}.{' '}
        <button type="button" className="ch-linkbtn tap-text" onClick={() => setAnyway(false)}>Hide the drawing</button>
      </p>
      {chart}
    </>
  );
}

/** The notice shown in place of a drawing the chart cannot make faithfully (issue C-vine-leaf). */
export function ChartCannotDrawNotice({ roundLabel, reason = 'tangled', onShow, className, style }: {
  roundLabel: string; reason?: CannotDrawReason; onShow: () => void; className?: string; style?: React.CSSProperties;
}) {
  return (
    <div className={`ch-view ch-toobig ch-cannot${className ? ` ${className}` : ''}`} style={style} role="note" aria-label="Chart not drawn">
      {reason === 'crowded' ? (
        <p>
          <strong>This piece can&apos;t be charted legibly.</strong> Its parts lie so close together that in {roundLabel} many
          symbols would be drawn on top of each other, and you could not tell which stitch goes where.
        </p>
      ) : reason === 'wrong' ? (
        <p>
          <strong>This piece can&apos;t be charted yet.</strong> In {roundLabel} some stitches would be missing from the
          drawing or drawn in the wrong places.
        </p>
      ) : (
        <p>
          <strong>This piece can&apos;t be charted yet.</strong> The chart lays pieces out on circles, in rows and in a few
          set shapes. This one is built another way, and from {roundLabel} on its stitches would be drawn in the wrong
          places, with their stems crossing each other.
        </p>
      )}
      <p>
        The written pattern and its stitch counts are not affected: the pattern text, the Counter and the 3D view still work.
      </p>
      <Button size="sm" onClick={onShow}>Show the drawing anyway</Button>
    </div>
  );
}

/** A multi-piece pattern: the assembled chart (ProjectChart.tsx). */
function ProjectChartHost(props: ChartViewProps) {
  const settingsTerms = useSettings((s) => s.terms);
  const params = props.params ?? paramsFor(props.pattern);
  const computed = useChartLayout(props.pattern, params);
  const layout = props.layout?.project ? props.layout : computed;
  return (
    <ProjectChart
      pattern={props.pattern} layout={layout} showFlatness={props.showFlatness} uptoRound={props.uptoRound} highlightNode={props.highlightNode}
      dimAfter={props.dimAfter} onNodeClick={props.onNodeClick} className={props.className} style={props.style} showLabels={props.showLabels}
      symbolSet={props.symbolSet} scGlyph={props.scGlyph} terms={props.terms ?? settingsTerms} ariaLabel={props.ariaLabel} yarn={props.yarn}
      emphasisNodes={props.emphasisNodes} view={props.assemblyView} onViewChange={props.onAssemblyViewChange} hideViewControls={props.hideViewControls}
      showOrder={props.showOrder} symmetryOverlay={props.symmetryOverlay} fit={props.seamFit} miniMap={props.miniMap}
    />
  );
}

export function ChartTooBig({ nodes, className, style }: { nodes: number; className?: string; style?: React.CSSProperties }) {
  return (
    <div className={`ch-view ch-toobig${className ? ` ${className}` : ''}`} style={style} role="note">
      <p>
        <strong>Too big to chart here:</strong> {nodes.toLocaleString('en')} stitches and chains. A symbol chart is read a
        repeat at a time — chart a swatch or one motif instead (the blanket studio's swatch chart shows the stitch pattern
        and the border&apos;s corners).
      </p>
    </div>
  );
}

function ChartViewInner(props: ChartViewProps) {
  const {
    pattern, showFlatness = true, uptoRound, highlightNode, dimAfter, onNodeClick, className, style,
    showLabels = true, symbolSet = 'cyc', scGlyph = 'x', onRoundClick, symmetryOverlay, emphasisNodes, hideViewControls, yarn,
    showBehind = true,
  } = props;
  const settingsTerms = useSettings((s) => s.terms);
  const terms = props.terms ?? settingsTerms;
  const params = props.params ?? paramsFor(pattern);
  const computed = useChartLayout(pattern, params);
  const full = props.layout ?? computed;
  const graph = pattern.graph;
  const wedge = useChartWedge(pattern, full);

  // ---- whole / one-arm view (controlled or own state)
  const rootRef = useRef<HTMLDivElement>(null);
  const [ownView, setOwnView] = useState<ChartViewMode | null>(null);
  useLayoutEffect(() => {
    if (ownView !== null) return;
    const w = typeof window !== 'undefined' ? window.innerWidth : 1000;
    setOwnView(preferWedge(full, w) && highlightNode === undefined ? 'arm' : 'all');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [full]);
  // ---- tiers of a layered piece (a rose, a star of petals): one tier at a time, the tier in front
  // ghosted, over the whole piece (a tier is a ring of petals: a one-repeat crop of it shows a petal or two)
  const tiers = useMemo(() => chartTiers(full), [full]);
  const [ownTier, setOwnTier] = useState(0);
  useEffect(() => { setOwnTier(0); }, [full]);
  const tierSel = props.tier ?? ownTier;
  const setTierSel = (t: number) => { if (props.tier === undefined) setOwnTier(t); props.onTierChange?.(t); };
  const tier = tierSel > 0 && tierSel <= tiers.length ? tierSel : 0;
  const mode: ChartViewMode = !tier && (props.view ?? ownView ?? 'all') === 'arm' && wedge ? 'arm' : 'all';
  const setMode = (v: ChartViewMode) => { if (props.view === undefined) setOwnView(v); props.onViewChange?.(v); };
  const W8 = mode === 'arm' ? wedge : null;
  // (one repeat of a layered piece, every tier at once: the other repeats left out, not ghosted —
  // ghosted, every tier's neighbouring petals crossed the wedge, too busy to read on a phone)
  const layout = W8 ? W8.layout : full;

  const tierLv = useMemo(() => (tier ? tierLevels(layout, tiers, tier) : null), [tier, tiers, layout]);
  const tierRounds = useMemo(() => {
    if (!tier) return null;
    const own = new Set(tiers[tier - 1].rounds);
    const shown = new Set([...own, ...(tiers[tier - 2]?.rounds ?? [])]);
    return { own, shown };
  }, [tier, tiers]);
  /** Per node: the one-repeat view's levels and the tier's, combined (0 = left out with a tier chosen). */
  const level = useMemo(() => {
    if (!tierLv) return W8?.inside;
    if (!W8) return tierLv;
    const out = new Uint8Array(tierLv.length);
    for (let i = 0; i < out.length; i++) out[i] = Math.min(tierLv[i], W8.inside[i] ?? 0);
    return out;
  }, [tierLv, W8]);
  const lastRound = layout.rounds.length - 1;
  const upto = uptoRound === undefined ? lastRound : Math.max(0, Math.min(lastRound, uptoRound));
  const lastNode = useMemo(() => {
    for (let r = upto; r >= 0; r--) if (layout.rounds[r]?.last >= 0) return layout.rounds[r].last;
    return -1;
  }, [layout, upto]);

  // ---- symbol size: marks grow when the chart is shown small (screen px per chart unit at the
  // current zoom), never past the room the layout leaves between symbols
  const room = useMemo(() => symbolRoom(layout, W8 ? W8.inside : undefined), [layout, W8]);
  const [box, setBox] = useState({ w: 0, h: 0 });
  useEffect(() => {
    const el = rootRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(() => setBox((b) => (Math.abs(b.w - el.clientWidth) < 2 && Math.abs(b.h - el.clientHeight) < 2 ? b : { w: el.clientWidth, h: el.clientHeight })));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const [zoomQ, setZoomQ] = useState(1);
  // (a strip below the chart for the view buttons)
  const barStrip = !hideViewControls && !!wedge;
  // (and a strip above it for the tier chips)
  const tierStrip = !hideViewControls && tiers.length > 1;
  const vb0 = useMemo(() => {
    const tb = tierLv ? levelBounds(layout, tierLv, W8 ? W8.inside : undefined, W8 ? 1 : 0.7) : null;
    const b = tb ?? (W8 ? { ...W8.bounds } : boundsUpto(layout, upto, 0.7));
    if (tierStrip) b.minY -= 0.09 * (b.maxY - b.minY);
    if (barStrip) b.maxY += W8 ? 1.3 : 0.09 * (b.maxY - b.minY);
    return b;
  }, [W8, layout, upto, barStrip, tierLv, tierStrip]);
  const fitPx = box.w > 0 ? Math.min(box.w / (vb0.maxX - vb0.minX), box.h > 0 ? box.h / (vb0.maxY - vb0.minY) : Infinity) : 0;
  const want = fitPx > 0 ? MIN_PX_PER_UNIT / (fitPx * zoomQ) : 1;
  // level of detail: a crowded chart shown small draws plain stems and chain strokes (lodGlyph)
  const lod = !W8 && fitPx > 0 && fitPx * zoomQ < LOD_PX && layout.nodes.length >= LOD_NODES;
  // (too small to read when the whole chart is shown: a strip above the chart says so — kept while
  // zoomed in, so the chart does not jump — and never lies over the stitches)
  const hintStrip = showLabels && fitPx > 0 && !labelsLegible(fitPx);
  const labelsShown = showLabels && labelsLegible(fitPx * zoomQ);
  const markK = lod ? 1 : Math.round(Math.max(1, Math.min(room, want)) * 10) / 10;
  // lines thicken a little more than the marks grow (thicker strokes do not collide)
  const strokeK = Math.round(Math.max(1, Math.min(1.5, want)) * 10) / 10;

  // ---- symbol path data, per node (memoised per layout + symbol options)
  const glyphs = useMemo(() => {
    const o0 = { set: symbolSet, sc: scGlyph, scale: markK };
    // (stems standing on a single crochet start at its cross)
    const o = lod ? o0 : { ...o0, feet: scFeet(layout.nodes, o0) };
    const stroke: string[] = new Array(layout.nodes.length);
    const fill: string[] = new Array(layout.nodes.length);
    // (the stems of a round worked behind are drawn dashed)
    const dash: string[] | undefined = layout.nodes.some((n) => n.behind) ? new Array(layout.nodes.length).fill('') : undefined;
    const draw = lod ? lodGlyph : glyph;
    for (const n of layout.nodes) {
      const g = draw(n, o);
      if (dash && n.behind && behindDashed(n)) { dash[n.id] = g.stroke; stroke[n.id] = ''; } else stroke[n.id] = g.stroke;
      fill[n.id] = g.fill;
    }
    return { stroke, fill, dash };
  }, [layout, symbolSet, scGlyph, markK, lod]);

  // yarn colours: one halo path per colour under the symbols
  // corner-to-corner tiles: a faint square per tile in its colour, under the halos
  const tileFills = useMemo(() => (yarn ? c2cTileFills(layout, yarn, upto) : []), [layout, yarn, upto]);
  const halos = useMemo(() => (yarn ? yarnHalos(layout, yarn, (id) => ({ stroke: (glyphs.stroke[id] ?? '') + (glyphs.dash?.[id] ?? ''), fill: glyphs.fill[id] ?? '' }), upto, W8?.inside) : []),
    [yarn, layout, glyphs, upto, W8]);

  const chunks = useMemo(() => {
    const out: { round: number; from: number; to: number; behind: boolean }[] = [];
    const N = layout.nodes;
    for (const r of layout.rounds) {
      if (r.first < 0) continue;
      // (split where the layer changes: a tier of a round can lie behind the one in front)
      let a = r.first;
      while (a <= r.last) {
        const bh = !!N[a]?.behind;
        let b = a;
        while (b + 1 <= r.last && b + 1 - a < CHUNK && !!N[b + 1]?.behind === bh) b++;
        out.push({ round: r.index, from: a, to: b, behind: bh });
        a = b + 1;
      }
    }
    // a round worked behind is drawn first, under the rest
    return out.some((c) => c.behind) ? [...out.filter((c) => c.behind), ...out.filter((c) => !c.behind)] : out;
  }, [layout]);
  const behindLoops = useMemo(() => (showBehind ? behindLoopPaths(layout, upto, tierRounds ? (r) => tierRounds.own.has(r) : undefined) : ''), [layout, upto, showBehind, tierRounds]);

  const bands = useMemo(() => {
    if (layout.mode !== 'radial') {
      // a body in rows: only its border rounds have a band (edge fit + corner rule), and only with the flatness band on
      return layout.rounds.filter((r) => r.border && r.frame && r.first >= 0 && r.flat && r.flat.class !== 'n/a').map((r) => ({
        index: r.index, d: bandPath(layout, r.index), edge: r.flat!.class !== 'flat' ? edgePath(r) : '',
        cls: r.flat!.class, message: plainFlatness(r.flat!.message), loose: false,
      }));
    }
    // (lobes, lobes.ts: no band — drawn by their symbols alone)
    return layout.rounds.filter((r) => r.first >= 0 && !r.lobed && (r.r > r.r0 || r.pointed || !!r.center)).map((r) => (r.pointed
      // a pointed round is judged by blocking: no tint (a filled star reads as a flower), only the
      // faint dashed outline it is pinned out to (tips and valley pins)
      ? { index: r.index, d: '', edge: W8 ? wedgeHull(r.hull ?? [], W8.half) : hullPath(r), cls: 'pointed', message: POINTED_NOTE, loose: false }
      : {
        index: r.index, d: bandPath(layout, r.index), edge: r.flat && r.flat.class !== 'flat' && r.flat.class !== 'n/a' ? edgePath(r) : '',
        cls: r.flat?.class ?? 'n/a', message: plainFlatness(r.flat?.message ?? ''), loose: !!r.flat?.slackOnly,
      }));
  }, [layout, W8]);

  const symGeo = useMemo(() => (W8 ? null : symmetryGeometry(layout, symmetryOverlay, upto)), [W8, layout, symmetryOverlay, upto]);
  const emph = useMemo(() => (emphasisNodes ?? []).filter((id) => id >= 0 && id <= lastNode).map((id) => layout.nodes[id]).filter(Boolean), [emphasisNodes, lastNode, layout]);

  const hitIndex = useMemo(() => buildHitIndex(layout), [layout]);
  const vb = vb0;
  const vbW = vb.maxX - vb.minX, vbH = vb.maxY - vb.minY;

  // ---- pan / zoom (imperative)
  const svgRef = useRef<SVGSVGElement>(null);
  const gRef = useRef<SVGGElement>(null);
  const view = useRef<View>({ k: 1, x: 0, y: 0 });
  const [zoomed, setZoomed] = useState(false);
  const applyView = useCallback(() => {
    const v = view.current;
    gRef.current?.setAttribute('transform', `translate(${v.x} ${v.y}) scale(${v.k})`);
    const z = Math.abs(v.k - 1) > 1e-3 || Math.abs(v.x) > 1e-3 || Math.abs(v.y) > 1e-3;
    setZoomed((p) => (p === z ? p : z));
    // symbol size follows the zoom in steps (re-drawing glyphs per frame would be wasteful)
    const q = Math.pow(1.25, Math.round(Math.log(v.k) / Math.log(1.25)));
    setZoomQ((p) => (Math.abs(p - q) < 1e-6 ? p : q));
  }, []);
  const reset = useCallback(() => { view.current = { k: 1, x: 0, y: 0 }; applyView(); }, [applyView]);
  useLayoutEffect(() => { reset(); }, [layout, reset, mode]);

  const toUser = (clientX: number, clientY: number) => {
    const svg = svgRef.current;
    const m = svg?.getScreenCTM();
    if (!svg || !m) return { x: 0, y: 0 };
    const p = new DOMPoint(clientX, clientY).matrixTransform(m.inverse());
    return { x: p.x, y: p.y };
  };
  const toChart = (clientX: number, clientY: number) => {
    const u = toUser(clientX, clientY);
    const v = view.current;
    return { x: (u.x - v.x) / v.k, y: (u.y - v.y) / v.k };
  };
  const zoomAt = useCallback((ux: number, uy: number, factor: number) => {
    const v = view.current;
    const k = Math.min(40, Math.max(0.5, v.k * factor));
    const f = k / v.k;
    view.current = { k, x: ux - (ux - v.x) * f, y: uy - (uy - v.y) * f };
    applyView();
  }, [applyView]);

  useEffect(() => {
    const svg = svgRef.current;
    if (!svg) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const m = svg.getScreenCTM();
      if (!m) return;
      const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(m.inverse());
      const dy = e.deltaMode === 1 ? e.deltaY * 16 : e.deltaY;
      zoomAt(p.x, p.y, Math.exp(-dy * 0.0018));
    };
    svg.addEventListener('wheel', onWheel, { passive: false });
    return () => svg.removeEventListener('wheel', onWheel);
  }, [zoomAt]);

  // ---- tooltip
  const [tip, setTip] = useState<Tip | null>(null);
  const hatchId = `ch-hatch${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`;
  const tipFor = useCallback((clientX: number, clientY: number, pinned: boolean): { tip: Tip | null; node: number; round: number } => {
    const root = rootRef.current;
    if (!root) return { tip: null, node: -1, round: -1 };
    const c = toChart(clientX, clientY);
    const rect = root.getBoundingClientRect();
    const scale = (svgRef.current?.getScreenCTM()?.a ?? 1) * view.current.k; // px per chart unit
    const reach = Math.max(0.45, Math.min(1.2, 22 / Math.max(scale, 1e-6)));
    let id = hitTest(hitIndex, c.x, c.y, reach, upto);
    if (id >= 0 && tierLv && !tierLv[id]) id = -1;
    const at = { x: clientX - rect.left, y: clientY - rect.top };
    if (id >= 0) {
      const n = graph.nodes[id];
      const R = layout.rounds[n.round];
      const lines = [R?.pointed ? `${R.label}: ${POINTED_NOTE}` : showFlatness && R?.flat && R.flat.class !== 'n/a' ? plainFlatness(R.flat.message) : R?.label ?? ''];
      return { tip: { ...at, title: describeNode(graph, id, { terms }), lines, pinned }, node: id, round: n.round };
    }
    const r = roundAt(layout, c.x, c.y, upto);
    if (r >= 0) {
      const R = layout.rounds[r];
      const msg = R.pointed ? `Pointed round — judged by how it blocks, not by its stitch count` : showFlatness && R.flat && R.flat.class !== 'n/a' ? plainFlatness(R.flat.message) : '';
      return { tip: { ...at, title: R.label, lines: msg ? [msg] : [], pinned }, node: -1, round: r };
    }
    return { tip: null, node: -1, round: -1 };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hitIndex, graph, layout, terms, upto, showFlatness, tierLv]);

  // ---- pointers: drag to pan, two fingers to pinch, tap / double tap
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const gesture = useRef<{ moved: boolean; startX: number; startY: number; lastTap: number; lastTapX: number; lastTapY: number; pinchD: number }>(
    { moved: false, startX: 0, startY: 0, lastTap: 0, lastTapX: 0, lastTapY: 0, pinchD: 0 },
  );
  const hoverRaf = useRef(0);

  const onPointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    try { (e.currentTarget as Element).setPointerCapture(e.pointerId); } catch { /* not capturable */ }
    const g = gesture.current;
    if (pointers.current.size === 1) { g.moved = false; g.startX = e.clientX; g.startY = e.clientY; }
    if (pointers.current.size === 2) {
      const [a, b] = [...pointers.current.values()];
      g.pinchD = Math.hypot(a.x - b.x, a.y - b.y);
      g.moved = true;
    }
  };
  const onPointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    const P = pointers.current;
    const prev = P.get(e.pointerId);
    if (!prev) {
      if (e.pointerType === 'mouse' && !tip?.pinned) {
        const { clientX, clientY } = e;
        cancelAnimationFrame(hoverRaf.current);
        hoverRaf.current = requestAnimationFrame(() => {
          const t = tipFor(clientX, clientY, false).tip;
          setTip((old) => (old?.title === t?.title && old?.lines[0] === t?.lines[0] && old && t ? { ...t } : t));
        });
      }
      return;
    }
    const g = gesture.current;
    if (P.size === 1) {
      if (!g.moved && Math.hypot(e.clientX - g.startX, e.clientY - g.startY) < 6) return;
      g.moved = true;
      const a = toUser(prev.x, prev.y), b = toUser(e.clientX, e.clientY);
      view.current = { ...view.current, x: view.current.x + b.x - a.x, y: view.current.y + b.y - a.y };
      applyView();
      setTip(null);
    } else if (P.size === 2) {
      const others = [...P.entries()].filter(([id]) => id !== e.pointerId).map(([, p]) => p);
      const o = others[0];
      const d = Math.hypot(e.clientX - o.x, e.clientY - o.y);
      const midPrev = toUser((prev.x + o.x) / 2, (prev.y + o.y) / 2);
      const mid = toUser((e.clientX + o.x) / 2, (e.clientY + o.y) / 2);
      if (g.pinchD > 0) zoomAt(midPrev.x, midPrev.y, d / g.pinchD);
      view.current = { ...view.current, x: view.current.x + mid.x - midPrev.x, y: view.current.y + mid.y - midPrev.y };
      applyView();
      g.pinchD = d;
    }
    P.set(e.pointerId, { x: e.clientX, y: e.clientY });
  };
  const onPointerUp = (e: React.PointerEvent<SVGSVGElement>) => {
    const P = pointers.current;
    if (!P.has(e.pointerId)) return;
    P.delete(e.pointerId);
    const g = gesture.current;
    if (P.size > 0 || g.moved) { if (P.size === 0) g.moved = false; return; }
    // a tap
    const now = performance.now();
    if (now - g.lastTap < 320 && Math.hypot(e.clientX - g.lastTapX, e.clientY - g.lastTapY) < 30) {
      g.lastTap = 0;
      reset();
      setTip(null);
      return;
    }
    g.lastTap = now; g.lastTapX = e.clientX; g.lastTapY = e.clientY;
    const hit = tipFor(e.clientX, e.clientY, e.pointerType !== 'mouse');
    setTip(hit.tip);
    if (hit.node >= 0) onNodeClick?.(hit.node);
    else if (hit.round >= 0) onRoundClick?.(hit.round);
  };
  const onPointerCancel = (e: React.PointerEvent<SVGSVGElement>) => { pointers.current.delete(e.pointerId); gesture.current.moved = false; };

  const onKeyDown = (e: React.KeyboardEvent) => {
    const cx = vb.minX + vbW / 2, cy = vb.minY + vbH / 2;
    const step = Math.min(vbW, vbH) * 0.08;
    const pan = (dx: number, dy: number) => { view.current = { ...view.current, x: view.current.x + dx, y: view.current.y + dy }; applyView(); };
    switch (e.key) {
      case '+': case '=': zoomAt(cx, cy, 1.25); break;
      case '-': case '_': zoomAt(cx, cy, 0.8); break;
      case '0': reset(); break;
      case 'ArrowLeft': pan(step, 0); break;
      case 'ArrowRight': pan(-step, 0); break;
      case 'ArrowUp': pan(0, step); break;
      case 'ArrowDown': pan(0, -step); break;
      case 'Escape': setTip(null); return;
      default: return;
    }
    e.preventDefault();
  };

  useEffect(() => { setTip(null); }, [pattern, upto]);

  // ---- render
  const hl = highlightNode !== undefined && highlightNode >= 0 && highlightNode <= lastNode ? layout.nodes[highlightNode] : undefined;
  const hlGlyph = useMemo(() => (hl ? glyph(hl, { set: symbolSet, sc: scGlyph }) : null), [hl, symbolSet, scGlyph]);
  const cut = dimAfter && hl ? hl.id : undefined;
  const title = props.ariaLabel ?? `Symbol chart of ${pattern.meta.title || 'the pattern'}`;
  const ring = layout.ring?.kind === 'magic' ? magicRingGlyph(layout.ring.r) : layout.ring?.kind === 'padding' ? paddingRingGlyph(layout.ring.r, layout.ring.wraps) : null;
  const showBar = !hideViewControls && !!wedge;

  return (
    <div
      ref={rootRef}
      className={`ch-view${zoomed ? ' is-zoomed' : ''}${W8 ? ' is-arm' : ''}${hintStrip ? ' has-hint' : ''}${className ? ` ${className}` : ''}`}
      style={{ ...style, ['--ch-ar' as string]: `${vbW} / ${vbH}`, ['--ch-sw' as string]: String(Math.round(0.065 * strokeK * 1000) / 1000) }}
      data-view={mode}
      tabIndex={0}
      role="group"
      aria-label={`${title}. Drag to pan, pinch or scroll to zoom, double-tap to reset; keys + − 0 and arrows.`}
      onKeyDown={onKeyDown}
    >
      <svg
        ref={svgRef}
        className="ch-svg"
        viewBox={`${vb.minX} ${vb.minY} ${vbW} ${vbH}`}
        preserveAspectRatio="xMidYMid meet"
        role="img"
        aria-label={title}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerCancel}
        onPointerLeave={(e) => { if (e.pointerType === 'mouse' && !tip?.pinned) setTip(null); }}
        onDoubleClick={() => { reset(); setTip(null); }}
      >
        <g ref={gRef}>
          <Bands bands={tierRounds ? bands.filter((b) => tierRounds.own.has(b.index)) : bands} upto={upto} flatness={showFlatness} hatchId={hatchId} rowsMode={layout.mode !== 'radial'} />
          {symGeo && (
            <g className="ch-symov" aria-hidden="true">
              {symGeo.wedge && <path className="ch-symov__wedge" d={symGeo.wedge} />}
              {symGeo.sectors.map((l, i) => <line key={`s${i}`} className={`ch-symov__sector${i < 2 && symGeo.wedge ? ' is-edge' : ''}`} x1={0} y1={0} x2={l.x} y2={l.y} />)}
              {symGeo.axes.map((l, i) => <line key={`a${i}`} className="ch-symov__axis" x1={0} y1={0} x2={l.x} y2={l.y} />)}
            </g>
          )}
          {tileFills.length > 0 && (
            <g className="ch-tiles" aria-hidden="true">
              {tileFills.map((t) => <path key={t.key} data-tiles={t.key} d={t.d} fill={t.hex} fillOpacity={0.45} stroke="none" />)}
            </g>
          )}
          {layout.closed && (
            <g className="ch-closed">
              <text className="ch-closed__note" x={layout.closed.noteAt.x} y={layout.closed.noteAt.y} fontSize={0.42}>
                {noteLines(layout.closed.note, layout.bounds.maxX - layout.bounds.minX).map((l, i) => <tspan key={i} x={layout.closed!.noteAt.x} dy={i ? NOTE_LH : 0}>{l}</tspan>)}
              </text>
              {layout.closed.disc && layout.closed.disc.from <= upto && (
                <>
                  <path className="ch-closed__ring" d={roundBandPath(0, layout.closed.disc.r, layout.closed.disc.center)} fill="none" strokeDasharray="0.3 0.2" />
                  <text className="ch-closed__note" x={layout.closed.disc.center.x} y={layout.closed.disc.center.y - layout.closed.disc.r - 0.25} fontSize={0.42} textAnchor="middle">
                    {`Rnd ${layout.rounds[layout.closed.disc.widest].short} (widest)`}
                  </text>
                </>
              )}
              {layout.closed.profile && (() => {
                // a piece that closes and widens again: its side view, a bar per round as wide as its count
                const pf = layout.closed.profile, right = Math.max(...pf.rows.map((q) => q.half)) + 0.3;
                return (
                  <g className="ch-closed__profile" data-profile="1">
                    <text className="ch-closed__note" x={pf.titleAt.x} y={pf.titleAt.y} fontSize={0.42} fontWeight={600}>{pf.title}</text>
                    {pf.rows.filter((q) => q.round <= upto).map((q) => (
                      <g key={q.round}>
                        <rect className={q.round % 2 ? 'ch-closed__bar is-alt' : 'ch-closed__bar'} x={pf.cx - q.half} y={q.y + 0.04} width={2 * q.half} height={pf.h - 0.08} rx={0.06} />
                        <text className="ch-closed__note" x={pf.cx + right} y={q.y + pf.h * 0.5 + 0.14} fontSize={0.36}>{`${q.label}: ${q.count}`}</text>
                      </g>
                    ))}
                  </g>
                );
              })()}
            </g>
          )}
          {halos.some((h) => h.edge) && (
            <g className="ch-yarn" aria-hidden="true" style={{ strokeWidth: (lod ? 0.3 : 0.46) * strokeK }}>
              {halos.map((h) => (h.edge ? <path key={h.key} data-color-edge={h.key} d={h.d} stroke={h.edge} /> : null))}
            </g>
          )}
          {halos.length > 0 && (
            <g className="ch-yarn" aria-hidden="true" style={{ strokeWidth: (lod ? 0.22 : 0.34) * strokeK }}>
              {halos.map((h) => <path key={h.key} data-color={h.key} d={h.d} stroke={h.hex} />)}
            </g>
          )}
          {ring && <path className="ch-ring" d={ring.stroke} />}
          {behindLoops && <path className="ch-behind-loops" d={behindLoops} />}
          <CordLines layout={layout} upto={upto} level={level} only={tierLv ? 2 : 1} cut={cut} showBehind={showBehind} />
          {chunks.map((c) => {
            if (c.round > upto || (c.behind && !showBehind) || (tierRounds && !tierRounds.shown.has(c.round))) return null;
            const state = cut === undefined || c.to <= cut ? 'done' : c.from > cut ? 'todo' : 'split';
            return (
              <Chunk
                key={c.from}
                stroke={glyphs.stroke}
                fill={glyphs.fill}
                dash={glyphs.dash}
                behind={c.behind && !tierRounds?.own.has(c.round)}
                from={c.from}
                to={c.to}
                alt={c.round % 2 === 1}
                state={state}
                cut={state === 'split' ? cut! : -1}
                level={level}
                hide0={!!tierLv || (!!W8 && tiers.length > 0)}
              />
            );
          })}
          {labelsShown && (W8
            ? <g className="ch-labels" aria-hidden="true">{W8.labels.filter((l) => !tierRounds || layout.rounds.some((r) => tierRounds.own.has(r.index) && r.short === l.text)).map((l, i) => <text key={i} x={l.x} y={l.y}>{l.text}</text>)}</g>
            : <Labels layout={layout} upto={upto} keep={tierRounds?.own} />)}
          {emph.length > 0 && (
            <g className="ch-emph" aria-hidden="true">
              {emph.map((n) => <circle key={n.id} cx={n.cx} cy={n.cy} r={0.8} />)}
            </g>
          )}
          {hl && hlGlyph && (
            <g className="ch-hl" aria-hidden="true">
              <circle cx={hl.cx} cy={hl.cy} r={0.62} />
              {hlGlyph.stroke && <path d={hlGlyph.stroke} />}
              {hlGlyph.fill && <path className="f" d={hlGlyph.fill} />}
            </g>
          )}
        </g>
      </svg>
      {hintStrip && <p className="ch-labelhint" data-labels-hidden={labelsShown ? undefined : true} aria-hidden={labelsShown || undefined}>Zoom in for round numbers · tap a stitch for its round</p>}
      {tip && (
        <div
          className="ch-tip"
          role="status"
          style={{ left: Math.max(8, Math.min(tip.x, (rootRef.current?.clientWidth ?? 300) - 8)), top: tip.y }}
        >
          <strong>{tip.title}</strong>
          {tip.lines.map((l, i) => <span key={i}>{l}</span>)}
        </div>
      )}
      {showBar && (
        <div className="ch-viewbar" role="group" aria-label="Chart view">
          <button type="button" aria-pressed={mode === 'all'} onClick={() => { setMode('all'); setTip(null); }} title="Fit the whole piece">
            Whole
          </button>
          <button type="button" aria-pressed={mode === 'arm'} onClick={() => { setMode('arm'); setTierSel(0); setTip(null); }} title={wedge!.kind === 'corner' ? 'One corner of the border with the first rows, enlarged (all four corners are worked alike)' : `Fit one repeat, enlarged (the piece is ${wedge!.order}-fold)`}>
            {wedgeLabel(wedge!)}
          </button>
        </div>
      )}
      {tierStrip && (
        <div className="ch-tierbar" role="group" aria-label="Tiers of the layered piece">
          <button type="button" aria-pressed={tier === 0} onClick={() => { setTierSel(0); setTip(null); }} title="Every tier at once">All tiers</button>
          {tiers.map((t) => (
            <button key={t.index} type="button" aria-pressed={tier === t.index} onClick={() => { setTierSel(t.index); setMode('all'); setTip(null); }}
              title={`${t.label}${t.index > 1 ? ', with the tier in front of it ghosted' : ''}`}>
              Tier {t.index}
            </button>
          ))}
        </div>
      )}
      {W8 && !showBar && <p className="ch-viewnote">{wedgeNote(W8)}</p>}
      {zoomed && (
        <button type="button" className="ch-reset" onClick={() => { reset(); setTip(null); }} aria-label={W8 ? (W8.kind === 'corner' ? 'Fit the corner' : 'Fit the arm') : 'Fit the whole chart'}>
          {W8 ? (W8.kind === 'arm' ? 'Fit arm' : W8.kind === 'corner' ? 'Fit corner' : 'Fit repeat') : 'Fit all'}
        </button>
      )}
    </div>
  );
}
export default ChartView;

/** One-repeat view: the part of a pointed round's outline next to the arm (pointing up), open. */
function wedgeHull(h: { x: number; y: number }[], half: number): string {
  const near = (p: { x: number; y: number }) => Math.abs(Math.atan2(-p.y, p.x) - Math.PI / 2) <= half * 1.15 + 1e-6;
  const pts = h.filter(near).sort((a, b) => Math.atan2(-b.y, b.x) - Math.atan2(-a.y, a.x));
  if (pts.length < 2) return '';
  return `M${pts.map((p) => `${p.x.toFixed(3)} ${p.y.toFixed(3)}`).join('L')}`;
}

/** Lines and the shaded repeat of a symmetry overlay, in chart coordinates (centre at 0,0). */
export function symmetryGeometry(layout: ChartLayout, sym: SymmetryReport | null | undefined, upto: number) {
  const f = sym?.frame;
  if (!sym || !f || layout.mode !== 'radial' || sym.order < 1 || !f.elementNodes.length) return null;
  const L = f.elementNodes.length;
  const ang = (id: number) => { const n = layout.nodes[id]; return n ? Math.atan2(n.cy, n.cx) : 0; };
  const at = (x: number) => {
    const i0 = Math.floor(x), i1 = Math.ceil(x);
    const a = ang(f.elementNodes[((i0 % L) + L) % L]);
    if (i0 === i1) return a;
    const b = ang(f.elementNodes[((i1 % L) + L) % L]);
    return Math.atan2(Math.sin(a) + Math.sin(b), Math.cos(a) + Math.cos(b));
  };
  let R = 0;
  for (const r of layout.rounds) if (r.index <= upto && r.first >= 0) R = Math.max(R, r.rOuter);
  R += 0.8;
  const pt = (a: number) => ({ x: R * Math.cos(a), y: R * Math.sin(a) });
  const sectors = sym.order > 1 ? f.sectors.map((x) => pt(at(x))) : [];
  const axes = f.axes.map((x) => pt(at(x)));
  let wedge = '';
  if (sym.order > 1) {
    const p = L / sym.order;
    const a0 = at(f.sectors[0]), a1 = at(f.sectors[1]), am = at(f.sectors[0] + p / 2);
    const norm = (x: number) => ((x % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI);
    const d1 = norm(a1 - a0), dm = norm(am - a0);
    const pos = dm < d1;
    const span = pos ? d1 : 2 * Math.PI - d1;
    const s0 = pt(a0), s1 = pt(a1);
    wedge = `M0 0L${s0.x.toFixed(3)} ${s0.y.toFixed(3)}A${R.toFixed(3)} ${R.toFixed(3)} 0 ${span > Math.PI ? 1 : 0} ${pos ? 1 : 0} ${s1.x.toFixed(3)} ${s1.y.toFixed(3)}Z`;
  }
  return { sectors, axes, wedge };
}

const Chunk = memo(function Chunk({ stroke, fill, dash, from, to, alt, behind, state, cut, level, hide0 }: {
  stroke: string[]; fill: string[]; from: number; to: number; alt: boolean; state: 'done' | 'todo' | 'split'; cut: number;
  /** Strokes drawn dashed (the stems of a round worked behind). */
  dash?: string[];
  /** A round worked behind (notation.md 3.13): drawn as a layer behind, lighter. */
  behind?: boolean;
  /** One-repeat view: 2 = the repeat, 1 = context (half-tone), 0 = ghosted. */
  level?: Uint8Array;
  /** Leave level-0 nodes out (a single tier shown) instead of ghosting them. */
  hide0?: boolean;
}) {
  const part = (a: number, b: number, cls: string, key: string) => {
    if (!level) {
      let s = '', f = '', d = '';
      for (let i = a; i <= b; i++) { s += stroke[i]; f += fill[i]; if (dash) d += dash[i] ?? ''; }
      return (
        <g key={key} className={cls}>
          {s && <path d={s} />}
          {d && <path className="d" d={d} />}
          {f && <path className="f" d={f} />}
        </g>
      );
    }
    const S = ['', '', ''], F = ['', '', ''], D = ['', '', ''];
    for (let i = a; i <= b; i++) { const l = level[i] ?? 0; S[l] += stroke[i]; F[l] += fill[i]; if (dash) D[l] += dash[i] ?? ''; }
    return (
      <g key={key} className={cls}>
        {(hide0 ? [2, 1] : [2, 1, 0]).map((l) => (S[l] || F[l] || D[l]) && (
          <g key={l} className={l === 2 ? undefined : l === 1 ? 'ch-ctx' : 'ch-ghost'}>
            {S[l] && <path d={S[l]} />}
            {D[l] && <path className="d" d={D[l]} />}
            {F[l] && <path className="f" d={F[l]} />}
          </g>
        ))}
      </g>
    );
  };
  const base = `ch-sym${alt ? ' ch-alt' : ''}${behind ? ' ch-behind' : ''}`;
  if (state === 'split') {
    return <>{part(from, cut, base, 'a')}{cut < to && part(cut + 1, to, `${base} ch-dim`, 'b')}</>;
  }
  return part(from, to, state === 'todo' ? `${base} ch-dim` : base, 'a');
});

const Bands = memo(function Bands({ bands, upto, flatness, hatchId, rowsMode }: {
  bands: { index: number; d: string; edge: string; cls: string; message: string; loose: boolean }[]; upto: number; flatness: boolean; hatchId: string; rowsMode?: boolean;
}) {
  const anyLoose = flatness && bands.some((b) => b.loose && b.index <= upto);
  return (
    <g className="ch-bands">
      {anyLoose && (
        <defs>
          {/* "flat (loose loops)": flat only if the chain loops take up the slack (flatness.md) */}
          <pattern id={hatchId} patternUnits="userSpaceOnUse" width="0.32" height="0.32" patternTransform="rotate(45)">
            <rect className="ch-hatch-bg" width="0.32" height="0.32" />
            <line className="ch-hatch-line" x1="0" y1="0" x2="0" y2="0.32" />
          </pattern>
        </defs>
      )}
      {bands.map((b) => {
        if (b.index > upto) return null;
        if (b.cls === 'pointed') {
          return b.edge ? <path key={b.index} className="ch-hull" d={b.edge}><title>{b.message}</title></path> : null;
        }
        const shape = flatness && b.cls !== 'n/a' ? b.cls : '';
        if (!shape && (b.index % 2 === 0 || rowsMode)) return null;
        return (
          <g key={b.index}>
            <path className={shape ? `ch-band ch-band--${shape}${b.index % 2 ? ' ch-band--odd' : ''}` : 'ch-band ch-band--alt'} d={b.d} fillRule="evenodd" />
            {shape === 'flat' && b.loose && <path className="ch-band ch-band--loose" d={b.d} fillRule="evenodd" fill={`url(#${hatchId})`} />}
            {shape && b.edge && <path className={`ch-edge ch-edge--${shape}`} d={b.edge} />}
          </g>
        );
      })}
    </g>
  );
});

const Labels = memo(function Labels({ layout, upto, keep }: { layout: ChartLayout; upto: number; keep?: Set<number> }) {
  return (
    <g className="ch-labels" aria-hidden="true">
      {layout.rounds.map((r) => (r.first < 0 || r.index > upto || (keep && !keep.has(r.index)) ? null : (
        <text key={r.index} x={r.labelAt.x} y={r.labelAt.y}>{r.short}</text>
      )))}
      {/* rounds worked on without a join: where each starts, and which way it runs */}
      {layout.rounds.map((r) => {
        if (r.first < 0 || r.index > upto || (keep && !keep.has(r.index))) return null;
        const d = startMarkPath(layout, r);
        return d ? <path key={`s${r.index}`} className="ch-start" d={d} fill="currentColor" stroke="none" opacity={0.7} /> : null;
      })}
    </g>
  );
});
