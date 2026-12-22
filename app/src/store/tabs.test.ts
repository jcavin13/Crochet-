// Issue C1: two tabs over one storage never overwrite each other's work. C3: a refused write is
// never called saved, and is tried again. C2: typing is stored within a fixed time and survives leaving.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { openTab, sharedStorage, type Shared } from './testTabs';

let s: Shared;
const stored = () => [...s.patterns.map.values()] as { id: string; title: string; text: string }[];
beforeEach(() => { s = sharedStorage(); vi.spyOn(console, 'warn').mockImplementation(() => {}); });
afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks(); vi.unstubAllGlobals(); vi.resetModules(); });
const TEXT = 'title: Doily\n\nRnd 1: mr, 6 sc in ring. (6)\n';

describe('two tabs, one pattern', () => {
  const two = async () => {
    const a = await openTab(s);
    const { id } = a.lib().create({ text: TEXT });
    await a.lib().flush();
    return { a, b: await openTab(s), id };
  };

  it('both changed it: both versions survive, the later one as a named copy, and it is said', async () => {
    const { a, b, id } = await two();
    a.lib().setText(id, TEXT + '# one\n');
    b.lib().setText(id, TEXT + '# two\n');
    await a.lib().flush();
    expect(await b.lib().flush()).toBe(true);
    expect(stored().map((r) => r.text.split('\n').at(-2)).sort()).toEqual(['# one', '# two']);
    expect((s.patterns.map.get(`pattern:${id}`) as { text: string }).text).toContain('# one');
    const copy = stored().find((r) => r.id !== id)!;
    expect(copy.title).toBe('Doily (changed in a second tab)');
    expect(copy.text).toContain('title: Doily (changed in a second tab)');
    expect(b.lib().moved).toMatchObject({ from: id, to: copy.id });
    expect(b.status().notes).toMatchObject([{ kind: 'two-versions', id, copyId: copy.id }]);
    // both go on being written where they are now, with no further copies
    b.lib().setText(copy.id, copy.text + '# more\n');
    a.lib().setText(id, TEXT + '# one more\n');
    await b.lib().flush(); await a.lib().flush();
    expect(stored()).toHaveLength(2);
  });

  it('a tab with nothing unsaved takes the other tab’s version, and then writes on top of it', async () => {
    const { a, b, id } = await two();
    a.lib().setText(id, TEXT + '# one\n');
    await a.lib().flush();
    await b.lib().refresh();
    expect(b.lib().records[id].text).toContain('# one');
    b.lib().setText(id, b.lib().records[id].text + '# two\n');
    await b.lib().flush();
    expect(stored()).toHaveLength(1);
    expect(stored()[0].text).toMatch(/# one\n# two/);
  });

  it('reading again never replaces what is being typed', async () => {
    const { a, b, id } = await two();
    a.lib().setText(id, TEXT + '# one\n');
    await a.lib().flush();
    b.lib().setText(id, TEXT + '# two\n');
    await b.lib().refresh();
    expect(b.lib().records[id].text).toContain('# two');
  });

  it('deleted in one tab while changed in the other: the changed version is kept, and it is said', async () => {
    const { a, b, id } = await two();
    b.lib().setText(id, TEXT + '# two\n');
    await a.lib().remove(id);
    await b.lib().flush();
    expect(stored()[0].text).toContain('# two');
    expect(b.status().notes).toMatchObject([{ kind: 'deleted-elsewhere', id }]);
  });

  it('a pattern deleted in one tab disappears from one that has nothing unsaved', async () => {
    const { a, b, id } = await two();
    await a.lib().remove(id);
    await b.lib().refresh();
    expect(b.lib().records[id]).toBeUndefined();
  });
});

describe('two tabs, the other saved things', () => {
  const both = async (key: string, initial: unknown) => {
    const a = await openTab(s), b = await openTab(s);
    await a.state.loadPersistent(key, initial); await b.state.loadPersistent(key, initial);
    return { a: a.state, b: b.state, key };
  };
  type Row = { id: string; [k: string]: unknown };

  it('yarns and motifs added in both tabs are all there', async () => {
    for (const [key, item] of [
      ['yarn:mine', (id: string): Row => ({ id, label: id })],
      ['motif:mine', (id: string): Row => ({ id, title: id, text: 'x', shape: 'square', edge: {} })],
    ] as const) {
      const { a, b } = await both(key, []);
      await a.setPersistent<Row[]>(key, (l) => [...l, item('one')]);
      await b.setPersistent<Row[]>(key, (l) => [...l, item('two')]);
      expect((s.state.map.get(key) as Row[]).map((x) => x.id)).toEqual(['one', 'two']);
      expect(b.getPersistent<Row[]>(key, [])).toHaveLength(2);
    }
  });

  it('the Continue list keeps the entries of both tabs', async () => {
    const e = (id: string) => ({ id, title: id, where: 'Rnd 1', fraction: 0.1, updatedAt: 1 });
    const { a, b, key } = await both('counter:index', {});
    await a.setPersistent<object>(key, (i) => ({ ...i, one: e('one') }));
    await b.setPersistent<object>(key, (i) => ({ ...i, two: e('two') }));
    expect(Object.keys(s.state.map.get(key) as object)).toEqual(['one', 'two']);
  });

  it('a tally and a counter position go on from where the other tab left them', async () => {
    const tally = { v: 1, counters: [{ id: 'c1', name: 'Rows', value: 0 }], active: 'c1', history: [] };
    const t = await both('counter:tally', tally);
    const up = (v: typeof tally) => ({ ...v, counters: v.counters.map((c) => ({ ...c, value: c.value + 1 })) });
    for (const x of [t.a, t.a, t.b, t.a]) await x.setPersistent<typeof tally>(t.key, up);
    expect((s.state.map.get(t.key) as typeof tally).counters[0].value).toBe(4);

    const at = { v: 2, nodeIndex: 0, nodeCount: 99, history: [], roundTimes: {}, notes: {}, anchor: {} };
    s.state.map.set('counter:p1', at);
    const c = await both('counter:p1', null);
    const next = (v: typeof at) => ({ ...v, nodeIndex: v.nodeIndex + 1 });
    for (const x of [c.a, c.a, c.a, c.b]) await x.setPersistent<typeof at>(c.key, next);
    expect((s.state.map.get(c.key) as typeof at).nodeIndex).toBe(4);
    await c.a.refreshPersistent();
    expect(c.a.getPersistent<typeof at>(c.key, at).nodeIndex).toBe(4);
  });

  it('layout projects changed in both tabs are kept in both versions', async () => {
    const p = (id: string, n: number) => ({ id, name: id, spec: { name: id, n }, updated: 1 });
    s.state.map.set('motif:layout-planner', { v: 1, projects: [p('x', 0)], current: 'x', step: 0 });
    const { a, b, key } = await both('motif:layout-planner', null);
    await a.setPersistent(key, { v: 1, projects: [p('x', 1)], current: 'x', step: 0 });
    await b.setPersistent(key, { v: 1, projects: [p('x', 2), p('y', 0)], current: 'x', step: 0 });
    const got = (s.state.map.get(key) as { projects: { id: string; name: string; spec: { n: number } }[] }).projects;
    expect(got.map((q) => q.spec.n).sort()).toEqual([0, 1, 2]);
    expect(got.some((q) => q.name === 'x (changed in a second tab)')).toBe(true);
  });

  it('a setting changed in one tab does not undo one changed in another', async () => {
    const a = await openTab(s), b = await openTab(s);
    a.settings().set({ theme: 'dark' });
    b.settings().set({ terms: 'UK' });
    expect(JSON.parse(s.local.get('crochet-tools:settings')!)).toMatchObject({ theme: 'dark', terms: 'UK' });
  });

  it('the tabs hear of each other’s writes without being touched', async () => {
    const a = await openTab(s);
    const stopA = (await import('./tabs')).startSync();
    const { id } = a.lib().create({ text: TEXT });
    await a.lib().flush();
    const b = await openTab(s);
    const stopB = (await import('./tabs')).startSync();
    a.lib().setText(id, TEXT + '# one\n');
    await a.lib().flush();
    await vi.waitFor(() => expect(b.lib().records[id].text).toContain('# one'));
    stopA(); stopB();
  });
});

describe('when the browser refuses to store', () => {
  it('a pattern is not called saved, stays on screen, and is stored once there is room', async () => {
    const a = await openTab(s);
    vi.useFakeTimers();
    s.full = true;
    const { id } = a.lib().create({ text: TEXT });
    expect(await a.lib().whenSaved(id)).toBe(false);
    expect(await a.lib().flush()).toBe(false);
    expect(a.lib().saving[id]).toBe(true);
    expect(a.lib().failed[id]).toBe(true);
    expect(a.status().failed).toEqual({ [`pattern:${id}`]: true });
    expect(a.lib().records[id].text).toBe(TEXT);
    await vi.advanceTimersByTimeAsync(20_000);
    expect(a.lib().failed[id]).toBe(true);
    s.full = false;
    await vi.advanceTimersByTimeAsync(31_000);
    expect(stored()).toHaveLength(1);
    expect(a.lib().saving).toEqual({});
    expect(a.lib().failed).toEqual({});
    expect(a.status().failed).toEqual({});
  });

  it('the counter too', async () => {
    const { state, status, retrySaving } = await openTab(s);
    await state.loadPersistent('counter:p1', null);
    s.full = true;
    expect(await state.setPersistent('counter:p1', { step: 1 })).toBe(false);
    expect(await state.whenStateSaved('counter:p1')).toBe(false);
    expect(status().failed).toEqual({ 'state:counter:p1': true });
    expect(state.getPersistent('counter:p1', null)).toEqual({ step: 1 });
    s.full = false;
    expect(await retrySaving()).toBe(true);
    expect(s.state.map.get('counter:p1')).toEqual({ step: 1 });
    expect(status().failed).toEqual({});
  });
});

describe('unsaved typing', () => {
  it('is stored within two seconds or so, however fast someone keeps typing', async () => {
    const a = await openTab(s);
    const { id } = a.lib().create({ text: TEXT });
    await a.lib().flush();
    vi.useFakeTimers();
    let t = TEXT;
    for (let i = 0; i < 25; i++) { a.lib().setText(id, (t += 'x')); await vi.advanceTimersByTimeAsync(100); }
    expect(stored()[0].text.length).toBeGreaterThan(TEXT.length + 15);
  });

  it('survives a page that is closed before the database answers', async () => {
    const a = await openTab(s);
    const { id } = a.lib().create({ text: TEXT });
    await a.lib().flush();
    a.lib().setText(id, TEXT + '# last words\n');
    a.lib().writeJournal(); // what leaving the page does; the page is gone before anything else runs
    expect(stored()[0].text).toBe(TEXT);
    const b = await openTab(s);
    expect(b.lib().records[id].text).toContain('# last words');
    await b.lib().flush();
    expect(stored()).toHaveLength(1);
    expect(stored()[0].text).toContain('# last words');
    expect([...s.local.keys()].filter((k) => k.includes('unsaved'))).toEqual([]);
  });
});
