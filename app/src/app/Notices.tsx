// The strip at the top of the page for things that must not be missed: work that is not saved, a
// pattern changed in two tabs, damaged items, a new version. It stays until it is dealt with.
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { Button, Icon, IconButton, buttonClass, toast, type IconName } from '@/ui';
import { backupFile } from '@/store/backup';
import { downloadFile } from '@/store/io';
import { useLibrary } from '@/store/library';
import { retrySaving, useStatus, type Note } from '@/store/status';
import { patternHref } from './hooks';
import { exportPattern } from './patternActions';
import { reloadNow, useUpdate } from './update';

export async function downloadBackup() {
  try {
    const f = await backupFile();
    downloadFile(f);
    toast(`Downloaded ${f.name}`);
  } catch (e) {
    console.warn('[backup] failed', e);
    toast('The backup could not be made. Download your patterns one at a time in the Library instead.', { tone: 'error', ms: 8000 });
  }
}

export function Notice({ tone, icon, children, actions, onDismiss }: { tone: 'error' | 'info' | 'warning'; icon: IconName; children: ReactNode; actions?: ReactNode; onDismiss?: () => void }) {
  return (
    <div className={`notice notice--${tone}`} role={tone === 'error' ? 'alert' : 'status'}>
      <Icon name={icon} size={20} />
      <div className="notice__text">{children}</div>
      {actions && <div className="notice__actions">{actions}</div>}
      {onDismiss && <IconButton icon="close" label="Close this message" onClick={onDismiss} />}
    </div>
  );
}

function NotSaved() {
  const failed = useStatus((s) => s.failed);
  const [trying, setTrying] = useState(false);
  const keys = Object.keys(failed);
  const count = keys.length;
  const was = useRef(0);
  useEffect(() => {
    if (was.current && !count) toast('Saved now. Everything is stored on this device again.', { ms: 5000 });
    was.current = count;
  }, [count]);
  // the browser asks before the page is closed while something is not stored
  useEffect(() => {
    if (!count) return;
    const ask = (e: BeforeUnloadEvent) => { e.preventDefault(); };
    window.addEventListener('beforeunload', ask);
    return () => window.removeEventListener('beforeunload', ask);
  }, [count]);
  if (!count) return null;
  const only = count === 1 && keys[0].startsWith('pattern:') ? useLibrary.getState().records[keys[0].slice('pattern:'.length)] : undefined;
  const again = async () => { setTrying(true); await retrySaving(); setTrying(false); };
  return (
    <Notice
      tone="error"
      icon="alert"
      actions={<>
        {only
          ? <Button size="sm" icon="download" onClick={() => exportPattern(useLibrary.getState().records[only.id] ?? only, only.graph ? 'json' : 'cro')}>Download this pattern</Button>
          : <Button size="sm" icon="download" onClick={() => void downloadBackup()}>Download a backup</Button>}
        <Button size="sm" disabled={trying} onClick={() => void again()}>{trying ? 'Trying…' : 'Try again now'}</Button>
      </>}
    >
      <strong>{only ? `Your latest changes to “${only.title}” are not saved.` : 'Your latest changes are not saved.'}</strong>{' '}
      This device refused to store them; it may be out of space. Keep this page open: the app keeps trying.
    </Notice>
  );
}

function Unreadable() {
  const [trying, setTrying] = useState(false);
  if (!useStatus((s) => s.unreadable)) return null;
  return (
    <Notice tone="error" icon="alert" actions={<Button size="sm" disabled={trying} onClick={() => { setTrying(true); void retrySaving().then(() => setTrying(false)); }}>{trying ? 'Trying…' : 'Try again now'}</Button>}>
      <strong>Your saved work cannot be read just now.</strong> Nothing has been deleted. Try again, or close the app and open it once more.
    </Notice>
  );
}

function NoteNotice({ n }: { n: Note & { n: number } }) {
  const dismiss = () => useStatus.getState().dismiss(n.n);
  if (n.kind === 'two-versions') {
    return (
      <Notice tone="warning" icon="copy" onDismiss={dismiss} actions={<Link className={buttonClass('default', 'sm')} to={patternHref('editor', n.id)}>Open the other version</Link>}>
        <strong>This pattern was changed in two tabs. Both versions are kept.</strong>{' '}
        What you wrote here is now “{n.copyTitle}”. The other tab’s version is still “{n.title}”.
      </Notice>
    );
  }
  if (n.kind === 'deleted-elsewhere') {
    return <Notice tone="warning" icon="info" onDismiss={dismiss}><strong>“{n.title}” was deleted in another tab.</strong> You were changing it here, so your version is kept.</Notice>;
  }
  return (
    <Notice tone="warning" icon="alert" onDismiss={dismiss} actions={<Link className={buttonClass('default', 'sm')} to="/settings">Open Settings</Link>}>
      <strong>Something saved on this device is damaged and could not be read in full.</strong> Nothing was deleted: you can download it in Settings.
    </Notice>
  );
}

function NewVersion() {
  const { ready, later, busy } = useUpdate();
  if (!ready || later) return null;
  const go = async () => {
    if (!(await reloadNow())) toast('Your latest changes are not saved yet, so the page was not reloaded.', { tone: 'error', ms: 6000 });
  };
  return (
    <Notice tone="info" icon="sparkle" actions={<>
      <Button size="sm" variant="primary" disabled={busy} onClick={() => void go()}>{busy ? 'Saving…' : 'Reload'}</Button>
      <Button size="sm" onClick={() => useUpdate.setState({ later: true })}>Later</Button>
    </>}>
      <strong>New version ready.</strong> Your work is saved before the page reloads.
    </Notice>
  );
}

export function Notices() {
  const notes = useStatus((s) => s.notes);
  const ref = useRef<HTMLDivElement>(null);
  // pages that fill the screen (the counter) make room for the strip
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const o = new ResizeObserver(() => document.documentElement.style.setProperty('--notices-h', `${Math.round(el.offsetHeight)}px`));
    o.observe(el);
    return () => o.disconnect();
  }, []);
  return (
    <div className="notices" ref={ref}>
      <NotSaved />
      <Unreadable />
      {notes.map((n) => <NoteNotice key={n.n} n={n} />)}
      <NewVersion />
    </div>
  );
}
