// Typing into an example while its copy is on the way (app pass 2026-12-11): every keystroke lands
// in one copy. The same in a real browser: scripts/typing-check.mjs.
import { beforeEach, describe, expect, it } from 'vitest';
import { builtinById, fixtures } from '@/app/builtins';
import { useLibrary } from '@/store/library';
import { shownId, storeEdit, type Fork } from './fork';

const example = fixtures.find((f) => f.slug === 'simple_doily')!;
const find = (id: string) => builtinById[id] ?? useLibrary.getState().records[id];

/** The Editor's text box: each key edits the text on screen; the route arrives after `lag` keys. */
function type(keys: string, lag: number) {
  let route = example.id;
  let fork: Fork | null = null;
  [...keys].forEach((k, i) => {
    if (i === lag && fork) route = fork.to;
    const rec = find(shownId(route, fork)!);
    fork = storeEdit(rec, rec.text + k) ?? fork;
  });
  return find(shownId(route, fork)!);
}

describe('typing into an example', () => {
  beforeEach(() => useLibrary.setState({ records: {}, saving: {} }));

  it('keeps every keystroke, in one copy, however late the route changes', () => {
    for (const lag of [1, 2, 5, 99]) {
      useLibrary.setState({ records: {}, saving: {} });
      const before = example.text;
      expect(type('# fast typing', lag).text, `lag ${lag}`).toBe(`${before}# fast typing`);
      expect(Object.keys(useLibrary.getState().records), `lag ${lag}`).toHaveLength(1);
      expect(find(example.id).text).toBe(before);
    }
  });

  it('shows the copy only in place of the example it was made from', () => {
    const fork = { from: 'fixture:a', to: 'p-1' };
    expect(shownId('fixture:a', fork)).toBe('p-1');
    expect(shownId('fixture:b', fork)).toBe('fixture:b');
    expect(shownId('p-1', fork)).toBe('p-1');
    expect(shownId('fixture:a', null)).toBe('fixture:a');
    expect(shownId(undefined, fork)).toBeUndefined();
  });
});
