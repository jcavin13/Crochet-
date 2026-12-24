// Undo for a page whose design is one value: the steps themselves (the hook around them only keeps them).
import { describe, expect, it } from 'vitest';
import { listOnly, stepBack, stepOn, stepped, type Steps } from './useUndo';

const none: Steps<number> = { past: [], future: [] };
describe('undo and redo of a whole page', () => {
  it('goes back and on through every change, and a new change drops what was undone', () => {
    let h = stepped(stepped(none, 1, false), 2, false); expect(h).toEqual({ past: [1, 2], future: [] });
    const a = stepBack(h, 3)!; expect(a.to).toBe(2); expect(a.h).toEqual({ past: [1], future: [3] });
    const b = stepBack(a.h, a.to)!; expect(b.to).toBe(1); expect(stepBack(b.h, b.to)).toBeNull();
    const c = stepOn(b.h, b.to)!; expect(c.to).toBe(2); expect(stepOn(c.h, c.to)!.to).toBe(3); expect(stepOn(h, 3)).toBeNull();
    h = stepped(a.h, a.to, false); expect(h).toEqual({ past: [1, 2], future: [] });
  });
  it('changes that belong together are one step, the first one is always a step', () => { expect(stepped(none, 1, true).past).toEqual([1]); expect(stepped({ past: [1], future: [] }, 2, true).past).toEqual([1]); });
  it('keeps sixty steps', () => { let h = none; for (let i = 0; i < 80; i++) h = stepped(h, i, false); expect(h.past).toHaveLength(60); expect(h.past[0]).toBe(20); });
  it('opening the list of premade designs is no step, picking one is', () => {
    const s = { mode: 'build', a: 1 }; expect(listOnly(s, { mode: 'presets', a: 1 })).toBe(true); expect(listOnly({ mode: 'presets', a: 1 }, s)).toBe(true);
    expect(listOnly(s, { mode: 'presets', a: 2 })).toBe(false); expect(listOnly(s, { mode: 'random', a: 1 })).toBe(false); expect(listOnly(s, s)).toBe(false);
  });
});
