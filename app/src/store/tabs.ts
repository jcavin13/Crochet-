// Several tabs of the app share one storage. Each tab says which saved item it has just written;
// the others read that item again. Coming back to a tab reads everything again as well, for
// browsers that put background tabs to sleep and for tabs that say nothing.
import { useLibrary } from './library';
import { refreshPersistent, writeStateJournal } from './persistentState';
import { retrySaving } from './status';
import { openChannel } from './channel';
import { syncSettings } from './settings';

/** Start listening to the other tabs. Returns a function that stops it. Called once, by App. */
export function startSync(): () => void {
  const stopSettings = syncSettings();
  const closeChannel = openChannel((m) => {
    if (m.store === 'patterns') void useLibrary.getState().refresh(m.key);
    else void refreshPersistent(m.key);
  });
  const close = () => { closeChannel(); stopSettings(); };
  if (typeof window === 'undefined') return close;

  const reread = () => { void useLibrary.getState().refresh(); void refreshPersistent(); retrySaving(); };
  const onVisibility = () => {
    if (document.visibilityState === 'hidden') void useLibrary.getState().flush();
    else reread();
  };
  // Leaving the page does not wait for the database, so what is still unsaved is also put, at
  // once, in a small emergency copy (journal.ts) that the next page picks up.
  const onLeave = () => {
    useLibrary.getState().writeJournal();
    writeStateJournal();
    void useLibrary.getState().flush();
  };
  window.addEventListener('focus', reread);
  window.addEventListener('pageshow', reread);
  window.addEventListener('online', reread);
  window.addEventListener('pagehide', onLeave);
  document.addEventListener('visibilitychange', onVisibility);
  return () => {
    close();
    window.removeEventListener('focus', reread);
    window.removeEventListener('pageshow', reread);
    window.removeEventListener('online', reread);
    window.removeEventListener('pagehide', onLeave);
    document.removeEventListener('visibilitychange', onVisibility);
  };
}
