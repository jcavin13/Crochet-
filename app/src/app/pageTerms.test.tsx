// The Settings choice is the language of every new pattern; a page's own switch holds until that choice changes (F1).
import { beforeEach, describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { setPageTerms, useSettings } from '@/store';
import { pageTermsOf, TermsSwitch } from './pageTerms';

const at = (page: string, kept?: 'US' | 'UK') => pageTermsOf(useSettings.getState(), page, kept);
beforeEach(() => useSettings.setState({ terms: 'US', pageTerms: undefined, termsChosen: undefined }));

describe('the terms of a designer', () => {
  it('follow Settings', () => {
    expect(at('hats')).toBe('US');
    useSettings.getState().set({ terms: 'UK' });
    expect(at('hats')).toBe('UK'); expect(at('shawls', 'US')).toBe('UK');
  });
  it('a switch that was moved holds for its page only, until Settings changes', () => {
    setPageTerms('hats', 'UK');
    expect([at('hats'), at('shawls')]).toEqual(['UK', 'US']);
    // something else is chosen in Settings, or the same terms again: it stays
    useSettings.getState().set({ theme: 'dark' }); useSettings.getState().set({ terms: 'US' });
    expect(at('hats')).toBe('UK');
    useSettings.getState().set({ terms: 'UK' }); setPageTerms('hats', 'US');
    expect([at('hats'), at('shawls')]).toEqual(['US', 'UK']);
    useSettings.getState().set({ terms: 'US' }); useSettings.getState().set({ terms: 'UK' });
    expect(at('hats')).toBe('UK');
  });
  it('UK chosen on a page before the designers followed Settings counts until Settings changes', () => {
    expect(at('shawls', 'UK')).toBe('UK');
    setPageTerms('shawls', 'US'); expect(at('shawls', 'UK')).toBe('US');
    useSettings.getState().set({ terms: 'UK' }); useSettings.getState().set({ terms: 'US' });
    expect(at('shawls', 'UK')).toBe('US'); expect(at('names', 'UK')).toBe('US');
  });
  it('one switch, the same everywhere', () => {
    const t = renderToStaticMarkup(<TermsSwitch page="hats" value="UK" />);
    expect(t).toContain('Pattern written in'); expect(t).toMatch(/aria-checked="true"[^>]*>(?:<[^>]*>)*UK terms/);
  });
});
