import { describe, expect, it } from 'vitest';
import { RANDOM_LATEST } from '@/core/edging';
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
    expect(RANDOM_LATEST).toBe(6);
    expect(s.spec.seedVersion).toBe(6);
    expect(s.spec.gen).toBe(3);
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
  it('keeps a crosswise shape and a crosswise insertion; drops an unknown shape', () => {
    const shell = { ...initialState, mode: 'build' as const, spec: { ...initialState.spec, crosswise: { band: 'solid' as const, size: 5, fan: 7, loop: 5, shape: 'fan2' as const } } };
    expect(migrateState(JSON.parse(JSON.stringify(shell)))).toEqual(shell);
    const ins = { ...initialState, mode: 'build' as const, spec: { ...initialState.spec, kind: 'insertion' as const, crosswise: { band: 'vstitch' as const, size: 2, fan: 7, loop: 5 } } };
    expect(migrateState(JSON.parse(JSON.stringify(ins))).spec.crosswise).toEqual(ins.spec.crosswise);
    expect(migrateState({ ...shell, spec: { ...shell.spec, crosswise: { ...shell.spec.crosswise, shape: 'wave' } } }).spec.crosswise).toBeUndefined();
  });
});

describe('edging designer state, round 5', () => {
  it('keeps the generator version of a saved design; drops a bad one', () => {
    const old = { ...initialState, mode: 'build' as const, spec: { ...initialState.spec, length: { mode: 'frame' as const, widthCm: 20, heightCm: 15 } } };
    expect(migrateState(JSON.parse(JSON.stringify(old))).spec.gen).toBeUndefined();
    const g2 = { ...old, spec: { ...old.spec, gen: 2 } };
    expect(migrateState(JSON.parse(JSON.stringify(g2)))).toEqual(g2);
    expect(migrateState({ ...g2, spec: { ...g2.spec, gen: 'x' } }).spec.gen).toBeUndefined();
  });
});
