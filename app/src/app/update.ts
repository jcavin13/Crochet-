// "New version ready" (issue C2). A new version is downloaded in the background and then waits: the
// page never reloads by itself. The person is told, and reloads when it suits them; everything
// unsaved is written first. Kept apart from the service worker calls (pwa.ts) so it can be tested.
import { create } from 'zustand';
import { useLibrary } from '@/store/library';
import { flushPersistent } from '@/store/persistentState';

type UpdateState = {
  /** a new version is on the device, waiting for a reload */
  ready: boolean;
  /** "Later" was chosen: say no more on this visit */
  later: boolean;
  /** it has already taken over (a reload in another tab); this page still runs the old one */
  takenOver: boolean;
  /** saving and reloading */
  busy: boolean;
};
export const useUpdate = create<UpdateState>(() => ({ ready: false, later: false, takenOver: false, busy: false }));

export const updateReady = () => { if (!useUpdate.getState().ready) useUpdate.setState({ ready: true, later: false }); };

let switchOver: (() => void) | undefined;
/** How to put the waiting version in charge; it takes over a moment later (pwa.ts). */
export const setSwitchOver = (fn: () => void) => { switchOver = fn; };
let reload = () => window.location.reload();
/** Replace the reload (tests). */
export const setReload = (fn: () => void) => { reload = fn; };

/** Everything typed or counted is stored. */
export async function saveEverything(): Promise<boolean> {
  const done = await Promise.all([useLibrary.getState().flush(), flushPersistent()]);
  return done.every(Boolean);
}

/** The waiting version has taken over: reload if this tab asked for it, else say that it is there. */
export function versionChanged() {
  if (useUpdate.getState().busy) { reload(); return; }
  useUpdate.setState({ takenOver: true });
  updateReady();
}

/**
 * Save everything, then reload into the new version. False (and no reload) when something could not
 * be saved. `fallbackMs`: reload anyway when the new version has not taken over by then.
 */
export async function reloadNow(fallbackMs = 4000): Promise<boolean> {
  useUpdate.setState({ busy: true });
  if (!(await saveEverything())) { useUpdate.setState({ busy: false }); return false; }
  const { ready, takenOver } = useUpdate.getState();
  if (switchOver && ready && !takenOver) { switchOver(); setTimeout(() => reload(), fallbackMs); } else reload();
  return true;
}

/** A page's code that is not on the device any more: the version it belongs to has been replaced. */
export const isMissingCode = (e: Error): boolean => /dynamically imported module|importing a module script failed|unable to preload css|loading chunk/i.test(e.message);
