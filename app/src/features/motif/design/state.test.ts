import { describe, expect, it } from 'vitest';
import { designMotif, matchEdge, MOTIF_PRESETS } from '@/core/motif';
import { paramSetById } from '@/core/params';
import { historyOf, record, redo, undo } from '@/features/designer/history';
import { removeMotif, slimMotif, upsertMotif, validMotifs } from '@/store/motifs';
import { bakeTarget, changeShape, cleanSpec, duplicateLayer, initialState, insertLayer, lockLayer, migrateState, moveLayer, removeLayer, setLayerParam } from './state';

const W = paramSetById('worsted-4_5.0mm')!;

describe('motif design state', () => {
  it('migrates: damaged or old saves fall back, unknown layers are dropped', () => {
    expect(migrateState(undefined)).toBe(initialState);
    expect(migrateState({ v: 7 })).toBe(initialState);
    expect(migrateState({ v: 1, spec: { v: 1, shape: 'blob', layers: [] } })).toBe(initialState);
    const m = migrateState({ v: 1, paramsId: 'dk-3_4.0mm', view: 'chart', spec: { v: 1, shape: 'hexagon', layers: [{ kind: 'granny-start' }, { kind: 'nonsense' }, { kind: 'granny', params: { size: 3 } }] } });
    expect(m.spec.layers.map((l) => l.kind)).toEqual(['granny-start', 'granny']);
    expect(m.view).toBe('chart');
    expect(m.paramsId).toBe('dk-3_4.0mm');
    expect(cleanSpec(MOTIF_PRESETS[0].spec)).toEqual(MOTIF_PRESETS[0].spec);
    // the generator version survives a reload (a granny octagon of generator 2 stayed generator 1 before)
    const oct = MOTIF_PRESETS.find((p) => p.id === 'granny-octagon')!.spec;
    expect(cleanSpec(JSON.parse(JSON.stringify(oct)))).toEqual(oct);
    expect(cleanSpec({ ...oct, gen: 7 })!.gen).toBeUndefined();
  });

  it('layer edits are pure', () => {
    const ls = MOTIF_PRESETS[1].spec.layers;
    expect(insertLayer(ls, 1, [{ kind: 'ridge' }])[1].kind).toBe('ridge');
    expect(removeLayer(ls, 0).length).toBe(ls.length - 1);
    expect(duplicateLayer(ls, 1).length).toBe(ls.length + 1);
    expect(moveLayer(ls, 1, 1)[2]).toBe(ls[1]);
    expect(moveLayer(ls, 0, -1)).toBe(ls);
    const locked = lockLayer(ls, 2, { corner: '2-2' });
    expect(locked[2]).toMatchObject({ locked: true, params: { corner: '2-2' } });
    expect(setLayerParam(ls, 2, 'corner', '1-2')[2].params).toEqual({ corner: '1-2' });
    expect(ls[2].params).toBeUndefined();
  });

  it('undo / redo over specs', () => {
    let h = historyOf(MOTIF_PRESETS[0].spec);
    h = record(h, MOTIF_PRESETS[1].spec);
    h = record(h, MOTIF_PRESETS[2].spec);
    h = undo(h);
    expect(h.present).toBe(MOTIF_PRESETS[1].spec);
    h = redo(h);
    expect(h.present).toBe(MOTIF_PRESETS[2].spec);
  });

  it('a shape change keeps a workable stack; a solved target is baked into layers', () => {
    const s = changeShape(MOTIF_PRESETS[0].spec, 'octagon');
    expect(s.shape).toBe('octagon');
    expect(s.repeats! % 8).toBe(0);
    expect(designMotif(s, W).extras.diagnostics).toEqual([]);
    const spec = MOTIF_PRESETS[1].spec;
    const m = matchEdge(designMotif(spec, W), { stitchesPerSide: 21 }, W);
    const baked = bakeTarget(spec, m);
    const again = designMotif(baked, W);
    expect(again.edge.stitchesPerSide).toBe(m.edge.stitchesPerSide);
    expect(again.text).toBe(m.text);
  });

  it('saved motifs: slim records, upsert by id, remove, validation', () => {
    const d = designMotif(MOTIF_PRESETS[0].spec, W);
    const { list, saved } = upsertMotif([], d, 5);
    expect(saved.id).toBeTruthy();
    expect(saved.pattern).toBeUndefined();
    expect((saved as unknown as { extras?: unknown }).extras).toBeUndefined();
    expect(saved.savedAt).toBe(5);
    const again = upsertMotif(list, { ...saved, title: 'Renamed' }, 6);
    expect(again.list.length).toBe(1);
    expect(again.list[0].title).toBe('Renamed');
    expect(removeMotif(again.list, saved.id!)).toEqual([]);
    expect(validMotifs([null, { x: 1 }, slimMotif(d)]).length).toBe(1);
  });
});
