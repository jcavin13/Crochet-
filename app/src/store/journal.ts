// The emergency copy. IndexedDB cannot be waited for while a page is being closed or reloaded, so
// changes that are still unsaved at that moment are written to localStorage (which is immediate)
// and picked up by the next page. An entry is removed as soon as the real write has succeeded.
const PREFIX = 'crochet-tools:unsaved:';

/** `base`: fingerprint (sum.ts) of the stored value the change was made to; absent for a new item. */
export type JournalEntry = { value: unknown; base?: string };

const storage = (): Storage | undefined => { try { return globalThis.localStorage; } catch { return undefined; } };

export function putJournal(key: string, entry: JournalEntry): boolean {
  try {
    const s = storage();
    if (!s) return false;
    s.setItem(PREFIX + key, JSON.stringify(entry));
    return true;
  } catch { return false; } // full, or storage blocked
}

export function getJournal(key: string): JournalEntry | undefined {
  try {
    const raw = storage()?.getItem(PREFIX + key);
    const e: unknown = raw ? JSON.parse(raw) : undefined;
    return e && typeof e === 'object' && 'value' in e ? (e as JournalEntry) : undefined;
  } catch { return undefined; }
}

export function dropJournal(key: string) {
  try { storage()?.removeItem(PREFIX + key); } catch { /* storage blocked */ }
}

/** Keys with an entry that start with `prefix`. */
export function journalKeys(prefix: string): string[] {
  try {
    const s = storage();
    if (!s) return [];
    const out: string[] = [];
    for (let i = 0; i < s.length; i++) {
      const k = s.key(i);
      if (k?.startsWith(PREFIX + prefix)) out.push(k.slice(PREFIX.length));
    }
    return out;
  } catch { return []; }
}
