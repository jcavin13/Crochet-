// The summary of one run: verdicts, flags by family, and the pieces a person should open first.
//   cd app && npx tsx ../docs/audit/lace-cycles/report.ts <run>
import { readRun } from './measure';
import { flagsOf, verdictFlag } from './flags';

if (process.argv[1]?.endsWith('report.ts')) {
  const rs = readRun(process.argv[2]), n = (f: (r: (typeof rs)[0]) => boolean) => rs.filter(f).length;
  console.log(`${rs.length} pieces, ${n((r) => !flagsOf(r).length)} without a flag, solve time ${rs.reduce((s, r) => s + r.secs, 0).toFixed(0)} s`);
  const count = (v: string[]) => Object.entries(v.reduce((o, k) => ({ ...o, [k]: (o[k] ?? 0) + 1 }), {} as Record<string, number>)).sort((a, b) => b[1] - a[1]).map(([k, c]) => `${k} ${c}`).join(', ');
  console.log('shown:', count(rs.map((r) => r.shown ?? 'error'))); console.log('flags:', count(rs.flatMap((r) => flagsOf(r).map((f) => f.replace(/ \(.*/, '')))));
  console.log('\nwords contradict the piece:'); for (const r of rs) if (verdictFlag(r)) console.log(`  ${r.id}: ${verdictFlag(r)}, ${Math.round(100 * r.needed!)} %, ${r.card?.split('. ')[0]}`);
  console.log('\nby family: pieces, flagged'); for (const f of [...new Set(rs.map((r) => r.family))].sort()) { const v = rs.filter((r) => r.family === f); console.log(`  ${f}: ${v.length}, ${v.filter((r) => flagsOf(r).length).length}`); }
  console.log('\nflagged:'); for (const r of rs) { const f = flagsOf(r); if (f.length) console.log(`  ${r.id}: ${f.join(', ')}${r.error ? ' ' + r.error : ''}`); }
}
