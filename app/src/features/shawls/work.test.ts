/** The work behind the page: what the worker answers, and the trial on the board, which is worked out once and is the app's own Blocked view. */
import { describe, expect, it } from 'vitest';
import { compilePattern } from '@/core/notation';
import { liesFlat, paramsOf, planShawl, settled, shawlWord, STYLES, tryOut, type ShawlDesign } from '@/core/shawl';
import { nearness } from './OnBoard';
import { startTrial } from './trial';
import { dressed, freshSeed, remember, retold } from './useShawl';
import { asksFirst } from './Stage';
import { answer, quickOf } from './work';

const small: ShawlDesign = { title: 'Test', shape: 'triangle', idea: 'clusters', form: 0, border: 'shells', yarn: 'worsted', size: 'small', cm: 75, colors: [{ name: 'Ink', hex: '#34435e' }] };

describe('the worker', () => {
  it('plans, says which widths there are, draws a surprise, and says plainly what cannot be', () => {
    const p = answer({ kind: 'plan', design: small }); if (!p.ok || !p.plan) throw new Error('no plan'); expect(structuredClone(p)).toEqual(p); expect(p.plan.sheet.text).toBe(planShawl(small).text); expect(p.plan.sketch.inks).toHaveLength(1);
    const w = answer({ kind: 'steps', design: { ...small, shape: 'crescent' } }); expect(w.ok && w.steps!.length).toBeGreaterThan(20);
    const s = answer({ kind: 'surprise', seed: 5, keep: { yarn: 'worsted', cm: 80 } }); expect(s.ok && s.plan!.sheet.design).toMatchObject({ seed: 5, yarn: 'worsted', cm: 80 }); expect(s.ok && s.plan!.sheet.design.title.split(' ')[0]).toBe(shawlWord(5));
    expect(answer({ kind: 'plan', design: { ...small, idea: 'pineapples' } })).toEqual({ ok: false, message: 'There is no pineapples triangle.' });
  });
});

describe('the trial', () => {
  it('comes to the very places and verdict of the core, tells how far it is, and can be stopped', async () => {
    const plan = planShawl(small), k = remember(quickOf(plan)), steps: number[] = [], f = await new Promise<Parameters<Parameters<typeof startTrial>[2]['onDone']>[0]>((done, no) => { startTrial(k.pattern.graph, k.params, { onProgress: (x) => steps.push(x), onDone: done, onError: (m) => no(new Error(m)) }, false); });
    const { plan: core, blocked } = tryOut(plan), one = settled(k.sheet, f.block!.flat!); expect(one.verdict).toEqual(core.verdict); expect(one.size).toEqual(core.size); expect(one.text).toBe(core.text); expect(liesFlat(one)).toBe(true); expect(Array.from(f.positions.slice(0, 3000))).toEqual(Array.from(Float32Array.from(blocked.positions).slice(0, 3000)));
    // (more than the first word: it is asked again and again)
    expect(steps.length).toBeGreaterThan(1); for (const x of steps) { expect(x).toBeGreaterThanOrEqual(0); expect(x).toBeLessThanOrEqual(1); }
    let after = 0; const stop = startTrial(k.pattern.graph, k.params, { onProgress: () => after++, onDone: () => after++, onError: () => after++ }, false); stop(); await new Promise((r) => setTimeout(r, 60)); expect(after).toBe(0);
  }, 120_000);
});

describe('what is remembered', () => {
  it('another name or other colours need no new work: the text is the one that would be written', () => {
    for (const d of [small, STYLES.find((s) => s.id === 'market-day')!]) { const other = { ...d, title: 'For $& Mum', colors: d.colors.map((c, k) => ({ name: `Wool ${'xyz'[k]}`, hex: `#11223${k}` })) }, k = remember(quickOf(planShawl(d))), x = dressed(k, other); expect(x.sheet.text).toBe(planShawl(other).text); expect(x.pattern).toBe(k.pattern); expect(compilePattern(x.sheet.text).pattern!.meta.title).toBe('For $& Mum'); expect(remember(quickOf(planShawl(d))).pattern).toBe(k.pattern); expect(dressed(k, k.sheet.design)).toBe(k); }
    expect(retold('title: A\ncolors: A x #000000\n\nRow 1 (A): mr.', { title: 'B', colors: [{ name: 'y', hex: '#ffffff' }] })).toBe('title: B\ncolors: A y #ffffff\n\nRow 1 (A): mr.');
  });
  it('no two of the last twelve surprises begin with the same word', () => { let n = 0; const next = () => (n += 1) >> 1, all = Array.from({ length: 60 }, () => shawlWord(freshSeed(next))); for (let k = 0; k < all.length; k++) expect(all.slice(Math.max(0, k - 11), k)).not.toContain(all[k]); });
  it('a phone is asked before very many stitches are drawn, a computer never', () => { expect(asksFirst(29_000, true)).toBe(true); expect(asksFirst(14_000, true)).toBe(false); expect(asksFirst(29_000, false)).toBe(false); });
  it('the camera stands so near that the shawl fills the stage, and never further off than usual', () => { expect(nearness({ span: 150, depth: 75, rise: 0, neck: 0 })).toBeLessThan(0.62); expect(nearness({ span: 150, depth: 40, rise: 20, neck: 2 })).toBeGreaterThan(0.4); expect(nearness({ span: 80, depth: 90, rise: 0, neck: 0 })).toBeLessThanOrEqual(1); expect(paramsOf(small).id).toBe('worsted-4_5.0mm'); });
});
