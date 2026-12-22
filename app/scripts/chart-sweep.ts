/**
 * Chart identity and faithfulness sweep: lays out every chart of a set and prints, one line per
 * chart, a SHA-256 of the layout and of its SVG export (`hash`), the chart verdict (faithful.ts) and
 * whether the piece is laid out as lobes (lobes.ts). Run before and after a change to the chart
 * engine: every line whose hash differs is a chart the change touched.
 *
 *   npx tsx scripts/chart-sweep.ts --set corpus|fixtures|presets|doily|mandala|snowflake|edging|motif|blanket
 *        [--seeds 1-200] [--out file.jsonl]
 *
 * Sets: `corpus` = data/corpus/*.cro; `fixtures` = every .cro under spec/ (fixtures, extra, examples);
 * `presets` = every frozen preset listed in data/presets/manifest.json; the designer names = their
 * "surprise me" at the page's defaults for each seed (as scripts/generator-stats.ts makes them).
 * Every chart is laid out with the parameters of its own pattern (`paramsFor`), as the Chart view does.
 */
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chartToSvg, chartVerdict, layoutChart } from '../src/core/chart';
import { planLobes } from '../src/core/chart/lobes';
import { compilePattern } from '../src/core/notation';
import { paramSetById, paramsFile, paramsFor } from '../src/core/params';
import { generateDoily } from '../src/core/generate';
import { generateMandala, planMandala } from '../src/core/generate/mandala';
import { generateSnowflake, randomSnowflake } from '../src/core/generate/snowflake';
import { generateEdging, randomEdging } from '../src/core/edging';
import { designMotif, randomMotif } from '../src/core/motif';
import { randomBlanket } from '../src/core/blanket';
import { designWithProject, patternText } from '../src/features/blanket/withProject';
import { initialState, paramsOf, specOf, initialSnow } from '../src/features/designer/state';
import { initialMandala, mandalaParams, surpriseSpec } from '../src/features/designer/mandala/state';
import { snowParams } from '../src/features/designer/snowflake/params';

const ROOT = fileURLToPath(new URL('../../', import.meta.url));
const arg = (k: string) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : undefined; };
const set = arg('--set') ?? 'corpus';
const [s0, s1] = (arg('--seeds') ?? '1-200').split('-').map(Number);
const out = arg('--out');
const P0 = paramSetById(paramsFile.default_set) ?? paramsFile.sets[0];
const h16 = (s: string) => createHash('sha256').update(s).digest('hex').slice(0, 16);

function walk(dir: string, acc: string[] = []): string[] {
  for (const f of readdirSync(dir).sort()) {
    const p = join(dir, f);
    if (statSync(p).isDirectory()) walk(p, acc);
    else if (f.endsWith('.cro')) acc.push(p);
  }
  return acc;
}

/** [id, pattern text] of the set, lazily (designers generate as they go). */
function* items(): Generator<[string, () => string]> {
  if (set === 'corpus') for (const p of walk(join(ROOT, 'data/corpus'))) yield [p.slice(ROOT.length), () => readFileSync(p, 'utf8')];
  else if (set === 'fixtures') for (const p of walk(join(ROOT, 'spec'))) yield [p.slice(ROOT.length), () => readFileSync(p, 'utf8')];
  else if (set === 'presets') {
    const m = JSON.parse(readFileSync(join(ROOT, 'data/presets/manifest.json'), 'utf8')) as { presets: { file: string }[] };
    for (const e of m.presets) yield [`data/presets/${e.file}`, () => readFileSync(join(ROOT, 'data/presets', e.file), 'utf8')];
  } else {
    for (let s = s0; s <= s1; s++) {
      const gen: Record<string, () => string> = {
        doily: () => { const st = { ...initialState, mode: 'random' as const, random: { ...initialState.random, seed: s } }; return generateDoily(specOf(st), paramsOf(st)).text; },
        mandala: () => { const st = { ...initialMandala, mode: 'random' as const, seed: s, targetCm: 30 }; const spec = surpriseSpec(st); const pr = mandalaParams(st); return generateMandala(spec, pr, planMandala(spec, pr)).text; },
        snowflake: () => {
          const st = initialSnow, pr = snowParams(st.paramsId);
          const spec = randomSnowflake(s, { bold: st.bold, spiky: st.spiky, ornate: st.ornate, sizeCm: [Math.max(3, st.sizeCm - 1), st.sizeCm + 1], params: pr, version: 2 as never });
          return generateSnowflake(spec, pr).text;
        },
        edging: () => generateEdging(randomEdging(s), P0).text,
        motif: () => { const pr = paramSetById('worsted-4_5.0mm') ?? P0; return designMotif(randomMotif(s, { rounds: [4, 7], version: 6, params: pr }), pr).text; },
        blanket: () => patternText(designWithProject(randomBlanket(s))),
      };
      if (!gen[set]) throw new Error(`unknown set ${set}`);
      yield [`${set}#${s}`, gen[set]];
    }
  }
}

const lines: string[] = [];
let n = 0, flagged = 0, lobed = 0;
for (const [id, text] of items()) {
  let row: Record<string, unknown>;
  try {
    const t = text();
    const c = compilePattern(t);
    const p = c.pattern;
    if (!p) { row = { id, error: 'no pattern' }; }
    else {
      const L = layoutChart(p.graph, paramsFor(p));
      const v = chartVerdict(L, p.graph);
      const lobes = !p.graph.pieces?.length && !!planLobes(p.graph);
      row = {
        id, hash: h16(JSON.stringify(L) + '\n' + chartToSvg(L)), faithful: v.faithful,
        failing: v.failing.map((f) => `${f.round + 1}:${f.tangled}/${f.stems}`),
        ...(v.faults.length ? { faults: v.faults.map((f) => `${f.round + 1}:${f.kind} ${f.nodes.length}/${f.of}`), unusable: v.unusable.map((r) => r + 1) } : {}),
        worst: v.worst ? +(v.worst.tangled / v.worst.stems).toFixed(3) : 0, lobes,
      };
      if (!v.faithful) flagged++;
      if (lobes) lobed++;
    }
  } catch (e) { row = { id, error: (e as Error).message }; }
  n++;
  lines.push(JSON.stringify(row));
  if (!out) console.log(lines[lines.length - 1]);
}
if (out) writeFileSync(out, lines.join('\n') + '\n');
console.error(`${set}: ${n} charts, ${flagged} flagged, ${lobed} laid out as lobes, all ${h16(lines.join('\n'))}`);
