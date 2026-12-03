/**
 * The user's saved motif designs ("my motifs"), persisted locally (IndexedDB, `motif:mine`). The
 * layout planner reads motifs only through this hook. Records are stored without the compiled
 * pattern; it is rebuilt here from the text (cached per text), so `pattern` is present on every
 * motif that compiles.
 */
import { useCallback, useMemo } from 'react';
import type { MotifDesign } from '@/core/motif/types';
import { compilePattern } from '@/core/notation';
import { usePersistentState } from '@/store';
import { MY_MOTIFS_KEY, removeMotif, upsertMotif, validMotifs } from '@/store/motifs';

export interface SavedMotifs {
  motifs: MotifDesign[];
  /** False until local storage has been read. */
  ready: boolean;
  save(design: MotifDesign): Promise<MotifDesign>;
  remove(id: string): Promise<void>;
}

const compiled = new Map<string, MotifDesign['pattern']>();
function withPattern(m: MotifDesign): MotifDesign {
  if (m.pattern) return m;
  let p = compiled.get(m.text);
  if (p === undefined && !compiled.has(m.text)) {
    try { p = compilePattern(m.text).pattern; } catch { p = undefined; }
    compiled.set(m.text, p);
  }
  return p ? { ...m, pattern: p } : m;
}

export function useMotifs(): SavedMotifs {
  const [raw, setRaw, ready] = usePersistentState<MotifDesign[]>(MY_MOTIFS_KEY, []);
  const motifs = useMemo(() => validMotifs(raw).map(withPattern), [raw]);
  const save = useCallback(async (design: MotifDesign) => {
    let saved: MotifDesign = design;
    setRaw((list) => { const r = upsertMotif(validMotifs(list), design); saved = r.saved; return r.list; });
    return withPattern(saved);
  }, [setRaw]);
  const remove = useCallback(async (id: string) => { setRaw((list) => removeMotif(validMotifs(list), id)); }, [setRaw]);
  return { motifs, ready, save, remove };
}
