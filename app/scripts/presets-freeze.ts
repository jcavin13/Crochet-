/**
 * The curated presets as frozen text (seed contract, decision 65, guarantee 2): each preset's pattern
 * text lives in data/presets/<designer>/<id>.cro, listed in data/presets/manifest.json with the key of
 * the exact generator input the page asks for, and one row per file in data/MANIFEST.csv
 * (data/README.md). The app opens a preset from this text.
 *
 *   npm run presets:freeze -- --check      change nothing; exit 1 when a catalogue preset is missing
 *                                          from the manifest (or listed under another key), a snapshot
 *                                          is missing, extra, or not the text the manifest recorded
 *                                          (sha256, length), a snapshot no longer compiles to the stitch
 *                                          graph recorded in app/src/app/frozen/compiled.json, or a
 *                                          MANIFEST.csv row is stale
 *   npm run presets:freeze                 freeze presets that are NEW to the catalogue (their text as
 *                                          today's generator makes it) and record their compiled graph;
 *                                          a snapshot already frozen is never rewritten
 *   npm run presets:freeze -- --only doily one designer (with --check too)
 *
 * A designer whose first presets are ready but not frozen yet (AWAITING in app/src/app/frozen/catalog.ts) is only named, until it is
 * frozen by name with --only.
 *
 * The check reads the snapshots and compiles them; it never re-runs a generator, so a new designer
 * version (generators v7) changes what a seed makes without touching any preset. A frozen preset is
 * text forever: to change one, add a preset under a new id.
 */
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { DESIGNERS, presetCatalog, waiting, type Designer } from '../src/app/frozen/catalog';
import { runGenerator } from '../src/app/frozen/generators';
import { presetKey } from '../src/app/frozen/key';
import { sha16, stitchFingerprint, type CompiledRecord } from '../src/app/frozen/compiled';
import { MANIFEST_VERSION, type FrozenManifest, type FrozenEntry } from '../src/app/frozen/manifest';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const DIR = join(ROOT, 'data', 'presets');
const MANIFEST_JSON = join(DIR, 'manifest.json');
const MANIFEST_CSV = join(ROOT, 'data', 'MANIFEST.csv');
const COMPILED_JSON = join(ROOT, 'app', 'src', 'app', 'frozen', 'compiled.json');
/** the day of the first freeze: the date of every entry frozen then (entries frozen later record their own) */
const DATE = '2026-12-08';
const TODAY = new Date().toISOString().slice(0, 10);

const check = process.argv.includes('--check');
const onlyArg = process.argv.indexOf('--only');
const only = onlyArg > 0 ? (process.argv[onlyArg + 1] as Designer) : undefined;
if (only && !DESIGNERS.includes(only)) { console.error(`--only: one of ${DESIGNERS.join(', ')}`); process.exit(2); }

const rel = (p: string) => relative(ROOT, p).split('\\').join('/');
const problems: string[] = [];
const t0 = Date.now();

const old: FrozenManifest = existsSync(MANIFEST_JSON) ? JSON.parse(readFileSync(MANIFEST_JSON, 'utf8')) : { version: MANIFEST_VERSION, about: '', presets: [] };
const compiled: CompiledRecord = existsSync(COMPILED_JSON) ? JSON.parse(readFileSync(COMPILED_JSON, 'utf8')) : { about: '', presets: {} };
const byFile = new Map(old.presets.map((e) => [e.file, e]));
/** ready, not frozen, and not asked for by name */
const later = DESIGNERS.filter((d) => waiting(d, old.presets) && (check || d !== only));
const catalog = presetCatalog(only).filter((e) => !later.includes(e.designer));
const files = new Set(catalog.map((e) => `${e.designer}/${e.file}.cro`));
if (files.size !== catalog.length) problems.push('two presets of one designer map to the same file name');

// 1. every catalogue preset: listed under the page's key, its snapshot the recorded text
const added: FrozenEntry[] = [];
let wrote = 0;
for (const e of catalog) {
  const file = `${e.designer}/${e.file}.cro`;
  const path = join(DIR, file);
  const listed = byFile.get(file);
  const key = presetKey(e.call);
  if (listed) {
    if (listed.key !== key) problems.push(`${file}: the page now asks the generator for another input (key ${key}, frozen under ${listed.key}) — the preset would no longer open from its snapshot`);
    if (listed.generator !== e.call.generator) problems.push(`${file}: listed for the ${listed.generator} generator, the page uses ${e.call.generator}`);
    if (!existsSync(path)) { problems.push(`${file}: missing`); continue; }
    const text = readFileSync(path, 'utf8');
    if (sha16(text) !== listed.sha256 || text.length !== listed.chars) problems.push(`${file}: not the text the manifest recorded (sha256 ${listed.sha256}, ${listed.chars} chars)`);
    const fp = stitchFingerprint(text);
    const want = compiled.presets[file];
    if (want === undefined) {
      if (check) problems.push(`${file}: no compiled graph recorded in ${rel(COMPILED_JSON)}`);
      else { compiled.presets[file] = fp; wrote++; }
    } else if (want !== fp) problems.push(`${file}: compiles to other stitches than when it was frozen (${want} → ${fp}): a notation or compiler change broke guarantee 1`);
    continue;
  }
  // a preset new to the catalogue: frozen now, from today's generator
  if (check) { problems.push(`${file}: not frozen (a new preset: run npm run presets:freeze)`); continue; }
  let text: string;
  try { text = runGenerator(e.call); } catch (err) { problems.push(`${e.designer}/${e.id}: the generator failed: ${(err as Error).message}`); continue; }
  if (existsSync(path) && readFileSync(path, 'utf8') !== text) { problems.push(`${file}: a file of that name exists and is not listed; remove it by hand if it is stale`); continue; }
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, text);
  compiled.presets[file] = stitchFingerprint(text);
  added.push({ designer: e.designer, id: e.id, label: e.label, file, generator: e.call.generator, key, sha256: sha16(text), chars: text.length, date: TODAY });
  wrote++;
}

// 2. nothing frozen that the catalogue no longer offers, no stray files
for (const p of old.presets) if ((!only || p.designer === only) && !files.has(p.file)) problems.push(`${p.file}: frozen, but no catalogue preset of that name (a preset is never dropped silently: saved links open it)`);
for (const d of only ? [only] : DESIGNERS) {
  const dir = join(DIR, d);
  if (!existsSync(dir)) continue;
  for (const f of readdirSync(dir)) if (!byFile.has(`${d}/${f}`) && !added.some((a) => a.file === `${d}/${f}`)) problems.push(`${d}/${f}: no manifest entry for it`);
}
for (const f of Object.keys(compiled.presets)) if (!byFile.has(f) && !added.some((a) => a.file === f)) problems.push(`${rel(COMPILED_JSON)}: ${f} is not a frozen preset`);

const manifest: FrozenManifest = added.length
  ? { ...old, version: MANIFEST_VERSION, presets: [...old.presets, ...added].sort((a, b) => a.file.localeCompare(b.file)) }
  : old;
if (added.length) { writeFileSync(MANIFEST_JSON, JSON.stringify(manifest, null, 1) + '\n'); wrote++; }
const compiledText = JSON.stringify({
  about: 'What each frozen preset (data/presets) compiles to: a hash of its stitch graph and its warning codes (app/src/app/frozen/compiled.ts). Checked by npm run presets:freeze -- --check and the frozen-preset tests (seed contract, decision 65, guarantee 1). Never rewritten for an existing preset.',
  presets: Object.fromEntries(Object.entries(compiled.presets).sort(([a], [b]) => a.localeCompare(b))),
}, null, 1) + '\n';
if (!check && (!existsSync(COMPILED_JSON) || readFileSync(COMPILED_JSON, 'utf8') !== compiledText)) writeFileSync(COMPILED_JSON, compiledText);

// 3. data/MANIFEST.csv: one row per file in data/presets/
const csv = (s: string) => (/[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s);
const NAMES: Record<string, string> = { doily: 'Doily designer', mandala: 'Mandala designer', snowflake: 'Snowflake designer', edging: 'Edging designer', motif: 'Motif designer', amigurumi: 'Amigurumi shape tab', blanket: 'Blanket studio', ball: 'Lace ball designer' };
const rowFor = (e: FrozenEntry) => [
  `data/presets/${e.file}`, `Frozen preset: ${e.label} (${NAMES[e.designer]})`, '', 'project', '2026', '', 'CC0-1.0', e.date ?? DATE,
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

for (const d of later) if (!only || only === d) console.log(`${d}: ${presetCatalog(d).length} presets are ready but not frozen yet (npm run presets:freeze -- --only ${d})`);
const secs = ((Date.now() - t0) / 1000).toFixed(1);
if (problems.length) {
  console.error(`presets:freeze${check ? ' --check' : ''}: ${problems.length} problem(s)\n  ${problems.join('\n  ')}`);
  process.exit(1);
}
console.log(`${catalog.length} presets ${check ? "match their frozen text and compiled graphs" : `checked (${added.length} new preset(s) frozen, ${wrote} file(s) written)`} in ${secs} s — ${rel(DIR)}`);
