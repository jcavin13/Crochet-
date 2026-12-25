// The route table, as data, so it can be tested without a browser (routes.test.ts): every URL the
// app has ever published keeps working, either as a page or as a redirect to where it lives now.
import { matchRoutes } from 'react-router-dom';

export type PageKey =
  | 'home' | 'library' | 'paste' | 'vintage' | 'techniques' | 'help'
  | 'design' | 'lace' | 'motifs' | 'blanket' | 'edging' | 'amigurumi' | 'animals' | 'village' | 'breed' | 'anything' | 'hats' | 'balls' | 'ornaments' | 'shawls' | 'names' | 'maths' | 'pixel'
  | 'editor' | 'chart' | 'sim' | 'counter' | 'settings' | 'shared' | 'notfound';

export type RouteDef =
  | { path: string; page: PageKey }
  /** `to` gets the route's params and the query string (with its "?"), and returns the new URL */
  | { path: string; redirect: (params: Record<string, string | undefined>, search: string) => string };

export const ROUTE_TABLE: RouteDef[] = [
  { path: '/', page: 'home' },
  { path: '/library', page: 'library' },
  { path: '/paste', page: 'paste' },
  { path: '/vintage/:slug?', page: 'vintage' },
  { path: '/techniques', page: 'techniques' },
  { path: '/help/notation', page: 'help' },
  { path: '/help', redirect: (_p, s) => `/help/notation${s}` },
  { path: '/design', page: 'design' },
  { path: '/designer', page: 'lace' },
  { path: '/motifs', page: 'motifs' },
  { path: '/blanket', page: 'blanket' },
  { path: '/edging', page: 'edging' },
  { path: '/amigurumi', page: 'amigurumi' },
  { path: '/animals', page: 'animals' },
  { path: '/village', page: 'village' },
  { path: '/breed', page: 'breed' },
  { path: '/anything', page: 'anything' },
  { path: '/hats', page: 'hats' },
  { path: '/balls', page: 'balls' },
  { path: '/ornaments/:shape?', page: 'ornaments' },
  { path: '/shawls', page: 'shawls' },
  { path: '/names', page: 'names' },
  { path: '/maths', page: 'maths' },
  { path: '/pixel', page: 'pixel' },
  { path: '/editor/:id?', page: 'editor' },
  { path: '/chart/:id?', page: 'chart' },
  { path: '/sim/:id?', page: 'sim' },
  // the Pattern tab's own address: the workspace opens on its Editor view
  { path: '/pattern/:id?', redirect: (p, s) => (p.id ? `/editor/${encodeURIComponent(p.id)}${s}` : `/editor${s}`) },
  { path: '/counter/:id?', page: 'counter' },
  // a pattern shared as a link that carries its text (store/share.ts; seed contract, decision 65)
  { path: '/shared', page: 'shared' },
  { path: '/settings', page: 'settings' },
  // "About & settings" became Settings (About is a section of it)
  { path: '/about', redirect: (_p, s) => `/settings${s}` },
  { path: '*', page: 'notfound' },
];

/** Where a URL (hash route: path plus optional ?query) lands: the page shown and the final URL. */
export function resolveRoute(url: string): { page: PageKey; url: string; redirects: number } {
  let cur = url;
  for (let redirects = 0; redirects < 5; redirects++) {
    const q = cur.indexOf('?');
    const pathname = q < 0 ? cur : cur.slice(0, q);
    const search = q < 0 ? '' : cur.slice(q);
    const m = matchRoutes(ROUTE_TABLE.map((r, i) => ({ path: r.path, id: String(i) })), pathname);
    const def = m ? ROUTE_TABLE[Number(m[m.length - 1].route.id)] : undefined;
    if (!def) return { page: 'notfound', url: cur, redirects };
    if ('page' in def) return { page: def.page, url: cur, redirects };
    cur = def.redirect(m![m!.length - 1].params, search);
  }
  throw new Error(`redirect loop at ${url}`);
}
