// What is stored must never replace something newer on screen (audit 2026-12-22 F4, break T5).
import { beforeEach, describe, expect, it } from 'vitest';
import { memoryKV, setKVBackends } from './kv';
import { getPersistent, loadPersistent, resetPersistentCache, setPersistent } from './persistentState';

let state: ReturnType<typeof memoryKV>;
beforeEach(() => {
  state = memoryKV();
  setKVBackends({ state, patterns: memoryKV() });
  resetPersistentCache();
});

/** a counter's place in a pattern (any other key takes any value) */
const at = (nodeIndex: number) => ({ v: 2, nodeIndex, nodeCount: 9, history: [], roundTimes: {}, notes: {}, anchor: {} });

describe('a change made while the stored value is still being read', () => {
  it.each(['gauge', 'counter:p1'])('%s: is kept, on screen and in storage', async (key) => {
    await state.set(key, at(3));
    const loading = loadPersistent(key, at(0));
    const saving = setPersistent(key, at(4));
    await loading;
    expect(getPersistent(key, at(0))).toEqual(at(4));
    expect(await saving).toBe(true);
    expect(getPersistent(key, at(0))).toEqual(at(4));
    expect(await state.get(key)).toEqual(at(4));
  });

  it('a list gets the new item added to what was stored', async () => {
    const yarn = (id: string) => ({ id, label: id, metersPer100g: 200, ballGrams: 50, createdAt: 1, updatedAt: 1 });
    const all = [yarn('old1'), yarn('old2'), yarn('new')];
    await state.set('yarn:mine', all.slice(0, 2));
    const loading = loadPersistent('yarn:mine', []);
    const saving = setPersistent<ReturnType<typeof yarn>[]>('yarn:mine', (l) => [...l, yarn('new')]);
    await Promise.all([loading, saving]);
    expect(getPersistent('yarn:mine', [])).toEqual(all);
    expect(await state.get('yarn:mine')).toEqual(all);
  });
});
