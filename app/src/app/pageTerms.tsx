// The language of the patterns a designer writes (F1; features/README.md "Stitch terms"): the Settings choice, unless the person moved
// the switch on that page; it then stays where it was put, for that page, until the choice in Settings changes. Every designer takes its
// terms from here, writes its pattern in US terms and shows, copies, prints and saves it through `designInTerms` (core/notation) or its own `inTerms`.
import { useCallback, useMemo } from 'react';
import { copyIn, designInTerms } from '@/core/notation';
import { setPageTerms, useSettings, type Settings, type Terms } from '@/store';
import { SegmentedControl } from '@/ui';

/**
 * The terms for the patterns of a designer. `kept`: what the page's own state says, from before the designers followed Settings. UK there
 * was chosen by the person (every page began with US) and counts until the terms are chosen in Settings.
 */
export function pageTermsOf(s: Pick<Settings, 'terms' | 'pageTerms' | 'termsChosen'>, page: string, kept?: Terms): Terms {
  return s.pageTerms?.[page] ?? (kept === 'UK' && !s.termsChosen ? 'UK' : s.terms);
}
export const usePageTerms = (page: string, kept?: Terms): Terms => useSettings((s) => pageTermsOf(s, page, kept));

/** The page's state with the terms to use now in the place of the ones stored with it. */
export function useInPageTerms<S extends { terms: Terms }>(page: string, state: S): S {
  const terms = usePageTerms(page, state.terms);
  return useMemo(() => (state.terms === terms ? state : { ...state, terms }), [state, terms]);
}

/** A designer's pattern (written in US terms) in the terms of its page. */
export function useDesignText(text: string, terms: Terms): string {
  return useMemo(() => designInTerms(text, terms), [text, terms]);
}

/** For a line taken out of a designer's pattern, or a sentence that goes with it: the stitch names in the terms of the page. */
export function usePageWords(page: string): (text: string) => string {
  const terms = usePageTerms(page);
  return useCallback((text: string) => copyIn(text, terms), [terms]);
}

const OPTIONS: { value: Terms; label: string }[] = [{ value: 'US', label: 'US terms' }, { value: 'UK', label: 'UK terms' }];
/** The switch every designer has beside its written pattern. */
export function TermsSwitch({ page, value, label = 'Pattern written in' }: { page: string; value: Terms; label?: string }) {
  return <SegmentedControl<Terms> label={label} value={value} onChange={(t) => setPageTerms(page, t)} options={OPTIONS} />;
}
