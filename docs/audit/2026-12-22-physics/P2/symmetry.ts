// Q5: are the repeats alike in the blocked picture? For pieces pinned at n points: turn the state by one repeat and measure
// how far each counting stitch is from the nearest stitch of its round (in stitch widths, median / 90th percentile); the same
// for the flat reference layout the solve starts from. Exact repeats give 0. Cached states (P2_CACHE).
import { existsSync, readFileSync } from 'node:fs'; import { buildNetwork, paramsFor } from './lib'; import { CACHE, sources } from './cache';
import { countsAsStitch, referenceEmbedding, travelNodes } from '../../../../app/src/core/sim/index';
const q = (v: number[], p: number) => { const s = [...v].sort((a, b) => a - b); return s[Math.min(s.length - 1, Math.floor(p * s.length))]; };
const rows: any[] = [];
for (const s of sources()) { const f = `${CACHE}/${s.name}.json`; if (!existsSync(f) || s.set === 'project') continue; const d = JSON.parse(readFileSync(f, 'utf8')); if (d.error || !d.X || d.kind !== 'circle' || !(d.repeats >= 3)) continue;
  const pat = s.load(), net = buildNetwork(pat, paramsFor(pat)), e = referenceEmbedding(net), trav = travelNodes(net.graph), n = d.repeats, g = net.graph;
  const dev = (P: ArrayLike<number | null>, st: number) => { const pn = d.pins.map((p: any) => p.node); let cx = 0, cy = 0; for (const p of pn) { cx += P[st * p]! / pn.length; cy += P[st * p + 1]! / pn.length; } const c = Math.cos(2 * Math.PI / n), sn = Math.sin(2 * Math.PI / n), out: number[] = [];
    for (const R of g.rounds) { const ids: number[] = []; for (let i = Math.max(0, R.first); i <= R.last; i++) if (countsAsStitch(g.nodes[i]) && !trav.has(i) && P[st * i] !== null && !Number.isNaN(P[st * i])) ids.push(i); if (ids.length < n || ids.length % n) continue;
      for (const i of ids) { const x = P[st * i]! - cx, y = P[st * i + 1]! - cy, rx = cx + c * x - sn * y, ry = cy + sn * x + c * y; let m = Infinity; for (const j of ids) m = Math.min(m, Math.hypot(P[st * j]! - rx, P[st * j + 1]! - ry)); out.push(m / net.width[i]); } } return out; };
  const a = dev(e.P, 2), b = dev(d.X, 3); if (a.length < 12) continue; rows.push({ name: `${s.set} ${s.name}`, n, r5: q(a, 0.5), r9: q(a, 0.9), b5: q(b, 0.5), b9: q(b, 0.9) }); }
rows.sort((x, y) => y.b9 - x.b9); console.log(`${rows.length} pieces; 90 % distance over 0.5 stitch width: blocked ${rows.filter((r) => r.b9 > 0.5).length}, reference layout ${rows.filter((r) => r.r9 > 0.5).length}; over 1: ${rows.filter((r) => r.b9 > 1).length}, ${rows.filter((r) => r.r9 > 1).length}; medians of the 90 % value: blocked ${q(rows.map((r) => r.b9), 0.5).toFixed(2)}, layout ${q(rows.map((r) => r.r9), 0.5).toFixed(2)}`);
const ok = rows.filter((r) => r.r9 <= 0.25); console.log(`(outer repeats can outnumber the piece's own symmetry, so read only pieces whose layout repeats exactly:) layout <= 0.25: ${ok.length}; of them blocked > 0.5: ${ok.filter((r) => r.b9 > 0.5).length}, > 1: ${ok.filter((r) => r.b9 > 1).length}`);
for (const r of ok.slice(0, 20)) console.log(`  ${r.name} (${r.n} repeats): blocked ${r.b5.toFixed(2)} / ${r.b9.toFixed(2)}; layout ${r.r5.toFixed(2)} / ${r.r9.toFixed(2)}`);
