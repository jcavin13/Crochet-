/**
 * Freeze the curated presets (seed contract, decision 65, guarantee 2): write each preset's pattern
 * text, as today's generator makes it, to data/presets/<designer>/<id>.cro, list them in
 * data/presets/manifest.json (with the key of the exact generator input the page asks for), and keep
 * one row per file in data/MANIFEST.csv (data/README.md). The app opens a preset from this text.
 *
 *   npm run presets:freeze                 write every snapshot (only files that changed are touched)
 *   npm run presets:freeze -- --check      change nothing; exit 1 if a snapshot, the manifest or a
 *                                          MANIFEST.csv row is missing, stale or extra
 *   npm run presets:freeze -- --only doily one designer (with --check too)
 *
 * A snapshot that differs from today's output is a preset that would change for the people who use
 * it: re-freezing it is a conscious decision (phase 2 of the contract), never a routine step.
 */
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { DESIGNERS, presetCatalog, type Designer } from '../src/app/frozen/catalog';
import { runGenerator } from '../src/app/frozen/generators';
import { presetKey } from '../src/app/frozen/key';
import { MANIFEST_VERSION, type FrozenManifest, type FrozenEntry } from '../src/app/frozen/manifest';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const DIR = join(ROOT, 'data', 'presets');
const MANIFEST_JSON = join(DIR, 'manifest.json');
const MANIFEST_CSV = join(ROOT, 'data', 'MANIFEST.csv');
const DATE = '2026-12-08';

const check = process.argv.includes('--check');
const onlyArg = process.argv.indexOf('--only');
const only = onlyArg > 0 ? (process.argv[onlyArg + 1] as Designer) : undefined;
if (only && !DESIGNERS.includes(only)) { console.error(`--only: one of ${DESIGNERS.join(', ')}`); process.exit(2); }

const sha = (s: string) => createHash('sha256').update(s).digest('hex').slice(0, 16);
const rel = (p: string) => relative(ROOT, p).split('\\').join('/');
const problems: string[] = [];

// 1. today's text of every preset
const t0 = Date.now();
const fresh: { entry: FrozenEntry; text: string }[] = [];
for (const e of presetCatalog(only)) {
  const t = Date.now();
  let text: string;
  try { text = runGenerator(e.call); } catch (err) { problems.push(`${e.designer}/${e.id}: the generator failed: ${(err as Error).message}`); continue; }
  // stored exactly as generated (no newline added): the page shows and saves this very text
  const file = `${e.designer}/${e.file}.cro`;
  fresh.push({ entry: { designer: e.designer, id: e.id, label: e.label, file, generator: e.call.generator, key: presetKey(e.call), sha256: sha(text), chars: text.length }, text });
  const ms = Date.now() - t;
  if (ms > 2000) console.log(`  slow: ${file} ${(ms / 1000).toFixed(1)} s`);
}
const files = new Set(fresh.map((f) => f.entry.file));
if (files.size !== fresh.length) problems.push('two presets of one designer map to the same file name');

// 2. the snapshots
const old: FrozenManifest | undefined = existsSync(MANIFEST_JSON) ? JSON.parse(readFileSync(MANIFEST_JSON, 'utf8')) : undefined;
const kept = (old?.presets ?? []).filter((p) => only && p.designer !== only);
const manifest: FrozenManifest = {
  version: MANIFEST_VERSION,
  about: 'Frozen pattern text of the curated presets (seed contract, decision 65). Written by `npm run presets:freeze` (app/scripts/presets-freeze.ts); the app opens a preset from its file when the page asks the generator for the input whose key is listed. Do not edit by hand.',
  presets: [...kept, ...fresh.map((f) => f.entry)].sort((a, b) => a.file.localeCompare(b.file)),
};
let wrote = 0;
for (const { entry, text } of fresh) {
  const path = join(DIR, entry.file);
  const now = existsSync(path) ? readFileSync(path, 'utf8') : undefined;
  if (now === text) continue;
  if (check) { problems.push(now === undefined ? `${entry.file}: missing` : `${entry.file}: differs from what the generator makes today`); continue; }
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, text);
  wrote++;
}
// files no preset owns any more
for (const d of only ? [only] : DESIGNERS) {
  const dir = join(DIR, d);
  if (!existsSync(dir)) continue;
  for (const f of readdirSync(dir)) {
    if (files.has(`${d}/${f}`)) continue;
    if (check) problems.push(`${d}/${f}: no preset of that name`);
    else { rmSync(join(dir, f)); wrote++; }
  }
}
const manifestText = JSON.stringify(manifest, null, 1) + '\n';
if (!existsSync(MANIFEST_JSON) || readFileSync(MANIFEST_JSON, 'utf8') !== manifestText) {
  if (check) problems.push('data/presets/manifest.json: stale (keys, labels or files changed)');
  else { mkdirSync(DIR, { recursive: true }); writeFileSync(MANIFEST_JSON, manifestText); wrote++; }
}

// 3. data/MANIFEST.csv: one row per file in data/presets/
const csv = (s: string) => (/[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s);
const NAMES: Record<string, string> = { doily: 'Doily designer', mandala: 'Mandala designer', snowflake: 'Snowflake designer', edging: 'Edging designer', motif: 'Motif designer', amigurumi: 'Amigurumi shape tab', blanket: 'Blanket studio' };
const rowFor = (e: FrozenEntry) => [
  `data/presets/${e.file}`, `Frozen preset: ${e.label} (${NAMES[e.designer]})`, '', 'project', '2026', '', 'CC0-1.0', DATE,
  'frozen preset text (seed contract, decision 65): the app opens this preset from this file',
  `generated by the ${e.generator} generator; npm run presets:freeze; input key ${e.key}`,
].map(csv).join(',');
const rows = new Map(manifest.presets.map((e) => [`data/presets/${e.file}`, rowFor(e)]));
rows.set('data/presets/manifest.json', ['data/presets/manifest.json', 'Frozen preset manifest', '', 'project', '2026', '', 'CC0-1.0', DATE, 'index of the frozen preset snapshots and the generator input key of each', 'written by npm run presets:freeze'].map(csv).join(','));
const lines = readFileSync(MANIFEST_CSV, 'utf8').split('\n');
const isPresetRow = (l: string) => l.startsWith('data/presets/');
const have = new Map(lines.filter(isPresetRow).map((l) => [l.split(',')[0], l]));
let csvStale = false;
for (const p of rows.keys()) if (have.get(p) !== rows.get(p)) { csvStale = true; if (check) problems.push(`data/MANIFEST.csv: row for ${p} ${have.has(p) ? 'stale' : 'missing'}`); }
for (const p of have.keys()) if (!rows.has(p)) { csvStale = true; if (check) problems.push(`data/MANIFEST.csv: row for ${p}, which is not a preset file`); }
if (csvStale && !check) {
  const body = lines.filter((l) => !isPresetRow(l) && l !== '');
  writeFileSync(MANIFEST_CSV, [...body, ...[...rows.keys()].sort().map((p) => rows.get(p)!)].join('\n') + '\n');
  wrote++;
}

const secs = ((Date.now() - t0) / 1000).toFixed(1);
if (problems.length) {
  console.error(`presets:freeze${check ? ' --check' : ''}: ${problems.length} problem(s)\n  ${problems.join('\n  ')}`);
  process.exit(1);
}
console.log(`${fresh.length} presets ${check ? 'match their frozen text' : `frozen (${wrote} file(s) written)`} in ${secs} s — ${rel(DIR)}`);
