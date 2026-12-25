// Every address the app has published (before the five-tab navigation of 2026-12-08) must still
// land somewhere sensible, with the right main tab shown as active. One row per old route.
import { describe, expect, it } from 'vitest';
import { resolveRoute, type PageKey } from './routes';
import { NAV, TABS, activePage, activeTab, pageTitle, type TabKey } from './nav';

type Row = [old: string, page: PageKey, url: string, tab: TabKey | undefined];

const OLD_ROUTES: Row[] = [
  ['/', 'home', '/', 'home'],
  // Patterns: mine, the vintage ones, and the ways to bring one in
  ['/library', 'library', '/library', 'pattern'],
  ['/library?only=vintage', 'library', '/library?only=vintage', 'pattern'],
  ['/paste', 'paste', '/paste', 'pattern'],
  ['/vintage', 'vintage', '/vintage', 'pattern'],
  ['/vintage/vintage-beeton-doyley-gap-wheel-28', 'vintage', '/vintage/vintage-beeton-doyley-gap-wheel-28', 'pattern'],
  ['/techniques', 'techniques', '/techniques', 'pattern'],
  // the pattern views: one workspace, three addresses that keep working as before
  ['/editor', 'editor', '/editor', 'pattern'],
  ['/editor/fixture%3Asimple_doily', 'editor', '/editor/fixture%3Asimple_doily', 'pattern'],
  ['/editor/p-abc123', 'editor', '/editor/p-abc123', 'pattern'],
  ['/chart', 'chart', '/chart', 'pattern'],
  ['/chart/fixture%3Asimple_doily', 'chart', '/chart/fixture%3Asimple_doily', 'pattern'],
  ['/chart/corpus%3Apetal-doily-12', 'chart', '/chart/corpus%3Apetal-doily-12', 'pattern'],
  ['/chart?blanket=abc', 'chart', '/chart?blanket=abc', 'pattern'],
  ['/chart/p-1?piece=2', 'chart', '/chart/p-1?piece=2', 'pattern'],
  ['/sim', 'sim', '/sim', 'pattern'],
  ['/sim/fixture%3Asc_cone', 'sim', '/sim/fixture%3Asc_cone', 'pattern'],
  // an id containing "%" (encoded as %25) must route, not crash
  ['/chart/a%25b', 'chart', '/chart/a%25b', 'pattern'],
  // the designers, including the ones told apart only by ?kind=
  ['/designer', 'lace', '/designer', 'design'],
  ['/designer?kind=doily', 'lace', '/designer?kind=doily', 'design'],
  ['/designer?kind=snowflake', 'lace', '/designer?kind=snowflake', 'design'],
  ['/designer?kind=mandala', 'lace', '/designer?kind=mandala', 'design'],
  ['/designer?kind=snowflake&view=preview', 'lace', '/designer?kind=snowflake&view=preview', 'design'],
  ['/designer?kind=doily&vintage=1', 'lace', '/designer?kind=doily&vintage=1', 'design'],
  ['/designer?kind=doily&like=vintage-beeton-doyley-gap-wheel-28', 'lace', '/designer?kind=doily&like=vintage-beeton-doyley-gap-wheel-28', 'design'],
  ['/designer?kind=doily&after=vintage-beeton-doyley-gap-wheel-28', 'lace', '/designer?kind=doily&after=vintage-beeton-doyley-gap-wheel-28', 'design'],
  // a shared "surprise me" design code
  ['/designer?kind=doily&seed=123456', 'lace', '/designer?kind=doily&seed=123456', 'design'],
  ['/motifs', 'motifs', '/motifs', 'design'],
  ['/motifs?tab=layout', 'motifs', '/motifs?tab=layout', 'design'],
  ['/motifs?tab=layout&demo=granny-throw', 'motifs', '/motifs?tab=layout&demo=granny-throw', 'design'],
  ['/motifs?preset=granny-square&view=chart', 'motifs', '/motifs?preset=granny-square&view=chart', 'design'],
  ['/motifs?sheet=textures', 'motifs', '/motifs?sheet=textures', 'design'],
  ['/blanket', 'blanket', '/blanket', 'design'],
  ['/blanket?demo=stripes', 'blanket', '/blanket?demo=stripes', 'design'],
  ['/edging', 'edging', '/edging', 'design'],
  ['/edging?preset=simple-scallops', 'edging', '/edging?preset=simple-scallops', 'design'],
  ['/amigurumi', 'amigurumi', '/amigurumi', 'design'],
  ['/amigurumi?tab=gauge', 'amigurumi', '/amigurumi?tab=gauge', 'design'],
  // counter
  ['/counter', 'counter', '/counter', 'counter'],
  ['/counter/fixture%3Asimple_doily', 'counter', '/counter/fixture%3Asimple_doily', 'counter'],
  ['/counter/tally', 'counter', '/counter/tally', 'counter'],
  // "About & settings" moved to Settings
  ['/about', 'settings', '/settings', 'settings'],
  ['/about?x=1', 'settings', '/settings?x=1', 'settings'],
  // unknown addresses get the not-found page, with no tab active
  ['/no-such-page', 'notfound', '/no-such-page', undefined],
];

const NEW_ROUTES: Row[] = [
  ['/hats', 'hats', '/hats', 'design'],
  ['/animals', 'animals', '/animals', 'design'],
  ['/breed', 'breed', '/breed', 'design'],
  ['/breed?baby=dragon.bunny.1-3', 'breed', '/breed?baby=dragon.bunny.1-3', 'design'],
  ['/animals?animal=bear', 'animals', '/animals?animal=bear', 'design'],
  ['/animals?saved=p-1', 'animals', '/animals?saved=p-1', 'design'],
  ['/anything', 'anything', '/anything', 'design'],
  ['/anything?shape=star', 'anything', '/anything?shape=star', 'design'],
  ['/maths', 'maths', '/maths', 'design'],
  ['/maths?piece=klein', 'maths', '/maths?piece=klein', 'design'],
  ['/maths?saved=p-1', 'maths', '/maths?saved=p-1', 'design'],
  ['/balls', 'balls', '/balls', 'design'],
  ['/village', 'village', '/village', 'design'],
  ['/village?ready=church', 'village', '/village?ready=church', 'design'],
  ['/shawls', 'shawls', '/shawls', 'design'],
  ['/names', 'names', '/names', 'design'],
  ['/names?saved=p-1', 'names', '/names?saved=p-1', 'design'],
  ['/shawls?saved=p-1', 'shawls', '/shawls?saved=p-1', 'design'],
  ['/shawls?design=bramble', 'shawls', '/shawls?design=bramble', 'design'],
  ['/balls?saved=p-1', 'balls', '/balls?saved=p-1', 'design'],
  ['/balls?design=first-frost', 'balls', '/balls?design=first-frost', 'design'],
  ['/design', 'design', '/design', 'design'],
  ['/settings', 'settings', '/settings', 'settings'],
  ['/help/notation', 'help', '/help/notation', 'settings'],
  ['/help', 'help', '/help/notation', 'settings'],
  ['/pattern', 'editor', '/editor', 'pattern'],
  ['/pattern/fixture%3Asimple_doily', 'editor', '/editor/fixture%3Asimple_doily', 'pattern'],
  // share links that carry the pattern text (decision 65)
  ['/shared?p=zS0jNyVcozy8tSlEozsxLsVYoLSjJzM9TSEksSVQozshMzs7MS1dIzs8rKUrNSy7JLEotzi9KKVFIzi8pSk0uyS9KLUqtBAA', 'shared', '/shared?p=zS0jNyVcozy8tSlEozsxLsVYoLSjJzM9TSEksSVQozshMzs7MS1dIzs8rKUrNSy7JLEotzi9KKVFIzi8pSk0uyS9KLUqtBAA', 'pattern'],
];

describe('every old route still lands', () => {
  it.each(OLD_ROUTES)('%s → %s', (old, page, url, tab) => {
    const r = resolveRoute(old);
    expect(r.page).toBe(page);
    expect(r.url).toBe(url);
    const [path, q = ''] = r.url.split('?');
    expect(activeTab(path, q)).toBe(tab);
  });
});

describe('new routes', () => {
  it.each(NEW_ROUTES)('%s → %s', (old, page, url, tab) => {
    const r = resolveRoute(old);
    expect(r.page).toBe(page);
    expect(r.url).toBe(url);
    const [path, q = ''] = r.url.split('?');
    expect(activeTab(path, q)).toBe(tab);
  });
});

describe('navigation model', () => {
  it('has five main tabs', () => {
    expect(TABS.map((t) => t.key)).toEqual(['home', 'design', 'pattern', 'counter', 'settings']);
  });

  it('never uses one icon for two different destinations', () => {
    // a page whose key is a tab's key is that tab's own page (Home, Design, Counter, Settings)
    const dest = [
      ...TABS.map((t) => ({ icon: t.icon, id: `tab:${t.key}` })),
      ...NAV.map((n) => ({ icon: n.icon, id: TABS.some((t) => t.key === n.key) ? `tab:${n.key}` : `page:${n.key}` })),
    ];
    const byIcon = new Map<string, Set<string>>();
    for (const d of dest) byIcon.set(d.icon, (byIcon.get(d.icon) ?? new Set()).add(d.id));
    const clashes = [...byIcon].filter(([, s]) => s.size > 1).map(([icon, s]) => `${icon}: ${[...s].join(', ')}`);
    expect(clashes).toEqual([]);
  });

  it('every page link resolves to that page', () => {
    for (const n of NAV) {
      const r = resolveRoute(n.path);
      const [path, q = ''] = r.url.split('?');
      expect(activePage(path, q)?.key, n.path).toBe(n.key);
    }
  });

  it('names the designer mode chosen by the query string', () => {
    expect(pageTitle('/designer', '?kind=snowflake')).toBe('Round lace: snowflake');
    expect(pageTitle('/designer', '?kind=mandala')).toBe('Round lace: mandala');
    expect(pageTitle('/designer', '?kind=doily')).toBe('Round lace: doily');
    expect(pageTitle('/designer', '')).toBe('Round lace');
    expect(pageTitle('/motifs', '?tab=layout')).toBe('Squares');
  });
});
