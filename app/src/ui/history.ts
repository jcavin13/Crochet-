/**
 * Back closes overlays (issue M6): full-screen sheets, bottom sheets and dialogs push a history
 * entry while they are open, so the phone's back button (or gesture) closes the overlay instead of
 * leaving the page. The entry has the same URL as the page (hash routes and deep links are
 * untouched); only `history.state.overlays` — a stack of overlay ids — marks it.
 *
 *  - open            → pushState({ ...state, overlays: [...overlays, id] })
 *  - back pressed    → popstate; every open overlay whose id is no longer in the state is closed
 *  - closed in the UI→ if its entry is on top, history.back() removes it again
 *  - the router navigates while an overlay entry is on top (a link inside a sheet) → that push
 *    replaces the overlay entry, so no dead "same page" entry is left behind; a router replace
 *    keeps the overlay marks
 *  - a reload never leaves stale marks behind
 */
import { useId, useLayoutEffect, useRef } from 'react';

type State = { overlays?: string[]; [k: string]: unknown } | null;

const open = new Map<string, { current: () => void }>();
let installed = false;

const marks = (s: unknown): string[] => (s && typeof s === 'object' && Array.isArray((s as State)!.overlays) ? (s as { overlays: string[] }).overlays : []);

function install() {
  if (installed || typeof window === 'undefined') return;
  installed = true;
  const h = window.history;
  const push = h.pushState.bind(h);
  const replace = h.replaceState.bind(h);
  // a reload with an overlay entry on top: nothing is open any more
  if (marks(h.state).length) { const { overlays: _drop, ...rest } = h.state as Record<string, unknown>; replace(rest, ''); }
  h.pushState = function (data: unknown, unused: string, url?: string | URL | null) {
    // a navigation (no overlay marks of its own) from an overlay entry takes that entry's place
    if (marks(h.state).length && !marks(data).length) return replace(data, unused, url);
    return push(data, unused, url);
  };
  h.replaceState = function (data: unknown, unused: string, url?: string | URL | null) {
    const cur = marks(h.state);
    if (cur.length && !marks(data).length && data && typeof data === 'object') data = { ...(data as object), overlays: cur };
    return replace(data, unused, url);
  };
  window.addEventListener('popstate', (e) => {
    const now = marks(e.state);
    for (const [id, close] of [...open]) if (!now.includes(id)) close.current();
  });
}

/**
 * While `isOpen`, the overlay owns a history entry; back (button, gesture, `history.back()`) calls
 * `onClose`. Closing it any other way removes the entry again.
 */
export function useBackToClose(isOpen: boolean, onClose: () => void) {
  const id = `ov${useId()}`;
  const close = useRef(onClose);
  close.current = onClose;
  // a layout effect: the entry is pushed before anything scrolls the page for the overlay, so the
  // browser keeps the page's own scroll position with the entry underneath
  useLayoutEffect(() => {
    if (!isOpen || typeof window === 'undefined') return;
    install();
    open.set(id, close);
    const h = window.history;
    if (!marks(h.state).includes(id)) h.pushState({ ...(h.state ?? {}), overlays: [...marks(h.state), id] }, '');
    return () => {
      open.delete(id);
      // after a StrictMode re-run the overlay is open again: keep its entry
      queueMicrotask(() => {
        if (open.has(id)) return;
        const m = marks(window.history.state);
        if (m[m.length - 1] === id) window.history.back();
      });
    };
  }, [isOpen, id]);
}
