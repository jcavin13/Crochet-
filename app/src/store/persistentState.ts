// usePersistentState(key, initial): useState that survives reloads, stored in IndexedDB
// (the `state` KV). Components using the same key share one value.
//
// The person's own things (shared.ts: counters, yarns, motifs, tallies, layout projects) are also
// shared between tabs: a change is made again on what is stored at that moment, in one database
// step, so a tab that was left open cannot put old data back. For that, pass a function to the
// setter (`set((v) => …)`), and keep it free of side effects: it may run more than once.
import { useCallback, useEffect, useSyncExternalStore } from 'react';
import { announce } from './channel';
import { dropJournal, getJournal, putJournal } from './journal';
import { askToKeep } from './keep';
import { kv } from './kv';
import { addState, kindOf, mergeProjects, readState, strategyOf, takeProjects } from './shared';
import { markFailed, markSaved, markUnreadable, note, onRetry } from './status';
import { json, sumOf } from './sum';

type Change = { run: (prev: unknown) => unknown };
type Entry = {
  value: unknown;
  hydrated: boolean;
  initial: unknown;
  loading?: Promise<void>;
  /** changes that are not stored yet, oldest first */
  changes: Change[];
  /** the write in progress */
  writing?: Promise<boolean>;
  /** what this tab last saw in storage */
  seen: unknown;
  /** counts changes, so that a slow read never puts back an older value */
  version: number;
  /** reading it failed */
  unread?: boolean;
};
const entries = new Map<string, Entry>();
const listeners = new Map<string, Set<() => void>>();

const emit = (key: string) => listeners.get(key)?.forEach((l) => l());

function entry(key: string, initial: unknown): Entry {
  let e = entries.get(key);
  if (!e) {
    e = { value: initial, hydrated: false, initial, changes: [], seen: undefined, version: 0 };
    entries.set(key, e);
  } else if (e.initial === undefined && initial !== undefined) {
    e.initial = initial;
    if (e.value === undefined) e.value = initial;
  }
  return e;
}

function show(key: string, e: Entry, value: unknown) {
  if (value === e.value || json(value) === json(e.value)) return;
  e.value = value;
  emit(key);
}

/* ------------------------------------------------------------------ damaged items */

/** Damaged items are kept under this prefix, as they were found, until the person deletes them. */
export const ASIDE = 'damaged:';
export type Aside = { key: string; raw: unknown; at: number };

/** Keep a copy of a stored value that could not be read (in full), before anything is written over it. */
async function setAside(key: string, raw: unknown): Promise<void> {
  const at = `${ASIDE}${key}:${sumOf(raw)}`;
  await kv.state.update<Aside>(at, (old) => old ?? { key, raw, at: Date.now() });
  note({ kind: 'set-aside' });
}

export async function listAside(): Promise<(Aside & { id: string })[]> {
  const rows = await kv.state.entries<Aside>();
  return rows.filter(([k, v]) => k.startsWith(ASIDE) && !!v && typeof v.key === 'string').map(([id, v]) => ({ ...v, id }));
}

/** Delete a set-aside item for good, and the original it was copied from if that is still there. */
export async function removeAside(id: string): Promise<boolean> {
  try {
    const a = await kv.state.get<Aside>(id);
    if (a) {
      const old = sumOf(a.raw);
      if (sumOf(await kv.state.get(a.key)) === old) {
        const rest = readState(a.key, a.raw).value;
        if (rest === undefined) await kv.state.del(a.key);
        else await kv.state.update<unknown>(a.key, (now) => (sumOf(now) === old ? rest : undefined));
      }
    }
    await kv.state.del(id);
    return true;
  } catch (e) { console.warn('[persistentState] could not delete', id, e); return false; }
}

/* ------------------------------------------------------------------ reading */

/** Load a key from storage (once). Exported for tests and for prefetching. */
export function loadPersistent(key: string, initial: unknown): Promise<void> {
  const e = entry(key, initial);
  if (e.hydrated) return Promise.resolve();
  e.loading ??= kv.state.get<unknown>(key).then(
    async (stored) => {
      const { value, damaged } = readState(key, stored);
      if (damaged) await setAside(key, stored).catch(() => {}); // tried again before anything is written over it
      const left = getJournal(key);
      // a write that happened before load finished wins
      if (!e.hydrated) {
        if (value !== undefined) e.value = value;
        e.seen = stored;
      }
      e.hydrated = true;
      e.unread = false;
      emit(key);
      if (left) recover(key, e, stored, left.value, left.base);
    },
    (err) => {
      console.warn('[persistentState] could not read', key, err);
      e.hydrated = true;
      e.unread = true;
      e.loading = undefined;
      emit(key);
      markUnreadable(true);
    },
  );
  return e.loading;
}

/** A change that was still unsaved when a page was left (journal.ts). */
function recover(key: string, e: Entry, stored: unknown, value: unknown, base: string | undefined) {
  if (readState(key, value).damaged || json(stored) === json(value)) { dropJournal(key); return; }
  const wasBase = sumOf(stored) === base;
  change(key, e, (now) => (wasBase && json(now) === json(stored) ? value : addState(key, now, value, '(changed in a second tab)')));
}

/** Read the current value (not reactive). */
export function getPersistent<T>(key: string, initial: T): T {
  return entry(key, initial).value as T;
}

/** Read again what other tabs wrote (one key, or all in use); a value with unsaved changes is left alone. */
export async function refreshPersistent(key?: string): Promise<void> {
  const keys = key ? [key] : [...entries.keys()];
  await Promise.all(keys.map(async (k) => {
    const e = entries.get(k);
    if (!e || !e.hydrated || e.changes.length || (strategyOf(k) === 'own' && !e.unread)) return;
    const version = e.version;
    let stored: unknown;
    try { stored = await kv.state.get<unknown>(k); } catch { return; }
    if (e.version !== version || e.changes.length || entries.get(k) !== e) return;
    e.unread = false;
    if (json(stored) === json(e.seen)) return;
    e.seen = stored;
    const { value } = readState(k, stored);
    show(k, e, value === undefined ? e.initial : strategyOf(k) === 'merge' ? takeProjects(e.value, value) : value);
  }));
}

/* ------------------------------------------------------------------ writing */

class Damaged extends Error { constructor(readonly raw: unknown) { super('damaged'); } }

/** Store `e.changes` as they are now; the entry then shows what was stored plus anything newer. */
async function commit(key: string, e: Entry): Promise<void> {
  const how = strategyOf(key), batch = [...e.changes];
  if (how === 'own') {
    const v = e.value;
    await kv.state.set(key, v);
    e.changes.splice(0, batch.length);
    e.seen = v;
    return;
  }
  let result: unknown, before: unknown;
  const write = (asideDone?: string) => kv.state.update<unknown>(key, (stored) => {
    const { value, damaged } = readState(key, stored);
    if (damaged && sumOf(stored) !== asideDone) throw new Damaged(stored);
    before = value;
    result = how === 'merge' ? mergeProjects(e.seen, e.value, value) : batch.reduce((v, c) => c.run(v), value === undefined ? e.initial : value);
    return result === stored || (result === null && stored === undefined) ? undefined : result;
  });
  try { await write(); } catch (err) {
    if (!(err instanceof Damaged)) throw err;
    await setAside(key, err.raw);
    await write(sumOf(err.raw));
  }
  e.changes.splice(0, batch.length);
  const newerValue = how === 'merge' ? (e.changes.length ? mergeProjects(e.seen, e.value, before) : result) : e.changes.reduce((v, c) => c.run(v), result);
  e.seen = result;
  show(key, e, newerValue);
}

function pump(key: string, e: Entry): Promise<boolean> {
  return (e.writing ??= (async () => {
    try {
      while (e.changes.length) {
        await commit(key, e);
        e.version++;
      }
    } catch (err) {
      if (entries.get(key) === e) markFailed(`state:${key}`, err); // not when it was deleted meanwhile
      return false;
    } finally {
      e.writing = undefined;
    }
    markSaved(`state:${key}`);
    dropJournal(key);
    if (strategyOf(key) !== 'own') announce('state', key);
    if (worthKeeping(key, e.value)) askToKeep();
    return true;
  })());
}

function worthKeeping(key: string, v: unknown): boolean {
  const kind = kindOf(key);
  if (kind === 'progress') return ((v as { nodeIndex?: number } | null)?.nodeIndex ?? 0) > 0;
  return kind === 'yarns' || kind === 'motifs' || kind === 'tally' || kind === 'projects';
}

function change(key: string, e: Entry, run: Change['run']): Promise<boolean> {
  e.value = run(e.value);
  e.hydrated = true;
  e.version++;
  e.changes.push({ run });
  emit(key);
  return pump(key, e);
}

/** Set a value and write it to storage. Resolves false when the browser refused the write (it is tried again). */
export function setPersistent<T>(key: string, value: T | ((prev: T) => T)): Promise<boolean> {
  return change(key, entry(key, undefined), typeof value === 'function' ? (value as (p: unknown) => unknown) : () => value);
}

/** Resolves true once everything set under `key` is stored; false when the browser refused. */
export function whenStateSaved(key: string): Promise<boolean> {
  const e = entries.get(key);
  return e && (e.changes.length || e.writing) ? pump(key, e) : Promise.resolve(true);
}

/** Write everything that is not stored yet. Resolves true when all of it is. */
export async function flushPersistent(): Promise<boolean> {
  return (await Promise.all([...entries.keys()].map(whenStateSaved))).every(Boolean);
}

/**
 * Change what is stored under a key directly, whether or not a page uses it: `fn` gets the stored
 * value (undefined when there is none). Resolves false when the browser refused.
 */
export async function changeStored(key: string, fn: (stored: unknown) => unknown): Promise<boolean> {
  await loadPersistent(key, undefined);
  if (!(await whenStateSaved(key))) return false;
  try {
    await kv.state.update<unknown>(key, (stored) => { const { value, damaged } = readState(key, stored); const next = fn(value); return next === value && !damaged ? undefined : next; });
  } catch (e) { console.warn('[persistentState] write failed', key, e); return false; }
  const e = entries.get(key);
  if (e) { e.unread = true; await refreshPersistent(key); }
  announce('state', key);
  return true;
}

export async function deletePersistent(key: string): Promise<void> {
  const e = entries.get(key);
  entries.delete(key);
  if (e) e.changes = [];
  dropJournal(key);
  markSaved(`state:${key}`);
  emit(key);
  await e?.writing;
  await kv.state.del(key);
  announce('state', key);
}

/** Emergency copy of what is still unsaved (the page is being left). */
export function writeStateJournal() {
  for (const [key, e] of entries) if (e.changes.length && strategyOf(key) !== 'own') putJournal(key, { value: e.value, base: sumOf(e.seen) });
}

/** Unsaved values by key, for a backup made while the browser refuses to write. */
export function unsavedState(): [string, unknown][] {
  return [...entries].filter(([, e]) => e.changes.length > 0).map(([k, e]) => [k, e.value]);
}

onRetry(async () => {
  await flushPersistent();
  const unread = [...entries].filter(([, e]) => e.unread);
  await Promise.all(unread.map(([k]) => refreshPersistent(k)));
  if (unread.some(([, e]) => e.unread)) markUnreadable(true);
});

/** Forget in-memory values (tests). */
export function resetPersistentCache() {
  entries.clear();
}

/**
 * Like useState, persisted under `key` (namespace it: `counter:<patternId>`). Values must be
 * structured-cloneable. Returns [value, setValue, hydrated]; `value` is `initial` until hydrated.
 */
export function usePersistentState<T>(key: string, initial: T): [T, (v: T | ((prev: T) => T)) => void, boolean] {
  const subscribe = useCallback((cb: () => void) => {
    let set = listeners.get(key);
    if (!set) listeners.set(key, (set = new Set()));
    set.add(cb);
    return () => { set!.delete(cb); };
  }, [key]);
  const snap = useSyncExternalStore(subscribe, () => entry(key, initial).value, () => initial) as T;
  const hydrated = useSyncExternalStore(subscribe, () => entry(key, initial).hydrated, () => false);
  useEffect(() => { void loadPersistent(key, initial); }, [key]); // eslint-disable-line react-hooks/exhaustive-deps
  const setValue = useCallback((v: T | ((prev: T) => T)) => { void setPersistent<T>(key, v); }, [key]);
  return [snap, setValue, hydrated];
}
