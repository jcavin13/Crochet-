// While a mandala is being made, was stopped or cannot be made: what the page says, and that nothing may be crocheted, printed or saved.
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Made } from '../useMade';

const now = vi.hoisted(() => ({ as: {} as Record<string, unknown> }));
vi.mock('../useMade', async (orig) => {
  const real = await orig<typeof import('../useMade')>();
  return { ...real, useMade: (...a: Parameters<typeof real.useMade>): Made<unknown> => ({ value: a[3](), standIn: false, pending: false, spare: false, stopped: false, stop: () => {}, again: () => {}, ...now.as }) };
});
import MandalaDesigner from './MandalaDesigner';
import { initialMandala, type MandalaState } from './state';

const page = (as: Record<string, unknown>, p: Partial<MandalaState> = {}) => { now.as = as; return renderToStaticMarkup(<MemoryRouter><MandalaDesigner state={{ ...initialMandala, ...p }} setState={() => {}} kindSwitch={null} /></MemoryRouter>); };
const text = (html: string) => html.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ');
const off = (html: string, name: string) => { const m = [...html.matchAll(/<button\b([^>]*)>([\s\S]*?)<\/button>/g)].filter((x) => text(x[2]).trim() === name); expect(m, name).toHaveLength(1); return m[0][1].includes('disabled=""'); };
const line = (html: string) => text(html.slice(html.indexOf('class="ds-line"'), html.indexOf('class="ds-under"')));

describe('a mandala that is not there yet', () => {
  afterEach(() => { now.as = {}; });
  it('there: everything can be pressed, and nothing is said of work', () => {
    const html = page({}); for (const b of ['Crochet it', 'Print', 'Save', 'Copy']) expect(off(html, b), b).toBe(false); expect(line(html)).not.toMatch(/…/);
  });
  it.each([
    ['being made, the one before is still shown', { pending: true }, { symmetry: 12 }, 'Working it out…'],
    ['only its colours are new', { pending: true }, { colorPlan: { kind: 'gradient' as const } }, 'Writing the pattern…'],
    ['nothing made since the page was opened', { pending: true, standIn: true }, {}, 'Making your mandala…'],
    ['stopped', { stopped: true }, {}, 'An earlier design · stopped'],
    ['cannot be made', { error: 'no way' }, {}, 'New settings · cannot be made'],
  ])('%s: nothing to crochet, print or save', (_, as, p, words) => {
    const html = page(as, p); for (const b of ['Crochet it', 'Print', 'Save']) expect(off(html, b), b).toBe(true); expect(line(html)).toContain(words);
    if (!('standIn' in as)) expect(off(html, 'Copy')).toBe(true); else { expect(text(html)).not.toContain('Rnd 1'); expect(line(html)).not.toContain('cm'); }
  });
  it('a way on: make it now, undo, start over, another variation', () => {
    expect(text(page({ stopped: true }))).toMatch(/Stopped\. Your settings are kept\. What you see is an earlier design\. Make it now/);
    const bad = text(page({ error: 'no way' }, { mode: 'random' })); expect(bad).toMatch(/could not be made.*of the last design that worked.*no way.*Another variation.*Start over/);
  });
});
