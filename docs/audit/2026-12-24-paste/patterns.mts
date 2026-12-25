// Reads the loosely written patterns of a set and compares them with what they mean.
//   cd app && npx tsx --tsconfig tsconfig.json ../docs/audit/2026-12-24-paste/patterns.mts practice [name] [-v] [--no-counts]
//   --no-counts: the numbers behind the rounds, "(24)", "- 36 sts", "= 12", are taken out first
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
const root = process.cwd();
const { measure } = await import(join(root, 'src/core/paste/measure.ts'));
const { compilePattern } = await import(join(root, 'src/core/notation/index.ts'));
const set = process.argv[2] ?? 'practice';
const only = process.argv[3] && !process.argv[3].startsWith('-') ? process.argv[3] : '';
const loud = process.argv.includes('-v'), bare = process.argv.includes('--no-counts');
/** The text without the numbers that the reader itself takes for counts. */
const { cleanText } = await import(join(root, 'src/core/paste/clean.ts'));
const { sortLines } = await import(join(root, 'src/core/paste/lines.ts'));
const { takeCount } = await import(join(root, 'src/core/paste/count.ts'));
const words = await import(join(root, 'src/core/paste/words.ts'));
type T = { line: number; start: number; end: number };
const strip = (t: string): string => {
  const lines: { line: number; text: string }[] = cleanText(t);
  const cut: T[] = [];
  for (const p of sortLines(lines).parts) for (const b of p.blocks) {
    if (b.t === 'note') continue;
    for (let toks: T[] = words.join(b.toks), k = 0; k < 3; k++) { const got = takeCount(toks); if (!got.count) break; cut.push(...toks.filter((x) => !got.toks.includes(x))); toks = got.toks; }
  }
  return lines.map((l) => [...l.text].map((ch, i) => (cut.some((x) => x.line === l.line && x.start <= i && i < x.end) ? ' ' : ch)).join('').replace(/[\s–=:|-]+$/, '')).join('\n');
};
const dir = set.startsWith('/') ? set : join(root, 'src/core/paste/testdata', set);
const tally: Record<string, number> = {}, plain: Record<string, number> = {};
let read = 0, total = 0;
for (const f of readdirSync(dir).filter((x) => x.endsWith('.txt') && x.includes(only)).sort()) {
  const [head, rest] = readFileSync(join(dir, f), 'utf8').split(/^---- pasted\n/m);
  const [pasted, means] = rest.split(/^---- means\n/m);
  const rows = /^rows:\s*(\d+)/m.exec(head)?.[1];
  const m = measure(bare ? strip(pasted) : pasted, means, rows ? { rows: +rows } : {});
  tally[m.outcome] = (tally[m.outcome] ?? 0) + 1;
  const c = m.result.checks;
  if (c.yes + c.no === 0) plain[m.outcome] = (plain[m.outcome] ?? 0) + 1;
  read += m.result.read; total += m.result.total;
  console.log(`${m.outcome.padEnd(6)} ${f.replace('.txt', '').padEnd(30)} ${m.result.read}/${m.result.total} rounds, ${m.questions} question${m.questions === 1 ? '' : 's'}${m.result.ok ? '' : ' (nothing compiles)'}`);
  if (loud) {
    console.log(m.result.text.replace(/^/gm, '   | '));
    if (m.outcome !== 'right') for (const d of compilePattern(m.result.text).diagnostics) console.log('   ! ', d.line, d.code, d.message.slice(0, 160));
    for (const l of m.result.lines) if (l.status !== 'blank') console.log(`   ${String(l.line).padStart(3)} ${l.status.padEnd(14)} ${l.text.slice(0, 70).padEnd(72)} ${l.to.join(',')} ${l.why ?? ''}`);
    for (const q of m.result.questions) console.log(`   ? [${q.id}] ${q.ask} ${q.options.map((o: { id: string; label: string }) => `${o.id === q.taken ? '>' : ''}${o.label}`).join(' / ')} — ${q.why}`);
    for (const q of m.result.remarks) console.log(`   · ${q.line} ${q.kind}: ${q.text}`);
    if (m.outcome !== 'right') console.log(means.replace(/^/gm, '   = '));
  }
}
if (!only) console.log('those without a number to check against:', JSON.stringify(plain));
console.log(JSON.stringify(tally), `rounds read ${read}/${total}`);
