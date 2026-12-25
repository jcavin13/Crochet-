// Rewrites the app's own strict patterns in loose styles and reads them back.
//   cd app && npx tsx --tsconfig tsconfig.json ../docs/audit/2026-12-24-paste/messer.mts [seeds per text] [first seed] [filter] [-v] [--bare]
//   --bare: without any counts, and plain lists written "sc 2, inc around"
import { readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';
const root = process.cwd();
const { measure, parting } = await import(join(root, 'src/core/paste/measure.ts'));
const { mess, NoLooseWords } = await import(join(root, 'src/core/paste/messer.ts'));
const { compilePattern } = await import(join(root, 'src/core/notation/index.ts'));
const args = process.argv.slice(2).filter((x) => !x.startsWith('-'));
const seeds = parseInt(args[0] ?? '1', 10), first = parseInt(args[1] ?? '1', 10), only = args[2] ?? '';
const loud = process.argv.includes('-v'), bare = process.argv.includes('--bare');
const out = process.argv.find((x) => x.startsWith('--out='))?.slice(6);
const files: string[] = [];
const walk = (d: string) => { for (const f of readdirSync(d).sort()) { const p = join(d, f); if (statSync(p).isDirectory()) walk(p); else if (f.endsWith('.cro')) files.push(p); } };
walk(join(root, '../data/presets')); walk(join(root, '../data/corpus')); walk(join(root, '../spec/fixtures'));
const tally: Record<string, number> = { right: 0, asked: 0, said: 0, wrong: 0 };
const by: Record<string, Record<string, number>> = {};
const skipped: Record<string, number> = {};
let alarms = 0, quiet = 0, rounds = 0, read = 0;
const bad: string[] = [];
let n = 0;
for (const f of files) {
  const name = relative(join(root, '..'), f);
  if (only && !name.includes(only)) continue;
  const strict = readFileSync(f, 'utf8');
  const c = compilePattern(strict);
  if (!c.pattern || c.ast?.version !== 2) { skipped['does not compile, or notation 1'] = (skipped['does not compile, or notation 1'] ?? 0) + 1; continue; }
  if (c.pattern.graph.nodes.length > 6000) { skipped['more than 6000 stitches'] = (skipped['more than 6000 stitches'] ?? 0) + 1; continue; }
  for (let k = 0; k < seeds; k++) {
    n++;
    const seed = (first + k) * 7919 + n * 104729;
    let m;
    try { m = mess(strict, seed, { bare }); } catch (e) { if (e instanceof NoLooseWords) { skipped[e.message] = (skipped[e.message] ?? 0) + 1; break; } throw e; }
    let r;
    const t0 = performance.now();
    try { r = measure(m.text, strict); } catch (e) { console.log(`CRASH ${name} seed ${seed}: ${(e as Error).stack?.split('\n').slice(0, 4).join(' | ')}`); tally.wrong++; continue; }
    const ms = performance.now() - t0;
    tally[r.outcome]++;
    const group = name.split('/').slice(1, 3).join('/');
    (by[group] ??= { right: 0, asked: 0, said: 0, wrong: 0 })[r.outcome]++;
    if (r.outcome === 'right' && r.questions === 0) quiet++;
    if (r.outcome === 'right') for (const q of r.result.remarks) if (q.kind === 'count') { alarms++; if (loud) console.log(`alarm ${name} ${seed}: ${q.line} ${q.text} | ${m.text.split('\n')[q.line - 1].slice(0, 300)}`); }
    rounds += r.result.total; read += r.result.read;
    if (r.outcome !== 'right') bad.push(`${r.outcome} ${name} ${seed}`);
    if (loud && r.outcome !== 'right') {
      console.log(`\n${r.outcome} ${name} seed ${seed} (${ms.toFixed(0)} ms)`);
      const lines = r.result.lines.filter((l: { status: string }) => l.status === 'not understood');
      for (const l of lines.slice(0, 2)) console.log(`   ${l.line} ${l.text.slice(0, 260)}\n      -> ${l.why}`);
      if (r.outcome === 'wrong' || !lines.length) { console.log(m.text.replace(/^/gm, '   | ').slice(0, 1500)); console.log(r.result.text.replace(/^/gm, '   > ').slice(0, 1800)); console.log(strict.slice(strict.search(/^(Rnd|Row|Foundation)/m)).replace(/^/gm, '   = ').slice(0, 1500)); }
      if (r.result.ok) console.log(`   ≠ ${parting(r.result.text, strict)}`);
      for (const q of r.result.remarks.filter((x: { kind: string }) => x.kind === 'count').slice(0, 3)) console.log(`   · ${q.line} ${q.text}`);
    } else if (ms > 3000) console.log(`slow ${name} ${ms.toFixed(0)} ms`);
  }
}
console.log('\nby set', JSON.stringify(by, null, 0));
console.log('left out of the measurement:', JSON.stringify(skipped));
console.log(`false alarms (a correct reading with a warning): ${alarms}`);
console.log(`${tally.right + tally.asked + tally.said + tally.wrong} texts read; right ${tally.right} (${quiet} without a question), asked ${tally.asked}, said so ${tally.said}, WRONG WITHOUT ASKING ${tally.wrong}; rounds read ${read}/${rounds}`);
if (out) writeFileSync(out, bad.join('\n') + '\n');
