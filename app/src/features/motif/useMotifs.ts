/**
 * CONTRACT STUB — the user's saved motif designs ("my motifs"), persisted locally. Replaced by
 * the real implementation; the layout planner reads motifs only through this hook.
 */
import type { MotifDesign } from '@/core/motif/types';

export interface SavedMotifs {
  motifs: MotifDesign[];
  /** False until local storage has been read. */
  ready: boolean;
  save(design: MotifDesign): Promise<MotifDesign>;
  remove(id: string): Promise<void>;
}

export function useMotifs(): SavedMotifs {
  return { motifs: [], ready: true, save: async (d) => d, remove: async () => {} };
}
