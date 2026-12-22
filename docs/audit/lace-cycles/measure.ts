// Blocks every piece of a sample as the app does and stores one JSON line each.
//   cd app && npx tsx ../docs/audit/lace-cycles/measure.ts <sample: control | 1 | 2 | 3> <run name> [--jobs 2] [--limit 240] [--only text]
// Writes out/runs/<run>/results.jsonl and the drawn states in out/runs/<run>/pos/. Run it again to resume: pieces already
// stored are skipped. A piece over the time limit (seconds) is stored as an error; delete its line to try again.
import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { fork, type ChildProcess } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import type { Piece } from './sample';
import type { Metrics } from './metrics';

export const OUT = fileURLToPath(new URL('./out/', import.meta.url));
const SAMPLES = fileURLToPath(new URL('./samples/', import.meta.url)), KEPT = fileURLToPath(new URL('./results/', import.meta.url));
export interface Rec {
  id: string; family: string; src: string; expect: string; nodes: number; hash: string; error?: string; secs: number;
  kind?: string; shown?: 'FLAT' | 'FIRM' | 'NO' | "can't judge" | 'not judged' | 'no layout'; headline?: string; card?: string; verdict?: string; reason?: string; unreliable?: string;
  needed?: number; s?: number | null; natural?: number; converged?: boolean; gradRel?: number; solves?: number; disagrees?: number; sizeMm?: [number, number];
  joins?: { n: number; bad: string[]; gapBlocked: number; gapFree: number | null; wordsMissing?: string }; m?: Omit<Metrics, 'marks'>;
}
export const fileOf = (id: string) => id.replace(/[^\w.+-]+/g, '~');

/** the whole measurement of one piece (runs in a child process) */
async function one(p: Piece, dir: string, limit: number): Promise<Rec> {
  const { compile } = await import('./sample'), E = await import('./engine'), { metrics } = await import('./metrics');
  const { createElement: h } = await import('../../../app/node_modules/react/index.js'), { renderToStaticMarkup } = await import('../../../app/node_modules/react-dom/server.node.js');
  const V: any = await import('../../../app/src/features/sim/BlockVerdict'), Q: any = await import('../../../app/src/features/sim/explain');
  const t0 = Date.now(), secs = () => (Date.now() - t0) / 1000, base = { id: p.id, family: p.family, src: p.src, expect: p.expect, nodes: p.nodes, hash: p.hash };
  const pat = compile(p.text), params = E.paramsFor(pat), graph = pat.graph;
  // the same call as the app's 3D page in Blocked (features/sim/driver.ts): no explicit pins, pin mode auto
  const sim = E.createSim(graph, params, { blocked: true, pinMode: 'auto', start: 'form' }); while (!sim.step(500).done) if (secs() > limit) throw new Error(`over ${limit} s`);
  const solveSecs = secs(), b = sim.block()!, X = Float64Array.from(sim.positions), net: any = sim.network, f: any = b.flat;
  if (!f) return { ...base, secs: solveSecs, shown: 'no layout', headline: b.message, verdict: b.verdict };
  const strip = (s: string) => s.replace(/<[^>]+>/g, ' ').replace(/&#x27;/g, "'").replace(/\s+/g, ' ').replace(/\s+([.;,)])/g, '$1').trim(), un = Q.verdictReliability(f);
  const kind = Q.pieceKind(graph, E.analyzeFlatness(graph, params, { rule: 'v0.4.4' } as any), pat.meta.params), emb: any = E.referenceEmbedding(net);
  const { marks, ...m } = metrics(net, emb, X, f);
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity; for (let i = 0; i < net.nNodes; i++) if (!Number.isNaN(X[3 * i])) { x0 = Math.min(x0, X[3 * i]); x1 = Math.max(x1, X[3 * i]); y0 = Math.min(y0, X[3 * i + 1]); y1 = Math.max(y1, X[3 * i + 1]); }
  const rec: Rec = {
    ...base, secs: solveSecs, kind: emb.kind === 'outline' ? (net.c2c ? 'tiles' : net.stadium ? 'stadium' : net.outline ? 'outline' : 'geodesic') : emb.kind, verdict: f.verdict, reason: f.reason, unreliable: un?.why,
    shown: un ? "can't judge" : ({ 'blocks flat': 'FLAT', 'firm pinning': 'FIRM', 'will not block flat': 'NO', 'not judged': 'not judged' } as any)[f.verdict],
    headline: strip(renderToStaticMarkup(h(V.BlockVerdict, { flat: f }))), card: strip(renderToStaticMarkup(h(V.BlockExplain, { flat: f, kind }))),
    needed: f.needed, s: f.s, natural: f.natural, converged: f.convergence.converged, gradRel: f.convergence.gradRel, solves: f.solves, disagrees: f.disagrees.length, sizeMm: [x1 - x0, y1 - y0], m,
  };
  if (net.project) {
    // the blocked picture's gaps, and the join list the app shows (it belongs to the free state)
    const J = net.project.joins, gap = J.map((j: any) => E.joinReport(net, X, j).gap).filter((x: number) => !Number.isNaN(x)); rec.joins = { n: J.length, bad: [], gapBlocked: Math.max(0, ...gap), gapFree: null };
    if (graph.nodes.length > E.PROJECT_MAX_NODES) rec.joins.wordsMissing = 'too large for the free view';
    else { const fr = E.createSim(graph, params, { blocked: false, start: 'form' }), t1 = Date.now(); let done = false; while (!(done = fr.step(500).done)) if (Date.now() - t1 > 90000 || secs() > limit) break; const rep = done ? fr.project() : undefined; if (!rep) rec.joins.wordsMissing = 'free solve over 90 s'; else { rec.joins.bad = rep.joins.filter((j: any) => j.verdict !== 'flat').map((j: any) => j.message); rec.joins.gapFree = Math.max(0, ...rep.joins.map((j: any) => j.gap)); } }
  }
  const links: number[] = []; for (let q = 0; q < net.m; q++) if (net.kind[q] <= 1 && net.I[q] < net.nNodes && net.J[q] < net.nNodes) links.push(net.I[q], net.J[q], net.kind[q]);
  const r2 = (x: number) => (Number.isNaN(x) ? null : +x.toFixed(2));
  writeFileSync(`${dir}/pos/${fileOf(p.id)}.json`, JSON.stringify({ X: Array.from({ length: 2 * net.nNodes }, (_, k) => r2(X[3 * (k >> 1) + (k & 1)])), P: Array.from({ length: 2 * net.nNodes }, (_, k) => r2(emb.P[k])), pins: f.pins.map((q: any) => q.node), round: graph.nodes.map((q: any) => q.round), links, marks }));
  return rec;
}

/** a run's lines: from out/runs/<run>, else a committed one from results/<run>.jsonl */
export function readRun(run: string): Rec[] { let f = `${OUT}runs/${run}/results.jsonl`; if (!existsSync(f)) f = `${KEPT}${run}.jsonl`; const by = new Map<string, Rec>(); if (existsSync(f)) for (const l of readFileSync(f, 'utf8').split('\n')) if (l) { const r = JSON.parse(l); by.set(r.id, r); } return [...by.values()]; }

if (process.argv[1]?.endsWith('measure.ts') && process.send) {
  // child: one piece at a time, on request
  process.on('message', async (q: { p: Piece; dir: string; limit: number }) => { let r: Rec; const t = Date.now(); try { r = await one(q.p, q.dir, q.limit); } catch (e: any) { const { id, family, src, expect, nodes, hash } = q.p; r = { id, family, src, expect, nodes, hash, secs: (Date.now() - t) / 1000, error: String(e?.message ?? e).slice(0, 300) }; } process.send!(r); });
} else if (process.argv[1]?.endsWith('measure.ts')) {
  const args = process.argv.slice(2), opt = (k: string, d: string) => { const i = args.indexOf('--' + k); return i < 0 ? d : args.splice(i, 2)[1]; };
  const jobs = Math.min(2, Number(opt('jobs', '2'))), limit = Number(opt('limit', '240')), only = opt('only', ''), [sample, run] = args; if (!run) { console.error('usage: measure.ts <control | cycle> <run name> [--jobs 2] [--limit 240] [--only text]'); process.exit(1); }
  const dir = `${OUT}runs/${run}`; mkdirSync(dir + '/pos', { recursive: true });
  const all: Piece[] = JSON.parse(readFileSync(`${SAMPLES}${sample}.json`, 'utf8')), have = new Set(readRun(run).map((r) => r.id + r.hash)), todo = all.filter((p) => !have.has(p.id + p.hash) && p.id.includes(only)), t0 = Date.now(); let k = 0, done = 0;
  console.log(`${all.length} pieces, ${all.length - todo.length} not to do, ${jobs} processes, limit ${limit} s each`);
  const lane = () => new Promise<void>((end) => {
    let c: ChildProcess | null = null, timer: NodeJS.Timeout;
    const next = () => {
      const p = todo[k++]; if (!p) { c?.kill(); end(); return; }
      if (!c) c = fork(fileURLToPath(import.meta.url));
      const me = c; let over = false;
      const finish = (r: Rec) => { if (over) return; over = true; clearTimeout(timer); me.removeAllListeners(); appendFileSync(`${dir}/results.jsonl`, JSON.stringify(r) + '\n'); console.log(`${++done}/${todo.length} ${r.id}: ${r.error ? 'ERROR ' + r.error : r.shown} ${r.secs.toFixed(1)} s`); next(); };
      const fail = (why: string) => { c = null; me.kill('SIGKILL'); const { id, family, src, expect, nodes, hash } = p; finish({ id, family, src, expect, nodes, hash, secs: limit, error: why }); };
      timer = setTimeout(() => fail(`over ${limit} s`), (limit + 20) * 1000);
      me.once('message', (r) => finish(r as Rec)); me.once('exit', (code) => fail(`the process ended (${code})`));
      me.send({ p, dir, limit });
    };
    next();
  });
  void Promise.all(Array.from({ length: jobs }, lane)).then(() => console.log(`done in ${((Date.now() - t0) / 60000).toFixed(1)} min`));
}
