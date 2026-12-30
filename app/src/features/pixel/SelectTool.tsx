/**
 * Select tool of the pixel editor: drag over a part of the picture, then move, copy, cut, paste,
 * duplicate, flip or delete it. The grid arithmetic is in `parts.ts`.
 *
 * Symmetry belongs to painting: what is done to a chosen part is done to that part only.
 */
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { ParamSet } from '@/core/params';
import { gridTechnique, type PixelGrid } from '@/core/pixel';
import { Toggle } from '@/ui';
import type { PointPhase } from './GridCanvas';
import type { PaintTool } from './state';
import { samePicture } from './shapeSwitch';
import { PartIcon, type PartIconName } from './PartIcon';
import { PartOutline } from './PartOutline';
import {
  besideRegion,
  copySelection,
  deleteSelection,
  flipSelection,
  moveRegion,
  moveSelection,
  nudgeRegion,
  pasteOnto,
  pasteRegion,
  placePart,
  regionBetween,
  regionSquares,
  rowStep,
  settled,
  turnDelta,
  wholeGrid,
  type GridPoint,
  type Part,
  type PartPos,
  type Selection,
  type SelectionResult,
} from './parts';

/** What a tool that works with points hands to the canvas and the page. */
export interface CanvasTool {
  onPoint: (phase: PointPhase, at: GridPoint | null) => void;
  /** The picture as it would become; shown in place of the grid while dragging or pointing. */
  preview?: PixelGrid;
  overlay?: ReactNode;
  panel: ReactNode;
  /** Escape was pressed: whether the tool had something to let go of. If not, Escape leaves the painting room. */
  onEscape?: () => boolean;
}

export type CommitGrid = (grid: PixelGrid, patch?: { tool?: PaintTool }, opts?: { groupKey?: string; changed?: number }) => void;

type Drag =
  | { kind: 'pick'; from: [number, number]; at: [number, number]; turn: number; sweep: number; moved: boolean; had: boolean }
  | { kind: 'move'; from: GridPoint; result?: SelectionResult };

/** Copied parts stay while the page is open, so a part can go from one design to another. */
let clipboard: { part: Part; w: number; h: number; from: PartPos } | null = null;

const squareAt = (grid: PixelGrid, p: GridPoint): [number, number] => {
  const row = p.shape === 'rect' ? p.row : p.ring;
  const r = Math.max(0, Math.min(grid.cells.length - 1, Math.floor(row)));
  const n = grid.cells[r].length;
  return [r, Math.max(0, Math.min(n - 1, Math.floor(p.shape === 'rect' ? p.col : p.turn * n)))];
};

const isTyping = (el: Element | null) => !!el?.closest('input, textarea, select, [contenteditable="true"], [role="menu"]');

export function useSelectTool({ here, active, grid, params, trueAspect, symmetryOn, commit }: {
  /** the painting room is open: its keys work there, and only there */
  here: boolean;
  active: boolean;
  grid: PixelGrid;
  params: ParamSet;
  trueAspect: boolean;
  symmetryOn: boolean;
  commit: CommitGrid;
}): CanvasTool {
  // The chosen part of each picture in the undo history, so undo and redo bring the outline back too
  const chosen = useRef(new WeakMap<PixelGrid, Selection>());
  const drag = useRef<Drag | null>(null);
  const [, redraw] = useState(0);
  const [seeThrough, setSeeThrough] = useState(false);
  /** The picture a part was just copied from, so the line under the drawing says so until the next change. */
  const [copiedFrom, setCopiedFrom] = useState<PixelGrid | null>(null);
  const refresh = () => redraw((n) => n + 1);

  const selection = active ? chosen.current.get(grid) : undefined;
  const choose = useCallback((sel: Selection | undefined) => {
    if (sel) chosen.current.set(grid, sel);
    else chosen.current = new WeakMap();
    refresh();
  }, [grid]);

  useEffect(() => {
    if (active) return;
    chosen.current = new WeakMap();
    drag.current = null;
  }, [active]);

  const apply = useCallback((result: SelectionResult, groupKey?: string) => {
    // nothing visible changed (an empty part moved over empty squares): no undo step
    const same = samePicture(result.grid, grid);
    chosen.current.set(same ? grid : result.grid, result.selection);
    // pasting with the keyboard works from any tool, and brings this one up
    if (!same || !active) commit(same ? grid : result.grid, active ? undefined : { tool: 'select' }, { groupKey, changed: result.changed });
    refresh();
  }, [grid, commit, active]);

  const actions = useMemo(() => {
    const copy = () => {
      if (!selection) return;
      const { w, h, pos } = selection.region;
      clipboard = { part: copySelection(grid, selection), w, h, from: pos };
      setCopiedFrom(grid);
    };
    return {
      copy,
      cut: () => { copy(); if (selection) apply(deleteSelection(grid, selection)); },
      paste: () => {
        if (!clipboard) return;
        const { part, w, h, from } = clipboard;
        apply(pasteOnto(grid, part, pasteRegion(grid, w, h, selection?.region, from), seeThrough));
      },
      duplicate: () => {
        if (selection) apply(pasteOnto(grid, copySelection(grid, selection), besideRegion(grid, selection.region), seeThrough));
      },
      flip: (axis: 'x' | 'y') => { if (selection) apply(flipSelection(grid, selection, axis, seeThrough)); },
      remove: () => { if (selection) apply(deleteSelection(grid, selection)); },
      all: () => choose({ region: wholeGrid(grid) }),
      none: () => choose(undefined),
    };
  }, [grid, selection, seeThrough, apply, choose]);

  useEffect(() => {
    if (!here) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented || isTyping(e.target as Element | null) || document.querySelector('dialog[open]:not(.px-room)')) return;
      const key = e.key.length === 1 ? e.key.toLowerCase() : e.key;
      const run = (f: () => void) => { e.preventDefault(); f(); };
      if (e.ctrlKey || e.metaKey) {
        if (e.shiftKey || e.altKey) return;
        if (key === 'v' && clipboard) {
          return run(actions.paste);
        }
        if (!active) return;
        // text marked on the page is copied as text
        if ((key === 'c' || key === 'x') && !(window.getSelection()?.isCollapsed ?? true)) return;
        if (key === 'a') run(actions.all);
        else if (selection && key === 'c') run(actions.copy);
        else if (selection && key === 'x') run(actions.cut);
        else if (selection && key === 'd') run(actions.duplicate);
        return;
      }
      if (!active || e.altKey) return;
      if (!selection || drag.current) return;
      if (key === 'Delete' || key === 'Backspace') run(actions.remove);
      else if (key === 'h') run(() => actions.flip('x'));
      else if (key === 'v') run(() => actions.flip('y'));
      else if (key === 'ArrowUp' || key === 'ArrowDown' || key === 'ArrowLeft' || key === 'ArrowRight') {
        run(() => apply(moveSelection(grid, selection, nudgeRegion(grid, selection.region, key), seeThrough), 'part:nudge'));
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [here, active, actions, apply, grid, selection, seeThrough]);

  const onPoint = (phase: PointPhase, at: GridPoint | null) => {
    const d = drag.current;
    if (phase === 'cancel') {
      drag.current = null;
      refresh();
    } else if (phase === 'down' && at) {
      const sq = squareAt(grid, at);
      const inside = at.shape === 'round' ? at.ring < grid.cells.length : at.row >= 0 && at.row < grid.cells.length && at.col >= 0 && at.col < grid.cells[0].length;
      const onPart = inside && selection && regionSquares(grid, selection.region).some(([r, c]) => r === sq[0] && c === sq[1]);
      drag.current = onPart
        ? { kind: 'move', from: at }
        : { kind: 'pick', from: sq, at: sq, turn: at.shape === 'round' ? at.turn : 0, sweep: 0, moved: false, had: !!selection };
      refresh();
    } else if (phase === 'move' && at && d) {
      if (d.kind === 'move' && selection) {
        const f = d.from;
        const up = at.shape === 'rect' && f.shape === 'rect' ? Math.round((at.row - f.row) / rowStep(grid)) * rowStep(grid) : at.shape === 'round' && f.shape === 'round' ? Math.floor(at.ring) - Math.floor(f.ring) : 0;
        const across = at.shape === 'rect' && f.shape === 'rect' ? Math.round(at.col - f.col) : at.shape === 'round' && f.shape === 'round' ? turnDelta(f.turn, at.turn) : 0;
        d.result = moveSelection(grid, selection, moveRegion(grid, selection.region, up, across), seeThrough);
      } else if (d.kind === 'pick') {
        if (at.shape === 'round') {
          d.sweep += turnDelta(d.turn, at.turn);
          d.turn = at.turn;
        }
        d.at = squareAt(grid, at);
        d.moved ||= d.at[0] !== d.from[0] || d.at[1] !== d.from[1];
      }
      refresh();
    } else if (phase === 'up' && d) {
      drag.current = null;
      if (d.kind === 'move') {
        if (d.result) apply(d.result);
        else refresh();
      } else if (!d.moved && d.had) choose(undefined);
      else choose({ region: regionBetween(grid, d.from, d.at, d.sweep) });
    }
  };

  const d = drag.current;
  const region = d?.kind === 'pick'
    ? d.moved || !d.had ? regionBetween(grid, d.from, d.at, d.sweep) : undefined
    : d?.result?.selection.region ?? selection?.region;
  const round = grid.shape === 'round';
  const unit = gridTechnique(grid) === 'round-tapestry' || gridTechnique(grid) === 'round-relief' ? 'stitches' : 'squares';

  const hint = !region
    ? round
      ? `Drag over the part you want: out for more rounds, around for more ${unit}. Every round of a part has the same number of ${unit}.`
      : 'Drag over the part you want, or tap one square.'
    : round
      ? `${region.w} ${unit} × ${region.h} ${region.h === 1 ? 'round' : 'rounds'}. Drag it to move it. Rounds have different counts, so its edges can shift by half a stitch.`
      : `${region.w} × ${region.h} ${unit}. Drag it to move it${rowStep(grid) > 1 ? ' (up and down by two rows, so that it keeps its colours)' : ''}.`;

  const button = (icon: PartIconName, label: string, onClick: () => void, enabled: boolean, name = label) => (
    <button key={name} type="button" className="px-part-btn" aria-label={name} title={name} disabled={!enabled} onClick={onClick}>
      <PartIcon name={icon} />
      <span>{label}</span>
    </button>
  );

  return {
    onPoint,
    onEscape: () => {
      if (drag.current) { drag.current = null; refresh(); return true; }
      if (selection) actions.none();
      return !!selection;
    },
    preview: d?.kind === 'move' ? d.result?.grid : undefined,
    overlay: region && <PartOutline grid={grid} regions={[region]} params={params} trueAspect={trueAspect} />,
    panel: (
      <div className="px-part-panel" role="group" aria-label="Selected part">
        <p className="px-part-hint small muted" aria-live="polite">
          {copiedFrom === grid && 'Copied. '}{hint}
          {symmetryOn && ' Symmetry is for painting: it does not repeat what you do to a part.'}
        </p>
        <div className="px-part-btns">
          {button('copy', 'Copy', actions.copy, !!selection)}
          {button('cut', 'Cut', actions.cut, !!selection)}
          {button('paste', 'Paste', actions.paste, !!clipboard)}
          {button('duplicate', 'Duplicate', actions.duplicate, !!selection)}
          {button('flip-x', 'Flip ↔', () => actions.flip('x'), !!selection, 'Flip left and right')}
          {button('flip-y', 'Flip ↕', () => actions.flip('y'), !!selection, round ? 'Flip inside and outside' : 'Flip up and down')}
          {button('trash', 'Delete', actions.remove, !!selection)}
          {selection ? button('close', 'Unselect', actions.none, true) : button('all', 'All', actions.all, true, 'Select everything')}
        </div>
        <Toggle label="See through the background of the part" checked={seeThrough} onChange={(on) => {
          setSeeThrough(on);
          if (selection?.loose) {
            const { base, part } = selection.loose;
            apply(settled(placePart(base, part, selection.region.pos, { seeThrough: on }), selection));
          }
        }} />
      </div>
    ),
  };
}
