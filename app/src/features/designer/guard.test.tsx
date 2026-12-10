// A design the generator cannot make must not crash the designer page (the state is saved, so a
// crash would repeat on every visit). The generator is mocked to throw for one seed: the designer
// must still draw its controls with a notice, and a new seed must draw normally again.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import type { ReactElement } from 'react';
import { guarded } from './guard';

const BAD_SEED = 13;

vi.mock('./state', async (orig) => {
  const real = await orig<typeof import('./state')>();
  return {
    ...real,
    compute: (state: Parameters<typeof real.compute>[0], cat: Parameters<typeof real.compute>[1]) => {
      if (state.mode === 'random' && state.random.seed === BAD_SEED) throw new Error('mock generator failure');
      return real.compute(state, cat);
    },
  };
});
vi.mock('./mandala/state', async (orig) => {
  const real = await orig<typeof import('./mandala/state')>();
  return {
    ...real,
    surpriseSpec: (state: Parameters<typeof real.surpriseSpec>[0]) => {
      if (state.seed === BAD_SEED) throw new Error('mock generator failure');
      return real.surpriseSpec(state);
    },
  };
});

const html = (el: ReactElement) => renderToStaticMarkup(<MemoryRouter>{el}</MemoryRouter>);
const errorSpy = () => vi.spyOn(console, 'error').mockImplementation(() => {});

describe('guarded', () => {
  afterEach(() => vi.restoreAllMocks());
  it('returns the value, or the fallback with the error message', () => {
    errorSpy();
    expect(guarded(() => 1, () => 2)).toEqual({ value: 1 });
    expect(guarded(() => { throw new Error('boom'); }, () => 2)).toEqual({ value: 2, error: 'boom' });
  });
  it('lets a failing fallback through to the route error boundary', () => {
    errorSpy();
    expect(() => guarded(() => { throw new Error('a'); }, () => { throw new Error('b'); })).toThrow('b');
  });
});

describe('a seed the generator cannot make', () => {
  afterEach(() => vi.restoreAllMocks());

  it('doily: the controls stay, with a notice, and a new seed recovers', async () => {
    errorSpy();
    const { DoilyDesigner } = await import('./DoilyDesigner');
    const { initialState } = await import('./state');
    const at = (seed: number) => ({ ...initialState, mode: 'random' as const, random: { ...initialState.random, seed } });
    const bad = html(<DoilyDesigner state={at(BAD_SEED)} setState={() => {}} kindSwitch={null} />);
    expect(bad).toContain('This design could not be made. Try another variation.');
    expect(bad).toContain('mock generator failure');
    expect(bad).toContain('Another variation');
    expect(bad).toContain('Fewer repeats');
    expect(bad).toContain('Save');
    const good = html(<DoilyDesigner state={at(BAD_SEED + 1)} setState={() => {}} kindSwitch={null} />);
    expect(good).not.toContain('This design could not be made');
    expect(good).toContain('Fewer repeats');
  });

  it('mandala: the controls stay, with a notice, and a new seed recovers', async () => {
    errorSpy();
    const { default: MandalaDesigner } = await import('./mandala/MandalaDesigner');
    const { initialMandala } = await import('./mandala/state');
    const at = (seed: number) => ({ ...initialMandala, mode: 'random' as const, seed });
    const bad = html(<MandalaDesigner state={at(BAD_SEED)} setState={() => {}} kindSwitch={null} />);
    expect(bad).toContain('This design could not be made. Try another variation.');
    expect(bad).toContain('Another variation');
    expect(bad).toContain('Fewer repeats');
    const good = html(<MandalaDesigner state={at(BAD_SEED + 1)} setState={() => {}} kindSwitch={null} />);
    expect(good).not.toContain('This design could not be made');
    expect(good).toContain('Fewer repeats');
  });
});
