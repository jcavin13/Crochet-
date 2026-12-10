/**
 * npx tsx scripts/blocking-convergence.ts OUT.jsonl [--shard i/n] [--only a,b] [--no-retry]
 *
 * The blocked view's solver convergence (docs/blocking_solver_convergence_2026-12-10.md): runs
 * `blockFlat` as it is on every data/corpus/*.cro, every canonical fixture and every source of the
 * lab's blocking references (spec/fixtures/extra/*.graph.json, spec/fixtures/extra/blocking/*.graph.json),
 * and appends one JSON line per piece to OUT: verdict, needed, s, natural, converged, the shown
 * solve's largest gradient component relative to the force scale f_taut (k_course × chain
 * stiffness × taut_strain), its iterations, every solve's convergence, the `disagrees` count and the
 * run time. Pieces already in OUT are skipped. Nothing is written into the repository.
 */
import { appendFileSync, existsSync, readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { compilePattern } from '../src/core/notation/index';
import { blockFlat, buildNetwork } from '../src/core/sim/index';
import { solveSettings } from '../src/core/sim/blockflat';
import { paramsFor, simConfig } from '../src/core/params/index';
import { now } from '../src/core/sim/lbfgs';
import type { Pattern } from '../src/core/graph/types';

const root = fileURLToPath(new URL('../../', import.meta.url));
const args = process.argv.slice(2);
const out = args[0];
const shardArg = args.indexOf('--shard') >= 0 ? args[args.indexOf('--shard') + 1] : '1/1';
const [si, sn] = shardArg.split('/').map(Number);
if (args.includes('--no-retry')) solveSettings.retry = false;
const only = new Set((args.indexOf('--only') >= 0 ? args[args.indexOf('--only') + 1] : '').split(',').filter(Boolean));

const done = new Set<string>();
if (existsSync(out)) for (const l of readFileSync(out, 'utf8').split('\n')) if (l.trim()) done.add(JSON.parse(l).name);

type Src = { name: string; set: string; load: () => Pattern };
const srcs = new Map<string, Src>();
const json = (p: string) => () => JSON.parse(readFileSync(p, 'utf8')) as Pattern;
for (const f of readdirSync(root + 'data/corpus').filter((f) => f.endsWith('.cro')).sort()) {
  const name = f.replace(/\.cro$/, '');
  srcs.set(name, {
    name, set: 'corpus', load: () => {
      const c = compilePattern(readFileSync(root + 'data/corpus/' + f, 'utf8'));
      if (!c.pattern) throw new Error('does not compile');
      return c.pattern;
    },
  });
}
for (const [dir, set] of [['spec/fixtures/', 'fixture'], ['spec/fixtures/extra/', 'ref'], ['spec/fixtures/extra/blocking/', 'ref']] as const) {
  for (const f of readdirSync(root + dir).filter((f) => f.endsWith('.graph.json')).sort()) {
    const name = f.replace(/\.graph\.json$/, '');
    if (!srcs.has(name)) srcs.set(name, { name, set, load: json(root + dir + f) });
  }
}
const list = [...srcs.values()].filter((s, k) => !done.has(s.name) && (!only.size || only.has(s.name)) && k % sn === si - 1);
for (const s of list) {
  const rec: Record<string, unknown> = { name: s.name, set: s.set };
  try {
    const pat = s.load();
    const net = buildNetwork(pat, paramsFor(pat));
    rec.nodes = net.nNodes;
    const fTaut = simConfig.k_course * (net.params.stitches.ch?.stiffness ?? 1) * simConfig.blocking.taut_strain;
    const t0 = now();
    const b = blockFlat(net);
    rec.seconds = (now() - t0) / 1000;
    const shown = b.solves.filter((x) => x.s === b.shownS).pop();
    Object.assign(rec, {
      verdict: b.verdict, reason: b.reason, needed: b.needed, s: b.s, shown_s: b.shownS, natural: b.natural,
      converged: b.converged, disagrees: b.disagrees.length, f_taut: fTaut,
      convergence: b.convergence
        ? { converged: b.convergence.converged, grad_rel: b.convergence.gradRel, iters: b.convergence.iters, status: b.convergence.status, retried: b.convergence.retried, solves: b.convergence.solves, solves_converged: b.convergence.solvesConverged }
        : (shown ? { converged: b.converged, grad_rel: shown.gnorm / fTaut, iters: shown.iters } : null),
      solves: b.solves.map((x) => ({ s: x.s, iters: x.iters, converged: x.converged, grad_rel: x.gnorm / fTaut, ms: x.ms, status: x.status, retried: x.retried })),
    });
  } catch (e) {
    rec.error = String(e);
  }
  appendFileSync(out, JSON.stringify(rec) + '\n');
  console.log(`${s.name.padEnd(48)} ${String(rec.verdict ?? rec.error).padEnd(22)} conv ${rec.converged} ${Number(rec.seconds ?? 0).toFixed(1)}s`);
}
