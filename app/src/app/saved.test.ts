// Saved data from before the five-tab navigation (2026-12-08) must still load and land in the
// same place: the storage keys are unchanged, saved settings are read as they were, and a saved
// designer state (any kind, any mode) still opens on a page the navigation knows.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { migrateState } from '@/features/designer/state';
import { MY_YARNS_KEY } from '@/store/yarns';
import { MY_MOTIFS_KEY } from '@/store/motifs';
import { resolveRoute } from './routes';
import { activeTab, pageTitle } from './nav';
import { patternHref } from './hooks';

describe('saved data still loads after the navigation change', () => {
  afterEach(() => { vi.unstubAllGlobals(); vi.resetModules(); });

  it('keeps every storage key the app wrote before', async () => {
    const { SETTINGS_KEY } = await import('@/store/settings');
    expect(SETTINGS_KEY).toBe('crochet-tools:settings');
    expect(MY_YARNS_KEY).toBe('yarn:mine');
    expect(MY_MOTIFS_KEY).toBe('motif:mine');
  });

  it('reads settings saved by the previous version, and the last pattern opens in the Pattern tab', async () => {
    const saved = { theme: 'dark', terms: 'UK', paramsSet: 'worsted-4_5.0mm', lastPatternId: 'p-old123', yarnUnits: 'imperial' };
    const store = new Map([['crochet-tools:settings', JSON.stringify(saved)]]);
    vi.stubGlobal('localStorage', { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => store.set(k, v), removeItem: (k: string) => store.delete(k) });
    vi.resetModules();
    const { useSettings } = await import('@/store/settings');
    const s = useSettings.getState();
    expect({ theme: s.theme, terms: s.terms, paramsSet: s.paramsSet, lastPatternId: s.lastPatternId, yarnUnits: s.yarnUnits }).toEqual(saved);
    const href = patternHref('editor', s.lastPatternId!);
    const r = resolveRoute(href);
    expect(r.page).toBe('editor');
    expect(activeTab(r.url.split('?')[0])).toBe('pattern');
  });

  it('a saved designer state of every kind and mode migrates unchanged and has a page', () => {
    for (const kind of ['doily', 'snowflake', 'mandala'] as const) {
      for (const mode of ['guided', 'presets', 'random'] as const) {
        const saved = { v: 2, kind, mode, symmetry: 8, rounds: [{ motif: 'centre', params: { style: 'solid', st: 'sc' } }], random: { seed: 77, roundsMin: 6, roundsMax: 9, maxCm: 0, anySymmetry: false, version: 6 } };
        const s = migrateState(JSON.parse(JSON.stringify(saved)));
        // the seed is kept; the sampler moves to the one version left (decision 65; version 8 since
        // issues G10, 2026-12-11; version 9 since 2026-12-22)
        expect([s.kind, s.mode, s.symmetry, s.random.seed, s.random.version]).toEqual([kind, mode, 8, 77, 9]);
        const r = resolveRoute(`/designer?kind=${s.kind}`);
        expect(r.page).toBe('lace');
        expect(activeTab('/designer', `?kind=${s.kind}`)).toBe('design');
        expect(pageTitle('/designer', `?kind=${s.kind}`)).toBe({ doily: 'Doilies', snowflake: 'Snowflakes', mandala: 'Mandalas' }[kind]);
      }
    }
  });
});
