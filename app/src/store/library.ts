// The user's pattern library: zustand store over the `patterns` KV (IndexedDB).
// Built-in patterns (fixtures, corpus) are not stored; see src/app/builtins.ts.
//
// Several tabs may have the app open. Every write therefore looks, in the same database step, at
// what is stored now: if that is no longer the version this tab last saw, another tab has changed
// the pattern, and this tab's version is stored beside it as a copy instead of over it. A tab with
// nothing unsaved picks up the other tab's version (refresh, called from tabs.ts).
import { create } from 'zustand';
import { announce } from './channel';
import { dropJournal, getJournal, journalKeys, putJournal } from './journal';
import { askToKeep } from './keep';
import { kv } from './kv';
import { KEY, readRecord, recordSum } from './records';
import { markFailed, markSaved, markUnreadable, note, onRetry, useStatus } from './status';
import { extractTitle, readHeaders, setTitleInText } from './text';
import type { PastedFrom, PatternOrigin, PatternRecord, SavedDesign } from './types';
import type { Pattern } from '@/app/coreApi';

/** Written this long after the last change… */
const WRITE_DELAY_MS = 400;
/** …but never later than this after the first unsaved one, however fast someone keeps typing. */
export const MAX_UNSAVED_MS = 2000;

export function newId(): string {
  const r = typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID().slice(0, 8) : Math.random().toString(36).slice(2, 10);
  return `p-${Date.now().toString(36)}-${r}`;
}

/** The same pattern under another name: in the record and, when the text has one, in its `title:` line. */
export function retitled(rec: PatternRecord, title: string): Pick<PatternRecord, 'title' | 'text'> {
  return { title, text: readHeaders(rec.text).title ? setTitleInText(rec.text, title) : rec.text };
}

export const secondVersionTitle = (title: string) => `${title} (changed in a second tab)`;

type LibraryState = {
  hydrated: boolean;
  records: Record<string, PatternRecord>;
  /** stored patterns that cannot be read, by storage key, exactly as they are stored */
  damaged: Record<string, unknown>;
  /** ids with changes that are not stored yet */
  saving: Record<string, true>;
  /** ids whose last write was refused by the browser (they stay in `saving` and are tried again) */
  failed: Record<string, true>;
  /** the last pattern of this tab that became a copy because another tab had changed it too */
  moved: { from: string; to: string; n: number } | null;
  hydrate: () => Promise<void>;
  /** Read again what other tabs wrote (one pattern, or all); unsaved patterns are left alone. */
  refresh: (key?: string) => Promise<void>;
  create: (init: { text: string; title?: string; origin?: PatternOrigin; graph?: Pattern; design?: SavedDesign; pasted?: PastedFrom }) => PatternRecord;
  /** Store a complete record under its own id (restoring a backup). Resolves true once stored. */
  add: (rec: PatternRecord) => Promise<boolean>;
  /** Update text; re-derives the title from the `title:` header. Persists debounced. */
  setText: (id: string, text: string) => void;
  rename: (id: string, title: string) => void;
  /**
   * Rename with the text's `title:` line already rewritten (app/renamePattern.ts, which checks the
   * stitches are unchanged). Unlike setText, an imported stitches-only graph is kept: only its name changed.
   */
  retitle: (id: string, title: string, text: string) => void;
  /** Copy any record (incl. a read-only built-in) into the user's library. */
  duplicate: (src: PatternRecord, titleSuffix?: string) => PatternRecord;
  /** Resolves false (and the pattern stays) when the browser refused to delete it. */
  remove: (id: string) => Promise<boolean>;
  /** Delete a damaged record, by storage key. */
  removeDamaged: (key: string) => Promise<boolean>;
  /** Write all pending changes now. Resolves true when everything is stored. */
  flush: () => Promise<boolean>;
  /** Resolves true once this pattern, as it is now, is stored; false when the write was refused. */
  whenSaved: (id: string) => Promise<boolean>;
  /** Emergency copy of what is still unsaved (the page is being left). */
  writeJournal: () => void;
};

const timers = new Map<string, ReturnType<typeof setTimeout>>();
/** patterns with changes that are not stored yet, and since when */
const dirty = new Map<string, number>();
/** fingerprint of the stored version this tab last saw; none for a pattern never stored */
const base = new Map<string, string>();
/** counts every change to a pattern here, so that a slow read never puts back an older version */
const version = new Map<string, number>();
const bump = (id: string) => version.set(id, (version.get(id) ?? 0) + 1);
/** a copy made of an unsaved version: the emergency copy it replaces once it is stored */
const replaces = new Map<string, string>();

/** One storage job at a time per pattern. The first runs at once. */
const chains = new Map<string, Promise<unknown>>();
function inOrder<T>(id: string, job: () => Promise<T>): Promise<T> {
  const before = chains.get(id);
  const p = before ? before.then(job, job) : job();
  chains.set(id, p);
  const done = () => { if (chains.get(id) === p) chains.delete(id); };
  p.then(done, done);
  return p;
}

let moves = 0;

export const useLibrary = create<LibraryState>((set, get) => {
  const without = <T,>(m: Record<string, T>, id: string): Record<string, T> => { if (!(id in m)) return m; const { [id]: _, ...rest } = m; return rest; };

  /** Store the pattern as it is now. False when the browser refused. */
  const commit = async (id: string): Promise<boolean> => {
    const rec = get().records[id];
    if (!rec || !dirty.has(id)) return true;
    const known = base.get(id), mine = recordSum(rec);
    let found: 'as expected' | 'deleted' | 'changed' = 'as expected';
    let theirs: unknown;
    try {
      await kv.patterns.update<unknown>(KEY(id), (stored) => {
        found = 'as expected';
        if (stored === undefined) { if (known !== undefined) found = 'deleted'; return rec; }
        const s = recordSum(stored);
        if (s === known || s === mine) return rec;
        found = 'changed';
        theirs = stored;
        return undefined;
      });
    } catch (e) {
      if (get().records[id]) {
        if (!get().failed[id]) set({ failed: { ...get().failed, [id]: true } });
        markFailed(`pattern:${id}`, e);
      }
      return false;
    }
    if ((found as string) === 'changed') return keepBoth(id, theirs);
    base.set(id, mine);
    bump(id);
    markSaved(`pattern:${id}`);
    const now = get().records[id];
    if (now === rec) dirty.delete(id);
    else if (now) dirty.set(id, Date.now()); // changed again meanwhile: its own write is on the way
    if (!dirty.has(id)) {
      set({ saving: without(get().saving, id), failed: without(get().failed, id) });
      dropJournal(KEY(id));
      const old = replaces.get(id);
      if (old) { dropJournal(old); replaces.delete(id); }
    } else if (get().failed[id]) set({ failed: without(get().failed, id) });
    announce('patterns', KEY(id));
    if ((found as string) === 'deleted' && now) note({ kind: 'deleted-elsewhere', id, title: rec.title });
    askToKeep();
    return true;
  };

  /** Another tab stored a different version: it keeps the pattern's place, this tab's becomes a copy. */
  const keepBoth = (id: string, theirs: unknown): Promise<boolean> => {
    clearTimeout(timers.get(id));
    timers.delete(id);
    const mine = get().records[id];
    dirty.delete(id);
    markSaved(`pattern:${id}`);
    bump(id);
    base.set(id, recordSum(theirs));
    const other = readRecord(KEY(id), theirs);
    const records = without(get().records, id);
    if (other) records[id] = other;
    const saving = without(get().saving, id), failed = without(get().failed, id);
    const damaged = other ? get().damaged : { ...get().damaged, [KEY(id)]: theirs };
    if (!mine) { set({ records, saving, failed, damaged }); return Promise.resolve(true); } // deleted here meanwhile
    const now = Date.now();
    const copy: PatternRecord = { ...mine, ...retitled(mine, secondVersionTitle(mine.title)), id: newId(), createdAt: now, updatedAt: now };
    records[copy.id] = copy;
    dirty.set(copy.id, now);
    replaces.set(copy.id, KEY(id));
    set({ records, damaged, failed, saving: { ...saving, [copy.id]: true }, moved: { from: id, to: copy.id, n: ++moves } });
    note({ kind: 'two-versions', id, title: other?.title ?? mine.title, copyId: copy.id, copyTitle: copy.title });
    return writeNow(copy.id);
  };

  const writeNow = (id: string): Promise<boolean> => {
    clearTimeout(timers.get(id));
    timers.delete(id);
    return inOrder(id, () => commit(id));
  };
  const schedule = (id: string) => {
    clearTimeout(timers.get(id));
    const since = dirty.get(id) ?? Date.now();
    dirty.set(id, since);
    if (!get().saving[id]) set({ saving: { ...get().saving, [id]: true } });
    const wait = Math.max(0, Math.min(WRITE_DELAY_MS, since + MAX_UNSAVED_MS - Date.now()));
    timers.set(id, setTimeout(() => void writeNow(id), wait));
  };
  const put = (rec: PatternRecord) => { bump(rec.id); set({ records: { ...get().records, [rec.id]: rec } }); };
  const putAndWrite = (rec: PatternRecord): Promise<boolean> => {
    dirty.set(rec.id, Date.now());
    put(rec);
    set({ saving: { ...get().saving, [rec.id]: true } });
    return writeNow(rec.id);
  };

  /** Take over what is stored under these keys, except where this tab has something newer. */
  const adopt = (rows: [string, unknown][], seen: Map<string, number>, complete: boolean) => {
    let records = get().records, damaged = get().damaged;
    const untouched = (id: string) => !dirty.has(id) && (version.get(id) ?? 0) === (seen.get(id) ?? 0);
    const there = new Set<string>();
    for (const [k, raw] of rows) {
      if (typeof k !== 'string' || !k.startsWith(KEY(''))) continue;
      const id = k.slice(KEY('').length);
      there.add(k);
      if (!untouched(id)) continue;
      const s = recordSum(raw);
      if (base.get(id) === s && (records[id] || k in damaged)) continue;
      const rec = readRecord(k, raw);
      base.set(id, s);
      if (rec) { records = { ...records, [id]: rec }; damaged = without(damaged, k); } else { records = without(records, id); damaged = { ...damaged, [k]: raw }; }
    }
    if (complete) {
      for (const id of Object.keys(records)) if (base.has(id) && !there.has(KEY(id)) && untouched(id)) { records = without(records, id); base.delete(id); }
      for (const k of Object.keys(damaged)) if (!there.has(k)) damaged = without(damaged, k);
    }
    if (records !== get().records || damaged !== get().damaged) set({ records, damaged });
  };

  /** The library could not be read when the page opened: start again, keeping what was made since. */
  const readAgain = async () => { set({ hydrated: false }); await get().hydrate(); };

  onRetry(async () => {
    if (useStatus.getState().unreadable) await readAgain();
    await Promise.all([...dirty.keys()].map(writeNow));
  });

  return {
    hydrated: false,
    records: {},
    damaged: {},
    saving: {},
    failed: {},
    moved: null,

    hydrate: async () => {
      if (get().hydrated) return;
      let rows: [string, unknown][] = [];
      let read = true;
      const seen = new Map(version);
      try {
        rows = await kv.patterns.entries<unknown>();
      } catch (e) {
        read = false;
        console.warn('[library] could not read IndexedDB; continuing with an empty library', e);
      }
      if (get().hydrated) return;
      const records: Record<string, PatternRecord> = {}, damaged: Record<string, unknown> = {};
      const stored = new Map<string, string>();
      for (const [k, raw] of rows) {
        if (typeof k !== 'string' || !k.startsWith(KEY(''))) continue;
        const id = k.slice(KEY('').length);
        const rec = readRecord(k, raw);
        stored.set(id, recordSum(raw));
        if (rec) records[id] = rec; else damaged[k] = raw;
      }
      // what this tab made or changed since the reading began is newer than what was read
      const newerHere = Object.fromEntries(Object.entries(get().records)
        .filter(([id]) => !stored.has(id) || dirty.has(id) || (version.get(id) ?? 0) !== (seen.get(id) ?? 0)));
      for (const [id, s] of stored) if (!(id in newerHere)) base.set(id, s);
      // changes that were unsaved when a page was left (journal.ts)
      const recovered: string[] = [];
      if (read) {
        for (const k of journalKeys(KEY(''))) {
          const j = getJournal(k);
          const rec = j && readRecord(k, j.value);
          const id = k.slice(KEY('').length);
          if (!j || !rec || recordSum(rec) === stored.get(id)) { dropJournal(k); continue; }
          if (get().records[id]) continue;
          records[id] = rec;
          if (j.base === undefined) base.delete(id); else base.set(id, j.base);
          dirty.set(id, Date.now());
          recovered.push(id);
        }
      }
      set({
        records: { ...records, ...newerHere }, damaged, hydrated: true,
        saving: { ...get().saving, ...Object.fromEntries(recovered.map((id) => [id, true as const])) },
      });
      markUnreadable(!read);
      if (Object.keys(records).length) askToKeep();
      await Promise.all(recovered.map(writeNow));
    },

    refresh: async (key) => {
      if (!get().hydrated) return;
      if (useStatus.getState().unreadable) return readAgain();
      const seen = new Map(version);
      try {
        if (key) {
          const raw = await kv.patterns.get<unknown>(key);
          const id = key.slice(KEY('').length);
          if (raw !== undefined) adopt([[key, raw]], seen, false);
          else if (!dirty.has(id) && (version.get(id) ?? 0) === (seen.get(id) ?? 0)) {
            base.delete(id);
            set({ records: without(get().records, id), damaged: without(get().damaged, key) });
          }
        } else {
          adopt(await kv.patterns.entries<unknown>(), seen, true);
        }
      } catch (e) {
        console.warn('[library] could not read the saved patterns again', e);
      }
    },

    create: ({ text, title, origin = 'user', graph, design, pasted }) => {
      const now = Date.now();
      const rec: PatternRecord = { id: newId(), title: title ?? extractTitle(text), text, createdAt: now, updatedAt: now, origin, ...(graph ? { graph } : {}), ...(design ? { design } : {}), ...(pasted ? { pasted } : {}) };
      void putAndWrite(rec);
      return rec;
    },

    add: (rec) => putAndWrite(rec),

    setText: (id, text) => {
      const rec = get().records[id];
      if (!rec || rec.readOnly || rec.text === text) return;
      const { graph: _drop, ...rest } = rec;
      put({ ...rest, text, title: extractTitle(text, rec.title), updatedAt: Date.now() });
      schedule(id);
    },

    rename: (id, title) => {
      const rec = get().records[id];
      if (!rec) return;
      put({ ...rec, title, updatedAt: Date.now() });
      schedule(id);
    },

    retitle: (id, title, text) => {
      const rec = get().records[id];
      if (!rec || rec.readOnly) return;
      put({ ...rec, title, text, updatedAt: Date.now() });
      schedule(id);
    },

    duplicate: (src, titleSuffix = ' (copy)') => {
      const isBuiltin = src.origin === 'fixture' || src.origin === 'corpus';
      const title = isBuiltin ? src.title : src.title + titleSuffix;
      return get().create({ text: src.text, title, origin: isBuiltin ? 'user' : src.origin, graph: src.graph, design: src.design, ...(src.pasted ? { pasted: src.pasted } : {}) });
    },

    remove: async (id) => {
      clearTimeout(timers.get(id));
      timers.delete(id);
      const rec = get().records[id];
      const wasDirty = dirty.delete(id);
      bump(id);
      set({ records: without(get().records, id), saving: without(get().saving, id), failed: without(get().failed, id) });
      const gone = await inOrder(id, async () => {
        try { await kv.patterns.del(KEY(id)); return true; } catch (e) { console.warn('[library] could not delete', id, e); return false; }
      });
      if (gone) {
        base.delete(id);
        dropJournal(KEY(id));
        markSaved(`pattern:${id}`);
        announce('patterns', KEY(id));
      } else if (rec) {
        put(rec);
        if (wasDirty) schedule(id);
      }
      return gone;
    },

    removeDamaged: async (key) => {
      try { await kv.patterns.del(key); } catch (e) { console.warn('[library] could not delete', key, e); return false; }
      base.delete(key.slice(KEY('').length));
      set({ damaged: without(get().damaged, key) });
      announce('patterns', key);
      return true;
    },

    flush: async () => (await Promise.all([...dirty.keys()].map(writeNow))).every(Boolean),

    whenSaved: async (id) => {
      if (dirty.has(id)) return writeNow(id);
      return id in get().records;
    },

    writeJournal: () => {
      for (const id of dirty.keys()) {
        const rec = get().records[id];
        if (rec) putJournal(KEY(id), { value: rec, base: base.get(id) });
      }
    },
  };
});

/** User records newest first. */
export function sortedRecords(records: Record<string, PatternRecord>): PatternRecord[] {
  return Object.values(records).sort((a, b) => b.updatedAt - a.updatedAt);
}
