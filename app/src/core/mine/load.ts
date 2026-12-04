// The shipped catalogue (catalogue.json, written by `npm run mine:corpus`), loaded once as its own
// chunk. Kept apart from index.ts so a page that only shows the catalogue does not pull in the miner.
import type { Catalogue } from './catalogue';

let cached: Promise<Catalogue> | null = null;
export function loadCatalogue(): Promise<Catalogue> {
  cached ??= import('./catalogue.json').then((m) => ((m as { default?: unknown }).default ?? m) as Catalogue);
  return cached;
}
