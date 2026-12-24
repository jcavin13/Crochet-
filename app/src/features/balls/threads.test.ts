// Colours go by one list (threads.ts), so that a second colour is one more line there.
import { describe, expect, it, vi } from 'vitest';
import type { BallColor, BallDesign } from '@/core/ball';

type Two = BallDesign & { second?: BallColor };
const RED: BallColor = { name: 'Holly red', hex: '#a83232' }, PLUM: BallColor = { name: 'Plum', hex: '#7b4a68' };

describe('one colour', () => {
  it('every ball has it, and its hue does not make another ball', async () => {
    const { THREADS, inksOf } = await import('./threads'), { keyOf } = await import('./key'), { BALL_STYLES } = await import('@/core/ball'), d = BALL_STYLES[0].design;
    expect(THREADS.map((t) => t.key)).toEqual(['color']); expect(inksOf(d)).toEqual([{ mark: 'A', color: d.color }]); expect(keyOf({ ...d, color: RED })).toBe(keyOf(d));
  });
});

describe('with a second colour in the list', () => {
  it('it is chosen, kept, stored and shown like the first, for the ideas that can have it', async () => {
    vi.resetModules();
    vi.doMock('./threads', async (orig) => { const real = await orig<typeof import('./threads')>(), THREADS = [...real.THREADS, { key: 'second', mark: 'B', label: 'Second colour', ideas: ['scales'] }] as unknown as typeof real.THREADS;
      return { ...real, THREADS, inksOf: (d: BallDesign) => THREADS.flatMap((t) => { const c = d[t.key]; return c ? [{ mark: t.mark, color: c }] : []; }), eachColor: (d: BallDesign, to: (c: BallColor, t: (typeof THREADS)[number]) => BallColor) => { const n = { ...d }; for (const t of THREADS) { const c = n[t.key]; if (c) n[t.key] = to(c, t); } return n; } }; });
    try {
      const { keyOf } = await import('./key'), S = await import('./state'), { inksOf } = await import('./threads'), { ballStyle, dressText } = await import('@/core/ball'), { Controls } = await import('./Controls'), { renderToStaticMarkup } = await import('react-dom/server'), { createElement } = await import('react');
      const cone: Two = { ...ballStyle('fir-cone')!.design, second: RED }, s0 = S.withStyle(S.initialBallsState(), ballStyle('fir-cone')!), show = (s: typeof s0) => renderToStaticMarkup(createElement(Controls, { state: s, commit: () => {}, barred: () => false })).replace(/<[^>]*>/g, ' ');
      expect(inksOf(cone).map((i) => i.color.name)).toEqual(['Ecru', 'Holly red']); expect(keyOf(cone)).not.toBe(keyOf(s0.design)); expect(keyOf({ ...cone, second: PLUM } as Two)).toBe(keyOf(cone));
      const s = S.change(s0, { second: RED } as Partial<BallDesign>); expect((s.design as Two).second).toEqual(RED); expect(S.keepOf(s)).toEqual({ second: RED }); expect(S.cleanBallsState(JSON.parse(JSON.stringify(s)))).toEqual(s);
      expect(show(s0)).toContain('Add: second colour'); expect(show(s)).toContain('Without it'); expect(show(S.initialBallsState())).not.toMatch(/second colour/i);
      expect((S.designOf(S.change(s, { second: { name: ' ', hex: '#7b4a68' } } as Partial<BallDesign>)) as Two).second?.name).toBe('Colour B');
      expect(dressText('title: a\ncolors: A x #000000; B y #111111\n', cone)).toBe(`title: Fir cone\ncolors: A Ecru ${cone.color.hex}; B Holly red #a83232\n`);
    } finally { vi.doUnmock('./threads'); vi.resetModules(); }
  });
});
