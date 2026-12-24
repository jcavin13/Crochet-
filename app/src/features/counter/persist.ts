// Persistence keys and small records for the counter (IndexedDB via usePersistentState).
import { loadPersistent, setPersistent, type Terms } from '@/store';
import type { Granularity } from '@/core/counter';

export const progressKey = (id: string) => `counter:${id}`;
/**
 * The end-of-round "count your stitches" prompt, kept apart from the progress record (whose format
 * is unchanged) so a reload at a checkpoint shows the prompt again (review N7 / issue I4).
 */
export const checkpointKey = (id: string) => `counter:checkpoint:${id}`;
/** The round just finished, the position the pointer moved to, and the pattern it belongs to. */
export interface SavedCheckpoint { round: number; nodeIndex: number; hash: string }
export const INDEX_KEY = 'counter:index';
export const PREFS_KEY = 'counter:prefs';
export const TALLY_KEY = 'counter:tally';

/** "Continue where you left off": one entry per pattern with saved progress. */
export interface IndexEntry {
  id: string;
  title: string;
  /** 0…1 */
  fraction: number;
  /** e.g. "Rnd 5 · 14 / 32" */
  where: string;
  updatedAt: number;
  finished: boolean;
}
export type CounterIndex = Record<string, IndexEntry>;

export interface CounterPrefs {
  haptics: boolean;
  sound: boolean;
  wake: boolean;
  chartOpen: boolean;
  /** default granularity for new patterns */
  granularity: Granularity;
  // ---- crochet along (docs/crochet_along.md); absent in records written before it
  /** what stands above the words: the chart, the piece in 3D, or nothing */
  view?: AlongView;
  /** which hand holds the hook: the picture is mirrored for the left */
  hand?: 'right' | 'left';
  /** read each step aloud */
  speak?: boolean;
  /** keep the screen on (`wake` is the older switch, which was off unless asked for) */
  awake?: boolean;
  /** stitch names, when the person chose other terms than the pattern's here */
  terms?: Terms;
}
export type AlongView = 'chart' | '3d' | 'words';
export const DEFAULT_PREFS: CounterPrefs = { haptics: true, sound: false, wake: false, chartOpen: false, granularity: 'group' };

// Always read the stored index before updating it, so a write never clobbers other entries.
export async function writeIndexEntry(e: IndexEntry) {
  await loadPersistent(INDEX_KEY, {});
  await setPersistent<CounterIndex>(INDEX_KEY, (prev) => {
    const cur = prev?.[e.id];
    if (cur && cur.fraction === e.fraction && cur.where === e.where && cur.title === e.title && cur.finished === e.finished) return prev;
    return { ...(prev ?? {}), [e.id]: e };
  });
}

export async function removeIndexEntry(id: string) {
  await loadPersistent(INDEX_KEY, {});
  await setPersistent<CounterIndex>(INDEX_KEY, (prev) => {
    const next = { ...(prev ?? {}) };
    delete next[id];
    return next;
  });
}
