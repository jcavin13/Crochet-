// K1 (app pass 2026-12-10): the Counter tab, tapped while on a pattern, offers that pattern on the
// counter's landing page, above the in-progress list.
import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { builtinById } from '@/app';
import { counterTabState } from '@/app/Layout';
import CounterPage, { counterOffer } from './index';

const ID = 'fixture:simple_doily';
const landing = (state?: unknown) => renderToStaticMarkup(
  <MemoryRouter initialEntries={[{ pathname: '/counter', state }]}>
    <Routes><Route path="/counter/:id?" element={<CounterPage />} /></Routes>
  </MemoryRouter>,
);

describe('K1: the Counter tab offers the pattern you were on', () => {
  it('the tab carries the pattern only from a pattern page', () => {
    expect(counterTabState('counter', true, ID)).toEqual({ fromPattern: ID });
    expect(counterTabState('counter', false, ID)).toBeUndefined();
    expect(counterTabState('home', true, ID)).toBeUndefined();
    expect(counterTabState('counter', true, undefined)).toBeUndefined();
  });

  it('"Count this pattern", or "Carry on counting" with where you are', () => {
    expect(counterOffer(ID, 'Simple doily', {})).toEqual({ id: ID, label: 'Count this pattern: Simple doily' });
    const index = { [ID]: { id: ID, title: 'Simple doily', fraction: 0.4, where: 'Rnd 3 · 4 / 12', updatedAt: 0, finished: false } };
    expect(counterOffer(ID, 'Simple doily', index)).toEqual({ id: ID, label: 'Carry on counting: Simple doily', where: 'Rnd 3 · 4 / 12' });
    expect(counterOffer(ID, 'Simple doily', { [ID]: { ...index[ID], finished: true } }).label).toBe('Count this pattern: Simple doily');
  });

  it('the landing page shows the offer above the in-progress list, and nothing without it', () => {
    const title = builtinById[ID].title;
    const html = landing({ fromPattern: ID });
    expect(html).toContain('data-testid="ctr-offer"');
    expect(html).toContain(`Count this pattern: ${title}`);
    expect(html.indexOf('ctr-offer')).toBeLessThan(html.indexOf('Continue where you left off'));
    expect(landing()).not.toContain('ctr-offer');
    expect(landing({ fromPattern: 'fixture:no_such_pattern' })).not.toContain('ctr-offer');
  });
});
