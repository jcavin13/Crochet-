// Seed contract (decision 65): a layout project keeps the pattern text it was written with. An older
// project (saved before projects kept their text) still loads; it gets its text on first open.
import { describe, expect, it } from 'vitest';
import { DEFAULT_SPEC } from './spec';
import { freezeProjectText, keptProjectText, migratePlanner, newProject, type LayoutProject } from './state';

const p0: LayoutProject = { ...newProject(DEFAULT_SPEC, 'lp-1'), updated: 5, ticks: { a: 2 } };

describe('layout projects keep their pattern text', () => {
  it('an older project without a kept text still loads, unchanged', () => {
    const old = JSON.parse(JSON.stringify({ v: 1, projects: [p0], current: 'lp-1', step: 2 }));
    const s = migratePlanner(old);
    expect(s.projects[0].frozen).toBeUndefined();
    expect(s.projects[0].ticks).toEqual({ a: 2 });
    expect(s.projects[0].spec).toEqual(DEFAULT_SPEC);
  });

  it('first open keeps the text; a later planner writing differently does not replace it', () => {
    const p1 = freezeProjectText(p0, 'k1', 'TEXT v1', 10);
    expect(p1.frozen).toEqual({ text: 'TEXT v1', key: 'k1', at: 10 });
    expect(freezeProjectText(p1, 'k1', 'TEXT v2', 20)).toBe(p1);
    expect(keptProjectText(p1, 'k1', 'TEXT v2')).toEqual({ text: 'TEXT v1', differs: true });
    expect(keptProjectText(p1, 'k1', 'TEXT v1')).toEqual({ text: 'TEXT v1', differs: false });
  });

  it('a project the person edits (new inputs) is written afresh', () => {
    const p1 = freezeProjectText(p0, 'k1', 'TEXT v1', 10);
    expect(keptProjectText(p1, 'k2', 'EDITED')).toEqual({ text: 'EDITED', differs: false });
    expect(freezeProjectText(p1, 'k2', 'EDITED', 30).frozen).toEqual({ text: 'EDITED', key: 'k2', at: 30 });
  });

  it('the kept text survives a save and reload; a damaged one is dropped, not the project', () => {
    const p1 = freezeProjectText(p0, 'k1', 'TEXT v1', 10);
    const back = migratePlanner(JSON.parse(JSON.stringify({ v: 1, projects: [p1, { ...p0, id: 'lp-2', frozen: { text: 3 } }], current: 'lp-1', step: 0 })));
    expect(back.projects[0].frozen).toEqual({ text: 'TEXT v1', key: 'k1', at: 10 });
    expect(back.projects[1].id).toBe('lp-2');
    expect(back.projects[1].frozen).toBeUndefined();
  });
});
