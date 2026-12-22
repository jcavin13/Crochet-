// E5: the shape measure along the old axis (first to last round's centroid) and along the fabric's own normal, on the same
// saved positions (states.ts).   axis.ts <posdir> <free|table> <out.jsonl>
import { file, paramsFor, buildNetwork, networkMetric, simConfig } from './lib';
import { shapeMetric } from '../../../../app/src/core/sim/metrics';
import { usesPcaAxis } from '../../../../app/src/core/sim/index';
import { analyzeFlatness } from '../../../../app/src/core/flatness/index';
import { flatIntended } from '../../../../app/src/features/sim/explain';
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
const [dir, mode, out] = process.argv.slice(2); const rows: any[] = [];
for (const f of readdirSync(dir).filter((x) => x.endsWith(`.${mode}.bin`)).sort()) { const p = f.replace(`.${mode}.bin`, '').replace(/__/g, '/'); const pat = file(p), g = pat.graph, par = paramsFor(pat), net = buildNetwork(pat, par); const b = readFileSync(`${dir}/${f}`); const X = Float64Array.from(new Float32Array(b.buffer, b.byteOffset, b.byteLength / 4)).subarray(0, 3 * net.nNodes); const rr = net.particleRound.subarray(0, net.nNodes);
  const pca = shapeMetric(X, rr, simConfig, { pca: true }); const cen = (r: number) => { const c = [0, 0, 0]; let k = 0; for (let i = 0; i < net.nNodes; i++) if (rr[i] === r) { for (let d = 0; d < 3; d++) c[d] += X[3 * i + d]; k++; } return c.map((v) => v / k); };
  const R = [...new Set(rr)].sort((a, c) => a - c), a = cen(R[R.length - 1]).map((v, d) => v - cen(R[0])[d]), na = Math.hypot(...a);
  const old = usesPcaAxis(g) || !(na > simConfig.axis_min * pca.Rg) ? pca : shapeMetric(X, rr, simConfig, { axis: a.map((v) => v / na) as any }); const now = networkMetric(net, X, simConfig, mode === 'table' ? [0, 0, 1] : undefined);
  const flat = analyzeFlatness(g, par, { rule: 'v0.4.4' }); const dot = Math.abs(old.axis.reduce((s, v, d) => s + v * now.axis[d], 0));
  rows.push({ p, n: net.nNodes, closed: flat.rounds.some((r) => r.closing), opens: flatIntended(g, flat, par.id) ? 'blocked' : 'free', rows: usesPcaAxis(g), old: old.class, A0: +old.A.toFixed(3), W0: +old.W.toFixed(3), now: now.class, A1: +now.A.toFixed(3), W1: +now.W.toFixed(3), kind: now.axisKind, turn: Math.round((180 / Math.PI) * Math.acos(Math.min(1, dot))) }); }
writeFileSync(out, rows.map((r) => JSON.stringify(r)).join('\n') + '\n');
const ch = rows.filter((r) => r.old !== r.now); console.log(rows.length, 'pieces;', rows.filter((r) => r.turn > 45).length, 'axes turned by more than 45 degrees;', ch.length, 'shape words changed; closed forms', rows.filter((r) => r.closed).length, 'of which changed', ch.filter((r) => r.closed).length, 'largest turn', Math.max(0, ...rows.filter((r) => r.closed).map((r) => r.turn)));
for (const r of ch) console.log(`  ${r.p} ${r.old} (${r.A0}, ${r.W0}) -> ${r.now} (${r.A1}, ${r.W1}) turned ${r.turn}${r.closed ? ' CLOSED' : ''} opens ${r.opens}`);
