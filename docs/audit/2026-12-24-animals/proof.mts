// Every text with one of the new lines was an error for the old compiler. Each line is put after every line of many texts.
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
const OLD = process.env.OLD!, ROOT = process.env.ROOT!;
const { compilePattern: old } = await import(`${OLD}/app/src/core/notation/index.ts`);
const LINES = [
  'sew Left ear to Head: over Rnds 5-9, centred on st 12 of Rnd 7.', 'sew Head to Body: edge to edge, st 5 of Rnd 3 at the front.', 'sew Head to Body: edge to edge.', 'sew A to B: all round Rnd 3.',
  'sew Ear to Head: flat, from st 1 of Rnd 2 to st 3 of Rnd 4, cupped, pointing up and out.', 'sew Arm to Body: edge shut, from st 1 of Rnd 2 to st 3 of Rnd 2, pointing down.', 'sew Belly to Body: laid flat, centred between sts 3 and 4 of Rnd 5.',
  'hold Body: Rnd 1 at the bottom.', 'hold Body: Rnd 1 at the bottom, st 3 of Rnd 4 at the front.',
  'eyes on Head: 9 mm, between Rnds 5 and 6, either side of sts 3-8.', 'eye on Head: 9 mm, in the ring.', 'eyes on Head: 8.5 mm, stitched in K, at st 3 of Rnd 4 and st 8 of Rnd 4.',
  'nose on Head: in K, filled, from st 1 of Rnd 2 to st 3 of Rnd 2 to st 2 of Rnd 3.', 'mouth on Head: in K, from st 1 of Rnd 2 to st 3 of Rnd 2.', 'whiskers on Head: in K, from st 1 of Rnd 2 to st 3 of Rnd 2.', 'cheeks on Head: in K, from st 1 of Rnd 2 to st 3 of Rnd 2.', 'nostrils on Head: in K, from st 1 of Rnd 2 to st 3 of Rnd 2.', 'eyebrows on Head: in K, from st 1 of Rnd 2 to st 3 of Rnd 2.', 'embroidery on Head: in K, from st 1 of Rnd 2 to st 3 of Rnd 2.',
  '  SEW x TO y:', 'hold it :', 'Eyes on sts: 6', 'nose on 3 sc: (6)',
];
// … and, with ANIMALS=<folder of .cro>, every sewing line of those patterns
if (process.env.ANIMALS) for (const f of readdirSync(process.env.ANIMALS)) if (f.endsWith('.cro')) LINES.push(...readFileSync(join(process.env.ANIMALS, f), 'utf8').split('\n').filter((l) => /^(sew|hold|eyes?|nose|mouth|nostrils|whiskers|cheeks|eyebrows?|embroidery) .*:/.test(l)));
const files: string[] = [];
const walk = (d: string) => { for (const f of readdirSync(d).sort()) { const p = join(d, f); if (statSync(p).isDirectory()) walk(p); else if (f.endsWith('.cro')) files.push(p); } };
for (const d of ['data/corpus', 'data/presets', 'data/pixel', 'spec']) walk(join(ROOT, d));
let tried = 0, bad = 0, base = 0, k = 0;
const t0 = Date.now();
for (const f of files) {
  const text = readFileSync(f, 'utf8');
  if (text.length > 6000) continue;
  const rows = text.split('\n');
  if (!old(text).pattern) continue;
  base++;
  // a few places in every text, all of the lines in turn, so every line meets every kind of place
  const places = rows.length <= 12 ? rows.map((_, i) => i + 1) : Array.from({ length: 12 }, (_, i) => Math.round(((i + 1) / 12) * rows.length));
  for (const at of [0, ...places]) for (let q = 0; q < 4; q++) {
    const line = LINES[k++ % LINES.length], t = [...rows.slice(0, at), line, ...rows.slice(at)].join('\n'), r = old(t);
    tried++;
    if (r.pattern || !r.diagnostics.some((d: any) => d.severity === 'error')) { bad++; if (bad < 20) console.log('COMPILED', f, at, JSON.stringify(line), JSON.stringify(rows[at - 1])); }
  }
}
console.log(`${LINES.length} lines, ${base} texts that compile, ${tried} texts with a new line in them: ${bad} compiled with the old compiler (${((Date.now() - t0) / 1000).toFixed(0)} s)`);
