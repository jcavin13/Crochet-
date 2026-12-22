// Saved things that cannot be read (issue C13): listed plainly, each with a way to download what is
// there and to delete it. The app never deletes one by itself.
import { useCallback, useEffect, useState } from 'react';
import { Button, ConfirmDialog, Icon, toast } from '@/ui';
import { downloadFile, slugify } from '@/store/io';
import { useLibrary } from '@/store/library';
import { listAside, removeAside } from '@/store/persistentState';
import { damagedTitle } from '@/store/records';
import { itemName } from '@/store/shared';
import { useStatus } from '@/store/status';

type Item = { id: string; name: string; what: string; raw: unknown; remove: () => Promise<boolean> };

export function damagedFile(item: Pick<Item, 'id' | 'name' | 'raw'>) {
  return { name: `damaged-${slugify(item.name)}.json`, mime: 'application/json', content: JSON.stringify({ key: item.id, value: item.raw ?? null }, null, 1) + '\n' };
}

/** `everything`: also the damaged yarns, motifs and counters, not only patterns. */
export function DamagedItems({ everything }: { everything?: boolean }) {
  const patterns = useLibrary((s) => s.damaged);
  const notes = useStatus((s) => s.notes);
  const [aside, setAside] = useState<Item[]>([]);
  const [toDelete, setToDelete] = useState<Item | null>(null);
  const read = useCallback(() => {
    if (!everything) return;
    listAside().then((l) => setAside(l.map((a) => ({ id: a.id, name: itemName(a.key), what: 'Could not be read in full', raw: a.raw, remove: () => removeAside(a.id) }))), () => {});
  }, [everything]);
  useEffect(read, [read, notes]);

  const items: Item[] = [
    ...Object.entries(patterns).map(([key, raw]) => ({ id: key, name: damagedTitle(raw), what: 'Pattern that cannot be opened', raw, remove: () => useLibrary.getState().removeDamaged(key) })),
    ...aside,
  ];
  if (!items.length) return null;
  const del = async (i: Item) => {
    if (await i.remove()) { toast('Deleted'); read(); } else toast('It could not be deleted. Try again.', { tone: 'error' });
  };
  return (
    <section className="damaged" aria-labelledby="damaged-title">
      <h2 id="damaged-title" className="damaged__title"><Icon name="alert" size={20} />Damaged ({items.length})</h2>
      <p className="muted small">
        {items.length === 1 ? 'This was' : 'These were'} saved on this device but cannot be read any more. Nothing is deleted unless you delete it. A download keeps what is there.
      </p>
      <ul className="damaged__list">
        {items.map((i) => (
          <li key={i.id} className="damaged__item">
            <span className="damaged__text"><strong>{i.name}</strong><span className="muted small">{i.what}</span></span>
            <span className="damaged__actions">
              <Button icon="download" aria-label={`Download ${i.name}`} onClick={() => { const f = damagedFile(i); downloadFile(f); toast(`Downloaded ${f.name}`); }}>Download</Button>
              <Button icon="trash" aria-label={`Delete ${i.name}`} onClick={() => setToDelete(i)}>Delete…</Button>
            </span>
          </li>
        ))}
      </ul>
      <ConfirmDialog
        open={!!toDelete} onClose={() => setToDelete(null)} title="Delete this damaged item?"
        body={<>“{toDelete?.name}” is removed from this device for good. Download it first if you want to keep what is there.</>}
        confirmLabel="Delete" danger onConfirm={() => { if (toDelete) void del(toDelete); }}
      />
    </section>
  );
}
