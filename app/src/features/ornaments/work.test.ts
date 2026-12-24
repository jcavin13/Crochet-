// What is asked of the worker, answered in place: the same as the page gets.
import { describe, expect, it } from 'vitest';
import { FORM_STYLES, nameWord, planForm, type FormDesign } from '@/core/form';
import { besides, dressed, freshSeed } from './useForm';
import { keyOf } from './state';
import { answer } from './work';

const d = FORM_STYLES.find((s) => s.id === 'garland-tree')!.design, bad: FormDesign = { ...d, shape: 'lantern', idea: 'belt', order: 3, size: { around: 230, high: 50 } };
describe('the work', () => {
  it('a sketch, a plan, and whether something can be made', () => {
    const s = answer({ kind: 'sketch', design: d }), p = answer({ kind: 'plan', design: d }); if (!s.ok || !p.ok) throw new Error('no answer'); expect(s.plan!.pieces[0].size).toBe(1); expect(p.plan!.text).toBe(planForm(d).text);
    expect(answer({ kind: 'can', design: d })).toEqual({ ok: true, plan: null, can: true }); expect(answer({ kind: 'can', design: bad })).toEqual({ ok: true, plan: null, can: false }); expect(answer({ kind: 'plan', design: bad })).toEqual({ ok: false, message: expect.stringMatching(/^This cannot be worked out in this size\./) });
  });
  it('a surprise is a plan with its number', () => { const a = answer({ kind: 'surprise', seed: 2, keep: { shape: 'tree', idea: 'web' } }); expect(a.ok && a.plan!.design.seed).toBe(2); });
  it('no two surprises in a row are called the same, whatever numbers come up', () => {
    // (three words only, some of them again and again: tried first, while the page remembers no name; after the drawn ones all three may just have been used)
    let k = 0; const often = () => [5, 37, 5, 69, 6, 101, 7, 38][k++ % 8] + 32 * Math.floor(k / 24), few = Array.from({ length: 3 }, () => nameWord(freshSeed(often))); expect(new Set(few).size).toBe(3);
    const words = Array.from({ length: 200 }, () => nameWord(freshSeed(() => Math.floor(Math.random() * 1e6)))); words.forEach((w, i) => { for (let j = Math.max(0, i - 8); j < i; j++) expect(words[j]).not.toBe(w); });
  });
  it('a fault of the program is said to be one', () => { expect(answer({ kind: 'plan', design: null as never })).toEqual({ ok: false, message: expect.stringMatching(/^Something went wrong: /) }); });
  it('in other colours it is the same pattern but for its header; the choices beside a design are each another one', () => {
    const p = planForm(d), t = dressed(p, { ...d, title: 'Mine', color: { name: 'Red', hex: '#aa2222' } }); expect(t.text).toContain('title: Mine'); expect(t.text).toContain('A Red #aa2222; B'); expect(t.pieces).toBe(p.pieces);
    const near = besides(d); expect(new Set(near.map(keyOf)).size).toBeGreaterThan(15); expect(near.every((x) => x.shape === 'tree')).toBe(true);
  });
});
