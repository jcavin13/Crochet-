// "My motifs": motif designs the user saved from the motif designer, persisted in IndexedDB through
// usePersistentState. Stored without the compiled pattern (it is rebuilt from the text on load) so
// the saved value stays small and structured-cloneable. Pure helpers are exported for tests.
import { getPersistent, loadPersistent, setPersistent } from './persistentState';
import type { MotifDesign } from '@/core/motif/types';

export const MY_MOTIFS_KEY = 'motif:mine';

export function newMotifId(): string {
  return `m-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

/** A design as stored: no compiled pattern, no generator extras, plain data only. */
export function slimMotif(d: MotifDesign): MotifDesign {
  const { pattern: _p, ...rest } = d as MotifDesign & { extras?: unknown; target?: unknown };
  const { extras: _e, target: _t, ...plain } = rest as MotifDesign & { extras?: unknown; target?: unknown };
  return JSON.parse(JSON.stringify(plain)) as MotifDesign;
}

/** Add or replace (by id) a motif; returns the new list and the saved record (with id and time). */
export function upsertMotif(list: MotifDesign[], d: MotifDesign, now = Date.now()): { list: MotifDesign[]; saved: MotifDesign } {
  const saved: MotifDesign = { ...slimMotif(d), id: d.id ?? newMotifId(), savedAt: now };
  const at = list.findIndex((m) => m.id === saved.id);
  const next = at >= 0 ? list.map((m, i) => (i === at ? saved : m)) : [...list, saved];
  return { list: next, saved };
}

export function removeMotif(list: MotifDesign[], id: string): MotifDesign[] {
  return list.filter((m) => m.id !== id);
}

/** Keep only well-formed records (a damaged save never crashes the page). */
export function validMotifs(x: unknown): MotifDesign[] {
  if (!Array.isArray(x)) return [];
  return x.filter((m): m is MotifDesign => !!m && typeof m === 'object' && typeof (m as MotifDesign).text === 'string' && typeof (m as MotifDesign).shape === 'string' && !!(m as MotifDesign).edge);
}

/** Non-hook access (tests, scripts). */
export const motifStore = {
  load: () => loadPersistent(MY_MOTIFS_KEY, []),
  get: () => validMotifs(getPersistent<MotifDesign[]>(MY_MOTIFS_KEY, [])),
  set: (v: MotifDesign[] | ((p: MotifDesign[]) => MotifDesign[])) => setPersistent<MotifDesign[]>(MY_MOTIFS_KEY, v),
};
