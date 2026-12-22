/**
 * Records what the project's pattern texts compile to in app/src/app/frozen/texts.json (seed contract,
 * decision 65). The check itself is a test, src/app/frozen/texts.test.ts.
 *
 *   npm run texts:freeze                       record new and edited .cro files; drop removed ones
 *   npm run texts:freeze -- --add <file.json>  also freeze short texts (a JSON array of strings)
 *   npm run texts:freeze -- --accept           re-record texts whose stitches changed: only with the
 *                                              owner's exception to decision 65, noted in decisions.md
 *
 * Without --accept, a text that compiles to other stitches is reported, never rewritten.
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { sha16 } from '../src/app/frozen/compiled';
import { checkTexts, graphOf, type FrozenTexts } from '../src/app/frozen/texts';

const ROOT = fileURLToPath(new URL('../../', import.meta.url));
const FILE = fileURLToPath(new URL('../src/app/frozen/texts.json', import.meta.url));
const accept = process.argv.includes('--accept');
const addAt = process.argv.indexOf('--add');
const rec: FrozenTexts = existsSync(FILE) ? JSON.parse(readFileSync(FILE, 'utf8')) : { about: '', files: {}, texts: [] };
rec.about = 'What the project\'s pattern texts compile to (stitch graph hashes): app/src/app/frozen/texts.ts. Written by npm run texts:freeze; a changed hash needs the owner\'s exception to decision 65.';

const r = checkTexts(ROOT, rec);
if (r.broken.length && !accept) {
  console.error(`${r.broken.length} text(s) compile to other stitches than recorded; nothing written:\n  ${r.broken.join('\n  ')}`);
  process.exit(1);
}
if (accept) {
  for (const f of Object.keys(rec.files)) if (existsSync(join(ROOT, f))) rec.files[f][1] = graphOf(readFileSync(join(ROOT, f), 'utf8'));
  for (const t of rec.texts) t[1] = graphOf(t[0]);
  console.log(`accepted ${r.broken.length} changed text(s)${r.broken.length ? `:\n  ${r.broken.join('\n  ')}` : ''}`);
}
for (const f of r.gone) delete rec.files[f];
for (const f of r.unrecorded) { const text = readFileSync(join(ROOT, f), 'utf8'); rec.files[f] = [sha16(text), graphOf(text)]; }
let added = 0;
if (addAt > 0) {
  const have = new Set(rec.texts.map(([t]) => t));
  for (const t of JSON.parse(readFileSync(process.argv[addAt + 1], 'utf8')) as string[]) {
    const g = have.has(t) ? 'none' : graphOf(t);
    if (g !== 'none') { have.add(t); rec.texts.push([t, g]); added++; }
  }
}
const files = Object.entries(rec.files).sort(([a], [b]) => (a < b ? -1 : 1));
writeFileSync(FILE, `{\n"about": ${JSON.stringify(rec.about)},\n"files": {\n${files.map(([f, v]) => `${JSON.stringify(f)}: ${JSON.stringify(v)}`).join(',\n')}\n},\n"texts": [\n${rec.texts.map((t) => JSON.stringify(t)).join(',\n')}\n]\n}\n`);
console.log(`${files.length} files (${r.unrecorded.length} recorded now, ${r.gone.length} removed), ${rec.texts.length} short texts (${added} added)`);
