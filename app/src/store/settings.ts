// App settings. Kept in localStorage (small, synchronous — the theme must be known before first paint).
import { create } from 'zustand';
import { copyIn } from '@/core/notation/copyTerms';

export type ThemePref = 'system' | 'light' | 'dark';
export type Terms = 'US' | 'UK';
/** How large the type is, on top of what the browser is set to. */
export type TextSize = 'normal' | 'large' | 'larger';

export type Settings = {
  theme: ThemePref;
  textSize?: TextSize;
  /** Terminology for displaying/printing notation (the graph is always US). */
  terms: Terms;
  /** Stitch-parameter set id from spec/stitch_params.json, or 'auto' = the pattern's `params:` header, else the default set. */
  paramsSet: string;
  /** Last pattern opened in any feature; routes without :id fall back to it. */
  lastPatternId?: string;
  /** Units for yarn amounts: metres and grams, or yards and ounces. */
  yarnUnits?: 'metric' | 'imperial';
  /** Designers whose own US/UK switch was moved since `terms` was last chosen. Every other one follows `terms` (app/pageTerms.tsx). */
  pageTerms?: Record<string, Terms>;
  /** `terms` was chosen since designers follow it: a choice kept in a page's own state from before then no longer counts. */
  termsChosen?: boolean;
};

export const SETTINGS_KEY = 'crochet-tools:settings';
export const defaultSettings: Settings = { theme: 'system', terms: 'US', paramsSet: 'auto' };

function stored(): Partial<Settings> {
  try {
    const raw = globalThis.localStorage?.getItem(SETTINGS_KEY);
    if (raw) return { ...JSON.parse(raw) };
  } catch { /* private mode, corrupt JSON */ }
  return {};
}
const load = (): Settings => ({ ...defaultSettings, ...stored() });

function save(s: Settings) {
  try { globalThis.localStorage?.setItem(SETTINGS_KEY, JSON.stringify(s)); } catch { /* ignore */ }
}

type SettingsState = Settings & { set: (patch: Partial<Settings>) => void; reset: () => void };

export const useSettings = create<SettingsState>((set, get) => ({
  ...load(),
  set: (patch) => {
    // only what is being changed: another tab may have changed the other settings since
    const { lastPatternId: _l, ...others } = stored();
    // choosing the terms for everything puts every page's own switch back to them
    const all = patch.terms !== undefined && patch.terms !== (others.terms ?? get().terms) ? { pageTerms: {}, termsChosen: true } : {};
    set({ ...others, ...all, ...patch });
    const { set: _s, reset: _r, ...data } = get();
    save(data);
  },
  reset: () => { set({ ...defaultSettings, pageTerms: undefined, termsChosen: undefined }); save(defaultSettings); },
}));

/** Move one designer's US/UK switch: it stays there until the terms are chosen anew in Settings. */
export function setPageTerms(page: string, terms: Terms) {
  const now = stored().pageTerms ?? useSettings.getState().pageTerms;
  useSettings.getState().set({ pageTerms: { ...now, [page]: terms } });
}

/** Follow the settings changed in another tab (not the pattern open there). Returns a function that stops it. */
export function syncSettings(): () => void {
  if (typeof window === 'undefined') return () => {};
  const on = (e: StorageEvent) => {
    if (e.key !== SETTINGS_KEY) return;
    const { lastPatternId: _l, ...others } = load();
    useSettings.setState(others);
  };
  window.addEventListener('storage', on);
  return () => window.removeEventListener('storage', on);
}

/**
 * The terms rule (A3; features/README.md "Stitch terms"): the app's own words follow the reader's
 * setting. Returns a function that shows a piece of app copy (written in US terms) in the chosen
 * terms. Never pass pattern text through it.
 */
export function useCopy(): (text: string) => string {
  const terms = useSettings((s) => s.terms);
  return terms === 'US' ? identity : (text: string) => copyIn(text, terms);
}
const identity = (text: string) => text;
