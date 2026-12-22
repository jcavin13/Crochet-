// data/MANIFEST.csv says where every file in data/ comes from and under which licence: one row per
// file, and no row without a file (audit 2026-12-22, F9: 39 files had none, and nothing checked).
import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { expect, it } from 'vitest';

const ROOT = fileURLToPath(new URL('../../../', import.meta.url));

/** Files that need no row, each with the reason. */
const EXCEPTIONS: Record<string, string> = {};

const files = (dir: string): string[] => readdirSync(ROOT + dir, { withFileTypes: true })
  .filter((e) => !e.name.startsWith('.')) // .DS_Store and the like are never committed
  .flatMap((e) => (e.isDirectory() ? files(`${dir}/${e.name}`) : [`${dir}/${e.name}`]));

const rows = readFileSync(`${ROOT}data/MANIFEST.csv`, 'utf8').trimEnd().split('\n');

it('every file under data/ has exactly one row in MANIFEST.csv, and every row a file', () => {
  expect(rows[0]).toMatch(/^path,title,.*license/);
  const listed = rows.slice(1).map((l) => l.split(',')[0]);
  const have = files('data').filter((f) => !(f in EXCEPTIONS));
  expect(have.length).toBeGreaterThan(400);
  expect({
    'files without a row': have.filter((f) => !listed.includes(f)),
    'rows without a file': listed.filter((p) => !have.includes(p)),
    'listed twice': listed.filter((p, i) => listed.indexOf(p) !== i),
  }).toEqual({ 'files without a row': [], 'rows without a file': [], 'listed twice': [] });
});

it('the rows of the pixel examples are the ones their script wrote', () => {
  const written = readFileSync(`${ROOT}data/pixel/MANIFEST_PROPOSED.csv`, 'utf8').trimEnd().split('\n').slice(1);
  expect(written.filter((l) => !rows.includes(l)), 'copy these rows to data/MANIFEST.csv').toEqual([]);
});
