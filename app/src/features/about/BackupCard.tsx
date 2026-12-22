// "Back up everything" and "Restore a backup" (Settings). Restoring adds, it never replaces or
// deletes (store/backup.ts); the result is said in words and stays on the page.
import { useEffect, useState } from 'react';
import { Button } from '@/ui';
import { downloadBackup } from '@/app/Notices';
import { parseBackup, restoreBackup, type Restored } from '@/store/backup';
import { pickFiles } from '@/store/io';
import { isKept } from '@/store/keep';

const n = (count: number, one: string, many = `${one}s`) => `${count} ${count === 1 ? one : many}`;

/** What a restore did, in words. */
export function restoredWords(r: Restored): string[] {
  const out: string[] = [];
  if (!r.stored) out.push('This device refused to store some of it; it may be out of space. Keep the file, free some space and restore it again.');
  if (r.added) out.push(`${n(r.added, 'pattern')} added.`);
  if (r.copies) out.push(`${n(r.copies, 'pattern')} ${r.copies === 1 ? 'is' : 'are'} different on this device: yours ${r.copies === 1 ? 'stays' : 'stay'}, and the backup’s ${r.copies === 1 ? 'version is' : 'versions are'} beside ${r.copies === 1 ? 'it' : 'them'} with “(from backup)” in the name.`);
  if (r.same) out.push(`${n(r.same, 'pattern')} ${r.same === 1 ? 'was' : 'were'} already here.`);
  if (r.others.length) out.push(`Also brought back: ${r.others.join(', ')}.`);
  if (!out.length) out.push('Everything in the backup was already here.');
  if (r.unreadable) out.push(`${n(r.unreadable, 'item')} in the file could not be read and ${r.unreadable === 1 ? 'was' : 'were'} left out.`);
  return out;
}

export function BackupCard() {
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{ ok: boolean; lines: string[] } | null>(null);
  const [kept, setKept] = useState<boolean>();
  useEffect(() => { void isKept().then(setKept); }, []);
  const restore = async () => {
    const [f] = await pickFiles('.json,application/json', false);
    if (!f) return;
    setBusy(true);
    try {
      const r = await restoreBackup(parseBackup(f.name, f.content));
      setResult({ ok: r.stored, lines: restoredWords(r) });
    } catch (e) {
      setResult({ ok: false, lines: [(e as Error).message] });
    }
    setBusy(false);
  };
  return (
    <div className="about-backup">
      <div className="about-backup__row">
        <Button variant="primary" icon="download" onClick={() => void downloadBackup()}>Back up everything</Button>
        <Button icon="upload" disabled={busy} onClick={() => void restore()}>{busy ? 'Restoring…' : 'Restore a backup'}</Button>
      </div>
      <p className="muted small">
        The backup is one file with your patterns, motifs, yarns, counters and settings. Restoring adds what is in the file to
        what is here. It never deletes or replaces anything.
      </p>
      <div role="status">
        {result && (
          <div className={`about-backup__result${result.ok ? '' : ' is-error'}`}>
            <strong>{result.ok ? 'Backup restored' : 'Not restored in full'}</strong>
            <ul>{result.lines.map((l) => <li key={l}>{l}</li>)}</ul>
          </div>
        )}
      </div>
      {kept !== undefined && (
        <p className="muted small">
          {kept ? 'This browser has agreed not to clear your work when the device runs short of space.'
            : 'This browser may clear saved work if the device runs short of space, so make a backup now and then.'}
        </p>
      )}
    </div>
  );
}
