// Test helper: several tabs of the app over one storage. Each `openTab()` loads its own copy of the
// store modules, as a browser tab does; what they share is the database (and localStorage).
import { vi } from 'vitest';
import { memoryKV, type KV } from './kv';

export type Shared = { patterns: ReturnType<typeof memoryKV>; state: ReturnType<typeof memoryKV>; full: boolean; local: Map<string, string> };

export function sharedStorage(): Shared {
  return { patterns: memoryKV(), state: memoryKV(), full: false, local: new Map() };
}

/** A database that refuses to write while `s.full` is set, the way a full disk does. */
function limited(kv: KV, s: Shared): KV {
  const refuse = () => { if (s.full) throw new DOMException('Encountered full disk', 'QuotaExceededError'); };
  return {
    get: (k) => kv.get(k), entries: () => kv.entries(), del: (k) => kv.del(k),
    set: async (k, v) => { refuse(); await kv.set(k, v); },
    update: async (k, fn) => { await kv.update(k, (x) => { const y = fn(x as never); if (y !== undefined && y !== x) refuse(); return y; }); },
  };
}

export async function openTab(s: Shared) {
  vi.stubGlobal('localStorage', {
    getItem: (k: string) => s.local.get(k) ?? null, setItem: (k: string, v: string) => void s.local.set(k, String(v)),
    removeItem: (k: string) => void s.local.delete(k), key: (i: number) => [...s.local.keys()][i] ?? null, get length() { return s.local.size; },
  });
  vi.resetModules();
  const { setKVBackends } = await import('./kv');
  setKVBackends({ patterns: limited(s.patterns, s), state: limited(s.state, s) });
  const [{ useLibrary }, state, { useStatus, retrySaving }, backup, { useSettings }] = await Promise.all([
    import('./library'), import('./persistentState'), import('./status'), import('./backup'), import('./settings'),
  ]);
  await useLibrary.getState().hydrate();
  return { lib: () => useLibrary.getState(), state, status: () => useStatus.getState(), retrySaving, backup, settings: () => useSettings.getState() };
}
export type Tab = Awaited<ReturnType<typeof openTab>>;
