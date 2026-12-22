// Issue C8: "Back up everything" and its restore, which adds and never replaces or deletes.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { restoredWords } from '@/features/about/BackupCard';
import { openTab, sharedStorage, type Shared } from './testTabs';

let s: Shared;
beforeEach(() => { s = sharedStorage(); vi.spyOn(console, 'warn').mockImplementation(() => {}); });
afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); vi.resetModules(); });
const rec = (id: string, text: string, updatedAt = 1) => ({ id, title: 'Doily', text, createdAt: 1, updatedAt, origin: 'user' });
const pos = (patternId: string, nodeIndex: number) => ({ v: 2, patternId, nodeIndex, nodeCount: 9, history: [], roundTimes: {}, notes: { 0: `note ${nodeIndex}` }, anchor: {}, updatedAt: nodeIndex });
const tally = { v: 1, counters: [{ id: 'c1', name: 'Rows', value: 4 }], active: 'c1', history: [] };
function fill(x: Shared) {
  x.patterns.map.set('pattern:a', rec('a', 'title: Doily\n# a'));
  x.patterns.map.set('pattern:b', rec('b', 'title: Doily\n# b'));
  x.state.map.set('counter:a', pos('a', 3));
  x.state.map.set('counter:index', { a: { id: 'a', title: 'Doily', where: 'Rnd 1', fraction: 0.3, updatedAt: 3 } });
  x.state.map.set('counter:tally', tally);
  x.state.map.set('yarn:mine', [{ id: 'y', label: 'Wool' }]);
  x.state.map.set('motif:mine', [{ id: 'm', title: 'M', text: 'x', shape: 'square', edge: {} }]);
  x.state.map.set('designer:state', { v: 2, kind: 'doily' });
  x.local.set('crochet-tools:settings', JSON.stringify({ theme: 'dark', terms: 'UK' }));
}
const backupOf = async (x: Shared) => (await (await openTab(x)).backup.backupFile(Date.UTC(2026, 11, 12, 12))).content;

describe('backup', () => {
  it('restored on an empty device gives back everything, and a second time changes nothing', async () => {
    fill(s);
    const file = await backupOf(s);
    const to = sharedStorage();
    const t = await openTab(to);
    const r = await t.backup.restoreBackup(t.backup.parseBackup('b.json', file));
    expect(r).toMatchObject({ added: 2, copies: 0, same: 0, unreadable: 0, stored: true });
    expect(to.patterns.map).toEqual(s.patterns.map);
    expect(to.state.map).toEqual(s.state.map);
    expect(t.settings()).toMatchObject({ theme: 'dark', terms: 'UK' });
    const before = JSON.stringify([[...to.patterns.map], [...to.state.map]]);
    expect(await t.backup.restoreBackup(t.backup.parseBackup('b.json', file))).toMatchObject({ added: 0, copies: 0, same: 2, others: [] });
    expect(JSON.stringify([[...to.patterns.map], [...to.state.map]])).toBe(before);
  });

  it('restored over newer work: what is here stays, the backup’s versions are added beside it', async () => {
    fill(s);
    const file = await backupOf(s);
    s.patterns.map.set('pattern:a', rec('a', 'title: Doily\n# newer', 9));
    s.patterns.map.set('pattern:c', rec('c', '# only here'));
    s.state.map.set('counter:a', pos('a', 8));
    s.state.map.set('yarn:mine', [{ id: 'y', label: 'Wool', ballGrams: 50 }, { id: 'z', label: 'Here' }]);
    s.state.map.set('designer:state', { v: 2, kind: 'mandala' });
    s.local.set('crochet-tools:settings', JSON.stringify({ theme: 'light' }));
    const t = await openTab(s);
    for (const round of [1, 2]) {
      const r = await t.backup.restoreBackup(t.backup.parseBackup('b.json', file));
      expect(r.copies).toBe(round === 1 ? 1 : 0);
      expect(s.patterns.map.size).toBe(4);
    }
    expect((s.patterns.map.get('pattern:a') as { text: string }).text).toContain('# newer');
    const copy = [...s.patterns.map.values()].find((x) => (x as { title: string }).title === 'Doily (from backup)') as { id: string; text: string };
    expect(copy.text).toContain('# a');
    expect(s.state.map.get('counter:a')).toMatchObject({ nodeIndex: 8, notes: { 0: 'note 8' } });
    expect(s.state.map.get(`counter:${copy.id}`)).toMatchObject({ nodeIndex: 3, patternId: copy.id });
    expect((s.state.map.get('yarn:mine') as { label: string }[]).map((y) => y.label)).toEqual(['Wool', 'Here', 'Wool (from backup)']);
    expect(s.state.map.get('designer:state')).toEqual({ v: 2, kind: 'mandala' });
    expect(t.settings()).toMatchObject({ theme: 'light', terms: 'UK' });
  });

  it('holds what is still unsaved, and damaged items as they were found', async () => {
    fill(s);
    s.patterns.map.set('pattern:bad', { title: 'Lost', text: 7 });
    const t = await openTab(s);
    await t.state.loadPersistent('counter:tally', tally);
    s.full = true;
    t.lib().setText('a', 'title: Doily\n# unsaved');
    await t.state.setPersistent('counter:tally', { ...tally, counters: [{ id: 'c1', name: 'Rows', value: 5 }] });
    const b = JSON.parse((await t.backup.backupFile()).content);
    expect(b.patterns.find((x: { id: string }) => x.id === 'a').text).toContain('# unsaved');
    expect(b.state['counter:tally'].counters[0].value).toBe(5);
    expect(b.damaged).toEqual({ 'pattern:bad': { title: 'Lost', text: 7 } });
  });

  it('says so when the device refuses to store it', async () => {
    fill(s);
    const file = await backupOf(s);
    const to = sharedStorage();
    const t = await openTab(to);
    to.full = true;
    const r = await t.backup.restoreBackup(t.backup.parseBackup('b.json', file));
    expect(r.stored).toBe(false);
    expect(restoredWords(r)[0]).toMatch(/refused to store/);
  });

  it('a file that is not a backup is refused in plain words; bad items in one are left out', async () => {
    const t = await openTab(s);
    const parse = (x: unknown) => () => t.backup.parseBackup('f.json', typeof x === 'string' ? x : JSON.stringify(x));
    expect(parse('{')).toThrow('f.json cannot be read. It may be incomplete, or not a backup made here.');
    expect(parse({ a: 1 })).toThrow('f.json is not a backup made by this app.');
    expect(parse({ format: 'crochet-pattern' })).toThrow(/single pattern.*Library/);
    expect(parse({ format: 'crochet-tools-backup', version: 2, patterns: [], state: {} })).toThrow(/newer version/);
    const r = await t.backup.restoreBackup(parse({ format: 'crochet-tools-backup', version: 1, patterns: [null, { text: 7 }, rec('a', 'x')], state: { 'yarn:mine': 'x', 'counter:a': null }, settings: { theme: 'purple' } })());
    expect(r).toMatchObject({ added: 1, unreadable: 3 });
    expect(t.settings().theme).toBe('system');
    expect(s.state.map.has('yarn:mine')).toBe(false);
  });
});
