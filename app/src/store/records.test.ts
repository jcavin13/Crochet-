// Issue C12 and C13: what counts as readable. Everything the app writes, or wrote in the past, is;
// a graph that leads nowhere is refused on import and shown as damaged when stored.
import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { compilePattern } from '@/core/notation';
import { pieceGraph } from '@/core/project';
import type { Pattern } from '@/app/coreApi';
import { parseImport } from './io';
import { readRecord } from './records';
import { readState } from './shared';
import { openTab, sharedStorage, type Shared } from './testTabs';
import { graphProblem } from './validGraph';

const root = fileURLToPath(new URL('../../../', import.meta.url));
const files = (dir: string, end: string) => (readdirSync(root + dir, { recursive: true }) as string[]).filter((f) => f.endsWith(end)).map((f) => `${root}${dir}/${f}`);

describe('a sound pattern graph', () => {
  it('every stored graph file of this and earlier versions is one', () => {
    const all = files('spec/fixtures', '.graph.json');
    expect(all.length).toBeGreaterThan(30);
    for (const f of all) expect(graphProblem(JSON.parse(readFileSync(f, 'utf8'))), f).toBeNull();
  });
  it('and every pattern compiled from text, whole or one piece of it', () => {
    let pieces = 0;
    for (const f of [...files('spec/fixtures', '.cro'), ...files('data/corpus', '.cro')]) {
      const { pattern } = compilePattern(readFileSync(f, 'utf8'));
      if (!pattern) continue;
      const p = JSON.parse(JSON.stringify(pattern)) as Pattern;
      expect(graphProblem(p), f).toBeNull();
      for (const piece of p.graph.pieces ?? []) {
        expect(graphProblem({ ...p, graph: pieceGraph(p.graph, piece.id) }), `${f} ${piece.name}`).toBeNull();
        pieces++;
      }
    }
    expect(pieces).toBeGreaterThan(3);
  });
});

const good = (): Record<string, any> => JSON.parse(readFileSync(`${root}spec/fixtures/chain_space_motif.graph.json`, 'utf8')); // eslint-disable-line @typescript-eslint/no-explicit-any

describe('importing a .crochet.json', () => {
  it('refuses one whose stitches lead nowhere, in plain words', () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const bad: [string, (g: ReturnType<typeof good>) => void][] = [
      ['a stitch into one that is not there', (g) => { g.graph.nodes[5].into = [{ node: 99999 }]; }],
      ['a stitch without its anchors', (g) => { delete g.graph.nodes[3].into; }],
      ['an unknown stitch', (g) => { g.graph.nodes[3].type = 'knit'; }],
      ['a round that ends beyond the last stitch', (g) => { g.graph.rounds.at(-1).last = 99999; }],
      ['a space of missing chains', (g) => { g.graph.spaces[0].chains = [-4]; }],
      ['a title that is no text', (g) => { g.meta.title = { a: 1 }; }],
      ['nodes that are no list', (g) => { g.graph.nodes = 'x'; }],
      ['no graph', (g) => { delete g.graph; }],
    ];
    for (const [what, spoil] of bad) {
      const g = good();
      delete g.notation;
      spoil(g);
      expect(() => parseImport('mine.crochet.json', JSON.stringify(g)), what).toThrow(/^mine\.crochet\.json is (damaged|not a crochet pattern)/);
    }
    vi.restoreAllMocks();
  });
  it('takes a sound one, with or without a name', () => {
    const g = good();
    expect(parseImport('mine.crochet.json', JSON.stringify(g)).graph?.graph.nodes.length ?? 1).toBeGreaterThan(0);
    delete g.notation; g.meta.title = '';
    expect(parseImport('mine.crochet.json', JSON.stringify(g))).toMatchObject({ title: 'mine', graph: { meta: { title: 'mine' } } });
  });
  it('sends a backup file to Settings', () => {
    expect(() => parseImport('b.json', JSON.stringify({ format: 'crochet-tools-backup' }))).toThrow(/Restore it in Settings/);
  });
});

describe('saved records', () => {
  const rec = { id: 'a', title: 'T', text: 'title: T\n', createdAt: 1, updatedAt: 2, origin: 'user' };
  it('one saved by any earlier version opens as it is', () => {
    for (const r of [rec, { ...rec, graph: good() }, { ...rec, origin: 'designer', design: { generator: 'doily', state: { v: 1 } } }]) expect(readRecord('pattern:a', r)).toBe(r);
  });
  it('a missing name, date or origin is filled in; without text it is damaged', () => {
    expect(readRecord('pattern:a', { text: 'title: From text\n' })).toMatchObject({ id: 'a', title: 'From text', createdAt: 0, updatedAt: 0, origin: 'user' });
    for (const r of [null, 7, 'x', [], {}, { ...rec, text: 7 }, { ...rec, graph: { format: 'crochet-pattern', meta: { title: '' }, graph: {} } }]) expect(readRecord('pattern:a', r)).toBeUndefined();
  });
  it('version 1 counter positions, yarns without a calibration and old motifs are sound', () => {
    const v1 = { v: 1, patternId: 'a', nodeIndex: 3, nodeCount: 9, history: [], roundTimes: {}, notes: {}, anchor: {} };
    expect(readState('counter:a', v1)).toEqual({ value: v1, damaged: false });
    expect(readState('yarn:mine', [{ id: 'y', label: 'Wool' }]).damaged).toBe(false);
    expect(readState('motif:mine', [{ id: 'm', title: 'M', text: 'x', shape: 'square', edge: {} }]).damaged).toBe(false);
    expect(readState('counter:tally', { v: 1, counters: [{ id: 'c1', name: 'Rows', value: 4 }], active: 'c1', history: [] }).damaged).toBe(false);
  });
});

describe('damaged things in storage', () => {
  let s: Shared;
  beforeEach(() => { s = sharedStorage(); });
  afterEach(() => { vi.unstubAllGlobals(); vi.resetModules(); });

  it('are listed beside the good ones, left as they are, and deleted only on request', async () => {
    s.patterns.map.set('pattern:ok', { id: 'ok', title: 'Fine', text: 'x', createdAt: 1, updatedAt: 1, origin: 'user' });
    s.patterns.map.set('pattern:bad', { id: 'bad', title: 'Lost', text: 7 });
    s.patterns.map.set('pattern:null', null);
    const t = await openTab(s);
    expect(Object.keys(t.lib().records)).toEqual(['ok']);
    expect(Object.keys(t.lib().damaged)).toEqual(['pattern:bad', 'pattern:null']);
    await t.lib().flush();
    expect(s.patterns.map.size).toBe(3);
    expect(await t.lib().removeDamaged('pattern:bad')).toBe(true);
    expect([...s.patterns.map.keys()]).toEqual(['pattern:ok', 'pattern:null']);
  });

  it('the readable yarns are shown, and the damaged list is kept aside before anything is written', async () => {
    const raw = [{ id: 'y', label: 'Good' }, { nonsense: true }];
    s.state.map.set('yarn:mine', raw);
    const { state, status } = await openTab(s);
    await state.loadPersistent('yarn:mine', []);
    expect(state.getPersistent('yarn:mine', [])).toEqual([raw[0]]);
    expect(status().notes).toMatchObject([{ kind: 'set-aside' }]);
    await state.setPersistent<object[]>('yarn:mine', (l) => [...l, { id: 'z', label: 'New' }]);
    const [aside] = await state.listAside();
    expect(aside).toMatchObject({ key: 'yarn:mine', raw });
    expect(await state.removeAside(aside.id)).toBe(true);
    expect((s.state.map.get('yarn:mine') as { id: string }[]).map((y) => y.id)).toEqual(['y', 'z']);
    expect(await state.listAside()).toEqual([]);
  });
});
