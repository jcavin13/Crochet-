// Undo and redo for a page whose whole design is one value: every change is a step back, and changes that follow one another
// quickly (a slider being dragged, a word being typed) are one. Ctrl or Cmd + Z, and + Shift + Z or + Y, do the same as the buttons.
import { useCallback, useEffect, useRef, useState } from 'react';

/** Changes closer together than this are undone together. */
export const TOGETHER_MS = 500;
const MOST = 60;

export interface Steps<S> { past: S[]; future: S[] }
/** One more step: the state that is being left goes into the past, unless it belongs to the change before it. */
export const stepped = <S>(h: Steps<S>, left: S, together: boolean): Steps<S> => ({ past: together && h.past.length ? h.past : [...h.past, left].slice(-MOST), future: [] });
export const stepBack = <S>(h: Steps<S>, now: S): { h: Steps<S>; to: S } | null => (h.past.length ? { h: { past: h.past.slice(0, -1), future: [now, ...h.future] }, to: h.past[h.past.length - 1] } : null);
export const stepOn = <S>(h: Steps<S>, now: S): { h: Steps<S>; to: S } | null => (h.future.length ? { h: { past: [...h.past, now], future: h.future.slice(1) }, to: h.future[0] } : null);

/**
 * `set` in the place of `setState`; `quiet(a, b)` names changes that are not steps (a list that is opened).
 * Whatever else changes the state (another tab, a link) is simply the state from then on.
 */
export function useUndo<S>(state: S, setState: (s: S) => void, quiet: (a: S, b: S) => boolean = () => false): { /** `alone`: a step of its own however quickly it follows the last one ("Surprise me" pressed twice) */ set: (next: S, alone?: boolean) => void; undo?: () => void; redo?: () => void } {
  const [h, setH] = useState<Steps<S>>({ past: [], future: [] });
  const now = useRef(state), steps = useRef(h), at = useRef(-Infinity), keep = useRef({ setState, quiet });
  now.current = state; steps.current = h; keep.current = { setState, quiet };
  const go = useCallback((s: S, to: Steps<S>) => { steps.current = to; now.current = s; setH(to); keep.current.setState(s); }, []);
  const set = useCallback((next: S, alone?: boolean) => {
    const from = now.current;
    if (keep.current.quiet(from, next) || JSON.stringify(from) === JSON.stringify(next)) { now.current = next; keep.current.setState(next); return; }
    const t = Date.now(), together = !alone && t - at.current < TOGETHER_MS; at.current = alone ? -Infinity : t;
    go(next, stepped(steps.current, from, together));
  }, [go]);
  const undo = useCallback(() => { const r = stepBack(steps.current, now.current); at.current = -Infinity; if (r) go(r.to, r.h); }, [go]);
  const redo = useCallback(() => { const r = stepOn(steps.current, now.current); at.current = -Infinity; if (r) go(r.to, r.h); }, [go]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null, k = e.key.toLowerCase();
      if (!(e.ctrlKey || e.metaKey) || e.altKey || (k !== 'z' && k !== 'y')) return;
      // a text field undoes its own typing
      if (t?.closest?.('textarea, select, [contenteditable="true"], input:not([type=range]):not([type=color]):not([type=checkbox])')) return;
      e.preventDefault(); if (k === 'y' || e.shiftKey) redo(); else undo();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [undo, redo]);
  return { set, undo: h.past.length ? undo : undefined, redo: h.future.length ? redo : undefined };
}

/** Opening or closing the list of premade designs (a `mode` of its own on some pages) is no change to the design. */
export const listOnly = <S extends { mode: string }>(a: S, b: S): boolean =>
  a.mode !== b.mode && (a.mode === 'presets' || b.mode === 'presets') && JSON.stringify({ ...a, mode: '' }) === JSON.stringify({ ...b, mode: '' });
