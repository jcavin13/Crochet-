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
});
