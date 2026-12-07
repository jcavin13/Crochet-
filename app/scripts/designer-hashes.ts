/**
 * Byte-identity proof for the designers: a SHA-256 over every preset's generated text and over the
 * spec and text of 100 seeds per designer and per "surprise me" version. Run before and after a
 * change to a designer; the lines must match for everything that existed before.
 *
 *   npx tsx scripts/designer-hashes.ts [--seeds 100] [--only doily|mandala|snowflake] [--new] [--each]
 *
 * `--new` also hashes what the zone grammar added (recipe presets, their engine-4 versions, mandala v2,
 * doily v4), as the
 * baseline for later changes; with `--each`, one line per recipe. `--v5` hashes what engine 5 added
 * (the vintage-round recipes, doily v5, mandala v3).
 */
import { createHash } from 'node:crypto';
import { paramSetById, paramsFile } from '../src/core/params';
import { PRESETS, generateDoily, randomSpec } from '../src/core/generate';
import { MANDALA_PRESETS, generateMandala, randomMandala } from '../src/core/generate/mandala';
import { DOILY_RECIPES, MANDALA_RECIPES } from '../src/core/generate/mandala/recipes';
import { DOILY_RECIPES_4, MANDALA_RECIPES_4 } from '../src/core/generate/mandala/recipes4';
import { ROUND_RECIPES } from '../src/core/generate/mandala/recipes5';
import { SNOWFLAKE_PRESETS, generateSnowflake, randomSnowflake } from '../src/core/generate/snowflake';

const arg = (k: string) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : undefined; };
const SEEDS = Number(arg('--seeds') ?? 100);
const only = arg('--only');
const h = (s: string) => createHash('sha256').update(s).digest('hex').slice(0, 16);
const P = paramSetById(paramsFile.default_set) ?? paramsFile.sets[0];

function group(name: string, items: () => Iterable<string>) {
  const all = createHash('sha256');
  let n = 0;
  for (const s of items()) { all.update(s); n++; }
  console.log(`${name.padEnd(28)} ${String(n).padStart(4)}  ${all.digest('hex').slice(0, 16)}`);
}

if (!only || only === 'doily') {
  group('doily presets', function* () { for (const p of PRESETS) yield p.id + h(generateDoily(p.spec, P).text); });
  // `--each`: one line per doily preset, to say which presets a change touched
  if (process.argv.includes('--each')) for (const p of PRESETS) console.log(`  ${p.id.padEnd(26)} ${h(generateDoily(p.spec, P).text)}`);
  for (const version of [1, 2, 3] as const) {
    group(`doily random v${version}`, function* () {
      for (let s = 0; s < SEEDS; s++) { const spec = randomSpec(s, { version, params: P }); yield h(JSON.stringify(spec)) + h(generateDoily(spec, P).text); }
    });
  }
}
if (!only || only === 'mandala') {
  group('mandala presets', function* () {
    for (const p of MANDALA_PRESETS) yield p.id + h(generateMandala(p.spec, paramSetById(p.paramsId) ?? P).text);
  });
  group('mandala random (v1)', function* () {
    const W = paramSetById('worsted-4_5.0mm') ?? P;
    for (let s = 0; s < SEEDS; s++) { const spec = randomMandala(s, { params: W }); yield h(JSON.stringify(spec)) + h(generateMandala(spec, W).text); }
  });
}
if (!only || only === 'snowflake') {
  group('snowflake presets', function* () { for (const p of SNOWFLAKE_PRESETS) yield p.id + h(generateSnowflake(p.spec, P).text); });
  group('snowflake random', function* () {
    for (let s = 0; s < SEEDS; s++) { const spec = randomSnowflake(s, {}); yield h(JSON.stringify(spec)) + h(generateSnowflake(spec, P).text); }
  });
  group('snowflake random v2', function* () {
    for (let s = 0; s < SEEDS; s++) { const spec = randomSnowflake(s, { version: 2 }); yield h(JSON.stringify(spec)) + h(generateSnowflake(spec, P).text); }
  });
}
if (process.argv.includes('--new')) {
  const W = paramSetById('worsted-4_5.0mm') ?? P;
  const T = paramSetById('thread-10_1.5mm') ?? P;
  group('recipes (mandala + doily)', function* () {
    for (const p of MANDALA_RECIPES) yield p.id + h(generateMandala(p.spec, paramSetById(p.paramsId) ?? W).text);
    for (const p of DOILY_RECIPES) yield p.id + h(generateDoily(p.spec, T).text);
  });
  if (process.argv.includes('--each')) {
    for (const p of MANDALA_RECIPES) console.log(`  ${p.id.padEnd(26)} ${h(generateMandala(p.spec, paramSetById(p.paramsId) ?? W).text)}`);
    for (const p of DOILY_RECIPES) console.log(`  ${p.id.padEnd(26)} ${h(generateDoily(p.spec, T).text)}`);
  }
  // the engine-4 versions of the recipes (mirror tracking; not on main, kept apart from the presets)
  group('recipes engine 4', function* () {
    for (const p of MANDALA_RECIPES_4) yield p.id + h(generateMandala(p.spec, paramSetById(p.paramsId) ?? W).text);
    for (const p of DOILY_RECIPES_4) yield p.id + h(generateDoily(p.spec, T).text);
  });
  group('mandala random v2', function* () {
    for (let s = 0; s < SEEDS; s++) { const spec = randomMandala(s, { params: W, version: 2 }); yield h(JSON.stringify(spec)) + h(generateMandala(spec, W).text); }
  });
  group('doily random v4', function* () {
    for (let s = 0; s < SEEDS; s++) { const spec = randomSpec(s, { version: 4, params: P }); yield h(JSON.stringify(spec)) + h(generateDoily(spec, P).text); }
  });
}
if (process.argv.includes('--v5')) {
  const W = paramSetById('worsted-4_5.0mm') ?? P;
  const T = paramSetById('thread-10_1.5mm') ?? P;
  group('vintage-round recipes', function* () { for (const p of ROUND_RECIPES) yield p.id + h(generateDoily(p.spec, T).text); });
  group('doily random v5', function* () {
    for (let s = 0; s < SEEDS; s++) { const spec = randomSpec(s, { version: 5, params: P }); yield h(JSON.stringify(spec)) + h(generateDoily(spec, P).text); }
  });
  group('mandala random v3', function* () {
    for (let s = 0; s < SEEDS; s++) { const spec = randomMandala(s, { params: W, version: 3 }); yield h(JSON.stringify(spec)) + h(generateMandala(spec, W).text); }
  });
}
