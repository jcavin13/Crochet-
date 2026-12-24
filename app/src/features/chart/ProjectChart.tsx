/**
 * The assembled chart of a multi-piece pattern (spec/project.md 5): every piece placed on the page
 * (core/chart assembly.ts), join stitches on the seam lines, seams and borders. Rendered by
 * `ChartView` when its layout has a `project`; embed it through ChartView's props.
 *
 * Views: the whole assembly (at low zoom each piece is drawn as its rounds' outlines in their
 * colours — the symbols appear when zoomed in, and then only for the pieces and chunks of nodes
 * near the viewport, so a blanket of 80 motifs stays fast: scripts/chart-zoom-perf.mjs), one piece
 * (its chart with its joins, the neighbours' touching edges ghosted, a mini map of where it sits),
 * and a join detail (one seam or one meeting of corners, enlarged).
 */
import { memo, useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { Pattern, Terms } from '@/core/graph';
import { colorOf, describeNode } from '@/core/graph';
import {
  assemblyViewBounds, buildHitIndex, copiesNote, fitColor, glyph, hitTest, joinSpots, magicRingGlyph, pieceAt, scFeet, pieceBands, pieceFocus, placeTransform, roundAt,
  seamKey, symbolRoom, yarnHalos, YARN_FALLBACK, DEFAULT_COLORS,
  type AssemblyView, type ChartLayout, type ChartPiece, type ScGlyph, type SeamFit, type SymbolSet, type YarnColors,
} from '@/core/chart';
import type { SymmetryReport } from '@/core/symmetry';
import { analyzeSymmetry } from '@/core/symmetry';
import { pieceGraph } from '@/core/project';
import { CordLines } from './CordLines';
import { symmetryGeometry } from './ChartView';
import './chart.css';
import { plainFlatness } from '@/core/flatness';

export interface ProjectChartProps {
  pattern: Pattern;
  layout: ChartLayout;
  showFlatness?: boolean;
  uptoRound?: number;
  highlightNode?: number;
  dimAfter?: boolean;
  onNodeClick?: (nodeId: number) => void;
  className?: string;
  style?: React.CSSProperties;
  showLabels?: boolean;
  symbolSet?: SymbolSet;
  scGlyph?: ScGlyph;
  terms?: Terms;
  ariaLabel?: string;
  yarn?: YarnColors | null;
  emphasisNodes?: number[];
  /** Whole assembly, one piece, or a join detail. Controlled when given. */
  view?: AssemblyView;
  onViewChange?: (v: AssemblyView) => void;
  hideViewControls?: boolean;
  /** Assembly order numbers on the pieces (1, 2, 3… in working order) instead of their names. */
  showOrder?: boolean;
  /** Symmetry overlay: each piece's repeat sectors and mirror axes, and the arrangement's axes. */
  symmetryOverlay?: SymmetryReport | null;
  /** Join fit per joined side pair (flatness): the seam line coloured fit / ease / pucker. */
  fit?: SeamFit;
  /** The "you are here" mini map in the one-piece view. Default true. */
  miniMap?: boolean;
}

type View = { k: number; x: number; y: number };
type Rect = { minX: number; minY: number; maxX: number; maxY: number };
const overlaps = (a: Rect, b: Rect) => a.minX <= b.maxX && a.maxX >= b.minX && a.minY <= b.maxY && a.maxY >= b.minY;
type Tip = { x: number; y: number; title: string; lines: string[]; pinned: boolean; piece?: number; join?: { x: number; y: number } };

/** Below this many screen px per chart unit the pieces are drawn as outlines (level of detail). */
const LOD_PX = 15;
/** Zoomed in on a big assembly: the symbols appear once at most this many stitches are near the view. */
const NODE_BUDGET = 6000;
const MIN_PX_PER_UNIT = 22;
const CHUNK = 120;

const sameView = (a: AssemblyView, b: AssemblyView) => JSON.stringify(a) === JSON.stringify(b);

/** Short label of a piece for badges: the number at the end of its name, else its order. */
export function pieceBadge(P: ChartPiece): string {
  return /(\d+)\s*$/.exec(P.name)?.[1] ?? String(P.order || P.id + 1);
}

export function ProjectChart(props: ProjectChartProps) {
  const {
    pattern, layout, showFlatness = true, uptoRound, highlightNode, dimAfter, onNodeClick, className, style, showLabels = true,
    symbolSet = 'cyc', scGlyph = 'x', terms = 'US', yarn, emphasisNodes, hideViewControls, showOrder, symmetryOverlay, fit, miniMap = true,
  } = props;
  const A = layout.project!;
  const graph = pattern.graph;
  const [ownView, setOwnView] = useState<AssemblyView>({ kind: 'all' });
  const view = props.view ?? ownView;
  const setView = useCallback((v: AssemblyView) => { if (props.view === undefined) setOwnView(v); props.onViewChange?.(v); }, [props]);
  const lastRound = layout.rounds.length - 1;
  const upto = uptoRound === undefined ? lastRound : Math.max(0, Math.min(lastRound, uptoRound));
  const focus = useMemo(() => (view.kind === 'piece' ? pieceFocus(layout, view.piece) : null), [layout, view]);
  const level = focus?.level;
  const vb = useMemo(() => {
    const b = assemblyViewBounds(layout, view, view.kind === 'all' ? upto : undefined);
    // one piece: room above it for its note and the mini map
    if (view.kind === 'piece') b.minY -= 0.3 * (b.maxY - b.minY);
    return b;
  }, [layout, view, upto]);
  const vbW = vb.maxX - vb.minX, vbH = vb.maxY - vb.minY;

  // ---- size and zoom (marks grow when shown small; outlines below LOD_PX)
  const rootRef = useRef<HTMLDivElement>(null);
  const [box, setBox] = useState({ w: 0, h: 0 });
  useEffect(() => {
    const el = rootRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(() => setBox((b) => (Math.abs(b.w - el.clientWidth) < 2 && Math.abs(b.h - el.clientHeight) < 2 ? b : { w: el.clientWidth, h: el.clientHeight })));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const [zoomQ, setZoomQ] = useState(1);
  const fitPx = box.w > 0 ? Math.min(box.w / vbW, box.h > 0 ? box.h / vbH : Infinity) : 0;
  const pxPerUnit = fitPx * zoomQ;
  const [cull, setCull] = useState<Rect | null>(null);
  const chunks = useMemo(() => {
    const out: { round: number; from: number; to: number; alt: boolean; box: Rect }[] = [];
    for (const r of layout.rounds) {
      if (r.first < 0) continue;
      const P = A.pieces.find((q) => r.index >= q.firstRound && r.index <= q.lastRound);
      const alt = !!P && P.role === 'piece' && (r.index - P.firstRound) % 2 === 1;
      for (let a = r.first; a <= r.last; a += CHUNK) {
        const to = Math.min(r.last, a + CHUNK - 1);
        // the chunk's extent (symbols reach about a stitch beyond their node)
        const box: Rect = { minX: Infinity, minY: Infinity, maxX: -Infinity, maxY: -Infinity };
        for (let id = a; id <= to; id++) { const n = layout.nodes[id]; if (!n) continue; box.minX = Math.min(box.minX, n.x, n.cx); box.maxX = Math.max(box.maxX, n.x, n.cx); box.minY = Math.min(box.minY, n.y, n.cy); box.maxY = Math.max(box.maxY, n.y, n.cy); }
        box.minX -= 1.5; box.minY -= 1.5; box.maxX += 1.5; box.maxY += 1.5;
        out.push({ round: r.index, from: a, to, alt, box });
      }
    }
    return out;
  }, [layout, A]);
  // stitches that would be drawn at full detail (those near the viewport)
  const nearNodes = useMemo(() => { let k = 0; for (const c of chunks) if (!cull || overlaps(c.box, cull)) k += c.to - c.from + 1; return k; }, [chunks, cull]);
  // level of detail: outlines below LOD_PX, or while more stitches than NODE_BUDGET are in view
  const lod = fitPx > 0 && view.kind === 'all' && (pxPerUnit < LOD_PX || nearNodes > NODE_BUDGET);
  const room = useMemo(() => symbolRoom(layout, level), [layout, level]);
  const want = fitPx > 0 ? MIN_PX_PER_UNIT / Math.max(pxPerUnit, 1e-6) : 1;
  const markK = Math.round(Math.max(1, Math.min(room, want)) * 10) / 10;
  const strokeK = Math.round(Math.max(1, Math.min(1.5, want)) * 10) / 10;


  // ---- culling: zoomed in, only the chunks (and pieces) near the viewport are drawn at full detail.
  // `cull` is the viewport padded by a quarter of its size each way; it moves only when the view leaves it.
  const cullRef = useRef<Rect | null>(null);
  const vbRef = useRef(vb);
  vbRef.current = vb;

  // ---- symbol path data (only when drawn: not at low zoom; only the chunks near the viewport)
  // (stems standing on a single crochet start at its cross)
  const feet = useMemo(() => (lod ? undefined : scFeet(layout.nodes, { scale: markK })), [layout, markK, lod]);
  const glyphs = useMemo(() => {
    if (lod) return null;
    const o = { set: symbolSet, sc: scGlyph, scale: markK, feet };
    const stroke: string[] = new Array(layout.nodes.length).fill('');
    const fill: string[] = new Array(layout.nodes.length).fill('');
    for (const c of chunks) {
      if (cull && !overlaps(c.box, cull)) continue;
      for (let id = c.from; id <= c.to; id++) {
        const n = layout.nodes[id];
        if (!n || (level && !level[n.id])) continue;
        const g = glyph(n, o); stroke[n.id] = g.stroke; fill[n.id] = g.fill;
      }
    }
    return { stroke, fill };
  }, [layout, symbolSet, scGlyph, markK, lod, level, chunks, cull, feet]);
  const halos = useMemo(() => (yarn && glyphs
    ? yarnHalos(layout, yarn, (id) => ({ stroke: glyphs.stroke[id] ?? '', fill: glyphs.fill[id] ?? '' }), upto, level ? Uint8Array.from(level, (l) => (l === 2 ? 1 : 0)) : undefined)
    : []), [yarn, layout, glyphs, upto, level]);

  // ---- per piece: bands (local frame), round outlines in their colours (low zoom)
  const palette = pattern.meta.palette ?? [];
  const hexOf = useCallback((k?: string) => (k ? palette.find((e) => e.key === k)?.hex ?? YARN_FALLBACK : undefined), [palette]);
  const pieceDraw = useMemo(() => A.pieces.filter((P) => P.role === 'piece' && P.local).map((P) => {
    const box: Rect = { minX: Infinity, minY: Infinity, maxX: -Infinity, maxY: -Infinity };
    for (const p of P.outline) { box.minX = Math.min(box.minX, p.x); box.minY = Math.min(box.minY, p.y); box.maxX = Math.max(box.maxX, p.x); box.maxY = Math.max(box.maxY, p.y); }
    return {
      P,
      box,
      bands: pieceBands(P, Infinity),
      edges: P.edges.map((e) => ({ ...e, hex: hexOf(colorOf(graph, layout.rounds[e.round]?.first ?? -1)) })),
    };
  }), [A, graph, layout, hexOf]);

  // ---- symmetry overlay: each piece's sectors / axes in its own frame, the arrangement's axes
  const symGeo = useMemo(() => {
    if (!symmetryOverlay) return null;
    const perLocal = new Map<ChartLayout, ReturnType<typeof symmetryGeometry>>();
    const pieces: { P: ChartPiece; g: NonNullable<ReturnType<typeof symmetryGeometry>> }[] = [];
    for (const P of A.pieces) {
      if (P.role !== 'piece' || !P.local) continue;
      if (!perLocal.has(P.local)) {
        let rep: SymmetryReport | null = null;
        try { rep = analyzeSymmetry(pieceGraph(graph, P.id)); } catch { rep = null; }
        perLocal.set(P.local, rep ? symmetryGeometry(P.local, rep, Infinity) : null);
      }
      const g = perLocal.get(P.local);
      if (g) pieces.push({ P, g });
    }
    const as = symmetryOverlay.assembly;
    const R = Math.hypot(layout.bounds.maxX - layout.bounds.minX, layout.bounds.maxY - layout.bounds.minY) / 2 + 1;
    const axes = as && as.source === 'given' ? as.axes.map((a) => {
      const t = (a * Math.PI) / 180;
      return { x1: as.center.x - R * Math.cos(t), y1: as.center.y - R * Math.sin(t), x2: as.center.x + R * Math.cos(t), y2: as.center.y + R * Math.sin(t) };
    }) : [];
    return { pieces, axes, center: as && as.source === 'given' ? as.center : undefined, order: as?.order ?? 1 };
  }, [symmetryOverlay, A, graph, layout]);

  const hitIndex = useMemo(() => buildHitIndex(layout), [layout]);
  const spots = useMemo(() => joinSpots(layout), [layout]);
  const notes = useMemo(() => copiesNote(layout), [layout]);

  // ---- pan / zoom (imperative, as ChartView)
  const svgRef = useRef<SVGSVGElement>(null);
  const gRef = useRef<SVGGElement>(null);
  const vw = useRef<View>({ k: 1, x: 0, y: 0 });
  const [zoomed, setZoomed] = useState(false);
  const applyView = useCallback(() => {
    const v = vw.current;
    gRef.current?.setAttribute('transform', `translate(${v.x} ${v.y}) scale(${v.k})`);
    // culling: the chart area in view; redraw only when it leaves the padded area drawn
    const b = vbRef.current;
    if (v.k <= 1.05) { if (cullRef.current) { cullRef.current = null; setCull(null); } }
    else {
      const w = (b.maxX - b.minX) / v.k, h = (b.maxY - b.minY) / v.k;
      const r: Rect = { minX: (b.minX - v.x) / v.k, minY: (b.minY - v.y) / v.k, maxX: (b.minX - v.x) / v.k + w, maxY: (b.minY - v.y) / v.k + h * 1.1 };
      const c = cullRef.current;
      if (!c || r.minX < c.minX || r.minY < c.minY || r.maxX > c.maxX || r.maxY > c.maxY || (c.maxX - c.minX) > 4 * w) {
        const next = { minX: r.minX - w / 4, minY: r.minY - h / 4, maxX: r.maxX + w / 4, maxY: r.maxY + h / 4 };
        cullRef.current = next;
        setCull(next);
      }
    }
    const z = Math.abs(v.k - 1) > 1e-3 || Math.abs(v.x) > 1e-3 || Math.abs(v.y) > 1e-3;
    setZoomed((p) => (p === z ? p : z));
    const q = Math.pow(1.25, Math.round(Math.log(v.k) / Math.log(1.25)));
    setZoomQ((p) => (Math.abs(p - q) < 1e-6 ? p : q));
  }, []);
  const reset = useCallback(() => { vw.current = { k: 1, x: 0, y: 0 }; applyView(); }, [applyView]);
  const viewKey = JSON.stringify(view);
  useLayoutEffect(() => { reset(); }, [layout, reset, viewKey]);
  const toUser = (cx: number, cy: number) => {
    const m = svgRef.current?.getScreenCTM();
    if (!m) return { x: 0, y: 0 };
    const p = new DOMPoint(cx, cy).matrixTransform(m.inverse());
    return { x: p.x, y: p.y };
  };
  const toChart = (cx: number, cy: number) => { const u = toUser(cx, cy); const v = vw.current; return { x: (u.x - v.x) / v.k, y: (u.y - v.y) / v.k }; };
  const zoomAt = useCallback((ux: number, uy: number, factor: number) => {
    const v = vw.current;
    const k = Math.min(60, Math.max(0.5, v.k * factor));
    const f = k / v.k;
    vw.current = { k, x: ux - (ux - v.x) * f, y: uy - (uy - v.y) * f };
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

  // ---- taps: a symbol (tooltip; a join → "Join detail"), a piece (→ "This piece")
  const [tip, setTip] = useState<Tip | null>(null);
  const tipFor = useCallback((clientX: number, clientY: number, pinned: boolean): { tip: Tip | null; node: number } => {
    const root = rootRef.current;
    if (!root) return { tip: null, node: -1 };
    const c = toChart(clientX, clientY);
    const rect = root.getBoundingClientRect();
    const scale = (svgRef.current?.getScreenCTM()?.a ?? 1) * vw.current.k;
    const reach = Math.max(0.45, Math.min(1.2, 22 / Math.max(scale, 1e-6)));
    const at = { x: clientX - rect.left, y: clientY - rect.top };
    const id = lod ? -1 : hitTest(hitIndex, c.x, c.y, reach, upto);
    if (id >= 0 && (!level || level[id])) {
      const n = graph.nodes[id];
      const R = graph.rounds[n.round];
      const P = graph.pieces?.[R?.piece ?? -1];
      const LR = layout.rounds[n.round];
      const lines = [`${P ? `${P.name}, ` : ''}${R?.label ?? ''}`];
      if (showFlatness && LR?.flat && LR.flat.class !== 'n/a') lines.push(plainFlatness(LR.flat.message));
      const J = A.joins.find((j) => j.id === id);
      return { tip: { ...at, title: describeNode(graph, id, { terms }), lines, pinned, piece: R?.piece, join: J ? J.at : undefined }, node: id };
    }
    const pi = pieceAt(layout, c);
    if (pi >= 0) {
      const P = A.pieces[pi];
      const r = roundAt(layout, c.x, c.y, upto);
      const lines = [r >= 0 ? `${layout.rounds[r]?.label ?? ''}` : '', P.def && P.def !== P.name ? P.def : ''].filter(Boolean);
      return { tip: { ...at, title: P.name, lines, pinned, piece: pi }, node: -1 };
    }
    return { tip: null, node: -1 };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hitIndex, graph, layout, terms, upto, showFlatness, lod, level, A]);

  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const gest = useRef({ moved: false, sx: 0, sy: 0, lastTap: 0, lx: 0, ly: 0, pinchD: 0 });
  const onPointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    try { (e.currentTarget as Element).setPointerCapture(e.pointerId); } catch { /* not capturable */ }
    const g = gest.current;
    if (pointers.current.size === 1) { g.moved = false; g.sx = e.clientX; g.sy = e.clientY; }
    if (pointers.current.size === 2) { const [a, b] = [...pointers.current.values()]; g.pinchD = Math.hypot(a.x - b.x, a.y - b.y); g.moved = true; }
  };
  const onPointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    const P = pointers.current;
    const prev = P.get(e.pointerId);
    if (!prev) return;
    const g = gest.current;
    if (P.size === 1) {
      if (!g.moved && Math.hypot(e.clientX - g.sx, e.clientY - g.sy) < 6) return;
      g.moved = true;
      const a = toUser(prev.x, prev.y), b = toUser(e.clientX, e.clientY);
      vw.current = { ...vw.current, x: vw.current.x + b.x - a.x, y: vw.current.y + b.y - a.y };
      applyView();
      setTip(null);
    } else if (P.size === 2) {
      const o = [...P.entries()].filter(([id]) => id !== e.pointerId).map(([, p]) => p)[0];
      const d = Math.hypot(e.clientX - o.x, e.clientY - o.y);
      const midPrev = toUser((prev.x + o.x) / 2, (prev.y + o.y) / 2);
      const mid = toUser((e.clientX + o.x) / 2, (e.clientY + o.y) / 2);
      if (g.pinchD > 0) zoomAt(midPrev.x, midPrev.y, d / g.pinchD);
      vw.current = { ...vw.current, x: vw.current.x + mid.x - midPrev.x, y: vw.current.y + mid.y - midPrev.y };
      applyView();
      g.pinchD = d;
    }
    P.set(e.pointerId, { x: e.clientX, y: e.clientY });
  };
  const onPointerUp = (e: React.PointerEvent<SVGSVGElement>) => {
    const P = pointers.current;
    if (!P.has(e.pointerId)) return;
    P.delete(e.pointerId);
    const g = gest.current;
    if (P.size > 0 || g.moved) { if (P.size === 0) g.moved = false; return; }
    const now = performance.now();
    if (now - g.lastTap < 320 && Math.hypot(e.clientX - g.lx, e.clientY - g.ly) < 30) { g.lastTap = 0; reset(); setTip(null); return; }
    g.lastTap = now; g.lx = e.clientX; g.ly = e.clientY;
    const hit = tipFor(e.clientX, e.clientY, e.pointerType !== 'mouse');
    // on a phone, tapping a join stitch in the whole view opens its join detail
    if (hit.tip?.join && view.kind === 'all' && e.pointerType === 'touch' && (rootRef.current?.clientWidth ?? 1000) < 600) {
      setView({ kind: 'join', at: hit.tip.join, label: hit.tip.title });
      setTip(null);
    } else setTip(hit.tip);
    if (hit.node >= 0) onNodeClick?.(hit.node);
  };
  const onPointerCancel = (e: React.PointerEvent<SVGSVGElement>) => { pointers.current.delete(e.pointerId); gest.current.moved = false; };
  const onKeyDown = (e: React.KeyboardEvent) => {
    const cx = vb.minX + vbW / 2, cy = vb.minY + vbH / 2;
    const step = Math.min(vbW, vbH) * 0.08;
    const pan = (dx: number, dy: number) => { vw.current = { ...vw.current, x: vw.current.x + dx, y: vw.current.y + dy }; applyView(); };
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
  useEffect(() => { setTip(null); }, [pattern, upto, viewKey]);

  // ---- render
  const hlNode = highlightNode !== undefined && highlightNode >= 0 && highlightNode < layout.nodes.length && layout.nodes[highlightNode].round <= upto ? layout.nodes[highlightNode] : undefined;
  const hlGlyph = useMemo(() => (hlNode ? glyph(hlNode, { set: symbolSet, sc: scGlyph }) : null), [hlNode, symbolSet, scGlyph]);
  const hlTie = hlNode ? A.joins.find((j) => j.id === hlNode.id) : undefined;
  const cut = dimAfter && hlNode ? hlNode.id : undefined;
  const title = props.ariaLabel ?? `Assembled chart of ${pattern.meta.title || 'the pattern'}`;
  const hatchId = `pc-hatch${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`;
  void hatchId;
  const curPiece = view.kind === 'piece' ? A.pieces[view.piece] : undefined;
  const C = DEFAULT_COLORS;
  const ties = useMemo(() => {
    let d = '';
    for (const J of A.joins) {
      const n = layout.nodes[J.id];
      if (!n || n.round > upto || (level && !level[J.id])) continue;
      d += `M${J.at.x.toFixed(3)} ${J.at.y.toFixed(3)}L${J.target.x.toFixed(3)} ${J.target.y.toFixed(3)}`;
    }
    return d;
  }, [A, layout, upto, level]);
  // low detail (a big project shown small): seams and join ties still drawn, at least ~1 px wide
  const lodSeamW = Math.round(Math.max(0.05, 1.1 / Math.max(pxPerUnit, 1e-6)) * 1000) / 1000;
  const lodTieW = Math.round(Math.max(0.055, 1.4 / Math.max(pxPerUnit, 1e-6)) * 1000) / 1000;
  const visiblePiece = (P: ChartPiece) => P.firstRound <= upto && (!level || P.id === curPiece?.id || A.seams.some((s) => (s.a === P.id && s.b === curPiece?.id) || (s.b === P.id && s.a === curPiece?.id)));
  const showSpots = view.kind === 'join' ? spots : [];

  return (
    <div
      ref={rootRef}
      className={`ch-view pc-view${zoomed ? ' is-zoomed' : ''}${lod ? ' is-lod' : ''}${className ? ` ${className}` : ''}`}
      style={{ ...style, ['--ch-ar' as string]: `${vbW} / ${vbH + (hideViewControls ? 0 : vbH * 0.1)}`, ['--ch-sw' as string]: String(Math.round(0.065 * strokeK * 1000) / 1000) }}
      data-view={view.kind}
      tabIndex={0}
      role="group"
      aria-label={`${title}. Drag to pan, pinch or scroll to zoom, double-tap to reset; keys + − 0 and arrows.`}
      onKeyDown={onKeyDown}
    >
      <svg
        ref={svgRef}
        className="ch-svg"
        viewBox={`${vb.minX} ${vb.minY} ${vbW} ${vbH + (hideViewControls ? 0 : vbH * 0.1)}`}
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
          {pieceDraw.map(({ P, bands, edges, box }) => (!visiblePiece(P) || (cull && !overlaps(box, cull)) ? null : (
            <g key={P.id} transform={placeTransform(P.place)} className={level && P.id !== curPiece?.id ? 'ch-ghost pc-ghostpiece' : undefined}>
              {!lod && bands.map((b) => {
                if (b.round > upto) return null;
                const k = b.round - P.firstRound;
                const cls = showFlatness && b.cls !== 'n/a' ? `ch-band ch-band--${b.cls}${k % 2 ? ' ch-band--odd' : ''}` : k % 2 ? 'ch-band ch-band--alt' : '';
                return cls ? <path key={b.round} className={cls} d={b.d} fillRule="evenodd" /> : null;
              })}
              {lod && edges.map((e) => (e.round > upto ? null : <path key={e.round} className="pc-edge" d={e.d} style={e.hex ? { stroke: e.hex } : undefined} />))}
              {!lod && P.local?.ring?.kind === 'magic' && P.firstRound <= upto && <path className="ch-ring" d={magicRingGlyph(P.local.ring.r).stroke} />}
            </g>
          )))}
          {A.pieces.map((P) => (P.role === 'piece' && P.outline.length > 2 && visiblePiece(P)
            ? <path key={`o${P.id}`} className={`pc-outline${P.id === curPiece?.id ? ' is-current' : ''}`} d={`M${P.outline.map((p) => `${p.x.toFixed(3)} ${p.y.toFixed(3)}`).join('L')}Z`} />
            : null))}
          {(A.border?.rounds ?? []).map((c) => (c.round > upto || (level && !lod && level[layout.rounds[c.round].first] !== 2 && level[layout.rounds[c.round].first] !== 1) ? null : <path key={`b${c.round}`} className="pc-course" d={c.d} />))}
          {A.seams.map((s, i) => {
            const v = fit?.get(seamKey(s.a, s.sideA, s.b, s.sideB));
            const show = s.nodes.some((id) => (layout.nodes[id]?.round ?? Infinity) <= upto) || (A.pieces[s.b]?.firstRound ?? 0) <= upto;
            if (!show) return null;
            if (level && s.a !== curPiece?.id && s.b !== curPiece?.id) return null;
            return (
              <path
                key={i}
                className={`pc-seam${s.seam === undefined ? ' is-jayg' : ''}${showFlatness && v ? ` pc-seam--${v}` : ''}`}
                d={`M${s.p0.x.toFixed(3)} ${s.p0.y.toFixed(3)}L${s.p1.x.toFixed(3)} ${s.p1.y.toFixed(3)}`}
                style={showFlatness && v ? { stroke: fitColor(v, C), ...(lod ? { strokeWidth: lodSeamW } : null) } : lod ? { strokeWidth: lodSeamW } : undefined}
              >
                {v && <title>{`Join fit: ${v}`}</title>}
              </path>
            );
          })}
          {symGeo && (
            <g className="ch-symov" aria-hidden="true">
              {symGeo.pieces.map(({ P, g }) => (level && P.id !== curPiece?.id ? null : (
                <g key={P.id} transform={placeTransform(P.place)}>
                  {g.wedge && level && <path className="ch-symov__wedge" d={g.wedge} />}
                  {g.sectors.map((l, i) => <line key={`s${i}`} className={`ch-symov__sector${i < 2 && g.wedge ? ' is-edge' : ''}`} x1={0} y1={0} x2={l.x} y2={l.y} />)}
                  {g.axes.map((l, i) => <line key={`a${i}`} className="ch-symov__axis" x1={0} y1={0} x2={l.x} y2={l.y} />)}
                </g>
              )))}
              {!level && symGeo.axes.map((l, i) => <line key={`aa${i}`} className="pc-symaxis" x1={l.x1} y1={l.y1} x2={l.x2} y2={l.y2} />)}
              {!level && symGeo.center && symGeo.order > 1 && <circle className="pc-symcentre" cx={symGeo.center.x} cy={symGeo.center.y} r={0.5} />}
            </g>
          )}
          {!lod && halos.length > 0 && (
            <g className="ch-yarn" aria-hidden="true" style={{ strokeWidth: 0.34 * strokeK }}>
              {halos.map((h) => <path key={h.key} data-color={h.key} d={h.d} stroke={h.hex} />)}
            </g>
          )}
          {ties && <path className="pc-ties" d={ties} style={{ strokeWidth: lod ? lodTieW : Math.round(0.055 * strokeK * 1000) / 1000 }} />}
          {!lod && <CordLines layout={layout} upto={upto} level={level} only={2} cut={cut} />}
          {!lod && glyphs && chunks.map((c) => {
            if (c.round > upto || (cull && !overlaps(c.box, cull))) return null;
            if (level) { let any = false; for (let i = c.from; i <= c.to && !any; i++) if (level[i]) any = true; if (!any) return null; }
            const state = cut === undefined || c.to <= cut ? 'done' : c.from > cut ? 'todo' : 'split';
            return <PChunk key={c.from} stroke={glyphs.stroke} fill={glyphs.fill} from={c.from} to={c.to} alt={c.alt} state={state} cut={state === 'split' ? cut! : -1} level={level} />;
          })}
          {lod && (
            <g className="pc-lodjoins" aria-hidden="true">
              {A.joins.map((J) => ((layout.nodes[J.id]?.round ?? Infinity) > upto ? null : <circle key={J.id} cx={J.at.x} cy={J.at.y} r={0.16} />))}
            </g>
          )}
          {showLabels && !lod && (
            <g className="ch-labels" aria-hidden="true">
              {layout.rounds.map((r) => {
                if (r.first < 0 || r.index > upto || !r.short) return null;
                if (level && level[r.first] !== 2) return null;
                return <text key={r.index} x={r.labelAt.x} y={r.labelAt.y}>{r.short}</text>;
              })}
            </g>
          )}
          {(view.kind === 'all' || lod) && (
            <g className={`pc-names${lod ? ' is-lod' : ''}`} aria-hidden="true">
              {A.pieces.map((P) => (P.role !== 'piece' || P.firstRound > upto ? null : (
                <g key={P.id} transform={`translate(${P.center.x.toFixed(3)} ${P.center.y.toFixed(3)})`}>
                  <circle r={lod ? Math.max(0.9, 10 / Math.max(pxPerUnit, 1)) : 0.55} />
                  <text style={{ fontSize: lod ? Math.max(1, 12 / Math.max(pxPerUnit, 1)) : 0.55 }}>{showOrder ? P.order : pieceBadge(P)}</text>
                </g>
              )))}
            </g>
          )}
          {showSpots.map((s, i) => (sameView(view, { kind: 'join', at: s.at, label: s.label }) ? null : <circle key={i} className="pc-spot" cx={s.at.x} cy={s.at.y} r={0.3} />))}
          {(emphasisNodes ?? []).length > 0 && (
            <g className="ch-emph" aria-hidden="true">
              {(emphasisNodes ?? []).map((id) => layout.nodes[id]).filter(Boolean).map((n) => <circle key={n.id} cx={n.cx} cy={n.cy} r={0.8} />)}
            </g>
          )}
          {hlNode && hlGlyph && (
            <g className="ch-hl" aria-hidden="true">
              <circle cx={hlNode.cx} cy={hlNode.cy} r={0.62} />
              {hlTie && <path d={`M${hlTie.at.x} ${hlTie.at.y}L${hlTie.target.x} ${hlTie.target.y}`} />}
              {hlGlyph.stroke && <path d={hlGlyph.stroke} />}
              {hlGlyph.fill && <path className="f" d={hlGlyph.fill} />}
            </g>
          )}
        </g>
      </svg>
      {tip && (
        <div className={`ch-tip${tip.pinned ? ' pc-tip--pinned' : ''}`} role="status" style={{ left: Math.max(8, Math.min(tip.x, (rootRef.current?.clientWidth ?? 300) - 8)), top: tip.y }}>
          <strong>{tip.title}</strong>
          {tip.lines.map((l, i) => <span key={i}>{l}</span>)}
          {!hideViewControls && (tip.piece !== undefined || tip.join) && (
            <span className="pc-tipacts">
              {tip.piece !== undefined && view.kind !== 'piece' && A.pieces[tip.piece]?.role === 'piece' && (
                <button type="button" onClick={() => { setView({ kind: 'piece', piece: tip.piece! }); setTip(null); }}>This piece</button>
              )}
              {tip.join && view.kind !== 'join' && <button type="button" onClick={() => { setView({ kind: 'join', at: tip.join!, label: tip.title }); setTip(null); }}>Join detail</button>}
            </span>
          )}
        </div>
      )}
      {curPiece && (
        <div className="pc-piecenote" aria-live="polite">
          <strong>{curPiece.name}</strong>
          {(() => {
            const n = notes.find((x) => x.def === curPiece.def);
            const joins = curPiece.sides.filter((s) => s.joined).map((s) => `side ${s.index} → ${A.pieces[s.joined!.to]?.name} side ${s.joined!.toSide}`);
            const sewn = graph.sewing?.parts.find((s) => s.piece === curPiece.id), disc = graph.sewing && curPiece.local?.closed?.disc;
            const how = sewn ? `Sewn to ${A.pieces[sewn.to]?.name}.` : graph.sewing?.parts.some((s) => s.to === curPiece.id) ? 'The other parts are sewn to it.' : '';
            if (graph.sewing) return <span>{how}{disc ? ` From ${graph.rounds[curPiece.firstRound + disc.from]?.label} on it gets narrower: those rounds are drawn on the right, from the outside in.` : ''}</span>;
            return <span>{n ? `${n.text}. ` : ''}{joins.length ? `Joined: ${joins.join('; ')}.` : 'Not joined.'}</span>;
          })()}
        </div>
      )}
      {curPiece && miniMap && (
        <AssemblyMiniMap layout={layout} current={curPiece.id} className="pc-minimap" onPick={hideViewControls ? undefined : (id) => setView({ kind: 'piece', piece: id })} />
      )}
      {view.kind === 'join' && <p className="ch-viewnote">{view.label ?? 'Join detail'}</p>}
      {!hideViewControls && (
        <div className="ch-viewbar pc-viewbar" role="group" aria-label="Chart view">
          <button type="button" aria-pressed={view.kind === 'all'} onClick={() => setView({ kind: 'all' })} title="The whole assembly">Whole</button>
          <select
            aria-label="One piece"
            className={view.kind === 'piece' ? 'is-on' : undefined}
            value={view.kind === 'piece' ? String(view.piece) : ''}
            onChange={(e) => { const v = e.target.value; if (v !== '') setView({ kind: 'piece', piece: Number(v) }); }}
          >
            <option value="">Piece…</option>
            {A.pieces.filter((P) => P.role === 'piece').map((P) => <option key={P.id} value={P.id}>{P.name}</option>)}
          </select>
          {spots.length > 0 && (
            <select
              aria-label="Join detail"
              className={view.kind === 'join' ? 'is-on' : undefined}
              value={view.kind === 'join' ? String(spots.findIndex((s) => Math.hypot(s.at.x - view.at.x, s.at.y - view.at.y) < 0.01)) : ''}
              onChange={(e) => { const i = Number(e.target.value); if (e.target.value !== '' && spots[i]) setView({ kind: 'join', at: spots[i].at, label: spots[i].label }); }}
            >
              <option value="">Join…</option>
              {spots.map((s, i) => <option key={i} value={i} title={s.label}>{s.short}</option>)}
            </select>
          )}
        </div>
      )}
      {zoomed && (
        <button type="button" className="ch-reset" onClick={() => { reset(); setTip(null); }} aria-label="Fit the view">Fit</button>
      )}
    </div>
  );
}
export default ProjectChart;

const PChunk = memo(function PChunk({ stroke, fill, from, to, alt, state, cut, level }: {
  stroke: string[]; fill: string[]; from: number; to: number; alt: boolean; state: 'done' | 'todo' | 'split'; cut: number; level?: Uint8Array;
}) {
  const part = (a: number, b: number, cls: string, key: string) => {
    const S = ['', '', ''], F = ['', '', ''];
    for (let i = a; i <= b; i++) { const l = level ? level[i] : 2; if (!l) continue; S[l] += stroke[i]; F[l] += fill[i]; }
    return (
      <g key={key} className={cls}>
        {[2, 1].map((l) => (S[l] || F[l]) && (
          <g key={l} className={l === 2 ? undefined : 'pc-ghostsym'}>
            {S[l] && <path d={S[l]} />}
            {F[l] && <path className="f" d={F[l]} />}
          </g>
        ))}
      </g>
    );
  };
  const base = `ch-sym${alt ? ' ch-alt' : ''}`;
  if (state === 'split') return <>{part(from, cut, base, 'a')}{cut < to && part(cut + 1, to, `${base} ch-dim`, 'b')}</>;
  return part(from, to, state === 'todo' ? `${base} ch-dim` : base, 'a');
});

/**
 * A small map of the assembly: every piece as its outline, the current one filled, its joined
 * sides marked (and, for a seam, the seam), the others faint. Tap a piece to pick it.
 */
export function AssemblyMiniMap({ layout, current, onPick, className, label }: {
  layout: ChartLayout; current: number; onPick?: (id: number) => void; className?: string; label?: string;
}) {
  const A = layout.project;
  if (!A) return null;
  const b = layout.bounds;
  const pad = 1;
  const cur = A.pieces[current];
  const w = b.maxX - b.minX + 2 * pad, h = b.maxY - b.minY + 2 * pad;
  const sw = Math.max(w, h) / 90;
  return (
    <svg className={`pc-map${className ? ` ${className}` : ''}`} viewBox={`${b.minX - pad} ${b.minY - pad} ${w} ${h}`} role="img" aria-label={label ?? `Where ${cur?.name ?? 'this piece'} sits in the assembly`}>
      {A.pieces.map((P) => (P.role !== 'piece' || P.outline.length < 3 ? null : (
        <path
          key={P.id}
          className={`pc-map__piece${P.id === current ? ' is-current' : ''}${cur?.sides.some((s) => s.joined?.to === P.id) ? ' is-neighbour' : ''}`}
          d={`M${P.outline.map((p) => `${p.x.toFixed(2)} ${p.y.toFixed(2)}`).join('L')}Z`}
          style={{ strokeWidth: sw }}
          onClick={onPick ? () => onPick(P.id) : undefined}
        >
          <title>{P.name}</title>
        </path>
      )))}
      {cur?.sides.filter((s) => s.joined).map((s) => (
        <line key={s.index} className="pc-map__side" x1={s.a.x} y1={s.a.y} x2={s.b.x} y2={s.b.y} style={{ strokeWidth: sw * 3.5 }} />
      ))}
      {A.pieces.map((P) => (P.role !== 'piece' ? null : (
        <text key={`t${P.id}`} className={`pc-map__num${P.id === current ? ' is-current' : ''}`} x={P.center.x} y={P.center.y} style={{ fontSize: Math.max(w, h) / 14 }}>{pieceBadge(P)}</text>
      )))}
    </svg>
  );
}
