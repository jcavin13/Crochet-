/**
 * Interactive touch- and pointer-friendly SVG painting canvas for both rectangular
 * and round pixel crochet grids.
 *
 * It fills the place it is given (the painting room gives it all there is): the view has the shape of
 * that place, so a picture that is brought closer uses all of it.
 *
 * Features (E3, E7):
 * - Zoom (1x–6x) & Pan (via Move tool, middle-drag, or wheel zoom) so 40×40 grids are easy to paint on phones;
 * - Continuous drag interpolation (Bresenham for rect, polar arc for round) so fast strokes never skip cells;
 * - Pointer capture + `touch-action: none` so dragging paints cleanly on 412 px phones without page scroll;
 * - CSS-token colours throughout for crisp light & dark mode support.
 */
import { memo, useCallback, useEffect, useMemo, useRef, useState, type PointerEvent, type ReactNode } from 'react';
import type { ParamSet } from '@/core/params';
import {
  PIXEL_CHART_THEME,
  normalizeSeamSpoke,
  rectCellAspect,
  roundCellPath,
  type CellValue,
  type PixelGrid,
  type PixelStitchKind,
  type RectGrid,
  type RoundGrid,
} from '@/core/pixel';
import { Button, IconButton } from '@/ui';
import {
  interpolateRectLine,
  interpolateRoundLine,
  type PaintTool,
  type RectSymmetry,
  type RoundSymmetry,
} from './state';
import type { GridPoint } from './parts';

const RELIEF_FILL: Record<PixelStitchKind, string> = {
  plain: 'var(--surface)',
  // post stitches share the chart's stronger fills so a front-post / back-post picture reads in both themes
  fp: PIXEL_CHART_THEME.relief.fp,
  bp: PIXEL_CHART_THEME.relief.bp,
  blo: 'var(--shape-flat-soft, var(--surface-2))',
  flo: 'var(--shape-ruffle-soft, var(--surface-2))',
  bobble: 'var(--shape-cup-soft, var(--surface-2))',
  popcorn: 'var(--warning-soft, var(--surface-2))',
  puff: 'var(--accent-soft, var(--surface-2))',
  short: 'var(--surface-2)',
  tall: 'var(--info-soft, var(--surface-2))',
};

const RELIEF_CHAR: Record<PixelStitchKind, string> = {
  plain: '',
  fp: '│',
  bp: '┆',
  blo: '‾',
  flo: '_',
  bobble: '●',
  popcorn: '◎',
  puff: '◇',
  short: '−',
  tall: '+',
};

const MIN_ZOOM = 1;
const MAX_ZOOM = 6;

function cellVisual(grid: PixelGrid, cell: CellValue, ringIdx?: number): { fill: string; glyph: string } {
  if (cell.kind === 'color') {
    const p = grid.palette.find((x) => x.key === cell.key);
    return { fill: p?.hex ?? 'var(--surface-2)', glyph: '' };
  }
  if (cell.kind === 'filet') {
    if (!cell.filled) return { fill: 'var(--surface)', glyph: '' };
    if (grid.shape === 'round' && grid.ringColors && ringIdx !== undefined) {
      const p = grid.palette.find((x) => x.key === grid.ringColors![ringIdx]);
      if (p) return { fill: p.hex, glyph: '' };
    }
    return { fill: 'var(--ink)', glyph: '' };
  }
  return { fill: RELIEF_FILL[cell.stitch], glyph: RELIEF_CHAR[cell.stitch] };
}

export function baseCanvasSize(grid: PixelGrid, params: ParamSet, trueAspect: boolean): { vbW: number; vbH: number } {
  if (grid.shape === 'round') return { vbW: 400, vbH: 400 };
  const aspect = trueAspect ? rectCellAspect(grid, params) : 1;
  const pad = 16;
  const maxDim = 360;
  const rawW = grid.width * aspect;
  const rawH = grid.height;
  const scale = maxDim / Math.max(rawW, rawH);
  return {
    vbW: grid.width * aspect * scale + 2 * pad,
    vbH: grid.height * scale + 2 * pad,
  };
}

export interface GridCanvasProps {
  grid: PixelGrid;
  params: ParamSet;
  trueAspect: boolean;
  tool: PaintTool;
  rectSymmetry: RectSymmetry;
  roundSymmetry: RoundSymmetry;
  roundSymOrder: number;
  onCellsAction: (cells: [number, number][], isStart: boolean) => void;
  onStrokeEnd: () => void;
  /** Called if a single-finger stroke is upgraded to a two-finger pinch gesture so any stray tap rolls back (W3). */
  onStrokeCancel?: () => void;
  /** Select and Stamp work with points instead of painted squares; when set, nothing is painted here. */
  onPoint?: (phase: PointPhase, at: GridPoint | null) => void;
  /** Drawn over the squares, in the canvas's own units (`baseCanvasSize`). */
  overlay?: ReactNode;
  /** One line over the drawing: what can be done now. With the picture brought closer, `near` in its place. */
  say?: ReactNode;
  near?: ReactNode;
  /** Buttons before and after the zoom buttons, in the row under the drawing. */
  before?: ReactNode;
  after?: ReactNode;
  /** In place of the drawing: the same picture in yarn. */
  instead?: ReactNode;
}

export type PointPhase = 'down' | 'move' | 'up' | 'cancel' | 'hover' | 'leave';

export function GridCanvas({
  grid,
  params,
  trueAspect,
  tool,
  rectSymmetry,
  roundSymmetry,
  roundSymOrder,
  onCellsAction,
  onStrokeEnd,
  onStrokeCancel,
  onPoint,
  overlay,
  say,
  near,
  before,
  after,
  instead,
}: GridCanvasProps) {
  const stage = useRef<HTMLDivElement | null>(null);
  const svgRef = useRef<SVGSVGElement | null>(null);
  const dragging = useRef(false);
  const panning = useRef(false);
  const lastCell = useRef<[number, number] | null>(null);
  const panOrigin = useRef<{ clientX: number; clientY: number; panX: number; panY: number } | null>(null);
  const activePointers = useRef<Map<number, { x: number; y: number }>>(new Map());
  const pinchOrigin = useRef<{
    dist: number;
    midX: number;
    midY: number;
    zoom: number;
    panX: number;
    panY: number;
  } | null>(null);
  const suppressPaintUntilAllUp = useRef(false);

  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const zoomRef = useRef(zoom);
  zoomRef.current = zoom;
  const panRef = useRef(pan);
  panRef.current = pan;

  const { vbW, vbH } = baseCanvasSize(grid, params, trueAspect);
  // the shape of the place, once it is known: the whole picture fits into it at zoom 1
  const [place, setPlace] = useState(0);
  useEffect(() => {
    const el = stage.current;
    if (!el) return;
    const measure = () => { if (el.clientWidth && el.clientHeight) setPlace(el.clientWidth / el.clientHeight); };
    measure();
    const seen = new ResizeObserver(measure);
    seen.observe(el);
    return () => seen.disconnect();
  }, []);
  const { fullW, fullH } = useMemo(() => {
    const w = Math.max(vbW, vbH * (place || vbW / vbH));
    return { fullW: w, fullH: place ? w / place : vbH };
  }, [vbW, vbH, place]);
  const shapeKey =
    grid.shape === 'rect' ? `rect:${grid.width}x${grid.height}` : `round:${grid.rings}:${grid.plan[0]?.sectors ?? 0}`;

  // Reset zoom/pan when switching grid shape or dimensions
  useEffect(() => {
    setZoom(1);
    setPan({ x: 0, y: 0 });
  }, [shapeKey]);

  const clampPan = useCallback(
    (x: number, y: number, z: number) => {
      // a side that has room to spare keeps the picture in its middle
      const along = (at: number, all: number, view: number) => (view >= all ? (all - view) / 2 : Math.max(0, Math.min(all - view, at)));
      return { x: along(x, vbW, fullW / z), y: along(y, vbH, fullH / z) };
    },
    [vbW, vbH, fullW, fullH],
  );

  const applyZoom = useCallback(
    (nextZoom: number) => {
      const z = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, Math.round(nextZoom * 100) / 100));
      setZoom((prevZoom) => {
        const prevW = fullW / prevZoom;
        const prevH = fullH / prevZoom;
        const nextW = fullW / z;
        const nextH = fullH / z;
        setPan((q) => {
          const p = clampPan(q.x, q.y, prevZoom);
          const cx = p.x + prevW / 2;
          const cy = p.y + prevH / 2;
          return clampPan(cx - nextW / 2, cy - nextH / 2, z);
        });
        return z;
      });
    },
    [fullW, fullH, clampPan],
  );

  const resetView = useCallback(() => {
    setZoom(1);
    setPan({ x: 0, y: 0 });
  }, []);

  const viewW = fullW / zoom;
  const viewH = fullH / zoom;
  const clampedPan = clampPan(pan.x, pan.y, zoom);
  const viewBoxStr = `${clampedPan.x.toFixed(1)} ${clampedPan.y.toFixed(1)} ${viewW.toFixed(1)} ${viewH.toFixed(1)}`;

  const hitTest = useCallback(
    (clientX: number, clientY: number): [number, number] | null => {
      const svg = svgRef.current;
      if (!svg) return null;
      const rect = svg.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return null;
      const vb = svg.viewBox.baseVal;
      const x = vb.x + ((clientX - rect.left) / rect.width) * vb.width;
      const y = vb.y + ((clientY - rect.top) / rect.height) * vb.height;

      if (grid.shape === 'rect') {
        const pad = 16;
        const innerW = vbW - 2 * pad;
        const innerH = vbH - 2 * pad;
        const cellW = innerW / grid.width;
        const cellH = innerH / grid.height;
        const col = Math.floor((x - pad) / cellW);
        const rowFromTop = Math.floor((y - pad) / cellH);
        const row = grid.height - 1 - rowFromTop;
        if (row < 0 || row >= grid.height || col < 0 || col >= grid.width) return null;
        return [row, col];
      }

      // Round grid polar hit test
      const cx = vbW / 2;
      const cy = vbH / 2;
      const outerPx = vbW / 2 - 20;
      const maxRmm = grid.plan[grid.plan.length - 1]?.radiusMm || 1;
      const dx = x - cx;
      const dy = cy - y;
      const rPx = Math.hypot(dx, dy);
      if (rPx > outerPx) return null;
      const rMm = (rPx / outerPx) * maxRmm;
      let ringIdx = grid.plan.findIndex((p) => rMm >= p.innerRadiusMm && rMm <= p.radiusMm + 1e-4);
      if (ringIdx < 0) ringIdx = rMm <= 0 ? 0 : grid.rings - 1;
      let ang = Math.atan2(dy, dx);
      if (ang < 0) ang += 2 * Math.PI;
      const S = grid.plan[ringIdx].sectors;
      const sectorIdx = Math.min(S - 1, Math.floor((ang / (2 * Math.PI)) * S));
      return [ringIdx, sectorIdx];
    },
    [grid, vbW, vbH],
  );

  /** Where the pointer is in squares, also outside the grid (Select, Stamp). */
  const pointAt = (clientX: number, clientY: number): GridPoint | null => {
    const svg = svgRef.current;
    const rect = svg?.getBoundingClientRect();
    if (!svg || !rect || rect.width <= 0 || rect.height <= 0) return null;
    const vb = svg.viewBox.baseVal;
    const x = vb.x + ((clientX - rect.left) / rect.width) * vb.width;
    const y = vb.y + ((clientY - rect.top) / rect.height) * vb.height;
    if (grid.shape === 'rect') {
      return {
        shape: 'rect',
        row: grid.height - ((y - 16) / (vbH - 32)) * grid.height,
        col: ((x - 16) / (vbW - 32)) * grid.width,
      };
    }
    const dx = x - vbW / 2;
    const dy = vbH / 2 - y;
    const rMm = (Math.hypot(dx, dy) / (vbW / 2 - 20)) * (grid.plan[grid.rings - 1]?.radiusMm || 1);
    const r = grid.plan.findIndex((p) => rMm < p.radiusMm);
    const p = grid.plan[r];
    const ring = p ? r + Math.max(0, (rMm - p.innerRadiusMm) / (p.radiusMm - p.innerRadiusMm)) : grid.rings;
    return { shape: 'round', ring, turn: (Math.atan2(dy, dx) / (2 * Math.PI) + 1) % 1 };
  };

  // Non-passive native wheel listener so wheel zooming never scrolls the page at the same time (W3)
  useEffect(() => {
    const svg = svgRef.current;
    if (!svg) return;
    const onNativeWheel = (e: globalThis.WheelEvent) => {
      e.preventDefault();
      const factor = e.deltaY < 0 ? 1.25 : 0.8;
      applyZoom(zoomRef.current * factor);
    };
    // (a quick stroke is no swipe: else the browser takes the next tap, on Undo say, as the one that stops a page still gliding)
    const noSwipe = (e: TouchEvent) => { if (e.cancelable) e.preventDefault(); };
    svg.addEventListener('wheel', onNativeWheel, { passive: false });
    svg.addEventListener('touchmove', noSwipe, { passive: false });
    return () => { svg.removeEventListener('wheel', onNativeWheel); svg.removeEventListener('touchmove', noSwipe); };
  }, [applyZoom, grid.shape, !!instead]);

  // the drawing goes away in the middle of a stroke (the room is left): what is painted is finished
  const leave = useRef(() => {});
  leave.current = () => {
    if (!dragging.current) return;
    dragging.current = false;
    if (onPoint) onPoint('cancel', null);
    else onStrokeEnd();
  };
  useEffect(() => () => leave.current(), []);

  const startPinch = () => {
    const pts = Array.from(activePointers.current.values());
    if (pts.length < 2) return;
    const [a, b] = pts;
    const dist = Math.max(1, Math.hypot(b.x - a.x, b.y - a.y));
    const curZ = zoomRef.current;
    const curP = clampPan(panRef.current.x, panRef.current.y, curZ);
    pinchOrigin.current = {
      dist,
      midX: (a.x + b.x) / 2,
      midY: (a.y + b.y) / 2,
      zoom: curZ,
      panX: curP.x,
      panY: curP.y,
    };
  };

  const handlePointerDown = (e: PointerEvent<SVGSVGElement>) => {
    const isPanGesture = tool === 'pan' || e.button === 1 || (e.button === 0 && e.altKey);
    if (!isPanGesture && e.button !== 0 && e.pointerType === 'mouse') return;
    e.preventDefault();
    // the keys belong to the drawing now, not to the button that was pressed last (arrows would change the tool)
    e.currentTarget.closest('dialog')?.focus({ preventScroll: true });
    e.currentTarget.setPointerCapture(e.pointerId);
    activePointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });

    // Two or more fingers -> cancel any active paint stroke and start pinch-zoom + two-finger pan (W3)
    if (activePointers.current.size >= 2) {
      if (dragging.current) {
        dragging.current = false;
        lastCell.current = null;
        if (onPoint) onPoint('cancel', null);
        else onStrokeCancel?.();
      }
      panning.current = false;
      panOrigin.current = null;
      suppressPaintUntilAllUp.current = true;
      startPinch();
      return;
    }

    if (suppressPaintUntilAllUp.current) return;

    if (isPanGesture) {
      panning.current = true;
      panOrigin.current = {
        clientX: e.clientX,
        clientY: e.clientY,
        panX: clampedPan.x,
        panY: clampedPan.y,
      };
      return;
    }

    dragging.current = true;
    lastCell.current = null;
    if (onPoint) {
      onPoint('down', pointAt(e.clientX, e.clientY));
      return;
    }
    const hit = hitTest(e.clientX, e.clientY);
    if (hit) {
      lastCell.current = hit;
      onCellsAction([hit], true);
    }
  };

  const handlePointerMove = (e: PointerEvent<SVGSVGElement>) => {
    if (activePointers.current.has(e.pointerId)) {
      activePointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    }

    // Pinch zoom + two-finger pan (W3)
    if (activePointers.current.size >= 2 && pinchOrigin.current) {
      e.preventDefault();
      const svg = svgRef.current;
      if (!svg) return;
      const rect = svg.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      const [a, b] = Array.from(activePointers.current.values());
      const curDist = Math.max(1, Math.hypot(b.x - a.x, b.y - a.y));
      const curMidX = (a.x + b.x) / 2;
      const curMidY = (a.y + b.y) / 2;

      const origin = pinchOrigin.current;
      const nextZ = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, Math.round(origin.zoom * (curDist / origin.dist) * 100) / 100));
      const origViewW = fullW / origin.zoom;
      const origViewH = fullH / origin.zoom;
      const nextViewW = fullW / nextZ;
      const nextViewH = fullH / nextZ;

      const anchorSvgX = origin.panX + ((origin.midX - rect.left) / rect.width) * origViewW;
      const anchorSvgY = origin.panY + ((origin.midY - rect.top) / rect.height) * origViewH;
      const nextPanX = anchorSvgX - ((curMidX - rect.left) / rect.width) * nextViewW;
      const nextPanY = anchorSvgY - ((curMidY - rect.top) / rect.height) * nextViewH;

      setZoom(nextZ);
      setPan(clampPan(nextPanX, nextPanY, nextZ));
      return;
    }

    if (suppressPaintUntilAllUp.current) return;

    if (panning.current && panOrigin.current) {
      e.preventDefault();
      const svg = svgRef.current;
      if (!svg) return;
      const rect = svg.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      const dxPx = e.clientX - panOrigin.current.clientX;
      const dyPx = e.clientY - panOrigin.current.clientY;
      const dxSvg = (dxPx / rect.width) * viewW;
      const dySvg = (dyPx / rect.height) * viewH;
      setPan(clampPan(panOrigin.current.panX - dxSvg, panOrigin.current.panY - dySvg, zoom));
      return;
    }

    if (onPoint) {
      if (dragging.current || e.pointerType === 'mouse') onPoint(dragging.current ? 'move' : 'hover', pointAt(e.clientX, e.clientY));
      return;
    }
    if (!dragging.current) return;
    e.preventDefault();
    const hit = hitTest(e.clientX, e.clientY);
    if (!hit) return;
    const prev = lastCell.current;
    if (prev && prev[0] === hit[0] && prev[1] === hit[1]) return;

    const cells: [number, number][] = prev
      ? grid.shape === 'rect'
        ? interpolateRectLine(prev[0], prev[1], hit[0], hit[1])
        : interpolateRoundLine(grid, prev[0], prev[1], hit[0], hit[1])
      : [hit];
    lastCell.current = hit;
    if (cells.length) onCellsAction(cells, false);
  };

  const finishPointer = (e: PointerEvent<SVGSVGElement>) => {
    activePointers.current.delete(e.pointerId);
    if (activePointers.current.size < 2) {
      pinchOrigin.current = null;
    }
    if (activePointers.current.size === 0) {
      suppressPaintUntilAllUp.current = false;
    }
    if (panning.current) {
      panning.current = false;
      panOrigin.current = null;
      return;
    }
    if (!dragging.current) return;
    dragging.current = false;
    lastCell.current = null;
    if (onPoint) onPoint(e.type === 'pointercancel' ? 'cancel' : 'up', pointAt(e.clientX, e.clientY));
    else onStrokeEnd();
  };

  const zoomControls = (
    <div className="px-zoom-bar" role="group" aria-label="Canvas zoom">
      <IconButton
        icon="zoom-out"
        label="Zoom out"
        disabled={zoom <= MIN_ZOOM}
        onClick={() => applyZoom(zoom / 1.5)}
      />
      <Button
        size="sm"
        variant="ghost"
        className="px-zoom-reset"
        onClick={resetView}
        aria-label="Reset zoom to fit"
      >
        {zoom === 1 ? 'Fit' : `${Math.round(zoom * 100)} %`}
      </Button>
      <IconButton
        icon="zoom-in"
        label="Zoom in"
        disabled={zoom >= MAX_ZOOM}
        onClick={() => applyZoom(zoom * 1.5)}
      />
    </div>
  );

  return (
    <div className="px-canvas">
      <div className="px-say small" aria-live="polite">{zoom > 1 && near ? near : say}</div>
      <div ref={stage} className="px-canvas-wrap" onPointerLeave={onPoint ? () => onPoint('leave', null) : undefined}>
        {instead ?? (grid.shape === 'rect' ? (
          <RectCanvasSvg
            svgRef={svgRef}
            grid={grid}
            params={params}
            trueAspect={trueAspect}
            sym={rectSymmetry}
            viewBoxStr={viewBoxStr}
            panCursor={tool === 'pan'}
            overlay={overlay}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={finishPointer}
            onPointerCancel={finishPointer}
          />
        ) : (
          <RoundCanvasSvg
            svgRef={svgRef}
            grid={grid}
            sym={roundSymmetry}
            order={roundSymOrder}
            viewBoxStr={viewBoxStr}
            panCursor={tool === 'pan'}
            overlay={overlay}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={finishPointer}
            onPointerCancel={finishPointer}
          />
        ))}
      </div>
      <div className="px-canvas-bar">
        {before}
        {!instead && zoomControls}
        {after}
      </div>
    </div>
  );
}

function RectCanvasSvg({
  svgRef,
  grid,
  params,
  trueAspect,
  sym,
  viewBoxStr,
  panCursor,
  overlay,
  onPointerDown,
  onPointerMove,
  onPointerUp,
  onPointerCancel,
}: {
  svgRef: React.RefObject<SVGSVGElement | null>;
  grid: RectGrid;
  params: ParamSet;
  trueAspect: boolean;
  sym: RectSymmetry;
  viewBoxStr: string;
  panCursor: boolean;
  overlay?: ReactNode;
  onPointerDown: (e: PointerEvent<SVGSVGElement>) => void;
  onPointerMove: (e: PointerEvent<SVGSVGElement>) => void;
  onPointerUp: (e: PointerEvent<SVGSVGElement>) => void;
  onPointerCancel: (e: PointerEvent<SVGSVGElement>) => void;
}) {
  const aspect = trueAspect ? rectCellAspect(grid, params) : 1;
  const pad = 16;
  const maxDim = 360;
  const rawW = grid.width * aspect;
  const rawH = grid.height;
  const scale = maxDim / Math.max(rawW, rawH);
  const cellW = aspect * scale;
  const cellH = scale;
  const vbW = grid.width * cellW + 2 * pad;
  const vbH = grid.height * cellH + 2 * pad;
  const fontSize = Math.max(7, Math.min(13, Math.min(cellW, cellH) * 0.62));

  return (
    <svg
      ref={svgRef}
      className={`px-canvas-svg${panCursor ? ' px-canvas-svg--pan' : ''}`}
      viewBox={viewBoxStr}
      role="application"
      aria-label={`Rectangular pixel grid, ${grid.width} columns by ${grid.height} rows. Drag or tap to paint.`}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerCancel}
    >
      <rect width={vbW} height={vbH} fill="var(--surface)" />
      {grid.cells.map((row, r) => (
        <RectRow key={r} grid={grid} row={row} x0={pad} y={pad + (grid.height - 1 - r) * cellH} cellW={cellW} cellH={cellH} fontSize={fontSize} />
      ))}

      {/* Outer border */}
      <rect
        x={pad}
        y={pad}
        width={grid.width * cellW}
        height={grid.height * cellH}
        fill="none"
        stroke="var(--ink-2)"
        strokeWidth="1.2"
        pointerEvents="none"
      />

      {/* Symmetry mirror guides */}
      {(sym === 'mirror-x' || sym === 'mirror-xy') && (
        <line
          x1={pad + (grid.width * cellW) / 2}
          y1={pad - 5}
          x2={pad + (grid.width * cellW) / 2}
          y2={pad + grid.height * cellH + 5}
          stroke="var(--accent)"
          strokeWidth="1.6"
          strokeDasharray="4 3"
          pointerEvents="none"
        />
      )}
      {(sym === 'mirror-y' || sym === 'mirror-xy') && (
        <line
          x1={pad - 5}
          y1={pad + (grid.height * cellH) / 2}
          x2={pad + grid.width * cellW + 5}
          y2={pad + (grid.height * cellH) / 2}
          stroke="var(--accent)"
          strokeWidth="1.6"
          strokeDasharray="4 3"
          pointerEvents="none"
        />
      )}
      {overlay}
    </svg>
  );
}

/** One row of squares. A row that a brush stroke did not touch is not drawn again, which keeps large grids smooth. */
const RectRow = memo(function RectRow({ grid, row, x0, y, cellW, cellH, fontSize }: {
  grid: RectGrid;
  row: RectGrid['cells'][number];
  x0: number;
  y: number;
  cellW: number;
  cellH: number;
  fontSize: number;
}) {
  return row.map((cell, c) => {
    const x = x0 + c * cellW;
    const v = cellVisual(grid, cell);
    return (
      <g key={c}>
        <rect x={x} y={y} width={cellW} height={cellH} fill={v.fill} stroke="var(--border)" strokeWidth="0.7" />
        {v.glyph && (
          <text x={x + cellW / 2} y={y + cellH / 2 + fontSize * 0.34} textAnchor="middle" fontSize={fontSize} fill="var(--ink)" pointerEvents="none">
            {v.glyph}
          </text>
        )}
      </g>
    );
  });
}, (a, b) =>
  a.row === b.row && a.y === b.y && a.x0 === b.x0 && a.cellW === b.cellW && a.cellH === b.cellH && a.fontSize === b.fontSize &&
  a.grid.mode === b.grid.mode && a.grid.palette === b.grid.palette);

function RoundCanvasSvg({
  svgRef,
  grid,
  sym,
  order,
  viewBoxStr,
  panCursor,
  overlay,
  onPointerDown,
  onPointerMove,
  onPointerUp,
  onPointerCancel,
}: {
  svgRef: React.RefObject<SVGSVGElement | null>;
  grid: RoundGrid;
  sym: RoundSymmetry;
  order: number;
  viewBoxStr: string;
  panCursor: boolean;
  overlay?: ReactNode;
  onPointerDown: (e: PointerEvent<SVGSVGElement>) => void;
  onPointerMove: (e: PointerEvent<SVGSVGElement>) => void;
  onPointerUp: (e: PointerEvent<SVGSVGElement>) => void;
  onPointerCancel: (e: PointerEvent<SVGSVGElement>) => void;
}) {
  const size = 400;
  const cx = size / 2;
  const cy = size / 2;
  const outerPx = size / 2 - 20;
  const maxRmm = grid.plan[grid.plan.length - 1]?.radiusMm || 1;
  const scale = outerPx / maxRmm;
  const outerS = grid.plan[grid.plan.length - 1]?.sectors ?? 1;
  const normSeam = normalizeSeamSpoke(grid.plan, grid.seamSpoke);
  const seamAngle = (normSeam / outerS) * 2 * Math.PI;

  return (
    <svg
      ref={svgRef}
      className={`px-canvas-svg${panCursor ? ' px-canvas-svg--pan' : ''}`}
      viewBox={viewBoxStr}
      role="application"
      aria-label={`Round pixel grid, ${grid.rings} rings. Drag or tap sectors to paint.`}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerCancel}
    >
      <rect width={size} height={size} fill="var(--surface)" />
      <RoundCells grid={grid} c={cx} scale={scale} />

      {/* Spoke-doubling ring markers & outer rim */}
      {grid.plan.map((p) =>
        p.splitFromPrev ? (
          <circle
            key={`split-${p.ring}`}
            cx={cx}
            cy={cy}
            r={p.innerRadiusMm * scale}
            fill="none"
            stroke="var(--info)"
            strokeWidth="1.2"
            opacity="0.7"
            pointerEvents="none"
          />
        ) : null,
      )}
      <circle cx={cx} cy={cy} r={outerPx} fill="none" stroke="var(--ink-2)" strokeWidth="1.3" pointerEvents="none" />

      {/* Symmetry guide rays */}
      {sym !== 'none' &&
        Array.from({ length: sym === 'mirror' ? 2 : Math.max(2, order) }, (_, k) => {
          const a = sym === 'mirror' ? k * Math.PI : (k / Math.max(2, order)) * 2 * Math.PI;
          return (
            <line
              key={`sym-${k}`}
              x1={cx}
              y1={cy}
              x2={cx + (outerPx + 6) * Math.cos(a)}
              y2={cy - (outerPx + 6) * Math.sin(a)}
              stroke="var(--accent)"
              strokeWidth="1.2"
              strokeDasharray="3 3"
              opacity="0.75"
              pointerEvents="none"
            />
          );
        })}

      {/* Seam ray */}
      <line
        x1={cx}
        y1={cy}
        x2={cx + (outerPx + 10) * Math.cos(seamAngle)}
        y2={cy - (outerPx + 10) * Math.sin(seamAngle)}
        stroke="var(--error)"
        strokeWidth="1.8"
        strokeDasharray="4 3"
        pointerEvents="none"
      />
      {overlay}
    </svg>
  );
}

/** The sectors of a round picture, for painting and for the still picture. */
const RoundCells = memo(function RoundCells({ grid, c: cx, scale }: { grid: RoundGrid; /** its middle, across and down */ c: number; /** drawing units for a millimetre */ scale: number }) {
  const cy = cx;
  return grid.plan.map((p, r) => {
    const rIn = p.innerRadiusMm * scale;
    const rOut = p.radiusMm * scale;
    const dTheta = (2 * Math.PI) / p.sectors;
    const fontSize = Math.max(7, Math.min(12, (rOut - rIn) * 0.55));
    return grid.cells[r].map((cell, s) => {
      const a0 = s * dTheta;
      const a1 = (s + 1) * dTheta;
      const v = cellVisual(grid, cell, r);
      const midR = 0.5 * (rIn + rOut);
      const midA = 0.5 * (a0 + a1);
      return (
        <g key={`${r}-${s}`}>
          <path
            d={roundCellPath(cx, cy, rIn, rOut, a0, a1)}
            fill={v.fill}
            stroke="var(--border)"
            strokeWidth="0.75"
          />
          {v.glyph && (
            <text
              x={cx + midR * Math.cos(midA)}
              y={cy - midR * Math.sin(midA) + fontSize * 0.34}
              textAnchor="middle"
              fontSize={fontSize}
              fill="var(--ink)"
              pointerEvents="none"
            >
              {v.glyph}
            </text>
          )}
        </g>
      );
    });
  });
}, (a, b) => a.grid === b.grid && a.c === b.c && a.scale === b.scale);

/** The picture in squares, whole and still: the piece on the page, and on paper. */
export const StillGrid = memo(function StillGrid({ grid, params, trueAspect, label }: { grid: PixelGrid; params: ParamSet; trueAspect: boolean; label: string }) {
  const { vbW, vbH } = baseCanvasSize(grid, params, trueAspect);
  if (grid.shape === 'round') {
    const out = 180;
    return (
      <svg className="px-still" viewBox="18 18 364 364" role="img" aria-label={label}>
        <RoundCells grid={grid} c={200} scale={out / (grid.plan[grid.plan.length - 1]?.radiusMm || 1)} />
        <circle cx={200} cy={200} r={out} fill="none" stroke="var(--ink-2)" strokeWidth="1.3" />
      </svg>
    );
  }
  const w = (vbW - 32) / grid.width, h = (vbH - 32) / grid.height;
  return (
    <svg className="px-still" viewBox={`14 14 ${(vbW - 28).toFixed(2)} ${(vbH - 28).toFixed(2)}`} role="img" aria-label={label}>
      {grid.cells.map((row, r) => (
        <RectRow key={r} grid={grid} row={row} x0={16} y={16 + (grid.height - 1 - r) * h} cellW={w} cellH={h} fontSize={Math.max(7, Math.min(13, Math.min(w, h) * 0.62))} />
      ))}
      <rect x={16} y={16} width={vbW - 32} height={vbH - 32} fill="none" stroke="var(--ink-2)" strokeWidth="1.2" />
    </svg>
  );
});
