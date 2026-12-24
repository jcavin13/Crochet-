// The words of vintage patterns as they were printed (data/corpus/sources, below the "---"), read as
// they stand and compared with the careful transcription of the same pattern. A folder of other raw
// texts (Gutenberg, OCR; not kept in the repository) can be given: <name>.txt beside the corpus name.
//   cd app && npx tsx --tsconfig tsconfig.json ../docs/audit/2026-12-24-paste/vintage.mts [folder] [-v] [name]
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
const root = process.cwd();
const { readPattern } = await import(join(root, 'src/core/paste/read.ts'));
const { signature } = await import(join(root, 'src/core/paste/same.ts'));
const { compilePattern } = await import(join(root, 'src/core/notation/index.ts'));
const args = process.argv.slice(2), loud = args.includes('-v');
const dir = args.find((a) => a.startsWith('/')) ?? join(root, '../data/corpus/sources');
const only = args.find((a) => !a.startsWith('/') && !a.startsWith('-')) ?? '';
/** round by round: the stitches made, by kind (chains and slip stitches aside: the prints rarely say how a round is joined) */
const rounds = (g: any): string[] => g.rounds.filter((r: any) => r.kind !== 'foundation').map((r: any) => { const c: Record<string, number> = {}; for (let i = r.first; i <= r.last; i++) { const n = g.nodes[i]; if (n.type === 'slst' || (n.type === 'ch' && !n.countsAs)) continue; const t = n.type === 'ch' ? n.countsAs : n.type; c[t] = (c[t] ?? 0) + 1; } return JSON.stringify(Object.entries(c).sort()); });
const tally: Record<string, number> = {};
let read = 0, total = 0, same = 0, rows = 0, silent = 0;
for (const f of readdirSync(dir).filter((x) => x.endsWith('.txt') && x.includes(only)).sort()) {
  const raw = readFileSync(join(dir, f), 'utf8');
  const text = /^---\s*$/m.test(raw) ? raw.split(/^---\s*$/m).slice(1).join('\n') : raw;
  const cro = join(root, '../data/corpus', f.replace(/\.txt$/, '.cro'));
  const want = existsSync(cro) ? compilePattern(readFileSync(cro, 'utf8')).pattern : undefined;
  const r = readPattern(text);
  const got = compilePattern(r.text).pattern;
  read += r.read; total += r.total;
  const full = r.ok && r.read === r.total && r.total > 0;
  const a = got ? rounds(got.graph) : [], b = want ? rounds(want.graph) : [];
  let k = 0; while (k < a.length && k < b.length && a[k] === b[k]) k++;
  const exact = !!got && !!want && signature(got.graph) === signature(want.graph);
  const says = r.questions.length + r.remarks.filter((m: any) => m.kind === 'count').length + (full ? 0 : 1);
  const kind = exact ? 'same graph' : full && k === a.length && k === b.length ? 'all read, same stitches' : full ? (says ? 'all read, asks or doubts' : 'all read, differs') : r.read > 0 ? 'read in part' : 'not read';
  tally[kind] = (tally[kind] ?? 0) + 1;
  if (r.read > 0) { same += k; rows += a.length; if (k < a.length && !says) silent++; }
  console.log(`${kind.padEnd(26)} ${f.replace('.txt', '').padEnd(46)} ${r.read}/${r.total} rounds read, ${k} of ${a.length} with the stitches of the transcription (${b.length}), ${r.questions.length} questions`);
  if (loud) { console.log(r.text.replace(/^/gm, '   | ')); for (const l of r.lines) if (l.status !== 'blank' && l.status !== 'read') console.log(`     ${l.line} ${l.status}: ${l.text.slice(0, 90)} -> ${l.why ?? ''}`); for (const m of r.remarks) console.log(`   · ${m.line} ${m.kind}: ${m.text}`); }
}
console.log(JSON.stringify(tally), `rounds read ${read}/${total}; of the ${rows} rounds made, ${same} have the stitches of the transcription`);
