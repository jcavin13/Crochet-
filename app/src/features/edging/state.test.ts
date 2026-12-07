import { describe, expect, it } from 'vitest';
import { initialState, migrateState, surprise } from './state';

describe('edging designer state', () => {
  it('migrates junk to the initial state', () => {
    expect(migrateState(undefined)).toEqual(initialState);
    expect(migrateState({ spec: { kind: 'x', body: [{ kind: 'nope' }] }, paramsId: 'nope' }).spec.body).toEqual([]);
  });
  it('keeps a valid spec', () => {
    const s = surprise(initialState, 7);
    expect(migrateState(JSON.parse(JSON.stringify(s)))).toEqual(s);
    expect(s.mode).toBe('random');
  });
  it('"Surprise me" draws from the latest version; a stored version-1 design is kept as it was', () => {
    const s = surprise(initialState, 7);
    expect(s.spec.seedVersion).toBe(2);
    const v1 = { ...initialState, spec: { ...initialState.spec, seed: 7 } };
    expect(migrateState(JSON.parse(JSON.stringify(v1))).spec.seedVersion).toBeUndefined();
  });
  it('keeps frames, crosswise edgings and the arch heading; drops a bad crosswise', () => {
    const frame = { ...initialState, mode: 'build' as const, spec: { ...initialState.spec, heading: 'arches' as const, length: { mode: 'frame' as const, widthCm: 20, heightCm: 15 } } };
    expect(migrateState(JSON.parse(JSON.stringify(frame)))).toEqual(frame);
    const cross = { ...initialState, mode: 'build' as const, spec: { ...initialState.spec, crosswise: { band: 'mesh' as const, size: 2, fan: 7, loop: 5, picots: true } } };
    expect(migrateState(JSON.parse(JSON.stringify(cross)))).toEqual(cross);
    expect(migrateState({ ...cross, spec: { ...cross.spec, crosswise: { band: 'lace', size: 2, fan: 7, loop: 5 } } }).spec.crosswise).toBeUndefined();
  });
});
