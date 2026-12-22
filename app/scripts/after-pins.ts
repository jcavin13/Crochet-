/**
 * The pinned "After vintage pieces" presets (app/src/app/frozen/after-pins.json, after.ts).
 *
 *   npm run after:pins                          list the catalogue's reconstructions that no pin
 *                                               offers (the page would ask the generator for another
 *                                               input), with the checks a new preset must pass
 *   npm run after:pins -- --add <slug,…> --like <v>
 *                                               append a pin for each listed piece's live
 *                                               reconstruction, as a NEW preset id (`after:<slug>`
 *                                               for a piece never pinned, else `after:<slug>@<n>`),
 *                                               read by "more like this" from vintage version <v>;
 *                                               refused unless it compiles with 0 errors, every round
 *                                               is flat by rule v0.4.4 and the chart is faithful.
 *                                               Then run npm run presets:freeze.
 *   npm run after:pins -- --init                write the file from today's catalogue (only while it
 *                                               holds no pin: generators_v7_plan.md, G12 step 1)
 *
 * An existing pin is never edited, reordered or removed: its preset is frozen text (decision 65).
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import type { Catalogue, CatPattern } from '../src/core/mine/catalogue';
import { compilePattern } from '../src/core/notation';
import { paramsFor } from '../src/core/params';
import { analyzeFlatness } from '../src/core/flatness';
import { chartVerdict, layoutChart } from '../src/core/chart';
import { doilyPresetCall } from '../src/app/frozen/catalog';
import { presetKey } from '../src/app/frozen/key';
import { runGenerator } from '../src/app/frozen/generators';
import type { AfterPin, AfterPinsFile, PinnedRecon } from '../src/app/frozen/after';
import { afterPick } from '../src/features/designer/state';

const ROOT = fileURLToPath(new URL('../', import.meta.url));
const PINS = ROOT + 'src/app/frozen/after-pins.json';
const cat = JSON.parse(readFileSync(ROOT + 'src/core/mine/catalogue.json', 'utf8')) as Catalogue;
const arg = (k: string) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : undefined; };

const ABOUT = 'The "After vintage pieces" presets of the doily designer, pinned (app/src/app/frozen/after.ts; generators_v7_plan.md, G12). Append-only: a pin is never edited, reordered or removed, because its preset is frozen text (data/presets, decision 65). Written by npm run after:pins.';
const pieces = cat.patterns.filter((p) => p.vintage && p.recon);
const name = (p: CatPattern) => p.short.split(':')[0];
const summary = (p: CatPattern): PinnedRecon => ({ spec: p.recon!.spec, exact: p.recon!.exact, technique: p.recon!.technique, total: p.recon!.total, added: p.recon!.added });
const keyOf = (id: string, r: PinnedRecon) => presetKey(doilyPresetCall(afterPick(id, r)));
const write = (pins: AfterPin[]) => writeFileSync(PINS, JSON.stringify({ about: ABOUT, pins } satisfies AfterPinsFile, null, 1) + '\n');

/** The checks every new preset passes (0 errors, flat by v0.4.4 on every round, a faithful chart). */
function gate(id: string, r: PinnedRecon): string[] {
  const text = runGenerator(doilyPresetCall(afterPick(id, r)));
  const c = compilePattern(text);
  const why: string[] = [];
  const errors = c.diagnostics.filter((d) => d.severity === 'error');
  if (!c.pattern || errors.length) return [`${errors.length} error(s)`];
  const pr = paramsFor(c.pattern);
  const bad = analyzeFlatness(c.pattern.graph, pr, { rule: 'v0.4.4' }).rounds.filter((x) => x.class !== 'n/a' && x.class !== 'flat');
  if (bad.length) why.push(`not flat (v0.4.4): ${bad.map((x) => `${x.label} ${x.class}`).join(', ')}`);
  // (with the stitch graph: the finished chart is compared with it, chart/check.ts)
  const v = chartVerdict(layoutChart(c.pattern.graph, pr), c.pattern.graph);
  if (!v.faithful) why.push(`chart flagged${v.faults.length ? `: ${v.faults.map((f) => `Rnd ${f.round + 1} ${f.kind}`).join(', ')}` : ''}`);
  return why;
}

if (process.argv.includes('--init')) {
  if (existsSync(PINS) && (JSON.parse(readFileSync(PINS, 'utf8')) as AfterPinsFile).pins.length) { console.error(`${PINS} holds pins: they are append-only (use --add)`); process.exit(2); }
  write(pieces.map((p) => ({ id: `after:${p.slug}`, slug: p.slug, label: `After ${name(p)}`, like: 1, recon: summary(p) })));
  console.log(`pinned ${pieces.length} reconstructions`);
  process.exit(0);
}

const file = JSON.parse(readFileSync(PINS, 'utf8')) as AfterPinsFile;
const pins = file.pins;
const unpinned = pieces.filter((p) => {
  const k = keyOf(`after:${p.slug}`, summary(p));
  return !pins.some((x) => x.slug === p.slug && keyOf(x.id, x.recon) === k);
});

const add = arg('--add');
if (!add) {
  for (const p of unpinned) {
    const was = pins.filter((x) => x.slug === p.slug).at(-1)?.recon;
    const why = gate(`after:${p.slug}`, summary(p));
    console.log(`${p.slug}: ${was ? `${was.exact}/${was.technique}/${was.total}` : 'new piece'} → ${p.recon!.exact}/${p.recon!.technique}/${p.recon!.total} (exact/technique/total)${why.length ? ` — cannot be a preset: ${why.join('; ')}` : ' — can be added'}`);
  }
  console.log(`${pins.length} pins; ${unpinned.length} reconstruction(s) of the catalogue not pinned`);
  process.exit(0);
}

const like = Number(arg('--like'));
if (!Number.isInteger(like) || like < 1) { console.error('--like <vintage version>: the "more like this" version that first reads the new pins'); process.exit(2); }
const problems: string[] = [];
const added: AfterPin[] = [];
for (const slug of add.split(',')) {
  const p = unpinned.find((x) => x.slug === slug);
  if (!p) { problems.push(`${slug}: no unpinned reconstruction of that piece in the catalogue`); continue; }
  const n = pins.filter((x) => x.slug === slug).length;
  const id = n === 0 ? `after:${slug}` : `after:${slug}@${n + 1}`;
  if (pins.some((x) => x.id === id)) { problems.push(`${id}: taken`); continue; }
  const why = gate(id, summary(p));
  if (why.length) { problems.push(`${slug}: ${why.join('; ')}`); continue; }
  added.push({ id, slug, label: n === 0 ? `After ${name(p)}` : `After ${name(p)} (reconstruction ${n + 1})`, like, recon: summary(p) });
}
if (problems.length) { console.error(`after:pins: nothing written\n  ${problems.join('\n  ')}`); process.exit(1); }
write([...pins, ...added]);
console.log(`pinned ${added.map((a) => a.id).join(', ')}; now run npm run presets:freeze`);
