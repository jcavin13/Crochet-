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
 *
 * Why this wraps history.pushState / replaceState instead of using the router (audit 3.2 point 6):
 * the app uses React Router's HashRouter, which has no hook that sees a navigation before it is
 * pushed (useBlocker needs a data router, and even a blocker can only cancel a push, not turn it
 * into a replace). Putting overlays in the URL instead would change every page's address. So the
 * wrapper stays, but it is no longer global and permanent: it is installed only while an overlay
 * is open or its entry is still on top, and the browser's own methods are restored as soon as
 * neither is true. The wrappers look the router's calls up at call time, so installing and
 * removing them is safe at any moment.
 */
import { useId, useLayoutEffect, useRef } from 'react';

type State = { overlays?: string[]; [k: string]: unknown } | null;

const open = new Map<string, { current: () => void }>();
let original: { push: History['pushState']; replace: History['replaceState'] } | null = null;
let listening = false;

const marks = (s: unknown): string[] => (s && typeof s === 'object' && Array.isArray((s as State)!.overlays) ? (s as { overlays: string[] }).overlays : []);

function onPop(e: PopStateEvent) {
  const now = marks(e.state);
  for (const [id, close] of [...open]) if (!now.includes(id)) close.current();
  maybeUninstall();
}

function install() {
  if (typeof window === 'undefined') return;
  const h = window.history;
  if (!listening) {
    listening = true;
    // a reload with an overlay entry on top: nothing is open any more
    if (marks(h.state).length) { const { overlays: _drop, ...rest } = h.state as Record<string, unknown>; h.replaceState(rest, ''); }
    window.addEventListener('popstate', onPop);
  }
  if (original) return;
  const push = h.pushState;
  const replace = h.replaceState;
  original = { push, replace };
  h.pushState = function (data: unknown, unused: string, url?: string | URL | null) {
    // a navigation (no overlay marks of its own) from an overlay entry takes that entry's place
    if (marks(h.state).length && !marks(data).length) return replace.call(h, data, unused, url);
    return push.call(h, data, unused, url);
  };
  h.replaceState = function (data: unknown, unused: string, url?: string | URL | null) {
    const cur = marks(h.state);
    if (cur.length && !marks(data).length && data && typeof data === 'object') data = { ...(data as object), overlays: cur };
    return replace.call(h, data, unused, url);
  };
}

/** Put the browser's own pushState / replaceState back once no overlay needs them. */
function maybeUninstall() {
  if (!original || open.size || marks(window.history.state).length) return;
  window.history.pushState = original.push;
  window.history.replaceState = original.replace;
  original = null;
}

/** Test hook: whether the history wrapper is currently installed. */
export const historyWrapperInstalled = () => original !== null;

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
        if (m[m.length - 1] === id) window.history.back(); // popstate → maybeUninstall
        else maybeUninstall();
      });
    };
  }, [isOpen, id]);
}
