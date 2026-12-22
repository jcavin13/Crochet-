// What improved and what got worse between two runs, on the pieces they share.
//   cd app && npx tsx ../docs/audit/lace-cycles/compare.ts <run a> <run b> [--all]
// A piece whose pattern text changed between the runs is listed and left out. Without --all, at most 25 lines a list.
import { readRun, type Rec } from './measure';
import { FLAGS, flagsOf } from './flags';

if (process.argv[1]?.endsWith('compare.ts')) {
  const args = process.argv.slice(2), cap = args.includes('--all') ? Infinity : 25, [a, b] = args.filter((x) => x !== '--all'), A = new Map(readRun(a).map((r) => [r.id, r])), B = readRun(b);
  const both = B.filter((r) => A.get(r.id)?.hash === r.hash).map((r) => [A.get(r.id)!, r] as [Rec, Rec]), changed = B.filter((r) => A.has(r.id) && A.get(r.id)!.hash !== r.hash);
  if (!both.length) { console.error('no shared pieces'); process.exit(1); }
  const list = (title: string, v: string[]) => { console.log(`\n${title}: ${v.length}`); for (const l of v.slice(0, cap)) console.log('  ' + l); if (v.length > cap) console.log(`  … ${v.length - cap} more (--all)`); };
  const say = (r: Rec) => (r.error ? 'error' : `${r.shown}${r.needed !== undefined ? ` ${Math.round(100 * r.needed)} %` : ''}`);
  console.log(`${a} -> ${b}: ${both.length} shared pieces, ${B.length - both.length} only in ${b} or changed`); if (changed.length) list('pattern text changed, left out', changed.map((r) => r.id));
  list('shown verdict changed', both.filter(([x, y]) => x.shown !== y.shown || !x.error !== !y.error).map(([x, y]) => `${x.id} (${x.expect}): ${say(x)} -> ${say(y)}`));
  // a flag's name without its counts, so `joins (2 of 4)` and `joins (1 of 4)` are one flag
  const names = (r: Rec) => new Set(flagsOf(r).map((f) => f.replace(/ \(.*/, ''))), only = (p: Set<string>, q: Set<string>) => [...p].filter((f) => !q.has(f));
  list('flags cleared', both.flatMap(([x, y]) => { const f = only(names(x), names(y)); return f.length ? [`${x.id}: ${f.join(', ')}`] : []; }));
  list('NEW flags', both.flatMap(([x, y]) => { const f = only(names(y), names(x)); return f.length ? [`${x.id}: ${f.join(', ')}`] : []; }));
  console.log('\nmeasure      limit  over: a    b   median: a      b   better  worse   (moved by more than a tenth of the limit)');
  const worst: string[] = [], best: string[] = [];
  for (const f of FLAGS) {
    const v = both.map(([x, y]) => [f.value(x), f.value(y), x.id] as [number | null, number | null, string]).filter((q): q is [number, number, string] => q[0] !== null && q[1] !== null), mid = (k: 0 | 1) => { const s = v.map((q) => q[k]).sort((p, q) => p - q); return s.length ? s[s.length >> 1] : NaN; }, step = 0.1 * f.limit;
    const w = v.filter((q) => q[1] - q[0] > step), g = v.filter((q) => q[0] - q[1] > step), line = (q: [number, number, string]) => `${f.key} ${q[2]}: ${q[0].toFixed(2)} -> ${q[1].toFixed(2)}`;
    console.log(`${f.key.padEnd(12)} ${String(f.limit).padStart(5)} ${String(v.filter((q) => q[0] >= f.limit).length).padStart(8)} ${String(v.filter((q) => q[1] >= f.limit).length).padStart(4)} ${mid(0).toFixed(3).padStart(11)} ${mid(1).toFixed(3).padStart(6)} ${String(g.length).padStart(8)} ${String(w.length).padStart(6)}`);
    worst.push(...w.sort((p, q) => q[1] - q[0] - (p[1] - p[0])).slice(0, 4).map(line)); best.push(...g.sort((p, q) => q[0] - q[1] - (p[0] - p[1])).slice(0, 4).map(line));
  }
  list('largest improvements, four a measure', best); list('largest losses, four a measure', worst);
  const t = (k: 0 | 1) => both.reduce((s, p) => s + p[k].secs, 0); console.log(`\nsolve time ${t(0).toFixed(0)} s -> ${t(1).toFixed(0)} s (depends on what else the machine runs)`);
}
