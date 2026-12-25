/**
 * A surface whose one edge is the trefoil: two discs, one above the other, held together by three strips with half a twist each, all the same way
 * (Seifert's construction, 1934, on the trefoil's three crossings). It has two sides, one edge, and is a torus with a disc taken out.
 */
import type { SimConfig } from '../params';
import type { Network } from '../sim/network';
import { fabricOf, topologyOf, type Fabric } from './fabric';
import type { P3 } from './measure';
import { Rounds, type Rnd } from './rounds';
import { onPlace } from './band';
import { Apart, neighbourhood, settle, springsFor } from './solve';

export interface SeifertPlan { disc: Rnd[]; strips: { name: string; rows: Rnd[] }[]; edge: number; wide: number; twisted: boolean }
/** `size`: rounds of a disc; the edge of the whole is in the second colour. Untwisted, the same parts make a pair of trousers: three edges. */
export function seifertPlan(size: number, twisted: boolean): SeifertPlan {
  const d = new Rounds(), wide = 4; d.ring(6); for (let k = 2; k < size; k++) d.to(6 * k);
  const edge = d.count, third = edge / 3, before = Math.floor((third - wide) / 2), after = third - wide - before; size = d.rounds + 1;
  d.say('The edge: B is the knot, and A is where the strips will stand.').add(`*change to B, sc in next ${before} sts, change to A, sc in next ${wide} sts, change to B, sc in next ${after} sts* x3`, edge);
  const long = 2 * Math.round(0.8 * size) + (twisted ? 4 : 3);
  const cols = (st: string[]) => `change to B, ${st[0]}, change to A, ${st[1]}, change to B, ${st[2]}`;
  const strips = [0, 1, 2].map((k) => {
    const skip = before + k * third, rows: Rnd[] = [
      { text: `${skip ? `sk next ${skip} sts of Rnd ${size} of Top, ` : ''}${cols([`sc in next st of Rnd ${size} of Top`, `sc in next 2 sts of Rnd ${size} of Top`, `sc in next st of Rnd ${size} of Top`])}`, count: wide, ...(k ? {} : { before: ['Into the edge of the upper disc. The outer stitches are always in B: they are the knot.'] }) },
      ...Array.from({ length: long - 2 }, (): Rnd => ({ text: `turn, ch 1, ${cols(['sc in next st', 'sc in next 2 sts', 'sc in next st'])}`, count: wide })),
      { text: `turn, ch 1, ${skip ? `sk next ${skip} sts of Rnd ${size} of Bottom, ` : ''}*sc2tog (in next st, in next st of Rnd ${size} of Bottom)* x${wide}`, count: wide, before: k ? undefined : twisted ? ['Lay the discs one on the other, right sides up. Give the strip half a turn, all three strips the same way, and work its end to the edge of the lower disc, right below.'] : ['Lay the discs one on the other, right sides outward. Do not twist the strip: work its end to the edge of the lower disc, right below.'] },
    ];
    return { name: `Strip ${k + 1}`, rows };
  });
  return { disc: d.list, strips, edge, wide, twisted };
}

export interface SeifertShape { x: Float64Array; ok: boolean; fabric: Fabric; rims: P3[][] }
export async function seifertShape(net: Network, cfg: SimConfig, p: SeifertPlan, o: { hand?: 1 | -1; pause?: () => Promise<boolean>; told?: (s: number) => void } = {}): Promise<SeifertShape | null> {
  const f = fabricOf(net), s = springsFor(net, f, cfg, { bend: 3 }), g = net.graph, x = new Float64Array(3 * net.nParticles), hand = o.hand ?? 1, half = p.twisted ? 1 : 0, P = g.pieces!, w = net.width[f.course[0]], h = net.height[f.course[0]], ang = new Float64Array(net.nParticles);
  const ids = (r: number) => f.course.filter((i) => g.nodes[i].round === r), rows = p.strips[0].rows.length, bulge = (rows * h) / 3.4, gap = 0.62 * rows * h;
  [0, 1].forEach((b) => {
    for (const [q, sp] of net.virtualSpace) if (g.spaces[sp].round === P[b].firstRound) x[3 * q + 2] = b ? 0 : gap;
    for (let r = P[b].firstRound; r <= P[b].lastRound; r++) {
      const l = ids(r); let c = 0, q = 0; l.forEach((i, m) => { const v = f.legs[i][0]; if (v >= net.nNodes) return; const t = ang[v] - (2 * Math.PI * m) / l.length; c += Math.cos(t); q += Math.sin(t); });
      // the last round of both discs lies with its strips one over the other
      const t0 = r === P[b].lastRound ? 0 : Math.atan2(q, c);
      l.forEach((i, m) => { const t = t0 + (2 * Math.PI * m) / l.length, R = (l.length * w) / (2 * Math.PI); ang[i] = t; x[3 * i] = R * Math.cos(t); x[3 * i + 1] = R * Math.sin(t); x[3 * i + 2] = b ? 0 : gap; });
    }
  });
  p.strips.forEach((_, k) => {
    const S = P[2 + k], all = Array.from({ length: S.lastRound - S.firstRound + 1 }, (_, r) => ids(S.firstRound + r)), top = all[0].map((i) => ang[f.legs[i][0]]), a = top.reduce((v, t) => v + t, 0) / top.length, R = (p.edge * w) / (2 * Math.PI);
    all.forEach((l, r) => {
      const t = (r + 0.7) / (rows + 0.4), th = Math.PI * t, c = [R + bulge * Math.sin(th), 0, gap / 2 + (gap / 2) * Math.cos(th)], dir = [Math.cos(th), 0, -Math.sin(th)];
      // across the strip: from the edge's own direction at the top, half a turn round the strip's line, to the opposite one below
      const side = [dir[2], 0, -dir[0]];
      l.forEach((i) => {
        // its place across the strip: where the stitch it goes back to stands in row 1
        let v = i; while (g.nodes[v].round > S.firstRound) v = f.legs[v][0]; const q = (all[0].indexOf(v) - (l.length - 1) / 2) * w, co = Math.cos(half * th) * q, si = hand * Math.sin(half * th) * q;
        const u = [c[0] + si * side[0], co, c[2] + si * side[2]];
        x[3 * i] = u[0] * Math.cos(a) - u[1] * Math.sin(a); x[3 * i + 1] = u[0] * Math.sin(a) + u[1] * Math.cos(a); x[3 * i + 2] = u[2];
      });
    });
  });
  const near = neighbourhood(f, 3); let y: Float64Array = x, ok = true;
  for (const k of [0.4, 0.4]) { const r = await settle({ springs: s, apart: new Apart(0.8 * Math.min(w, h), near, f.used, k) }, y, { gtol: 5e-4, maxIter: 5000, pause: o.pause }); if (!r) return null; y = r.x; ok = r.ok; }
  onPlace(net, f, y); o.told?.(1);
  return { x: y, ok, fabric: f, rims: topologyOf(f).rims.map((r) => r.map((i) => [y[3 * i], y[3 * i + 1], y[3 * i + 2]] as const)) };
}
