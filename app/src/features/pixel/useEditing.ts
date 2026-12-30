/**
 * Every change of the picture, wherever it is made (the painting room, the settings, a design, the Flat / Round switch): painted
 * strokes, one step each for Undo, and Undo and Redo themselves. The history belongs to the page, not to the painting room, so it
 * goes on across its door.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import type { ParamSet } from '@/core/params';
import type { PixelGrid } from '@/core/pixel';
import { asMosaic, changedNote, settle } from './mosaicEdit';
import { samePicture } from './shapeSwitch';
import {
  brushValue, clampRoundSymOrder, createHistory, floodFillRect, floodFillRound, markEdited, paintRectStroke, paintRoundStroke, pushGroupedHistory, pushHistory,
  redoHistory, undoHistory, type HistoryStack, type PixelEditorState,
} from './state';
import { useMosaic, type MosaicBrush } from './useMosaic';

const mosaicBrush = (s: PixelEditorState): MosaicBrush => {
  const v = brushValue(s);
  return { key: v.kind === 'color' ? v.key : '', erase: s.tool === 'erase', sym: s.rectSymmetry };
};

/** What goes with a picture that something else took the place of: the yarn it was planned for, and the pictures kept beside it. */
type WentWith = Partial<Pick<PixelEditorState, 'paramsId' | 'sourceKind' | 'seed' | 'shapePair' | 'earlierPictures'>>;

/** The state after Undo or Redo has brought `grid` back. */
export function broughtBack(s: PixelEditorState, grid: PixelGrid, went: WentWith | undefined): PixelEditorState {
  const { seed, ...rest } = went ?? {};
  // (the number of the variation goes on counting, so an older variation is no longer the one the note names)
  if (rest.sourceKind === 'seed' && seed !== s.seed) rest.sourceKind = 'custom';
  return { ...s, ...rest, grid };
}

export type Commit = (nextGrid: PixelGrid, extraPatch?: Partial<PixelEditorState>, opts?: { keepExample?: boolean; groupKey?: string; changed?: number; note?: string }) => void;

export function useEditing({ state, setState, params }: { state: PixelEditorState; setState: (next: PixelEditorState) => void; params: ParamSet }) {
  const now = useRef(state); now.current = state;
  const [hist, setHist] = useState<HistoryStack<PixelGrid>>(() => createHistory(state.grid)), steps = useRef(hist);
  const step = useCallback((h: HistoryStack<PixelGrid>) => { steps.current = h; setHist(h); }, []);
  const put = useCallback((s: PixelEditorState) => { now.current = s; setState(s); }, [setState]);
  const went = useRef(new WeakMap<PixelGrid, WentWith>());
  const before = useRef<PixelGrid | null>(null), kindBefore = useRef(state.sourceKind);
  /** The picture as it was before the stroke that is being painted (mosaic, whose pictures can be large). */
  const [strokeFrom, setStrokeFrom] = useState<PixelGrid | null>(null);

  const mosaic = useMosaic({ grid: state.grid, params, trueAspect: state.trueAspect }), hand = useRef(mosaic); hand.current = mosaic;

  const patch = useCallback((p: Partial<PixelEditorState>) => put({ ...now.current, ...p }), [put]);

  const commit = useCallback<Commit>((nextGrid, extraPatch, opts) => {
    const s = now.current;
    if (nextGrid === s.grid && !extraPatch) return;
    // mosaic: whatever changed the picture, it ends as one that can be crocheted
    const near = settle(nextGrid);
    let grid = near.grid;
    if (near.changed && samePicture(grid, s.grid)) grid = s.grid;
    hand.current.say(grid, opts?.note ?? changedNote(near.changed + (opts?.changed ?? 0)));
    let sourceKind = extraPatch?.sourceKind ?? s.sourceKind;
    if (!opts?.keepExample && extraPatch?.sourceKind === undefined && s.sourceKind !== 'custom') {
      // Edits keep the title; only the source changes (an edited example is the user's own design)
      ({ grid, sourceKind } = markEdited(grid, s.sourceKind));
    }
    if (grid !== s.grid) step(opts?.groupKey ? pushGroupedHistory(steps.current, grid, opts.groupKey) : pushHistory(steps.current, grid));
    const wanted = extraPatch?.roundSymOrder ?? s.roundSymOrder;
    put({ ...s, ...extraPatch, grid, sourceKind, roundSymOrder: grid.shape === 'round' ? clampRoundSymOrder(grid, wanted) : wanted });
  }, [put, step]);

  /** Something else in the place of the picture (a design, a variation, a saved one, another yarn). Undo brings back the picture with all that went with it. */
  const replace = useCallback((next: PixelEditorState) => {
    const s = now.current, grid = next.grid === s.grid ? { ...next.grid } : next.grid;
    went.current.set(s.grid, { paramsId: s.paramsId, sourceKind: s.sourceKind, seed: s.seed, shapePair: s.shapePair, earlierPictures: s.earlierPictures });
    went.current.set(grid, { paramsId: next.paramsId, sourceKind: next.sourceKind, seed: next.seed });
    step(pushHistory({ ...steps.current, present: s.grid }, grid));
    put({ ...next, grid });
  }, [put, step]);

  const go = useCallback((h: HistoryStack<PixelGrid>) => {
    if (h === steps.current || before.current) return; // nothing to undo, or in the middle of a stroke
    step(h);
    put(broughtBack(now.current, h.present, went.current.get(h.present)));
  }, [put, step]);
  const undo = useCallback(() => go(undoHistory(steps.current)), [go]);
  const redo = useCallback(() => go(redoHistory(steps.current)), [go]);

  // Ctrl/Cmd+Z (Undo) and Ctrl/Cmd+Shift+Z / Ctrl+Y (Redo), on the page and in the painting room
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
      if (!(e.ctrlKey || e.metaKey) || (k !== 'z' && k !== 'y')) return;
      // a text field undoes its own typing
      if ((e.target as HTMLElement | null)?.closest?.('textarea, select, [contenteditable="true"], input:not([type=range]):not([type=color]):not([type=checkbox])')) return;
      e.preventDefault();
      if (k === 'y' || e.shiftKey) redo(); else undo();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [undo, redo]);

  /** Squares under the brush (paint, erase) or tapped (fill), as they come in. */
  const paint = useCallback((cells: [number, number][], isStart: boolean) => {
    if (!cells.length) return;
    const s = now.current;
    if (s.tool === 'pan' || s.tool === 'select' || s.tool === 'stamp') return;
    const val = brushValue(s);
    if (s.tool === 'fill') {
      if (!isStart) return;
      const [a, b] = cells[0];
      commit(s.grid.shape === 'rect' ? floodFillRect(s.grid, a, b, val, s.rectSymmetry) : floodFillRound(s.grid, a, b, val, s.roundSymmetry, clampRoundSymOrder(s.grid, s.roundSymOrder)));
      return;
    }
    // (a stroke that begins outside the picture begins with the first square it comes to)
    const first = isStart || !before.current;
    if (first) { before.current = s.grid; kindBefore.current = s.sourceKind; }
    const m = asMosaic(s.grid);
    if (m && first) setStrokeFrom(m);
    const painted = m
      ? hand.current.paint(m, cells, first, mosaicBrush(s))
      : s.grid.shape === 'rect'
        ? paintRectStroke(s.grid, cells, val, s.rectSymmetry)
        : paintRoundStroke(s.grid, cells, val, s.roundSymmetry, clampRoundSymOrder(s.grid, s.roundSymOrder));
    // the next squares of a fast stroke can come before the page is drawn again: they go on from here
    if (painted !== s.grid) put({ ...s, ...markEdited(painted, s.sourceKind) });
  }, [commit, put]);

  /** The brush is lifted, or the room is left: the stroke is one step for Undo. */
  const endStroke = useCallback(() => {
    const was = before.current;
    before.current = null;
    setStrokeFrom(null);
    if (!was) return;
    const m = asMosaic(now.current.grid);
    if (m) {
      const after = hand.current.end(m, mosaicBrush(now.current));
      if (after !== m) put({ ...now.current, grid: after, sourceKind: 'custom' });
    }
    if (now.current.grid !== was) step(pushHistory({ ...steps.current, present: was }, now.current.grid));
  }, [put, step]);

  /** A second finger came down: what the first one painted meanwhile goes away again. */
  const cancelStroke = useCallback(() => {
    const was = before.current;
    before.current = null;
    setStrokeFrom(null);
    hand.current.cancel();
    if (was && now.current.grid !== was) put({ ...now.current, grid: was, sourceKind: kindBefore.current });
  }, [put]);

  return { now, patch, commit, replace, undo, redo, /** whether there is anything to undo, or to do again */ can: { undo: hist.past.length > 0, redo: hist.future.length > 0 }, paint, endStroke, cancelStroke, strokeFrom, mosaic };
}
