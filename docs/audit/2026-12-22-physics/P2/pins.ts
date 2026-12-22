// Q4: pins that are not on the edge. No solve: the reference layout and selectPins only.
// A pin is "inside" when nodes surround it on every side: no empty gap wider than 100 degrees among the nodes
// within 2.5 stitch sizes of it in the layout.   npx tsx pins.ts [name filter]
import { buildNetwork, load, paramsFor } from './lib';
import { sources } from './cache';
import { cases } from './families';
import { referenceEmbedding, referenceUsable, selectPins } from '../../../../app/src/core/sim/index';
export function insidePins(net: any, P: ArrayLike<number>, nodes: number[]) {
  const ids: number[] = []; for (let i = 0; i < net.nNodes; i++) if (!Number.isNaN(P[2 * i])) ids.push(i);
  return nodes.filter((p) => {
    const R = 2.5 * Math.max(net.width[p], net.height[p]); const th: number[] = [];
    for (const i of ids) { const dx = P[2 * i] - P[2 * p], dy = P[2 * i + 1] - P[2 * p + 1], d = Math.hypot(dx, dy); if (i !== p && d > 1e-6 && d <= R) th.push(Math.atan2(dy, dx)); }
    if (th.length < 6) return false; th.sort((a, b) => a - b); let gap = th[0] + 2 * Math.PI - th[th.length - 1]; for (let k = 1; k < th.length; k++) gap = Math.max(gap, th[k] - th[k - 1]);
    return gap < (100 * Math.PI) / 180;
  });
}
if (process.argv[1]?.endsWith('pins.ts')) {
  let n = 0, bad = 0, all = 0, inside = 0; const by: Record<string, [number, number]> = {};
  const list = [...cases.map((c) => ({ name: `${c.fam}: ${c.v}`, set: 'case', load: () => load(c.text) })), ...sources()].filter((s) => !process.argv[2] || s.name.includes(process.argv[2]));
  for (const s of list) {
    try {
      const pat = s.load(); if (pat.graph.nodes.length > 20000) continue; const net = buildNetwork(pat, paramsFor(pat)); if (!referenceUsable(net)) continue;
      const e = referenceEmbedding(net); if (e.kind === 'circle') continue; /* pins come from the outer round itself */ const pn = selectPins(net, e), ins = insidePins(net, e.P, pn.nodes);
      let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9; for (let i = 0; i < net.nNodes; i++) if (!Number.isNaN(e.P[2 * i])) { x0 = Math.min(x0, e.P[2 * i]); x1 = Math.max(x1, e.P[2 * i]); y0 = Math.min(y0, e.P[2 * i + 1]); y1 = Math.max(y1, e.P[2 * i + 1]); }
      const asp = Math.max((x1 - x0) / (y1 - y0), (y1 - y0) / (x1 - x0)); n++; all += pn.nodes.length; inside += ins.length; if (ins.length) bad++;
      const k = `${s.set}/${e.kind}`; by[k] ??= [0, 0]; by[k][1]++; if (ins.length) by[k][0]++;
      if (ins.length) console.log(`${s.set} ${s.name}: ${ins.length} of ${pn.nodes.length} pins inside; ${e.kind}, ${asp.toFixed(1)} : 1; ${ins.slice(0, 8).map((i) => `${net.graph.rounds[net.graph.nodes[i].round].label} st ${i}`).join(', ')}`);
    } catch (err: any) { console.log('ERR', s.name, err.message.slice(0, 80)); }
  }
  console.log(`${bad} of ${n} pieces (layouts whose pins come from boundaryNodes) have pins inside the fabric (${inside} of ${all} pins); by set/layout kind:`, JSON.stringify(by));
}
