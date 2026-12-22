/**
 * Notation identity sweep (seed contract, decision 65): compiles every built-in text and prints, one
 * line per text, a SHA-256 of the compiled pattern (graph, meta, notation; source spans included) and
 * of its diagnostics (code, severity, position, message). Run it before and after a change to the
 * parser or the compiler and compare: a notation addition must leave every line identical.
 *
 *   npx tsx scripts/notation-identity.ts [--seeds N [--cache gen.json]] [--out file.tsv] [--compare baseline.tsv]
 *
 * Texts: every .cro under data/corpus, data/presets, data/pixel and spec (corpus, frozen presets, fixtures and
 * examples), plus every string literal in app/src (*.ts, *.tsx, tests included) that looks like
 * pattern text (a round label `Rnd 1:`, `Row 2:`, `Foundation:` … or a `piece` / `make` line), so the
 * snippets the tests and the app's templates and guide pages compile are covered too; with
 * `--seeds N`, also each designer's "surprise me" text for seeds 1..N (generated, then compiled;
 * `--cache` keeps the generated texts in a file and reads them from it next time). With
 * `--compare`, prints the texts whose hash differs and exits 1 when any does.
 */
import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';
import { compilePattern } from '../src/core/notation';
import { paramSetById, paramsFile } from '../src/core/params';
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
const h16 = (s: string) => createHash('sha256').update(s).digest('hex').slice(0, 16);

function walk(dir: string, ext: RegExp, acc: string[] = []): string[] {
  for (const f of readdirSync(dir).sort()) {
    if (f === 'node_modules') continue;
    const p = join(dir, f);
    if (statSync(p).isDirectory()) walk(p, ext, acc);
    else if (ext.test(f)) acc.push(p);
  }
  return acc;
}

const LOOKS = /(^|\n)\s*(Rnds?|Rounds?|R|Rows?)\s+\d+[^\n]{0,40}:|(^|\n)\s*(Foundation|Start|Setup)\b[^\n]{0,20}:|(^|\n)\s*(piece|make)\s/;

/** [id, text] of every built-in text. */
function texts(): [string, string][] {
  const out: [string, string][] = [];
  for (const d of ['data/corpus', 'data/presets', 'data/pixel', 'spec']) {
    for (const p of walk(join(ROOT, d), /\.cro$/)) out.push([p.slice(ROOT.length), readFileSync(p, 'utf8')]);
  }
  for (const p of walk(join(ROOT, 'app/src'), /\.tsx?$/)) {
    const src = ts.createSourceFile(p, readFileSync(p, 'utf8'), ts.ScriptTarget.Latest, false, p.endsWith('x') ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
    const seen = new Set<string>();
    const visit = (n: ts.Node) => {
      if ((ts.isStringLiteral(n) || ts.isNoSubstitutionTemplateLiteral(n)) && LOOKS.test(n.text)) {
        const id = `${p.slice(ROOT.length)}#${h16(n.text)}`;
        if (!seen.has(id)) { seen.add(id); out.push([id, n.text]); }
      }
      ts.forEachChild(n, visit);
    };
    visit(src);
  }
  // the designers' "surprise me" at the page defaults, seeds 1..N (as scripts/chart-sweep.ts makes them)
  const n = Number(arg('--seeds') ?? 0);
  const cache = arg('--cache');
  if (n && cache && existsSync(cache)) {
    const saved = JSON.parse(readFileSync(cache, 'utf8')) as { seeds: number; texts: [string, string][] };
    if (saved.seeds === n) return [...out, ...saved.texts];
  }
  const generated: [string, string][] = [];
  const P0 = paramSetById(paramsFile.default_set) ?? paramsFile.sets[0];
  for (let s = 1; s <= n; s++) {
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
    for (const [k, f] of Object.entries(gen)) generated.push([`${k}#${s}`, f()]);
  }
  if (n && cache) writeFileSync(cache, JSON.stringify({ seeds: n, texts: generated }));
  return [...out, ...generated];
}

const lines: string[] = [];
let compiled = 0, failed = 0;
for (const [id, text] of texts()) {
  let g: string, d: string;
  try {
    const r = compilePattern(text);
    g = r.pattern ? h16(JSON.stringify(r.pattern)) : '-';
    d = h16(JSON.stringify(r.diagnostics));
    if (r.pattern) compiled++; else failed++;
  } catch (e) {
    g = 'THROW'; d = h16(String(e)); failed++;
  }
  lines.push(`${id}\t${g}\t${d}`);
}
const report = lines.join('\n') + '\n';
const out = arg('--out');
if (out) writeFileSync(out, report);
process.stderr.write(`notation identity: ${lines.length} texts, ${compiled} compile, ${failed} with errors\n`);
const base = arg('--compare');
if (base) {
  const before = new Map(readFileSync(base, 'utf8').trim().split('\n').map((l) => { const [id, ...rest] = l.split('\t'); return [id, rest.join('\t')] as const; }));
  let diff = 0, same = 0, added = 0;
  for (const l of lines) {
    const [id, ...rest] = l.split('\t');
    const b = before.get(id);
    if (b === undefined) { added++; continue; }
    if (b === rest.join('\t')) same++;
    else { diff++; process.stdout.write(`DIFF ${id}\n  before ${b}\n  after  ${rest.join('\t')}\n`); }
  }
  const gone = [...before.keys()].filter((id) => !lines.some((l) => l.startsWith(id + '\t'))).length;
  process.stderr.write(`compare: ${same} identical, ${diff} differ, ${added} new, ${gone} gone\n`);
  if (diff) process.exit(1);
} else if (!out) process.stdout.write(report);
